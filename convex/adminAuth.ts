import { v } from "convex/values";
import { mutation, MutationCtx, QueryCtx } from "./_generated/server";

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
