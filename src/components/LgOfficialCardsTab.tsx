import React, { useState, useRef } from "react";
import {
  CreditCard,
  Plus,
  Edit,
  RefreshCw,
  Upload,
  Trash2,
  ExternalLink,
  History,
  CheckCircle2,
  AlertTriangle,
  X,
  RotateCcw,
  ShieldCheck,
} from "lucide-react";
import { useMutation } from "convex/react";
import { api } from "../../convex/_generated/api";
import { Id } from "../../convex/_generated/dataModel";
import {
  formatKrw,
  formatDigitsWithCommas,
  formatFeeTextWithCommas,
  parseDigitsNumber,
  parseSpendConditions,
  getOfficialCardImageUrl,
} from "../utils/lgOfficialPricing";

interface LgOfficialCardsTabProps {
  adminToken: string;
  cards: any[];
  onRefreshSync: () => Promise<void>;
  isSyncing: boolean;
}

const STATUS_BADGE: Record<string, string> = {
  유효: "green",
  예정: "teal",
  만료: "gray",
  "확인 필요": "orange",
};

interface TierDraft {
  minSpend: number;
  baseDiscount: number;
  promoDiscount: number;
  totalDiscount: number;
  startMonth?: number;
  endMonth?: number;
  afterStartMonth?: number;
  afterEndMonth?: number;
  afterDiscount?: number;
  note?: string;
}

interface CardDraft {
  id?: Id<"lg_official_cards">;
  cardKey: string;
  cardCompany: string;
  cardName: string;
  brandNote: string;
  issuanceType: string;
  validityYears: number;
  effectiveMonth: string;
  status: string;
  annualFeeText: string;
  autoPayRequired: boolean;
  applyLimitText: string;
  officialUrl: string;
  arsNumber: string;
  imageUrl: string;
  imageAlt: string;
  spendIncludedText: string;
  spendExcludedText: string;
  promoCondition: string;
  promoPeriod: string;
  channelEligible: boolean;
  isRepresentativeEligible: boolean;
  isVisible: boolean;
  changeSummary: string;
  tiers: TierDraft[];
}

const emptyDraft = (): CardDraft => {
  const now = new Date(Date.now() + 9 * 60 * 60 * 1000);
  return {
    cardKey: "",
    cardCompany: "",
    cardName: "",
    brandNote: "",
    issuanceType: "간편",
    validityYears: 7,
    effectiveMonth: now.toISOString().slice(0, 7),
    status: "유효",
    annualFeeText: "",
    autoPayRequired: true,
    applyLimitText: "",
    officialUrl: "https://www.lge.co.kr/care-solutions/rentalService-benefits",
    arsNumber: "",
    imageUrl: "",
    imageAlt: "",
    spendIncludedText: "일반 국내/해외 일시불 및 할부 가맹점",
    spendExcludedText: "아파트 관리비, LG 구독료, 무이자할부, 세금/공과금",
    promoCondition: "",
    promoPeriod: "",
    channelEligible: true,
    isRepresentativeEligible: false,
    isVisible: true,
    changeSummary: "",
    tiers: [{ minSpend: 300000, baseDiscount: 15000, promoDiscount: 0, totalDiscount: 15000, startMonth: 1, endMonth: 84 }],
  };
};

