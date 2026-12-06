"use client";

import Link from "next/link";
import { useEffect, useState } from "react";
import type { User } from "firebase/auth";
import type { EcosystemView } from "@/lib/market-core";
import { market } from "@/lib/market-client";
import { Help } from "@/components/Ui";

export const ECO_TEXT = {
  red: { label: "빨간불", color: "var(--danger)", line: "아직 판매 마진이 최소선보다 낮습니다" },
  yellow: { label: "노란불", color: "#B45309", line: "적정 범주에 들어왔습니다" },
  green: { label: "초록불", color: "var(--success)", line: "앞으로도 계속 남는 상태입니다" },
} as const;
const LAMP = { red: "#EF4444", yellow: "#F59E0B", green: "#10B981" } as const;

export function useEcosystem(user: User | null | undefined) {
  const [eco, setEco] = useState<EcosystemView | null>(null);
  useEffect(() => {
    if (!user) return;
    market<EcosystemView>(user, "ecosystem").then(setEco).catch(() => setEco(null));
  }, [user]);
  return eco;
}

/** 신호등 세 칸 — 켜진 칸만 색이 들어온다 */
export function Lamps({ light }: { light: EcosystemView["light"] }) {
  return (
    <div className="flex shrink-0 gap-1.5 rounded-full border px-2 py-1.5" style={{ borderColor: "var(--card-border)" }} role="img" aria-label={`생태계 신호등 ${ECO_TEXT[light].label}`}>
      {(["red", "yellow", "green"] as const).map((k) => (
        <span key={k} className="block h-4 w-4 rounded-full" style={{ background: light === k ? LAMP[k] : "var(--input-bg)", boxShadow: light === k ? `0 0 8px ${LAMP[k]}` : undefined }} />
      ))}
    </div>
  );
}

/** 마진 막대: 0 ~ 40% 눈금 위에 노란불·초록불 기준선과 지금 위치 */
export function MarginBar({ eco }: { eco: EcosystemView }) {
  const MAX = 40;
  const pos = (v: number) => `${Math.min(100, Math.max(0, (v / MAX) * 100))}%`;
  return (
    <div>
      <div className="relative h-3 overflow-hidden rounded-full" style={{ background: "var(--input-bg)" }}>
        <div className="absolute inset-y-0 left-0" style={{ width: pos(eco.yellowAt), background: "#FCA5A5" }} />
        <div className="absolute inset-y-0" style={{ left: pos(eco.yellowAt), width: `calc(${pos(eco.greenAt)} - ${pos(eco.yellowAt)})`, background: "#FCD34D" }} />
        <div className="absolute inset-y-0 right-0" style={{ left: pos(eco.greenAt), background: "#6EE7B7" }} />
        {eco.marginPercent !== null && <div className="absolute inset-y-0 w-1 bg-[#1A1F36]" style={{ left: `calc(${pos(eco.marginPercent)} - 2px)` }} />}
      </div>
      <Help className="mt-1">
        지금 판매 마진 {eco.marginPercent === null ? "— (제공 완료된 주문 없음)" : `${eco.marginPercent}%`} · 노란불 {eco.yellowAt}%부터 · 초록불 {eco.greenAt}%부터
      </Help>
    </div>
  );
}

/** 홈에 넣는 요약 카드 내용 */
export default function EcoSummary({ eco }: { eco: EcosystemView }) {
  const t = ECO_TEXT[eco.light];
  return (
    <div>
      <div className="mb-3 flex items-center gap-3">
        <Lamps light={eco.light} />
        <div className="min-w-0">
          <div className="text-base font-bold leading-6" style={{ color: t.color }}>다랜드 생태계 {t.label}</div>
          <Help>{t.line}</Help>
        </div>
      </div>
      <MarginBar eco={eco} />
      <Link href="/monitor" className="mt-2 inline-block text-xs font-bold text-[#3B4CCA] underline">전체 상황 보기</Link>
    </div>
  );
}
