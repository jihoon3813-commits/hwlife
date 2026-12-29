import { AD_SESSION_IDLE_MS, normalizeChannelSubdomain, normalizeLandingPath } from '../../convex/landingAdCore';

const BROWSER_REF_KEY = 'hw_ad_bid_v1';
const SESSION_REF_PREFIX = 'hw_ad_sess_v1:';
const TOUCH_CACHE_PREFIX = 'hw_ad_touch_v1:';

export interface CachedTouchRef {
  touchId: string;
  touchKey: string;
  sessionRef: string;
  browserRef: string;
  landingPath: string;
  channelId?: string;
  capturedAt: number;
  lastActivityAt: number;
}

function generateOpaqueId(prefix = 'id'): string {
  try {
    if (typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function') {
      return `${prefix}_${crypto.randomUUID().replace(/-/g, '')}`;
    }
  } catch {
    // Fallback below
  }
  const rand = Math.random().toString(36).slice(2, 14);
  const ts = Date.now().toString(36);
  return `${prefix}_${ts}${rand}`;
}

export function isPreviewOrAdminMode(): boolean {
  if (typeof window === 'undefined') return true;
  try {
    const sp = new URLSearchParams(window.location.search);
    if (sp.get('preview') === '1' || sp.get('admin_preview') === '1' || sp.get('proxy')) {
      return true;
    }
    if (window.location.pathname.toLowerCase().startsWith('/admin')) {
      return true;
    }
  } catch {
    return false;
  }
  return false;
}

export function getOrCreateBrowserRef(): string | undefined {
  if (typeof window === 'undefined') return undefined;
  try {
    // Respect Do Not Track if explicitly enabled
    const nav = window.navigator as any;
    if (nav?.doNotTrack === '1' || window.localStorage.getItem('hw_ad_opt_out') === '1') {
      return undefined;
    }
    const existing = window.localStorage.getItem(BROWSER_REF_KEY);
    if (existing && /^[a-zA-Z0-9_-]{8,96}$/.test(existing)) {
      return existing;
    }
    const next = generateOpaqueId('b');
    window.localStorage.setItem(BROWSER_REF_KEY, next);
    return next;
  } catch {
    return undefined;
  }
}

function scopeKey(landingPath: string, channelId?: string): string {
  const normPath = normalizeLandingPath(landingPath);
  const normCh = normalizeChannelSubdomain(channelId) || 'default';
  return `${normPath}|${normCh}`;
}

export function getOrCreateSessionRef(landingPath: string, channelId?: string): string {
  const key = `${SESSION_REF_PREFIX}${scopeKey(landingPath, channelId)}`;
  const now = Date.now();
  try {
    const raw = window.sessionStorage.getItem(key);
    if (raw) {
      const parsed = JSON.parse(raw) as { ref: string; lastActivityAt: number };
      if (parsed?.ref && now - parsed.lastActivityAt <= AD_SESSION_IDLE_MS) {
        parsed.lastActivityAt = now;
        window.sessionStorage.setItem(key, JSON.stringify(parsed));
        return parsed.ref;
      }
    }
    const next = { ref: generateOpaqueId('s'), lastActivityAt: now };
    window.sessionStorage.setItem(key, JSON.stringify(next));
    return next.ref;
  } catch {
    return generateOpaqueId('s');
  }
}

export function readCachedTouch(landingPath: string, channelId?: string): CachedTouchRef | null {
  if (typeof window === 'undefined') return null;
  const key = `${TOUCH_CACHE_PREFIX}${scopeKey(landingPath, channelId)}`;
  try {
    const raw = window.sessionStorage.getItem(key);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as CachedTouchRef;
    if (!parsed?.touchId || Date.now() - parsed.lastActivityAt > AD_SESSION_IDLE_MS) {
      window.sessionStorage.removeItem(key);
      return null;
    }
    return parsed;
  } catch {
    return null;
  }
}

export function writeCachedTouch(touch: CachedTouchRef): void {
  if (typeof window === 'undefined') return;
  const key = `${TOUCH_CACHE_PREFIX}${scopeKey(touch.landingPath, touch.channelId)}`;
  try {
    window.sessionStorage.setItem(key, JSON.stringify(touch));
  } catch {
    // Ignore storage errors
  }
}

export function createEventId(eventName: string): string {
  return generateOpaqueId(`ev_${eventName.slice(0, 6)}`);
}

export function createInquiryRequestKey(): string {
  return generateOpaqueId('REQ');
}

export function readCurrentUtmTags(): {
  utmSource?: string;
  utmMedium?: string;
  utmCampaign?: string;
  utmContent?: string;
  utmTerm?: string;
} {
  if (typeof window === 'undefined') return {};
  try {
    const sp = new URLSearchParams(window.location.search);
    return {
      utmSource: sp.get('utm_source') || undefined,
      utmMedium: sp.get('utm_medium') || undefined,
      utmCampaign: sp.get('utm_campaign') || undefined,
      utmContent: sp.get('utm_content') || undefined,
      utmTerm: sp.get('utm_term') || undefined,
    };
  } catch {
    return {};
  }
}
