import { action, internalAction, internalMutation, mutation, query, MutationCtx, QueryCtx } from "./_generated/server";
import { v } from "convex/values";
import { internal } from "./_generated/api";
import { Doc, Id } from "./_generated/dataModel";
import { formatKoreanPhone } from "./sms";

export function normalizeInquiryPhoneDigits(raw?: string | null): string {
  const digits = (raw || "").replace(/\D/g, "");
  if (digits.startsWith("82") && digits.length >= 11) {
    return `0${digits.slice(2)}`;
  }
  return digits;
}

/**
 * 이름 비교용 기본 성명 정규화 (괄호/대괄호 메모 태그 및 공백 제거)
 * 예: "김지훈(no상조)" -> "김지훈", "이지훈" -> "이지훈" (서로 불일치 보장)
 */
export function normalizeBaseName(raw?: string | null): string {
  return (raw || "")
    .replace(/\([^)]*\)/g, "")
    .replace(/\[[^\]]*\]/g, "")
    .replace(/\s+/g, "")
    .trim();
}

/**
 * 성명(괄호 메모 제외 기본 성명) + 휴대폰 숫자로 기존 어드민 고객관리(source !== "lg_official_member")
 * 행을 조회합니다. 동일 연락처를 쓰는 다른 이름(예: "이지훈")은 절대 매칭하지 않습니다.
 */
export async function findMatchingAdminInquiries(
  ctx: QueryCtx | MutationCtx,
  name: string,
  phone: string
): Promise<Doc<"inquiries">[]> {
  const trimmedName = (name || "").trim();
  const baseName = normalizeBaseName(trimmedName);
  const phoneDigits = normalizeInquiryPhoneDigits(phone);
  if (!baseName || trimmedName === "비회원" || baseName === "비회원" || phoneDigits.length < 10) {
    return [];
  }

  const candidateMap = new Map<string, Doc<"inquiries">>();
  const addAll = (rows: Doc<"inquiries">[]) => {
    for (const row of rows) {
      candidateMap.set(String(row._id), row);
    }
  };

  addAll(
    await ctx.db
      .query("inquiries")
      .withIndex("by_name", (q) => q.eq("name", trimmedName))
      .order("desc")
      .take(50)
  );

  const phoneVariants = new Set<string>();
  const formattedPhone = formatKoreanPhone(phone);
  if (formattedPhone) phoneVariants.add(formattedPhone);
  const trimmedPhone = (phone || "").trim();
  if (trimmedPhone) phoneVariants.add(trimmedPhone);
  if (phoneDigits) phoneVariants.add(phoneDigits);

  for (const phoneKey of phoneVariants) {
    addAll(
      await ctx.db
        .query("inquiries")
        .withIndex("by_phone", (q) => q.eq("phone", phoneKey))
        .order("desc")
        .take(50)
    );
  }

  return Array.from(candidateMap.values())
    .filter(
      (row) =>
        row.source !== "lg_official_member" &&
        row.source !== "lg_only_subscription" &&
        normalizeInquiryPhoneDigits(row.phone) === phoneDigits &&
        normalizeBaseName(row.name) === baseName
    )
    .sort((a, b) => (b.createdAt || 0) - (a.createdAt || 0));
}

/**
 * 효원 회원전용(구독할인) 신청 고객이 기존 어드민 고객관리(source !== "lg_official_member")에
 * 이미 등록된 고객인지 이름 + 휴대폰 숫자로 대조하고, 일치 시 기존 행의 lgSubscribeConsult를 "네"로 갱신합니다.
 */
export async function matchAndMarkExistingAdminMember(
  ctx: MutationCtx,
  name: string,
  phone: string,
  loginMemberType?: "guest" | "admin_member" | "hyowon_member"
): Promise<{
  memberType: "admin_member" | "hyowon_existing" | "guest";
  linkedInquiryId?: Id<"inquiries">;
  markedCount: number;
}> {
  const matched = await findMatchingAdminInquiries(ctx, name, phone);

  if (matched.length === 0) {
    return {
      memberType: loginMemberType === "guest" ? "guest" : "hyowon_existing",
      markedCount: 0,
    };
  }

  for (const row of matched) {
    if (row.lgSubscribeConsult !== "네") {
      await ctx.db.patch("inquiries", row._id, {
        lgSubscribeConsult: "네",
        updatedAt: Date.now(),
      });
    }
  }

  const preferred = matched.find((row) => !isLgCareInquiry(row)) ?? matched[0];

  return {
    memberType: "admin_member",
    linkedInquiryId: preferred._id,
    markedCount: matched.length,
  };
}

