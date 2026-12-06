"use client";

import { useState } from "react";
import PageHeader from "@/components/admin/PageHeader";
import KpiCard from "@/components/admin/KpiCard";
import { AdminTabs, LoadingCard, accountLabel, day, fmt, kindLabel, useAdminHome } from "@/components/admin/useAdminHome";
import { EXPENSE_ACCOUNTS } from "@/lib/business-model";
import type { RefundView } from "@/lib/market-core";
import Legacy from "./Legacy";

/** 지급 — 회원에게 돈을 보낼 신청. 옛 「출금」 자리. 앱이 돈을 보내지는 않고, 보낸 뒤 「송금 완료」로 닫는다. */
export default function AdminPayoutsPage() {
  const { home, load, run, busy, messages } = useAdminHome();
  const [tab, setTab] = useState<"wait" | "done" | "old">("wait");
  const all = home?.refunds ?? [];
  const wait = all.filter((r) => r.status === "requested");
  const done = all.filter((r) => r.status === "paid");
  const rows = tab === "wait" ? wait : done;
  const sum = (list: RefundView[]) => list.reduce((a, r) => a + r.pay, 0);

  return (
    <>
      <PageHeader title="지급" sub="회원에게 돈을 보낼 신청 — 안 쓴 금액 환불 · 캐시백 · 소개 감사 포인트 현금" onRefresh={load} />
      {messages}
      <div className="ad-kpis">
        <KpiCard icon="clock" tone={wait.length ? "warning" : "success"} label="보낼 신청" value={home ? wait.length : null} unit="건" delta={home ? `${fmt(sum(wait))}원` : undefined} onClick={() => setTab("wait")} />
        <KpiCard icon="check" tone="success" label="송금 완료" value={home ? done.length : null} unit="건" delta={home ? `${fmt(sum(done))}원` : undefined} onClick={() => setTab("done")} />
        <KpiCard icon="receipt" tone="info" label={`${EXPENSE_ACCOUNTS.data} (캐시백)`} value={home ? sum(all.filter((r) => r.expense === "data")) : null} unit="원" />
        <KpiCard icon="megaphone" tone="info" label={`${EXPENSE_ACCOUNTS.marketing} (소개 감사 현금)`} value={home ? sum(all.filter((r) => r.expense === "marketing")) : null} unit="원" />
      </div>
      {!home ? <LoadingCard /> : (
        <div className="ad-card" style={{ minWidth: 0 }}>
          <AdminTabs tabs={[{ key: "wait", label: "보낼 신청", count: wait.length }, { key: "done", label: "송금 완료", count: done.length }, { key: "old", label: "옛 기록" }]} active={tab} onChange={setTab} />
          {tab !== "old" && (
            <>
              <p className="ad-muted" style={{ marginTop: 0 }}>카드 부분 취소나 계좌 송금을 한 뒤 「송금 완료」를 누릅니다. 앱이 돈을 보내지는 않습니다.</p>
              <div className="ad-tbl-wrap">
                <table className="ad-tbl">
                  <thead><tr><th>신청한 날</th><th>회원</th><th>종류</th><th>보낼 돈</th><th>보내는 길</th><th>지급 계정</th><th>상태</th></tr></thead>
                  <tbody>
                    {rows.length === 0 && <tr><td colSpan={7} className="ad-muted">{tab === "wait" ? "보낼 신청이 없습니다." : "송금 완료한 건이 없습니다."}</td></tr>}
                    {rows.map((r) => (
                      <tr key={r.id}>
                        <td className="ad-num">{day(r.createdAt)}</td>
                        <td>{r.userName}<div className="ad-muted">{r.email}</div></td>
                        <td>{kindLabel(r)}</td>
                        <td className="ad-num">{fmt(r.pay)} 원</td>
                        <td>{r.payout === "card" ? "카드 부분 취소" : r.account}</td>
                        <td>{accountLabel(r)}</td>
                        <td>
                          {r.status === "paid" ? "송금 완료" : (
                            <button type="button" className="ad-btn ad-btn-secondary ad-btn-sm" disabled={!!busy}
                              onClick={() => run(`refund-${r.id}`, "markRefundPaid", { refundId: r.id }, `${r.userName}님 ${fmt(r.pay)}원을 송금 완료로 표시했습니다.`)}>
                              송금 완료
                            </button>
                          )}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </>
          )}
        </div>
      )}
      {tab === "old" && <Legacy />}
    </>
  );
}
