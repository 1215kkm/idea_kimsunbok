"use client";

import Link from "next/link";
import { Suspense, useCallback, useEffect, useState } from "react";
import { useSearchParams } from "next/navigation";
import { market, marketErrorMessage, won } from "@/lib/market-client";
import type { ProductView } from "@/lib/market-core";
import { CATEGORIES, isCategoryId } from "@/lib/business-model";
import { Card, Help, Loading, Notice, PageShell, btnLine, btnPrimary, useMe } from "@/components/Ui";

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

  const buy = async (p: ProductView) => {
    if (busy) return;
    setBusy(true);
    setMsg(null);
    try {
      const r = await market<{ total: number; newBalance: number }>(user, "buy", { productId: p.id, qty: qty[p.id] || 1 });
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
      {msg && <Notice tone={msg.tone}>{msg.text}</Notice>}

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
        <div className="grid gap-3 sm:grid-cols-2">
          {list.map((p) => {
            const n = qty[p.id] || 1;
            const total = p.price * n;
            const soldOut = p.stock < 1;
            const blocked = total > usable;
            return (
              <div key={p.id} className="rounded-2xl border p-4" style={{ background: "var(--card-bg)", borderColor: "var(--card-border)" }}>
                <div className="text-base font-bold leading-6">{p.name}</div>
                <Help>{p.supplierName}{p.desc ? ` · ${p.desc}` : ""}</Help>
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
