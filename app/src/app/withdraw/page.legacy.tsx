import Link from "next/link";
import { Card, Help, PageShell, SectionTitle } from "@/components/Ui";
import { btnPrimary } from "@/lib/ui-classes";

export const metadata = { title: "출금 안내" };

/** 새 비즈니스 모델에는 포인트 출금이 없다 (lib/business-model.ts WITHDRAW_ENABLED = false). */
export default function WithdrawPage() {
  return (
    <PageShell title="출금 안내">
      <Card>
        <SectionTitle>포인트 출금은 하지 않습니다</SectionTitle>
        <p className="text-sm leading-6">
          다랜드 포인트는 100만원으로 활성화하면 120만P(쓸 수 있는 100만P + 보증금 20만P)가 되고, 여섯 종목의 상품과 서비스를 사는 데 씁니다. 현금으로 되찾는 출금은 열지 않습니다.
        </p>
        <Help className="mt-2">예전에 신청해 둔 출금이 대기 중이라면 관리자가 거절 처리해 포인트로 돌려 드립니다.</Help>
        <div className="mt-4 grid gap-2 sm:grid-cols-2">
          <Link href="/stores" className={btnPrimary}>상품 보러 가기</Link>
          <Link href="/business-model" className="inline-flex min-h-11 items-center justify-center rounded-xl border px-4 text-sm font-bold" style={{ borderColor: "var(--input-border)" }}>비즈니스 모델 보기</Link>
        </div>
      </Card>
    </PageShell>
  );
}