const isLgCareInquiry = (fields: {
  source?: string;
  productName?: string;
  appliance?: string;
  isLgCare?: boolean;
}) => {
  if (
    fields.source === "lg_only_subscription" ||
    fields.source === "lg_official_member"
  ) {
    return false;
  }
  const productName = fields.productName || "";
  const appliance = fields.appliance || "";
  if (
    productName.includes("리빙144") ||
    productName.includes("스페셜299") ||
    productName.includes("신한카드")
  ) {
    return false;
  }
  return (
    Boolean(fields.isLgCare) ||
    fields.source === "lg_care" ||
    productName.includes("LG구독") ||
    productName.includes("구독144") ||
    productName.includes("LG가전구독") ||
    productName.includes("LG가전 구독") ||
    productName.includes("LG가전 구독 할인 전용") ||
    productName.includes("할인코드") ||
    appliance.includes("할인코드") ||
    (productName.startsWith("LG") && !productName.includes("("))
  );
};

// Create a new inquiry
export const create = mutation({
  args: {
    name: v.string(),
    phone: v.string(),
    productName: v.string(),
    message: v.optional(v.string()),
    channelId: v.optional(v.string()),
    gender: v.optional(v.string()),
    birth: v.optional(v.string()),
    zipCode: v.optional(v.string()),
    address: v.optional(v.string()),
    detailAddress: v.optional(v.string()),
    account: v.optional(v.string()),
    appliance: v.optional(v.string()),
    supplier: v.optional(v.string()),
    subscriptionPeriod: v.optional(v.string()),
    careCycle: v.optional(v.string()),
    careType: v.optional(v.string()),
    status: v.optional(v.string()),
    source: v.optional(v.string()),
    inflow: v.optional(v.string()),
    trafficChannel: v.optional(v.string()),
    trafficLabel: v.optional(v.string()),
    utmSource: v.optional(v.string()),
    utmMedium: v.optional(v.string()),
    utmCampaign: v.optional(v.string()),
    utmContent: v.optional(v.string()),
    utmTerm: v.optional(v.string()),
    referrer: v.optional(v.string()),
    deviceType: v.optional(v.string()),
    // Compatibility fields for various landing forms
    subdomain: v.optional(v.string()),
    callTime: v.optional(v.string()),
    landingPath: v.optional(v.string()),
    memo: v.optional(v.string()),
    selectedGift: v.optional(v.string()),
    selectedGiftId: v.optional(v.string()),
    lgSubscribeConsult: v.optional(v.string()),
    loginMemberType: v.optional(
      v.union(v.literal("guest"), v.literal("admin_member"), v.literal("hyowon_member"))
    ),
    // Idempotency & anonymous landing ad attribution refs (all optional, backwards compatible)
    requestKey: v.optional(v.string()),
    landingId: v.optional(v.id("landings")),
    adSessionRef: v.optional(v.string()),
    adBrowserRef: v.optional(v.string()),
    adTouchId: v.optional(v.id("landing_ad_touches")),
    adAttributionKey: v.optional(v.string()),
  },
  handler: async (ctx, args) => {
    // Idempotency guard: if caller supplies requestKey, never create duplicate CRM rows or duplicate SMS/Discord alerts.
    if (args.requestKey && args.requestKey.trim()) {
      const existingByKey = await ctx.db
        .query("inquiries")
        .withIndex("by_requestKey", (q) => q.eq("requestKey", args.requestKey!.trim()))
        .first();
      if (existingByKey) {
        return existingByKey._id;
      }
    }
    const effectiveChannelId = args.channelId || args.subdomain;
    
    // Compose clean message if extra fields are provided
    let combinedMessage = args.message || args.memo || "";
    if (args.selectedGift && !combinedMessage.includes(args.selectedGift)) {
      combinedMessage = combinedMessage ? `🎁 선택 사은품: ${args.selectedGift} | ${combinedMessage}` : `🎁 선택 사은품: ${args.selectedGift}`;
    }
    if (args.callTime && !combinedMessage.includes(args.callTime)) {
      combinedMessage = combinedMessage ? `${combinedMessage} | 희망시간: ${args.callTime}` : `희망시간: ${args.callTime}`;
    }
    if (args.landingPath && !combinedMessage.includes(args.landingPath)) {
      combinedMessage = combinedMessage ? `${combinedMessage} | 유입경로: ${args.landingPath}` : `유입경로: ${args.landingPath}`;
    }

    const formattedPhone = formatKoreanPhone(args.phone);
    const insertData: Record<string, any> = {
      name: args.name,
      phone: formattedPhone,
      productName: args.productName,
      status: "대기",
      createdAt: Date.now(),
    };

    if (combinedMessage) insertData.message = combinedMessage;
    if (effectiveChannelId) insertData.channelId = effectiveChannelId;
    if (args.gender) insertData.gender = args.gender;
    if (args.birth) insertData.birth = args.birth;
    if (args.zipCode) insertData.zipCode = args.zipCode;
    if (args.address) insertData.address = args.address;
    if (args.detailAddress) insertData.detailAddress = args.detailAddress;
    if (args.account) insertData.account = args.account;
    if (args.appliance) insertData.appliance = args.appliance;
    if (isLgCareInquiry({ source: args.source, productName: args.productName, appliance: args.appliance })) {
      insertData.supplier = "라이프앤조이";
    } else if (args.supplier) {
      insertData.supplier = args.supplier;
    }
    if (args.subscriptionPeriod) insertData.subscriptionPeriod = args.subscriptionPeriod;
    if (args.careCycle) insertData.careCycle = args.careCycle;
    if (args.careType) insertData.careType = args.careType;
    if (args.selectedGift) insertData.selectedGift = args.selectedGift;
    if (args.selectedGiftId) insertData.selectedGiftId = args.selectedGiftId;
    if (args.lgSubscribeConsult) insertData.lgSubscribeConsult = args.lgSubscribeConsult;
    if (args.source) insertData.source = args.source;
    if (args.inflow) {
      insertData.inflow = args.inflow;
    } else if (args.source === "direct") {
      insertData.inflow = "direct";
    } else if (args.source === "daangn") {
      insertData.inflow = "daangn";
    } else {
      insertData.inflow = "landing";
    }

    if (args.trafficChannel) insertData.trafficChannel = args.trafficChannel;
    if (args.trafficLabel) insertData.trafficLabel = args.trafficLabel;
    else if (insertData.inflow === "daangn") {
      insertData.trafficChannel = "daangn_ad";
      insertData.trafficLabel = "당근 리드폼";
    }
    if (args.utmSource) insertData.utmSource = args.utmSource;
    if (args.utmMedium) insertData.utmMedium = args.utmMedium;
    if (args.utmCampaign) insertData.utmCampaign = args.utmCampaign;
    if (args.utmContent) insertData.utmContent = args.utmContent;
    if (args.utmTerm) insertData.utmTerm = args.utmTerm;
    if (args.referrer) insertData.referrer = args.referrer;
    if (args.deviceType) insertData.deviceType = args.deviceType;
    if (args.requestKey && args.requestKey.trim()) insertData.requestKey = args.requestKey.trim();
    if (args.adSessionRef) insertData.adSessionRef = args.adSessionRef;
    if (args.adBrowserRef) insertData.adBrowserRef = args.adBrowserRef;
    if (args.adTouchId) insertData.adTouchId = args.adTouchId;
    if (args.adAttributionKey) insertData.adAttributionKey = args.adAttributionKey;

    // Resolve server-authoritative landingId from provided landingId or normalized landingPath
    if (args.landingId) {
      const foundLanding = await ctx.db.get("landings", args.landingId);
      if (foundLanding) insertData.landingId = foundLanding._id;
    } else if (args.landingPath) {
      const targetNorm = args.landingPath.split("?")[0].split("#")[0].toLowerCase().replace(/\/+$/, "") || "/";
      const allLandings = await ctx.db.query("landings").take(200);
      const matchedLanding = allLandings.find((l) => {
        const lp = (l.path || "/").split("?")[0].split("#")[0].toLowerCase().replace(/\/+$/, "") || "/";
        return lp === targetNorm;
      });
      if (matchedLanding) insertData.landingId = matchedLanding._id;
    }

    let discountMemberType: "admin_member" | "hyowon_existing" | "guest" | undefined;
    if (args.source === "lg_official_member") {
      const match = await matchAndMarkExistingAdminMember(
        ctx,
        args.name,
        formattedPhone,
        args.loginMemberType
      );
      discountMemberType = match.memberType;
      insertData.lgDiscountMemberType = match.memberType;
      if (match.linkedInquiryId) {
        insertData.linkedInquiryId = match.linkedInquiryId;
      }
      if (!args.trafficLabel) {
        insertData.trafficLabel =
          match.memberType === "admin_member"
            ? "효원 회원전용 (어드민 고객)"
            : match.memberType === "guest"
              ? "효원 회원전용 (비회원 고객)"
              : "효원 회원전용 (기존 효원고객)";
      }
    } else if (args.source === "lg_only_subscription") {
      const memberType: "admin_member" | "hyowon_existing" | "guest" =
        args.loginMemberType === "guest"
          ? "guest"
          : args.loginMemberType === "admin_member"
            ? "admin_member"
            : "hyowon_existing";
      discountMemberType = memberType;
      insertData.lgDiscountMemberType = memberType;
      if (!args.trafficLabel) {
        insertData.trafficLabel =
          memberType === "admin_member"
            ? "only구독 (어드민 고객)"
            : memberType === "guest"
              ? "only구독 (비회원 고객)"
              : "only구독 (기존 효원고객)";
      }
    }

    const id = await ctx.db.insert("inquiries", insertData as any);

    // Add channel name to discord notification if available
    let channelName = "기본";
    if (effectiveChannelId) {
        const channel = await ctx.db
            .query("channels")
            .filter((q) => q.eq(q.field("subdomain"), effectiveChannelId))
            .first();
        if (channel) channelName = channel.channelName;
    }

    await ctx.scheduler.runAfter(0, internal.inquiries.sendDiscordNotification, {
      name: args.name,
      phone: args.phone,
      productName: args.productName,
      message: `${
        discountMemberType === "admin_member"
          ? "[어드민 고객 · 기존 고객관리 LG구독10% '네' 자동 반영]\n"
          : discountMemberType === "guest"
            ? "[비회원 고객]\n"
            : discountMemberType === "hyowon_existing"
              ? "[기존 효원고객]\n"
              : ""
      }${combinedMessage || ""}`.trim() || undefined,
      channelName: channelName,
      trafficLabel: insertData.trafficLabel || undefined,
    });

    const isLgSpecialRequest =
      args.source === "lg_only_subscription" &&
      insertData.inflow === "landing" &&
      (args.landingPath === "/lg-special" ||
        args.trafficChannel === "lg_special" ||
        String(args.productName || "").includes("[LG특별할인전]"));

    if (isLgSpecialRequest) {
      await ctx.scheduler.runAfter(0, internal.sms.sendLgSpecialConfirmSms, {
        inquiryId: id,
        customerName: args.name,
        customerPhone: args.phone,
        appliance: args.appliance,
      });
    } else if (
      insertData.inflow !== "direct" &&
      isLgCareInquiry({ source: args.source, productName: args.productName, appliance: args.appliance })
    ) {
      await ctx.scheduler.runAfter(0, internal.sms.sendLgAutoGuideSms, {
        inquiryId: id,
        customerName: args.name,
        customerPhone: args.phone,
        appliance: args.appliance,
      });
    }
    return id;
  },
});

