/**
 * 다랜드 연산 모듈 — 충전·구매·주문 처리·업체 적립금·영업비 집계.
 *
 * 저장소(Store)만 바꿔 끼우면 데모(localStorage)와 실서버(Firestore)가 같은 코드를 쓴다.
 *  - 데모:   lib/market-demo.ts
 *  - 실서버: lib/server/market-store.ts → POST /api/market
 * 숫자 규칙은 전부 lib/business-model.ts 에서 가져온다.
 *
 * Firestore 트랜잭션 규칙 때문에 run() 안에서는 「읽기 전부 → 쓰기 전부」 순서를 지킨다.
 */
import {
  ACCOUNT_UNIT,
  ACHIEVEMENT_TARGET,
  CASHBACK_STREAK_HOLD,
  AD_CODE_DAYS,
  AD_MIN_BUDGET, AD_DEFAULT_SHARE_PERCENT, REJOIN_WAIT_DAYS, rejoinAt, CASHBACK_WAIT_BUSINESS_DAYS,
  addBusinessDays,
  adCashBreakdown,
  CATEGORIES,
  DEPOSIT_POINTS,
  ECO_GREEN_MARGIN,
  ECO_YELLOW_MARGIN,
  LEVELS,
  REFERRAL_RELEASE_PERCENT,
  ecoLight,
  canRefundDeposit,
  categoryCap,
  categoryRemaining,
  isCategoryId,
  levelFor,
  referralFee,
  stockoutCompensation,
} from "./business-model";

export type Doc = Record<string, unknown> & { id: string };

export interface Tx {
  get(coll: string, id: string): Promise<Doc | null>;
  /** 문서 병합 저장 (없으면 만든다) */
  set(coll: string, id: string, data: Record<string, unknown>): void;
}

export interface Store {
  run<T>(fn: (tx: Tx) => Promise<T>): Promise<T>;
  list(coll: string, where?: Array<[string, unknown]>): Promise<Doc[]>;
  newId(): string;
}

export interface Actor {
  uid: string;
  email: string | null;
  name: string;
  isAdmin: boolean;
}

export class MarketError extends Error {
  code: string;
  constructor(code: string, message: string) {
    super(message);
    this.code = code;
  }
}

const fail = (code: string, message: string): never => {
  throw new MarketError(code, message);
};

/** 지금 시각. 시험에서 날짜를 넘겨 보려고 바꿔 끼울 수 있게 했다. */
let clock: () => number = () => Date.now();
export function setClock(fn: (() => number) | null) {
  clock = fn || (() => Date.now());
}
const nowMs = () => clock();

const num = (v: unknown): number => (typeof v === "number" && Number.isFinite(v) ? v : 0);
const str = (v: unknown): string => (typeof v === "string" ? v : "");
const isInt = (v: unknown): v is number => typeof v === "number" && Number.isInteger(v);

export interface Settings {
  /** 초기 기간: 파트너 추천이 있어야 충전할 수 있다 */
  requirePartnerReferral: boolean;
  /** 재고 없음일 때 업체 적립금에서 빼서 고객에게 보상 */
  stockoutPenaltyEnabled: boolean;
  /** 소개 감사 포인트를 돈으로 받을 수 있게 열어 둠 (낸 돈 안에서) */
  adCashEnabled: boolean;
  /** 끄기로 예고한 날 (이 시각부터 돈으로 받을 수 없다). 예고가 없으면 null */
  adCashOffAt: number | null;
  /** 결제 문의 방식: form = 문의 칸(관리자에게 쌓이고 알림을 보냄), direct = 전화번호 · 카카오톡 채널을 보여 줌 */
  contactMode: "form" | "direct";
  contactPhone: string;
  contactKakao: string;
  /** 문의 알림을 받을 곳 (관리자만 본다) */
  notifyEmail: string;
  notifyTelegram: string;
  /** 계좌 입금 안내: ask = 문의하면 안내, show = 결제창에 계좌를 보여 줌 */
  bankMode: "ask" | "show";
  bankAccount: string;
  /** 계약 업체 광고 두 길: 광고 코드로 가입한 회원에게 주기 / 소개해서 구매가 일어나게 한 회원에게 주기 */
  adSignupTrack: boolean;
  adBuyTrack: boolean;
  /** 새 광고의 회원 몫 처음 값 (%) */
  adDefaultShare: number;
}

export const DEFAULT_SETTINGS: Settings = {
  requirePartnerReferral: true, stockoutPenaltyEnabled: true, adCashEnabled: false, adCashOffAt: null,
  contactMode: "form", contactPhone: "", contactKakao: "", notifyEmail: "", notifyTelegram: "",
  bankMode: "ask", bankAccount: "", adSignupTrack: true, adBuyTrack: true, adDefaultShare: AD_DEFAULT_SHARE_PERCENT,
};

/** 지금 소개 감사 포인트를 돈으로 받을 수 있는가 */
export function adCashOpen(s: Settings, now = nowMs()): boolean {
  return s.adCashEnabled && (s.adCashOffAt === null || now < s.adCashOffAt);
}

function readSettings(d: Doc | null): Settings {
  return {
    requirePartnerReferral: d?.requirePartnerReferral === undefined ? DEFAULT_SETTINGS.requirePartnerReferral : d.requirePartnerReferral === true,
    stockoutPenaltyEnabled: d?.stockoutPenaltyEnabled === undefined ? DEFAULT_SETTINGS.stockoutPenaltyEnabled : d.stockoutPenaltyEnabled === true,
    adCashEnabled: d?.adCashEnabled === true,
    adCashOffAt: typeof d?.adCashOffAt === "number" ? d.adCashOffAt : null,
    contactMode: d?.contactMode === "direct" ? "direct" : "form",
    contactPhone: str(d?.contactPhone),
    contactKakao: str(d?.contactKakao),
    notifyEmail: str(d?.notifyEmail),
    notifyTelegram: str(d?.notifyTelegram),
    bankMode: d?.bankMode === "show" ? "show" : "ask",
    bankAccount: str(d?.bankAccount),
    adSignupTrack: d?.adSignupTrack !== false,
    adBuyTrack: d?.adBuyTrack !== false,
    adDefaultShare: typeof d?.adDefaultShare === "number" ? d.adDefaultShare : AD_DEFAULT_SHARE_PERCENT,
  };
}

/** 회원에게 내보내는 설정 — 알림 받을 곳은 뺀다 */
const publicSettings = (s: Settings): Settings => ({ ...s, notifyEmail: "", notifyTelegram: "" });

function spentMap(u: Doc | null): Record<string, number> {
  const m = (u?.categorySpent || {}) as Record<string, unknown>;
  const out: Record<string, number> = {};
  for (const c of CATEGORIES) out[c.id] = num(m[c.id]);
  return out;
}

/** 소개 감사 포인트가 초록불이 될 때 소개자에게 더해지는 값. 포인트는 제한 없이 쌓인다. */
function adGain(pd: Doc | null, gain: number): Record<string, number> {
  return { totalPoints: num(pd?.totalPoints) + gain, achievementPoints: num(pd?.achievementPoints) + gain };
}

/**
 * 돈으로 바꿀 수 있는 소개 감사 포인트 (2차 조정): 포인트는 제한 없이 늘지만, 돈으로 바꾸는 것은 「내가 낸 돈 안에서」만.
 *  한도 = 낸 돈(환불한 금액은 뺌) − 이미 돈으로 받은 금액(캐시백 + 소개 감사 포인트 현금).
 *  받은 소개 감사 포인트 중 아직 돈으로 안 바꾼 몫, 그리고 지금 잔액을 넘지 않는다.
 */
function adCashableOf(u: Doc | null): number {
  const limit = Math.max(0, num(u?.depositTotal) - num(u?.cashedOut));
  const left = Math.max(0, num(u?.achievementPoints) - num(u?.adCashed));
  return Math.min(limit, left, num(u?.totalPoints));
}

const HOLD_MESSAGE = "상담 뒤에 진행할 수 있습니다. 상담원이 확인하고 연락드립니다.";

const CODE_ALPHABET = "ABCDEFGHJKLMNPQRSTUVWXYZ23456789";
function makeCode(seed: string): string {
  // 저장소 id(무작위)를 읽기 쉬운 6글자 코드로 바꾼다.
  // 글자마다 섞은 값의 윗자리를 쓴다 — 아랫자리만 쓰면 코드가 32가지밖에 나오지 않아 회원끼리 코드가 겹친다.
  let h = 2166136261;
  let out = "";
  for (let i = 0; i < 6; i++) {
    for (const ch of seed + i) h = Math.imul(h ^ ch.charCodeAt(0), 16777619) >>> 0;
    out += CODE_ALPHABET[(h >>> 13) % CODE_ALPHABET.length];
  }
  return out;
}

// ───────────────────────── 회원 ─────────────────────────

export interface MeView {
  uid: string;
  name: string;
  balance: number;
  depositTotal: number;
  level: number;
  levelName: string;
  capLabel: string;
  nextLevelAt: number | null;
  isFounding: boolean;
  isPartner: boolean;
  partnerCode: string;
  isSupplier: boolean;
  supplierName: string;
  isAdmin: boolean;
  hasReferral: boolean;
  /** 소개자의 추천 코드를 넣었는지 · 광고 코드를 넣었는지 (둘 다 넣을 수 있다) */
  hasPartnerCode: boolean;
  hasAdCode: boolean;
  /** 광고 코드를 아직 넣을 수 있는지 (가입하고 7일 안, 아직 안 넣음) */
  canAdCode: boolean;
  /** 활성화하려면 추천 코드를 먼저 넣어야 하는 상태 */
  needsReferral: boolean;
  /** 버전 3 — 계정 단계: pending(가입만 함, 대기 100만P) → active(쓸 수 있음) */
  status: "pending" | "active";
  /** 아직 쓸 수 없는 대기 포인트 (가입 때 받은 100만P 중 광고포인트로 아직 안 열린 부분) */
  pendingPoints: number;
  /** 지금까지 활성화한 횟수 */
  activations: number;
  /** 업적 = 광고포인트 누적 (초록불이 되어 쓸 수 있게 된 소개 수수료 합계) 과 가입 계정 크기(100만) */
  achievementPoints: number;
  achievementTarget: number;
  /** 내가 소개한 회원 수 */
  referredCount: number;
  /** 지금 새로 활성화(결제)할 수 있는가 — 앞 회차 보증금을 정리해야 다음 회차를 연다 */
  canActivate: boolean;
  /** 보증금 (잠겨 있는 20만P) */
  depositPoints: number;
  /** 이번 회차에 쓴 금액 / 다 써야 하는 금액 */
  cycleSpent: number;
  cycleTarget: number;
  /** 보증금을 어떻게 할지 고를 수 있는 상태 */
  canSettleDeposit: boolean;
  /** 돈으로 돌려받기를 고를 수 있는가 (결제로 활성화한 회차만) */
  canRefundDeposit: boolean;
  categories: Array<{ id: string; name: string; icon: string; cap: number | null; spent: number; remaining: number | null }>;
  settings: Settings;
  /** 결제 수단 (이번 회차) */
  payMethod: "card" | "transfer" | "";
  /** 캐시백을 신청할 수 있게 되는 시각 (결제한 날 + 7영업일). 회차가 없으면 0 */
  cashbackAt: number;
  /** 지금 캐시백을 신청할 수 있는가 (100만P 를 다 썼고 7영업일이 지남) */
  canCashback: boolean;
  /** 지금 돌려받을 수 있는 안 쓴 금액 (돌려받으면 추가 20만P 는 사라진다) */
  unusedRefundable: number;
  /** 상담 대기 — 결제·구매가 멈춘 상태 */
  hold: boolean;
  /** 지금 돈으로 바꿀 수 있는 소개 감사 포인트 (낸 돈 안에서) */
  adCashable: number;
  /** 돈으로 받을 수 있는 남은 한도 = 낸 돈 − 이미 돈으로 받은 금액 */
  cashLimit: number;
  /** 지금 돈으로 받기가 열려 있는가 */
  adCashOpen: boolean;
  /** 탈퇴한 계정인가, 그렇다면 다시 가입할 수 있게 되는 시각 (탈퇴한 날 + 90일). 아니면 0 */
  left: boolean;
  rejoinAt: number;
  /** 입금 확인을 기다리는 결제 신청 (없으면 null) */
  payRequest: { id: string; method: "card" | "transfer"; createdAt: number } | null;
  /** 광고 코드로 가입해 받은 포인트 가운데 아직 못 쓰는 금액 (광고가 노출 · 판매 목표를 채우면 풀린다) */
  adPending: number;
  adName: string;
}

/** 캐시백을 신청할 수 있게 되는 시각 */
function cashbackAtOf(u: Doc | null): number {
  return addBusinessDays(num(u?.cycleStartedAt), CASHBACK_WAIT_BUSINESS_DAYS);
}

/** 이번 회차에 결제하고 아직 안 쓴 금액 (잔액을 넘지 않는다). 회차가 열려 있을 때만. */
function unusedOf(u: Doc | null): number {
  if (num(u?.depositPoints) <= 0) return 0;
  return Math.max(0, Math.min(ACCOUNT_UNIT - num(u?.cycleSpent), num(u?.totalPoints)));
}

