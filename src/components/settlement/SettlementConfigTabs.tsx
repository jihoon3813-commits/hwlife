import React, { useEffect, useMemo, useState } from 'react';
import { useAction, useMutation, useQuery } from 'convex/react';
import { api } from '../../../convex/_generated/api';
import { Id } from '../../../convex/_generated/dataModel';
import {
  Plus,
  Trash2,
  Save,
  Edit3,
  Mail,
  BookUser,
  Sliders,
  Users,
  Send,
  CheckCircle2,
  AlertCircle,
  Loader2,
  Search,
  Sparkles,
  Server,
} from 'lucide-react';
import {
  DEFAULT_PRODUCT_RULES,
  SettlementCalcMode,
  SettlementProductType,
  getProductDisplayName,
} from '../../../convex/settlementCore';
import MoneyInput from './MoneyInput';

// =========================================================================
// TAB 3: 상품별 기준 · 특수/결합제품 단가 설정
// =========================================================================
export function ProductRulesTab({
  adminToken,
  productRules,
  specialRates,
}: {
  adminToken: string;
  productRules: any[];
  specialRates: any[];
}) {
  const upsertProductRule = useMutation(api.settlements.upsertProductRule);
  const saveSpecialRate = useMutation(api.settlements.saveSpecialRate);
  const bulkDeleteSpecialRates = useMutation(api.settlements.bulkDeleteSpecialRates);

  const mergedRules = useMemo(() => {
    return DEFAULT_PRODUCT_RULES.map((seed) => {
      const db = productRules.find((r) => r.productType === seed.productType);
      return db ? { ...seed, ...db } : seed;
    });
  }, [productRules]);

  const [ruleForms, setRuleForms] = useState<Record<string, any>>({});
  const [savingRule, setSavingRule] = useState<string | null>(null);
  const [savedRule, setSavedRule] = useState<string | null>(null);

  useEffect(() => {
    const next: Record<string, any> = {};
    for (const r of mergedRules) {
      next[r.productType] = {
        displayName: r.displayName,
        payerCompany: r.payerCompany,
        payeeCompany: r.payeeCompany,
        criteriaLabel: r.criteriaLabel,
        cycleDescription: r.cycleDescription,
        vatIncluded: r.vatIncluded ?? true,
        baseUnitAmount: r.baseUnitAmount ?? 0,
        baseRatePercent: r.baseRatePercent ?? 9,
        bankAccountInfo: r.bankAccountInfo || '',
        note: r.note || '',
      };
    }
    setRuleForms(next);
  }, [mergedRules]);

  const upstreamSpecials = useMemo(
    () => specialRates.filter((r) => r.scope === 'upstream'),
    [specialRates]
  );

  const [selectedIds, setSelectedIds] = useState<string[]>([]);
  const [showSpecialForm, setShowSpecialForm] = useState(false);
  const [specialForm, setSpecialForm] = useState<{
    id?: Id<'settlement_special_rates'>;
    productType: SettlementProductType;
    ruleName: string;
    matchKeyword: string;
    fixedAccountCount: string;
    calcMode: SettlementCalcMode;
    amount: string;
    ratePercent: string;
    vatIncluded: boolean;
    isActive: boolean;
    note: string;
  }>({
    productType: 'special299',
    ruleName: '',
    matchKeyword: '',
    fixedAccountCount: '',
    calcMode: 'fixed_total',
    amount: '1960000',
    ratePercent: '9',
    vatIncluded: true,
    isActive: true,
    note: '',
  });

  const handleSaveRule = async (pt: SettlementProductType) => {
    const form = ruleForms[pt];
    if (!form) return;
    setSavingRule(pt);
    try {
      await upsertProductRule({
        adminToken,
        productType: pt,
        displayName: form.displayName,
        payerCompany: form.payerCompany,
        payeeCompany: form.payeeCompany,
        criteriaLabel: form.criteriaLabel,
        cycleDescription: form.cycleDescription,
        vatIncluded: Boolean(form.vatIncluded),
        baseUnitAmount: pt !== 'lg_subscribe' ? Number(form.baseUnitAmount) || 0 : undefined,
        baseRatePercent: pt === 'lg_subscribe' ? Number(form.baseRatePercent) || 0 : undefined,
        bankAccountInfo: form.bankAccountInfo || undefined,
        note: form.note || undefined,
      });
      setSavedRule(pt);
      setTimeout(() => setSavedRule(null), 2200);
    } catch (err: any) {
      alert(err?.message || '저장 실패');
    } finally {
      setSavingRule(null);
    }
  };

  const handleSaveSpecial = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!specialForm.ruleName.trim() || !specialForm.matchKeyword.trim()) {
      alert('규칙명과 매칭 키워드(제품명/모델명)를 입력해 주세요.');
      return;
    }
    try {
      await saveSpecialRate({
        adminToken,
        id: specialForm.id,
        scope: 'upstream',
        productType: specialForm.productType,
        ruleName: specialForm.ruleName,
        matchKeyword: specialForm.matchKeyword,
        fixedAccountCount: specialForm.fixedAccountCount
          ? Number(specialForm.fixedAccountCount)
          : undefined,
        calcMode: specialForm.calcMode,
        amount:
          specialForm.calcMode !== 'percent' ? Number(specialForm.amount) || 0 : undefined,
        ratePercent:
          specialForm.calcMode === 'percent' ? Number(specialForm.ratePercent) || 0 : undefined,
        vatIncluded: specialForm.vatIncluded,
        isActive: specialForm.isActive,
        note: specialForm.note || undefined,
      });
      setShowSpecialForm(false);
    } catch (err: any) {
      alert(err?.message || '특수 단가 저장 실패');
    }
  };

  const handleBulkDeleteSpecials = async () => {
    if (selectedIds.length === 0) return;
    if (!window.confirm(`선택한 특수/개별 단가 규칙 ${selectedIds.length}건을 삭제하시겠습니까?`))
      return;
    await bulkDeleteSpecialRates({
      adminToken,
      ids: selectedIds as Id<'settlement_special_rates'>[],
    });
    setSelectedIds([]);
  };

  return (
    <div className="space-y-6">
      {/* 3 Product Cards */}
      <div className="grid grid-cols-1 xl:grid-cols-3 gap-4">
        {(['special299', 'living144', 'lg_subscribe'] as SettlementProductType[]).map((pt) => {
          const f = ruleForms[pt];
          if (!f) return null;
          return (
            <div
              key={pt}
              className="adm-panel p-5 flex flex-col justify-between space-y-4 border-t-[3px] border-t-[#193f39]"
            >
              <div className="space-y-3">
                <div className="flex items-center justify-between">
                  <div>
                    <span className="adm-pill green font-bold">{getProductDisplayName(pt)}</span>
                    <h3 className="text-[15.5px] font-extrabold text-[#193f39] mt-1.5">
                      {f.displayName} 원청 정산 기준
                    </h3>
                  </div>
                  {savedRule === pt && (
                    <span className="text-[11.5px] font-bold text-[#1d6b4c] flex items-center gap-1">
                      <CheckCircle2 className="w-3.5 h-3.5" /> 저장됨
                    </span>
                  )}
                </div>

                <div className="grid grid-cols-2 gap-2.5">
                  <div>
                    <label className="block text-[11px] font-bold text-[#52655d] mb-1">지급 업체</label>
                    <input
                      value={f.payerCompany}
                      onChange={(e) =>
                        setRuleForms((prev) => ({
                          ...prev,
                          [pt]: { ...prev[pt], payerCompany: e.target.value },
                        }))
                      }
                      className="w-full h-8 px-2.5 rounded-[7px] border border-[#d6dfd8] text-[12.5px] font-semibold"
                    />
                  </div>
                  <div>
                    <label className="block text-[11px] font-bold text-[#52655d] mb-1">받는 업체</label>
                    <input
                      value={f.payeeCompany}
                      onChange={(e) =>
                        setRuleForms((prev) => ({
                          ...prev,
                          [pt]: { ...prev[pt], payeeCompany: e.target.value },
                        }))
                      }
                      className="w-full h-8 px-2.5 rounded-[7px] border border-[#d6dfd8] text-[12.5px] font-semibold"
                    />
                  </div>
                </div>

                <div>
                  <label className="block text-[11px] font-bold text-[#52655d] mb-1">지급 기준</label>
                  <input
                    value={f.criteriaLabel}
                    onChange={(e) =>
                      setRuleForms((prev) => ({
                        ...prev,
                        [pt]: { ...prev[pt], criteriaLabel: e.target.value },
                      }))
                    }
                    className="w-full h-8 px-2.5 rounded-[7px] border border-[#d6dfd8] text-[12.5px]"
                  />
                </div>

                <div>
                  <label className="block text-[11px] font-bold text-[#52655d] mb-1">정산 회차 / 일정</label>
                  <input
                    value={f.cycleDescription}
                    onChange={(e) =>
                      setRuleForms((prev) => ({
                        ...prev,
                        [pt]: { ...prev[pt], cycleDescription: e.target.value },
                      }))
                    }
                    className="w-full h-8 px-2.5 rounded-[7px] border border-[#d6dfd8] text-[12px]"
                  />
                </div>

                <div className="grid grid-cols-2 gap-2.5 items-end">
                  {pt === 'lg_subscribe' ? (
                    <div>
                      <label className="block text-[11px] font-bold text-[#52655d] mb-1">
                        기본 수당 비율 (총 구독료 %)
                      </label>
                      <input
                        type="number"
                        step="0.1"
                        value={f.baseRatePercent}
                        onChange={(e) =>
                          setRuleForms((prev) => ({
                            ...prev,
                            [pt]: { ...prev[pt], baseRatePercent: Number(e.target.value) },
                          }))
                        }
                        className="w-full h-9 px-2.5 rounded-[7px] border border-[#295e52]/40 text-right font-extrabold text-[#193f39] text-[13.5px]"
                      />
                    </div>
                  ) : (
                    <div>
                      <label className="block text-[11px] font-bold text-[#52655d] mb-1">
                        {pt === 'special299' ? '기본 단가 (구좌당 / 원)' : '기본 정산 금액 (건당 / 원)'}
                      </label>
                      <MoneyInput
                        value={f.baseUnitAmount}
                        onValueChange={(num) =>
                          setRuleForms((prev) => ({
                            ...prev,
                            [pt]: { ...prev[pt], baseUnitAmount: num },
                          }))
                        }
                        className="w-full h-9 px-2.5 rounded-[7px] border border-[#295e52]/40 text-right font-extrabold text-[#193f39] text-[13.5px]"
                      />
                    </div>
                  )}
                  <label className="h-9 px-2.5 rounded-[7px] bg-[#f4f7f4] border border-[#dce4dd] flex items-center gap-2 text-[12px] font-semibold text-[#2a423a] cursor-pointer">
                    <input
                      type="checkbox"
                      checked={f.vatIncluded}
                      onChange={(e) =>
                        setRuleForms((prev) => ({
                          ...prev,
                          [pt]: { ...prev[pt], vatIncluded: e.target.checked },
                        }))
                      }
                    />
                    부가세 포함 기준
                  </label>
                </div>

                <div>
                  <label className="block text-[11px] font-bold text-[#52655d] mb-1">
                    입금 계좌 정보 (정산요청서 엑셀 표기)
                  </label>
                  <input
                    value={f.bankAccountInfo}
                    onChange={(e) =>
                      setRuleForms((prev) => ({
                        ...prev,
                        [pt]: { ...prev[pt], bankAccountInfo: e.target.value },
                      }))
                    }
                    placeholder="예: 기업은행 000-000000-00-000 (예금주: (주)라이프앤조이)"
                    className="w-full h-8 px-2.5 rounded-[7px] border border-[#d6dfd8] text-[12px]"
                  />
                </div>

                <div>
                  <label className="block text-[11px] font-bold text-[#52655d] mb-1">비고 / 안내</label>
                  <textarea
                    rows={2}
                    value={f.note}
                    onChange={(e) =>
                      setRuleForms((prev) => ({
                        ...prev,
                        [pt]: { ...prev[pt], note: e.target.value },
                      }))
                    }
                    className="w-full p-2 rounded-[7px] border border-[#d6dfd8] text-[12px]"
                  />
                </div>
              </div>

              <button
                type="button"
                disabled={savingRule === pt}
                onClick={() => handleSaveRule(pt)}
                className="adm-btn primary w-full justify-center"
              >
                {savingRule === pt ? (
                  <Loader2 className="w-4 h-4 animate-spin" />
                ) : (
                  <Save className="w-4 h-4" />
                )}
                {f.displayName} 기준 저장
              </button>
            </div>
          );
        })}
      </div>

      {/* Special / Per-Product Custom Rates Table */}
      <div className="adm-panel p-5 space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <h3 className="text-[15px] font-extrabold text-[#193f39] flex items-center gap-2">
              <Sparkles className="w-4 h-4 text-[#295e52]" />
              특수 상품 · 결합제품별 개별 수당 규칙 (원청 기준)
            </h3>
            <p className="text-[12px] text-[#6d7f77] mt-0.5">
              스페셜299 매트리스(2구좌 전용 1,960,000원)나 리빙144(신한카드) 결합제품별 상이한 수당을 키워드/모델명 기준으로 자동 적용합니다.
            </p>
          </div>
          <div className="flex items-center gap-2">
            {selectedIds.length > 0 && (
              <button type="button" onClick={handleBulkDeleteSpecials} className="adm-btn small danger">
                <Trash2 className="w-3.5 h-3.5" /> 선택 삭제 ({selectedIds.length})
              </button>
            )}
            <button
              type="button"
              onClick={() => {
                setSpecialForm({
                  id: undefined,
                  productType: 'special299',
                  ruleName: '',
                  matchKeyword: '',
                  fixedAccountCount: '',
                  calcMode: 'fixed_total',
                  amount: '',
                  ratePercent: '9',
                  vatIncluded: true,
                  isActive: true,
                  note: '',
                });
                setShowSpecialForm(true);
              }}
              className="adm-btn small primary"
            >
              <Plus className="w-3.5 h-3.5" /> 특수/개별 제품 단가 추가
            </button>
          </div>
        </div>

        {showSpecialForm && (
          <form
            onSubmit={handleSaveSpecial}
            className="p-4 rounded-[10px] bg-[#f3f6f3] border border-[#d6e0d8] grid grid-cols-1 md:grid-cols-6 gap-3 items-end"
          >
            <div>
              <label className="block text-[11px] font-bold text-[#4a5e56] mb-1">상품군</label>
              <select
                value={specialForm.productType}
                onChange={(e) =>
                  setSpecialForm({
                    ...specialForm,
                    productType: e.target.value as SettlementProductType,
                    calcMode: e.target.value === 'lg_subscribe' ? 'percent' : 'fixed_total',
                  })
                }
                className="w-full h-9 px-2.5 rounded-[7px] border border-[#cfd9d2] bg-white text-[12.5px]"
              >
                <option value="special299">스페셜299</option>
                <option value="living144">리빙144(신한카드)</option>
                <option value="lg_subscribe">LG가전구독</option>
              </select>
            </div>
            <div>
              <label className="block text-[11px] font-bold text-[#4a5e56] mb-1">규칙명 *</label>
              <input
                value={specialForm.ruleName}
                onChange={(e) => setSpecialForm({ ...specialForm, ruleName: e.target.value })}
                placeholder="예: 매트리스 (2구좌 전용)"
                className="w-full h-9 px-2.5 rounded-[7px] border border-[#cfd9d2] bg-white text-[12.5px]"
              />
            </div>
            <div>
              <label className="block text-[11px] font-bold text-[#4a5e56] mb-1">
                매칭 키워드/모델명 * <span className="font-normal text-[#7a8b83]">(쉼표 구분)</span>
              </label>
              <input
                value={specialForm.matchKeyword}
                onChange={(e) => setSpecialForm({ ...specialForm, matchKeyword: e.target.value })}
                placeholder="예: 매트리스, 침대"
                className="w-full h-9 px-2.5 rounded-[7px] border border-[#cfd9d2] bg-white text-[12.5px]"
              />
            </div>
            <div>
              <label className="block text-[11px] font-bold text-[#4a5e56] mb-1">계산 방식</label>
              <select
                value={specialForm.calcMode}
                onChange={(e) =>
                  setSpecialForm({ ...specialForm, calcMode: e.target.value as SettlementCalcMode })
                }
                className="w-full h-9 px-2.5 rounded-[7px] border border-[#cfd9d2] bg-white text-[12.5px]"
              >
                <option value="fixed_total">고정 총액 (원)</option>
                <option value="per_account">구좌당 단가 (원)</option>
                <option value="percent">총 구독료 비율 (%)</option>
              </select>
            </div>
            <div>
              <label className="block text-[11px] font-bold text-[#4a5e56] mb-1">
                {specialForm.calcMode === 'percent' ? '수당 비율 (%)' : '수당 금액 (원)'}
              </label>
              {specialForm.calcMode === 'percent' ? (
                <input
                  type="number"
                  step="0.1"
                  value={specialForm.ratePercent}
                  onChange={(e) => setSpecialForm({ ...specialForm, ratePercent: e.target.value })}
                  className="w-full h-9 px-2.5 rounded-[7px] border border-[#cfd9d2] bg-white text-right font-bold text-[12.5px]"
                />
              ) : (
                <MoneyInput
                  value={specialForm.amount}
                  allowEmpty
                  onValueChange={(num, formatted) =>
                    setSpecialForm({ ...specialForm, amount: formatted === '' ? '' : String(num) })
                  }
                  placeholder="1,960,000"
                  className="w-full h-9 px-2.5 rounded-[7px] border border-[#cfd9d2] bg-white text-right font-bold text-[12.5px]"
                />
              )}
            </div>
            <div>
              <label className="block text-[11px] font-bold text-[#4a5e56] mb-1">
                전용 구좌수 (선택)
              </label>
              <input
                type="number"
                value={specialForm.fixedAccountCount}
                onChange={(e) =>
                  setSpecialForm({ ...specialForm, fixedAccountCount: e.target.value })
                }
                placeholder="예: 2"
                className="w-full h-9 px-2.5 rounded-[7px] border border-[#cfd9d2] bg-white text-[12.5px]"
              />
            </div>
            <div className="md:col-span-4">
              <label className="block text-[11px] font-bold text-[#4a5e56] mb-1">메모</label>
              <input
                value={specialForm.note}
                onChange={(e) => setSpecialForm({ ...specialForm, note: e.target.value })}
                placeholder="특수 상품 설명 또는 적용 조건"
                className="w-full h-9 px-2.5 rounded-[7px] border border-[#cfd9d2] bg-white text-[12.5px]"
              />
            </div>
            <div className="md:col-span-2 flex gap-2">
              <button type="submit" className="adm-btn small primary flex-1 justify-center h-9">
                <Save className="w-3.5 h-3.5" /> 저장
              </button>
              <button
                type="button"
                onClick={() => setShowSpecialForm(false)}
                className="adm-btn small h-9"
              >
                취소
              </button>
            </div>
          </form>
        )}

        <div className="overflow-x-auto">
          <table className="w-full text-left border-collapse text-[12.5px]">
            <thead className="bg-[#f4f7f4] text-[#455a52] border-y border-[#e3e9e2]">
              <tr>
                <th className="px-3 py-2.5 w-9 text-center">
                  <input
                    type="checkbox"
                    checked={
                      upstreamSpecials.length > 0 && selectedIds.length === upstreamSpecials.length
                    }
                    onChange={() =>
                      setSelectedIds(
                        selectedIds.length === upstreamSpecials.length
                          ? []
                          : upstreamSpecials.map((s) => String(s._id))
                      )
                    }
                  />
                </th>
                <th className="px-3 py-2.5">상품군</th>
                <th className="px-3 py-2.5">규칙명</th>
                <th className="px-3 py-2.5">매칭 키워드</th>
                <th className="px-3 py-2.5 text-center">전용 구좌</th>
                <th className="px-3 py-2.5 text-right">적용 단가 / 비율</th>
                <th className="px-3 py-2.5">비고</th>
                <th className="px-3 py-2.5 text-center w-20">관리</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[#eef1ec]">
              {upstreamSpecials.length === 0 ? (
                <tr>
                  <td colSpan={8} className="py-8 text-center text-[#86938c]">
                    등록된 특수/개별 상품 단가 규칙이 없습니다.
                  </td>
                </tr>
              ) : (
                upstreamSpecials.map((sr) => (
                  <tr key={sr._id} className="hover:bg-[#fafcfa]">
                    <td className="px-3 py-2.5 text-center">
                      <input
                        type="checkbox"
                        checked={selectedIds.includes(String(sr._id))}
                        onChange={(e) => {
                          const id = String(sr._id);
                          setSelectedIds((prev) =>
                            e.target.checked ? [...prev, id] : prev.filter((x) => x !== id)
                          );
                        }}
                      />
                    </td>
                    <td className="px-3 py-2.5">
                      <span className="adm-pill green">{getProductDisplayName(sr.productType)}</span>
                    </td>
                    <td className="px-3 py-2.5 font-bold text-[#193f39]">{sr.ruleName}</td>
                    <td className="px-3 py-2.5">
                      <code className="px-2 py-0.5 rounded bg-[#f1f4f1] text-[#295e52] text-[11.5px]">
                        {sr.matchKeyword}
                      </code>
                    </td>
                    <td className="px-3 py-2.5 text-center">
                      {sr.fixedAccountCount ? `${sr.fixedAccountCount}구좌 전용` : '-'}
                    </td>
                    <td className="px-3 py-2.5 text-right font-extrabold text-[#193f39]">
                      {sr.calcMode === 'percent'
                        ? `총 구독료 × ${sr.ratePercent ?? 0}%`
                        : sr.calcMode === 'per_account'
                          ? `구좌당 ${(sr.amount ?? 0).toLocaleString('ko-KR')}원`
                          : `${(sr.amount ?? 0).toLocaleString('ko-KR')}원 (고정)`}
                    </td>
                    <td className="px-3 py-2.5 text-[#667870]">{sr.note || '-'}</td>
                    <td className="px-3 py-2.5 text-center">
                      <button
                        type="button"
                        onClick={() => {
                          setSpecialForm({
                            id: sr._id,
                            productType: sr.productType,
                            ruleName: sr.ruleName,
                            matchKeyword: sr.matchKeyword,
                            fixedAccountCount: sr.fixedAccountCount ? String(sr.fixedAccountCount) : '',
                            calcMode: sr.calcMode,
                            amount: sr.amount !== undefined ? String(sr.amount) : '',
                            ratePercent: sr.ratePercent !== undefined ? String(sr.ratePercent) : '',
                            vatIncluded: sr.vatIncluded,
                            isActive: sr.isActive,
                            note: sr.note || '',
                          });
                          setShowSpecialForm(true);
                        }}
                        className="p-1.5 rounded hover:bg-[#edf2ee] text-[#295e52] cursor-pointer"
                        title="수정"
                      >
                        <Edit3 className="w-3.5 h-3.5" />
                      </button>
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
}

// =========================================================================
// TAB 4: 하위 파트너별 정산 상품 · 수당 기준 설정
// =========================================================================
export function PartnerConfigTab({
  adminToken,
  channels,
  partnerConfigs,
  specialRates,
}: {
  adminToken: string;
  channels: any[];
  partnerConfigs: any[];
  specialRates: any[];
}) {
  const upsertPartnerConfig = useMutation(api.settlements.upsertPartnerConfig);
  const bulkDeletePartnerConfigs = useMutation(api.settlements.bulkDeletePartnerConfigs);
  const saveSpecialRate = useMutation(api.settlements.saveSpecialRate);
  const bulkDeleteSpecialRates = useMutation(api.settlements.bulkDeleteSpecialRates);

  const [selectedConfigIds, setSelectedConfigIds] = useState<string[]>([]);
  const [selectedSpecialIds, setSelectedSpecialIds] = useState<string[]>([]);
  const [editingSubdomain, setEditingSubdomain] = useState<string>('');
  const [form, setForm] = useState({
    partnerSubdomain: '',
    partnerName: '',
    enabledProducts: ['special299', 'living144', 'lg_subscribe'] as SettlementProductType[],
    special299PerAccount: '350000',
    living144BaseAmount: '1500000',
    lgSubscribeRatePercent: '5',
    vatIncluded: true,
    withholdingTaxRate: '0',
    bankName: '',
    bankAccount: '',
    bankHolder: '',
    settlementEmail: '',
    note: '',
  });
  const [saving, setSaving] = useState(false);

  // Partner-level special rate form
  const [pSpecial, setPSpecial] = useState({
    partnerSubdomain: '',
    productType: 'special299' as SettlementProductType,
    ruleName: '',
    matchKeyword: '',
    fixedAccountCount: '',
    calcMode: 'fixed_total' as SettlementCalcMode,
    amount: '',
    ratePercent: '',
    note: '',
  });

  const partnerSpecials = useMemo(
    () => specialRates.filter((r) => r.scope === 'partner'),
    [specialRates]
  );

  const selectPartnerToEdit = (sub: string) => {
    setEditingSubdomain(sub);
    const cfg = partnerConfigs.find((c) => c.partnerSubdomain === sub);
    const ch = channels.find((c) => c.subdomain === sub);
    if (cfg) {
      setForm({
        partnerSubdomain: cfg.partnerSubdomain,
        partnerName: cfg.partnerName,
        enabledProducts: cfg.enabledProducts || [],
        special299PerAccount: String(cfg.special299PerAccount ?? ''),
        living144BaseAmount: String(cfg.living144BaseAmount ?? ''),
        lgSubscribeRatePercent: String(cfg.lgSubscribeRatePercent ?? ''),
        vatIncluded: cfg.vatIncluded ?? true,
        withholdingTaxRate: String(cfg.withholdingTaxRate ?? 0),
        bankName: cfg.bankName || '',
        bankAccount: cfg.bankAccount || '',
        bankHolder: cfg.bankHolder || '',
        settlementEmail: cfg.settlementEmail || '',
        note: cfg.note || '',
      });
    } else if (ch) {
      setForm({
        partnerSubdomain: ch.subdomain,
        partnerName: ch.channelName,
        enabledProducts: ['special299', 'living144', 'lg_subscribe'],
        special299PerAccount: '350000',
        living144BaseAmount: '1500000',
        lgSubscribeRatePercent: '5',
        vatIncluded: true,
        withholdingTaxRate: '0',
        bankName: '',
        bankAccount: '',
        bankHolder: ch.managerName || '',
        settlementEmail: '',
        note: '',
      });
    }
    setPSpecial((prev) => ({ ...prev, partnerSubdomain: sub }));
  };

  const toggleProduct = (pt: SettlementProductType) => {
    setForm((prev) => ({
      ...prev,
      enabledProducts: prev.enabledProducts.includes(pt)
        ? prev.enabledProducts.filter((x) => x !== pt)
        : [...prev.enabledProducts, pt],
    }));
  };

  const handleSavePartnerConfig = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!form.partnerSubdomain.trim() || !form.partnerName.trim()) {
      alert('파트너를 선택하거나 파트너명/코드를 입력해 주세요.');
      return;
    }
    setSaving(true);
    try {
      const ch = channels.find((c) => c.subdomain === form.partnerSubdomain);
      await upsertPartnerConfig({
        adminToken,
        partnerSubdomain: form.partnerSubdomain,
        partnerChannelId: ch?._id,
        partnerName: form.partnerName,
        enabledProducts: form.enabledProducts,
        special299PerAccount: form.special299PerAccount
          ? Number(form.special299PerAccount)
          : undefined,
        living144BaseAmount: form.living144BaseAmount
          ? Number(form.living144BaseAmount)
          : undefined,
        lgSubscribeRatePercent: form.lgSubscribeRatePercent
          ? Number(form.lgSubscribeRatePercent)
          : undefined,
        vatIncluded: form.vatIncluded,
        withholdingTaxRate: Number(form.withholdingTaxRate) || 0,
        bankName: form.bankName || undefined,
        bankAccount: form.bankAccount || undefined,
        bankHolder: form.bankHolder || undefined,
        settlementEmail: form.settlementEmail || undefined,
        note: form.note || undefined,
      });
      alert(`${form.partnerName} 정산 기준이 저장되었습니다.`);
    } catch (err: any) {
      alert(err?.message || '저장 실패');
    } finally {
      setSaving(false);
    }
  };

  const handleAddPartnerSpecial = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!pSpecial.partnerSubdomain || !pSpecial.ruleName.trim() || !pSpecial.matchKeyword.trim()) {
      alert('파트너, 규칙명, 매칭 키워드를 입력해 주세요.');
      return;
    }
    await saveSpecialRate({
      adminToken,
      scope: 'partner',
      partnerSubdomain: pSpecial.partnerSubdomain,
      productType: pSpecial.productType,
      ruleName: pSpecial.ruleName,
      matchKeyword: pSpecial.matchKeyword,
      fixedAccountCount: pSpecial.fixedAccountCount
        ? Number(pSpecial.fixedAccountCount)
        : undefined,
      calcMode: pSpecial.calcMode,
      amount: pSpecial.calcMode !== 'percent' ? Number(pSpecial.amount) || 0 : undefined,
      ratePercent: pSpecial.calcMode === 'percent' ? Number(pSpecial.ratePercent) || 0 : undefined,
      vatIncluded: true,
      isActive: true,
      note: pSpecial.note || undefined,
    });
    setPSpecial({
      ...pSpecial,
      ruleName: '',
      matchKeyword: '',
      fixedAccountCount: '',
      amount: '',
      ratePercent: '',
      note: '',
    });
  };

  return (
    <div className="space-y-6">
      {/* Partner Config Form */}
      <form onSubmit={handleSavePartnerConfig} className="adm-panel p-5 space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <h3 className="text-[15px] font-extrabold text-[#193f39] flex items-center gap-2">
              <Users className="w-4 h-4 text-[#295e52]" />
              파트너별 정산 대상 상품 및 수수료 기준 설정
            </h3>
            <p className="text-[12px] text-[#6d7f77] mt-0.5">
              각 하위 파트너에게 정산할 상품을 선택하고, 상품별 수당(스페셜299 구좌당 · 리빙144 건당 · LG가전구독 총구독료 %)을 설정합니다.
            </p>
          </div>
          <div className="w-64">
            <select
              value={editingSubdomain}
              onChange={(e) => selectPartnerToEdit(e.target.value)}
              className="w-full h-9 px-3 rounded-[8px] border border-[#295e52]/40 bg-white text-[13px] font-bold text-[#193f39]"
            >
              <option value="">등록된 파트너 채널 불러오기...</option>
              {channels.map((ch) => {
                const hasCfg = partnerConfigs.some((c) => c.partnerSubdomain === ch.subdomain);
                return (
                  <option key={ch._id} value={ch.subdomain}>
                    {ch.channelName} ({ch.subdomain}) {hasCfg ? '✓ 설정됨' : ''}
                  </option>
                );
              })}
            </select>
          </div>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-4 gap-3">
          <div>
            <label className="block text-[11px] font-bold text-[#52655d] mb-1">파트너 코드(서브도메인) *</label>
            <input
              value={form.partnerSubdomain}
              onChange={(e) => setForm({ ...form, partnerSubdomain: e.target.value })}
              placeholder="예: partner1"
              className="w-full h-9 px-3 rounded-[8px] border border-[#d6dfd8] text-[12.5px]"
            />
          </div>
          <div>
            <label className="block text-[11px] font-bold text-[#52655d] mb-1">파트너명 *</label>
            <input
              value={form.partnerName}
              onChange={(e) => setForm({ ...form, partnerName: e.target.value })}
              placeholder="예: (주)파트너상사"
              className="w-full h-9 px-3 rounded-[8px] border border-[#d6dfd8] text-[12.5px] font-semibold"
            />
          </div>
          <div>
            <label className="block text-[11px] font-bold text-[#52655d] mb-1">정산 수신 이메일</label>
            <input
              type="email"
              value={form.settlementEmail}
              onChange={(e) => setForm({ ...form, settlementEmail: e.target.value })}
              placeholder="partner@company.co.kr"
              className="w-full h-9 px-3 rounded-[8px] border border-[#d6dfd8] text-[12.5px]"
            />
          </div>
          <div>
            <label className="block text-[11px] font-bold text-[#52655d] mb-1">원천징수율 (%, 프리랜서 3.3)</label>
            <input
              type="number"
              step="0.1"
              value={form.withholdingTaxRate}
              onChange={(e) => setForm({ ...form, withholdingTaxRate: e.target.value })}
              className="w-full h-9 px-3 rounded-[8px] border border-[#d6dfd8] text-right text-[12.5px]"
            />
          </div>
        </div>

        {/* Select Products for this partner */}
        <div className="p-4 rounded-[10px] bg-[#f4f7f4] border border-[#dce4dd] space-y-3">
          <div className="text-[12px] font-bold text-[#193f39]">
            정산 대상 상품 선택 및 상품별 수당 기준
          </div>
          <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
            {/* Special 299 */}
            <div
              className={`p-3.5 rounded-[9px] border transition-colors ${
                form.enabledProducts.includes('special299')
                  ? 'bg-white border-[#295e52]'
                  : 'bg-[#f8f9f8] border-[#e2e7e2] opacity-65'
              }`}
            >
              <label className="flex items-center gap-2 font-bold text-[13px] text-[#193f39] cursor-pointer mb-2">
                <input
                  type="checkbox"
                  checked={form.enabledProducts.includes('special299')}
                  onChange={() => toggleProduct('special299')}
                />
                스페셜299 정산 사용
              </label>
              <label className="block text-[11px] text-[#5c7067] mb-1">
                구좌당 지급 수당 (원)
              </label>
              <MoneyInput
                disabled={!form.enabledProducts.includes('special299')}
                value={form.special299PerAccount}
                allowEmpty
                onValueChange={(num, formatted) =>
                  setForm({ ...form, special299PerAccount: formatted === '' ? '' : String(num) })
                }
                placeholder="예: 350,000"
                className="w-full h-9 px-2.5 rounded border border-[#cfd9d2] text-right font-bold text-[13px]"
              />
            </div>

            {/* Living 144 */}
            <div
              className={`p-3.5 rounded-[9px] border transition-colors ${
                form.enabledProducts.includes('living144')
                  ? 'bg-white border-[#295e52]'
                  : 'bg-[#f8f9f8] border-[#e2e7e2] opacity-65'
              }`}
            >
              <label className="flex items-center gap-2 font-bold text-[13px] text-[#193f39] cursor-pointer mb-2">
                <input
                  type="checkbox"
                  checked={form.enabledProducts.includes('living144')}
                  onChange={() => toggleProduct('living144')}
                />
                리빙144(신한카드) 정산 사용
              </label>
              <label className="block text-[11px] text-[#5c7067] mb-1">
                기본 지급 수당 (건당 / 원)
              </label>
              <MoneyInput
                disabled={!form.enabledProducts.includes('living144')}
                value={form.living144BaseAmount}
                allowEmpty
                onValueChange={(num, formatted) =>
                  setForm({ ...form, living144BaseAmount: formatted === '' ? '' : String(num) })
                }
                placeholder="예: 1,500,000"
                className="w-full h-9 px-2.5 rounded border border-[#cfd9d2] text-right font-bold text-[13px]"
              />
            </div>

            {/* LG Subscribe */}
            <div
              className={`p-3.5 rounded-[9px] border transition-colors ${
                form.enabledProducts.includes('lg_subscribe')
                  ? 'bg-white border-[#295e52]'
                  : 'bg-[#f8f9f8] border-[#e2e7e2] opacity-65'
              }`}
            >
              <label className="flex items-center gap-2 font-bold text-[13px] text-[#193f39] cursor-pointer mb-2">
                <input
                  type="checkbox"
                  checked={form.enabledProducts.includes('lg_subscribe')}
                  onChange={() => toggleProduct('lg_subscribe')}
                />
                LG가전구독 정산 사용
              </label>
              <label className="block text-[11px] text-[#5c7067] mb-1">
                총 구독료 대비 지급 비율 (%)
              </label>
              <input
                type="number"
                step="0.1"
                disabled={!form.enabledProducts.includes('lg_subscribe')}
                value={form.lgSubscribeRatePercent}
                onChange={(e) => setForm({ ...form, lgSubscribeRatePercent: e.target.value })}
                placeholder="예: 5"
                className="w-full h-9 px-2.5 rounded border border-[#cfd9d2] text-right font-bold text-[13px]"
              />
            </div>
          </div>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-4 gap-3 items-end">
          <div>
            <label className="block text-[11px] font-bold text-[#52655d] mb-1">지급 은행</label>
            <input
              value={form.bankName}
              onChange={(e) => setForm({ ...form, bankName: e.target.value })}
              placeholder="예: 국민은행"
              className="w-full h-9 px-3 rounded-[8px] border border-[#d6dfd8] text-[12.5px]"
            />
          </div>
          <div>
            <label className="block text-[11px] font-bold text-[#52655d] mb-1">계좌번호</label>
            <input
              value={form.bankAccount}
              onChange={(e) => setForm({ ...form, bankAccount: e.target.value })}
              placeholder="000-00-000000"
              className="w-full h-9 px-3 rounded-[8px] border border-[#d6dfd8] text-[12.5px]"
            />
          </div>
          <div>
            <label className="block text-[11px] font-bold text-[#52655d] mb-1">예금주</label>
            <input
              value={form.bankHolder}
              onChange={(e) => setForm({ ...form, bankHolder: e.target.value })}
              className="w-full h-9 px-3 rounded-[8px] border border-[#d6dfd8] text-[12.5px]"
            />
          </div>
          <div className="flex items-center gap-2">
            <label className="inline-flex items-center gap-1.5 text-[12px] font-semibold text-[#3f554d] shrink-0">
              <input
                type="checkbox"
                checked={form.vatIncluded}
                onChange={(e) => setForm({ ...form, vatIncluded: e.target.checked })}
              />
              VAT포함
            </label>
            <button
              type="submit"
              disabled={saving}
              className="adm-btn primary flex-1 justify-center h-9"
            >
              {saving ? <Loader2 className="w-4 h-4 animate-spin" /> : <Save className="w-4 h-4" />}
              파트너 기준 저장
            </button>
          </div>
        </div>
      </form>

      {/* Configured Partners Table */}
      <div className="adm-panel p-5 space-y-3">
        <div className="flex items-center justify-between">
          <h4 className="text-[14px] font-bold text-[#193f39]">
            등록된 파트너 정산 기준 목록 ({partnerConfigs.length}곳)
          </h4>
          {selectedConfigIds.length > 0 && (
            <button
              type="button"
              onClick={async () => {
                if (
                  !window.confirm(
                    `선택한 파트너 정산 설정 ${selectedConfigIds.length}건을 삭제하시겠습니까?`
                  )
                )
                  return;
                await bulkDeletePartnerConfigs({
                  adminToken,
                  ids: selectedConfigIds as Id<'settlement_partner_configs'>[],
                });
                setSelectedConfigIds([]);
              }}
              className="adm-btn small danger"
            >
              <Trash2 className="w-3.5 h-3.5" /> 선택 삭제 ({selectedConfigIds.length})
            </button>
          )}
        </div>

        <div className="overflow-x-auto">
          <table className="w-full text-left border-collapse text-[12.5px]">
            <thead className="bg-[#f4f7f4] text-[#455a52] border-y border-[#e3e9e2]">
              <tr>
                <th className="px-3 py-2.5 w-9 text-center">
                  <input
                    type="checkbox"
                    checked={
                      partnerConfigs.length > 0 &&
                      selectedConfigIds.length === partnerConfigs.length
                    }
                    onChange={() =>
                      setSelectedConfigIds(
                        selectedConfigIds.length === partnerConfigs.length
                          ? []
                          : partnerConfigs.map((c) => String(c._id))
                      )
                    }
                  />
                </th>
                <th className="px-3 py-2.5">파트너명 (코드)</th>
                <th className="px-3 py-2.5">정산 대상 상품</th>
                <th className="px-3 py-2.5 text-right">스페셜299 (구좌당)</th>
                <th className="px-3 py-2.5 text-right">리빙144 (건당)</th>
                <th className="px-3 py-2.5 text-center">LG구독 (%)</th>
                <th className="px-3 py-2.5">계좌 / 이메일</th>
                <th className="px-3 py-2.5 text-center w-20">편집</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[#eef1ec]">
              {partnerConfigs.length === 0 ? (
                <tr>
                  <td colSpan={8} className="py-8 text-center text-[#86938c]">
                    아직 설정된 파트너 정산 기준이 없습니다. 위에서 파트너를 선택해 저장해 주세요.
                  </td>
                </tr>
              ) : (
                partnerConfigs.map((cfg) => (
                  <tr key={cfg._id} className="hover:bg-[#fafcfa]">
                    <td className="px-3 py-2.5 text-center">
                      <input
                        type="checkbox"
                        checked={selectedConfigIds.includes(String(cfg._id))}
                        onChange={(e) => {
                          const id = String(cfg._id);
                          setSelectedConfigIds((prev) =>
                            e.target.checked ? [...prev, id] : prev.filter((x) => x !== id)
                          );
                        }}
                      />
                    </td>
                    <td className="px-3 py-2.5">
                      <div className="font-bold text-[#193f39]">{cfg.partnerName}</div>
                      <div className="text-[11px] text-[#7a8b83]">/{cfg.partnerSubdomain}</div>
                    </td>
                    <td className="px-3 py-2.5">
                      <div className="flex flex-wrap gap-1">
                        {(cfg.enabledProducts || []).map((pt: SettlementProductType) => (
                          <span key={pt} className="adm-pill green">
                            {getProductDisplayName(pt)}
                          </span>
                        ))}
                      </div>
                    </td>
                    <td className="px-3 py-2.5 text-right font-bold">
                      {cfg.enabledProducts?.includes('special299')
                        ? `${(cfg.special299PerAccount ?? 0).toLocaleString('ko-KR')}원`
                        : '-'}
                    </td>
                    <td className="px-3 py-2.5 text-right font-bold">
                      {cfg.enabledProducts?.includes('living144')
                        ? `${(cfg.living144BaseAmount ?? 0).toLocaleString('ko-KR')}원`
                        : '-'}
                    </td>
                    <td className="px-3 py-2.5 text-center font-bold text-[#295e52]">
                      {cfg.enabledProducts?.includes('lg_subscribe')
                        ? `${cfg.lgSubscribeRatePercent ?? 0}%`
                        : '-'}
                    </td>
                    <td className="px-3 py-2.5 text-[11.5px] text-[#556960]">
                      <div>{[cfg.bankName, cfg.bankAccount, cfg.bankHolder].filter(Boolean).join(' ') || '-'}</div>
                      <div className="text-[#7e8f87]">{cfg.settlementEmail || ''}</div>
                    </td>
                    <td className="px-3 py-2.5 text-center">
                      <button
                        type="button"
                        onClick={() => selectPartnerToEdit(cfg.partnerSubdomain)}
                        className="adm-btn small"
                      >
                        수정
                      </button>
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      </div>

      {/* Partner-specific Special Product Overrides */}
      <div className="adm-panel p-5 space-y-4">
        <div className="flex items-center justify-between">
          <div>
            <h4 className="text-[14px] font-bold text-[#193f39]">
              파트너별 특수 상품 / 결합제품 개별 수당 예외 규칙 ({partnerSpecials.length}건)
            </h4>
            <p className="text-[12px] text-[#6d7f77]">
              특정 파트너의 매트리스(스페셜299)나 리빙144 개별 결합제품에 별도 수당을 적용할 때 등록합니다.
            </p>
          </div>
          {selectedSpecialIds.length > 0 && (
            <button
              type="button"
              onClick={async () => {
                if (
                  !window.confirm(
                    `선택한 파트너 예외 규칙 ${selectedSpecialIds.length}건을 삭제하시겠습니까?`
                  )
                )
                  return;
                await bulkDeleteSpecialRates({
                  adminToken,
                  ids: selectedSpecialIds as Id<'settlement_special_rates'>[],
                });
                setSelectedSpecialIds([]);
              }}
              className="adm-btn small danger"
            >
              <Trash2 className="w-3.5 h-3.5" /> 선택 삭제 ({selectedSpecialIds.length})
            </button>
          )}
        </div>

        <form
          onSubmit={handleAddPartnerSpecial}
          className="p-3.5 rounded-[10px] bg-[#f4f7f4] border border-[#dce4dd] grid grid-cols-1 md:grid-cols-6 gap-2.5 items-end"
        >
          <div>
            <label className="block text-[11px] font-bold text-[#4a5e56] mb-1">대상 파트너 *</label>
            <select
              value={pSpecial.partnerSubdomain}
              onChange={(e) => setPSpecial({ ...pSpecial, partnerSubdomain: e.target.value })}
              className="w-full h-8 px-2 rounded border border-[#cfd9d2] bg-white text-[12px]"
            >
              <option value="">선택</option>
              {partnerConfigs.map((c) => (
                <option key={c._id} value={c.partnerSubdomain}>
                  {c.partnerName} ({c.partnerSubdomain})
                </option>
              ))}
            </select>
          </div>
          <div>
            <label className="block text-[11px] font-bold text-[#4a5e56] mb-1">상품군</label>
            <select
              value={pSpecial.productType}
              onChange={(e) =>
                setPSpecial({
                  ...pSpecial,
                  productType: e.target.value as SettlementProductType,
                  calcMode: e.target.value === 'lg_subscribe' ? 'percent' : 'fixed_total',
                })
              }
              className="w-full h-8 px-2 rounded border border-[#cfd9d2] bg-white text-[12px]"
            >
              <option value="special299">스페셜299</option>
              <option value="living144">리빙144(신한카드)</option>
              <option value="lg_subscribe">LG가전구독</option>
            </select>
          </div>
          <div>
            <label className="block text-[11px] font-bold text-[#4a5e56] mb-1">규칙명 *</label>
            <input
              value={pSpecial.ruleName}
              onChange={(e) => setPSpecial({ ...pSpecial, ruleName: e.target.value })}
              placeholder="예: 매트리스 2구좌"
              className="w-full h-8 px-2 rounded border border-[#cfd9d2] bg-white text-[12px]"
            />
          </div>
          <div>
            <label className="block text-[11px] font-bold text-[#4a5e56] mb-1">키워드 *</label>
            <input
              value={pSpecial.matchKeyword}
              onChange={(e) => setPSpecial({ ...pSpecial, matchKeyword: e.target.value })}
              placeholder="예: 매트리스"
              className="w-full h-8 px-2 rounded border border-[#cfd9d2] bg-white text-[12px]"
            />
          </div>
          <div>
            <label className="block text-[11px] font-bold text-[#4a5e56] mb-1">
              {pSpecial.calcMode === 'percent' ? '비율 (%)' : '금액 (원)'}
            </label>
            {pSpecial.calcMode === 'percent' ? (
              <input
                type="number"
                step="0.1"
                value={pSpecial.ratePercent}
                onChange={(e) => setPSpecial({ ...pSpecial, ratePercent: e.target.value })}
                placeholder="6"
                className="w-full h-8 px-2 rounded border border-[#cfd9d2] bg-white text-right font-bold text-[12px]"
              />
            ) : (
              <MoneyInput
                value={pSpecial.amount}
                allowEmpty
                onValueChange={(num, formatted) =>
                  setPSpecial({ ...pSpecial, amount: formatted === '' ? '' : String(num) })
                }
                placeholder="1,500,000"
                className="w-full h-8 px-2 rounded border border-[#cfd9d2] bg-white text-right font-bold text-[12px]"
              />
            )}
          </div>
          <button type="submit" className="adm-btn small primary h-8 justify-center">
            <Plus className="w-3.5 h-3.5" /> 예외 추가
          </button>
        </form>

        {partnerSpecials.length > 0 && (
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse text-[12px]">
              <thead className="bg-[#f4f7f4] text-[#455a52] border-y border-[#e3e9e2]">
                <tr>
                  <th className="px-3 py-2 w-9 text-center">
                    <input
                      type="checkbox"
                      checked={selectedSpecialIds.length === partnerSpecials.length}
                      onChange={() =>
                        setSelectedSpecialIds(
                          selectedSpecialIds.length === partnerSpecials.length
                            ? []
                            : partnerSpecials.map((s) => String(s._id))
                        )
                      }
                    />
                  </th>
                  <th className="px-3 py-2">파트너</th>
                  <th className="px-3 py-2">상품군</th>
                  <th className="px-3 py-2">규칙명</th>
                  <th className="px-3 py-2">키워드</th>
                  <th className="px-3 py-2 text-right">적용 수당</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#eef1ec]">
                {partnerSpecials.map((sr) => (
                  <tr key={sr._id}>
                    <td className="px-3 py-2 text-center">
                      <input
                        type="checkbox"
                        checked={selectedSpecialIds.includes(String(sr._id))}
                        onChange={(e) => {
                          const id = String(sr._id);
                          setSelectedSpecialIds((prev) =>
                            e.target.checked ? [...prev, id] : prev.filter((x) => x !== id)
                          );
                        }}
                      />
                    </td>
                    <td className="px-3 py-2 font-bold">{sr.partnerSubdomain}</td>
                    <td className="px-3 py-2">
                      <span className="adm-pill green">{getProductDisplayName(sr.productType)}</span>
                    </td>
                    <td className="px-3 py-2 font-semibold">{sr.ruleName}</td>
                    <td className="px-3 py-2">{sr.matchKeyword}</td>
                    <td className="px-3 py-2 text-right font-bold text-[#193f39]">
                      {sr.calcMode === 'percent'
                        ? `${sr.ratePercent ?? 0}%`
                        : `${(sr.amount ?? 0).toLocaleString('ko-KR')}원`}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>
    </div>
  );
}

// =========================================================================
// TAB 5: 메일 주소록 & 이메일(SMTP / Resend) 발송 설정
// =========================================================================
export function ContactsAndEmailTab({
  adminToken,
  contacts,
  channels,
}: {
  adminToken: string;
  contacts: any[];
  channels: any[];
}) {
  const saveContact = useMutation(api.settlements.saveContact);
  const bulkDeleteContacts = useMutation(api.settlements.bulkDeleteContacts);
  const settings = useQuery(api.settings.get);
  const updateSettings = useMutation(api.settings.update);
  const sendTestEmail = useAction(api.settlementEmail.sendTestEmail);

  const [search, setSearch] = useState('');
  const [catFilter, setCatFilter] = useState<string>('all');
  const [selectedIds, setSelectedIds] = useState<string[]>([]);

  const [cForm, setCForm] = useState<{
    id?: Id<'settlement_contacts'>;
    name: string;
    company: string;
    email: string;
    phone: string;
    role: string;
    category: 'upstream' | 'partner' | 'internal' | 'other';
    partnerSubdomain: string;
    defaultCc: boolean;
    memo: string;
  }>({
    name: '',
    company: '',
    email: '',
    phone: '',
    role: '',
    category: 'upstream',
    partnerSubdomain: '',
    defaultCc: false,
    memo: '',
  });

  // Email Server Settings
  const [emailForm, setEmailForm] = useState({
    provider: 'smtp' as 'smtp' | 'resend',
    smtpHost: 'smtp.gmail.com',
    smtpPort: 465,
    smtpSecure: true,
    smtpUser: '',
    smtpPass: '',
    resendApiKey: '',
    fromName: '(주)라이프앤조이',
    fromEmail: '',
    replyTo: '',
  });
  const [emailInitialized, setEmailInitialized] = useState(false);
  const [savingEmail, setSavingEmail] = useState(false);
  const [emailSavedMsg, setEmailSavedMsg] = useState('');
  const [testTo, setTestTo] = useState('');
  const [testingEmail, setTestingEmail] = useState(false);
  const [testResult, setTestResult] = useState<{ ok: boolean; msg: string } | null>(null);

  useEffect(() => {
    if (settings && !emailInitialized) {
      const em = (settings as any).email;
      setEmailForm({
        provider: em?.provider || 'smtp',
        smtpHost: em?.smtpHost || 'smtp.gmail.com',
        smtpPort: em?.smtpPort || 465,
        smtpSecure: em?.smtpSecure ?? true,
        smtpUser: em?.smtpUser || '',
        smtpPass: '',
        resendApiKey: '',
        fromName: em?.fromName || settings.footer?.companyName || '(주)라이프앤조이',
        fromEmail: em?.fromEmail || settings.footer?.email || '',
        replyTo: em?.replyTo || '',
      });
      setEmailInitialized(true);
    }
  }, [settings, emailInitialized]);

  const filteredContacts = useMemo(() => {
    const q = search.trim().toLowerCase();
    return contacts.filter((c) => {
      if (catFilter !== 'all' && c.category !== catFilter) return false;
      if (!q) return true;
      return (
        c.name.toLowerCase().includes(q) ||
        c.company.toLowerCase().includes(q) ||
        c.email.toLowerCase().includes(q) ||
        (c.memo || '').toLowerCase().includes(q)
      );
    });
  }, [contacts, search, catFilter]);

  const handleSaveContact = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!cForm.name.trim() || !cForm.company.trim() || !cForm.email.trim()) {
      alert('업체명, 담당자명, 이메일을 모두 입력해 주세요.');
      return;
    }
    try {
      await saveContact({
        adminToken,
        id: cForm.id,
        name: cForm.name,
        company: cForm.company,
        email: cForm.email,
        phone: cForm.phone || undefined,
        role: cForm.role || undefined,
        category: cForm.category,
        partnerSubdomain: cForm.partnerSubdomain || undefined,
        defaultCc: cForm.defaultCc,
        memo: cForm.memo || undefined,
      });
      setCForm({
        id: undefined,
        name: '',
        company: '',
        email: '',
        phone: '',
        role: '',
        category: 'upstream',
        partnerSubdomain: '',
        defaultCc: false,
        memo: '',
      });
    } catch (err: any) {
      alert(err?.message || '주소록 저장 실패');
    }
  };

  const handleSaveEmailConfig = async (e: React.FormEvent) => {
    e.preventDefault();
    setSavingEmail(true);
    setEmailSavedMsg('');
    try {
      await updateSettings({
        email: {
          provider: emailForm.provider,
          smtpHost: emailForm.smtpHost.trim() || undefined,
          smtpPort: Number(emailForm.smtpPort) || 465,
          smtpSecure: emailForm.smtpSecure,
          smtpUser: emailForm.smtpUser.trim() || undefined,
          smtpPass: emailForm.smtpPass.trim() || undefined,
          resendApiKey: emailForm.resendApiKey.trim() || undefined,
          fromName: emailForm.fromName.trim() || undefined,
          fromEmail: emailForm.fromEmail.trim() || undefined,
          replyTo: emailForm.replyTo.trim() || undefined,
        },
      });
      setEmailForm((prev) => ({ ...prev, smtpPass: '', resendApiKey: '' }));
      setEmailSavedMsg('메일 발송 설정이 저장되었습니다.');
      setTimeout(() => setEmailSavedMsg(''), 3000);
    } catch (err: any) {
      alert(err?.message || '저장 실패');
    } finally {
      setSavingEmail(false);
    }
  };

  const handleSendTest = async () => {
    if (!testTo.trim()) {
      alert('테스트 수신 이메일을 입력해 주세요.');
      return;
    }
    setTestingEmail(true);
    setTestResult(null);
    try {
      const res = await sendTestEmail({ adminToken, toEmail: testTo.trim() });
      setTestResult({
        ok: res.ok,
        msg: res.ok ? '테스트 메일이 성공적으로 발송되었습니다!' : res.error || '발송 실패',
      });
    } catch (err: any) {
      setTestResult({ ok: false, msg: err?.message || '오류 발생' });
    } finally {
      setTestingEmail(false);
    }
  };

  const categoryKo: Record<string, string> = {
    upstream: '원청/지급업체',
    partner: '하위 파트너',
    internal: '내부/담당자',
    other: '기타',
  };

  return (
    <div className="space-y-6">
      {/* Address Book */}
      <div className="adm-panel p-5 space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <h3 className="text-[15px] font-extrabold text-[#193f39] flex items-center gap-2">
              <BookUser className="w-4 h-4 text-[#295e52]" />
              정산 메일 주소록 관리 ({contacts.length}명)
            </h3>
            <p className="text-[12px] text-[#6d7f77] mt-0.5">
              (주)티유디지털, (주)LG전자 및 하위 파트너 정산 담당자 이메일을 등록해두면 정산서 발송 시 원클릭으로 불러옵니다.
            </p>
          </div>
          {selectedIds.length > 0 && (
            <button
              type="button"
              onClick={async () => {
                if (!window.confirm(`선택한 주소록 ${selectedIds.length}건을 삭제하시겠습니까?`))
                  return;
                await bulkDeleteContacts({
                  adminToken,
                  ids: selectedIds as Id<'settlement_contacts'>[],
                });
                setSelectedIds([]);
              }}
              className="adm-btn small danger"
            >
              <Trash2 className="w-3.5 h-3.5" /> 선택 삭제 ({selectedIds.length})
            </button>
          )}
        </div>

        {/* Add / Edit Contact Form */}
        <form
          onSubmit={handleSaveContact}
          className="p-4 rounded-[10px] bg-[#f4f7f4] border border-[#dce4dd] grid grid-cols-1 md:grid-cols-6 gap-2.5 items-end"
        >
          <div>
            <label className="block text-[11px] font-bold text-[#4a5e56] mb-1">구분</label>
            <select
              value={cForm.category}
              onChange={(e) => setCForm({ ...cForm, category: e.target.value as any })}
              className="w-full h-9 px-2.5 rounded-[7px] border border-[#cfd9d2] bg-white text-[12.5px]"
            >
              <option value="upstream">원청/지급업체</option>
              <option value="partner">하위 파트너</option>
              <option value="internal">내부/담당자</option>
              <option value="other">기타</option>
            </select>
          </div>
          <div>
            <label className="block text-[11px] font-bold text-[#4a5e56] mb-1">업체명 *</label>
            <input
              value={cForm.company}
              onChange={(e) => setCForm({ ...cForm, company: e.target.value })}
              placeholder="(주)티유디지털"
              className="w-full h-9 px-2.5 rounded-[7px] border border-[#cfd9d2] bg-white text-[12.5px]"
            />
          </div>
          <div>
            <label className="block text-[11px] font-bold text-[#4a5e56] mb-1">담당자명 *</label>
            <input
              value={cForm.name}
              onChange={(e) => setCForm({ ...cForm, name: e.target.value })}
              placeholder="홍길동 대리"
              className="w-full h-9 px-2.5 rounded-[7px] border border-[#cfd9d2] bg-white text-[12.5px]"
            />
          </div>
          <div>
            <label className="block text-[11px] font-bold text-[#4a5e56] mb-1">이메일 *</label>
            <input
              type="email"
              value={cForm.email}
              onChange={(e) => setCForm({ ...cForm, email: e.target.value })}
              placeholder="tax@company.co.kr"
              className="w-full h-9 px-2.5 rounded-[7px] border border-[#cfd9d2] bg-white text-[12.5px]"
            />
          </div>
          <div>
            <label className="block text-[11px] font-bold text-[#4a5e56] mb-1">연락처</label>
            <input
              value={cForm.phone}
              onChange={(e) => setCForm({ ...cForm, phone: e.target.value })}
              placeholder="010-0000-0000"
              className="w-full h-9 px-2.5 rounded-[7px] border border-[#cfd9d2] bg-white text-[12.5px]"
            />
          </div>
          <div>
            <label className="block text-[11px] font-bold text-[#4a5e56] mb-1">연결 파트너(선택)</label>
            <select
              value={cForm.partnerSubdomain}
              onChange={(e) => setCForm({ ...cForm, partnerSubdomain: e.target.value })}
              className="w-full h-9 px-2.5 rounded-[7px] border border-[#cfd9d2] bg-white text-[12.5px]"
            >
              <option value="">연결 안함</option>
              {channels.map((ch) => (
                <option key={ch._id} value={ch.subdomain}>
                  {ch.channelName} ({ch.subdomain})
                </option>
              ))}
            </select>
          </div>
          <div className="md:col-span-3">
            <label className="block text-[11px] font-bold text-[#4a5e56] mb-1">메모</label>
            <input
              value={cForm.memo}
              onChange={(e) => setCForm({ ...cForm, memo: e.target.value })}
              placeholder="예: 스페셜299 / 리빙144 정산 담당"
              className="w-full h-9 px-2.5 rounded-[7px] border border-[#cfd9d2] bg-white text-[12.5px]"
            />
          </div>
          <div className="md:col-span-1 flex items-center h-9">
            <label className="inline-flex items-center gap-1.5 text-[12px] font-semibold text-[#3d544c] cursor-pointer">
              <input
                type="checkbox"
                checked={cForm.defaultCc}
                onChange={(e) => setCForm({ ...cForm, defaultCc: e.target.checked })}
              />
              기본 참조(CC)
            </label>
          </div>
          <div className="md:col-span-2 flex gap-2">
            <button type="submit" className="adm-btn small primary flex-1 justify-center h-9">
              {cForm.id ? <Save className="w-3.5 h-3.5" /> : <Plus className="w-3.5 h-3.5" />}
              {cForm.id ? '주소록 수정' : '주소록 등록'}
            </button>
            {cForm.id && (
              <button
                type="button"
                onClick={() =>
                  setCForm({
                    id: undefined,
                    name: '',
                    company: '',
                    email: '',
                    phone: '',
                    role: '',
                    category: 'upstream',
                    partnerSubdomain: '',
                    defaultCc: false,
                    memo: '',
                  })
                }
                className="adm-btn small h-9"
              >
                취소
              </button>
            )}
          </div>
        </form>

        {/* Filter Bar */}
        <div className="flex flex-wrap items-center gap-2.5">
          <div className="relative flex-1 min-w-[220px]">
            <Search className="w-4 h-4 text-[#8a9890] absolute left-3 top-1/2 -translate-y-1/2" />
            <input
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="업체명, 담당자명, 이메일 검색..."
              className="w-full h-9 pl-9 pr-3 rounded-[8px] border border-[#d9e1da] text-[12.5px]"
            />
          </div>
          {(['all', 'upstream', 'partner', 'internal', 'other'] as const).map((cat) => (
            <button
              key={cat}
              type="button"
              onClick={() => setCatFilter(cat)}
              className={`px-3 py-1.5 rounded-[7px] text-[12px] font-bold border cursor-pointer ${
                catFilter === cat
                  ? 'bg-[#193f39] text-white border-[#193f39]'
                  : 'bg-white text-[#4b5f57] border-[#dce3dc]'
              }`}
            >
              {cat === 'all' ? '전체' : categoryKo[cat]}
            </button>
          ))}
        </div>

        {/* Address Table */}
        <div className="overflow-x-auto">
          <table className="w-full text-left border-collapse text-[12.5px]">
            <thead className="bg-[#f4f7f4] text-[#455a52] border-y border-[#e3e9e2]">
              <tr>
                <th className="px-3 py-2.5 w-9 text-center">
                  <input
                    type="checkbox"
                    checked={
                      filteredContacts.length > 0 &&
                      selectedIds.length === filteredContacts.length
                    }
                    onChange={() =>
                      setSelectedIds(
                        selectedIds.length === filteredContacts.length
                          ? []
                          : filteredContacts.map((c) => String(c._id))
                      )
                    }
                  />
                </th>
                <th className="px-3 py-2.5">구분</th>
                <th className="px-3 py-2.5">업체명</th>
                <th className="px-3 py-2.5">담당자</th>
                <th className="px-3 py-2.5">이메일</th>
                <th className="px-3 py-2.5">연락처</th>
                <th className="px-3 py-2.5">메모</th>
                <th className="px-3 py-2.5 text-center w-20">편집</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[#eef1ec]">
              {filteredContacts.length === 0 ? (
                <tr>
                  <td colSpan={8} className="py-8 text-center text-[#86938c]">
                    등록된 이메일 주소록이 없습니다.
                  </td>
                </tr>
              ) : (
                filteredContacts.map((c) => (
                  <tr key={c._id} className="hover:bg-[#fafcfa]">
                    <td className="px-3 py-2.5 text-center">
                      <input
                        type="checkbox"
                        checked={selectedIds.includes(String(c._id))}
                        onChange={(e) => {
                          const id = String(c._id);
                          setSelectedIds((prev) =>
                            e.target.checked ? [...prev, id] : prev.filter((x) => x !== id)
                          );
                        }}
                      />
                    </td>
                    <td className="px-3 py-2.5">
                      <span
                        className={`adm-pill ${
                          c.category === 'upstream'
                            ? 'green'
                            : c.category === 'partner'
                              ? 'blue'
                              : 'gray'
                        }`}
                      >
                        {categoryKo[c.category] || c.category}
                      </span>
                      {c.defaultCc && (
                        <span className="ml-1 adm-pill orange">기본CC</span>
                      )}
                    </td>
                    <td className="px-3 py-2.5 font-bold text-[#193f39]">{c.company}</td>
                    <td className="px-3 py-2.5 font-semibold">{c.name}</td>
                    <td className="px-3 py-2.5 text-[#295e52] font-medium">{c.email}</td>
                    <td className="px-3 py-2.5 text-[#5c7067]">{c.phone || '-'}</td>
                    <td className="px-3 py-2.5 text-[#6b7d75]">{c.memo || '-'}</td>
                    <td className="px-3 py-2.5 text-center">
                      <button
                        type="button"
                        onClick={() =>
                          setCForm({
                            id: c._id,
                            name: c.name,
                            company: c.company,
                            email: c.email,
                            phone: c.phone || '',
                            role: c.role || '',
                            category: c.category,
                            partnerSubdomain: c.partnerSubdomain || '',
                            defaultCc: Boolean(c.defaultCc),
                            memo: c.memo || '',
                          })
                        }
                        className="p-1.5 rounded hover:bg-[#edf2ee] text-[#295e52] cursor-pointer"
                      >
                        <Edit3 className="w-3.5 h-3.5" />
                      </button>
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      </div>

      {/* Email Server Settings (SMTP / Resend) */}
      <form onSubmit={handleSaveEmailConfig} className="adm-panel p-5 space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <h3 className="text-[15px] font-extrabold text-[#193f39] flex items-center gap-2">
              <Server className="w-4 h-4 text-[#295e52]" />
              이메일 발송 서버 설정 (SMTP / Resend)
            </h3>
            <p className="text-[12px] text-[#6d7f77] mt-0.5">
              정산요청서 및 파트너 정산내역서 엑셀 첨부 메일을 발송할 발신 메일 서버를 연결합니다.
            </p>
          </div>
          <div className="flex items-center gap-2">
            {(settings as any)?.email?.hasSmtpPass && (
              <span className="adm-pill green">SMTP 비밀번호 저장됨</span>
            )}
            {(settings as any)?.email?.hasResendApiKey && (
              <span className="adm-pill green">Resend API Key 저장됨</span>
            )}
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={() => setEmailForm({ ...emailForm, provider: 'smtp' })}
            className={`px-3.5 py-1.5 rounded-[8px] text-[12.5px] font-bold border cursor-pointer ${
              emailForm.provider === 'smtp'
                ? 'bg-[#193f39] text-white border-[#193f39]'
                : 'bg-white text-[#4b5f57] border-[#dce3dc]'
            }`}
          >
            SMTP 메일 (Gmail · 네이버 · 하이웍스 등)
          </button>
          <button
            type="button"
            onClick={() => setEmailForm({ ...emailForm, provider: 'resend' })}
            className={`px-3.5 py-1.5 rounded-[8px] text-[12.5px] font-bold border cursor-pointer ${
              emailForm.provider === 'resend'
                ? 'bg-[#193f39] text-white border-[#193f39]'
                : 'bg-white text-[#4b5f57] border-[#dce3dc]'
            }`}
          >
            Resend API
          </button>

          {emailForm.provider === 'smtp' && (
            <div className="flex flex-wrap items-center gap-1.5 ml-auto text-[11.5px]">
              <span className="text-[#788880]">빠른 프리셋:</span>
              {[
                { label: 'Gmail', host: 'smtp.gmail.com', port: 465, secure: true },
                { label: '네이버', host: 'smtp.naver.com', port: 465, secure: true },
                { label: '다음/카카오', host: 'smtp.daum.net', port: 465, secure: true },
                { label: '하이웍스', host: 'smtps.hiworks.com', port: 465, secure: true },
              ].map((preset) => (
                <button
                  key={preset.label}
                  type="button"
                  onClick={() =>
                    setEmailForm((prev) => ({
                      ...prev,
                      smtpHost: preset.host,
                      smtpPort: preset.port,
                      smtpSecure: preset.secure,
                    }))
                  }
                  className="px-2.5 py-1 rounded bg-[#f1f5f2] hover:bg-[#e3ece6] text-[#295e52] font-bold cursor-pointer"
                >
                  {preset.label}
                </button>
              ))}
            </div>
          )}
        </div>

        {emailForm.provider === 'smtp' ? (
          <div className="grid grid-cols-1 md:grid-cols-4 gap-3">
            <div>
              <label className="block text-[11px] font-bold text-[#52655d] mb-1">SMTP 호스트</label>
              <input
                value={emailForm.smtpHost}
                onChange={(e) => setEmailForm({ ...emailForm, smtpHost: e.target.value })}
                placeholder="smtp.gmail.com"
                className="w-full h-9 px-3 rounded-[8px] border border-[#d6dfd8] text-[12.5px]"
              />
            </div>
            <div>
              <label className="block text-[11px] font-bold text-[#52655d] mb-1">포트 (465 SSL / 587 TLS)</label>
              <input
                type="number"
                value={emailForm.smtpPort}
                onChange={(e) =>
                  setEmailForm({
                    ...emailForm,
                    smtpPort: Number(e.target.value),
                    smtpSecure: Number(e.target.value) === 465,
                  })
                }
                className="w-full h-9 px-3 rounded-[8px] border border-[#d6dfd8] text-[12.5px]"
              />
            </div>
            <div>
              <label className="block text-[11px] font-bold text-[#52655d] mb-1">SMTP 계정(이메일)</label>
              <input
                value={emailForm.smtpUser}
                onChange={(e) => setEmailForm({ ...emailForm, smtpUser: e.target.value })}
                placeholder="lifenjoy0296@gmail.com"
                className="w-full h-9 px-3 rounded-[8px] border border-[#d6dfd8] text-[12.5px]"
              />
            </div>
            <div>
              <label className="block text-[11px] font-bold text-[#52655d] mb-1">
                앱 비밀번호 {(settings as any)?.email?.hasSmtpPass ? '(변경 시만 입력)' : '*'}
              </label>
              <input
                type="password"
                value={emailForm.smtpPass}
                onChange={(e) => setEmailForm({ ...emailForm, smtpPass: e.target.value })}
                placeholder={(settings as any)?.email?.hasSmtpPass ? '••••••••••••' : '앱 비밀번호 입력'}
                className="w-full h-9 px-3 rounded-[8px] border border-[#d6dfd8] text-[12.5px]"
              />
            </div>
          </div>
        ) : (
          <div>
            <label className="block text-[11px] font-bold text-[#52655d] mb-1">
              Resend API Key {(settings as any)?.email?.hasResendApiKey ? '(변경 시만 입력)' : '*'}
            </label>
            <input
              type="password"
              value={emailForm.resendApiKey}
              onChange={(e) => setEmailForm({ ...emailForm, resendApiKey: e.target.value })}
              placeholder="re_..."
              className="w-full h-9 px-3 rounded-[8px] border border-[#d6dfd8] text-[12.5px]"
            />
          </div>
        )}

        <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
          <div>
            <label className="block text-[11px] font-bold text-[#52655d] mb-1">발신자명</label>
            <input
              value={emailForm.fromName}
              onChange={(e) => setEmailForm({ ...emailForm, fromName: e.target.value })}
              placeholder="(주)라이프앤조이"
              className="w-full h-9 px-3 rounded-[8px] border border-[#d6dfd8] text-[12.5px]"
            />
          </div>
          <div>
            <label className="block text-[11px] font-bold text-[#52655d] mb-1">발신 이메일</label>
            <input
              type="email"
              value={emailForm.fromEmail}
              onChange={(e) => setEmailForm({ ...emailForm, fromEmail: e.target.value })}
              placeholder="lifenjoy0296@gmail.com"
              className="w-full h-9 px-3 rounded-[8px] border border-[#d6dfd8] text-[12.5px]"
            />
          </div>
          <div>
            <label className="block text-[11px] font-bold text-[#52655d] mb-1">회신 받을 이메일 (선택)</label>
            <input
              type="email"
              value={emailForm.replyTo}
              onChange={(e) => setEmailForm({ ...emailForm, replyTo: e.target.value })}
              placeholder="비우면 발신 이메일과 동일"
              className="w-full h-9 px-3 rounded-[8px] border border-[#d6dfd8] text-[12.5px]"
            />
          </div>
        </div>

        <div className="flex flex-wrap items-center justify-between gap-3 pt-2 border-t border-[#edf0eb]">
          <div className="flex items-center gap-2">
            <input
              type="email"
              value={testTo}
              onChange={(e) => setTestTo(e.target.value)}
              placeholder="테스트 수신 이메일 입력"
              className="h-9 px-3 rounded-[8px] border border-[#d6dfd8] text-[12.5px] w-60"
            />
            <button
              type="button"
              disabled={testingEmail}
              onClick={handleSendTest}
              className="adm-btn small h-9"
            >
              {testingEmail ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <Send className="w-3.5 h-3.5" />}
              테스트 메일 발송
            </button>
          </div>

          <div className="flex items-center gap-3">
            {emailSavedMsg && (
              <span className="text-[12px] font-bold text-[#1d6b4c] flex items-center gap-1">
                <CheckCircle2 className="w-4 h-4" /> {emailSavedMsg}
              </span>
            )}
            <button type="submit" disabled={savingEmail} className="adm-btn primary">
              {savingEmail ? <Loader2 className="w-4 h-4 animate-spin" /> : <Save className="w-4 h-4" />}
              메일 발송 설정 저장
            </button>
          </div>
        </div>

        {testResult && (
          <div
            className={`p-3 rounded-[9px] text-[12.5px] flex items-center gap-2 border ${
              testResult.ok
                ? 'bg-[#eaf6f0] border-[#b7dec9] text-[#19543c]'
                : 'bg-[#fef2f2] border-[#fecaca] text-[#991b1b]'
            }`}
          >
            {testResult.ok ? (
              <CheckCircle2 className="w-4 h-4 shrink-0" />
            ) : (
              <AlertCircle className="w-4 h-4 shrink-0" />
            )}
            {testResult.msg}
          </div>
        )}
      </form>
    </div>
  );
}
