/**
 * 실서버 저장소 — 연산 모듈(lib/market-core)을 Firestore 트랜잭션 위에서 돌린다.
 * 시간 값은 저장할 때 Timestamp 로, 읽을 때 숫자(ms)로 바꾼다.
 */
import { Timestamp, type Transaction } from "firebase-admin/firestore";
import { adminDb } from "./firebase-admin";
import type { Doc, Store, Tx } from "@/lib/market-core";

const TIME_FIELDS = ["createdAt", "resolvedAt", "paidAt"];

function fromFirestore(id: string, data: FirebaseFirestore.DocumentData): Doc {
  const out: Record<string, unknown> = { ...data };
  for (const [k, v] of Object.entries(out)) {
    if (v instanceof Timestamp) out[k] = v.toMillis();
  }
  return { ...out, id } as Doc;
}

function toFirestore(data: Record<string, unknown>): Record<string, unknown> {
  const out: Record<string, unknown> = { ...data };
  for (const k of TIME_FIELDS) {
    if (typeof out[k] === "number") out[k] = Timestamp.fromMillis(out[k] as number);
  }
  return out;
}

export function firestoreStore(): Store {
  const db = adminDb();
  return {
    run<T>(fn: (tx: Tx) => Promise<T>): Promise<T> {
      return db.runTransaction(async (t: Transaction) => {
        const tx: Tx = {
          async get(coll, id) {
            const snap = await t.get(db.collection(coll).doc(id));
            return snap.exists ? fromFirestore(snap.id, snap.data()!) : null;
          },
          set(coll, id, data) {
            t.set(db.collection(coll).doc(id), toFirestore(data), { merge: true });
          },
        };
        return fn(tx);
      });
    },
    async list(coll, where) {
      let q: FirebaseFirestore.Query = db.collection(coll);
      for (const [field, value] of where || []) q = q.where(field, "==", value);
      const snap = await q.get();
      return snap.docs.map((d) => fromFirestore(d.id, d.data()));
    },
    newId() {
      return db.collection("_").doc().id;
    },
  };
}
