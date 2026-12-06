import { afterEach, describe, expect, it } from "vitest";
import { addBusinessDays, adCashBreakdown, ACCOUNT_UNIT, DEPOSIT_POINTS, categoryCap, chargePoints, levelFor, breakEvenSupplyPercent, fullCycleBreakEvenSupplyPercent, contractsForAchievement, ecoLight, ECO_GREEN_MARGIN, ECO_YELLOW_MARGIN } from "../business-model";
import { createMemoryStore, type Collections } from "../market-memory";
import * as core from "../market-core";

function setup() {
  let data: Collections = {
    users: {
      admin: { name: "관리자", email: "admin@x.kr", role: "admin" },
      partner: { name: "파트너", email: "partner@x.kr", isPartner: true, partnerCode: "PARTNER1", totalPoints: 0 },
      shop: { name: "가게", email: "shop@x.kr", isSupplier: true, supplierName: "가게", supplierPoints: 0 },
    },
    products: {
      rice: { supplierUid: "shop", supplierName: "가게", categoryId: "grocery", name: "쌀", price: 50_000, supplyPrice: 40_000, stock: 100, active: true },
      tv: { supplierUid: "shop", supplierName: "가게", categoryId: "home", name: "TV", price: 600_000, supplyPrice: 500_000, stock: 3, active: true },
      cream: { supplierUid: "shop", supplierName: "가게", categoryId: "health", name: "크림", price: 100_000, supplyPrice: 50_000, stock: 100, active: true },
      draft: { supplierUid: "shop", supplierName: "가게", categoryId: "daily", name: "공급가 미정", price: 1000, supplyPrice: null, stock: 5, active: true },
    },
    settings: { system: { requirePartnerReferral: false, stockoutPenaltyEnabled: true } },
  };
  const store = createMemoryStore(() => data, (d) => { data = d; });
  const actor = (uid: string, isAdmin = false): core.Actor => ({ uid, email: `${uid}@x.kr`, name: uid, isAdmin });
  return { store, actor, get: () => data };
}

/** 회원 잔액 + 보증금 + 업체 적립금 합계가 거래 기록의 변화 합계와 같은지 */
function ledgerBalanced(data: Collections) {
  const n = (v: unknown) => (typeof v === "number" ? v : 0);
  const left = Object.values(data.users).reduce((s, u) => s + n(u.totalPoints) + n(u.supplierPoints) + n(u.depositPoints), 0);
  const right = Object.values(data.transactions || {}).reduce((s, t) => s + n(t.totalDelta) + n(t.supplierDelta) + n(t.depositDelta), 0);
  return left === right;
}

const pay = (store: core.Store, a: core.Actor) => core.activate(store, a, "payment");

afterEach(() => core.setClock(null));

describe("규칙 (business-model)", () => {
  it("계정 단위 100만, 보증금 20만, 1레벨 종목 한도 20만P", () => {
    expect(ACCOUNT_UNIT).toBe(1_000_000);
    expect(DEPOSIT_POINTS).toBe(200_000);
    expect(chargePoints(1_000_000)).toBe(1_200_000);
    expect(categoryCap(1_000_000)).toBe(200_000);
  });
  it("최고 레벨은 한 종목 80%", () => {
    expect(levelFor(30_000_000).level).toBe(4);
    expect(categoryCap(30_000_000)).toBe(28_800_000);
  });
  it("손익분기 공급가 비율: 보증금을 쓰면 83.3%/80%, 돌려주면 80%/76.2%", () => {
    expect(breakEvenSupplyPercent(false)).toBe(83.3);
    expect(breakEvenSupplyPercent(true)).toBe(80);
    expect(breakEvenSupplyPercent(false, true)).toBe(80);
    expect(breakEvenSupplyPercent(true, true)).toBe(76.2);
    expect(fullCycleBreakEvenSupplyPercent()).toBe(76.2);
    expect(contractsForAchievement()).toBe(20);
    expect([ECO_YELLOW_MARGIN, ECO_GREEN_MARGIN]).toEqual([16.7, 23.8]);
    expect([ecoLight(null), ecoLight(16.6), ecoLight(16.7), ecoLight(23.7), ecoLight(23.8)]).toEqual(["red", "red", "yellow", "yellow", "green"]);
  });
});

describe("가입·활성화 (버전 3)", () => {
  it("가입만 하면 100만P 는 대기 상태라 살 수 없다", async () => {
    const { store, actor } = setup();
    const me = await core.me(store, actor("kim"));
    expect(me).toMatchObject({ status: "pending", pendingPoints: 1_000_000, balance: 0, depositPoints: 0 });
    await expect(core.buy(store, actor("kim"), "rice", 1)).rejects.toMatchObject({ code: "INSUFFICIENT_BALANCE" });
  });

  it("100만원 결제로 활성화하면 쓸 수 있는 100만P + 보증금 20만P", async () => {
    const { store, actor, get } = setup();
    const r = await pay(store, actor("kim"));
    expect(r).toMatchObject({ points: 1_000_000, deposit: 200_000, newBalance: 1_000_000 });
    const me = await core.me(store, actor("kim"));
    expect(me).toMatchObject({ status: "active", pendingPoints: 0, balance: 1_000_000, depositPoints: 200_000, canSettleDeposit: false });
    const b = await core.buy(store, actor("kim"), "rice", 2);
    expect(b.newBalance).toBe(900_000);
    expect(ledgerBalanced(get())).toBe(true);
  });

  it("보증금을 정리하기 전에는 다시 활성화할 수 없다", async () => {
    const { store, actor } = setup();
    await pay(store, actor("kim"));
    await expect(pay(store, actor("kim"))).rejects.toMatchObject({ code: "DEPOSIT_PENDING" });
  });

  it("결제 없이 100만P 를 한꺼번에 여는 길은 없다 (업적 활성화 없음)", async () => {
    const { store, actor, get } = setup();
    await core.me(store, actor("kim"));
    get().users.kim.achievementPoints = 1_000_000; // 업적이 100만이어도
    await expect(core.activate(store, actor("kim"), "achievement")).rejects.toMatchObject({ code: "INVALID_INPUT" });
    expect((await core.me(store, actor("kim")))).toMatchObject({ balance: 0, depositPoints: 0, activations: 0 });
    expect((core.OPS as readonly string[]).includes("grantAchievement")).toBe(false);
  });
});

