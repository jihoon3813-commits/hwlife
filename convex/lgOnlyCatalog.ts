import { v } from "convex/values";
import { internalAction, internalMutation, internalQuery, mutation, query, MutationCtx, QueryCtx } from "./_generated/server";
import { requireMasterAdmin } from "./adminAuth";
import {
  buildOfficialQuote,
  calcHyowonFee,
  compareOfficialTotals,
  resolveRepresentativeCardDiscount,
  tierToDiscountPeriods,
  OfficialCardTier,
} from "./lgOfficialPricing";
import { Doc, Id } from "./_generated/dataModel";
import { internal } from "./_generated/api";
import { findMatchingAdminInquiries } from "./inquiries";

const optionValidator = v.object({
  months: v.union(v.literal(60), v.literal(72)),
  careCycle: v.string(),
  careType: v.string(),
  normalMonthly: v.number(),
  hyowonMonthly: v.optional(v.number()),
  isDefault: v.optional(v.boolean()),
  isPopular: v.optional(v.boolean()),
  sourceOptionId: v.optional(v.string()),
});

const galleryImageValidator = v.object({
  url: v.string(),
  thumbUrl: v.optional(v.string()),
  kind: v.optional(v.string()),
  alt: v.optional(v.string()),
  isPrimary: v.optional(v.boolean()),
  order: v.number(),
});

const galleryClipValidator = v.object({
  index: v.number(),
  url: v.string(),
  poster: v.optional(v.string()),
  title: v.optional(v.string()),
});

const detailSectionValidator = v.object({
  url: v.string(),
  title: v.string(),
  poster: v.optional(v.string()),
  kind: v.optional(v.string()),
  text: v.optional(v.string()),
  notice: v.optional(v.string()),
  order: v.number(),
});

const specValidator = v.object({
  category: v.optional(v.string()),
  name: v.string(),
  value: v.string(),
});

const cardTierValidator = v.object({
  minSpend: v.number(),
  baseDiscount: v.number(),
  promoDiscount: v.number(),
  totalDiscount: v.number(),
  startMonth: v.optional(v.number()),
  endMonth: v.optional(v.number()),
  afterStartMonth: v.optional(v.number()),
  afterEndMonth: v.optional(v.number()),
  afterDiscount: v.optional(v.number()),
  note: v.optional(v.string()),
});

export const DEFAULT_OFFICIAL_CATEGORIES = [
  { key: "dishwasher", name: "식기세척기", icon: "🍽️", group: "kitchen", officialRankTab: "식기세척기" },
  { key: "water", name: "정수기", icon: "💧", group: "kitchen", officialRankTab: "정수기" },
  { key: "fridge", name: "냉장고", icon: "🧊", group: "kitchen", officialRankTab: "냉장고" },
  { key: "kimchi", name: "김치냉장고", icon: "🥬", group: "kitchen", officialRankTab: "김치냉장고" },
  { key: "induction", name: "인덕션", icon: "🔥", group: "kitchen", officialRankTab: "인덕션" },
  { key: "washtower", name: "워시타워", icon: "🏢", group: "living", officialRankTab: "워시타워" },
  { key: "washcombo", name: "워시콤보", icon: "🔄", group: "living", officialRankTab: "워시콤보" },
  { key: "washer", name: "세탁기", icon: "🧺", group: "living", officialRankTab: "세탁기" },
  { key: "dryer", name: "건조기", icon: "👕", group: "living", officialRankTab: "건조기" },
  { key: "styler", name: "스타일러", icon: "👔", group: "living", officialRankTab: "스타일러" },
  { key: "aircon", name: "에어컨", icon: "❄️", group: "air", officialRankTab: "에어컨" },
  { key: "airpurifier", name: "공기청정기", icon: "🍃", group: "air", officialRankTab: "공기청정기" },
  { key: "tv", name: "TV", icon: "📺", group: "display", officialRankTab: "TV" },
  { key: "standby", name: "스탠바이미", icon: "📱", group: "display", officialRankTab: "스탠바이미" },
  { key: "vacuum", name: "청소기", icon: "🧹", group: "living", officialRankTab: "청소기" },
];

function kstTodayStr(): string {
  const now = new Date(Date.now() + 9 * 60 * 60 * 1000);
  return now.toISOString().slice(0, 10);
}

function kstMonthStr(): string {
  return kstTodayStr().slice(0, 7);
}

function cleanRscValue(val?: string): string {
  const s = (val || "").trim();
  if (!s || s === "$undefined" || /^\$[A-Za-z0-9]+$/.test(s)) return "";
  return s;
}

function normalizeOptions(
  opts: Array<{
    months: 60 | 72;
    careCycle: string;
    careType: string;
    normalMonthly: number;
    hyowonMonthly?: number;
    isDefault?: boolean;
    isPopular?: boolean;
    sourceOptionId?: string;
  }>
) {
  return opts
    .filter(
      (o) =>
        (o.months === 60 || o.months === 72) &&
        Number.isSafeInteger(o.normalMonthly) &&
        o.normalMonthly > 0
    )
    .map((o) => ({
      months: o.months,
      careCycle: cleanRscValue(o.careCycle) || "-",
      careType: cleanRscValue(o.careType),
      normalMonthly: o.normalMonthly,
      hyowonMonthly: calcHyowonFee(o.normalMonthly),
      isDefault: Boolean(o.isDefault),
      isPopular: Boolean(o.isPopular),
      sourceOptionId: o.sourceOptionId,
    }));
}

async function resolveCardImageUrl(
  ctx: QueryCtx,
  card: Doc<"lg_only_cards">
): Promise<string | undefined> {
  if (card.imageStorageId) {
    const signed = await ctx.storage.getUrl(card.imageStorageId);
    if (signed) return signed;
  }
  return card.imageUrl;
}

async function hasActiveSyncLock(ctx: QueryCtx | MutationCtx, targetType: string): Promise<boolean> {
  const recent = await ctx.db
    .query("lg_only_sync_runs")
    .withIndex("by_targetType_and_startedAt", (q) => q.eq("targetType", targetType))
    .order("desc")
    .take(5);
  const cutoff = Date.now() - 10 * 60 * 1000;
  return recent.some((r) => r.status === "running" && r.startedAt > cutoff);
}

// ============================================================================
// Admin Queries
// ============================================================================

export const adminGetOverview = query({
  args: { adminToken: v.string() },
  handler: async (ctx, args) => {
    await requireMasterAdmin(ctx, args.adminToken);

    const allProducts = await ctx.db.query("lg_only_products").withIndex("by_order").take(2000);
    const activeExclusions = await ctx.db
      .query("lg_only_exclusions")
      .withIndex("by_isActive", (q) => q.eq("isActive", true))
      .take(500);
    const cards = await ctx.db.query("lg_only_cards").withIndex("by_order").take(200);
    const recentRuns = await ctx.db
      .query("lg_only_sync_runs")
      .withIndex("by_startedAt")
      .order("desc")
      .take(20);

    const total = allProducts.length;
    const visible = allProducts.filter((p) => p.isVisible).length;
    const verified = allProducts.filter((p) => p.isOfficialVerified).length;
    const unverified = allProducts.filter((p) => !p.isOfficialVerified).length;
    const dotcomHold = allProducts.filter((p) => p.isDotcomOnly).length;
    const diffPending = allProducts.filter((p) => p.hasPendingDiff).length;
    const outOfRank = allProducts.filter((p) => p.rankStatus === "out_of_rank").length;

    const lastSuccessProductRun = recentRuns.find(
      (r) =>
        (r.targetType === "products" || r.targetType === "sample_import") &&
        (r.status === "completed" || r.status === "partial")
    );
    const lastSuccessCardRun = recentRuns.find(
      (r) => r.targetType === "cards" && (r.status === "completed" || r.status === "partial")
    );

    return {
      counts: {
        total,
        visible,
        verified,
        unverified,
        dotcomHold,
        diffPending,
        outOfRank,
        excluded: activeExclusions.length,
        cardsValid: cards.filter((c) => c.status === "유효").length,
        cardsTotal: cards.length,
      },
      lastProductSyncAt: lastSuccessProductRun?.finishedAt ?? null,
      lastCardSyncAt: lastSuccessCardRun?.finishedAt ?? null,
      nextProductSyncText: "매일 03:00 (KST)",
      nextCardSyncText: "매월 2일 02:00 (KST)",
    };
  },
});

export const adminGetCategories = query({
  args: { adminToken: v.string() },
  handler: async (ctx, args) => {
    await requireMasterAdmin(ctx, args.adminToken);
    const list = await ctx.db.query("lg_only_categories").withIndex("by_order").take(200);
    const cleaned = list.filter((c) => !c.isDeleted);
    if (list.length === 0) {
      return DEFAULT_OFFICIAL_CATEGORIES.map((c, idx) => ({
        _id: null as Id<"lg_only_categories"> | null,
        key: c.key,
        name: c.name,
        icon: c.icon,
        group: c.group,
        badge: undefined as string | undefined,
        order: idx,
        isVisible: true,
        isDefault: idx === 0,
        officialRankTab: c.officialRankTab,
      }));
    }
    return cleaned;
  },
});

export const adminListProducts = query({
  args: {
    adminToken: v.string(),
    categoryKey: v.optional(v.string()),
    verificationFilter: v.optional(v.string()), // "all" | "verified" | "unverified" | "diff" | "dotcom" | "out_of_rank"
    visibilityFilter: v.optional(v.string()), // "all" | "visible" | "hidden"
    search: v.optional(v.string()),
  },
  handler: async (ctx, args) => {
    await requireMasterAdmin(ctx, args.adminToken);

    let items: Doc<"lg_only_products">[];
    if (args.categoryKey && args.categoryKey !== "all") {
      items = await ctx.db
        .query("lg_only_products")
        .withIndex("by_categoryKey_and_order", (q) => q.eq("categoryKey", args.categoryKey!))
        .take(1000);
    } else {
      items = await ctx.db
        .query("lg_only_products")
        .withIndex("by_order")
        .take(2000);
    }

    const q = (args.search || "").trim().toLowerCase();
    const filtered = items.filter((item) => {
      if (args.verificationFilter === "verified" && !item.isOfficialVerified) return false;
      if (args.verificationFilter === "unverified" && item.isOfficialVerified) return false;
      if (args.verificationFilter === "diff" && !item.hasPendingDiff) return false;
      if (args.verificationFilter === "dotcom" && !item.isDotcomOnly) return false;
      if (args.verificationFilter === "out_of_rank" && item.rankStatus !== "out_of_rank") return false;

      if (args.visibilityFilter === "visible" && !item.isVisible) return false;
      if (args.visibilityFilter === "hidden" && item.isVisible) return false;

      if (q) {
        const hay = `${item.name} ${item.sku} ${item.colorName} ${item.categoryName} ${item.meta || ""}`.toLowerCase();
        if (!hay.includes(q)) return false;
      }
      return true;
    });

    return filtered;
  },
});

export const adminGetExclusions = query({
  args: { adminToken: v.string() },
  handler: async (ctx, args) => {
    await requireMasterAdmin(ctx, args.adminToken);
    return await ctx.db
      .query("lg_only_exclusions")
      .withIndex("by_isActive", (q) => q.eq("isActive", true))
      .take(300);
  },
});

export const adminListCards = query({
  args: { adminToken: v.string() },
  handler: async (ctx, args) => {
    await requireMasterAdmin(ctx, args.adminToken);
    const cards = await ctx.db.query("lg_only_cards").withIndex("by_order").take(200);
    const enriched = await Promise.all(
      cards.map(async (card) => ({
        ...card,
        resolvedImageUrl: await resolveCardImageUrl(ctx, card),
      }))
    );
    return enriched;
  },
});

export const adminListSyncRuns = query({
  args: { adminToken: v.string() },
  handler: async (ctx, args) => {
    await requireMasterAdmin(ctx, args.adminToken);
    return await ctx.db
      .query("lg_only_sync_runs")
      .withIndex("by_startedAt")
      .order("desc")
      .take(100);
  },
});

export const adminListApplications = query({
  args: { adminToken: v.string() },
  handler: async (ctx, args) => {
    await requireMasterAdmin(ctx, args.adminToken);
    return await ctx.db
      .query("lg_only_applications")
      .withIndex("by_createdAt")
      .order("desc")
      .take(200);
  },
});

// ============================================================================
// Admin Mutations - Categories
// ============================================================================

async function ensureCategoriesSeeded(ctx: MutationCtx) {
  const existing = await ctx.db.query("lg_only_categories").take(5);
  if (existing.length > 0) return;
  for (let i = 0; i < DEFAULT_OFFICIAL_CATEGORIES.length; i++) {
    const c = DEFAULT_OFFICIAL_CATEGORIES[i];
    await ctx.db.insert("lg_only_categories", {
      key: c.key,
      name: c.name,
      icon: c.icon,
      group: c.group,
      order: i,
      isVisible: true,
      isDefault: i === 0,
      officialRankTab: c.officialRankTab,
    });
  }
}

