"use node";

import { v } from "convex/values";
import { action } from "./_generated/server";
import { internal } from "./_generated/api";
import ExcelJS from "exceljs";
import nodemailer from "nodemailer";
import { getProductDisplayName, getStatusLabel } from "./settlementCore";

const COLORS = {
  deepGreen: "FF193F39",
  midGreen: "FF295E52",
  softMint: "FFEBF2EE",
  totalFill: "FFE4EFE9",
  metaLabel: "FFF4F6F3",
  zebra: "FFF9FBF9",
  border: "FFD4DDD7",
  darkBorder: "FF295E52",
  ink: "FF1F2F2A",
  muted: "FF64746E",
  white: "FFFFFFFF",
  accentGold: "FF8A6022",
  accentGoldBg: "FFFAF0DF",
};

function getItemStatusKo(status: string, scope: "upstream" | "partner"): string {
  switch (status) {
    case "completed":
      return scope === "upstream" ? "입금완료" : "지급완료";
    case "hold":
      return "보류";
    case "excluded":
      return "제외";
    default:
      return "대기";
  }
}

function escapeHtml(str: string): string {
  return String(str || "")
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;");
}

async function buildSettlementExcelBuffer(
  settlement: any,
  items: any[],
  footer: any
): Promise<{ buffer: Buffer; fileName: string }> {
  const wb = new ExcelJS.Workbook();
  wb.creator = footer?.companyName || "(주)라이프앤조이";
  wb.created = new Date();

  const isRequest = settlement.documentType === "request";
  const docTitle = isRequest ? "정  산  요  청  서" : "정  산  내  역  서";
  const docShort = isRequest ? "정산요청서" : "정산내역서";
  const prodName = getProductDisplayName(settlement.productType);
  const ws = wb.addWorksheet(docShort, {
    views: [{ showGridLines: true }],
    pageSetup: {
      paperSize: 9, // A4
      orientation: "landscape",
      fitToPage: true,
      fitToWidth: 1,
      fitToHeight: 0,
      margins: { left: 0.4, right: 0.4, top: 0.5, bottom: 0.5, header: 0.2, footer: 0.2 },
    },
  });

  const isLg = settlement.productType === "lg_subscribe";
  const isSpecial = settlement.productType === "special299";

  // 열 구성 (상품별 최적화)
  const colDefs = isLg
    ? [
        { header: "No", width: 6 },
        { header: "고객명", width: 12 },
        { header: "연락처", width: 15 },
        { header: "설치완료일", width: 13 },
        { header: "유입채널", width: 13 },
        { header: "가입상품", width: 16 },
        { header: "구독 제품/모델", width: 26 },
        { header: "약정(개월)", width: 11 },
        { header: "월 구독료(원)", width: 15 },
        { header: "총 구독료(원)", width: 16 },
        { header: "수수료율", width: 10 },
        { header: "정산금액(원)", width: 16 },
        { header: "상태", width: 10 },
        { header: "비고", width: 18 },
      ]
    : isSpecial
      ? [
          { header: "No", width: 6 },
          { header: "고객명", width: 12 },
          { header: "연락처", width: 15 },
          { header: "배송완료일", width: 13 },
          { header: "유입채널", width: 13 },
          { header: "가입상품", width: 16 },
          { header: "결합 가전/제품", width: 28 },
          { header: "구좌", width: 8 },
          { header: "적용 정산기준", width: 24 },
          { header: "정산금액(원)", width: 16 },
          { header: "상태", width: 10 },
          { header: "비고", width: 18 },
        ]
      : [
          { header: "No", width: 6 },
          { header: "고객명", width: 12 },
          { header: "연락처", width: 15 },
          { header: "신규접수일", width: 13 },
          { header: "유입채널", width: 13 },
          { header: "가입상품", width: 18 },
          { header: "결합 제품", width: 28 },
          { header: "적용 정산기준", width: 24 },
          { header: "정산금액(원)", width: 16 },
          { header: "상태", width: 10 },
          { header: "비고", width: 18 },
        ];

  const totalCols = colDefs.length;
  ws.columns = colDefs.map((c) => ({ width: c.width }));

  const thinBorder: Partial<ExcelJS.Borders> = {
    top: { style: "thin", color: { argb: COLORS.border } },
    bottom: { style: "thin", color: { argb: COLORS.border } },
    left: { style: "thin", color: { argb: COLORS.border } },
    right: { style: "thin", color: { argb: COLORS.border } },
  };

  // 1. 상단 타이틀 배너 (Row 1~2)
  ws.mergeCells(1, 1, 1, totalCols);
  const titleCell = ws.getCell(1, 1);
  titleCell.value = docTitle;
  titleCell.font = { name: "맑은 고딕", size: 20, bold: true, color: { argb: COLORS.white } };
  titleCell.alignment = { horizontal: "center", vertical: "middle" };
  titleCell.fill = { type: "pattern", pattern: "solid", fgColor: { argb: COLORS.deepGreen } };
  ws.getRow(1).height = 42;

  ws.mergeCells(2, 1, 2, totalCols);
  const subCell = ws.getCell(2, 1);
  subCell.value = `${settlement.title}  |  문서번호: ${settlement.statementNo}`;
  subCell.font = { name: "맑은 고딕", size: 10, bold: true, color: { argb: "FFDCE7E1" } };
  subCell.alignment = { horizontal: "center", vertical: "middle" };
  subCell.fill = { type: "pattern", pattern: "solid", fgColor: { argb: COLORS.midGreen } };
  ws.getRow(2).height = 24;

  ws.getRow(3).height = 10;

  // 2. 문서 기본 정보 & 정산 기준 박스 (Row 4~8)
  const leftSplit = Math.floor(totalCols / 2);
  const metaRows: Array<[string, string, string, string]> = [
    [
      "상품 구분",
      `${prodName}${settlement.productType === "living144" ? ` (${settlement.round}회차)` : ""}`,
      "문서 번호",
      settlement.statementNo,
    ],
    [
      "지급 업체",
      settlement.payerCompany,
      "받는 업체",
      settlement.payeeCompany,
    ],
    [
      "정산 대상 기간",
      `${settlement.periodStart} ~ ${settlement.periodEnd}`,
      "지급 예정일",
      `${settlement.scheduledPayDate}${settlement.holidayAdjustedNote ? ` (${settlement.holidayAdjustedNote})` : ""}`,
    ],
    [
      "정산 기준",
      settlement.criteriaSummary,
      "부가세 구분",
      settlement.vatIncluded ? "부가세 포함 (VAT 10%)" : "부가세 별도 (VAT 10%)",
    ],
    [
      "진행 상태",
      `${getStatusLabel(settlement.status, settlement.scope)}${settlement.paidAt ? ` (${settlement.scope === "upstream" ? "입금일" : "지급일"}: ${settlement.paidAt})` : ""}`,
      "입금/지급 계좌",
      settlement.bankAccountInfo || "-",
    ],
  ];

  metaRows.forEach(([lKey, lVal, rKey, rVal], i) => {
    const r = 4 + i;
    ws.getRow(r).height = 24;

    ws.mergeCells(r, 1, r, 2);
    ws.mergeCells(r, 3, r, leftSplit);
    ws.mergeCells(r, leftSplit + 1, r, leftSplit + 2);
    ws.mergeCells(r, leftSplit + 3, r, totalCols);

    const cells: Array<{ col: number; val: string; isLabel: boolean }> = [
      { col: 1, val: lKey, isLabel: true },
      { col: 3, val: lVal, isLabel: false },
      { col: leftSplit + 1, val: rKey, isLabel: true },
      { col: leftSplit + 3, val: rVal, isLabel: false },
    ];

    for (let c = 1; c <= totalCols; c++) {
      ws.getCell(r, c).border = thinBorder;
    }

    for (const item of cells) {
      const cell = ws.getCell(r, item.col);
      cell.value = item.val;
      cell.font = {
        name: "맑은 고딕",
        size: 10,
        bold: item.isLabel,
        color: { argb: item.isLabel ? COLORS.deepGreen : COLORS.ink },
      };
      cell.fill = {
        type: "pattern",
        pattern: "solid",
        fgColor: { argb: item.isLabel ? COLORS.metaLabel : COLORS.white },
      };
      cell.alignment = {
        horizontal: item.isLabel ? "center" : "left",
        vertical: "middle",
        wrapText: true,
        indent: item.isLabel ? 0 : 1,
      };
    }
  });

  ws.getRow(9).height = 10;

  // 3. 요약 합계 스트립 (Row 10~11)
  const activeItems = items.filter((i) => i.itemStatus !== "excluded");
  const hasWithholding = (settlement.withholdingTaxAmount || 0) > 0;
  const summaryBlocks = hasWithholding
    ? [
        { label: "정산 건수", value: `${activeItems.length}건`, isNum: false, highlight: false },
        { label: "공급가액", value: settlement.totalSupplyAmount || 0, isNum: true, highlight: false },
        { label: "부가세 (10%)", value: settlement.totalVatAmount || 0, isNum: true, highlight: false },
        {
          label: `원천징수 (${settlement.withholdingTaxRate || 0}%)`,
          value: -(settlement.withholdingTaxAmount || 0),
          isNum: true,
          highlight: false,
        },
        {
          label: isRequest ? "총 정산요청금액" : "실 지급예정금액",
          value: settlement.netPayableAmount ?? settlement.totalAmount ?? 0,
          isNum: true,
          highlight: true,
        },
      ]
    : [
        { label: "정산 건수", value: `${activeItems.length}건`, isNum: false, highlight: false },
        { label: "공급가액", value: settlement.totalSupplyAmount || 0, isNum: true, highlight: false },
        { label: "부가세 (10%)", value: settlement.totalVatAmount || 0, isNum: true, highlight: false },
        {
          label: isRequest ? "총 정산요청금액 (VAT포함)" : "총 정산지급금액 (VAT포함)",
          value: settlement.totalAmount || 0,
          isNum: true,
          highlight: true,
        },
      ];

  ws.getRow(10).height = 22;
  ws.getRow(11).height = 30;

  const blockCount = summaryBlocks.length;
  const baseSpan = Math.floor(totalCols / blockCount);
  let colCursor = 1;

  summaryBlocks.forEach((blk, idx) => {
    const startCol = colCursor;
    const endCol = idx === blockCount - 1 ? totalCols : startCol + baseSpan - 1;
    colCursor = endCol + 1;

    ws.mergeCells(10, startCol, 10, endCol);
    ws.mergeCells(11, startCol, 11, endCol);

    const lblCell = ws.getCell(10, startCol);
    lblCell.value = blk.label;
    lblCell.font = {
      name: "맑은 고딕",
      size: 9.5,
      bold: true,
      color: { argb: blk.highlight ? COLORS.white : COLORS.deepGreen },
    };
    lblCell.fill = {
      type: "pattern",
      pattern: "solid",
      fgColor: { argb: blk.highlight ? COLORS.midGreen : COLORS.softMint },
    };
    lblCell.alignment = { horizontal: "center", vertical: "middle" };

    const valCell = ws.getCell(11, startCol);
    valCell.value = blk.value;
    if (blk.isNum) {
      valCell.numFmt = '#,##0"원"';
    }
    valCell.font = {
      name: "맑은 고딕",
      size: blk.highlight ? 13 : 11.5,
      bold: true,
      color: { argb: blk.highlight ? COLORS.white : COLORS.ink },
    };
    valCell.fill = {
      type: "pattern",
      pattern: "solid",
      fgColor: { argb: blk.highlight ? COLORS.deepGreen : COLORS.white },
    };
    valCell.alignment = { horizontal: "center", vertical: "middle" };

    for (let c = startCol; c <= endCol; c++) {
      ws.getCell(10, c).border = thinBorder;
      ws.getCell(11, c).border = {
        ...thinBorder,
        bottom: { style: "medium", color: { argb: COLORS.darkBorder } },
      };
    }
  });

  ws.getRow(12).height = 12;

  // 4. 상세 내역 섹션 헤더 (Row 13)
  ws.mergeCells(13, 1, 13, totalCols);
  const secCell = ws.getCell(13, 1);
  secCell.value = `■ 상세 정산 내역 (총 ${activeItems.length}건)`;
  secCell.font = { name: "맑은 고딕", size: 11, bold: true, color: { argb: COLORS.deepGreen } };
  secCell.alignment = { horizontal: "left", vertical: "middle" };
  ws.getRow(13).height = 24;

  // 5. 테이블 컬럼 헤더 (Row 14)
  const headerRowIdx = 14;
  ws.getRow(headerRowIdx).height = 28;
  colDefs.forEach((col, i) => {
    const cell = ws.getCell(headerRowIdx, i + 1);
    cell.value = col.header;
    cell.font = { name: "맑은 고딕", size: 10, bold: true, color: { argb: COLORS.white } };
    cell.fill = { type: "pattern", pattern: "solid", fgColor: { argb: COLORS.deepGreen } };
    cell.alignment = { horizontal: "center", vertical: "middle", wrapText: true };
    cell.border = thinBorder;
  });

  // 6. 상세 내역 데이터 행
  let rowIdx = headerRowIdx + 1;
  activeItems.forEach((item, idx) => {
    const r = ws.getRow(rowIdx);
    r.height = 23;
    const isZebra = idx % 2 === 1;
    const rowFill: ExcelJS.Fill = {
      type: "pattern",
      pattern: "solid",
      fgColor: { argb: isZebra ? COLORS.zebra : COLORS.white },
    };

    const values: Array<{ val: any; align: "left" | "center" | "right"; numFmt?: string; bold?: boolean }> = isLg
      ? [
          { val: idx + 1, align: "center" },
          { val: item.customerName || "-", align: "center", bold: true },
          { val: item.customerPhone || "-", align: "center" },
          { val: item.criteriaDate || "-", align: "center" },
          { val: item.channelName || "본사", align: "center" },
          { val: item.productName || "-", align: "left" },
          { val: item.applianceName || "-", align: "left" },
          { val: item.subscriptionMonths ? `${item.subscriptionMonths}개월` : "-", align: "center" },
          { val: item.monthlySubscriptionFee || 0, align: "right", numFmt: "#,##0" },
          { val: item.totalSubscriptionFee || 0, align: "right", numFmt: "#,##0" },
          { val: `${item.commissionRate ?? 0}%`, align: "center" },
          { val: item.settlementAmount || 0, align: "right", numFmt: "#,##0", bold: true },
          { val: getItemStatusKo(item.itemStatus, settlement.scope), align: "center" },
          { val: item.memo || "", align: "left" },
        ]
      : isSpecial
        ? [
            { val: idx + 1, align: "center" },
            { val: item.customerName || "-", align: "center", bold: true },
            { val: item.customerPhone || "-", align: "center" },
            { val: item.criteriaDate || "-", align: "center" },
            { val: item.channelName || "본사", align: "center" },
            { val: item.productName || "-", align: "left" },
            { val: item.applianceName || "-", align: "left" },
            { val: item.accountCount ? `${item.accountCount}구좌` : "1구좌", align: "center" },
            { val: item.appliedRuleName || "-", align: "left" },
            { val: item.settlementAmount || 0, align: "right", numFmt: "#,##0", bold: true },
            { val: getItemStatusKo(item.itemStatus, settlement.scope), align: "center" },
            { val: item.memo || "", align: "left" },
          ]
        : [
            { val: idx + 1, align: "center" },
            { val: item.customerName || "-", align: "center", bold: true },
            { val: item.customerPhone || "-", align: "center" },
            { val: item.criteriaDate || "-", align: "center" },
            { val: item.channelName || "본사", align: "center" },
            { val: item.productName || "-", align: "left" },
            { val: item.applianceName || "-", align: "left" },
            { val: item.appliedRuleName || "-", align: "left" },
            { val: item.settlementAmount || 0, align: "right", numFmt: "#,##0", bold: true },
            { val: getItemStatusKo(item.itemStatus, settlement.scope), align: "center" },
            { val: item.memo || "", align: "left" },
          ];

    values.forEach((cellDef, ci) => {
      const cell = ws.getCell(rowIdx, ci + 1);
      cell.value = cellDef.val;
      cell.font = {
        name: "맑은 고딕",
        size: 9.5,
        bold: Boolean(cellDef.bold),
        color: { argb: COLORS.ink },
      };
      cell.fill = rowFill;
      cell.alignment = {
        horizontal: cellDef.align,
        vertical: "middle",
        wrapText: true,
      };
      if (cellDef.numFmt) cell.numFmt = cellDef.numFmt;
      cell.border = thinBorder;
    });
    rowIdx++;
  });

  if (activeItems.length === 0) {
    ws.mergeCells(rowIdx, 1, rowIdx, totalCols);
    const emptyCell = ws.getCell(rowIdx, 1);
    emptyCell.value = "등록된 정산 상세 내역이 없습니다.";
    emptyCell.font = { name: "맑은 고딕", size: 10, color: { argb: COLORS.muted } };
    emptyCell.alignment = { horizontal: "center", vertical: "middle" };
    emptyCell.border = thinBorder;
    ws.getRow(rowIdx).height = 28;
    rowIdx++;
  }

  // 7. 합계 행
  const amountColIdx = isLg ? 12 : isSpecial ? 10 : 9;
  ws.getRow(rowIdx).height = 28;
  ws.mergeCells(rowIdx, 1, rowIdx, amountColIdx - 1);
  const sumLabelCell = ws.getCell(rowIdx, 1);
  sumLabelCell.value = `합   계  (총 ${activeItems.length}건)`;
  sumLabelCell.font = { name: "맑은 고딕", size: 10.5, bold: true, color: { argb: COLORS.deepGreen } };
  sumLabelCell.alignment = { horizontal: "center", vertical: "middle" };

  const sumValCell = ws.getCell(rowIdx, amountColIdx);
  sumValCell.value = settlement.totalAmount || 0;
  sumValCell.numFmt = '#,##0"원"';
  sumValCell.font = { name: "맑은 고딕", size: 11, bold: true, color: { argb: COLORS.deepGreen } };
  sumValCell.alignment = { horizontal: "right", vertical: "middle" };

  if (amountColIdx + 1 <= totalCols) {
    ws.mergeCells(rowIdx, amountColIdx + 1, rowIdx, totalCols);
    const vatNoteCell = ws.getCell(rowIdx, amountColIdx + 1);
    vatNoteCell.value = settlement.vatIncluded ? "VAT 포함 기준" : "VAT 별도 기준";
    vatNoteCell.font = { name: "맑은 고딕", size: 9, color: { argb: COLORS.muted } };
    vatNoteCell.alignment = { horizontal: "center", vertical: "middle" };
  }

  for (let c = 1; c <= totalCols; c++) {
    const cell = ws.getCell(rowIdx, c);
    cell.fill = { type: "pattern", pattern: "solid", fgColor: { argb: COLORS.totalFill } };
    cell.border = {
      top: { style: "medium", color: { argb: COLORS.darkBorder } },
      bottom: { style: "double", color: { argb: COLORS.darkBorder } },
      left: { style: "thin", color: { argb: COLORS.border } },
      right: { style: "thin", color: { argb: COLORS.border } },
    };
  }
  rowIdx += 2;

  // 8. 하단 안내 및 발행 정보 박스
  ws.mergeCells(rowIdx, 1, rowIdx, totalCols);
  const footerNote = ws.getCell(rowIdx, 1);
  const companyLine = footer?.companyName
    ? `${footer.companyName} | 대표: ${footer.representative || "-"} | 사업자번호: ${footer.businessNumber || "-"} | 문의: ${footer.phone || "-"}`
    : "(주)라이프앤조이 정산관리팀";
  footerNote.value = isRequest
    ? `※ 위 정산 내역을 확인하시어 지급예정일(${settlement.scheduledPayDate})까지 입금 부탁드립니다.${settlement.memo ? `  [비고] ${settlement.memo}` : ""}\n발행처: ${companyLine}`
    : `※ 위 정산 내역을 확인해 주시기 바라며, 이의 사항이 있는 경우 지급예정일(${settlement.scheduledPayDate}) 전까지 담당자에게 연락 부탁드립니다.${settlement.memo ? `  [비고] ${settlement.memo}` : ""}\n발행처: ${companyLine}`;
  footerNote.font = { name: "맑은 고딕", size: 9, color: { argb: COLORS.muted } };
  footerNote.fill = { type: "pattern", pattern: "solid", fgColor: { argb: COLORS.metaLabel } };
  footerNote.alignment = { horizontal: "left", vertical: "middle", wrapText: true, indent: 1 };
  ws.getRow(rowIdx).height = 38;
  for (let c = 1; c <= totalCols; c++) {
    ws.getCell(rowIdx, c).border = thinBorder;
  }

  const arrayBuffer = await wb.xlsx.writeBuffer();
  const buffer = Buffer.from(arrayBuffer as ArrayBuffer);
  const safeTitle = `${settlement.statementNo}_${prodName}_${settlement.periodYear}년${String(
    settlement.periodMonth
  ).padStart(2, "0")}월_${docShort}`.replace(/[\\/:*?"<>|]/g, "_");
  const fileName = `${safeTitle}.xlsx`;

  return { buffer, fileName };
}

function buildEmailHtml(
  settlement: any | null,
  bodyText: string,
  footer: any,
  attachmentName?: string
): string {
  const escapedBody = escapeHtml(bodyText).replace(/\n/g, "<br/>");
  const companyName = escapeHtml(footer?.companyName || "(주)라이프앤조이");
  const companyPhone = escapeHtml(footer?.phone || "");

  const summaryHtml = settlement
    ? `
      <table width="100%" cellpadding="0" cellspacing="0" style="border-collapse:collapse;margin:20px 0;border:1px solid #d9e2dc;border-radius:10px;overflow:hidden;">
        <tr style="background:#193f39;color:#ffffff;">
          <td colspan="2" style="padding:14px 18px;font-size:15px;font-weight:700;">
            ${escapeHtml(settlement.title)} (${escapeHtml(settlement.statementNo)})
          </td>
        </tr>
        <tr style="background:#f7faf8;">
          <td style="padding:10px 16px;font-size:13px;color:#4f635b;width:32%;border-bottom:1px solid #e6ece8;">지급 / 받는 업체</td>
          <td style="padding:10px 16px;font-size:13px;color:#1e2f29;font-weight:600;border-bottom:1px solid #e6ece8;">
            ${escapeHtml(settlement.payerCompany)} → ${escapeHtml(settlement.payeeCompany)}
          </td>
        </tr>
        <tr>
          <td style="padding:10px 16px;font-size:13px;color:#4f635b;border-bottom:1px solid #e6ece8;">정산 대상 기간</td>
          <td style="padding:10px 16px;font-size:13px;color:#1e2f29;border-bottom:1px solid #e6ece8;">
            ${escapeHtml(settlement.periodStart)} ~ ${escapeHtml(settlement.periodEnd)} (${settlement.itemCount}건)
          </td>
        </tr>
        <tr style="background:#f7faf8;">
          <td style="padding:10px 16px;font-size:13px;color:#4f635b;border-bottom:1px solid #e6ece8;">지급 예정일</td>
          <td style="padding:10px 16px;font-size:13px;color:#1e2f29;font-weight:600;border-bottom:1px solid #e6ece8;">
            ${escapeHtml(settlement.scheduledPayDate)}
            ${settlement.holidayAdjustedNote ? `<span style="color:#8a6022;font-weight:500;"> (${escapeHtml(settlement.holidayAdjustedNote)})</span>` : ""}
          </td>
        </tr>
        <tr>
          <td style="padding:12px 16px;font-size:13px;color:#4f635b;font-weight:700;">총 정산금액</td>
          <td style="padding:12px 16px;font-size:17px;color:#193f39;font-weight:800;">
            ${Number(settlement.totalAmount || 0).toLocaleString("ko-KR")}원
            <span style="font-size:12px;font-weight:500;color:#667871;">(${settlement.vatIncluded ? "부가세 포함" : "부가세 별도"})</span>
          </td>
        </tr>
        ${
          attachmentName
            ? `<tr style="background:#f7faf8;">
                <td style="padding:10px 16px;font-size:12px;color:#4f635b;border-top:1px solid #e6ece8;">첨부 엑셀 파일</td>
                <td style="padding:10px 16px;font-size:12px;color:#295e52;font-weight:600;border-top:1px solid #e6ece8;">📎 ${escapeHtml(attachmentName)}</td>
              </tr>`
            : ""
        }
      </table>
    `
    : "";

  return `
    <div style="font-family:'Malgun Gothic','Apple SD Gothic Neo',sans-serif;max-width:680px;margin:0 auto;padding:24px;background:#f5f6f3;">
      <div style="background:#ffffff;border:1px solid #e2e8e3;border-radius:14px;padding:28px;">
        <div style="border-bottom:2px solid #193f39;padding-bottom:12px;margin-bottom:20px;">
          <div style="font-size:11px;letter-spacing:1.4px;color:#6a7f76;font-weight:700;">HYOWON SANGJO · SETTLEMENT</div>
          <div style="font-size:19px;font-weight:800;color:#193f39;margin-top:4px;">${companyName} 정산 안내</div>
        </div>
        <div style="font-size:14px;line-height:1.75;color:#273832;">${escapedBody}</div>
        ${summaryHtml}
        <div style="margin-top:24px;padding-top:14px;border-top:1px solid #e8ede9;font-size:12px;color:#7a8a84;">
          본 메일은 ${companyName} 정산관리 시스템에서 발송되었습니다.${companyPhone ? ` 문의: ${companyPhone}` : ""}
        </div>
      </div>
    </div>
  `;
}

async function dispatchMail(params: {
  emailConfig: any;
  footer: any;
  to: string[];
  cc: string[];
  subject: string;
  text: string;
  html: string;
  attachment?: { filename: string; content: Buffer };
}) {
  const cfg = params.emailConfig || {};
  const provider =
    cfg.provider ||
    (cfg.resendApiKey || process.env.RESEND_API_KEY ? "resend" : "smtp");

  const fromName =
    cfg.fromName ||
    process.env.SMTP_FROM_NAME ||
    params.footer?.companyName ||
    "(주)라이프앤조이";
  const fromEmail =
    cfg.fromEmail ||
    process.env.SMTP_FROM_EMAIL ||
    cfg.smtpUser ||
    process.env.SMTP_USER ||
    params.footer?.email ||
    "";

  if (provider === "resend") {
    const apiKey = cfg.resendApiKey || process.env.RESEND_API_KEY;
    if (!apiKey) {
      throw new Error(
        "Resend API Key가 설정되지 않았습니다. [정산관리 > 메일 발송 설정] 또는 [환경설정]에서 메일 발송 정보를 입력해 주세요."
      );
    }
    if (!fromEmail) {
      throw new Error("발신자 이메일 주소가 설정되지 않았습니다.");
    }

    const payload: Record<string, any> = {
      from: `${fromName} <${fromEmail}>`,
      to: params.to,
      subject: params.subject,
      text: params.text,
      html: params.html,
    };
    if (params.cc.length > 0) payload.cc = params.cc;
    if (cfg.replyTo) payload.reply_to = cfg.replyTo;
    if (params.attachment) {
      payload.attachments = [
        {
          filename: params.attachment.filename,
          content: params.attachment.content.toString("base64"),
        },
      ];
    }

    const res = await fetch("https://api.resend.com/emails", {
      method: "POST",
      headers: {
        Authorization: `Bearer ${apiKey}`,
        "Content-Type": "application/json",
      },
      body: JSON.stringify(payload),
    });

    if (!res.ok) {
      const errText = await res.text().catch(() => "");
      throw new Error(`Resend 메일 발송 실패 (${res.status}): ${errText}`);
    }
    return await res.json();
  }

  // SMTP via nodemailer
  const host = cfg.smtpHost || process.env.SMTP_HOST;
  const port = Number(cfg.smtpPort || process.env.SMTP_PORT || 465);
  const secure =
    cfg.smtpSecure !== undefined ? Boolean(cfg.smtpSecure) : port === 465;
  const user = cfg.smtpUser || process.env.SMTP_USER;
  const pass = cfg.smtpPass || process.env.SMTP_PASS;

  if (!host || !user || !pass) {
    throw new Error(
      "SMTP 메일 발송 설정이 완료되지 않았습니다. [정산관리 > 메일 발송 설정]에서 SMTP 호스트, 계정, 비밀번호(앱 비밀번호)를 입력해 주세요."
    );
  }

  const transporter = nodemailer.createTransport({
    host,
    port,
    secure,
    auth: { user, pass },
  });

  const info = await transporter.sendMail({
    from: `"${fromName}" <${fromEmail || user}>`,
    to: params.to.join(", "),
    cc: params.cc.length > 0 ? params.cc.join(", ") : undefined,
    replyTo: cfg.replyTo || undefined,
    subject: params.subject,
    text: params.text,
    html: params.html,
    attachments: params.attachment
      ? [
          {
            filename: params.attachment.filename,
            content: params.attachment.content,
            contentType:
              "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
          },
        ]
      : undefined,
  });

  return { messageId: info.messageId };
}

export const sendSettlementEmail = action({
  args: {
    adminToken: v.string(),
    settlementId: v.id("settlements"),
    to: v.array(v.string()),
    cc: v.optional(v.array(v.string())),
    subject: v.string(),
    body: v.string(),
    attachExcel: v.boolean(),
    autoMarkSent: v.optional(v.boolean()),
  },
  handler: async (ctx, args) => {
    const cleanTo = args.to.map((e) => e.trim()).filter((e) => e.includes("@"));
    const cleanCc = (args.cc || []).map((e) => e.trim()).filter((e) => e.includes("@"));
    if (cleanTo.length === 0) {
      throw new Error("유효한 수신자 이메일을 1개 이상 입력해 주세요.");
    }

    const context: any = await ctx.runQuery(
      internal.settlements.internalGetEmailDispatchContext,
      {
        adminToken: args.adminToken,
        settlementId: args.settlementId,
      }
    );

    let attachment: { filename: string; content: Buffer } | undefined;
    try {
      if (args.attachExcel) {
        const built = await buildSettlementExcelBuffer(
          context.settlement,
          context.items,
          context.footer
        );
        attachment = { filename: built.fileName, content: built.buffer };
      }

      const html = buildEmailHtml(
        context.settlement,
        args.body,
        context.footer,
        attachment?.filename
      );

      await dispatchMail({
        emailConfig: context.emailConfig,
        footer: context.footer,
        to: cleanTo,
        cc: cleanCc,
        subject: args.subject.trim(),
        text: args.body,
        html,
        attachment,
      });

      await ctx.runMutation(internal.settlements.internalRecordEmailResult, {
        settlementId: args.settlementId,
        actor: context.actor,
        success: true,
        to: cleanTo,
        cc: cleanCc,
        subject: args.subject.trim(),
        attachmentName: attachment?.filename,
        autoMarkSent: args.autoMarkSent ?? true,
      });

      return {
        ok: true,
        attachmentName: attachment?.filename || null,
      };
    } catch (err: any) {
      const errorMessage = err?.message || String(err);
      await ctx.runMutation(internal.settlements.internalRecordEmailResult, {
        settlementId: args.settlementId,
        actor: context.actor,
        success: false,
        to: cleanTo,
        cc: cleanCc,
        subject: args.subject.trim(),
        attachmentName: attachment?.filename,
        errorMessage,
      });
      return {
        ok: false,
        error: errorMessage,
      };
    }
  },
});

export const sendTestEmail = action({
  args: {
    adminToken: v.string(),
    toEmail: v.string(),
  },
  handler: async (ctx, args) => {
    const cleanTo = args.toEmail.trim();
    if (!cleanTo.includes("@")) {
      return { ok: false, error: "올바른 수신 이메일 주소를 입력해 주세요." };
    }

    const context: any = await ctx.runQuery(
      internal.settlements.internalGetEmailConfig,
      { adminToken: args.adminToken }
    );

    const subject = "[효원상조 정산관리] 이메일 발송 연동 테스트";
    const body =
      "안녕하세요.\n효원상조 정산관리 시스템의 이메일 발송 설정이 정상적으로 연동되었습니다.\n이제 정산요청서 및 파트너 정산내역서를 엑셀 파일 첨부하여 바로 발송하실 수 있습니다.";

    try {
      await dispatchMail({
        emailConfig: context.emailConfig,
        footer: context.footer,
        to: [cleanTo],
        cc: [],
        subject,
        text: body,
        html: buildEmailHtml(null, body, context.footer),
      });

      await ctx.runMutation(internal.settlements.internalRecordEmailResult, {
        actor: context.actor,
        success: true,
        to: [cleanTo],
        cc: [],
        subject,
      });

      return { ok: true };
    } catch (err: any) {
      const errorMessage = err?.message || String(err);
      await ctx.runMutation(internal.settlements.internalRecordEmailResult, {
        actor: context.actor,
        success: false,
        to: [cleanTo],
        cc: [],
        subject,
        errorMessage,
      });
      return { ok: false, error: errorMessage };
    }
  },
});
