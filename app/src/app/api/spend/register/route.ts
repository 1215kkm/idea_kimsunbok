import type { NextRequest } from "next/server";
import { requireAuth } from "@/lib/server/auth";
import { jsonError } from "@/lib/server/api-error";

export const runtime = "nodejs";

/**
 * 이전 방식 — 새 비즈니스 모델(lib/business-model.ts)에서 내렸다.
 * 지출등록(지출액을 빼고 120% 적립)은 등록할 때마다 포인트가 20%씩 늘어나 새 모델과 맞지 않는다. 구매는 POST /api/market (op: buy).
 */
export async function POST(req: NextRequest) {
  try {
    await requireAuth(req);
    return Response.json(
      { error: "RETIRED", message: "지출등록은 종료했습니다. 쇼핑 메뉴에서 상품을 구매해 주세요." },
      { status: 410, headers: { "Cache-Control": "no-store" } },
    );
  } catch (err) {
    return jsonError(err);
  }
}
