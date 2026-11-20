"use client";

import Link from "next/link";
import { useAuth } from "@/contexts/AuthContext";
import { usePathname } from "next/navigation";
import Icon from "@/components/Icon";
import type { IconName } from "@/lib/icon-names";

export default function Navbar() {
  const { user, signOut } = useAuth();
  const pathname = usePathname();

  if (!user) return null;

  const links: { href: string; label: string; icon: IconName }[] = [
    { href: "/dashboard", label: "홈", icon: "home" },
    { href: "/stores", label: "지출등록", icon: "credit_card" },
    { href: "/withdraw", label: "출금", icon: "account_balance" },
    { href: "/history", label: "내역", icon: "list_alt" },
  ];

  return (
    <nav className="dark-navbar fixed bottom-0 left-0 right-0 z-50 border-t border-[#E8EAF0] bg-white/95 backdrop-blur-md lg:hidden">
      {/* 폰: 「시뮬레이션 · 검증 전」 표시 — 위쪽에 두면 화면 제목을 가려서 메뉴 줄 안에 둔다 (PC 는 SimulationBadge) */}
      <div className="pt-1 text-center text-[10px] font-bold leading-3" style={{ color: "var(--text-muted)" }}>
        시뮬레이션 · 검증 전
      </div>
      <div className="mx-auto flex max-w-md items-center justify-around pb-2 pt-0.5">
        {links.map((l) => (
          <Link
            key={l.href}
            href={l.href}
            className={`flex flex-col items-center gap-0.5 px-4 py-1 text-xs transition-colors ${
              pathname === l.href
                ? "text-[#3B4CCA] font-bold"
                : "text-[#6B7394] hover:text-[#3B4CCA]"
            }`}
          >
            <Icon name={l.icon} size={22} filled={pathname === l.href} />
            {l.label}
          </Link>
        ))}
        <button
          onClick={signOut}
          className="flex flex-col items-center gap-0.5 px-4 py-1 text-xs text-[#6B7394] hover:text-[#3B4CCA]"
        >
          <Icon name="logout" size={22} />
          로그아웃
        </button>
      </div>
    </nav>
  );
}
