/**
 * 다랜드 비즈니스 모델 — 숫자 규칙의 유일한 출처 (2026-12-05 강사님 「핵심정리」 기준)
 *
 * [버전 3] 가입하면 100만P 계정(대기)을 받는다. 여는 길은 둘이다.
 *          ① 100만원 결제 → 쓸 수 있는 100만P + 보증금 20만P. 100만P 를 다 쓰면 보증금을 돈으로 받을지 포인트로 쓸지 고른다.
 *          ② 광고포인트(소개 수수료 5%)가 생기는 만큼씩 하나씩 열린다. 100만P 를 한꺼번에 주지 않는다.
 *          (아래 ACCOUNT_UNIT 설명 참고)
 *
 * 1. 100만원을 결제하면 다랜드 포인트 120만P 가 생긴다 (결제액 × 120%).
 * 2. 포인트는 6개 종목의 계약 업체 상품·서비스를 사는 데 쓴다. 살 때는 쓴 만큼만 빠진다(추가 적립 없음).
 * 3. 종목마다 쓸 수 있는 한도가 있다. 1레벨은 충전 포인트의 1/6(100만원 충전 시 종목당 20만P),
 *    레벨이 오르면 한 종목에 80% 까지.
 * 4. 초기 가입자는 비즈니스 파트너의 추천이 있어야 하고, 종목 한도 없이 쓴다.
 *    추천한 파트너는 충전액의 5% 를 포인트로 받는다.
 * 5. 업체는 상품·재고를 올린다. 공급가는 관리자가 따로 정한다.
 *    주문 뒤 재고가 없다고 하면 업체 적립금에서 빼서 고객에게 준다 (관리자가 켜고 끌 수 있음).
 * 6. 20% 추가 포인트와 5% 추천 수수료는 회사 비용이고, 회계에서는 영업비로 잡는다.
 *
 * 화면·서버·데모가 모두 이 파일의 값과 함수를 쓴다. 숫자를 바꿀 때는 여기만 바꾼다.
 * 「임시값」 표시는 강사님이 아직 정하지 않아 내가 넣어 둔 값이다.
 */

/** 충전액 → 포인트 배율 (120%) */
export const CHARGE_RATE_PERCENT = 120;
/** 추천 파트너 수수료 (충전액의 5%) */
export const REFERRAL_FEE_PERCENT = 5;
/**
 * 추천 수수료가 풀리는 기준 (버전 3). 소개자의 첫 유치 수수료는 바로 쓸 수 있고(초록불),
 * 그다음부터는 소개받은 회원의 구매에서 회사에 남은 금액(판매가 − 공급가)이
 * 그 회원 결제액의 25% 를 넘었을 때 초록불이 된다. (25% = 보증금 20% + 수수료 5%, 회사가 손해를 안 보는 지점)
 */
export const REFERRAL_RELEASE_PERCENT = 25;
/** 재고 없음 보상: 주문 금액의 10% 를 업체 적립금에서 고객에게 (임시값) */
export const STOCKOUT_COMP_PERCENT = 10;

export const MIN_CHARGE = 10_000;
export const MAX_CHARGE = 10_000_000_000;
export const CHARGE_PRESETS = [100_000, 500_000, 1_000_000, 3_000_000, 10_000_000, 30_000_000];

export const CATEGORIES = [
  { id: "grocery", name: "식료품·식자재", icon: "🥬" },
  { id: "daily", name: "생필품", icon: "🧻" },
  { id: "restaurant", name: "음식점", icon: "🍚" },
  { id: "neighborhood", name: "근린생활(판매점)", icon: "🏪" },
  { id: "health", name: "화장품·건강식품·의료기", icon: "💊" },
  { id: "home", name: "생활가전·전자기기·가구", icon: "📺" },
] as const;

export type CategoryId = (typeof CATEGORIES)[number]["id"];

export function isCategoryId(v: unknown): v is CategoryId {
  return typeof v === "string" && CATEGORIES.some((c) => c.id === v);
}

export function categoryName(id: string): string {
  return CATEGORIES.find((c) => c.id === id)?.name ?? id;
}