const clampDiscordField = (val: string | undefined, fallback: string) => {
  const trimmed = (val || "").trim();
  return (trimmed || fallback).slice(0, 1024);
};

const getKstTimestampLabel = () =>
  new Date(Date.now() + 9 * 60 * 60 * 1000)
    .toISOString()
    .replace("T", " ")
    .slice(0, 19);

const postDiscordEmbed = async (embed: Record<string, unknown>) => {
  const rawWebhookUrl = process.env.DISCORD_WEBHOOK_URL;
  if (!rawWebhookUrl) {
    console.error("DISCORD_WEBHOOK_URL is not configured");
    return;
  }
  const webhookUrl = rawWebhookUrl.replace("https://discordapp.com/", "https://discord.com/");

  const res = await fetch(webhookUrl, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ embeds: [embed] }),
  });

  if (!res.ok) {
    const errorText = await res.text().catch(() => "");
    console.error(`Discord webhook failed (${res.status}):`, errorText);
    throw new Error(`Discord webhook failed (${res.status}): ${errorText}`);
  }
};

export const sendDiscordNotification = internalAction({
  args: {
    name: v.string(),
    phone: v.string(),
    productName: v.string(),
    message: v.optional(v.string()),
    channelName: v.optional(v.string()),
    trafficLabel: v.optional(v.string()),
  },
  handler: async (ctx, args) => {
    const fields = [
      { name: "👤 성함", value: clampDiscordField(args.name, "미입력"), inline: true },
      { name: "📞 연락처", value: clampDiscordField(args.phone, "미입력"), inline: true },
      { name: "🏢 유입 채널", value: clampDiscordField(args.channelName, "기본"), inline: true },
    ];
    if (args.trafficLabel?.trim()) {
      fields.push({ name: "🧭 상세 유입경로", value: clampDiscordField(args.trafficLabel, "-"), inline: true });
    }
    fields.push(
      { name: "📦 신청 상품", value: clampDiscordField(args.productName, "미지정"), inline: false },
      { name: "💬 문의 내용", value: clampDiscordField(args.message, "내용 없음"), inline: false },
    );

    await postDiscordEmbed({
      title: "🔔 새로운 상담 신청이 접수되었습니다!",
      color: 0x3182F6,
      fields,
      footer: { text: `효원결합 상담 관리 시스템 | 접수시간: ${getKstTimestampLabel()} (KST)` },
      timestamp: new Date().toISOString(),
    });
  },
});

