import type { NextRequest } from "next/server";
import { requireAuth } from "@/lib/server/auth";
import { jsonError } from "@/lib/server/api-error";

export const runtime = "nodejs";

/**
 * 이전 방식 — 새 비즈니스 모델(lib/business-model.ts)에서 내렸다.
 * 카드 사용액의 120%를 차감 없이 더하던 경로.
 */
export async function POST(req: NextRequest) {
  try {
    await requireAuth(req);
    return Response.json(
      { error: "RETIRED", message: "카드 자동 연동은 종료했습니다." },
      { status: 410, headers: { "Cache-Control": "no-store" } },
    );
  } catch (err) {
    return jsonError(err);
  }
}
