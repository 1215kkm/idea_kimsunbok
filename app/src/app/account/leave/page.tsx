"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useState } from "react";
import { useAuth } from "@/contexts/AuthContext";
import { market, marketErrorMessage, won } from "@/lib/market-client";
import { ACCOUNT_UNIT, REJOIN_WAIT_DAYS } from "@/lib/business-model";
import { Card, Help, Loading, Notice, PageShell, SectionTitle, btnLine, btnPrimary, inputCls, useMe } from "@/components/Ui";

const REASONS = ["잘 쓰지 않아서", "다른 서비스를 써서", "개인정보가 걱정돼서", "서비스가 마음에 들지 않아서", "기타"];
const pickCls = "min-h-11 rounded-xl border px-2 text-sm font-bold active:scale-95";
const picked = { background: "var(--primary)", borderColor: "var(--primary)", color: "#fff" };
const unpicked = { borderColor: "var(--input-border)" };

interface LeaveResult { refund: number; forfeitedBonus: number; forfeitedPoints: number }

/** 회원 탈퇴 — 지금 규칙: 결제하고 안 쓴 금액은 돌려받고, 추가 포인트와 남은 포인트는 사라진다. */
export default function AccountLeavePage() {
  const { user, me, error } = useMe();
  const { signOut } = useAuth();
  const router = useRouter();
  const [reason, setReason] = useState("");
  const [payout, setPayout] = useState<"card" | "account">("card");
  const [account, setAccount] = useState("");
  const [ask, setAsk] = useState(false);
  const [busy, setBusy] = useState(false);
  const [fail, setFail] = useState("");
  const [done, setDone] = useState<LeaveResult | null>(null);

  if (done) {
    return (
      <PageShell title="회원 탈퇴" sub="탈퇴했습니다">
        <Card>
          <SectionTitle>탈퇴 처리를 마쳤습니다</SectionTitle>
          {done.refund > 0 ? (
            <Help>안 쓴 <b>{done.refund.toLocaleString()}원</b> 환불을 신청했습니다. 관리자가 확인한 뒤 보내 드립니다.</Help>
          ) : (
            <Help>돌려받을 금액은 없습니다.</Help>
          )}
          <Help className="mt-1">{REJOIN_WAIT_DAYS}일 동안은 다시 가입할 수 없습니다. 그 뒤에 다시 가입하려면 상담원 확인을 거칩니다.</Help>
          {done.forfeitedBonus + done.forfeitedPoints > 0 && (
            <Help className="mt-1">사라진 포인트: {won(done.forfeitedBonus + done.forfeitedPoints)}</Help>
          )}
          <button type="button" className={`${btnPrimary} mt-3 w-full`} onClick={async () => { await signOut(); router.push("/"); }}>
            확인하고 나가기
          </button>
        </Card>
      </PageShell>
    );
  }

  if (!user || !me) return <PageShell title="회원 탈퇴">{error ? <Notice tone="error">{error}</Notice> : <Loading />}</PageShell>;

  const refund = me.unusedRefundable;
  const goneBonus = me.depositPoints;
  const gonePoints = Math.max(0, me.balance - refund);
  const paidByCard = me.payMethod === "card";
  const way = paidByCard ? payout : "account";
  const wayReady = refund <= 0 || way === "card" || account.trim().length >= 8;

  const leave = async () => {
    if (busy) return;
    setBusy(true);
    setFail("");
    try {
      setDone(await market<LeaveResult>(user, "leave", { confirm: true, account, payout: way, reason }));
    } catch (err) {
      setFail(marketErrorMessage(err));
    } finally {
      setBusy(false);
    }
  };

  return (
    <PageShell title="회원 탈퇴" sub="돌려받는 금액과 사라지는 포인트를 먼저 확인하세요">
      {fail && <Notice tone="error">{fail}</Notice>}

      <Card>
        <SectionTitle>탈퇴하면 이렇게 됩니다</SectionTitle>
        <table className="w-full text-sm">
          <tbody>
            <tr className="border-b" style={{ borderColor: "var(--card-border)" }}>
              <th scope="row" className="py-2 text-left font-normal">돌려받는 돈</th>
              <td className="py-2 text-right text-lg font-black" style={{ color: "var(--primary)" }}>{refund.toLocaleString()}원</td>
            </tr>
            <tr className="border-b" style={{ borderColor: "var(--card-border)" }}>
              <th scope="row" className="py-2 text-left font-normal">사라지는 추가 포인트</th>
              <td className="py-2 text-right font-bold">{won(goneBonus)}</td>
            </tr>
            <tr>
              <th scope="row" className="py-2 text-left font-normal">사라지는 남은 포인트</th>
              <td className="py-2 text-right font-bold">{won(gonePoints)}</td>
            </tr>
          </tbody>
        </table>
        <Help className="mt-2">
          {refund > 0
            ? `돌려받는 돈 = 결제 ${ACCOUNT_UNIT.toLocaleString()}원 − 이번에 쓴 ${won(Math.min(me.cycleSpent, me.cycleTarget))}. 「안 쓴 금액 돌려받기」와 같은 셈입니다.`
            : "결제하고 안 쓴 금액이 없어서 돌려받는 돈은 없습니다."}
          {" "}소개 감사 포인트를 포함해 남은 포인트는 탈퇴하면 사라집니다. 먼저 상품을 사는 데 쓰실 수 있습니다.
        </Help>
        <Notice tone="warn">탈퇴하면 포인트가 사라지고, {REJOIN_WAIT_DAYS}일 동안 다시 가입할 수 없습니다. {REJOIN_WAIT_DAYS}일 뒤에 다시 가입하려면 상담원 확인을 거칩니다.</Notice>
        <Help className="mt-1">이미 주문한 상품과 이미 신청한 지급은 그대로 진행합니다. 거래 기록은 법이 정한 기간 동안 보관합니다.</Help>
      </Card>

      <Card>
        <SectionTitle>탈퇴하는 이유 (고르지 않아도 됩니다)</SectionTitle>
        <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
          {REASONS.map((r) => (
            <button key={r} type="button" aria-pressed={reason === r} onClick={() => setReason(reason === r ? "" : r)} className={pickCls} style={reason === r ? picked : unpicked}>
              {r}
            </button>
          ))}
        </div>
      </Card>

      <Card>
        {ask ? (
          <div className="rounded-xl border p-3" style={{ borderColor: "var(--danger)" }}>
            <div className="text-sm font-bold">
              탈퇴하면 포인트 {won(goneBonus + gonePoints)}가 사라지고 {REJOIN_WAIT_DAYS}일 동안 다시 가입할 수 없습니다. 되돌릴 수 없습니다. 그래도 탈퇴하시겠습니까?
            </div>
            {refund > 0 && paidByCard && (
              <div className="mt-3 grid grid-cols-2 gap-2">
                <button type="button" aria-pressed={payout === "card"} onClick={() => setPayout("card")} className={pickCls} style={payout === "card" ? picked : unpicked}>결제한 카드로</button>
                <button type="button" aria-pressed={payout === "account"} onClick={() => setPayout("account")} className={pickCls} style={payout === "account" ? picked : unpicked}>계좌로</button>
              </div>
            )}
            {refund > 0 && way === "account" && (
              <>
                <label className="mt-3 block text-xs font-bold" htmlFor="leave-account" style={{ color: "var(--text-muted)" }}>은행 · 계좌번호 · 예금주</label>
                <input id="leave-account" value={account} onChange={(e) => setAccount(e.target.value)} className={`${inputCls} mt-1`} maxLength={80} placeholder="예) 국민 123-45-678901 홍길동" />
              </>
            )}
            <div className="mt-3 grid grid-cols-2 gap-2">
              <button type="button" onClick={() => setAsk(false)} disabled={busy} className={`${btnPrimary} w-full`}>계속 쓰기</button>
              <button type="button" onClick={leave} disabled={busy || !wayReady} className={`${btnLine} w-full`} style={{ borderColor: "var(--danger)", color: "var(--danger)" }}>
                {busy ? "처리하는 중…" : "탈퇴하기"}
              </button>
            </div>
          </div>
        ) : (
          <div className="grid grid-cols-2 gap-2">
            <Link href="/dashboard" className={`${btnPrimary} w-full text-center`}>돌아가기</Link>
            <button type="button" onClick={() => setAsk(true)} className={`${btnLine} w-full`} style={{ borderColor: "var(--input-border)" }}>탈퇴 진행</button>
          </div>
        )}
      </Card>
    </PageShell>
  );
}
