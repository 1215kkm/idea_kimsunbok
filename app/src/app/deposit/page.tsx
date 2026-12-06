"use client";

import Link from "next/link";
import { useState } from "react";
import { market, marketErrorMessage, won } from "@/lib/market-client";
import { ACCOUNT_UNIT, CASHBACK_WAIT_BUSINESS_DAYS, DEPOSIT_POINTS } from "@/lib/business-model";
import type { ActivateResult } from "@/lib/market-core";
import AccountSteps, { accountStep } from "@/components/AccountSteps";
import { Card, Help, Loading, Notice, PageShell, SectionTitle, btnLine, btnPrimary, inputCls, useMe } from "@/components/Ui";

const day = (t: number) => new Date(t).toLocaleDateString("ko-KR", { year: "numeric", month: "long", day: "numeric" });
const pickCls = "min-h-11 rounded-xl border px-2 text-sm font-bold active:scale-95";
const picked = { background: "var(--primary)", borderColor: "var(--primary)", color: "#fff" };
const unpicked = { borderColor: "var(--input-border)" };

/** 돈을 받는 길 고르기: 카드로 결제했으면 카드 취소 또는 계좌, 아니면 계좌만 */
function Payout({ card, payout, setPayout, account, setAccount, id }: {
  card: boolean; payout: "card" | "account"; setPayout: (v: "card" | "account") => void; account: string; setAccount: (v: string) => void; id: string;
}) {
  return (
    <>
      {card && (
        <div className="mt-3 grid grid-cols-2 gap-2">
          <button type="button" aria-pressed={payout === "card"} onClick={() => setPayout("card")} className={pickCls} style={payout === "card" ? picked : unpicked}>결제한 카드로</button>
          <button type="button" aria-pressed={payout === "account"} onClick={() => setPayout("account")} className={pickCls} style={payout === "account" ? picked : unpicked}>계좌로</button>
        </div>
      )}
      {(!card || payout === "account") && (
        <>
          <label className="mt-3 block text-xs font-bold" htmlFor={id} style={{ color: "var(--text-muted)" }}>은행 · 계좌번호 · 예금주</label>
          <input id={id} value={account} onChange={(e) => setAccount(e.target.value)} className={`${inputCls} mt-1`} maxLength={80} placeholder="예) 국민 123-45-678901 홍길동" />
        </>
      )}
    </>
  );
}