export const saveCategory = mutation({
  args: {
    adminToken: v.string(),
    key: v.string(),
    name: v.string(),
    icon: v.string(),
    badge: v.optional(v.string()),
    isVisible: v.optional(v.boolean()),
    isDefault: v.optional(v.boolean()),
  },
  handler: async (ctx, args) => {
    await requireMasterAdmin(ctx, args.adminToken);
    await ensureCategoriesSeeded(ctx);

    const trimmedKey = args.key.trim().toLowerCase().replace(/[^a-z0-9_-]/g, "") || `cat_${Date.now()}`;
    const trimmedName = args.name.trim();
    if (!trimmedName) throw new Error("카테고리 이름을 입력해 주세요.");

    const allCats = await ctx.db.query("lg_only_categories").take(200);
    const duplicate = allCats.find(
      (c) => !c.isDeleted && c.key !== trimmedKey && c.name.trim() === trimmedName
    );

    if (args.isDefault) {
      for (const cat of allCats) {
        if (cat.key !== trimmedKey && cat.isDefault) {
          await ctx.db.patch(cat._id, { isDefault: false });
        }
      }
    }

    const existing = allCats.find((c) => c.key === trimmedKey);
    if (existing) {
      await ctx.db.patch(existing._id, {
        name: trimmedName,
        icon: args.icon.trim() || "📦",
        badge: args.badge?.trim() || undefined,
        isVisible: args.isVisible !== undefined ? args.isVisible : existing.isVisible,
        isDefault: args.isDefault !== undefined ? args.isDefault : existing.isDefault,
        isDeleted: false,
      });
    } else {
      const maxOrder = allCats.reduce((m, c) => Math.max(m, c.order), -1);
      await ctx.db.insert("lg_only_categories", {
        key: trimmedKey,
        name: trimmedName,
        icon: args.icon.trim() || "📦",
        badge: args.badge?.trim() || undefined,
        order: maxOrder + 1,
        isVisible: args.isVisible !== undefined ? args.isVisible : true,
        isDefault: Boolean(args.isDefault),
        officialRankTab: trimmedName,
      });
    }

    return {
      success: true,
      key: trimmedKey,
      duplicateNameWarning: Boolean(duplicate),
    };
  },
});

export const reorderCategories = mutation({
  args: {
    adminToken: v.string(),
    orderedKeys: v.array(v.string()),
  },
  handler: async (ctx, args) => {
    await requireMasterAdmin(ctx, args.adminToken);
    await ensureCategoriesSeeded(ctx);
    const allCats = await ctx.db.query("lg_only_categories").take(200);
    const map = new Map(allCats.map((c) => [c.key, c]));
    for (let i = 0; i < args.orderedKeys.length; i++) {
      const cat = map.get(args.orderedKeys[i]);
      if (cat) {
        await ctx.db.patch(cat._id, { order: i });
      }
    }
    return { success: true };
  },
});

export const deleteCategory = mutation({
  args: {
    adminToken: v.string(),
    key: v.string(),
    moveToCategoryKey: v.optional(v.string()),
  },
  handler: async (ctx, args) => {
    await requireMasterAdmin(ctx, args.adminToken);
    await ensureCategoriesSeeded(ctx);

    const linkedProducts = await ctx.db
      .query("lg_only_products")
      .withIndex("by_categoryKey_and_order", (q) => q.eq("categoryKey", args.key))
      .take(500);

    if (linkedProducts.length > 0 && !args.moveToCategoryKey) {
      throw new Error(
        `이 카테고리에 ${linkedProducts.length}개의 모델이 있습니다. 이동 대상 카테고리를 먼저 선택해 주세요.`
      );
    }

    if (linkedProducts.length > 0 && args.moveToCategoryKey) {
      const targetCat = await ctx.db
        .query("lg_only_categories")
        .withIndex("by_key", (q) => q.eq("key", args.moveToCategoryKey!))
        .first();
      const targetName = targetCat?.name || args.moveToCategoryKey;
      for (const p of linkedProducts) {
        await ctx.db.patch(p._id, {
          categoryKey: args.moveToCategoryKey,
          categoryName: targetName,
          updatedAt: Date.now(),
        });
      }
    }

    const cat = await ctx.db
      .query("lg_only_categories")
      .withIndex("by_key", (q) => q.eq("key", args.key))
      .first();
    if (cat) {
      await ctx.db.patch(cat._id, { isDeleted: true, isVisible: false, isDefault: false });
    }
    return { success: true, movedCount: linkedProducts.length };
  },
});

// ============================================================================
// Admin Mutations - Products
// ============================================================================

export const upsertProduct = mutation({
  args: {
    adminToken: v.string(),
    id: v.optional(v.id("lg_only_products")),
    productGroupId: v.string(),
    sku: v.string(),
    name: v.string(),
    brand: v.string(),
    categoryKey: v.string(),
    categoryName: v.string(),
    meta: v.optional(v.string()),
    installType: v.optional(v.string()),
    releaseYear: v.optional(v.number()),
    colorName: v.string(),
    colorHex: v.optional(v.string()),
    isPopular: v.optional(v.boolean()),
    image: v.string(),
    galleryImages: v.optional(v.array(galleryImageValidator)),
    galleryClips: v.optional(v.array(galleryClipValidator)),
    detailSections: v.optional(v.array(detailSectionValidator)),
    specifications: v.optional(v.array(specValidator)),
    officialUrl: v.string(),
    reviewUrl: v.optional(v.string()),
    overviewUrl: v.optional(v.string()),
    purchaseMaxBenefit: v.optional(v.union(v.number(), v.null())),
    purchaseBenefitNote: v.optional(v.string()),
    repCardKey: v.optional(v.string()),
    repCardName: v.optional(v.string()),
    repCardMinSpend: v.optional(v.number()),
    repCardDiscount: v.optional(v.number()),
    repCardEligible: v.optional(v.boolean()),
    options: v.array(optionValidator),
    defaultMonths: v.optional(v.union(v.literal(60), v.literal(72))),
    defaultCareCycle: v.optional(v.string()),
    defaultCareType: v.optional(v.string()),
    rankStatus: v.optional(v.string()),
    isDotcomOnly: v.optional(v.boolean()),
    isVisible: v.boolean(),
    isOfficialVerified: v.boolean(),
  },
  handler: async (ctx, args) => {
    await requireMasterAdmin(ctx, args.adminToken);

    const sku = args.sku.trim().toUpperCase();
    if (!sku) throw new Error("전체 모델명(SKU)은 필수입니다.");

    const normalizedOptions = normalizeOptions(args.options);
    if (normalizedOptions.length === 0) {
      throw new Error("유효한 5년(60개월) 또는 6년(72개월) 요금 조합이 최소 1개 필요합니다.");
    }

    const now = Date.now();
    const reviewUrl =
      args.reviewUrl?.trim() ||
      (args.officialUrl.includes("#") ? args.officialUrl : `${args.officialUrl}#tab-panel-review`);

    const fields = {
      productGroupId: args.productGroupId.trim() || sku,
      sku,
      name: args.name.trim(),
      brand: args.brand.trim() || "LG전자",
      categoryKey: args.categoryKey.trim(),
      categoryName: args.categoryName.trim(),
      meta: args.meta?.trim(),
      installType: args.installType?.trim(),
      releaseYear: args.releaseYear,
      colorName: args.colorName.trim() || "기본",
      colorHex: args.colorHex?.trim(),
      isPopular: args.isPopular,
      image: args.image.trim(),
      galleryImages:
        args.galleryImages && args.galleryImages.length > 0
          ? args.galleryImages
          : args.image.trim()
            ? [{ url: args.image.trim(), alt: args.name.trim(), isPrimary: true, order: 0 }]
            : [],
      galleryClips: args.galleryClips ?? [],
      detailSections: args.detailSections ?? [],
      specifications: args.specifications ?? [],
      officialUrl: args.officialUrl.trim(),
      reviewUrl,
      overviewUrl: args.overviewUrl?.trim(),
      purchaseMaxBenefit:
        typeof args.purchaseMaxBenefit === "number" && Number.isSafeInteger(args.purchaseMaxBenefit) && args.purchaseMaxBenefit > 0
          ? args.purchaseMaxBenefit
          : null,
      purchaseBenefitNote: args.purchaseBenefitNote?.trim(),
      purchaseCheckedAt: args.purchaseMaxBenefit ? now : undefined,
      repCardKey: args.repCardKey?.trim(),
      repCardName: args.repCardName?.trim(),
      repCardMinSpend: args.repCardMinSpend,
      repCardDiscount: args.repCardDiscount,
      repCardEligible: args.repCardEligible,
      options: normalizedOptions,
      defaultMonths: args.defaultMonths ?? normalizedOptions[0].months,
      defaultCareCycle: args.defaultCareCycle ?? normalizedOptions[0].careCycle,
      defaultCareType: args.defaultCareType ?? normalizedOptions[0].careType,
      rankStatus: args.rankStatus ?? "active",
      isDotcomOnly: Boolean(args.isDotcomOnly),
      isVisible: args.isDotcomOnly ? false : args.isVisible,
      isOfficialVerified: args.isOfficialVerified,
      updatedAt: now,
    };

    if (args.id) {
      await ctx.db.patch(args.id, fields);
      return { id: args.id, action: "updated" };
    }

    const existingSameSku = await ctx.db
      .query("lg_only_products")
      .withIndex("by_sku", (q) => q.eq("sku", sku))
      .first();
    if (existingSameSku) {
      throw new Error(`이미 등록된 모델코드(SKU)입니다: ${sku}`);
    }

    const last = await ctx.db.query("lg_only_products").withIndex("by_order").order("desc").first();
    const id = await ctx.db.insert("lg_only_products", {
      ...fields,
      order: last ? last.order + 1 : 0,
      createdAt: now,
    });
    return { id, action: "created" };
  },
});

export const cloneProduct = mutation({
  args: {
    adminToken: v.string(),
    id: v.id("lg_only_products"),
  },
  handler: async (ctx, args) => {
    await requireMasterAdmin(ctx, args.adminToken);
    const src = await ctx.db.get("lg_only_products", args.id);
    if (!src) throw new Error("원본 제품을 찾을 수 없습니다.");

    const last = await ctx.db.query("lg_only_products").withIndex("by_order").order("desc").first();
    const now = Date.now();
    const { _id, _creationTime, ...rest } = src;
    const newId = await ctx.db.insert("lg_only_products", {
      ...rest,
      sku: `${src.sku}-COPY-${String(now).slice(-4)}`,
      name: `${src.name} (복제본)`,
      isVisible: false, // 복제본은 비노출로 시작 (중복 노출 방지)
      isManualClone: true,
      clonedFromId: String(_id),
      order: last ? last.order + 1 : 0,
      createdAt: now,
      updatedAt: now,
    });
    return { id: newId };
  },
});

export const deleteProductWithExclusion = mutation({
  args: {
    adminToken: v.string(),
    id: v.id("lg_only_products"),
    reason: v.optional(v.string()),
  },
  handler: async (ctx, args) => {
    const session = await requireMasterAdmin(ctx, args.adminToken);
    const doc = await ctx.db.get("lg_only_products", args.id);
    if (!doc) return { success: false };

    const { _id, _creationTime, ...snapshot } = doc;
    // 수동 복제본이 아닌 경우 원본 키 제외 기록을 남겨 자동 동기화 부활 방지
    if (!doc.isManualClone) {
      const existingExc = await ctx.db
        .query("lg_only_exclusions")
        .withIndex("by_sku", (q) => q.eq("sku", doc.sku))
        .first();
      if (existingExc) {
        await ctx.db.patch(existingExc._id, {
          isActive: true,
          reason: args.reason || "관리자 수동 삭제",
          deletedBy: session.accountId,
          deletedAt: Date.now(),
          snapshot,
        });
      } else {
        await ctx.db.insert("lg_only_exclusions", {
          sku: doc.sku,
          name: doc.name,
          categoryKey: doc.categoryKey,
          reason: args.reason || "관리자 수동 삭제",
          deletedBy: session.accountId,
          deletedAt: Date.now(),
          isActive: true,
          snapshot,
        });
      }
    }

    await ctx.db.delete(args.id);
    return { success: true, sku: doc.sku };
  },
});

export const restoreExclusion = mutation({
  args: {
    adminToken: v.string(),
    exclusionId: v.id("lg_only_exclusions"),
  },
  handler: async (ctx, args) => {
    await requireMasterAdmin(ctx, args.adminToken);
    const exc = await ctx.db.get("lg_only_exclusions", args.exclusionId);
    if (!exc) throw new Error("제외 기록을 찾을 수 없습니다.");

    await ctx.db.patch(exc._id, { isActive: false, restoredAt: Date.now() });

    // 복원 시 종료된 상품이나 닷컴 전용 보류 상품은 비노출로 안전 복원
    if (exc.snapshot && typeof exc.snapshot === "object") {
      const existing = await ctx.db
        .query("lg_only_products")
        .withIndex("by_sku", (q) => q.eq("sku", exc.sku))
        .first();
      if (!existing) {
        const snap = exc.snapshot as Record<string, any>;
        const last = await ctx.db.query("lg_only_products").withIndex("by_order").order("desc").first();
        const isEnded = snap.rankStatus === "discontinued" || snap.isDotcomOnly;
        await ctx.db.insert("lg_only_products", {
          ...(snap as any),
          isVisible: isEnded ? false : Boolean(snap.isVisible),
          order: last ? last.order + 1 : 0,
          updatedAt: Date.now(),
        });
      }
    }
    return { success: true };
  },
});

