import { v } from "convex/values";
import {
  internalMutation,
  internalQuery,
  mutation,
  query,
  MutationCtx,
  QueryCtx,
} from "./_generated/server";
import { Doc, Id } from "./_generated/dataModel";
import { requireAnySession } from "./adminAuth";
import {
  DEFAULT_PRODUCT_RULES,
  DEFAULT_SPECIAL_RATES_SEED,
  SettlementProductType,
  SettlementScope,
  buildStatementNo,
  calculateItemCommission,
  calculateSettlementTotals,
  classifyInquirySettlementProduct,
  computeSettlementSchedule,
  extractLgSubscriptionPricing,
  getProductDisplayName,
  getStatusLabel,
  isCancelledStatus,
  normalizeDateYmd,
  parseAccountCount,
} from "./settlementCore";

const productTypeValidator = v.union(
  v.literal("special299"),
  v.literal("living144"),
  v.literal("lg_subscribe")
);

const scopeValidator = v.union(v.literal("upstream"), v.literal("partner"));

const statusValidator = v.union(
  v.literal("draft"),
  v.literal("requested"),
  v.literal("sent"),
  v.literal("partial"),
  v.literal("completed"),
  v.literal("hold")
);

const itemStatusValidator = v.union(
  v.literal("pending"),
  v.literal("completed"),
  v.literal("hold"),
  v.literal("excluded")
);

const calcModeValidator = v.union(
  v.literal("fixed_total"),
  v.literal("per_account"),
  v.literal("percent")
);

const contactCategoryValidator = v.union(
  v.literal("upstream"),
  v.literal("partner"),
  v.literal("internal"),
  v.literal("other")
);

const criteriaDateFieldValidator = v.union(
  v.literal("default"),
  v.literal("delivery_date"),
  v.literal("new_reg_date"),
  v.literal("created_at"),
  v.literal("sangjo_contract_date"),
  v.literal("rental_contract_date"),
  v.literal("card_payment_date")
);

type CriteriaDateField =
  | "default"
  | "delivery_date"
  | "new_reg_date"
  | "created_at"
  | "sangjo_contract_date"
  | "rental_contract_date"
  | "card_payment_date";

function getCriteriaDateFieldLabel(
  productType: SettlementProductType,
  field?: string
): string {
  switch (field) {
    case "delivery_date":
      return productType === "lg_subscribe" ? "설치완료일" : "배송완료일";
    case "new_reg_date":
      return "신규접수일";
    case "created_at":
      return "문의 접수일";
    case "sangjo_contract_date":
      return "상조계약일";
    case "rental_contract_date":
      return "렌탈계약일";
    case "card_payment_date":
      return "카드결제일";
    default:
      if (productType === "special299") return "배송완료일";
      if (productType === "living144") return "신규접수일";
      return "설치완료일";
  }
}

function resolveInquiryCriteriaDate(
  inq: Doc<"inquiries">,
  productType: SettlementProductType,
  criteriaDateField: CriteriaDateField = "default"
): string | null {
  switch (criteriaDateField) {
    case "delivery_date":
      return (
        normalizeDateYmd(inq.deliveryDate) ||
        normalizeDateYmd(inq.bsonRawStatuses?.sencusfdt)
      );
    case "new_reg_date":
      return normalizeDateYmd(inq.newRegDate);
    case "created_at":
      return normalizeDateYmd(inq.createdAt);
    case "sangjo_contract_date":
      return normalizeDateYmd(inq.sangjoContractDate);
    case "rental_contract_date":
      return normalizeDateYmd(inq.rentalContractDate);
    case "card_payment_date":
      return normalizeDateYmd(inq.cardPaymentDate);
    default:
      if (productType === "special299") {
        return (
          normalizeDateYmd(inq.deliveryDate) ||
          normalizeDateYmd(inq.bsonRawStatuses?.sencusfdt)
        );
      }
      if (productType === "living144") {
        return (
          normalizeDateYmd(inq.newRegDate) || normalizeDateYmd(inq.createdAt)
        );
      }
      return normalizeDateYmd(inq.deliveryDate);
  }
}

function extractInquiryApplianceName(inq: Doc<"inquiries">): string {
  return (
    (inq.appliance || "").trim() ||
    (inq.bsonProductName || "").trim() ||
    (inq.lgSubscribeProduct?.name || "").trim() ||
    inq.productName
  );
}

function extractInquiryModelName(inq: Doc<"inquiries">): string | undefined {
  const model =
    (inq.lgSubscribeModel || "").trim() ||
    (inq.lgSubscribeProduct?.model || "").trim() ||
    (inq.bsonProductCode || "").trim();
  return model || undefined;
}

function buildAllowedPartnerSubdomains(
  channels: Array<{ subdomain: string; parentChannelId?: string }>,
  partnerSubdomain: string
): Set<string> {
  const set = new Set<string>([partnerSubdomain]);
  for (const ch of channels) {
    if (ch.parentChannelId === partnerSubdomain) {
      set.add(ch.subdomain);
    }
  }
  return set;
}

function isTuSession(session: { role: string; accountId: string }): boolean {
  return (
    session.role === "admin" ||
    (session.role === "head_office" &&
      (session.accountId || "").trim().toLowerCase() === "tu")
  );
}

async function requireSettlementAdmin(
  ctx: QueryCtx | MutationCtx,
  adminToken: string | undefined
) {
  const session = await requireAnySession(ctx, adminToken);
  if (!isTuSession(session)) {
    throw new Error("총괄관리자 또는 허용된(tu) 계정만 정산관리를 이용할 수 있습니다.");
  }
  return session;
}

async function resolveViewerScope(
  ctx: QueryCtx | MutationCtx,
  sessionToken: string | undefined,
  proxySubdomain?: string
): Promise<{
  isAdmin: boolean;
  actor: string;
  partnerSubdomain?: string;
}> {
  const session = await requireAnySession(ctx, sessionToken);
  if (isTuSession(session)) {
    if (proxySubdomain && proxySubdomain.trim()) {
      return {
        isAdmin: false,
        actor: `관리자(대리:${proxySubdomain})`,
        partnerSubdomain: proxySubdomain.trim(),
      };
    }
    return { isAdmin: true, actor: session.accountId || "총괄관리자" };
  }
  if (session.role === "channel" && session.channelSubdomain) {
    return {
      isAdmin: false,
      actor: session.accountId || session.channelSubdomain,
      partnerSubdomain: session.channelSubdomain,
    };
  }
  throw new Error("정산관리 접근 권한이 없습니다.");
}

async function recordHistory(
  ctx: MutationCtx,
  entry: {
    settlementId?: Id<"settlements">;
    statementNo?: string;
    scope?: "upstream" | "partner" | "system";
    partnerSubdomain?: string;
    productType?: SettlementProductType;
    actionType: string;
    title: string;
    detail: string;
    actor: string;
    amountSnapshot?: number;
    meta?: any;
  }
) {
  await ctx.db.insert("settlement_histories", {
    ...entry,
    createdAt: Date.now(),
  });
}

async function recalcSettlementTotals(
  ctx: MutationCtx,
  settlementId: Id<"settlements">
) {
  const settlement = await ctx.db.get("settlements", settlementId);
  if (!settlement) return null;

  const items = await ctx.db
    .query("settlement_items")
    .withIndex("by_settlementId", (q) => q.eq("settlementId", settlementId))
    .take(2000);

  const activeItems = items.filter((i) => i.itemStatus !== "excluded");
  const totals = calculateSettlementTotals(
    activeItems.map((i) => i.settlementAmount),
    settlement.vatIncluded,
    settlement.withholdingTaxRate || 0
  );

  await ctx.db.patch("settlements", settlementId, {
    itemCount: activeItems.length,
    totalSupplyAmount: totals.totalSupplyAmount,
    totalVatAmount: totals.totalVatAmount,
    totalAmount: totals.totalAmount,
    withholdingTaxAmount: totals.withholdingTaxAmount,
    netPayableAmount: totals.netPayableAmount,
    updatedAt: Date.now(),
  });

  return totals;
}

// =========================================================================
// 1. 초기 시드 및 설정 조회
// =========================================================================

export const ensureDefaults = mutation({
  args: { adminToken: v.string() },
  handler: async (ctx, args) => {
    const session = await requireSettlementAdmin(ctx, args.adminToken);
    const now = Date.now();
    let createdRules = 0;
    let createdSpecials = 0;

    for (const seed of DEFAULT_PRODUCT_RULES) {
      const existing = await ctx.db
        .query("settlement_product_rules")
        .withIndex("by_productType", (q) => q.eq("productType", seed.productType))
        .first();
      if (!existing) {
        await ctx.db.insert("settlement_product_rules", {
          ...seed,
          updatedAt: now,
          updatedBy: session.accountId,
        });
        createdRules++;
      }
    }

    const existingSpecials = await ctx.db
      .query("settlement_special_rates")
      .withIndex("by_scope_and_productType", (q) =>
        q.eq("scope", "upstream").eq("productType", "special299")
      )
      .take(50);

    if (existingSpecials.length === 0) {
      for (const sr of DEFAULT_SPECIAL_RATES_SEED) {
        await ctx.db.insert("settlement_special_rates", {
          ...sr,
          createdAt: now,
          updatedAt: now,
        });
        createdSpecials++;
      }
    }

    return { createdRules, createdSpecials };
  },
});

