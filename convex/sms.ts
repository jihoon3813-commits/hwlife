import { v } from "convex/values";
import { action, internalAction, internalMutation, mutation, query } from "./_generated/server";
import { api, internal } from "./_generated/api";
import { DEFAULT_GUIDE_TEMPLATES } from "./settings";

export function normalizeKoreanPhone(raw: string): string {
  const digits = (raw || "").replace(/[^0-9]/g, "");
  if (digits.startsWith("82") && digits.length >= 11) {
    return `0${digits.slice(2)}`;
  }
  return digits;
}

export function formatKoreanPhone(raw: string): string {
  const trimmed = (raw || "").trim();
  if (!trimmed) return "";
  const digits = normalizeKoreanPhone(trimmed);
  if (!digits) return trimmed;

  if (digits.startsWith("02")) {
    if (digits.length === 9) {
      return `${digits.slice(0, 2)}-${digits.slice(2, 5)}-${digits.slice(5)}`;
    }
    if (digits.length === 10) {
      return `${digits.slice(0, 2)}-${digits.slice(2, 6)}-${digits.slice(6)}`;
    }
  }
  if (digits.length === 11) {
    return `${digits.slice(0, 3)}-${digits.slice(3, 7)}-${digits.slice(7)}`;
  }
  if (digits.length === 10) {
    return `${digits.slice(0, 3)}-${digits.slice(3, 6)}-${digits.slice(6)}`;
  }
  if (digits.length === 8) {
    return `${digits.slice(0, 4)}-${digits.slice(4)}`;
  }
  return trimmed;
}

function isSonoSmsText(text: string): boolean {
  const trimmed = (text || "").trim();
  return (
    trimmed.startsWith("[소노") ||
    trimmed.includes("[소노") ||
    trimmed.includes("소노아임레디") ||
    trimmed.includes("더 해피 450") ||
    trimmed.includes("스마트케어") ||
    trimmed.includes("마음든든")
  );
}

async function findMatchingInquiry(ctx: any, normalizedPhone: string) {
  const allInquiries = await ctx.db.query("inquiries").order("desc").collect();
  const phoneMatches = allInquiries.filter(
    (inq: any) => normalizeKoreanPhone(inq.phone || "") === normalizedPhone
  );
  if (phoneMatches.length === 0) return undefined;
  if (phoneMatches.length === 1) return phoneMatches[0];

  // 동일 번호로 여러 접수 건이 있는 경우, 가장 최근에 문자를 발송한 접수 건에 답장을 연결
  const matchingById = new Map<string, any>();
  for (const inq of phoneMatches) {
    matchingById.set(String(inq._id), inq);
  }

  const recentPhoneLogs = await ctx.db
    .query("sms_logs")
    .withIndex("by_customerPhone_and_createdAt", (q: any) =>
      q.eq("customerPhone", normalizedPhone)
    )
    .order("desc")
    .take(30);

  for (const log of recentPhoneLogs) {
    if (log.direction !== "outbound") continue;
    if (log.status === "실패") continue;
    if (log.inquiryId && matchingById.has(String(log.inquiryId))) {
      return matchingById.get(String(log.inquiryId));
    }
  }

  return (
    phoneMatches.find(
      (inq: any) =>
        inq.source === "lg_care" ||
        (inq.productName || "").includes("LG구독") ||
        (inq.productName || "").toLowerCase().includes("lg")
    ) ?? phoneMatches[0]
  );
}

export const logSms = internalMutation({
  args: {
    inquiryId: v.optional(v.id("inquiries")),
    customerName: v.optional(v.string()),
    customerPhone: v.string(),
    smsType: v.string(),
    title: v.optional(v.string()),
    message: v.string(),
    status: v.string(),
    errorMessage: v.optional(v.string()),
    senderName: v.optional(v.string()),
    direction: v.optional(v.union(v.literal("outbound"), v.literal("inbound"))),
    isRead: v.optional(v.boolean()),
    receiverNumber: v.optional(v.string()),
  },
  handler: async (ctx, args) => {
    const normalizedPhone = normalizeKoreanPhone(args.customerPhone) || args.customerPhone;
    return await ctx.db.insert("sms_logs", {
      ...args,
      customerPhone: normalizedPhone,
      direction: args.direction ?? "outbound",
      createdAt: Date.now(),
    });
  },
});

export function hasAligoCredentials(smsConfig: any): boolean {
  return Boolean(
    smsConfig &&
      typeof smsConfig.apiKey === "string" &&
      smsConfig.apiKey.trim() &&
      typeof smsConfig.userId === "string" &&
      smsConfig.userId.trim() &&
      typeof smsConfig.sender === "string" &&
      normalizeKoreanPhone(smsConfig.sender).length >= 8
  );
}

function isAligoAutoFallbackEnabled(smsConfig: any): boolean {
  return hasAligoCredentials(smsConfig) && smsConfig?.autoFallbackAligo !== false;
}

export async function sendViaAligoApi(params: {
  apiKey: string;
  userId: string;
  sender: string;
  receiver: string;
  message: string;
  title?: string;
  msgType?: "SMS" | "LMS";
  testMode?: boolean;
}): Promise<{ ok: boolean; errorMessage?: string; raw?: any }> {
  const senderDigits = normalizeKoreanPhone(params.sender);
  const receiverDigits = normalizeKoreanPhone(params.receiver);

  const formData = new URLSearchParams();
  formData.append("key", params.apiKey.trim());
  formData.append("user_id", params.userId.trim());
  formData.append("sender", senderDigits);
  formData.append("receiver", receiverDigits);
  formData.append("msg", params.message);
  formData.append("msg_type", params.msgType || "LMS");
  if (params.title && (params.msgType || "LMS") === "LMS") {
    formData.append("title", params.title);
  }
  if (params.testMode) {
    formData.append("testmode_yn", "Y");
  }

  const response = await fetch("https://apis.aligo.in/send/", {
    method: "POST",
    headers: {
      "Content-Type": "application/x-www-form-urlencoded",
    },
    body: formData.toString(),
  });

  const result = await response.json();
  if (String(result?.result_code) === "1") {
    return { ok: true, raw: result };
  }
  return {
    ok: false,
    errorMessage: `알리고 발송 실패: ${result?.message || "알 수 없는 오류"}`,
    raw: result,
  };
}