/**
 * 레벨별 종목 한도. 한도 = 충전으로 받은 포인트 합계 × capNum / capDen.
 * 1레벨 1/6 과 최고 80% 는 강사님 확정. 레벨을 올리는 기준(누적 충전액)과 중간 단계 비율은 임시값.
 */
export const LEVELS = [
  { level: 1, name: "1레벨", minDeposit: 0, capNum: 1, capDen: 6, capLabel: "6분의 1 (약 16.7%)" },
  { level: 2, name: "2레벨", minDeposit: 3_000_000, capNum: 3, capDen: 10, capLabel: "30%" },
  { level: 3, name: "3레벨", minDeposit: 10_000_000, capNum: 1, capDen: 2, capLabel: "50%" },
  { level: 4, name: "4레벨", minDeposit: 30_000_000, capNum: 4, capDen: 5, capLabel: "80%" },
] as const;

export type Level = (typeof LEVELS)[number];

/** 누적 충전액(원)으로 레벨 결정 */
export function levelFor(depositTotal: number): Level {
  let found: Level = LEVELS[0];
  for (const l of LEVELS) if (depositTotal >= l.minDeposit) found = l;
  return found;
}

/** 충전액(원) → 받는 포인트 */
export function chargePoints(amount: number): number {
  return Math.round((amount * CHARGE_RATE_PERCENT) / 100);
}

/** 충전액(원) 중 회사가 얹어 주는 추가 포인트 (20%) */
export function chargeBonus(amount: number): number {
  return chargePoints(amount) - amount;
}

/** 추천 파트너가 받는 포인트 */
export function referralFee(amount: number): number {
  return Math.round((amount * REFERRAL_FEE_PERCENT) / 100);
}

/** 재고 없음 보상 포인트 */
export function stockoutCompensation(orderTotal: number): number {
  return Math.round((orderTotal * STOCKOUT_COMP_PERCENT) / 100);
}

/** 한 종목에 쓸 수 있는 누적 한도 (포인트) */
export function categoryCap(depositTotal: number, adPoints = 0): number {
  const l = levelFor(depositTotal);
  return Math.floor(((chargePoints(depositTotal) + adPoints) * l.capNum) / l.capDen);
}

export interface CapInput {
  depositTotal: number;
  isFounding: boolean;
  categorySpent: Record<string, number>;
  /** 광고포인트로 쓸 수 있게 된 누적 금액 (결제 없이 열린 부분) */
  adPoints?: number;
}

/** 한 종목에서 앞으로 더 쓸 수 있는 포인트. 초기 가입자(추천 가입)는 한도 없음 → null */
export function categoryRemaining(u: CapInput, categoryId: string): number | null {
  if (u.isFounding) return null;
  // 결제하지 않은 회원(소개 감사 포인트만 쓰는 회원)은 종목 한도가 없다 (2026-12-06 1차 조정)
  if (u.depositTotal <= 0) return null;
  return Math.max(0, categoryCap(u.depositTotal, u.adPoints || 0) - (u.categorySpent[categoryId] || 0));
}

/** 모델 판 번호 — 2026-12-05 「버전 3」 */
export const MODEL_VERSION = 3;

/**
 * 버전 3: 계정 단위 100만.
 *  1. 가입하면 100만P 계정을 받는다. 아직 쓸 수 없다(대기).
 *  2. 100만원을 결제하면 활성화된다 → 쓸 수 있는 100만P + 보증금 20만P = 120만P.
 *     결제하지 않아도, 광고포인트가 생기는 만큼은 그때그때 쓸 수 있다 (아래 ACHIEVEMENT_TARGET).
 *  3. 100만P 를 다 쓰면 보증금 20만P 를 돈으로 돌려받을지, 포인트로 쓸지 고른다.
 */
export const ACCOUNT_UNIT = 1_000_000;
/** 보증금 = 계정 단위의 20% (120% 중 추가분) */
export const DEPOSIT_POINTS = chargeBonus(ACCOUNT_UNIT);
/**
 * 업적 = 광고포인트 누적. 광고포인트는 내가 소개한 회원이 100만원을 결제했을 때 생기는 소개 수수료(5만P)이고,
 * 초록불이 된 만큼 쓸 수 있는 포인트로 하나씩 쌓인다. 따로 100만P 를 한꺼번에 주지 않는다
 * (그렇게 하면 수수료와 업적 계정이 두 번 계산되어 회사 손실이 된다).
 * 가입으로 받은 100만P 계정은 이 광고포인트가 쌓이는 만큼 열린 것으로 본다 → 계약 20건이면 100만P 가 다 열린다.
 * 사용자와 소개자(광고자)는 같은 사람일 수 있다 — 회원은 누구나 추천 코드를 가진다.
 */