export const sendContractProgressDiscordNotification = internalAction({
  args: {
    name: v.string(),
    phone: v.string(),
    productName: v.string(),
    appliance: v.optional(v.string()),
    account: v.optional(v.string()),
    channelName: v.optional(v.string()),
    previousStatus: v.optional(v.string()),
    latestMemo: v.optional(v.string()),
  },
  handler: async (_ctx, args) => {
    const fields = [
      { name: "👤 성함", value: clampDiscordField(args.name, "미입력"), inline: true },
      { name: "📞 연락처", value: clampDiscordField(args.phone, "미입력"), inline: true },
      { name: "🏢 유입 채널", value: clampDiscordField(args.channelName, "본사"), inline: true },
      { name: "📦 신청 상품", value: clampDiscordField(args.productName, "미지정"), inline: false },
    ];

    const applianceAccount = [args.appliance, args.account].filter(Boolean).join(" / ");
    if (applianceAccount) {
      fields.push({ name: "🔌 가전 / 구좌", value: clampDiscordField(applianceAccount, "-"), inline: false });
    }

    fields.push({
      name: "🔄 상태 변경",
      value: `${clampDiscordField(args.previousStatus, "미지정")} → **계약진행**`,
      inline: false,
    });

    if (args.latestMemo?.trim()) {
      fields.push({ name: "📝 최근 메모", value: clampDiscordField(args.latestMemo, "-"), inline: false });
    }

    await postDiscordEmbed({
      title: "🎉 고객 상태가 [계약진행]으로 변경되었습니다!",
      color: 0x10B981,
      fields,
      footer: { text: `효원결합 상담 관리 시스템 | 변경시간: ${getKstTimestampLabel()} (KST)` },
      timestamp: new Date().toISOString(),
    });
  },
});