function toMe(actor: Actor, u: Doc | null, settings: Settings): MeView {
  const depositTotal = num(u?.depositTotal);
  const isFounding = u?.isFounding === true;
  const spent = spentMap(u);
  const lv = levelFor(depositTotal);
  const nextLevel = LEVELS.find((l) => l.level === lv.level + 1);
  const hasReferral = !!str(u?.referredBy) || !!str(u?.adId);
  const isPartner = u?.isPartner === true;
  const activations = num(u?.activations);
  const depositPoints = num(u?.depositPoints);
  const cycleSpent = num(u?.cycleSpent);
  const achievementPoints = num(u?.achievementPoints);
  const needsReferral = settings.requirePartnerReferral && !hasReferral && !isPartner && !actor.isAdmin;
  return {
    status: activations > 0 ? "active" : "pending",
    pendingPoints: activations > 0 ? 0 : Math.max(0, ACCOUNT_UNIT - achievementPoints),
    activations,
    achievementPoints,
    achievementTarget: ACHIEVEMENT_TARGET,
    referredCount: 0,
    canActivate: depositPoints === 0 && !needsReferral,
    depositPoints,
    cycleSpent,
    cycleTarget: ACCOUNT_UNIT,
    canSettleDeposit: depositPoints > 0 && cycleSpent >= ACCOUNT_UNIT,
    canRefundDeposit: canRefundDeposit(str(u?.depositSource) as "payment" | ""),
    payMethod: (depositPoints > 0 ? (str(u?.payMethod) === "transfer" ? "transfer" : "card") : "") as MeView["payMethod"],
    cashbackAt: depositPoints > 0 ? cashbackAtOf(u) : 0,
    canCashback: depositPoints > 0 && cycleSpent >= ACCOUNT_UNIT && nowMs() >= cashbackAtOf(u),
    unusedRefundable: unusedOf(u),
    hold: u?.hold === true,
    adCashable: adCashableOf(u),
    cashLimit: Math.max(0, depositTotal - num(u?.cashedOut)),
    adCashOpen: adCashOpen(settings),
    left: u?.left === true,
    rejoinAt: u?.left === true && u?.rejoinCleared !== true ? rejoinAt(num(u?.leftAt)) : 0,
    payRequest: null,
    adPending: num(u?.adPending),
    adName: str(u?.adName),
    uid: actor.uid,
    name: str(u?.name) || actor.name,
    balance: num(u?.totalPoints),
    depositTotal,
    level: lv.level,
    levelName: lv.name,
    capLabel: lv.capLabel,
    nextLevelAt: nextLevel ? nextLevel.minDeposit : null,
    isFounding,
    isPartner,
    partnerCode: str(u?.partnerCode),
    isSupplier: u?.isSupplier === true,
    supplierName: str(u?.supplierName),
    isAdmin: actor.isAdmin,
    hasReferral,
    hasPartnerCode: !!str(u?.referredBy),
    hasAdCode: !!str(u?.adId),
    canAdCode: !str(u?.adId) && (!u || nowMs() <= num(u.createdAt) + AD_CODE_DAYS * 86_400_000),
    needsReferral,
    categories: CATEGORIES.map((c) => ({
      id: c.id,
      name: c.name,
      icon: c.icon,
      cap: isFounding || depositTotal <= 0 ? null : categoryCap(depositTotal, achievementPoints),
      spent: spent[c.id],
      remaining: categoryRemaining({ depositTotal, isFounding, categorySpent: spent, adPoints: achievementPoints }, c.id),
    })),
    settings: publicSettings(settings),
  };
}

export async function me(store: Store, actor: Actor): Promise<MeView> {
  const [referred, waiting] = await Promise.all([
    store.list("users", [["referredBy", actor.uid]]),
    store.list("payRequests", [["userId", actor.uid], ["status", "waiting"]]),
  ]);
  const newCode = makeCode(store.newId());
  const claimTxId = store.newId();
  const req = waiting[0];
  return store.run(async (tx) => {
    const u = await tx.get("users", actor.uid);
    const s = readSettings(await tx.get("settings", "system"));
    // 광고 가입 포인트: 광고가 목표를 채웠으면 여기서 풀고, 목표를 못 채우고 끝났으면 지운다
    const adPending = num(u?.adPending);
    const ad = adPending > 0 && str(u?.adId) ? await tx.get("ads", str(u?.adId)) : null;
    // 사용자 = 소개자: 가입하면 누구나 내 추천 코드를 가진다 (광고포인트를 쌓으려면 코드가 있어야 한다)
    const code = str(u?.partnerCode) || newCode;
    let cur: Doc = u ? { ...u, partnerCode: code } : { id: actor.uid, partnerCode: code };
    if (!u) {
      tx.set("users", actor.uid, { name: actor.name, email: actor.email, role: "consumer", totalPoints: 0, depositTotal: 0, partnerCode: code, createdAt: nowMs() });
    } else if (ad && (ad.activated === true || (ad.status === "ended" && ad.releaseOnEnd === true))) {
      const gain = adGain(u, adPending);
      tx.set("users", actor.uid, { ...gain, adPending: 0, partnerCode: code });
      tx.set("ads", ad.id, { pending: Math.max(0, num(ad.pending) - adPending), paid: num(ad.paid) + adPending });
      tx.set("transactions", claimTxId, {
        consumerId: actor.uid, type: "ad_reward", amount: adPending, totalAccumulation: adPending, totalDelta: adPending,
        storeName: `${str(ad.title)} 광고 가입 포인트`, adId: ad.id, createdAt: nowMs(),
      });
      cur = { ...cur, ...gain, adPending: 0 };
    } else if (ad && ad.status === "ended") {
      tx.set("users", actor.uid, { adPending: 0, partnerCode: code });
      cur = { ...cur, adPending: 0 };
    } else if (!str(u.partnerCode)) {
      tx.set("users", actor.uid, { partnerCode: code });
    }
    return {
      ...toMe(actor, cur, s), referredCount: referred.length,
      payRequest: req ? { id: req.id, method: (req.method === "transfer" ? "transfer" : "card") as "card" | "transfer", createdAt: num(req.createdAt) } : null,
    };
  });
}

/** 추천 코드 등록. 소개자의 코드 한 번, 광고 코드 한 번 — 둘 다 넣을 수 있다 (6차 조정). 등록하면 「초기 가입자」가 되어 종목 한도 없이 쓴다. */
export async function registerReferral(store: Store, actor: Actor, codeInput: unknown): Promise<{ partnerName: string }> {
  const code = str(codeInput).trim().toUpperCase();
  if (!/^[A-Z0-9]{4,12}$/.test(code)) fail("INVALID_INPUT", "추천 코드 형식이 올바르지 않습니다.");
  const partners = await store.list("users", [["partnerCode", code]]);
  // 소개자가 될 수 있는 사람: 추천 코드를 가진 회원 누구나 (사용자 = 소개자)
  const partner = partners[0];
  if (!partner) {
    const ads = await store.list("ads", [["code", code]]);
    if (ads[0]) return registerAdCode(store, actor, ads[0].id);
    return fail("NOT_FOUND", "이 추천 코드를 가진 소개자가 없습니다.");
  }
  if (partner.id === actor.uid) fail("INVALID_INPUT", "본인 코드는 등록할 수 없습니다.");
  if (str(partner.referredBy) === actor.uid) fail("INVALID_INPUT", "내가 소개한 회원의 코드는 등록할 수 없습니다.");
  return store.run(async (tx) => {
    const u = await tx.get("users", actor.uid);
    if (str(u?.referredBy)) fail("CONFLICT", "이미 추천 코드를 등록했습니다. 광고 코드는 따로 한 번 넣을 수 있습니다.");
    tx.set("users", actor.uid, {
      ...(u ? {} : { name: actor.name, email: actor.email, role: "consumer", totalPoints: 0, depositTotal: 0, createdAt: nowMs() }),
      referredBy: partner.id,
      referredByName: str(partner.name),
      isFounding: true,
    });
    return { partnerName: str(partner.name) };
  });
}

/** 광고 코드 등록 — 계약 업체 광고의 코드로 가입. 가입 포인트는 광고비 한도 안에서 주고, 광고가 목표를 채울 때까지 잠긴다. */
async function registerAdCode(store: Store, actor: Actor, adId: string): Promise<{ partnerName: string }> {
  return store.run(async (tx) => {
    const u = await tx.get("users", actor.uid);
    const s = readSettings(await tx.get("settings", "system"));
    const ad = await tx.get("ads", adId);
    if (!ad || ad.status !== "active") fail("NOT_FOUND", "끝난 광고의 코드입니다.");
    if (str(u?.adId)) fail("CONFLICT", "이미 광고 코드를 등록했습니다. 소개자의 추천 코드는 따로 한 번 넣을 수 있습니다.");
    if (u && nowMs() > num(u.createdAt) + AD_CODE_DAYS * 86_400_000) fail("INVALID_INPUT", `광고 코드는 가입한 날부터 ${AD_CODE_DAYS}일 안에만 넣을 수 있습니다.`);
    if (str(ad?.supplierUid) === actor.uid) fail("INVALID_INPUT", "내 업체의 광고 코드는 등록할 수 없습니다.");
    const grant = s.adSignupTrack ? Math.max(0, Math.min(num(ad?.signupAmount), adRemaining(ad))) : 0;
    tx.set("users", actor.uid, {
      ...(u ? {} : { name: actor.name, email: actor.email, role: "consumer", totalPoints: 0, depositTotal: 0, createdAt: nowMs() }),
      adId, adName: str(ad?.title), adPending: grant, isFounding: true,
    });
    if (grant > 0) tx.set("ads", adId, { pending: num(ad?.pending) + grant, signups: num(ad?.signups) + 1 });
    return { partnerName: `${str(ad?.supplierName)} 광고` };
  });
}

/** 광고비 가운데 아직 아무에게도 약속하지 않은 회원 몫 */
function adRemaining(ad: Doc | null): number {
  return Math.max(0, num(ad?.pool) - num(ad?.paid) - num(ad?.pending));
}

export interface ActivateResult {
  method: "payment";
  /** 쓸 수 있게 된 포인트 (100만) */
  points: number;
  /** 보증금으로 잠긴 포인트 (20만) */
  deposit: number;
  newBalance: number;
  referralFee: number;
  /** green = 소개자가 바로 쓸 수 있음, red = 수익 25% 를 넘을 때까지 대기 */
  referralFeeStatus: "green" | "red" | "";
}

/**
 * 활성화 (버전 3). 계정 단위 100만:
 *  100만원 결제 → 잔액 + 100만P, 보증금 + 20만P. 추천 가입 회원이면 소개자에게 광고포인트 5만P.
 *  결제 없이 100만P 를 한꺼번에 여는 길은 없다 — 광고포인트는 생기는 만큼 소개자 잔액에 하나씩 쌓인다.
 * 앞 회차 보증금이 남아 있으면(아직 정리 전) 새로 활성화할 수 없다.
 */
export async function activate(store: Store, actor: Actor, methodInput: unknown, payInput?: unknown, payerInput?: unknown): Promise<ActivateResult> {
  const payerName = str(payerInput).replace(CTRL, " ").trim().slice(0, 30);
  const payMethod = payInput === "transfer" ? "transfer" : "card";
  if (methodInput !== "payment" && methodInput !== undefined) return fail("INVALID_INPUT", "활성화는 100만원 결제로만 할 수 있습니다.");
  const method = "payment" as const;
  const depositTxId = store.newId();
  const feeTxId = store.newId();
  const newCode = makeCode(store.newId());
  return store.run(async (tx) => {
    const u = await tx.get("users", actor.uid);
    const s = readSettings(await tx.get("settings", "system"));
    const referredBy = str(u?.referredBy);
    const partner = referredBy ? await tx.get("users", referredBy) : null;
    // 소개 감사 포인트를 광고비에서 주는 것은 이 회원이 그 광고의 코드로 가입했을 때만 (6차 조정)
    const adDoc = str(u?.adId) ? await tx.get("ads", str(u?.adId)) : null;
    if (s.requirePartnerReferral && !referredBy && !str(u?.adId) && u?.isPartner !== true && !actor.isAdmin) {
      fail("REFERRAL_REQUIRED", "지금은 비즈니스 파트너의 추천 코드를 등록한 회원만 활성화할 수 있습니다.");
    }
    if (u?.left === true && u?.rejoinCleared !== true && nowMs() < rejoinAt(num(u?.leftAt))) {
      fail("REJOIN_WAIT", `탈퇴한 뒤 ${REJOIN_WAIT_DAYS}일 동안은 다시 가입할 수 없습니다. ${ymd(rejoinAt(num(u?.leftAt)))}부터 상담 뒤에 진행할 수 있습니다.`);
    }
    if (u?.hold === true) fail("HOLD", HOLD_MESSAGE);
    if (num(u?.depositPoints) > 0) {
      fail("DEPOSIT_PENDING", "앞에서 받은 추가 20만P를 먼저 정리해 주세요. 100만P를 다 쓰면 캐시백으로 받을지 포인트로 쓸지 고를 수 있습니다.");
    }
    const now = nowMs();
    const newBalance = num(u?.totalPoints) + ACCOUNT_UNIT;
    tx.set("users", actor.uid, {
      ...(u ? {} : { name: actor.name, email: actor.email, role: "consumer", createdAt: now }),
      totalPoints: newBalance,
      depositPoints: DEPOSIT_POINTS,
      depositSource: method,
      payMethod,
      cycleStartedAt: now,
      cycleSpent: 0,
      activations: num(u?.activations) + 1, left: false, rejoinCleared: false,
      ...(str(u?.partnerCode) ? {} : { partnerCode: newCode }),
      // 레벨·종목 한도 기준이 되는 누적 활성화 금액
      depositTotal: num(u?.depositTotal) + ACCOUNT_UNIT,
    });
    tx.set("transactions", depositTxId, {
      consumerId: actor.uid,
      type: "activation",
      method,
      payMethod,
      ...(payerName ? { payerName } : {}),
      // amount = 들어온 현금
      amount: ACCOUNT_UNIT,
      points: ACCOUNT_UNIT,
      bonus: DEPOSIT_POINTS,
      totalAccumulation: ACCOUNT_UNIT,
      totalDelta: ACCOUNT_UNIT,
      depositDelta: DEPOSIT_POINTS,
      createdAt: now,
    });
    let fee = 0;
    let feeStatus: "green" | "red" | "" = "";
    if (partner && u?.isFounding === true) {
      fee = referralFee(ACCOUNT_UNIT);
      // 결제하지 않은 소개자는 소개 감사 포인트를 최대 100만P 까지만 받는다 (2차 조정). 결제한 소개자는 제한이 없다.
      if (num(partner.depositTotal) <= 0) {
        fee = Math.max(0, Math.min(fee, ACHIEVEMENT_TARGET - num(partner.achievementPoints) - num(partner.pendingFeePoints)));
      }
    }
    if (partner && fee > 0) {
      // 소개자의 첫 유치는 바로 쓸 수 있다(초록불). 그다음부터는 이 회원의 구매에서 난 수익이
      // 결제액의 25% 를 넘어야 풀린다(빨간불 → 초록불). 풀리는 계산은 resolveOrder 에서 한다.
      const first = num(partner.feeCount) === 0;
      feeStatus = first ? "green" : "red";
      tx.set("users", partner.id, {
        feeCount: num(partner.feeCount) + 1,
        // 초록불이 된 광고포인트는 쓸 수 있는 잔액이 되고, 그만큼 업적(누적)으로 센다
        ...(first
          ? adGain(partner, fee)
          : { pendingFeePoints: num(partner.pendingFeePoints) + fee }),
      });
      // 광고비에 남은 회원 몫이 이 포인트보다 크면 광고비에서 준다 (빨간불이어도 그만큼을 미리 잡아 둔다)
      const fromAd = adDoc && adDoc.status === "active" && adRemaining(adDoc) >= fee ? adDoc : null;
      if (fromAd) tx.set("ads", fromAd.id, { paid: num(fromAd.paid) + fee, feePaid: num(fromAd.feePaid) + fee });
      tx.set("fees", feeTxId, {
        ...(fromAd ? { adId: fromAd.id } : {}),
        partnerUid: partner.id,
        fromUid: actor.uid,
        fromName: str(u?.name) || actor.name,
        amount: fee,
        status: feeStatus,
        marginNeeded: first ? 0 : Math.round((ACCOUNT_UNIT * REFERRAL_RELEASE_PERCENT) / 100),
        marginSoFar: 0,
        createdAt: now,
      });
      tx.set("transactions", feeTxId, {
        consumerId: partner.id,
        type: first ? "referral_fee" : "referral_fee_pending",
        amount: fee,
        totalAccumulation: first ? fee : 0,
        totalDelta: first ? fee : 0,
        fromUid: actor.uid,
        fromName: str(u?.name) || actor.name,
        createdAt: now,
      });
    }
    return { method, points: ACCOUNT_UNIT, deposit: DEPOSIT_POINTS, newBalance, referralFee: fee, referralFeeStatus: feeStatus };
  });
}