export const getBootstrapData = query({
  args: {
    sessionToken: v.string(),
    proxySubdomain: v.optional(v.string()),
  },
  handler: async (ctx, args) => {
    const viewer = await resolveViewerScope(ctx, args.sessionToken, args.proxySubdomain);

    if (viewer.isAdmin) {
      const [
        productRules,
        specialRates,
        partnerConfigs,
        contacts,
        upstreamSettlements,
        partnerSettlements,
        histories,
        channels,
      ] = await Promise.all([
        ctx.db.query("settlement_product_rules").take(20),
        ctx.db.query("settlement_special_rates").order("desc").take(500),
        ctx.db.query("settlement_partner_configs").order("desc").take(300),
        ctx.db.query("settlement_contacts").order("desc").take(500),
        ctx.db
          .query("settlements")
          .withIndex("by_scope_and_createdAt", (q) => q.eq("scope", "upstream"))
          .order("desc")
          .take(300),
        ctx.db
          .query("settlements")
          .withIndex("by_scope_and_createdAt", (q) => q.eq("scope", "partner"))
          .order("desc")
          .take(500),
        ctx.db
          .query("settlement_histories")
          .withIndex("by_createdAt")
          .order("desc")
          .take(300),
        ctx.db.query("channels").order("desc").take(300),
      ]);

      return {
        isAdmin: true as const,
        partnerSubdomain: null,
        productRules,
        specialRates,
        partnerConfigs,
        contacts,
        upstreamSettlements,
        partnerSettlements,
        histories,
        channels: channels.map((c) => ({
          _id: c._id,
          subdomain: c.subdomain,
          channelName: c.channelName,
          managerName: c.managerName,
          managerContact: c.managerContact,
          status: c.status,
          parentChannelId: c.parentChannelId,
        })),
      };
    }

    // 하위 파트너 뷰: 본인 채널의 정산내역서 및 본인 정산 기준/히스토리만 엄격하게 반환!
    const partnerSub = viewer.partnerSubdomain!;
    const [partnerConfig, partnerSpecialRates, partnerSettlements, partnerHistories] =
      await Promise.all([
        ctx.db
          .query("settlement_partner_configs")
          .withIndex("by_partnerSubdomain", (q) => q.eq("partnerSubdomain", partnerSub))
          .first(),
        ctx.db
          .query("settlement_special_rates")
          .withIndex("by_partnerSubdomain_and_productType", (q) =>
            q.eq("partnerSubdomain", partnerSub)
          )
          .take(200),
        ctx.db
          .query("settlements")
          .withIndex("by_partnerSubdomain_and_createdAt", (q) =>
            q.eq("partnerSubdomain", partnerSub)
          )
          .order("desc")
          .take(300),
        ctx.db
          .query("settlement_histories")
          .withIndex("by_partnerSubdomain_and_createdAt", (q) =>
            q.eq("partnerSubdomain", partnerSub)
          )
          .order("desc")
          .take(200),
      ]);

    return {
      isAdmin: false as const,
      partnerSubdomain: partnerSub,
      productRules: [],
      specialRates: partnerSpecialRates.filter((r) => r.scope === "partner"),
      partnerConfigs: partnerConfig ? [partnerConfig] : [],
      contacts: [],
      upstreamSettlements: [],
      partnerSettlements: partnerSettlements.filter((s) => s.scope === "partner"),
      histories: partnerHistories,
      channels: [],
    };
  },
});

export const getSettlementDetail = query({
  args: {
    sessionToken: v.string(),
    proxySubdomain: v.optional(v.string()),
    settlementId: v.id("settlements"),
  },
  handler: async (ctx, args) => {
    const viewer = await resolveViewerScope(ctx, args.sessionToken, args.proxySubdomain);
    const settlement = await ctx.db.get("settlements", args.settlementId);
    if (!settlement) return null;

    if (!viewer.isAdmin) {
      if (
        settlement.scope !== "partner" ||
        settlement.partnerSubdomain !== viewer.partnerSubdomain
      ) {
        throw new Error("본인의 정산내역서만 조회할 수 있습니다.");
      }
    }

    const items = await ctx.db
      .query("settlement_items")
      .withIndex("by_settlementId", (q) => q.eq("settlementId", args.settlementId))
      .take(2000);
    items.sort((a, b) => a.order - b.order || a.createdAt - b.createdAt);

    // 기존 저장된 항목에도 결합제품명/모델명/문의상태가 비어 있으면 실시간 보강
    const uniqueInquiryIds = Array.from(
      new Set(
        items
          .map((i) => i.inquiryId)
          .filter((id): id is Id<"inquiries"> => Boolean(id))
      )
    );
    const inquiryMap = new Map<string, Doc<"inquiries">>();
    await Promise.all(
      uniqueInquiryIds.map(async (inqId) => {
        const doc = await ctx.db.get("inquiries", inqId);
        if (doc) inquiryMap.set(String(inqId), doc);
      })
    );

    const enrichedItems = items.map((item) => {
      const inq = item.inquiryId ? inquiryMap.get(String(item.inquiryId)) : undefined;
      if (!inq) return { ...item, inquiryStatus: undefined as string | undefined };
      const liveAppliance = extractInquiryApplianceName(inq);
      const liveModel = extractInquiryModelName(inq);
      return {
        ...item,
        applianceName: item.applianceName || liveAppliance,
        modelName: item.modelName || liveModel,
        inquiryStatus: inq.status,
      };
    });

    const histories = await ctx.db
      .query("settlement_histories")
      .withIndex("by_settlementId_and_createdAt", (q) =>
        q.eq("settlementId", args.settlementId)
      )
      .order("desc")
      .take(100);

    return {
      settlement,
      items: enrichedItems,
      histories,
    };
  },
});

export const getInquiryDetailForSettlement = query({
  args: {
    sessionToken: v.string(),
    proxySubdomain: v.optional(v.string()),
    inquiryId: v.id("inquiries"),
  },
  handler: async (ctx, args) => {
    const viewer = await resolveViewerScope(ctx, args.sessionToken, args.proxySubdomain);
    const inq = await ctx.db.get("inquiries", args.inquiryId);
    if (!inq) return null;

    const channels = await ctx.db.query("channels").take(300);
    const channelMap = new Map<string, string>();
    for (const ch of channels) {
      channelMap.set(ch.subdomain, ch.channelName);
    }

    if (!viewer.isAdmin) {
      const allowed = buildAllowedPartnerSubdomains(channels, viewer.partnerSubdomain!);
      const ch = (inq.channelId || "").trim();
      if (!ch || !allowed.has(ch)) {
        throw new Error("본인 채널의 고객 정보만 조회할 수 있습니다.");
      }
    }

    const chId = inq.channelId && inq.channelId !== "default" ? inq.channelId : undefined;
    const lgPricing = extractLgSubscriptionPricing(inq);

    return {
      _id: inq._id,
      name: inq.name,
      phone: inq.phone,
      status: inq.status,
      createdAt: inq.createdAt,
      updatedAt: inq.updatedAt,
      gender: inq.gender,
      birth: inq.birth,
      zipCode: inq.zipCode,
      address: inq.address,
      detailAddress: inq.detailAddress,
      channelId: chId,
      channelName: chId ? channelMap.get(chId) || chId : "본사",
      productName: inq.productName,
      appliance: inq.appliance,
      bsonProductName: inq.bsonProductName,
      bsonProductCode: inq.bsonProductCode,
      bsonAccountCount: inq.bsonAccountCount,
      bsonRentalFee: inq.bsonRentalFee,
      bsonRentalTerm: inq.bsonRentalTerm,
      bsonSubmitResult: inq.bsonSubmitResult,
      bsonLastMappedStatus: inq.bsonLastMappedStatus,
      bsonRawStatuses: inq.bsonRawStatuses,
      modelName: extractInquiryModelName(inq),
      resolvedApplianceName: extractInquiryApplianceName(inq),
      account: inq.account,
      supplier: inq.supplier,
      subscriptionPeriod: inq.subscriptionPeriod,
      careCycle: inq.careCycle,
      careType: inq.careType,
      selectedGift: inq.selectedGift,
      lgSubscribeStatus: inq.lgSubscribeStatus,
      lgSubscribeModel: inq.lgSubscribeModel,
      lgSubscribeProduct: inq.lgSubscribeProduct,
      lgOfficialReceiptNo: inq.lgOfficialReceiptNo,
      lgOfficialSummary: inq.lgOfficialSummary,
      lgPricing,
      newRegDate: inq.newRegDate,
      deliveryDate: inq.deliveryDate,
      purchaseConsentDate: inq.purchaseConsentDate,
      consentStatus: inq.consentStatus,
      cardPaymentDate: inq.cardPaymentDate,
      sangjoContractDate: inq.sangjoContractDate,
      rentalContractDate: inq.rentalContractDate,
      cancelDate: inq.cancelDate,
      terminationDate: inq.terminationDate,
      trafficLabel: inq.trafficLabel,
      inflow: inq.inflow,
      message: inq.message,
      note: inq.note,
      memoHistory: inq.memoHistory,
    };
  },
});

export const quickUpdateInquiryFromSettlement = mutation({
  args: {
    adminToken: v.string(),
    inquiryId: v.id("inquiries"),
    deliveryDate: v.optional(v.string()),
    newRegDate: v.optional(v.string()),
    appliance: v.optional(v.string()),
    lgSubscribeModel: v.optional(v.string()),
    account: v.optional(v.string()),
    note: v.optional(v.string()),
  },
  handler: async (ctx, args) => {
    await requireSettlementAdmin(ctx, args.adminToken);
    const inq = await ctx.db.get("inquiries", args.inquiryId);
    if (!inq) throw new Error("고객 정보를 찾을 수 없습니다.");

    const patch: Record<string, any> = { updatedAt: Date.now() };
    if (args.deliveryDate !== undefined) patch.deliveryDate = args.deliveryDate.trim() || undefined;
    if (args.newRegDate !== undefined) patch.newRegDate = args.newRegDate.trim() || undefined;
    if (args.appliance !== undefined) patch.appliance = args.appliance.trim() || undefined;
    if (args.lgSubscribeModel !== undefined)
      patch.lgSubscribeModel = args.lgSubscribeModel.trim() || undefined;
    if (args.account !== undefined) patch.account = args.account.trim() || undefined;
    if (args.note !== undefined) patch.note = args.note.trim() || undefined;

    await ctx.db.patch("inquiries", args.inquiryId, patch);
    return true;
  },
});

