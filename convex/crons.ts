import { cronJobs } from "convex/server";
import { internal } from "./_generated/api";

const crons = cronJobs();

// 매 1분마다 발송대기(pending/processing) 상태에 멈춘 문자를 점검하여 클라우드 자동백업 발송 또는 복구 수행
crons.interval(
  "sweep stuck sms outbox",
  { minutes: 1 },
  internal.sms.sweepStuckOutbox,
  {}
);

// 매일 KST 03:00 (UTC 18:00) LG구독 공홈 제품 자동 동기화 (실제 공홈 베스트랭킹 + PDP)
crons.cron(
  "daily lg official product sync",
  "0 18 * * *",
  internal.lgOfficialSync.internalRunOfficialProductSync,
  {}
);

// 매월 2일 KST 02:00 (UTC 매월 1일 17:00) LG구독 공홈 제휴카드 정책 자동 동기화
crons.cron(
  "monthly lg official card sync",
  "0 17 1 * *",
  internal.lgOfficialCatalog.internalMonthlyCardSync,
  {}
);

// 매 5분마다 비에스온(BS-ON) 실적조회 상태를 확인해 효원 어드민 상태값에 자동 반영
crons.interval(
  "sync bson order statuses",
  { minutes: 5 },
  internal.bson.internalSyncStatuses,
  {}
);

export default crons;