// Admin: Get all inquiries with optional channel filter
export const list = query({
  args: { 
    channelId: v.optional(v.string()),
    channelIds: v.optional(v.array(v.string())),
  },
  handler: async (ctx, args) => {
    let query = ctx.db.query("inquiries").order("desc");

    if (args.channelIds && args.channelIds.length > 0) {
        // If multiple IDs provided (Parent-Child hierarchy)
        const allInquiries = await query.collect();
        return allInquiries.filter(i => args.channelIds!.includes(i.channelId || '본사'));
    }

    if (args.channelId) {
        if (args.channelId === 'default' || args.channelId === '본사') {
            return await query
                .filter((q) => q.or(
                    q.eq(q.field("channelId"), undefined),
                    q.eq(q.field("channelId"), "본사"),
                    q.eq(q.field("channelId"), "default")
                ))
                .collect();
        }
        return await query
            .filter((q) => q.eq(q.field("channelId"), args.channelId))
            .collect();
    }
    
    return await query.collect();
  },
});


export const update = mutation({
  args: {
    id: v.id("inquiries"),
    name: v.optional(v.string()),
    phone: v.optional(v.string()),
    status: v.optional(v.string()),
    gender: v.optional(v.string()),
    birth: v.optional(v.string()),
    zipCode: v.optional(v.string()),
    address: v.optional(v.string()),
    detailAddress: v.optional(v.string()),
    newRegDate: v.optional(v.string()),
    cardPaymentDate: v.optional(v.string()),
    purchaseConsentDate: v.optional(v.string()),
    sangjoContractDate: v.optional(v.string()),
    rentalContractDate: v.optional(v.string()),
    cancelDate: v.optional(v.string()),
    terminationDate: v.optional(v.string()),
    deliveryDate: v.optional(v.string()),
    consentStatus: v.optional(v.string()),
    consentFileUrl: v.optional(v.string()),
    consentSentDate: v.optional(v.string()),
    note: v.optional(v.string()),
    account: v.optional(v.string()),
    appliance: v.optional(v.string()),
    supplier: v.optional(v.string()),
    subscriptionPeriod: v.optional(v.string()),
    careCycle: v.optional(v.string()),
    careType: v.optional(v.string()),
    memoHistory: v.optional(v.array(
      v.object({
        date: v.string(),
        status: v.string(),
        memo: v.string(),
        writer: v.optional(v.string())
      })
    )),
    productName: v.optional(v.string()),
    channelId: v.optional(v.string()),
    source: v.optional(v.string()),
    inflow: v.optional(v.string()),
    lgSubscribeConsult: v.optional(v.string()),
    lgSubscribeStatus: v.optional(v.string()),
    lgSubscribeModel: v.optional(v.string()),
    lgSubscribeProduct: v.optional(
      v.union(
        v.null(),
        v.object({
          name: v.string(),
          model: v.string(),
          category: v.optional(v.string()),
          thumbnail: v.optional(v.string()),
          regularPrice5Year: v.optional(v.number()),
          discountPrice5Year: v.optional(v.number()),
          regularPrice6Year: v.optional(v.number()),
          discountPrice6Year: v.optional(v.number()),
          careService: v.optional(v.string()),
          refUrl: v.optional(v.string()),
        })
      )
    ),
    lgOfficialSummary: v.optional(v.any()),
    bsonSyncDisabled: v.optional(v.boolean()),
  },
  handler: async (ctx, args) => {
    const { id, ...updates } = args;
    const existing = updates.status !== undefined ? await ctx.db.get(id) : null;

    if (updates.phone !== undefined) {
      updates.phone = formatKoreanPhone(updates.phone);
    }
    if (updates.lgSubscribeProduct === null) {
      (updates as any).lgSubscribeProduct = undefined;
    }
    await ctx.db.patch(id, { ...updates, updatedAt: Date.now() });

    if (updates.status !== undefined && existing) {
      const prevStatus = (existing.status || "").trim();
      const nextStatus = updates.status.trim();
      if (nextStatus === "계약진행" && prevStatus !== "계약진행") {
        const effectiveChannelId = updates.channelId ?? existing.channelId;
        let channelName = "본사";
        if (effectiveChannelId && effectiveChannelId !== "본사" && effectiveChannelId !== "default") {
          const channel = await ctx.db
            .query("channels")
            .withIndex("by_subdomain", (q) => q.eq("subdomain", effectiveChannelId))
            .first();
          channelName = channel?.channelName || effectiveChannelId;
        }

        const memoList = updates.memoHistory ?? existing.memoHistory;
        const latestMemo =
          memoList && memoList.length > 0 ? memoList[memoList.length - 1]?.memo : undefined;

        await ctx.scheduler.runAfter(0, internal.inquiries.sendContractProgressDiscordNotification, {
          name: updates.name ?? existing.name,
          phone: updates.phone ?? existing.phone,
          productName: updates.productName ?? existing.productName,
          appliance: updates.appliance ?? existing.appliance,
          account: updates.account ?? existing.account,
          channelName,
          previousStatus: prevStatus || undefined,
          latestMemo,
        });
      }
    }
  },
});

