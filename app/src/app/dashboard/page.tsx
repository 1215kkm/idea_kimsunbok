"use client";

import Link from "next/link";
import { useEffect, useState } from "react";
import { isConfigured } from "@/lib/firebase";
import { market, marketErrorMessage, won } from "@/lib/market-client";
import { DEMO_PARTNER_CODE } from "@/lib/market-demo";
import type { FeeView, MeView, OrderView } from "@/lib/market-core";
import { REFERRAL_FEE_PERCENT, REFERRAL_RELEASE_PERCENT, adCashBreakdown, type AdCashMode, REJOIN_WAIT_DAYS } from "@/lib/business-model";
import AccountSteps from "@/components/AccountSteps";
import EcoSummary, { useEcosystem } from "@/components/EcoLight";
import { Card, Help, Loading, Notice, PageShell, SectionTitle, btnLine, btnPrimary, fmtDate, inputCls, useMe } from "@/components/Ui";

const ORDER_STATUS: Record<string, { label: string; color: string }> = {
  ordered: { label: "업체 확인 중", color: "var(--primary)" },
  completed: { label: "제공 완료", color: "var(--success)" },
  stockout: { label: "재고 없음 · 환급", color: "var(--danger)" },
};

export default function DashboardPage() {
  const { user, me, reload, error } = useMe();
  const [orders, setOrders] = useState<OrderView[]>([]);
  const [fees, setFees] = useState<FeeView[]>([]);
  const eco = useEcosystem(user);
  const [code, setCode] = useState("");
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState<{ tone: "ok" | "error"; text: string } | null>(null);

  useEffect(() => {
    if (!user) return;
    market<OrderView[]>(user, "myOrders").then(setOrders).catch(() => setOrders([]));
    market<FeeView[]>(user, "myFees").then(setFees).catch(() => setFees([]));
    // 가입할 때 적은 추천 코드를 코드 칸에 미리 채운다
    try {
      const saved = localStorage.getItem("daland-referral-code");
      if (saved) setCode(saved);
    } catch {
      // 무시
    }
  }, [user]);

  if (!user || !me) return <PageShell title="홈">{error ? <Notice tone="error">{error}</Notice> : <Loading />}</PageShell>;

  const registerCode = async () => {
    if (busy) return;
    setBusy(true);
    setMsg(null);
    try {
      const r = await market<{ partnerName: string }>(user, "registerReferral", { code });
      setMsg({ tone: "ok", text: `${r.partnerName} 코드를 등록했습니다.` });
      setCode("");
      try { localStorage.removeItem("daland-referral-code"); } catch { /* 무시 */ }
      await reload();
    } catch (err) {
      setMsg({ tone: "error", text: marketErrorMessage(err) });
    } finally {
      setBusy(false);
    }
  };

  return (
    <PageShell title="홈" sub={`${me.name}님 · ${me.levelName}${me.isFounding ? " · 초기 가입자" : ""}`}>
      {/* 잔액 */}
      <div className="mb-4 rounded-2xl bg-gradient-to-br from-[#3B4CCA] to-[#2D3A8C] p-5 text-white">
        <div className="text-sm text-white/80">{me.depositPoints > 0 ? "내 포인트" : "쓸 수 있는 포인트"}</div>
        <div className="mt-1 text-3xl font-black leading-10">{won(me.balance + me.depositPoints)}</div>
        <div className="mt-1 text-xs leading-5 text-white/80">
          {me.status === "pending"
            ? `소개로 열 수 있는 포인트 최대 ${won(me.achievementTarget)} · 100만원을 결제하면 120만원어치`
            : me.depositPoints > 0
              ? `지금 쓸 수 있는 ${won(me.balance)} · 🔒 잠김 ${won(me.depositPoints)} (100만P를 다 쓰면 풀림)`
              : `결제 ${me.activations}회`}
        </div>
        <div className="mt-4 grid grid-cols-2 gap-2">
          <Link href="/deposit" className={btnPrimary}>{me.canSettleDeposit ? "추가 20만P 받기" : me.depositPoints > 0 ? "진행 상황 보기" : "120 장보기 시작"}</Link>
          <Link href="/stores" className="inline-flex min-h-11 items-center justify-center rounded-xl bg-white/15 px-4 text-sm font-bold text-white hover:bg-white/25 active:scale-95">상품 보러 가기</Link>
        </div>
      </div>

      {msg && <Notice tone={msg.tone}>{msg.text}</Notice>}
      {me.left && (
        <Notice tone="warn">
          탈퇴한 계정입니다. 탈퇴한 날부터 {REJOIN_WAIT_DAYS}일이 지난 {new Date(me.rejoinAt).toLocaleDateString("ko-KR", { year: "numeric", month: "long", day: "numeric" })}부터 다시 가입할 수 있고, 그때 상담원 확인을 거칩니다.
        </Notice>
      )}
      {me.adPending > 0 && (
        <Notice tone="info">
          「{me.adName}」 광고 코드로 받은 가입 포인트 {won(me.adPending)}가 잠겨 있습니다. 이 광고가 노출 · 판매 목표를 채우거나, 계약에 따라 광고 기간이 끝나면 쓸 수 있습니다.
        </Notice>
      )}
      {me.hold && !me.left && <Notice tone="warn">상담 대기 중입니다. 상담원이 확인하고 연락드린 뒤에 결제와 구매를 다시 할 수 있습니다.</Notice>}

      <Card>
        <SectionTitle right={<Link href="/deposit" className="text-xs font-bold text-[#3B4CCA] underline">자세히</Link>}>내 계정 단계</SectionTitle>
        <AccountSteps me={me} />
      </Card>

      {eco && <Card><EcoSummary eco={eco} /></Card>}

      {/* 추천 코드 */}
      {(me.needsReferral || (!me.left && ((me.depositTotal === 0 && !me.hasPartnerCode) || me.canAdCode))) && (
        <Card>
          <SectionTitle>{me.needsReferral ? "추천 코드를 먼저 넣어 주세요" : me.hasPartnerCode ? "광고 코드가 있으면 넣어 주세요" : !me.canAdCode ? "소개자의 추천 코드가 있으면 넣어 주세요" : "추천 코드 · 광고 코드"}</SectionTitle>
          <Help className="mb-3">
            {me.needsReferral
              ? "지금은 추천 코드나 광고 코드를 넣은 분만 120 장보기를 시작할 수 있습니다. 코드를 넣으면 종목 한도 없이 쓰는 초기 가입자로 등록됩니다."
              : "소개자의 추천 코드와 계약 업체의 광고 코드를 한 번씩, 둘 다 넣을 수 있습니다. 넣지 않아도 됩니다. 광고 코드는 가입한 날부터 7일 안에만 넣을 수 있습니다."}
            {me.hasPartnerCode ? " 추천 코드는 등록했습니다." : ""}{me.hasAdCode ? " 광고 코드는 등록했습니다." : ""}
          </Help>
          <div className="flex gap-2">
            <input
              value={code}
              onChange={(e) => setCode(e.target.value.toUpperCase())}
              placeholder={me.hasPartnerCode ? "광고 코드" : !me.canAdCode ? "추천 코드" : "추천 코드 또는 광고 코드"}
              aria-label="추천 코드"
              className={inputCls}
              maxLength={12}
            />
            <button type="button" onClick={registerCode} disabled={busy || code.trim().length < 4} className={`${btnPrimary} shrink-0`}>
              {busy ? "등록 중…" : "등록"}
            </button>
          </div>
          {!isConfigured && <Help className="mt-2">체험용 코드: {DEMO_PARTNER_CODE}</Help>}
        </Card>
      )}

      {me.partnerCode && (
        <Card>
          <SectionTitle right={<span className="text-xs font-bold" style={{ color: "var(--text-muted)" }}>소개한 회원 {me.referredCount}명</span>}>내 추천 코드</SectionTitle>
          <div className="text-2xl font-black tracking-widest text-[#3B4CCA]">{me.partnerCode}</div>
          <div className="mt-3 flex items-baseline justify-between text-sm">
            <b>{me.depositTotal > 0 ? "받은 소개 감사 포인트" : `소개로 열 수 있는 포인트 최대 ${won(me.achievementTarget)}`}</b>
            <span>받은 것 {won(me.achievementPoints)}</span>
          </div>
          <div className="mt-2 h-2 overflow-hidden rounded-full" style={{ background: "var(--input-bg)" }}>
            <div className="h-full rounded-full bg-[#10B981]" style={{ width: `${Math.min(100, Math.round((me.achievementPoints / me.achievementTarget) * 100))}%` }} />
          </div>
          <Help className="mt-1">
            초록불이 된 소개 감사 포인트는 바로 쓸 수 있는 포인트로 쌓입니다. 5만P씩 쌓여 소개 20건이면 100만P입니다. {me.depositTotal > 0 ? "결제한 회원은 100만P를 넘어도 계속 쌓입니다." : "결제하지 않은 회원은 100만P까지 받습니다. 결제하면 그 뒤로도 계속 쌓입니다."}
          </Help>
          <AdCash me={me} user={user} reload={reload} />
          <Help className="mt-2">
            이 코드로 등록한 회원이 100만원을 결제하면 소개 감사 포인트 {REFERRAL_FEE_PERCENT}%(5만P)가 생깁니다. 처음 유치한 1건은 바로 쓸 수 있고,
            그다음부터는 그 회원의 구매에서 남은 금액이 결제액의 {REFERRAL_RELEASE_PERCENT}%(25만P)를 넘으면 초록불이 되어 쓸 수 있습니다.
          </Help>
          {fees.length > 0 && (
            <ul className="dl-list mt-3">
              {fees.map((f) => {
                const green = f.status === "green";
                const pct = f.marginNeeded ? Math.min(100, Math.round((f.marginSoFar / f.marginNeeded) * 100)) : 100;
                return (
                  <li key={f.id} className="py-2.5">
                    <div className="flex items-center justify-between gap-3">
                      <div className="min-w-0">
                        <div className="truncate text-sm font-bold">{f.fromName} 님 유치</div>
                        <Help>{fmtDate(f.createdAt)}</Help>
                      </div>
                      <div className="shrink-0 text-right">
                        <div className="text-sm font-bold">{won(f.amount)}</div>
                        <div className="text-xs font-bold" style={{ color: green ? "var(--success)" : "var(--danger)" }}>
                          <span aria-hidden="true">●</span> {green ? "초록불 · 쓸 수 있음" : "빨간불 · 대기"}
                        </div>
                      </div>
                    </div>
                    {!green && (
                      <>
                        <div className="mt-2 h-2 overflow-hidden rounded-full" style={{ background: "var(--input-bg)" }}>
                          <div className="h-full rounded-full bg-[#10B981]" style={{ width: `${pct}%` }} />
                        </div>
                        <Help className="mt-1">남은 금액 {won(f.marginSoFar)} / {won(f.marginNeeded)}</Help>
                      </>
                    )}
                  </li>
                );
              })}
            </ul>
          )}
        </Card>
      )}

      {/* 종목별 한도 */}
      <Card>
        <SectionTitle right={<Link href="/business-model" className="text-xs font-bold text-[#3B4CCA] underline">규칙 보기</Link>}>
          종목별로 쓸 수 있는 금액
        </SectionTitle>
        {me.isFounding ? (
          <Help className="mb-3">초기 가입자는 종목 한도 없이 잔액만큼 쓸 수 있습니다.</Help>
        ) : (
          <Help className="mb-3">
            {me.levelName}은 결제로 받은 포인트의 {me.capLabel}까지 한 종목에 쓸 수 있습니다.
            {me.nextLevelAt !== null && ` 누적 결제 ${me.nextLevelAt.toLocaleString()}원부터 다음 레벨입니다.`}
          </Help>
        )}
        <div className="grid gap-2 sm:grid-cols-2">
          {me.categories.map((c) => {
            const usable = c.remaining === null ? me.balance : Math.min(c.remaining, me.balance);
            const pct = c.cap ? Math.min(100, Math.round((c.spent / c.cap) * 100)) : 0;
            return (
              <Link
                key={c.id}
                href={`/stores?c=${c.id}`}
                className="rounded-xl border p-3 transition-colors hover:border-[#3B4CCA]"
                style={{ borderColor: "var(--card-border)" }}
              >
                <div className="text-sm font-bold">{c.icon} {c.name}</div>
                <div className="mt-1 text-base font-black">{won(usable)}</div>
                {c.cap !== null && (
                  <>
                    <div className="mt-2 h-2 overflow-hidden rounded-full" style={{ background: "var(--input-bg)" }}>
                      <div className="h-full rounded-full bg-[#3B4CCA]" style={{ width: `${pct}%` }} />
                    </div>
                    <Help className="mt-1">한도 {won(c.cap)} 중 {won(c.spent)} 사용</Help>
                  </>
                )}
              </Link>
            );
          })}
        </div>
      </Card>

      {/* 최근 주문 */}
      <Card>
        <SectionTitle right={<Link href="/history" className="text-xs font-bold text-[#3B4CCA] underline">전체 기록</Link>}>최근 주문</SectionTitle>
        {orders.length === 0 ? (
          <Help>아직 주문이 없습니다.</Help>
        ) : (
          <ul className="dl-list">
            {orders.slice(0, 5).map((o) => (
              <li key={o.id} className="flex items-center justify-between gap-3 py-2.5">
                <div className="min-w-0">
                  <div className="truncate text-sm font-bold">{o.productName} × {o.qty}</div>
                  <Help>{fmtDate(o.createdAt)} · {o.supplierName}</Help>
                </div>
                <div className="shrink-0 text-right">
                  <div className="text-sm font-bold">{won(o.total)}</div>
                  <div className="text-xs font-bold" style={{ color: ORDER_STATUS[o.status]?.color }}>{ORDER_STATUS[o.status]?.label}</div>
                </div>
              </li>
            ))}
          </ul>
        )}
      </Card>

      {(me.isSupplier || me.isAdmin || !isConfigured) && (
        <div className="grid gap-2 sm:grid-cols-2">
          {(me.isSupplier || !isConfigured) && <Link href="/supplier" className={btnLine} style={{ borderColor: "var(--input-border)" }}>업체 페이지</Link>}
          {(me.isAdmin || !isConfigured) && <Link href="/admin/model" className={btnLine} style={{ borderColor: "var(--input-border)" }}>관리자 · 모델 운영</Link>}
        </div>
      )}
    </PageShell>
  );
}