export const enqueuePhoneOutbox = internalMutation({
  args: {
    inquiryId: v.optional(v.id("inquiries")),
    customerName: v.optional(v.string()),
    customerPhone: v.string(),
    smsType: v.string(),
    title: v.optional(v.string()),
    message: v.string(),
    senderName: v.optional(v.string()),
  },
  handler: async (ctx, args) => {
    const now = Date.now();
    const normalizedPhone = normalizeKoreanPhone(args.customerPhone);
    if (!normalizedPhone || normalizedPhone.length < 9) {
      throw new Error("유효한 수신자 전화번호가 아닙니다.");
    }

    const smsLogId = await ctx.db.insert("sms_logs", {
      inquiryId: args.inquiryId,
      customerName: args.customerName,
      customerPhone: normalizedPhone,
      smsType: args.smsType,
      title: args.title,
      message: args.smsType === "특별전 가격 안내" ? args.message.replace(/#[-_A-Za-z0-9]{32}/g, "#(비공개)") : args.message,
      status: "발송대기",
      senderName: args.senderName ? `${args.senderName} (회사폰)` : "회사폰",
      direction: "outbound",
      createdAt: now,
    });

    const outboxId = await ctx.db.insert("sms_outbox", {
      smsLogId,
      inquiryId: args.inquiryId,
      receiverPhone: normalizedPhone,
      title: args.title,
      message: args.message,
      status: "pending",
      createdAt: now,
      updatedAt: now,
    });

    // 회사폰 절전·방전·네트워크 지연 시 멈추지 않도록 알리고 자동 백업 발송 스케줄링
    const settings = await ctx.db.query("settings").first();
    const smsConfig = (settings as any)?.sms;
    if (isAligoAutoFallbackEnabled(smsConfig)) {
      const lastSeenAt = smsConfig?.bridgeLastSeenAt || 0;
      const isBridgeOnline = lastSeenAt > 0 && now - lastSeenAt < 35_000;
      const configuredSec = Math.max(10, Math.min(120, Number(smsConfig?.fallbackDelaySeconds) || 25));
      // 회사폰이 이미 절전/오프라인이면 6초만 대기 후 즉시 클라우드 백업 발송
      const delayMs = isBridgeOnline ? configuredSec * 1000 : 6_000;
      await ctx.scheduler.runAfter(delayMs, internal.sms.processOutboxFallback, {
        outboxId,
      });
    }

    return { outboxId, smsLogId };
  },
});

export const pollBridgeOutbox = internalMutation({
  args: {
    secret: v.string(),
    deviceName: v.optional(v.string()),
    appVersion: v.optional(v.string()),
  },
  handler: async (ctx, args) => {
    const settings = await ctx.db.query("settings").first();
    const smsConfig = (settings as any)?.sms;
    const expectedSecret = smsConfig?.bridgeSecret || process.env.SMS_WEBHOOK_SECRET || "";

    if (!expectedSecret || args.secret !== expectedSecret) {
      return { ok: false, error: "연동 보안키가 일치하지 않습니다.", jobs: [] as any[] };
    }

    const now = Date.now();
    // 15초 이상 지났거나 기기명/앱버전이 바뀐 경우에만 하트비트 갱신 (DB 쓰기 최소화)
    if (
      settings &&
      smsConfig &&
      (now - (smsConfig.bridgeLastSeenAt || 0) > 15_000 ||
        (args.deviceName && args.deviceName !== smsConfig.bridgeDeviceName) ||
        (args.appVersion && args.appVersion !== smsConfig.bridgeAppVersion))
    ) {
      await ctx.db.patch(settings._id, {
        sms: {
          ...smsConfig,
          bridgeLastSeenAt: now,
          bridgeDeviceName: args.deviceName || smsConfig.bridgeDeviceName,
          bridgeAppVersion: args.appVersion || smsConfig.bridgeAppVersion,
        },
      });
    }

    // 90초 이상 processing/fallback_sending에 멈춘 작업은 pending으로 자동 복구
    const stuckProcessing = await ctx.db
      .query("sms_outbox")
      .withIndex("by_status_and_createdAt", (q) => q.eq("status", "processing"))
      .take(20);
    for (const item of stuckProcessing) {
      if (now - item.updatedAt > 90_000) {
        await ctx.db.patch(item._id, { status: "pending", updatedAt: now });
      }
    }

    const stuckFallback = await ctx.db
      .query("sms_outbox")
      .withIndex("by_status_and_createdAt", (q) => q.eq("status", "fallback_sending"))
      .take(20);
    for (const item of stuckFallback) {
      if (now - item.updatedAt > 90_000) {
        await ctx.db.patch(item._id, { status: "pending", updatedAt: now });
      }
    }

    const pendingItems = await ctx.db
      .query("sms_outbox")
      .withIndex("by_status_and_createdAt", (q) => q.eq("status", "pending"))
      .order("asc")
      .take(10);

    const jobs = [];
    for (const item of pendingItems) {
      await ctx.db.patch(item._id, { status: "processing", updatedAt: now });
      jobs.push({
        outboxId: String(item._id),
        receiverPhone: item.receiverPhone,
        title: item.title || "",
        message: item.message,
      });
    }

    const since = now - 7 * 24 * 60 * 60 * 1000;
    const recentOutboundLogs = await ctx.db
      .query("sms_logs")
      .withIndex("by_createdAt", (q) => q.gte("createdAt", since))
      .order("desc")
      .take(300);

    const latestByPhone = new Map<string, number>();
    for (const log of recentOutboundLogs) {
      if (log.direction === "inbound") continue;
      if (log.status === "실패") continue;
      if (log.smsType === "휴대폰발신") continue;
      const norm = normalizeKoreanPhone(log.customerPhone || "");
      if (norm.length < 9) continue;
      if (!latestByPhone.has(norm)) {
        latestByPhone.set(norm, log.createdAt);
      }
    }
    const recentOutbounds = Array.from(latestByPhone.entries()).map(([phone, sentAt]) => ({
      phone,
      sentAt,
    }));

    return { ok: true, jobs, serverNow: now, recentOutbounds };
  },
});

export const ackBridgeOutbox = internalMutation({
  args: {
    secret: v.string(),
    outboxId: v.id("sms_outbox"),
    success: v.boolean(),
    errorMessage: v.optional(v.string()),
  },
  handler: async (ctx, args) => {
    const settings = await ctx.db.query("settings").first();
    const smsConfig = (settings as any)?.sms;
    const expectedSecret = smsConfig?.bridgeSecret || process.env.SMS_WEBHOOK_SECRET || "";

    if (!expectedSecret || args.secret !== expectedSecret) {
      return { ok: false, error: "연동 보안키가 일치하지 않습니다." };
    }

    const outbox = await ctx.db.get(args.outboxId);
    if (!outbox) {
      return { ok: false, error: "발송 대기 항목을 찾을 수 없습니다." };
    }

    // 이미 클라우드 백업 또는 이전 ACK로 발송 완료된 경우 중복 덮어쓰기 방지
    if (outbox.status === "sent") {
      return { ok: true, alreadySent: true };
    }

    const now = Date.now();
    // 회사폰 유심 발송 실패 시 알리고 백업이 설정되어 있으면 즉시 클라우드 우회 발송
    if (!args.success && isAligoAutoFallbackEnabled(smsConfig)) {
      await ctx.db.patch(args.outboxId, {
        status: "pending",
        errorMessage: args.errorMessage || "휴대폰 발송 실패 — 클라우드 자동백업 전환 중",
        updatedAt: now,
      });
      await ctx.scheduler.runAfter(0, internal.sms.processOutboxFallback, {
        outboxId: args.outboxId,
        force: true,
      });
      return { ok: true, fallbackScheduled: true };
    }

    await ctx.db.patch(args.outboxId, {
      status: args.success ? "sent" : "failed",
      errorMessage: args.success ? undefined : args.errorMessage || "휴대폰 발송 실패",
      updatedAt: now,
    });

    if (outbox.smsLogId) {
      const logDoc = await ctx.db.get(outbox.smsLogId);
      if (logDoc) {
        await ctx.db.patch(outbox.smsLogId, {
          status: args.success ? "성공" : "실패",
          errorMessage: args.success ? undefined : args.errorMessage || "휴대폰 발송 실패",
        });
      }
    }

    return { ok: true };
  },
});

export const claimOutboxForFallback = internalMutation({
  args: {
    outboxId: v.id("sms_outbox"),
    force: v.optional(v.boolean()),
  },
  handler: async (ctx, args) => {
    const outbox = await ctx.db.get(args.outboxId);
    if (!outbox || outbox.status === "sent") {
      return { action: "noop" as const };
    }

    const settings = await ctx.db.query("settings").first();
    const smsConfig = (settings as any)?.sms;
    if (!hasAligoCredentials(smsConfig)) {
      return { action: "noop" as const };
    }
    if (!args.force && !isAligoAutoFallbackEnabled(smsConfig)) {
      return { action: "noop" as const };
    }

    const now = Date.now();
    // 회사폰이 이미 픽업하여 유심 전송 중(55초 미만)이면 중복 발송 방지를 위해 잠시 재확인 예약
    if (!args.force && outbox.status === "processing" && now - outbox.updatedAt < 55_000) {
      await ctx.scheduler.runAfter(35_000, internal.sms.processOutboxFallback, {
        outboxId: args.outboxId,
      });
      return { action: "rescheduled" as const };
    }

    if (!args.force && outbox.status === "fallback_sending" && now - outbox.updatedAt < 60_000) {
      return { action: "noop" as const };
    }

    // 원자적으로 fallback_sending 잠금 → 이후 회사폰이 깨어나 폴링해도 중복 발송되지 않음
    await ctx.db.patch(args.outboxId, {
      status: "fallback_sending",
      updatedAt: now,
    });

    return {
      action: "send" as const,
      receiverPhone: outbox.receiverPhone,
      title: outbox.title || "[효원상조] 안내",
      message: outbox.message,
      apiKey: String(smsConfig.apiKey),
      userId: String(smsConfig.userId),
      sender: String(smsConfig.sender),
    };
  },
});

export const completeOutboxFallback = internalMutation({
  args: {
    outboxId: v.id("sms_outbox"),
    success: v.boolean(),
    errorMessage: v.optional(v.string()),
    markFailedOnError: v.optional(v.boolean()),
  },
  handler: async (ctx, args) => {
    const outbox = await ctx.db.get(args.outboxId);
    if (!outbox || outbox.status === "sent") {
      return null;
    }

    const now = Date.now();
    if (args.success) {
      await ctx.db.patch(args.outboxId, {
        status: "sent",
        errorMessage: undefined,
        updatedAt: now,
      });

      if (outbox.smsLogId) {
        const logDoc = await ctx.db.get(outbox.smsLogId);
        if (logDoc) {
          const prevSender = logDoc.senderName || "자동발송";
          const nextSender = prevSender.includes("(회사폰)")
            ? prevSender.replace("(회사폰)", "(알리고 자동백업)")
            : prevSender.includes("자동백업")
              ? prevSender
              : `${prevSender} (알리고 자동백업)`;
          await ctx.db.patch(outbox.smsLogId, {
            status: "성공",
            errorMessage: undefined,
            senderName: nextSender,
          });
        }
      }
      return null;
    }

    // 클라우드 백업도 실패한 경우: 회사폰이 깨어났을 때 이어서 보낼 수 있도록 기본은 pending 유지
    const nextStatus = args.markFailedOnError ? "failed" : "pending";
    await ctx.db.patch(args.outboxId, {
      status: nextStatus,
      errorMessage: args.errorMessage,
      updatedAt: now,
    });

    if (outbox.smsLogId) {
      const logDoc = await ctx.db.get(outbox.smsLogId);
      if (logDoc) {
        await ctx.db.patch(outbox.smsLogId, {
          ...(args.markFailedOnError ? { status: "실패" } : {}),
          errorMessage: args.errorMessage,
        });
      }
    }
    return null;
  },
});

export const processOutboxFallback = internalAction({
  args: {
    outboxId: v.id("sms_outbox"),
    force: v.optional(v.boolean()),
    markFailedOnError: v.optional(v.boolean()),
  },
  handler: async (ctx, args): Promise<{ok:boolean; skipped?:string; errorMessage?:string}> => {
    const claimed = await ctx.runMutation(internal.sms.claimOutboxForFallback, {
      outboxId: args.outboxId,
      force: args.force,
    });

    if (claimed.action !== "send") {
      return { ok: true, skipped: claimed.action };
    }

    try {
      const sendRes = await sendViaAligoApi({
        apiKey: claimed.apiKey,
        userId: claimed.userId,
        sender: claimed.sender,
        receiver: claimed.receiverPhone,
        title: claimed.title,
        message: claimed.message,
        msgType: "LMS",
      });

      await ctx.runMutation(internal.sms.completeOutboxFallback, {
        outboxId: args.outboxId,
        success: sendRes.ok,
        errorMessage: sendRes.errorMessage,
        markFailedOnError: args.markFailedOnError,
      });

      return { ok: sendRes.ok, errorMessage: sendRes.errorMessage };
    } catch (err: any) {
      const errMsg = `클라우드 백업 발송 오류: ${err?.message || "알 수 없는 오류"}`;
      await ctx.runMutation(internal.sms.completeOutboxFallback, {
        outboxId: args.outboxId,
        success: false,
        errorMessage: errMsg,
        markFailedOnError: args.markFailedOnError,
      });
      return { ok: false, errorMessage: errMsg };
    }
  },
});

export const sweepStuckOutbox = internalMutation({
  args: {},
  handler: async (ctx) => {
    const now = Date.now();
    const settings = await ctx.db.query("settings").first();
    const smsConfig = (settings as any)?.sms;
    const fallbackEnabled = isAligoAutoFallbackEnabled(smsConfig);

    // 1. 멈춘 processing / fallback_sending 복구
    const stuckProcessing = await ctx.db
      .query("sms_outbox")
      .withIndex("by_status_and_createdAt", (q) => q.eq("status", "processing"))
      .take(20);
    for (const item of stuckProcessing) {
      if (now - item.updatedAt > 70_000) {
        await ctx.db.patch(item._id, { status: "pending", updatedAt: now });
      }
    }

    const stuckFallback = await ctx.db
      .query("sms_outbox")
      .withIndex("by_status_and_createdAt", (q) => q.eq("status", "fallback_sending"))
      .take(20);
    for (const item of stuckFallback) {
      if (now - item.updatedAt > 90_000) {
        await ctx.db.patch(item._id, { status: "pending", updatedAt: now });
      }
    }

    // 2. 30초 이상 pending에 머문 항목 클라우드 백업 자동 발송
    if (fallbackEnabled) {
      const pendingItems = await ctx.db
        .query("sms_outbox")
        .withIndex("by_status_and_createdAt", (q) => q.eq("status", "pending"))
        .order("asc")
        .take(15);

      let scheduled = 0;
      for (const item of pendingItems) {
        if (now - item.createdAt > 25_000) {
          await ctx.scheduler.runAfter(0, internal.sms.processOutboxFallback, {
            outboxId: item._id,
          });
          scheduled += 1;
        }
      }
      return { swept: scheduled };
    }

    return { swept: 0 };
  },
});

export const getSmsRetryTarget = internalMutation({
  args: {
    smsLogId: v.id("sms_logs"),
  },
  handler: async (ctx, args) => {
    const logDoc = await ctx.db.get(args.smsLogId);
    if (!logDoc) {
      throw new Error("문자 내역을 찾을 수 없습니다.");
    }
    if (logDoc.status === "성공") {
      return { alreadySent: true as const };
    }

    const outbox = await ctx.db
      .query("sms_outbox")
      .withIndex("by_smsLogId", (q) => q.eq("smsLogId", args.smsLogId))
      .first();

    const settings = await ctx.db.query("settings").first();
    const smsConfig = (settings as any)?.sms;
    const now = Date.now();

    if (hasAligoCredentials(smsConfig)) {
      if (outbox && outbox.status !== "sent") {
        await ctx.db.patch(outbox._id, {
          status: "fallback_sending",
          updatedAt: now,
        });
      }
      return {
        alreadySent: false as const,
        mode: "aligo" as const,
        outboxId: outbox?._id,
        receiverPhone: logDoc.customerPhone,
        title: logDoc.title || "[효원상조] 안내",
        message: logDoc.message,
        apiKey: String(smsConfig.apiKey),
        userId: String(smsConfig.userId),
        sender: String(smsConfig.sender),
      };
    }

    // 알리고 설정이 없으면 회사폰 발송 대기열로 다시 적재/초기화
    if (outbox) {
      await ctx.db.patch(outbox._id, {
        status: "pending",
        errorMessage: undefined,
        updatedAt: now,
      });
    } else {
      await ctx.db.insert("sms_outbox", {
        smsLogId: logDoc._id,
        inquiryId: logDoc.inquiryId,
        receiverPhone: normalizeKoreanPhone(logDoc.customerPhone),
        title: logDoc.title,
        message: logDoc.message,
        status: "pending",
        createdAt: now,
        updatedAt: now,
      });
    }
    await ctx.db.patch(logDoc._id, {
      status: "발송대기",
      errorMessage: undefined,
    });
    return {
      alreadySent: false as const,
      mode: "phone_requeued" as const,
    };
  },
});

export const finalizeManualAligoRetry = internalMutation({
  args: {
    smsLogId: v.id("sms_logs"),
    outboxId: v.optional(v.id("sms_outbox")),
    success: v.boolean(),
    errorMessage: v.optional(v.string()),
  },
  handler: async (ctx, args) => {
    const now = Date.now();
    if (args.outboxId) {
      const outbox = await ctx.db.get(args.outboxId);
      if (outbox) {
        await ctx.db.patch(args.outboxId, {
          status: args.success ? "sent" : "pending",
          errorMessage: args.success ? undefined : args.errorMessage,
          updatedAt: now,
        });
      }
    }
    const logDoc = await ctx.db.get(args.smsLogId);
    if (logDoc) {
      const prevSender = logDoc.senderName || "관리자";
      const nextSender = args.success
        ? prevSender.includes("(회사폰)")
          ? prevSender.replace("(회사폰)", "(알리고 즉시발송)")
          : `${prevSender} (알리고 즉시발송)`
        : prevSender;
      await ctx.db.patch(args.smsLogId, {
        status: args.success ? "성공" : "실패",
        errorMessage: args.success ? undefined : args.errorMessage,
        senderName: nextSender,
      });
    }
    return null;
  },
});

export const retrySmsLog = action({
  args: {
    smsLogId: v.id("sms_logs"),
  },
  handler: async (ctx, args): Promise<{ success: boolean; message: string }> => {
    const target = await ctx.runMutation(internal.sms.getSmsRetryTarget, {
      smsLogId: args.smsLogId,
    });

    if (target.alreadySent) {
      return { success: true, message: "이미 발송 완료된 문자입니다." };
    }

    if (target.mode === "phone_requeued") {
      return {
        success: true,
        message: "회사폰 대기열 맨 앞으로 다시 요청했습니다. 회사폰 앱 연결 상태를 확인해주세요.",
      };
    }

    const sendRes = await sendViaAligoApi({
      apiKey: target.apiKey,
      userId: target.userId,
      sender: target.sender,
      receiver: target.receiverPhone,
      title: target.title,
      message: target.message,
      msgType: "LMS",
    });

    await ctx.runMutation(internal.sms.finalizeManualAligoRetry, {
      smsLogId: args.smsLogId,
      outboxId: target.outboxId,
      success: sendRes.ok,
      errorMessage: sendRes.errorMessage,
    });

    if (!sendRes.ok) {
      throw new Error(sendRes.errorMessage || "재발송에 실패했습니다.");
    }

    return {
      success: true,
      message: "알리고 클라우드를 통해 즉시 발송 완료되었습니다!",
    };
  },
});

export const syncBridgeMessages = internalMutation({
  args: {
    secret: v.string(),
    deviceName: v.optional(v.string()),
    messages: v.array(
      v.object({
        direction: v.union(v.literal("inbound"), v.literal("outbound")),
        phone: v.string(),
        message: v.string(),
        timestamp: v.optional(v.number()),
      })
    ),
  },
  handler: async (ctx, args) => {
    const settings = await ctx.db.query("settings").first();
    const smsConfig = (settings as any)?.sms;
    const expectedSecret = smsConfig?.bridgeSecret || process.env.SMS_WEBHOOK_SECRET || "";

    if (!expectedSecret || args.secret !== expectedSecret) {
      return { ok: false, error: "연동 보안키가 일치하지 않습니다.", synced: 0 };
    }

    const now = Date.now();
    if (settings && smsConfig && now - (smsConfig.bridgeLastSeenAt || 0) > 15_000) {
      await ctx.db.patch(settings._id, {
        sms: {
          ...smsConfig,
          bridgeLastSeenAt: now,
          bridgeDeviceName: args.deviceName || smsConfig.bridgeDeviceName,
        },
      });
    }

    let syncedCount = 0;

    for (const item of args.messages) {
      const normalizedPhone = normalizeKoreanPhone(item.phone);
      const trimmedMessage = (item.message || "").trim();
      if (!normalizedPhone || normalizedPhone.length < 9 || !trimmedMessage) {
        continue;
      }

      // 회사폰 동기화는 실제 등록된 고객과 매칭되는 문자만 기록 (개인 문자·카드승인·스팸 차단)
      const matchedInquiry = await findMatchingInquiry(ctx, normalizedPhone);
      if (!matchedInquiry) {
        continue;
      }

      const msgTime =
        typeof item.timestamp === "number" && item.timestamp > 0
          ? Math.min(now, Math.max(now - 7 * 24 * 60 * 60 * 1000, item.timestamp))
          : now;

      if (item.direction === "inbound") {
        const recentLogs = await ctx.db
          .query("sms_logs")
          .withIndex("by_customerPhone_and_createdAt", (q) =>
            q
              .eq("customerPhone", normalizedPhone)
              .gte("createdAt", Math.min(now, msgTime) - 90_000)
          )
          .collect();

        const isDup = recentLogs.some(
          (l) => l.direction === "inbound" && l.message.trim() === trimmedMessage
        );
        if (isDup) continue;

        await ctx.db.insert("sms_logs", {
          inquiryId: matchedInquiry._id,
          customerName: matchedInquiry.name,
          customerPhone: normalizedPhone,
          smsType: "고객답장",
          message: trimmedMessage,
          status: "수신",
          direction: "inbound",
          isRead: false,
          createdAt: msgTime,
        });

        await ctx.scheduler.runAfter(0, internal.sms.sendInboundSmsDiscordNotification, {
          customerName: matchedInquiry.name,
          customerPhone: normalizedPhone,
          productName: matchedInquiry.productName,
          appliance: matchedInquiry.appliance,
          message: trimmedMessage,
          matched: true,
        });
        syncedCount += 1;
      } else {
        // 타사(소노) 브릿지 앱이 같은 폰에서 발신한 문자는 효원 내역으로 중복 기록하지 않음
        if (isSonoSmsText(trimmedMessage)) continue;

        // 회사폰에서 직접 보낸 문자: 최근 15분 내 어드민에서 발송한 문자(또는 분할 조각)와 겹치면 중복 제외
        const recentLogs = await ctx.db
          .query("sms_logs")
          .withIndex("by_customerPhone_and_createdAt", (q) =>
            q
              .eq("customerPhone", normalizedPhone)
              .gte("createdAt", Math.min(now, msgTime) - 900_000)
          )
          .collect();

        const isDup = recentLogs.some((l) => {
          if (l.direction === "inbound") return false;
          const existing = l.message.trim();
          return (
            existing === trimmedMessage ||
            (trimmedMessage.length >= 10 && existing.includes(trimmedMessage))
          );
        });
        if (isDup) continue;

        await ctx.db.insert("sms_logs", {
          inquiryId: matchedInquiry._id,
          customerName: matchedInquiry.name,
          customerPhone: normalizedPhone,
          smsType: "휴대폰발신",
          message: trimmedMessage,
          status: "성공",
          senderName: "회사폰 직접발송",
          direction: "outbound",
          createdAt: msgTime,
        });
        syncedCount += 1;
      }
    }

    return { ok: true, synced: syncedCount };
  },
});

export const listByInquiry = query({
  args: {
    inquiryId: v.id("inquiries"),
  },
  handler: async (ctx, args) => {
    return await ctx.db
      .query("sms_logs")
      .withIndex("by_inquiryId_and_createdAt", (q) => q.eq("inquiryId", args.inquiryId))
      .order("desc")
      .take(100);
  },
});

export const getUnreadInboundCounts = query({
  args: {},
  handler: async (ctx) => {
    const unreadLogs = await ctx.db
      .query("sms_logs")
      .withIndex("by_direction_and_isRead", (q) =>
        q.eq("direction", "inbound").eq("isRead", false)
      )
      .collect();

    const counts: Record<string, number> = {};
    for (const log of unreadLogs) {
      if (log.inquiryId) {
        const key = String(log.inquiryId);
        counts[key] = (counts[key] || 0) + 1;
      }
    }
    return counts;
  },
});

export const getLatestSmsByInquiry = query({
  args: {},
  handler: async (ctx) => {
    const recentLogs = await ctx.db
      .query("sms_logs")
      .withIndex("by_createdAt")
      .order("desc")
      .take(1000);

    const latest: Record<
      string,
      {
        message: string;
        direction: "outbound" | "inbound";
        smsType: string;
        status: string;
        isRead?: boolean;
        createdAt: number;
      }
    > = {};

    for (const log of recentLogs) {
      if (!log.inquiryId) continue;
      const key = String(log.inquiryId);
      if (latest[key]) continue;
      latest[key] = {
        message: log.message,
        direction: log.direction ?? "outbound",
        smsType: log.smsType,
        status: log.status,
        isRead: log.isRead,
        createdAt: log.createdAt,
      };
    }

    return latest;
  },
});

export const markInboundRead = mutation({
  args: {
    inquiryId: v.id("inquiries"),
  },
  handler: async (ctx, args) => {
    const logs = await ctx.db
      .query("sms_logs")
      .withIndex("by_inquiryId_and_createdAt", (q) => q.eq("inquiryId", args.inquiryId))
      .collect();

    let updated = 0;
    for (const log of logs) {
      if (log.direction === "inbound" && log.isRead !== true) {
        await ctx.db.patch(log._id, { isRead: true });
        updated += 1;
      }
    }
    return { updated };
  },
});

export const recordInboundSms = internalMutation({
  args: {
    senderPhone: v.string(),
    receiverNumber: v.optional(v.string()),
    message: v.string(),
    title: v.optional(v.string()),
  },
  handler: async (ctx, args) => {
    const normalizedPhone = normalizeKoreanPhone(args.senderPhone);
    const trimmedMessage = args.message.trim();
    if (!normalizedPhone || !trimmedMessage) {
      return { ok: false, reason: "missing_phone_or_message" };
    }

    const now = Date.now();
    const recentLogs = await ctx.db
      .query("sms_logs")
      .withIndex("by_customerPhone_and_createdAt", (q) =>
        q.eq("customerPhone", normalizedPhone).gte("createdAt", now - 60_000)
      )
      .collect();
    if (recentLogs.some((l) => l.direction === "inbound" && l.message.trim() === trimmedMessage)) {
      return { ok: true, skippedDuplicate: true };
    }

    const matchedInquiry = await findMatchingInquiry(ctx, normalizedPhone);

    await ctx.db.insert("sms_logs", {
      inquiryId: matchedInquiry?._id,
      customerName: matchedInquiry?.name,
      customerPhone: normalizedPhone,
      smsType: "고객답장",
      title: args.title,
      message: trimmedMessage,
      status: "수신",
      direction: "inbound",
      isRead: false,
      receiverNumber: args.receiverNumber,
      createdAt: now,
    });

    await ctx.scheduler.runAfter(0, internal.sms.sendInboundSmsDiscordNotification, {
      customerName: matchedInquiry?.name || "미등록 고객",
      customerPhone: normalizedPhone,
      productName: matchedInquiry?.productName,
      appliance: matchedInquiry?.appliance,
      message: trimmedMessage,
      matched: Boolean(matchedInquiry),
    });

    return {
      ok: true,
      inquiryId: matchedInquiry?._id ?? null,
      customerName: matchedInquiry?.name ?? null,
    };
  },
});

export const sendInboundSmsDiscordNotification = internalAction({
  args: {
    customerName: v.string(),
    customerPhone: v.string(),
    productName: v.optional(v.string()),
    appliance: v.optional(v.string()),
    message: v.string(),
    matched: v.boolean(),
  },
  handler: async (_ctx, args) => {
    const rawWebhookUrl = process.env.DISCORD_WEBHOOK_URL;
    if (!rawWebhookUrl) {
      console.error("DISCORD_WEBHOOK_URL is not configured");
      return;
    }
    const webhookUrl = rawWebhookUrl.replace("https://discordapp.com/", "https://discord.com/");

    const clampField = (val: string | undefined, fallback: string) => {
      const trimmed = (val || "").trim();
      return (trimmed || fallback).slice(0, 1024);
    };

    const fields = [
      { name: "👤 고객명", value: clampField(args.customerName, "미등록 고객"), inline: true },
      { name: "📞 발신번호", value: clampField(args.customerPhone, "미확인"), inline: true },
    ];
    if (args.productName || args.appliance) {
      fields.push({
        name: "📦 신청상품 / 가전",
        value: clampField([args.productName, args.appliance].filter(Boolean).join(" / "), "-"),
        inline: false,
      });
    }
    fields.push({
      name: "💬 답장 내용",
      value: clampField(args.message, "내용 없음"),
      inline: false,
    });

    const discordMessage = {
      embeds: [
        {
          title: args.matched
            ? "💬 고객 문자 답장이 도착했습니다!"
            : "💬 미등록 번호에서 문자 답장이 도착했습니다",
          color: args.matched ? 0xef4444 : 0xf59e0b,
          fields,
          footer: {
            text: `효원결합 문자 수신 알림 | 수신시간: ${new Date(Date.now() + 9 * 60 * 60 * 1000)
              .toISOString()
              .replace("T", " ")
              .slice(0, 19)} (KST)`,
          },
          timestamp: new Date().toISOString(),
        },
      ],
    };

    try {
      const res = await fetch(webhookUrl, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(discordMessage),
      });
      if (!res.ok) {
        const errorText = await res.text().catch(() => "");
        console.error(`Failed to send inbound SMS Discord notification (${res.status}):`, errorText);
      }
    } catch (err) {
      console.error("Failed to send inbound SMS Discord notification:", err);
    }
  },
});

