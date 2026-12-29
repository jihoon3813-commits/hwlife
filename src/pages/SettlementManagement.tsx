import React, { useEffect, useMemo, useRef, useState } from 'react';
import { useMutation, useQuery } from 'convex/react';
import { api } from '../../convex/_generated/api';
import { Id } from '../../convex/_generated/dataModel';
import {
  Wallet,
  Plus,
  Trash2,
  Mail,
  Eye,
  Search,
  CheckCircle2,
  Clock,
  AlertTriangle,
  Building2,
  Users,
  Sliders,
  BookUser,
  History,
  FileSpreadsheet,
  Calendar,
  Loader2,
  ShieldCheck,
  ArrowRight,
  ChevronDown,
  ChevronUp,
  TrendingUp,
} from 'lucide-react';
import {
  SettlementProductType,
  SettlementScope,
  SettlementStatus,
  getProductDisplayName,
  getStatusLabel,
} from '../../convex/settlementCore';
import SettlementCreateModal from '../components/settlement/SettlementCreateModal';
import SettlementDetailModal from '../components/settlement/SettlementDetailModal';
import SettlementEmailModal from '../components/settlement/SettlementEmailModal';
import {
  ContactsAndEmailTab,
  PartnerConfigTab,
  ProductRulesTab,
} from '../components/settlement/SettlementConfigTabs';

interface SettlementManagementProps {
  sessionToken?: string;
  adminToken?: string;
  proxySubdomain?: string;
  userType: 'admin' | 'channel' | 'head_office';
  accountId?: string;
  channelName?: string;
}

type AdminTab =
  | 'upstream'
  | 'partner'
  | 'rules'
  | 'partner_config'
  | 'contacts'
  | 'history';

const ACTION_BADGE_MAP: Record<string, { label: string; cls: string }> = {
  statement_created: { label: '생성', cls: 'bg-[#edf5f0] text-[#19543c] border-[#cde3d6]' },
  statement_updated: { label: '수정', cls: 'bg-[#f1f5f9] text-[#334155] border-[#cbd5e1]' },
  statement_deleted: { label: '삭제', cls: 'bg-[#fef2f2] text-[#b91c1c] border-[#fecaca]' },
  payment_recorded: { label: '입금/지급', cls: 'bg-[#e6f4ec] text-[#14532d] border-[#a7d7bc]' },
  status_changed: { label: '상태변경', cls: 'bg-[#eff6ff] text-[#1d4ed8] border-[#bfdbfe]' },
  email_sent: { label: '메일성공', cls: 'bg-[#eff6ff] text-[#1e40af] border-[#bfdbfe]' },
  email_failed: { label: '메일실패', cls: 'bg-[#fef2f2] text-[#b91c1c] border-[#fecaca]' },
  email_test_sent: { label: '테스트메일', cls: 'bg-[#eff6ff] text-[#1e40af] border-[#bfdbfe]' },
  email_test_failed: { label: '테스트실패', cls: 'bg-[#fef2f2] text-[#b91c1c] border-[#fecaca]' },
  excel_downloaded: { label: '엑셀다운', cls: 'bg-[#faf5ea] text-[#8a6022] border-[#ebd9b4]' },
  rule_updated: { label: '기준변경', cls: 'bg-[#f4f3ff] text-[#5b21b6] border-[#ddd6fe]' },
  rule_deleted: { label: '기준삭제', cls: 'bg-[#fef2f2] text-[#b91c1c] border-[#fecaca]' },
  partner_config_updated: { label: '파트너설정', cls: 'bg-[#f0fdfa] text-[#0f766e] border-[#99f6e4]' },
  partner_config_deleted: { label: '파트너삭제', cls: 'bg-[#fef2f2] text-[#b91c1c] border-[#fecaca]' },
  contact_updated: { label: '주소록', cls: 'bg-[#f4f6f5] text-[#455a52] border-[#d6ded9]' },
  contact_deleted: { label: '주소록삭제', cls: 'bg-[#fef2f2] text-[#b91c1c] border-[#fecaca]' },
};