describe("보증금 결정", () => {
  async function spendAll() {
    const t = setup();
    await core.registerReferral(t.store, t.actor("kim"), "PARTNER1");
    await pay(t.store, t.actor("kim"));
    await core.buy(t.store, t.actor("kim"), "tv", 1); // 60만
    return t;
  }

  it("100만P 를 다 쓰기 전에는 고를 수 없다", async () => {
    const { store, actor } = await spendAll();
    await expect(core.settleDeposit(store, actor("kim"), "use", "")).rejects.toMatchObject({ code: "NOT_READY" });
  });

  it("포인트로 쓰기: 보증금 20만P 가 잔액으로 옮겨지고 다음 활성화가 열린다", async () => {
    const { store, actor, get } = await spendAll();
    await core.buy(store, actor("kim"), "rice", 8); // 40만 → 합계 100만
    const r = await core.settleDeposit(store, actor("kim"), "use", "");
    expect(r).toMatchObject({ choice: "use", amount: 200_000, newBalance: 200_000 });
    expect((await core.me(store, actor("kim"))).depositPoints).toBe(0);
    await pay(store, actor("kim"));
    expect((await core.me(store, actor("kim")))).toMatchObject({ balance: 1_200_000, depositPoints: 200_000, cycleSpent: 0, activations: 2 });
    expect(ledgerBalanced(get())).toBe(true);
  });

  it("캐시백: 결제한 날부터 7영업일 전에는 못 받고, 지나면 신청이 생기고 관리자가 송금 완료로 닫는다", async () => {
    const { store, actor, get } = await spendAll();
    await core.buy(store, actor("kim"), "rice", 8);
    await expect(core.settleDeposit(store, actor("kim"), "refund", "국민 123-45-678901 김")).rejects.toMatchObject({ code: "TOO_EARLY" });
    expect(await core.me(store, actor("kim"))).toMatchObject({ canSettleDeposit: true, canCashback: false });
    core.setClock(() => addBusinessDays(Date.now(), 7) + 1000);
    expect((await core.me(store, actor("kim"))).canCashback).toBe(true);
    await expect(core.settleDeposit(store, actor("kim"), "refund", "짧음")).rejects.toMatchObject({ code: "INVALID_INPUT" });
    const r = await core.settleDeposit(store, actor("kim"), "refund", "국민 123-45-678901 김");
    expect(r).toMatchObject({ choice: "refund", amount: 200_000, newBalance: 0 });
    await expect(core.settleDeposit(store, actor("kim"), "use", "")).rejects.toMatchObject({ code: "NOT_FOUND" });
    let home = await core.adminHome(store, actor("admin", true));
    expect(home.refunds).toHaveLength(1);
    expect(home.refunds[0]).toMatchObject({ kind: "cashback", payout: "account", expense: "data", pay: 200_000 });
    expect(home.summary).toMatchObject({ depositHeld: 0, depositRefundRequested: 200_000, depositRefundPaid: 0, expenseData: 200_000 });
    await core.markRefundPaid(store, actor("admin", true), home.refunds[0].id);
    await expect(core.markRefundPaid(store, actor("admin", true), home.refunds[0].id)).rejects.toMatchObject({ code: "CONFLICT" });
    home = await core.adminHome(store, actor("admin", true));
    expect(home.summary.depositRefundPaid).toBe(200_000);
    expect(ledgerBalanced(get())).toBe(true);
  });

  it("재고 없음으로 환급되면 쓴 금액에서 빠져 다시 잠긴다", async () => {
    const { store, actor } = await spendAll();
    const b = await core.buy(store, actor("kim"), "rice", 8);
    expect((await core.me(store, actor("kim"))).canSettleDeposit).toBe(true);
    await core.resolveOrder(store, actor("shop"), b.orderId, "stockout");
    expect((await core.me(store, actor("kim")))).toMatchObject({ canSettleDeposit: false, cycleSpent: 600_000 });
  });
});

describe("종목 한도", () => {
  it("1레벨은 한 종목에 20만P까지만 쓸 수 있다", async () => {
    const { store, actor } = setup();
    await pay(store, actor("kim"));
    await core.buy(store, actor("kim"), "rice", 4); // 20만P
    await expect(core.buy(store, actor("kim"), "rice", 1)).rejects.toMatchObject({ code: "CATEGORY_LIMIT" });
    await expect(core.buy(store, actor("kim"), "tv", 1)).rejects.toMatchObject({ code: "CATEGORY_LIMIT" }); // 60만 > 20만
    const me = await core.me(store, actor("kim"));
    expect(me.categories.find((c) => c.id === "grocery")?.remaining).toBe(0);
  });

  it("공급가를 정하지 않은 상품은 목록에 없고 살 수 없다", async () => {
    const { store, actor } = setup();
    expect((await core.listProducts(store)).map((p) => p.id).sort()).toEqual(["cream", "rice", "tv"]);
    expect((await core.listProducts(store))[0]).not.toHaveProperty("supplyPrice");
    await pay(store, actor("kim"));
    await expect(core.buy(store, actor("kim"), "draft", 1)).rejects.toMatchObject({ code: "NOT_FOUND" });
  });
});

describe("추천 수수료 — 초록불/빨간불", () => {
  it("추천 필수일 때 코드 없이는 활성화할 수 없다", async () => {
    const { store, actor } = setup();
    await core.setSetting(store, actor("admin", true), "requirePartnerReferral", true);
    await expect(pay(store, actor("kim"))).rejects.toMatchObject({ code: "REFERRAL_REQUIRED" });
  });

  it("처음 유치한 1건은 5만P 를 바로 쓸 수 있다 (초록불), 추천 가입 회원은 종목 한도가 없다", async () => {
    const { store, actor, get } = setup();
    await core.registerReferral(store, actor("kim"), "partner1");
    const r = await pay(store, actor("kim"));
    expect(r).toMatchObject({ referralFee: 50_000, referralFeeStatus: "green" });
    expect(get().users.partner.totalPoints).toBe(50_000);
    await core.buy(store, actor("kim"), "tv", 1);
    await core.buy(store, actor("kim"), "rice", 8); // 한 회차 100만P 를 두 종목에
    expect((await core.me(store, actor("kim"))).balance).toBe(0);
    expect(ledgerBalanced(get())).toBe(true);
    await expect(core.registerReferral(store, actor("kim"), "PARTNER1")).rejects.toMatchObject({ code: "CONFLICT" });
  });

  it("두 번째부터는 빨간불 — 그 회원 구매에서 남은 금액이 25만P 를 넘어야 초록불", async () => {
    const { store, actor, get } = setup();
    await core.registerReferral(store, actor("kim"), "PARTNER1");
    await core.registerReferral(store, actor("lee"), "PARTNER1");
    await pay(store, actor("kim"));
    const r = await pay(store, actor("lee"));
    expect(r).toMatchObject({ referralFee: 50_000, referralFeeStatus: "red" });
    expect(get().users.partner).toMatchObject({ totalPoints: 50_000, pendingFeePoints: 50_000 });

    // 크림 1개 = 판매가 10만, 공급가 5만 → 남는 금액 5만
    for (let i = 0; i < 4; i++) {
      const b = await core.buy(store, actor("lee"), "cream", 1);
      await core.resolveOrder(store, actor("shop"), b.orderId, "completed");
    }
    let fees = await core.myFees(store, actor("partner"));
    expect(fees.find((f) => f.fromName === "lee")).toMatchObject({ status: "red", marginSoFar: 200_000, marginNeeded: 250_000 });
    expect(get().users.partner.totalPoints).toBe(50_000);

    // 주문만 하고 제공 완료가 안 되면 수익으로 치지 않는다
    const pending = await core.buy(store, actor("lee"), "cream", 1);
    expect((await core.myFees(store, actor("partner"))).find((f) => f.fromName === "lee")?.status).toBe("red");
    await core.resolveOrder(store, actor("shop"), pending.orderId, "completed");

    fees = await core.myFees(store, actor("partner"));
    expect(fees.every((f) => f.status === "green")).toBe(true);
    expect(get().users.partner).toMatchObject({ totalPoints: 100_000, pendingFeePoints: 0 });
    expect(ledgerBalanced(get())).toBe(true);
    const home = await core.adminHome(store, actor("admin", true));
    expect(home.summary).toMatchObject({ referralFees: 100_000, referralFeesPending: 0 });
  });
});