export const ACHIEVEMENT_TARGET = ACCOUNT_UNIT;

export type ActivationMethod = "payment";

/** 보증금은 100만원을 결제한 계정에만 생기므로, 돈으로 돌려받는 것도 결제 계정만 가능하다. */
export function canRefundDeposit(method: ActivationMethod | "" | null | undefined): boolean {
  return method === "payment";
}

/**
 * 손익분기 공급가 비율: 판매가 대비 공급가가 이 값보다 낮아야 회사가 손해를 보지 않는다 (결제로 활성화한 계정 기준).
 *  - 보증금을 포인트로 쓰면: 100 받고 120 어치 → 100/120 = 83.3% (추천 수수료 5 포함 시 100/125 = 80%)
 *  - 보증금을 돈으로 돌려주면: 80 받고 100 어치 → 80% (추천 수수료 포함 시 80/105 = 76.2%)
 */
export function breakEvenSupplyPercent(withReferral: boolean, refundDeposit = false): number {
  const cash = 100 - (refundDeposit ? CHARGE_RATE_PERCENT - 100 : 0);
  const goods = (refundDeposit ? 100 : CHARGE_RATE_PERCENT) + (withReferral ? REFERRAL_FEE_PERCENT : 0);
  return Math.round((cash / goods) * 1000) / 10;
}

/** 현금 100 이 들어왔을 때 회사 손익 (공급가 비율 %, 쓸 수 있는 포인트를 모두 상품으로 썼다고 볼 때) */
export function profitPer100(supplyPercent: number, withReferral: boolean, refundDeposit = false): number {
  const cash = 100 - (refundDeposit ? CHARGE_RATE_PERCENT - 100 : 0);
  const goods = (refundDeposit ? 100 : CHARGE_RATE_PERCENT) + (withReferral ? REFERRAL_FEE_PERCENT : 0);
  return Math.round((cash - (goods * supplyPercent) / 100) * 10) / 10;
}

/** 가입 계정 100만P 가 광고포인트로 다 열리는 데 필요한 계약 수 (= 100만 ÷ 5만 = 20건) */
export function contractsForAchievement(): number {
  return Math.ceil(ACHIEVEMENT_TARGET / referralFee(ACCOUNT_UNIT));
}

/**
 * 모든 비용이 다 나갈 때의 손익분기 공급가 비율 (가장 빡빡한 경우):
 * 보증금을 돈으로 돌려주고(현금 100 − 20 = 80), 상품 100 + 광고포인트 5 = 105 → 80/105 = 76.2%
 */
export function fullCycleBreakEvenSupplyPercent(): number {
  return breakEvenSupplyPercent(true, true);
}

/**
 * 생태계 신호등 — 실제 판매 마진(제공 완료된 주문의 (판매가 − 공급가) ÷ 판매가)으로 정한다.
 *  빨간불: 마진이 최소선(16.7%)보다 낮다. 팔수록 회사가 손해.
 *  노란불: 적정 범주. 결제 회원의 포인트는 감당하지만 환급·광고포인트까지 다 나가면 모자란다.
 *  초록불: 모든 비용을 치르고도 남는다(23.8% 이상). 앞으로도 계속 수익이 난다.
 */
export const ECO_YELLOW_MARGIN = Math.round((100 - breakEvenSupplyPercent(false)) * 10) / 10;
export const ECO_GREEN_MARGIN = Math.round((100 - fullCycleBreakEvenSupplyPercent()) * 10) / 10;
export type EcoLight = "red" | "yellow" | "green";

export function ecoLight(marginPercent: number | null): EcoLight {
  if (marginPercent === null || marginPercent < ECO_YELLOW_MARGIN) return "red";
  return marginPercent >= ECO_GREEN_MARGIN ? "green" : "yellow";
}

