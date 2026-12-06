"use client";

import Link from "next/link";
import { Suspense, useCallback, useEffect, useRef, useState } from "react";
import { useSearchParams } from "next/navigation";
import { market, marketErrorMessage, won } from "@/lib/market-client";
import type { ProductView, PublicAd } from "@/lib/market-core";
import { CATEGORIES, SHARE_LINK_DAYS, isCategoryId } from "@/lib/business-model";
import { SectionTitle, Card, Help, Loading, Notice, PageShell, btnLine, btnPrimary, useMe } from "@/components/Ui";

const SHARE_KEY = "daland-share";
const CART_KEY = "daland-cart";
/** 공유 링크로 들어온 기록: 링크를 만든 회원의 코드와 링크에 적힌 상품 (7일 안) */
function savedShare(): { code: string; productId: string } | null {
  try {
    const s = JSON.parse(localStorage.getItem(SHARE_KEY) || "null");
    if (s && s.productId && Date.now() - s.at < SHARE_LINK_DAYS * 86_400_000) return { code: String(s.code), productId: String(s.productId) };
  } catch { /* 무시 */ }
  return null;
}

function ShopInner() {
  const { user, me, reload, error } = useMe();
  const params = useSearchParams();
  const initial = params.get("c");
  const [cat, setCat] = useState<string>(isCategoryId(initial) ? initial : CATEGORIES[0].id);
  const [products, setProducts] = useState<ProductView[] | null>(null);
  const [qty, setQty] = useState<Record<string, number>>({});
  const [confirmId, setConfirmId] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState<{ tone: "ok" | "error"; text: string } | null>(null);
  const [ads, setAds] = useState<PublicAd[]>([]);
  const [openId, setOpenId] = useState<string | null>(null);
  const [copied, setCopied] = useState<string | null>(null);
  const [cart, setCart] = useState<Record<string, number>>({});
  const [cartAsk, setCartAsk] = useState(false);

  // 장바구니는 이 기기에 남긴다
  useEffect(() => {
    try {
      const c = JSON.parse(localStorage.getItem(CART_KEY) || "{}");
      if (c && typeof c === "object") setCart(c);
    } catch { /* 무시 */ }
  }, []);
  const saveCart = (c: Record<string, number>) => {
    setCart(c);
    setCartAsk(false);
    try { localStorage.setItem(CART_KEY, JSON.stringify(c)); } catch { /* 무시 */ }
  };
  const sharedProduct = params.get("p");
  const sharedBy = params.get("s");
  const jumped = useRef(false);

  // 상품 공유 링크로 들어왔으면 누구의 링크인지 이 기기에 7일 동안 적어 둔다 (로그인 전이어도 남는다)
  useEffect(() => {
    if (!sharedProduct || !sharedBy || !/^[A-Za-z0-9]{4,12}$/.test(sharedBy)) return;
    try { localStorage.setItem(SHARE_KEY, JSON.stringify({ code: sharedBy.toUpperCase(), productId: sharedProduct, at: Date.now() })); } catch { /* 무시 */ }
  }, [sharedProduct, sharedBy]);

  // 광고의 단계 기록 (누름 · 머묾 · 상품 자세히 · 사기). 기록이 빠져도 화면은 그대로 둔다.
  const track = useCallback((adId: string, kind: "click" | "dwell" | "detail" | "cart", productId = "") => {
    if (user) market(user, "adEvent", { id: adId, kind, productId }).catch(() => {});
  }, [user]);

  // 광고가 보인 채로 10초 머물면 「머묾」 1회
  useEffect(() => {
    if (!ads.length) return;
    const t = setTimeout(() => ads.forEach((a) => track(a.id, "dwell")), 10_000);
    return () => clearTimeout(t);
  }, [ads, track]);

  // 공유 링크로 들어왔으면 그 상품의 종목을 열고 자세히를 펼친다 (한 번만)
  useEffect(() => {
    if (jumped.current || !sharedProduct || !products) return;
    const p = products.find((x) => x.id === sharedProduct);
    if (!p) return;
    jumped.current = true;
    setCat(p.categoryId);
    setOpenId(p.id);
  }, [products, sharedProduct]);

  // 진행 중인 계약 업체 광고를 보여 주고, 보였다는 것을 한 번씩 적는다 (한 회원 하루 한 번만 세어진다)
  useEffect(() => {
    if (!user) return;
    let off = false;
    market<PublicAd[]>(user, "listAds")
      .then((list) => {
        if (off) return;
        setAds(list);
        list.forEach((a) => { market(user, "adView", { id: a.id }).catch(() => {}); });
      })
      .catch(() => {});
    return () => { off = true; };
  }, [user]);

  const loadProducts = useCallback(async () => {
    if (!user) return;
    try {
      setProducts(await market<ProductView[]>(user, "listProducts"));
    } catch (err) {
      setProducts([]);
      setMsg({ tone: "error", text: marketErrorMessage(err) });
    }
  }, [user]);

  useEffect(() => {
    loadProducts();
  }, [loadProducts]);

  if (!user || !me) return <PageShell title="쇼핑">{error ? <Notice tone="error">{error}</Notice> : <Loading />}</PageShell>;

  const current = me.categories.find((c) => c.id === cat)!;
  const usable = current.remaining === null ? me.balance : Math.min(current.remaining, me.balance);
  const list = (products || []).filter((p) => p.categoryId === cat);

  const shareLink = (p: ProductView) => `${window.location.origin}${window.location.pathname}?c=${p.categoryId}&p=${p.id}&s=${me.partnerCode}`;

  // 공유 링크로 들어왔으면 그 링크의 상품과 같은 업체의 상품은 모두 링크를 만든 회원의 것으로 센다
  const sharerFor = (p: ProductView): string | undefined => {
    const sh = savedShare();
    const from = sh ? (products || []).find((x) => x.id === sh.productId) : undefined;
    return sh && from && from.supplierUid === p.supplierUid ? sh.code : undefined;
  };

  const cartLines = Object.entries(cart)
    .map(([id, n]) => ({ p: (products || []).find((x) => x.id === id), n }))
    .filter((l): l is { p: ProductView; n: number } => !!l.p && l.n > 0);
  const cartTotal = cartLines.reduce((a, l) => a + l.p.price * l.n, 0);

  const addToCart = (p: ProductView, n: number) => {
    const next = Math.min(p.stock, (cart[p.id] || 0) + n);
    saveCart({ ...cart, [p.id]: next });
    setMsg({ tone: "ok", text: `${p.name} ${n}개를 장바구니에 담았습니다. 장바구니에 ${next}개.` });
    const ad = ads.find((a) => a.supplierUid === p.supplierUid);
    if (ad) track(ad.id, "cart", p.id);
  };

  // 장바구니 주문: 상품마다 차례로 주문한다. 안 된 상품은 까닭과 함께 장바구니에 남긴다.
  const orderCart = async () => {
    if (busy) return;
    setBusy(true);
    setMsg(null);
    const left: Record<string, number> = {};
    const fails: string[] = [];
    let done = 0;
    let spent = 0;
    for (const l of cartLines) {
      try {
        const r = await market<{ total: number }>(user, "buy", { productId: l.p.id, qty: l.n, sharer: sharerFor(l.p) });
        done += 1;
        spent += r.total;
      } catch (err) {
        left[l.p.id] = l.n;
        fails.push(`${l.p.name}: ${marketErrorMessage(err)}`);
      }
    }
    saveCart(left);
    setMsg(fails.length
      ? { tone: "error", text: `${done}가지를 ${won(spent)}에 주문했고, ${fails.length}가지는 주문하지 못해 장바구니에 남겼습니다. ${fails.join(" / ")}` }
      : { tone: "ok", text: `장바구니의 ${done}가지를 ${won(spent)}에 주문했습니다.` });
    await Promise.all([reload(), loadProducts()]);
    setBusy(false);
  };

  const buy = async (p: ProductView) => {
    if (busy) return;
    setBusy(true);
    setMsg(null);
    try {
      const r = await market<{ total: number; newBalance: number }>(user, "buy", { productId: p.id, qty: qty[p.id] || 1, sharer: sharerFor(p) });
      setMsg({ tone: "ok", text: `${p.name} ${qty[p.id] || 1}개를 ${won(r.total)}에 주문했습니다. 남은 잔액 ${won(r.newBalance)}.` });
      setConfirmId(null);
      setQty((q) => ({ ...q, [p.id]: 1 }));
      await Promise.all([reload(), loadProducts()]);
    } catch (err) {
      setMsg({ tone: "error", text: marketErrorMessage(err) });
    } finally {
      setBusy(false);
    }
  };

  return (
    <PageShell title="쇼핑" sub={`잔액 ${won(me.balance)} · 계약 업체의 상품과 서비스`}>
      {ads.length > 0 && (
        <Card>
          <SectionTitle>계약 업체 광고 {ads.length}건</SectionTitle>
          <ul className="space-y-2 text-sm">
            {ads.map((a) => (
              <li key={a.id} className="rounded-xl border p-3" style={{ borderColor: "var(--card-border)" }}>
                <b>{a.title}</b> <span style={{ color: "var(--text-muted)" }}>· {a.supplierName}</span>
                {a.signupOn && a.signupAmount > 0 && (
                  <div>
                    새로 가입하는 분이 광고 코드 <b>{a.code}</b>를 넣으면 {won(a.signupAmount)}를 받습니다.{" "}
                    {a.activated ? "바로 쓸 수 있습니다." : "이 광고가 노출 · 판매 목표를 채우거나, 계약에 따라 광고 기간이 끝난 뒤부터 쓸 수 있습니다."}
                  </div>
                )}
                {a.buyOn && a.buyPercent > 0 && <div>이 업체 상품의 「공유 링크」를 보내고, 받은 분이 그 링크로 들어와 사면 구매 금액의 {a.buyPercent}%를 받습니다.</div>}
                <button type="button" className={`${btnLine} mt-2`} style={{ borderColor: "var(--input-border)" }}
                  onClick={() => {
                    track(a.id, "click");
                    const first = (products || []).find((p) => p.supplierUid === a.supplierUid);
                    if (first) { setCat(first.categoryId); setConfirmId(null); document.getElementById("shop-list")?.scrollIntoView({ behavior: "smooth" }); }
                  }}>
                  이 업체 상품 보기
                </button>
              </li>
            ))}
          </ul>
          <Help className="mt-2">포인트는 업체가 건 광고비 한도 안에서만 나갑니다. 광고비가 다 쓰이면 끝납니다.</Help>
        </Card>
      )}
      {msg && <Notice tone={msg.tone}>{msg.text}</Notice>}

      {cartLines.length > 0 && (
        <Card>
          <SectionTitle>장바구니 {cartLines.length}가지</SectionTitle>
          <ul className="space-y-2 text-sm">
            {cartLines.map((l) => (
              <li key={l.p.id} className="flex items-center justify-between gap-2">
                <span className="min-w-0"><b>{l.p.name}</b> × {l.n}<span style={{ color: "var(--text-muted)" }}> · {won(l.p.price * l.n)}</span></span>
                <button type="button" className="min-h-11 shrink-0 px-2 text-sm font-bold underline" disabled={busy} onClick={() => { const c = { ...cart }; delete c[l.p.id]; saveCart(c); }}>빼기</button>
              </li>
            ))}
          </ul>
          <div className="mt-2 flex items-baseline justify-between border-t pt-2 text-sm" style={{ borderColor: "var(--card-border)" }}>
            <b>합계</b><b className="text-lg">{won(cartTotal)}</b>
          </div>
          {cartTotal > me.balance && <Help className="mt-1">잔액이 {won(cartTotal - me.balance)} 모자랍니다. 상품을 빼거나 포인트를 채워 주세요.</Help>}
          {cartAsk ? (
            <div className="mt-3 flex gap-2">
              <button type="button" onClick={orderCart} disabled={busy} className={`${btnPrimary} flex-1`}>{busy ? "주문 중…" : `${won(cartTotal)} 결제`}</button>
              <button type="button" onClick={() => setCartAsk(false)} disabled={busy} className={btnLine} style={{ borderColor: "var(--input-border)" }}>취소</button>
            </div>
          ) : (
            <button type="button" onClick={() => setCartAsk(true)} disabled={busy || cartTotal > me.balance} className={`${btnPrimary} mt-3 w-full`}>장바구니 주문하기</button>
          )}
          <Help className="mt-1">상품마다 차례로 주문합니다. 종목 한도나 재고 때문에 안 된 상품은 까닭과 함께 장바구니에 남습니다.</Help>
        </Card>
      )}

      {/* 종목 고르기 */}
      <div className="mb-4 grid grid-cols-2 gap-2 sm:grid-cols-3">
        {me.categories.map((c) => {
          const on = c.id === cat;
          return (
            <button
              key={c.id}
              type="button"
              onClick={() => { setCat(c.id); setConfirmId(null); }}
              aria-pressed={on}
              className={`min-h-14 rounded-xl border px-2 py-2 text-left text-sm font-bold leading-5 active:scale-95 ${on ? "border-[#3B4CCA] bg-[#3B4CCA] text-white" : ""}`}
              style={on ? undefined : { background: "var(--card-bg)", borderColor: "var(--card-border)" }}
            >
              {c.icon} {c.name}
            </button>
          );
        })}
      </div>

      <Card>
        <div className="text-sm font-bold">{current.icon} {current.name}에서 지금 쓸 수 있는 금액</div>
        <div className="mt-1 text-2xl font-black text-[#3B4CCA]">{won(usable)}</div>
        <Help className="mt-1">
          {current.cap === null
            ? "초기 가입자는 종목 한도 없이 잔액만큼 쓸 수 있습니다."
            : `이 종목 한도 ${won(current.cap)} 중 ${won(current.spent)}를 썼습니다. (${me.levelName} · ${me.capLabel})`}
        </Help>
        {me.balance === 0 && <Link href="/deposit" className={`${btnPrimary} mt-3`}>120 장보기 시작하러 가기</Link>}
      </Card>

      {products === null ? (
        <Loading />
      ) : list.length === 0 ? (
        <Card><Help>이 종목에는 아직 올라온 상품이 없습니다.</Help></Card>
      ) : (
        <div id="shop-list" className="grid gap-3 sm:grid-cols-2">
          {list.map((p) => {
            const ad = ads.find((a) => a.supplierUid === p.supplierUid);
            const open = openId === p.id;
            const link = shareLink(p);
            const n = qty[p.id] || 1;
            const total = p.price * n;
            const soldOut = p.stock < 1;
            const blocked = total > usable;
            return (
              <div key={p.id} className="rounded-2xl border p-4" style={{ background: "var(--card-bg)", borderColor: "var(--card-border)" }}>
                <div className="text-base font-bold leading-6">{p.name}</div>
                <Help>{p.supplierName}{ad ? " · 광고 중" : ""}</Help>
                <button type="button" aria-expanded={open} className="min-h-11 text-sm font-bold underline"
                  onClick={() => { setOpenId(open ? null : p.id); if (!open && ad) track(ad.id, "detail", p.id); }}>
                  {open ? "자세히 닫기" : "자세히 · 공유 링크"}
                </button>
                {open && (
                  <div className="rounded-xl p-3 text-sm" style={{ background: "var(--input-bg)" }}>
                    <div>{p.desc || "설명이 아직 없습니다."}</div>
                    <label className="mt-2 block text-xs font-bold" htmlFor={`share-${p.id}`} style={{ color: "var(--text-muted)" }}>이 상품의 내 공유 링크</label>
                    <input id={`share-${p.id}`} readOnly value={link} onFocus={(e) => e.currentTarget.select()} className="mt-1 w-full rounded-lg border px-2 py-2 text-xs" style={{ borderColor: "var(--input-border)", background: "var(--card-bg)" }} />
                    <button type="button" className={`${btnLine} mt-2 w-full`} style={{ borderColor: "var(--input-border)" }}
                      onClick={() => { navigator.clipboard?.writeText(link).then(() => setCopied(p.id), () => setCopied(null)); }}>
                      {copied === p.id ? "복사했습니다" : "공유 링크 복사"}
                    </button>
                    <Help className="mt-1">
                      {ad && ad.buyOn && ad.buyPercent > 0
                        ? `받은 분이 이 링크로 들어와 7일 안에 이 업체의 상품을 사면 구매 금액의 ${ad.buyPercent}%를 광고 포인트로 받습니다 (광고비 한도 안에서, 제공이 끝난 뒤).`
                        : "지금 이 업체가 건 광고가 없어 공유해도 포인트는 생기지 않습니다."}
                    </Help>
                  </div>
                )}
                <div className="mt-2 flex items-end justify-between">
                  <div className="text-xl font-black">{won(p.price)}</div>
                  <div className="text-xs font-bold" style={{ color: soldOut ? "var(--danger)" : "var(--text-muted)" }}>
                    {soldOut ? "재고 없음" : `재고 ${p.stock.toLocaleString()}개`}
                  </div>
                </div>

                {!soldOut && (
                  <div className="mt-3 flex items-center gap-2">
                    <div className="inline-flex items-center overflow-hidden rounded-xl border" style={{ borderColor: "var(--input-border)" }}>
                      <button type="button" aria-label="수량 줄이기" disabled={n <= 1} onClick={() => setQty((q) => ({ ...q, [p.id]: n - 1 }))} className="min-h-11 w-11 text-lg font-bold disabled:opacity-40">−</button>
                      <span className="w-10 text-center text-sm font-bold" aria-live="polite">{n}</span>
                      <button type="button" aria-label="수량 늘리기" disabled={n >= p.stock} onClick={() => setQty((q) => ({ ...q, [p.id]: n + 1 }))} className="min-h-11 w-11 text-lg font-bold disabled:opacity-40">+</button>
                    </div>
                    {confirmId === p.id ? (
                      <div className="flex flex-1 gap-2">
                        <button type="button" onClick={() => buy(p)} disabled={busy} className={`${btnPrimary} flex-1`}>{busy ? "주문 중…" : `${won(total)} 결제`}</button>
                        <button type="button" onClick={() => setConfirmId(null)} disabled={busy} className={btnLine} style={{ borderColor: "var(--input-border)" }}>취소</button>
                      </div>
                    ) : (
                      <button type="button" onClick={() => setConfirmId(p.id)} disabled={blocked} className={`${btnPrimary} flex-1`}>{won(total)} 사기</button>
                    )}
                  </div>
                )}
                {!soldOut && (
                  <button type="button" onClick={() => addToCart(p, n)} disabled={busy || (cart[p.id] || 0) >= p.stock} className={`${btnLine} mt-2 w-full`} style={{ borderColor: "var(--input-border)" }}>
                    장바구니에 담기{cart[p.id] ? ` (담긴 것 ${cart[p.id]}개)` : ""}
                  </button>
                )}
                {!soldOut && blocked && (
                  <Help className="mt-2">
                    {total > me.balance ? `잔액이 ${won(total - me.balance)} 모자랍니다.` : `이 종목 한도를 ${won(total - usable)} 넘습니다.`}
                  </Help>
                )}
              </div>
            );
          })}
        </div>
      )}
    </PageShell>
  );
}

export default function ShopPage() {
  return (
    <Suspense fallback={<PageShell title="쇼핑"><Loading /></PageShell>}>
      <ShopInner />
    </Suspense>
  );
}
