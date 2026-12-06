import Link from "next/link";
import {
  ACCOUNT_UNIT, CASHBACK_STREAK_HOLD, CASHBACK_WAIT_BUSINESS_DAYS, DEPOSIT_POINTS, EXPENSE_ACCOUNTS,
  REFERRAL_FEE_PERCENT, REFERRAL_RELEASE_PERCENT, STOCKOUT_COMP_PERCENT, referralFee,
  REJOIN_WAIT_DAYS,
} from "@/lib/business-model";
import { Card, Help, Notice, PageShell, SectionTitle } from "@/components/Ui";
import { btnLine, btnPrimary } from "@/lib/ui-classes";

export const metadata = { title: "다랜드 이용약관 (초안)" };

const won = (n: number) => `${n.toLocaleString("ko-KR")}원`;
const P = (n: number) => `${n.toLocaleString("ko-KR")}P`;

/** 지금 앱의 계산 규칙을 그대로 옮긴 약관 초안. 숫자는 business-model.ts 에서 읽는다. 변호사가 고치기 전의 글이다. */
const ARTICLES: Array<{ title: string; items: string[] }> = [
  { title: "제1조 (목적)", items: [
    "이 약관은 다랜드(이하 「회사」)가 운영하는 장보기 서비스의 이용 조건과 회사·회원의 권리와 의무를 정합니다.",
  ] },
  { title: "제2조 (말의 뜻)", items: [
    "「포인트(P)」는 회사와 계약한 업체의 상품과 서비스를 사는 데 쓰는 구매 수단입니다. 1P는 상품값 1원으로 셉니다. 예금이나 금융 상품이 아니며 이자가 붙지 않습니다.",
    `「120 장보기」는 ${won(ACCOUNT_UNIT)}을 결제하고 ${P(ACCOUNT_UNIT)}와 추가 ${P(DEPOSIT_POINTS)}로 상품을 사는 한 회차를 말합니다.`,
    `「추가 ${P(DEPOSIT_POINTS)}」는 회사가 판매에서 남긴 금액으로 얹어 주는 포인트입니다. 회원이 맡긴 돈이 아닙니다.`,
    "「소개 감사 포인트」는 회원이 소개한 사람이 120 장보기를 시작했을 때 회사가 주는 포인트입니다.",
  ] },
  { title: "제3조 (120 장보기)", items: [
    `회원이 ${won(ACCOUNT_UNIT)}을 결제하면 ${P(ACCOUNT_UNIT)}를 바로 쓸 수 있고, 추가 ${P(DEPOSIT_POINTS)}는 잠긴 채로 함께 표시됩니다.`,
    `잠긴 추가 ${P(DEPOSIT_POINTS)}는 그 회차의 ${P(ACCOUNT_UNIT)}를 모두 쓴 뒤에 풀립니다.`,
    "포인트는 쓴 만큼만 줄어듭니다. 상품을 살 때 포인트가 다시 쌓이지 않습니다.",
    "앞 회차의 추가 포인트를 받기 전에는 다음 회차를 시작할 수 없습니다.",
  ] },
  { title: `제4조 (추가 ${P(DEPOSIT_POINTS)} 받기와 캐시백)`, items: [
    `${P(ACCOUNT_UNIT)}를 모두 쓴 회원은 추가 ${P(DEPOSIT_POINTS)}를 포인트로 쓰거나 캐시백 ${won(DEPOSIT_POINTS)}으로 받는 것 중 하나를 고릅니다. 한 번 고르면 바꿀 수 없습니다.`,
    `캐시백은 결제한 날부터 ${CASHBACK_WAIT_BUSINESS_DAYS}영업일(토요일·일요일 제외)이 지난 뒤부터 신청할 수 있습니다.`,
    "카드로 결제한 회차의 캐시백은 결제한 카드의 일부 취소 또는 회원이 적은 계좌로 지급합니다. 계좌이체로 결제한 회차는 계좌로 지급합니다.",
    `캐시백은 회사의 「${EXPENSE_ACCOUNTS.data}」 계정에서 지급합니다.`,
  ] },
  { title: "제5조 (안 쓴 금액의 환불)", items: [
    `회원은 그 회차의 ${P(ACCOUNT_UNIT)}를 모두 쓰기 전이면 언제든 안 쓴 금액을 돌려받을 수 있습니다. 예) 10만P를 썼으면 90만원, 90만P를 썼으면 10만원.`,
    `환불을 받으면 그 회차의 추가 ${P(DEPOSIT_POINTS)}는 사라집니다. 회사는 환불 전에 이 사실을 화면으로 알리고 회원의 확인을 받습니다.`,
    "환불은 결제한 수단(카드 일부 취소 또는 계좌)으로 지급합니다.",
  ] },
  { title: "제6조 (소개 감사 포인트)", items: [
    `회원이 소개한 사람이 ${won(ACCOUNT_UNIT)}을 결제하면 소개한 회원은 결제액의 ${REFERRAL_FEE_PERCENT}%(${P(referralFee(ACCOUNT_UNIT))})를 소개 감사 포인트로 받습니다. 직접 소개한 사람의 결제에 대해서만 받습니다.`,
    `처음 소개한 1건은 바로 쓸 수 있습니다. 그다음부터는 소개받은 회원의 구매에서 회사에 남은 금액이 결제액의 ${REFERRAL_RELEASE_PERCENT}%를 넘은 뒤에 쓸 수 있습니다.`,
    `결제한 적이 없는 회원은 소개 감사 포인트를 누적 ${P(ACCOUNT_UNIT)}까지 받습니다. 결제한 회원은 제한 없이 받습니다.`,
    "소개 감사 포인트는 상품 구매에 씁니다. 회사가 따로 열어 둔 기간에는 돈으로 바꿀 수 있으며, 바꿀 수 있는 금액은 회원이 낸 돈에서 이미 돈으로 받은 금액(캐시백 포함)을 뺀 범위 안입니다.",
    "돈으로 바꿀 때는 세금계산서를 발행하고 부가가치세를 포함한 금액을 받거나, 부가가치세와 원천징수세(3.3%)를 뺀 금액을 받습니다.",
    "계약 업체가 광고비를 건 동안에는 그 광고의 코드로 가입한 회원과, 그 업체 상품의 공유 링크를 만들어 다른 회원이 그 링크로 사게 한 회원이 광고 포인트를 받을 수 있습니다. 광고 포인트는 업체가 건 광고비 한도 안에서만 나가며, 가입으로 받은 광고 포인트는 그 광고가 정해 둔 노출 · 판매 목표를 채운 뒤부터, 또는 계약에 따라 광고 기간이 끝난 뒤부터 쓸 수 있습니다. 광고 포인트를 돈으로 바꿀 때에도 위의 범위가 그대로 적용됩니다.",
    `돈으로 바꾸는 기능을 닫을 때 회사는 닫는 날짜를 미리 정해 회원 화면에 알립니다. 지급은 회사의 「${EXPENSE_ACCOUNTS.marketing}」 계정에서 합니다.`,
  ] },
  { title: "제7조 (상담 뒤 진행)", items: [
    `캐시백을 ${CASHBACK_STREAK_HOLD}번 잇달아 받은 회원, 또는 결제와 환불을 되풀이해 서비스를 본래 목적과 다르게 쓰는 것으로 보이는 회원은 다음 결제와 구매 전에 상담원의 확인을 거칩니다.`,
    "상담이 끝나면 회사는 바로 이용을 다시 엽니다. 상담 중에도 이미 가진 포인트와 환불받을 권리는 없어지지 않습니다.",
  ] },
  { title: "제8조 (상품과 재고)", items: [
    "상품과 서비스는 회사와 계약한 업체가 제공합니다. 종목마다 쓸 수 있는 한도가 있을 수 있습니다.",
    `주문한 뒤 업체가 재고가 없다고 하면 회사는 상품값을 포인트로 돌려줍니다. 회사가 정한 경우 주문 금액의 ${STOCKOUT_COMP_PERCENT}%를 더 줍니다.`,
  ] },
  { title: "제9조 (하지 않는 약속)", items: [
    "회사는 회원이 낸 돈보다 많은 돈을 돌려주겠다고 약속하지 않습니다. 회원이 돈으로 받을 수 있는 금액은 어떤 경우에도 낸 돈을 넘지 않습니다.",
    "포인트의 값이 오르거나 늘어난다고 약속하지 않습니다.",
  ] },
  { title: "제10조 (탈퇴)", items: [
    "회원은 언제든 탈퇴할 수 있습니다. 탈퇴할 때 결제하고 아직 쓰지 않은 금액은 제5조와 같은 셈으로 돌려받습니다.",
    "탈퇴하면 추가 포인트와 남은 포인트(소개 감사 포인트 포함)는 사라집니다. 이미 주문한 상품과 이미 신청한 지급은 그대로 진행합니다.",
    `탈퇴한 회원은 탈퇴한 날부터 ${REJOIN_WAIT_DAYS}일 동안 다시 가입할 수 없습니다. 다시 가입할 때는 상담원의 확인을 거치며, 상담원이 확인한 경우에는 그 기간이 지나기 전에도 다시 가입할 수 있습니다.`,
    "거래 기록은 법이 정한 기간 동안 보관합니다.",
  ] },
  { title: "부칙", items: [
    "이 약관은 시험 운영 기간의 초안입니다. 시험 기간에는 실제 결제와 송금이 일어나지 않습니다.",
    "정식 운영 전에 법률 전문가의 검토를 거쳐 고친 약관을 다시 알리고 동의를 받습니다.",
  ] },
];

export default function TermsPage() {
  return (
    <PageShell title="이용약관" sub="초안 · 2026-12-06 · 지금 앱의 규칙 그대로">
      <Notice tone="warn">변호사 검토 전의 초안입니다. 시험 기간에는 실제 결제와 송금이 일어나지 않습니다.</Notice>
      {ARTICLES.map((a) => (
        <Card key={a.title}>
          <SectionTitle>{a.title}</SectionTitle>
          <ol className="list-decimal space-y-1.5 pl-5 text-sm leading-6">
            {a.items.map((t) => <li key={t}>{t}</li>)}
          </ol>
        </Card>
      ))}
      <Help>숫자는 앱의 규칙 파일에서 읽어 옵니다. 규칙을 바꾸면 이 글의 숫자도 함께 바뀝니다.</Help>
      <div className="mt-3 flex flex-wrap gap-2">
        <Link href="/business-model" className={btnPrimary}>비즈니스 모델 보기</Link>
        <Link href="/account/leave" className={btnLine} style={{ borderColor: "var(--input-border)" }}>회원 탈퇴</Link>
      </div>
    </PageShell>
  );
}
