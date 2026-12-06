/**
 * 데모(체험) 저장소 — Firebase 가 연결되지 않은 환경에서 연산 모듈(market-core)을 localStorage 위에서 돌린다.
 * 처음 열면 파트너 1명 · 공급업체 1곳 · 6종목 상품 견본을 넣어 둔다.
 */
import { createMemoryStore, type Collections } from "./market-memory";
import type { Actor, Store } from "./market-core";

const KEY = "daland-v3-data";
/** 이전 화면(사이드바 잔액 등)이 읽는 키 — 잔액을 여기에도 맞춰 둔다 */
const LEGACY_BALANCE_KEY = (email: string) => `daland-demo-balance-${email}`;

export const DEMO_PARTNER_CODE = "DALAND1";
const SUPPLIER = "supplier@dataland.kr";

function seed(): Collections {
  const p = (id: string, categoryId: string, name: string, desc: string, price: number, supplyPrice: number, stock: number) => ({
    [id]: { supplierUid: SUPPLIER, supplierName: "다랜드 견본상회", categoryId, name, desc, price, supplyPrice, proposedSupplyPrice: supplyPrice, stock, active: true, createdAt: 0 },
  });
  return {
    users: {
      "partner@dataland.kr": { name: "견본 파트너", email: "partner@dataland.kr", role: "consumer", isPartner: true, partnerCode: DEMO_PARTNER_CODE, totalPoints: 0, depositTotal: 0 },
      [SUPPLIER]: { name: "견본상회 담당", email: SUPPLIER, role: "consumer", isSupplier: true, supplierName: "다랜드 견본상회", supplierPoints: 0, totalPoints: 0, depositTotal: 0 },
    },
    products: {
      ...p("s-rice", "grocery", "쌀 10kg", "국내산 햅쌀", 38_000, 30_000, 50),
      ...p("s-egg", "grocery", "달걀 30구", "무항생제 대란", 9_000, 7_500, 80),
      ...p("s-tissue", "daily", "화장지 30롤", "3겹 무형광", 18_000, 14_000, 60),
      ...p("s-detergent", "daily", "세탁세제 3L", "드럼·일반 겸용", 15_000, 11_500, 40),
      ...p("s-meal", "restaurant", "한식 식사권 2인", "계약 음식점에서 사용", 30_000, 24_000, 100),
      ...p("s-laundry", "neighborhood", "세탁소 이용권", "와이셔츠 10벌", 25_000, 20_000, 100),
      ...p("s-vitamin", "health", "종합비타민 90정", "3개월분", 32_000, 24_000, 30),
      ...p("s-cream", "health", "보습 크림 50ml", "민감성 피부용", 28_000, 19_000, 25),
      ...p("s-fan", "home", "공기청정기", "거실용 20평형", 190_000, 152_000, 5),
      ...p("s-chair", "home", "사무용 의자", "허리 받침 조절", 120_000, 95_000, 8),
    },
    settings: { system: { requirePartnerReferral: true, stockoutPenaltyEnabled: true } },
  };
}

function load(): Collections {
  if (typeof localStorage === "undefined") return seed();
  try {
    const raw = localStorage.getItem(KEY);
    if (raw) return JSON.parse(raw) as Collections;
  } catch {
    // 깨진 값이면 견본으로 다시 시작
  }
  const fresh = seed();
  save(fresh);
  return fresh;
}

function save(data: Collections) {
  if (typeof localStorage === "undefined") return;
  try {
    localStorage.setItem(KEY, JSON.stringify(data));
    for (const [email, u] of Object.entries(data.users || {})) {
      localStorage.setItem(LEGACY_BALANCE_KEY(email), String(typeof u.totalPoints === "number" ? u.totalPoints : 0));
    }
  } catch {
    // 저장 공간 부족 등은 무시
  }
}

export const demoStore: Store = createMemoryStore(load, save);

export function demoActor(user: { email?: string | null; displayName?: string | null }, isAdmin: boolean): Actor {
  const email = (user.email || "demo@dataland.kr").toLowerCase();
  return { uid: email, email, name: user.displayName || "체험 사용자", isAdmin };
}

/** 체험 데이터를 처음 상태로 되돌린다 */
export function resetDemoMarket() {
  if (typeof localStorage === "undefined") return;
  localStorage.removeItem(KEY);
}
