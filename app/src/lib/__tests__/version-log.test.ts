import { describe, expect, it } from "vitest";
import { MODEL_VERSION } from "../business-model";
import { REVISIONS, TOPICS, currentState, majors, revisionDiffs, versionMatrix, type Revision } from "../version-log";

describe("버전 기록", () => {
  it("마지막 큰 버전이 모델 판 번호와 같다", () => {
    expect(Math.max(...majors())).toBe(MODEL_VERSION);
  });

  it("수정 번호가 겹치지 않고 큰 버전이 뒤로 가지 않는다", () => {
    expect(new Set(REVISIONS.map((r) => r.id)).size).toBe(REVISIONS.length);
    REVISIONS.forEach((r, i) => {
      if (i > 0) expect(r.major).toBeGreaterThanOrEqual(REVISIONS[i - 1].major);
      expect(r.changes.length).toBeGreaterThan(0);
    });
  });

  it("지금 기준은 항목마다 가장 나중 수정의 내용이다", () => {
    const now = currentState();
    expect(now).toHaveLength(TOPICS.length);
    const ach = now.find((s) => s.topic === "achievement")!;
    expect(ach.since).toBe("3.7");
    expect(ach.value).toContain("소개 감사 포인트");
    expect(now.every((s) => s.since !== "")).toBe(true);
  });

  it("비교표는 바뀐 칸만 표시하고, 안 바뀐 항목은 앞 버전 내용을 잇는다", () => {
    const rows = versionMatrix();
    const spend = rows.find((r) => r.topic === "spend")!;
    expect(spend.cells.map((c) => c.changed)).toEqual([true, true, false]);
    expect(spend.cells[2].value).toBe(spend.cells[1].value);
  });

  it("한 덩어리를 더하면 지금 기준과 전 → 후가 따라 바뀐다", () => {
    const extra: Revision = { id: "4", major: 4, date: "x", title: "t", why: "w", changes: [{ topic: "cap", value: "새 한도" }] };
    const revs = [...REVISIONS, extra];
    expect(currentState(revs).find((s) => s.topic === "cap")).toMatchObject({ value: "새 한도", since: "4" });
    const last = revisionDiffs(revs).at(-1)!;
    expect(last.diffs[0].before).toContain("6분의 1");
    expect(last.diffs[0].after).toBe("새 한도");
    expect(versionMatrix(revs)[0].cells).toHaveLength(4);
  });
});
