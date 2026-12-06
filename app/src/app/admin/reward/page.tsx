"use client";

import { useState } from "react";
import PageHeader from "@/components/admin/PageHeader";
import KpiCard from "@/components/admin/KpiCard";
import { AdminTabs, LoadingCard, day, fmt, useAdminHome } from "@/components/admin/useAdminHome";
import { AD_MIN_BUDGET, ACCOUNT_UNIT, REFERRAL_FEE_PERCENT, REFERRAL_RELEASE_PERCENT, referralFee } from "@/lib/business-model";
import Legacy from "./Legacy";

/** 소개 감사 포인트 — 소개 한 건씩. 옛 「리워드광고」 자리. 계약 업체 광고는 두 길(가입 · 구매 소개)로 새로 만들었고, 옛 캠페인은 보기 전용. */
export default function AdminReferralPage() {
  const { home, load, run, busy, messages } = useAdminHome();
  const [tab, setTab] = useState<"fees" | "ads" | "old">("fees");
  const [f, setF] = useState({ supplierUid: "", title: "", budget: "", sharePercent: "", signupAmount: "", buyPercent: "", exposureTarget: "", salesTarget: "" });
  const ads = home?.ads ?? [];
  const n = (v: string) => (v.trim() === "" ? 0 : Number(v.replace(/[^0-9.]/g, "")));
  const fees = home?.fees ?? [];
  const green = fees.filter((f) => f.status === "green");
  const red = fees.filter((f) => f.status === "red");
  const sum = (l: typeof fees) => l.reduce((a, f) => a + f.amount, 0);
  const s = home?.summary;

  return (
    <>
      <PageHeader title="소개 감사 포인트" sub={`소개한 회원이 ${fmt(ACCOUNT_UNIT)}원을 결제하면 ${REFERRAL_FEE_PERCENT}% (${fmt(referralFee(ACCOUNT_UNIT))}P) — 소개 한 건씩`} onRefresh={load} />
      {messages}
      <div className="ad-kpis">
        <KpiCard icon="check" tone="success" label="초록불 (쓸 수 있음)" value={home ? sum(green) : null} unit="P" delta={home ? `${green.length}건` : undefined} />
        <KpiCard icon="clock" tone="warning" label="빨간불 (대기)" value={home ? sum(red) : null} unit="P" delta={home ? `${red.length}건` : undefined} />
        <KpiCard icon="transfer" tone="info" label="돈으로 달라고 한 포인트" value={s ? s.adCashPoints : null} unit="P" delta={s ? `보낼 돈 ${fmt(s.adCashPay)}원` : undefined} />
        <KpiCard icon="settings" tone={home?.settings.adCashEnabled ? "success" : "info"} label="돈으로 받기 스위치" value={home ? (home.settings.adCashEnabled ? "켜짐" : "꺼짐") : null} delta="설정 메뉴에서 바꿈" />
      </div>
      {!home ? <LoadingCard /> : (
        <div className="ad-card" style={{ minWidth: 0 }}>
          <AdminTabs tabs={[{ key: "fees", label: "소개 한 건씩", count: fees.length }, { key: "ads", label: "계약 업체 광고", count: ads.filter((a) => a.status === "active").length }, { key: "old", label: "옛 캠페인" }]} active={tab} onChange={setTab} />
          {tab === "fees" ? (
            <>
              <p className="ad-muted" style={{ marginTop: 0 }}>
                소개자의 첫 1건은 바로 초록불입니다. 그다음부터는 소개받은 회원의 구매에서 회사에 남은 금액이 결제액의 {REFERRAL_RELEASE_PERCENT}%({fmt((ACCOUNT_UNIT * REFERRAL_RELEASE_PERCENT) / 100)}원)를 넘으면 초록불이 됩니다.
              </p>
              <div className="ad-tbl-wrap">
                <table className="ad-tbl">
                  <thead><tr><th>날짜</th><th>소개한 회원</th><th>소개받은 회원</th><th>포인트</th><th>상태</th><th>남은 금액이 찬 정도</th></tr></thead>
                  <tbody>
                    {fees.length === 0 && <tr><td colSpan={6} className="ad-muted">소개 감사 포인트가 없습니다.</td></tr>}
                    {fees.map((f) => (
                      <tr key={f.id}>
                        <td className="ad-num">{day(f.createdAt)}</td>
                        <td>{f.partnerName}<div className="ad-muted">{f.partnerEmail}</div></td>
                        <td>{f.fromName}</td>
                        <td className="ad-num">{fmt(f.amount)} P</td>
                        <td style={{ color: f.status === "green" ? "var(--success)" : "var(--danger)", fontWeight: 700 }}>{f.status === "green" ? "초록불" : "빨간불"}</td>
                        <td className="ad-num">{f.marginNeeded > 0 ? `${fmt(f.marginSoFar)} / ${fmt(f.marginNeeded)} 원` : "첫 1건 (바로)"}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </>
          ) : tab === "ads" ? (
            <>
              <p className="ad-muted" style={{ marginTop: 0 }}>
                업체가 건 광고비(최소 {fmt(AD_MIN_BUDGET)}원)를 업체 적립금에서 빼고, 그 가운데 회원 몫만큼만 회원에게 나갑니다.
                길 ① 광고 코드로 가입한 회원 — 노출 · 판매 목표를 채운 뒤에 풀림. 길 ② 소개한 회원이 그 업체 상품을 사게 한 회원 — 구매가 끝나면 바로.
                광고비가 남아 있는 동안에는 소개 감사 포인트도 광고비에서 줍니다. 두 길의 스위치와 회원 몫의 처음 값({home.settings.adDefaultShare}%)은 설정 메뉴에 있습니다.
              </p>
              <div className="ad-tbl-wrap">
                <table className="ad-tbl">
                  <thead><tr><th>광고</th><th>광고비 · 회원 몫</th><th>준 것 / 잠긴 것 / 남은 한도</th><th>길 ① 가입</th><th>길 ② 구매 소개</th><th>노출</th><th>판매</th><th>상태</th></tr></thead>
                  <tbody>
                    {ads.length === 0 && <tr><td colSpan={8} className="ad-muted">건 광고가 없습니다. 아래에서 등록합니다.</td></tr>}
                    {ads.map((a) => (
                      <tr key={a.id}>
                        <td>{a.title}<div className="ad-muted">{a.supplierName} · 코드 {a.code}</div></td>
                        <td className="ad-num">{fmt(a.budget)} 원<div className="ad-muted">{a.sharePercent}% = {fmt(a.pool)} P</div></td>
                        <td className="ad-num">{fmt(a.paid)} / {fmt(a.pending)} / {fmt(a.remaining)} P<div className="ad-muted">그중 소개 감사 {fmt(a.feePaid)} P</div></td>
                        <td className="ad-num">{fmt(a.signupAmount)} P<div className="ad-muted">{a.signups}명</div></td>
                        <td className="ad-num">{a.buyPercent}%</td>
                        <td className="ad-num">{fmt(a.exposures)} / {fmt(a.exposureTarget)}</td>
                        <td className="ad-num">{fmt(a.sales)} / {fmt(a.salesTarget)} 원</td>
                        <td>
                          {a.status === "ended" ? <>끝남<div className="ad-muted">돌려준 광고비 {fmt(a.refunded)} P</div></> : (
                            <>
                              {a.activated ? "목표 달성" : "목표 채우는 중"}
                              <div>
                                <button type="button" className="ad-btn ad-btn-outline ad-btn-sm" style={{ marginTop: 4 }} disabled={!!busy}
                                  onClick={() => run(`end-${a.id}`, "endAd", { id: a.id }, `${a.title} 광고를 끝냈습니다. 남은 광고비를 업체 적립금으로 돌려줬습니다.`)}>
                                  끝내기
                                </button>
                              </div>
                            </>
                          )}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>

              <h3 style={{ margin: "var(--ad-sp-lg) 0 var(--ad-sp-sm)", fontSize: "var(--ad-font-lg)" }}>광고 등록</h3>
              <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(200px, 1fr))", gap: 10 }}>
                <div className="ad-field">
                  <label htmlFor="ad-sup">업체</label>
                  <select id="ad-sup" className="ad-input" value={f.supplierUid} onChange={(e) => setF({ ...f, supplierUid: e.target.value })}>
                    <option value="">업체를 고르세요</option>
                    {home.suppliers.map((sp) => <option key={sp.uid} value={sp.uid}>{sp.name} (적립금 {fmt(sp.points)}P)</option>)}
                  </select>
                </div>
                <div className="ad-field"><label htmlFor="ad-title">광고 이름</label><input id="ad-title" className="ad-input" maxLength={40} value={f.title} onChange={(e) => setF({ ...f, title: e.target.value })} placeholder="예) 12월 크림 광고" /></div>
                <div className="ad-field"><label htmlFor="ad-budget">광고비 (원, 최소 {fmt(AD_MIN_BUDGET)})</label><input id="ad-budget" className="ad-input" inputMode="numeric" value={f.budget} onChange={(e) => setF({ ...f, budget: e.target.value })} placeholder="500000" /></div>
                <div className="ad-field"><label htmlFor="ad-share">회원 몫 (%, 비우면 {home.settings.adDefaultShare})</label><input id="ad-share" className="ad-input" inputMode="numeric" value={f.sharePercent} onChange={(e) => setF({ ...f, sharePercent: e.target.value })} placeholder={String(home.settings.adDefaultShare)} /></div>
                <div className="ad-field"><label htmlFor="ad-signup">길 ① 가입 1명에 주는 포인트</label><input id="ad-signup" className="ad-input" inputMode="numeric" value={f.signupAmount} onChange={(e) => setF({ ...f, signupAmount: e.target.value })} placeholder="30000" /></div>
                <div className="ad-field"><label htmlFor="ad-buy">길 ② 구매 금액의 몇 % (0~50)</label><input id="ad-buy" className="ad-input" inputMode="decimal" value={f.buyPercent} onChange={(e) => setF({ ...f, buyPercent: e.target.value })} placeholder="10" /></div>
                <div className="ad-field"><label htmlFor="ad-exp">노출 목표 (회)</label><input id="ad-exp" className="ad-input" inputMode="numeric" value={f.exposureTarget} onChange={(e) => setF({ ...f, exposureTarget: e.target.value })} placeholder="100" /></div>
                <div className="ad-field"><label htmlFor="ad-sales">최소 판매 목표 (원)</label><input id="ad-sales" className="ad-input" inputMode="numeric" value={f.salesTarget} onChange={(e) => setF({ ...f, salesTarget: e.target.value })} placeholder="1000000" /></div>
              </div>
              <button type="button" className="ad-btn ad-btn-primary" style={{ marginTop: 10 }} disabled={!!busy || !f.supplierUid || f.title.trim().length < 2 || n(f.budget) < AD_MIN_BUDGET}
                onClick={() => run("ad-new", "createAd", {
                  supplierUid: f.supplierUid, title: f.title, budget: n(f.budget), ...(f.sharePercent.trim() ? { sharePercent: n(f.sharePercent) } : {}),
                  signupAmount: n(f.signupAmount), buyPercent: n(f.buyPercent), exposureTarget: n(f.exposureTarget), salesTarget: n(f.salesTarget),
                }, `${f.title} 광고를 등록했습니다. 광고비 ${fmt(n(f.budget))}원을 업체 적립금에서 뺐습니다.`).then(() => setF({ supplierUid: "", title: "", budget: "", sharePercent: "", signupAmount: "", buyPercent: "", exposureTarget: "", salesTarget: "" }))}>
                {busy === "ad-new" ? "등록하는 중…" : "광고 등록 (광고비를 업체 적립금에서 뺌)"}
              </button>
            </>
          ) : (
            <p className="ad-muted" style={{ margin: 0 }}>옛 방식의 캠페인 기록입니다. 아래에서 보기만 할 수 있습니다.</p>
          )}
        </div>
      )}
      {tab === "old" && <Legacy />}
    </>
  );
}