export const remove = mutation({
  args: { id: v.id("inquiries") },
  handler: async (ctx, args) => {
    await ctx.db.delete(args.id);
  },
});

// 동의서 페이지용 - ID로 단건 조회 (공개)
export const getById = query({
  args: { id: v.id("inquiries") },
  handler: async (ctx, args) => {
    const doc = await ctx.db.get(args.id);
    if (!doc) return null;
    // 고객에게 필요한 정보만 반환 (보안)
    return {
      _id: doc._id,
      name: doc.name,
      phone: doc.phone,
      productName: doc.productName,
      account: doc.account,
      appliance: doc.appliance,
      consentStatus: doc.consentStatus,
      purchaseConsentDate: doc.purchaseConsentDate,
    };
  },
});

// 동의서 서명 완료 처리
export const completeConsent = mutation({
  args: {
    id: v.id("inquiries"),
    signatureData: v.optional(v.string()),
  },
  handler: async (ctx, args) => {
    const now = new Date(Date.now() + 9 * 60 * 60 * 1000);
    const dateStr = now.toISOString().split("T")[0];
    const timeStr = now.toISOString().replace("T", " ").slice(0, 19);
    
    await ctx.db.patch(args.id, {
      consentStatus: "서명완료",
      purchaseConsentDate: dateStr,
      consentFileUrl: args.signatureData || undefined,
    });
  },
});

export const markGoogleContactsSynced = mutation({
  args: {
    ids: v.array(v.id("inquiries")),
  },
  handler: async (ctx, args) => {
    const now = Date.now();
    for (const id of args.ids) {
      const doc = await ctx.db.get(id);
      if (doc && !doc.googleContactsSyncedAt) {
        await ctx.db.patch(id, { googleContactsSyncedAt: now });
      }
    }
  },
});