describe("업적 = 광고포인트 누적 — 사용자가 곧 소개자", () => {
  it("가입만 한 회원도 추천 코드가 있고, 광고포인트가 생기는 만큼만 쓸 수 있게 된다 (두 번 계산하지 않는다)", async () => {
    const { store, actor, get } = setup();
    const kim0 = await core.me(store, actor("kim")); // 결제하지 않은 회원
    expect(kim0.partnerCode).toMatch(/^[A-Z0-9]{6}$/);
    expect(kim0).toMatchObject({ balance: 0, pendingPoints: 1_000_000, achievementPoints: 0 });
    await core.registerReferral(store, actor("lee"), kim0.partnerCode);
    await expect(core.registerReferral(store, actor("kim"), kim0.partnerCode)).rejects.toMatchObject({ code: "INVALID_INPUT" });
    await pay(store, actor("lee"));

    // 첫 유치: 광고포인트 5만P 가 바로 잔액이 되고, 그만큼만 가입 계정이 열린다
    expect(await core.me(store, actor("kim"))).toMatchObject({ balance: 50_000, achievementPoints: 50_000, pendingPoints: 950_000, depositPoints: 0, referredCount: 1 });

    // lee 가 100만P 를 다 써도 kim 에게 따로 더 쌓이는 것은 없다 (수수료 = 업적, 한 번만)
    const tv = await core.buy(store, actor("lee"), "tv", 1);
    await core.resolveOrder(store, actor("shop"), tv.orderId, "completed");
    const rice = await core.buy(store, actor("lee"), "rice", 8);
    await core.resolveOrder(store, actor("shop"), rice.orderId, "completed");
    expect(await core.me(store, actor("kim"))).toMatchObject({ balance: 50_000, achievementPoints: 50_000 });

    // 결제하지 않은 kim 은 열린 5만P 만큼만 살 수 있다
    await expect(core.buy(store, actor("kim"), "cream", 1)).rejects.toMatchObject({ code: "INSUFFICIENT_BALANCE" });
    get().users.kim.isFounding = true;
    const b = await core.buy(store, actor("kim"), "rice", 1);
    expect(b.newBalance).toBe(0);

    // 생태계 신호등: 판매 100만(주문만 한 쌀 5만 제외), 마진 18만 → 18% → 노란불
    expect(await core.ecosystem(store)).toMatchObject({ light: "yellow", marginPercent: 18, salesCompleted: 1_000_000, margin: 180_000, paidActivations: 1, feesGreen: 1, feesRed: 0, adPointsGreen: 50_000 });
    expect(ledgerBalanced(get())).toBe(true);
  });

  it("두 번째 유치의 광고포인트는 초록불이 될 때 잔액과 업적에 함께 쌓인다", async () => {
    const { store, actor, get } = setup();
    const code = (await core.me(store, actor("kim"))).partnerCode;
    await core.registerReferral(store, actor("lee"), code);
    await core.registerReferral(store, actor("park"), code);
    await pay(store, actor("lee"));
    await pay(store, actor("park"));
    expect(await core.me(store, actor("kim"))).toMatchObject({ balance: 50_000, achievementPoints: 50_000 });
    for (let i = 0; i < 5; i++) {
      const o = await core.buy(store, actor("park"), "cream", 1); // 남는 금액 5만 × 5 = 25만
      await core.resolveOrder(store, actor("shop"), o.orderId, "completed");
    }
    expect(await core.me(store, actor("kim"))).toMatchObject({ balance: 100_000, achievementPoints: 100_000, pendingPoints: 900_000 });
    // 회사가 내준 것: 보증금 20만 × 2 + 광고포인트 5만 × 2 뿐
    const home = await core.adminHome(store, actor("admin", true));
    expect(home.summary).toMatchObject({ cashIn: 2_000_000, bonus: 400_000, referralFees: 100_000, opex: 500_000 });
    expect(ledgerBalanced(get())).toBe(true);
  });

  it("결제하지 않은 회원은 종목 한도가 없다", async () => {
    const { store, actor } = setup();
    const code = (await core.me(store, actor("kim"))).partnerCode;
    await core.registerReferral(store, actor("lee"), code);
    await pay(store, actor("lee"));
    const me = await core.me(store, actor("kim")); // 추천 없이 가입, 결제 없음
    expect(me.categories[0]).toMatchObject({ cap: null, remaining: null });
    expect((await core.buy(store, actor("kim"), "rice", 1)).newBalance).toBe(0);
  });

  it("서로 소개할 수 없다", async () => {
    const { store, actor } = setup();
    const code = (await core.me(store, actor("kim"))).partnerCode;
    await core.registerReferral(store, actor("lee"), code);
    const leeCode = (await core.me(store, actor("lee"))).partnerCode;
    await expect(core.registerReferral(store, actor("kim"), leeCode)).rejects.toMatchObject({ code: "INVALID_INPUT" });
  });
});

describe("생태계 신호등", () => {
  it("판매가 없으면 빨간불, 마진이 큰 상품이 팔리면 초록불", async () => {
    const { store, actor } = setup();
    expect(await core.ecosystem(store)).toMatchObject({ light: "red", marginPercent: null });
    await pay(store, actor("kim"));
    const rice = await core.buy(store, actor("kim"), "rice", 1); // 마진 20%... 한 건만이면 노란불
    await core.resolveOrder(store, actor("shop"), rice.orderId, "completed");
    expect((await core.ecosystem(store)).light).toBe("yellow");
    const cream = await core.buy(store, actor("kim"), "cream", 2); // 마진 50%
    await core.resolveOrder(store, actor("shop"), cream.orderId, "completed");
    expect(await core.ecosystem(store)).toMatchObject({ light: "green", marginPercent: 44 });
  });
});

