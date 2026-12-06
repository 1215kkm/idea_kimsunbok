/**
 * 메모리 저장소 — 데모(localStorage)와 자동 시험이 함께 쓰는 Store 구현.
 * run() 은 복사본 위에서 돌리고 성공했을 때만 반영한다(중간에 실패하면 아무것도 안 바뀜).
 */
import type { Doc, Store, Tx } from "./market-core";

export type Collections = Record<string, Record<string, Record<string, unknown>>>;

function mergeInto(target: Record<string, unknown>, data: Record<string, unknown>) {
  for (const [k, v] of Object.entries(data)) {
    const cur = target[k];
    if (v && typeof v === "object" && !Array.isArray(v) && cur && typeof cur === "object" && !Array.isArray(cur)) {
      target[k] = { ...(cur as Record<string, unknown>), ...(v as Record<string, unknown>) };
    } else {
      target[k] = v;
    }
  }
}

export function createMemoryStore(
  load: () => Collections,
  save: (data: Collections) => void = () => {},
): Store {
  let counter = 0;
  return {
    async run<T>(fn: (tx: Tx) => Promise<T>): Promise<T> {
      const data = JSON.parse(JSON.stringify(load())) as Collections;
      const tx: Tx = {
        async get(coll, id) {
          const d = data[coll]?.[id];
          return d ? ({ ...JSON.parse(JSON.stringify(d)), id } as Doc) : null;
        },
        set(coll, id, patch) {
          const c = (data[coll] ??= {});
          mergeInto((c[id] ??= {}), patch);
        },
      };
      const result = await fn(tx);
      save(data);
      return result;
    },
    async list(coll, where) {
      const c = load()[coll] || {};
      return Object.entries(c)
        .filter(([, d]) => (where || []).every(([f, v]) => d[f] === v))
        .map(([id, d]) => ({ ...JSON.parse(JSON.stringify(d)), id }) as Doc);
    },
    newId() {
      counter += 1;
      return `${Date.now().toString(36)}${counter.toString(36)}${Math.random().toString(36).slice(2, 8)}`;
    },
  };
}