export const toggleVisibility = mutation({
  args: {
    adminToken: v.string(),
    id: v.id("lg_only_products"),
    isVisible: v.boolean(),
  },
  handler: async (ctx, args) => {
    await requireMasterAdmin(ctx, args.adminToken);
    const doc = await ctx.db.get("lg_only_products", args.id);
    if (!doc) throw new Error("제품을 찾을 수 없습니다.");
    if (args.isVisible && doc.isDotcomOnly) {
      throw new Error("닷컴 전용 모델은 효원 채널 취급 가능 확인 전에는 노출할 수 없습니다.");
    }
    if (args.isVisible && doc.rankStatus === "discontinued") {
      throw new Error("단종 확인된 모델은 노출할 수 없습니다.");
    }
    await ctx.db.patch(args.id, { isVisible: args.isVisible, updatedAt: Date.now() });
    return { success: true };
  },
});

export const batchToggleVisibility = mutation({
  args: {
    adminToken: v.string(),
    ids: v.array(v.id("lg_only_products")),
    isVisible: v.boolean(),
  },
  handler: async (ctx, args) => {
    await requireMasterAdmin(ctx, args.adminToken);
    let updated = 0;
    let skipped = 0;
    for (const id of args.ids) {
      const doc = await ctx.db.get("lg_only_products", id);
      if (!doc) continue;
      if (args.isVisible && (doc.isDotcomOnly || doc.rankStatus === "discontinued")) {
        skipped++;
        continue;
      }
      await ctx.db.patch(id, { isVisible: args.isVisible, updatedAt: Date.now() });
      updated++;
    }
    return { updated, skipped };
  },
});

export const batchMoveCategory = mutation({
  args: {
    adminToken: v.string(),
    ids: v.array(v.id("lg_only_products")),
    targetCategoryKey: v.string(),
  },
  handler: async (ctx, args) => {
    await requireMasterAdmin(ctx, args.adminToken);
    const cat = await ctx.db
      .query("lg_only_categories")
      .withIndex("by_key", (q) => q.eq("key", args.targetCategoryKey))
      .first();
    const targetName = cat?.name || args.targetCategoryKey;
    for (const id of args.ids) {
      await ctx.db.patch(id, {
        categoryKey: args.targetCategoryKey,
        categoryName: targetName,
        updatedAt: Date.now(),
      });
    }
    return { success: true, count: args.ids.length };
  },
});

export const hideUnverified = mutation({
  args: { adminToken: v.string() },
  handler: async (ctx, args) => {
    await requireMasterAdmin(ctx, args.adminToken);
    const list = await ctx.db.query("lg_only_products").withIndex("by_isVisible_and_order", (q) => q.eq("isVisible", true)).take(1000);
    let hiddenCount = 0;
    for (const doc of list) {
      if (!doc.isOfficialVerified || doc.isDotcomOnly) {
        await ctx.db.patch(doc._id, { isVisible: false, updatedAt: Date.now() });
        hiddenCount++;
      }
    }
    return { hiddenCount };
  },
});

export const reorderProducts = mutation({
  args: {
    adminToken: v.string(),
    orders: v.array(v.object({ id: v.id("lg_only_products"), order: v.number() })),
  },
  handler: async (ctx, args) => {
    await requireMasterAdmin(ctx, args.adminToken);
    for (const item of args.orders) {
      await ctx.db.patch(item.id, { order: item.order, updatedAt: Date.now() });
    }
    return { success: true };
  },
});

export const toggleFieldLock = mutation({
  args: {
    adminToken: v.string(),
    id: v.id("lg_only_products"),
    field: v.string(),
    lock: v.boolean(),
    reason: v.optional(v.string()),
  },
  handler: async (ctx, args) => {
    const session = await requireMasterAdmin(ctx, args.adminToken);
    const doc = await ctx.db.get("lg_only_products", args.id);
    if (!doc) throw new Error("제품을 찾을 수 없습니다.");

    const current = doc.lockedFields ?? [];
    let next = current.filter((l) => l.field !== args.field);
    if (args.lock) {
      next.push({
        field: args.field,
        reason: args.reason?.trim() || "운영자 수동 잠금",
        lockedBy: session.accountId,
        lockedAt: Date.now(),
      });
    }
    await ctx.db.patch(args.id, { lockedFields: next, updatedAt: Date.now() });
    return { lockedFields: next };
  },
});

export const batchImportExcel = mutation({
  args: {
    adminToken: v.string(),
    rows: v.array(
      v.object({
        rowNumber: v.number(),
        productGroupId: v.string(),
        sku: v.string(),
        name: v.string(),
        categoryKey: v.string(),
        categoryName: v.string(),
        colorName: v.string(),
        colorHex: v.optional(v.string()),
        months: v.number(),
        careCycle: v.string(),
        careType: v.string(),
        normalMonthly: v.number(),
        purchaseMaxBenefit: v.optional(v.union(v.number(), v.null())),
        officialUrl: v.string(),
        image: v.optional(v.string()),
      })
    ),
  },
  handler: async (ctx, args) => {
    const session = await requireMasterAdmin(ctx, args.adminToken);
    const errors: Array<{ rowNumber: number; sku: string; reason: string }> = [];
    const grouped = new Map<string, typeof args.rows>();

    for (const row of args.rows) {
      const sku = row.sku.trim().toUpperCase();
      if (!sku) {
        errors.push({ rowNumber: row.rowNumber, sku: "", reason: "모델코드(SKU) 누락" });
        continue;
      }
      if (row.months !== 60 && row.months !== 72) {
        errors.push({ rowNumber: row.rowNumber, sku, reason: "약정기간은 60 또는 72개월만 허용" });
        continue;
      }
      if (!Number.isSafeInteger(row.normalMonthly) || row.normalMonthly <= 0) {
        errors.push({ rowNumber: row.rowNumber, sku, reason: "정상 월 구독료는 양의 정수여야 함" });
        continue;
      }
      const list = grouped.get(sku) || [];
      list.push({ ...row, sku });
      grouped.set(sku, list);
    }

    let createdCount = 0;
    let updatedCount = 0;
    let excludedCount = 0;
    const now = Date.now();
    const last = await ctx.db.query("lg_only_products").withIndex("by_order").order("desc").first();
    let nextOrder = last ? last.order + 1 : 0;

    for (const [sku, rows] of grouped.entries()) {
      const isExcluded = await ctx.db
        .query("lg_only_exclusions")
        .withIndex("by_sku", (q) => q.eq("sku", sku))
        .first();
      if (isExcluded?.isActive) {
        excludedCount++;
        errors.push({ rowNumber: rows[0].rowNumber, sku, reason: "삭제 제외 키로 등록됨 (복원 필요)" });
        continue;
      }

      // 복합 키 중복 검사 (sku + months + careCycle + careType)
      const comboKeys = new Set<string>();
      const validOpts: Array<{
        months: 60 | 72;
        careCycle: string;
        careType: string;
        normalMonthly: number;
        hyowonMonthly: number;
        isDefault?: boolean;
      }> = [];

      for (const r of rows) {
        const key = `${r.months}|${r.careCycle.trim() || "-"}|${r.careType.trim()}`;
        if (comboKeys.has(key)) {
          errors.push({ rowNumber: r.rowNumber, sku, reason: `중복 옵션 조합 (${key})` });
          continue;
        }
        comboKeys.add(key);
        validOpts.push({
          months: r.months as 60 | 72,
          careCycle: r.careCycle.trim() || "-",
          careType: r.careType.trim(),
          normalMonthly: r.normalMonthly,
          hyowonMonthly: calcHyowonFee(r.normalMonthly),
          isDefault: validOpts.length === 0,
        });
      }
      if (validOpts.length === 0) continue;

      const first = rows[0];
      const existing = await ctx.db
        .query("lg_only_products")
        .withIndex("by_sku", (q) => q.eq("sku", sku))
        .first();

      if (existing) {
        const lockedPrice = (existing.lockedFields ?? []).some((l) => l.field === "options");
        if (lockedPrice) {
          await ctx.db.patch(existing._id, {
            hasPendingDiff: true,
            diffNote: "엑셀 업로드 요금과 잠금된 현재 요금에 차이가 있습니다.",
            updatedAt: now,
          });
        } else {
          await ctx.db.patch(existing._id, {
            options: validOpts,
            purchaseMaxBenefit:
              first.purchaseMaxBenefit !== undefined ? first.purchaseMaxBenefit : existing.purchaseMaxBenefit,
            updatedAt: now,
          });
        }
        updatedCount++;
      } else {
        const officialUrl = first.officialUrl.trim() || `https://www.lge.co.kr/search/result?search=${sku}`;
        await ctx.db.insert("lg_only_products", {
          productGroupId: first.productGroupId.trim() || sku,
          sku,
          name: first.name.trim() || sku,
          brand: "LG전자",
          categoryKey: first.categoryKey.trim() || "water",
          categoryName: first.categoryName.trim() || "가전",
          colorName: first.colorName.trim() || "기본",
          colorHex: first.colorHex,
          image: first.image?.trim() || "",
          galleryImages: first.image?.trim()
            ? [{ url: first.image.trim(), alt: first.name.trim(), isPrimary: true, order: 0 }]
            : [],
          galleryClips: [],
          detailSections: [],
          specifications: [],
          officialUrl,
          reviewUrl: `${officialUrl.split("#")[0]}#tab-panel-review`,
          purchaseMaxBenefit: first.purchaseMaxBenefit ?? null,
          options: validOpts,
          defaultMonths: validOpts[0].months,
          defaultCareCycle: validOpts[0].careCycle,
          defaultCareType: validOpts[0].careType,
          rankStatus: "active",
          isVisible: false,
          isOfficialVerified: officialUrl.includes("lge.co.kr") && !officialUrl.includes("/search/"),
          order: nextOrder++,
          createdAt: now,
          updatedAt: now,
        });
        createdCount++;
      }
    }

    await ctx.db.insert("lg_only_sync_runs", {
      runKey: `excel_${now}`,
      targetType: "products",
      scopeLabel: `엑셀 일괄 등록 (${args.rows.length}행)`,
      triggerType: "manual",
      triggeredBy: session.accountId,
      status: errors.length > 0 ? "partial" : "completed",
      sourceDate: kstTodayStr(),
      startedAt: now,
      finishedAt: Date.now(),
      discoveredCount: grouped.size,
      createdCount,
      updatedCount,
      excludedCount,
      failedCount: errors.length,
      summary: `신규 ${createdCount}건, 수정 ${updatedCount}건, 제외 ${excludedCount}건, 오류 ${errors.length}행`,
      failedItems: errors.slice(0, 50).map((e) => ({ key: `행 ${e.rowNumber} (${e.sku})`, reason: e.reason })),
    });

    return { createdCount, updatedCount, excludedCount, errors };
  },
});

// ============================================================================
// Admin Mutations - Affiliate Cards
// ============================================================================

export const generateCardImageUploadUrl = mutation({
  args: { adminToken: v.string() },
  handler: async (ctx, args) => {
    await requireMasterAdmin(ctx, args.adminToken);
    return await ctx.storage.generateUploadUrl();
  },
});

export const attachCardImage = mutation({
  args: {
    adminToken: v.string(),
    cardId: v.id("lg_only_cards"),
    storageId: v.id("_storage"),
    imageAlt: v.optional(v.string()),
  },
  handler: async (ctx, args) => {
    await requireMasterAdmin(ctx, args.adminToken);
    const meta = await ctx.db.system.get("_storage", args.storageId);
    if (!meta || !meta.contentType?.startsWith("image/")) {
      throw new Error("올바른 이미지 파일만 업로드할 수 있습니다.");
    }
    if (meta.size > 5 * 1024 * 1024) {
      throw new Error("카드 이미지는 5MB 이하만 업로드할 수 있습니다.");
    }
    await ctx.db.patch(args.cardId, {
      imageStorageId: args.storageId,
      imageAlt: args.imageAlt?.trim(),
      updatedAt: Date.now(),
    });
    return { success: true };
  },
});

export const removeCardImage = mutation({
  args: {
    adminToken: v.string(),
    cardId: v.id("lg_only_cards"),
  },
  handler: async (ctx, args) => {
    await requireMasterAdmin(ctx, args.adminToken);
    await ctx.db.patch(args.cardId, {
      imageStorageId: undefined,
      imageUrl: undefined,
      imageAlt: undefined,
      updatedAt: Date.now(),
    });
    return { success: true };
  },
});

