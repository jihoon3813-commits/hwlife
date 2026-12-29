/// <reference types="vite/client" />
import { convexTest } from "convex-test";
import { describe, expect, test } from "vitest";
import { api } from "./_generated/api";
import schema from "./schema";

const modules = import.meta.glob("./**/*.ts");

async function seedAdminAndPartners(t: ReturnType<typeof convexTest>) {
  const adminToken = "test-admin-token-1";
  const partnerAToken = "test-partner-a-token";
  const partnerBToken = "test-partner-b-token";
  const now = Date.now();
  const expiresAt = now + 1000 * 60 * 60 * 24;

  await t.run(async (ctx) => {
    await ctx.db.insert("admin_sessions", {
      token: adminToken,
      accountId: "admin",
      role: "admin",
      createdAt: now,
      expiresAt,
    });
    await ctx.db.insert("admin_sessions", {
      token: partnerAToken,
      accountId: "partner_a",
      role: "channel",
      channelSubdomain: "partner_a",
      createdAt: now,
      expiresAt,
    });
    await ctx.db.insert("admin_sessions", {
      token: partnerBToken,
      accountId: "partner_b",
      role: "channel",
      channelSubdomain: "partner_b",
      createdAt: now,
      expiresAt,
    });
    await ctx.db.insert("channels", {
      accountId: "partner_a",
      password: "pw",
      subdomain: "partner_a",
      status: "정상",
      channelName: "파트너A",
      managerName: "김파트너",
      managerContact: "010-1111-2222",
    });
    await ctx.db.insert("channels", {
      accountId: "partner_b",
      password: "pw",
      subdomain: "partner_b",
      status: "정상",
      channelName: "파트너B",
      managerName: "이파트너",
      managerContact: "010-3333-4444",
    });
  });

  return { adminToken, partnerAToken, partnerBToken };
}

