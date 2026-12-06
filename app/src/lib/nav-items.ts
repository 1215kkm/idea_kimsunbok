/**
 * 공용 네비게이션 항목 — 모바일 햄버거 메뉴(HamburgerMenu)와
 * PC 사이드바(DesktopSidebar)가 동일한 목록을 공유한다.
 */
import type { IconName } from "@/lib/icon-names";

export interface NavItem {
  href: string;
  label: string;
  icon: IconName;
  desc: string;
  admin: boolean;
  badge?: string;
}

export const NAV_ITEMS: NavItem[] = [
  { href: "/dashboard", label: "홈", icon: "home", desc: "잔액과 종목별 한도", admin: false },
  { href: "/deposit", label: "120 장보기", icon: "savings", desc: "100만P 계정 열기 · 추가 20만P 받기", admin: false },
  { href: "/stores", label: "쇼핑", icon: "credit_card", desc: "여섯 종목 상품·서비스", admin: false },
  { href: "/history", label: "기록", icon: "list_alt", desc: "포인트가 늘고 줄어든 내역", admin: false },
  { href: "/supplier", label: "업체 페이지", icon: "badge", desc: "상품·재고·주문 처리", admin: false },
  { href: "/business-model", label: "비즈니스 모델", icon: "description", desc: "앱의 계산 규칙", admin: false },
  { href: "/monitor", label: "생태계 모니터", icon: "settings", desc: "빨간불 · 노란불 · 초록불", admin: false },
  { href: "/modules", label: "연산 모듈", icon: "settings", desc: "포인트를 바꾸는 계산 정리", admin: false },
  { href: "/versions", label: "버전 기록", icon: "list_alt", desc: "버전마다 무엇을 왜 고쳤나", admin: false },
  { href: "/terms", label: "이용약관", icon: "description", desc: "베타 이용 조건", admin: false },
  { href: "/admin", label: "관리자", icon: "admin_panel_settings", desc: "시스템 관리 패널", admin: true },
];