/** 돈을 보내는 길: 카드로 결제했으면 카드 부분 취소, 아니면 계좌. */
function readPayout(payoutInput: unknown, accountInput: unknown, paidBy: string): { payout: "card" | "account"; account: string } {
  const payout = payoutInput === "card" ? "card" : "account";
  const account = str(accountInput).replace(/[\u0000-\u001F\u007F]/g, "").trim().slice(0, 80);
  if (payout === "card" && paidBy !== "card") fail("INVALID_INPUT", "카드로 결제한 회차만 카드로 돌려받을 수 있습니다.");
  if (payout === "account" && account.length < 8) fail("INVALID_INPUT", "받을 은행 · 계좌번호 · 예금주를 적어 주세요.");
  return { payout, account: payout === "card" ? "" : account };
}

const CTRL = new RegExp("[" + String.fromCharCode(0) + "-" + String.fromCharCode(31) + String.fromCharCode(127) + "]", "g");
const ymd = (t: number) => new Date(t).toLocaleDateString("ko-KR", { year: "numeric", month: "long", day: "numeric" });

/**
 * 추가 20만P 정리. 이번 회차 100만P 를 다 쓴 뒤에만 고를 수 있다.
 *  - use:    추가 20만P 를 잔액으로 옮긴다.
 *  - refund: 캐시백 20만원으로 받는다. 결제한 날부터 7영업일이 지나야 한다. 카드 결제면 카드 부분 취소 또는 계좌, 아니면 계좌.
 *            지급 계정은 「데이터비용」. 캐시백을 잇달아 고르면 다음 결제·구매에 상담 대기가 걸린다.
 */
export async function settleDeposit(
  store: Store,
  actor: Actor,
  choiceInput: unknown,
  accountInput: unknown,
  payoutInput?: unknown,
): Promise<{ choice: "use" | "refund"; amount: number; newBalance: number; hold: boolean }> {
  const choice = choiceInput === "use" || choiceInput === "refund" ? choiceInput : null;
  if (!choice) return fail("INVALID_INPUT", "캐시백으로 받기와 포인트로 쓰기 중에서 골라 주세요.");
  const txId = store.newId();
  const refundId = store.newId();
  return store.run(async (tx) => {
    const u = await tx.get("users", actor.uid);
    const deposit = num(u?.depositPoints);
    if (deposit <= 0) fail("NOT_FOUND", "정리할 추가 포인트가 없습니다.");
    if (num(u?.cycleSpent) < ACCOUNT_UNIT) {
      fail("NOT_READY", `${(ACCOUNT_UNIT - num(u?.cycleSpent)).toLocaleString()}P를 더 쓰면 추가 20만P를 받을 수 있습니다.`);
    }
    const now = nowMs();
    const balance = num(u?.totalPoints);
    if (choice === "use") {
      tx.set("users", actor.uid, { totalPoints: balance + deposit, depositPoints: 0, cashbackStreak: 0 });
      tx.set("transactions", txId, {
        consumerId: actor.uid, type: "deposit_use", amount: deposit, totalAccumulation: deposit,
        totalDelta: deposit, depositDelta: -deposit, createdAt: now,
      });
      return { choice, amount: deposit, newBalance: balance + deposit, hold: false };
    }
    if (!canRefundDeposit(str(u?.depositSource) as "payment" | "")) fail("REFUND_NOT_ALLOWED", "이 추가 포인트는 포인트로만 쓸 수 있습니다.");
    const openAt = cashbackAtOf(u);
    if (now < openAt) fail("TOO_EARLY", `캐시백은 결제한 날부터 ${CASHBACK_WAIT_BUSINESS_DAYS}영업일이 지난 ${ymd(openAt)}부터 신청할 수 있습니다.`);
    const paidBy = str(u?.payMethod) === "transfer" ? "transfer" : "card";
    const { payout, account } = readPayout(payoutInput, accountInput, paidBy);
    const streak = num(u?.cashbackStreak) + 1;
    const hold = streak >= CASHBACK_STREAK_HOLD;
    tx.set("users", actor.uid, {
      depositPoints: 0, cashbackStreak: streak, cashedOut: num(u?.cashedOut) + deposit,
      ...(hold ? { hold: true, holdReason: `캐시백을 ${streak}번 잇달아 받음`, holdAt: now } : {}),
    });
    tx.set("refunds", refundId, {
      userId: actor.uid, userName: str(u?.name) || actor.name, email: str(u?.email) || actor.email,
      kind: "cashback", expense: "data", payout, amount: deposit, pay: deposit, account, status: "requested", createdAt: now,
    });
    tx.set("transactions", txId, {
      consumerId: actor.uid, type: "deposit_refund", amount: deposit, totalAccumulation: 0,
      totalDelta: 0, depositDelta: -deposit, refundId, createdAt: now,
    });
    return { choice, amount: deposit, newBalance: balance, hold };
  });
}

/**
 * 결제하고 안 쓴 금액 돌려받기. 10만P 를 썼으면 90만원, 90만P 를 썼으면 10만원.
 * 돌려받으면 추가 20만P 는 사라진다 — 화면에서 한 번 더 묻고(confirm) 온 요청만 받는다.
 */
export async function refundUnused(
  store: Store,
  actor: Actor,
  confirmInput: unknown,
  accountInput: unknown,
  payoutInput?: unknown,
): Promise<{ amount: number; forfeited: number; newBalance: number }> {
  if (confirmInput !== true) return fail("CONFIRM_REQUIRED", "돌려받으면 추가 20만P가 사라집니다. 확인한 뒤 다시 신청해 주세요.");
  const txId = store.newId();
  const refundId = store.newId();
  return store.run(async (tx) => {
    const u = await tx.get("users", actor.uid);
    const amount = unusedOf(u);
    if (amount <= 0) fail("NOT_FOUND", "돌려받을 수 있는 안 쓴 금액이 없습니다.");
    const paidBy = str(u?.payMethod) === "transfer" ? "transfer" : "card";
    const { payout, account } = readPayout(payoutInput, accountInput, paidBy);
    const forfeited = num(u?.depositPoints);
    const now = nowMs();
    const newBalance = num(u?.totalPoints) - amount;
    tx.set("users", actor.uid, {
      totalPoints: newBalance,
      depositPoints: 0,
      // 돌려준 만큼은 낸 돈에서 뺀다 (레벨·종목 한도 기준)
      depositTotal: Math.max(0, num(u?.depositTotal) - amount),
    });
    tx.set("refunds", refundId, {
      userId: actor.uid, userName: str(u?.name) || actor.name, email: str(u?.email) || actor.email,
      kind: "unused", expense: "", payout, amount, pay: amount, account, status: "requested", createdAt: now,
    });
    tx.set("transactions", txId, {
      consumerId: actor.uid, type: "unused_refund", amount, bonus: forfeited, totalAccumulation: -amount,
      totalDelta: -amount, depositDelta: -forfeited, refundId, createdAt: now,
    });
    return { amount, forfeited, newBalance };
  });
}

/**
 * 회원 탈퇴. 결제하고 안 쓴 금액은 돌려주고(안 쓴 금액 환불과 같은 셈), 추가 20만P 와 남은 포인트는 사라진다.
 * 화면에서 한 번 더 묻고(confirm) 온 요청만 받는다. 기록은 남기고 계정에 탈퇴 표시만 한다.
 */
export async function leave(
  store: Store,
  actor: Actor,
  confirmInput: unknown,
  accountInput: unknown,
  payoutInput: unknown,
  reasonInput: unknown,
): Promise<{ refund: number; forfeitedBonus: number; forfeitedPoints: number }> {
  if (confirmInput !== true) return fail("CONFIRM_REQUIRED", "탈퇴하면 남은 포인트가 사라집니다. 확인한 뒤 다시 신청해 주세요.");
  const reason = str(reasonInput).replace(/[\u0000-\u001F\u007F]/g, "").trim().slice(0, 100);
  const txId = store.newId();
  const leaveTxId = store.newId();
  const refundId = store.newId();
  return store.run(async (tx) => {
    const u = await tx.get("users", actor.uid);
    if (!u) fail("NOT_FOUND", "회원 정보를 찾지 못했습니다.");
    if (u?.left === true) fail("NOT_FOUND", "이미 탈퇴한 계정입니다.");
    const refund = unusedOf(u);
    const forfeitedBonus = num(u?.depositPoints);
    const forfeitedPoints = Math.max(0, num(u?.totalPoints) - refund);
    const now = nowMs();
    if (refund > 0) {
      const paidBy = str(u?.payMethod) === "transfer" ? "transfer" : "card";
      const { payout, account } = readPayout(payoutInput, accountInput, paidBy);
      tx.set("refunds", refundId, {
        userId: actor.uid, userName: str(u?.name) || actor.name, email: str(u?.email) || actor.email,
        kind: "unused", expense: "", payout, amount: refund, pay: refund, account, status: "requested", leave: true, createdAt: now,
      });
      tx.set("transactions", txId, {
        consumerId: actor.uid, type: "unused_refund", amount: refund, bonus: forfeitedBonus, totalAccumulation: -refund,
        totalDelta: -refund, depositDelta: -forfeitedBonus, refundId, createdAt: now,
      });
    }
    tx.set("users", actor.uid, {
      totalPoints: 0, depositPoints: 0, depositTotal: Math.max(0, num(u?.depositTotal) - refund),
      left: true, leftAt: now, leaveReason: reason, rejoinCleared: false,
      // 다시 결제하려 하면 상담 뒤에 진행한다 (4차 조정)
      hold: true, holdReason: "탈퇴한 회원 — 다시 가입하려면 상담", holdAt: now,
    });
    tx.set("transactions", leaveTxId, {
      consumerId: actor.uid, type: "leave", amount: forfeitedPoints, bonus: refund > 0 ? 0 : forfeitedBonus, totalAccumulation: -forfeitedPoints,
      totalDelta: -forfeitedPoints, depositDelta: refund > 0 ? 0 : -forfeitedBonus, createdAt: now + 1,
    });
    return { refund, forfeitedBonus, forfeitedPoints };
  });
}

/** 결제 문의 — 결제 모듈을 붙이기 전까지 결제창에서 남기는 문의. 관리자 「결제」 메뉴에 쌓인다. */
export async function askPayment(store: Store, actor: Actor, methodInput: unknown, contactInput: unknown, messageInput: unknown): Promise<{ id: string }> {
  const clean = (v: unknown, n: number) => str(v).replace(CTRL, " ").trim().slice(0, n);
  const contact = clean(contactInput, 60);
  const message = clean(messageInput, 300);
  if (contact.length < 5) return fail("INVALID_INPUT", "연락받을 전화번호나 이메일을 적어 주세요.");
  const id = store.newId();
  return store.run(async (tx) => {
    const u = await tx.get("users", actor.uid);
    tx.set("inquiries", id, {
      userId: actor.uid, userName: str(u?.name) || actor.name, email: str(u?.email) || actor.email,
      method: methodInput === "transfer" ? "transfer" : "card", contact, message, status: "open", createdAt: nowMs(),
    });
    return { id };
  });
}

export async function markInquiryDone(store: Store, actor: Actor, idInput: unknown): Promise<{ id: string }> {
  requireAdminActor(actor);
  const id = str(idInput);
  return store.run(async (tx) => {
    const d = await tx.get("inquiries", id);
    if (!d) fail("NOT_FOUND", "문의를 찾지 못했습니다.");
    tx.set("inquiries", id, { status: "answered", answeredAt: nowMs() });
    return { id };
  });
}

/**
 * 소개 감사 포인트를 돈으로 받기. 관리자가 켜 두었을 때만, 그리고 내가 낸 돈 안에서만.
 *  invoice: 세금계산서 발행 (부가세 포함 금액 = 포인트) · withheld: 부가세와 원천징수 3.3% 를 뺀 금액. 지급 계정은 「마케팅비용」.
 */
export async function requestAdCash(
  store: Store,
  actor: Actor,
  amountInput: unknown,
  modeInput: unknown,
  accountInput: unknown,
): Promise<{ amount: number; pay: number; newBalance: number }> {
  const mode = modeInput === "invoice" || modeInput === "withheld" ? modeInput : null;
  if (!mode) return fail("INVALID_INPUT", "세금계산서로 받기와 원천징수 뒤 받기 중에서 골라 주세요.");
  if (!isInt(amountInput) || amountInput <= 0) return fail("INVALID_INPUT", "받을 포인트를 확인해 주세요.");
  const amount = amountInput as number;
  const account = str(accountInput).replace(/[\u0000-\u001F\u007F]/g, "").trim().slice(0, 80);
  if (account.length < 8) fail("INVALID_INPUT", "받을 은행 · 계좌번호 · 예금주를 적어 주세요.");
  const txId = store.newId();
  const refundId = store.newId();
  return store.run(async (tx) => {
    const u = await tx.get("users", actor.uid);
    const s = readSettings(await tx.get("settings", "system"));
    const now = nowMs();
    if (!adCashOpen(s, now)) fail("AD_CASH_CLOSED", "지금은 소개 감사 포인트를 상품 구매에만 쓸 수 있습니다.");
    const able = adCashableOf(u);
    if (amount > able) fail("INSUFFICIENT_BALANCE", `돈으로 바꿀 수 있는 소개 감사 포인트는 ${able.toLocaleString()}P입니다. 돈으로 바꾸는 것은 낸 돈 안에서만 됩니다.`);
    const b = adCashBreakdown(amount, mode);
    const newBalance = num(u?.totalPoints) - amount;
    tx.set("users", actor.uid, { totalPoints: newBalance, adCashed: num(u?.adCashed) + amount, cashedOut: num(u?.cashedOut) + amount });
    tx.set("refunds", refundId, {
      userId: actor.uid, userName: str(u?.name) || actor.name, email: str(u?.email) || actor.email,
      kind: "ad_cash", expense: "marketing", payout: "account", mode, amount, supply: b.supply, vat: b.vat, withholding: b.withholding, pay: b.pay,
      account, status: "requested", createdAt: now,
    });
    tx.set("transactions", txId, {
      consumerId: actor.uid, type: "ad_cash", amount, totalAccumulation: -amount, totalDelta: -amount, refundId, createdAt: now,
    });
    return { amount, pay: b.pay, newBalance };
  });
}

