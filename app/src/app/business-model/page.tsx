import Link from "next/link";
import {
  ACCOUNT_UNIT, CATEGORIES, ECO_GREEN_MARGIN, ECO_YELLOW_MARGIN, DEPOSIT_POINTS, LEVELS, MODEL_VERSION, REFERRAL_FEE_PERCENT, REFERRAL_RELEASE_PERCENT, STOCKOUT_COMP_PERCENT,
  breakEvenSupplyPercent, fullCycleBreakEvenSupplyPercent, contractsForAchievement, categoryCap, profitPer100, referralFee,
} from "@/lib/business-model";
import { Card, Help, Notice, PageShell, SectionTitle } from "@/components/Ui";
import { btnPrimary } from "@/lib/ui-classes";

export const metadata = { title: "다랜드 비즈니스 모델" };

const P = (n: number) => `${n.toLocaleString("ko-KR")}P`;
const EX = ACCOUNT_UNIT;

/** 모든 숫자는 lib/business-model.ts 에서 읽어 온다 — 이 화면과 실제 계산이 어긋나지 않는다. */
export default function BusinessModelPage() {
  const supplyCases = [70, breakEvenSupplyPercent(true, true), 80, breakEvenSupplyPercent(false), 90, 100];
  return (
    <PageShell title="다랜드 비즈니스 모델" sub={`버전 ${MODEL_VERSION} · 2026년 12월 5일 선언 · 앱의 모든 계산은 이 규칙을 따릅니다`}>
      <div className="mb-4 rounded-2xl bg-gradient-to-br from-[#3B4CCA] to-[#2D3A8C] p-5 text-white">
        <div className="text-sm text-white/80">한 줄로</div>
        <div className="mt-1 text-2xl font-black leading-9">100만원으로 120 장보기를 시작하면 120만P가 됩니다</div>
        <div className="mt-2 text-sm leading-6 text-white/90">
          쓸 수 있는 {P(EX)}와 추가 포인트 {P(DEPOSIT_POINTS)}로 나뉘고, 포인트로 다랜드와 계약한 업체의 상품과 서비스를 삽니다.
        </div>
      </div>

      <Card>
        <SectionTitle>1. 계정의 네 단계</SectionTitle>
        <ol className="space-y-2 text-sm leading-6">
          <li className="rounded-xl p-3" style={{ background: "var(--input-bg)" }}>
            <b>① 가입</b> — {P(EX)} 계정을 받습니다. 아직 쓸 수 없는 대기 상태입니다.
          </li>
          <li className="rounded-xl p-3" style={{ background: "var(--input-bg)" }}>
            <b>② 120 장보기 시작</b> — {EX.toLocaleString()}원을 결제하면 한 번에 열립니다.
            쓸 수 있는 <b className="text-[#3B4CCA]">{P(EX)}</b> + 추가 포인트 <b className="text-[#3B4CCA]">{P(DEPOSIT_POINTS)}</b> = {P(EX + DEPOSIT_POINTS)}.
          </li>
          <li className="rounded-xl p-3" style={{ background: "var(--input-bg)" }}>
            <b>③ 사용</b> — {P(EX)}를 상품과 서비스에 씁니다. 쓴 만큼만 줄고, 살 때 다시 적립되지 않습니다. 추가 포인트는 이 동안 잠겨 있습니다.
          </li>
          <li className="rounded-xl p-3" style={{ background: "var(--input-bg)" }}>
            <b>④ 추가 20만P 받기</b> — {P(EX)}를 다 쓰면 추가 포인트 {P(DEPOSIT_POINTS)}를 <b>캐시백으로 받을지</b> <b>포인트로 쓸지</b> 고릅니다. 고른 뒤 다시 120 장보기를 시작할 수 있습니다.
          </li>
        </ol>
        <Help className="mt-2">
          결제하지 않는 길도 있습니다. <b>소개 감사 포인트</b>는 내가 소개한 회원이 {EX.toLocaleString()}원을 결제했을 때 생기는 {REFERRAL_FEE_PERCENT}%({P(referralFee(EX))})이고,
          초록불이 된 만큼 바로 쓸 수 있는 포인트로 하나씩 쌓입니다. 이 누적이 <b>받은 소개 감사 포인트</b>입니다.
          {P(EX)}를 한꺼번에 주지 않으며, 계약 {contractsForAchievement()}건이면 가입 계정 {P(EX)}가 다 열립니다.
          사용자와 소개자는 같은 사람일 수 있어서 회원은 누구나 추천 코드를 갖습니다.
        </Help>
      </Card>

      <Card>
        <SectionTitle>2. 여섯 종목</SectionTitle>
        <ul className="grid gap-2 sm:grid-cols-2">
          {CATEGORIES.map((c, i) => (
            <li key={c.id} className="rounded-xl border px-3 py-2.5 text-sm font-bold" style={{ borderColor: "var(--card-border)" }}>
              {i + 1}. {c.icon} {c.name}
            </li>
          ))}
        </ul>
        <Help className="mt-2">이 여섯 가지로 시작합니다. 종목마다 계약 업체가 올린 상품과 서비스가 보입니다.</Help>
      </Card>

      <Card>
        <SectionTitle>3. 종목 한도와 레벨</SectionTitle>
        <p className="text-sm leading-6">
          한 종목에 쓸 수 있는 금액에는 한도가 있습니다. 처음에는 결제로 받은 포인트(추가 포인트 포함)를 여섯 종목에 똑같이 나눈 만큼,
          레벨이 오르면 한 종목에 최대 80%까지 쓸 수 있습니다.
        </p>
        <div className="mt-3 overflow-hidden rounded-xl border" style={{ borderColor: "var(--card-border)" }}>
          <table className="w-full text-left text-sm">
            <thead style={{ background: "var(--input-bg)" }}>
              <tr><th className="px-3 py-2">레벨</th><th className="px-3 py-2">누적 결제</th><th className="px-3 py-2">한 종목 한도</th><th className="px-3 py-2">예시</th></tr>
            </thead>
            <tbody>
              {LEVELS.map((l) => {
                const ex = Math.max(l.minDeposit, EX);
                return (
                  <tr key={l.level} className="border-t" style={{ borderColor: "var(--card-border)" }}>
                    <td className="px-3 py-2 font-bold">{l.name}</td>
                    <td className="px-3 py-2">{l.minDeposit === 0 ? "처음부터" : `${(l.minDeposit / 10_000).toLocaleString()}만원부터`}</td>
                    <td className="px-3 py-2">{l.capLabel}</td>
                    <td className="px-3 py-2">{(ex / 10_000).toLocaleString()}만원 결제 시 종목당 {P(categoryCap(ex))}</td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
        <Help className="mt-2">1레벨의 6분의 1과 최고 80%는 확정입니다. 레벨이 오르는 누적 결제 금액과 2·3레벨 비율은 임시로 넣은 값입니다.</Help>
      </Card>

      <Card>
        <SectionTitle>4. 초기 가입자와 소개자(비즈니스 파트너)</SectionTitle>
        <ul className="list-disc space-y-1.5 pl-5 text-sm leading-6">
          <li>초기에는 비즈니스 파트너의 추천 코드가 있어야 120 장보기를 시작할 수 있습니다.</li>
          <li>추천으로 가입한 초기 가입자는 종목 구분 없이 씁니다.</li>
          <li>소개자는 소개한 회원이 {EX.toLocaleString()}원을 결제할 때 {REFERRAL_FEE_PERCENT}%({P(referralFee(EX))})를 받습니다.</li>
          <li>
            <b style={{ color: "var(--success)" }}>● 초록불</b> — 처음 유치한 1건은 바로 쓸 수 있습니다.
          </li>
          <li>
            <b style={{ color: "var(--danger)" }}>● 빨간불</b> — 그다음부터는 대기합니다. 소개한 회원의 구매에서 회사에 남은 금액(판매가 − 공급가)이
            결제액의 {REFERRAL_RELEASE_PERCENT}%({P((EX * REFERRAL_RELEASE_PERCENT) / 100)})를 넘으면 초록불이 되어 쓸 수 있습니다.
          </li>
        </ul>
        <Help className="mt-2">
          {REFERRAL_RELEASE_PERCENT}%는 추가 20%와 소개 감사 포인트 {REFERRAL_FEE_PERCENT}%를 더한 값입니다. 남는 금액은 업체가 「제공 완료」한 주문만 셉니다.
          공급가가 판매가의 80%라면 {P(1_250_000)}어치를 사야 넘습니다.
        </Help>
      </Card>

      <Card>
        <SectionTitle>5. 공급업체, 가격, 재고</SectionTitle>
        <ul className="list-disc space-y-1.5 pl-5 text-sm leading-6">
          <li>업체마다 업체 페이지가 있고, 거기서 상품·서비스와 재고 수량을 올립니다.</li>
          <li>판매가는 일반 온라인 쇼핑몰 수준으로 유지합니다. 꼭 필요한 품목은 마진 없이 내놓기도 합니다.</li>
          <li>공급가(다랜드가 업체에 주는 값)는 관리자가 따로 정하고, 고객에게 보이지 않습니다.</li>
          <li>주문이 「제공 완료」가 되면 업체 적립금에 공급가만큼 쌓입니다.</li>
          <li>
            재고가 있다고 올려놓고 주문 뒤 없다고 하면, 고객에게 상품값을 돌려주고 주문 금액의 {STOCKOUT_COMP_PERCENT}%를 업체 적립금에서 빼서 고객에게 줍니다.
            이 차감은 관리자가 켜고 끌 수 있습니다.
          </li>
        </ul>
        <Help className="mt-2">보상 비율 {STOCKOUT_COMP_PERCENT}%는 임시로 넣은 값입니다.</Help>
      </Card>

      <Card>
        <SectionTitle>6. 손익과 영업비</SectionTitle>
        <p className="text-sm leading-6">
          100만원을 결제한 계정 하나에서 회사에 남는 금액은 회원이 추가 포인트를 어떻게 하느냐에 따라 달라집니다.
          포인트로 쓰면 100을 받고 120어치를 내주므로 공급가가 판매가의 <b>{breakEvenSupplyPercent(false)}%</b>보다 낮아야 남고,
          돈으로 돌려주면 80을 받고 100어치를 내주므로 <b>{breakEvenSupplyPercent(false, true)}%</b>보다 낮아야 남습니다.
        </p>
        <div className="mt-3 overflow-x-auto rounded-xl border" style={{ borderColor: "var(--card-border)" }}>
          <table className="w-full min-w-[520px] text-left text-sm">
            <thead style={{ background: "var(--input-bg)" }}>
              <tr>
                <th className="px-3 py-2">공급가 ÷ 판매가</th>
                <th className="px-3 py-2">추가 포인트 포인트로</th>
                <th className="px-3 py-2">캐시백</th>
                <th className="px-3 py-2">캐시백 + 소개 감사 포인트 5%</th>
              </tr>
            </thead>
            <tbody>
              {supplyCases.map((r) => {
                const cell = (v: number) => (
                  <td className="px-3 py-2 font-bold" style={{ color: v >= 0 ? "var(--success)" : "var(--danger)" }}>
                    {v >= 0 ? "+" : "−"}{Math.abs(v).toLocaleString()}만원
                  </td>
                );
                return (
                  <tr key={r} className="border-t" style={{ borderColor: "var(--card-border)" }}>
                    <td className="px-3 py-2">{r}%{r === 100 ? " (마진 없음)" : ""}</td>
                    {cell(profitPer100(r, false))}{cell(profitPer100(r, false, true))}{cell(profitPer100(r, true, true))}
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
        <Help className="mt-2">계정 하나(100만)를 끝까지 썼을 때 회사에 남는 금액입니다. 소개 감사 포인트는 결제 1건에 한 번만 나갑니다(누적으로 다시 세지 않습니다).</Help>
        <ul className="mt-3 list-disc space-y-1.5 pl-5 text-sm leading-6">
          <li>추가 20%와 소개 감사 포인트 {REFERRAL_FEE_PERCENT}%는 회계에서 <b>영업비</b>로 처리합니다.</li>
          <li>회원이 어떤 상품을 고르느냐에 따라 초기 손실이 반복될 수 있어, 관리자 화면에서 영업비와 판매 차액을 함께 봅니다.</li>
        </ul>
      </Card>

      <Card>
        <SectionTitle>7. 이 사이클이 유지되는 조건</SectionTitle>
        <p className="text-sm leading-6">
          회사가 내주는 포인트는 판매 마진(판매가 − 공급가)으로 메웁니다. 그래서 이 사이클이 유지되려면 <b>판매 마진이 점점 높아져야 하고</b>,{" "}
          <b>부가가치가 높은 상품과 서비스가 계속 개발되어야</b> 합니다.
        </p>
        <div className="mt-3 overflow-hidden rounded-xl border" style={{ borderColor: "var(--card-border)" }}>
          <table className="w-full text-left text-sm">
            <thead style={{ background: "var(--input-bg)" }}>
              <tr><th className="px-3 py-2">단계</th><th className="px-3 py-2">필요한 판매 마진</th></tr>
            </thead>
            <tbody>
              {[
                ["결제 회원만 있고 추가 포인트를 포인트로 쓸 때", 100 - breakEvenSupplyPercent(false)],
                ["추가 20만을 캐시백으로 줄 때", 100 - breakEvenSupplyPercent(false, true)],
                ["캐시백 + 소개 감사 포인트 5%까지 전부 (초록불 기준)", 100 - fullCycleBreakEvenSupplyPercent()],
              ].map(([label, v]) => (
                <tr key={label as string} className="border-t" style={{ borderColor: "var(--card-border)" }}>
                  <td className="px-3 py-2">{label}</td>
                  <td className="px-3 py-2 font-bold">{(Math.round((v as number) * 10) / 10).toLocaleString()}% 이상</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
        <Help className="mt-2">
          일반 온라인 쇼핑몰 가격 수준의 생필품은 마진이 낮습니다. 마진이 큰 자체 상품·서비스의 비중을 함께 늘려야 합니다.
        </Help>
        <ul className="mt-3 space-y-1.5 text-sm leading-6">
          <li><b style={{ color: "var(--danger)" }}>● 빨간불</b> — 실제 판매 마진이 {ECO_YELLOW_MARGIN}% 미만. 팔수록 손해.</li>
          <li><b style={{ color: "#B45309" }}>● 노란불</b> — {ECO_YELLOW_MARGIN}% 이상 {ECO_GREEN_MARGIN}% 미만. 적정 범주.</li>
          <li><b style={{ color: "var(--success)" }}>● 초록불</b> — {ECO_GREEN_MARGIN}% 이상. 모든 비용을 치르고도 계속 남음.</li>
        </ul>
        <Help className="mt-2">회원과 소개자 모두 <Link href="/monitor" className="underline">생태계 모니터</Link>에서 지금 어떤 불인지 봅니다.</Help>
      </Card>

      <Card>
        <SectionTitle>8. 이 모델에 없는 것</SectionTitle>
        <ul className="list-disc space-y-1.5 pl-5 text-sm leading-6">
          <li>돈으로 나가는 길은 캐시백 하나뿐입니다. 쓸 수 있는 포인트를 현금으로 바꾸는 출금은 없습니다.</li>
          <li>이전 방식(지출을 등록하면 120% 적립, 리워드광고 캠페인, 카드 연동)은 메뉴에서 내렸고 새 계산에 쓰지 않습니다.</li>
        </ul>
      </Card>

      <Notice tone="warn">
        지금은 시험 단계입니다. 120 장보기는 실제 결제 없이 숫자만 올라가고, 캐시백도 앱이 돈을 보내지 않습니다. 돈을 받고 추가 포인트를 돌려주는 방식은 선불 충전금·예치금 관련 법 검토가 먼저 끝나야 합니다.
      </Notice>

      <div className="grid gap-2 sm:grid-cols-2">
        <Link href="/modules" className={btnPrimary}>연산 모듈 정리 보기</Link>
        <Link href="/" className="inline-flex min-h-11 items-center justify-center rounded-xl border px-4 text-sm font-bold" style={{ borderColor: "var(--input-border)" }}>첫 화면으로</Link>
      </div>
    </PageShell>
  );
}