// 구매동의서 발송 Action (회사폰 브릿지 / 알리고 자동 분기)
export const sendConsentSms = action({
  args: {
    inquiryId: v.id("inquiries"),
    customerName: v.string(),
    customerPhone: v.string(),
    productName: v.string(),
  },
  handler: async (ctx, args) => {
    const settings = await ctx.runQuery(api.settings.get);
    const smsConfig = (settings as any)?.sms;
    const provider = smsConfig?.provider || "aligo";

    const consentPageUrl = smsConfig?.consentPageUrl
      ? `${smsConfig.consentPageUrl}?id=${args.inquiryId}`
      : `https://hyowon-life.com/consent?id=${args.inquiryId}`;

    const defaultMessage = `[효원상조] {고객명}님, 결합제품 구매동의서가 도착했습니다.\n\n아래 링크를 클릭하여 동의서를 확인하고 서명해주세요.\n{동의서링크}\n\n문의: 1588-0883`;
    const messageTemplate = smsConfig?.consentMessage || defaultMessage;
    const message = messageTemplate
      .replace("{고객명}", args.customerName)
      .replace("{동의서링크}", consentPageUrl)
      .replace("{상품명}", args.productName);

    if (provider === "phone_bridge") {
      if (!smsConfig?.bridgeSecret) {
        throw new Error("회사폰 연동 보안키가 설정되지 않았습니다. 환경설정 > 문자 연동 설정을 확인해주세요.");
      }
      await ctx.runMutation(internal.sms.enqueuePhoneOutbox, {
        inquiryId: args.inquiryId,
        customerName: args.customerName,
        customerPhone: args.customerPhone,
        smsType: "구매동의서",
        title: "[효원상조] 구매동의서 안내",
        message,
      });
      await ctx.runMutation(api.inquiries.update, {
        id: args.inquiryId,
        consentStatus: "발송완료",
        consentSentDate: new Date(Date.now() + 9 * 60 * 60 * 1000).toISOString().split("T")[0],
      });
      return { success: true, message: "회사폰으로 동의서 문자 발송 요청을 전달했습니다." };
    }

    if (!hasAligoCredentials(smsConfig)) {
      throw new Error("SMS 설정이 완료되지 않았습니다. 환경설정 > 문자 연동 설정에서 정보를 입력해주세요.");
    }

    try {
      const sendRes = await sendViaAligoApi({
        apiKey: smsConfig.apiKey,
        userId: smsConfig.userId,
        sender: smsConfig.sender,
        receiver: args.customerPhone,
        title: "[효원상조] 구매동의서 안내",
        message,
        msgType: "LMS",
      });

      if (sendRes.ok) {
        await ctx.runMutation(api.inquiries.update, {
          id: args.inquiryId,
          consentStatus: "발송완료",
          consentSentDate: new Date(Date.now() + 9 * 60 * 60 * 1000).toISOString().split("T")[0],
        });
        await ctx.runMutation(internal.sms.logSms, {
          inquiryId: args.inquiryId,
          customerName: args.customerName,
          customerPhone: args.customerPhone,
          smsType: "구매동의서",
          title: "[효원상조] 구매동의서 안내",
          message,
          status: "성공",
        });
        return { success: true, message: "문자 발송이 완료되었습니다." };
      } else {
        const errMsg = sendRes.errorMessage || "알리고 발송 실패";
        await ctx.runMutation(internal.sms.logSms, {
          inquiryId: args.inquiryId,
          customerName: args.customerName,
          customerPhone: args.customerPhone,
          smsType: "구매동의서",
          title: "[효원상조] 구매동의서 안내",
          message,
          status: "실패",
          errorMessage: errMsg,
        });
        throw new Error(errMsg);
      }
    } catch (error: any) {
      if (!error.message?.startsWith("알리고 발송 실패:")) {
        await ctx.runMutation(internal.sms.logSms, {
          inquiryId: args.inquiryId,
          customerName: args.customerName,
          customerPhone: args.customerPhone,
          smsType: "구매동의서",
          title: "[효원상조] 구매동의서 안내",
          message,
          status: "실패",
          errorMessage: error.message || "알 수 없는 오류",
        });
      }
      throw new Error(`SMS 발송 중 오류: ${error.message}`);
    }
  },
});