export const listUpstreamSettlementOptions = query({
  args: {
    adminToken: v.string(),
    productType: v.optional(productTypeValidator),
  },
  handler: async (ctx, args) => {
    await requireSettlementAdmin(ctx, args.adminToken);
    const rows = await ctx.db
      .query("settlements")
      .withIndex("by_scope_and_createdAt", (q) => q.eq("scope", "upstream"))
      .order("desc")
      .take(200);

    const filtered = args.productType
      ? rows.filter((r) => r.productType === args.productType)
      : rows;

    return filtered.map((s) => ({
      _id: s._id,
      statementNo: s.statementNo,
      title: s.title,
      productType: s.productType,
      periodYear: s.periodYear,
      periodMonth: s.periodMonth,
      round: s.round,
      periodStart: s.periodStart,
      periodEnd: s.periodEnd,
      scheduledPayDate: s.scheduledPayDate,
      itemCount: s.itemCount,
      totalAmount: s.totalAmount,
      status: s.status,
    }));
  },
});

// =========================================================================
// 2. 상품별 기본 정산 규칙 & 특수/결합제품별 개별 단가 관리
// =========================================================================

export const upsertProductRule = mutation({
  args: {
    adminToken: v.string(),
    productType: productTypeValidator,
    displayName: v.string(),
    payerCompany: v.string(),
    payeeCompany: v.string(),
    criteriaLabel: v.string(),
    cycleDescription: v.string(),
    vatIncluded: v.boolean(),
    baseUnitAmount: v.optional(v.number()),
    baseRatePercent: v.optional(v.number()),
    bankAccountInfo: v.optional(v.string()),
    note: v.optional(v.string()),
  },
  handler: async (ctx, args) => {
    const session = await requireSettlementAdmin(ctx, args.adminToken);
    const now = Date.now();
    const existing = await ctx.db
      .query("settlement_product_rules")
      .withIndex("by_productType", (q) => q.eq("productType", args.productType))
      .first();

    const defaultSeed = DEFAULT_PRODUCT_RULES.find(
      (r) => r.productType === args.productType
    )!;

    const payload = {
      productType: args.productType,
      displayName: args.displayName.trim(),
      payerCompany: args.payerCompany.trim(),
      payeeCompany: args.payeeCompany.trim(),
      criteriaType: existing?.criteriaType ?? defaultSeed.criteriaType,
      criteriaLabel: args.criteriaLabel.trim(),
      cycleType: existing?.cycleType ?? defaultSeed.cycleType,
      cycleDescription: args.cycleDescription.trim(),
      vatIncluded: args.vatIncluded,
      baseUnitAmount: args.baseUnitAmount,
      baseRatePercent: args.baseRatePercent,
      bankAccountInfo: args.bankAccountInfo?.trim() || undefined,
      note: args.note?.trim() || undefined,
      updatedAt: now,
      updatedBy: session.accountId,
    };

    if (existing) {
      await ctx.db.patch("settlement_product_rules", existing._id, payload);
    } else {
      await ctx.db.insert("settlement_product_rules", payload);
    }

    const amountSummary =
      args.productType === "lg_subscribe"
        ? `총 구독료의 ${args.baseRatePercent ?? 9}%`
        : `${(args.baseUnitAmount ?? 0).toLocaleString("ko-KR")}원 (${args.vatIncluded ? "부가세 포함" : "부가세 별도"})`;

    await recordHistory(ctx, {
      scope: "upstream",
      productType: args.productType,
      actionType: "rule_updated",
      title: `[${args.displayName}] 원청 정산 규칙 수정`,
      detail: `지급: ${args.payerCompany} → 수령: ${args.payeeCompany} / 기준: ${amountSummary}`,
      actor: session.accountId,
    });

    return true;
  },
});

export const saveSpecialRate = mutation({
  args: {
    adminToken: v.string(),
    id: v.optional(v.id("settlement_special_rates")),
    scope: scopeValidator,
    partnerSubdomain: v.optional(v.string()),
    productType: productTypeValidator,
    ruleName: v.string(),
    matchKeyword: v.string(),
    fixedAccountCount: v.optional(v.number()),
    calcMode: calcModeValidator,
    amount: v.optional(v.number()),
    ratePercent: v.optional(v.number()),
    vatIncluded: v.boolean(),
    isActive: v.boolean(),
    note: v.optional(v.string()),
  },
  handler: async (ctx, args) => {
    const session = await requireSettlementAdmin(ctx, args.adminToken);
    const now = Date.now();
    const { id, adminToken: _t, ...rest } = args;

    const clean = {
      ...rest,
      ruleName: rest.ruleName.trim(),
      matchKeyword: rest.matchKeyword.trim(),
      partnerSubdomain:
        rest.scope === "partner" ? rest.partnerSubdomain?.trim() : undefined,
      note: rest.note?.trim() || undefined,
      updatedAt: now,
    };

    let targetId: Id<"settlement_special_rates">;
    if (id) {
      await ctx.db.patch("settlement_special_rates", id, clean);
      targetId = id;
    } else {
      targetId = await ctx.db.insert("settlement_special_rates", {
        ...clean,
        createdAt: now,
      });
    }

    const valueLabel =
      clean.calcMode === "percent"
        ? `${clean.ratePercent ?? 0}%`
        : `${(clean.amount ?? 0).toLocaleString("ko-KR")}원`;

    await recordHistory(ctx, {
      scope: clean.scope,
      partnerSubdomain: clean.partnerSubdomain,
      productType: clean.productType,
      actionType: "rule_updated",
      title: `특수/개별 상품 단가 ${id ? "수정" : "등록"}: ${clean.ruleName}`,
      detail: `${getProductDisplayName(clean.productType)} | 키워드 "${clean.matchKeyword}" → ${valueLabel}`,
      actor: session.accountId,
      amountSnapshot: clean.amount,
    });

    return targetId;
  },
});

export const bulkDeleteSpecialRates = mutation({
  args: {
    adminToken: v.string(),
    ids: v.array(v.id("settlement_special_rates")),
  },
  handler: async (ctx, args) => {
    const session = await requireSettlementAdmin(ctx, args.adminToken);
    let deleted = 0;
    const names: string[] = [];
    for (const id of args.ids) {
      const doc = await ctx.db.get("settlement_special_rates", id);
      if (doc) {
        names.push(doc.ruleName);
        await ctx.db.delete("settlement_special_rates", id);
        deleted++;
      }
    }
    if (deleted > 0) {
      await recordHistory(ctx, {
        scope: "system",
        actionType: "rule_deleted",
        title: `특수/개별 단가 규칙 ${deleted}건 삭제`,
        detail: names.join(", "),
        actor: session.accountId,
      });
    }
    return { deleted };
  },
});

// =========================================================================
// 3. 하위 파트너별 정산 상품 및 수당 기준 설정
// =========================================================================

export const upsertPartnerConfig = mutation({
  args: {
    adminToken: v.string(),
    partnerSubdomain: v.string(),
    partnerChannelId: v.optional(v.id("channels")),
    partnerName: v.string(),
    enabledProducts: v.array(productTypeValidator),
    special299PerAccount: v.optional(v.number()),
    living144BaseAmount: v.optional(v.number()),
    lgSubscribeRatePercent: v.optional(v.number()),
    vatIncluded: v.boolean(),
    withholdingTaxRate: v.optional(v.number()),
    bankName: v.optional(v.string()),
    bankAccount: v.optional(v.string()),
    bankHolder: v.optional(v.string()),
    settlementEmail: v.optional(v.string()),
    note: v.optional(v.string()),
  },
  handler: async (ctx, args) => {
    const session = await requireSettlementAdmin(ctx, args.adminToken);
    const now = Date.now();
    const subdomain = args.partnerSubdomain.trim();

    const existing = await ctx.db
      .query("settlement_partner_configs")
      .withIndex("by_partnerSubdomain", (q) => q.eq("partnerSubdomain", subdomain))
      .first();

    const payload = {
      partnerSubdomain: subdomain,
      partnerChannelId: args.partnerChannelId,
      partnerName: args.partnerName.trim(),
      enabledProducts: args.enabledProducts,
      special299PerAccount: args.special299PerAccount,
      living144BaseAmount: args.living144BaseAmount,
      lgSubscribeRatePercent: args.lgSubscribeRatePercent,
      vatIncluded: args.vatIncluded,
      withholdingTaxRate: args.withholdingTaxRate ?? 0,
      bankName: args.bankName?.trim() || undefined,
      bankAccount: args.bankAccount?.trim() || undefined,
      bankHolder: args.bankHolder?.trim() || undefined,
      settlementEmail: args.settlementEmail?.trim() || undefined,
      note: args.note?.trim() || undefined,
      updatedAt: now,
    };

    let configId: Id<"settlement_partner_configs">;
    if (existing) {
      await ctx.db.patch("settlement_partner_configs", existing._id, payload);
      configId = existing._id;
    } else {
      configId = await ctx.db.insert("settlement_partner_configs", {
        ...payload,
        createdAt: now,
      });
    }

    const enabledLabels = args.enabledProducts.map(getProductDisplayName).join(", ") || "없음";
    await recordHistory(ctx, {
      scope: "partner",
      partnerSubdomain: subdomain,
      actionType: "partner_config_updated",
      title: `파트너 정산 기준 ${existing ? "수정" : "등록"}: ${payload.partnerName}`,
      detail: `대상상품: [${enabledLabels}] | 스페셜299: ${(args.special299PerAccount ?? 0).toLocaleString("ko-KR")}원/구좌 | 리빙144: ${(args.living144BaseAmount ?? 0).toLocaleString("ko-KR")}원 | LG구독: ${args.lgSubscribeRatePercent ?? 0}%`,
      actor: session.accountId,
    });

    return configId;
  },
});