export default function SettlementManagement({
  sessionToken,
  adminToken,
  proxySubdomain,
  userType,
  accountId,
  channelName,
}: SettlementManagementProps) {
  const effectiveToken = adminToken || sessionToken || '';
  const isTuAccount = (accountId || '').trim().toLowerCase() === 'tu';
  const isAdmin = (userType === 'admin' || isTuAccount) && !proxySubdomain && Boolean(effectiveToken);

  const [activeTab, setActiveTab] = useState<AdminTab>(isAdmin ? 'upstream' : 'partner');
  const [partnerViewTab, setPartnerViewTab] = useState<'statements' | 'history'>('statements');
  const [showRuleBanner, setShowRuleBanner] = useState(true);

  // Filters
  const [productFilter, setProductFilter] = useState<'all' | SettlementProductType>('all');
  const [statusFilter, setStatusFilter] = useState<string>('all');
  const [partnerFilter, setPartnerFilter] = useState<string>('all');
  const [searchQuery, setSearchQuery] = useState('');
  const [historySearch, setHistorySearch] = useState('');
  const [historyActionFilter, setHistoryActionFilter] = useState('all');

  // Selection states
  const [selectedUpstreamIds, setSelectedUpstreamIds] = useState<string[]>([]);
  const [selectedPartnerStmtIds, setSelectedPartnerStmtIds] = useState<string[]>([]);
  const [selectedHistoryIds, setSelectedHistoryIds] = useState<string[]>([]);

  // Modals
  const [createModalScope, setCreateModalScope] = useState<SettlementScope | null>(null);
  const [detailSettlementId, setDetailSettlementId] = useState<Id<'settlements'> | null>(null);
  const [emailTargetSettlement, setEmailTargetSettlement] = useState<any | null>(null);

  const settings = useQuery(api.settings.get);
  const bootstrap = useQuery(
    api.settlements.getBootstrapData,
    effectiveToken
      ? {
          sessionToken: effectiveToken,
          proxySubdomain: proxySubdomain || undefined,
        }
      : 'skip'
  );

  const ensureDefaults = useMutation(api.settlements.ensureDefaults);
  const bulkDeleteSettlements = useMutation(api.settlements.bulkDeleteSettlements);
  const bulkDeleteHistories = useMutation(api.settlements.bulkDeleteHistories);
  const updateSettlementStatus = useMutation(api.settlements.updateSettlementStatus);

  const seededRef = useRef(false);
  useEffect(() => {
    if (
      isAdmin &&
      adminToken &&
      bootstrap &&
      bootstrap.productRules.length < 3 &&
      !seededRef.current
    ) {
      seededRef.current = true;
      void ensureDefaults({ adminToken });
    }
  }, [isAdmin, adminToken, bootstrap, ensureDefaults]);

  const filterStatements = (list: any[]) => {
    const q = searchQuery.trim().toLowerCase();
    return list.filter((s) => {
      if (productFilter !== 'all' && s.productType !== productFilter) return false;
      if (statusFilter !== 'all' && s.status !== statusFilter) return false;
      if (
        activeTab === 'partner' &&
        partnerFilter !== 'all' &&
        s.partnerSubdomain !== partnerFilter
      ) {
        return false;
      }
      if (!q) return true;
      return (
        s.title.toLowerCase().includes(q) ||
        s.statementNo.toLowerCase().includes(q) ||
        s.payerCompany.toLowerCase().includes(q) ||
        s.payeeCompany.toLowerCase().includes(q) ||
        (s.partnerName || '').toLowerCase().includes(q)
      );
    });
  };

  const upstreamList = useMemo(
    () => filterStatements(bootstrap?.upstreamSettlements || []),
    [bootstrap?.upstreamSettlements, productFilter, statusFilter, searchQuery]
  );

  const partnerStmtList = useMemo(
    () => filterStatements(bootstrap?.partnerSettlements || []),
    [bootstrap?.partnerSettlements, productFilter, statusFilter, partnerFilter, searchQuery, activeTab]
  );

  const filteredHistories = useMemo(() => {
    const list = bootstrap?.histories || [];
    const q = historySearch.trim().toLowerCase();
    return list.filter((h) => {
      if (historyActionFilter !== 'all' && h.actionType !== historyActionFilter) return false;
      if (!q) return true;
      return (
        h.title.toLowerCase().includes(q) ||
        h.detail.toLowerCase().includes(q) ||
        (h.statementNo || '').toLowerCase().includes(q) ||
        h.actor.toLowerCase().includes(q)
      );
    });
  }, [bootstrap?.histories, historySearch, historyActionFilter]);

  const computeKpis = (list: any[]) => {
    let totalAmount = 0;
    let completedAmount = 0;
    let pendingAmount = 0;
    let completedCount = 0;
    for (const s of list) {
      const amt = s.totalAmount || 0;
      totalAmount += amt;
      if (s.status === 'completed') {
        completedAmount += s.paidAmount ?? amt;
        completedCount++;
      } else {
        pendingAmount += amt - (s.status === 'partial' ? s.paidAmount || 0 : 0);
      }
    }
    const completionRate =
      totalAmount > 0 ? Math.min(100, Math.round((completedAmount / totalAmount) * 100)) : 0;
    return {
      totalAmount,
      completedAmount,
      pendingAmount,
      completedCount,
      totalCount: list.length,
      completionRate,
    };
  };

  const upstreamKpis = useMemo(
    () => computeKpis(bootstrap?.upstreamSettlements || []),
    [bootstrap?.upstreamSettlements]
  );
  const partnerKpis = useMemo(
    () => computeKpis(bootstrap?.partnerSettlements || []),
    [bootstrap?.partnerSettlements]
  );

  const renderStatusPill = (status: SettlementStatus, scope: SettlementScope) => {
    const label = getStatusLabel(status, scope);
    const tone =
      status === 'completed'
        ? 'green'
        : status === 'requested' || status === 'sent'
          ? 'blue'
          : status === 'partial'
            ? 'teal'
            : status === 'hold'
              ? 'orange'
              : 'gray';
    return <span className={`adm-pill ${tone} font-bold`}>{label}</span>;
  };

  const handleQuickMarkPaid = async (s: any) => {
    if (!adminToken) return;
    const today = new Date(Date.now() + 9 * 60 * 60 * 1000).toISOString().slice(0, 10);
    const verb = s.scope === 'upstream' ? '입금완료' : '지급완료';
    const inputDate = window.prompt(
      `${s.title}\n${verb} 처리할 날짜를 입력해 주세요 (YYYY-MM-DD):`,
      s.paidAt || today
    );
    if (!inputDate) return;
    await updateSettlementStatus({
      adminToken,
      settlementId: s._id,
      status: 'completed',
      paidAt: inputDate.trim(),
      paidAmount: s.netPayableAmount ?? s.totalAmount,
      syncItemsCompleted: true,
    });
  };

  const handleBulkDelete = async (scope: SettlementScope) => {
    if (!adminToken) return;
    const ids = scope === 'upstream' ? selectedUpstreamIds : selectedPartnerStmtIds;
    if (ids.length === 0) return;
    if (
      !window.confirm(
        `선택한 정산서 ${ids.length}건과 포함된 상세 내역을 모두 삭제하시겠습니까?`
      )
    ) {
      return;
    }
    await bulkDeleteSettlements({
      adminToken,
      ids: ids as Id<'settlements'>[],
    });
    if (scope === 'upstream') setSelectedUpstreamIds([]);
    else setSelectedPartnerStmtIds([]);
  };

  if (!effectiveToken) {
    return (
      <div className="adm-panel p-12 text-center">
        <AlertTriangle className="w-8 h-8 text-[#b99a61] mx-auto mb-3" />
        <h2 className="text-[16px] font-bold text-[#193f39]">세션 인증이 필요합니다</h2>
        <p className="text-[13px] text-[#7c8c84] mt-1">
          보안을 위해 정산관리는 로그인 세션 토큰이 필요합니다. 로그아웃 후 다시 로그인해 주세요.
        </p>
      </div>
    );
  }

  if (bootstrap === undefined) {
    return (
      <div className="adm-panel p-14 flex items-center justify-center gap-3">
        <Loader2 className="w-5 h-5 animate-spin text-[#295e52]" />
        <span className="text-[13.5px] font-semibold text-[#263d36]">
          정산관리 데이터를 불러오는 중입니다...
        </span>
      </div>
    );
  }

  // =========================================================================
  // 하위 파트너 전용 정산관리 화면
  // =========================================================================
  if (!bootstrap.isAdmin) {
    const myConfig = bootstrap.partnerConfigs[0];
    const myStatements = partnerStmtList;
    return (
      <div className="space-y-5">
        <div className="flex flex-wrap items-end justify-between gap-4">
          <div>
            <div className="flex items-center gap-2">
              <span className="adm-pill green font-bold">PARTNER SETTLEMENT</span>
              <span className="text-[12px] text-[#7a8b83]">
                {channelName || bootstrap.partnerSubdomain} 전용
              </span>
            </div>
            <h1 className="text-[24px] font-extrabold tracking-tight text-[#193f39] mt-1.5">
              내 정산관리
            </h1>
            <p className="text-[13px] text-[#6a7c74] mt-0.5">
              발행된 정산내역서와 지급 현황, 엑셀 다운로드 및 히스토리를 확인합니다.
            </p>
          </div>
          <div className="inline-flex rounded-[10px] bg-white p-1 border border-[#dfe5dd] shadow-[0_1px_2px_rgba(25,63,57,0.04)]">
            <button
              type="button"
              onClick={() => setPartnerViewTab('statements')}
              className={`px-3.5 py-2 rounded-[7px] text-[12.5px] font-bold transition-all cursor-pointer ${
                partnerViewTab === 'statements'
                  ? 'bg-[#193f39] text-white shadow-sm'
                  : 'text-[#52655d] hover:text-[#193f39]'
              }`}
            >
              내 정산내역서
              <span className="ml-1.5 opacity-80 tabular-nums">
                {bootstrap.partnerSettlements.length}
              </span>
            </button>
            <button
              type="button"
              onClick={() => setPartnerViewTab('history')}
              className={`px-3.5 py-2 rounded-[7px] text-[12.5px] font-bold transition-all cursor-pointer ${
                partnerViewTab === 'history'
                  ? 'bg-[#193f39] text-white shadow-sm'
                  : 'text-[#52655d] hover:text-[#193f39]'
              }`}
            >
              정산 히스토리
              <span className="ml-1.5 opacity-80 tabular-nums">{bootstrap.histories.length}</span>
            </button>
          </div>
        </div>

        {/* Partner Commission Banner */}
        {myConfig && (
          <div className="bg-white rounded-[14px] border border-[#d6e4dc] p-4 flex flex-wrap items-center justify-between gap-3 shadow-[0_1px_2px_rgba(25,63,57,0.03)]">
            <div className="flex items-center gap-3">
              <div className="w-10 h-10 rounded-[10px] bg-[#edf5f0] flex items-center justify-center shrink-0">
                <ShieldCheck className="w-5 h-5 text-[#295e52]" />
              </div>
              <div>
                <div className="text-[13px] font-extrabold text-[#193f39]">
                  {myConfig.partnerName} 적용 정산 기준
                </div>
                <div className="text-[12px] text-[#51675e] flex flex-wrap gap-x-4 gap-y-0.5 mt-0.5 tabular-nums">
                  {myConfig.enabledProducts?.includes('special299') && (
                    <span>
                      스페셜299:{' '}
                      <b className="text-[#193f39]">
                        구좌당 {(myConfig.special299PerAccount ?? 0).toLocaleString('ko-KR')}원
                      </b>
                    </span>
                  )}
                  {myConfig.enabledProducts?.includes('living144') && (
                    <span>
                      리빙144:{' '}
                      <b className="text-[#193f39]">
                        기본 {(myConfig.living144BaseAmount ?? 0).toLocaleString('ko-KR')}원
                      </b>
                    </span>
                  )}
                  {myConfig.enabledProducts?.includes('lg_subscribe') && (
                    <span>
                      LG가전구독:{' '}
                      <b className="text-[#193f39]">
                        총 구독료의 {myConfig.lgSubscribeRatePercent ?? 0}%
                      </b>
                    </span>
                  )}
                </div>
              </div>
            </div>
            {myConfig.bankAccount && (
              <div className="px-3 py-1.5 rounded-[8px] bg-[#f4f7f4] text-[12px] text-[#455c54]">
                지급 계좌:{' '}
                <b className="text-[#193f39]">
                  {[myConfig.bankName, myConfig.bankAccount, myConfig.bankHolder]
                    .filter(Boolean)
                    .join(' ')}
                </b>
              </div>
            )}
          </div>
        )}

        {/* KPI Cards */}
        <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
          <div className="bg-white rounded-[14px] border border-[#e2e8e0] p-5 shadow-[0_1px_2px_rgba(25,63,57,0.03)]">
            <div className="text-[11.5px] font-bold text-[#75867e]">총 정산 내역 금액</div>
            <div className="text-[24px] font-extrabold text-[#193f39] mt-2 tabular-nums tracking-tight">
              {partnerKpis.totalAmount.toLocaleString('ko-KR')}
              <span className="text-[14px] font-semibold text-[#6e8077] ml-1">원</span>
            </div>
            <div className="text-[11.5px] text-[#7c8c84] mt-1 tabular-nums">
              전체 {partnerKpis.totalCount}건 · 완료율 {partnerKpis.completionRate}%
            </div>
          </div>
          <div className="bg-white rounded-[14px] border border-[#e2e8e0] p-5 shadow-[0_1px_2px_rgba(25,63,57,0.03)]">
            <div className="text-[11.5px] font-bold text-[#75867e]">지급 완료 금액</div>
            <div className="text-[24px] font-extrabold text-[#176143] mt-2 tabular-nums tracking-tight">
              {partnerKpis.completedAmount.toLocaleString('ko-KR')}
              <span className="text-[14px] font-semibold text-[#559075] ml-1">원</span>
            </div>
            <div className="text-[11.5px] text-[#7c8c84] mt-1 tabular-nums">
              완료 {partnerKpis.completedCount}건
            </div>
          </div>
          <div className="bg-white rounded-[14px] border border-[#e2e8e0] p-5 shadow-[0_1px_2px_rgba(25,63,57,0.03)]">
            <div className="text-[11.5px] font-bold text-[#75867e]">지급 예정 / 대기 금액</div>
            <div className="text-[24px] font-extrabold text-[#946218] mt-2 tabular-nums tracking-tight">
              {partnerKpis.pendingAmount.toLocaleString('ko-KR')}
              <span className="text-[14px] font-semibold text-[#b38945] ml-1">원</span>
            </div>
            <div className="text-[11.5px] text-[#7c8c84] mt-1 tabular-nums">
              진행중 {partnerKpis.totalCount - partnerKpis.completedCount}건
            </div>
          </div>
        </div>

        {partnerViewTab === 'statements' ? (
          <div className="bg-white rounded-[14px] border border-[#e2e8e0] shadow-[0_1px_2px_rgba(25,63,57,0.03)] overflow-hidden">
            <div className="px-5 py-3.5 border-b border-[#edf1ec] flex flex-wrap items-center gap-2.5 bg-[#fbfcfa]">
              <div className="flex flex-wrap gap-1.5">
                {(['all', 'special299', 'living144', 'lg_subscribe'] as const).map((pt) => (
                  <button
                    key={pt}
                    type="button"
                    onClick={() => setProductFilter(pt)}
                    className={`px-3 py-1.5 rounded-full text-[12px] font-bold border transition-colors cursor-pointer ${
                      productFilter === pt
                        ? 'bg-[#193f39] text-white border-[#193f39]'
                        : 'bg-white text-[#4b5f57] border-[#dce3dc] hover:border-[#295e52]'
                    }`}
                  >
                    {pt === 'all' ? '전체' : getProductDisplayName(pt)}
                  </button>
                ))}
              </div>
              <div className="relative ml-auto w-full sm:w-64">
                <Search className="w-4 h-4 text-[#8a9890] absolute left-3 top-1/2 -translate-y-1/2" />
                <input
                  value={searchQuery}
                  onChange={(e) => setSearchQuery(e.target.value)}
                  placeholder="정산번호, 제목 검색..."
                  className="w-full h-9 pl-9 pr-3 rounded-[8px] border border-[#d6dfd8] bg-white text-[12.5px] focus:outline-none focus:border-[#295e52]"
                />
              </div>
            </div>

            <div className="overflow-x-auto">
              <table className="w-full text-left border-collapse text-[12.5px]">
                <thead className="bg-[#f4f7f4] text-[#495e56] border-b border-[#e3e9e2] text-[11.5px]">
                  <tr>
                    <th className="px-5 py-3 font-bold">문서번호 / 제목</th>
                    <th className="px-4 py-3 font-bold">상품구분</th>
                    <th className="px-4 py-3 font-bold">정산 대상 기간</th>
                    <th className="px-4 py-3 text-center font-bold">건수</th>
                    <th className="px-4 py-3 text-right font-bold">총 정산금액</th>
                    <th className="px-4 py-3 font-bold">지급예정일</th>
                    <th className="px-4 py-3 text-center font-bold">지급상태</th>
                    <th className="px-4 py-3 text-center font-bold">상세</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[#eff2ee]">
                  {myStatements.length === 0 ? (
                    <tr>
                      <td colSpan={8} className="py-16 text-center text-[#86938c]">
                        <FileSpreadsheet className="w-8 h-8 text-[#c2cec7] mx-auto mb-2" />
                        발행된 정산내역서가 아직 없습니다.
                      </td>
                    </tr>
                  ) : (
                    myStatements.map((s) => (
                      <tr key={s._id} className="hover:bg-[#f8fbf9] transition-colors">
                        <td className="px-5 py-3.5">
                          <div className="text-[11px] text-[#7a8b83] font-mono">{s.statementNo}</div>
                          <button
                            type="button"
                            onClick={() => setDetailSettlementId(s._id)}
                            className="font-bold text-[#193f39] hover:text-[#295e52] hover:underline text-left cursor-pointer mt-0.5"
                          >
                            {s.title}
                          </button>
                        </td>
                        <td className="px-4 py-3.5">
                          <span className="adm-pill green">{getProductDisplayName(s.productType)}</span>
                        </td>
                        <td className="px-4 py-3.5 text-[#4d6159] tabular-nums">
                          {s.periodStart} ~ {s.periodEnd}
                        </td>
                        <td className="px-4 py-3.5 text-center font-semibold tabular-nums">
                          {s.itemCount}건
                        </td>
                        <td className="px-4 py-3.5 text-right font-extrabold text-[#193f39] tabular-nums">
                          {s.totalAmount.toLocaleString('ko-KR')}원
                        </td>
                        <td className="px-4 py-3.5 tabular-nums">
                          <div className="font-semibold text-[#2a423a]">{s.scheduledPayDate}</div>
                          {s.holidayAdjustedNote && (
                            <div className="text-[10.5px] text-[#946218]">직전 영업일 보정</div>
                          )}
                        </td>
                        <td className="px-4 py-3.5 text-center">
                          {renderStatusPill(s.status, 'partner')}
                          {s.paidAt && (
                            <div className="text-[11px] text-[#52655d] mt-0.5 tabular-nums">
                              {s.paidAt}
                            </div>
                          )}
                        </td>
                        <td className="px-4 py-3.5 text-center">
                          <button
                            type="button"
                            onClick={() => setDetailSettlementId(s._id)}
                            className="adm-btn small primary"
                          >
                            <Eye className="w-3.5 h-3.5" /> 상세 · 엑셀
                          </button>
                        </td>
                      </tr>
                    ))
                  )}
                </tbody>
              </table>
            </div>
          </div>
        ) : (
          <div className="bg-white rounded-[14px] border border-[#e2e8e0] p-5 shadow-[0_1px_2px_rgba(25,63,57,0.03)]">
            {bootstrap.histories.length === 0 ? (
              <div className="py-12 text-center text-[#86938c]">기록된 정산 히스토리가 없습니다.</div>
            ) : (
              <div className="space-y-2.5">
                {bootstrap.histories.map((h) => (
                  <div
                    key={h._id}
                    className="p-3.5 rounded-[10px] bg-[#f8faf8] border border-[#e7ece6] flex items-start justify-between gap-4 text-[12.5px]"
                  >
                    <div>
                      <div className="font-bold text-[#193f39]">{h.title}</div>
                      <div className="text-[#5a6d65] mt-0.5">{h.detail}</div>
                    </div>
                    <div className="text-right text-[11px] text-[#7c8c84] shrink-0 tabular-nums">
                      <span className="inline-flex px-1.5 py-0.5 rounded bg-white border border-[#e0e6e0] text-[#455a52] font-semibold">
                        {h.actor}
                      </span>
                      <div className="mt-1">
                        {new Date(h.createdAt + 9 * 60 * 60 * 1000)
                          .toISOString()
                          .replace('T', ' ')
                          .slice(0, 16)}
                      </div>
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>
        )}

        {detailSettlementId && (
          <SettlementDetailModal
            settlementId={detailSettlementId}
            sessionToken={effectiveToken}
            proxySubdomain={proxySubdomain}
            isAdmin={false}
            footer={settings?.footer}
            onClose={() => setDetailSettlementId(null)}
            onOpenEmail={() => {}}
          />
        )}
      </div>
    );
  }

  // =========================================================================
  // 총괄 어드민 통합 정산관리 화면
  // =========================================================================
  const renderStatementsSection = (scope: SettlementScope) => {
    const list = scope === 'upstream' ? upstreamList : partnerStmtList;
    const selectedIds = scope === 'upstream' ? selectedUpstreamIds : selectedPartnerStmtIds;
    const setSelectedIds =
      scope === 'upstream' ? setSelectedUpstreamIds : setSelectedPartnerStmtIds;
    const kpis = scope === 'upstream' ? upstreamKpis : partnerKpis;
    const isUpstream = scope === 'upstream';

    return (
      <div className="space-y-4">
        {/* Refined KPI Cards */}
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
          <div className="bg-white rounded-[14px] border border-[#e2e8e0] p-5 shadow-[0_1px_2px_rgba(25,63,57,0.03)] flex flex-col justify-between">
            <div className="flex items-center justify-between">
              <span className="text-[11.5px] font-bold text-[#75867e]">
                {isUpstream ? '총 정산요청 금액' : '총 파트너 정산 금액'}
              </span>
              <span className="w-8 h-8 rounded-[9px] bg-[#edf3ef] flex items-center justify-center">
                <Wallet className="w-4 h-4 text-[#295e52]" />
              </span>
            </div>
            <div className="mt-3">
              <div className="text-[23px] font-extrabold text-[#193f39] tabular-nums tracking-tight leading-none">
                {kpis.totalAmount.toLocaleString('ko-KR')}
                <span className="text-[13px] font-semibold text-[#75867e] ml-1">원</span>
              </div>
              <div className="text-[11.5px] text-[#7c8c84] mt-2 tabular-nums">
                전체 정산서 <b className="text-[#3e544c]">{kpis.totalCount}건</b>
              </div>
            </div>
          </div>

          <div className="bg-white rounded-[14px] border border-[#e2e8e0] p-5 shadow-[0_1px_2px_rgba(25,63,57,0.03)] flex flex-col justify-between">
            <div className="flex items-center justify-between">
              <span className="text-[11.5px] font-bold text-[#75867e]">
                {isUpstream ? '입금 완료 금액' : '지급 완료 금액'}
              </span>
              <span className="w-8 h-8 rounded-[9px] bg-[#e7f5ed] flex items-center justify-center">
                <CheckCircle2 className="w-4 h-4 text-[#176143]" />
              </span>
            </div>
            <div className="mt-3">
              <div className="text-[23px] font-extrabold text-[#176143] tabular-nums tracking-tight leading-none">
                {kpis.completedAmount.toLocaleString('ko-KR')}
                <span className="text-[13px] font-semibold text-[#4c8d71] ml-1">원</span>
              </div>
              <div className="mt-2.5 flex items-center gap-2">
                <div className="flex-1 h-1.5 rounded-full bg-[#e8efeb] overflow-hidden">
                  <div
                    className="h-full rounded-full bg-[#1f7a53] transition-all"
                    style={{ width: `${kpis.completionRate}%` }}
                  />
                </div>
                <span className="text-[11px] font-bold text-[#176143] tabular-nums">
                  {kpis.completionRate}%
                </span>
              </div>
            </div>
          </div>

          <div className="bg-white rounded-[14px] border border-[#e2e8e0] p-5 shadow-[0_1px_2px_rgba(25,63,57,0.03)] flex flex-col justify-between">
            <div className="flex items-center justify-between">
              <span className="text-[11.5px] font-bold text-[#75867e]">
                {isUpstream ? '미수 / 입금대기' : '미지급 / 지급대기'}
              </span>
              <span className="w-8 h-8 rounded-[9px] bg-[#faf2e4] flex items-center justify-center">
                <Clock className="w-4 h-4 text-[#946218]" />
              </span>
            </div>
            <div className="mt-3">
              <div className="text-[23px] font-extrabold text-[#946218] tabular-nums tracking-tight leading-none">
                {kpis.pendingAmount.toLocaleString('ko-KR')}
                <span className="text-[13px] font-semibold text-[#b38945] ml-1">원</span>
              </div>
              <div className="text-[11.5px] text-[#7c8c84] mt-2 tabular-nums">
                진행중{' '}
                <b className="text-[#946218]">{kpis.totalCount - kpis.completedCount}건</b>
              </div>
            </div>
          </div>

          <div className="rounded-[14px] bg-[#193f39] text-white p-5 shadow-[0_6px_18px_-8px_rgba(25,63,57,0.5)] flex flex-col justify-between">
            <div className="flex items-center justify-between">
              <span className="text-[11.5px] font-bold text-[#a8c0b5]">빠른 정산서 생성</span>
              <TrendingUp className="w-4 h-4 text-[#d8bd86]" />
            </div>
            <p className="text-[12px] text-[#d5e3dc] leading-relaxed my-2">
              {isUpstream
                ? 'CRM 완료 건을 자동 집계해 원청 정산요청서를 생성합니다.'
                : '파트너별 수당 기준을 자동 적용해 내역서를 생성합니다.'}
            </p>
            <button
              type="button"
              onClick={() => setCreateModalScope(scope)}
              className="w-full h-9 rounded-[9px] bg-[#b99a61] hover:bg-[#a88950] text-white text-[12.5px] font-bold flex items-center justify-center gap-1.5 transition-colors cursor-pointer"
            >
              <Plus className="w-4 h-4" />
              {isUpstream ? '새 정산요청서 작성' : '새 파트너 내역서 작성'}
            </button>
          </div>
        </div>

        {/* Collapsible Product Rule Strip (Upstream only) */}
        {isUpstream && (
          <div className="bg-white rounded-[14px] border border-[#e2e8e0] overflow-hidden shadow-[0_1px_2px_rgba(25,63,57,0.03)]">
            <button
              type="button"
              onClick={() => setShowRuleBanner((v) => !v)}
              className="w-full px-5 py-2.5 flex items-center justify-between hover:bg-[#f9faf8] transition-colors cursor-pointer"
            >
              <span className="text-[12px] font-bold text-[#2f473e] flex items-center gap-2">
                <Sliders className="w-3.5 h-3.5 text-[#295e52]" />
                상품별 원청 정산 기준 요약
                <span className="text-[11px] font-normal text-[#7e8f87]">
                  (스페셜299 · 리빙144 · LG가전구독)
                </span>
              </span>
              {showRuleBanner ? (
                <ChevronUp className="w-4 h-4 text-[#7c8c84]" />
              ) : (
                <ChevronDown className="w-4 h-4 text-[#7c8c84]" />
              )}
            </button>

            {showRuleBanner && (
              <div className="grid grid-cols-1 md:grid-cols-3 divide-y md:divide-y-0 md:divide-x divide-[#edf1ec] border-t border-[#edf1ec] text-[12px]">
                <div className="px-5 py-3.5 space-y-1">
                  <div className="flex items-center justify-between gap-2">
                    <span className="font-extrabold text-[#193f39]">1. 스페셜299</span>
                    <span className="adm-pill green">월 1회 · 익월 15일</span>
                  </div>
                  <div className="text-[#566a62] flex items-center gap-1 flex-wrap">
                    <span>(주)티유디지털</span>
                    <ArrowRight className="w-3 h-3 text-[#8ea097]" />
                    <span>(주)라이프앤조이</span>
                    <span className="text-[#8a9891]">· 배송완료일</span>
                  </div>
                  <div className="text-[#295e52] font-bold">
                    구좌당 480,000원(VAT포함) / 매트리스 별도
                  </div>
                </div>

                <div className="px-5 py-3.5 space-y-1">
                  <div className="flex items-center justify-between gap-2">
                    <span className="font-extrabold text-[#193f39]">2. 리빙144(신한카드)</span>
                    <span className="adm-pill blue">월 2회 · 말일/익월 15일</span>
                  </div>
                  <div className="text-[#566a62] flex items-center gap-1 flex-wrap">
                    <span>(주)티유디지털</span>
                    <ArrowRight className="w-3 h-3 text-[#8ea097]" />
                    <span>(주)베스트원서브</span>
                    <span className="text-[#8a9891]">· 신규접수일</span>
                  </div>
                  <div className="text-[#295e52] font-bold">
                    결합제품별 설정 (기본 1,950,000원 · VAT포함)
                  </div>
                </div>

                <div className="px-5 py-3.5 space-y-1">
                  <div className="flex items-center justify-between gap-2">
                    <span className="font-extrabold text-[#193f39]">3. LG가전구독</span>
                    <span className="adm-pill teal">월 1회 · 익월 20일</span>
                  </div>
                  <div className="text-[#566a62] flex items-center gap-1 flex-wrap">
                    <span>(주)LG전자</span>
                    <ArrowRight className="w-3 h-3 text-[#8ea097]" />
                    <span>(주)라이프앤조이</span>
                    <span className="text-[#8a9891]">· 설치완료일</span>
                  </div>
                  <div className="text-[#295e52] font-bold">
                    총 구독료 약 9% (파트너별 % 별도 설정)
                  </div>
                </div>
              </div>
            )}
          </div>
        )}

        {/* Main List Card */}
        <div className="bg-white rounded-[14px] border border-[#e2e8e0] shadow-[0_1px_2px_rgba(25,63,57,0.03)] overflow-hidden">
          {/* Toolbar */}
          <div className="px-5 py-3.5 border-b border-[#edf1ec] flex flex-wrap items-center gap-2.5 bg-[#fbfcfa]">
            <div className="flex flex-wrap gap-1.5">
              {(['all', 'special299', 'living144', 'lg_subscribe'] as const).map((pt) => (
                <button
                  key={pt}
                  type="button"
                  onClick={() => setProductFilter(pt)}
                  className={`px-3 py-1.5 rounded-full text-[12px] font-bold border transition-colors cursor-pointer ${
                    productFilter === pt
                      ? 'bg-[#193f39] text-white border-[#193f39]'
                      : 'bg-white text-[#4b5f57] border-[#dce3dc] hover:border-[#295e52]'
                  }`}
                >
                  {pt === 'all' ? '전체' : getProductDisplayName(pt)}
                </button>
              ))}
            </div>

            {!isUpstream && (
              <select
                value={partnerFilter}
                onChange={(e) => setPartnerFilter(e.target.value)}
                className="h-9 px-3 rounded-[8px] border border-[#d6dfd8] text-[12.5px] bg-white font-medium text-[#2b423b]"
              >
                <option value="all">전체 파트너</option>
                {bootstrap.channels.map((ch) => (
                  <option key={ch._id} value={ch.subdomain}>
                    {ch.channelName} ({ch.subdomain})
                  </option>
                ))}
              </select>
            )}

            <select
              value={statusFilter}
              onChange={(e) => setStatusFilter(e.target.value)}
              className="h-9 px-3 rounded-[8px] border border-[#d6dfd8] text-[12.5px] bg-white font-medium text-[#2b423b]"
            >
              <option value="all">전체 상태</option>
              <option value="draft">작성중</option>
              <option value={isUpstream ? 'requested' : 'sent'}>
                {isUpstream ? '정산요청완료' : '내역서발송'}
              </option>
              <option value="partial">{isUpstream ? '일부입금' : '일부지급'}</option>
              <option value="completed">{isUpstream ? '입금완료' : '지급완료'}</option>
              <option value="hold">보류</option>
            </select>

            <div className="relative flex-1 min-w-[200px]">
              <Search className="w-4 h-4 text-[#8a9890] absolute left-3 top-1/2 -translate-y-1/2" />
              <input
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                placeholder="문서번호, 제목, 업체/파트너 검색..."
                className="w-full h-9 pl-9 pr-3 rounded-[8px] border border-[#d6dfd8] bg-white text-[12.5px] focus:outline-none focus:border-[#295e52]"
              />
            </div>

            {selectedIds.length > 0 && (
              <button
                type="button"
                onClick={() => handleBulkDelete(scope)}
                className="adm-btn small danger"
              >
                <Trash2 className="w-3.5 h-3.5" /> 선택 삭제 ({selectedIds.length})
              </button>
            )}
          </div>

          {/* Table */}
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse text-[12.5px]">
              <thead className="bg-[#f4f7f4] text-[#495e56] border-b border-[#e3e9e2] text-[11.5px]">
                <tr>
                  <th className="px-4 py-3 w-10 text-center">
                    <input
                      type="checkbox"
                      checked={list.length > 0 && selectedIds.length === list.length}
                      onChange={() =>
                        setSelectedIds(
                          selectedIds.length === list.length
                            ? []
                            : list.map((s) => String(s._id))
                        )
                      }
                    />
                  </th>
                  <th className="px-3 py-3 font-bold">문서번호 / 제목</th>
                  <th className="px-3 py-3 font-bold">상품</th>
                  <th className="px-3 py-3 font-bold">지급 → 수령</th>
                  <th className="px-3 py-3 font-bold">대상 기간 / 예정일</th>
                  <th className="px-3 py-3 text-center font-bold">건수</th>
                  <th className="px-3 py-3 text-right font-bold">총 정산금액</th>
                  <th className="px-3 py-3 text-center font-bold">
                    {isUpstream ? '입금상태' : '지급상태'}
                  </th>
                  <th className="px-3 py-3 text-center font-bold">메일발송</th>
                  <th className="px-4 py-3 text-center font-bold">작업</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#eff2ee]">
                {list.length === 0 ? (
                  <tr>
                    <td colSpan={10} className="py-16 text-center text-[#86938c]">
                      <FileSpreadsheet className="w-9 h-9 text-[#c4d0c9] mx-auto mb-2.5" />
                      <div className="font-semibold text-[#4a5e56] text-[13.5px]">
                        등록된 {isUpstream ? '원청 정산요청서' : '하위 파트너 정산내역서'}가 없습니다
                      </div>
                      <p className="text-[12px] text-[#86938c] mt-1">
                        상단 또는 아래 버튼으로 첫 정산서를 생성해 보세요.
                      </p>
                      <div className="mt-4">
                        <button
                          type="button"
                          onClick={() => setCreateModalScope(scope)}
                          className="adm-btn small primary"
                        >
                          <Plus className="w-3.5 h-3.5" /> 첫 정산서 생성하기
                        </button>
                      </div>
                    </td>
                  </tr>
                ) : (
                  list.map((s) => {
                    const isSelected = selectedIds.includes(String(s._id));
                    return (
                      <tr
                        key={s._id}
                        className={`transition-colors ${
                          isSelected ? 'bg-[#eff6f2]' : 'hover:bg-[#f8fbf9]'
                        }`}
                      >
                        <td className="px-4 py-3.5 text-center">
                          <input
                            type="checkbox"
                            checked={isSelected}
                            onChange={(e) => {
                              const id = String(s._id);
                              setSelectedIds((prev) =>
                                e.target.checked ? [...prev, id] : prev.filter((x) => x !== id)
                              );
                            }}
                          />
                        </td>
                        <td className="px-3 py-3.5">
                          <div className="text-[11px] font-mono text-[#7c8c84]">
                            {s.statementNo}
                          </div>
                          <button
                            type="button"
                            onClick={() => setDetailSettlementId(s._id)}
                            className="font-bold text-[#193f39] hover:text-[#295e52] hover:underline text-left cursor-pointer mt-0.5"
                          >
                            {s.title}
                          </button>
                        </td>
                        <td className="px-3 py-3.5 whitespace-nowrap">
                          <span className="adm-pill green">
                            {getProductDisplayName(s.productType)}
                          </span>
                          {s.productType === 'living144' && (
                            <div className="text-[10.5px] text-[#6d7f77] font-semibold mt-0.5 pl-1">
                              {s.round}회차
                            </div>
                          )}
                        </td>
                        <td className="px-3 py-3.5 text-[12px] whitespace-nowrap">
                          <div className="font-semibold text-[#233a33]">{s.payerCompany}</div>
                          <div className="text-[#72847c] text-[11.5px]">→ {s.payeeCompany}</div>
                        </td>
                        <td className="px-3 py-3.5 text-[12px] tabular-nums whitespace-nowrap">
                          <div className="text-[#5a6d65]">
                            {s.periodStart} ~ {s.periodEnd}
                          </div>
                          <div className="font-bold text-[#193f39] flex items-center gap-1 mt-0.5 text-[11.5px]">
                            <Calendar className="w-3 h-3 text-[#295e52]" />
                            예정 {s.scheduledPayDate}
                          </div>
                        </td>
                        <td className="px-3 py-3.5 text-center font-semibold tabular-nums whitespace-nowrap">
                          {s.itemCount}건
                        </td>
                        <td className="px-3 py-3.5 text-right whitespace-nowrap tabular-nums">
                          <div className="font-extrabold text-[#193f39] text-[13.5px]">
                            {s.totalAmount.toLocaleString('ko-KR')}원
                          </div>
                          <div className="text-[10.5px] text-[#83928a]">
                            {s.vatIncluded ? 'VAT포함' : 'VAT별도'}
                          </div>
                        </td>
                        <td className="px-3 py-3.5 text-center whitespace-nowrap">
                          <div>{renderStatusPill(s.status, scope)}</div>
                          {s.paidAt ? (
                            <div className="text-[11px] font-semibold text-[#176143] mt-0.5 tabular-nums">
                              {s.paidAt}
                            </div>
                          ) : (
                            <button
                              type="button"
                              onClick={() => handleQuickMarkPaid(s)}
                              className="mt-1 text-[10.5px] text-[#295e52] font-bold hover:underline cursor-pointer"
                            >
                              + {isUpstream ? '입금 기록' : '지급 기록'}
                            </button>
                          )}
                        </td>
                        <td className="px-3 py-3.5 text-center whitespace-nowrap">
                          {(s.emailSentCount || 0) > 0 ? (
                            <div>
                              <span className="adm-pill blue">{s.emailSentCount}회</span>
                              {s.lastEmailSentAt && (
                                <div className="text-[10.5px] text-[#7c8c84] mt-0.5 tabular-nums">
                                  {new Date(s.lastEmailSentAt + 9 * 60 * 60 * 1000)
                                    .toISOString()
                                    .slice(5, 16)
                                    .replace('T', ' ')}
                                </div>
                              )}
                            </div>
                          ) : (
                            <span className="text-[11px] text-[#98a59e]">미발송</span>
                          )}
                        </td>
                        <td className="px-4 py-3.5 whitespace-nowrap">
                          <div className="flex items-center justify-center gap-1.5">
                            <button
                              type="button"
                              onClick={() => setDetailSettlementId(s._id)}
                              className="h-8 px-2.5 rounded-[8px] bg-[#f1f5f2] hover:bg-[#e1ebe4] text-[#193f39] text-[11.5px] font-bold inline-flex items-center gap-1 transition-colors cursor-pointer"
                              title="상세 보기 / 상태관리 / 엑셀 다운로드"
                            >
                              <Eye className="w-3.5 h-3.5" />
                              보기
                            </button>
                            <button
                              type="button"
                              onClick={() => setEmailTargetSettlement(s)}
                              className="h-8 w-8 rounded-[8px] bg-[#faf2e4] hover:bg-[#f2e2c6] text-[#8a6022] inline-flex items-center justify-center transition-colors cursor-pointer"
                              title="이메일 발송 (엑셀 첨부)"
                            >
                              <Mail className="w-3.5 h-3.5" />
                            </button>
                          </div>
                        </td>
                      </tr>
                    );
                  })
                )}
              </tbody>
            </table>
          </div>
        </div>
      </div>
    );
  };

  const navTabs: Array<{ id: AdminTab; label: string; count?: number; icon: any }> = [
    {
      id: 'upstream',
      label: '원청 정산요청서',
      count: bootstrap.upstreamSettlements.length,
      icon: Building2,
    },
    {
      id: 'partner',
      label: '하위 파트너 내역서',
      count: bootstrap.partnerSettlements.length,
      icon: Users,
    },
    { id: 'rules', label: '상품별 기준 · 특수단가', icon: Sliders },
    {
      id: 'partner_config',
      label: '파트너별 정산 설정',
      count: bootstrap.partnerConfigs.length,
      icon: CheckCircle2,
    },
    {
      id: 'contacts',
      label: '메일 주소록 · 발송설정',
      count: bootstrap.contacts.length,
      icon: BookUser,
    },
    {
      id: 'history',
      label: '전체 히스토리',
      count: bootstrap.histories.length,
      icon: History,
    },
  ];

  return (
    <div className="space-y-5">
      {/* Clean Page Header */}
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <div className="flex items-center gap-2">
            <span className="adm-pill green font-bold">SETTLEMENT CENTER</span>
            <span className="text-[12px] text-[#7a8b83]">
              스페셜299 · 리빙144(신한카드) · LG가전구독
            </span>
          </div>
          <h1 className="text-[24px] font-extrabold tracking-tight text-[#193f39] mt-1.5 flex items-center gap-2.5">
            <span className="w-9 h-9 rounded-[10px] bg-[#193f39] text-white inline-flex items-center justify-center shadow-sm">
              <Wallet className="w-5 h-5" />
            </span>
            정산관리
          </h1>
          <p className="text-[13px] text-[#6a7c74] mt-1">
            원청 정산요청서, 하위 파트너 정산내역서, 엑셀 첨부 이메일 발송 및 변경 이력을 통합 관리합니다.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={() => setCreateModalScope('upstream')}
            className="adm-btn primary"
          >
            <FileSpreadsheet className="w-4 h-4" /> 원청 정산요청서 생성
          </button>
          <button
            type="button"
            onClick={() => setCreateModalScope('partner')}
            className="adm-btn"
          >
            <Users className="w-4 h-4" /> 파트너 내역서 생성
          </button>
        </div>
      </div>

      {/* Unified Horizontal Tab Bar */}
      <div className="bg-white rounded-[12px] border border-[#e2e8e0] p-1.5 flex flex-wrap gap-1 shadow-[0_1px_2px_rgba(25,63,57,0.03)]">
        {navTabs.map((t) => {
          const Icon = t.icon;
          const active = activeTab === t.id;
          return (
            <button
              key={t.id}
              type="button"
              onClick={() => setActiveTab(t.id)}
              className={`px-3.5 py-2 rounded-[8px] text-[12.5px] font-bold flex items-center gap-1.5 transition-all cursor-pointer ${
                active
                  ? 'bg-[#193f39] text-white shadow-sm'
                  : 'text-[#4e635a] hover:bg-[#f2f6f3] hover:text-[#193f39]'
              }`}
            >
              <Icon className="w-3.5 h-3.5" />
              <span>{t.label}</span>
              {t.count !== undefined && (
                <span
                  className={`ml-0.5 px-1.5 py-0.5 rounded-full text-[10.5px] font-bold tabular-nums leading-none ${
                    active ? 'bg-white/18 text-white' : 'bg-[#edf2ee] text-[#3a5249]'
                  }`}
                >
                  {t.count}
                </span>
              )}
            </button>
          );
        })}
      </div>

      {/* Tab Contents */}
      {activeTab === 'upstream' && renderStatementsSection('upstream')}
      {activeTab === 'partner' && renderStatementsSection('partner')}

      {activeTab === 'rules' && adminToken && (
        <ProductRulesTab
          adminToken={adminToken}
          productRules={bootstrap.productRules}
          specialRates={bootstrap.specialRates}
        />
      )}

      {activeTab === 'partner_config' && adminToken && (
        <PartnerConfigTab
          adminToken={adminToken}
          channels={bootstrap.channels}
          partnerConfigs={bootstrap.partnerConfigs}
          specialRates={bootstrap.specialRates}
        />
      )}

      {activeTab === 'contacts' && adminToken && (
        <ContactsAndEmailTab
          adminToken={adminToken}
          contacts={bootstrap.contacts}
          channels={bootstrap.channels}
        />
      )}

      {activeTab === 'history' && adminToken && (
        <div className="bg-white rounded-[14px] border border-[#e2e8e0] shadow-[0_1px_2px_rgba(25,63,57,0.03)] overflow-hidden">
          <div className="px-5 py-3.5 border-b border-[#edf1ec] flex flex-wrap items-center gap-2.5 bg-[#fbfcfa]">
            <div className="relative flex-1 min-w-[220px]">
              <Search className="w-4 h-4 text-[#8a9890] absolute left-3 top-1/2 -translate-y-1/2" />
              <input
                value={historySearch}
                onChange={(e) => setHistorySearch(e.target.value)}
                placeholder="문서번호, 내용, 작업자 검색..."
                className="w-full h-9 pl-9 pr-3 rounded-[8px] border border-[#d6dfd8] bg-white text-[12.5px] focus:outline-none focus:border-[#295e52]"
              />
            </div>
            <select
              value={historyActionFilter}
              onChange={(e) => setHistoryActionFilter(e.target.value)}
              className="h-9 px-3 rounded-[8px] border border-[#d6dfd8] text-[12.5px] bg-white font-medium text-[#2b423b]"
            >
              <option value="all">전체 활동 유형</option>
              <option value="statement_created">정산서 생성</option>
              <option value="payment_recorded">입금/지급 완료</option>
              <option value="status_changed">상태 변경</option>
              <option value="email_sent">이메일 발송 성공</option>
              <option value="email_failed">이메일 발송 실패</option>
              <option value="excel_downloaded">엑셀 다운로드</option>
              <option value="rule_updated">단가/기준 변경</option>
              <option value="partner_config_updated">파트너 설정 변경</option>
              <option value="statement_deleted">정산서 삭제</option>
            </select>
            {selectedHistoryIds.length > 0 && (
              <button
                type="button"
                onClick={async () => {
                  if (
                    !window.confirm(
                      `선택한 히스토리 ${selectedHistoryIds.length}건을 삭제하시겠습니까?`
                    )
                  )
                    return;
                  await bulkDeleteHistories({
                    adminToken,
                    ids: selectedHistoryIds as Id<'settlement_histories'>[],
                  });
                  setSelectedHistoryIds([]);
                }}
                className="adm-btn small danger"
              >
                <Trash2 className="w-3.5 h-3.5" /> 선택 삭제 ({selectedHistoryIds.length})
              </button>
            )}
          </div>

          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse text-[12.5px]">
              <thead className="bg-[#f4f7f4] text-[#495e56] border-b border-[#e3e9e2] text-[11.5px]">
                <tr>
                  <th className="px-4 py-3 w-10 text-center">
                    <input
                      type="checkbox"
                      checked={
                        filteredHistories.length > 0 &&
                        selectedHistoryIds.length === filteredHistories.length
                      }
                      onChange={() =>
                        setSelectedHistoryIds(
                          selectedHistoryIds.length === filteredHistories.length
                            ? []
                            : filteredHistories.map((h) => String(h._id))
                        )
                      }
                    />
                  </th>
                  <th className="px-3 py-3 w-36 font-bold">일시 (KST)</th>
                  <th className="px-3 py-3 w-24 font-bold">유형</th>
                  <th className="px-3 py-3 w-24 font-bold">작업자</th>
                  <th className="px-3 py-3 w-40 font-bold">문서번호</th>
                  <th className="px-3 py-3 font-bold">활동 내용</th>
                  <th className="px-4 py-3 text-right w-32 font-bold">금액</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#eff2ee]">
                {filteredHistories.length === 0 ? (
                  <tr>
                    <td colSpan={7} className="py-12 text-center text-[#86938c]">
                      조건에 해당하는 히스토리가 없습니다.
                    </td>
                  </tr>
                ) : (
                  filteredHistories.map((h) => {
                    const isSelected = selectedHistoryIds.includes(String(h._id));
                    const badge = ACTION_BADGE_MAP[h.actionType] || {
                      label: '이력',
                      cls: 'bg-[#f4f6f5] text-[#455a52] border-[#d6ded9]',
                    };
                    return (
                      <tr
                        key={h._id}
                        className={`transition-colors ${
                          isSelected ? 'bg-[#eff6f2]' : 'hover:bg-[#f8fbf9]'
                        }`}
                      >
                        <td className="px-4 py-3 text-center">
                          <input
                            type="checkbox"
                            checked={isSelected}
                            onChange={(e) => {
                              const id = String(h._id);
                              setSelectedHistoryIds((prev) =>
                                e.target.checked ? [...prev, id] : prev.filter((x) => x !== id)
                              );
                            }}
                          />
                        </td>
                        <td className="px-3 py-3 text-[11.5px] text-[#6d7f77] font-mono tabular-nums whitespace-nowrap">
                          {new Date(h.createdAt + 9 * 60 * 60 * 1000)
                            .toISOString()
                            .replace('T', ' ')
                            .slice(0, 16)}
                        </td>
                        <td className="px-3 py-3 whitespace-nowrap">
                          <span
                            className={`inline-flex px-2 py-0.5 rounded-md border text-[11px] font-bold ${badge.cls}`}
                          >
                            {badge.label}
                          </span>
                        </td>
                        <td className="px-3 py-3 whitespace-nowrap">
                          <span className="inline-flex px-2 py-0.5 rounded bg-[#f1f5f2] text-[#2a423a] text-[11.5px] font-semibold">
                            {h.actor}
                          </span>
                        </td>
                        <td className="px-3 py-3 font-mono text-[11.5px] text-[#295e52] whitespace-nowrap">
                          {h.statementNo || '-'}
                        </td>
                        <td className="px-3 py-3">
                          <div className="font-bold text-[#193f39]">{h.title}</div>
                          <div className="text-[12px] text-[#63766e] mt-0.5">{h.detail}</div>
                        </td>
                        <td className="px-4 py-3 text-right font-extrabold text-[#193f39] tabular-nums whitespace-nowrap">
                          {h.amountSnapshot !== undefined
                            ? `${h.amountSnapshot.toLocaleString('ko-KR')}원`
                            : '-'}
                        </td>
                      </tr>
                    );
                  })
                )}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {/* Modals */}
      {createModalScope && adminToken && (
        <SettlementCreateModal
          adminToken={adminToken}
          defaultScope={createModalScope}
          defaultProductType={productFilter === 'all' ? 'special299' : productFilter}
          productRules={bootstrap.productRules}
          partnerConfigs={bootstrap.partnerConfigs}
          channels={bootstrap.channels}
          onClose={() => setCreateModalScope(null)}
          onCreated={(newId) => {
            setCreateModalScope(null);
            setActiveTab(createModalScope);
            setDetailSettlementId(newId);
          }}
        />
      )}

      {detailSettlementId && (
        <SettlementDetailModal
          settlementId={detailSettlementId}
          sessionToken={effectiveToken}
          adminToken={adminToken}
          proxySubdomain={proxySubdomain}
          isAdmin={true}
          footer={settings?.footer}
          onClose={() => setDetailSettlementId(null)}
          onOpenEmail={(s) => setEmailTargetSettlement(s)}
        />
      )}

      {emailTargetSettlement && adminToken && (
        <SettlementEmailModal
          adminToken={adminToken}
          settlement={emailTargetSettlement}
          contacts={bootstrap.contacts}
          footer={settings?.footer}
          onClose={() => setEmailTargetSettlement(null)}
          onOpenEmailSettings={() => setActiveTab('contacts')}
        />
      )}
    </div>
  );
}