/** 100만P 를 넘은 소개 감사 포인트를 돈으로 받기 (관리자가 켜 두었을 때만). 끄기로 예고된 날이 있으면 미리 알린다. */
function AdCash({ me, user, reload }: { me: MeView; user: Parameters<typeof market>[0]; reload: () => Promise<void> | void }) {
  const [mode, setMode] = useState<AdCashMode>("invoice");
  const [account, setAccount] = useState("");
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState<{ tone: "ok" | "error"; text: string } | null>(null);
  const offAt = me.settings.adCashOffAt;
  if (!me.adCashOpen) {
    return null;
  }
  const b = adCashBreakdown(me.adCashable, mode);
  const send = async () => {
    if (busy) return;
    setBusy(true);
    setMsg(null);
    try {
      const r = await market<{ pay: number }>(user, "requestAdCash", { amount: me.adCashable, mode, account });
      setMsg({ tone: "ok", text: `${r.pay.toLocaleString()}원 지급을 신청했습니다. 관리자가 확인한 뒤 보냅니다.` });
      setAccount("");
      await reload();
    } catch (err) {
      setMsg({ tone: "error", text: marketErrorMessage(err) });
    } finally {
      setBusy(false);
    }
  };
  return (
    <div className="mt-3 rounded-xl border p-3" style={{ borderColor: "var(--card-border)" }}>
      <div className="text-sm font-bold">소개 감사 포인트 돈으로 받기 · 지금 바꿀 수 있는 포인트 {won(me.adCashable)}</div>
      <Help className="mt-1">포인트는 제한 없이 쌓이고, 돈으로 바꾸는 것은 내가 낸 돈 안에서만 됩니다. 남은 한도 {me.cashLimit.toLocaleString()}원.</Help>
      {offAt !== null && <Notice tone="warn">{new Date(offAt).toLocaleDateString("ko-KR")}부터는 돈으로 받을 수 없고 상품 구매에만 쓸 수 있습니다.</Notice>}
      {msg && <Notice tone={msg.tone}>{msg.text}</Notice>}
      {me.adCashable > 0 ? (
        <>
          <div className="mt-2 grid grid-cols-2 gap-2">
            {([["invoice", "세금계산서를 끊고 받기"], ["withheld", "세금을 뗀 뒤 받기"]] as const).map(([k, label]) => (
              <button key={k} type="button" aria-pressed={mode === k} onClick={() => setMode(k)}
                className="min-h-11 rounded-xl border px-2 text-sm font-bold active:scale-95"
                style={mode === k ? { background: "var(--primary)", borderColor: "var(--primary)", color: "#fff" } : { borderColor: "var(--input-border)" }}>
                {label}
              </button>
            ))}
          </div>
          <Help className="mt-2">
            {mode === "invoice"
              ? `공급가 ${b.supply.toLocaleString()}원 + 부가세 ${b.vat.toLocaleString()}원 = ${b.pay.toLocaleString()}원을 받습니다. 사업자 세금계산서가 필요합니다.`
              : `부가세 ${b.vat.toLocaleString()}원과 원천징수 3.3% ${b.withholding.toLocaleString()}원을 뺀 ${b.pay.toLocaleString()}원을 받습니다.`}
          </Help>
          <label className="mt-2 block text-xs font-bold" htmlFor="adcash-account" style={{ color: "var(--text-muted)" }}>은행 · 계좌번호 · 예금주</label>
          <input id="adcash-account" value={account} onChange={(e) => setAccount(e.target.value)} className={`${inputCls} mt-1`} maxLength={80} placeholder="예) 국민 123-45-678901 홍길동" />
          <button type="button" onClick={send} disabled={busy || account.trim().length < 8} className={`${btnPrimary} mt-3 w-full`}>
            {busy ? "신청하는 중…" : `${b.pay.toLocaleString()}원 받기 신청`}
          </button>
        </>
      ) : (
        <Help className="mt-1">{me.cashLimit > 0 ? "받은 소개 감사 포인트가 생기면 여기서 돈으로 바꿀 수 있습니다." : "결제한 금액이 있어야 돈으로 바꿀 수 있습니다. 포인트는 상품 구매에 쓸 수 있습니다."}</Help>
      )}
    </div>
  );
}