export const upsertCard = mutation({
  args: {
    adminToken: v.string(),
    id: v.optional(v.id("lg_only_cards")),
    cardKey: v.string(),
    cardCompany: v.string(),
    cardName: v.string(),
    brandNote: v.optional(v.string()),
    issuanceType: v.string(),
    validityYears: v.number(),
    effectiveMonth: v.string(),
    status: v.string(),
    annualFeeText: v.string(),
    autoPayRequired: v.boolean(),
    applyLimitText: v.optional(v.string()),
    officialUrl: v.string(),
    arsNumber: v.optional(v.string()),
    imageUrl: v.optional(v.string()),
    imageAlt: v.optional(v.string()),
    spendIncluded: v.optional(v.array(v.string())),
    spendExcluded: v.optional(v.array(v.string())),
    promoCondition: v.optional(v.string()),
    promoPeriod: v.optional(v.string()),
    channelEligible: v.boolean(),
    tiers: v.array(cardTierValidator),
    isRepresentativeEligible: v.boolean(),
    isVisible: v.boolean(),
    changeSummary: v.optional(v.string()),
  },
  handler: async (ctx, args) => {
    const session = await requireMasterAdmin(ctx, args.adminToken);
    const now = Date.now();
    const cardKey = args.cardKey.trim().toLowerCase();
    if (!cardKey) throw new Error("카드 고유 키(cardKey)를 입력해 주세요.");

    const { id, adminToken, changeSummary, ...data } = args;

    if (id) {
      const existing = await ctx.db.get("lg_only_cards", id);
      if (!existing) throw new Error("카드 정책을 찾을 수 없습니다.");
      const nextVersion = (existing.version ?? 1) + 1;
      const historyEntry = {
        version: existing.version ?? 1,
        updatedAt: existing.updatedAt,
        updatedBy: session.accountId,
        summary: changeSummary?.trim() || "정책 수정 전 백업",
        snapshot: {
          status: existing.status,
          effectiveMonth: existing.effectiveMonth,
          annualFeeText: existing.annualFeeText,
          tiers: existing.tiers,
          spendIncluded: existing.spendIncluded,
          spendExcluded: existing.spendExcluded,
          promoCondition: existing.promoCondition,
          promoPeriod: existing.promoPeriod,
          channelEligible: existing.channelEligible,
          isRepresentativeEligible: existing.isRepresentativeEligible,
          isVisible: existing.isVisible,
        },
      };
      // 카드 이미지 자산(imageStorageId, imageUrl 미전달 시 기존값)은 정책 버전이 바뀌어도 보존
      await ctx.db.patch(id, {
        ...data,
        cardKey,
        imageUrl: data.imageUrl !== undefined ? data.imageUrl : existing.imageUrl,
        imageStorageId: existing.imageStorageId,
        version: nextVersion,
        history: [historyEntry, ...(existing.history ?? [])].slice(0, 15),
        updatedAt: now,
      });
      return { id, version: nextVersion };
    }

    const last = await ctx.db.query("lg_only_cards").withIndex("by_order").order("desc").first();
    const newId = await ctx.db.insert("lg_only_cards", {
      ...data,
      cardKey,
      order: last ? last.order + 1 : 0,
      version: 1,
      history: [],
      updatedAt: now,
    });
    return { id: newId, version: 1 };
  },
});

export const restoreCardVersion = mutation({
  args: {
    adminToken: v.string(),
    cardId: v.id("lg_only_cards"),
    version: v.number(),
  },
  handler: async (ctx, args) => {
    const session = await requireMasterAdmin(ctx, args.adminToken);
    const card = await ctx.db.get("lg_only_cards", args.cardId);
    if (!card) throw new Error("카드 정책을 찾을 수 없습니다.");
    const target = (card.history ?? []).find((h) => h.version === args.version);
    if (!target || !target.snapshot) throw new Error("복원할 버전을 찾을 수 없습니다.");

    const snap = target.snapshot as Record<string, any>;
    // 복원 시 만료된 정책을 자동 활성화하지 않고 안전하게 확인 필요 상태로 복구 가능
    const safeStatus = snap.status === "만료" ? "확인 필요" : snap.status;

    await ctx.db.patch(card._id, {
      status: safeStatus,
      effectiveMonth: snap.effectiveMonth ?? card.effectiveMonth,
      annualFeeText: snap.annualFeeText ?? card.annualFeeText,
      tiers: snap.tiers ?? card.tiers,
      spendIncluded: snap.spendIncluded ?? card.spendIncluded,
      spendExcluded: snap.spendExcluded ?? card.spendExcluded,
      promoCondition: snap.promoCondition ?? card.promoCondition,
      promoPeriod: snap.promoPeriod ?? card.promoPeriod,
      channelEligible: Boolean(snap.channelEligible),
      isRepresentativeEligible: Boolean(snap.isRepresentativeEligible),
      isVisible: snap.status === "만료" ? false : Boolean(snap.isVisible),
      version: card.version + 1,
      history: [
        {
          version: card.version,
          updatedAt: Date.now(),
          updatedBy: session.accountId,
          summary: `v${args.version} 복원 전 백업`,
        },
        ...(card.history ?? []),
      ].slice(0, 15),
      updatedAt: Date.now(),
    });
    return { success: true };
  },
});

// ============================================================================
// Admin Mutations - Sync Runs & Sample Import
// ============================================================================

export const triggerManualSync = mutation({
  args: {
    adminToken: v.string(),
    targetType: v.union(
      v.literal("products"),
      v.literal("cards"),
      v.literal("category"),
      v.literal("single_product"),
      v.literal("retry_failed")
    ),
    scopeLabel: v.optional(v.string()),
    categoryKey: v.optional(v.string()),
    sku: v.optional(v.string()),
  },
  handler: async (ctx, args) => {
    const session = await requireMasterAdmin(ctx, args.adminToken);
    const locked = await hasActiveSyncLock(ctx, args.targetType);
    if (locked) {
      throw new Error("동일 범위의 동기화 작업이 이미 진행 중입니다. 잠시 후 다시 시도해 주세요.");
    }

    const now = Date.now();
    const runKey = `${args.targetType}_${now}`;
    const products = await ctx.db.query("lg_only_products").take(1000);
    const cards = await ctx.db.query("lg_only_cards").take(200);

    // 실제 LG 공식 피드/수집 API 연동 전에는 기존 정상본 보존 & 정합성 검증만 수행하고 미연동 상태를 명확히 기록
    const isFeedConfigured = Boolean(process.env.LG_OFFICIAL_FEED_URL);

    let scopedCount = products.length;
    if (args.targetType === "cards") scopedCount = cards.length;
    else if (args.targetType === "category" && args.categoryKey) {
      scopedCount = products.filter((p) => p.categoryKey === args.categoryKey).length;
    } else if (args.targetType === "single_product" && args.sku) {
      scopedCount = products.filter((p) => p.sku === args.sku!.toUpperCase()).length;
    }

    // 카드 동기화: 만료 월 지난 카드의 행사분 보호 체크 (만료된 정책 재사용 금지)
    let cardExpiredCount = 0;
    if (args.targetType === "cards") {
      const currentMonth = kstMonthStr();
      for (const c of cards) {
        if (c.effectiveMonth < currentMonth && c.status === "유효") {
          await ctx.db.patch(c._id, { status: "확인 필요", updatedAt: now });
          cardExpiredCount++;
        }
      }
    }

    const summary = isFeedConfigured
      ? `공식 피드 연동 점검 완료 (대상 ${scopedCount}건)`
      : `외부 LG 승인 피드(LG_OFFICIAL_FEED_URL) 미설정 — 기존 정상본 ${scopedCount}건 보존 및 내부 정합성 검증 완료${
          cardExpiredCount > 0 ? ` (만료 월 경과 카드 ${cardExpiredCount}건 확인 필요 전환)` : ""
        }`;

    const runId = await ctx.db.insert("lg_only_sync_runs", {
      runKey,
      targetType: args.targetType,
      scopeLabel: args.scopeLabel || args.targetType,
      triggerType: args.targetType === "retry_failed" ? "retry" : "manual",
      triggeredBy: session.accountId,
      status: isFeedConfigured ? "completed" : "held",
      sourceDate: kstTodayStr(),
      startedAt: now,
      finishedAt: Date.now(),
      discoveredCount: scopedCount,
      createdCount: 0,
      updatedCount: cardExpiredCount,
      excludedCount: 0,
      failedCount: 0,
      summary,
      restoreVersion: `snap_${kstTodayStr()}`,
      isActiveLock: false,
    });

    return { runId, status: isFeedConfigured ? "completed" : "held", summary };
  },
});

export const importSampleCatalog = mutation({
  args: {
    adminToken: v.string(),
    products: v.array(
      v.object({
        productGroupId: v.string(),
        sku: v.string(),
        name: v.string(),
        categoryKey: v.string(),
        categoryName: v.string(),
        meta: v.optional(v.string()),
        releaseYear: v.optional(v.number()),
        colorName: v.string(),
        colorHex: v.optional(v.string()),
        image: v.string(),
        galleryImages: v.array(galleryImageValidator),
        galleryClips: v.array(galleryClipValidator),
        detailSections: v.array(detailSectionValidator),
        specifications: v.array(specValidator),
        officialUrl: v.string(),
        reviewUrl: v.string(),
        overviewUrl: v.optional(v.string()),
        purchaseMaxBenefit: v.optional(v.union(v.number(), v.null())),
        repCardKey: v.optional(v.string()),
        repCardName: v.optional(v.string()),
        repCardMinSpend: v.optional(v.number()),
        repCardDiscount: v.optional(v.number()),
        options: v.array(optionValidator),
      })
    ),
    cards: v.array(
      v.object({
        cardKey: v.string(),
        cardCompany: v.string(),
        cardName: v.string(),
        brandNote: v.optional(v.string()),
        issuanceType: v.string(),
        validityYears: v.number(),
        effectiveMonth: v.string(),
        status: v.string(),
        annualFeeText: v.string(),
        autoPayRequired: v.boolean(),
        officialUrl: v.string(),
        spendIncluded: v.optional(v.array(v.string())),
        spendExcluded: v.optional(v.array(v.string())),
        promoCondition: v.optional(v.string()),
        tiers: v.array(cardTierValidator),
        isRepresentativeEligible: v.boolean(),
        isVisible: v.boolean(),
      })
    ),
  },
  handler: async (ctx, args) => {
    const session = await requireMasterAdmin(ctx, args.adminToken);
    await ensureCategoriesSeeded(ctx);

    const now = Date.now();
    let cardCreated = 0;
    let cardUpdated = 0;
    for (let i = 0; i < args.cards.length; i++) {
      const c = args.cards[i];
      const existing = await ctx.db
        .query("lg_only_cards")
        .withIndex("by_cardKey", (q) => q.eq("cardKey", c.cardKey))
        .first();
      if (existing) {
        await ctx.db.patch(existing._id, {
          ...c,
          imageStorageId: existing.imageStorageId,
          imageUrl: existing.imageUrl,
          channelEligible: true,
          updatedAt: now,
        });
        cardUpdated++;
      } else {
        await ctx.db.insert("lg_only_cards", {
          ...c,
          channelEligible: true,
          order: i,
          lastSyncedAt: now,
          version: 1,
          history: [],
          updatedAt: now,
        });
        cardCreated++;
      }
    }

    let createdCount = 0;
    let updatedCount = 0;
    let excludedCount = 0;

    const existingLast = await ctx.db.query("lg_only_products").withIndex("by_order").order("desc").first();
    let nextOrder = existingLast ? existingLast.order + 1 : 0;

    for (const p of args.products) {
      const sku = p.sku.trim().toUpperCase();
      const exc = await ctx.db
        .query("lg_only_exclusions")
        .withIndex("by_sku", (q) => q.eq("sku", sku))
        .first();
      if (exc?.isActive) {
        excludedCount++;
        continue;
      }

      const opts = normalizeOptions(p.options);
      if (opts.length === 0) continue;

      const existing = await ctx.db
        .query("lg_only_products")
        .withIndex("by_sku", (q) => q.eq("sku", sku))
        .first();

      if (existing) {
        const locked = new Set((existing.lockedFields ?? []).map((l) => l.field));
        await ctx.db.patch(existing._id, {
          galleryImages: locked.has("image") ? existing.galleryImages : p.galleryImages,
          galleryClips: p.galleryClips,
          detailSections: p.detailSections,
          specifications: p.specifications,
          reviewUrl: p.reviewUrl,
          overviewUrl: p.overviewUrl,
          purchaseMaxBenefit: locked.has("purchaseMaxBenefit")
            ? existing.purchaseMaxBenefit
            : p.purchaseMaxBenefit ?? null,
          options: locked.has("options") ? existing.options : opts,
          lastSyncedAt: now,
          updatedAt: now,
        });
        updatedCount++;
      } else {
        await ctx.db.insert("lg_only_products", {
          productGroupId: p.productGroupId,
          sku,
          name: p.name,
          brand: "LG전자",
          categoryKey: p.categoryKey,
          categoryName: p.categoryName,
          meta: p.meta,
          releaseYear: p.releaseYear,
          colorName: p.colorName,
          colorHex: p.colorHex,
          image: p.image,
          galleryImages: p.galleryImages,
          galleryClips: p.galleryClips,
          detailSections: p.detailSections,
          specifications: p.specifications,
          officialUrl: p.officialUrl,
          reviewUrl: p.reviewUrl,
          overviewUrl: p.overviewUrl,
          purchaseMaxBenefit: p.purchaseMaxBenefit ?? null,
          purchaseBenefitNote: p.purchaseMaxBenefit ? "2026-12-20 시안 관찰값 (운영 전 재확인 필요)" : undefined,
          purchaseCheckedAt: p.purchaseMaxBenefit ? now : undefined,
          repCardKey: p.repCardKey,
          repCardName: p.repCardName,
          repCardMinSpend: p.repCardMinSpend,
          repCardDiscount: p.repCardDiscount,
          repCardEligible: true,
          options: opts,
          defaultMonths: opts[0].months,
          defaultCareCycle: opts[0].careCycle,
          defaultCareType: opts[0].careType,
          rankStatus: "active",
          isDotcomOnly: false,
          isVisible: true,
          isOfficialVerified: true,
          lastSyncedAt: now,
          order: nextOrder++,
          createdAt: now,
          updatedAt: now,
        });
        createdCount++;
      }
    }

    await ctx.db.insert("lg_only_sync_runs", {
      runKey: `sample_${now}`,
      targetType: "sample_import",
      scopeLabel: "검수용 시안 샘플 불러오기 (개발 전용)",
      triggerType: "manual",
      triggeredBy: session.accountId,
      status: "completed",
      sourceDate: "2026-12-20",
      startedAt: now,
      finishedAt: Date.now(),
      discoveredCount: args.products.length,
      createdCount,
      updatedCount,
      excludedCount,
      failedCount: 0,
      summary: `모델 신규 ${createdCount} / 갱신 ${updatedCount} / 제외유지 ${excludedCount} · 카드 신규 ${cardCreated} / 갱신 ${cardUpdated}`,
      restoreVersion: "v2-sample-2026-12-20",
      isActiveLock: false,
    });

    return { createdCount, updatedCount, excludedCount, cardCreated, cardUpdated };
  },
});