describe("settlements Convex functions", () => {
  test("기본 규칙 시드, 정산요청서/파트너 정산내역서 생성, 권한 격리 및 선택 삭제", async () => {
    const t = convexTest(schema, modules);
    const { adminToken, partnerAToken, partnerBToken } = await seedAdminAndPartners(t);

    // 1. 기본 3개 상품 규칙 및 매트리스 특수 규칙 시드
    const seeded = await t.mutation(api.settlements.ensureDefaults, { adminToken });
    expect(seeded.createdRules).toBe(3);
    expect(seeded.createdSpecials).toBe(1);

    // 2. 파트너A 정산 설정 (스페셜299 + LG가전구독)
    await t.mutation(api.settlements.upsertPartnerConfig, {
      adminToken,
      partnerSubdomain: "partner_a",
      partnerName: "파트너A",
      enabledProducts: ["special299", "lg_subscribe"],
      special299PerAccount: 350000,
      lgSubscribeRatePercent: 5,
      vatIncluded: true,
      withholdingTaxRate: 0,
      settlementEmail: "partnera@example.com",
    });

    // 3. 원청 정산요청서 생성 (스페셜299)
    const upstreamCreated = await t.mutation(api.settlements.createSettlement, {
      adminToken,
      scope: "upstream",
      productType: "special299",
      periodYear: 2026,
      periodMonth: 7,
      round: 1,
      items: [
        {
          customerName: "홍길동",
          productName: "스페셜299",
          applianceName: "LG 냉장고",
          criteriaDate: "2026-07-10",
          accountCount: 1,
          settlementAmount: 480000,
        },
        {
          customerName: "김철수",
          productName: "스페셜299",
          applianceName: "시몬스 매트리스",
          criteriaDate: "2026-07-20",
          accountCount: 2,
          settlementAmount: 1960000,
        },
      ],
    });

    // 4. 파트너A 정산내역서 생성 (LG가전구독)
    const partnerACreated = await t.mutation(api.settlements.createSettlement, {
      adminToken,
      scope: "partner",
      productType: "lg_subscribe",
      periodYear: 2026,
      periodMonth: 7,
      round: 1,
      partnerSubdomain: "partner_a",
      partnerName: "파트너A",
      items: [
        {
          customerName: "박영희",
          productName: "LG가전구독",
          applianceName: "LG 정수기",
          criteriaDate: "2026-07-15",
          totalSubscriptionFee: 3000000,
          commissionRate: 5,
          settlementAmount: 150000,
        },
      ],
    });

    // 5. 상태 변경 & 입금일 기록
    await t.mutation(api.settlements.updateSettlementStatus, {
      adminToken,
      settlementId: upstreamCreated.settlementId,
      status: "completed",
      paidAt: "2026-08-14",
      paidAmount: 2440000,
      syncItemsCompleted: true,
    });

    // 6. 파트너A는 본인 정산내역서만 조회 가능 (원청 정산서 및 타 파트너 데이터 미노출)
    const partnerABootstrap = await t.query(api.settlements.getBootstrapData, {
      sessionToken: partnerAToken,
    });
    expect(partnerABootstrap.isAdmin).toBe(false);
    expect(partnerABootstrap.upstreamSettlements).toHaveLength(0);
    expect(partnerABootstrap.partnerSettlements).toHaveLength(1);
    expect(partnerABootstrap.partnerSettlements[0].totalAmount).toBe(150000);

    // 7. 파트너B는 파트너A 정산내역서 접근 차단
    await expect(
      t.query(api.settlements.getSettlementDetail, {
        sessionToken: partnerBToken,
        settlementId: partnerACreated.settlementId,
      })
    ).rejects.toThrow("본인의 정산내역서만 조회할 수 있습니다.");

    // 8. 주소록 등록 & 선택 삭제
    const contactId = await t.mutation(api.settlements.saveContact, {
      adminToken,
      name: "담당자",
      company: "(주)티유디지털",
      email: "tu@example.com",
      category: "upstream",
    });
    const delContact = await t.mutation(api.settlements.bulkDeleteContacts, {
      adminToken,
      ids: [contactId],
    });
    expect(delContact.deleted).toBe(1);

    // 9. 정산서 선택 삭제 시 하위 항목도 함께 삭제
    const delStmt = await t.mutation(api.settlements.bulkDeleteSettlements, {
      adminToken,
      ids: [upstreamCreated.settlementId],
    });
    expect(delStmt.deleted).toBe(1);

    const adminBootstrap = await t.query(api.settlements.getBootstrapData, {
      sessionToken: adminToken,
    });
    expect(adminBootstrap.upstreamSettlements).toHaveLength(0);
    expect(adminBootstrap.histories.length).toBeGreaterThanOrEqual(4);
  });

  test("기준일 범위 수정 조회, 모델명 추출, 원청 기준 하위 파트너 추출 및 고객 상세 권한", async () => {
    const t = convexTest(schema, modules);
    const { adminToken, partnerAToken, partnerBToken } = await seedAdminAndPartners(t);
    await t.mutation(api.settlements.ensureDefaults, { adminToken });

    await t.mutation(api.settlements.upsertPartnerConfig, {
      adminToken,
      partnerSubdomain: "partner_a",
      partnerName: "파트너A",
      enabledProducts: ["special299"],
      special299PerAccount: 300000,
      vatIncluded: true,
    });

    const ids = await t.run(async (ctx) => {
      const inqA = await ctx.db.insert("inquiries", {
        name: "김배송",
        phone: "010-1000-0001",
        productName: "스페셜299",
        appliance: "LG 트롬 워시타워",
        lgSubscribeModel: "W20GGM",
        account: "1구좌",
        deliveryDate: "2026-11-25",
        channelId: "partner_a",
        status: "계약완료",
        createdAt: Date.now(),
      });
      const inqB = await ctx.db.insert("inquiries", {
        name: "박미입력",
        phone: "010-1000-0002",
        productName: "스페셜299",
        appliance: "시몬스 매트리스",
        bsonProductCode: "MAT-2Q",
        account: "2구좌",
        channelId: "partner_b",
        status: "상담완료",
        createdAt: Date.now(),
      });
      return { inqA, inqB };
    });

    // 1. 기본 12월 기간 조회 -> 11/25 배송완료 건은 제외
    const decDefault = await t.query(api.settlements.previewEligibleInquiries, {
      adminToken,
      scope: "upstream",
      productType: "special299",
      periodYear: 2026,
      periodMonth: 12,
      round: 1,
      includeWithoutDate: false,
    });
    expect(decDefault.candidates).toHaveLength(0);

    // 2. 기준일 범위 직접 수정 (2026-11-20 ~ 2026-12-31) + 기준일 미입력 포함
    const customRange = await t.query(api.settlements.previewEligibleInquiries, {
      adminToken,
      scope: "upstream",
      productType: "special299",
      periodYear: 2026,
      periodMonth: 12,
      round: 1,
      customPeriodStart: "2026-11-20",
      customPeriodEnd: "2026-12-31",
      criteriaDateField: "delivery_date",
      includeWithoutDate: true,
    });
    expect(customRange.candidates).toHaveLength(2);
    const candA = customRange.candidates.find((c) => c.customerName === "김배송")!;
    const candB = customRange.candidates.find((c) => c.customerName === "박미입력")!;
    expect(candA.modelName).toBe("W20GGM");
    expect(candA.dateMissing).toBe(false);
    expect(candB.modelName).toBe("MAT-2Q");
    expect(candB.dateMissing).toBe(true);
    expect(candB.criteriaDate).toBe("");

    // 3. 원청 정산요청서 저장 (커스텀 기간 + 모델명)
    const upstream = await t.mutation(api.settlements.createSettlement, {
      adminToken,
      scope: "upstream",
      productType: "special299",
      periodYear: 2026,
      periodMonth: 12,
      round: 1,
      customPeriodStart: "2026-11-20",
      customPeriodEnd: "2026-12-31",
      criteriaDateField: "delivery_date",
      items: customRange.candidates.map((c) => ({
        inquiryId: c.inquiryId,
        customerName: c.customerName,
        customerPhone: c.customerPhone,
        channelId: c.channelId,
        channelName: c.channelName,
        productName: c.productName,
        applianceName: c.applianceName,
        modelName: c.modelName,
        criteriaDate: c.criteriaDate,
        accountCount: c.accountCount,
        appliedRuleName: c.appliedRuleName,
        settlementAmount: c.settlementAmount,
      })),
    });

    // 4. 원청 정산요청서 목록 조회
    const upstreamOptions = await t.query(api.settlements.listUpstreamSettlementOptions, {
      adminToken,
      productType: "special299",
    });
    expect(upstreamOptions).toHaveLength(1);
    expect(upstreamOptions[0].periodStart).toBe("2026-11-20");

    // 5. 하위 파트너A 내역서 미리보기: 원청 정산요청서 기준 추출
    const partnerPreview = await t.query(api.settlements.previewEligibleInquiries, {
      adminToken,
      scope: "partner",
      productType: "special299",
      periodYear: 2026,
      periodMonth: 12,
      round: 1,
      partnerSubdomain: "partner_a",
      sourceMode: "upstream",
      sourceSettlementId: upstream.settlementId,
    });
    expect(partnerPreview.sourceStatementNo).toBe(upstream.statementNo);
    expect(partnerPreview.upstreamTotalCount).toBe(2);
    expect(partnerPreview.partnerBreakdown).toHaveLength(2);
    expect(partnerPreview.candidates).toHaveLength(1);
    expect(partnerPreview.candidates[0].customerName).toBe("김배송");
    expect(partnerPreview.candidates[0].settlementAmount).toBe(300000);
    expect(partnerPreview.candidates[0].upstreamSettlementAmount).toBe(480000);
    expect(partnerPreview.candidates[0].modelName).toBe("W20GGM");

    // 6. 파트너 내역서 생성 시 sourceStatementNo 저장 확인
    const partnerStmt = await t.mutation(api.settlements.createSettlement, {
      adminToken,
      scope: "partner",
      productType: "special299",
      periodYear: 2026,
      periodMonth: 12,
      round: 1,
      partnerSubdomain: "partner_a",
      partnerName: "파트너A",
      sourceSettlementId: upstream.settlementId,
      items: partnerPreview.candidates.map((c) => ({
        inquiryId: c.inquiryId,
        customerName: c.customerName,
        customerPhone: c.customerPhone,
        channelId: c.channelId,
        channelName: c.channelName,
        productName: c.productName,
        applianceName: c.applianceName,
        modelName: c.modelName,
        criteriaDate: c.criteriaDate,
        accountCount: c.accountCount,
        appliedRuleName: c.appliedRuleName,
        settlementAmount: c.settlementAmount,
      })),
    });
    const partnerDetail = await t.query(api.settlements.getSettlementDetail, {
      sessionToken: partnerAToken,
      settlementId: partnerStmt.settlementId,
    });
    expect(partnerDetail?.settlement.sourceStatementNo).toBe(upstream.statementNo);
    expect(partnerDetail?.items[0].modelName).toBe("W20GGM");

    // 7. 고객 상세 조회 권한 검증 (관리자 O, 본인 파트너 O, 타 파트너 X)
    const adminInq = await t.query(api.settlements.getInquiryDetailForSettlement, {
      sessionToken: adminToken,
      inquiryId: ids.inqA,
    });
    expect(adminInq?.modelName).toBe("W20GGM");

    const partnerAInq = await t.query(api.settlements.getInquiryDetailForSettlement, {
      sessionToken: partnerAToken,
      inquiryId: ids.inqA,
    });
    expect(partnerAInq?.name).toBe("김배송");

    await expect(
      t.query(api.settlements.getInquiryDetailForSettlement, {
        sessionToken: partnerBToken,
        inquiryId: ids.inqA,
      })
    ).rejects.toThrow("본인 채널의 고객 정보만 조회할 수 있습니다.");
  });

  test("등록 상품명 목록 조회 및 선택 상품명 기반 정산 대상 추출", async () => {
    const t = convexTest(schema, modules);
    const { adminToken } = await seedAdminAndPartners(t);
    await t.mutation(api.settlements.ensureDefaults, { adminToken });

    await t.run(async (ctx) => {
      await ctx.db.insert("plans", {
        numericId: 1,
        name: "커스텀미분류플랜",
        basePrice: "10000",
        benefitPrice: "5000",
        mainCount: 1,
        isMainActive: true,
        order: 0,
      });
      await ctx.db.insert("plans", {
        numericId: 2,
        name: "스페셜299-UP가전",
        basePrice: "59,800",
        benefitPrice: "0",
        mainCount: 1,
        isMainActive: true,
        order: 1,
      });
      await ctx.db.insert("inquiries", {
        name: "테스트노이즈",
        phone: "010-2000-0000",
        productName: "ㅇㄴㄹㄴㅇ",
        deliveryDate: "2026-12-15",
        status: "계약완료",
        createdAt: Date.now(),
      });
      await ctx.db.insert("inquiries", {
        name: "이커스텀",
        phone: "010-2000-0001",
        productName: "커스텀미분류플랜",
        deliveryDate: "2026-12-15",
        status: "계약완료",
        createdAt: Date.now(),
      });
      await ctx.db.insert("inquiries", {
        name: "최취소",
        phone: "010-2000-0002",
        productName: "커스텀미분류플랜",
        deliveryDate: "2026-12-15",
        status: "취소",
        createdAt: Date.now(),
      });
      await ctx.db.insert("inquiries", {
        name: "정스페셜",
        phone: "010-2000-0003",
        productName: "스페셜299-UP가전",
        deliveryDate: "2026-12-16",
        status: "계약완료",
        createdAt: Date.now(),
      });
    });

    const products = await t.query(api.settlements.listSettlementTargetProducts, {
      adminToken,
    });
    // 제품관리(plans)에 등록된 상품군만 반환되고, 문의에만 있는 노이즈 상품명은 제외됨
    expect(products.map((p) => p.productName)).toEqual([
      "커스텀미분류플랜",
      "스페셜299-UP가전",
    ]);
    const customProd = products.find((p) => p.productName === "커스텀미분류플랜");
    const specialProd = products.find((p) => p.productName === "스페셜299-UP가전");
    expect(customProd?.count).toBe(1); // 취소 건 제외
    expect(customProd?.classifiedType).toBeNull();
    expect(specialProd?.classifiedType).toBe("special299");

    // 기본 자동 분류에서는 미분류 상품이 빠짐
    const autoPreview = await t.query(api.settlements.previewEligibleInquiries, {
      adminToken,
      scope: "upstream",
      productType: "special299",
      periodYear: 2026,
      periodMonth: 12,
      round: 1,
    });
    expect(autoPreview.candidates.map((c) => c.customerName)).toEqual(["정스페셜"]);

    // selectedProductNames로 미분류 상품 포함 시 정상 추출
    const selectedPreview = await t.query(api.settlements.previewEligibleInquiries, {
      adminToken,
      scope: "upstream",
      productType: "special299",
      periodYear: 2026,
      periodMonth: 12,
      round: 1,
      selectedProductNames: ["커스텀미분류플랜", "스페셜299-UP가전"],
    });
    expect(selectedPreview.candidates.map((c) => c.customerName)).toEqual([
      "이커스텀",
      "정스페셜",
    ]);
  });
});
