"use client";

import { useState } from "react";
import PageHeader from "@/components/admin/PageHeader";
import KpiCard from "@/components/admin/KpiCard";
import { AdminTabs, LoadingCard, day, fmt, useAdminHome } from "@/components/admin/useAdminHome";
import Legacy from "./Legacy";

/** 회원 — 지금 규칙의 칸: 낸 돈 · 돈으로 받은 금액 · 남은 한도 · 받은 소개 감사 포인트 · 상담 대기 · 탈퇴 */
export default function AdminMembersPage() {
  const { home, load, run, busy, messages } = useAdminHome();
  const [tab, setTab] = useState<"now" | "old">("now");
  const [search, setSearch] = useState("");
  const all = home?.members ?? [];
  const q = search.trim().toLowerCase();
  const rows = q ? all.filter((m) => `${m.name} ${m.email}`.toLowerCase().includes(q)) : all;

  return (
    <>
      <PageHeader title="회원" sub="낸 돈 · 돈으로 받은 금액 · 남은 한도 · 소개 감사 포인트 · 상담 대기 · 탈퇴" onRefresh={load}
        search={tab === "now" ? { value: search, onChange: setSearch, placeholder: "이름 · 이메일 검색" } : undefined} />
      {messages}
      <AdminTabs tabs={[{ key: "now", label: "지금 규칙", count: all.length }, { key: "old", label: "옛 기록" }]} active={tab} onChange={setTab} />
      {tab === "old" ? <Legacy /> : (
        <>
          <div className="ad-kpis">
            <KpiCard icon="users" tone="primary" label="회원" value={home ? all.length : null} unit="명" delta={home ? `결제한 회원 ${all.filter((m) => m.paid > 0).length}명` : undefined} />
            <KpiCard icon="wallet" tone="info" label="남은 한도 합계" value={home ? all.reduce((a, m) => a + m.cashLimit, 0) : null} unit="원" delta="낸 돈 − 이미 돈으로 받은 금액" />
            <KpiCard icon="clock" tone={all.some((m) => m.hold) ? "warning" : "success"} label="상담 대기" value={home ? all.filter((m) => m.hold).length : null} unit="명" />
            <KpiCard icon="x" tone="info" label="탈퇴" value={home ? all.filter((m) => m.left).length : null} unit="명" delta="90일 뒤 상담을 거쳐 다시 가입" />
          </div>
          {!home ? <LoadingCard /> : (
            <div className="ad-card" style={{ minWidth: 0 }}>
              <div className="ad-tbl-wrap">
                <table className="ad-tbl">
                  <thead>
                    <tr><th>회원</th><th>낸 돈</th><th>돈으로 받은 금액</th><th>남은 한도</th><th>포인트</th><th>받은 소개 감사 포인트</th><th>상태</th></tr>
                  </thead>
                  <tbody>
                    {rows.length === 0 && <tr><td colSpan={7} className="ad-muted">{q ? "검색 결과가 없습니다." : "회원이 없습니다."}</td></tr>}
                    {rows.map((m) => (
                      <tr key={m.uid}>
                        <td>{m.name || "(이름 없음)"}<div className="ad-muted">{m.email}</div><div className="ad-muted">가입 {day(m.createdAt)}</div></td>
                        <td className="ad-num">{fmt(m.paid)} 원</td>
                        <td className="ad-num">{fmt(m.cashedOut)} 원</td>
                        <td className="ad-num">{fmt(m.cashLimit)} 원</td>
                        <td className="ad-num">{fmt(m.balance)} P{m.locked > 0 && <div className="ad-muted">잠긴 추가 {fmt(m.locked)} P</div>}</td>
                        <td className="ad-num">{fmt(m.adPoints)} P<div className="ad-muted">소개 {m.referred}명{m.adPending > 0 ? ` · 대기 ${fmt(m.adPending)} P` : ""}</div></td>
                        <td>
                          {m.left ? <>탈퇴<div className="ad-muted">{day(m.rejoinAt)}부터 다시 가입</div></> : m.hold ? "상담 대기" : "이용 중"}
                          {m.hold && (
                            <div>
                              <button type="button" className="ad-btn ad-btn-secondary ad-btn-sm" style={{ marginTop: 4 }} disabled={!!busy || !m.email}
                                onClick={() => run(`hold-${m.uid}`, "setHold", { email: m.email, on: false }, `${m.name}님의 상담 대기를 풀었습니다.`)}>
                                상담 끝 · 풀기
                              </button>
                            </div>
                          )}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </div>
          )}
        </>
      )}
    </>
  );
}
