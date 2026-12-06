"use client";

import { useCallback, useEffect, useState, type ReactNode } from "react";
import { useAuth } from "@/contexts/AuthContext";
import AdminIcon from "@/components/admin/AdminIcon";
import { useAdmin } from "@/components/admin/AdminContext";
import { market, marketErrorMessage } from "@/lib/market-client";
import type { AdminHome, RefundView } from "@/lib/market-core";
import { EXPENSE_ACCOUNTS } from "@/lib/business-model";

export const fmt = (n: number) => Math.round(n).toLocaleString("ko-KR");
export const day = (t: number) => (t ? new Date(t).toLocaleDateString("ko-KR", { year: "numeric", month: "2-digit", day: "2-digit" }) : "—");

export const kindLabel = (r: RefundView) =>
  r.kind === "unused" ? "안 쓴 금액 환불" : r.kind === "ad_cash" ? `소개 감사 포인트 ${fmt(r.amount)}P · ${r.mode === "invoice" ? "세금계산서" : "원천징수 뒤"}` : "캐시백";
export const accountLabel = (r: RefundView) => (r.expense ? EXPENSE_ACCOUNTS[r.expense] : "결제 취소");

/** 지금 규칙(버전 3)의 관리자 자료 한 벌. 관리자 메뉴가 모두 이것 하나를 읽는다. */
export function useAdminHome() {
  const { user } = useAuth();
  const { refreshBadges } = useAdmin();
  const [home, setHome] = useState<AdminHome | null>(null);
  const [error, setError] = useState("");
  const [note, setNote] = useState("");
  const [busy, setBusy] = useState("");

  const load = useCallback(async () => {
    if (!user) return;
    try {
      setHome(await market<AdminHome>(user, "adminHome"));
      setError("");
    } catch (err) {
      setError(marketErrorMessage(err));
    }
  }, [user]);

  useEffect(() => {
    // eslint-disable-next-line react-hooks/set-state-in-effect
    load();
  }, [load]);

  const run = async (key: string, op: Parameters<typeof market>[1], args: Record<string, unknown>, okText: string) => {
    if (busy || !user) return;
    setBusy(key);
    setError("");
    setNote("");
    try {
      await market(user, op, args);
      setNote(okText);
      await load();
      refreshBadges();
    } catch (err) {
      setError(marketErrorMessage(err));
    } finally {
      setBusy("");
    }
  };

  const messages: ReactNode = (
    <>
      {error && (
        <div className="ad-callout error" role="alert" style={{ marginTop: 0, marginBottom: "var(--ad-sp-lg)" }}>
          <AdminIcon name="alert" />
          <div>{error}</div>
        </div>
      )}
      {note && (
        <div className="ad-callout" role="status" style={{ marginTop: 0, marginBottom: "var(--ad-sp-lg)" }}>
          <AdminIcon name="shield" />
          <div>{note}</div>
        </div>
      )}
    </>
  );

  return { home, load, run, busy, messages };
}

/** 「지금」과 「옛 기록」을 나누는 탭 */
export function AdminTabs<K extends string>({ tabs, active, onChange }: { tabs: Array<{ key: K; label: string; count?: number }>; active: K; onChange: (k: K) => void }) {
  return (
    <div className="ad-tabs" role="tablist" style={{ flexWrap: "wrap" }}>
      {tabs.map((t) => (
        <button key={t.key} type="button" role="tab" aria-selected={active === t.key} className={active === t.key ? "active" : undefined} onClick={() => onChange(t.key)}>
          {t.label}
          {typeof t.count === "number" && <span className="ad-n">{t.count}</span>}
        </button>
      ))}
    </div>
  );
}

export function LoadingCard() {
  return <div className="ad-card"><p className="ad-muted">불러오는 중…</p></div>;
}
