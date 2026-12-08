import { query, mutation } from "./_generated/server";
import { v } from "convex/values";
import { requireMasterAdmin } from "./adminAuth";

const careOptionValidator = v.object({
  cycle: v.string(),
  type: v.string(),
  p5Base: v.number(),
  p5Discount: v.number(),
  p6Base: v.number(),
  p6Discount: v.number(),
});

const specValidator = v.object({
  category: v.optional(v.string()),
  name: v.string(),
  value: v.string(),
});

const comparisonProductValidator = v.object({
  id: v.string(),
  name: v.string(),
  model: v.string(),
  category: v.optional(v.string()),
  thumbnail: v.string(),
  refUrl: v.optional(v.string()),
  badge: v.optional(v.string()),
  comment: v.optional(v.string()),
  careService: v.string(),
  period: v.optional(v.string()),
  regularPrice5Year: v.number(),
  discountPrice5Year: v.number(),
  regularPrice6Year: v.number(),
  discountPrice6Year: v.number(),
  careOptions: v.optional(v.array(careOptionValidator)),
  specifications: v.optional(v.array(specValidator)),
  isOfficialVerified: v.optional(v.boolean()),
});

function generateShortCode(length = 7): string {
  const chars = "abcdefghjkmnpqrstuvwxyz23456789";
  let result = "";
  for (let i = 0; i < length; i++) {
    result += chars.charAt(Math.floor(Math.random() * chars.length));
  }
  return result;
}

export const list = query({
  args: {
    adminToken: v.string(),
    channelId: v.optional(v.string()),
  },
  handler: async (ctx, args) => {
    await requireMasterAdmin(ctx, args.adminToken);
    if (args.channelId) {
      const rows = await ctx.db
        .query("lg_comparisons")
        .withIndex("by_channelId", (q) => q.eq("channelId", args.channelId))
        .collect();
      return rows.sort((a, b) => b.createdAt - a.createdAt);
    }
    return await ctx.db
      .query("lg_comparisons")
      .withIndex("by_createdAt")
      .order("desc")
      .collect();
  },
});

export const getByShortId = query({
  args: {
    shortId: v.string(),
  },
  handler: async (ctx, args) => {
    const doc = await ctx.db
      .query("lg_comparisons")
      .withIndex("by_shortId", (q) => q.eq("shortId", args.shortId))
      .first();
    if (!doc) return null;
    // Public customer view: return only product/pricing/display fields, never customer PII or send history.
    return {
      _id: doc._id,
      shortId: doc.shortId,
      title: doc.title,
      channelId: doc.channelId,
      greeting: doc.greeting,
      defaultPeriod: doc.defaultPeriod,
      products: doc.products,
      viewCount: doc.viewCount,
      createdAt: doc.createdAt,
      updatedAt: doc.updatedAt,
    };
  },
});

export const create = mutation({
  args: {
    adminToken: v.string(),
    title: v.string(),
    customerName: v.optional(v.string()),
    customerPhone: v.optional(v.string()),
    inquiryId: v.optional(v.id("inquiries")),
    channelId: v.optional(v.string()),
    greeting: v.optional(v.string()),
    defaultPeriod: v.optional(v.union(v.literal("5년"), v.literal("6년"))),
    products: v.array(comparisonProductValidator),
  },
  handler: async (ctx, args) => {
    await requireMasterAdmin(ctx, args.adminToken);
    let shortId = generateShortCode(7);
    // Ensure uniqueness
    for (let i = 0; i < 5; i++) {
      const existing = await ctx.db
        .query("lg_comparisons")
        .withIndex("by_shortId", (q) => q.eq("shortId", shortId))
        .first();
      if (!existing) break;
      shortId = generateShortCode(8);
    }

    const now = Date.now();
    const id = await ctx.db.insert("lg_comparisons", {
      shortId,
      title: args.title,
      customerName: args.customerName,
      customerPhone: args.customerPhone,
      inquiryId: args.inquiryId,
      channelId: args.channelId,
      greeting: args.greeting,
      defaultPeriod: args.defaultPeriod ?? "6년",
      products: args.products,
      viewCount: 0,
      createdAt: now,
      updatedAt: now,
    });

    return { id, shortId };
  },
});

export const update = mutation({
  args: {
    adminToken: v.string(),
    id: v.id("lg_comparisons"),
    title: v.string(),
    customerName: v.optional(v.string()),
    customerPhone: v.optional(v.string()),
    inquiryId: v.optional(v.id("inquiries")),
    greeting: v.optional(v.string()),
    defaultPeriod: v.optional(v.union(v.literal("5년"), v.literal("6년"))),
    products: v.array(comparisonProductValidator),
  },
  handler: async (ctx, args) => {
    await requireMasterAdmin(ctx, args.adminToken);
    const existing = await ctx.db.get(args.id);
    if (!existing) {
      throw new Error("비교표를 찾을 수 없습니다.");
    }
    await ctx.db.patch(args.id, {
      title: args.title,
      customerName: args.customerName,
      customerPhone: args.customerPhone,
      inquiryId: args.inquiryId,
      greeting: args.greeting,
      defaultPeriod: args.defaultPeriod ?? existing.defaultPeriod ?? "6년",
      products: args.products,
      updatedAt: Date.now(),
    });
    return { id: args.id, shortId: existing.shortId };
  },
});

export const remove = mutation({
  args: {
    adminToken: v.string(),
    id: v.id("lg_comparisons"),
  },
  handler: async (ctx, args) => {
    await requireMasterAdmin(ctx, args.adminToken);
    await ctx.db.delete(args.id);
    return null;
  },
});

export const incrementViewCount = mutation({
  args: {
    shortId: v.string(),
  },
  handler: async (ctx, args) => {
    const doc = await ctx.db
      .query("lg_comparisons")
      .withIndex("by_shortId", (q) => q.eq("shortId", args.shortId))
      .first();
    if (!doc) return null;
    await ctx.db.patch(doc._id, {
      viewCount: (doc.viewCount ?? 0) + 1,
    });
    return null;
  },
});

export const recordSend = mutation({
  args: {
    adminToken: v.string(),
    id: v.id("lg_comparisons"),
    method: v.string(),
    customerName: v.optional(v.string()),
    customerPhone: v.optional(v.string()),
  },
  handler: async (ctx, args) => {
    await requireMasterAdmin(ctx, args.adminToken);
    const existing = await ctx.db.get(args.id);
    if (!existing) return null;
    const now = Date.now();
    const prevHistory = existing.sentHistory || [];
    const nextHistory = [
      {
        customerName: args.customerName,
        customerPhone: args.customerPhone,
        method: args.method,
        sentAt: now,
      },
      ...prevHistory,
    ].slice(0, 30);

    await ctx.db.patch(args.id, {
      lastSentAt: now,
      lastSentMethod: args.method,
      lastSentToName: args.customerName,
      lastSentToPhone: args.customerPhone,
      sentHistory: nextHistory,
    });
    return null;
  },
});
