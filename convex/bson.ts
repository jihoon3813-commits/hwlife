import { v } from "convex/values";
import { action, internalAction, internalMutation, internalQuery } from "./_generated/server";
import { internal } from "./_generated/api";
import { Id } from "./_generated/dataModel";
import { requireMasterAdmin } from "./adminAuth";
import { normalizeBaseName, normalizeInquiryPhoneDigits } from "./inquiries";

const BSON_BASE_URL = "https://mob.bs-on.com";
const BSON_LOGIN_PAGE_URL = `${BSON_BASE_URL}/origin/hwsj/login`;
const BSON_LOGIN_PROGRESS_URL = `${BSON_BASE_URL}/login-progress`;
const BSON_PRODUCT_LIST_URL = `${BSON_BASE_URL}/rest/origin/searchProductList`;
const BSON_RENT_INSERT_URL = `${BSON_BASE_URL}/rest/origin/rentInfoInsert`;
const BSON_LOG_LIST_URL = `${BSON_BASE_URL}/rest/origin/searchLogList_new`;
const BSON_PRODUCT_IMAGE_BASE = `${BSON_BASE_URL}/upload/origin/product`;

export const BSON_DEFAULT_SALES_NAME = "김지훈";
export const BSON_DEFAULT_SALES_TEL = "010-4322-3813";

const ALLOWED_ACCOUNT_CATEGORIES = [
  "hwls299 s1구좌",
  "hwls299 d2구좌",
  "hwls299 t3구좌",
  "hwls299 q4구좌",
] as const;

export interface BsonProduct {
  code: string; // mgtnbrfld
  fullName: string; // gdscdenam
  category: string; // e.g. "hwls299 s1구좌"
  displayName: string; // without category prefix
  accountCount: string; // "1" | "2" | "3" | "4"
  monthlyFee: number; // rfdrfdf1t
  termMonths: number; // crefldter
  totalFee: number;
  penaltyRate: string; // hclclsrat
  saleStatus: string; // filstanam
  imageUrl: string;
}

export interface BsonRawStatus {
  snjfldsts?: string; // 상조계약상태: 임시계약 | 가입 | 해약
  confldsts?: string; // 렌탈계약상태: 심사의뢰 | 계약체결 | 중도반환 | 실행
  cotprosts?: string; // 렌탈진행상태: 간편중단 | 컨택완료 | 매출확정
  senusssts?: string; // 배송상태: 배송요청 | 설치완료(배송완료)
  retprosts?: string; // 렌탈반환상태: 렌탈사용중 | 반환확정(계약취소)
  isprstcde?: string; // 해피콜: 승인 | 보류 | 거절 | 상조 call 완료
  sencusfdt?: string; // 배송/설치일자
  confldnbr?: string; // 계약번호
  reqdt?: string; // 접수일시
  talkLogStatus?: string; // TALK_LOG 기반 상태 (예: 신용탈락)
}

interface BsonCredentials {
  accountId: string;
  password: string;
  defaultSalesName: string;
  defaultSalesTel: string;
  autoSyncEnabled: boolean;
}

/**
 * BS-ON 실적조회 상태값을 효원 어드민 상태값으로 변환합니다.
 * 진행 단계 우선순위:
 * 1) 반환확정(계약취소) / 중도반환(컨택완료) -> 렌탈취소
 * 2) 배송상태: 설치완료(배송완료) -> 배송완료 / 배송요청 -> 배송요청
 * 3) 해피콜: 상조 call 완료 -> 상조해피콜完 / 승인 -> 렌탈(2차완료) / 보류 -> 렌탈(2차보류)
 * 4) 상조계약: 가입 -> 상조(출금완료) / 임시계약 -> 상조(출금전)
 * 5) 렌탈계약: 계약체결(컨택완료) -> 렌탈(1차완료) / 심사의뢰(간편중단) -> 간편중단
 * 6) TALK_LOG: 신용탈락 -> 렌탈불가 (orderStatusInfo가 비어있는 신용탈락 건 대응)
 */
export function mapBsonStatusToAdminStatus(raw?: BsonRawStatus | null): string | null {
  if (!raw) return null;

  const snj = (raw.snjfldsts || "").trim();
  const conf = (raw.confldsts || "").trim();
  const cot = (raw.cotprosts || "").trim();
  const sen = (raw.senusssts || "").trim();
  const ret = (raw.retprosts || "").trim();
  const ispr = (raw.isprstcde || "").trim();
  const isprCompact = ispr.replace(/\s+/g, "").toLowerCase();
  const rentalCombined = `${conf}(${cot})`;

  // 1) 취소 / 반환 (최우선)
  if (
    ret.includes("반환확정") ||
    ret.includes("계약취소") ||
    conf.includes("중도반환") ||
    rentalCombined.includes("중도반환")
  ) {
    return "렌탈취소";
  }

  // 2) 배송상태
  if (sen.includes("설치완료") || sen.includes("배송완료")) {
    return "배송완료";
  }
  if (sen.includes("배송요청")) {
    return "배송요청";
  }

  // 3) 해피콜
  if (isprCompact.includes("상조call완료")) {
    return "상조해피콜完";
  }
  if (ispr.includes("승인")) {
    return "렌탈(2차완료)";
  }
  if (ispr.includes("보류")) {
    return "렌탈(2차보류)";
  }

  // 4) 상조계약상태
  if (snj === "가입") {
    return "상조(출금완료)";
  }
  if (snj === "임시계약") {
    return "상조(출금전)";
  }

  // 5) 렌탈계약상태
  if (conf.includes("계약체결") && cot.includes("컨택완료")) {
    return "렌탈(1차완료)";
  }
  if (conf.includes("심사의뢰") && cot.includes("간편중단")) {
    return "간편중단";
  }

  // 6) TALK_LOG 기반 신용탈락 (orderStatusInfo 없이 알림톡 로그에만 기록되는 경우)
  if (raw.talkLogStatus === "신용탈락") {
    return "렌탈불가";
  }

  return null;
}

