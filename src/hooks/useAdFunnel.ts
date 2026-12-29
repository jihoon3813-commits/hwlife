import { useEffect, useRef, useCallback } from 'react';
import { useMutation } from 'convex/react';
import { api } from '../../convex/_generated/api';
import { Id } from '../../convex/_generated/dataModel';
import { AdEventName } from '../../convex/landingAdCore';
import { isLandingAdAnalyticsEnabled } from '../utils/adAnalyticsConfig';
import {
  CachedTouchRef,
  createEventId,
  createInquiryRequestKey,
  getOrCreateBrowserRef,
  getOrCreateSessionRef,
  isPreviewOrAdminMode,
  readCachedTouch,
  readCurrentUtmTags,
  writeCachedTouch,
} from '../utils/adSession';

/**
 * Isolated landing-level ad funnel tracking hook.
 * - Never blocks or throws into inquiry submission flow.
 * - Captures an immutable touch snapshot when a modal/form opens so visiting
 *   another ad in another tab does NOT overwrite the open form's attribution.
 * - Deduplicates view event per SPA mount.
 */
export function useAdFunnel(landingPath: string, channelId?: string) {
  const ingestTouch = useMutation(api.landingAdAnalytics.ingestAdTouch);
  const ingestEvent = useMutation(api.landingAdAnalytics.ingestAdEvent);

  const activeTouchRef = useRef<CachedTouchRef | null>(null);
  const formOpenTouchRef = useRef<CachedTouchRef | null>(null);
  const requestKeyRef = useRef<string | null>(null);
  const viewSentRef = useRef(false);
  const startedInModalRef = useRef(false);

  const enabled = isLandingAdAnalyticsEnabled() && !isPreviewOrAdminMode();

  useEffect(() => {
    if (!enabled || viewSentRef.current) return;
    viewSentRef.current = true;

    let cancelled = false;
    const init = async () => {
      try {
        const sessionRef = getOrCreateSessionRef(landingPath, channelId);
        const browserRef = getOrCreateBrowserRef();
        const utm = readCurrentUtmTags();

        const res = await ingestTouch({
          landingPath,
          channelId: channelId || undefined,
          sessionRef,
          browserRef,
          utmSource: utm.utmSource,
          utmMedium: utm.utmMedium,
          utmCampaign: utm.utmCampaign,
          utmContent: utm.utmContent,
          utmTerm: utm.utmTerm,
          isPreview: false,
          userAgentHint: typeof navigator !== 'undefined' ? navigator.userAgent.slice(0, 200) : undefined,
        });

        if (cancelled) return;

        let touch: CachedTouchRef | null = null;
        if (res?.ok && res.touchId && res.touchKey) {
          touch = {
            touchId: String(res.touchId),
            touchKey: res.touchKey,
            sessionRef,
            browserRef: browserRef || '',
            landingPath,
            channelId,
            capturedAt: Date.now(),
            lastActivityAt: Date.now(),
          };
          activeTouchRef.current = touch;
          writeCachedTouch(touch);
        } else {
          touch = readCachedTouch(landingPath, channelId);
          activeTouchRef.current = touch;
        }

        await ingestEvent({
          eventId: createEventId('view'),
          eventName: 'view',
          landingPath,
          channelId: channelId || undefined,
          touchId: touch?.touchId ? (touch.touchId as Id<'landing_ad_touches'>) : undefined,
          sessionRef,
          browserRef,
          isPreview: false,
          userAgentHint: typeof navigator !== 'undefined' ? navigator.userAgent.slice(0, 200) : undefined,
        });
      } catch {
        // Strictly isolated: analytics errors never break landing UX
      }
    };

    void init();
    return () => {
      cancelled = true;
    };
  }, [enabled, landingPath, channelId, ingestTouch, ingestEvent]);

  const sendEvent = useCallback(
    async (
      eventName: AdEventName,
      options?: { useOpenSnapshot?: boolean; isInlineFormOpen?: boolean }
    ) => {
      if (!enabled) return;
      try {
        const snapshot = options?.useOpenSnapshot
          ? formOpenTouchRef.current || activeTouchRef.current || readCachedTouch(landingPath, channelId)
          : activeTouchRef.current || readCachedTouch(landingPath, channelId);
        const sessionRef = snapshot?.sessionRef || getOrCreateSessionRef(landingPath, channelId);
        const browserRef = snapshot?.browserRef || getOrCreateBrowserRef();

        await ingestEvent({
          eventId: createEventId(eventName),
          eventName,
          landingPath,
          channelId: channelId || undefined,
          touchId: snapshot?.touchId ? (snapshot.touchId as Id<'landing_ad_touches'>) : undefined,
          sessionRef,
          browserRef: browserRef || undefined,
          isInlineFormOpen: options?.isInlineFormOpen,
          isPreview: false,
          userAgentHint: typeof navigator !== 'undefined' ? navigator.userAgent.slice(0, 200) : undefined,
        });
      } catch {
        // Silent isolation
      }
    },
    [enabled, landingPath, channelId, ingestEvent]
  );

  const trackOpen = useCallback(
    (isInlineFormOpen = false) => {
      // Lock the touch snapshot at the exact moment the form opens!
      formOpenTouchRef.current = activeTouchRef.current || readCachedTouch(landingPath, channelId);
      requestKeyRef.current = createInquiryRequestKey();
      startedInModalRef.current = false;
      void sendEvent('open', { useOpenSnapshot: true, isInlineFormOpen });
    },
    [landingPath, channelId, sendEvent]
  );

  const trackStart = useCallback(() => {
    if (startedInModalRef.current) return;
    startedInModalRef.current = true;
    void sendEvent('start', { useOpenSnapshot: true });
  }, [sendEvent]);

  const getSubmitMeta = useCallback(() => {
    const snap = formOpenTouchRef.current || activeTouchRef.current || readCachedTouch(landingPath, channelId);
    if (!requestKeyRef.current) {
      requestKeyRef.current = createInquiryRequestKey();
    }
    return {
      requestKey: requestKeyRef.current,
      adSessionRef: snap?.sessionRef || undefined,
      adBrowserRef: snap?.browserRef || undefined,
      adTouchId: snap?.touchId ? (snap.touchId as Id<'landing_ad_touches'>) : undefined,
    };
  }, [landingPath, channelId]);

  const resetFormAttempt = useCallback(() => {
    requestKeyRef.current = null;
    startedInModalRef.current = false;
  }, []);

  return {
    trackOpen,
    trackStart,
    trackSubmit: () => void sendEvent('submit', { useOpenSnapshot: true }),
    trackSuccess: () => {
      void sendEvent('success', { useOpenSnapshot: true });
      resetFormAttempt();
    },
    trackClosed: () => void sendEvent('closed', { useOpenSnapshot: true }),
    trackInvalid: () => void sendEvent('invalid', { useOpenSnapshot: true }),
    trackConsentMissing: () => void sendEvent('consentMissing', { useOpenSnapshot: true }),
    trackRateLimit: () => void sendEvent('rateLimit', { useOpenSnapshot: true }),
    trackOtherError: () => void sendEvent('otherError', { useOpenSnapshot: true }),
    trackTerms: () => void sendEvent('terms'),
    trackCatalog: () => void sendEvent('catalog'),
    trackProduct: () => void sendEvent('product'),
    trackFaq: () => void sendEvent('faq'),
    getSubmitMeta,
  };
}
