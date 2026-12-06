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
      <PageHeader title="모델 운영" sub="영업비와 손익 · 상담 대기 · 추천 파트너 · 공급업체 · 공급가" onRefresh={load} />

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
              <div className="ad-kv"><span className="k">그중 계약 업체 광고비에서 준 금액 (회사 부담 아님)</span><span className="v ad-num">− {fmt(s.referralFeesFromAds)} P</span></div>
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

            <div className="ad-card">
              <div className="ad-card-head">
                <div className="ad-tile"><AdminIcon name="settings" /></div>
                <h2>다른 메뉴로 옮긴 것</h2>
              </div>
              <div className="ad-kv"><span className="k">돈을 보낼 신청 {home.refunds.filter((r) => r.status === "requested").length}건</span><span className="v"><Link href="/admin/withdrawals" style={{ textDecoration: "underline" }}>지급 메뉴</Link></span></div>
              <div className="ad-kv"><span className="k">재고 없음 차감 · 파트너 추천 필수 · 소개 감사 포인트 돈으로 받기</span><span className="v"><Link href="/admin/settings" style={{ textDecoration: "underline" }}>설정 메뉴</Link></span></div>
              <div className="ad-kv"><span className="k">소개 한 건씩 (초록불 · 빨간불)</span><span className="v"><Link href="/admin/reward" style={{ textDecoration: "underline" }}>소개 감사 포인트 메뉴</Link></span></div>
              <div className="ad-kv"><span className="k">나간 돈 장부</span><span className="v"><Link href="/admin/spend" style={{ textDecoration: "underline" }}>장부 메뉴</Link></span></div>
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