function getKstDateString(timestampMs: number = Date.now()): string {
  return new Date(timestampMs + 9 * 60 * 60 * 1000).toISOString().split("T")[0];
}

function getKstDateTimeString(timestampMs: number = Date.now()): string {
  const iso = new Date(timestampMs + 9 * 60 * 60 * 1000).toISOString();
  return `${iso.slice(0, 10)} ${iso.slice(11, 16)}`;
}

export function formatBsonDate(raw?: string | null): string | null {
  if (!raw) return null;
  const trimmed = raw.trim();
  if (!trimmed) return null;
  const isoMatch = trimmed.match(/^(\d{4})-(\d{2})-(\d{2})/);
  if (isoMatch) {
    return `${isoMatch[1]}-${isoMatch[2]}-${isoMatch[3]}`;
  }
  const digits = trimmed.replace(/\D/g, "");
  if (digits.length === 8) {
    return `${digits.slice(0, 4)}-${digits.slice(4, 6)}-${digits.slice(6, 8)}`;
  }
  return null;
}

export function buildBsonSyncMemo(params: {
  prevStatus: string;
  nextStatus: string | null;
  syncDateTime: string;
  deliveryDate: string | null;
  statusChanged: boolean;
  deliveryDateChanged: boolean;
}): string {
  const parts: string[] = [];
  if (params.statusChanged && params.nextStatus) {
    const transition = params.prevStatus
      ? `${params.prevStatus} → ${params.nextStatus}`
      : params.nextStatus;
    parts.push(`BS전산 동기화 반영 (${transition})`);
  } else if (params.deliveryDateChanged && params.deliveryDate) {
    parts.push("BS전산 확인 및 반영 완료");
  } else if (params.nextStatus) {
    parts.push(`BS전산 동기화 확인 (${params.nextStatus})`);
  } else {
    parts.push("BS전산 확인 및 반영 완료");
  }

  if (
    params.deliveryDate &&
    (params.nextStatus === "배송완료" || params.deliveryDateChanged)
  ) {
    parts.push(`배송/설치일: ${params.deliveryDate}`);
  }
  parts.push(`변경일시: ${params.syncDateTime}`);
  return parts.join(" · ");
}

function formatKoreanPhoneHyphen(raw: string): string {
  const digits = normalizeInquiryPhoneDigits(raw);
  if (digits.length === 11) {
    return `${digits.slice(0, 3)}-${digits.slice(3, 7)}-${digits.slice(7)}`;
  }
  if (digits.length === 10) {
    return digits.startsWith("02")
      ? `${digits.slice(0, 2)}-${digits.slice(2, 6)}-${digits.slice(6)}`
      : `${digits.slice(0, 3)}-${digits.slice(3, 6)}-${digits.slice(6)}`;
  }
  return raw.trim();
}

function isValidBirth8(raw: string): boolean {
  const digits = raw.replace(/\D/g, "");
  if (digits.length !== 8) return false;
  const year = Number(digits.slice(0, 4));
  const month = Number(digits.slice(4, 6));
  const day = Number(digits.slice(6, 8));
  const yearNow = new Date(Date.now() + 9 * 60 * 60 * 1000).getUTCFullYear();
  if (year < 1900 || year > yearNow) return false;
  if (month < 1 || month > 12) return false;
  if (day < 1 || day > 31) return false;
  if ([4, 6, 9, 11].includes(month) && day === 31) return false;
  if (month === 2) {
    const isLeap = (year % 4 === 0 && year % 100 !== 0) || year % 400 === 0;
    if (day > 29 || (day === 29 && !isLeap)) return false;
  }
  return true;
}

function resolveAccountCount(categoryOrName: string): string {
  const lower = categoryOrName.toLowerCase();
  if (lower.includes("q4구좌") || lower.includes("4구좌")) return "4";
  if (lower.includes("t3구좌") || lower.includes("3구좌")) return "3";
  if (lower.includes("d2구좌") || lower.includes("2구좌")) return "2";
  return "1";
}

function extractSetCookies(headers: Headers): string[] {
  const anyHeaders = headers as Headers & { getSetCookie?: () => string[] };
  if (typeof anyHeaders.getSetCookie === "function") {
    return anyHeaders.getSetCookie();
  }
  const combined = headers.get("set-cookie");
  if (!combined) return [];
  // Split cookie headers safely without splitting Expires=Thu, ... commas
  return combined.split(/,(?=\s*[A-Za-z0-9_.-]+=)/);
}

function mergeCookies(jar: Map<string, string>, headers: Headers) {
  for (const raw of extractSetCookies(headers)) {
    const firstPart = raw.split(";")[0]?.trim();
    if (!firstPart) continue;
    const eqIdx = firstPart.indexOf("=");
    if (eqIdx <= 0) continue;
    const name = firstPart.slice(0, eqIdx).trim();
    const val = firstPart.slice(eqIdx + 1).trim();
    if (name && val) {
      jar.set(name, val);
    }
  }
}