// ───────────────────────── 상품·주문 ─────────────────────────

export interface ProductView {
  id: string;
  supplierUid: string;
  supplierName: string;
  categoryId: string;
  name: string;
  desc: string;
  price: number;
  stock: number;
  active: boolean;
  /** 업체·관리자에게만 내려간다 */
  supplyPrice?: number | null;
  proposedSupplyPrice?: number | null;
}

function toProduct(d: Doc, withSupply: boolean): ProductView {
  const p: ProductView = {
    id: d.id,
    supplierUid: str(d.supplierUid),
    supplierName: str(d.supplierName),
    categoryId: str(d.categoryId),
    name: str(d.name),
    desc: str(d.desc),
    price: num(d.price),
    stock: num(d.stock),
    active: d.active !== false,
  };
  if (withSupply) {
    p.supplyPrice = typeof d.supplyPrice === "number" ? d.supplyPrice : null;
    p.proposedSupplyPrice = typeof d.proposedSupplyPrice === "number" ? d.proposedSupplyPrice : null;
  }
  return p;
}

/** 고객에게 보이는 상품: 판매 중 + 관리자가 공급가를 정한 것. 공급가는 내려 주지 않는다. */
export async function listProducts(store: Store): Promise<ProductView[]> {
  const all = await store.list("products");
  return all
    .filter((d) => d.active !== false && typeof d.supplyPrice === "number")
    .map((d) => toProduct(d, false))
    .sort((a, b) => a.name.localeCompare(b.name, "ko"));
}

export interface OrderView {
  id: string;
  buyerUid: string;
  buyerName: string;
  supplierUid: string;
  supplierName: string;
  productId: string;
  productName: string;
  categoryId: string;
  qty: number;
  total: number;
  status: "ordered" | "completed" | "stockout";
  compensation: number;
  createdAt: number;
  supplyTotal?: number;
}

function toOrder(d: Doc, withSupply: boolean): OrderView {
  const o: OrderView = {
    id: d.id,
    buyerUid: str(d.buyerUid),
    buyerName: str(d.buyerName),
    supplierUid: str(d.supplierUid),
    supplierName: str(d.supplierName),
    productId: str(d.productId),
    productName: str(d.productName),
    categoryId: str(d.categoryId),
    qty: num(d.qty),
    total: num(d.total),
    status: (str(d.status) || "ordered") as OrderView["status"],
    compensation: num(d.compensation),
    createdAt: num(d.createdAt),
  };
  if (withSupply) o.supplyTotal = num(d.supplyTotal);
  return o;
}

const newestFirst = (a: { createdAt: number }, b: { createdAt: number }) => b.createdAt - a.createdAt;

/** 구매: 잔액 − 상품값, 종목 사용액 + 상품값, 재고 − 수량. 추가 적립 없음. */
export async function buy(
  store: Store,
  actor: Actor,
  productIdInput: unknown,
  qtyInput: unknown,
  sharerInput?: unknown,
): Promise<{ orderId: string; total: number; newBalance: number }> {
  // 상품 공유 링크로 들어와 샀으면 링크를 만든 회원을 주문에 적어 둔다 (본인 링크는 세지 않는다)
  const sharerCode = str(sharerInput).trim().toUpperCase();
  const sharer = /^[A-Z0-9]{4,12}$/.test(sharerCode) ? (await store.list("users", [["partnerCode", sharerCode]]))[0] : undefined;
  const sharerUid = sharer && sharer.id !== actor.uid ? sharer.id : "";
  const productId = str(productIdInput);
  if (!productId) fail("INVALID_INPUT", "상품을 골라 주세요.");
  if (!isInt(qtyInput) || qtyInput < 1 || qtyInput > 999) fail("INVALID_INPUT", "수량은 1개부터 999개까지입니다.");
  const qty = qtyInput as number;
  const orderId = store.newId();
  const txId = store.newId();
  const done = await store.run(async (tx) => {
    const u = await tx.get("users", actor.uid);
    const p = await tx.get("products", productId);
    if (u?.hold === true) fail("HOLD", HOLD_MESSAGE);
    if (!p || p.active === false || typeof p.supplyPrice !== "number") return fail("NOT_FOUND", "지금은 살 수 없는 상품입니다.");
    if (num(p.stock) < qty) fail("OUT_OF_STOCK", `재고가 ${num(p.stock)}개 남았습니다.`);
    const total = num(p.price) * qty;
    const balance = num(u?.totalPoints);
    if (balance < total) fail("INSUFFICIENT_BALANCE", `잔액이 ${(total - balance).toLocaleString()}P 모자랍니다.`);
    const spent = spentMap(u);
    const categoryId = str(p.categoryId);
    const remaining = categoryRemaining(
      { depositTotal: num(u?.depositTotal), isFounding: u?.isFounding === true, categorySpent: spent, adPoints: num(u?.achievementPoints) },
      categoryId,
    );
    if (remaining !== null && total > remaining) {
      fail("CATEGORY_LIMIT", `이 종목에서 더 쓸 수 있는 금액은 ${remaining.toLocaleString()}P 입니다.`);
    }
    const newBalance = balance - total;
    tx.set("users", actor.uid, {
      totalPoints: newBalance,
      categorySpent: { ...spent, [categoryId]: spent[categoryId] + total },
      cycleSpent: num(u?.cycleSpent) + total,
    });
    tx.set("products", productId, { stock: num(p.stock) - qty });
    tx.set("orders", orderId, {
      buyerUid: actor.uid,
      buyerName: str(u?.name) || actor.name,
      supplierUid: str(p.supplierUid),
      supplierName: str(p.supplierName),
      ...(sharerUid && sharerUid !== str(p.supplierUid) ? { sharerUid } : {}),
      productId,
      productName: str(p.name),
      categoryId,
      qty,
      total,
      supplyTotal: num(p.supplyPrice) * qty,
      status: "ordered",
      compensation: 0,
      createdAt: nowMs(),
    });
    tx.set("transactions", txId, {
      consumerId: actor.uid,
      type: "purchase",
      amount: total,
      totalAccumulation: -total,
      totalDelta: -total,
      category: categoryId,
      categoryName: CATEGORIES.find((c) => c.id === categoryId)?.name ?? categoryId,
      storeName: `${str(p.name)} × ${qty}`,
      orderId,
      createdAt: nowMs(),
    });
    return { orderId, total, newBalance, supplierUid: str(p.supplierUid) };
  });
  // 그 업체가 건 광고가 있으면 「주문」 단계로 적는다. 적지 못해도 주문은 그대로 둔다.
  try {
    const ad = (await store.list("ads", [["supplierUid", done.supplierUid], ["status", "active"]])).sort((a, b) => num(a.createdAt) - num(b.createdAt))[0];
    if (ad) await logAdEvent(store, ad.id, "order", actor.uid, productId);
  } catch {
    // 기록만 빠진다
  }
  return { orderId: done.orderId, total: done.total, newBalance: done.newBalance };
}

export async function myOrders(store: Store, actor: Actor): Promise<OrderView[]> {
  const list = await store.list("orders", [["buyerUid", actor.uid]]);
  return list.map((d) => toOrder(d, false)).sort(newestFirst);
}

export interface TxView {
  id: string;
  type: string;
  amount: number;
  /** 내 잔액이 바뀐 양 (+/−). 업체 적립금 기록은 supplierDelta */
  delta: number;
  supplierDelta: number;
  /** 보증금 변화 (+잠김 / −풀림) */
  depositDelta: number;
  method: string;
  points: number;
  bonus: number;
  label: string;
  createdAt: number;
}

/** 내 포인트 기록 (최신순). 이전 모델의 기록도 같이 보여 준다. */
export async function myTransactions(store: Store, actor: Actor): Promise<TxView[]> {
  const list = await store.list("transactions", [["consumerId", actor.uid]]);
  return list
    .map((t) => {
      const type = str(t.type) || "spend";
      const legacy =
        type === "spend" ? num(t.totalAccumulation) - (t.source === "card_codef" ? 0 : num(t.amount))
        : type === "withdrawal_request" ? -num(t.amount)
        : type === "reward_lock" ? -num(t.amount)
        : type === "reward_out" ? 0
        : num(t.totalAccumulation) || num(t.amount);
      return {
        id: t.id,
        type,
        amount: num(t.amount),
        delta: typeof t.totalDelta === "number" ? t.totalDelta : legacy,
        supplierDelta: num(t.supplierDelta),
        depositDelta: num(t.depositDelta),
        method: str(t.method),
        points: num(t.points),
        bonus: num(t.bonus),
        label: str(t.storeName) || str(t.fromName) || str(t.categoryName),
        createdAt: num(t.createdAt),
      };
    })
    .sort((a, b) => b.createdAt - a.createdAt);
}

export interface FeeView {
  id: string;
  fromName: string;
  amount: number;
  /** green = 쓸 수 있음, red = 대기 */
  status: "green" | "red";
  marginSoFar: number;
  marginNeeded: number;
  createdAt: number;
}

/** 소개자(파트너)가 받은 추천 수수료 목록 — 초록불/빨간불 */
export async function myFees(store: Store, actor: Actor): Promise<FeeView[]> {
  const list = await store.list("fees", [["partnerUid", actor.uid]]);
  return list
    .map((f) => ({
      id: f.id, fromName: str(f.fromName), amount: num(f.amount), status: (f.status === "red" ? "red" : "green") as FeeView["status"],
      marginSoFar: num(f.marginSoFar), marginNeeded: num(f.marginNeeded), createdAt: num(f.createdAt),
    }))
    .sort((a, b) => b.createdAt - a.createdAt);
}

export interface EcosystemView {
  light: "red" | "yellow" | "green";
  /** 실제 판매 마진 % (제공 완료된 주문 기준). 판매가 없으면 null */
  marginPercent: number | null;
  yellowAt: number;
  greenAt: number;
  members: number;
  activeMembers: number;
  paidActivations: number;
  /** 초록불이 되어 소개자가 쓸 수 있게 된 광고포인트 합계 */
  adPointsGreen: number;
  salesCompleted: number;
  margin: number;
  completedOrders: number;
  feesGreen: number;
  feesRed: number;
}

/** 생태계 모니터 — 회원 누구나 본다. 합계만 내보내고 개인 정보·공급가는 내보내지 않는다. */
export async function ecosystem(store: Store): Promise<EcosystemView> {
  const [users, orders, txs, fees] = await Promise.all([
    store.list("users"), store.list("orders", [["status", "completed"]]), store.list("transactions", [["type", "activation"]]), store.list("fees"),
  ]);
  const salesCompleted = orders.reduce((s, o) => s + num(o.total), 0);
  const margin = orders.reduce((s, o) => s + num(o.total) - num(o.supplyTotal), 0);
  const marginPercent = salesCompleted > 0 ? Math.round((margin / salesCompleted) * 1000) / 10 : null;
  return {
    light: ecoLight(marginPercent),
    marginPercent,
    yellowAt: ECO_YELLOW_MARGIN,
    greenAt: ECO_GREEN_MARGIN,
    members: users.length,
    activeMembers: users.filter((u) => num(u.activations) > 0).length,
    paidActivations: txs.length,
    adPointsGreen: fees.filter((f) => f.status !== "red").reduce((sum, f) => sum + num(f.amount), 0),
    salesCompleted,
    margin,
    completedOrders: orders.length,
    feesGreen: fees.filter((f) => f.status !== "red").length,
    feesRed: fees.filter((f) => f.status === "red").length,
  };
}

// ───────────────────────── 업체 ─────────────────────────

async function actorDoc(store: Store, actor: Actor): Promise<Doc | null> {
  return store.run((tx) => tx.get("users", actor.uid));
}

export interface SupplierHome {
  isSupplier: boolean;
  supplierName: string;
  supplierPoints: number;
  products: ProductView[];
  orders: OrderView[];
  /** 관리자가 볼 때: 고를 수 있는 업체 목록 */
  suppliers: Array<{ uid: string; name: string; points: number }>;
  stockoutPenaltyEnabled: boolean;
  /** 이 업체가 건 광고 (관리자는 전체) */
  ads: AdView[];
}

/** 업체 페이지 데이터. 업체는 자기 것만, 관리자는 전체를 본다. */
export async function supplierHome(store: Store, actor: Actor): Promise<SupplierHome> {
  const u = await actorDoc(store, actor);
  const isSupplier = u?.isSupplier === true;
  if (!isSupplier && !actor.isAdmin) fail("FORBIDDEN", "공급업체로 등록된 계정만 볼 수 있습니다.");
  const mine: Array<[string, unknown]> | undefined = isSupplier ? [["supplierUid", actor.uid]] : undefined;
  const [products, orders, suppliers, settings] = await Promise.all([
    store.list("products", mine),
    store.list("orders", mine),
    store.list("users", [["isSupplier", true]]),
    store.run((tx) => tx.get("settings", "system")),
  ]);
  return {
    isSupplier,
    supplierName: str(u?.supplierName),
    supplierPoints: isSupplier ? num(u?.supplierPoints) : suppliers.reduce((s, d) => s + num(d.supplierPoints), 0),
    products: products.map((d) => toProduct(d, true)).sort((a, b) => a.name.localeCompare(b.name, "ko")),
    orders: orders.map((d) => toOrder(d, true)).sort(newestFirst),
    suppliers: suppliers.map((d) => ({ uid: d.id, name: str(d.supplierName) || str(d.name), points: num(d.supplierPoints) })),
    stockoutPenaltyEnabled: readSettings(settings).stockoutPenaltyEnabled,
    ads: (await store.list("ads", isSupplier ? [["supplierUid", actor.uid]] : undefined)).map(toAd).sort(newestFirst),
  };
}

export interface ProductInput {
  id?: unknown;
  supplierUid?: unknown;
  name?: unknown;
  desc?: unknown;
  categoryId?: unknown;
  price?: unknown;
  stock?: unknown;
  active?: unknown;
  proposedSupplyPrice?: unknown;
}

