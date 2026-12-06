"use client";

import { useState } from "react";
import PageHeader from "@/components/admin/PageHeader";
import KpiCard from "@/components/admin/KpiCard";
import AdminIcon from "@/components/admin/AdminIcon";
import { AdminTabs, LoadingCard, day, fmt, useAdminHome } from "@/components/admin/useAdminHome";

const STATE = { using: "쓰는 중", use: "추가 포인트를 포인트로 씀", cashback: "캐시백", unused: "안 쓴 금액 환불" } as const;
const WAY = { card: "카드", transfer: "계좌 입금" } as const;

/** 결제 — 회사로 들어온 돈. 100만원 결제 한 건씩, 그리고 결제창에서 남긴 문의. */
export default function AdminPaymentsPage() {
  const { home, load, run, busy, messages } = useAdminHome();
  const [tab, setTab] = useState<"wait" | "pay" | "ask">("wait");
  const waits = home?.payRequests ?? [];
  const [askId, setAskId] = useState<string | null>(null);
  const [payer, setPayer] = useState("");
  const pays = home?.payments ?? [];
  const asks = home?.inquiries ?? [];
  const open = asks.filter((a) => a.status === "open").length;
  const sum = (w: "card" | "transfer") => pays.filter((p) => p.payMethod === w).reduce((a, p) => a + p.amount, 0);

  return (
    <>
      <PageHeader title="결제" sub="회사로 들어온 돈 — 100만원 결제 한 건씩 (카드 · 계좌 입금)" onRefresh={load} />
      {messages}
      <div className="ad-callout" style={{ marginTop: 0, marginBottom: "var(--ad-sp-lg)" }}>
        <AdminIcon name="alert" />
        <div>결제 모듈은 아직 붙이지 않았습니다. 회원이 결제창에서 「결제 신청」을 남기면 여기 「입금 확인 대기」에 쌓입니다. 카드 결제나 계좌 입금을 확인한 뒤 「입금 확인」을 누르면 그 회원의 120 장보기가 시작됩니다.</div>
      </div>
      <div className="ad-kpis">
        <KpiCard icon="deposit" tone="primary" label="받은 결제" value={home ? pays.reduce((a, p) => a + p.amount, 0) : null} unit="원" delta={home ? `${pays.length}건` : undefined} />
        <KpiCard icon="wallet" tone="info" label="카드" value={home ? sum("card") : null} unit="원" delta={home ? `${pays.filter((p) => p.payMethod === "card").length}건` : undefined} />
        <KpiCard icon="transfer" tone="info" label="계좌 입금" value={home ? sum("transfer") : null} unit="원" delta={home ? `${pays.filter((p) => p.payMethod === "transfer").length}건` : undefined} />
        <KpiCard icon="clock" tone={waits.length || open ? "warning" : "success"} label="입금 확인 대기" value={home ? waits.length : null} unit="건" delta={home ? `답하지 않은 문의 ${open}건` : undefined} onClick={() => setTab("wait")} />
      </div>
      {!home ? <LoadingCard /> : (
        <div className="ad-card" style={{ minWidth: 0 }}>
          <AdminTabs tabs={[{ key: "wait", label: "입금 확인 대기", count: waits.length }, { key: "pay", label: "결제 목록", count: pays.length }, { key: "ask", label: "결제 문의", count: open }]} active={tab} onChange={setTab} />
          {tab === "wait" ? (
            <div className="ad-tbl-wrap">
              <table className="ad-tbl">
                <thead><tr><th>신청한 날</th><th>회원</th><th>결제 길</th><th>연락처</th><th>금액</th><th>입금 확인</th></tr></thead>
                <tbody>
                  {waits.length === 0 && <tr><td colSpan={6} className="ad-muted">입금 확인을 기다리는 신청이 없습니다.</td></tr>}
                  {waits.map((w) => (
                    <tr key={w.id}>
                      <td className="ad-num">{day(w.createdAt)}</td>
                      <td>{w.userName}<div className="ad-muted">{w.email}</div></td>
                      <td>{WAY[w.method]}</td>
                      <td>{w.contact}</td>
                      <td className="ad-num">1,000,000 원</td>
                      <td>
                        {askId === w.id ? (
                          <div style={{ minWidth: 200 }}>
                            <div><b>입금 확인하시겠습니까?</b></div>
                            <div className="ad-muted">확인하면 이 회원에게 120만P가 생깁니다.</div>
                            <div className="ad-field" style={{ marginTop: 6 }}>
                              <label htmlFor={`payer-${w.id}`}>입금자 이름</label>
                              <input id={`payer-${w.id}`} className="ad-input" maxLength={30} value={payer} onChange={(e) => setPayer(e.target.value)} placeholder="통장에 찍힌 이름" />
                            </div>
                            <div style={{ display: "flex", gap: 6, flexWrap: "wrap" }}>
                              <button type="button" className="ad-btn ad-btn-primary ad-btn-sm" disabled={!!busy || payer.trim().length < 2}
                                onClick={() => run(`pay-${w.id}`, "confirmPayment", { id: w.id, payerName: payer }, `${w.userName}님의 입금(입금자 ${payer.trim()})을 확인했습니다. 120 장보기가 시작됐습니다.`).then(() => { setAskId(null); setPayer(""); })}>
                                확인했습니다 · 시작
                              </button>
                              <button type="button" className="ad-btn ad-btn-outline ad-btn-sm" disabled={!!busy} onClick={() => { setAskId(null); setPayer(""); }}>취소</button>
                            </div>
                          </div>
                        ) : (
                          <button type="button" className="ad-btn ad-btn-primary ad-btn-sm" disabled={!!busy} onClick={() => { setAskId(w.id); setPayer(""); }}>
                            입금 확인
                          </button>
                        )}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          ) : tab === "pay" ? (
            <div className="ad-tbl-wrap">
              <table className="ad-tbl">
                <thead><tr><th>날짜</th><th>회원</th><th>결제 길</th><th>입금자</th><th>금액</th><th>그 회차의 지금 상태</th></tr></thead>
                <tbody>
                  {pays.length === 0 && <tr><td colSpan={5} className="ad-muted">결제가 없습니다.</td></tr>}
                  {pays.map((p) => (
                    <tr key={p.id}>
                      <td className="ad-num">{day(p.createdAt)}</td>
                      <td>{p.name}<div className="ad-muted">{p.email}</div></td>
                      <td>{WAY[p.payMethod]}</td>
                      <td>{p.payerName || "—"}</td>
                      <td className="ad-num">{fmt(p.amount)} 원</td>
                      <td>{STATE[p.state]}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          ) : (
            <div className="ad-tbl-wrap">
              <table className="ad-tbl">
                <thead><tr><th>날짜</th><th>회원</th><th>원하는 결제 길</th><th>연락처</th><th>내용</th><th>상태</th></tr></thead>
                <tbody>
                  {asks.length === 0 && <tr><td colSpan={6} className="ad-muted">문의가 없습니다.</td></tr>}
                  {asks.map((a) => (
                    <tr key={a.id}>
                      <td className="ad-num">{day(a.createdAt)}</td>
                      <td>{a.userName}<div className="ad-muted">{a.email}</div></td>
                      <td>{WAY[a.method]}</td>
                      <td>{a.contact}</td>
                      <td>{a.message || "—"}</td>
                      <td>
                        {a.status === "answered" ? "답함" : (
                          <button type="button" className="ad-btn ad-btn-secondary ad-btn-sm" disabled={!!busy}
                            onClick={() => run(`ask-${a.id}`, "markInquiryDone", { id: a.id }, `${a.userName}님 문의를 답함으로 바꿨습니다.`)}>
                            답함으로 바꾸기
                          </button>
                        )}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </div>
      )}
    </>
  );
}
