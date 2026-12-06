"use client";

import { useCallback, useEffect, useState } from "react";
import Link from "next/link";
import { useAuth } from "@/contexts/AuthContext";
import PageHeader from "@/components/admin/PageHeader";
import AdminIcon from "@/components/admin/AdminIcon";
import { market, marketErrorMessage } from "@/lib/market-client";
import type { AdminHome } from "@/lib/market-core";
import { EXPENSE_ACCOUNTS, STOCKOUT_COMP_PERCENT, breakEvenSupplyPercent, categoryName, ECO_GREEN_MARGIN, ECO_YELLOW_MARGIN, ecoLight } from "@/lib/business-model";

const fmt = (n: number) => Math.round(n).toLocaleString("ko-KR");
const toInt = (s: string) => parseInt(s.replace(/[^0-9]/g, ""), 10);

export default function AdminModelPage() {
  const { user } = useAuth();
  const [home, setHome] = useState<AdminHome | null>(null);
  const [error, setError] = useState("");
  const [note, setNote] = useState("");
  const [busy, setBusy] = useState("");
  const [partnerEmail, setPartnerEmail] = useState("");
  const [supplierEmail, setSupplierEmail] = useState("");
  const [supplierName, setSupplierName] = useState("");
  const [prices, setPrices] = useState<Record<string, string>>({});
  const [offDate, setOffDate] = useState("");
  const [holdEmail, setHoldEmail] = useState("");
  const [holdReason, setHoldReason] = useState("");

  const load = useCallback(async () => {
    if (!user) return;
    try {
      setHome(await market<AdminHome>(user, "adminHome"));
      setError("");
    } catch (err) {
      setError(marketErrorMessage(err));
    }
  }, [user]);

  useEffect(() => {
    load();
  }, [load]);

  const run = async (key: string, op: Parameters<typeof market>[1], args: Record<string, unknown>, okText: string) => {
    if (busy || !user) return;
    setBusy(key);
    setError("");
    setNote("");
    try {
      await market(user, op, args);
      setNote(okText);
      await load();
    } catch (err) {
      setError(marketErrorMessage(err));
    } finally {
      setBusy("");
    }
  };

  const s = home?.summary;
  const net = s ? s.margin - s.opex : 0;

  return (
    <>
      <PageHeader title="모델 운영" sub="영업비 · 추천 파트너 · 공급업체 · 공급가 · 재고 없음 차감" onRefresh={load} />

      {error && (
        <div className="ad-callout error" role="alert" style={{ marginTop: 0, marginBottom: "var(--ad-sp-lg)" }}>
          <AdminIcon name="alert" />
          <div>{error}</div>
        </div>
      )}
      {note && (
        <div className="ad-callout" role="status" style={{ marginTop: 0, marginBottom: "var(--ad-sp-lg)" }}>
          <AdminIcon name="shield" />
          <div>{note}</div>
        </div>
      )}

      {!home || !s ? (
        <div className="ad-card"><p className="ad-muted">불러오는 중…</p></div>
      ) : (
        <>
          <div className="ad-grid-2-1">
            <div className="ad-card">
              <div className="ad-card-head">
                <div className="ad-tile"><AdminIcon name="scale" /></div>
                <h2>영업비와 손익</h2>
              </div>
              <div className="ad-kv"><span className="k">들어온 현금 (100만원 결제 {s.paidActivations}건)</span><span className="v ad-num">{fmt(s.cashIn)} 원</span></div>
              <div className="ad-kv"><span className="k">발행한 포인트 (100만 + 추가 20만)</span><span className="v ad-num">{fmt(s.pointsIssued)} P</span></div>
              <div className="ad-kv"><span className="k">영업비 ① 추가 20%</span><span className="v ad-num">{fmt(s.bonus)} P</span></div>
              <div className="ad-kv"><span className="k">영업비 ② 소개 감사 포인트 5% (초록불만)</span><span className="v ad-num">{fmt(s.referralFees)} P</span></div>
              <div className="ad-kv"><span className="k"><b>영업비 합계</b></span><span className="v ad-num"><b>{fmt(s.opex)} P</b></span></div>
              <div className="ad-kv"><span className="k">제공 완료 판매가 − 공급가 (판매 차액)</span><span className="v ad-num">{fmt(s.salesCompleted)} − {fmt(s.supplyCompleted)} = {fmt(s.margin)} P</span></div>
              <div className="ad-kv">
                <span className="k">실제 판매 마진 (제공 완료 기준)</span>
                <span className="v ad-num">
                  {(() => {
                    const m = s.salesCompleted > 0 ? Math.round((s.margin / s.salesCompleted) * 1000) / 10 : null;
                    const l = ecoLight(m);
                    return `${m === null ? "—" : `${m}%`} · ${l === "green" ? "초록불" : l === "yellow" ? "노란불" : "빨간불"} (노란불 ${ECO_YELLOW_MARGIN}% · 초록불 ${ECO_GREEN_MARGIN}%)`;
                  })()}
                </span>
              </div>
              <div className="ad-kv">
                <span className="k"><b>판매 차액 − 영업비</b></span>
                <span className="v ad-num" style={{ color: net >= 0 ? "var(--success)" : "var(--danger)" }}><b>{net >= 0 ? "+" : "−"}{fmt(Math.abs(net))} P</b></span>
              </div>
              <div className="ad-card-foot">
                공급가가 판매가의 {breakEvenSupplyPercent(false)}% (추천 가입 회원은 {breakEvenSupplyPercent(true)}%) 보다 높으면 팔 때마다 손해입니다.
                <Link href="/business-model" style={{ marginLeft: 6, textDecoration: "underline" }}>계산 근거</Link>
              </div>
            </div>

            <div className="ad-card">
              <div className="ad-card-head">
                <div className="ad-tile"><AdminIcon name="shield" /></div>
                <h2>지금 남아 있는 것</h2>
              </div>
              <div className="ad-kv"><span className="k">회원이 아직 안 쓴 포인트</span><span className="v ad-num">{fmt(s.pointsOutstanding)} P</span></div>
              <div className="ad-kv"><span className="k">업체에 줄 적립금</span><span className="v ad-num">{fmt(s.supplierPayable)} P</span></div>
              <div className="ad-kv"><span className="k">업체 확인 중인 주문</span><span className="v ad-num">{fmt(s.salesPending)} P</span></div>
              <div className="ad-kv"><span className="k">재고 없음 보상 (업체 → 고객)</span><span className="v ad-num">{fmt(s.stockoutComp)} P</span></div>
              <div className="ad-kv"><span className="k">안 쓴 금액 환불 신청 (사라진 추가 포인트)</span><span className="v ad-num">{fmt(s.unusedRefundRequested)} 원 ({fmt(s.bonusForfeited)} P)</span></div>
              <div className="ad-kv"><span className="k">{EXPENSE_ACCOUNTS.data} 계정 (캐시백)</span><span className="v ad-num">{fmt(s.expenseData)} 원</span></div>
              <div className="ad-kv"><span className="k">{EXPENSE_ACCOUNTS.marketing} 계정 (초록불 소개 감사 포인트 / 그중 현금 신청)</span><span className="v ad-num">{fmt(s.expenseMarketing)} P / {fmt(s.adCashPay)} 원</span></div>
              <div className="ad-kv"><span className="k">잠겨 있는 추가 포인트</span><span className="v ad-num">{fmt(s.depositHeld)} P</span></div>
              <div className="ad-kv"><span className="k">추가 포인트 → 포인트로 쓰기</span><span className="v ad-num">{fmt(s.depositUsed)} P</span></div>
              <div className="ad-kv"><span className="k">캐시백 (신청 / 송금 완료)</span><span className="v ad-num">{fmt(s.depositRefundRequested)} / {fmt(s.depositRefundPaid)} 원</span></div>
              <div className="ad-kv"><span className="k">빨간불 소개 감사 포인트 (대기)</span><span className="v ad-num">{fmt(s.referralFeesPending)} P</span></div>
            </div>
          </div>

          <div className="ad-grid-2-1">
            <div className="ad-card">
              <div className="ad-card-head">
                <div className="ad-tile"><AdminIcon name="settings" /></div>
                <h2>재고 없음 차감</h2>
              </div>
              <p className="ad-muted" style={{ marginTop: 0 }}>
                주문 뒤 업체가 재고가 없다고 하면 고객에게 상품값을 돌려줍니다. 켜 두면 주문 금액의 {STOCKOUT_COMP_PERCENT}%를 업체 적립금에서 빼서 고객에게 더 줍니다.
              </p>
              <div className="ad-toggle-grid">
                <button type="button" aria-pressed={home.settings.stockoutPenaltyEnabled} className={`ad-toggle ${home.settings.stockoutPenaltyEnabled ? "on-success" : ""}`.trim()} disabled={!!busy}
                  onClick={() => !home.settings.stockoutPenaltyEnabled && run("pen", "setSetting", { key: "stockoutPenaltyEnabled", value: true }, "재고 없음 차감을 켰습니다.")}>
                  켜기{home.settings.stockoutPenaltyEnabled ? " (지금)" : ""}
                </button>
                <button type="button" aria-pressed={!home.settings.stockoutPenaltyEnabled} className={`ad-toggle ${!home.settings.stockoutPenaltyEnabled ? "on-warning" : ""}`.trim()} disabled={!!busy}
                  onClick={() => home.settings.stockoutPenaltyEnabled && run("pen", "setSetting", { key: "stockoutPenaltyEnabled", value: false }, "재고 없음 차감을 껐습니다. 환급만 합니다.")}>
                  끄기{!home.settings.stockoutPenaltyEnabled ? " (지금)" : ""}
                </button>
              </div>
            </div>

            <div className="ad-card">
              <div className="ad-card-head">
                <div className="ad-tile"><AdminIcon name="users" /></div>
                <h2>파트너 추천 필수</h2>
              </div>
              <p className="ad-muted" style={{ marginTop: 0 }}>켜 두면 추천 코드를 넣은 회원만 120 장보기를 시작할 수 있습니다 (초기 기간).</p>
              <div className="ad-toggle-grid">
                <button type="button" aria-pressed={home.settings.requirePartnerReferral} className={`ad-toggle ${home.settings.requirePartnerReferral ? "on-success" : ""}`.trim()} disabled={!!busy}
                  onClick={() => !home.settings.requirePartnerReferral && run("ref", "setSetting", { key: "requirePartnerReferral", value: true }, "추천 필수를 켰습니다.")}>
                  켜기{home.settings.requirePartnerReferral ? " (지금)" : ""}
                </button>
                <button type="button" aria-pressed={!home.settings.requirePartnerReferral} className={`ad-toggle ${!home.settings.requirePartnerReferral ? "on-warning" : ""}`.trim()} disabled={!!busy}
                  onClick={() => home.settings.requirePartnerReferral && run("ref", "setSetting", { key: "requirePartnerReferral", value: false }, "추천 필수를 껐습니다. 누구나 120 장보기를 시작할 수 있습니다.")}>
                  끄기{!home.settings.requirePartnerReferral ? " (지금)" : ""}
                </button>
              </div>
            </div>
          </div>

          <div className="ad-grid-2-1">
            <div className="ad-card">
              <div className="ad-card-head">
                <div className="ad-tile"><AdminIcon name="settings" /></div>
                <h2>소개 감사 포인트 돈으로 받기</h2>
              </div>
              <p className="ad-muted" style={{ marginTop: 0 }}>
                꺼져 있으면 소개 감사 포인트는 상품 구매에만 씁니다. 켜면 회원이 낸 돈 안에서 소개 감사 포인트를 세금계산서(부가세 포함 금액 = 포인트) 또는 부가세·원천징수 3.3%를 뺀 금액으로 받을 수 있습니다.
                끌 때는 날짜를 정하고, 그날까지 소개자 화면에 미리 안내가 뜹니다.
              </p>
              {(() => {
                const st = home.settings;
                const closing = st.adCashEnabled && st.adCashOffAt !== null && st.adCashOffAt > Date.now();
                const open = st.adCashEnabled && (st.adCashOffAt === null || st.adCashOffAt > Date.now());
                return (
                  <>
                    <div className="ad-toggle-grid">
                      <button type="button" aria-pressed={open && !closing} className={`ad-toggle ${open && !closing ? "on-success" : ""}`.trim()} disabled={!!busy}
                        onClick={() => (!open || closing) && run("adcash", "setAdCash", { on: true }, "소개 감사 포인트를 돈으로 받을 수 있게 켰습니다.")}>
                        켜기{open && !closing ? " (지금)" : ""}
                      </button>
                      <button type="button" aria-pressed={!open || closing} className={`ad-toggle ${!open || closing ? "on-warning" : ""}`.trim()} disabled={!!busy || !open || closing || !offDate}
                        onClick={() => run("adcash", "setAdCash", { on: false, offAt: new Date(`${offDate}T00:00:00`).getTime() }, `${offDate}부터 꺼집니다. 그날까지 소개자 화면에 안내가 뜹니다.`)}>
                        {closing ? `${new Date(st.adCashOffAt as number).toLocaleDateString("ko-KR")}부터 꺼짐` : !open ? "꺼짐 (지금)" : "이 날짜부터 끄기"}
                      </button>
                    </div>
                    {open && !closing && (
                      <div className="ad-field" style={{ marginTop: 10 }}>
                        <label htmlFor="adcash-off">끄는 날짜 (내일 이후)</label>
                        <input id="adcash-off" type="date" className="ad-input" value={offDate} onChange={(e) => setOffDate(e.target.value)} />
                      </div>
                    )}
                  </>
                );
              })()}
            </div>

            <div className="ad-card" style={{ minWidth: 0 }}>
              <div className="ad-card-head">
                <div className="ad-tile"><AdminIcon name="users" /></div>
                <h2>상담 대기 {home.holds.length}명</h2>
              </div>
              <p className="ad-muted" style={{ marginTop: 0 }}>캐시백을 2번 잇달아 받은 회원은 자동으로 걸립니다. 걸린 회원은 다음 결제·구매 때 「상담 뒤에 진행」 안내를 봅니다. 상담한 뒤 풀어 주세요.</p>
              <div className="ad-tbl-wrap">
                <table className="ad-tbl">
                  <thead><tr><th>회원</th><th>이유</th><th>풀기</th></tr></thead>
                  <tbody>
                    {home.holds.length === 0 && <tr><td colSpan={3} className="ad-muted">상담 대기 중인 회원이 없습니다.</td></tr>}
                    {home.holds.map((h) => (
                      <tr key={h.uid}>
                        <td>{h.name}<div className="ad-muted">{h.email}</div></td>
                        <td>{h.reason}</td>
                        <td>
                          <button type="button" className="ad-btn ad-btn-secondary ad-btn-sm" disabled={!!busy}
                            onClick={() => run(`hold-${h.uid}`, "setHold", { email: h.email, on: false }, `${h.name}님의 상담 대기를 풀었습니다.`)}>
                            상담 끝 · 풀기
                          </button>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
              <div className="ad-field" style={{ marginTop: 10 }}>
                <label htmlFor="hold-email">직접 걸기 — 회원 이메일</label>
                <input id="hold-email" className="ad-input" value={holdEmail} onChange={(e) => setHoldEmail(e.target.value)} placeholder="member@example.com" />
              </div>
              <div className="ad-field">
                <label htmlFor="hold-reason">이유</label>
                <input id="hold-reason" className="ad-input" value={holdReason} onChange={(e) => setHoldReason(e.target.value)} maxLength={80} placeholder="예) 결제 뒤 바로 환불을 되풀이함" />
              </div>
              <button type="button" className="ad-btn ad-btn-secondary" disabled={!!busy || !holdEmail.trim()}
                onClick={() => run("hold-new", "setHold", { email: holdEmail, on: true, reason: holdReason }, "상담 대기를 걸었습니다.").then(() => { setHoldEmail(""); setHoldReason(""); })}>
                상담 대기 걸기
              </button>
            </div>
          </div>

          <div className="ad-grid-2-1">
            <div className="ad-card" style={{ minWidth: 0 }}>
              <div className="ad-card-head">
                <div className="ad-tile"><AdminIcon name="deposit" /></div>
                <h2>돈을 보낼 신청 {home.refunds.filter((r) => r.status === "requested").length}건</h2>
              </div>
              <p className="ad-muted" style={{ marginTop: 0 }}>캐시백 · 안 쓴 금액 환불 · 소개 감사 포인트 현금 신청입니다. 카드 부분 취소나 계좌 송금을 한 뒤 「송금 완료」를 누릅니다. 앱이 돈을 보내지는 않습니다.</p>
              <div className="ad-tbl-wrap">
                <table className="ad-tbl">
                  <thead><tr><th>회원</th><th>종류</th><th>보낼 돈</th><th>보내는 길</th><th>지급 계정</th><th>상태</th></tr></thead>
                  <tbody>
                    {home.refunds.length === 0 && <tr><td colSpan={6} className="ad-muted">신청이 없습니다.</td></tr>}
                    {home.refunds.map((r) => (
                      <tr key={r.id}>
                        <td>{r.userName}<div className="ad-muted">{r.email}</div></td>
                        <td>{r.kind === "unused" ? "안 쓴 금액 환불" : r.kind === "ad_cash" ? `소개 감사 포인트 ${fmt(r.amount)}P · ${r.mode === "invoice" ? "세금계산서" : "원천징수 뒤"}` : "캐시백"}</td>
                        <td className="ad-num">{fmt(r.pay)} 원</td>
                        <td>{r.payout === "card" ? "카드 부분 취소" : r.account}</td>
                        <td>{r.expense ? EXPENSE_ACCOUNTS[r.expense] : "결제 취소"}</td>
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
            </div>

          </div>

          <div className="ad-card">
            <div className="ad-card-head">
              <div className="ad-tile"><AdminIcon name="users" /></div>
              <h2>비즈니스 파트너 {home.partners.length}명</h2>
            </div>
            <div className="ad-inline-form" style={{ display: "flex", gap: 8, flexWrap: "wrap", marginBottom: 12 }}>
              <input className="ad-input" style={{ flex: "1 1 220px" }} placeholder="가입한 회원의 이메일" aria-label="파트너로 지정할 이메일" value={partnerEmail} onChange={(e) => setPartnerEmail(e.target.value)} />
              <button type="button" className="ad-btn ad-btn-primary" disabled={!!busy || !partnerEmail.trim()}
                onClick={() => run("partner", "setPartner", { email: partnerEmail, on: true }, `${partnerEmail}을(를) 파트너로 지정했습니다.`).then(() => setPartnerEmail(""))}>
                {busy === "partner" ? "지정 중…" : "파트너로 지정"}
              </button>
            </div>
            <div className="ad-tbl-wrap">
              <table className="ad-tbl">
                <thead><tr><th>이름</th><th>이메일</th><th>추천 코드</th><th>추천한 회원</th><th>받은 소개 감사 포인트 (초록불)</th><th>해제</th></tr></thead>
                <tbody>
                  {home.partners.length === 0 && <tr><td colSpan={6} className="ad-muted">지정한 파트너가 없습니다.</td></tr>}
                  {home.partners.map((p) => (
                    <tr key={p.uid}>
                      <td>{p.name}</td><td>{p.email}</td><td><b>{p.code}</b></td>
                      <td className="ad-num">{p.referred}명</td><td className="ad-num">{fmt(p.feeTotal)} P</td>
                      <td><button type="button" className="ad-btn ad-btn-outline ad-btn-sm" disabled={!!busy} onClick={() => run("partner-off", "setPartner", { email: p.email, on: false }, `${p.name}님의 파트너 지정을 풀었습니다.`)}>해제</button></td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>

          <div className="ad-card">
            <div className="ad-card-head">
              <div className="ad-tile"><AdminIcon name="receipt" /></div>
              <h2>공급업체 {home.suppliers.length}곳</h2>
            </div>
            <div style={{ display: "flex", gap: 8, flexWrap: "wrap", marginBottom: 12 }}>
              <input className="ad-input" style={{ flex: "1 1 200px" }} placeholder="가입한 회원의 이메일" aria-label="업체로 지정할 이메일" value={supplierEmail} onChange={(e) => setSupplierEmail(e.target.value)} />
              <input className="ad-input" style={{ flex: "1 1 160px" }} placeholder="업체 이름" aria-label="업체 이름" value={supplierName} onChange={(e) => setSupplierName(e.target.value)} />
              <button type="button" className="ad-btn ad-btn-primary" disabled={!!busy || !supplierEmail.trim()}
                onClick={() => run("supplier", "setSupplier", { email: supplierEmail, name: supplierName, on: true }, `${supplierName || supplierEmail}을(를) 공급업체로 지정했습니다.`).then(() => { setSupplierEmail(""); setSupplierName(""); })}>
                {busy === "supplier" ? "지정 중…" : "업체로 지정"}
              </button>
            </div>
            <div className="ad-tbl-wrap">
              <table className="ad-tbl">
                <thead><tr><th>업체</th><th>이메일</th><th>상품 수</th><th>적립금</th></tr></thead>
                <tbody>
                  {home.suppliers.length === 0 && <tr><td colSpan={4} className="ad-muted">지정한 업체가 없습니다.</td></tr>}
                  {home.suppliers.map((p) => (
                    <tr key={p.uid}><td>{p.name}</td><td>{p.email}</td><td className="ad-num">{p.products}개</td><td className="ad-num">{fmt(p.points)} P</td></tr>
                  ))}
                </tbody>
              </table>
            </div>
            <div className="ad-card-foot">상품 올리기와 주문 처리는 <Link href="/supplier" style={{ textDecoration: "underline" }}>업체 페이지</Link>에서 합니다.</div>
          </div>

          <div className="ad-card">
            <div className="ad-card-head">
              <div className="ad-tile"><AdminIcon name="deposit" /></div>
              <h2>공급가 관리 · 상품 {home.products.length}개</h2>
            </div>
            <p className="ad-muted" style={{ marginTop: 0 }}>공급가는 고객과 다른 업체에게 보이지 않습니다. 공급가를 정한 상품만 고객에게 보입니다.</p>
            <div className="ad-tbl-wrap">
              <table className="ad-tbl">
                <thead><tr><th>상품</th><th>업체</th><th>종목</th><th>판매가</th><th>희망 공급가</th><th>확정 공급가</th><th>판매가 대비</th><th>재고</th><th>바꾸기</th></tr></thead>
                <tbody>
                  {home.products.length === 0 && <tr><td colSpan={9} className="ad-muted">올라온 상품이 없습니다.</td></tr>}
                  {home.products.map((p) => {
                    const ratio = p.supplyPrice != null && p.price ? Math.round((p.supplyPrice / p.price) * 1000) / 10 : null;
                    const draft = prices[p.id] ?? "";
                    return (
                      <tr key={p.id}>
                        <td>{p.name}{!p.active && <span className="ad-muted"> (판매 중지)</span>}</td>
                        <td>{p.supplierName}</td>
                        <td>{categoryName(p.categoryId)}</td>
                        <td className="ad-num">{fmt(p.price)}</td>
                        <td className="ad-num">{p.proposedSupplyPrice != null ? fmt(p.proposedSupplyPrice) : "—"}</td>
                        <td className="ad-num">{p.supplyPrice != null ? fmt(p.supplyPrice) : <span style={{ color: "var(--ad-warning)" }}>미정</span>}</td>
                        <td className="ad-num" style={{ color: ratio !== null && ratio > breakEvenSupplyPercent(false) ? "var(--danger)" : undefined }}>{ratio !== null ? `${ratio}%` : "—"}</td>
                        <td className="ad-num">{p.stock}</td>
                        <td>
                          <div style={{ display: "flex", gap: 6 }}>
                            <input className="ad-input" style={{ width: 110 }} inputMode="numeric" placeholder="공급가" aria-label={`${p.name} 공급가`} value={draft} onChange={(e) => setPrices({ ...prices, [p.id]: e.target.value })} />
                            <button type="button" className="ad-btn ad-btn-secondary ad-btn-sm" disabled={!!busy || !draft}
                              onClick={() => run(`price-${p.id}`, "setSupplyPrice", { productId: p.id, price: toInt(draft) }, `${p.name} 공급가를 ${fmt(toInt(draft))}P로 정했습니다.`).then(() => setPrices((v) => ({ ...v, [p.id]: "" })))}>
                              확정
                            </button>
                          </div>
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          </div>
        </>
      )}
    </>
  );
}