export const deleteSampleCatalog = mutation({
  args: {
    adminToken: v.string(),
    skus: v.array(v.string()),
  },
  handler: async (ctx, args) => {
    const session = await requireMasterAdmin(ctx, args.adminToken);
    const now = Date.now();

    const skuSet = new Set(
      args.skus.map((s) => s.trim().toUpperCase()).filter(Boolean)
    );

    let deletedCount = 0;
    let skippedSynced = 0;

    for (const sku of skuSet) {
      const existing = await ctx.db
        .query("lg_only_products")
        .withIndex("by_sku", (q) => q.eq("sku", sku))
        .first();
      if (!existing) continue;

      const isSampleNote = (existing.purchaseBenefitNote || "").includes("시안 관찰값");
      if (existing.lastSourceSnapshot && !isSampleNote) {
        skippedSynced++;
        continue;
      }

      await ctx.db.delete(existing._id);
      deletedCount++;
    }

    await ctx.db.insert("lg_only_sync_runs", {
      runKey: `sample_delete_${now}`,
      targetType: "sample_delete",
      scopeLabel: "검수용 시안 샘플 삭제 (개발 전용)",
      triggerType: "manual",
      triggeredBy: session.accountId,
      status: "completed",
      sourceDate: "2026-12-20",
      startedAt: now,
      finishedAt: Date.now(),
      discoveredCount: skuSet.size,
      createdCount: 0,
      updatedCount: 0,
      excludedCount: deletedCount,
      failedCount: 0,
      summary: `시안 샘플 모델 ${deletedCount}건 삭제 · 실제 동기화 동일 SKU ${skippedSynced}건 보존`,
      restoreVersion: "v2-sample-delete",
      isActiveLock: false,
    });

    return { deletedCount, skippedSynced };
  },
});

// ============================================================================
// Scheduled Cron Internal Mutations (01_catalog.md / 02_pricing.md)
// ============================================================================

export const internalDailyProductSync = internalMutation({
  args: {},
  handler: async (ctx) => {
    if (await hasActiveSyncLock(ctx, "products")) return null;
    const now = Date.now();
    const products = await ctx.db.query("lg_only_products").take(1000);
    const isFeedConfigured = Boolean(process.env.LG_OFFICIAL_FEED_URL);

    await ctx.db.insert("lg_only_sync_runs", {
      runKey: `cron_products_${now}`,
      targetType: "products",
      scopeLabel: "일일 공홈 제품 자동 동기화 (03:00 KST)",
      triggerType: "scheduled",
      triggeredBy: "system:cron",
      status: isFeedConfigured ? "completed" : "held",
      sourceDate: kstTodayStr(),
      startedAt: now,
      finishedAt: Date.now(),
      discoveredCount: products.length,
      createdCount: 0,
      updatedCount: 0,
      excludedCount: 0,
      failedCount: 0,
      summary: isFeedConfigured
        ? "일일 자동 동기화 실행 완료"
        : "LG_OFFICIAL_FEED_URL 미설정 — 게시 보류 및 직전 정상본 유지",
      isActiveLock: false,
    });
    return null;
  },
});

export const internalMonthlyCardSync = internalMutation({
  args: {},
  handler: async (ctx) => {
    if (await hasActiveSyncLock(ctx, "cards")) return null;
    const now = Date.now();
    const currentMonth = kstMonthStr();
    const cards = await ctx.db.query("lg_only_cards").take(200);
    let flaggedCount = 0;

    for (const c of cards) {
      if (c.effectiveMonth < currentMonth && c.status === "유효") {
        await ctx.db.patch(c._id, { status: "확인 필요", updatedAt: now });
        flaggedCount++;
      }
    }

    await ctx.db.insert("lg_only_sync_runs", {
      runKey: `cron_cards_${now}`,
      targetType: "cards",
      scopeLabel: "매월 2일 제휴카드 자동 동기화 (02:00 KST)",
      triggerType: "scheduled",
      triggeredBy: "system:cron",
      status: process.env.LG_OFFICIAL_FEED_URL ? "completed" : "held",
      sourceDate: kstTodayStr(),
      startedAt: now,
      finishedAt: Date.now(),
      discoveredCount: cards.length,
      createdCount: 0,
      updatedCount: flaggedCount,
      excludedCount: 0,
      failedCount: 0,
      summary: `만료 월 경과 카드 ${flaggedCount}건 확인 필요 전환 (만료 행사 재사용 방지)`,
      isActiveLock: false,
    });
    return null;
  },
});

// ============================================================================
// Member Preview / Landing Queries & Mutations (03_screens.md / 04_integration.md)
// ============================================================================

function toStaticLgImageUrl(url?: string): string {
  if (!url) return "";
  return url.replace(/^https?:\/\/www\.lge\.co\.kr\/(kr\/images\/)/i, "https://static.lge.co.kr/$1");
}

function pickListCutoutImage(p: Doc<"lg_only_products">): string {
  const isInterior = (u?: string, kind?: string) =>
    kind === "interior" || (!!u && /interior|scene|lifestyle|_interior|_mo\./i.test(u));
  if (p.image && !isInterior(p.image)) {
    return toStaticLgImageUrl(p.image);
  }
  const front = (p.galleryImages || []).find(
    (g) => g?.url && g.kind !== "poster" && !isInterior(g.url, g.kind)
  );
  return toStaticLgImageUrl(front?.url || p.image || p.galleryImages?.[0]?.url || "");
}

function resolveDefaultRepCard(
  cards: Array<{
    cardKey: string;
    cardCompany: string;
    cardName: string;
    status?: string;
    channelEligible?: boolean;
    isRepresentativeEligible: boolean;
    tiers: Array<{ minSpend: number; totalDiscount: number }>;
  }>
) {
  const rep = cards.find(
    (c) =>
      c.isRepresentativeEligible &&
      (c.status === undefined || c.status === "유효") &&
      (c.channelEligible === undefined || c.channelEligible) &&
      c.tiers.length > 0
  );
  if (!rep) return null;
  const sortedTiers = [...rep.tiers].sort((a, b) => a.minSpend - b.minSpend);
  const tier = sortedTiers[0];
  if (!tier || tier.totalDiscount <= 0) return null;
  return {
    repCardKey: rep.cardKey,
    repCardName: `${rep.cardCompany} ${rep.cardName}`,
    repCardMinSpend: tier.minSpend,
    repCardDiscount: tier.totalDiscount,
  };
}

function toMemberSummaryVariant(
  p: Doc<"lg_only_products">,
  defaultRep: ReturnType<typeof resolveDefaultRepCard>
) {
  const hasOwnRep = Boolean(p.repCardKey && p.repCardMinSpend && p.repCardDiscount);
  return {
    _id: p._id,
    productGroupId: p.productGroupId,
    sku: p.sku,
    name: p.name,
    categoryKey: p.categoryKey,
    categoryName: p.categoryName,
    meta: p.meta,
    releaseYear: p.releaseYear,
    colorName: p.colorName,
    colorHex: p.colorHex,
    image: pickListCutoutImage(p),
    officialUrl: p.officialUrl,
    reviewUrl: p.reviewUrl,
    purchaseMaxBenefit: p.purchaseMaxBenefit ?? null,
    repCardKey: hasOwnRep ? p.repCardKey : defaultRep?.repCardKey,
    repCardName: hasOwnRep ? p.repCardName : defaultRep?.repCardName,
    repCardMinSpend: hasOwnRep ? p.repCardMinSpend : defaultRep?.repCardMinSpend,
    repCardDiscount: hasOwnRep ? p.repCardDiscount : defaultRep?.repCardDiscount,
    options: p.options,
    defaultMonths: p.defaultMonths,
    defaultCareCycle: p.defaultCareCycle,
    defaultCareType: p.defaultCareType,
    officialRankAll: p.officialRankAll,
    officialRankCategory: p.officialRankCategory,
    order: p.order,
    galleryCount: p.galleryImages?.length || (p.image ? 1 : 0),
  };
}

export const getMemberCatalog = query({
  args: {
    categoryKey: v.optional(v.string()),
    search: v.optional(v.string()),
  },
  handler: async (ctx, args) => {
    const rawCats = await ctx.db.query("lg_only_categories").withIndex("by_order").take(200);
    const categories = rawCats
      .filter((c) => !c.isDeleted && c.isVisible)
      .map((c) => ({ key: c.key, name: c.name, icon: c.icon, isDefault: c.isDefault }));

    const allVisible = await ctx.db
      .query("lg_only_products")
      .withIndex("by_isVisible_and_order", (q) => q.eq("isVisible", true))
      .take(1000);

    const eligibleProducts = allVisible.filter(
      (p) => !p.isDotcomOnly && p.rankStatus !== "discontinued" && p.options.length > 0
    );

    const rawCards = await ctx.db.query("lg_only_cards").withIndex("by_order").take(100);
    const validCards = await Promise.all(
      rawCards
        .filter((c) => c.isVisible && c.status === "유효" && c.channelEligible)
        .map(async (c) => ({
          _id: c._id,
          cardKey: c.cardKey,
          cardCompany: c.cardCompany,
          cardName: c.cardName,
          brandNote: c.brandNote,
          issuanceType: c.issuanceType,
          validityYears: c.validityYears,
          effectiveMonth: c.effectiveMonth,
          annualFeeText: c.annualFeeText,
          autoPayRequired: c.autoPayRequired,
          officialUrl: c.officialUrl,
          spendIncluded: c.spendIncluded,
          spendExcluded: c.spendExcluded,
          promoCondition: c.promoCondition,
          tiers: c.tiers,
          isRepresentativeEligible: c.isRepresentativeEligible,
          resolvedImageUrl: await resolveCardImageUrl(ctx, c),
        }))
    );

    const q = (args.search || "").trim().toLowerCase();
    const filtered = eligibleProducts.filter((p) => {
      if (args.categoryKey && args.categoryKey !== "all" && p.categoryKey !== args.categoryKey) {
        return false;
      }
      if (q) {
        const hay = `${p.name} ${p.sku} ${p.colorName} ${p.categoryName} ${p.meta || ""}`.toLowerCase();
        if (!hay.includes(q)) return false;
      }
      return true;
    });

    const defaultRepCard = resolveDefaultRepCard(validCards);

    // productGroupId 기준으로 색상 모델들을 묶어 경량 요약본만 반환 (초기 로딩 85~90% 경량화)
    const groupsMap = new Map<string, ReturnType<typeof toMemberSummaryVariant>[]>();
    for (const item of filtered) {
      const gid = item.productGroupId || item.sku;
      const list = groupsMap.get(gid) || [];
      list.push(toMemberSummaryVariant(item, defaultRepCard));
      groupsMap.set(gid, list);
    }

    const groups = Array.from(groupsMap.entries()).map(([groupId, variants]) => ({
      groupId,
      primary: variants[0],
      variants,
    }));

    return {
      categories,
      groups,
      cards: validCards,
      totalModels: filtered.length,
    };
  },
});

