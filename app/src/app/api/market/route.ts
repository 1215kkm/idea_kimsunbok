import type { NextRequest } from "next/server";
import { adminDb } from "@/lib/server/firebase-admin";
import { requireAuth } from "@/lib/server/auth";
import { jsonError, jsonOk } from "@/lib/server/api-error";
import { firestoreStore } from "@/lib/server/market-store";
import { dispatch, MarketError, OPS, type Actor } from "@/lib/market-core";

export const runtime = "nodejs";

const STATUS: Record<string, number> = {
  INVALID_INPUT: 400,
  NOT_FOUND: 404,
  FORBIDDEN: 403,
  CONFLICT: 409,
};

/**
 * 연산 모듈 한 군데 입구. 본문: { op, args }
 * 규칙·계산은 lib/market-core.ts, 숫자는 lib/business-model.ts.
 */
export async function POST(req: NextRequest) {
  try {
    const user = await requireAuth(req);
    const body = (await req.json().catch(() => ({}))) as { op?: unknown; args?: unknown };
    const op = typeof body.op === "string" ? body.op : "";
    if (!(OPS as readonly string[]).includes(op)) {
      return Response.json({ error: "INVALID_INPUT", message: "알 수 없는 요청입니다." }, { status: 400 });
    }
    const snap = await adminDb().collection("users").doc(user.uid).get();
    const actor: Actor = {
      uid: user.uid,
      email: user.email ? user.email.toLowerCase() : null,
      name: (snap.exists && typeof snap.data()?.name === "string" && snap.data()?.name) || user.email?.split("@")[0] || "회원",
      isAdmin: snap.exists && snap.data()?.role === "admin",
    };
    const args = body.args && typeof body.args === "object" ? (body.args as Record<string, unknown>) : {};
    try {
      const result = await dispatch(firestoreStore(), actor, op, args);
      return jsonOk({ ok: true, result });
    } catch (err) {
      if (err instanceof MarketError) {
        return Response.json(
          { error: err.code, message: err.message },
          { status: STATUS[err.code] ?? 400, headers: { "Cache-Control": "no-store" } },
        );
      }
      throw err;
    }
  } catch (err) {
    return jsonError(err);
  }
}