// 테스트 발송
export const sendTestSms = action({
  args: {
    phone: v.string(),
  },
  handler: async (ctx, args) => {
    const settings = await ctx.runQuery(api.settings.get);
    const smsConfig = (settings as any)?.sms;
    const provider = smsConfig?.provider || "aligo";

    if (provider === "phone_bridge") {
      if (!smsConfig?.bridgeSecret) {
        return { success: false, message: "회사폰 연동 보안키를 먼저 설정 후 저장해주세요." };
      }
      await ctx.runMutation(internal.sms.enqueuePhoneOutbox, {
        customerPhone: args.phone,
        smsType: "테스트",
        title: "[효원상조] 연동 테스트",
        message: "[효원상조] 회사폰 문자 연동 테스트 메시지입니다.",
        senderName: "테스트",
      });
      return {
        success: true,
        message: "회사폰으로 실제 테스트 발송 요청을 보냈습니다! (미응답 시 알리고 자동 백업 발송)",
      };
    }

    if (!hasAligoCredentials(smsConfig)) {
      throw new Error("SMS 설정이 완료되지 않았습니다.");
    }

    try {
      const sendRes = await sendViaAligoApi({
        apiKey: smsConfig.apiKey,
        userId: smsConfig.userId,
        sender: smsConfig.sender,
        receiver: args.phone,
        message: "[효원상조] SMS 연동 테스트 메시지입니다.",
        msgType: "SMS",
        testMode: true,
      });

      if (sendRes.ok) {
        return { success: true, message: "테스트 발송 성공 (실제 발송되지 않음)" };
      } else {
        return { success: false, message: sendRes.errorMessage || "발송 실패" };
      }
    } catch (error: any) {
      return { success: false, message: `오류: ${error.message}` };
    }
  },
});

