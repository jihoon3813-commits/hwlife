import React from "react";
import { RefreshCw, RotateCcw, Clock, CheckCircle2, AlertCircle, ShieldAlert, PackageCheck } from "lucide-react";
import { useMutation } from "convex/react";
import { api } from "../../convex/_generated/api";
import { formatKrw } from "../utils/lgOfficialPricing";

interface LgOfficialSyncTabProps {
  adminToken: string;
  runs: any[];
  exclusions: any[];
  applications: any[];
  onTriggerSync: (targetType: "products" | "cards" | "retry_failed", scopeLabel: string) => Promise<void>;
  isSyncing: boolean;
  catalogApi?: any;
}

const RUN_STATUS_PILL: Record<string, string> = {
  completed: "green",
  partial: "orange",
  held: "orange",
  running: "teal",
  failed: "red",
};

const RUN_STATUS_LABEL: Record<string, string> = {
  completed: "정상 완료",
  partial: "부분 완료",
  held: "게시 보류(미연동)",
  running: "진행 중",
  failed: "실패",
};

export default function LgOfficialSyncTab({
  adminToken,
  runs,
  exclusions,
  applications,
  onTriggerSync,
  isSyncing,
  catalogApi = api.lgOfficialCatalog,
}: LgOfficialSyncTabProps) {
  const restoreExclusion = useMutation(catalogApi.restoreExclusion);

  return (
    <div className="space-y-5">
      {/* Schedule Overview */}
      <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
        <div className="adm-panel p-4 flex items-center justify-between gap-3">
          <div>
            <div className="text-[11px] font-bold text-[#295e52] flex items-center gap-1.5">
              <Clock className="w-3.5 h-3.5" /> 자동 스케줄 · 공홈 제품
            </div>
            <div className="text-[15px] font-bold text-[#263d36] mt-1">매일 03:00 (KST)</div>
            <div className="text-[11.5px] text-[#6a7870] mt-0.5">
              전체 탭 + 품목별 탭 순회 · 5년/6년 유효 조합만 갱신
            </div>
          </div>
          <button
            type="button"
            disabled={isSyncing}
            onClick={() => onTriggerSync("products", "제품 전체 수동 동기화")}
            className="adm-btn primary small shrink-0"
          >
            <RefreshCw className={`w-3.5 h-3.5 ${isSyncing ? "animate-spin" : ""}`} />
            제품 동기화
          </button>
        </div>

        <div className="adm-panel p-4 flex items-center justify-between gap-3">
          <div>
            <div className="text-[11px] font-bold text-[#295e52] flex items-center gap-1.5">
              <Clock className="w-3.5 h-3.5" /> 자동 스케줄 · 제휴카드
            </div>
            <div className="text-[15px] font-bold text-[#263d36] mt-1">매월 2일 02:00 (KST)</div>
            <div className="text-[11.5px] text-[#6a7870] mt-0.5">
              7년·5년 탭 대조 · 만료 행사 재사용 차단 · 수동 이미지 보존
            </div>
          </div>
          <button
            type="button"
            disabled={isSyncing}
            onClick={() => onTriggerSync("cards", "제휴카드 전체 수동 동기화")}
            className="adm-btn small shrink-0"
          >
            <RefreshCw className={`w-3.5 h-3.5 ${isSyncing ? "animate-spin" : ""}`} />
            카드 동기화
          </button>
        </div>
      </div>

      {/* Sync Run Log */}
      <div className="adm-panel overflow-hidden">
        <div className="px-4 py-3 border-b border-[#e6eae3] flex items-center justify-between">
          <h3 className="text-[14px] font-bold text-[#263d36]">동기화 실행 이력</h3>
          <button
            type="button"
            disabled={isSyncing}
            onClick={() => onTriggerSync("retry_failed", "실패 건 재시도")}
            className="adm-btn small"
          >
            <RotateCcw className="w-3.5 h-3.5" />
            실패만 재시도
          </button>
        </div>
        <div className="overflow-x-auto">
          <table className="w-full text-[12px]">
            <thead className="bg-[#f7f8f5] border-b border-[#e6eae3] text-[#45554e]">
              <tr>
                <th className="py-2.5 px-4 text-left font-bold">실행 시각</th>
                <th className="py-2.5 px-3 text-left font-bold">범위 / 유형</th>
                <th className="py-2.5 px-3 text-center font-bold">상태</th>
                <th className="py-2.5 px-3 text-center font-bold">기준일</th>
                <th className="py-2.5 px-3 text-center font-bold">발견/신규/수정/제외/실패</th>
                <th className="py-2.5 px-3 text-left font-bold">요약 · 복원 버전</th>
                <th className="py-2.5 px-3 text-center font-bold">실행자</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[#edf0e8]">
              {runs.length === 0 ? (
                <tr>
                  <td colSpan={7} className="py-10 text-center text-[#86918a]">
                    아직 실행된 동기화 이력이 없습니다.
                  </td>
                </tr>
              ) : (
                runs.map((run) => (
                  <tr key={run._id} className="hover:bg-[#fafbf9]">
                    <td className="py-2.5 px-4 whitespace-nowrap text-[#45554e]">
                      {new Date(run.startedAt).toLocaleString("ko-KR")}
                    </td>
                    <td className="py-2.5 px-3">
                      <div className="font-semibold text-[#263d36]">{run.scopeLabel}</div>
                      <div className="text-[10.5px] text-[#86918a]">
                        {run.triggerType === "scheduled" ? "예약 실행" : run.triggerType === "retry" ? "재시도" : "수동"}
                      </div>
                    </td>
                    <td className="py-2.5 px-3 text-center whitespace-nowrap">
                      <span className={`adm-pill ${RUN_STATUS_PILL[run.status] || "gray"}`}>
                        {RUN_STATUS_LABEL[run.status] || run.status}
                      </span>
                    </td>
                    <td className="py-2.5 px-3 text-center font-mono text-[11px]">{run.sourceDate}</td>
                    <td className="py-2.5 px-3 text-center font-mono text-[11px]">
                      {run.discoveredCount} / <span className="text-[#295e52] font-bold">{run.createdCount}</span> /{" "}
                      {run.updatedCount} / {run.excludedCount} /{" "}
                      <span className={run.failedCount > 0 ? "text-[#c0392b] font-bold" : ""}>{run.failedCount}</span>
                    </td>
                    <td className="py-2.5 px-3 max-w-[300px]">
                      <div className="text-[#45554e]">{run.summary || run.errorMessage || "-"}</div>
                      {run.restoreVersion && (
                        <div className="text-[10.5px] text-[#86918a] font-mono">버전: {run.restoreVersion}</div>
                      )}
                    </td>
                    <td className="py-2.5 px-3 text-center text-[11px] text-[#6a7870]">{run.triggeredBy}</td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      </div>

      {/* Exclusions (prevent auto-resurrection) */}
      <div className="adm-panel overflow-hidden">
        <div className="px-4 py-3 border-b border-[#e6eae3] flex items-center gap-2">
          <ShieldAlert className="w-4 h-4 text-[#b8621c]" />
          <h3 className="text-[14px] font-bold text-[#263d36]">
            삭제 제외 키 목록 ({exclusions.length}건)
          </h3>
          <span className="text-[11px] text-[#86918a]">
            삭제된 모델은 자동 동기화에서 재생성되지 않으며, 복원 버튼으로 안전하게 되돌릴 수 있습니다.
          </span>
        </div>
        <div className="overflow-x-auto">
          <table className="w-full text-[12px]">
            <thead className="bg-[#f7f8f5] border-b border-[#e6eae3] text-[#45554e]">
              <tr>
                <th className="py-2.5 px-4 text-left font-bold">모델코드(SKU)</th>
                <th className="py-2.5 px-3 text-left font-bold">제품명</th>
                <th className="py-2.5 px-3 text-left font-bold">사유</th>
                <th className="py-2.5 px-3 text-center font-bold">삭제자 / 일시</th>
                <th className="py-2.5 px-3 text-center font-bold">복원</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[#edf0e8]">
              {exclusions.length === 0 ? (
                <tr>
                  <td colSpan={5} className="py-8 text-center text-[#86918a]">
                    제외된 모델이 없습니다.
                  </td>
                </tr>
              ) : (
                exclusions.map((exc) => (
                  <tr key={exc._id} className="hover:bg-[#fafbf9]">
                    <td className="py-2.5 px-4 font-mono font-bold text-[#263d36]">{exc.sku}</td>
                    <td className="py-2.5 px-3 text-[#45554e]">{exc.name || "-"}</td>
                    <td className="py-2.5 px-3 text-[#6a7870]">{exc.reason || "-"}</td>
                    <td className="py-2.5 px-3 text-center text-[11px] text-[#86918a]">
                      {exc.deletedBy} · {new Date(exc.deletedAt).toLocaleDateString("ko-KR")}
                    </td>
                    <td className="py-2.5 px-3 text-center">
                      <button
                        type="button"
                        onClick={async () => {
                          await restoreExclusion({ adminToken, exclusionId: exc._id });
                        }}
                        className="adm-btn small"
                      >
                        <RotateCcw className="w-3 h-3" /> 복원
                      </button>
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      </div>

      {/* Member Applications Log */}
      <div className="adm-panel overflow-hidden">
        <div className="px-4 py-3 border-b border-[#e6eae3] flex items-center gap-2">
          <PackageCheck className="w-4 h-4 text-[#295e52]" />
          <h3 className="text-[14px] font-bold text-[#263d36]">
            회원전용 접수 내역 ({applications.length}건)
          </h3>
          <span className="text-[11px] text-[#86918a]">
            계약 월액은 카드 차감 전 효원 할인가로만 저장됩니다. (개발 모의 접수는 별도 표기)
          </span>
        </div>
        <div className="overflow-x-auto">
          <table className="w-full text-[12px]">
            <thead className="bg-[#f7f8f5] border-b border-[#e6eae3] text-[#45554e]">
              <tr>
                <th className="py-2.5 px-4 text-left font-bold">접수번호</th>
                <th className="py-2.5 px-3 text-left font-bold">신청 제품 / 옵션</th>
                <th className="py-2.5 px-3 text-right font-bold">효원 계약 월액</th>
                <th className="py-2.5 px-3 text-left font-bold">내 카드 예상 (분리)</th>
                <th className="py-2.5 px-3 text-center font-bold">동의 버전</th>
                <th className="py-2.5 px-3 text-center font-bold">전달 상태</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[#edf0e8]">
              {applications.length === 0 ? (
                <tr>
                  <td colSpan={6} className="py-8 text-center text-[#86918a]">
                    아직 접수된 내역이 없습니다.
                  </td>
                </tr>
              ) : (
                applications.map((app) => (
                  <tr key={app._id} className="hover:bg-[#fafbf9]">
                    <td className="py-2.5 px-4">
                      <div className="font-mono font-bold text-[#263d36]">{app.receiptNo}</div>
                      <div className="text-[10.5px] text-[#86918a]">
                        {app.applicantNameMasked} · {app.applicantPhoneMasked}
                        {app.isDevMock && (
                          <span className="ml-1 px-1 rounded bg-[#fdf3d7] text-[#8a6022] font-bold">모의</span>
                        )}
                      </div>
                    </td>
                    <td className="py-2.5 px-3">
                      <div className="font-semibold text-[#263d36]">
                        {app.productName} ({app.sku})
                      </div>
                      <div className="text-[11px] text-[#6a7870] flex items-center gap-1.5 flex-wrap mt-0.5">
                        <span>
                          {app.colorName} · {app.months === 60 ? "5년" : "6년"} · {app.careCycle} · {app.careType || "-"}
                        </span>
                        <span
                          className={`px-1.5 py-0.5 rounded text-[10px] font-bold ${
                            app.oldAppliancePickup
                              ? "bg-[#fef1e4] text-[#b45309]"
                              : "bg-[#f1f3ef] text-[#7a847b]"
                          }`}
                        >
                          {app.oldAppliancePickup ? "폐가전 수거 요청" : "수거 미요청"}
                        </span>
                      </div>
                    </td>
                    <td className="py-2.5 px-3 text-right font-bold text-[#295e52] whitespace-nowrap">
                      월 {formatKrw(app.hyowonMonthly)}
                    </td>
                    <td className="py-2.5 px-3 text-[11px] text-[#55645c]">
                      {app.selectedCardLabel ? (
                        <>
                          <div>{app.selectedCardLabel}</div>
                          <div className="text-[#c0392b] font-semibold">
                            예상 {formatKrw(app.selectedCardEstFirstMonth)}/월
                          </div>
                        </>
                      ) : (
                        "미선택"
                      )}
                    </td>
                    <td className="py-2.5 px-3 text-center font-mono text-[11px]">{app.consentVersion}</td>
                    <td className="py-2.5 px-3 text-center">
                      <span className="adm-pill orange">{app.deliveryStatus}</span>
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
