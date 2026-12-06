import type { NextRequest } from "next/server";
import { adminDb } from "@/lib/server/firebase-admin";
import { requireAuth } from "@/lib/server/auth";
import { jsonError, jsonOk } from "@/lib/server/api-error";
import { firestoreStore } from "@/lib/server/market-store";
import { activate, MarketError } from "@/lib/market-core";

export const runtime = "nodejs";

/** 이전 주소 호환 — 버전 3 에서는 「100만원 결제로 활성화」(lib/market-core.activate)와 같다. */
export async function POST(req: NextRequest) {
  try {
    const user = await requireAuth(req);
    const snap = await adminDb().collection("users").doc(user.uid).get();
    try {
      const r = await activate(
        firestoreStore(),
        { uid: user.uid, email: user.email, name: (snap.data()?.name as string) || "회원", isAdmin: snap.data()?.role === "admin" },
        "payment",
      );
      return jsonOk({ ok: true, ...r });
    } catch (err) {
      if (err instanceof MarketError) {
        return Response.json({ error: err.code, message: err.message }, { status: 400, headers: { "Cache-Control": "no-store" } });
      }
      throw err;
    }
  } catch (err) {
    return jsonError(err);
  }
}