/** 상품 올리기·고치기. 공급가는 여기서 못 바꾼다(희망 공급가만 적는다). */
export async function saveProduct(store: Store, actor: Actor, input: ProductInput): Promise<{ id: string }> {
  const u = await actorDoc(store, actor);
  const isSupplier = u?.isSupplier === true;
  if (!isSupplier && !actor.isAdmin) fail("FORBIDDEN", "공급업체로 등록된 계정만 상품을 올릴 수 있습니다.");
  const name = str(input.name).trim().slice(0, 60);
  const desc = str(input.desc).trim().slice(0, 300);
  if (!name) fail("INVALID_INPUT", "상품 이름을 적어 주세요.");
  if (!isCategoryId(input.categoryId)) fail("INVALID_INPUT", "종목을 골라 주세요.");
  if (!isInt(input.price) || input.price < 100 || input.price > 1_000_000_000) fail("INVALID_INPUT", "판매가는 100P 이상이어야 합니다.");
  if (!isInt(input.stock) || input.stock < 0 || input.stock > 1_000_000) fail("INVALID_INPUT", "재고 수량을 0 이상으로 적어 주세요.");
  const proposed = input.proposedSupplyPrice;
  if (proposed !== undefined && proposed !== null && (!isInt(proposed) || proposed < 0 || proposed > (input.price as number))) {
    fail("INVALID_INPUT", "희망 공급가는 0 이상, 판매가 이하로 적어 주세요.");
  }
  const id = str(input.id) || store.newId();
  const ownerUid = isSupplier ? actor.uid : str(input.supplierUid);
  return store.run(async (tx) => {
    const existing = str(input.id) ? await tx.get("products", id) : null;
    const owner = existing ? null : await tx.get("users", ownerUid || "-");
    if (str(input.id) && !existing) fail("NOT_FOUND", "상품을 찾을 수 없습니다.");
    if (existing && isSupplier && existing.supplierUid !== actor.uid) fail("FORBIDDEN", "다른 업체의 상품입니다.");
    if (!existing && (!owner || owner.isSupplier !== true)) fail("INVALID_INPUT", "상품을 올릴 업체를 골라 주세요.");
    tx.set("products", id, {
      ...(existing
        ? {}
        : { supplierUid: ownerUid, supplierName: str(owner?.supplierName) || str(owner?.name), supplyPrice: null, createdAt: nowMs() }),
      name,
      desc,
      categoryId: input.categoryId,
      price: input.price,
      stock: input.stock,
      active: input.active !== false,
      proposedSupplyPrice: typeof proposed === "number" ? proposed : null,
    });
    return { id };
  });
}

/** 주문 처리. 「제공 완료」면 업체 적립금 + 공급가, 「재고 없음」이면 고객 환급(+설정이 켜져 있으면 보상). */
export async function resolveOrder(
  store: Store,
  actor: Actor,
  orderIdInput: unknown,
  resultInput: unknown,
): Promise<{ status: "completed" | "stockout"; refund: number; compensation: number }> {
  const orderId = str(orderIdInput);
  const result = resultInput === "completed" || resultInput === "stockout" ? resultInput : null;
  if (!orderId || !result) return fail("INVALID_INPUT", "주문과 처리 결과를 확인해 주세요.");
  const ids = [store.newId(), store.newId(), store.newId()];
  // 이 주문을 한 회원 때문에 대기 중인(빨간불) 추천 수수료 — 트랜잭션 밖에서 목록만 찾고, 안에서 다시 읽는다
  const peek = await store.run((tx) => tx.get("orders", orderId));
  const redFees = peek && result === "completed"
    ? (await store.list("fees", [["fromUid", str(peek.buyerUid)], ["status", "red"]])).sort((a, b) => num(a.createdAt) - num(b.createdAt))
    : [];
  const releaseIds = redFees.map(() => store.newId());
  const res = await resolveOrderTx(store, actor, orderId, result, ids, redFees, releaseIds);
  if (res.status === "completed") await adAfterSale(store, orderId);
  return res;
}

async function resolveOrderTx(
  store: Store, actor: Actor, orderId: string, result: "completed" | "stockout", ids: string[], redFees: Doc[], releaseIds: string[],
): Promise<{ status: "completed" | "stockout"; refund: number; compensation: number }> {
  return store.run(async (tx) => {
    const o = await tx.get("orders", orderId);
    if (!o) return fail("NOT_FOUND", "주문을 찾을 수 없습니다.");
    if (!actor.isAdmin && o.supplierUid !== actor.uid) fail("FORBIDDEN", "다른 업체의 주문입니다.");
    if (o.status !== "ordered") fail("CONFLICT", "이미 처리한 주문입니다.");
    const supplierUid = str(o.supplierUid);
    const buyerUid = str(o.buyerUid);
    const supplier = await tx.get("users", supplierUid);
    const buyer = buyerUid === supplierUid ? supplier : await tx.get("users", buyerUid);
    const settings = readSettings(await tx.get("settings", "system"));
    const total = num(o.total);
    const now = nowMs();
    const feeDocs: Doc[] = [];
    for (const f of redFees) {
      const d = await tx.get("fees", f.id);
      if (d && d.status === "red") feeDocs.push(d);
    }
    const partnerDocs: Record<string, Doc | null> = {};
    for (const f of feeDocs) {
      const pid = str(f.partnerUid);
      if (!(pid in partnerDocs)) partnerDocs[pid] = pid === supplierUid ? supplier : pid === buyerUid ? buyer : await tx.get("users", pid);
    }

    if (result === "completed") {
      const supplyTotal = num(o.supplyTotal);
      // 이 주문에서 회사에 남은 금액(판매가 − 공급가)을 대기 수수료에 차례로 쌓는다
      let margin = Math.max(0, total - supplyTotal);
      const partnerGain: Record<string, number> = {};
      feeDocs.forEach((f, i) => {
        if (margin <= 0) return;
        const need = num(f.marginNeeded) - num(f.marginSoFar);
        const used = Math.min(need, margin);
        margin -= used;
        const reached = used >= need;
        tx.set("fees", f.id, { marginSoFar: num(f.marginSoFar) + used, ...(reached ? { status: "green", releasedAt: now } : {}) });
        if (reached) {
          const pid = str(f.partnerUid);
          partnerGain[pid] = (partnerGain[pid] || 0) + num(f.amount);
          tx.set("transactions", releaseIds[i], {
            consumerId: pid, type: "referral_fee", amount: num(f.amount), totalAccumulation: num(f.amount), totalDelta: num(f.amount),
            fromUid: buyerUid, fromName: str(f.fromName), storeName: "남은 금액 25% 달성 · 초록불", createdAt: now,
          });
        }
      });
      const supplierGain = partnerGain[supplierUid] || 0;
      for (const [pid, gain] of Object.entries(partnerGain)) {
        if (pid === supplierUid) continue;
        const pd = partnerDocs[pid];
        tx.set("users", pid, {
          ...adGain(pd, gain),
          pendingFeePoints: Math.max(0, num(pd?.pendingFeePoints) - gain),
        });
      }
      tx.set("users", supplierUid, {
        supplierPoints: num(supplier?.supplierPoints) + supplyTotal,
        ...(supplierGain ? {
          ...adGain(supplier, supplierGain),
          pendingFeePoints: Math.max(0, num(supplier?.pendingFeePoints) - supplierGain),
        } : {}),
      });
      tx.set("orders", orderId, { status: "completed", resolvedAt: now });
      tx.set("transactions", ids[0], {
        consumerId: supplierUid, type: "supplier_sale", amount: supplyTotal, totalAccumulation: 0, totalDelta: 0,
        supplierDelta: supplyTotal, storeName: `${str(o.productName)} × ${num(o.qty)}`, orderId, createdAt: now,
      });
      return { status: "completed" as const, refund: 0, compensation: 0 };
    }

    // 재고 없음: 고객에게 상품값을 돌려주고, 설정이 켜져 있으면 업체 적립금에서 보상을 뺀다
    const comp = settings.stockoutPenaltyEnabled ? stockoutCompensation(total) : 0;
    const spent = spentMap(buyer);
    const categoryId = str(o.categoryId);
    const sameUser = buyerUid === supplierUid;
    tx.set("users", buyerUid, {
      totalPoints: num(buyer?.totalPoints) + total + comp,
      categorySpent: { ...spent, [categoryId]: Math.max(0, (spent[categoryId] || 0) - total) },
      cycleSpent: Math.max(0, num(buyer?.cycleSpent) - total),
      ...(sameUser && comp ? { supplierPoints: num(supplier?.supplierPoints) - comp } : {}),
    });
    if (!sameUser && comp) tx.set("users", supplierUid, { supplierPoints: num(supplier?.supplierPoints) - comp });
    tx.set("products", str(o.productId), { stock: 0 });
    tx.set("orders", orderId, { status: "stockout", compensation: comp, resolvedAt: now });
    tx.set("transactions", ids[0], {
      consumerId: buyerUid, type: "purchase_refund", amount: total, totalAccumulation: total, totalDelta: total,
      storeName: `${str(o.productName)} 재고 없음 환급`, orderId, createdAt: now,
    });
    if (comp) {
      tx.set("transactions", ids[1], {
        consumerId: buyerUid, type: "stockout_comp", amount: comp, totalAccumulation: comp, totalDelta: comp,
        storeName: `${str(o.supplierName)} 재고 없음 보상`, orderId, createdAt: now,
      });
      tx.set("transactions", ids[2], {
        consumerId: supplierUid, type: "supplier_penalty", amount: comp, totalAccumulation: 0, totalDelta: 0,
        supplierDelta: -comp, storeName: `${str(o.productName)} 재고 없음 차감`, orderId, createdAt: now,
      });
    }
    return { status: "stockout" as const, refund: total, compensation: comp };
  });
}

// ───────────────────────── 관리자 ─────────────────────────

function requireAdminActor(actor: Actor) {
  if (!actor.isAdmin) fail("FORBIDDEN", "관리자만 할 수 있습니다.");
}

export interface OpexSummary {
  /** 들어온 현금(충전액 합계) */
  cashIn: number;
  /** 충전으로 발행한 포인트 */
  pointsIssued: number;
  /** 영업비 ①: 20% 추가 포인트 */
  bonus: number;
  /** 영업비 ②: 추천 수수료 5% */
  referralFees: number;
  /** 영업비 합계 */
  opex: number;
  /** 제공 완료된 주문의 판매가 합계 / 공급가 합계 / 차액 */
  salesCompleted: number;
  supplyCompleted: number;
  margin: number;
  /** 처리 대기 주문 금액 */
  salesPending: number;
  /** 재고 없음 보상 (업체 적립금에서 고객으로 간 금액, 회사 비용 아님) */
  stockoutComp: number;
  /** 아직 쓰지 않고 회원에게 남아 있는 포인트 */
  pointsOutstanding: number;
  /** 업체에 줘야 할 적립금 합계 */
  supplierPayable: number;
  /** 버전 3 — 결제로 활성화한 횟수 */
  paidActivations: number;
  /** 회원에게 잠겨 있는 보증금 */
  depositHeld: number;
  /** 보증금을 포인트로 쓰기로 한 합계 / 돈으로 돌려 달라고 한 합계 / 그중 송금 완료 */
  depositUsed: number;
  depositRefundRequested: number;
  depositRefundPaid: number;
  /** 아직 빨간불인 추천 수수료 (소개자가 못 쓰는 금액) */
  referralFeesPending: number;
  /** 안 쓴 금액 환불 신청 합계 / 그때 사라진 추가 포인트 */
  unusedRefundRequested: number;
  bonusForfeited: number;
  /** 소개 감사 포인트를 돈으로 달라고 한 포인트 합계 / 실제 보낼 돈 합계 */
  adCashPoints: number;
  adCashPay: number;
  /** 초록불 소개 감사 포인트 가운데 광고비에서 준 금액 (회사 부담이 아님) */
  referralFeesFromAds: number;
  /** 계약 업체 광고: 받은 광고비 합계(돌려준 것 제외) / 그 가운데 회원에게 준(약속한) 금액 */
  adBudget: number;
  adPaid: number;
  /** 돈이 나가는 계정별 합계 (임시 배정): 데이터비용 = 캐시백, 마케팅비용 = 초록불 소개 감사 포인트 */
  expenseData: number;
  expenseMarketing: number;
}

export interface RefundView {
  id: string;
  userName: string;
  email: string;
  amount: number;
  account: string;
  status: "requested" | "paid";
  createdAt: number;
  /** cashback = 추가 20만 캐시백, unused = 안 쓴 금액 환불, ad_cash = 소개 감사 포인트 현금 */
  kind: "cashback" | "unused" | "ad_cash";
  /** card = 카드 부분 취소, account = 계좌 */
  payout: "card" | "account";
  /** 지급 계정 */
  expense: "data" | "marketing" | "";
  /** 실제 보낼 돈 */
  pay: number;
  mode: "invoice" | "withheld" | "";
}

export interface AdminHome {
  settings: Settings;
  partners: Array<{ uid: string; name: string; email: string; code: string; referred: number; feeTotal: number }>;
  suppliers: Array<{ uid: string; name: string; email: string; points: number; products: number }>;
  products: ProductView[];
  orders: OrderView[];
  refunds: RefundView[];
  /** 상담 대기 중인 회원 */
  holds: Array<{ uid: string; name: string; email: string; reason: string; at: number }>;
  summary: OpexSummary;
  /** 100만원 결제 한 건씩 */
  payments: PaymentView[];
  /** 결제창에서 남긴 문의 */
  inquiries: InquiryView[];
  /** 소개 감사 포인트 한 건씩 */
  fees: AdminFeeView[];
  members: MemberView[];
  ledger: LedgerView;
  /** 입금 확인을 기다리는 결제 신청 */
  payRequests: Array<{ id: string; userName: string; email: string; method: "card" | "transfer"; contact: string; createdAt: number }>;
  ads: AdView[];
  /** 업체에 보낸 정산 기록 */
  settlements: Array<{ id: string; supplierUid: string; supplierName: string; amount: number; note: string; createdAt: number }>;
}

export interface PaymentView {
  id: string; uid: string; name: string; email: string; payMethod: "card" | "transfer"; amount: number; createdAt: number;
  /** 관리자가 입금을 확인하며 적은 입금자 이름 */
  payerName: string;
  /** 그 회차의 지금 상태: using 쓰는 중 · use 추가 포인트를 포인트로 씀 · cashback 캐시백 · unused 안 쓴 금액 환불 */
  state: "using" | "use" | "cashback" | "unused";
}
export interface InquiryView { id: string; userName: string; email: string; method: "card" | "transfer"; contact: string; message: string; status: "open" | "answered"; createdAt: number }
export interface AdminFeeView {
  id: string; partnerName: string; partnerEmail: string; fromName: string; amount: number; status: "green" | "red";
  marginSoFar: number; marginNeeded: number; createdAt: number;
}
export interface MemberView {
  uid: string; name: string; email: string; paid: number; cashedOut: number; cashLimit: number; balance: number; locked: number;
  adPoints: number; adPending: number; referred: number; hold: boolean; left: boolean; rejoinAt: number; createdAt: number;
}
/** 총량 검산 — 회원 포인트(쓸 수 있는 + 잠긴)와 업체 적립금이 거래 기록의 합과 같은지 */
export interface LedgerRow { key: string; count: number; member: number; supplier: number }
export interface LedgerView { rows: LedgerRow[]; memberLeft: number; supplierLeft: number; memberRight: number; supplierRight: number; balanced: boolean }