describe("주문 처리", () => {
  it("제공 완료면 업체 적립금에 공급가가 쌓인다", async () => {
    const { store, actor, get } = setup();
    await pay(store, actor("kim"));
    const b = await core.buy(store, actor("kim"), "rice", 2);
    await core.resolveOrder(store, actor("shop"), b.orderId, "completed");
    expect(get().users.shop.supplierPoints).toBe(80_000);
    await expect(core.resolveOrder(store, actor("shop"), b.orderId, "stockout")).rejects.toMatchObject({ code: "CONFLICT" });
    expect(ledgerBalanced(get())).toBe(true);
  });

  it("재고 없음이면 상품값을 돌려주고 업체 적립금에서 10%를 빼서 고객에게 준다", async () => {
    const { store, actor, get } = setup();
    await pay(store, actor("kim"));
    const b = await core.buy(store, actor("kim"), "rice", 2); // 10만P
    const r = await core.resolveOrder(store, actor("shop"), b.orderId, "stockout");
    expect(r).toMatchObject({ refund: 100_000, compensation: 10_000 });
    expect(get().users.kim.totalPoints).toBe(1_010_000);
    expect(get().users.shop.supplierPoints).toBe(-10_000);
    expect(get().products.rice.stock).toBe(0);
    expect((await core.me(store, actor("kim"))).categories.find((c) => c.id === "grocery")?.spent).toBe(0);
    expect(ledgerBalanced(get())).toBe(true);
  });

  it("재고 없음 차감을 끄면 환급만 한다", async () => {
    const { store, actor, get } = setup();
    await core.setSetting(store, actor("admin", true), "stockoutPenaltyEnabled", false);
    await pay(store, actor("kim"));
    const b = await core.buy(store, actor("kim"), "rice", 2);
    const r = await core.resolveOrder(store, actor("shop"), b.orderId, "stockout");
    expect(r.compensation).toBe(0);
    expect(get().users.kim.totalPoints).toBe(1_000_000);
    expect(get().users.shop.supplierPoints).toBe(0);
  });

  it("다른 업체의 주문은 처리할 수 없다", async () => {
    const { store, actor } = setup();
    await pay(store, actor("kim"));
    const b = await core.buy(store, actor("kim"), "rice", 1);
    await expect(core.resolveOrder(store, actor("lee"), b.orderId, "completed")).rejects.toMatchObject({ code: "FORBIDDEN" });
  });
});

describe("업체·관리자", () => {
  it("업체가 올린 상품은 관리자가 공급가를 정해야 팔린다", async () => {
    const { store, actor } = setup();
    const { id } = await core.saveProduct(store, actor("shop"), { name: "휴지", categoryId: "daily", price: 20_000, stock: 10, proposedSupplyPrice: 15_000 });
    expect((await core.listProducts(store)).some((p) => p.id === id)).toBe(false);
    await expect(core.setSupplyPrice(store, actor("shop"), id, 15_000)).rejects.toMatchObject({ code: "FORBIDDEN" });
    await core.setSupplyPrice(store, actor("admin", true), id, 16_000);
    expect((await core.listProducts(store)).some((p) => p.id === id)).toBe(true);
  });

  it("영업비 = 보증금 20% + 초록불 광고포인트", async () => {
    const { store, actor } = setup();
    await core.registerReferral(store, actor("kim"), "PARTNER1");
    await pay(store, actor("kim"));
    await pay(store, actor("lee"));
    const b = await core.buy(store, actor("kim"), "tv", 1);
    await core.resolveOrder(store, actor("admin", true), b.orderId, "completed");
    const home = await core.adminHome(store, actor("admin", true));
    expect(home.summary).toMatchObject({
      cashIn: 2_000_000, paidActivations: 2,
      pointsIssued: 2_400_000, bonus: 400_000, referralFees: 50_000, opex: 450_000,
      salesCompleted: 600_000, supplyCompleted: 500_000, margin: 100_000, supplierPayable: 500_000, depositHeld: 400_000,
    });
    expect(home.partners[0]).toMatchObject({ referred: 1, feeTotal: 50_000 });
  });

  it("관리자가 가입한 회원을 파트너·업체로 지정한다", async () => {
    const { store, actor } = setup();
    await core.me(store, actor("kim"));
    const { code } = await core.setPartner(store, actor("admin", true), "kim@x.kr", true);
    expect(code).toMatch(/^[A-Z0-9]{6}$/);
    await core.setSupplier(store, actor("admin", true), "kim@x.kr", "김상회", true);
    const me = await core.me(store, actor("kim"));
    expect(me).toMatchObject({ isPartner: true, isSupplier: true, supplierName: "김상회" });
    await expect(core.setPartner(store, actor("admin", true), "none@x.kr", true)).rejects.toMatchObject({ code: "NOT_FOUND" });
  });
});