export const bulkDeletePartnerConfigs = mutation({
  args: {
    adminToken: v.string(),
    ids: v.array(v.id("settlement_partner_configs")),
  },
  handler: async (ctx, args) => {
    const session = await requireSettlementAdmin(ctx, args.adminToken);
    let deleted = 0;
    const names: string[] = [];
    for (const id of args.ids) {
      const doc = await ctx.db.get("settlement_partner_configs", id);
      if (doc) {
        names.push(doc.partnerName);
        await ctx.db.delete("settlement_partner_configs", id);
        deleted++;
      }
    }
    if (deleted > 0) {
      await recordHistory(ctx, {
        scope: "partner",
        actionType: "partner_config_deleted",
        title: `파트너 정산 설정 ${deleted}건 삭제`,
        detail: names.join(", "),
        actor: session.accountId,
      });
    }
    return { deleted };
  },
});

// =========================================================================
// 4. CRM(inquiries) / 원청 정산요청서 기반 정산 대상 건 자동 추출 (미리보기)
// =========================================================================

export const listSettlementTargetProducts = query({
  args: {
    adminToken: v.string(),
  },
  handler: async (ctx, args) => {
    await requireSettlementAdmin(ctx, args.adminToken);

    const [plans, inquiries] = await Promise.all([
      ctx.db.query("plans").take(200),
      ctx.db.query("inquiries").withIndex("by_createdAt").order("desc").take(3000),
    ]);

    const map = new Map<
      string,
      {
        productName: string;
        count: number;
        typeCounts: Record<string, number>;
        source: "inquiry" | "plan";
      }
    >();

    for (const plan of plans) {
      const name = (plan.name || "").trim();
      if (!name) continue;
      if (!map.has(name)) {
        const autoType = classifyInquirySettlementProduct({ productName: name });
        map.set(name, {
          productName: name,
          count: 0,
          typeCounts: autoType ? { [autoType]: 0 } : {},
          source: "plan",
        });
      }
    }

    for (const inq of inquiries) {
      if (isCancelledStatus(inq.status)) continue;
      const name = (inq.productName || "").trim();
      if (!name) continue;
      const autoType = classifyInquirySettlementProduct(inq);
      const existing = map.get(name) || {
        productName: name,
        count: 0,
        typeCounts: {},
        source: "inquiry" as const,
      };
      existing.count += 1;
      existing.source = "inquiry";
      if (autoType) {
        existing.typeCounts[autoType] = (existing.typeCounts[autoType] || 0) + 1;
      }
      map.set(name, existing);
    }

    const result = Array.from(map.values()).map((entry) => {
      let dominantType: SettlementProductType | null = null;
      let maxCount = -1;
      for (const [k, v] of Object.entries(entry.typeCounts)) {
        if (v > maxCount) {
          maxCount = v;
          dominantType = k as SettlementProductType;
        }
      }
      return {
        productName: entry.productName,
        count: entry.count,
        classifiedType: dominantType,
        hasInquiries: entry.source === "inquiry" && entry.count > 0,
      };
    });

    result.sort(
      (a, b) =>
        b.count - a.count || a.productName.localeCompare(b.productName, "ko")
    );

    return result;
  },
});

