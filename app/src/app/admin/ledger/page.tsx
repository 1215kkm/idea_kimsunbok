"use client";

import { useState } from "react";
import PageHeader from "@/components/admin/PageHeader";
import KpiCard from "@/components/admin/KpiCard";
import { AdminTabs, LoadingCard, fmt, useAdminHome } from "@/components/admin/useAdminHome";
import Legacy from "./Legacy";

const LABEL: Record<string, string> = {
  activation: "결제로 준 포인트 (100만P + 잠긴 추가 20만P)",
  deposit_use: "추가 20만P를 쓸 수 있는 포인트로 옮김 (합계 변화 없음)",
  deposit_refund: "캐시백으로 나간 추가 포인트",
  unused_refund: "안 쓴 금액 환불 + 그때 사라진 추가 포인트",
  leave: "탈퇴로 사라진 포인트",
  referral_fee: "소개 감사 포인트 (초록불)",
  referral_fee_pending: "소개 감사 포인트 (빨간불 · 아직 안 줌)",
  ad_cash: "돈으로 바꾼 소개 감사 포인트",
  purchase: "상품 구매",
  purchase_refund: "재고 없음 환급",
  stockout_comp: "재고 없음 보상 (업체 → 회원)",
  supplier_sale: "업체 적립금 (판매)",
  supplier_penalty: "업체 적립금 차감 (재고 없음)",
  ad_reward: "계약 업체 광고 포인트 (광고비에서 회원에게)",
  ad_budget: "광고비 (업체 적립금에서 뺌)",
  ad_refund: "남은 광고비를 업체 적립금으로 돌려줌",
  supplier_payout: "업체 정산 (업체에 보낸 돈)",
  legacy: "옛 기록 (옛 방식의 거래와 초기 지급금)",
};
const signed = (n: number) => (n === 0 ? "0" : `${n > 0 ? "+" : "−"}${fmt(Math.abs(n))}`);

/** 총량 검산 — 지금 식: 회원 포인트(쓸 수 있는 + 잠긴) 합계 = 거래 종류별 증감의 합. 업체 적립금도 같은 방법으로 맞춘다. */
export default function AdminLedgerPage() {
  const { home, load, messages } = useAdminHome();
  const [tab, setTab] = useState<"now" | "old">("now");
  const l = home?.ledger;
  const diffM = l ? l.memberLeft - l.memberRight : 0;
  const diffS = l ? l.supplierLeft - l.supplierRight : 0;

  return (
    <>
      <PageHeader title="총량 검산" sub="회원 포인트 합계와 업체 적립금 합계가 거래 기록의 합과 같은지 확인합니다 · 1P = 1원" onRefresh={load} />
      {messages}
      <AdminTabs tabs={[{ key: "now", label: "지금 식" }, { key: "old", label: "옛 기록" }]} active={tab} onChange={setTab} />
      {tab === "old" ? <Legacy /> : (
        <>
          <div className="ad-kpis">
            <KpiCard icon="wallet" tone="primary" label="회원 포인트 합계" value={l ? l.memberLeft : null} unit="P" delta="쓸 수 있는 + 잠긴 추가 포인트" />
            <KpiCard icon="scale" tone="info" label="거래 기록의 합 (회원)" value={l ? l.memberRight : null} unit="P" />
            <KpiCard icon="receipt" tone="info" label="업체 적립금 합계" value={l ? l.supplierLeft : null} unit="P" delta={l ? `거래 기록의 합 ${fmt(l.supplierRight)}P` : undefined} />
            <KpiCard icon={l && !l.balanced ? "alert" : "check"} tone={l && !l.balanced ? "error" : "success"} label="결과" value={l ? (l.balanced ? "일치" : "안 맞음") : null}
              delta={l ? (l.balanced ? "차이 0" : `회원 ${signed(diffM)}P · 업체 ${signed(diffS)}P`) : undefined} deltaTone={l && !l.balanced ? "err" : "up"} />
          </div>
          {!l ? <LoadingCard /> : (
            <div className="ad-card" style={{ minWidth: 0 }}>
              <div className="ad-card-head"><h2>거래 종류별 증감</h2></div>
              <p className="ad-muted" style={{ marginTop: 0 }}>아래 줄을 모두 더한 값이 맨 아래 「지금 남아 있는 합계」와 같아야 합니다. 다르면 어딘가에서 포인트가 기록 없이 생기거나 사라진 것입니다.</p>
              <div className="ad-tbl-wrap">
                <table className="ad-tbl">
                  <thead><tr><th>거래 종류</th><th>건수</th><th>회원 포인트</th><th>업체 적립금</th></tr></thead>
                  <tbody>
                    {l.rows.length === 0 && <tr><td colSpan={4} className="ad-muted">거래가 없습니다.</td></tr>}
                    {l.rows.map((r) => (
                      <tr key={r.key}>
                        <td>{LABEL[r.key] || r.key}</td>
                        <td className="ad-num">{fmt(r.count)}건</td>
                        <td className="ad-num">{signed(r.member)}</td>
                        <td className="ad-num">{signed(r.supplier)}</td>
                      </tr>
                    ))}
                    <tr style={{ fontWeight: 700 }}>
                      <td>거래 기록의 합</td><td />
                      <td className="ad-num">{fmt(l.memberRight)}</td><td className="ad-num">{fmt(l.supplierRight)}</td>
                    </tr>
                    <tr style={{ fontWeight: 700 }}>
                      <td>지금 남아 있는 합계</td><td />
                      <td className="ad-num" style={{ color: diffM ? "var(--danger)" : "var(--success)" }}>{fmt(l.memberLeft)}</td>
                      <td className="ad-num" style={{ color: diffS ? "var(--danger)" : "var(--success)" }}>{fmt(l.supplierLeft)}</td>
                    </tr>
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