describe("1차 조정 (버전 3.6)", () => {
  const later = () => core.setClock(() => addBusinessDays(Date.now(), 7) + 1000);

  it("영업일 셈은 주말을 건너뛴다", () => {
    const fri = new Date(2026, 11, 4, 10).getTime(); // 금요일
    expect(new Date(addBusinessDays(fri, 1)).getDay()).toBe(1);
    expect(new Date(addBusinessDays(fri, 7)).getDate()).toBe(15);
  });

  it("안 쓴 금액 환불: 10만P 를 쓰면 90만원, 추가 20만P 는 사라지고 다시 결제할 수 있다", async () => {
    const { store, actor, get } = setup();
    await pay(store, actor("kim"));
    await core.buy(store, actor("kim"), "cream", 1); // 10만
    expect((await core.me(store, actor("kim"))).unusedRefundable).toBe(900_000);
    await expect(core.refundUnused(store, actor("kim"), false, "", "card")).rejects.toMatchObject({ code: "CONFIRM_REQUIRED" });
    const r = await core.refundUnused(store, actor("kim"), true, "", "card");
    expect(r).toMatchObject({ amount: 900_000, forfeited: 200_000, newBalance: 0 });
    expect(await core.me(store, actor("kim"))).toMatchObject({ depositPoints: 0, unusedRefundable: 0, depositTotal: 100_000, canActivate: true });
    const home = await core.adminHome(store, actor("admin", true));
    expect(home.refunds[0]).toMatchObject({ kind: "unused", payout: "card", pay: 900_000 });
    expect(home.summary).toMatchObject({ unusedRefundRequested: 900_000, bonusForfeited: 200_000, bonus: 0, depositRefundRequested: 0 });
    expect(ledgerBalanced(get())).toBe(true);
  });

  it("계좌이체로 결제한 회차는 카드로 돌려받을 수 없다", async () => {
    const { store, actor } = setup();
    await core.activate(store, actor("kim"), "payment", "transfer");
    await expect(core.refundUnused(store, actor("kim"), true, "", "card")).rejects.toMatchObject({ code: "INVALID_INPUT" });
    expect((await core.refundUnused(store, actor("kim"), true, "국민 123-45-678901 김", "account")).amount).toBe(1_000_000);
  });

  it("캐시백을 두 번 잇달아 받으면 상담 대기 — 결제·구매가 멈추고, 상담원이 풀면 다시 된다", async () => {
    const { store, actor } = setup();
    await core.registerReferral(store, actor("kim"), "PARTNER1");
    for (let i = 0; i < 2; i++) {
      core.setClock(null);
      await pay(store, actor("kim"));
      await core.buy(store, actor("kim"), "tv", 1);
      await core.buy(store, actor("kim"), "rice", 8);
      later();
      const r = await core.settleDeposit(store, actor("kim"), "refund", "", "card");
      expect(r.hold).toBe(i === 1);
    }
    expect((await core.me(store, actor("kim"))).hold).toBe(true);
    await expect(pay(store, actor("kim"))).rejects.toMatchObject({ code: "HOLD" });
    await expect(core.buy(store, actor("kim"), "rice", 1)).rejects.toMatchObject({ code: "HOLD" });
    let home = await core.adminHome(store, actor("admin", true));
    expect(home.holds).toHaveLength(1);
    await core.setHold(store, actor("admin", true), "kim@x.kr", false, "");
    home = await core.adminHome(store, actor("admin", true));
    expect(home.holds).toHaveLength(0);
    await pay(store, actor("kim"));
  });

  it("포인트로 쓰기를 고르면 잇달아 받은 횟수가 지워진다", async () => {
    const { store, actor, get } = setup();
    await core.registerReferral(store, actor("kim"), "PARTNER1");
    const round = async (choice: "use" | "refund") => {
      core.setClock(null);
      await pay(store, actor("kim"));
      await core.buy(store, actor("kim"), "tv", 1);
      await core.buy(store, actor("kim"), "rice", 8);
      later();
      return core.settleDeposit(store, actor("kim"), choice, "", "card");
    };
    await round("refund");
    await round("use");
    expect((await round("refund")).hold).toBe(false);
    expect(get().users.kim.cashbackStreak).toBe(1);
  });

  it("세금 셈: 세금계산서면 5만원, 원천징수면 43,955원", () => {
    expect(adCashBreakdown(50_000, "invoice")).toEqual({ supply: 45_455, vat: 4_545, withholding: 0, pay: 50_000 });
    expect(adCashBreakdown(50_000, "withheld")).toEqual({ supply: 45_455, vat: 4_545, withholding: 1_500, pay: 43_955 });
  });

  it("소개 감사 포인트를 돈으로: 스위치가 켜져 있을 때만, 낸 돈 안에서만. 끄기는 예고한 날부터", async () => {
    const { store, actor, get } = setup();
    const admin = actor("admin", true);
    await pay(store, actor("kim")); // 100만원을 냄
    const code = (await core.me(store, actor("kim"))).partnerCode;
    await core.registerReferral(store, actor("lee"), code);
    await pay(store, actor("lee")); // kim 의 첫 유치 → 바로 초록불 5만P
    let me = await core.me(store, actor("kim"));
    expect(me).toMatchObject({ balance: 1_050_000, achievementPoints: 50_000, adCashable: 50_000, cashLimit: 1_000_000, adCashOpen: false });
    await expect(core.requestAdCash(store, actor("kim"), 30_000, "invoice", "국민 123-45-678901 김")).rejects.toMatchObject({ code: "AD_CASH_CLOSED" });
    await core.setAdCash(store, admin, true, null);
    await expect(core.requestAdCash(store, actor("kim"), 60_000, "invoice", "국민 123-45-678901 김")).rejects.toMatchObject({ code: "INSUFFICIENT_BALANCE" });
    const r = await core.requestAdCash(store, actor("kim"), 20_000, "withheld", "국민 123-45-678901 김");
    expect(r).toMatchObject({ amount: 20_000, pay: 17_582, newBalance: 1_030_000 });
    // 이미 돈으로 받은 금액이 낸 돈에 가까우면 남은 한도만큼만
    get().users.kim.cashedOut = 990_000;
    expect(await core.me(store, actor("kim"))).toMatchObject({ adCashable: 10_000, cashLimit: 10_000 });
    get().users.kim.cashedOut = 20_000;
    // 끄기: 날짜 없이는 안 되고, 예고한 날까지는 열려 있다
    await expect(core.setAdCash(store, admin, false, null)).rejects.toMatchObject({ code: "INVALID_INPUT" });
    const offAt = Date.now() + 3 * 86_400_000;
    await core.setAdCash(store, admin, false, offAt);
    me = await core.me(store, actor("kim"));
    expect(me).toMatchObject({ adCashable: 30_000, adCashOpen: true });
    expect(me.settings.adCashOffAt).toBe(offAt);
    core.setClock(() => offAt + 1);
    expect((await core.me(store, actor("kim"))).adCashOpen).toBe(false);
    await expect(core.requestAdCash(store, actor("kim"), 10_000, "invoice", "국민 123-45-678901 김")).rejects.toMatchObject({ code: "AD_CASH_CLOSED" });
    const home = await core.adminHome(store, admin);
    expect(home.refunds[0]).toMatchObject({ kind: "ad_cash", expense: "marketing", mode: "withheld", pay: 17_582 });
    expect(home.summary).toMatchObject({ adCashPoints: 20_000, adCashPay: 17_582 });
  });

  it("캐시백으로 받은 돈도 「낸 돈 안에서」 한도에서 빠진다", async () => {
    const { store, actor } = setup();
    await core.registerReferral(store, actor("kim"), "PARTNER1");
    await pay(store, actor("kim"));
    await core.buy(store, actor("kim"), "tv", 1);
    await core.buy(store, actor("kim"), "rice", 8);
    later();
    await core.settleDeposit(store, actor("kim"), "refund", "", "card");
    expect((await core.me(store, actor("kim"))).cashLimit).toBe(800_000);
  });

  it("결제하지 않은 소개자는 소개 감사 포인트를 100만P 까지만 받고, 돈으로는 못 바꾼다", async () => {
    const { store, actor, get } = setup();
    get().users.park = { name: "park", email: "park@x.kr", partnerCode: "PARKPK", totalPoints: 980_000, achievementPoints: 980_000, feeCount: 0 };
    await core.setAdCash(store, actor("admin", true), true, null);
    await core.registerReferral(store, actor("a1"), "PARKPK");
    const r1 = await pay(store, actor("a1"));
    expect(r1.referralFee).toBe(20_000); // 100만P 까지 남은 2만P 만
    await core.registerReferral(store, actor("a2"), "PARKPK");
    expect((await pay(store, actor("a2"))).referralFee).toBe(0);
    expect(await core.me(store, actor("park"))).toMatchObject({ balance: 1_000_000, achievementPoints: 1_000_000, adCashable: 0, cashLimit: 0 });
    // 결제한 뒤에는 제한 없이 받는다
    await pay(store, actor("park"));
    await core.registerReferral(store, actor("a3"), "PARKPK");
    const r3 = await pay(store, actor("a3"));
    expect(r3).toMatchObject({ referralFee: 50_000, referralFeeStatus: "red" });
  });
});