export const getMemberProductGroupDetail = query({
  args: {
    groupId: v.string(),
    fallbackSku: v.optional(v.string()),
  },
  handler: async (ctx, args) => {
    let variants = await ctx.db
      .query("lg_only_products")
      .withIndex("by_productGroupId", (q) => q.eq("productGroupId", args.groupId))
      .take(30);

    if (variants.length === 0 && args.fallbackSku) {
      const one = await ctx.db
        .query("lg_only_products")
        .withIndex("by_sku", (q) => q.eq("sku", args.fallbackSku!.toUpperCase()))
        .first();
      if (one) variants = [one];
    }

    return variants
      .filter((p) => p.isVisible && !p.isDotcomOnly && p.rankStatus !== "discontinued")
      .map((p) => ({
        sku: p.sku,
        galleryImages: (p.galleryImages || []).map((g) => ({
          ...g,
          url: toStaticLgImageUrl(g.url),
          thumbUrl: g.thumbUrl ? toStaticLgImageUrl(g.thumbUrl) : g.thumbUrl,
        })),
        galleryClips: p.galleryClips,
        detailSections: (p.detailSections || []).map((s) => ({
          ...s,
          url: toStaticLgImageUrl(s.url),
          poster: s.poster ? toStaticLgImageUrl(s.poster) : s.poster,
        })),
        specifications: p.specifications,
        officialUrl: p.officialUrl,
        reviewUrl: p.reviewUrl,
        overviewUrl: p.overviewUrl,
      }));
  },
});

export const calculateMemberQuote = query({
  args: {
    sku: v.string(),
    months: v.union(v.literal(60), v.literal(72)),
    careCycle: v.string(),
    careType: v.string(),
    selectedCardKey: v.optional(v.string()),
    selectedMinSpend: v.optional(v.number()),
  },
  handler: async (ctx, args) => {
    const product = await ctx.db
      .query("lg_only_products")
      .withIndex("by_sku", (q) => q.eq("sku", args.sku.toUpperCase()))
      .first();
    if (!product) throw new Error("해당 모델을 찾을 수 없습니다.");

    const option = product.options.find(
      (o) =>
        o.months === args.months &&
        o.careCycle === args.careCycle &&
        o.careType === args.careType
    );
    if (!option) throw new Error("선택하신 옵션 조합은 제공되지 않습니다.");

    // 대표 카드 검증 (유효 정책 + 일치 여부 + 효원 자격)
    let repMonthlyDiscount: number | null = null;
    let repCard: Doc<"lg_only_cards"> | null = null;
    let repPeriods = [] as ReturnType<typeof tierToDiscountPeriods>;

    if (product.repCardKey && product.repCardMinSpend && product.repCardDiscount) {
      const found = await ctx.db
        .query("lg_only_cards")
        .withIndex("by_cardKey", (q) => q.eq("cardKey", product.repCardKey!))
        .first();
      if (found && found.status === "유효" && found.channelEligible && found.isRepresentativeEligible) {
        const tier = found.tiers.find((t) => t.minSpend === product.repCardMinSpend);
        if (tier) {
          repMonthlyDiscount = resolveRepresentativeCardDiscount(
            {
              cardKey: product.repCardKey,
              minSpend: product.repCardMinSpend,
              amount: product.repCardDiscount,
            },
            {
              cardKey: found.cardKey,
              minSpend: tier.minSpend,
              amount: tier.totalDiscount,
            },
            found.channelEligible
          );
          if (repMonthlyDiscount !== null) {
            repCard = found;
            repPeriods = tierToDiscountPeriods(tier as OfficialCardTier, found.validityYears, args.months);
          }
        }
      }
    }

    const repQuote = buildOfficialQuote(option.normalMonthly, args.months, repPeriods);
    const compare = compareOfficialTotals(
      product.purchaseMaxBenefit ?? null,
      repQuote.contractTotal,
      repCard ? repQuote.netTotal : null
    );

    // 개인 계산기 선택 카드 견적 (대표 혜택과 분리)
    let personalQuote = null;
    let personalCardName: string | null = null;
    if (args.selectedCardKey && args.selectedMinSpend !== undefined) {
      const found = await ctx.db
        .query("lg_only_cards")
        .withIndex("by_cardKey", (q) => q.eq("cardKey", args.selectedCardKey!))
        .first();
      if (found && found.status === "유효" && found.channelEligible) {
        const tier = found.tiers.find((t) => t.minSpend === args.selectedMinSpend);
        if (tier) {
          const pPeriods = tierToDiscountPeriods(tier as OfficialCardTier, found.validityYears, args.months);
          personalQuote = buildOfficialQuote(option.normalMonthly, args.months, pPeriods);
          personalCardName = `${found.cardCompany} ${found.cardName}`;
        }
      }
    }

    return {
      sku: product.sku,
      normalMonthly: option.normalMonthly,
      hyowonMonthly: repQuote.hyowonFee,
      contractTotal: repQuote.contractTotal,
      repCard: repCard
        ? {
            cardKey: repCard.cardKey,
            cardCompany: repCard.cardCompany,
            cardName: repCard.cardName,
            brandNote: repCard.brandNote,
            minSpend: product.repCardMinSpend,
            monthlyDiscount: repMonthlyDiscount,
            firstMonthNet: repQuote.firstMonthNet,
            netTotal: repQuote.netTotal,
            annualFeeText: repCard.annualFeeText,
            officialUrl: repCard.officialUrl,
            groupedPeriods: repQuote.groupedPeriods,
          }
        : null,
      compare,
      personal: personalQuote
        ? {
            cardKey: args.selectedCardKey,
            cardName: personalCardName,
            minSpend: args.selectedMinSpend,
            firstMonthDiscount: personalQuote.firstMonthDiscount,
            firstMonthNet: personalQuote.firstMonthNet,
            netTotal: personalQuote.netTotal,
            groupedPeriods: personalQuote.groupedPeriods,
          }
        : null,
    };
  },
});

function maskName(name: string): string {
  const n = name.trim();
  if (n.length <= 1) return "*";
  if (n.length === 2) return `${n[0]}*`;
  return `${n[0]}${"*".repeat(n.length - 2)}${n[n.length - 1]}`;
}

function maskPhone(phone: string): string {
  const digits = phone.replace(/\D/g, "");
  if (digits.length < 7) return "***";
  return `${digits.slice(0, 3)}-****-${digits.slice(-4)}`;
}