// 잔여 건수 조회
export const getRemainCount = action({
  args: {},
  handler: async (ctx) => {
    const settings = await ctx.runQuery(api.settings.get);
    const smsConfig = (settings as any)?.sms;

    if (!smsConfig || !smsConfig.apiKey || !smsConfig.userId) {
      return { success: false, remain: 0, message: "SMS 설정이 완료되지 않았습니다." };
    }

    const formData = new URLSearchParams();
    formData.append("key", smsConfig.apiKey);
    formData.append("user_id", smsConfig.userId);

    try {
      const response = await fetch("https://apis.aligo.in/remain/", {
        method: "POST",
        headers: {
          "Content-Type": "application/x-www-form-urlencoded",
        },
        body: formData.toString(),
      });

      const result = await response.json();

      if (String(result?.result_code) === "1") {
        return {
          success: true,
          remain: {
            sms: Number(result.SMS_CNT) || 0,
            lms: Number(result.LMS_CNT) || 0,
            mms: Number(result.MMS_CNT) || 0,
          },
          message: "조회 성공",
        };
      } else {
        return { success: false, remain: 0, message: result?.message || "조회 실패" };
      }
    } catch (error: any) {
      return { success: false, remain: 0, message: `오류: ${error.message}` };
    }
  },
});

export const sendCustomGuideSms = action({
  args: {
    inquiryId: v.optional(v.id("inquiries")),
    customerName: v.optional(v.string()),
    customerPhone: v.string(),
    smsType: v.optional(v.string()),
    senderName: v.optional(v.string()),
    title: v.string(),
    message: v.string(),
  },
  handler: async (ctx, args) => {
    const settings = await ctx.runQuery(api.settings.get);
    const smsConfig = (settings as any)?.sms;
    const provider = smsConfig?.provider || "aligo";

    const smsTitle = args.title || "[효원상조] 상품 안내";
    const smsType = args.smsType || "상품안내";

    if (provider === "phone_bridge") {
      if (!smsConfig?.bridgeSecret) {
        throw new Error(
          "회사폰 연동 보안키가 설정되지 않았습니다. 환경설정 > 문자 연동 설정에서 보안키를 저장해주세요."
        );
      }
      await ctx.runMutation(internal.sms.enqueuePhoneOutbox, {
        inquiryId: args.inquiryId,
        customerName: args.customerName,
        customerPhone: args.customerPhone,
        smsType,
        title: smsTitle,
        message: args.message,
        senderName: args.senderName,
      });
      if (args.inquiryId && smsType === "구독할인안내") {
        await ctx.runMutation(internal.sms.markLgDiscountSmsSent, {
          inquiryId: args.inquiryId,
          sentAt: Date.now(),
        });
      }
      return {
        success: true,
        message: "회사폰으로 문자 발송 요청을 전달했습니다. (절전·지연 시 알리고 자동 백업 발송)",
      };
    }

    if (!hasAligoCredentials(smsConfig)) {
      throw new Error("SMS 설정이 완료되지 않았습니다. 환경설정 > 문자 연동 설정에서 정보를 입력해주세요.");
    }

    try {
      const sendRes = await sendViaAligoApi({
        apiKey: smsConfig.apiKey,
        userId: smsConfig.userId,
        sender: smsConfig.sender,
        receiver: args.customerPhone,
        title: smsTitle,
        message: args.message,
        msgType: "LMS",
      });
      if (sendRes.ok) {
        await ctx.runMutation(internal.sms.logSms, {
          inquiryId: args.inquiryId,
          customerName: args.customerName,
          customerPhone: args.customerPhone,
          smsType,
          title: smsTitle,
          message: args.message,
          status: "성공",
          senderName: args.senderName,
        });
        if (args.inquiryId && smsType === "구독할인안내") {
          await ctx.runMutation(internal.sms.markLgDiscountSmsSent, {
            inquiryId: args.inquiryId,
            sentAt: Date.now(),
          });
        }
        return { success: true, message: "문자 발송이 완료되었습니다." };
      }
      const errMsg = sendRes.errorMessage || "알리고 발송 실패";
      await ctx.runMutation(internal.sms.logSms, {
        inquiryId: args.inquiryId,
        customerName: args.customerName,
        customerPhone: args.customerPhone,
        smsType,
        title: smsTitle,
        message: args.message,
        status: "실패",
        errorMessage: errMsg,
        senderName: args.senderName,
      });
      throw new Error(errMsg);
    } catch (error: any) {
      if (!error.message?.startsWith("알리고 발송 실패:")) {
        await ctx.runMutation(internal.sms.logSms, {
          inquiryId: args.inquiryId,
          customerName: args.customerName,
          customerPhone: args.customerPhone,
          smsType,
          title: smsTitle,
          message: args.message,
          status: "실패",
          errorMessage: error.message || "알 수 없는 오류",
          senderName: args.senderName,
        });
      }
      throw new Error(`SMS 발송 중 오류: ${error.message}`);
    }
  },
});