export async function adminHome(store: Store, actor: Actor): Promise<AdminHome> {
  requireAdminActor(actor);
  const [users, products, orders, txs, refunds, settings, feeDocs, inquiryDocs, payReqDocs, adDocs, settleDocs] = await Promise.all([
    store.list("users"),
    store.list("products"),
    store.list("orders"),
    store.list("transactions"),
    store.list("refunds"),
    store.run((tx) => tx.get("settings", "system")),
    store.list("fees"),
    store.list("inquiries"),
    store.list("payRequests", [["status", "waiting"]]),
    store.list("ads"),
    store.list("settlements"),
  ]);
  const userById: Record<string, Doc> = {};
  for (const u of users) userById[u.id] = u;
  // 결제 목록: 회원마다 거래를 시간순으로 보며, 결제 뒤에 온 정리(포인트로 쓰기 · 캐시백 · 환불)를 그 회차의 상태로 적는다
  const payments: PaymentView[] = [];
  const openPay: Record<string, PaymentView> = {};
  // 총량 검산: 거래 종류별로 회원 쪽(쓸 수 있는 + 잠긴)과 업체 쪽 증감을 모은다. 옛 방식 거래는 legacy 한 줄.
  const ledgerRows: Record<string, LedgerRow> = {};
  for (const t of [...txs].sort((a, b) => num(a.createdAt) - num(b.createdAt))) {
    const type = str(t.type) || "spend";
    const isNew = typeof t.totalDelta === "number" || typeof t.supplierDelta === "number" || typeof t.depositDelta === "number";
    const key = isNew ? type : "legacy";
    const row = (ledgerRows[key] ||= { key, count: 0, member: 0, supplier: 0 });
    row.count += 1;
    if (isNew) {
      row.member += num(t.totalDelta) + num(t.depositDelta);
      row.supplier += num(t.supplierDelta);
    } else {
      row.member +=
        type === "spend" ? num(t.totalAccumulation) - (t.source === "card_codef" ? 0 : num(t.amount))
        : type === "withdrawal_request" || type === "reward_lock" ? -num(t.amount)
        : type === "reward_out" ? 0
        : num(t.totalAccumulation) || num(t.amount);
    }
    const uid = str(t.consumerId);
    if (type === "activation") {
      const u = userById[uid];
      const pv: PaymentView = {
        id: t.id, uid, name: str(u?.name), email: str(u?.email), payMethod: t.payMethod === "transfer" ? "transfer" : "card",
        amount: num(t.amount), createdAt: num(t.createdAt), payerName: str(t.payerName), state: "using",
      };
      payments.push(pv);
      openPay[uid] = pv;
    } else if (openPay[uid] && (type === "deposit_use" || type === "deposit_refund" || type === "unused_refund")) {
      openPay[uid].state = type === "deposit_use" ? "use" : type === "deposit_refund" ? "cashback" : "unused";
      delete openPay[uid];
    }
  }
  const s: OpexSummary = {
    cashIn: 0, pointsIssued: 0, bonus: 0, referralFees: 0, opex: 0, salesCompleted: 0, supplyCompleted: 0,
    margin: 0, salesPending: 0, stockoutComp: 0, pointsOutstanding: 0, supplierPayable: 0,
    paidActivations: 0, depositHeld: 0,
    depositUsed: 0, depositRefundRequested: 0, depositRefundPaid: 0, referralFeesPending: 0,
    unusedRefundRequested: 0, bonusForfeited: 0, adCashPoints: 0, adCashPay: 0, expenseData: 0, expenseMarketing: 0,
    referralFeesFromAds: 0, adBudget: 0, adPaid: 0,
  };
  for (const f of feeDocs) if (f.status !== "red" && str(f.adId)) s.referralFeesFromAds += num(f.amount);
  for (const a of adDocs) { s.adBudget += num(a.budget) - num(a.refunded); s.adPaid += num(a.paid) + num(a.pending); }
  const feeByPartner: Record<string, number> = {};
  for (const t of txs) {
    if (t.type === "activation") {
      s.paidActivations += 1;
      s.cashIn += num(t.amount);
      s.bonus += num(t.bonus);
      s.pointsIssued += num(t.points) + num(t.bonus);
    } else if (t.type === "deposit_use") {
      s.depositUsed += num(t.amount);
    } else if (t.type === "referral_fee") {
      s.referralFees += num(t.amount);
      feeByPartner[str(t.consumerId)] = (feeByPartner[str(t.consumerId)] || 0) + num(t.amount);
    } else if (t.type === "stockout_comp") {
      s.stockoutComp += num(t.amount);
    } else if (t.type === "unused_refund" || t.type === "leave") {
      s.bonusForfeited += num(t.bonus);
    }
  }
  for (const o of orders) {
    if (o.status === "completed") {
      s.salesCompleted += num(o.total);
      s.supplyCompleted += num(o.supplyTotal);
    } else if (o.status === "ordered") {
      s.salesPending += num(o.total);
    }
  }
  s.bonus -= s.bonusForfeited;
  s.opex = s.bonus + s.referralFees - s.referralFeesFromAds;
  for (const r of refunds) {
    if (r.kind === "unused") s.unusedRefundRequested += num(r.amount);
    else if (r.kind === "ad_cash") { s.adCashPoints += num(r.amount); s.adCashPay += num(r.pay); }
    else {
      s.depositRefundRequested += num(r.amount);
      if (r.status === "paid") s.depositRefundPaid += num(r.amount);
    }
  }
  s.expenseData = s.depositRefundRequested;
  s.expenseMarketing = s.referralFees - s.referralFeesFromAds;
  s.margin = s.salesCompleted - s.supplyCompleted;
  const referredCount: Record<string, number> = {};
  const productCount: Record<string, number> = {};
  for (const u of users) {
    s.pointsOutstanding += num(u.totalPoints);
    s.supplierPayable += num(u.supplierPoints);
    s.depositHeld += num(u.depositPoints);
    s.referralFeesPending += num(u.pendingFeePoints);
    if (str(u.referredBy)) referredCount[str(u.referredBy)] = (referredCount[str(u.referredBy)] || 0) + 1;
  }
  for (const p of products) productCount[str(p.supplierUid)] = (productCount[str(p.supplierUid)] || 0) + 1;
  return {
    settings: readSettings(settings),
    partners: users
      .filter((u) => u.isPartner === true)
      .map((u) => ({ uid: u.id, name: str(u.name), email: str(u.email), code: str(u.partnerCode), referred: referredCount[u.id] || 0, feeTotal: feeByPartner[u.id] || 0 })),
    suppliers: users
      .filter((u) => u.isSupplier === true)
      .map((u) => ({ uid: u.id, name: str(u.supplierName) || str(u.name), email: str(u.email), points: num(u.supplierPoints), products: productCount[u.id] || 0 })),
    products: products.map((d) => toProduct(d, true)).sort((a, b) => a.name.localeCompare(b.name, "ko")),
    orders: orders.map((d) => toOrder(d, true)).sort(newestFirst),
    refunds: refunds
      .map((r) => ({
        id: r.id, userName: str(r.userName), email: str(r.email), amount: num(r.amount), account: str(r.account),
        status: (r.status === "paid" ? "paid" : "requested") as RefundView["status"], createdAt: num(r.createdAt),
        kind: (r.kind === "unused" || r.kind === "ad_cash" ? r.kind : "cashback") as RefundView["kind"],
        payout: (r.payout === "card" ? "card" : "account") as RefundView["payout"],
        expense: (r.expense === "data" || r.expense === "marketing" ? r.expense : r.kind ? "" : "data") as RefundView["expense"],
        pay: typeof r.pay === "number" ? r.pay : num(r.amount),
        mode: (r.mode === "invoice" || r.mode === "withheld" ? r.mode : "") as RefundView["mode"],
      }))
      .sort((a, b) => b.createdAt - a.createdAt),
    holds: users
      .filter((u) => u.hold === true)
      .map((u) => ({ uid: u.id, name: str(u.name), email: str(u.email), reason: str(u.holdReason), at: num(u.holdAt) })),
    summary: s,
    payments: payments.sort(newestFirst),
    inquiries: inquiryDocs
      .map((d) => ({
        id: d.id, userName: str(d.userName), email: str(d.email), method: (d.method === "transfer" ? "transfer" : "card") as InquiryView["method"],
        contact: str(d.contact), message: str(d.message), status: (d.status === "answered" ? "answered" : "open") as InquiryView["status"], createdAt: num(d.createdAt),
      }))
      .sort(newestFirst),
    fees: feeDocs
      .map((f) => ({
        id: f.id, partnerName: str(userById[str(f.partnerUid)]?.name), partnerEmail: str(userById[str(f.partnerUid)]?.email), fromName: str(f.fromName),
        amount: num(f.amount), status: (f.status === "red" ? "red" : "green") as AdminFeeView["status"],
        marginSoFar: num(f.marginSoFar), marginNeeded: num(f.marginNeeded), createdAt: num(f.createdAt),
      }))
      .sort(newestFirst),
    members: users
      .map((u) => ({
        uid: u.id, name: str(u.name), email: str(u.email), paid: num(u.depositTotal), cashedOut: num(u.cashedOut),
        cashLimit: Math.max(0, num(u.depositTotal) - num(u.cashedOut)), balance: num(u.totalPoints), locked: num(u.depositPoints),
        adPoints: num(u.achievementPoints), adPending: num(u.pendingFeePoints), referred: referredCount[u.id] || 0,
        hold: u.hold === true, left: u.left === true, rejoinAt: u.left === true ? rejoinAt(num(u.leftAt)) : 0, createdAt: num(u.createdAt),
      }))
      .sort(newestFirst),
    payRequests: payReqDocs
      .map((d) => ({ id: d.id, userName: str(d.userName), email: str(d.email), method: (d.method === "transfer" ? "transfer" : "card") as "card" | "transfer", contact: str(d.contact), createdAt: num(d.createdAt) }))
      .sort(newestFirst),
    ads: adDocs.map(toAd).sort(newestFirst),
    settlements: settleDocs
      .map((d) => ({ id: d.id, supplierUid: str(d.supplierUid), supplierName: str(d.supplierName), amount: num(d.amount), note: str(d.note), createdAt: num(d.createdAt) }))
      .sort(newestFirst),
    ledger: (() => {
      const rows = Object.values(ledgerRows);
      const legacyFunds = users.reduce((a, u) => a + num(u.betaTestFunds), 0);
      if (legacyFunds) (rows.find((r) => r.key === "legacy") || rows[rows.push({ key: "legacy", count: 0, member: 0, supplier: 0 }) - 1]).member += legacyFunds;
      const memberLeft = s.pointsOutstanding + s.depositHeld;
      const memberRight = rows.reduce((a, r) => a + r.member, 0);
      const supplierRight = rows.reduce((a, r) => a + r.supplier, 0);
      return { rows, memberLeft, supplierLeft: s.supplierPayable, memberRight, supplierRight, balanced: memberLeft === memberRight && s.supplierPayable === supplierRight };
    })(),
  };
}

export async function setSetting(store: Store, actor: Actor, key: unknown, value: unknown): Promise<Settings> {
  requireAdminActor(actor);
  if (key !== "requirePartnerReferral" && key !== "stockoutPenaltyEnabled") return fail("INVALID_INPUT", "알 수 없는 설정입니다.");
  if (typeof value !== "boolean") return fail("INVALID_INPUT", "켜기 또는 끄기를 골라 주세요.");
  return store.run(async (tx) => {
    const cur = await tx.get("settings", "system");
    tx.set("settings", "system", { [key]: value });
    return { ...readSettings(cur), [key]: value };
  });
}

/**
 * 소개 감사 포인트 「돈으로 받기」 스위치.
 *  켜기: 바로 열린다. 끄기: 예고한 날(offAt)부터 닫힌다 — 그날까지 소개자 화면에 안내가 뜬다.
 */
export async function setAdCash(store: Store, actor: Actor, on: unknown, offAtInput: unknown): Promise<Settings> {
  requireAdminActor(actor);
  if (typeof on !== "boolean") return fail("INVALID_INPUT", "켜기 또는 끄기를 골라 주세요.");
  const offAt = typeof offAtInput === "number" && Number.isFinite(offAtInput) ? offAtInput : 0;
  if (!on && offAt <= nowMs()) fail("INVALID_INPUT", "끄는 날짜를 내일 이후로 정해 주세요. 그날까지 소개자 화면에 미리 안내합니다.");
  return store.run(async (tx) => {
    const cur = readSettings(await tx.get("settings", "system"));
    if (!on && !adCashOpen(cur)) fail("CONFLICT", "이미 꺼져 있습니다.");
    const next = on ? { adCashEnabled: true, adCashOffAt: null } : { adCashEnabled: true, adCashOffAt: offAt };
    tx.set("settings", "system", next);
    return { ...cur, ...next };
  });
}

/** 상담 대기 걸기·풀기 (상담원). 걸면 그 회원의 결제·구매가 멈추고 안내가 뜬다. */
export async function setHold(store: Store, actor: Actor, emailInput: unknown, on: unknown, reasonInput: unknown): Promise<{ uid: string; hold: boolean }> {
  requireAdminActor(actor);
  const target = await findUserByEmail(store, emailInput);
  const reason = str(reasonInput).trim().slice(0, 80) || "상담원이 직접 표시";
  return store.run(async (tx) => {
    const cur = await tx.get("users", target.id);
    // 탈퇴한 회원을 상담원이 풀면 90일이 지나지 않았어도 다시 가입할 수 있다 (5차 조정)
    tx.set("users", target.id, on === false
      ? { hold: false, holdReason: "", cashbackStreak: 0, ...(cur?.left === true ? { rejoinCleared: true } : {}) }
      : { hold: true, holdReason: reason, holdAt: nowMs() });
    return { uid: target.id, hold: on !== false };
  });
}

async function findUserByEmail(store: Store, emailInput: unknown): Promise<Doc> {
  const email = str(emailInput).trim().toLowerCase();
  if (!/^[^@\s]+@[^@\s]+$/.test(email)) fail("INVALID_INPUT", "이메일을 확인해 주세요.");
  const found = (await store.list("users", [["email", email]]))[0];
  if (!found) return fail("NOT_FOUND", "이 이메일로 가입한 회원이 없습니다. 먼저 가입한 뒤 지정해 주세요.");
  return found;
}