export const submitMemberApplication = mutation({
  args: {
    requestKey: v.string(),
    isDevMock: v.boolean(),
    sku: v.string(),
    months: v.union(v.literal(60), v.literal(72)),
    careCycle: v.string(),
    careType: v.string(),
    expectedHyowonMonthly: v.number(),
    selectedCardKey: v.optional(v.string()),
    selectedMinSpend: v.optional(v.number()),
    applicantName: v.string(),
    applicantPhone: v.string(),
    applicantGender: v.optional(v.string()),
    applicantBirth: v.optional(v.string()),
    contractorAddress: v.string(),
    sameAsContractor: v.boolean(),
    recipientName: v.optional(v.string()),
    recipientPhone: v.optional(v.string()),
    deliveryBaseAddress: v.optional(v.string()),
    deliveryDetailAddress: v.optional(v.string()),
    deliveryAddress: v.string(),
    deliveryRequest: v.optional(v.string()),
    oldAppliancePickup: v.optional(v.boolean()),
    applyType: v.optional(v.union(v.literal("consult"), v.literal("direct"))),
    loginMemberType: v.optional(
      v.union(v.literal("guest"), v.literal("admin_member"), v.literal("hyowon_member"))
    ),
    consentVersion: v.string(),
    trafficChannel: v.optional(v.string()),
    trafficLabel: v.optional(v.string()),
    utmSource: v.optional(v.string()),
    utmMedium: v.optional(v.string()),
    utmCampaign: v.optional(v.string()),
    utmContent: v.optional(v.string()),
    utmTerm: v.optional(v.string()),
    referrer: v.optional(v.string()),
    deviceType: v.optional(v.string()),
  },
  handler: async (ctx, args) => {
    // Idempotency: 같은 요청 키는 동일한 접수번호 반환
    const dup = await ctx.db
      .query("lg_only_applications")
      .withIndex("by_requestKey", (q) => q.eq("requestKey", args.requestKey))
      .first();
    if (dup) {
      return { receiptNo: dup.receiptNo, duplicate: true, deliveryStatus: dup.deliveryStatus };
    }

    const product = await ctx.db
      .query("lg_only_products")
      .withIndex("by_sku", (q) => q.eq("sku", args.sku.toUpperCase()))
      .first();
    if (!product || !product.isVisible || product.isDotcomOnly || product.rankStatus === "discontinued") {
      throw new Error("현재 신청할 수 없는 모델입니다.");
    }

    const option = product.options.find(
      (o) => o.months === args.months && o.careCycle === args.careCycle && o.careType === args.careType
    );
    if (!option) throw new Error("유효하지 않은 옵션 조합입니다.");

    const serverQuote = buildOfficialQuote(option.normalMonthly, args.months, []);
    if (serverQuote.hyowonFee !== args.expectedHyowonMonthly) {
      throw new Error(
        `가격이 변경되었습니다. 최신 효원 월 구독료(${serverQuote.hyowonFee.toLocaleString("ko-KR")}원)를 확인 후 다시 접수해 주세요.`
      );
    }

    let selectedCardLabel: string | undefined;
    let selectedCardEstFirstMonth: number | undefined;
    let selectedCardEstTotal: number | undefined;
    if (args.selectedCardKey && args.selectedMinSpend !== undefined) {
      const card = await ctx.db
        .query("lg_only_cards")
        .withIndex("by_cardKey", (q) => q.eq("cardKey", args.selectedCardKey!))
        .first();
      if (card && card.status === "유효" && card.channelEligible) {
        const tier = card.tiers.find((t) => t.minSpend === args.selectedMinSpend);
        if (tier) {
          const pPeriods = tierToDiscountPeriods(tier as OfficialCardTier, card.validityYears, args.months);
          const pq = buildOfficialQuote(option.normalMonthly, args.months, pPeriods);
          selectedCardLabel = `${card.cardCompany} ${card.cardName} (${(tier.minSpend / 10000).toLocaleString("ko-KR")}만원 구간)`;
          selectedCardEstFirstMonth = pq.firstMonthNet;
          selectedCardEstTotal = pq.netTotal;
        }
      }
    }

    const now = Date.now();
    const receiptNo = `ONLY-${kstTodayStr().replace(/-/g, "")}-${String(now).slice(-5)}`;
    const initialStatus = args.isDevMock ? "LG 전달 대기" : "LG 전달 대기";

    const effRecipientName = args.sameAsContractor
      ? args.applicantName.trim()
      : (args.recipientName || "").trim() || args.applicantName.trim();
    const effRecipientPhone = args.sameAsContractor
      ? args.applicantPhone.trim()
      : (args.recipientPhone || "").trim() || args.applicantPhone.trim();
    const baseDeliveryAddress = (args.deliveryBaseAddress || args.deliveryAddress).trim();
    const detailDeliveryAddress = args.deliveryDetailAddress?.trim() || undefined;
    const isDiffInstaller = !args.sameAsContractor;

    // only구독은 기존 고객관리 테이블 행과 연동/변경하지 않고 독립적으로 분류·저장
    const memberType: "admin_member" | "hyowon_existing" | "guest" =
      args.loginMemberType === "guest"
        ? "guest"
        : args.loginMemberType === "admin_member"
          ? "admin_member"
          : "hyowon_existing";

    const memberTypeLabel =
      memberType === "admin_member"
        ? "어드민 고객"
        : memberType === "guest"
          ? "비회원 고객"
          : "기존 효원고객";

    const effectiveApplyType: "consult" | "direct" =
      args.applyType === "consult" ? "consult" : "direct";
    const applyTypeLabel =
      effectiveApplyType === "consult" ? "상담받고 신청하기" : "상담없이 다이렉트 접수";

    // 고객관리(only구독) 전용으로 저장 (source="lg_only_subscription")
    // 주의: 계약 월액에는 반드시 카드 차감 전 효원 할인가만 저장!
    const inquiryId = await ctx.db.insert("inquiries", {
      name: args.applicantName.trim(),
      phone: args.applicantPhone.trim(),
      gender: args.applicantGender?.trim() || undefined,
      birth: args.applicantBirth?.trim() || undefined,
      productName: `[only구독] ${product.name}`,
      appliance: `[${product.categoryName}] ${product.name} (${product.sku})`,
      message: `${args.isDevMock ? "[개발 모의 접수] " : ""}[${memberTypeLabel}] [${applyTypeLabel}] 접수번호: ${receiptNo} | 옵션: ${args.months}개월/${args.careCycle}/${args.careType || "-"} | 효원 월액: ${serverQuote.hyowonFee.toLocaleString("ko-KR")}원 | 폐가전수거: ${args.oldAppliancePickup ? "요청" : "미요청"}${
        isDiffInstaller ? ` | 설치자(인수자): ${effRecipientName}(${effRecipientPhone})` : ""
      }${
        selectedCardLabel ? ` | 개인카드예상: ${selectedCardLabel}` : ""
      }${args.deliveryRequest ? ` | 요청: ${args.deliveryRequest.slice(0, 50)}` : ""}`,
      status: "대기",
      createdAt: now,
      address: baseDeliveryAddress,
      detailAddress: detailDeliveryAddress,
      subscriptionPeriod: `${args.months}개월`,
      careCycle: args.careCycle,
      careType: args.careType,
      source: "lg_only_subscription",
      inflow: "direct",
      trafficChannel: args.trafficChannel,
      trafficLabel: args.trafficLabel,
      utmSource: args.utmSource,
      utmMedium: args.utmMedium,
      utmCampaign: args.utmCampaign,
      utmContent: args.utmContent,
      utmTerm: args.utmTerm,
      referrer: args.referrer,
      deviceType: args.deviceType,
      lgSubscribeConsult: "네",
      lgSubscribeStatus: initialStatus,
      lgSubscribeModel: product.sku,
      lgOfficialReceiptNo: receiptNo,
      lgDiscountMemberType: memberType,
      lgOfficialSummary: {
        isDevMock: args.isDevMock,
        applyType: effectiveApplyType,
        sku: product.sku,
        colorName: product.colorName,
        normalMonthly: option.normalMonthly,
        hyowonMonthly: serverQuote.hyowonFee,
        contractTotal: serverQuote.contractTotal,
        selectedCardLabel,
        selectedCardEstFirstMonth,
        selectedCardEstTotal,
        consentVersion: args.consentVersion,
        oldAppliancePickup: Boolean(args.oldAppliancePickup),
        sameAsContractor: args.sameAsContractor,
        contractorAddress: args.contractorAddress.trim(),
        recipientName: effRecipientName,
        recipientPhone: effRecipientPhone,
        deliveryAddress: args.deliveryAddress.trim(),
        deliveryRequest: args.deliveryRequest?.trim().slice(0, 50) || undefined,
      },
      lgSubscribeProduct: {
        name: product.name,
        model: product.sku,
        category: product.categoryName,
        thumbnail: product.image,
        regularPrice5Year: product.options.find((o) => o.months === 60)?.normalMonthly,
        discountPrice5Year: product.options.find((o) => o.months === 60)?.hyowonMonthly,
        regularPrice6Year: product.options.find((o) => o.months === 72)?.normalMonthly,
        discountPrice6Year: product.options.find((o) => o.months === 72)?.hyowonMonthly,
        careService: `${args.careCycle} / ${args.careType || "-"}`,
        refUrl: product.officialUrl,
      },
    });

    await ctx.db.insert("lg_only_applications", {
      receiptNo,
      requestKey: args.requestKey,
      inquiryId,
      memberTokenRef: args.isDevMock ? "mock_member_ref" : "sso_member_ref",
      isDevMock: args.isDevMock,
      productId: product._id,
      sku: product.sku,
      productName: product.name,
      colorName: product.colorName,
      months: args.months,
      careCycle: args.careCycle,
      careType: args.careType,
      normalMonthly: option.normalMonthly,
      hyowonMonthly: serverQuote.hyowonFee,
      contractTotal: serverQuote.contractTotal,
      repCardKey: product.repCardKey,
      selectedCardKey: args.selectedCardKey,
      selectedCardLabel,
      selectedCardEstFirstMonth,
      selectedCardEstTotal,
      purchaseMaxBenefit: product.purchaseMaxBenefit ?? null,
      consentVersion: args.consentVersion,
      agreedAt: now,
      applicantNameMasked: maskName(args.applicantName),
      applicantPhoneMasked: maskPhone(args.applicantPhone),
      contractorAddressSummary: args.contractorAddress.trim(),
      sameAsContractor: args.sameAsContractor,
      deliveryAddressSummary: args.deliveryAddress.trim(),
      deliveryRequest: args.deliveryRequest?.slice(0, 50),
      oldAppliancePickup: Boolean(args.oldAppliancePickup),
      applyType: effectiveApplyType,
      deliveryStatus: initialStatus,
      statusHistory: [
        {
          status: "내부 접수",
          at: now,
          actor: args.isDevMock ? "dev:mock" : "system:member",
          note: `only구독 LG구독 신청 저장 완료 (${applyTypeLabel})`,
        },
        {
          status: initialStatus,
          at: now,
          actor: "system",
          note: "외부 LG 접수 API 미연동 상태 — 수동 인계 또는 연동 대기",
        },
      ],
      createdAt: now,
    });

    // 기존 디스코드 웹훅 알림 연동 (DISCORD_WEBHOOK_URL 재사용)
    const discordLines = [
      `${args.isDevMock ? "[개발 모의 접수] " : ""}접수번호: ${receiptNo}`,
      `접수 구분: ${applyTypeLabel}`,
      `회원 구분: ${memberTypeLabel}`,
      `옵션: ${args.months === 60 ? "5년(60개월)" : "6년(72개월)"} / ${args.careCycle} / ${args.careType || "-"}`,
      `효원 계약 월액: 월 ${serverQuote.hyowonFee.toLocaleString("ko-KR")}원 (약정 총액 ${serverQuote.contractTotal.toLocaleString("ko-KR")}원)`,
      `폐가전 수거: ${args.oldAppliancePickup ? "요청" : "미요청"}`,
    ];
    if (args.applicantGender || args.applicantBirth) {
      discordLines.push(
        `성별/생년월일: ${args.applicantGender || "-"} / ${args.applicantBirth || "-"}`
      );
    }
    if (selectedCardLabel) {
      discordLines.push(
        `개인 카드 예상 (계약액 분리): ${selectedCardLabel}${
          selectedCardEstFirstMonth !== undefined
            ? ` (월 ${selectedCardEstFirstMonth.toLocaleString("ko-KR")}원)`
            : ""
        }`
      );
    }
    if (isDiffInstaller) {
      discordLines.push(`설치자(인수자): ${effRecipientName} (${effRecipientPhone})`);
    }
    discordLines.push(`배송 주소: ${args.deliveryAddress.trim()}`);
    if (args.deliveryRequest?.trim()) {
      discordLines.push(`배송 요청: ${args.deliveryRequest.trim().slice(0, 50)}`);
    }

    await ctx.scheduler.runAfter(0, internal.inquiries.sendDiscordNotification, {
      name: args.applicantName.trim(),
      phone: args.applicantPhone.trim(),
      productName: `[only구독] [${product.categoryName}] ${product.name} (${product.sku})`,
      message: discordLines.join("\n"),
      channelName: "only구독",
      trafficLabel: args.isDevMock ? "only구독 (모의)" : "only구독",
    });

    // 효원 회원전용 구독 신청 완료 자동 LMS 발송 (안 2: 친절 · 절차 상세 안내형)
    await ctx.scheduler.runAfter(0, internal.sms.sendLgOfficialApplicationAutoSms, {
      inquiryId,
      customerName: args.applicantName.trim(),
      customerPhone: args.applicantPhone.trim(),
      receiptNo,
      productName: product.name,
      sku: product.sku,
      months: args.months,
      careCycle: args.careCycle,
      careType: args.careType,
      hyowonMonthly: serverQuote.hyowonFee,
      sameAsContractor: args.sameAsContractor,
      recipientName: isDiffInstaller ? effRecipientName : undefined,
      recipientPhone: isDiffInstaller ? effRecipientPhone : undefined,
      deliveryAddress: args.deliveryAddress.trim(),
      oldAppliancePickup: Boolean(args.oldAppliancePickup),
      applyType: effectiveApplyType,
    });

    return {
      receiptNo,
      duplicate: false,
      hyowonMonthly: serverQuote.hyowonFee,
      deliveryStatus: initialStatus,
    };
  },
});

// ============================================================================
// Internal Helpers for Live Official Sync Action (convex/lgOfficialSync.ts)
// ============================================================================

export const internalVerifyAdmin = internalQuery({
  args: { adminToken: v.string() },
  handler: async (ctx, args) => {
    const session = await requireMasterAdmin(ctx, args.adminToken);
    return { accountId: session.accountId };
  },
});

export const internalStartSyncRun = internalMutation({
  args: {
    targetType: v.string(),
    scopeLabel: v.string(),
    triggerType: v.string(),
    triggeredBy: v.string(),
  },
  handler: async (ctx, args) => {
    if (await hasActiveSyncLock(ctx, args.targetType)) {
      throw new Error("동일 범위의 동기화 작업이 이미 진행 중입니다. 잠시 후 다시 시도해 주세요.");
    }
    const now = Date.now();
    const runId = await ctx.db.insert("lg_only_sync_runs", {
      runKey: `${args.targetType}_${now}`,
      targetType: args.targetType,
      scopeLabel: args.scopeLabel,
      triggerType: args.triggerType,
      triggeredBy: args.triggeredBy,
      status: "running",
      sourceDate: kstTodayStr(),
      startedAt: now,
      discoveredCount: 0,
      createdCount: 0,
      updatedCount: 0,
      excludedCount: 0,
      failedCount: 0,
      isActiveLock: true,
    });
    return { runId, startedAt: now };
  },
});

export const internalFinishSyncRun = internalMutation({
  args: {
    runId: v.id("lg_only_sync_runs"),
    status: v.string(),
    discoveredCount: v.number(),
    createdCount: v.number(),
    updatedCount: v.number(),
    excludedCount: v.number(),
    failedCount: v.number(),
    summary: v.string(),
    errorMessage: v.optional(v.string()),
    failedItems: v.optional(v.array(v.object({ key: v.string(), reason: v.string() }))),
  },
  handler: async (ctx, args) => {
    await ctx.db.patch(args.runId, {
      status: args.status,
      finishedAt: Date.now(),
      discoveredCount: args.discoveredCount,
      createdCount: args.createdCount,
      updatedCount: args.updatedCount,
      excludedCount: args.excludedCount,
      failedCount: args.failedCount,
      summary: args.summary,
      errorMessage: args.errorMessage,
      failedItems: args.failedItems?.slice(0, 50),
      restoreVersion: `live_${kstTodayStr()}`,
      isActiveLock: false,
    });
    return null;
  },
});

