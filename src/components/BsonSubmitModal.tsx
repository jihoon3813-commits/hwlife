import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  X,
  Search,
  RefreshCw,
  Loader2,
  CheckCircle2,
  AlertCircle,
  Send,
  Package,
  UserCheck,
  MapPin,
  ShieldCheck,
} from 'lucide-react';
import { useAction } from 'convex/react';
import { api } from '../../convex/_generated/api';
import { Id } from '../../convex/_generated/dataModel';
import { formatPhoneNumber } from '../utils/phone';

export interface BsonProduct {
  code: string;
  fullName: string;
  category: string;
  displayName: string;
  accountCount: string;
  monthlyFee: number;
  termMonths: number;
  totalFee: number;
  penaltyRate: string;
  saleStatus: string;
  imageUrl: string;
}

interface BsonSubmitModalProps {
  customer: any;
  adminToken: string;
  writerName?: string;
  onClose: () => void;
  onSuccess?: () => void;
}

const DEFAULT_SALES_NAME = '김지훈';
const DEFAULT_SALES_TEL = '010-4322-3813';

const ACCOUNT_TABS = [
  { key: 'all', label: '전체' },
  { key: '1', label: '1구좌 (s1)' },
  { key: '2', label: '2구좌 (d2)' },
  { key: '3', label: '3구좌 (t3)' },
  { key: '4', label: '4구좌 (q4)' },
] as const;

function toBirth8(raw?: string): string {
  const digits = String(raw || '').replace(/\D/g, '');
  if (digits.length === 8) return digits;
  if (digits.length === 6) {
    const yy = Number(digits.slice(0, 2));
    const currentYY = new Date().getFullYear() % 100;
    const prefix = yy <= currentYY ? '20' : '19';
    return `${prefix}${digits}`;
  }
  return digits.slice(0, 8);
}

