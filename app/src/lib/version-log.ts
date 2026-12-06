/**
 * 버전 기록 — 다랜드 규칙이 어떻게 바뀌어 왔는지 쌓아 두는 곳.
 *
 * 쓰는 법: 규칙을 고칠 때마다 REVISIONS 맨 아래에 한 덩어리만 더한다.
 *   { id: "3.5", major: 3, date: "2026-12-06", title: "…", why: "…", changes: [{ topic: "fee", value: "바뀐 뒤 내용" }] }
 * 「지금 기준」 「버전별 비교표」 「고친 순서」는 이 목록에서 자동으로 계산된다 (/versions 화면).
 * 바뀌지 않은 항목은 적지 않는다 — 앞 버전 값이 그대로 이어진다.
 */

export const TOPICS = [
  { id: "points", name: "포인트가 생기는 방법" },
  { id: "signup", name: "가입하면" },
  { id: "bonus", name: "추가 20%" },
  { id: "spend", name: "포인트를 쓰는 곳" },
  { id: "cap", name: "종목 한도" },
  { id: "cash", name: "돈으로 나가는 길" },
  { id: "fee", name: "소개 수수료 5%" },
  { id: "achievement", name: "업적" },
  { id: "referrer", name: "소개자가 될 수 있는 사람" },
  { id: "margin", name: "회사가 손해를 안 보는 판매 마진" },
  { id: "light", name: "상태 표시" },
  { id: "code", name: "계산이 있는 곳" },
] as const;

export type TopicId = (typeof TOPICS)[number]["id"];

export interface Change {
  topic: TopicId;
  /** 이 수정 뒤의 내용 */
  value: string;
}

export interface Revision {
  /** "1", "2", "3.0", "3.1" … */
  id: string;
  /** 큰 버전 번호 (비교표의 칸) */
  major: number;
  date: string;
  title: string;
  /** 왜 고쳤나 */
  why: string;
  changes: Change[];
}