export const previewEligibleInquiries = query({
  args: {
    adminToken: v.string(),
    scope: scopeValidator,
    productType: productTypeValidator,
    periodYear: v.number(),
    periodMonth: v.number(),
    round: v.union(v.literal(1), v.literal(2)),
    partnerSubdomain: v.optional(v.string()),
    includeWithoutDate: v.optional(v.boolean()),
    customPeriodStart: v.optional(v.string()),
    customPeriodEnd: v.optional(v.string()),
    criteriaDateField: v.optional(criteriaDateFieldValidator),
    sourceMode: v.optional(v.union(v.literal("crm"), v.literal("upstream"))),
    sourceSettlementId: v.optional(v.id("settlements")),
    selectedProductNames: v.optional(v.array(v.string())),
  },
  handler: async (ctx, args) => {
    await requireSettlementAdmin(ctx, args.adminToken);

    const schedule = computeSettlementSchedule(
      args.productType,
      args.periodYear,
      args.periodMonth,
      args.round
    );

    const criteriaDateField: CriteriaDateField = args.criteriaDateField ?? "default";
    const effectivePeriodStart =
      normalizeDateYmd(args.customPeriodStart) || schedule.periodStart;
    const effectivePeriodEnd =
      normalizeDateYmd(args.customPeriodEnd) || schedule.periodEnd;
    const effectiveDateFieldLabel = getCriteriaDateFieldLabel(
      args.productType,
      criteriaDateField
    );

    const [productRule, partnerConfig, specialRates, channels] =
      await Promise.all([
        ctx.db
          .query("settlement_product_rules")
          .withIndex("by_productType", (q) => q.eq("productType", args.productType))
          .first(),
        args.scope === "partner" && args.partnerSubdomain
          ? ctx.db
              .query("settlement_partner_configs")
              .withIndex("by_partnerSubdomain", (q) =>
                q.eq("partnerSubdomain", args.partnerSubdomain!)
              )
              .first()
          : Promise.resolve(null),
        args.scope === "partner" && args.partnerSubdomain
          ? ctx.db
              .query("settlement_special_rates")
              .withIndex("by_partnerSubdomain_and_productType", (q) =>
                q
                  .eq("partnerSubdomain", args.partnerSubdomain!)
                  .eq("productType", args.productType)
              )
              .take(200)
          : ctx.db
              .query("settlement_special_rates")
              .withIndex("by_scope_and_productType", (q) =>
                q.eq("scope", "upstream").eq("productType", args.productType)
              )
              .take(200),
        ctx.db.query("channels").take(300),
      ]);

    const channelMap = new Map<string, string>();
    const parentOfChannel = new Map<string, string>();
    for (const ch of channels) {
      channelMap.set(ch.subdomain, ch.channelName);
      if (ch.parentChannelId) {
        parentOfChannel.set(ch.subdomain, ch.parentChannelId);
      }
    }
    const allowedPartnerSubdomains =
      args.scope === "partner" && args.partnerSubdomain
        ? buildAllowedPartnerSubdomains(channels, args.partnerSubdomain)
        : new Set<string>();

    const defaultSeed = DEFAULT_PRODUCT_RULES.find(
      (r) => r.productType === args.productType
    )!;

    const baseUnitAmount =
      args.scope === "partner"
        ? args.productType === "special299"
          ? partnerConfig?.special299PerAccount ?? 0
          : partnerConfig?.living144BaseAmount ?? 0
        : productRule?.baseUnitAmount ?? defaultSeed.baseUnitAmount;

    const baseRatePercent =
      args.scope === "partner"
        ? partnerConfig?.lgSubscribeRatePercent ?? 0
        : productRule?.baseRatePercent ?? defaultSeed.baseRatePercent ?? 9;

    const candidates: Array<{
      inquiryId?: Id<"inquiries">;
      customerName: string;
      customerPhone?: string;
      channelId?: string;
      channelName?: string;
      productName: string;
      applianceName: string;
      modelName?: string;
      criteriaDate: string;
      accountCount: number;
      subscriptionMonths?: number;
      monthlySubscriptionFee?: number;
      totalSubscriptionFee?: number;
      commissionRate?: number;
      unitAmount?: number;
      appliedRuleName: string;
      settlementAmount: number;
      upstreamSettlementAmount?: number;
      inquiryStatus?: string;
      dateMissing?: boolean;
    }> = [];

    const selectedProductSet =
      args.selectedProductNames && args.selectedProductNames.length > 0
        ? new Set(args.selectedProductNames.map((n) => n.trim()).filter(Boolean))
        : null;

    // ---------------------------------------------------------------
    // A. 하위 파트너 정산내역서: 원청 정산요청서 기준 추출 모드
    // ---------------------------------------------------------------
    if (args.scope === "partner" && args.sourceMode === "upstream") {
      let sourceSettlement: Doc<"settlements"> | null = null;
      if (args.sourceSettlementId) {
        const doc = await ctx.db.get("settlements", args.sourceSettlementId);
        if (doc && doc.scope === "upstream") {
          sourceSettlement = doc;
        }
      }

      if (!sourceSettlement) {
        return {
          schedule,
          effectivePeriodStart,
          effectivePeriodEnd,
          effectiveDateFieldLabel,
          candidates: [],
          baseUnitAmount,
          baseRatePercent,
          sourceStatementNo: undefined as string | undefined,
          partnerBreakdown: [] as Array<{ subdomain: string; name: string; count: number }>,
          upstreamTotalCount: 0,
        };
      }

      const rawItems = await ctx.db
        .query("settlement_items")
        .withIndex("by_settlementId", (q) => q.eq("settlementId", sourceSettlement!._id))
        .take(2000);
      const activeItems = rawItems
        .filter((i) => i.itemStatus !== "excluded")
        .sort((a, b) => a.order - b.order || a.createdAt - b.createdAt);

      const uniqueInqIds = Array.from(
        new Set(
          activeItems
            .map((i) => i.inquiryId)
            .filter((id): id is Id<"inquiries"> => Boolean(id))
        )
      );
      const inqMap = new Map<string, Doc<"inquiries">>();
      await Promise.all(
        uniqueInqIds.map(async (id) => {
          const doc = await ctx.db.get("inquiries", id);
          if (doc) inqMap.set(String(id), doc);
        })
      );

      // 파트너별 건수 요약 (어떤 파트너에 고객이 있는지 바로 안내)
      const breakdownMap = new Map<string, { subdomain: string; name: string; count: number }>();
      for (const item of activeItems) {
        const inq = item.inquiryId ? inqMap.get(String(item.inquiryId)) : undefined;
        const rawCh = (item.channelId || inq?.channelId || "").trim();
        const ch = rawCh && rawCh !== "default" ? rawCh : "본사";
        const chLabel = ch === "본사" ? "본사(직접)" : channelMap.get(ch) || ch;
        const entry = breakdownMap.get(ch) || { subdomain: ch, name: chLabel, count: 0 };
        entry.count++;
        breakdownMap.set(ch, entry);
      }
      const partnerBreakdown = Array.from(breakdownMap.values()).sort(
        (a, b) => b.count - a.count || a.name.localeCompare(b.name, "ko")
      );

      const hasCustomDateFilter = Boolean(
        normalizeDateYmd(args.customPeriodStart) || normalizeDateYmd(args.customPeriodEnd)
      );

      for (const item of activeItems) {
        const inq = item.inquiryId ? inqMap.get(String(item.inquiryId)) : undefined;
        const rawCh = (item.channelId || inq?.channelId || "").trim();
        const ch = rawCh && rawCh !== "default" ? rawCh : "";

        if (args.partnerSubdomain) {
          if (!ch || !allowedPartnerSubdomains.has(ch)) continue;
        }

        if (selectedProductSet) {
          const itemProdName = (item.productName || "").trim();
          const inqProdName = (inq?.productName || "").trim();
          if (
            !selectedProductSet.has(itemProdName) &&
            !(inqProdName && selectedProductSet.has(inqProdName))
          ) {
            continue;
          }
        }

        const itemDate =
          criteriaDateField !== "default" && inq
            ? resolveInquiryCriteriaDate(inq, args.productType, criteriaDateField) ||
              item.criteriaDate
            : item.criteriaDate;

        if (hasCustomDateFilter) {
          if (!itemDate) {
            if (!args.includeWithoutDate) continue;
          } else if (itemDate < effectivePeriodStart || itemDate > effectivePeriodEnd) {
            continue;
          }
        }

        const applianceName =
          (item.applianceName || "").trim() ||
          (inq ? extractInquiryApplianceName(inq) : item.productName);
        const modelName =
          (item.modelName || "").trim() ||
          (inq ? extractInquiryModelName(inq) : undefined) ||
          undefined;
        const accountCount =
          item.accountCount || (inq ? parseAccountCount(inq.account || inq.bsonAccountCount) : 1);
        const lgPricing =
          args.productType === "lg_subscribe"
            ? inq
              ? extractLgSubscriptionPricing(inq)
              : {
                  months: item.subscriptionMonths || 72,
                  monthlyFee: item.monthlySubscriptionFee || 0,
                  totalSubscriptionFee: item.totalSubscriptionFee || 0,
                }
            : undefined;
        const totalSubFee =
          item.totalSubscriptionFee ?? lgPricing?.totalSubscriptionFee;

        const calc = calculateItemCommission({
          productType: args.productType,
          applianceText: `${applianceName} ${modelName || ""}`.trim(),
          productName: item.productName,
          accountCount,
          totalSubscriptionFee: totalSubFee,
          baseUnitAmount,
          baseRatePercent,
          specialRates,
        });

        candidates.push({
          inquiryId: item.inquiryId,
          customerName: item.customerName,
          customerPhone: item.customerPhone || inq?.phone,
          channelId: ch || undefined,
          channelName: ch ? channelMap.get(ch) || item.channelName || ch : "본사",
          productName: item.productName,
          applianceName,
          modelName,
          criteriaDate: itemDate || sourceSettlement.periodStart,
          accountCount: calc.accountCount,
          subscriptionMonths: item.subscriptionMonths ?? lgPricing?.months,
          monthlySubscriptionFee: item.monthlySubscriptionFee ?? lgPricing?.monthlyFee,
          totalSubscriptionFee: totalSubFee,
          commissionRate: calc.commissionRate,
          unitAmount: calc.unitAmount,
          appliedRuleName: calc.appliedRuleName,
          settlementAmount: calc.settlementAmount,
          upstreamSettlementAmount: item.settlementAmount,
          inquiryStatus: inq?.status,
          dateMissing: false,
        });
      }

      candidates.sort((a, b) => {
      if (!a.criteriaDate && b.criteriaDate) return 1;
      if (a.criteriaDate && !b.criteriaDate) return -1;
      return a.criteriaDate.localeCompare(b.criteriaDate);
    });

      return {
        schedule,
        effectivePeriodStart,
        effectivePeriodEnd,
        effectiveDateFieldLabel,
        candidates,
        baseUnitAmount,
        baseRatePercent,
        sourceStatementNo: sourceSettlement.statementNo,
        partnerBreakdown,
        upstreamTotalCount: activeItems.length,
      };
    }

    // ---------------------------------------------------------------
    // B. CRM(inquiries) 직접 조회 모드
    // ---------------------------------------------------------------
    const inquiries = await ctx.db
      .query("inquiries")
      .withIndex("by_createdAt")
      .order("desc")
      .take(3000);

    for (const inq of inquiries) {
      if (isCancelledStatus(inq.status)) continue;
      if (
        args.productType === "lg_subscribe" &&
        inq.lgSubscribeStatus &&
        isCancelledStatus(inq.lgSubscribeStatus)
      ) {
        continue;
      }

      if (selectedProductSet) {
        if (!selectedProductSet.has((inq.productName || "").trim())) {
          continue;
        }
      } else {
        const classified = classifyInquirySettlementProduct(inq);
        if (classified !== args.productType) continue;
      }

      if (args.scope === "partner" && args.partnerSubdomain) {
        const ch = (inq.channelId || "").trim();
        if (!ch || !allowedPartnerSubdomains.has(ch)) continue;
      }

      // 지급 기준일 추출 (사용자 선택 옵션 또는 상품 기본 기준일)
      const rawCriteriaDate = resolveInquiryCriteriaDate(
        inq,
        args.productType,
        criteriaDateField
      );
      let criteriaDate = rawCriteriaDate;
      let dateMissing = false;

      if (!criteriaDate) {
        if (!args.includeWithoutDate) continue;
        dateMissing = true;
        criteriaDate = "";
      } else {
        if (criteriaDate < effectivePeriodStart || criteriaDate > effectivePeriodEnd) {
          continue;
        }
      }

      const applianceName = extractInquiryApplianceName(inq);
      const modelName = extractInquiryModelName(inq);
      const accountCount = parseAccountCount(inq.account || inq.bsonAccountCount);
      const lgPricing =
        args.productType === "lg_subscribe"
          ? extractLgSubscriptionPricing(inq)
          : undefined;

      const calc = calculateItemCommission({
        productType: args.productType,
        applianceText: `${applianceName} ${modelName || ""}`.trim(),
        productName: inq.productName,
        accountCount,
        totalSubscriptionFee: lgPricing?.totalSubscriptionFee,
        baseUnitAmount,
        baseRatePercent,
        specialRates,
      });

      const chId = inq.channelId && inq.channelId !== "default" ? inq.channelId : undefined;
      candidates.push({
        inquiryId: inq._id,
        customerName: inq.name,
        customerPhone: inq.phone,
        channelId: chId,
        channelName: chId ? channelMap.get(chId) || chId : "본사",
        productName: inq.productName,
        applianceName,
        modelName,
        criteriaDate,
        accountCount: calc.accountCount,
        subscriptionMonths: lgPricing?.months,
        monthlySubscriptionFee: lgPricing?.monthlyFee,
        totalSubscriptionFee: lgPricing?.totalSubscriptionFee,
        commissionRate: calc.commissionRate,
        unitAmount: calc.unitAmount,
        appliedRuleName: calc.appliedRuleName,
        settlementAmount: calc.settlementAmount,
        inquiryStatus: inq.status,
        dateMissing,
      });
    }

    candidates.sort((a, b) => {
      if (!a.criteriaDate && b.criteriaDate) return 1;
      if (a.criteriaDate && !b.criteriaDate) return -1;
      return a.criteriaDate.localeCompare(b.criteriaDate);
    });

    return {
      schedule,
      effectivePeriodStart,
      effectivePeriodEnd,
      effectiveDateFieldLabel,
      candidates,
      baseUnitAmount,
      baseRatePercent,
      sourceStatementNo: undefined as string | undefined,
      partnerBreakdown: [] as Array<{ subdomain: string; name: string; count: number }>,
      upstreamTotalCount: 0,
    };
  },
});

// =========================================================================
// 5. 정산서(정산요청서 / 정산내역서) 생성 · 수정 · 상태변경 · 선택삭제
// =========================================================================

const draftItemInputValidator = v.object({
  inquiryId: v.optional(v.id("inquiries")),
  customerName: v.string(),
  customerPhone: v.optional(v.string()),
  channelId: v.optional(v.string()),
  channelName: v.optional(v.string()),
  productName: v.string(),
  applianceName: v.optional(v.string()),
  modelName: v.optional(v.string()),
  criteriaDate: v.string(),
  accountCount: v.optional(v.number()),
  subscriptionMonths: v.optional(v.number()),
  monthlySubscriptionFee: v.optional(v.number()),
  totalSubscriptionFee: v.optional(v.number()),
  commissionRate: v.optional(v.number()),
  unitAmount: v.optional(v.number()),
  appliedRuleName: v.optional(v.string()),
  settlementAmount: v.number(),
  memo: v.optional(v.string()),
});