// 당근 리드폼 외부 연동 접수용
export const createDaangnLead = internalMutation({
  args: {
    name: v.string(),
    phone: v.string(),
    productName: v.optional(v.string()),
    appliance: v.optional(v.string()),
    account: v.optional(v.string()),
    supplier: v.optional(v.string()),
    subscriptionPeriod: v.optional(v.string()),
    careCycle: v.optional(v.string()),
    careType: v.optional(v.string()),
    address: v.optional(v.string()),
    detailAddress: v.optional(v.string()),
    message: v.optional(v.string()),
    channelId: v.optional(v.string()),
    isLgCare: v.optional(v.boolean()),
  },
  handler: async (ctx, args) => {
    const productText = args.productName || "당근 리드폼 상담 신청";
    const combinedText = `${productText} ${args.appliance || ""} ${args.message || ""}`;
    const isGeneralProduct =
      productText.includes("리빙144") ||
      productText.includes("스페셜299") ||
      productText.includes("신한카드");
    const isLg =
      !isGeneralProduct &&
      (isLgCareInquiry({
        isLgCare: args.isLgCare,
        productName: args.productName,
        appliance: args.appliance,
      }) ||
        combinedText.includes("LG") ||
        combinedText.includes("구독"));

    const formattedPhone = formatKoreanPhone(args.phone);
    const insertData: Record<string, any> = {
      name: args.name,
      phone: formattedPhone,
      productName: isLg && !args.productName ? "LG구독할인(new)" : productText,
      status: "대기",
      createdAt: Date.now(),
      source: isLg ? "lg_care" : "daangn",
      inflow: "daangn",
      channelId: args.channelId || "본사",
    };

    if (args.appliance) insertData.appliance = args.appliance;
    if (args.account) insertData.account = args.account;
    if (isLg) insertData.supplier = "라이프앤조이";
    else if (args.supplier) insertData.supplier = args.supplier;
    if (args.subscriptionPeriod) insertData.subscriptionPeriod = args.subscriptionPeriod;
    if (args.careCycle) insertData.careCycle = args.careCycle;
    if (args.careType) insertData.careType = args.careType;
    if (args.address) insertData.address = args.address;
    if (args.detailAddress) insertData.detailAddress = args.detailAddress;
    if (args.message) insertData.message = `[당근리드폼] ${args.message}`;
    else insertData.message = "[당근리드폼 외부연동 접수]";

    const id = await ctx.db.insert("inquiries", insertData as any);

    await ctx.scheduler.runAfter(0, internal.inquiries.sendDiscordNotification, {
      name: args.name,
      phone: args.phone,
      productName: `[당근리드폼] ${insertData.productName}`,
      message: insertData.message,
      channelName: args.channelId || "본사",
    });

    if (isLg) {
      await ctx.scheduler.runAfter(0, internal.sms.sendLgAutoGuideSms, {
        inquiryId: id,
        customerName: args.name,
        customerPhone: args.phone,
        appliance: args.appliance,
      });
    }

    return id;
  },
});

export const createLg144Application = internalMutation({
  args: {
    name: v.string(),
    phone: v.string(),
    note: v.optional(v.string()),
    productId: v.string(),
    model: v.string(),
    applianceName: v.optional(v.string()),
    optionIndex: v.number(),
    subscriptionPeriod: v.optional(v.string()),
    careCycle: v.optional(v.string()),
    careType: v.optional(v.string()),
    monthlySale: v.optional(v.number()),
    catalogDate: v.optional(v.string()),
    consentVersion: v.optional(v.string()),
    requestKey: v.string(),
    payloadHash: v.string(),
    receipt: v.string(),
    channelId: v.optional(v.string()),
    utmSource: v.optional(v.string()),
    utmMedium: v.optional(v.string()),
    utmCampaign: v.optional(v.string()),
    utmContent: v.optional(v.string()),
    utmTerm: v.optional(v.string()),
  },
  handler: async (ctx, args) => {
    const existing = await ctx.db
      .query("inquiries")
      .withIndex("by_requestKey", (q) => q.eq("requestKey", args.requestKey))
      .first();

    if (existing) {
      if (existing.payloadHash && existing.payloadHash !== args.payloadHash) {
        return { ok: false as const, status: 409, error: "접수 내용이 바뀌었습니다. 다시 신청해 주세요." };
      }
      return { ok: true as const, status: 200, receipt: existing.receipt || args.receipt };
    }

    const applianceLabel = args.applianceName
      ? `${args.applianceName} (${args.model})`
      : args.model;

    const optionSummary = [
      args.subscriptionPeriod,
      args.careType,
      args.careCycle,
      args.monthlySale ? `월 ${args.monthlySale.toLocaleString("ko-KR")}원` : undefined,
    ]
      .filter(Boolean)
      .join(" / ");

    const messageParts = [
      `[카톡안내창] 접수번호: ${args.receipt}`,
      `모델: ${applianceLabel}`,
      optionSummary ? `조건: ${optionSummary}` : "조건: 전화로 상세 조건 확인",
      args.note ? `문의: ${args.note}` : undefined,
      args.catalogDate ? `카탈로그: ${args.catalogDate}` : undefined,
      args.consentVersion ? `동의버전: ${args.consentVersion}` : undefined,
    ].filter(Boolean);

    const combinedMessage = messageParts.join(" | ");

    const formattedPhone = formatKoreanPhone(args.phone);
    const insertData: Record<string, any> = {
      name: args.name,
      phone: formattedPhone,
      productName: "LG가전구독(new) (1구좌)",
      account: "1구좌",
      appliance: applianceLabel,
      supplier: "라이프앤조이",
      status: "대기",
      createdAt: Date.now(),
      message: combinedMessage,
      source: "lg_care",
      inflow: "landing",
      trafficChannel: "kakao_guide",
      trafficLabel: "카톡 안내창 (LG구독144)",
      requestKey: args.requestKey,
      receipt: args.receipt,
      payloadHash: args.payloadHash,
    };

    if (args.subscriptionPeriod) insertData.subscriptionPeriod = args.subscriptionPeriod;
    if (args.careCycle) insertData.careCycle = args.careCycle;
    if (args.careType) insertData.careType = args.careType;
    if (args.consentVersion) insertData.consentVersion = args.consentVersion;
    if (args.channelId) insertData.channelId = args.channelId;
    if (args.utmSource) insertData.utmSource = args.utmSource;
    if (args.utmMedium) insertData.utmMedium = args.utmMedium;
    if (args.utmCampaign) insertData.utmCampaign = args.utmCampaign;
    if (args.utmContent) insertData.utmContent = args.utmContent;
    if (args.utmTerm) insertData.utmTerm = args.utmTerm;

    const insertedId = await ctx.db.insert("inquiries", insertData as any);

    let channelName = "기본";
    if (args.channelId) {
      const channel = await ctx.db
        .query("channels")
        .withIndex("by_subdomain", (q) => q.eq("subdomain", args.channelId!))
        .first();
      if (channel) channelName = channel.channelName;
    }

    await ctx.scheduler.runAfter(0, internal.inquiries.sendDiscordNotification, {
      name: args.name,
      phone: args.phone,
      productName: "LG가전구독(new) (1구좌) [카톡안내창]",
      message: combinedMessage,
      channelName,
      trafficLabel: "카톡 안내창 (LG구독144)",
    });

    await ctx.scheduler.runAfter(0, internal.sms.sendLgAutoGuideSms, {
      inquiryId: insertedId,
      customerName: args.name,
      customerPhone: args.phone,
      appliance: applianceLabel,
    });

    return { ok: true as const, status: 201, receipt: args.receipt };
  },
});