/**
 * 보증금 20만P 를 뺀 100만P 를 그대로 출금하는 기능은 열지 않는다.
 * 돈으로 나가는 길은 「보증금 환급」 하나뿐이다.
 */
export const WITHDRAW_ENABLED = false;

/**
 * 1차 조정 (2026-12-06, 버전 3.6)
 *  - 추가 20만P 를 돈으로 받는 것(캐시백)은 결제한 날부터 7영업일이 지나야 신청할 수 있다 (같은 일을 바로 되풀이하지 못하게).
 *  - 결제하고 안 쓴 금액은 돌려받을 수 있다. 돌려받으면 추가 20만P 는 사라진다.
 *  - 캐시백을 잇달아 고르면 다음 결제·구매 때 「상담 대기」가 걸린다 (임시값: 2번 연속).
 *  - 100만P 를 넘은 소개 감사 포인트는 관리자가 켜 두었을 때만 돈으로 받을 수 있다 (세금계산서 또는 원천징수).
 */
export const CASHBACK_WAIT_BUSINESS_DAYS = 7;
/** 캐시백을 이 횟수만큼 잇달아 고르면 상담 대기 (임시값) */
export const CASHBACK_STREAK_HOLD = 2;
export const VAT_PERCENT = 10;
/** 사업소득 원천징수 3.3% (소득세 3% + 지방소득세 0.3%) */
export const WITHHOLDING_PERMILLE = 33;

/** 주말을 뺀 영업일 n일 뒤의 시각 (공휴일은 아직 세지 않는다) */
export function addBusinessDays(from: number, days: number): number {
  const d = new Date(from);
  let left = days;
  while (left > 0) {
    d.setDate(d.getDate() + 1);
    const w = d.getDay();
    if (w !== 0 && w !== 6) left -= 1;
  }
  return d.getTime();
}

export type AdCashMode = "invoice" | "withheld";

/**
 * 소개 감사 포인트를 돈으로 받을 때의 셈.
 *  invoice:  세금계산서를 끊는다. 부가세를 포함한 금액이 포인트와 같다 (5만P → 공급가 45,455 + 부가세 4,545 = 50,000원 지급).
 *  withheld: 부가세와 원천징수 3.3% 를 뺀 금액을 수수료로 지급한다 (5만P → 45,455 − 1,500 = 43,955원 지급).
 */
export function adCashBreakdown(points: number, mode: AdCashMode): { supply: number; vat: number; withholding: number; pay: number } {
  const supply = Math.round((points * 100) / (100 + VAT_PERCENT));
  const vat = points - supply;
  if (mode === "invoice") return { supply, vat, withholding: 0, pay: points };
  const withholding = Math.round((supply * WITHHOLDING_PERMILLE) / 1000);
  return { supply, vat, withholding, pay: supply - withholding };
}

/** 돈이 나가는 계정 (임시 배정): 캐시백 = 데이터비용, 소개 감사 포인트 = 마케팅비용 */
export const EXPENSE_ACCOUNTS = { data: "데이터비용", marketing: "마케팅비용" } as const;
export type ExpenseAccount = keyof typeof EXPENSE_ACCOUNTS;

/** 탈퇴한 뒤 다시 가입(결제)할 수 있을 때까지 기다리는 날 수 (4차 조정) */
export const REJOIN_WAIT_DAYS = 90;
export const rejoinAt = (leftAt: number): number => leftAt + REJOIN_WAIT_DAYS * 24 * 60 * 60 * 1000;

/** 계약 업체 광고 (5차 조정): 업체가 금액을 정하되 최소 10만원. 광고비는 업체 적립금에서 뺀다. */
export const AD_MIN_BUDGET = 100_000;
/** 광고 코드는 가입한 날부터 이 날수 안에만 넣을 수 있다 (7차 조정) */
export const AD_CODE_DAYS = 7;
/** 상품 공유 링크로 들어온 기록이 살아 있는 날수 */
export const SHARE_LINK_DAYS = 7;
/** 광고비 가운데 회원에게 가는 몫의 처음 값 (%). 처음에는 전액, 정식 오픈하면 80, 그 뒤 건마다 계약으로. */
export const AD_DEFAULT_SHARE_PERCENT = 100;