export const REVISIONS: Revision[] = [
  {
    id: "1",
    major: 1,
    date: "2026-11-20 이전",
    title: "지출을 등록하면 120% 적립",
    why: "처음 받은 「비선형공식」 그대로 만든 판입니다.",
    changes: [
      { topic: "points", value: "지출을 등록할 때마다 지출액을 빼고 120%를 더함 (등록할 때마다 20% 늘어남)" },
      { topic: "signup", value: "바로 쓸 수 있는 100만P" },
      { topic: "bonus", value: "등록할 때마다 잔액에 바로 더함" },
      { topic: "spend", value: "실제 상품 없음. 지출 금액만 등록" },
      { topic: "cap", value: "없음" },
      { topic: "cash", value: "출금 신청 → 관리자 승인 (실제 은행 이체는 없음)" },
      { topic: "fee", value: "없음" },
      { topic: "achievement", value: "없음" },
      { topic: "referrer", value: "없음" },
      { topic: "margin", value: "계산할 수 없음. 늘어나는 20%를 메울 돈이 어디서 오는지 정해지지 않음" },
      { topic: "light", value: "없음" },
      { topic: "code", value: "화면마다 따로 계산" },
    ],
  },
  {
    id: "2",
    major: 2,
    date: "2026-12-05",
    title: "100만원을 충전하면 120만P, 계약 업체 상품 구매",
    why: "늘어나는 20%를 메울 돈을 상품 판매 마진(판매가 − 공급가)으로 정했습니다.",
    changes: [
      { topic: "points", value: "돈을 충전하면 충전액 × 120% (1만원부터 아무 금액)" },
      { topic: "signup", value: "0P에서 시작. 충전해야 포인트가 생김" },
      { topic: "bonus", value: "충전할 때 바로 쓸 수 있는 포인트로 더함" },
      { topic: "spend", value: "여섯 종목 계약 업체의 상품·서비스. 살 때는 쓴 만큼만 빠짐" },
      { topic: "cap", value: "1레벨은 종목당 6분의 1, 레벨이 오르면 최고 80%. 추천으로 가입한 초기 가입자는 한도 없음" },
      { topic: "cash", value: "없음 (출금을 내림)" },
      { topic: "fee", value: "소개한 회원이 충전하면 충전액의 5%를 소개자가 바로 받음" },
      { topic: "referrer", value: "관리자가 지정한 비즈니스 파트너만" },
      { topic: "margin", value: "16.7% 이상 (수수료 5%까지 주면 20% 이상)" },
      { topic: "code", value: "규칙 숫자는 파일 하나, 계산은 모듈 하나. 서버와 체험 모드가 같은 코드를 씀" },
    ],
  },
  {
    id: "3.0",
    major: 3,
    date: "2026-12-05",
    title: "가입 → 활성화 → 100만P 쓰기 → 보증금 결정",
    why: "추가 20%를 바로 쓰게 하지 않고 보증금으로 떼어, 100만P를 다 쓴 사람만 돈으로 받을지 포인트로 쓸지 고르게 했습니다.",
    changes: [
      { topic: "points", value: "100만 단위로 활성화. 100만원을 결제하거나 업적 100만P를 채우면 쓸 수 있는 100만P + 보증금 20만P" },
      { topic: "signup", value: "100만P 계정을 받지만 아직 못 씀 (대기). 활성화해야 쓸 수 있음" },
      { topic: "bonus", value: "보증금 20만P로 따로 잠금. 100만P를 다 쓰면 돈으로 받기 또는 포인트로 쓰기를 고름" },
      { topic: "cash", value: "보증금 환급 20만원 하나뿐. 결제로 활성화한 계정만, 관리자가 송금 완료 처리" },
      { topic: "achievement", value: "100만P를 채우면 결제 없이 활성화 (쌓는 방법은 관리자가 직접 입력)" },
      { topic: "margin", value: "보증금을 포인트로 쓰면 16.7%, 돈으로 돌려주면 20%, 수수료까지 주면 23.8% 이상" },
    ],
  },
  {
    id: "3.1",
    major: 3,
    date: "2026-12-05",
    title: "소개 수수료에 빨간불 · 초록불",
    why: "회사가 아직 벌지 못한 돈을 수수료로 먼저 내주지 않게 했습니다.",
    changes: [
      { topic: "fee", value: "첫 유치 1건만 바로 쓸 수 있음(초록불). 그다음부터는 대기(빨간불)였다가, 소개한 회원의 구매에서 회사에 남은 금액이 결제액의 25%(25만원)를 넘으면 초록불" },
    ],
  },
  {
    id: "3.2",
    major: 3,
    date: "2026-12-05",
    title: "사용자와 소개자가 같은 사람일 수 있음",
    why: "회원 누구나 다른 사람을 소개해 업적을 쌓을 수 있게 했습니다.",
    changes: [
      { topic: "referrer", value: "활성화한 회원 누구나 (처음 활성화할 때 내 추천 코드가 생김). 자기 코드와 서로 소개는 막음" },
      { topic: "achievement", value: "내가 소개한 회원이 100만원 결제로 받은 포인트를 쓴 금액 전부 (제공 완료된 주문만)" },
      { topic: "margin", value: "모든 비용이 나가면 59.2% 이상 (계약 1건으로 소개자 계정이 하나 더 열림)" },
    ],
  },
  {
    id: "3.3",
    major: 3,
    date: "2026-12-05",
    title: "업적을 지출의 5%로 바로잡음, 생태계 신호등",
    why: "3.2는 제 오해였습니다. 계약 20건이 되어야 100만P 업적이 된다는 말씀대로 고쳤습니다.",
    changes: [
      { topic: "achievement", value: "내가 소개한 회원이 쓴 금액의 5%. 100만P를 다 쓴 계약 1건이 업적 5만P, 20건이면 100만P" },
      { topic: "margin", value: "보증금을 포인트로 쓰면 16.7%, 돈으로 돌려주면 20%, 수수료까지 23.8%, 업적 계정 몫까지 전부 27.9% 이상" },
      { topic: "light", value: "생태계 신호등. 실제 판매 마진 16.7% 미만 빨간불, 27.9% 미만 노란불, 그 이상 초록불" },
    ],
  },
  {
    id: "3.4",
    major: 3,
    date: "2026-12-05",
    title: "버전 기록 화면",
    why: "버전마다 무엇을 왜 고쳤는지 한 화면에서 보게 했습니다.",
    changes: [
      { topic: "code", value: "규칙 숫자 파일 하나, 계산 모듈 하나, 고친 기록 파일 하나. 기록에 한 덩어리를 더하면 비교표가 자동으로 바뀜" },
    ],
  },
  {
    id: "3.5",
    major: 3,
    date: "2026-12-05",
    title: "업적 = 광고포인트 누적. 100만P를 한꺼번에 주지 않음",
    why: "업적 100만P를 채우면 120만P 계정을 하나 더 주는 것으로 잘못 만들었습니다. 소개 수수료와 두 번 계산되어 손실로 나왔습니다. 광고포인트가 생기는 만큼만 하나씩 쌓이게 고쳤습니다.",
    changes: [
      { topic: "points", value: "100만원을 결제하면 쓸 수 있는 100만P + 보증금 20만P. 결제하지 않으면 광고포인트가 생기는 만큼씩만 쓸 수 있음" },
      { topic: "signup", value: "100만P 계정(대기)과 내 추천 코드를 받음. 결제하면 한 번에, 아니면 광고포인트만큼씩 열림" },
      { topic: "fee", value: "이름을 광고포인트로. 소개한 회원이 100만원을 결제하면 5만P. 첫 1건은 바로(초록불), 그다음은 그 회원 구매에서 남은 금액이 25만원을 넘으면 초록불" },
      { topic: "achievement", value: "초록불이 된 광고포인트의 누적. 따로 더 주는 것이 없음. 계약 20건이면 가입 계정 100만P가 다 열림" },
      { topic: "referrer", value: "가입한 회원 누구나 (가입할 때 추천 코드가 생김). 자기 코드와 서로 소개는 막음" },
      { topic: "margin", value: "보증금을 포인트로 쓰면 16.7%, 돈으로 돌려주면 20%, 광고포인트까지 전부 23.8% 이상" },
      { topic: "light", value: "생태계 신호등. 실제 판매 마진 16.7% 미만 빨간불, 23.8% 미만 노란불, 그 이상 초록불" },
    ],
  },
  {
    id: "3.6",
    major: 3,
    date: "2026-12-06",
    title: "1차 조정 — 「100만원으로 120만원어치」, 환불·캐시백 규칙",
    why: "원래의 「100만원 내면 120」 느낌은 살리고, 돈을 불려 주는 곳으로 읽히지 않게 말과 돈이 나가는 길을 다듬었습니다 (조정표 1차 요청).",
    changes: [
      { topic: "points", value: "「100만원으로 120만원어치」. 100만원을 결제하면 바로 100만P, 다 쓰면 추가 20만P. 결제하지 않으면 소개 감사 포인트가 생기는 만큼씩 쓸 수 있음" },
      { topic: "signup", value: "내 추천 코드를 받음. 화면에는 「소개로 열 수 있는 포인트 최대 100만P」로 보임 (받은 것처럼 보이지 않게)" },
      { topic: "bonus", value: "이름을 「추가 20만P」로. 100만P를 다 쓰면 포인트로 쓰거나 「캐시백 20만원」으로 받음. 캐시백은 결제한 날부터 7영업일 뒤부터" },
      { topic: "cap", value: "1레벨은 종목당 6분의 1, 레벨이 오르면 최고 80%. 추천으로 가입한 초기 가입자와 결제하지 않은 회원은 한도 없음" },
      { topic: "cash", value: "① 캐시백 20만원 (카드 결제면 카드 부분 취소 또는 계좌, 데이터비용 계정) ② 결제하고 안 쓴 금액 환불 (추가 20만P는 사라짐) ③ 100만P를 넘은 소개 감사 포인트 (관리자가 켰을 때만, 세금계산서 또는 원천징수 뒤, 마케팅비용 계정). 캐시백을 2번 잇달아 받으면 다음 결제·구매 전에 상담 대기" },
      { topic: "fee", value: "이름을 「소개 감사 포인트」로. 소개한 회원이 100만원을 결제하면 5만P. 첫 1건은 바로(초록불), 그다음은 그 회원 구매에서 남은 금액이 25만원을 넘으면 초록불" },
      { topic: "achievement", value: "「받은 소개 감사 포인트」. 100만P를 넘어도 계속 쌓이고 상품 구매에 씀. 넘은 몫을 돈으로 받는 것은 관리자 스위치로 켜고 끔 (끌 때는 날짜를 예고)" },
    ],
  },
  {
    id: "3.7",
    major: 3,
    date: "2026-12-06",
    title: "2차 조정 — 돈으로 바꾸는 것은 낸 돈 안에서",
    why: "포인트는 소개한 만큼 늘어도, 돈으로 받는 금액은 낸 돈을 넘지 않게 했습니다. 낸 돈보다 많이 돌려받는 일이 없어야 하기 때문입니다 (조정표 2차 요청).",
    changes: [
      { topic: "points", value: "「100만원으로 120만원어치」. 100만원을 결제하면 내 포인트 120만P로 보이고, 그중 추가 20만P는 100만P를 다 쓸 때까지 잠김" },
      { topic: "cash", value: "① 캐시백 20만원 ② 결제하고 안 쓴 금액 환불 (기한 없음, 추가 20만P는 사라짐) ③ 소개 감사 포인트 (관리자가 켰을 때만). 돈으로 받는 합계는 낸 돈을 넘지 못함: 한도 = 낸 돈 − 이미 돈으로 받은 금액(캐시백 포함)" },
      { topic: "achievement", value: "「받은 소개 감사 포인트」. 결제한 회원은 제한 없이 쌓이고, 결제하지 않은 회원은 100만P까지. 모두 상품 구매에 씀" },
      { topic: "code", value: "규칙 숫자 파일 하나, 계산 모듈 하나, 고친 기록 파일 하나. 이용약관도 규칙 파일의 숫자를 읽음. 메뉴에서 내린 옛 화면 12개는 주소로 열어도 홈으로 보냄" },
    ],
  },  {
    id: "3.8",
    major: 3,
    date: "2026-12-06",
    title: "3차 조정 — 회원 탈퇴를 지금 규칙으로",
    why: "탈퇴 화면에 옛 계산이 남아 있어서, 탈퇴할 때 돌려받는 돈을 「안 쓴 금액 환불」과 같은 셈으로 맞췄습니다 (조정표 3차 요청).",
    changes: [
      { topic: "cash", value: "① 캐시백 20만원 ② 결제하고 안 쓴 금액 환불 (기한 없음, 추가 20만P는 사라짐. 탈퇴할 때도 같은 셈) ③ 소개 감사 포인트 (관리자가 켰을 때만). 돈으로 받는 합계는 낸 돈을 넘지 못함: 한도 = 낸 돈 − 이미 돈으로 받은 금액(캐시백 포함). 탈퇴하면 추가 포인트와 남은 포인트는 사라짐" },
    ],
  },  {
    id: "3.9",
    major: 3,
    date: "2026-12-06",
    title: "4차 조정 — 관리자 메뉴를 지금 수식에 이음",
    why: "관리자 메뉴 열 개 가운데 아홉 개가 옛 규칙의 화면이어서, 없애지 않고 지금 수식의 같은 자리에 이었습니다 (조정표 4차 요청).",
    changes: [
      { topic: "cash", value: "① 캐시백 20만원 ② 결제하고 안 쓴 금액 환불 (기한 없음, 추가 20만P는 사라짐. 탈퇴할 때도 같은 셈) ③ 소개 감사 포인트 (관리자가 켰을 때만). 돈으로 받는 합계는 낸 돈을 넘지 못함: 한도 = 낸 돈 − 이미 돈으로 받은 금액(캐시백 포함). 탈퇴하면 포인트는 사라지고 90일 동안 다시 가입할 수 없으며, 그 뒤에는 상담을 거침" },
      { topic: "code", value: "규칙 숫자 파일 하나, 계산 모듈 하나, 고친 기록 파일 하나. 관리자 메뉴(대시보드 · 결제 · 지급 · 장부 · 소개 감사 포인트 · 총량 검산 · 회원 · 설정)도 같은 계산 모듈의 자료를 읽음. 옛 화면은 각 메뉴의 「옛 기록」 탭에 보기 전용으로 둠. 결제창은 「연동 준비 중」 안내와 문의" },
    ],
  },  {
    id: "3.10",
    major: 3,
    date: "2026-12-06",
    title: "5차 조정 — 계약 업체 광고, 입금 확인으로 시작",
    why: "업체가 건 광고비 안에서 회원에게 포인트를 주는 길을 따로 만들었고, 결제는 회원이 신청하고 관리자가 입금을 확인하면 시작되게 바꿨습니다 (조정표 5차 요청).",
    changes: [
      { topic: "points", value: "「100만원으로 120만원어치」. 회원이 결제를 신청하고 관리자가 입금을 확인하면 내 포인트 120만P가 생기고, 그중 추가 20만P는 100만P를 다 쓸 때까지 잠김" },
      { topic: "fee", value: "소개한 회원이 100만원을 결제하면 5% (5만P). 계약 업체가 건 광고비가 남아 있는 동안에는 이 포인트를 광고비에서 줌. 계약 업체 광고의 두 길: ① 광고 코드로 가입한 회원에게 가입 포인트 (광고가 노출 · 판매 목표를 채운 뒤에 풀림) ② 소개한 회원이 그 업체 상품을 사게 한 회원에게 구매 금액의 몇 %. 모두 광고비 × 회원 몫 한도 안에서" },
      { topic: "cash", value: "① 캐시백 20만원 ② 결제하고 안 쓴 금액 환불 ③ 소개 감사 포인트와 광고 포인트 (관리자가 켰을 때만). 돈으로 받는 합계는 낸 돈을 넘지 못함. 탈퇴하면 포인트는 사라지고 90일 동안 다시 가입할 수 없으나, 상담원이 풀면 그 전에도 가능. 업체에는 적립금을 정산해서 보냄" },
    ],
  },  {
    id: "3.11",
    major: 3,
    date: "2026-12-06",
    title: "6차 조정 — 공유 링크, 코드 두 개, 광고 단계별 기록",
    why: "계약 업체 광고에서 제가 한쪽으로 읽어 넣었던 여섯 곳을 고르신 대로 바꿨습니다 (조정표 6차 요청). 회원끼리 추천 코드가 겹칠 수 있던 오류도 고쳤습니다.",
    changes: [
      { topic: "fee", value: "소개한 회원이 100만원을 결제하면 5% (5만P). 결제한 회원이 광고 코드로도 가입했으면 이 포인트를 그 광고비에서 줌 (추천 코드와 광고 코드는 둘 다 넣을 수 있음). 계약 업체 광고의 두 길: ① 광고 코드로 가입한 회원에게 가입 포인트 — 광고가 목표를 채우거나, 계약에 따라 광고 기간이 끝나면 풀림 ② 상품 공유 링크를 만든 회원에게, 그 링크로 들어온 구매 금액의 몇 %. 모두 광고비 × 회원 몫 한도 안에서" },
      { topic: "points", value: "「100만원으로 120만원어치」. 회원이 결제를 신청하고 관리자가 입금자 이름을 적어 입금을 확인하면 내 포인트 120만P가 생기고, 그중 추가 20만P는 100만P를 다 쓸 때까지 잠김" },
    ],
  },  {
    id: "3.12",
    major: 3,
    date: "2026-12-06",
    title: "7차 조정 — 장바구니, 공유 링크 범위, 광고 코드 7일",
    why: "6차를 고치면서 제가 정했던 곳을 고르신 대로 바꿨습니다 (조정표 7차 요청).",
    changes: [
      { topic: "fee", value: "소개한 회원이 100만원을 결제하면 5% (5만P). 결제한 회원이 광고 코드로도 가입했으면 그 광고비에서 줌. 광고 코드는 가입한 날부터 7일 안에만 넣을 수 있음. 계약 업체 광고의 두 길: ① 광고 코드로 가입한 회원에게 가입 포인트 — 광고가 목표를 채우거나, 계약에 따라 광고 기간이 끝나면 풀림 ② 상품 공유 링크를 만든 회원에게, 그 링크로 들어와 7일 안에 그 업체의 상품을 산 금액의 몇 %. 모두 광고비 × 회원 몫 한도 안에서" },
    ],
  },
];