export default function LgOfficialCardsTab({
  adminToken,
  cards,
  onRefreshSync,
  isSyncing,
}: LgOfficialCardsTabProps) {
  const upsertCard = useMutation(api.lgOfficialCatalog.upsertCard);
  const restoreCardVersion = useMutation(api.lgOfficialCatalog.restoreCardVersion);
  const generateUploadUrl = useMutation(api.lgOfficialCatalog.generateCardImageUploadUrl);
  const attachCardImage = useMutation(api.lgOfficialCatalog.attachCardImage);
  const removeCardImage = useMutation(api.lgOfficialCatalog.removeCardImage);

  const [tabFilterYears, setTabFilterYears] = useState<"all" | 7 | 5>("all");
  const [editing, setEditing] = useState<CardDraft | null>(null);
  const [historyCard, setHistoryCard] = useState<any | null>(null);
  const [saving, setSaving] = useState(false);
  const [uploadingCardId, setUploadingCardId] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const [rawConditionInput, setRawConditionInput] = useState("");
  const fileInputRef = useRef<HTMLInputElement>(null);
  const pendingUploadCardRef = useRef<Id<"lg_official_cards"> | null>(null);

  const filteredCards = cards.filter((c) =>
    tabFilterYears === "all" ? true : c.validityYears === tabFilterYears
  );

  const validCount = cards.filter((c) => c.status === "유효").length;
  const needCheckCount = cards.filter((c) => c.status === "확인 필요" || c.status === "만료").length;

  const openEdit = (card?: any) => {
    if (!card) {
      setEditing(emptyDraft());
      setRawConditionInput("");
      return;
    }
    setEditing({
      id: card._id,
      cardKey: card.cardKey,
      cardCompany: card.cardCompany,
      cardName: card.cardName,
      brandNote: card.brandNote || "",
      issuanceType: card.issuanceType || "간편",
      validityYears: card.validityYears || 7,
      effectiveMonth: card.effectiveMonth || "2026-12",
      status: card.status || "확인 필요",
      annualFeeText: card.annualFeeText ? formatFeeTextWithCommas(card.annualFeeText) : "",
      autoPayRequired: Boolean(card.autoPayRequired),
      applyLimitText: card.applyLimitText || "",
      officialUrl: card.officialUrl || "https://www.lge.co.kr/care-solutions/rentalService-benefits",
      arsNumber: card.arsNumber || "",
      imageUrl: card.imageUrl || "",
      imageAlt: card.imageAlt || "",
      spendIncludedText: (card.spendIncluded || []).join(", "),
      spendExcludedText: (card.spendExcluded || []).join(", "),
      promoCondition: card.promoCondition || "",
      promoPeriod: card.promoPeriod || "",
      channelEligible: Boolean(card.channelEligible),
      isRepresentativeEligible: Boolean(card.isRepresentativeEligible),
      isVisible: Boolean(card.isVisible),
      changeSummary: "",
      tiers: (card.tiers || []).map((t: any) => ({ ...t })),
    });
    setRawConditionInput("");
  };

  const handleSave = async () => {
    if (!editing) return;
    if (!editing.cardKey.trim() || !editing.cardCompany.trim() || !editing.cardName.trim()) {
      alert("카드 고유 키, 카드사, 카드명은 필수입니다.");
      return;
    }
    setSaving(true);
    try {
      const spendIncluded = editing.spendIncludedText.split(",").map((s) => s.trim()).filter(Boolean);
      const spendExcluded = editing.spendExcludedText.split(",").map((s) => s.trim()).filter(Boolean);
      await upsertCard({
        adminToken,
        id: editing.id,
        cardKey: editing.cardKey,
        cardCompany: editing.cardCompany,
        cardName: editing.cardName,
        brandNote: editing.brandNote || undefined,
        issuanceType: editing.issuanceType,
        validityYears: Number(editing.validityYears),
        effectiveMonth: editing.effectiveMonth,
        status: editing.status,
        annualFeeText: formatFeeTextWithCommas(editing.annualFeeText),
        autoPayRequired: editing.autoPayRequired,
        applyLimitText: editing.applyLimitText || undefined,
        officialUrl: editing.officialUrl,
        arsNumber: editing.arsNumber || undefined,
        imageUrl: editing.imageUrl || undefined,
        imageAlt: editing.imageAlt || undefined,
        spendIncluded,
        spendExcluded,
        promoCondition: editing.promoCondition || undefined,
        promoPeriod: editing.promoPeriod || undefined,
        channelEligible: editing.channelEligible,
        tiers: editing.tiers.map((t) => ({
          minSpend: Number(t.minSpend) || 0,
          baseDiscount: Number(t.baseDiscount) || 0,
          promoDiscount: Number(t.promoDiscount) || 0,
          totalDiscount: Number(t.totalDiscount) || (Number(t.baseDiscount) || 0) + (Number(t.promoDiscount) || 0),
          startMonth: t.startMonth ? Number(t.startMonth) : undefined,
          endMonth: t.endMonth ? Number(t.endMonth) : undefined,
          afterStartMonth: t.afterStartMonth ? Number(t.afterStartMonth) : undefined,
          afterEndMonth: t.afterEndMonth ? Number(t.afterEndMonth) : undefined,
          afterDiscount: t.afterDiscount ? Number(t.afterDiscount) : undefined,
          note: t.note || undefined,
        })),
        isRepresentativeEligible: editing.isRepresentativeEligible,
        isVisible: editing.isVisible,
        changeSummary: editing.changeSummary || undefined,
      });
      setNotice("제휴카드 정책이 저장되었습니다. 기존 카드 이미지는 보존됩니다.");
      setEditing(null);
    } catch (err: any) {
      alert(err?.message || "카드 정책 저장 중 오류가 발생했습니다.");
    } finally {
      setSaving(false);
    }
  };

  const triggerImageUpload = (cardId: Id<"lg_official_cards">) => {
    pendingUploadCardRef.current = cardId;
    fileInputRef.current?.click();
  };

  const handleFileChange = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    const cardId = pendingUploadCardRef.current;
    e.target.value = "";
    if (!file || !cardId) return;
    if (!file.type.startsWith("image/")) {
      alert("이미지 파일(PNG/JPG/WEBP)만 업로드할 수 있습니다.");
      return;
    }
    if (file.size > 5 * 1024 * 1024) {
      alert("5MB 이하 이미지 파일만 업로드 가능합니다.");
      return;
    }
    setUploadingCardId(String(cardId));
    try {
      const postUrl = await generateUploadUrl({ adminToken });
      const res = await fetch(postUrl, {
        method: "POST",
        headers: { "Content-Type": file.type },
        body: file,
      });
      if (!res.ok) throw new Error("이미지 업로드 실패");
      const { storageId } = await res.json();
      await attachCardImage({
        adminToken,
        cardId,
        storageId,
        imageAlt: file.name,
      });
      setNotice("카드 이미지가 저장되었습니다. 정책 버전이 변경되어도 유지됩니다.");
    } catch (err: any) {
      alert(err?.message || "카드 이미지 업로드 실패");
    } finally {
      setUploadingCardId(null);
      pendingUploadCardRef.current = null;
    }
  };

  const handleApplyRawParse = () => {
    if (!editing || !rawConditionInput.trim()) return;
    const parsed = parseSpendConditions(rawConditionInput);
    setEditing({
      ...editing,
      spendIncludedText: parsed.included.join(", "),
      spendExcludedText: parsed.excluded.join(", "),
    });
  };

  return (
    <div className="space-y-4">
      <input
        ref={fileInputRef}
        type="file"
        accept="image/png,image/jpeg,image/webp"
        className="hidden"
        onChange={handleFileChange}
      />

      {notice && (
        <div className="flex items-center justify-between px-4 py-2.5 rounded-[10px] bg-[#eef5f0] border border-[#cde0d3] text-[12.5px] text-[#264b3c]">
          <span className="flex items-center gap-2 font-medium">
            <CheckCircle2 className="w-4 h-4 text-[#295e52]" />
            {notice}
          </span>
          <button onClick={() => setNotice(null)} className="text-[#5d7369] hover:text-[#1f3b31]">
            <X className="w-4 h-4" />
          </button>
        </div>
      )}

      {/* Top Policy Bar */}
      <div className="adm-panel p-4 flex flex-wrap items-center justify-between gap-3">
        <div className="flex flex-wrap items-center gap-3">
          <div className="flex items-center gap-1.5 bg-[#f4f6f2] p-1 rounded-[9px]">
            {(["all", 7, 5] as const).map((yr) => (
              <button
                key={String(yr)}
                type="button"
                onClick={() => setTabFilterYears(yr)}
                className={`px-3 py-1.5 rounded-[7px] text-[12px] font-bold transition-colors cursor-pointer ${
                  tabFilterYears === yr
                    ? "bg-[#295e52] text-white"
                    : "text-[#45554e] hover:bg-white"
                }`}
              >
                {yr === "all" ? `전체 (${cards.length})` : `카드 유효기간 ${yr}년`}
              </button>
            ))}
          </div>
          <span className="text-[12px] text-[#5d6c64]">
            유효 <strong className="text-[#295e52]">{validCount}</strong> · 확인 필요/만료{" "}
            <strong className="text-[#b8621c]">{needCheckCount}</strong> · 자동 갱신: 매월 2일 02:00 (KST)
          </span>
        </div>

        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={onRefreshSync}
            disabled={isSyncing}
            className="adm-btn small"
          >
            <RefreshCw className={`w-3.5 h-3.5 ${isSyncing ? "animate-spin" : ""}`} />
            지금 공홈 카드 동기화
          </button>
          <button type="button" onClick={() => openEdit()} className="adm-btn primary small">
            <Plus className="w-3.5 h-3.5" />
            제휴카드 등록
          </button>
        </div>
      </div>

      {/* Warning Notice about Strikethrough / Expiry */}
      <div className="px-4 py-2.5 rounded-[10px] bg-[#fdf7eb] border border-[#eeddb7] text-[12px] text-[#7a5b1f] flex items-center gap-2">
        <AlertTriangle className="w-4 h-4 shrink-0" />
        <span>
          <strong>정책 보호 안내:</strong> 카드 유효기간(7년·5년)은 가전 약정(6년·5년)과 별개입니다. 취소선(예: 아파트 관리비, LG 구독료) 항목은 실적 제외로 분리 저장하며, 만료 월이 지난 행사 할인은 재사용하지 않습니다.
        </span>
      </div>

      {/* Cards Table */}
      <div className="adm-panel overflow-hidden">
        <div className="overflow-x-auto">
          <table className="w-full text-[12.5px]">
            <thead className="bg-[#f7f8f5] border-b border-[#e6eae3] text-[#45554e]">
              <tr>
                <th className="py-3 px-4 text-left font-bold">카드 이미지 / 카드명</th>
                <th className="py-3 px-3 text-center font-bold">상태 · 적용월</th>
                <th className="py-3 px-3 text-center font-bold">발급 / 유효</th>
                <th className="py-3 px-3 text-left font-bold">전월 실적 구간 · 월 최대 할인</th>
                <th className="py-3 px-3 text-left font-bold">실적 제외 · 조건</th>
                <th className="py-3 px-3 text-center font-bold">연회비</th>
                <th className="py-3 px-3 text-center font-bold">관리</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[#edf0e8]">
              {filteredCards.length === 0 ? (
                <tr>
                  <td colSpan={7} className="py-14 text-center text-[#86918a]">
                    등록된 제휴카드 정책이 없습니다. 상단의 &lsquo;제휴카드 등록&rsquo; 또는 &lsquo;검수용 시안 샘플 불러오기&rsquo;를 이용해 주세요.
                  </td>
                </tr>
              ) : (
                filteredCards.map((card) => (
                  <tr key={card._id} className="hover:bg-[#fafbf9]">
                    <td className="py-3 px-4">
                      <div className="flex items-center gap-3">
                        <div className="w-[72px] h-[46px] rounded-[7px] bg-[#f1f3ef] border border-[#e3e7df] flex items-center justify-center overflow-hidden shrink-0 relative group">
                          {getOfficialCardImageUrl(card) ? (
                            <img
                              src={getOfficialCardImageUrl(card)}
                              alt={card.imageAlt || card.cardName}
                              className="w-full h-full object-contain p-0.5"
                            />
                          ) : (
                            <CreditCard className="w-5 h-5 text-[#98a69e]" />
                          )}
                        </div>
                        <div className="min-w-0">
                          <div className="flex items-center gap-1.5 flex-wrap">
                            <span className="font-bold text-[#263d36]">
                              {card.cardCompany} {card.cardName}
                            </span>
                            {card.brandNote && (
                              <span className="px-1.5 py-0.5 rounded bg-[#edf2ef] text-[10px] font-bold text-[#295e52]">
                                {card.brandNote}
                              </span>
                            )}
                            {card.isRepresentativeEligible && (
                              <span className="px-1.5 py-0.5 rounded bg-[#fff2e6] text-[10px] font-bold text-[#b85a14]">
                                대표 후보
                              </span>
                            )}
                          </div>
                          <div className="text-[11px] text-[#86918a] mt-0.5 flex items-center gap-2">
                            <span className="font-mono">{card.cardKey}</span>
                            <span>v{card.version}</span>
                            {!card.isVisible && <span className="text-[#c0392b] font-semibold">비노출</span>}
                          </div>
                          <div className="flex items-center gap-2 mt-1">
                            <button
                              type="button"
                              onClick={() => triggerImageUpload(card._id)}
                              disabled={uploadingCardId === String(card._id)}
                              className="text-[10.5px] font-semibold text-[#295e52] hover:underline flex items-center gap-0.5 cursor-pointer"
                            >
                              <Upload className="w-3 h-3" />
                              {uploadingCardId === String(card._id)
                                ? "업로드중..."
                                : card.resolvedImageUrl
                                  ? "이미지 교체"
                                  : "이미지 등록"}
                            </button>
                            {card.resolvedImageUrl && (
                              <button
                                type="button"
                                onClick={async () => {
                                  if (!confirm("카드 이미지를 삭제하시겠습니까?")) return;
                                  await removeCardImage({ adminToken, cardId: card._id });
                                }}
                                className="text-[10.5px] text-[#a94442] hover:underline cursor-pointer"
                              >
                                삭제
                              </button>
                            )}
                          </div>
                        </div>
                      </div>
                    </td>
                    <td className="py-3 px-3 text-center">
                      <span className={`adm-pill ${STATUS_BADGE[card.status] || "gray"}`}>
                        {card.status}
                      </span>
                      <div className="text-[11px] text-[#6a7870] mt-1 font-mono">{card.effectiveMonth}</div>
                    </td>
                    <td className="py-3 px-3 text-center whitespace-nowrap">
                      <div className="font-semibold text-[#263d36]">{card.issuanceType}발급</div>
                      <div className="text-[11px] text-[#6a7870]">{card.validityYears}년 탭</div>
                    </td>
                    <td className="py-3 px-3">
                      <div className="space-y-1">
                        {(card.tiers || []).map((t: any, idx: number) => (
                          <div key={idx} className="text-[11.5px] text-[#263d36] flex items-center gap-1.5 flex-wrap">
                            <span className="font-semibold">{(t.minSpend / 10000).toLocaleString("ko-KR")}만원↑</span>
                            <span className="text-[#c0392b] font-bold">{formatKrw(t.totalDiscount)}</span>
                            {t.promoDiscount > 0 && (
                              <span className="text-[10px] text-[#6a7870]">
                                (기본 {t.baseDiscount.toLocaleString("ko-KR")} + 행사 {t.promoDiscount.toLocaleString("ko-KR")})
                              </span>
                            )}
                            {t.afterStartMonth && t.afterDiscount ? (
                              <span className="text-[10px] text-[#8a6022] bg-[#faf0df] px-1 rounded">
                                {t.afterStartMonth}회~ {t.afterDiscount.toLocaleString("ko-KR")}원
                              </span>
                            ) : null}
                          </div>
                        ))}
                      </div>
                    </td>
                    <td className="py-3 px-3 max-w-[230px]">
                      {card.spendExcluded?.length > 0 && (
                        <div className="text-[11px] text-[#9b3d35] line-through decoration-[#c97a73]">
                          제외: {card.spendExcluded.join(", ")}
                        </div>
                      )}
                      {card.promoCondition && (
                        <div className="text-[11px] text-[#55645c] mt-0.5">{card.promoCondition}</div>
                      )}
                      <div className="flex items-center gap-1 mt-1 text-[10.5px]">
                        {card.channelEligible ? (
                          <span className="text-[#295e52] font-semibold flex items-center gap-0.5">
                            <ShieldCheck className="w-3 h-3" /> 효원 채널 가능
                          </span>
                        ) : (
                          <span className="text-[#b8621c] font-semibold">효원 자격 확인 대기</span>
                        )}
                      </div>
                    </td>
                    <td className="py-3 px-3 text-center text-[11.5px] text-[#45554e] whitespace-nowrap tabular-nums">
                      {card.annualFeeText ? formatFeeTextWithCommas(card.annualFeeText) : "-"}
                    </td>
                    <td className="py-3 px-3 text-center whitespace-nowrap">
                      <div className="flex items-center justify-center gap-1">
                        <a
                          href={card.officialUrl}
                          target="_blank"
                          rel="noopener noreferrer"
                          className="p-1.5 rounded-[7px] hover:bg-[#eef2ee] text-[#45554e]"
                          title="LG 공식 카드 안내 (새 창)"
                        >
                          <ExternalLink className="w-3.5 h-3.5" />
                        </a>
                        <button
                          type="button"
                          onClick={() => setHistoryCard(card)}
                          className="p-1.5 rounded-[7px] hover:bg-[#eef2ee] text-[#45554e] cursor-pointer"
                          title="버전 이력 / 복원"
                        >
                          <History className="w-3.5 h-3.5" />
                        </button>
                        <button
                          type="button"
                          onClick={() => openEdit(card)}
                          className="p-1.5 rounded-[7px] hover:bg-[#eef2ee] text-[#295e52] cursor-pointer"
                          title="정책 편집"
                        >
                          <Edit className="w-3.5 h-3.5" />
                        </button>
                      </div>
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      </div>

      {/* Card Edit Modal */}
      {editing && (
        <div className="fixed inset-0 z-[120] bg-black/50 flex items-center justify-center p-4">
          <div className="bg-white rounded-[16px] w-full max-w-3xl max-h-[90vh] flex flex-col overflow-hidden shadow-2xl">
            <div className="px-6 py-4 border-b border-[#e6eae3] flex items-center justify-between">
              <h3 className="text-[16px] font-bold text-[#263d36]">
                {editing.id ? "제휴카드 정책 편집" : "신규 제휴카드 등록"}
              </h3>
              <button onClick={() => setEditing(null)} className="p-1.5 rounded-lg hover:bg-[#f2f4f0] cursor-pointer">
                <X className="w-5 h-5 text-[#45554e]" />
              </button>
            </div>
            <div className="p-6 overflow-y-auto space-y-4 text-[12.5px] bg-[#eef2ef]">
              <div className="grid grid-cols-1 md:grid-cols-3 gap-3 p-4 rounded-[12px] bg-white border border-[#d6dfd8] shadow-sm">
                <label className="space-y-1">
                  <span className="font-semibold text-[#45554e]">카드 고유 키 (cardKey)*</span>
                  <input
                    className="w-full px-3 py-2 border border-[#d6ddd4] rounded-[8px] font-mono text-[12px]"
                    value={editing.cardKey}
                    disabled={Boolean(editing.id)}
                    onChange={(e) => setEditing({ ...editing, cardKey: e.target.value })}
                    placeholder="예: lotte-enloca"
                  />
                </label>
                <label className="space-y-1">
                  <span className="font-semibold text-[#45554e]">카드사*</span>
                  <input
                    className="w-full px-3 py-2 border border-[#d6ddd4] rounded-[8px]"
                    value={editing.cardCompany}
                    onChange={(e) => setEditing({ ...editing, cardCompany: e.target.value })}
                    placeholder="예: 롯데"
                  />
                </label>
                <label className="space-y-1">
                  <span className="font-semibold text-[#45554e]">카드명*</span>
                  <input
                    className="w-full px-3 py-2 border border-[#d6ddd4] rounded-[8px]"
                    value={editing.cardName}
                    onChange={(e) => setEditing({ ...editing, cardName: e.target.value })}
                    placeholder="예: LG구독엔로카"
                  />
                </label>
                <label className="space-y-1">
                  <span className="font-semibold text-[#45554e]">브랜드/발급 조건</span>
                  <input
                    className="w-full px-3 py-2 border border-[#d6ddd4] rounded-[8px]"
                    value={editing.brandNote}
                    onChange={(e) => setEditing({ ...editing, brandNote: e.target.value })}
                    placeholder="예: AMEX"
                  />
                </label>
                <label className="space-y-1">
                  <span className="font-semibold text-[#45554e]">발급 방식</span>
                  <select
                    className="w-full px-3 py-2 border border-[#d6ddd4] rounded-[8px]"
                    value={editing.issuanceType}
                    onChange={(e) => setEditing({ ...editing, issuanceType: e.target.value })}
                  >
                    <option value="간편">간편발급</option>
                    <option value="개별">개별발급</option>
                  </select>
                </label>
                <label className="space-y-1">
                  <span className="font-semibold text-[#45554e]">카드 유효기간 탭</span>
                  <select
                    className="w-full px-3 py-2 border border-[#d6ddd4] rounded-[8px]"
                    value={editing.validityYears}
                    onChange={(e) => setEditing({ ...editing, validityYears: Number(e.target.value) })}
                  >
                    <option value={7}>7년</option>
                    <option value={5}>5년</option>
                  </select>
                </label>
                <label className="space-y-1">
                  <span className="font-semibold text-[#45554e]">적용월</span>
                  <input
                    className="w-full px-3 py-2 border border-[#d6ddd4] rounded-[8px] font-mono"
                    value={editing.effectiveMonth}
                    onChange={(e) => setEditing({ ...editing, effectiveMonth: e.target.value })}
                    placeholder="2026-12"
                  />
                </label>
                <label className="space-y-1">
                  <span className="font-semibold text-[#45554e]">상태</span>
                  <select
                    className="w-full px-3 py-2 border border-[#d6ddd4] rounded-[8px]"
                    value={editing.status}
                    onChange={(e) => setEditing({ ...editing, status: e.target.value })}
                  >
                    <option value="유효">유효</option>
                    <option value="예정">예정</option>
                    <option value="만료">만료</option>
                    <option value="확인 필요">확인 필요</option>
                  </select>
                </label>
                <label className="space-y-1">
                  <span className="font-semibold text-[#45554e]">연회비</span>
                  <input
                    className="w-full px-3 py-2 border border-[#d6ddd4] rounded-[8px] tabular-nums"
                    value={editing.annualFeeText}
                    onChange={(e) =>
                      setEditing({ ...editing, annualFeeText: formatFeeTextWithCommas(e.target.value) })
                    }
                    placeholder="20,000원"
                  />
                </label>
              </div>

              <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
                <label className="space-y-1">
                  <span className="font-semibold text-[#45554e]">LG 공식 안내 URL</span>
                  <input
                    className="w-full px-3 py-2 border border-[#d6ddd4] rounded-[8px]"
                    value={editing.officialUrl}
                    onChange={(e) => setEditing({ ...editing, officialUrl: e.target.value })}
                  />
                </label>
                <label className="space-y-1">
                  <span className="font-semibold text-[#45554e]">행사/조건 메모</span>
                  <input
                    className="w-full px-3 py-2 border border-[#d6ddd4] rounded-[8px]"
                    value={editing.promoCondition}
                    onChange={(e) => setEditing({ ...editing, promoCondition: e.target.value })}
                  />
                </label>
              </div>

              {/* Strikethrough parser helper */}
              <div className="p-3 rounded-[10px] bg-[#f7f8f5] border border-[#e6eae3] space-y-2">
                <div className="flex items-center justify-between gap-2">
                  <span className="font-bold text-[#263d36]">실적 인정/제외 파싱 도구 (취소선 자동 분리)</span>
                  <button type="button" onClick={handleApplyRawParse} className="adm-btn small">
                    자동 분리 적용
                  </button>
                </div>
                <input
                  className="w-full px-3 py-1.5 bg-white border border-[#d6ddd4] rounded-[7px] text-[12px]"
                  placeholder="예: 일반 가맹점 결제, ~~아파트 관리비~~, ~~LG 구독료~~"
                  value={rawConditionInput}
                  onChange={(e) => setRawConditionInput(e.target.value)}
                />
                <div className="grid grid-cols-1 md:grid-cols-2 gap-2">
                  <label className="space-y-1">
                    <span className="text-[11px] font-semibold text-[#295e52]">인정 항목 (쉼표 구분)</span>
                    <input
                      className="w-full px-2.5 py-1.5 bg-white border border-[#d6ddd4] rounded-[7px]"
                      value={editing.spendIncludedText}
                      onChange={(e) => setEditing({ ...editing, spendIncludedText: e.target.value })}
                    />
                  </label>
                  <label className="space-y-1">
                    <span className="text-[11px] font-semibold text-[#a94442]">제외 항목 (취소선, 쉼표 구분)</span>
                    <input
                      className="w-full px-2.5 py-1.5 bg-white border border-[#d6ddd4] rounded-[7px]"
                      value={editing.spendExcludedText}
                      onChange={(e) => setEditing({ ...editing, spendExcludedText: e.target.value })}
                    />
                  </label>
                </div>
              </div>

              {/* Tiers */}
              <div className="space-y-2">
                <div className="flex items-center justify-between">
                  <span className="font-bold text-[#263d36]">전월 실적 구간 및 회차별 할인</span>
                  <button
                    type="button"
                    onClick={() =>
                      setEditing({
                        ...editing,
                        tiers: [
                          ...editing.tiers,
                          { minSpend: 0, baseDiscount: 0, promoDiscount: 0, totalDiscount: 0, startMonth: 1, endMonth: editing.validityYears * 12 },
                        ],
                      })
                    }
                    className="adm-btn small"
                  >
                    <Plus className="w-3 h-3" /> 구간 추가
                  </button>
                </div>
                {editing.tiers.map((tier, idx) => (
                  <div key={idx} className="grid grid-cols-2 md:grid-cols-7 gap-2 items-end p-2.5 rounded-[8px] border border-[#e6eae3] bg-[#fafbf9]">
                    <label className="space-y-1">
                      <span className="text-[10.5px] text-[#6a7870]">실적하한(원)</span>
                      <input
                        type="text"
                        inputMode="numeric"
                        className="w-full px-2 py-1.5 bg-white border border-[#d6ddd4] rounded-[6px] tabular-nums"
                        value={formatDigitsWithCommas(tier.minSpend)}
                        onChange={(e) => {
                          const next = [...editing.tiers];
                          next[idx] = { ...tier, minSpend: parseDigitsNumber(e.target.value) };
                          setEditing({ ...editing, tiers: next });
                        }}
                      />
                    </label>
                    <label className="space-y-1">
                      <span className="text-[10.5px] text-[#6a7870]">기본할인</span>
                      <input
                        type="text"
                        inputMode="numeric"
                        className="w-full px-2 py-1.5 bg-white border border-[#d6ddd4] rounded-[6px] tabular-nums"
                        value={formatDigitsWithCommas(tier.baseDiscount)}
                        onChange={(e) => {
                          const base = parseDigitsNumber(e.target.value);
                          const next = [...editing.tiers];
                          next[idx] = { ...tier, baseDiscount: base, totalDiscount: base + (tier.promoDiscount || 0) };
                          setEditing({ ...editing, tiers: next });
                        }}
                      />
                    </label>
                    <label className="space-y-1">
                      <span className="text-[10.5px] text-[#6a7870]">행사추가</span>
                      <input
                        type="text"
                        inputMode="numeric"
                        className="w-full px-2 py-1.5 bg-white border border-[#d6ddd4] rounded-[6px] tabular-nums"
                        value={formatDigitsWithCommas(tier.promoDiscount)}
                        onChange={(e) => {
                          const promo = parseDigitsNumber(e.target.value);
                          const next = [...editing.tiers];
                          next[idx] = { ...tier, promoDiscount: promo, totalDiscount: (tier.baseDiscount || 0) + promo };
                          setEditing({ ...editing, tiers: next });
                        }}
                      />
                    </label>
                    <label className="space-y-1">
                      <span className="text-[10.5px] text-[#6a7870]">합계(월최대)</span>
                      <input
                        type="text"
                        inputMode="numeric"
                        className="w-full px-2 py-1.5 bg-white border border-[#d6ddd4] rounded-[6px] font-bold text-[#c0392b] tabular-nums"
                        value={formatDigitsWithCommas(tier.totalDiscount)}
                        onChange={(e) => {
                          const next = [...editing.tiers];
                          next[idx] = { ...tier, totalDiscount: parseDigitsNumber(e.target.value) };
                          setEditing({ ...editing, tiers: next });
                        }}
                      />
                    </label>
                    <label className="space-y-1">
                      <span className="text-[10.5px] text-[#6a7870]">종료 회차</span>
                      <input
                        type="number"
                        className="w-full px-2 py-1.5 bg-white border border-[#d6ddd4] rounded-[6px]"
                        value={tier.endMonth ?? ""}
                        placeholder="예: 36"
                        onChange={(e) => {
                          const next = [...editing.tiers];
                          next[idx] = { ...tier, endMonth: e.target.value ? Number(e.target.value) : undefined };
                          setEditing({ ...editing, tiers: next });
                        }}
                      />
                    </label>
                    <label className="space-y-1">
                      <span className="text-[10.5px] text-[#6a7870]">이후 월할인</span>
                      <input
                        type="text"
                        inputMode="numeric"
                        className="w-full px-2 py-1.5 bg-white border border-[#d6ddd4] rounded-[6px] tabular-nums"
                        value={
                          tier.afterDiscount !== undefined && tier.afterDiscount !== null
                            ? formatDigitsWithCommas(tier.afterDiscount)
                            : ""
                        }
                        placeholder="예: 10,000"
                        onChange={(e) => {
                          const digits = e.target.value.replace(/[^\d]/g, "");
                          const val = digits ? Number(digits) : undefined;
                          const next = [...editing.tiers];
                          next[idx] = {
                            ...tier,
                            afterDiscount: val,
                            afterStartMonth: val && val > 0 && tier.endMonth ? tier.endMonth + 1 : tier.afterStartMonth,
                            afterEndMonth: val && val > 0 ? editing.validityYears * 12 : tier.afterEndMonth,
                          };
                          setEditing({ ...editing, tiers: next });
                        }}
                      />
                    </label>
                    <button
                      type="button"
                      onClick={() => {
                        const next = editing.tiers.filter((_, i) => i !== idx);
                        setEditing({ ...editing, tiers: next });
                      }}
                      className="px-2 py-1.5 text-[#a94442] hover:bg-[#fdeaea] rounded-[6px] cursor-pointer flex items-center justify-center"
                    >
                      <Trash2 className="w-4 h-4" />
                    </button>
                  </div>
                ))}
              </div>

              <div className="flex flex-wrap items-center gap-5 pt-2">
                <label className="flex items-center gap-2 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={editing.channelEligible}
                    onChange={(e) => setEditing({ ...editing, channelEligible: e.target.checked })}
                  />
                  <span className="font-semibold">효원 채널 적용 자격 확인됨</span>
                </label>
                <label className="flex items-center gap-2 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={editing.isRepresentativeEligible}
                    onChange={(e) => setEditing({ ...editing, isRepresentativeEligible: e.target.checked })}
                  />
                  <span className="font-semibold">대표 카드 후보 허용</span>
                </label>
                <label className="flex items-center gap-2 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={editing.isVisible}
                    onChange={(e) => setEditing({ ...editing, isVisible: e.target.checked })}
                  />
                  <span className="font-semibold">회원 계산기 노출</span>
                </label>
              </div>

              {editing.id && (
                <label className="block space-y-1">
                  <span className="font-semibold text-[#45554e]">변경 사유 (이력 기록)</span>
                  <input
                    className="w-full px-3 py-2 border border-[#d6ddd4] rounded-[8px]"
                    value={editing.changeSummary}
                    onChange={(e) => setEditing({ ...editing, changeSummary: e.target.value })}
                    placeholder="예: 1월 행사 조건 갱신"
                  />
                </label>
              )}
            </div>
            <div className="px-6 py-3.5 border-t border-[#e6eae3] flex items-center justify-end gap-2 bg-[#f9faf8]">
              <button type="button" onClick={() => setEditing(null)} className="adm-btn">
                취소
              </button>
              <button type="button" onClick={handleSave} disabled={saving} className="adm-btn primary">
                {saving ? "저장중..." : "정책 저장"}
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Version History Modal */}
      {historyCard && (
        <div className="fixed inset-0 z-[120] bg-black/50 flex items-center justify-center p-4">
          <div className="bg-white rounded-[16px] w-full max-w-lg max-h-[80vh] flex flex-col overflow-hidden shadow-2xl">
            <div className="px-5 py-4 border-b border-[#e6eae3] flex items-center justify-between">
              <h3 className="font-bold text-[#263d36]">
                {historyCard.cardCompany} {historyCard.cardName} 변경 이력
              </h3>
              <button onClick={() => setHistoryCard(null)} className="p-1 hover:bg-[#f2f4f0] rounded-lg cursor-pointer">
                <X className="w-5 h-5" />
              </button>
            </div>
            <div className="p-5 overflow-y-auto space-y-2.5 text-[12px] bg-[#eef2ef]">
              {(historyCard.history || []).length === 0 ? (
                <p className="text-[#86918a] text-center py-6">저장된 이전 버전이 없습니다.</p>
              ) : (
                (historyCard.history || []).map((h: any, idx: number) => (
                  <div key={idx} className="p-3 rounded-[10px] border border-[#e6eae3] flex items-center justify-between gap-3">
                    <div>
                      <div className="font-bold text-[#263d36]">v{h.version} · {h.summary}</div>
                      <div className="text-[11px] text-[#86918a] mt-0.5">
                        {new Date(h.updatedAt).toLocaleString("ko-KR")} · {h.updatedBy}
                      </div>
                    </div>
                    {h.snapshot && (
                      <button
                        type="button"
                        onClick={async () => {
                          if (!confirm(`v${h.version} 스냅샷으로 복원하시겠습니까? (만료 정책은 확인 필요 상태로 복원)`)) return;
                          await restoreCardVersion({ adminToken, cardId: historyCard._id, version: h.version });
                          setNotice(`v${h.version} 정책으로 복원되었습니다.`);
                          setHistoryCard(null);
                        }}
                        className="adm-btn small shrink-0"
                      >
                        <RotateCcw className="w-3 h-3" /> 복원
                      </button>
                    )}
                  </div>
                ))
              )}
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
