"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import PageHeader from "@/components/admin/PageHeader";
import KpiCard from "@/components/admin/KpiCard";
import { useAdmin } from "@/components/admin/AdminContext";
import { AdminTabs, LoadingCard, fmt, useAdminHome } from "@/components/admin/useAdminHome";
import { breakEvenSupplyPercent } from "@/lib/business-model";
import Legacy from "./LegacyDashboard";

const pct1 = (n: number) => Math.round(n * 10) / 10;

/** 대시보드 — 지금 규칙의 숫자 여섯 개: 오늘 가입 · 받은 결제 · 나간 돈 · 판매에서 남은 금액 · 보낼 신청 · 상담 대기 */
export default function AdminDashboardPage() {
  const { adminName } = useAdmin();
  const router = useRouter();
  const { home, load, messages } = useAdminHome();
  const [tab, setTab] = useState<"now" | "old">("now");
  const s = home?.summary;
  const start = new Date();
  start.setHours(0, 0, 0, 0);
  const today = home ? home.members.filter((m) => m.createdAt >= start.getTime()).length : 0;
  const wait = home ? home.refunds.filter((r) => r.status === "requested") : [];
  const out = home ? home.refunds.reduce((a, r) => a + r.pay, 0) : 0;
  const margin = s && s.salesCompleted > 0 ? pct1((s.margin / s.salesCompleted) * 100) : null;
  // 필요한 판매 마진: 소개 없이 추가 20만을 포인트로 쓰면 16.7%, 소개 감사 포인트를 주고 캐시백까지 나가면 23.8%
  const needLow = pct1(100 - breakEvenSupplyPercent(false));
  const needHigh = pct1(100 - breakEvenSupplyPercent(true, true));

  return (
    <>
      <PageHeader title={`안녕하세요, ${adminName} 님`} sub="지금 규칙으로 본 오늘 · 1P = 1원" onRefresh={load} />
      {messages}
      <AdminTabs tabs={[{ key: "now", label: "지금 규칙" }, { key: "old", label: "옛 기록" }]} active={tab} onChange={setTab} />
      {tab === "old" ? <Legacy /> : (
        <>
          <div className="ad-kpis">
            <KpiCard icon="users" tone="primary" label="오늘 가입" value={home ? today : null} unit="명" delta={home ? `모두 ${home.members.length}명` : undefined} onClick={() => router.push("/admin/members")} />
            <KpiCard icon="deposit" tone="success" label="받은 결제" value={s ? s.cashIn : null} unit="원" delta={s ? `${s.paidActivations}건` : undefined} onClick={() => router.push("/admin/deposits")} />
            <KpiCard icon="receipt" tone="info" label="나간 돈 (신청 포함)" value={home ? out : null} unit="원" delta="환불 · 캐시백 · 소개 감사 현금" onClick={() => router.push("/admin/spend")} />
            <KpiCard icon="scale" tone={margin !== null && margin < needLow ? "error" : "success"} label="판매에서 남은 금액" value={s ? s.margin : null} unit="P"
              delta={margin === null ? `판매 없음 · 필요한 마진 ${needLow}~${needHigh}%` : `마진 ${margin}% · 필요한 마진 ${needLow}~${needHigh}%`} deltaTone={margin !== null && margin < needLow ? "err" : "muted"} onClick={() => router.push("/admin/model")} />
          </div>
          <div className="ad-kpis">
            <KpiCard icon="clock" tone={wait.length ? "warning" : "success"} label="보낼 신청" value={home ? wait.length : null} unit="건" delta={home ? `${fmt(wait.reduce((a, r) => a + r.pay, 0))}원` : undefined} deltaTone={wait.length ? "warn" : "muted"} onClick={() => router.push("/admin/withdrawals")} />
            <KpiCard icon="alert" tone={home?.holds.length ? "warning" : "success"} label="상담 대기" value={home ? home.holds.length : null} unit="명" onClick={() => router.push("/admin/members")} />
            <KpiCard icon="megaphone" tone="info" label="답하지 않은 결제 문의" value={home ? home.inquiries.filter((a) => a.status === "open").length : null} unit="건" onClick={() => router.push("/admin/deposits")} />
            <KpiCard icon={home && !home.ledger.balanced ? "alert" : "check"} tone={home && !home.ledger.balanced ? "error" : "success"} label="총량 검산" value={home ? (home.ledger.balanced ? "일치" : "안 맞음") : null} onClick={() => router.push("/admin/ledger")} />
          </div>
          {!s ? <LoadingCard /> : (
            <div className="ad-card">
              <div className="ad-card-head"><h2>돈의 흐름 한 줄</h2></div>
              <div className="ad-kv"><span className="k">들어온 돈 (결제)</span><span className="v ad-num">{fmt(s.cashIn)} 원</span></div>
              <div className="ad-kv"><span className="k">나간 돈 — 안 쓴 금액 환불</span><span className="v ad-num">{fmt(s.unusedRefundRequested)} 원</span></div>
              <div className="ad-kv"><span className="k">나간 돈 — 캐시백</span><span className="v ad-num">{fmt(s.depositRefundRequested)} 원</span></div>
              <div className="ad-kv"><span className="k">나간 돈 — 소개 감사 포인트 현금</span><span className="v ad-num">{fmt(s.adCashPay)} 원</span></div>
              <div className="ad-kv"><span className="k">회원이 아직 안 쓴 포인트 (쓸 수 있는 + 잠긴)</span><span className="v ad-num">{fmt(s.pointsOutstanding + s.depositHeld)} P</span></div>
              <div className="ad-kv"><span className="k">업체에 줄 적립금</span><span className="v ad-num">{fmt(s.supplierPayable)} P</span></div>
            </div>
          )}
        </>
      )}
    </>
  );
}
