"use client";

import { useState } from "react";
import PageHeader from "@/components/admin/PageHeader";
import AdminIcon from "@/components/admin/AdminIcon";
import { LoadingCard, useAdminHome } from "@/components/admin/useAdminHome";
import { STOCKOUT_COMP_PERCENT } from "@/lib/business-model";
import Legacy from "./Legacy";

/** 설정 — 지금 규칙의 스위치 세 개를 한곳에. 옛 설정(분배 모드 · 리워드광고 상수)은 아래 「옛 기능」 묶음. */
export default function AdminSettingsPage() {
  const { home, run, busy, messages } = useAdminHome();
  const [offDate, setOffDate] = useState("");
  const [draft, setDraft] = useState<Record<string, string>>({});
  const st = home?.settings;
  // 입력 칸: 고치기 전에는 저장된 값을 보여 준다
  const val = (k: "contactPhone" | "contactKakao" | "notifyEmail" | "notifyTelegram" | "bankAccount" | "adDefaultShare") => draft[k] ?? (st ? String(st[k]) : "");
  const set = (k: string, v: string) => setDraft((d) => ({ ...d, [k]: v }));
  const cfg = (key: string, patch: Record<string, unknown>, ok: string) => run(key, "setConfig", { patch }, ok).then(() => setDraft({}));
  const two = (on: boolean, onLabel: string, offLabel: string, toOn: () => void, toOff: () => void) => (
    <div className="ad-toggle-grid">
      <button type="button" aria-pressed={on} className={`ad-toggle ${on ? "on-success" : ""}`.trim()} disabled={!!busy} onClick={() => !on && toOn()}>{onLabel}{on ? " (지금)" : ""}</button>
      <button type="button" aria-pressed={!on} className={`ad-toggle ${!on ? "on-warning" : ""}`.trim()} disabled={!!busy} onClick={() => on && toOff()}>{offLabel}{!on ? " (지금)" : ""}</button>
    </div>
  );

  return (
    <>
      <PageHeader title="설정" sub="지금 규칙의 스위치 · 옛 기능" />
      {messages}
      {!home ? <LoadingCard /> : (
        <>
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
          </div>
          <div className="ad-grid-2-1">
            <div className="ad-card">
              <div className="ad-card-head">
                <div className="ad-tile"><AdminIcon name="megaphone" /></div>
                <h2>결제 문의 방식</h2>
              </div>
              <p className="ad-muted" style={{ marginTop: 0 }}>결제창에서 회원이 문의하는 길을 고릅니다. 「문의 칸」은 회원이 글을 남기면 관리자 결제 메뉴에 쌓이고, 「전화 · 카카오톡」은 결제창에 번호와 채널을 보여 줍니다.</p>
              {two(home.settings.contactMode === "form", "문의 칸으로 받기", "전화 · 카카오톡 보여 주기",
                () => cfg("contact", { contactMode: "form" }, "결제창에 문의 칸을 보여 줍니다."),
                () => cfg("contact", { contactMode: "direct", contactPhone: val("contactPhone"), contactKakao: val("contactKakao") }, "결제창에 전화번호와 카카오톡 채널을 보여 줍니다."))}
              <div className="ad-field" style={{ marginTop: 10 }}><label htmlFor="cf-phone">문의 전화번호</label><input id="cf-phone" className="ad-input" maxLength={30} value={val("contactPhone")} onChange={(e) => set("contactPhone", e.target.value)} placeholder="예) 02-123-4567" /></div>
              <div className="ad-field"><label htmlFor="cf-kakao">카카오톡 채널 주소</label><input id="cf-kakao" className="ad-input" maxLength={120} value={val("contactKakao")} onChange={(e) => set("contactKakao", e.target.value)} placeholder="예) https://pf.kakao.com/..." /></div>
              <div className="ad-field"><label htmlFor="cf-mail">문의 알림을 받을 이메일</label><input id="cf-mail" className="ad-input" maxLength={80} value={val("notifyEmail")} onChange={(e) => set("notifyEmail", e.target.value)} placeholder="예) help@example.com" /></div>
              <div className="ad-field"><label htmlFor="cf-tg">문의 알림을 받을 텔레그램 (채팅 ID)</label><input id="cf-tg" className="ad-input" maxLength={40} value={val("notifyTelegram")} onChange={(e) => set("notifyTelegram", e.target.value)} placeholder="예) 123456789" /></div>
              <button type="button" className="ad-btn ad-btn-secondary" disabled={!!busy}
                onClick={() => cfg("contact-save", { contactPhone: val("contactPhone"), contactKakao: val("contactKakao"), notifyEmail: val("notifyEmail"), notifyTelegram: val("notifyTelegram") }, "문의 연락처를 저장했습니다.")}>
                연락처 저장
              </button>
              <div className="ad-card-foot">알림 받을 곳은 회원에게 보이지 않습니다. 이메일 · 텔레그램으로 실제 보내는 것은 서버에 보내는 열쇠(메일 서버 · 텔레그램 봇 토큰)를 넣은 뒤부터 됩니다. 그 전에는 결제 메뉴 옆 숫자로만 알 수 있습니다.</div>
            </div>

            <div className="ad-card">
              <div className="ad-card-head">
                <div className="ad-tile"><AdminIcon name="deposit" /></div>
                <h2>계좌 입금 안내</h2>
              </div>
              <p className="ad-muted" style={{ marginTop: 0 }}>계좌 입금을 고른 회원에게 결제창에서 무엇을 보여 줄지 고릅니다.</p>
              {two(home.settings.bankMode === "ask", "문의하면 안내", "계좌를 바로 보여 주기",
                () => cfg("bank", { bankMode: "ask" }, "결제창에 「문의하시면 안내해 드립니다」를 보여 줍니다."),
                () => cfg("bank", { bankMode: "show", bankAccount: val("bankAccount") }, "결제창에 입금 계좌를 보여 줍니다."))}
              <div className="ad-field" style={{ marginTop: 10 }}><label htmlFor="cf-bank">입금 계좌 (은행 · 계좌번호 · 예금주)</label><input id="cf-bank" className="ad-input" maxLength={80} value={val("bankAccount")} onChange={(e) => set("bankAccount", e.target.value)} placeholder="예) 국민 123-45-678901 (주)다랜드" /></div>
              <button type="button" className="ad-btn ad-btn-secondary" disabled={!!busy} onClick={() => cfg("bank-save", { bankAccount: val("bankAccount") }, "입금 계좌를 저장했습니다.")}>계좌 저장</button>
            </div>
          </div>

          <div className="ad-grid-2-1">
            <div className="ad-card">
              <div className="ad-card-head">
                <div className="ad-tile"><AdminIcon name="megaphone" /></div>
                <h2>계약 업체 광고 — 두 길</h2>
              </div>
              <p className="ad-muted" style={{ marginTop: 0 }}>길 ① 광고 코드로 새로 가입한 회원에게 가입 포인트 (광고가 노출 · 판매 목표를 채운 뒤에 쓸 수 있음)</p>
              {two(home.settings.adSignupTrack, "켜기", "끄기", () => cfg("ad1", { adSignupTrack: true }, "길 ①을 켰습니다."), () => cfg("ad1", { adSignupTrack: false }, "길 ①을 껐습니다. 광고 코드로 가입해도 가입 포인트가 생기지 않습니다."))}
              <p className="ad-muted" style={{ marginBottom: 0 }}>길 ② 상품 공유 링크를 만든 회원에게, 그 링크로 들어온 구매 금액의 몇 %</p>
              {two(home.settings.adBuyTrack, "켜기", "끄기", () => cfg("ad2", { adBuyTrack: true }, "길 ②를 켰습니다."), () => cfg("ad2", { adBuyTrack: false }, "길 ②를 껐습니다."))}
            </div>

            <div className="ad-card">
              <div className="ad-card-head">
                <div className="ad-tile"><AdminIcon name="scale" /></div>
                <h2>광고비 가운데 회원 몫</h2>
              </div>
              <p className="ad-muted" style={{ marginTop: 0 }}>새 광고를 등록할 때의 처음 값입니다. 처음에는 100%(전액 회원에게), 정식으로 열면 80%로 바꿉니다. 광고마다 등록할 때 따로 적을 수도 있습니다.</p>
              <div className="ad-field"><label htmlFor="cf-share">회원 몫 (%)</label><input id="cf-share" className="ad-input" inputMode="numeric" value={val("adDefaultShare")} onChange={(e) => set("adDefaultShare", e.target.value)} /></div>
              <button type="button" className="ad-btn ad-btn-secondary" disabled={!!busy} onClick={() => cfg("share", { adDefaultShare: Number(val("adDefaultShare")) }, `회원 몫의 처음 값을 ${val("adDefaultShare")}%로 바꿨습니다.`)}>저장</button>
              <div className="ad-card-foot">이미 등록한 광고의 몫은 바뀌지 않습니다.</div>
            </div>
          </div>
        </>
      )}

      <h2 style={{ margin: "var(--ad-sp-lg) 0 var(--ad-sp-sm)", fontSize: "var(--ad-font-xl)" }}>옛 기능</h2>
      <p className="ad-muted" style={{ marginTop: 0 }}>옛 방식(120% 적립 · 리워드 캠페인)의 설정입니다. 지금 규칙의 계산에는 쓰이지 않습니다.</p>
      <Legacy />
    </>
  );
}
