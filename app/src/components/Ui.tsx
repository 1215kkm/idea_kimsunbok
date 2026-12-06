"use client";

import { useCallback, useEffect, useState, type ReactNode } from "react";
import { useRouter } from "next/navigation";
import { useAuth } from "@/contexts/AuthContext";
import { market, marketErrorMessage } from "@/lib/market-client";
import type { MeView } from "@/lib/market-core";

/**
 * 새 화면들이 함께 쓰는 틀. 글자 크기를 네 단계로만 쓴다:
 *  화면 제목 20px · 묶음 제목 16px · 본문 14px · 도움말 12px (그보다 작은 글자는 쓰지 않는다)
 */

export function PageShell({ title, sub, children, wide }: { title: string; sub?: string; children: ReactNode; wide?: boolean }) {
  return (
    <div className="min-h-screen pb-28 lg:pb-10">
      <div className="dark-header border-b border-[#E8EAF0] bg-white/95 px-5 py-4 pl-16 pr-16 lg:px-6">
        <h1 className="text-xl font-black leading-7">{title}</h1>
        {sub && <p className="text-xs leading-5" style={{ color: "var(--text-muted)" }}>{sub}</p>}
      </div>
      <div className={`mx-auto px-4 py-5 ${wide ? "max-w-5xl" : "max-w-2xl"}`}>{children}</div>
    </div>
  );
}

export function Card({ children, className = "" }: { children: ReactNode; className?: string }) {
  return (
    <div
      className={`mb-4 rounded-2xl border p-4 ${className}`}
      style={{ background: "var(--card-bg)", borderColor: "var(--card-border)" }}
    >
      {children}
    </div>
  );
}

export function SectionTitle({ children, right }: { children: ReactNode; right?: ReactNode }) {
  return (
    <div className="mb-3 flex items-center justify-between gap-2">
      <h2 className="text-base font-bold leading-6">{children}</h2>
      {right}
    </div>
  );
}

export function Help({ children, className = "" }: { children: ReactNode; className?: string }) {
  return <p className={`text-xs leading-5 ${className}`} style={{ color: "var(--text-muted)" }}>{children}</p>;
}

const TONES = {
  info: { bg: "rgba(59,76,202,0.08)", border: "rgba(59,76,202,0.3)", color: "var(--primary)" },
  ok: { bg: "rgba(16,185,129,0.1)", border: "rgba(16,185,129,0.4)", color: "var(--success)" },
  warn: { bg: "rgba(255,184,0,0.14)", border: "rgba(224,168,0,0.6)", color: "var(--foreground)" },
  error: { bg: "rgba(239,68,68,0.08)", border: "rgba(239,68,68,0.4)", color: "var(--danger)" },
} as const;

export function Notice({ tone = "info", children }: { tone?: keyof typeof TONES; children: ReactNode }) {
  const t = TONES[tone];
  return (
    <div role={tone === "error" ? "alert" : "status"} className="mb-4 rounded-xl border px-4 py-3 text-sm font-bold leading-6" style={{ background: t.bg, borderColor: t.border, color: t.color }}>
      {children}
    </div>
  );
}

export { btnPrimary, btnLine, inputCls } from "@/lib/ui-classes";

/** 두 칸 스위치 — 켜진 쪽에 색 */
export function OnOff({ value, onChange, disabled, onLabel = "켜기", offLabel = "끄기" }: { value: boolean; onChange: (v: boolean) => void; disabled?: boolean; onLabel?: string; offLabel?: string }) {
  const seg = (active: boolean, on: boolean) =>
    `min-h-11 px-4 text-sm font-bold transition-colors ${active ? (on ? "bg-[#3B4CCA] text-white" : "bg-[#6B7394] text-white") : ""}`;
  return (
    <div className="inline-flex shrink-0 overflow-hidden rounded-xl border" style={{ borderColor: "var(--input-border)" }}>
      <button type="button" disabled={disabled} aria-pressed={value} onClick={() => !value && onChange(true)} className={seg(value, true)}>{onLabel}</button>
      <button type="button" disabled={disabled} aria-pressed={!value} onClick={() => value && onChange(false)} className={seg(!value, false)}>{offLabel}</button>
    </div>
  );
}

/** 로그인한 회원의 잔액·레벨·종목 한도. 로그인 안 했으면 첫 화면으로 보낸다. */
export function useMe() {
  const { user, loading } = useAuth();
  const router = useRouter();
  const [me, setMe] = useState<MeView | null>(null);
  const [error, setError] = useState("");

  useEffect(() => {
    if (!loading && !user) router.push("/");
  }, [user, loading, router]);

  const reload = useCallback(async () => {
    if (!user) return;
    try {
      setMe(await market<MeView>(user, "me"));
      setError("");
      window.dispatchEvent(new Event("daland-balance"));
    } catch (err) {
      setError(marketErrorMessage(err));
    }
  }, [user]);

  useEffect(() => {
    // eslint-disable-next-line react-hooks/set-state-in-effect
    reload();
  }, [reload]);

  return { user, me, reload, error };
}

export function Loading() {
  return <div className="py-16 text-center text-sm" style={{ color: "var(--text-muted)" }}>불러오는 중…</div>;
}

export function fmtDate(ms: number): string {
  if (!ms) return "";
  const d = new Date(ms);
  const p = (n: number) => String(n).padStart(2, "0");
  return `${d.getFullYear()}.${p(d.getMonth() + 1)}.${p(d.getDate())} ${p(d.getHours())}:${p(d.getMinutes())}`;
}
