"use client";

import { useEffect } from "react";
import { useRouter } from "next/navigation";

/** 내린 옛 화면. 주소로 열어도 홈으로 보낸다. 옛 코드는 같은 폴더의 page.legacy.tsx 에 남겨 두었다. */
export default function ClosedPage() {
  const router = useRouter();
  useEffect(() => {
    router.replace("/dashboard");
  }, [router]);
  return (
    <div className="flex min-h-screen items-center justify-center px-6 text-center text-sm" style={{ color: "var(--text-muted)" }}>
      지금은 쓰지 않는 화면입니다. 홈으로 이동합니다.
    </div>
  );
}