export interface TopicState {
  topic: TopicId;
  name: string;
  value: string;
  /** 이 내용이 된 수정 번호 */
  since: string;
}

/** revs 를 차례로 쌓았을 때의 항목별 내용 */
export function stateAfter(revs: Revision[]): TopicState[] {
  const found = new Map<TopicId, { value: string; since: string }>();
  for (const r of revs) for (const c of r.changes) found.set(c.topic, { value: c.value, since: r.id });
  return TOPICS.map((t) => ({ topic: t.id, name: t.name, value: found.get(t.id)?.value ?? "없음", since: found.get(t.id)?.since ?? "" }));
}

/** 지금 기준 */
export function currentState(revs: Revision[] = REVISIONS): TopicState[] {
  return stateAfter(revs);
}

export function majors(revs: Revision[] = REVISIONS): number[] {
  return [...new Set(revs.map((r) => r.major))].sort((a, b) => a - b);
}

export interface MatrixRow {
  topic: TopicId;
  name: string;
  cells: Array<{ major: number; value: string; changed: boolean }>;
}

/** 버전별 비교표: 큰 버전이 끝났을 때의 내용. changed = 그 버전에서 바뀐 칸 */
export function versionMatrix(revs: Revision[] = REVISIONS): MatrixRow[] {
  const ms = majors(revs);
  const states = ms.map((m) => stateAfter(revs.filter((r) => r.major <= m)));
  return TOPICS.map((t, ti) => ({
    topic: t.id,
    name: t.name,
    cells: ms.map((m, mi) => {
      const value = states[mi][ti].value;
      return { major: m, value, changed: mi === 0 || states[mi - 1][ti].value !== value };
    }),
  }));
}

export interface RevisionDiff extends Revision {
  diffs: Array<{ topic: TopicId; name: string; before: string; after: string }>;
}

/** 고친 순서: 수정마다 「전 → 후」 */
export function revisionDiffs(revs: Revision[] = REVISIONS): RevisionDiff[] {
  return revs.map((r, i) => {
    const before = stateAfter(revs.slice(0, i));
    return {
      ...r,
      diffs: r.changes.map((c) => {
        const b = before.find((s) => s.topic === c.topic);
        return { topic: c.topic, name: b?.name ?? c.topic, before: b && b.since ? b.value : "", after: c.value };
      }),
    };
  });
}