export const markLgDiscountSmsSent = internalMutation({
  args: {
    inquiryId: v.id("inquiries"),
    sentAt: v.number(),
  },
  handler: async (ctx, args) => {
    const existing = await ctx.db.get("inquiries", args.inquiryId);
    if (!existing) return null;
    await ctx.db.patch("inquiries", args.inquiryId, {
      lgDiscountSmsSentAt: args.sentAt,
      lgDiscountSmsSentCount: (existing.lgDiscountSmsSentCount ?? 0) + 1,
    });
    return null;
  },
});

export const sendLgAutoGuideSms = internalAction({
  args: {
    inquiryId: v.optional(v.id("inquiries")),
    customerName: v.string(),
    customerPhone: v.string(),
    appliance: v.optional(v.string()),
  },
  handler: async (ctx, args) => {
    const settings = await ctx.runQuery(api.settings.get);
    const smsConfig = (settings as any)?.sms;
    const provider = smsConfig?.provider || "aligo";

    const receiver = args.customerPhone.replace(/[^0-9]/g, "");
    if (receiver.length < 10) {
      return { success: false, skipped: true };
    }

    const templates = (settings as any)?.guideTemplates;
    const firstTemplate =
      Array.isArray(templates) && templates.length > 0
        ? templates[0]
        : DEFAULT_GUIDE_TEMPLATES[0];

    const safeName = args.customerName.trim() || "고객";
    const trimmedModel = (args.appliance || "").trim();
    const hasSpecificModel =
      Boolean(trimmedModel) &&
      trimmedModel !== "-" &&
      !trimmedModel.includes("고민 중") &&
      trimmedModel !== "가전 선택 전" &&
      !trimmedModel.includes("제품선택");
    const safeModel = hasSpecificModel ? trimmedModel : "LG 가전구독";

    const message = String(firstTemplate.content || "")
      .replaceAll("{고객명}", safeName)
      .replaceAll("{모델명}", safeModel);

    if (!message.trim()) {
      return { success: false, skipped: true };
    }

    if (provider === "phone_bridge" && smsConfig?.bridgeSecret) {
      await ctx.runMutation(internal.sms.enqueuePhoneOutbox, {
        inquiryId: args.inquiryId,
        customerName: args.customerName,
        customerPhone: args.customerPhone,
        smsType: "자동안내",
        title: "[효원상조 × LG가전구독] 상품 안내",
        message,
        senderName: "자동발송",
      });
      return { success: true, queued: true };
    }

    if (!hasAligoCredentials(smsConfig)) {
      return { success: false, skipped: true };
    }

    try {
      const sendRes = await sendViaAligoApi({
        apiKey: smsConfig.apiKey,
        userId: smsConfig.userId,
        sender: smsConfig.sender,
        receiver,
        title: "[효원상조 × LG가전구독] 상품 안내",
        message,
        msgType: "LMS",
      });
      await ctx.runMutation(internal.sms.logSms, {
        inquiryId: args.inquiryId,
        customerName: args.customerName,
        customerPhone: args.customerPhone,
        smsType: "자동안내",
        title: "[효원상조 × LG가전구독] 상품 안내",
        message,
        status: sendRes.ok ? "성공" : "실패",
        errorMessage: sendRes.ok ? undefined : sendRes.errorMessage,
        senderName: "자동발송",
      });
      return { success: sendRes.ok, result: sendRes.raw };
    } catch (error: any) {
      console.error("sendLgAutoGuideSms failed:", error);
      await ctx.runMutation(internal.sms.logSms, {
        inquiryId: args.inquiryId,
        customerName: args.customerName,
        customerPhone: args.customerPhone,
        smsType: "자동안내",
        title: "[효원상조 × LG가전구독] 상품 안내",
        message,
        status: "실패",
        errorMessage: error?.message || "알 수 없는 오류",
        senderName: "자동발송",
      });
      return { success: false, error: error?.message };
    }
  },
});