export const createSettlement = mutation({
  args: {
    adminToken: v.string(),
    scope: scopeValidator,
    productType: productTypeValidator,
    periodYear: v.number(),
    periodMonth: v.number(),
    round: v.union(v.literal(1), v.literal(2)),
    title: v.optional(v.string()),
    payerCompany: v.optional(v.string()),
    payeeCompany: v.optional(v.string()),
    partnerSubdomain: v.optional(v.string()),
    partnerName: v.optional(v.string()),
    vatIncluded: v.optional(v.boolean()),
    withholdingTaxRate: v.optional(v.number()),
    bankAccountInfo: v.optional(v.string()),
    memo: v.optional(v.string()),
    customPeriodStart: v.optional(v.string()),
    customPeriodEnd: v.optional(v.string()),
    criteriaDateField: v.optional(criteriaDateFieldValidator),
    sourceSettlementId: v.optional(v.id("settlements")),
    items: v.array(draftItemInputValidator),
  },
  handler: async (ctx, args) => {
    const session = await requireSettlementAdmin(ctx, args.adminToken);
    const now = Date.now();

    const productRule = await ctx.db
      .query("settlement_product_rules")
      .withIndex("by_productType", (q) => q.eq("productType", args.productType))
      .first();

    const defaultSeed = DEFAULT_PRODUCT_RULES.find(
      (r) => r.productType === args.productType
    )!;

    const partnerConfig =
      args.scope === "partner" && args.partnerSubdomain
        ? await ctx.db
            .query("settlement_partner_configs")
            .withIndex("by_partnerSubdomain", (q) =>
              q.eq("partnerSubdomain", args.partnerSubdomain!)
            )
            .first()
        : null;

    const schedule = computeSettlementSchedule(
      args.productType,
      args.periodYear,
      args.periodMonth,
      args.round
    );

    const periodStart = normalizeDateYmd(args.customPeriodStart) || schedule.periodStart;
    const periodEnd = normalizeDateYmd(args.customPeriodEnd) || schedule.periodEnd;
    const criteriaField = args.criteriaDateField && args.criteriaDateField !== "default"
      ? args.criteriaDateField
      : undefined;
    const criteriaLabel = getCriteriaDateFieldLabel(args.productType, args.criteriaDateField);

    let sourceSettlementId: Id<"settlements"> | undefined;
    let sourceStatementNo: string | undefined;
    if (args.scope === "partner" && args.sourceSettlementId) {
      const src = await ctx.db.get("settlements", args.sourceSettlementId);
      if (src && src.scope === "upstream") {
        sourceSettlementId = src._id;
        sourceStatementNo = src.statementNo;
      }
    }

    const criteriaSummary = sourceStatementNo
      ? `원청 정산요청서(${sourceStatementNo}) 기준 · ${criteriaLabel} (${periodStart} ~ ${periodEnd})`
      : periodStart !== schedule.periodStart || periodEnd !== schedule.periodEnd || criteriaField
        ? `${criteriaLabel} 기준 (${periodStart} ~ ${periodEnd}) / 지급예정일 ${schedule.scheduledPayDate}`
        : schedule.criteriaSummary;

    const existingSameMonth = await ctx.db
      .query("settlements")
      .withIndex("by_productType_and_periodYear_and_periodMonth", (q) =>
        q
          .eq("productType", args.productType)
          .eq("periodYear", args.periodYear)
          .eq("periodMonth", args.periodMonth)
      )
      .take(200);

    const statementNo = buildStatementNo(
      args.scope,
      args.productType,
      args.periodYear,
      args.periodMonth,
      args.round,
      existingSameMonth.length + 1
    );

    const documentType = args.scope === "upstream" ? "request" : "statement";
    const docLabel = documentType === "request" ? "정산요청서" : "정산내역서";
    const prodLabel = productRule?.displayName || defaultSeed.displayName;
    const roundSuffix =
      args.productType === "living144" ? ` (${args.round}회차)` : "";
    const partnerPrefix =
      args.scope === "partner" && (args.partnerName || partnerConfig?.partnerName)
        ? `[${args.partnerName || partnerConfig?.partnerName}] `
        : "";

    const title =
      args.title?.trim() ||
      `${partnerPrefix}${args.periodYear}년 ${args.periodMonth}월 ${prodLabel}${roundSuffix} ${docLabel}`;

    const payerCompany =
      args.payerCompany?.trim() ||
      (args.scope === "partner"
        ? productRule?.payeeCompany || defaultSeed.payeeCompany
        : productRule?.payerCompany || defaultSeed.payerCompany);

    const payeeCompany =
      args.payeeCompany?.trim() ||
      (args.scope === "partner"
        ? args.partnerName || partnerConfig?.partnerName || args.partnerSubdomain || "하위 파트너"
        : productRule?.payeeCompany || defaultSeed.payeeCompany);

    const vatIncluded =
      args.vatIncluded ??
      (args.scope === "partner"
        ? partnerConfig?.vatIncluded ?? true
        : productRule?.vatIncluded ?? true);

    const withholdingTaxRate =
      args.withholdingTaxRate ??
      (args.scope === "partner" ? partnerConfig?.withholdingTaxRate ?? 0 : 0);

    const bankAccountInfo =
      args.bankAccountInfo?.trim() ||
      (args.scope === "partner"
        ? [partnerConfig?.bankName, partnerConfig?.bankAccount, partnerConfig?.bankHolder]
            .filter(Boolean)
            .join(" / ") || undefined
        : productRule?.bankAccountInfo || undefined);

    const totals = calculateSettlementTotals(
      args.items.map((i) => i.settlementAmount),
      vatIncluded,
      withholdingTaxRate
    );

    const settlementId = await ctx.db.insert("settlements", {
      statementNo,
      scope: args.scope,
      documentType,
      productType: args.productType,
      title,
      periodYear: args.periodYear,
      periodMonth: args.periodMonth,
      round: args.round,
      periodStart,
      periodEnd,
      scheduledPayDate: schedule.scheduledPayDate,
      originalPayDate: schedule.originalPayDate,
      holidayAdjustedNote: schedule.holidayAdjustedNote,
      payerCompany,
      payeeCompany,
      partnerSubdomain:
        args.scope === "partner" ? args.partnerSubdomain?.trim() : undefined,
      partnerName:
        args.scope === "partner"
          ? args.partnerName?.trim() || partnerConfig?.partnerName
          : undefined,
      criteriaSummary,
      criteriaDateField: criteriaField,
      sourceSettlementId,
      sourceStatementNo,
      vatIncluded,
      itemCount: args.items.length,
      totalSupplyAmount: totals.totalSupplyAmount,
      totalVatAmount: totals.totalVatAmount,
      totalAmount: totals.totalAmount,
      withholdingTaxRate,
      withholdingTaxAmount: totals.withholdingTaxAmount,
      netPayableAmount: totals.netPayableAmount,
      status: "draft",
      emailSentCount: 0,
      bankAccountInfo,
      memo: args.memo?.trim() || undefined,
      createdBy: session.accountId,
      createdAt: now,
      updatedAt: now,
    });

    for (let idx = 0; idx < args.items.length; idx++) {
      const item = args.items[idx];
      await ctx.db.insert("settlement_items", {
        settlementId,
        inquiryId: item.inquiryId,
        customerName: item.customerName.trim(),
        customerPhone: item.customerPhone?.trim() || undefined,
        channelId: item.channelId?.trim() || undefined,
        channelName: item.channelName?.trim() || undefined,
        productName: item.productName.trim(),
        applianceName: item.applianceName?.trim() || undefined,
        modelName: item.modelName?.trim() || undefined,
        criteriaDate: item.criteriaDate,
        accountCount: item.accountCount,
        subscriptionMonths: item.subscriptionMonths,
        monthlySubscriptionFee: item.monthlySubscriptionFee,
        totalSubscriptionFee: item.totalSubscriptionFee,
        commissionRate: item.commissionRate,
        unitAmount: item.unitAmount,
        appliedRuleName: item.appliedRuleName,
        settlementAmount: Math.round(item.settlementAmount),
        itemStatus: "pending",
        memo: item.memo?.trim() || undefined,
        order: idx,
        createdAt: now,
        updatedAt: now,
      });
    }

    await recordHistory(ctx, {
      settlementId,
      statementNo,
      scope: args.scope,
      partnerSubdomain:
        args.scope === "partner" ? args.partnerSubdomain?.trim() : undefined,
      productType: args.productType,
      actionType: "statement_created",
      title: `${docLabel} 생성 (${statementNo})`,
      detail: `${title} | ${args.items.length}건 | 총 ${totals.totalAmount.toLocaleString("ko-KR")}원 | 지급예정일 ${schedule.scheduledPayDate}`,
      actor: session.accountId,
      amountSnapshot: totals.totalAmount,
    });

    return { settlementId, statementNo };
  },
});

export const updateSettlementStatus = mutation({
  args: {
    adminToken: v.string(),
    settlementId: v.id("settlements"),
    status: statusValidator,
    paidAt: v.optional(v.string()),
    paidAmount: v.optional(v.number()),
    requestedAt: v.optional(v.string()),
    memo: v.optional(v.string()),
    syncItemsCompleted: v.optional(v.boolean()),
  },
  handler: async (ctx, args) => {
    const session = await requireSettlementAdmin(ctx, args.adminToken);
    const existing = await ctx.db.get("settlements", args.settlementId);
    if (!existing) throw new Error("정산서를 찾을 수 없습니다.");

    const now = Date.now();
    const todayYmd = normalizeDateYmd(now)!;

    const nextPaidAt =
      args.paidAt !== undefined
        ? args.paidAt.trim() || undefined
        : args.status === "completed"
          ? existing.paidAt || todayYmd
          : existing.paidAt;

    const nextPaidAmount =
      args.paidAmount !== undefined
        ? args.paidAmount
        : args.status === "completed"
          ? existing.netPayableAmount ?? existing.totalAmount
          : existing.paidAmount;

    const nextRequestedAt =
      args.requestedAt !== undefined
        ? args.requestedAt.trim() || undefined
        : args.status === "requested" || args.status === "sent"
          ? existing.requestedAt || todayYmd
          : existing.requestedAt;

    await ctx.db.patch("settlements", args.settlementId, {
      status: args.status,
      paidAt: nextPaidAt,
      paidAmount: nextPaidAmount,
      requestedAt: nextRequestedAt,
      memo: args.memo !== undefined ? args.memo.trim() || undefined : existing.memo,
      updatedAt: now,
    });

    if (args.syncItemsCompleted && args.status === "completed") {
      const items = await ctx.db
        .query("settlement_items")
        .withIndex("by_settlementId", (q) => q.eq("settlementId", args.settlementId))
        .take(2000);
      for (const item of items) {
        if (item.itemStatus === "pending") {
          await ctx.db.patch("settlement_items", item._id, {
            itemStatus: "completed",
            itemPaidAt: nextPaidAt || todayYmd,
            updatedAt: now,
          });
        }
      }
    }

    const prevLabel = getStatusLabel(existing.status, existing.scope);
    const nextLabel = getStatusLabel(args.status, existing.scope);
    const datePart = nextPaidAt
      ? ` | ${existing.scope === "upstream" ? "입금일" : "지급일"}: ${nextPaidAt}`
      : "";
    const amtPart =
      nextPaidAmount !== undefined
        ? ` | ${existing.scope === "upstream" ? "실입금액" : "실지급액"}: ${nextPaidAmount.toLocaleString("ko-KR")}원`
        : "";

    await recordHistory(ctx, {
      settlementId: args.settlementId,
      statementNo: existing.statementNo,
      scope: existing.scope,
      partnerSubdomain: existing.partnerSubdomain,
      productType: existing.productType,
      actionType: args.status === "completed" ? "payment_recorded" : "status_changed",
      title: `정산 상태 변경: ${prevLabel} → ${nextLabel}`,
      detail: `${existing.title}${datePart}${amtPart}${args.memo ? ` | 메모: ${args.memo}` : ""}`,
      actor: session.accountId,
      amountSnapshot: nextPaidAmount ?? existing.totalAmount,
      meta: { prevStatus: existing.status, nextStatus: args.status, paidAt: nextPaidAt },
    });

    return true;
  },
});

