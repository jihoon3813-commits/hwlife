import { v } from "convex/values";
import { internalMutation, mutation, query, MutationCtx, QueryCtx } from "./_generated/server";
import { internal } from "./_generated/api";

const SESSION_TTL_MS = 1000 * 60 * 60 * 24 * 30; // 30 days

function generateSessionToken(): string {
  return `${crypto.randomUUID()}-${crypto.randomUUID()}`;
}

export async function requireMasterAdmin(
  ctx: QueryCtx | MutationCtx,
  adminToken: string | undefined
) {
  if (!adminToken) {
    throw new Error("총괄관리자 인증이 필요합니다.");
  }

  const session = await ctx.db
    .query("admin_sessions")
    .withIndex("by_token", (q) => q.eq("token", adminToken))
    .first();

  if (!session || session.role !== "admin" || session.expiresAt < Date.now()) {
    throw new Error("총괄관리자 권한이 없거나 세션이 만료되었습니다. 다시 로그인해 주세요.");
  }

  return session;
}

export const issueMasterAdminSession = mutation({
  args: {
    accountId: v.string(),
    password: v.string(),
  },
  handler: async (ctx, args) => {
    const expectedPassword = process.env.MASTER_ADMIN_PASSWORD;
    if (!expectedPassword) {
      throw new Error("총괄관리자 비밀번호 환경변수가 설정되지 않았습니다.");
    }
    if (args.accountId !== "admin" || args.password !== expectedPassword) {
      throw new Error("총괄관리자 계정 정보가 올바르지 않습니다.");
    }

    const now = Date.now();
    const token = generateSessionToken();

    await ctx.db.insert("admin_sessions", {
      token,
      accountId: args.accountId,
      role: "admin",
      createdAt: now,
      expiresAt: now + SESSION_TTL_MS,
    });

    return { token };
  },
});

export const verifyMasterAdminSession = query({
  args: {
    adminToken: v.string(),
  },
  handler: async (ctx, args) => {
    if (!args.adminToken) {
      return { valid: false as const };
    }
    const session = await ctx.db
      .query("admin_sessions")
      .withIndex("by_token", (q) => q.eq("token", args.adminToken))
      .first();

    if (!session || session.role !== "admin" || session.expiresAt < Date.now()) {
      return { valid: false as const };
    }

    return {
      valid: true as const,
      accountId: session.accountId,
      role: session.role,
      expiresAt: session.expiresAt,
    };
  },
});

export const verifyProxyAccess = query({
  args: {
    adminToken: v.string(),
    subdomain: v.string(),
  },
  handler: async (ctx, args) => {
    if (!args.adminToken || !args.subdomain) {
      return { valid: false as const };
    }

    const session = await ctx.db
      .query("admin_sessions")
      .withIndex("by_token", (q) => q.eq("token", args.adminToken))
      .first();

    if (!session || session.role !== "admin" || session.expiresAt < Date.now()) {
      return { valid: false as const };
    }

    const channel = await ctx.db
      .query("channels")
      .withIndex("by_subdomain", (q) => q.eq("subdomain", args.subdomain))
      .first();

    if (!channel) {
      return { valid: false as const };
    }

    return {
      valid: true as const,
      subdomain: channel.subdomain,
      channelName: channel.channelName,
    };
  },
});

export const revokeMasterAdminSession = mutation({
  args: {
    adminToken: v.string(),
  },
  handler: async (ctx, args) => {
    const session = await ctx.db
      .query("admin_sessions")
      .withIndex("by_token", (q) => q.eq("token", args.adminToken))
      .first();
    if (session) {
      await ctx.db.delete(session._id);
    }
    return null;
  },
});

export const expireAllMasterAdminSessions = internalMutation({
  args: {},
  handler: async (ctx) => {
    const batch = await ctx.db.query("admin_sessions").take(100);
    for (const session of batch) {
      await ctx.db.delete(session._id);
    }
    if (batch.length === 100) {
      await ctx.scheduler.runAfter(0, internal.adminAuth.expireAllMasterAdminSessions, {});
    }
    return { deletedCount: batch.length, hasMore: batch.length === 100 };
  },
});