export const normalizeAllInquiryPhones = internalMutation({
  args: { cursor: v.optional(v.union(v.string(), v.null())) },
  handler: async (ctx, args) => {
    const page = await ctx.db
      .query("inquiries")
      .paginate({ numItems: 200, cursor: args.cursor ?? null });
    let updated = 0;
    for (const doc of page.page) {
      const formatted = formatKoreanPhone(doc.phone || "");
      if (formatted && formatted !== doc.phone) {
        await ctx.db.patch(doc._id, { phone: formatted });
        updated += 1;
      }
    }
    return {
      updated,
      scanned: page.page.length,
      isDone: page.isDone,
      continueCursor: page.continueCursor,
    };
  },
});

export const generateProofFileUploadUrl = mutation({
  args: {},
  handler: async (ctx) => {
    return await ctx.storage.generateUploadUrl();
  },
});

export const attachProofFile = mutation({
  args: {
    inquiryId: v.id("inquiries"),
    storageId: v.id("_storage"),
    fileName: v.string(),
    contentType: v.optional(v.string()),
    size: v.optional(v.number()),
    uploadedBy: v.optional(v.string()),
  },
  handler: async (ctx, args) => {
    const existing = await ctx.db.get("inquiries", args.inquiryId);
    if (!existing) {
      throw new Error("고객 정보를 찾을 수 없습니다.");
    }
    const current = existing.hyowonProofFiles || [];
    if (current.length >= 20) {
      throw new Error("효원계약 증빙 파일은 고객당 최대 20개까지 첨부할 수 있습니다.");
    }
    const next = [
      ...current,
      {
        storageId: args.storageId,
        fileName: args.fileName.trim() || "첨부파일",
        contentType: args.contentType || undefined,
        size: args.size,
        uploadedAt: Date.now(),
        uploadedBy: args.uploadedBy || undefined,
      },
    ];
    await ctx.db.patch("inquiries", args.inquiryId, {
      hyowonProofFiles: next,
    });
    return { count: next.length };
  },
});

export const removeProofFile = mutation({
  args: {
    inquiryId: v.id("inquiries"),
    storageId: v.id("_storage"),
  },
  handler: async (ctx, args) => {
    const existing = await ctx.db.get("inquiries", args.inquiryId);
    if (!existing) {
      throw new Error("고객 정보를 찾을 수 없습니다.");
    }
    const current = existing.hyowonProofFiles || [];
    const next = current.filter((f) => f.storageId !== args.storageId);
    await ctx.db.patch("inquiries", args.inquiryId, {
      hyowonProofFiles: next,
    });
    try {
      await ctx.storage.delete(args.storageId);
    } catch {
      // storage already deleted or missing
    }
    return { count: next.length };
  },
});

export const getProofFiles = query({
  args: {
    inquiryId: v.id("inquiries"),
  },
  handler: async (ctx, args) => {
    const doc = await ctx.db.get("inquiries", args.inquiryId);
    if (!doc) return [];
    const files = doc.hyowonProofFiles || [];
    const resolved = await Promise.all(
      files.map(async (f) => ({
        ...f,
        url: await ctx.storage.getUrl(f.storageId),
      }))
    );
    return resolved;
  },
});