export const updateSettlementMeta = mutation({
  args: {
    adminToken: v.string(),
    settlementId: v.id("settlements"),
    title: v.optional(v.string()),
    payerCompany: v.optional(v.string()),
    payeeCompany: v.optional(v.string()),
    scheduledPayDate: v.optional(v.string()),
    bankAccountInfo: v.optional(v.string()),
    vatIncluded: v.optional(v.boolean()),
    withholdingTaxRate: v.optional(v.number()),
    memo: v.optional(v.string()),
  },
  handler: async (ctx, args) => {
    const session = await requireSettlementAdmin(ctx, args.adminToken);
    const existing = await ctx.db.get("settlements", args.settlementId);
    if (!existing) throw new Error("정산서를 찾을 수 없습니다.");

    const patch: Record<string, any> = { updatedAt: Date.now() };
    if (args.title !== undefined) patch.title = args.title.trim();
    if (args.payerCompany !== undefined) patch.payerCompany = args.payerCompany.trim();
    if (args.payeeCompany !== undefined) patch.payeeCompany = args.payeeCompany.trim();
    if (args.scheduledPayDate !== undefined) patch.scheduledPayDate = args.scheduledPayDate.trim();
    if (args.bankAccountInfo !== undefined)
      patch.bankAccountInfo = args.bankAccountInfo.trim() || undefined;
    if (args.vatIncluded !== undefined) patch.vatIncluded = args.vatIncluded;
    if (args.withholdingTaxRate !== undefined) patch.withholdingTaxRate = args.withholdingTaxRate;
    if (args.memo !== undefined) patch.memo = args.memo.trim() || undefined;

    await ctx.db.patch("settlements", args.settlementId, patch);
    await recalcSettlementTotals(ctx, args.settlementId);

    await recordHistory(ctx, {
      settlementId: args.settlementId,
      statementNo: existing.statementNo,
      scope: existing.scope,
      partnerSubdomain: existing.partnerSubdomain,
      productType: existing.productType,
      actionType: "statement_updated",
      title: `정산서 기본정보 수정 (${existing.statementNo})`,
      detail: `${patch.title || existing.title}`,
      actor: session.accountId,
    });

    return true;
  },
});

export const bulkDeleteSettlements = mutation({
  args: {
    adminToken: v.string(),
    ids: v.array(v.id("settlements")),
  },
  handler: async (ctx, args) => {
    const session = await requireSettlementAdmin(ctx, args.adminToken);
    let deleted = 0;
    const labels: string[] = [];

    for (const id of args.ids) {
      const settlement = await ctx.db.get("settlements", id);
      if (!settlement) continue;

      labels.push(`${settlement.statementNo}(${settlement.title})`);

      // Delete child items in batches
      while (true) {
        const batch = await ctx.db
          .query("settlement_items")
          .withIndex("by_settlementId", (q) => q.eq("settlementId", id))
          .take(200);
        if (batch.length === 0) break;
        for (const item of batch) {
          await ctx.db.delete("settlement_items", item._id);
        }
      }

      await ctx.db.delete("settlements", id);
      deleted++;
    }

    if (deleted > 0) {
      await recordHistory(ctx, {
        scope: "system",
        actionType: "statement_deleted",
        title: `정산서 ${deleted}건 선택 삭제`,
        detail: labels.join(", "),
        actor: session.accountId,
      });
    }

    return { deleted };
  },
});

// =========================================================================
// 6. 정산 상세 내역(settlement_items) 추가 · 수정 · 상태변경 · 선택삭제
// =========================================================================

export const addSettlementItem = mutation({
  args: {
    adminToken: v.string(),
    settlementId: v.id("settlements"),
    item: draftItemInputValidator,
  },
  handler: async (ctx, args) => {
    const session = await requireSettlementAdmin(ctx, args.adminToken);
    const settlement = await ctx.db.get("settlements", args.settlementId);
    if (!settlement) throw new Error("정산서를 찾을 수 없습니다.");

    const existingItems = await ctx.db
      .query("settlement_items")
      .withIndex("by_settlementId", (q) => q.eq("settlementId", args.settlementId))
      .take(2000);

    const now = Date.now();
    const itemId = await ctx.db.insert("settlement_items", {
      settlementId: args.settlementId,
      inquiryId: args.item.inquiryId,
      customerName: args.item.customerName.trim(),
      customerPhone: args.item.customerPhone?.trim() || undefined,
      channelId: args.item.channelId?.trim() || undefined,
      channelName: args.item.channelName?.trim() || undefined,
      productName: args.item.productName.trim(),
      applianceName: args.item.applianceName?.trim() || undefined,
      modelName: args.item.modelName?.trim() || undefined,
      criteriaDate: args.item.criteriaDate,
      accountCount: args.item.accountCount,
      subscriptionMonths: args.item.subscriptionMonths,
      monthlySubscriptionFee: args.item.monthlySubscriptionFee,
      totalSubscriptionFee: args.item.totalSubscriptionFee,
      commissionRate: args.item.commissionRate,
      unitAmount: args.item.unitAmount,
      appliedRuleName: args.item.appliedRuleName,
      settlementAmount: Math.round(args.item.settlementAmount),
      itemStatus: "pending",
      memo: args.item.memo?.trim() || undefined,
      order: existingItems.length,
      createdAt: now,
      updatedAt: now,
    });

    const totals = await recalcSettlementTotals(ctx, args.settlementId);

    await recordHistory(ctx, {
      settlementId: args.settlementId,
      statementNo: settlement.statementNo,
      scope: settlement.scope,
      partnerSubdomain: settlement.partnerSubdomain,
      productType: settlement.productType,
      actionType: "item_added",
      title: `정산 항목 추가: ${args.item.customerName}`,
      detail: `${args.item.applianceName || args.item.productName} | ${Math.round(args.item.settlementAmount).toLocaleString("ko-KR")}원`,
      actor: session.accountId,
      amountSnapshot: totals?.totalAmount,
    });

    return itemId;
  },
});

export const updateSettlementItem = mutation({
  args: {
    adminToken: v.string(),
    itemId: v.id("settlement_items"),
    customerName: v.optional(v.string()),
    customerPhone: v.optional(v.string()),
    applianceName: v.optional(v.string()),
    modelName: v.optional(v.string()),
    criteriaDate: v.optional(v.string()),
    accountCount: v.optional(v.number()),
    subscriptionMonths: v.optional(v.number()),
    monthlySubscriptionFee: v.optional(v.number()),
    totalSubscriptionFee: v.optional(v.number()),
    commissionRate: v.optional(v.number()),
    unitAmount: v.optional(v.number()),
    appliedRuleName: v.optional(v.string()),
    settlementAmount: v.optional(v.number()),
    itemStatus: v.optional(itemStatusValidator),
    itemPaidAt: v.optional(v.string()),
    memo: v.optional(v.string()),
  },
  handler: async (ctx, args) => {
    const session = await requireSettlementAdmin(ctx, args.adminToken);
    const existing = await ctx.db.get("settlement_items", args.itemId);
    if (!existing) throw new Error("정산 항목을 찾을 수 없습니다.");

    const settlement = await ctx.db.get("settlements", existing.settlementId);
    if (!settlement) throw new Error("상위 정산서를 찾을 수 없습니다.");

    const { adminToken: _t, itemId, ...rest } = args;
    const patch: Record<string, any> = { updatedAt: Date.now() };
    for (const [k, val] of Object.entries(rest)) {
      if (val !== undefined) {
        patch[k] = k === "settlementAmount" ? Math.round(Number(val)) : val;
      }
    }

    await ctx.db.patch("settlement_items", itemId, patch);
    const totals = await recalcSettlementTotals(ctx, existing.settlementId);

    await recordHistory(ctx, {
      settlementId: existing.settlementId,
      statementNo: settlement.statementNo,
      scope: settlement.scope,
      partnerSubdomain: settlement.partnerSubdomain,
      productType: settlement.productType,
      actionType: "item_updated",
      title: `정산 항목 수정: ${patch.customerName || existing.customerName}`,
      detail: `금액 ${(patch.settlementAmount ?? existing.settlementAmount).toLocaleString("ko-KR")}원 | 상태: ${patch.itemStatus || existing.itemStatus}`,
      actor: session.accountId,
      amountSnapshot: totals?.totalAmount,
    });

    return true;
  },
});