function serializeCookies(jar: Map<string, string>): string {
  return Array.from(jar.entries())
    .map(([k, v]) => `${k}=${v}`)
    .join("; ");
}

async function createBsonSession(creds: BsonCredentials): Promise<string> {
  const jar = new Map<string, string>();

  // 1) Initial login page GET to acquire JSESSIONID
  const initRes = await fetch(BSON_LOGIN_PAGE_URL, {
    method: "GET",
    headers: {
      "User-Agent": "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36",
      Accept: "text/html,application/xhtml+xml",
    },
    redirect: "manual",
  });
  mergeCookies(jar, initRes.headers);

  // 2) Authenticate via /login-progress (do NOT follow 302 redirect to / which returns 500)
  const formBody = new URLSearchParams({
    mbmId: creds.accountId,
    mbmPw: creds.password,
  }).toString();

  const loginRes = await fetch(BSON_LOGIN_PROGRESS_URL, {
    method: "POST",
    headers: {
      "Content-Type": "application/x-www-form-urlencoded; charset=UTF-8",
      "X-Requested-With": "XMLHttpRequest",
      Origin: BSON_BASE_URL,
      Referer: BSON_LOGIN_PAGE_URL,
      Cookie: serializeCookies(jar),
      "User-Agent": "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36",
    },
    body: formBody,
    redirect: "manual",
  });
  mergeCookies(jar, loginRes.headers);

  const cookieHeader = serializeCookies(jar);
  if (!cookieHeader) {
    throw new Error("BS-ON 로그인 세션을 발급받지 못했습니다.");
  }

  // If server returned JSON error payload instead of 302 redirect, surface it cleanly
  if (loginRes.status >= 200 && loginRes.status < 300) {
    const text = await loginRes.text().catch(() => "");
    try {
      const parsed = JSON.parse(text);
      if (parsed?.responseCode && parsed.responseCode !== "SUCCESS") {
        const msgMap: Record<string, string> = {
          "1": "BS-ON 아이디 또는 비밀번호가 일치하지 않습니다.",
          "2": "BS-ON 승인되지 않은 아이디입니다.",
          "3": "BS-ON 유효하지 않은 등급입니다.",
          "4": "BS-ON 조회 가능한 메뉴가 없습니다.",
        };
        throw new Error(msgMap[String(parsed.responseMessage)] || "BS-ON 로그인에 실패했습니다.");
      }
    } catch (err: any) {
      if (err?.message?.startsWith("BS-ON")) throw err;
    }
  } else if (loginRes.status !== 302 && loginRes.status !== 303) {
    throw new Error(`BS-ON 로그인 요청 실패 (HTTP ${loginRes.status})`);
  }

  return cookieHeader;
}

function summarizeRawStatus(raw?: BsonRawStatus | null): string {
  if (!raw) return "진행중(상세없음)";
  const parts: string[] = [];
  if (raw.snjfldsts) parts.push(`상조:${raw.snjfldsts}`);
  if (raw.confldsts || raw.cotprosts) {
    parts.push(`렌탈:${raw.confldsts || ""}${raw.cotprosts ? `(${raw.cotprosts})` : ""}`);
  }
  if (raw.isprstcde) parts.push(`해피콜:${raw.isprstcde}`);
  if (raw.senusssts) parts.push(`배송:${raw.senusssts}`);
  if (raw.retprosts) parts.push(`반환:${raw.retprosts}`);
  if (raw.talkLogStatus) parts.push(`알림톡:${raw.talkLogStatus}`);
  return parts.length > 0 ? parts.join(" / ") : "진행중(상세없음)";
}

function rawStatusesEqual(a?: BsonRawStatus | null, b?: BsonRawStatus | null): boolean {
  if (!a && !b) return true;
  if (!a || !b) return false;
  return (
    (a.snjfldsts || "") === (b.snjfldsts || "") &&
    (a.confldsts || "") === (b.confldsts || "") &&
    (a.cotprosts || "") === (b.cotprosts || "") &&
    (a.senusssts || "") === (b.senusssts || "") &&
    (a.retprosts || "") === (b.retprosts || "") &&
    (a.isprstcde || "") === (b.isprstcde || "") &&
    (a.sencusfdt || "") === (b.sencusfdt || "") &&
    (a.confldnbr || "") === (b.confldnbr || "") &&
    (a.talkLogStatus || "") === (b.talkLogStatus || "")
  );
}

export const verifyMasterAdminToken = internalQuery({
  args: {
    adminToken: v.optional(v.string()),
  },
  handler: async (ctx, args) => {
    await requireMasterAdmin(ctx, args.adminToken);
    return true;
  },
});

export const getCredentials = internalQuery({
  args: {},
  handler: async (ctx): Promise<BsonCredentials | null> => {
    const settings = await ctx.db.query("settings").first();
    const bsonCfg = settings?.bson;

    const accountId = (process.env.BSON_ID || bsonCfg?.accountId || "").trim();
    const password = (process.env.BSON_PW || bsonCfg?.password || "").trim();

    if (!accountId || !password) {
      return null;
    }

    return {
      accountId,
      password,
      defaultSalesName: (bsonCfg?.defaultSalesName || BSON_DEFAULT_SALES_NAME).trim(),
      defaultSalesTel: (bsonCfg?.defaultSalesTel || BSON_DEFAULT_SALES_TEL).trim(),
      autoSyncEnabled: bsonCfg?.autoSyncEnabled !== false,
    };
  },
});