/** 비즈니스 파트너 지정·해제. 지정하면 추천 코드가 생긴다. */
export async function setPartner(store: Store, actor: Actor, emailInput: unknown, on: unknown): Promise<{ code: string }> {
  requireAdminActor(actor);
  const target = await findUserByEmail(store, emailInput);
  const code = str(target.partnerCode) || makeCode(store.newId());
  return store.run(async (tx) => {
    await tx.get("users", target.id);
    tx.set("users", target.id, { isPartner: on !== false, partnerCode: code });
    return { code };
  });
}

/** 공급업체 지정·해제 */
export async function setSupplier(store: Store, actor: Actor, emailInput: unknown, nameInput: unknown, on: unknown): Promise<{ uid: string }> {
  requireAdminActor(actor);
  const target = await findUserByEmail(store, emailInput);
  const supplierName = str(nameInput).trim().slice(0, 40) || str(target.supplierName) || str(target.name);
  return store.run(async (tx) => {
    const cur = await tx.get("users", target.id);
    tx.set("users", target.id, { isSupplier: on !== false, supplierName, supplierPoints: num(cur?.supplierPoints) });
    return { uid: target.id };
  });
}

/** 보증금 환급 「송금 완료」 표시 (관리자). 실제 송금은 앱 밖에서 한다. */
export async function markRefundPaid(store: Store, actor: Actor, refundIdInput: unknown): Promise<{ id: string }> {
  requireAdminActor(actor);
  const id = str(refundIdInput);
  return store.run(async (tx) => {
    const r = await tx.get("refunds", id);
    if (!r) return fail("NOT_FOUND", "지급 신청을 찾을 수 없습니다.");
    if (r.status === "paid") fail("CONFLICT", "이미 송금 완료로 표시했습니다.");
    tx.set("refunds", id, { status: "paid", paidAt: nowMs(), paidBy: actor.uid });
    return { id };
  });
}

/** 공급가 확정 (관리자만). 정해야 고객에게 상품이 보인다. */
export async function setSupplyPrice(store: Store, actor: Actor, productIdInput: unknown, priceInput: unknown): Promise<{ id: string; supplyPrice: number }> {
  requireAdminActor(actor);
  const id = str(productIdInput);
  return store.run(async (tx) => {
    const p = await tx.get("products", id);
    if (!p) return fail("NOT_FOUND", "상품을 찾을 수 없습니다.");
    if (!isInt(priceInput) || priceInput < 0 || priceInput > num(p.price)) fail("INVALID_INPUT", "공급가는 0 이상, 판매가 이하로 적어 주세요.");
    tx.set("products", id, { supplyPrice: priceInput });
    return { id, supplyPrice: priceInput as number };
  });
}

// ───────────────────────── 결제 신청 → 관리자 입금 확인 (5차 조정) ─────────────────────────

/** 결제 신청. 결제 모듈을 붙이기 전까지는 회원이 신청하고, 관리자가 입금을 확인하면 120 장보기가 시작된다. */
export async function requestPayment(store: Store, actor: Actor, methodInput: unknown, contactInput: unknown): Promise<{ id: string }> {
  const contact = str(contactInput).replace(CTRL, " ").trim().slice(0, 60);
  if (contact.length < 5) return fail("INVALID_INPUT", "연락받을 전화번호나 이메일을 적어 주세요.");
  const waiting = await store.list("payRequests", [["userId", actor.uid], ["status", "waiting"]]);
  if (waiting.length) return fail("CONFLICT", "이미 결제 신청을 하셨습니다. 입금 확인을 기다려 주세요.");
  const id = store.newId();
  return store.run(async (tx) => {
    const u = await tx.get("users", actor.uid);
    const s = readSettings(await tx.get("settings", "system"));
    if (s.requirePartnerReferral && !str(u?.referredBy) && !str(u?.adId) && u?.isPartner !== true && !actor.isAdmin) {
      fail("REFERRAL_REQUIRED", "지금은 비즈니스 파트너의 추천 코드를 등록한 회원만 시작할 수 있습니다.");
    }
    if (u?.left === true && u?.rejoinCleared !== true && nowMs() < rejoinAt(num(u?.leftAt))) {
      fail("REJOIN_WAIT", `탈퇴한 뒤 ${REJOIN_WAIT_DAYS}일 동안은 다시 가입할 수 없습니다. ${ymd(rejoinAt(num(u?.leftAt)))}부터 상담 뒤에 진행할 수 있습니다.`);
    }
    if (u?.hold === true) fail("HOLD", HOLD_MESSAGE);
    if (num(u?.depositPoints) > 0) fail("DEPOSIT_PENDING", "앞에서 받은 추가 20만P를 먼저 정리해 주세요.");
    tx.set("payRequests", id, {
      userId: actor.uid, userName: str(u?.name) || actor.name, email: str(u?.email) || actor.email,
      method: methodInput === "transfer" ? "transfer" : "card", contact, status: "waiting", createdAt: nowMs(),
    });
    return { id };
  });
}

export async function cancelPayment(store: Store, actor: Actor): Promise<{ cancelled: number }> {
  const waiting = await store.list("payRequests", [["userId", actor.uid], ["status", "waiting"]]);
  for (const r of waiting) {
    await store.run(async (tx) => {
      const d = await tx.get("payRequests", r.id);
      if (d?.status === "waiting") tx.set("payRequests", r.id, { status: "cancelled", closedAt: nowMs() });
    });
  }
  return { cancelled: waiting.length };
}

/** 관리자 입금 확인 — 신청한 회원의 120 장보기를 시작한다. 시작하지 못하면 신청을 대기로 되돌린다. */
export async function confirmPayment(store: Store, actor: Actor, idInput: unknown, payerInput?: unknown): Promise<ActivateResult> {
  requireAdminActor(actor);
  const id = str(idInput);
  const payer = str(payerInput).replace(CTRL, " ").trim().slice(0, 30);
  if (payer.length < 2) return fail("INVALID_INPUT", "입금자 이름을 적어 주세요.");
  const req = await store.run(async (tx) => {
    const d = await tx.get("payRequests", id);
    if (!d) return fail("NOT_FOUND", "결제 신청을 찾지 못했습니다.");
    if (d.status !== "waiting") return fail("CONFLICT", "이미 처리한 신청입니다.");
    tx.set("payRequests", id, { status: "confirmed", confirmedAt: nowMs(), confirmedBy: actor.uid, payerName: payer });
    return d;
  });
  const member: Actor = { uid: str(req.userId), email: str(req.email) || null, name: str(req.userName) || "회원", isAdmin: false };
  try {
    return await activate(store, member, "payment", req.method, payer);
  } catch (err) {
    await store.run(async (tx) => {
      await tx.get("payRequests", id);
      tx.set("payRequests", id, { status: "waiting" });
    });
    throw err;
  }
}

// ───────────────────────── 설정 한 벌 (문의 방식 · 계좌 안내 · 광고 두 길) ─────────────────────────

export async function setConfig(store: Store, actor: Actor, patchInput: unknown): Promise<Settings> {
  requireAdminActor(actor);
  const p = (patchInput && typeof patchInput === "object" ? patchInput : {}) as Record<string, unknown>;
  const text = (v: unknown, n: number) => str(v).replace(CTRL, " ").trim().slice(0, n);
  const out: Record<string, unknown> = {};
  if (p.contactMode === "form" || p.contactMode === "direct") out.contactMode = p.contactMode;
  if (p.bankMode === "ask" || p.bankMode === "show") out.bankMode = p.bankMode;
  if (typeof p.contactPhone === "string") out.contactPhone = text(p.contactPhone, 30);
  if (typeof p.contactKakao === "string") out.contactKakao = text(p.contactKakao, 120);
  if (typeof p.notifyEmail === "string") out.notifyEmail = text(p.notifyEmail, 80);
  if (typeof p.notifyTelegram === "string") out.notifyTelegram = text(p.notifyTelegram, 40);
  if (typeof p.bankAccount === "string") out.bankAccount = text(p.bankAccount, 80);
  if (typeof p.adSignupTrack === "boolean") out.adSignupTrack = p.adSignupTrack;
  if (typeof p.adBuyTrack === "boolean") out.adBuyTrack = p.adBuyTrack;
  if (p.adDefaultShare !== undefined) {
    const n = Number(p.adDefaultShare);
    if (!Number.isInteger(n) || n < 1 || n > 100) return fail("INVALID_INPUT", "회원 몫은 1~100 사이의 정수(%)로 적어 주세요.");
    out.adDefaultShare = n;
  }
  if (!Object.keys(out).length) return fail("INVALID_INPUT", "바꿀 설정이 없습니다.");
  return store.run(async (tx) => {
    const cur = await tx.get("settings", "system");
    const next: Doc = { id: "system", ...(cur || {}), ...out };
    if (readSettings(next).contactMode === "direct" && !str(next.contactPhone) && !str(next.contactKakao)) {
      fail("INVALID_INPUT", "전화번호나 카카오톡 채널을 먼저 적어 주세요.");
    }
    if (readSettings(next).bankMode === "show" && str(next.bankAccount).length < 8) fail("INVALID_INPUT", "보여 줄 계좌(은행 · 계좌번호 · 예금주)를 먼저 적어 주세요.");
    tx.set("settings", "system", out);
    return readSettings(next);
  });
}

// ───────────────────────── 업체 정산 ─────────────────────────

/** 업체에 적립금을 돈으로 보낸 기록. 적립금이 그만큼 줄고 장부에 나온다. 앱이 돈을 보내지는 않는다. */
export async function paySupplier(store: Store, actor: Actor, supplierUidInput: unknown, amountInput: unknown, noteInput: unknown): Promise<{ id: string; left: number }> {
  requireAdminActor(actor);
  const uid = str(supplierUidInput);
  const amount = Number(amountInput);
  if (!uid || !Number.isInteger(amount) || amount <= 0) return fail("INVALID_INPUT", "업체와 보낸 금액을 확인해 주세요.");
  const id = store.newId();
  return store.run(async (tx) => {
    const sup = await tx.get("users", uid);
    if (!sup || sup.isSupplier !== true) return fail("NOT_FOUND", "공급업체를 찾지 못했습니다.");
    if (num(sup.supplierPoints) < amount) return fail("INVALID_INPUT", `이 업체에 줄 적립금은 ${num(sup.supplierPoints).toLocaleString()}P입니다. 그보다 많이 정산할 수 없습니다.`);
    const now = nowMs();
    const left = num(sup.supplierPoints) - amount;
    tx.set("users", uid, { supplierPoints: left });
    tx.set("settlements", id, { supplierUid: uid, supplierName: str(sup.supplierName) || str(sup.name), amount, note: str(noteInput).replace(CTRL, " ").trim().slice(0, 80), createdAt: now });
    tx.set("transactions", id, { consumerId: uid, type: "supplier_payout", amount, totalAccumulation: 0, totalDelta: 0, supplierDelta: -amount, storeName: "업체 정산", createdAt: now });
    return { id, left };
  });
}

// ───────────────────────── 계약 업체 광고 (5차 조정) ─────────────────────────
//  업체가 광고비를 건다(최소 10만원, 업체 적립금에서 뺌). 광고비 × 회원 몫(%) 이 회원에게 갈 수 있는 한도다.
//   길 ① 광고 코드로 가입한 회원에게 가입 포인트 — 광고가 노출 목표와 판매 목표를 채운 뒤에 쓸 수 있다.
//   길 ② 소개해서 구매가 일어나게 한 회원(구매한 회원의 소개자)에게 구매 금액의 몇 % — 구매가 끝나면 바로.
//   그리고 광고비가 남아 있는 동안에는 소개 감사 포인트(5%)도 광고비에서 준다.

export interface AdView {
  id: string; supplierUid: string; supplierName: string; title: string; code: string;
  budget: number; sharePercent: number; pool: number; paid: number; pending: number; remaining: number; feePaid: number;
  signupAmount: number; buyPercent: number; signups: number;
  exposures: number; exposureTarget: number; sales: number; salesTarget: number;
  activated: boolean; status: "active" | "ended"; refunded: number; createdAt: number;
  /** 끝날 때 목표와 상관없이 잠긴 가입 포인트를 주는 계약인지 · 광고 기간이 끝나는 때(0 = 기간 없음) · 끝난 때 */
  payOnEnd: boolean; endsAt: number; endedAt: number;
  /** 단계별 기록: 노출 → 누름 → 10초 머묾 → 상품 자세히 → 사기(장바구니) → 주문 */
  events: Record<AdEventKind | "view", number>;
}
export const AD_EVENT_KINDS = ["click", "dwell", "detail", "cart", "order"] as const;
export type AdEventKind = (typeof AD_EVENT_KINDS)[number];
function toAd(d: Doc): AdView {
  return {
    id: d.id, supplierUid: str(d.supplierUid), supplierName: str(d.supplierName), title: str(d.title), code: str(d.code),
    budget: num(d.budget), sharePercent: num(d.sharePercent), pool: num(d.pool), paid: num(d.paid), pending: num(d.pending), remaining: adRemaining(d), feePaid: num(d.feePaid),
    signupAmount: num(d.signupAmount), buyPercent: num(d.buyPercent), signups: num(d.signups),
    exposures: num(d.exposures), exposureTarget: num(d.exposureTarget), sales: num(d.sales), salesTarget: num(d.salesTarget),
    activated: d.activated === true, status: d.status === "ended" ? "ended" : "active", refunded: num(d.refunded), createdAt: num(d.createdAt),
    payOnEnd: d.payOnEnd === true, endsAt: num(d.endsAt), endedAt: num(d.endedAt),
    events: { view: num(d.exposures), click: num(d.evClick), dwell: num(d.evDwell), detail: num(d.evDetail), cart: num(d.evCart), order: num(d.evOrder) },
  };
}
const adReached = (exposures: number, sales: number, ad: Doc | null) => exposures >= num(ad?.exposureTarget) && sales >= num(ad?.salesTarget);

export interface AdInput { supplierUid?: unknown; title?: unknown; budget?: unknown; sharePercent?: unknown; signupAmount?: unknown; buyPercent?: unknown; exposureTarget?: unknown; salesTarget?: unknown; payOnEnd?: unknown; periodDays?: unknown }

