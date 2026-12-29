/// <reference types="vite/client" />
import { convexTest } from "convex-test";
import { expect, test, describe } from "vitest";
import { internal } from "./_generated/api";
import schema from "./schema";
import { formatBsonDate, buildBsonSyncMemo } from "./bson";

const modules = import.meta.glob("./**/*.ts");

describe("bson sync helpers", () => {
  test("formatBsonDate normalizes compact and ISO dates", () => {
    expect(formatBsonDate("20261226")).toBe("2026-12-26");
    expect(formatBsonDate("2026-12-26")).toBe("2026-12-26");
    expect(formatBsonDate("2026-12-26T10:20:30")).toBe("2026-12-26");
    expect(formatBsonDate("")).toBeNull();
    expect(formatBsonDate(undefined)).toBeNull();
  });

  test("buildBsonSyncMemo includes transition, delivery date, and sync timestamp", () => {
    expect(
      buildBsonSyncMemo({
        prevStatus: "배송요청",
        nextStatus: "배송완료",
        syncDateTime: "2026-12-29 11:35",
        deliveryDate: "2026-12-26",
        statusChanged: true,
        deliveryDateChanged: true,
      })
    ).toBe(
      "BS전산 동기화 반영 (배송요청 → 배송완료) · 배송/설치일: 2026-12-26 · 변경일시: 2026-12-29 11:35"
    );
  });
});

describe("bson applySyncUpdates", () => {
  test("records change date and deliveryDate when syncing to 배송완료", async () => {
    const t = convexTest(schema, modules);
    const inquiryId = await t.run(async (ctx) => {
      return await ctx.db.insert("inquiries", {
        name: "홍길동",
        phone: "010-1234-5678",
        productName: "스페셜299",
        status: "배송요청",
        createdAt: 1796974168762,
      });
    });

    const result = await t.mutation(internal.bson.applySyncUpdates, {
      updates: [
        {
          inquiryId,
          nextStatus: "배송완료",
          rawStatuses: {
            senusssts: "설치완료(배송완료)",
            sencusfdt: "20261226",
          },
        },
      ],
    });

    expect(result.statusChangedCount).toBe(1);
    const doc = await t.run(async (ctx) => ctx.db.get(inquiryId));
    expect(doc?.status).toBe("배송완료");
    expect(doc?.deliveryDate).toBe("2026-12-26");
    expect(doc?.memoHistory).toHaveLength(1);
    expect(doc?.memoHistory?.[0].status).toBe("배송완료");
    expect(doc?.memoHistory?.[0].date).toMatch(/^\d{4}-\d{2}-\d{2} \d{2}:\d{2}$/);
    expect(doc?.memoHistory?.[0].memo).toContain("배송요청 → 배송완료");
    expect(doc?.memoHistory?.[0].memo).toContain("배송/설치일: 2026-12-26");
    expect(doc?.memoHistory?.[0].memo).toContain("변경일시:");
  });

  test("records history when deliveryDate is newly synced on existing 배송완료 row", async () => {
    const t = convexTest(schema, modules);
    const inquiryId = await t.run(async (ctx) => {
      return await ctx.db.insert("inquiries", {
        name: "김철수",
        phone: "010-9876-5432",
        productName: "스페셜299",
        status: "배송완료",
        createdAt: 1796974168762,
        memoHistory: [
          {
            date: "2026-12-28",
            status: "배송완료",
            memo: "BS전산 확인 및 반영 완료",
          },
        ],
      });
    });

    await t.mutation(internal.bson.applySyncUpdates, {
      updates: [
        {
          inquiryId,
          nextStatus: "배송완료",
          rawStatuses: {
            senusssts: "설치완료(배송완료)",
            sencusfdt: "20261226",
          },
        },
      ],
    });

    const doc = await t.run(async (ctx) => ctx.db.get(inquiryId));
    expect(doc?.deliveryDate).toBe("2026-12-26");
    expect(doc?.memoHistory).toHaveLength(2);
    expect(doc?.memoHistory?.[1].memo).toContain("배송/설치일: 2026-12-26");
    expect(doc?.memoHistory?.[1].memo).toContain("변경일시:");
  });

  test("logs confirmation once for same-status row without prior history", async () => {
    const t = convexTest(schema, modules);
    const inquiryId = await t.run(async (ctx) => {
      return await ctx.db.insert("inquiries", {
        name: "이영희",
        phone: "010-5555-6666",
        productName: "스페셜299",
        status: "배송완료",
        createdAt: 1796974168762,
      });
    });

    await t.mutation(internal.bson.applySyncUpdates, {
      updates: [
        {
          inquiryId,
          nextStatus: "배송완료",
          rawStatuses: {
            senusssts: "설치완료(배송완료)",
          },
        },
      ],
    });

    await t.mutation(internal.bson.applySyncUpdates, {
      updates: [
        {
          inquiryId,
          nextStatus: "배송완료",
          rawStatuses: {
            senusssts: "설치완료(배송완료)",
          },
        },
      ],
    });

    const doc = await t.run(async (ctx) => ctx.db.get(inquiryId));
    expect(doc?.memoHistory).toHaveLength(1);
    expect(doc?.memoHistory?.[0].memo).toContain("BS전산 동기화 확인 (배송완료)");
    expect(doc?.memoHistory?.[0].memo).toContain("변경일시:");
  });

  test("keeps existing 취소 status and skips 렌탈불가 memo on TALK_LOG credit reject", async () => {
    const t = convexTest(schema, modules);
    const inquiryId = await t.run(async (ctx) => {
      return await ctx.db.insert("inquiries", {
        name: "박민수",
        phone: "010-2222-3333",
        productName: "스페셜299",
        status: "취소",
        createdAt: 1796974168762,
        memoHistory: [
          {
            date: "2026-07-06",
            status: "취소",
            memo: "신용탈락",
          },
        ],
      });
    });

    await t.mutation(internal.bson.applySyncUpdates, {
      updates: [
        {
          inquiryId,
          nextStatus: "렌탈불가",
          rawStatuses: {
            talkLogStatus: "신용탈락",
          },
        },
      ],
    });

    const doc = await t.run(async (ctx) => ctx.db.get(inquiryId));
    expect(doc?.status).toBe("취소");
    expect(doc?.memoHistory).toHaveLength(1);
  });
});
