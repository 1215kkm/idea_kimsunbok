"use client";

import type { MeView } from "@/lib/market-core";
import { won } from "@/lib/market-client";
import { Help } from "@/components/Ui";

/** 버전 3 계정 단계: 가입 → 활성화 → 100만P 쓰기 → 추가 20만P 받기. 지금 어느 단계인지 보여 준다. */
export function accountStep(me: MeView): 1 | 2 | 3 | 4 {
  if (me.status === "pending") return 2;
  if (me.depositPoints > 0) return me.canSettleDeposit ? 4 : 3;
  return 2; // 추가 포인트를 정리했으면 다음 회차 활성화 차례
}

export default function AccountSteps({ me }: { me: MeView }) {
  const now = accountStep(me);
  const firstRound = me.activations === 0;
  const steps = [
    { n: 1, title: "가입", desc: "추천 코드 받기" },
    { n: 2, title: "120 장보기", desc: firstRound ? "100만원 결제 또는 소개 감사 포인트" : "다음 100만 계정 열기" },
    { n: 3, title: "사용", desc: `${won(me.cycleTarget)} 쓰기` },
    { n: 4, title: "추가 20만P", desc: "캐시백 또는 쓰기" },
  ];
  return (
    <div>
      <ol className="grid grid-cols-4 gap-1.5">
        {steps.map((s) => {
          const done = s.n < now;
          const cur = s.n === now;
          return (
            <li
              key={s.n}
              aria-current={cur ? "step" : undefined}
              className="rounded-xl border p-2 text-center"
              style={{
                borderColor: cur ? "var(--primary)" : "var(--card-border)",
                background: cur ? "var(--input-bg)" : "transparent",
              }}
            >
              <div className="text-xs font-bold" style={{ color: done ? "var(--success)" : cur ? "var(--primary)" : "var(--text-muted)" }}>
                {done ? "✓ 끝" : cur ? "지금" : `${s.n}단계`}
              </div>
              <div className="text-sm font-bold">{s.title}</div>
            </li>
          );
        })}
      </ol>
      <Help className="mt-2">
        {now === 2 && firstRound && `100만원을 결제하면 120만원어치입니다 (바로 100만P, 다 쓰면 추가 20만P). 결제하지 않아도 소개로 최대 ${won(me.achievementTarget)}까지 열 수 있습니다.`}
        {now === 2 && !firstRound && "앞 회차를 마쳤습니다. 다시 결제하면 100만P와 추가 20만P가 새로 생깁니다."}
        {now === 3 && `이번 회차 ${won(me.cycleTarget)} 중 ${won(Math.min(me.cycleSpent, me.cycleTarget))}를 썼습니다. 다 쓰면 추가 포인트 ${won(me.depositPoints)}를 어떻게 할지 고릅니다.`}
        {now === 4 && `${won(me.cycleTarget)}를 다 썼습니다. 추가 포인트 ${won(me.depositPoints)}를 캐시백으로 받을지 포인트로 쓸지 골라 주세요.`}
      </Help>
    </div>
  );
}
