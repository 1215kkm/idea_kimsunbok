import Link from "next/link";
import { ACCOUNT_UNIT, DEPOSIT_POINTS, REFERRAL_FEE_PERCENT, REFERRAL_RELEASE_PERCENT, STOCKOUT_COMP_PERCENT } from "@/lib/business-model";
import { Card, Help, PageShell, SectionTitle } from "@/components/Ui";
import { btnPrimary } from "@/lib/ui-classes";

export const metadata = { title: "다랜드 연산 모듈" };

interface Row { name: string; when: string; calc: string; who: string }

const MODULES: Row[] = [
  { name: "가입", when: "회원이 가입할 때", calc: `대기 포인트 ${ACCOUNT_UNIT.toLocaleString()}P (아직 못 씀)`, who: "회원" },
  { name: "120 장보기 시작", when: "100만원을 결제할 때", calc: `잔액 + ${ACCOUNT_UNIT.toLocaleString()}P, 추가 포인트 + ${DEPOSIT_POINTS.toLocaleString()}P`, who: "회원" },
  { name: "받은 소개 감사 포인트 (누적)", when: "소개 감사 포인트가 초록불이 될 때", calc: "소개자 잔액 + 5만P, 누적 + 5만P. 100만P를 한꺼번에 주지 않음. 계약 20건이면 가입 계정 100만P가 다 열림", who: "소개자" },
  { name: "내 추천 코드", when: "가입할 때", calc: "회원 누구나 추천 코드가 생김 (사용자 = 소개자)", who: "회원" },
  { name: "추가 20만P 받기", when: "이번 회차 100만P를 다 쓴 뒤", calc: "포인트로 쓰기: 잔액 + 20만P · 캐시백: 20만원 지급 신청 (데이터비용 계정)", who: "회원" },
  { name: "소개 감사 포인트", when: "소개한 회원이 100만원을 결제할 때", calc: `결제액 × ${REFERRAL_FEE_PERCENT}%. 첫 1건은 초록불(바로), 다음부터 빨간불(대기). 결제하지 않은 소개자는 누적 100만P까지`, who: "소개자" },
  { name: "소개 감사 포인트 초록불", when: "소개한 회원의 주문이 제공 완료될 때", calc: `남은 금액(판매가 − 공급가) 누적이 결제액의 ${REFERRAL_RELEASE_PERCENT}%를 넘으면 소개자 잔액 + 5만P`, who: "소개자" },
  { name: "안 쓴 금액 환불", when: "결제하고 100만P를 다 쓰기 전에 신청할 때", calc: "잔액 − 안 쓴 금액, 추가 20만P 소멸. 카드 부분 취소 또는 계좌로 지급 신청", who: "회원" },
  { name: "캐시백 기다림 · 상담 대기", when: "캐시백을 신청할 때", calc: "결제한 날 + 7영업일 뒤부터. 2번 잇달아 받으면 다음 결제·구매가 상담 뒤로 멈춤", who: "회원" },
  { name: "소개 감사 포인트 돈으로 받기", when: "관리자가 켜 두었을 때", calc: "한도 = 낸 돈 − 이미 돈으로 받은 금액. 세금계산서: 포인트 = 공급가 + 부가세 · 세금 뗀 뒤: 공급가 − 3.3%. 끄기는 예고한 날부터", who: "소개자 · 관리자" },
  { name: "추천 코드 등록", when: "회원이 파트너 코드를 넣을 때", calc: "초기 가입자로 표시 (종목 한도 없음)", who: "회원" },
  { name: "레벨·종목 한도", when: "결제·구매할 때마다 다시 계산", calc: "결제로 받은 포인트 합계 × 레벨 비율 (1/6 → 30% → 50% → 80%)", who: "회원" },
  { name: "구매", when: "상품을 살 때", calc: "잔액 − 상품값, 종목 사용액·회차 사용액 + 상품값, 재고 − 수량", who: "회원 · 상품" },
  { name: "제공 완료", when: "업체가 주문을 처리할 때", calc: "업체 적립금 + 공급가", who: "공급업체" },
  { name: "재고 없음", when: "업체가 재고가 없다고 할 때", calc: `회원 잔액 + 상품값 (환급), 켜져 있으면 업체 적립금 − ${STOCKOUT_COMP_PERCENT}% → 회원 잔액 + ${STOCKOUT_COMP_PERCENT}%`, who: "회원 · 공급업체" },
  { name: "공급가 확정", when: "관리자가 공급가를 정할 때", calc: "정한 상품만 고객에게 보임", who: "관리자" },
  { name: "지급 송금 완료", when: "관리자가 돈을 보낸 뒤", calc: "지급 신청을 「송금 완료」로 닫음", who: "관리자" },
  { name: "생태계 신호등", when: "홈·생태계 모니터를 열 때", calc: "실제 판매 마진 16.7% 미만 빨간불 · 23.8% 미만 노란불 · 그 이상 초록불", who: "모두" },
  { name: "영업비 집계", when: "관리자 화면을 열 때", calc: "추가 20% + 초록불 소개 감사 포인트, 판매 차액과 비교", who: "관리자" },
];