describe("회원 탈퇴 (버전 3.8)", () => {
  it("안 쓴 금액은 돌려받고, 추가 20만P 와 남은 포인트는 사라진다", async () => {
    const { store, actor, get } = setup();
    await pay(store, actor("kim"));
    await core.buy(store, actor("kim"), "cream", 1); // 10만
    await expect(core.leave(store, actor("kim"), false, "", "card", "")).rejects.toMatchObject({ code: "CONFIRM_REQUIRED" });
    const r = await core.leave(store, actor("kim"), true, "", "card", "잘 쓰지 않아서");
    expect(r).toEqual({ refund: 900_000, forfeitedBonus: 200_000, forfeitedPoints: 0 });
    expect(await core.me(store, actor("kim"))).toMatchObject({ balance: 0, depositPoints: 0, unusedRefundable: 0 });
    const home = await core.adminHome(store, actor("admin", true));
    expect(home.refunds[0]).toMatchObject({ kind: "unused", payout: "card", pay: 900_000 });
    expect(home.summary).toMatchObject({ unusedRefundRequested: 900_000, bonusForfeited: 200_000 });
    expect(ledgerBalanced(get())).toBe(true);
    await expect(core.leave(store, actor("kim"), true, "", "card", "")).rejects.toMatchObject({ code: "NOT_FOUND" });
  });

  it("결제한 적 없는 회원은 돌려받는 돈 없이 탈퇴한다 (계좌를 묻지 않는다)", async () => {
    const { store, actor } = setup();
    await core.me(store, actor("lee"));
    expect(await core.leave(store, actor("lee"), true, "", "account", "")).toEqual({ refund: 0, forfeitedBonus: 0, forfeitedPoints: 0 });
  });
});

describe("4차 조정 (버전 3.9)", () => {
  it("탈퇴하면 90일 동안 다시 결제할 수 없고, 그 뒤에는 상담을 거쳐야 한다", async () => {
    const { store, actor } = setup();
    await pay(store, actor("kim"));
    await core.leave(store, actor("kim"), true, "", "card", "");
    const me = await core.me(store, actor("kim"));
    expect(me).toMatchObject({ left: true, hold: true });
    expect(me.rejoinAt).toBeGreaterThan(Date.now() + 89 * 86_400_000);
    await expect(pay(store, actor("kim"))).rejects.toMatchObject({ code: "REJOIN_WAIT" });
    core.setClock(() => Date.now() + 91 * 86_400_000);
    await expect(pay(store, actor("kim"))).rejects.toMatchObject({ code: "HOLD" });
    await core.setHold(store, actor("admin", true), "kim@x.kr", false, "");
    await pay(store, actor("kim"));
    expect(await core.me(store, actor("kim"))).toMatchObject({ left: false, hold: false, depositPoints: 200_000 });
  });

  it("결제 문의는 관리자 결제 메뉴에 쌓이고 답함으로 바꿀 수 있다", async () => {
    const { store, actor } = setup();
    await expect(core.askPayment(store, actor("kim"), "card", "", "")).rejects.toMatchObject({ code: "INVALID_INPUT" });
    const { id } = await core.askPayment(store, actor("kim"), "transfer", "010-1234-5678", "계좌로 넣고 싶습니다");
    let home = await core.adminHome(store, actor("admin", true));
    expect(home.inquiries[0]).toMatchObject({ method: "transfer", contact: "010-1234-5678", status: "open" });
    await core.markInquiryDone(store, actor("admin", true), id);
    home = await core.adminHome(store, actor("admin", true));
    expect(home.inquiries[0].status).toBe("answered");
  });

  it("관리자 자료: 결제 목록의 회차 상태, 회원 한도, 총량 검산이 맞는다", async () => {
    const { store, actor } = setup();
    await pay(store, actor("kim"));
    await core.buy(store, actor("kim"), "cream", 1);
    await core.refundUnused(store, actor("kim"), true, "", "card");
    await core.activate(store, actor("kim"), "payment", "transfer");
    await pay(store, actor("lee"));
    const home = await core.adminHome(store, actor("admin", true));
    expect(home.payments).toHaveLength(3);
    expect(home.payments.filter((p) => p.uid === "kim").map((p) => `${p.payMethod}:${p.state}`).sort()).toEqual(["card:unused", "transfer:using"]);
    const kim = home.members.find((m) => m.uid === "kim");
    expect(kim).toMatchObject({ paid: 1_100_000, locked: 200_000, cashedOut: 0, cashLimit: 1_100_000 });
    expect(home.ledger.balanced).toBe(true);
    expect(home.ledger.memberLeft).toBe(home.ledger.memberRight);
    expect(home.ledger.rows.find((r) => r.key === "activation")).toMatchObject({ count: 3, member: 3_600_000 });
  });
});