export async function createAd(store: Store, actor: Actor, input: AdInput): Promise<{ id: string; code: string }> {
  requireAdminActor(actor);
  const int = (v: unknown) => (Number.isInteger(Number(v)) ? Number(v) : NaN);
  const uid = str(input.supplierUid);
  const title = str(input.title).replace(CTRL, " ").trim().slice(0, 40);
  const budget = int(input.budget);
  const signupAmount = int(input.signupAmount ?? 0);
  const buyPercent = Number(input.buyPercent ?? 0);
  const exposureTarget = int(input.exposureTarget ?? 0);
  const salesTarget = int(input.salesTarget ?? 0);
  const periodDays = int(input.periodDays ?? 0);
  // 끝날 때 목표와 상관없이 잠긴 가입 포인트를 주는지 — 계약마다 고른다. 적지 않으면 준다 (6차 조정)
  const payOnEnd = input.payOnEnd !== false;
  if (!(periodDays >= 0 && periodDays <= 365)) return fail("INVALID_INPUT", "광고 기간은 0(기간 없음)부터 365일까지입니다.");
  if (!uid || title.length < 2) return fail("INVALID_INPUT", "업체와 광고 이름을 적어 주세요.");
  if (!(budget >= AD_MIN_BUDGET)) return fail("INVALID_INPUT", `광고비는 ${AD_MIN_BUDGET.toLocaleString()}원부터입니다.`);
  if (!(signupAmount >= 0) || !(buyPercent >= 0 && buyPercent <= 50) || !(exposureTarget >= 0) || !(salesTarget >= 0)) return fail("INVALID_INPUT", "가입 포인트 · 구매 소개 비율(0~50%) · 노출 목표 · 판매 목표를 확인해 주세요.");
  const id = store.newId();
  const code = `AD${makeCode(store.newId())}`.slice(0, 10);
  return store.run(async (tx) => {
    const sup = await tx.get("users", uid);
    const s = readSettings(await tx.get("settings", "system"));
    if (!sup || sup.isSupplier !== true) return fail("NOT_FOUND", "공급업체를 찾지 못했습니다.");
    if (num(sup.supplierPoints) < budget) return fail("INVALID_INPUT", `업체 적립금이 ${num(sup.supplierPoints).toLocaleString()}P라서 광고비 ${budget.toLocaleString()}원을 뺄 수 없습니다.`);
    const share = input.sharePercent === undefined || input.sharePercent === "" ? s.adDefaultShare : int(input.sharePercent);
    if (!(share >= 1 && share <= 100)) return fail("INVALID_INPUT", "회원 몫은 1~100%로 적어 주세요.");
    const now = nowMs();
    tx.set("users", uid, { supplierPoints: num(sup.supplierPoints) - budget });
    tx.set("ads", id, {
      supplierUid: uid, supplierName: str(sup.supplierName) || str(sup.name), title, code, budget, sharePercent: share, pool: Math.floor((budget * share) / 100),
      paid: 0, pending: 0, feePaid: 0, signups: 0, signupAmount, buyPercent, exposureTarget, salesTarget, exposures: 0, sales: 0,
      activated: exposureTarget === 0 && salesTarget === 0, status: "active", refunded: 0, createdAt: now,
      payOnEnd, endsAt: periodDays > 0 ? now + periodDays * 86_400_000 : 0,
    });
    tx.set("transactions", id, { consumerId: uid, type: "ad_budget", amount: budget, totalAccumulation: 0, totalDelta: 0, supplierDelta: -budget, storeName: `${title} 광고비`, adId: id, createdAt: now });
    return { id, code };
  });
}

/** 광고 끝내기 (관리자). 기간이 지난 광고는 sweepAds 가 같은 셈으로 끝낸다. */
export async function endAd(store: Store, actor: Actor, idInput: unknown): Promise<{ refund: number }> {
  requireAdminActor(actor);
  return closeAd(store, str(idInput));
}

/**
 * 광고를 끝낸다 — 아직 약속하지 않은 회원 몫만큼의 광고비를 업체 적립금으로 돌려준다.
 * 잠긴 가입 포인트: 목표를 채웠거나 「끝날 때 그대로 줌」 계약이면 남겨 두고(회원이 앱을 열 때 풀린다), 아니면 없애고 광고비로 돌려준다.
 */
async function closeAd(store: Store, id: string): Promise<{ refund: number }> {
  const txId = store.newId();
  return store.run(async (tx) => {
    const ad = await tx.get("ads", id);
    if (!ad) return fail("NOT_FOUND", "광고를 찾지 못했습니다.");
    if (ad.status !== "active") return fail("CONFLICT", "이미 끝난 광고입니다.");
    const sup = await tx.get("users", str(ad.supplierUid));
    const keep = ad.activated === true || ad.payOnEnd === true;
    const dropPending = keep ? 0 : num(ad.pending);
    const freePool = adRemaining(ad) + dropPending;
    // 회원 몫이 80% 였다면 회원 몫 80 을 돌려줄 때 광고비 100 을 돌려준다 (회사 몫도 쓴 만큼만 받는다)
    const refund = Math.min(num(ad.budget), Math.floor((freePool * 100) / Math.max(1, num(ad.sharePercent))));
    const now = nowMs();
    tx.set("ads", id, { status: "ended", endedAt: now, refunded: refund, pending: num(ad.pending) - dropPending, releaseOnEnd: keep });
    if (refund > 0) {
      tx.set("users", str(ad.supplierUid), { supplierPoints: num(sup?.supplierPoints) + refund });
      tx.set("transactions", txId, { consumerId: str(ad.supplierUid), type: "ad_refund", amount: refund, totalAccumulation: 0, totalDelta: 0, supplierDelta: refund, storeName: `${str(ad.title)} 남은 광고비`, adId: id, createdAt: now });
    }
    return { refund };
  });
}

/** 기간이 지난 광고를 끝낸다. 화면을 열 때마다 불린다. */
async function sweepAds(store: Store): Promise<void> {
  const now = nowMs();
  const due = (await store.list("ads", [["status", "active"]])).filter((a) => num(a.endsAt) > 0 && num(a.endsAt) <= now);
  for (const a of due) {
    try { await closeAd(store, a.id); } catch { /* 다른 요청이 먼저 끝냈다 */ }
  }
}

/** 광고의 단계 하나를 적는다: 숫자를 올리고, 누가 언제 무엇을 했는지 한 줄 남긴다. */
async function logAdEvent(store: Store, adId: string, kind: AdEventKind, uid: string, productId: string): Promise<{ counted: boolean }> {
  const field = { click: "evClick", dwell: "evDwell", detail: "evDetail", cart: "evCart", order: "evOrder" }[kind];
  const logId = store.newId();
  return store.run(async (tx) => {
    const ad = await tx.get("ads", adId);
    if (!ad || ad.status !== "active") return { counted: false };
    tx.set("ads", adId, { [field]: num(ad[field]) + 1 });
    tx.set("adEvents", logId, { adId, kind, uid, productId, createdAt: nowMs() });
    return { counted: true };
  });
}

/** 회원 화면에서 보내는 단계 기록 (누름 · 10초 머묾 · 상품 자세히 · 사기). 주문은 서버가 직접 적는다. */
export async function adEvent(store: Store, actor: Actor, idInput: unknown, kindInput: unknown, productInput?: unknown): Promise<{ counted: boolean }> {
  const id = str(idInput);
  const kind = str(kindInput) as AdEventKind;
  if (!id || !AD_EVENT_KINDS.includes(kind) || kind === "order") return fail("INVALID_INPUT", "기록할 단계를 확인해 주세요.");
  return logAdEvent(store, id, kind, actor.uid, str(productInput).slice(0, 60));
}

export interface PublicAd { id: string; title: string; supplierUid: string; supplierName: string; endsAt: number; code: string; signupAmount: number; buyPercent: number; activated: boolean; signupOn: boolean; buyOn: boolean }

/** 회원에게 보이는 진행 중인 광고. 광고비 · 한도 같은 숫자는 내보내지 않는다. */
export async function listAds(store: Store): Promise<PublicAd[]> {
  const [ads, sd] = await Promise.all([store.list("ads", [["status", "active"]]), store.run((tx) => tx.get("settings", "system"))]);
  const s = readSettings(sd);
  return ads
    .sort((a, b) => num(b.createdAt) - num(a.createdAt))
    .map((d) => ({
      id: d.id, title: str(d.title), supplierUid: str(d.supplierUid), supplierName: str(d.supplierName), endsAt: num(d.endsAt), code: str(d.code), signupAmount: num(d.signupAmount), buyPercent: num(d.buyPercent),
      activated: d.activated === true, signupOn: s.adSignupTrack && adRemaining(d) > 0, buyOn: s.adBuyTrack && adRemaining(d) > 0,
    }));
}

/** 광고가 회원 화면에 보였다는 기록. 한 회원이 하루에 한 번만 센다. 노출 목표를 채웠는지 여기서 본다. */
export async function adView(store: Store, actor: Actor, idInput: unknown): Promise<{ counted: boolean }> {
  const id = str(idInput);
  if (!id) return fail("INVALID_INPUT", "광고를 확인해 주세요.");
  const d = new Date(nowMs());
  const key = `${id}_${actor.uid}_${d.getFullYear()}${String(d.getMonth() + 1).padStart(2, "0")}${String(d.getDate()).padStart(2, "0")}`;
  return store.run(async (tx) => {
    const seen = await tx.get("adViews", key);
    const ad = await tx.get("ads", id);
    if (seen || !ad || ad.status !== "active") return { counted: false };
    const exposures = num(ad.exposures) + 1;
    tx.set("adViews", key, { adId: id, uid: actor.uid, createdAt: nowMs() });
    tx.set("ads", id, { exposures, ...(ad.activated !== true && adReached(exposures, num(ad.sales), ad) ? { activated: true, activatedAt: nowMs() } : {}) });
    return { counted: true };
  });
}

/** 제공이 끝난 주문을 그 업체의 광고에 반영: 판매 목표에 쌓고, 공유 링크를 만든 회원에게 구매 금액의 몇 % 를 광고비에서 준다. */
async function adAfterSale(store: Store, orderId: string): Promise<void> {
  const peek = await store.run((tx) => tx.get("orders", orderId));
  if (!peek || peek.adCounted === true) return;
  const ad0 = (await store.list("ads", [["supplierUid", str(peek.supplierUid)], ["status", "active"]])).sort((a, b) => num(a.createdAt) - num(b.createdAt))[0];
  if (!ad0) return;
  const txId = store.newId();
  await store.run(async (tx) => {
    const o = await tx.get("orders", orderId);
    const ad = await tx.get("ads", ad0.id);
    if (!o || o.adCounted === true || !ad || ad.status !== "active") return;
    const s = readSettings(await tx.get("settings", "system"));
    // 길 ②: 상품 공유 링크를 만든 회원 (6차 조정 — 산 회원의 소개자가 아니다)
    const introUid = str(o.sharerUid);
    const intro = introUid && introUid !== str(o.supplierUid) ? await tx.get("users", introUid) : null;
    const total = num(o.total);
    const sales = num(ad.sales) + total;
    const reward = s.adBuyTrack && intro ? Math.min(Math.floor((total * num(ad.buyPercent)) / 100), adRemaining(ad)) : 0;
    const now = nowMs();
    tx.set("orders", orderId, { adCounted: true });
    tx.set("ads", ad.id, {
      sales, paid: num(ad.paid) + reward,
      ...(ad.activated !== true && adReached(num(ad.exposures), sales, ad) ? { activated: true, activatedAt: now } : {}),
    });
    if (reward > 0 && intro) {
      tx.set("users", intro.id, adGain(intro, reward));
      tx.set("transactions", txId, {
        consumerId: intro.id, type: "ad_reward", amount: reward, totalAccumulation: reward, totalDelta: reward,
        storeName: `${str(ad.title)} 광고 · 공유 링크로 일어난 구매`, adId: ad.id, orderId, createdAt: now,
      });
    }
  });
}

// ───────────────────────── 한 군데로 들어오는 문 ─────────────────────────

export const OPS = [
  "me", "registerReferral", "requestPayment", "cancelPayment", "listAds", "adView", "adEvent", "settleDeposit", "refundUnused", "leave", "requestAdCash", "listProducts", "buy", "myOrders", "myTransactions", "myFees", "ecosystem",
  "supplierHome", "saveProduct", "resolveOrder",
  "adminHome", "setSetting", "setPartner", "setSupplier", "setSupplyPrice", "markRefundPaid", "setAdCash", "setHold", "askPayment", "markInquiryDone", "confirmPayment", "setConfig", "paySupplier", "createAd", "endAd",
] as const;
export type Op = (typeof OPS)[number];

export async function dispatch(store: Store, actor: Actor, op: string, a: Record<string, unknown>): Promise<unknown> {
  switch (op as Op) {
    case "me": await sweepAds(store); return me(store, actor);
    case "registerReferral": return registerReferral(store, actor, a.code);
    case "requestPayment": return requestPayment(store, actor, a.method, a.contact);
    case "cancelPayment": return cancelPayment(store, actor);
    case "confirmPayment": return confirmPayment(store, actor, a.id, a.payerName);
    case "setConfig": return setConfig(store, actor, a.patch);
    case "paySupplier": return paySupplier(store, actor, a.supplierUid, a.amount, a.note);
    case "createAd": return createAd(store, actor, a as AdInput);
    case "endAd": return endAd(store, actor, a.id);
    case "listAds": await sweepAds(store); return listAds(store);
    case "adEvent": return adEvent(store, actor, a.id, a.kind, a.productId);
    case "adView": return adView(store, actor, a.id);
    case "settleDeposit": return settleDeposit(store, actor, a.choice, a.account, a.payout);
    case "refundUnused": return refundUnused(store, actor, a.confirm, a.account, a.payout);
    case "askPayment": return askPayment(store, actor, a.method, a.contact, a.message);
    case "markInquiryDone": return markInquiryDone(store, actor, a.id);
    case "leave": return leave(store, actor, a.confirm, a.account, a.payout, a.reason);
    case "requestAdCash": return requestAdCash(store, actor, a.amount, a.mode, a.account);
    case "setAdCash": return setAdCash(store, actor, a.on, a.offAt);
    case "setHold": return setHold(store, actor, a.email, a.on, a.reason);
    case "listProducts": return listProducts(store);
    case "buy": return buy(store, actor, a.productId, a.qty, a.sharer);
    case "myOrders": return myOrders(store, actor);
    case "myTransactions": return myTransactions(store, actor);
    case "myFees": return myFees(store, actor);
    case "ecosystem": return ecosystem(store);
    case "supplierHome": await sweepAds(store); return supplierHome(store, actor);
    case "saveProduct": return saveProduct(store, actor, a as ProductInput);
    case "resolveOrder": return resolveOrder(store, actor, a.orderId, a.result);
    case "adminHome": await sweepAds(store); return adminHome(store, actor);
    case "setSetting": return setSetting(store, actor, a.key, a.value);
    case "setPartner": return setPartner(store, actor, a.email, a.on);
    case "setSupplier": return setSupplier(store, actor, a.email, a.name, a.on);
    case "setSupplyPrice": return setSupplyPrice(store, actor, a.productId, a.price);
    case "markRefundPaid": return markRefundPaid(store, actor, a.refundId);
    default: throw new MarketError("INVALID_INPUT", "알 수 없는 요청입니다.");
  }
}