function isValidBirth8(raw: string): boolean {
  const digits = raw.replace(/\D/g, '');
  if (digits.length !== 8) return false;
  const year = Number(digits.slice(0, 4));
  const month = Number(digits.slice(4, 6));
  const day = Number(digits.slice(6, 8));
  const yearNow = new Date().getFullYear();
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

function extractAccountDigit(accountStr?: string): string {
  const m = String(accountStr || '').match(/[1-4]/);
  return m ? m[0] : 'all';
}

function formatKstDateTime(ts?: number): string {
  if (!ts) return '';
  const d = new Date(ts + 9 * 60 * 60 * 1000);
  const yyyy = d.getUTCFullYear();
  const mm = String(d.getUTCMonth() + 1).padStart(2, '0');
  const dd = String(d.getUTCDate()).padStart(2, '0');
  const hh = String(d.getUTCHours()).padStart(2, '0');
  const min = String(d.getUTCMinutes()).padStart(2, '0');
  return `${yyyy}-${mm}-${dd} ${hh}:${min}`;
}

export default function BsonSubmitModal({
  customer,
  adminToken,
  writerName,
  onClose,
  onSuccess,
}: BsonSubmitModalProps) {
  const listProducts = useAction(api.bson.listProducts);
  const submitApplication = useAction(api.bson.submitApplication);

  const [products, setProducts] = useState<BsonProduct[]>([]);
  const [isLoadingProducts, setIsLoadingProducts] = useState(true);
  const [productError, setProductError] = useState<string | null>(null);

  const [accountTab, setAccountTab] = useState<string>(() =>
    extractAccountDigit(customer?.bsonAccountCount || customer?.account)
  );
  const [searchQuery, setSearchQuery] = useState('');
  const [selectedProduct, setSelectedProduct] = useState<BsonProduct | null>(null);
  const [pinnedProductCode, setPinnedProductCode] = useState<string | null>(null);
  const [brokenImages, setBrokenImages] = useState<Record<string, boolean>>({});
  const productListRef = useRef<HTMLDivElement>(null);
  const selectedItemRef = useRef<HTMLButtonElement>(null);

  // Editable form values matching BS-ON /origin/productReq
  const [salesName, setSalesName] = useState(customer?.bsonSalesName || DEFAULT_SALES_NAME);
  const [salesTel, setSalesTel] = useState(
    formatPhoneNumber(customer?.bsonSalesTel || DEFAULT_SALES_TEL)
  );
  const [customerName, setCustomerName] = useState(
    String(customer?.name || '').replace(/\s+/g, '').trim()
  );
  const [customerPhone, setCustomerPhone] = useState(formatPhoneNumber(customer?.phone || ''));
  const [birth8, setBirth8] = useState(() => toBirth8(customer?.birth));
  const [zipCode, setZipCode] = useState(String(customer?.zipCode || '').trim());
  const [address, setAddress] = useState(String(customer?.address || '').trim());
  const [detailAddress, setDetailAddress] = useState(String(customer?.detailAddress || '').trim());
  const [consentChecked, setConsentChecked] = useState(false);

  const [isConfirmOpen, setIsConfirmOpen] = useState(false);
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [submitResult, setSubmitResult] = useState<{ ok: boolean; message: string } | null>(null);

  const fetchProducts = async () => {
    setIsLoadingProducts(true);
    setProductError(null);
    try {
      const res = await listProducts({ adminToken });
      if (!res.ok) {
        setProductError(res.error || '비에스온 상품목록을 불러오지 못했습니다.');
        setProducts([]);
        return;
      }
      setProducts(res.products || []);

      // Auto-select previously submitted product or best name match
      if (res.products?.length > 0) {
        if (customer?.bsonProductCode) {
          const prev = res.products.find((p: BsonProduct) => p.code === customer.bsonProductCode);
          if (prev) {
            setSelectedProduct(prev);
            setPinnedProductCode(prev.code);
            setAccountTab(prev.accountCount);
            return;
          }
        }
        const applianceText = String(customer?.appliance || '').toLowerCase().replace(/\s+/g, '');
        if (applianceText) {
          const preferredAcc = extractAccountDigit(customer?.account);
          const pool =
            preferredAcc !== 'all'
              ? res.products.filter((p: BsonProduct) => p.accountCount === preferredAcc)
              : res.products;
          const exactMatch = pool.find((p: BsonProduct) => {
            const dn = p.displayName.toLowerCase().replace(/\s+/g, '');
            return dn.includes(applianceText) || applianceText.includes(dn);
          });
          if (exactMatch) {
            setSelectedProduct(exactMatch);
            setPinnedProductCode(exactMatch.code);
            setAccountTab(exactMatch.accountCount);
          }
        }
      }
    } catch (err: any) {
      setProductError(err?.message || '비에스온 상품목록 조회 중 오류가 발생했습니다.');
    } finally {
      setIsLoadingProducts(false);
    }
  };

  useEffect(() => {
    fetchProducts();
  }, []);

  useEffect(() => {
    const onEsc = (e: KeyboardEvent) => {
      if (e.key === 'Escape' && !e.isComposing) {
        e.preventDefault();
        if (isConfirmOpen) {
          if (!isSubmitting) setIsConfirmOpen(false);
          return;
        }
        onClose();
      }
    };
    window.addEventListener('keydown', onEsc);
    return () => window.removeEventListener('keydown', onEsc);
  }, [onClose, isConfirmOpen, isSubmitting]);

  const filteredProducts = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    const list = products.filter((p) => {
      if (accountTab !== 'all' && p.accountCount !== accountTab) return false;
      if (!q) return true;
      return (
        p.displayName.toLowerCase().includes(q) ||
        p.fullName.toLowerCase().includes(q) ||
        p.code.toLowerCase().includes(q)
      );
    });
    if (pinnedProductCode) {
      const idx = list.findIndex((p) => p.code === pinnedProductCode);
      if (idx > 0) {
        const [pinned] = list.splice(idx, 1);
        list.unshift(pinned);
      }
    }
    return list;
  }, [products, accountTab, searchQuery, pinnedProductCode]);

  // 선택된 제품이 목록 안에 있으면 스크롤을 맞춰 바로 보이도록 이동
  useEffect(() => {
    if (!selectedProduct || isLoadingProducts) return;
    const raf = window.requestAnimationFrame(() => {
      if (selectedItemRef.current) {
        selectedItemRef.current.scrollIntoView({ block: 'nearest', behavior: 'auto' });
      }
    });
    return () => window.cancelAnimationFrame(raf);
  }, [selectedProduct?.code, accountTab, isLoadingProducts]);

  const openPostcode = () => {
    const PostcodeCtor = (window as any).kakao?.Postcode || (window as any).daum?.Postcode;
    if (!PostcodeCtor) {
      alert('주소 검색 서비스를 불러오는 중입니다. 잠시 후 다시 시도해주세요.');
      return;
    }
    const defaultQuery = address.split('(')[0].trim();
    new PostcodeCtor({
      oncomplete: function (data: any) {
        const addr = data.userSelectedType === 'R' ? data.roadAddress : data.jibunAddress;
        setZipCode(String(data.zonecode || '').trim());
        setAddress(String(addr || '').trim());
      },
    }).open(defaultQuery ? { q: defaultQuery } : undefined);
  };

  const birthValid = isValidBirth8(birth8);
  const phoneDigits = customerPhone.replace(/\D/g, '');
  const canSubmit =
    Boolean(selectedProduct) &&
    customerName.trim().length > 0 &&
    phoneDigits.length >= 10 &&
    birthValid &&
    zipCode.trim().length > 0 &&
    address.trim().length > 0 &&
    detailAddress.trim().length > 0 &&
    consentChecked &&
    !isSubmitting &&
    !(submitResult && submitResult.ok);

  const missingHints: string[] = [];
  if (!selectedProduct) missingHints.push('비에스온 제품 선택');
  if (!customerName.trim()) missingHints.push('가입자명');
  if (phoneDigits.length < 10) missingHints.push('휴대폰번호');
  if (!birthValid) missingHints.push('생년월일(8자리 YYYYMMDD)');
  if (!zipCode.trim()) missingHints.push('우편번호(주소검색)');
  if (!address.trim()) missingHints.push('기본주소');
  if (!detailAddress.trim()) missingHints.push('상세주소');
  if (!consentChecked) missingHints.push('고객정보 제공 동의 체크');

  const handleSubmit = () => {
    if (!selectedProduct || !canSubmit) return;
    setIsConfirmOpen(true);
  };

  const executeSubmit = async () => {
    if (!selectedProduct || !canSubmit) return;

    setIsSubmitting(true);
    setSubmitResult(null);
    try {
      const res = await submitApplication({
        adminToken,
        inquiryId: customer._id as Id<'inquiries'>,
        mgtnbrfld: selectedProduct.code,
        gdscdenam: selectedProduct.fullName,
        rfdrfdf1t: selectedProduct.monthlyFee,
        crefldter: selectedProduct.termMonths,
        hclclsrat: selectedProduct.penaltyRate,
        accountCount: selectedProduct.accountCount,
        mbName: salesName.trim() || DEFAULT_SALES_NAME,
        mbTel: salesTel.trim() || DEFAULT_SALES_TEL,
        custmrnam: customerName.trim(),
        telfldnbr: customerPhone.trim(),
        birfldtxt: birth8.trim(),
        sitzipnbr: zipCode.trim(),
        sitzipadr: address.trim(),
        sitdtladr: detailAddress.trim(),
        writer: writerName || '총괄관리자',
      });
      setSubmitResult({ ok: res.ok, message: res.message });
      setIsConfirmOpen(false);
      if (res.ok && onSuccess) {
        onSuccess();
      }
    } catch (err: any) {
      setSubmitResult({
        ok: false,
        message: err?.message || 'BS전산 접수 요청 중 오류가 발생했습니다.',
      });
      setIsConfirmOpen(false);
    } finally {
      setIsSubmitting(false);
    }
  };

  const rawSt = customer?.bsonRawStatuses;
  const rawSummaryParts = [
    rawSt?.snjfldsts ? `상조: ${rawSt.snjfldsts}` : '',
    rawSt?.confldsts || rawSt?.cotprosts
      ? `렌탈: ${rawSt.confldsts || ''}${rawSt.cotprosts ? `(${rawSt.cotprosts})` : ''}`
      : '',
    rawSt?.isprstcde ? `해피콜: ${rawSt.isprstcde}` : '',
    rawSt?.senusssts ? `배송: ${rawSt.senusssts}` : '',
    rawSt?.retprosts ? `반환: ${rawSt.retprosts}` : '',
  ].filter(Boolean);

  return (
    <div
      className="fixed inset-0 z-[1200] bg-black/45 backdrop-blur-[2px] flex items-center justify-center p-3 sm:p-5"
      onClick={onClose}
    >
      <div
        className="w-full max-w-[1160px] max-h-[92vh] bg-[#f8faf7] rounded-[16px] shadow-2xl border border-[#dce3d8] flex flex-col overflow-hidden"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Header */}
        <div className="px-5 py-4 bg-white border-b border-[#e3e9df] flex items-center justify-between gap-4 shrink-0">
          <div className="min-w-0">
            <div className="flex items-center gap-2">
              <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full bg-[#e8f3ef] text-[#1d5e50] text-[10.5px] font-extrabold">
                BS-ON 연동
              </span>
              <h2 className="text-[17px] font-extrabold text-[#1f342d] truncate">
                BS전산 접수 미리보기 · 최종 확인
              </h2>
            </div>
            <p className="text-[12px] text-[#6a7870] mt-0.5 truncate">
              {customer?.name} ({formatPhoneNumber(customer?.phone || '')}) · 기존 신청상품:{' '}
              <strong className="text-[#263d36]">{customer?.productName || '-'}</strong>
              {customer?.appliance ? ` / ${customer.appliance}` : ''}
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="w-8 h-8 rounded-full hover:bg-[#f0f3ee] grid place-items-center text-[#5c6b63] cursor-pointer shrink-0"
            title="닫기 (ESC)"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Already Submitted / Sync Status Banner */}
        {customer?.bsonSubmittedAt && (
          <div className="mx-5 mt-3.5 px-3.5 py-2.5 rounded-[10px] bg-[#fff8e6] border border-[#f0d998] flex flex-wrap items-center justify-between gap-2 text-[12px] text-[#7a5200] shrink-0">
            <div className="flex items-center gap-2">
              <AlertCircle className="w-4 h-4 shrink-0 text-[#c48200]" />
              <span>
                <strong>이미 BS전산 접수 완료된 고객입니다.</strong> ({formatKstDateTime(customer.bsonSubmittedAt)})
                {customer.bsonProductName ? ` · ${customer.bsonProductName}` : ''}
              </span>
            </div>
            {rawSummaryParts.length > 0 && (
              <span className="text-[11px] font-semibold bg-white/80 px-2 py-0.5 rounded border border-[#eed99d]">
                최근 전산상태: {rawSummaryParts.join(' | ')}
              </span>
            )}
          </div>
        )}

        {/* Result Banner */}
        {submitResult && (
          <div
            className={`mx-5 mt-3.5 px-4 py-3 rounded-[10px] border flex items-center gap-2.5 text-[13px] font-semibold shrink-0 ${
              submitResult.ok
                ? 'bg-[#e7f8ef] border-[#9fdcb9] text-[#175c38]'
                : 'bg-[#fff0f0] border-[#f2b8b8] text-[#9b1c1c]'
            }`}
          >
            {submitResult.ok ? (
              <CheckCircle2 className="w-5 h-5 shrink-0" />
            ) : (
              <AlertCircle className="w-5 h-5 shrink-0" />
            )}
            <span>{submitResult.message}</span>
          </div>
        )}

        {/* Body: 2 Columns */}
        <div className="flex-1 overflow-y-auto p-5 grid grid-cols-1 lg:grid-cols-12 gap-5">
          {/* Left Column: Product List */}
          <div className="lg:col-span-7 flex flex-col bg-white rounded-[12px] border border-[#e0e6dc] overflow-hidden min-h-[420px] max-h-[640px]">
            <div className="px-4 py-3 border-b border-[#edf1ea] flex items-center justify-between gap-2 shrink-0">
              <div className="flex items-center gap-2">
                <Package className="w-4 h-4 text-[#295e52]" />
                <span className="text-[13px] font-extrabold text-[#1f342d]">
                  1. 비에스온 가입 제품 선택
                </span>
                <span className="text-[11px] font-semibold text-[#7a877f]">
                  ({filteredProducts.length}건 · hwls149 제외)
                </span>
              </div>
              <button
                type="button"
                onClick={fetchProducts}
                disabled={isLoadingProducts}
                className="inline-flex items-center gap-1 px-2.5 py-1 rounded-[6px] border border-[#d6dfd8] text-[11.5px] font-bold text-[#295e52] hover:bg-[#f2f7f4] cursor-pointer disabled:opacity-50"
              >
                <RefreshCw className={`w-3.5 h-3.5 ${isLoadingProducts ? 'animate-spin' : ''}`} />
                새로고침
              </button>
            </div>

            {/* Tabs & Search */}
            <div className="px-4 py-2.5 bg-[#f9fbf8] border-b border-[#edf1ea] space-y-2 shrink-0">
              <div className="flex items-center gap-1.5 overflow-x-auto hide-scrollbar">
                {ACCOUNT_TABS.map((tab) => (
                  <button
                    key={tab.key}
                    type="button"
                    onClick={() => setAccountTab(tab.key)}
                    className={`px-2.5 py-1 rounded-full text-[11.5px] font-bold whitespace-nowrap cursor-pointer border transition-colors ${
                      accountTab === tab.key
                        ? 'bg-[#295e52] text-white border-[#295e52]'
                        : 'bg-white text-[#56645c] border-[#d8e0d6] hover:bg-[#eef4f0]'
                    }`}
                  >
                    {tab.label}
                  </button>
                ))}
              </div>
              <div className="relative">
                <Search className="w-3.5 h-3.5 text-[#87948c] absolute left-3 top-1/2 -translate-y-1/2" />
                <input
                  type="text"
                  value={searchQuery}
                  onChange={(e) => setSearchQuery(e.target.value)}
                  placeholder="제품명 또는 상품코드(예: R1025...) 검색"
                  className="w-full h-8 pl-8 pr-3 rounded-[8px] border border-[#d5ddd3] bg-white text-[12.5px] focus:outline-none focus:border-[#295e52]"
                />
              </div>
            </div>

            {/* Product List */}
            <div ref={productListRef} className="flex-1 overflow-y-auto p-3 space-y-2">
              {isLoadingProducts ? (
                <div className="h-48 flex flex-col items-center justify-center text-[#5c6b63] text-[12.5px] gap-2">
                  <Loader2 className="w-6 h-6 animate-spin text-[#295e52]" />
                  <span>비에스온 전산에서 상품목록을 불러오는 중...</span>
                </div>
              ) : productError ? (
                <div className="m-2 p-4 rounded-[10px] bg-[#fff5f5] border border-[#f5c7c7] text-[#9b1c1c] text-[12.5px] space-y-2">
                  <div className="font-bold flex items-center gap-1.5">
                    <AlertCircle className="w-4 h-4" />
                    상품목록을 불러오지 못했습니다
                  </div>
                  <p className="text-[12px]">{productError}</p>
                </div>
              ) : filteredProducts.length === 0 ? (
                <div className="h-40 flex items-center justify-center text-[#7a877f] text-[12.5px]">
                  조건에 맞는 비에스온 상품이 없습니다.
                </div>
              ) : (
                filteredProducts.map((p) => {
                  const isSelected = selectedProduct?.code === p.code;
                  return (
                    <button
                      key={p.code}
                      ref={isSelected ? selectedItemRef : undefined}
                      type="button"
                      onClick={() => setSelectedProduct(p)}
                      className={`w-full text-left p-2.5 rounded-[10px] border flex items-center gap-3 transition-all cursor-pointer ${
                        isSelected
                          ? 'bg-[#edf7f3] border-[#295e52] ring-1 ring-[#295e52]/30 shadow-sm'
                          : 'bg-white border-[#e4e9e1] hover:border-[#b7cbbd] hover:bg-[#fafcf9]'
                      }`}
                    >
                      <div className="w-14 h-14 rounded-[8px] bg-[#f2f5f0] border border-[#e3e8e0] overflow-hidden shrink-0 grid place-items-center">
                        {!brokenImages[p.code] ? (
                          <img
                            src={p.imageUrl}
                            alt={p.displayName}
                            className="w-full h-full object-cover"
                            onError={() =>
                              setBrokenImages((prev) => ({ ...prev, [p.code]: true }))
                            }
                          />
                        ) : (
                          <Package className="w-5 h-5 text-[#9aa89e]" />
                        )}
                      </div>
                      <div className="flex-1 min-w-0">
                        <div className="flex items-center gap-1.5 flex-wrap">
                          <span className="px-1.5 py-0.5 rounded bg-[#e8f0ec] text-[#1f5648] text-[10px] font-bold">
                            {p.category}
                          </span>
                          <span className="text-[11px] font-mono text-[#6a7870]">{p.code}</span>
                          {isSelected && (
                            <span className="ml-auto inline-flex items-center gap-0.5 text-[10.5px] font-extrabold text-[#1d5e50]">
                              <CheckCircle2 className="w-3.5 h-3.5" />
                              선택됨
                            </span>
                          )}
                        </div>
                        <div className="text-[12.5px] font-bold text-[#1f342d] mt-1 line-clamp-2 leading-snug">
                          {p.displayName}
                        </div>
                        <div className="flex items-center gap-3 mt-1 text-[11.5px] text-[#53635a] tabular-nums">
                          <span>
                            월 <strong className="text-[#1f342d]">{p.monthlyFee.toLocaleString()}원</strong>
                          </span>
                          <span>기간 {p.termMonths}개월</span>
                          <span>총 {p.totalFee.toLocaleString()}원</span>
                        </div>
                      </div>
                    </button>
                  );
                })
              )}
            </div>
          </div>

          {/* Right Column: Registration Info & Final Preview */}
          <div className="lg:col-span-5 flex flex-col gap-4">
            {/* Input Fields */}
            <div className="bg-white rounded-[12px] border border-[#e0e6dc] p-4 space-y-3">
              <div className="flex items-center gap-2 pb-2 border-b border-[#edf1ea]">
                <UserCheck className="w-4 h-4 text-[#295e52]" />
                <span className="text-[13px] font-extrabold text-[#1f342d]">
                  2. 비에스온 입력 정보 확인 · 수정
                </span>
              </div>

              <div className="grid grid-cols-2 gap-2.5">
                <label className="space-y-1">
                  <span className="text-[11px] font-bold text-[#526259]">영업담당자</span>
                  <input
                    type="text"
                    value={salesName}
                    onChange={(e) => setSalesName(e.target.value)}
                    className="w-full h-8 px-2.5 rounded-[7px] border border-[#d5ddd3] text-[12.5px] focus:outline-none focus:border-[#295e52]"
                  />
                </label>
                <label className="space-y-1">
                  <span className="text-[11px] font-bold text-[#526259]">담당자 연락처</span>
                  <input
                    type="text"
                    value={salesTel}
                    onChange={(e) => setSalesTel(formatPhoneNumber(e.target.value))}
                    className="w-full h-8 px-2.5 rounded-[7px] border border-[#d5ddd3] text-[12.5px] font-mono focus:outline-none focus:border-[#295e52]"
                  />
                </label>
                <label className="space-y-1">
                  <span className="text-[11px] font-bold text-[#526259]">가입자명 (고객명) *</span>
                  <input
                    type="text"
                    value={customerName}
                    onChange={(e) => setCustomerName(e.target.value)}
                    className="w-full h-8 px-2.5 rounded-[7px] border border-[#d5ddd3] text-[12.5px] focus:outline-none focus:border-[#295e52]"
                  />
                </label>
                <label className="space-y-1">
                  <span className="text-[11px] font-bold text-[#526259]">휴대폰번호 *</span>
                  <input
                    type="text"
                    value={customerPhone}
                    onChange={(e) => setCustomerPhone(formatPhoneNumber(e.target.value))}
                    className="w-full h-8 px-2.5 rounded-[7px] border border-[#d5ddd3] text-[12.5px] font-mono focus:outline-none focus:border-[#295e52]"
                  />
                </label>
                <label className="space-y-1 col-span-2">
                  <div className="flex items-center justify-between">
                    <span className="text-[11px] font-bold text-[#526259]">
                      생년월일 (전산 필수: 8자리 YYYYMMDD) *
                    </span>
                    <span
                      className={`text-[10.5px] font-bold ${
                        birthValid ? 'text-[#1e7a4c]' : 'text-[#c0392b]'
                      }`}
                    >
                      {birthValid ? '형식 정상' : '8자리 숫자 확인 필요'}
                    </span>
                  </div>
                  <input
                    type="text"
                    inputMode="numeric"
                    maxLength={8}
                    value={birth8}
                    onChange={(e) => setBirth8(e.target.value.replace(/\D/g, '').slice(0, 8))}
                    placeholder="예: 19850315"
                    className={`w-full h-8 px-2.5 rounded-[7px] border text-[12.5px] font-mono focus:outline-none ${
                      birthValid
                        ? 'border-[#d5ddd3] focus:border-[#295e52]'
                        : 'border-[#e8a3a3] bg-[#fff8f8]'
                    }`}
                  />
                </label>

                <div className="col-span-2 space-y-1.5">
                  <div className="flex items-center justify-between">
                    <span className="text-[11px] font-bold text-[#526259] flex items-center gap-1">
                      <MapPin className="w-3.5 h-3.5 text-[#295e52]" />
                      배송지 주소 (우편번호 · 상세주소 필수) *
                    </span>
                    <button
                      type="button"
                      onClick={openPostcode}
                      className="px-2 py-0.5 rounded bg-[#edf5f1] border border-[#c8dcd3] text-[#1f5e4f] text-[11px] font-bold hover:bg-[#dfeee7] cursor-pointer"
                    >
                      우편번호 검색
                    </button>
                  </div>
                  <div className="grid grid-cols-3 gap-1.5">
                    <input
                      type="text"
                      inputMode="numeric"
                      maxLength={5}
                      value={zipCode}
                      onChange={(e) => setZipCode(e.target.value.replace(/\D/g, '').slice(0, 5))}
                      placeholder="우편번호"
                      className={`h-8 px-2.5 rounded-[7px] border text-[12px] font-mono focus:outline-none ${
                        zipCode ? 'border-[#d5ddd3]' : 'border-[#e8a3a3] bg-[#fff8f8]'
                      }`}
                    />
                    <input
                      type="text"
                      value={address}
                      onChange={(e) => setAddress(e.target.value)}
                      placeholder="기본주소"
                      className="col-span-2 h-8 px-2.5 rounded-[7px] border border-[#d5ddd3] text-[12px] focus:outline-none"
                    />
                  </div>
                  <input
                    type="text"
                    value={detailAddress}
                    onChange={(e) => setDetailAddress(e.target.value)}
                    placeholder="상세주소 (동/호수 등 필수 입력)"
                    className={`w-full h-8 px-2.5 rounded-[7px] border text-[12px] focus:outline-none ${
                      detailAddress ? 'border-[#d5ddd3]' : 'border-[#e8a3a3] bg-[#fff8f8]'
                    }`}
                  />
                </div>
              </div>
            </div>

            {/* Final Preview Summary */}
            <div className="bg-[#f1f6f3] rounded-[12px] border border-[#cddcd4] p-4 space-y-2.5">
              <div className="flex items-center gap-1.5 text-[12.5px] font-extrabold text-[#1d4e42]">
                <ShieldCheck className="w-4 h-4" />
                <span>3. 최종 전송 내용 미리보기</span>
              </div>

              {selectedProduct ? (
                <div className="p-2.5 rounded-[8px] bg-white border border-[#cfe0d7] text-[12px] space-y-1">
                  <div className="flex items-center justify-between gap-2">
                    <span className="font-bold text-[#1f5e4f]">{selectedProduct.category}</span>
                    <span className="font-mono text-[11px] text-[#66756d]">{selectedProduct.code}</span>
                  </div>
                  <div className="font-bold text-[#1f342d] leading-snug">
                    {selectedProduct.displayName}
                  </div>
                  <div className="text-[11.5px] text-[#4e5f56] tabular-nums">
                    월 <strong>{selectedProduct.monthlyFee.toLocaleString()}원</strong> ·{' '}
                    {selectedProduct.termMonths}개월 · 총 {selectedProduct.totalFee.toLocaleString()}원
                  </div>
                </div>
              ) : (
                <div className="p-2.5 rounded-[8px] bg-white/80 border border-dashed border-[#b7c9bf] text-[12px] text-[#7a877f] text-center">
                  왼쪽 목록에서 가입 제품을 선택해 주세요.
                </div>
              )}

              <dl className="grid grid-cols-[76px_1fr] gap-y-1 text-[11.5px] pt-1">
                <dt className="text-[#5e6e66] font-semibold">영업담당자</dt>
                <dd className="text-[#1f342d] font-bold">
                  {salesName || '-'} ({salesTel || '-'})
                </dd>
                <dt className="text-[#5e6e66] font-semibold">가입자명</dt>
                <dd className="text-[#1f342d] font-bold">{customerName || '-'}</dd>
                <dt className="text-[#5e6e66] font-semibold">연락처</dt>
                <dd className="text-[#1f342d] font-mono font-bold">{customerPhone || '-'}</dd>
                <dt className="text-[#5e6e66] font-semibold">생년월일</dt>
                <dd className="text-[#1f342d] font-mono font-bold">{birth8 || '-'}</dd>
                <dt className="text-[#5e6e66] font-semibold">주소</dt>
                <dd className="text-[#1f342d] font-medium leading-snug">
                  {zipCode || address || detailAddress
                    ? `${zipCode ? `[${zipCode}] ` : ''}${address} ${detailAddress}`.trim()
                    : '-'}
                </dd>
              </dl>

              <label className="pt-2 border-t border-[#d6e3dc] flex items-start gap-2 cursor-pointer select-none">
                <input
                  type="checkbox"
                  checked={consentChecked}
                  onChange={(e) => setConsentChecked(e.target.checked)}
                  className="mt-0.5 w-4 h-4 accent-[#295e52]"
                />
                <span className="text-[11.5px] font-bold text-[#1f342d] leading-snug">
                  고객정보 제공에 대한 동의를 받았으며, 위 정보로 비에스온 전산 등록 및 신청 알림톡을 발송합니다.
                </span>
              </label>

              {missingHints.length > 0 && !(submitResult && submitResult.ok) && (
                <div className="text-[11px] text-[#9b5100] bg-[#fff8e8] border border-[#f2d9a0] rounded-[7px] px-2.5 py-1.5">
                  필수 확인 항목: {missingHints.join(', ')}
                </div>
              )}
            </div>
          </div>
        </div>

        {/* Footer */}
        <div className="px-5 py-3.5 bg-white border-t border-[#e3e9df] flex items-center justify-between gap-3 shrink-0">
          <div className="text-[11.5px] text-[#66756d]">
            접수 성공 시 고객 상태가 <strong className="text-[#295e52]">[렌탈진행]</strong>으로 즉시 변경됩니다.
          </div>
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={onClose}
              className="h-9 px-4 rounded-[8px] border border-[#d2dbd0] bg-white text-[12.5px] font-bold text-[#495950] hover:bg-[#f4f7f3] cursor-pointer"
            >
              닫기
            </button>
            <button
              type="button"
              disabled={!canSubmit}
              onClick={handleSubmit}
              className="h-9 px-5 rounded-[8px] bg-[#295e52] text-white text-[12.5px] font-extrabold hover:bg-[#1f4a40] disabled:opacity-45 disabled:cursor-not-allowed inline-flex items-center gap-1.5 cursor-pointer"
            >
              {isSubmitting ? (
                <>
                  <Loader2 className="w-4 h-4 animate-spin" />
                  <span>접수 · 알림톡 발송 중...</span>
                </>
              ) : (
                <>
                  <Send className="w-3.5 h-3.5" />
                  <span>{submitResult?.ok ? '접수 완료됨' : 'BS전산 접수 및 알림톡 발송'}</span>
                </>
              )}
            </button>
          </div>
        </div>
      </div>

      {/* 2nd Step Final Confirmation Modal */}
      {isConfirmOpen && selectedProduct && (
        <div
          className="fixed inset-0 z-[1300] bg-black/55 backdrop-blur-[2px] flex items-center justify-center p-4"
          onClick={(e) => {
            e.stopPropagation();
            if (!isSubmitting) setIsConfirmOpen(false);
          }}
        >
          <div
            className="w-full max-w-[480px] bg-white rounded-[16px] shadow-2xl border border-[#dce3d8] overflow-hidden"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="px-5 py-4 border-b border-[#e8ede5] flex items-start justify-between gap-3">
              <div>
                {customer?.bsonSubmittedAt ? (
                  <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full bg-[#fff3d6] text-[#9b5100] text-[10.5px] font-extrabold mb-1.5">
                    <AlertCircle className="w-3 h-3" />
                    재접수 최종 확인
                  </span>
                ) : (
                  <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full bg-[#e8f3ef] text-[#1d5e50] text-[10.5px] font-extrabold mb-1.5">
                    <ShieldCheck className="w-3 h-3" />
                    BS전산 접수 최종 확인
                  </span>
                )}
                <h3 className="text-[16px] font-extrabold text-[#1f342d]">
                  {customer?.bsonSubmittedAt
                    ? '이미 접수된 고객입니다. 다시 접수할까요?'
                    : '아래 정보로 최종 접수할까요?'}
                </h3>
                <p className="text-[12px] text-[#66756d] mt-0.5">
                  {customer?.bsonSubmittedAt
                    ? `기존 접수일시: ${formatKstDateTime(customer.bsonSubmittedAt)} · 재접수 시 알림톡이 다시 발송됩니다.`
                    : '접수 즉시 비에스온 전산 등록 및 신청 알림톡이 발송됩니다.'}
                </p>
              </div>
              <button
                type="button"
                disabled={isSubmitting}
                onClick={() => setIsConfirmOpen(false)}
                className="w-7 h-7 rounded-full hover:bg-[#f0f3ee] grid place-items-center text-[#5c6b63] cursor-pointer disabled:opacity-40"
                aria-label="확인 창 닫기"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="p-5 space-y-3">
              <div className="p-3 rounded-[10px] bg-[#f1f6f3] border border-[#cfe0d7] space-y-1">
                <div className="flex items-center justify-between gap-2 text-[11px]">
                  <span className="font-bold text-[#1f5e4f]">
                    {selectedProduct.accountCount}구좌 · {selectedProduct.category}
                  </span>
                  <span className="font-mono text-[#66756d]">{selectedProduct.code}</span>
                </div>
                <div className="text-[13px] font-extrabold text-[#1f342d] leading-snug">
                  {selectedProduct.displayName}
                </div>
                <div className="text-[12px] text-[#4e5f56] tabular-nums">
                  월 <strong>{selectedProduct.monthlyFee.toLocaleString()}원</strong> ·{' '}
                  {selectedProduct.termMonths}개월 · 총 {selectedProduct.totalFee.toLocaleString()}원
                </div>
              </div>

              <dl className="grid grid-cols-[80px_1fr] gap-y-1.5 text-[12px] bg-[#f9fbf8] rounded-[10px] border border-[#e6ece3] p-3">
                <dt className="text-[#66756d] font-semibold">가입자명</dt>
                <dd className="text-[#1f342d] font-bold">{customerName.trim()}</dd>
                <dt className="text-[#66756d] font-semibold">휴대폰번호</dt>
                <dd className="text-[#1f342d] font-mono font-bold">{customerPhone}</dd>
                <dt className="text-[#66756d] font-semibold">생년월일</dt>
                <dd className="text-[#1f342d] font-mono font-bold">{birth8}</dd>
                <dt className="text-[#66756d] font-semibold">배송지 주소</dt>
                <dd className="text-[#1f342d] font-medium leading-snug">
                  [{zipCode}] {address} {detailAddress}
                </dd>
                <dt className="text-[#66756d] font-semibold">영업담당자</dt>
                <dd className="text-[#1f342d] font-bold">
                  {salesName.trim() || DEFAULT_SALES_NAME} ({salesTel.trim() || DEFAULT_SALES_TEL})
                </dd>
              </dl>
            </div>

            <div className="px-5 py-3.5 bg-[#f8faf7] border-t border-[#e8ede5] flex items-center justify-end gap-2">
              <button
                type="button"
                disabled={isSubmitting}
                onClick={() => setIsConfirmOpen(false)}
                className="h-9 px-4 rounded-[8px] border border-[#d2dbd0] bg-white text-[12.5px] font-bold text-[#495950] hover:bg-[#f2f5f0] cursor-pointer disabled:opacity-45"
              >
                다시 확인
              </button>
              <button
                type="button"
                disabled={isSubmitting}
                onClick={executeSubmit}
                className={`h-9 px-5 rounded-[8px] text-white text-[12.5px] font-extrabold inline-flex items-center gap-1.5 cursor-pointer disabled:opacity-50 ${
                  customer?.bsonSubmittedAt
                    ? 'bg-[#b46900] hover:bg-[#915500]'
                    : 'bg-[#295e52] hover:bg-[#1f4a40]'
                }`}
              >
                {isSubmitting ? (
                  <>
                    <Loader2 className="w-4 h-4 animate-spin" />
                    <span>접수 · 발송 중...</span>
                  </>
                ) : (
                  <>
                    <Send className="w-3.5 h-3.5" />
                    <span>{customer?.bsonSubmittedAt ? '재접수 및 알림톡 발송' : '최종 접수 및 알림톡 발송'}</span>
                  </>
                )}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