export const sendLgOfficialApplicationAutoSms = internalAction({
  args: {
    inquiryId: v.optional(v.id("inquiries")),
    customerName: v.string(),
    customerPhone: v.string(),
    receiptNo: v.string(),
    productName: v.string(),
    sku: v.string(),
    months: v.number(),
    careCycle: v.string(),
    careType: v.string(),
    hyowonMonthly: v.number(),
    sameAsContractor: v.optional(v.boolean()),
    recipientName: v.optional(v.string()),
    recipientPhone: v.optional(v.string()),
    deliveryAddress: v.string(),
    oldAppliancePickup: v.boolean(),
    applyType: v.optional(v.union(v.literal("consult"), v.literal("direct"))),
  },
  handler: async (ctx, args) => {
    const settings = await ctx.runQuery(api.settings.get);
    const smsConfig = (settings as any)?.sms;
    const provider = smsConfig?.provider || "aligo";

    const receiver = args.customerPhone.replace(/[^0-9]/g, "");
    if (receiver.length < 10 || /^0100{8}$/.test(receiver)) {
      return { success: false, skipped: true, reason: "invalid_or_mock_phone" };
    }

    const safeName = args.customerName.trim() || "고객";
    const termLabel = args.months === 60 ? "5년(60개월)" : args.months === 72 ? "6년(72개월)" : `${args.months}개월`;
    const optionParts = [termLabel, args.careCycle || "-", args.careType || ""].filter(Boolean);
    const isConsultApply = args.applyType === "consult";
    const applyTypeLabel = isConsultApply ? "상담받고 신청하기" : "상담없이 다이렉트 접수";
    const title = isConsultApply
      ? "[효원상조 회원전용 LG 가전구독] 상담 신청 완료 안내"
      : "[효원상조 회원전용 LG 가전구독] 신청 완료 안내";
    const message = [
      title,
      "",
      `${safeName}님, 안녕하세요.`,
      isConsultApply
        ? "효원상조 회원전용 LG 가전구독 상담 신청이 완료되어 안내드립니다."
        : "효원상조 회원전용 LG 가전구독 신청이 완료되어 안내드립니다.",
      "",
      "▶ 접수 정보",
      `· 접수번호: ${args.receiptNo}`,
      `· 접수 구분: ${applyTypeLabel}`,
      `· 제품명: ${args.productName} (${args.sku})`,
      `· 구독 조건: ${optionParts.join(" · ")}`,
      `· 월 구독료: 월 ${args.hyowonMonthly.toLocaleString("ko-KR")}원 (회원 전용 10% 할인가)`,
      ...(args.sameAsContractor === false && args.recipientName
        ? [`· 설치자(인수자): ${args.recipientName} (${args.recipientPhone || "-"})`]
        : []),
      `· 배송지: ${args.deliveryAddress}`,
      `· 폐가전 수거: ${args.oldAppliancePickup ? "수거 요청" : "미요청"}`,
      "",
      "▶ 앞으로 이렇게 진행돼요",
      isConsultApply
        ? "1. 전문 상담 안내: 신청 당일 또는 다음 날 효원상조 전담 상담사가 연락드려 제품·조건·할인 혜택을 안내드립니다."
        : "1. 해피콜 안내: 신청 당일 또는 다음 날 LG전자 고객센터(1544-7777)에서 전화드립니다.",
      "2. 통화 녹취 계약: 제품·요금·계약 조건을 확인하신 후 녹취로 계약이 진행됩니다. (신용 심사 기준 미달 시 청약이 어려울 수 있습니다.)",
      "3. 희망일 배송: 계약 완료 후 원하시는 배송일과 설치 일정을 맞춰 방문드립니다.",
      "",
      "※ 본 문자는 신청 접수 확인용이며, 최종 계약은 해피콜 통화 완료 시 확정됩니다.",
    ].join("\n");

    if (provider === "phone_bridge" && smsConfig?.bridgeSecret) {
      await ctx.runMutation(internal.sms.enqueuePhoneOutbox, {
        inquiryId: args.inquiryId,
        customerName: args.customerName,
        customerPhone: args.customerPhone,
        smsType: "자동안내",
        title,
        message,
        senderName: "자동발송",
      });
      return { success: true, queued: true };
    }

    if (!hasAligoCredentials(smsConfig)) {
      return { success: false, skipped: true, reason: "no_aligo_credentials" };
    }

    try {
      const sendRes = await sendViaAligoApi({
        apiKey: smsConfig.apiKey,
        userId: smsConfig.userId,
        sender: smsConfig.sender,
        receiver,
        title,
        message,
        msgType: "LMS",
      });
      await ctx.runMutation(internal.sms.logSms, {
        inquiryId: args.inquiryId,
        customerName: args.customerName,
        customerPhone: args.customerPhone,
        smsType: "자동안내",
        title,
        message,
        status: sendRes.ok ? "성공" : "실패",
        errorMessage: sendRes.ok ? undefined : sendRes.errorMessage,
        senderName: "자동발송",
      });
      return { success: sendRes.ok, result: sendRes.raw };
    } catch (error: any) {
      console.error("sendLgOfficialApplicationAutoSms failed:", error);
      await ctx.runMutation(internal.sms.logSms, {
        inquiryId: args.inquiryId,
        customerName: args.customerName,
        customerPhone: args.customerPhone,
        smsType: "자동안내",
        title,
        message,
        status: "실패",
        errorMessage: error?.message || "알 수 없는 오류",
        senderName: "자동발송",
      });
      return { success: false, error: error?.message };
    }
  },
});