export const getSyncCandidates = internalQuery({
  args: {},
  handler: async (ctx) => {
    const rows = await ctx.db.query("inquiries").order("desc").take(1000);
    return rows
      .filter((row) => {
        if (row.bsonSyncDisabled) return false;
        if (
          row.source === "lg_care" ||
          row.source === "lg_official_member" ||
          row.source === "lg_only_subscription"
        )
          return false;
        const pName = row.productName || "";
        if (
          pName.includes("LG구독") ||
          pName.includes("구독144") ||
          pName.includes("LG가전구독") ||
          pName.includes("LG가전 구독") ||
          pName.includes("할인코드")
        ) {
          return false;
        }
        return true;
      })
      .map((row) => ({
        _id: row._id,
        name: row.name,
        phone: row.phone,
        status: row.status,
        supplier: row.supplier,
        deliveryDate: row.deliveryDate,
        bsonSubmittedAt: row.bsonSubmittedAt,
        bsonLastMappedStatus: row.bsonLastMappedStatus,
        bsonRawStatuses: row.bsonRawStatuses,
        memoHistory: row.memoHistory || [],
        createdAt: row.createdAt,
      }));
  },
});

export const markSubmitted = internalMutation({
  args: {
    inquiryId: v.id("inquiries"),
    success: v.boolean(),
    message: v.optional(v.string()),
    productCode: v.string(),
    productName: v.string(),
    rentalFee: v.number(),
    rentalTerm: v.number(),
    accountCount: v.string(),
    salesName: v.string(),
    salesTel: v.string(),
    customerName: v.string(),
    customerPhone: v.string(),
    birth8: v.string(),
    zipCode: v.string(),
    address: v.string(),
    detailAddress: v.string(),
    writer: v.optional(v.string()),
  },
  handler: async (ctx, args) => {
    const existing = await ctx.db.get("inquiries", args.inquiryId);
    if (!existing) {
      throw new Error("고객 정보를 찾을 수 없습니다.");
    }

    const now = Date.now();
    if (!args.success) {
      await ctx.db.patch("inquiries", args.inquiryId, {
        bsonSubmitResult: "FAILED",
        bsonSubmitMessage: args.message || "접수 처리 중 오류가 발생했습니다.",
        updatedAt: now,
      });
      return;
    }

    const birth6 = args.birth8.length === 8 ? args.birth8.slice(2) : args.birth8.replace(/\D/g, "");
    const memoEntry = {
      date: getKstDateTimeString(now),
      status: "렌탈진행",
      memo: `[BS전산 접수 완료] ${args.productName} (${args.productCode}) · 알림톡 발송 완료`,
      writer: args.writer || "총괄관리자",
    };

    await ctx.db.patch("inquiries", args.inquiryId, {
      status: "렌탈진행",
      name: args.customerName,
      phone: formatKoreanPhoneHyphen(args.customerPhone),
      birth: birth6,
      zipCode: args.zipCode,
      address: args.address,
      detailAddress: args.detailAddress,
      supplier: existing.supplier || "BSON",
      account: existing.account || `${args.accountCount}구좌`,
      bsonProductCode: args.productCode,
      bsonProductName: args.productName,
      bsonRentalFee: args.rentalFee,
      bsonRentalTerm: args.rentalTerm,
      bsonAccountCount: args.accountCount,
      bsonSalesName: args.salesName,
      bsonSalesTel: args.salesTel,
      bsonSubmittedAt: now,
      bsonSubmitResult: "SUCCESS",
      bsonSubmitMessage: args.message || "등록 및 신청 알림톡 발송 완료",
      memoHistory: [...(existing.memoHistory || []), memoEntry],
      updatedAt: now,
    });
  },
});