const RETIRED: Array<{ name: string; was: string }> = [
  { name: "지출등록 120% 적립", was: "지출액을 빼고 120%를 더함 (등록할 때마다 20% 증가)" },
  { name: "비선형공식 분배 (50% · 8 · 12 · 5 · 5 · 20)", was: "숫자만 기록하고 잔액에는 반영하지 않았음" },
  { name: "단계·분할 횟수", was: "잔액 크기로 4~7단계, 분할 횟수 기록" },
  { name: "가입 즉시 쓸 수 있는 100만P", was: "결제 없이 바로 쓸 수 있었음 → 지금은 결제해야 쓸 수 있음" },
  { name: "금액 자유 충전 (충전액 × 120%)", was: "1만원부터 아무 금액이나 → 지금은 100만 단위 결제" },
  { name: "업적 100만P로 한꺼번에 활성화", was: "업적 100만P를 채우면 결제 없이 120만P를 내줌 → 수수료와 두 번 계산되어 내림" },
  { name: "출금 신청·승인", was: "잔액에서 빼고 관리자 승인 (은행 이체 없음)" },
  { name: "리워드광고 캠페인", was: "광고주 잔액을 잠갔다가 새 회원에게 이전" },
  { name: "카드 자동 연동", was: "카드 사용액의 120%를 차감 없이 더함" },
];

export default function ModulesPage() {
  return (
    <PageShell title="연산 모듈 정리" sub={`버전 3 · 포인트를 바꾸는 계산은 아래 ${MODULES.length}가지가 전부입니다`} wide>
      <Card>
        <SectionTitle>지금 쓰는 연산 {MODULES.length}가지</SectionTitle>
        <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
          {MODULES.map((m, i) => (
            <div key={m.name} className="rounded-xl border p-3" style={{ borderColor: "var(--card-border)" }}>
              <div className="text-base font-bold leading-6">{i + 1}. {m.name}</div>
              <Help>{m.when}</Help>
              <div className="mt-2 rounded-lg px-2.5 py-2 text-sm font-bold leading-6" style={{ background: "var(--input-bg)" }}>{m.calc}</div>
              <Help className="mt-1.5">바뀌는 대상: {m.who}</Help>
            </div>
          ))}
        </div>
      </Card>

      <Card>
        <SectionTitle>숫자와 계산이 있는 곳</SectionTitle>
        <ul className="list-disc space-y-1.5 pl-5 text-sm leading-6">
          <li><b>규칙 숫자</b> (120%, 5%, 여섯 종목, 레벨 비율): 한 파일에만 있고, 화면·서버·체험 모드가 모두 그 값을 읽습니다.</li>
          <li><b>계산</b>: 위 연산을 한 모듈에 모았습니다. 서버와 체험 모드가 같은 코드를 씁니다.</li>
          <li><b>검산</b>: 회원 잔액 · 추가 포인트 · 업체 적립금 합계가 기록의 증감 합계와 같은지 자동 시험으로 확인합니다.</li>
        </ul>
        <Help className="mt-2">개발자용 위치: lib/business-model.ts (규칙) · lib/market-core.ts (계산) · /api/market (서버 입구)</Help>
      </Card>

      <Card>
        <SectionTitle>이전 방식에서 내린 연산</SectionTitle>
        <ul className="dl-list">
          {RETIRED.map((r) => (
            <li key={r.name} className="py-2.5">
              <div className="text-sm font-bold">{r.name}</div>
              <Help>{r.was}</Help>
            </li>
          ))}
        </ul>
        <Help className="mt-2">코드는 지우지 않고 메뉴와 계산에서만 뺐습니다. 이전 기록은 「기록」 화면에 「이전 방식」으로 남습니다.</Help>
      </Card>

      <div className="flex flex-wrap gap-2">
        <Link href="/business-model" className={btnPrimary}>비즈니스 모델 보기</Link>
        <Link href="/versions" className={btnPrimary}>버전 기록 보기</Link>
      </div>
    </PageShell>
  );
}