export default function ActivatePage() {
  const { user, me, reload, error } = useMe();
  const [busy, setBusy] = useState("");
  const [ok, setOk] = useState("");
  const [fail, setFail] = useState("");
  const [account, setAccount] = useState("");
  const [askRefund, setAskRefund] = useState(false);
  const [askUnused, setAskUnused] = useState(false);
  const [pay, setPay] = useState<"card" | "transfer">("card");
  const [payout, setPayout] = useState<"card" | "account">("card");

  if (!user || !me) return <PageShell title="120 장보기">{error ? <Notice tone="error">{error}</Notice> : <Loading />}</PageShell>;

  const step = accountStep(me);
  const paidByCard = me.payMethod === "card";
  const way = paidByCard ? payout : "account";
  const wayReady = way === "card" || account.trim().length >= 8;

  const run = async (key: string, fn: () => Promise<string>) => {
    if (busy) return;
    setBusy(key);
    setOk("");
    setFail("");
    try {
      setOk(await fn());
      await reload();
    } catch (err) {
      setFail(marketErrorMessage(err));
    } finally {
      setBusy("");
    }
  };

  const activate = () =>
    run("payment", async () => {
      const r = await market<ActivateResult>(user, "activate", { method: "payment", pay });
      return `120 장보기를 시작했습니다. 내 포인트 ${won(r.points + r.deposit)} (지금 쓸 수 있는 ${won(r.points)} + 잠긴 ${won(r.deposit)}).`;
    });

  const settle = (choice: "use" | "refund") =>
    run(choice, async () => {
      const r = await market<{ amount: number; newBalance: number; hold: boolean }>(user, "settleDeposit", { choice, account, payout: way });
      setAskRefund(false);
      setAccount("");
      return choice === "use"
        ? `추가 ${won(r.amount)}를 쓸 수 있는 포인트로 옮겼습니다. 지금 잔액은 ${won(r.newBalance)}입니다.`
        : `캐시백 ${r.amount.toLocaleString()}원을 신청했습니다. 관리자가 확인한 뒤 ${way === "card" ? "결제한 카드로 돌려 드립니다" : "적어 주신 계좌로 보냅니다"}.${r.hold ? " 캐시백을 잇달아 받으셔서 다음 결제 전에 상담원이 연락드립니다." : ""}`;
    });

  const refundUnused = () =>
    run("unused", async () => {
      const r = await market<{ amount: number; forfeited: number }>(user, "refundUnused", { confirm: true, account, payout: way });
      setAskUnused(false);
      setAccount("");
      return `안 쓴 ${r.amount.toLocaleString()}원 환불을 신청했습니다. 추가 ${won(r.forfeited)}는 사라졌습니다.`;
    });

  const achievementPct = Math.min(100, Math.round((me.achievementPoints / me.achievementTarget) * 100));

  /* 결제하고 안 쓴 금액 돌려받기 — 3단계에서만 보인다 */
  const unusedCard = me.unusedRefundable > 0 && (
    <Card>
      <SectionTitle>안 쓴 금액 돌려받기</SectionTitle>
      <Help>
        지금 돌려받을 수 있는 금액은 <b>{me.unusedRefundable.toLocaleString()}원</b>입니다 (결제 {ACCOUNT_UNIT.toLocaleString()}원 − 쓴 {won(Math.min(me.cycleSpent, me.cycleTarget))}).
        돌려받으면 추가 {won(me.depositPoints)}는 사라집니다.
      </Help>
      {askUnused ? (
        <div className="mt-3 rounded-xl border p-3" style={{ borderColor: "var(--danger)" }}>
          <div className="text-sm font-bold">약관에 따라 추가 {won(me.depositPoints)}가 사라집니다. 그래도 돌려받으시겠습니까?</div>
          <Payout card={paidByCard} payout={payout} setPayout={setPayout} account={account} setAccount={setAccount} id="unused-account" />
          <div className="mt-3 grid grid-cols-2 gap-2">
            <button type="button" onClick={() => setAskUnused(false)} disabled={!!busy} className={`${btnPrimary} w-full`}>계속 쓰기</button>
            <button type="button" onClick={refundUnused} disabled={!!busy || !wayReady} className={`${btnLine} w-full`} style={{ borderColor: "var(--danger)", color: "var(--danger)" }}>
              {busy === "unused" ? "신청하는 중…" : `${me.unusedRefundable.toLocaleString()}원 돌려받기`}
            </button>
          </div>
        </div>
      ) : (
        <button type="button" onClick={() => { setAskUnused(true); setAccount(""); }} disabled={!!busy} className={`${btnLine} mt-3 w-full`} style={{ borderColor: "var(--input-border)" }}>
          안 쓴 금액 돌려받기
        </button>
      )}
    </Card>
  );

  return (
    <PageShell title="120 장보기" sub="100만원으로 120만원어치 · 결제 → 100만P 쓰기 → 추가 20만P 받기">
      {ok && <Notice tone="ok">{ok} {me.balance > 0 && <Link href="/stores" className="underline">상품 보러 가기</Link>}</Notice>}
      {fail && <Notice tone="error">{fail}</Notice>}
      {me.hold && <Notice tone="warn">상담 대기 중입니다. 상담원이 확인하고 연락드린 뒤에 결제와 구매를 다시 할 수 있습니다.</Notice>}

      <Card>
        <SectionTitle>지금 단계</SectionTitle>
        <AccountSteps me={me} />
      </Card>

      {/* 2단계: 결제 */}
      {step === 2 && (
        <Card>
          <SectionTitle>120 장보기 시작</SectionTitle>
          {me.needsReferral && (
            <Notice tone="warn">
              시작하려면 비즈니스 파트너의 추천 코드가 필요합니다. <Link href="/dashboard" className="underline">홈에서 코드 넣기</Link>
            </Notice>
          )}
          <div className="rounded-xl p-3" style={{ background: "var(--input-bg)" }}>
            <div className="flex justify-between text-sm"><span>바로 쓸 수 있는 포인트</span><b>{won(ACCOUNT_UNIT)}</b></div>
            <div className="flex justify-between text-sm"><span>🔒 잠긴 추가 포인트 (100만P를 다 쓰면 풀림)</span><b className="text-[#10B981]">+{won(DEPOSIT_POINTS)}</b></div>
            <div className="mt-2 flex justify-between border-t pt-2 text-base font-black" style={{ borderColor: "var(--card-border)" }}>
              <span>합계</span><span className="text-[#3B4CCA]">{(ACCOUNT_UNIT + DEPOSIT_POINTS).toLocaleString()}원어치</span>
            </div>
          </div>

          <div className="mt-3 text-xs font-bold" style={{ color: "var(--text-muted)" }}>결제 방법</div>
          <div className="mt-1 grid grid-cols-2 gap-2">
            <button type="button" aria-pressed={pay === "card"} onClick={() => setPay("card")} className={pickCls} style={pay === "card" ? picked : unpicked}>카드</button>
            <button type="button" aria-pressed={pay === "transfer"} onClick={() => setPay("transfer")} className={pickCls} style={pay === "transfer" ? picked : unpicked}>계좌이체</button>
          </div>

          <button type="button" onClick={activate} disabled={!!busy || !me.canActivate || me.hold} className={`${btnPrimary} mt-4 w-full`}>
            {busy === "payment" ? "시작하는 중…" : `${ACCOUNT_UNIT.toLocaleString()}원 결제하고 시작`}
          </button>
          <Help className="mt-2">
            지금은 시험 단계라 실제 결제 없이 시작됩니다. 안 쓴 금액은 돌려받을 수 있고(추가 20만P는 사라짐), 추가 20만P를 캐시백으로 받는 것은 결제한 날부터 {CASHBACK_WAIT_BUSINESS_DAYS}영업일 뒤부터입니다.
          </Help>

          <div className="mt-4 border-t pt-4" style={{ borderColor: "var(--card-border)" }}>
            <div className="flex items-baseline justify-between text-sm">
              <b>소개로 열 수 있는 포인트 최대 {won(me.achievementTarget)}</b>
              <span>받은 것 {won(me.achievementPoints)}</span>
            </div>
            <div className="mt-2 h-2 overflow-hidden rounded-full" style={{ background: "var(--input-bg)" }}>
              <div className="h-full rounded-full bg-[#10B981]" style={{ width: `${achievementPct}%` }} />
            </div>
            <Help className="mt-2">
              결제하지 않아도 됩니다. 내가 소개한 회원이 100만원을 결제하면 소개 감사 포인트 5만P가 생기고, 초록불이 된 만큼 바로 쓸 수 있습니다. 소개 20건이면 100만P입니다.
              {` 내 추천 코드 ${me.partnerCode} · 소개한 회원 ${me.referredCount}명.`}
            </Help>
          </div>
        </Card>
      )}

      {/* 3단계: 사용 */}
      {step === 3 && (
        <>
          <Card>
            <SectionTitle>100만P 쓰기</SectionTitle>
            <div className="mb-2 rounded-xl p-3 text-sm" style={{ background: "var(--input-bg)" }}>
              <div className="flex justify-between"><span>내 포인트</span><b>{won(me.balance + me.depositPoints)}</b></div>
              <div className="flex justify-between"><span>지금 쓸 수 있는 포인트</span><b>{won(me.balance)}</b></div>
              <div className="flex justify-between"><span>🔒 잠김 (100만P를 다 쓰면 풀림)</span><b>{won(me.depositPoints)}</b></div>
            </div>
            <div className="flex items-baseline justify-between text-sm">
              <span>이번 회차에 쓴 금액</span>
              <b>{won(Math.min(me.cycleSpent, me.cycleTarget))} / {won(me.cycleTarget)}</b>
            </div>
            <div className="mt-2 h-2 overflow-hidden rounded-full" style={{ background: "var(--input-bg)" }}>
              <div className="h-full rounded-full bg-[#3B4CCA]" style={{ width: `${Math.min(100, Math.round((me.cycleSpent / me.cycleTarget) * 100))}%` }} />
            </div>
            <Help className="mt-2">추가 {won(me.depositPoints)}는 {won(Math.max(0, me.cycleTarget - me.cycleSpent))}를 더 쓰면 받을 수 있습니다.</Help>
            <Link href="/stores" className={`${btnPrimary} mt-3 w-full`}>상품 보러 가기</Link>
          </Card>
          {unusedCard}
        </>
      )}

      {/* 4단계: 추가 20만P 받기 */}
      {step === 4 && (
        <Card>
          <SectionTitle>추가 {won(me.depositPoints)} 어떻게 받을까요</SectionTitle>
          <div className="grid gap-3 sm:grid-cols-2">
            <div className="rounded-xl border p-3" style={{ borderColor: "var(--card-border)" }}>
              <div className="text-sm font-bold">포인트로 쓰기</div>
              <Help className="mt-1">{won(me.depositPoints)}가 바로 쓸 수 있는 포인트로 옮겨집니다.</Help>
              <button type="button" onClick={() => settle("use")} disabled={!!busy} className={`${btnPrimary} mt-3 w-full`}>
                {busy === "use" ? "옮기는 중…" : "포인트로 쓰기"}
              </button>
            </div>
            <div className="rounded-xl border p-3" style={{ borderColor: "var(--card-border)" }}>
              <div className="text-sm font-bold">캐시백 {me.depositPoints.toLocaleString()}원</div>
              {!me.canRefundDeposit ? (
                <Help className="mt-1">이 추가 포인트는 캐시백으로 받을 수 없습니다. 포인트로 써 주세요.</Help>
              ) : !me.canCashback ? (
                <Help className="mt-1">캐시백은 결제한 날부터 {CASHBACK_WAIT_BUSINESS_DAYS}영업일이 지난 <b>{day(me.cashbackAt)}</b>부터 신청할 수 있습니다. 포인트로 쓰기는 지금 됩니다.</Help>
              ) : (
                <>
                  <Help className="mt-1">{me.depositPoints.toLocaleString()}원을 돈으로 받습니다. 관리자가 확인한 뒤 보냅니다.</Help>
                  {askRefund ? (
                    <>
                      <Payout card={paidByCard} payout={payout} setPayout={setPayout} account={account} setAccount={setAccount} id="refund-account" />
                      <button type="button" onClick={() => settle("refund")} disabled={!!busy || !wayReady} className={`${btnPrimary} mt-3 w-full`}>
                        {busy === "refund" ? "신청하는 중…" : "캐시백 신청"}
                      </button>
                    </>
                  ) : (
                    <button type="button" onClick={() => { setAskRefund(true); setAccount(""); }} disabled={!!busy} className={`${btnLine} mt-3 w-full`} style={{ borderColor: "var(--input-border)" }}>
                      캐시백으로 받기
                    </button>
                  )}
                </>
              )}
            </div>
          </div>
          <Help className="mt-3">한 번 고르면 바꿀 수 없습니다.</Help>
        </Card>
      )}
    </PageShell>
  );
}