export const applySyncUpdates = internalMutation({
  args: {
    updates: v.array(
      v.object({
        inquiryId: v.id("inquiries"),
        nextStatus: v.union(v.string(), v.null()),
        rawStatuses: v.object({
          snjfldsts: v.optional(v.string()),
          confldsts: v.optional(v.string()),
          cotprosts: v.optional(v.string()),
          senusssts: v.optional(v.string()),
          retprosts: v.optional(v.string()),
          isprstcde: v.optional(v.string()),
          sencusfdt: v.optional(v.string()),
          confldnbr: v.optional(v.string()),
          reqdt: v.optional(v.string()),
          talkLogStatus: v.optional(v.string()),
        }),
        productCode: v.optional(v.string()),
        productName: v.optional(v.string()),
      })
    ),
  },
  handler: async (ctx, args) => {
    const now = Date.now();
    const syncDateTime = getKstDateTimeString(now);
    let statusChangedCount = 0;
    let metadataUpdatedCount = 0;

    for (const upd of args.updates) {
      const existing = await ctx.db.get("inquiries", upd.inquiryId);
      if (!existing || existing.bsonSyncDisabled) continue;

      const patch: Record<string, any> = {
        bsonLastSyncedAt: now,
        bsonRawStatuses: upd.rawStatuses,
      };
      if (upd.productCode && !existing.bsonProductCode) {
        patch.bsonProductCode = upd.productCode;
      }
      if (upd.productName && !existing.bsonProductName) {
        patch.bsonProductName = upd.productName;
      }

      const deliveryDateFormatted = formatBsonDate(upd.rawStatuses.sencusfdt);
      const deliveryDateChanged = Boolean(
        deliveryDateFormatted && existing.deliveryDate !== deliveryDateFormatted
      );
      if (deliveryDateChanged && deliveryDateFormatted) {
        patch.deliveryDate = deliveryDateFormatted;
      }

      const prevStatus = (existing.status || "").trim();
      const isTalkLogOnlyReject =
        upd.nextStatus === "렌탈불가" && upd.rawStatuses.talkLogStatus === "신용탈락";
      const shouldKeepExistingCancel = isTalkLogOnlyReject && prevStatus === "취소";
      const shouldChangeStatus = Boolean(
        upd.nextStatus && upd.nextStatus !== prevStatus && !shouldKeepExistingCancel
      );

      if (upd.nextStatus) {
        patch.bsonLastMappedStatus = upd.nextStatus;
      }

      const existingHistory = existing.memoHistory || [];
      const hasExistingHistoryForStatus = Boolean(
        upd.nextStatus && existingHistory.some((h) => h.status === upd.nextStatus)
      );
      const shouldLogSameStatusSync = Boolean(
        !shouldChangeStatus &&
          !shouldKeepExistingCancel &&
          upd.nextStatus &&
          prevStatus === upd.nextStatus &&
          !hasExistingHistoryForStatus
      );

      if (shouldChangeStatus && upd.nextStatus) {
        patch.status = upd.nextStatus;
        patch.updatedAt = now;
        const memoEntry = {
          date: syncDateTime,
          status: upd.nextStatus,
          memo: buildBsonSyncMemo({
            prevStatus,
            nextStatus: upd.nextStatus,
            syncDateTime,
            deliveryDate: deliveryDateFormatted,
            statusChanged: true,
            deliveryDateChanged,
          }),
        };
        patch.memoHistory = [...existingHistory, memoEntry];
        statusChangedCount++;
      } else if (deliveryDateChanged || shouldLogSameStatusSync) {
        const entryStatus = upd.nextStatus || prevStatus || "동기화";
        patch.updatedAt = now;
        const memoEntry = {
          date: syncDateTime,
          status: entryStatus,
          memo: buildBsonSyncMemo({
            prevStatus,
            nextStatus: shouldKeepExistingCancel ? prevStatus : upd.nextStatus,
            syncDateTime,
            deliveryDate: deliveryDateFormatted,
            statusChanged: false,
            deliveryDateChanged,
          }),
        };
        patch.memoHistory = [...existingHistory, memoEntry];
        metadataUpdatedCount++;
      } else {
        metadataUpdatedCount++;
      }

      await ctx.db.patch("inquiries", upd.inquiryId, patch);
    }

    return { statusChangedCount, metadataUpdatedCount };
  },
});

async function fetchBsonProductsWithSession(cookieHeader: string): Promise<BsonProduct[]> {
  const res = await fetch(BSON_PRODUCT_LIST_URL, {
    method: "POST",
    headers: {
      "Content-Type": "application/json; charset=UTF-8",
      "X-Requested-With": "XMLHttpRequest",
      Referer: `${BSON_BASE_URL}/origin/productList`,
      Origin: BSON_BASE_URL,
      Cookie: cookieHeader,
    },
    body: JSON.stringify({ mgtnbrfld: "" }),
  });

  if (!res.ok) {
    throw new Error(`BS-ON 상품목록 조회 실패 (HTTP ${res.status})`);
  }

  const json = await res.json();
  if (json?.responseCode !== "SUCCESS" || !Array.isArray(json?.data)) {
    throw new Error("BS-ON 상품목록 응답 형식이 올바르지 않습니다.");
  }

  const products: BsonProduct[] = [];
  const seenCodes = new Set<string>();

  for (const item of json.data) {
    const code = String(item?.mgtnbrfld || "").trim();
    const fullName = String(item?.gdscdenam || "").trim();
    if (!code || !fullName || seenCodes.has(code)) continue;

    // hwls149는 사용하지 않음 (명시적 제외)
    if (fullName.toLowerCase().includes("hwls149")) continue;

    // hwls299 카테고리 중 허용된 구좌만 포함
    const matchedCategory = ALLOWED_ACCOUNT_CATEGORIES.find((cat) =>
      fullName.toLowerCase().includes(cat.toLowerCase())
    );
    if (!matchedCategory) continue;

    const parts = fullName.split("_");
    const category = parts[0]?.trim() || matchedCategory;
    const displayName = parts.slice(1).join("_").trim() || fullName;
    const monthlyFee = Number(item?.rfdrfdf1t || 0) || 0;
    const termMonths = Number(item?.crefldter || 60) || 60;

    seenCodes.add(code);
    products.push({
      code,
      fullName,
      category,
      displayName,
      accountCount: resolveAccountCount(category),
      monthlyFee,
      termMonths,
      totalFee: monthlyFee * termMonths,
      penaltyRate: String(item?.hclclsrat || "100"),
      saleStatus: String(item?.filstanam || ""),
      imageUrl: `${BSON_PRODUCT_IMAGE_BASE}/${encodeURIComponent(code)}.jpg`,
    });
  }

  products.sort((a, b) => {
    const accDiff = Number(a.accountCount) - Number(b.accountCount);
    if (accDiff !== 0) return accDiff;
    return a.displayName.localeCompare(b.displayName, "ko");
  });

  return products;
}

