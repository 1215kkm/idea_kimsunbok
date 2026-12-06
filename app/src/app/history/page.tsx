"use client";

import { useEffect, useState } from "react";
import { market, marketErrorMessage, won } from "@/lib/market-client";
import type { TxView } from "@/lib/market-core";
import { Card, Help, Loading, Notice, PageShell, fmtDate, useMe } from "@/components/Ui";

const TYPE_LABEL: Record<string, string> = {
  activation: "120 장보기 시작",
  unused_refund: "안 쓴 금액 환불 신청",
  ad_cash: "소개 감사 포인트 현금 신청",
  leave: "회원 탈퇴 (남은 포인트 사라짐)",
  ad_reward: "계약 업체 광고 포인트",
  ad_budget: "광고비 (업체 적립금에서 뺌)",
  ad_refund: "남은 광고비 돌려받음",
  supplier_payout: "업체 정산",
  deposit_use: "추가 20만P → 포인트로 쓰기",
  deposit_refund: "캐시백 신청",
  achievement: "업적 (이전 방식)",
  referral_fee_pending: "소개 감사 포인트 (빨간불 · 대기)",
  deposit: "충전 (이전 방식)",
  purchase: "상품 구매",
  purchase_refund: "재고 없음 환급",
  stockout_comp: "재고 없음 보상",
  referral_fee: "소개 감사 포인트",
  supplier_sale: "업체 적립금 (판매)",
  supplier_penalty: "업체 적립금 차감",
  spend: "지출등록 (이전 방식)",
  withdrawal_request: "출금 신청 (이전 방식)",
  withdrawal_refund: "출금 환급 (이전 방식)",
  reward_lock: "리워드 예산 잠금 (이전 방식)",
  reward_out: "리워드 지급 (이전 방식)",
  reward_in: "가입 리워드 (이전 방식)",
  reward_refund: "리워드 예산 반환 (이전 방식)",
  invite_invitee: "초대 보상 (이전 방식)",
  invite_advertiser: "초대 수익 (이전 방식)",
};

export default function HistoryPage() {
  const { user, me, error } = useMe();
  const [txs, setTxs] = useState<TxView[] | null>(null);
  const [fail, setFail] = useState("");

  useEffect(() => {
    if (!user) return;
    market<TxView[]>(user, "myTransactions")
      .then(setTxs)
      .catch((err) => { setTxs([]); setFail(marketErrorMessage(err)); });
  }, [user]);

  if (!user || !me) return <PageShell title="기록">{error ? <Notice tone="error">{error}</Notice> : <Loading />}</PageShell>;

  return (
    <PageShell title="기록" sub={`잔액 ${won(me.balance)} · 포인트가 늘고 줄어든 내역`}>
      {fail && <Notice tone="error">{fail}</Notice>}
      {txs === null ? (
        <Loading />
      ) : txs.length === 0 ? (
        <Card><Help>아직 기록이 없습니다. 120 장보기를 시작하면 여기에 남습니다.</Help></Card>
      ) : (
        <Card className="!p-0">
          <ul className="dl-list">
            {txs.map((t) => {
              const delta = t.supplierDelta || t.delta;
              const supplier = t.supplierDelta !== 0;
              return (
                <li key={t.id} className="flex items-center justify-between gap-3 px-4 py-3">
                  <div className="min-w-0">
                    <div className="text-sm font-bold">{TYPE_LABEL[t.type] || t.type}</div>
                    <Help>
                      {fmtDate(t.createdAt)}
                      {t.label ? ` · ${t.label}` : ""}
                      {t.type === "activation" ? ` · ${t.method === "achievement" ? "업적으로 (이전 방식)" : `${t.amount.toLocaleString()}원 결제`} · 추가 포인트 +${won(t.depositDelta)}` : ""}
                      {t.type === "deposit_refund" ? ` · ${t.amount.toLocaleString()}원` : ""}
                      {t.type === "achievement" ? ` · +${won(t.amount)}` : ""}
                      {t.type === "referral_fee_pending" ? ` · ${won(t.amount)}` : ""}
                    </Help>
                  </div>
                  <div className="shrink-0 text-right">
                    <div className="text-base font-black" style={{ color: delta > 0 ? "var(--success)" : delta < 0 ? "var(--danger)" : "var(--text-muted)" }}>
                      {delta > 0 ? "+" : delta < 0 ? "−" : ""}{won(Math.abs(delta))}
                    </div>
                    {supplier && <Help>업체 적립금</Help>}
                  </div>
                </li>
              );
            })}
          </ul>
        </Card>
      )}
    </PageShell>
  );
}