export const bulkDeleteSettlementItems = mutation({
  args: {
    adminToken: v.string(),
    settlementId: v.id("settlements"),
    itemIds: v.array(v.id("settlement_items")),
  },
  handler: async (ctx, args) => {
    const session = await requireSettlementAdmin(ctx, args.adminToken);
    const settlement = await ctx.db.get("settlements", args.settlementId);
    if (!settlement) throw new Error("정산서를 찾을 수 없습니다.");

    let deleted = 0;
    const names: string[] = [];
    for (const id of args.itemIds) {
      const item = await ctx.db.get("settlement_items", id);
      if (item && item.settlementId === args.settlementId) {
        names.push(item.customerName);
        await ctx.db.delete("settlement_items", id);
        deleted++;
      }
    }

    const totals = await recalcSettlementTotals(ctx, args.settlementId);

    if (deleted > 0) {
      await recordHistory(ctx, {
        settlementId: args.settlementId,
        statementNo: settlement.statementNo,
        scope: settlement.scope,
        partnerSubdomain: settlement.partnerSubdomain,
        productType: settlement.productType,
        actionType: "item_deleted",
        title: `정산 항목 ${deleted}건 선택 삭제`,
        detail: `${names.join(", ")} (변경 후 총액: ${(totals?.totalAmount ?? 0).toLocaleString("ko-KR")}원)`,
        actor: session.accountId,
        amountSnapshot: totals?.totalAmount,
      });
    }

    return { deleted };
  },
});

// =========================================================================
// 7. 메일 주소록 등록 · 수정 · 선택삭제
// =========================================================================

export const saveContact = mutation({
  args: {
    adminToken: v.string(),
    id: v.optional(v.id("settlement_contacts")),
    name: v.string(),
    company: v.string(),
    email: v.string(),
    phone: v.optional(v.string()),
    role: v.optional(v.string()),
    category: contactCategoryValidator,
    partnerSubdomain: v.optional(v.string()),
    defaultCc: v.optional(v.boolean()),
    memo: v.optional(v.string()),
  },
  handler: async (ctx, args) => {
    const session = await requireSettlementAdmin(ctx, args.adminToken);
    const now = Date.now();
    const { id, adminToken: _t, ...rest } = args;

    const payload = {
      name: rest.name.trim(),
      company: rest.company.trim(),
      email: rest.email.trim().toLowerCase(),
      phone: rest.phone?.trim() || undefined,
      role: rest.role?.trim() || undefined,
      category: rest.category,
      partnerSubdomain: rest.partnerSubdomain?.trim() || undefined,
      defaultCc: Boolean(rest.defaultCc),
      memo: rest.memo?.trim() || undefined,
      updatedAt: now,
    };

    if (!payload.email.includes("@")) {
      throw new Error("올바른 이메일 주소를 입력해 주세요.");
    }

    let contactId: Id<"settlement_contacts">;
    if (id) {
      await ctx.db.patch("settlement_contacts", id, payload);
      contactId = id;
    } else {
      contactId = await ctx.db.insert("settlement_contacts", {
        ...payload,
        createdAt: now,
      });
    }

    await recordHistory(ctx, {
      scope: "system",
      actionType: "contact_updated",
      title: `메일 주소록 ${id ? "수정" : "등록"}: ${payload.company} ${payload.name}`,
      detail: `${payload.email}`,
      actor: session.accountId,
    });

    return contactId;
  },
});

export const bulkDeleteContacts = mutation({
  args: {
    adminToken: v.string(),
    ids: v.array(v.id("settlement_contacts")),
  },
  handler: async (ctx, args) => {
    const session = await requireSettlementAdmin(ctx, args.adminToken);
    let deleted = 0;
    const labels: string[] = [];
    for (const id of args.ids) {
      const doc = await ctx.db.get("settlement_contacts", id);
      if (doc) {
        labels.push(`${doc.name}(${doc.email})`);
        await ctx.db.delete("settlement_contacts", id);
        deleted++;
      }
    }
    if (deleted > 0) {
      await recordHistory(ctx, {
        scope: "system",
        actionType: "contact_deleted",
        title: `메일 주소록 ${deleted}건 선택 삭제`,
        detail: labels.join(", "),
        actor: session.accountId,
      });
    }
    return { deleted };
  },
});

// =========================================================================
// 8. 히스토리 기록 (엑셀 다운로드 등) 및 히스토리 선택 삭제
// =========================================================================

export const logExcelDownload = mutation({
  args: {
    sessionToken: v.string(),
    proxySubdomain: v.optional(v.string()),
    settlementId: v.id("settlements"),
    fileName: v.string(),
  },
  handler: async (ctx, args) => {
    const viewer = await resolveViewerScope(ctx, args.sessionToken, args.proxySubdomain);
    const settlement = await ctx.db.get("settlements", args.settlementId);
    if (!settlement) return false;
    if (
      !viewer.isAdmin &&
      (settlement.scope !== "partner" ||
        settlement.partnerSubdomain !== viewer.partnerSubdomain)
    ) {
      throw new Error("접근 권한이 없습니다.");
    }

    await recordHistory(ctx, {
      settlementId: args.settlementId,
      statementNo: settlement.statementNo,
      scope: settlement.scope,
      partnerSubdomain: settlement.partnerSubdomain,
      productType: settlement.productType,
      actionType: "excel_downloaded",
      title: `엑셀 다운로드 (${settlement.statementNo})`,
      detail: `파일명: ${args.fileName}`,
      actor: viewer.actor,
      amountSnapshot: settlement.totalAmount,
    });
    return true;
  },
});

export const bulkDeleteHistories = mutation({
  args: {
    adminToken: v.string(),
    ids: v.array(v.id("settlement_histories")),
  },
  handler: async (ctx, args) => {
    await requireSettlementAdmin(ctx, args.adminToken);
    let deleted = 0;
    for (const id of args.ids) {
      const doc = await ctx.db.get("settlement_histories", id);
      if (doc) {
        await ctx.db.delete("settlement_histories", id);
        deleted++;
      }
    }
    return { deleted };
  },
});

// =========================================================================
// 9. 내부 함수 (이메일 발송 Action용 데이터 조회 및 발송 이력 기록)
// =========================================================================

export const internalGetEmailDispatchContext = internalQuery({
  args: {
    adminToken: v.string(),
    settlementId: v.id("settlements"),
  },
  handler: async (ctx, args) => {
    const session = await requireSettlementAdmin(ctx, args.adminToken);
    const settlement = await ctx.db.get("settlements", args.settlementId);
    if (!settlement) {
      throw new Error("정산서를 찾을 수 없습니다.");
    }
    const items = await ctx.db
      .query("settlement_items")
      .withIndex("by_settlementId", (q) => q.eq("settlementId", args.settlementId))
      .take(2000);
    items.sort((a, b) => a.order - b.order || a.createdAt - b.createdAt);

    const settings = await ctx.db.query("settings").first();

    return {
      actor: session.accountId,
      settlement,
      items,
      emailConfig: settings?.email || null,
      footer: settings?.footer || null,
    };
  },
});

export const internalGetEmailConfig = internalQuery({
  args: { adminToken: v.string() },
  handler: async (ctx, args) => {
    const session = await requireSettlementAdmin(ctx, args.adminToken);
    const settings = await ctx.db.query("settings").first();
    return {
      actor: session.accountId,
      emailConfig: settings?.email || null,
      footer: settings?.footer || null,
    };
  },
});

export const internalRecordEmailResult = internalMutation({
  args: {
    settlementId: v.optional(v.id("settlements")),
    actor: v.string(),
    success: v.boolean(),
    to: v.array(v.string()),
    cc: v.array(v.string()),
    subject: v.string(),
    attachmentName: v.optional(v.string()),
    errorMessage: v.optional(v.string()),
    autoMarkSent: v.optional(v.boolean()),
  },
  handler: async (ctx, args) => {
    const now = Date.now();
    const todayYmd = normalizeDateYmd(now)!;

    if (args.settlementId) {
      const settlement = await ctx.db.get("settlements", args.settlementId);
      if (settlement) {
        if (args.success) {
          const patch: Record<string, any> = {
            lastEmailSentAt: now,
            lastEmailRecipients: args.to,
            emailSentCount: (settlement.emailSentCount || 0) + 1,
            updatedAt: now,
          };
          if (args.autoMarkSent && settlement.status === "draft") {
            patch.status = settlement.scope === "upstream" ? "requested" : "sent";
            patch.requestedAt = settlement.requestedAt || todayYmd;
          }
          await ctx.db.patch("settlements", args.settlementId, patch);
        }

        await recordHistory(ctx, {
          settlementId: args.settlementId,
          statementNo: settlement.statementNo,
          scope: settlement.scope,
          partnerSubdomain: settlement.partnerSubdomain,
          productType: settlement.productType,
          actionType: args.success ? "email_sent" : "email_failed",
          title: args.success
            ? `정산서 이메일 발송 완료 (${settlement.statementNo})`
            : `정산서 이메일 발송 실패 (${settlement.statementNo})`,
          detail: args.success
            ? `수신: ${args.to.join(", ")}${args.cc.length ? ` | 참조: ${args.cc.join(", ")}` : ""}${args.attachmentName ? ` | 첨부: ${args.attachmentName}` : ""}`
            : `수신: ${args.to.join(", ")} | 오류: ${args.errorMessage || "알 수 없는 오류"}`,
          actor: args.actor,
          amountSnapshot: settlement.totalAmount,
          meta: {
            to: args.to,
            cc: args.cc,
            subject: args.subject,
            attachmentName: args.attachmentName,
            errorMessage: args.errorMessage,
          },
        });
      }
    } else {
      await recordHistory(ctx, {
        scope: "system",
        actionType: args.success ? "email_test_sent" : "email_test_failed",
        title: args.success ? "테스트 이메일 발송 완료" : "테스트 이메일 발송 실패",
        detail: args.success
          ? `수신: ${args.to.join(", ")} | 제목: ${args.subject}`
          : `수신: ${args.to.join(", ")} | 오류: ${args.errorMessage || "알 수 없는 오류"}`,
        actor: args.actor,
      });
    }

    return true;
  },
});