export const listProducts = action({
  args: {
    adminToken: v.string(),
  },
  handler: async (ctx, args): Promise<{ ok: boolean; products: BsonProduct[]; error?: string }> => {
    await ctx.runQuery(internal.bson.verifyMasterAdminToken, {
      adminToken: args.adminToken,
    });

    const creds = await ctx.runQuery(internal.bson.getCredentials, {});
    if (!creds) {
      return {
        ok: false,
        products: [],
        error: "BS-ON 로그인 계정(BSON_ID, BSON_PW)이 설정되지 않았습니다. 환경변수를 먼저 설정해 주세요.",
      };
    }

    try {
      const cookieHeader = await createBsonSession(creds);
      const products = await fetchBsonProductsWithSession(cookieHeader);
      return { ok: true, products };
    } catch (err: any) {
      return {
        ok: false,
        products: [],
        error: err?.message || "BS-ON 상품목록 조회 중 오류가 발생했습니다.",
      };
    }
  },
});

export const submitApplication = action({
  args: {
    adminToken: v.string(),
    inquiryId: v.id("inquiries"),
    mgtnbrfld: v.string(),
    gdscdenam: v.string(),
    rfdrfdf1t: v.number(),
    crefldter: v.number(),
    hclclsrat: v.string(),
    accountCount: v.string(),
    mbName: v.string(),
    mbTel: v.string(),
    custmrnam: v.string(),
    telfldnbr: v.string(),
    birfldtxt: v.string(),
    sitzipnbr: v.string(),
    sitzipadr: v.string(),
    sitdtladr: v.string(),
    writer: v.optional(v.string()),
  },
  handler: async (
    ctx,
    args
  ): Promise<{ ok: boolean; message: string; resultCode?: string }> => {
    await ctx.runQuery(internal.bson.verifyMasterAdminToken, {
      adminToken: args.adminToken,
    });

    // hwls149 안전 차단
    if (args.gdscdenam.toLowerCase().includes("hwls149")) {
      return { ok: false, message: "hwls149 구좌 상품은 접수할 수 없습니다." };
    }

    const custmrnam = args.custmrnam.replace(/\s+/g, "").trim();
    const telfldnbr = formatKoreanPhoneHyphen(args.telfldnbr);
    const birfldtxt = args.birfldtxt.replace(/\D/g, "");
    const sitzipnbr = args.sitzipnbr.trim();
    const sitzipadr = args.sitzipadr.trim();
    const sitdtladr = args.sitdtladr.trim();
    const mbName = args.mbName.trim() || BSON_DEFAULT_SALES_NAME;
    const mbTel = formatKoreanPhoneHyphen(args.mbTel.trim() || BSON_DEFAULT_SALES_TEL);

    if (!custmrnam) return { ok: false, message: "가입자명을 입력해 주세요." };
    if (normalizeInquiryPhoneDigits(telfldnbr).length < 10) {
      return { ok: false, message: "고객 휴대폰번호를 정확히 입력해 주세요." };
    }
    if (!isValidBirth8(birfldtxt)) {
      return {
        ok: false,
        message: "생년월일은 유효한 8자리(YYYYMMDD, 예: 19850315)로 입력해 주세요.",
      };
    }
    if (!sitzipnbr) return { ok: false, message: "우편번호를 입력(주소 검색)해 주세요." };
    if (!sitzipadr || !sitdtladr) {
      return { ok: false, message: "기본주소와 상세주소를 모두 입력해 주세요." };
    }

    const creds = await ctx.runQuery(internal.bson.getCredentials, {});
    if (!creds) {
      return {
        ok: false,
        message: "BS-ON 로그인 계정(BSON_ID, BSON_PW)이 설정되지 않았습니다.",
      };
    }

    try {
      const cookieHeader = await createBsonSession(creds);
      const payload = {
        mbName,
        mbTel,
        mgtnbrfld: args.mgtnbrfld,
        gdscdenam: args.gdscdenam,
        custmrnam,
        telfldnbr,
        birfldtxt,
        sitzipnbr,
        sitzipadr,
        sitdtladr,
        rfdrfdf1t: String(args.rfdrfdf1t),
        crefldter: String(args.crefldter),
        hclclsrat: String(args.hclclsrat || "100"),
        accountCount: String(args.accountCount || resolveAccountCount(args.gdscdenam)),
      };

      const res = await fetch(BSON_RENT_INSERT_URL, {
        method: "POST",
        headers: {
          "Content-Type": "application/json; charset=UTF-8",
          "X-Requested-With": "XMLHttpRequest",
          Referer: `${BSON_BASE_URL}/origin/productReq?mgtnbrfld=${encodeURIComponent(args.mgtnbrfld)}`,
          Origin: BSON_BASE_URL,
          Cookie: cookieHeader,
        },
        body: JSON.stringify(payload),
      });

      if (!res.ok) {
        const msg = `BS-ON 접수 요청 실패 (HTTP ${res.status})`;
        await ctx.runMutation(internal.bson.markSubmitted, {
          inquiryId: args.inquiryId,
          success: false,
          message: msg,
          productCode: args.mgtnbrfld,
          productName: args.gdscdenam,
          rentalFee: args.rfdrfdf1t,
          rentalTerm: args.crefldter,
          accountCount: payload.accountCount,
          salesName: mbName,
          salesTel: mbTel,
          customerName: custmrnam,
          customerPhone: telfldnbr,
          birth8: birfldtxt,
          zipCode: sitzipnbr,
          address: sitzipadr,
          detailAddress: sitdtladr,
          writer: args.writer,
        });
        return { ok: false, message: msg };
      }

      const json = await res.json();
      const resultCode = String(json?.data?.resultCode || json?.responseCode || "");

      if (resultCode === "SUCCESS") {
        await ctx.runMutation(internal.bson.markSubmitted, {
          inquiryId: args.inquiryId,
          success: true,
          message: "BS-ON 등록 및 신청 알림톡 발송 완료",
          productCode: args.mgtnbrfld,
          productName: args.gdscdenam,
          rentalFee: args.rfdrfdf1t,
          rentalTerm: args.crefldter,
          accountCount: payload.accountCount,
          salesName: mbName,
          salesTel: mbTel,
          customerName: custmrnam,
          customerPhone: telfldnbr,
          birth8: birfldtxt,
          zipCode: sitzipnbr,
          address: sitzipadr,
          detailAddress: sitdtladr,
          writer: args.writer,
        });
        return {
          ok: true,
          resultCode,
          message: "BS전산 접수 및 신청 알림톡 발송이 완료되었으며 상태가 [렌탈진행]으로 변경되었습니다.",
        };
      }

      const errMsg =
        json?.data?.resultMessage ||
        json?.responseMessage ||
        "BS-ON 접수 처리에 실패했습니다.";
      await ctx.runMutation(internal.bson.markSubmitted, {
        inquiryId: args.inquiryId,
        success: false,
        message: errMsg,
        productCode: args.mgtnbrfld,
        productName: args.gdscdenam,
        rentalFee: args.rfdrfdf1t,
        rentalTerm: args.crefldter,
        accountCount: payload.accountCount,
        salesName: mbName,
        salesTel: mbTel,
        customerName: custmrnam,
        customerPhone: telfldnbr,
        birth8: birfldtxt,
        zipCode: sitzipnbr,
        address: sitzipadr,
        detailAddress: sitdtladr,
        writer: args.writer,
      });
      return { ok: false, resultCode, message: errMsg };
    } catch (err: any) {
      const msg = err?.message || "BS-ON 접수 중 오류가 발생했습니다.";
      await ctx.runMutation(internal.bson.markSubmitted, {
        inquiryId: args.inquiryId,
        success: false,
        message: msg,
        productCode: args.mgtnbrfld,
        productName: args.gdscdenam,
        rentalFee: args.rfdrfdf1t,
        rentalTerm: args.crefldter,
        accountCount: String(args.accountCount || "1"),
        salesName: mbName,
        salesTel: mbTel,
        customerName: custmrnam,
        customerPhone: telfldnbr,
        birth8: birfldtxt,
        zipCode: sitzipnbr,
        address: sitzipadr,
        detailAddress: sitdtladr,
        writer: args.writer,
      });
      return { ok: false, message: msg };
    }
  },
});

