import type { NextRequest } from "next/server";
import { requireAuth } from "@/lib/server/auth";
import { jsonError } from "@/lib/server/api-error";

export const runtime = "nodejs";

/**
 * 이전 방식 — 새 비즈니스 모델(lib/business-model.ts)에서 내렸다.
 * 충전하면 120%가 들어오므로 출금을 열면 20%가 그냥 생긴다. 대기 중인 예전 신청의 취소·거절(환급)은 그대로 동작한다.
 */
export async function POST(req: NextRequest) {
  try {
    await requireAuth(req);
    return Response.json(
      { error: "RETIRED", message: "이 모델에서는 포인트 출금을 하지 않습니다." },
      { status: 410, headers: { "Cache-Control": "no-store" } },
    );
  } catch (err) {
    return jsonError(err);
  }
}
