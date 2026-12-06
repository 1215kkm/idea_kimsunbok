"use client";

import { useCallback, useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import { useAuth } from "@/contexts/AuthContext";
import { market, marketErrorMessage, won } from "@/lib/market-client";
import type { ProductView, SupplierHome } from "@/lib/market-core";
import { CATEGORIES, STOCKOUT_COMP_PERCENT, categoryName } from "@/lib/business-model";
import { Card, Help, Loading, Notice, PageShell, SectionTitle, btnLine, btnPrimary, fmtDate, inputCls } from "@/components/Ui";

interface Form {
  id: string;
  supplierUid: string;
  name: string;
  desc: string;
  categoryId: string;
  price: string;
  stock: string;
  proposed: string;
  active: boolean;
}

const emptyForm = (supplierUid = ""): Form => ({ id: "", supplierUid, name: "", desc: "", categoryId: CATEGORIES[0].id, price: "", stock: "", proposed: "", active: true });
const toInt = (s: string) => parseInt(s.replace(/[^0-9]/g, ""), 10);

export default function SupplierPage() {
  const { user, loading } = useAuth();
  const router = useRouter();
  const [home, setHome] = useState<SupplierHome | null>(null);
  const [denied, setDenied] = useState("");
  const [form, setForm] = useState<Form>(emptyForm());
  const [busy, setBusy] = useState("");
  const [msg, setMsg] = useState<{ tone: "ok" | "error"; text: string } | null>(null);

  useEffect(() => {
    if (!loading && !user) router.push("/");
  }, [user, loading, router]);

  const load = useCallback(async () => {
    if (!user) return;
    try {
      const h = await market<SupplierHome>(user, "supplierHome");
      setHome(h);
      setForm((f) => (f.supplierUid || h.isSupplier ? f : { ...f, supplierUid: h.suppliers[0]?.uid || "" }));
    } catch (err) {
      setDenied(marketErrorMessage(err));
    }
  }, [user]);

  useEffect(() => {
    load();
  }, [load]);

  if (!user || (!home && !denied)) return <PageShell title="업체 페이지"><Loading /></PageShell>;
  if (!home) return <PageShell title="업체 페이지"><Notice tone="warn">{denied} 업체 등록은 관리자에게 요청해 주세요.</Notice></PageShell>;

  const save = async () => {
    if (busy) return;
    setBusy("save");
    setMsg(null);
    try {
      await market(user, "saveProduct", {
        id: form.id || undefined,
        supplierUid: form.supplierUid,
        name: form.name,
        desc: form.desc,
        categoryId: form.categoryId,
        price: toInt(form.price),
        stock: toInt(form.stock),
        proposedSupplyPrice: form.proposed ? toInt(form.proposed) : null,
        active: form.active,
      });
      setMsg({ tone: "ok", text: form.id ? `${form.name}을(를) 고쳤습니다.` : `${form.name}을(를) 올렸습니다. 관리자가 공급가를 정하면 고객에게 보입니다.` });
      setForm(emptyForm(form.supplierUid));
      await load();
    } catch (err) {
      setMsg({ tone: "error", text: marketErrorMessage(err) });
    } finally {
      setBusy("");
    }
  };

  const edit = (p: ProductView) => {
    setForm({
      id: p.id, supplierUid: p.supplierUid, name: p.name, desc: p.desc, categoryId: p.categoryId,
      price: String(p.price), stock: String(p.stock), proposed: p.proposedSupplyPrice != null ? String(p.proposedSupplyPrice) : "", active: p.active,
    });
    setMsg(null);
    window.scrollTo({ top: 0, behavior: "smooth" });
  };

  const resolve = async (orderId: string, result: "completed" | "stockout") => {
    if (busy) return;
    setBusy(orderId + result);
    setMsg(null);
    try {
      const r = await market<{ refund: number; compensation: number }>(user, "resolveOrder", { orderId, result });
      setMsg({
        tone: "ok",
        text: result === "completed"
          ? "제공 완료로 처리했습니다. 공급가만큼 적립금에 더했습니다."
          : `재고 없음으로 처리했습니다. 고객에게 ${won(r.refund)}를 돌려주었고${r.compensation ? `, 적립금에서 ${won(r.compensation)}를 빼서 보상했습니다.` : " 적립금 차감은 꺼져 있습니다."}`,
      });
      await load();
    } catch (err) {
      setMsg({ tone: "error", text: marketErrorMessage(err) });
    } finally {
      setBusy("");
    }
  };

  const pending = home.orders.filter((o) => o.status === "ordered");
  const done = home.orders.filter((o) => o.status !== "ordered");

  return (
    <PageShell title="업체 페이지" sub={home.isSupplier ? home.supplierName : "관리자 보기 · 모든 업체"} wide>
      {msg && <Notice tone={msg.tone}>{msg.text}</Notice>}

      <div className="grid gap-4 lg:grid-cols-2">
        <div>
          <Card>
            <div className="text-sm font-bold">{home.isSupplier ? "내 적립금" : "업체 적립금 합계"}</div>
            <div className="mt-1 text-3xl font-black text-[#3B4CCA]">{won(home.supplierPoints)}</div>
            <Help className="mt-1">
              주문을 「제공 완료」로 처리하면 공급가만큼 쌓입니다.{" "}
              {home.stockoutPenaltyEnabled
                ? `「재고 없음」이면 주문 금액의 ${STOCKOUT_COMP_PERCENT}%를 여기서 빼서 고객에게 줍니다.`
                : "「재고 없음」 차감은 지금 꺼져 있습니다."}
            </Help>
          </Card>

          {home.ads.length > 0 && (
            <Card>
              <SectionTitle>건 광고 {home.ads.length}건</SectionTitle>
              <ul className="space-y-2 text-sm">
                {home.ads.map((a) => (
                  <li key={a.id} className="rounded-xl border p-3" style={{ borderColor: "var(--card-border)" }}>
                    <b>{a.title}</b> · 광고 코드 <b>{a.code}</b> · {a.status === "ended" ? "끝남" : a.activated ? "목표 달성" : "진행 중"}
                    <div>광고비 {a.budget.toLocaleString()}원 (적립금에서 뺌) · 회원 몫 {a.sharePercent}% = {won(a.pool)} · 남은 한도 {won(a.remaining)}</div>
                    <div>노출 {a.exposures.toLocaleString()} / {a.exposureTarget.toLocaleString()}회 · 판매 {a.sales.toLocaleString()} / {a.salesTarget.toLocaleString()}원</div>
                    <div>누름 {a.events.click.toLocaleString()} · 머묾 {a.events.dwell.toLocaleString()} · 자세히 {a.events.detail.toLocaleString()} · 담기 {a.events.cart.toLocaleString()} · 주문 {a.events.order.toLocaleString()}</div>
                    {a.status === "ended" && <div>돌려받은 광고비 {won(a.refunded)}</div>}
                  </li>
                ))}
              </ul>
              <Help className="mt-2">광고를 걸거나 끝내려면 담당자에게 말씀해 주세요. 끝내면 남은 광고비가 적립금으로 돌아옵니다.</Help>
            </Card>
          )}

          <Card>
            <SectionTitle>{form.id ? "상품 고치기" : "상품 올리기"}</SectionTitle>
            <div className="grid gap-2">
              {!home.isSupplier && !form.id && (
                <label className="text-xs font-bold" style={{ color: "var(--text-muted)" }}>업체
                  <select value={form.supplierUid} onChange={(e) => setForm({ ...form, supplierUid: e.target.value })} className={`${inputCls} mt-1`}>
                    {home.suppliers.length === 0 && <option value="">등록된 업체 없음</option>}
                    {home.suppliers.map((s) => <option key={s.uid} value={s.uid}>{s.name}</option>)}
                  </select>
                </label>
              )}
              <label className="text-xs font-bold" style={{ color: "var(--text-muted)" }}>이름
                <input value={form.name} onChange={(e) => setForm({ ...form, name: e.target.value })} className={`${inputCls} mt-1`} maxLength={60} />
              </label>
              <label className="text-xs font-bold" style={{ color: "var(--text-muted)" }}>종목
                <select value={form.categoryId} onChange={(e) => setForm({ ...form, categoryId: e.target.value })} className={`${inputCls} mt-1`}>
                  {CATEGORIES.map((c) => <option key={c.id} value={c.id}>{c.name}</option>)}
                </select>
              </label>
              <div className="grid grid-cols-2 gap-2">
                <label className="text-xs font-bold" style={{ color: "var(--text-muted)" }}>판매가 (P)
                  <input inputMode="numeric" value={form.price} onChange={(e) => setForm({ ...form, price: e.target.value })} className={`${inputCls} mt-1`} />
                </label>
                <label className="text-xs font-bold" style={{ color: "var(--text-muted)" }}>재고 수량
                  <input inputMode="numeric" value={form.stock} onChange={(e) => setForm({ ...form, stock: e.target.value })} className={`${inputCls} mt-1`} />
                </label>
              </div>
              <label className="text-xs font-bold" style={{ color: "var(--text-muted)" }}>희망 공급가 (P) · 확정은 관리자가 합니다
                <input inputMode="numeric" value={form.proposed} onChange={(e) => setForm({ ...form, proposed: e.target.value })} className={`${inputCls} mt-1`} />
              </label>
              <label className="text-xs font-bold" style={{ color: "var(--text-muted)" }}>설명
                <input value={form.desc} onChange={(e) => setForm({ ...form, desc: e.target.value })} className={`${inputCls} mt-1`} maxLength={300} />
              </label>
              <label className="flex min-h-11 items-center gap-2 text-sm font-bold">
                <input type="checkbox" checked={form.active} onChange={(e) => setForm({ ...form, active: e.target.checked })} className="h-5 w-5 accent-[#3B4CCA]" />
                판매 중으로 올리기
              </label>
              <div className="flex gap-2">
                <button type="button" onClick={save} disabled={!!busy || !form.name.trim() || !form.price || form.stock === ""} className={`${btnPrimary} flex-1`}>
                  {busy === "save" ? "저장 중…" : form.id ? "고친 내용 저장" : "상품 올리기"}
                </button>
                {form.id && <button type="button" onClick={() => setForm(emptyForm(form.supplierUid))} className={btnLine} style={{ borderColor: "var(--input-border)" }}>새로 쓰기</button>}
              </div>
            </div>
          </Card>
        </div>

        <div>
          <Card>
            <SectionTitle>처리할 주문 {pending.length}건</SectionTitle>
            {pending.length === 0 ? <Help>기다리는 주문이 없습니다.</Help> : (
              <ul className="grid gap-3">
                {pending.map((o) => (
                  <li key={o.id} className="rounded-xl border p-3" style={{ borderColor: "var(--card-border)" }}>
                    <div className="text-sm font-bold">{o.productName} × {o.qty}</div>
                    <Help>{fmtDate(o.createdAt)} · {o.buyerName} · 판매가 {won(o.total)} · 공급가 {won(o.supplyTotal || 0)}</Help>
                    <div className="mt-2 grid grid-cols-2 gap-2">
                      <button type="button" disabled={!!busy} onClick={() => resolve(o.id, "completed")} className={btnPrimary}>{busy === o.id + "completed" ? "처리 중…" : "제공 완료"}</button>
                      <button type="button" disabled={!!busy} onClick={() => resolve(o.id, "stockout")} className={btnLine} style={{ borderColor: "var(--danger)", color: "var(--danger)" }}>{busy === o.id + "stockout" ? "처리 중…" : "재고 없음"}</button>
                    </div>
                  </li>
                ))}
              </ul>
            )}
          </Card>

          <Card>
            <SectionTitle>올린 상품 {home.products.length}개</SectionTitle>
            {home.products.length === 0 ? <Help>아직 올린 상품이 없습니다.</Help> : (
              <ul className="dl-list">
                {home.products.map((p) => (
                  <li key={p.id} className="flex items-center justify-between gap-3 py-2.5">
                    <div className="min-w-0">
                      <div className="truncate text-sm font-bold">{p.name}</div>
                      <Help>
                        {categoryName(p.categoryId)} · 판매가 {won(p.price)} · 공급가 {p.supplyPrice == null ? "미정(판매 대기)" : won(p.supplyPrice)} · 재고 {p.stock}
                        {!p.active && " · 판매 중지"}
                      </Help>
                    </div>
                    <button type="button" onClick={() => edit(p)} className={`${btnLine} shrink-0`} style={{ borderColor: "var(--input-border)" }}>고치기</button>
                  </li>
                ))}
              </ul>
            )}
          </Card>

          {done.length > 0 && (
            <Card>
              <SectionTitle>처리한 주문</SectionTitle>
              <ul className="dl-list">
                {done.slice(0, 20).map((o) => (
                  <li key={o.id} className="flex items-center justify-between gap-3 py-2.5">
                    <div className="min-w-0">
                      <div className="truncate text-sm font-bold">{o.productName} × {o.qty}</div>
                      <Help>{fmtDate(o.createdAt)} · {o.buyerName}</Help>
                    </div>
                    <div className="shrink-0 text-right text-sm font-bold" style={{ color: o.status === "completed" ? "var(--success)" : "var(--danger)" }}>
                      {o.status === "completed" ? `+${won(o.supplyTotal || 0)}` : o.compensation ? `−${won(o.compensation)}` : "재고 없음"}
                    </div>
                  </li>
                ))}
              </ul>
            </Card>
          )}
        </div>
      </div>
    </PageShell>
  );
}