describe("5차 조정 (버전 3.10)", () => {
  const admin = (a: (uid: string, isAdmin?: boolean) => core.Actor) => a("admin", true);

  it("결제 신청 → 관리자 입금 확인으로 시작하고, 같은 신청을 두 번 확인할 수 없다", async () => {
    const { store, actor } = setup();
    await expect(core.requestPayment(store, actor("kim"), "transfer", "")).rejects.toMatchObject({ code: "INVALID_INPUT" });
    const { id } = await core.requestPayment(store, actor("kim"), "transfer", "010-1111-2222");
    await expect(core.requestPayment(store, actor("kim"), "card", "010-1111-2222")).rejects.toMatchObject({ code: "CONFLICT" });
    expect((await core.me(store, actor("kim"))).payRequest).toMatchObject({ id, method: "transfer" });
    expect((await core.adminHome(store, admin(actor))).payRequests).toHaveLength(1);
    await expect(core.confirmPayment(store, actor("kim"), id, "김입금")).rejects.toMatchObject({ code: "FORBIDDEN" });
    await expect(core.confirmPayment(store, admin(actor), id, "")).rejects.toMatchObject({ code: "INVALID_INPUT" });
    await core.confirmPayment(store, admin(actor), id, "김입금");
    expect((await core.adminHome(store, admin(actor))).payments[0]).toMatchObject({ payerName: "김입금", payMethod: "transfer" });
    const me = await core.me(store, actor("kim"));
    expect(me).toMatchObject({ balance: 1_000_000, depositPoints: 200_000, payMethod: "transfer", payRequest: null });
    await expect(core.confirmPayment(store, admin(actor), id, "김입금")).rejects.toMatchObject({ code: "CONFLICT" });
    await expect(core.dispatch(store, actor("kim"), "activate", {})).rejects.toMatchObject({ code: "INVALID_INPUT" });
  });

  it("상담원이 풀면 90일 전이라도 다시 결제할 수 있다", async () => {
    const { store, actor } = setup();
    await pay(store, actor("kim"));
    await core.leave(store, actor("kim"), true, "", "card", "");
    await expect(pay(store, actor("kim"))).rejects.toMatchObject({ code: "REJOIN_WAIT" });
    await core.setHold(store, admin(actor), "kim@x.kr", false, "");
    expect((await core.me(store, actor("kim"))).rejoinAt).toBe(0);
    await pay(store, actor("kim"));
  });

  it("설정: 문의 방식과 계좌 안내는 값을 적어야 방향을 바꿀 수 있고, 알림 받을 곳은 회원에게 나가지 않는다", async () => {
    const { store, actor } = setup();
    await expect(core.setConfig(store, admin(actor), { contactMode: "direct" })).rejects.toMatchObject({ code: "INVALID_INPUT" });
    await expect(core.setConfig(store, admin(actor), { bankMode: "show" })).rejects.toMatchObject({ code: "INVALID_INPUT" });
    const s = await core.setConfig(store, admin(actor), { contactMode: "direct", contactPhone: "02-123-4567", bankMode: "show", bankAccount: "국민 123-45-678901 다랜드", notifyTelegram: "@ops" });
    expect(s).toMatchObject({ contactMode: "direct", bankMode: "show", notifyTelegram: "@ops" });
    const me = await core.me(store, actor("kim"));
    expect(me.settings).toMatchObject({ contactMode: "direct", contactPhone: "02-123-4567", bankAccount: "국민 123-45-678901 다랜드", notifyTelegram: "" });
  });

  it("업체 정산: 적립금 안에서만, 정산하면 적립금이 줄고 총량 검산이 맞는다", async () => {
    const { store, actor, get } = setup();
    await pay(store, actor("kim"));
    const o = await core.buy(store, actor("kim"), "cream", 2); // 공급가 5만 × 2
    await core.resolveOrder(store, actor("shop"), o.orderId, "completed");
    await expect(core.paySupplier(store, admin(actor), "shop", 200_000, "")).rejects.toMatchObject({ code: "INVALID_INPUT" });
    expect(await core.paySupplier(store, admin(actor), "shop", 60_000, "12월 1차")).toMatchObject({ left: 40_000 });
    const home = await core.adminHome(store, admin(actor));
    expect(home.settlements[0]).toMatchObject({ supplierName: "가게", amount: 60_000 });
    expect(home.ledger.balanced).toBe(true);
    expect(ledgerBalanced(get())).toBe(true);
  });

  /** 가게에 적립금 100만P 를 만들어 두고 광고를 건다 */
  async function withAd(over: Partial<core.AdInput> = {}) {
    const ctx = setup();
    ctx.get().users.shop.supplierPoints = 1_000_000;
    (ctx.get().transactions ||= {}).seed = { consumerId: "shop", type: "supplier_sale", supplierDelta: 1_000_000 };
    const ad = await core.createAd(ctx.store, ctx.actor("admin", true), { supplierUid: "shop", title: "크림 광고", budget: 500_000, signupAmount: 30_000, buyPercent: 10, exposureTarget: 2, salesTarget: 100_000, ...over });
    return { ...ctx, ad };
  }

  it("광고비는 최소 10만원이고 업체 적립금에서 뺀다. 회원 몫은 처음 값 100%, 건마다 바꿀 수 있다", async () => {
    const { store, actor, get } = setup();
    get().users.shop.supplierPoints = 300_000;
    await expect(core.createAd(store, admin(actor), { supplierUid: "shop", title: "작은 광고", budget: 50_000 })).rejects.toMatchObject({ code: "INVALID_INPUT" });
    await expect(core.createAd(store, admin(actor), { supplierUid: "shop", title: "큰 광고", budget: 400_000 })).rejects.toMatchObject({ code: "INVALID_INPUT" });
    await core.createAd(store, admin(actor), { supplierUid: "shop", title: "전액 광고", budget: 100_000 });
    await core.createAd(store, admin(actor), { supplierUid: "shop", title: "팔대이 광고", budget: 100_000, sharePercent: 80 });
    const home = await core.adminHome(store, admin(actor));
    expect(home.ads.map((a) => `${a.title}:${a.sharePercent}:${a.pool}`).sort()).toEqual(["전액 광고:100:100000", "팔대이 광고:80:80000"]);
    expect(get().users.shop.supplierPoints).toBe(100_000);
  });

  it("길 ①: 광고 코드로 가입하면 가입 포인트가 잠겨 있다가, 노출 목표와 판매 목표를 채우면 풀린다", async () => {
    const { store, actor, ad, get } = await withAd();
    await core.registerReferral(store, actor("kim"), ad.code);
    let me = await core.me(store, actor("kim"));
    expect(me).toMatchObject({ adPending: 30_000, balance: 0, hasReferral: true });
    await core.adView(store, actor("kim"), ad.id);
    expect(await core.adView(store, actor("kim"), ad.id)).toEqual({ counted: false }); // 하루 한 번
    await core.adView(store, actor("lee"), ad.id);
    expect((await core.me(store, actor("kim"))).adPending).toBe(30_000); // 판매 목표가 남음
    await pay(store, actor("lee"));
    const o = await core.buy(store, actor("lee"), "cream", 1); // 10만 = 판매 목표
    await core.resolveOrder(store, actor("shop"), o.orderId, "completed");
    me = await core.me(store, actor("kim"));
    expect(me).toMatchObject({ adPending: 0, balance: 30_000, achievementPoints: 30_000 });
    expect((await core.adminHome(store, admin(actor))).ads[0]).toMatchObject({ activated: true, paid: 30_000, pending: 0, signups: 1 });
    expect(ledgerBalanced(get())).toBe(true);
  });

  it("길 ②: 상품 공유 링크로 들어와 사면 링크를 만든 회원이 구매 금액의 10%를 광고비에서 받는다. 스위치를 끄면 주지 않는다", async () => {
    const { store, actor, get } = await withAd();
    await pay(store, actor("lee"));
    await core.me(store, actor("sharer")); // 가입하면 내 코드가 생긴다
    const code = get().users.sharer.partnerCode as string;
    const o = await core.buy(store, actor("lee"), "cream", 2, code); // 20만
    await core.resolveOrder(store, actor("shop"), o.orderId, "completed");
    expect((await core.me(store, actor("sharer"))).balance).toBe(20_000);
    // 내 링크로 내가 사면 세지 않는다. 링크 없이 사도 주지 않는다 (산 회원의 소개자에게는 가지 않는다)
    await core.registerReferral(store, actor("lee"), "PARTNER1");
    const mine = await core.buy(store, actor("lee"), "rice", 1, get().users.lee.partnerCode);
    await core.resolveOrder(store, actor("shop"), mine.orderId, "completed");
    expect((await core.me(store, actor("partner"))).balance).toBe(0);
    await core.setConfig(store, admin(actor), { adBuyTrack: false });
    const o2 = await core.buy(store, actor("lee"), "rice", 1, code);
    await core.resolveOrder(store, actor("shop"), o2.orderId, "completed");
    expect((await core.me(store, actor("sharer"))).balance).toBe(20_000);
    const home = await core.adminHome(store, admin(actor));
    expect(home.ads[0]).toMatchObject({ paid: 20_000, feePaid: 0, sales: 300_000 });
    expect(home.ads[0].events).toMatchObject({ order: 3 });
    expect(ledgerBalanced(get())).toBe(true);
  });

  it("추천 코드와 광고 코드를 둘 다 넣을 수 있고, 소개 감사 포인트는 그 광고 코드로 가입한 회원의 결제일 때만 광고비에서 준다", async () => {
    const { store, actor, ad, get } = await withAd();
    // 광고 코드 없이 추천 코드만: 회사 부담
    await core.registerReferral(store, actor("lee"), "PARTNER1");
    await pay(store, actor("lee"));
    let home = await core.adminHome(store, admin(actor));
    expect(home.summary).toMatchObject({ referralFees: 50_000, referralFeesFromAds: 0 });
    // 둘 다: 광고비에서
    await core.registerReferral(store, actor("kim"), ad.code);
    await core.me(store, actor("p2")); // 다른 소개자 (첫 소개는 바로 초록불)
    const p2 = get().users.p2.partnerCode as string;
    await core.registerReferral(store, actor("kim"), p2);
    await expect(core.registerReferral(store, actor("kim"), ad.code)).rejects.toMatchObject({ code: "CONFLICT" });
    await expect(core.registerReferral(store, actor("kim"), "PARTNER1")).rejects.toMatchObject({ code: "CONFLICT" });
    expect(await core.me(store, actor("kim"))).toMatchObject({ hasPartnerCode: true, hasAdCode: true, adPending: 30_000 });
    await pay(store, actor("kim"));
    home = await core.adminHome(store, admin(actor));
    expect(home.ads[0]).toMatchObject({ feePaid: 50_000, pending: 30_000 });
    expect(home.summary).toMatchObject({ referralFees: 100_000, referralFeesFromAds: 50_000 });
    // 광고 코드는 가입하고 7일 안에만 (결제한 뒤여도 됨)
    expect((await core.me(store, actor("lee"))).canAdCode).toBe(true);
    get().users.old = { name: "old", email: "old@x.kr", totalPoints: 0, createdAt: Date.now() - 8 * 86_400_000 };
    expect((await core.me(store, actor("old"))).canAdCode).toBe(false);
    await expect(core.registerReferral(store, actor("old"), ad.code)).rejects.toMatchObject({ code: "INVALID_INPUT" });
    await core.registerReferral(store, actor("lee"), ad.code);
    expect(ledgerBalanced(get())).toBe(true);
  });

  it("주는 금액은 광고비 한도를 넘지 않는다. 「끝날 때 주지 않음」 계약은 목표를 못 채우면 잠긴 가입 포인트가 사라지고 광고비 전액이 돌아온다", async () => {
    const { store, actor, ad, get } = await withAd({ budget: 100_000, sharePercent: 80, signupAmount: 50_000, exposureTarget: 99, payOnEnd: false });
    await core.registerReferral(store, actor("a1"), ad.code);
    await core.registerReferral(store, actor("a2"), ad.code); // 한도 8만 가운데 3만만 남음
    expect((await core.me(store, actor("a2"))).adPending).toBe(30_000);
    await core.registerReferral(store, actor("a3"), ad.code);
    expect((await core.me(store, actor("a3"))).adPending).toBe(0);
    expect(await core.endAd(store, admin(actor), ad.id)).toEqual({ refund: 100_000 });
    expect(get().users.shop.supplierPoints).toBe(1_000_000);
    expect(await core.me(store, actor("a1"))).toMatchObject({ adPending: 0, balance: 0 });
    await expect(core.registerReferral(store, actor("a4"), ad.code)).rejects.toMatchObject({ code: "NOT_FOUND" });
    expect(ledgerBalanced(get())).toBe(true);
  });

  it("「끝날 때 그대로 줌」 계약(처음 값)은 광고 기간이 지나면 목표와 상관없이 가입 포인트가 풀리고, 남은 광고비만 돌아온다", async () => {
    let now = Date.UTC(2026, 11, 1);
    core.setClock(() => now);
    try {
      const { store, actor, ad, get } = await withAd({ budget: 100_000, signupAmount: 30_000, exposureTarget: 99, periodDays: 7 });
      await core.registerReferral(store, actor("a1"), ad.code);
      now += 6 * 86_400_000;
      expect(await core.dispatch(store, actor("a1"), "me", {})).toMatchObject({ adPending: 30_000, balance: 0 });
      now += 2 * 86_400_000; // 기간이 지남 — 화면을 열 때 끝난다
      expect(await core.dispatch(store, actor("a1"), "me", {})).toMatchObject({ adPending: 0, balance: 30_000 });
      const home = await core.adminHome(store, admin(actor));
      expect(home.ads[0]).toMatchObject({ status: "ended", payOnEnd: true, refunded: 70_000, paid: 30_000, pending: 0 });
      expect(get().users.shop.supplierPoints).toBe(970_000);
      expect(ledgerBalanced(get())).toBe(true);
    } finally {
      core.setClock(null);
    }
  });

  it("광고의 단계를 따로 적는다: 노출 · 누름 · 머묾 · 상품 자세히 · 사기 · 주문", async () => {
    const { store, actor, ad } = await withAd();
    await core.adView(store, actor("kim"), ad.id);
    for (const kind of ["click", "dwell", "detail", "cart", "cart"]) await core.adEvent(store, actor("kim"), ad.id, kind, "cream");
    await expect(core.adEvent(store, actor("kim"), ad.id, "order", "cream")).rejects.toMatchObject({ code: "INVALID_INPUT" });
    await pay(store, actor("kim"));
    await core.buy(store, actor("kim"), "cream", 1);
    expect((await core.adminHome(store, admin(actor))).ads[0].events).toEqual({ view: 1, click: 1, dwell: 1, detail: 1, cart: 2, order: 1 });
  });

  it("회원마다 추천 코드가 겹치지 않는다 (300명)", async () => {
    const { store, actor, get } = setup();
    for (let i = 0; i < 300; i++) await core.me(store, actor(`m${i}`));
    const codes = Object.values(get().users).map((u) => u.partnerCode).filter(Boolean);
    expect(new Set(codes).size).toBe(codes.length);
  });
});
