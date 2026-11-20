"use client";

import { useAuth } from "@/contexts/AuthContext";

/**
 * 화면 맨 위 가운데에 작게 뜨는 「시뮬레이션 · 검증 전」 표시.
 *
 * 적립·출금 숫자는 계산 결과를 보여 주는 것이고, 실제 지급 재원은 외부 검토
 * (변호사·검증기관·CMS·PG사)가 끝나기 전이라는 것을 모든 사용자 화면에 남긴다.
 * 화면 캡처에도 함께 찍히도록 스크롤해도 따라오게(fixed) 두고,
 * 아래 단추·글을 누르는 데 방해되지 않게 터치는 통과시킨다.
 */
export default function SimulationBadge() {
  // 로그인한 뒤: PC 는 왼쪽 사이드바(w-64)만큼 밀어 본문 가운데에 맞춘다.
  // 폰은 이 자리에 화면 제목이 있어 가리므로 숨기고, 아래 메뉴 줄(Navbar) 안의 표시가 대신한다.
  const { user } = useAuth();
  return (
    <div
      className={`pointer-events-none fixed left-1/2 top-[1.4rem] z-50 -translate-x-1/2 whitespace-nowrap rounded-full border px-2.5 py-0.5 text-[11px] font-bold leading-4 ${
        user ? "hidden lg:block lg:left-[calc(50%+8rem)]" : ""
      }`}
      style={{
        background: "var(--card-bg)",
        borderColor: "var(--card-border)",
        color: "var(--text-muted)",
      }}
    >
      시뮬레이션 · 검증 전
    </div>
  );
}