export const sendLgSpecialConfirmSms = internalAction({
  args: {
    inquiryId: v.optional(v.id("inquiries")),
    customerName: v.string(),
    customerPhone: v.string(),
    appliance: v.optional(v.string()),
  },
  handler: async (ctx, args) => {
    const settings = await ctx.runQuery(api.settings.get);
    const smsConfig = (settings as any)?.sms;
    const provider = smsConfig?.provider || "aligo";
    const companyPhone = String((settings as any)?.footer?.phone || "").trim();

    const receiver = args.customerPhone.replace(/[^0-9]/g, "");
    if (receiver.length < 10 || /^0100{8}$/.test(receiver)) {
      return { success: false, skipped: true, reason: "invalid_or_mock_phone" };
    }

    const safeName = args.customerName.trim() || "고객";
    const safeAppliance = (args.appliance || "").trim() || "LG 가전구독";
    const title = "[LG전자구독 공식총판] 할인문자 신청 완료 안내";
    const lines = [
      title,
      "",
      `${safeName}님, 안녕하세요.`,
      "LG 가전구독 특별할인가 문자 안내 신청이 정상 접수되었습니다.",
      "",
      "▶ 신청 정보",
      `· 관심 가전: ${safeAppliance}`,
      "",
      "▶ 안내 예정",
      "담당자가 확인 후 특별할인가 확인 링크를 문자로 빠르게 보내드리겠습니다.",
      "",
      "※ 본 문자는 신청 접수 확인용이며, 계약이나 결제가 진행되지 않습니다.",
    ];
    if (companyPhone) {
      lines.push(`문의: ${companyPhone}`);
    }
    const message = lines.join("\n");

    if (provider === "phone_bridge" && smsConfig?.bridgeSecret) {
      await ctx.runMutation(internal.sms.enqueuePhoneOutbox, {
        inquiryId: args.inquiryId,
        customerName: args.customerName,
        customerPhone: args.customerPhone,
        smsType: "자동안내",
        title,
        message,
        senderName: "자동발송",
      });
      return { success: true, queued: true };
    }

    if (!hasAligoCredentials(smsConfig)) {
      return { success: false, skipped: true, reason: "no_aligo_credentials" };
    }

    try {
      const sendRes = await sendViaAligoApi({
        apiKey: smsConfig.apiKey,
        userId: smsConfig.userId,
        sender: smsConfig.sender,
        receiver,
        title,
        message,
        msgType: "LMS",
      });
      await ctx.runMutation(internal.sms.logSms, {
        inquiryId: args.inquiryId,
        customerName: args.customerName,
        customerPhone: args.customerPhone,
        smsType: "자동안내",
        title,
        message,
        status: sendRes.ok ? "성공" : "실패",
        errorMessage: sendRes.ok ? undefined : sendRes.errorMessage,
        senderName: "자동발송",
      });
      return { success: sendRes.ok, result: sendRes.raw };
    } catch (error: any) {
      console.error("sendLgSpecialConfirmSms failed:", error);
      await ctx.runMutation(internal.sms.logSms, {
        inquiryId: args.inquiryId,
        customerName: args.customerName,
        customerPhone: args.customerPhone,
        smsType: "자동안내",
        title,
        message,
        status: "실패",
        errorMessage: error?.message || "알 수 없는 오류",
        senderName: "자동발송",
      });
      return { success: false, error: error?.message };
    }
  },
});