async function runSyncCore(ctx: any): Promise<{
  ok: boolean;
  totalFetched: number;
  matchedCount: number;
  statusChangedCount: number;
  metadataUpdatedCount: number;
  error?: string;
}> {
  const creds = await ctx.runQuery(internal.bson.getCredentials, {});
  if (!creds) {
    return {
      ok: false,
      totalFetched: 0,
      matchedCount: 0,
      statusChangedCount: 0,
      metadataUpdatedCount: 0,
      error: "BS-ON 로그인 계정(BSON_ID, BSON_PW)이 설정되지 않았습니다.",
    };
  }
  if (!creds.autoSyncEnabled) {
    return {
      ok: true,
      totalFetched: 0,
      matchedCount: 0,
      statusChangedCount: 0,
      metadataUpdatedCount: 0,
    };
  }

  try {
    const cookieHeader = await createBsonSession(creds);
    const pageSize = 100;
    const maxPages = 10;
    const allRows: any[] = [];

    for (let page = 1; page <= maxPages; page++) {
      const startPage = page === 1 ? 1 : (page - 1) * pageSize + 1;
      const endPage = page * pageSize;
      const res = await fetch(BSON_LOG_LIST_URL, {
        method: "POST",
        headers: {
          "Content-Type": "application/json; charset=UTF-8",
          "X-Requested-With": "XMLHttpRequest",
          Referer: `${BSON_BASE_URL}/origin/logList`,
          Origin: BSON_BASE_URL,
          Cookie: cookieHeader,
        },
        body: JSON.stringify({
          name: "",
          startDate: "",
          endDate: "",
          startPage,
          endPage,
          pageSize,
          offset: (page - 1) * pageSize,
        }),
      });

      if (!res.ok) {
        throw new Error(`BS-ON 실적조회 실패 (HTTP ${res.status})`);
      }

      const json = await res.json();
      if (json?.responseCode !== "SUCCESS" || !Array.isArray(json?.data) || json.data.length === 0) {
        break;
      }

      allRows.push(...json.data);
      const totalCount = Number(json.data[0]?.totalCount || 0);
      if (allRows.length >= totalCount || json.data.length < pageSize) {
        break;
      }
    }

    // Build latest record map keyed by normalized name + phone digits
    const latestByKey = new Map<string, any>();
    for (const row of allRows) {
      const baseName = normalizeBaseName(String(row?.CUSTMRNAM || ""));
      const phoneDigits = normalizeInquiryPhoneDigits(String(row?.TELFLDNBR || ""));
      if (!baseName || phoneDigits.length < 10) continue;

      const key = `${baseName}|${phoneDigits}`;
      const existing = latestByKey.get(key);
      if (!existing) {
        latestByKey.set(key, row);
        continue;
      }

      const rowSeq = Number(row?.RENTAL_SEQ || 0);
      const exSeq = Number(existing?.RENTAL_SEQ || 0);
      const rowReq = String(row?.REQDT || "");
      const exReq = String(existing?.REQDT || "");
      if (rowReq > exReq || (rowReq === exReq && rowSeq > exSeq)) {
        latestByKey.set(key, row);
      }
    }

    const candidates: any[] = await ctx.runQuery(internal.bson.getSyncCandidates, {});
    const updates: Array<{
      inquiryId: Id<"inquiries">;
      nextStatus: string | null;
      rawStatuses: BsonRawStatus;
      productCode?: string;
      productName?: string;
    }> = [];

    for (const cand of candidates) {
      const baseName = normalizeBaseName(cand.name);
      const phoneDigits = normalizeInquiryPhoneDigits(cand.phone);
      if (!baseName || phoneDigits.length < 10) continue;

      const record = latestByKey.get(`${baseName}|${phoneDigits}`);
      if (!record) continue;

      const orderInfo = record.orderStatusInfo;
      const talkLog = record?.TALK_LOG ? String(record.TALK_LOG).trim() : "";
      const talkLogStatus = talkLog.includes("신용탈락") ? "신용탈락" : undefined;
      const rawStatuses: BsonRawStatus = {
        snjfldsts: orderInfo?.snjfldsts ? String(orderInfo.snjfldsts).trim() : undefined,
        confldsts: orderInfo?.confldsts ? String(orderInfo.confldsts).trim() : undefined,
        cotprosts: orderInfo?.cotprosts ? String(orderInfo.cotprosts).trim() : undefined,
        senusssts: orderInfo?.senusssts ? String(orderInfo.senusssts).trim() : undefined,
        retprosts: orderInfo?.retprosts ? String(orderInfo.retprosts).trim() : undefined,
        isprstcde: orderInfo?.isprstcde ? String(orderInfo.isprstcde).trim() : undefined,
        sencusfdt: orderInfo?.sencusfdt ? String(orderInfo.sencusfdt).trim() : undefined,
        confldnbr: orderInfo?.confldnbr
          ? String(orderInfo.confldnbr).trim()
          : record?.CONFLDNBR
            ? String(record.CONFLDNBR).trim()
            : undefined,
        reqdt: record?.REQDT ? String(record.REQDT).trim() : undefined,
        talkLogStatus,
      };

      const mappedStatus = mapBsonStatusToAdminStatus(rawStatuses);
      const rawChanged = !rawStatusesEqual(cand.bsonRawStatuses, rawStatuses);
      const isTalkLogOnlyReject =
        mappedStatus === "렌탈불가" && rawStatuses.talkLogStatus === "신용탈락";
      const keepExistingCancel = isTalkLogOnlyReject && (cand.status || "").trim() === "취소";
      const statusChanged = Boolean(
        mappedStatus && mappedStatus !== (cand.status || "").trim() && !keepExistingCancel
      );
      const prevMappedStatus = cand.bsonLastMappedStatus ?? null;
      const deliveryDateFormatted = formatBsonDate(rawStatuses.sencusfdt);
      const needsDeliveryDateSync = Boolean(
        deliveryDateFormatted && cand.deliveryDate !== deliveryDateFormatted
      );

      if (
        !rawChanged &&
        !statusChanged &&
        prevMappedStatus === mappedStatus &&
        !needsDeliveryDateSync
      ) {
        continue;
      }

      updates.push({
        inquiryId: cand._id,
        nextStatus: mappedStatus,
        rawStatuses,
        productCode: record?.PRODUCT_CD ? String(record.PRODUCT_CD).trim() : undefined,
        productName: record?.PRODUCT_NM ? String(record.PRODUCT_NM).trim() : undefined,
      });
    }

    if (updates.length === 0) {
      return {
        ok: true,
        totalFetched: allRows.length,
        matchedCount: 0,
        statusChangedCount: 0,
        metadataUpdatedCount: 0,
      };
    }

    const res = await ctx.runMutation(internal.bson.applySyncUpdates, { updates });
    return {
      ok: true,
      totalFetched: allRows.length,
      matchedCount: updates.length,
      statusChangedCount: res.statusChangedCount,
      metadataUpdatedCount: res.metadataUpdatedCount,
    };
  } catch (err: any) {
    return {
      ok: false,
      totalFetched: 0,
      matchedCount: 0,
      statusChangedCount: 0,
      metadataUpdatedCount: 0,
      error: err?.message || "BS-ON 실적 동기화 중 오류가 발생했습니다.",
    };
  }
}

export const syncStatuses = action({
  args: {
    adminToken: v.string(),
  },
  handler: async (ctx, args) => {
    await ctx.runQuery(internal.bson.verifyMasterAdminToken, {
      adminToken: args.adminToken,
    });
    return await runSyncCore(ctx);
  },
});

export const internalSyncStatuses = internalAction({
  args: {},
  handler: async (ctx) => {
    const result = await runSyncCore(ctx);
    if (!result.ok && result.error && !result.error.includes("설정되지 않았습니다")) {
      console.error("[BS-ON Sync Error]", result.error);
    }
    return result;
  },
});
