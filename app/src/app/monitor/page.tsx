"use client";

import Link from "next/link";
import { won } from "@/lib/market-client";
import { REFERRAL_FEE_PERCENT, contractsForAchievement } from "@/lib/business-model";
import { ECO_TEXT, Lamps, MarginBar, useEcosystem } from "@/components/EcoLight";
import { Card, Help, Loading, Notice, PageShell, SectionTitle, btnPrimary, useMe } from "@/components/Ui";

export default function MonitorPage() {
  const { user, me, error } = useMe();
  const eco = useEcosystem(user);

  if (!user || !me || !eco) return <PageShell title="생태계 모니터">{error ? <Notice tone="error">{error}</Notice> : <Loading />}</PageShell>;

  const t = ECO_TEXT[eco.light];
  const stat = (label: string, value: string) => (
    <div className="rounded-xl border p-3" style={{ borderColor: "var(--card-border)" }}>
      <Help>{label}</Help>
      <div className="mt-1 text-base font-bold">{value}</div>
    </div>
  );

  return (
    <PageShell title="생태계 모니터" sub="다랜드 전체가 지금 어떤 불인지 함께 봅니다">
      <Card>
        <div className="flex items-center gap-4">
          <Lamps light={eco.light} />
          <div className="min-w-0">
            <div className="text-xl font-black leading-7" style={{ color: t.color }}>지금은 {t.label}</div>
            <p className="text-sm leading-6">{t.line}</p>
          </div>
        </div>
        <div className="mt-4"><MarginBar eco={eco} /></div>
      </Card>

      <Card>
        <SectionTitle>세 가지 불의 뜻</SectionTitle>
        <ul className="dl-list">
          <li className="py-2.5">
            <div className="text-sm font-bold" style={{ color: ECO_TEXT.red.color }}>● 빨간불 — 판매 마진 {eco.yellowAt}% 미만</div>
            <Help>100만원을 받고 120만P어치를 내주기에 모자랍니다. 팔수록 회사가 손해를 봅니다.</Help>
          </li>
          <li className="py-2.5">
            <div className="text-sm font-bold" style={{ color: ECO_TEXT.yellow.color }}>● 노란불 — {eco.yellowAt}% 이상 {eco.greenAt}% 미만 (적정 범주)</div>
            <Help>결제 회원의 포인트는 감당합니다. 캐시백과 소개 감사 포인트 {REFERRAL_FEE_PERCENT}%까지 다 나가면 모자랍니다.</Help>
          </li>
          <li className="py-2.5">
            <div className="text-sm font-bold" style={{ color: ECO_TEXT.green.color }}>● 초록불 — {eco.greenAt}% 이상</div>
            <Help>모든 비용을 치르고도 남습니다. 앞으로도 계속 남는 상태입니다.</Help>
          </li>
        </ul>
        <Help className="mt-2">
          판매 마진 = 업체가 제공 완료한 주문의 (판매가 − 공급가) ÷ 판매가. 마진이 큰 상품과 서비스가 늘수록 초록불에 가까워집니다.
        </Help>
      </Card>

      <Card>
        <SectionTitle>지금 숫자</SectionTitle>
        <div className="grid grid-cols-2 gap-2 sm:grid-cols-3">
          {stat("회원", `${eco.members.toLocaleString()}명`)}
          {stat("120 장보기를 시작한 회원", `${eco.activeMembers.toLocaleString()}명`)}
          {stat("100만원 결제", `${eco.paidActivations.toLocaleString()}건`)}
          {stat("풀린 소개 감사 포인트", won(eco.adPointsGreen))}
          {stat("제공 완료 주문", `${eco.completedOrders.toLocaleString()}건`)}
          {stat("제공 완료 판매액", won(eco.salesCompleted))}
          {stat("판매 마진 합계", won(eco.margin))}
          {stat("소개 감사 포인트 초록불", `${eco.feesGreen.toLocaleString()}건`)}
          {stat("소개 감사 포인트 빨간불", `${eco.feesRed.toLocaleString()}건`)}
        </div>
      </Card>

      <Card>
        <SectionTitle>내가 할 수 있는 일</SectionTitle>
        <ul className="list-disc space-y-1.5 pl-5 text-sm leading-6">
          <li>소개한 회원이 100만원을 결제하면 소개 감사 포인트 {REFERRAL_FEE_PERCENT}%(5만P)가 생깁니다. 계약 {contractsForAchievement()}건이면 가입 계정 100만P가 다 열립니다.</li>
          <li>받은 소개 감사 포인트 {won(me.achievementPoints)} / {won(me.achievementTarget)} · 소개한 회원 {me.referredCount}명</li>
          <li>생태계가 초록불이 되면 소개 감사 포인트가 회사 손실 없이 계속 지급될 수 있습니다.</li>
        </ul>
        <Link href="/dashboard" className={`${btnPrimary} mt-3 w-full`}>홈으로</Link>
      </Card>
    </PageShell>
  );
}
