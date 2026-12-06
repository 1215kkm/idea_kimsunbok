"use client";

import { useState } from "react";
import PageHeader from "@/components/admin/PageHeader";
import KpiCard from "@/components/admin/KpiCard";
import { LoadingCard, accountLabel, day, fmt, kindLabel, useAdminHome } from "@/components/admin/useAdminHome";
import { EXPENSE_ACCOUNTS } from "@/lib/business-model";

/** 장부 — 회사에서 나간(나갈) 돈을 지급 계정별 · 날짜별로. 옛 「지출」 자리. */
export default function AdminBooksPage() {
  const { home, load, run, busy, messages } = useAdminHome();
  const [sup, setSup] = useState("");
  const [amount, setAmount] = useState("");
  const [memo, setMemo] = useState("");
  const settles = home?.settlements ?? [];
  const settled = settles.reduce((a, r) => a + r.amount, 0);
  const amt = Number(amount.replace(/[^0-9]/g, "")) || 0;
  const rows = home?.refunds ?? [];
  const s = home?.summary;
  const by = (f: (r: (typeof rows)[number]) => boolean) => rows.filter(f).reduce((a, r) => a + r.pay, 0);

  const download = () => {
    const q = (v: string | number) => `"${String(v).replace(/"/g, '""')}"`;
    const lines = [["신청한 날", "회원", "이메일", "종류", "지급 계정", "보낼 돈(원)", "보내는 길", "상태"].map(q).join(",")];
    settles.forEach((r) => lines.push([day(r.createdAt), r.supplierName, "", "업체 정산", "상품 대금", r.amount, r.note || "계좌", "송금 완료"].map(q).join(",")));
    rows.forEach((r) => lines.push([day(r.createdAt), r.userName, r.email, kindLabel(r), accountLabel(r), r.pay, r.payout === "card" ? "카드 부분 취소" : r.account, r.status === "paid" ? "송금 완료" : "신청"].map(q).join(",")));
    const url = URL.createObjectURL(new Blob(["﻿" + lines.join("\r\n")], { type: "text/csv;charset=utf-8" }));
    const a = document.createElement("a");
    a.href = url;
    a.download = `다랜드-장부-${new Date().toISOString().slice(0, 10)}.csv`;
    a.click();
    URL.revokeObjectURL(url);
  };

  return (
    <>
      <PageHeader title="장부" sub="회사에서 나간 돈 — 지급 계정별 · 날짜별" onRefresh={load}>
        <button type="button" className="ad-btn ad-btn-outline ad-btn-sm" onClick={download} disabled={!rows.length && !settles.length}>표로 내려받기 (CSV)</button>
      </PageHeader>
      {messages}
      <div className="ad-kpis">
        <KpiCard icon="receipt" tone="info" label="결제 취소 (안 쓴 금액 환불)" value={home ? by((r) => r.kind === "unused") : null} unit="원" />
        <KpiCard icon="receipt" tone="primary" label={`${EXPENSE_ACCOUNTS.data} (캐시백)`} value={home ? by((r) => r.expense === "data") : null} unit="원" />
        <KpiCard icon="megaphone" tone="primary" label={`${EXPENSE_ACCOUNTS.marketing} (소개 감사 현금)`} value={home ? by((r) => r.expense === "marketing") : null} unit="원" />
        <KpiCard icon="wallet" tone="warning" label="업체에 줄 적립금" value={s ? s.supplierPayable : null} unit="P" delta={home ? `정산해서 보낸 돈 ${fmt(settled)}원` : undefined} />
      </div>
      {!home ? <LoadingCard /> : (
        <div className="ad-card" style={{ minWidth: 0 }}>
          <div className="ad-card-head"><h2>나간 돈 {rows.length}건</h2></div>
          <p className="ad-muted" style={{ marginTop: 0 }}>「신청」은 아직 보내지 않은 돈입니다. 보내는 일은 「지급」 메뉴에서 합니다. 업체 정산은 아래 표에 따로 나옵니다.</p>
          <div className="ad-tbl-wrap">
            <table className="ad-tbl">
              <thead><tr><th>신청한 날</th><th>회원</th><th>종류</th><th>지급 계정</th><th>보낼 돈</th><th>상태</th></tr></thead>
              <tbody>
                {rows.length === 0 && <tr><td colSpan={6} className="ad-muted">나간 돈이 없습니다.</td></tr>}
                {rows.map((r) => (
                  <tr key={r.id}>
                    <td className="ad-num">{day(r.createdAt)}</td>
                    <td>{r.userName}<div className="ad-muted">{r.email}</div></td>
                    <td>{kindLabel(r)}</td>
                    <td>{accountLabel(r)}</td>
                    <td className="ad-num">{fmt(r.pay)} 원</td>
                    <td>{r.status === "paid" ? "송금 완료" : "신청"}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}
      {home && (
        <div className="ad-card" style={{ minWidth: 0 }}>
          <div className="ad-card-head"><h2>업체 정산 {settles.length}건</h2></div>
          <p className="ad-muted" style={{ marginTop: 0 }}>업체에 상품 대금을 보낸 뒤 여기에 적으면 그 업체의 적립금이 그만큼 줄어듭니다. 앱이 돈을 보내지는 않습니다.</p>
          <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(200px, 1fr))", gap: 10 }}>
            <div className="ad-field">
              <label htmlFor="st-sup">업체</label>
              <select id="st-sup" className="ad-input" value={sup} onChange={(e) => setSup(e.target.value)}>
                <option value="">업체를 고르세요</option>
                {home.suppliers.map((sp) => <option key={sp.uid} value={sp.uid}>{sp.name} (적립금 {fmt(sp.points)}P)</option>)}
              </select>
            </div>
            <div className="ad-field"><label htmlFor="st-amt">보낸 금액 (원)</label><input id="st-amt" className="ad-input" inputMode="numeric" value={amount} onChange={(e) => setAmount(e.target.value)} placeholder="100000" /></div>
            <div className="ad-field"><label htmlFor="st-memo">메모 (적지 않아도 됩니다)</label><input id="st-memo" className="ad-input" maxLength={80} value={memo} onChange={(e) => setMemo(e.target.value)} placeholder="예) 12월 1차 · 국민 123-45" /></div>
          </div>
          <button type="button" className="ad-btn ad-btn-primary" style={{ marginTop: 10 }} disabled={!!busy || !sup || amt <= 0}
            onClick={() => run("settle", "paySupplier", { supplierUid: sup, amount: amt, note: memo }, `업체 정산 ${fmt(amt)}원을 적었습니다.`).then(() => { setAmount(""); setMemo(""); })}>
            {busy === "settle" ? "적는 중…" : "정산 적기"}
          </button>
          <div className="ad-tbl-wrap" style={{ marginTop: 12 }}>
            <table className="ad-tbl">
              <thead><tr><th>보낸 날</th><th>업체</th><th>보낸 금액</th><th>메모</th></tr></thead>
              <tbody>
                {settles.length === 0 && <tr><td colSpan={4} className="ad-muted">정산한 기록이 없습니다.</td></tr>}
                {settles.map((r) => (
                  <tr key={r.id}><td className="ad-num">{day(r.createdAt)}</td><td>{r.supplierName}</td><td className="ad-num">{fmt(r.amount)} 원</td><td>{r.note || "—"}</td></tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}
    </>
  );
}