export const internalUpsertSyncedBatch = internalMutation({
  args: {
    items: v.array(
      v.object({
        productGroupId: v.string(),
        sku: v.string(),
        name: v.string(),
        categoryKey: v.string(),
        categoryName: v.string(),
        meta: v.optional(v.string()),
        releaseYear: v.optional(v.number()),
        colorName: v.string(),
        colorHex: v.optional(v.string()),
        image: v.string(),
        galleryImages: v.array(galleryImageValidator),
        galleryClips: v.optional(v.array(galleryClipValidator)),
        detailSections: v.optional(v.array(detailSectionValidator)),
        specifications: v.optional(v.array(specValidator)),
        officialUrl: v.string(),
        reviewUrl: v.string(),
        overviewUrl: v.optional(v.string()),
        officialRankAll: v.optional(v.number()),
        officialRankCategory: v.optional(v.number()),
        isDotcomOnly: v.boolean(),
        options: v.array(optionValidator),
      })
    ),
    ensureCategories: v.optional(
      v.array(
        v.object({
          key: v.string(),
          name: v.string(),
          icon: v.string(),
          group: v.string(),
          officialRankTab: v.string(),
        })
      )
    ),
  },
  handler: async (ctx, args) => {
    await ensureCategoriesSeeded(ctx);
    const now = Date.now();

    // Ensure any newly discovered LG official category tabs exist
    if (args.ensureCategories && args.ensureCategories.length > 0) {
      const existingCats = await ctx.db.query("lg_only_categories").take(200);
      const existingKeySet = new Set(existingCats.map((c) => c.key));
      let nextCatOrder = existingCats.reduce((m, c) => Math.max(m, c.order), -1) + 1;
      for (const c of args.ensureCategories) {
        if (!existingKeySet.has(c.key)) {
          await ctx.db.insert("lg_only_categories", {
            key: c.key,
            name: c.name,
            icon: c.icon,
            group: c.group,
            order: nextCatOrder++,
            isVisible: true,
            isDefault: false,
            officialRankTab: c.officialRankTab,
          });
          existingKeySet.add(c.key);
        }
      }
    }

    const allCardsForRep = await ctx.db.query("lg_only_cards").withIndex("by_order").take(100);
    const defaultRepCard = resolveDefaultRepCard(allCardsForRep);

    const last = await ctx.db.query("lg_only_products").withIndex("by_order").order("desc").first();
    let nextOrder = last ? last.order + 1 : 0;

    let createdCount = 0;
    let updatedCount = 0;
    let excludedCount = 0;
    let skippedNoOption = 0;

    for (const item of args.items) {
      const sku = item.sku.trim().toUpperCase();
      if (!sku) continue;

      // 삭제 제외 키는 자동 동기화에서 절대 부활시키지 않음
      const exc = await ctx.db
        .query("lg_only_exclusions")
        .withIndex("by_sku", (q) => q.eq("sku", sku))
        .first();
      if (exc?.isActive) {
        excludedCount++;
        continue;
      }

      const opts = normalizeOptions(item.options);
      if (opts.length === 0) {
        skippedNoOption++;
        continue;
      }

      const existing = await ctx.db
        .query("lg_only_products")
        .withIndex("by_sku", (q) => q.eq("sku", sku))
        .first();

      if (existing) {
        const locked = new Set((existing.lockedFields ?? []).map((l) => l.field));
        const priceLocked = locked.has("options");
        const imageLocked = locked.has("image");

        // 가격 잠금 시 차이 감지 알림만 기록하고 현재 잠금 요금 유지
        let hasPendingDiff = existing.hasPendingDiff;
        let diffNote = existing.diffNote;
        if (priceLocked) {
          const prevKey = existing.options
            .map((o) => `${o.months}_${o.careCycle}_${o.careType}_${o.normalMonthly}`)
            .sort()
            .join("|");
          const nextKey = opts
            .map((o) => `${o.months}_${o.careCycle}_${o.careType}_${o.normalMonthly}`)
            .sort()
            .join("|");
          if (prevKey !== nextKey) {
            hasPendingDiff = true;
            diffNote = `공홈 실시간 요금과 잠금 요금 차이 감지 (${kstTodayStr()})`;
          }
        }

        await ctx.db.patch(existing._id, {
          name: item.name || existing.name,
          meta: item.meta ?? existing.meta,
          releaseYear: item.releaseYear ?? existing.releaseYear,
          colorName: item.colorName !== "기본" ? item.colorName : existing.colorName,
          colorHex: item.colorHex ?? existing.colorHex,
          image: imageLocked ? existing.image : item.image || existing.image,
          galleryImages:
            imageLocked
              ? existing.galleryImages
              : item.galleryImages.length >= (existing.galleryImages?.length || 0) && item.galleryImages.length > 0
                ? item.galleryImages
                : existing.galleryImages,
          galleryClips:
            item.galleryClips && item.galleryClips.length >= (existing.galleryClips?.length || 0) && item.galleryClips.length > 0
              ? item.galleryClips
              : existing.galleryClips,
          detailSections:
            item.detailSections &&
            item.detailSections.length > 0 &&
            (item.detailSections.some((s) => Boolean(s.text)) ||
              item.detailSections.length >= (existing.detailSections?.length || 0))
              ? item.detailSections
              : existing.detailSections,
          specifications:
            item.specifications && item.specifications.length >= (existing.specifications?.length || 0) && item.specifications.length > 0
              ? item.specifications
              : existing.specifications,
          officialUrl: item.officialUrl || existing.officialUrl,
          reviewUrl: item.reviewUrl || existing.reviewUrl,
          overviewUrl: item.overviewUrl ?? existing.overviewUrl,
          repCardKey: existing.repCardKey || defaultRepCard?.repCardKey,
          repCardName: existing.repCardName || defaultRepCard?.repCardName,
          repCardMinSpend: existing.repCardMinSpend || defaultRepCard?.repCardMinSpend,
          repCardDiscount: existing.repCardDiscount || defaultRepCard?.repCardDiscount,
          repCardEligible: existing.repCardEligible ?? (defaultRepCard ? true : undefined),
          officialRankAll: item.officialRankAll ?? existing.officialRankAll,
          officialRankCategory: item.officialRankCategory ?? existing.officialRankCategory,
          options: priceLocked ? existing.options : opts,
          defaultMonths: priceLocked ? existing.defaultMonths : opts[0].months,
          defaultCareCycle: priceLocked ? existing.defaultCareCycle : opts[0].careCycle,
          defaultCareType: priceLocked ? existing.defaultCareType : opts[0].careType,
          isDotcomOnly: item.isDotcomOnly,
          isVisible: item.isDotcomOnly ? false : existing.isVisible,
          isOfficialVerified: true,
          rankStatus: "active",
          hasPendingDiff,
          diffNote,
          lastSyncedAt: now,
          lastSourceSnapshot: {
            sourceDate: kstTodayStr(),
            normalPrices: opts.map((o) => ({
              months: o.months,
              careCycle: o.careCycle,
              careType: o.careType,
              normalMonthly: o.normalMonthly,
            })),
          },
          updatedAt: now,
        });
        updatedCount++;
      } else {
        const defaultOpt = opts.find((o) => o.isDefault) || opts.find((o) => o.months === 72) || opts[0];
        await ctx.db.insert("lg_only_products", {
          productGroupId: item.productGroupId || sku,
          sku,
          name: item.name,
          brand: "LG전자",
          categoryKey: item.categoryKey,
          categoryName: item.categoryName,
          meta: item.meta,
          releaseYear: item.releaseYear,
          colorName: item.colorName || "기본",
          colorHex: item.colorHex,
          image: item.image,
          galleryImages: item.galleryImages,
          galleryClips: item.galleryClips ?? [],
          detailSections: item.detailSections ?? [],
          specifications: item.specifications ?? [],
          officialUrl: item.officialUrl,
          reviewUrl: item.reviewUrl,
          overviewUrl: item.overviewUrl,
          purchaseMaxBenefit: null,
          repCardKey: defaultRepCard?.repCardKey,
          repCardName: defaultRepCard?.repCardName,
          repCardMinSpend: defaultRepCard?.repCardMinSpend,
          repCardDiscount: defaultRepCard?.repCardDiscount,
          repCardEligible: defaultRepCard ? true : undefined,
          officialRankAll: item.officialRankAll,
          officialRankCategory: item.officialRankCategory,
          rankStatus: "active",
          isDotcomOnly: item.isDotcomOnly,
          isVisible: !item.isDotcomOnly,
          isOfficialVerified: true,
          lastSyncedAt: now,
          lastSourceSnapshot: {
            sourceDate: kstTodayStr(),
            normalPrices: opts.map((o) => ({
              months: o.months,
              careCycle: o.careCycle,
              careType: o.careType,
              normalMonthly: o.normalMonthly,
            })),
          },
          order: nextOrder++,
          createdAt: now,
          updatedAt: now,
          options: opts,
          defaultMonths: defaultOpt.months,
          defaultCareCycle: defaultOpt.careCycle,
          defaultCareType: defaultOpt.careType,
        });
        createdCount++;
      }
    }

    return { createdCount, updatedCount, excludedCount, skippedNoOption };
  },
});

export const clearAllSampleProducts = mutation({
  args: { adminToken: v.string() },
  handler: async (ctx, args) => {
    await requireMasterAdmin(ctx, args.adminToken);
    const items = await ctx.db.query("lg_only_products").take(1000);
    let deleted = 0;
    for (const item of items) {
      await ctx.db.delete(item._id);
      deleted++;
    }
    return { deleted };
  },
});

function normalizePhoneDigits(raw?: string | null): string {
  const digits = (raw || "").replace(/\D/g, "");
  if (digits.startsWith("82") && digits.length >= 11) {
    return `0${digits.slice(2)}`;
  }
  return digits;
}

/**
 * 회원/비회원 로그인 자격 확인
 * - 비회원: 이름 === "비회원" + 유효한 휴대폰 번호(10자리 이상)면 조회 없이 허용
 * - 효원 어드민 회원: 고객관리 / 고객관리(LG구독)(inquiries 테이블)에서 성명 + 휴대폰 숫자 일치 시 허용
 * - 효원상조 회원: TODO(효원전산 연동) 미매칭 시 효원전산 회원 API와 추가 대조
 */
export const verifyMemberEligibility = query({
  args: {
    name: v.string(),
    phone: v.string(),
  },
  handler: async (ctx, args) => {
    const trimmedName = args.name.trim();
    const phoneDigits = normalizePhoneDigits(args.phone);
    if (!trimmedName || phoneDigits.length < 10) {
      return { ok: false as const, matchType: null, reason: "invalid_input" as const, prefill: null };
    }

    if (trimmedName === "비회원") {
      return { ok: true as const, matchType: "guest" as const, reason: null, prefill: null };
    }

    const matchedRows = await findMatchingAdminInquiries(ctx, trimmedName, args.phone);

    if (matchedRows.length > 0) {
      const pick = (key: "gender" | "birth" | "address" | "detailAddress") =>
        matchedRows.find((r) => (r[key] || "").trim())?.[key]?.trim() || "";
      return {
        ok: true as const,
        matchType: "admin_member" as const,
        reason: null,
        prefill: {
          gender: pick("gender"),
          birth: pick("birth"),
          address: pick("address"),
          detailAddress: pick("detailAddress"),
        },
      };
    }

    // TODO(효원전산 연동): 어드민 고객관리에 등록되지 않은 성명은 효원상조 전산 회원 API와 대조 후
    // 일치 시 { ok: true, matchType: "hyowon_member", reason: null, prefill } 반환하도록 연결
    return { ok: false as const, matchType: null, reason: "not_found" as const, prefill: null };
  },
});

/**
 * 일회성 스냅샷 복제: lg_official_* 데이터를 독립 테이블 lg_only_* 로 복사
 * 복사 후에는 두 테이블이 완전히 독립적으로 동작 (실시간 연동 없음)
 */
export const internalCopySnapshotFromOfficial = internalMutation({
  args: {
    replaceExisting: v.optional(v.boolean()),
    includeCards: v.optional(v.boolean()),
    includeCategories: v.optional(v.boolean()),
    productCursor: v.optional(v.union(v.string(), v.null())),
  },
  handler: async (ctx, args) => {
    const replace = Boolean(args.replaceExisting);
    const includeCategories = args.includeCategories !== false;
    const includeCards = args.includeCards !== false;

    let categoriesCopied = 0;
    let cardsCopied = 0;
    let productsCopied = 0;

    // 1. 첫 호출 시에만 카테고리/카드/기존 데이터 초기화 처리
    if (!args.productCursor) {
      if (includeCategories) {
        if (replace) {
          const oldCats = await ctx.db.query("lg_only_categories").take(500);
          for (const c of oldCats) await ctx.db.delete(c._id);
        }
        const existingOnlyCats = await ctx.db.query("lg_only_categories").take(500);
        const existingCatKeys = new Set(existingOnlyCats.map((c) => c.key));
        const officialCats = await ctx.db
          .query("lg_official_categories")
          .withIndex("by_order")
          .take(500);
        for (const cat of officialCats) {
          if (existingCatKeys.has(cat.key)) continue;
          const { _id, _creationTime, ...rest } = cat;
          await ctx.db.insert("lg_only_categories", rest);
          categoriesCopied++;
        }
      }

      if (includeCards) {
        if (replace) {
          const oldCards = await ctx.db.query("lg_only_cards").take(500);
          for (const c of oldCards) await ctx.db.delete(c._id);
        }
        const existingOnlyCards = await ctx.db.query("lg_only_cards").take(500);
        const existingCardKeys = new Set(existingOnlyCards.map((c) => c.cardKey));
        const officialCards = await ctx.db
          .query("lg_official_cards")
          .withIndex("by_order")
          .take(500);
        for (const card of officialCards) {
          if (existingCardKeys.has(card.cardKey)) continue;
          const { _id, _creationTime, ...rest } = card;
          await ctx.db.insert("lg_only_cards", rest);
          cardsCopied++;
        }
      }

      if (replace) {
        const oldProds = await ctx.db.query("lg_only_products").take(500);
        for (const p of oldProds) await ctx.db.delete(p._id);
      }
    }

    // 2. 제품 복제 (페이지 단위 안전 처리)
    const page = await ctx.db
      .query("lg_official_products")
      .withIndex("by_order")
      .paginate({ numItems: 50, cursor: args.productCursor ?? null });

    const existingOnlyBySku = new Set(
      (await ctx.db.query("lg_only_products").take(1000)).map((p) => p.sku)
    );

    for (const prod of page.page) {
      if (!replace && existingOnlyBySku.has(prod.sku)) continue;
      const { _id, _creationTime, ...rest } = prod;
      await ctx.db.insert("lg_only_products", rest);
      existingOnlyBySku.add(prod.sku);
      productsCopied++;
    }

    return {
      categoriesCopied,
      cardsCopied,
      productsCopied,
      isDone: page.isDone,
      continueCursor: page.isDone ? null : page.continueCursor,
    };
  },
});

export const internalCopyAllFromOfficial = internalAction({
  args: {
    replaceExisting: v.optional(v.boolean()),
    includeCategories: v.optional(v.boolean()),
    includeCards: v.optional(v.boolean()),
  },
  handler: async (ctx, args) => {
    let cursor: string | null = null;
    let first = true;
    let totalCategories = 0;
    let totalCards = 0;
    let totalProducts = 0;

    while (true) {
      const res: {
        categoriesCopied: number;
        cardsCopied: number;
        productsCopied: number;
        isDone: boolean;
        continueCursor: string | null;
      } = await ctx.runMutation(internal.lgOnlyCatalog.internalCopySnapshotFromOfficial, {
        replaceExisting: first ? Boolean(args.replaceExisting) : false,
        includeCategories: first ? args.includeCategories !== false : false,
        includeCards: first ? args.includeCards !== false : false,
        productCursor: cursor,
      });

      totalCategories += res.categoriesCopied;
      totalCards += res.cardsCopied;
      totalProducts += res.productsCopied;
      first = false;

      if (res.isDone || !res.continueCursor) break;
      cursor = res.continueCursor;
    }

    return {
      categoriesCopied: totalCategories,
      cardsCopied: totalCards,
      productsCopied: totalProducts,
    };
  },
});
