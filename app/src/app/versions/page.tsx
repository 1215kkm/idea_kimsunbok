import Link from "next/link";
import { REVISIONS, currentState, majors, revisionDiffs, versionMatrix } from "@/lib/version-log";
import { Card, Help, PageShell, SectionTitle } from "@/components/Ui";
import { btnLine, btnPrimary } from "@/lib/ui-classes";

export const metadata = { title: "다랜드 버전 기록" };

function Tag({ children, tone = "muted" }: { children: React.ReactNode; tone?: "muted" | "new" }) {
  return (
    <span
      className="inline-block whitespace-nowrap rounded-full px-2 py-0.5 text-xs font-bold leading-5"
      style={tone === "new" ? { background: "rgba(59,76,202,0.12)", color: "var(--primary)" } : { background: "var(--input-bg)", color: "var(--text-muted)" }}
    >
      {children}
    </span>
  );
}

export default function VersionsPage() {
  const now = currentState();
  const ms = majors();
  const rows = versionMatrix();
  const log = revisionDiffs().reverse();
  const latest = REVISIONS[REVISIONS.length - 1];

  return (
    <PageShell title="버전 기록" sub={`지금 버전 ${latest.id} · 지금까지 ${REVISIONS.length}번 고쳤습니다`} wide>
      <Card>
        <SectionTitle>버전별 비교표</SectionTitle>
        <Help className="mb-3">파란 칸이 그 버전에서 바뀐 곳입니다. 흰 칸은 앞 버전과 같습니다.</Help>
        {/* 폰: 표를 옆으로 밀지 않게 항목마다 버전을 아래로 쌓는다 */}
        <ul className="space-y-2 md:hidden">
          {rows.map((r) => (
            <li key={r.topic} className="rounded-xl border p-3" style={{ borderColor: "var(--card-border)" }}>
              <div className="text-sm font-bold">{r.name}</div>
              {r.cells.map((c, i) => (
                <div
                  key={c.major}
                  className="mt-1.5 rounded-lg px-2.5 py-1.5 text-sm leading-6"
                  style={c.changed && i > 0 ? { background: "rgba(59,76,202,0.08)" } : c.changed ? { background: "var(--input-bg)" } : { color: "var(--text-muted)" }}
                >
                  <b>버전 {c.major}</b> {c.changed ? c.value : "앞 버전과 같음"}
                </div>
              ))}
            </li>
          ))}
        </ul>
        <div className="hidden overflow-x-auto rounded-xl border md:block" style={{ borderColor: "var(--card-border)" }}>
          <table className="w-full min-w-[760px] table-fixed text-left text-sm leading-6">
            <thead style={{ background: "var(--input-bg)" }}>
              <tr>
                <th className="w-[19%] px-3 py-2">항목</th>
                {ms.map((m) => (
                  <th key={m} className="px-3 py-2">버전 {m}{m === latest.major ? " (지금)" : ""}</th>
                ))}
              </tr>
            </thead>
            <tbody>
              {rows.map((r) => (
                <tr key={r.topic} className="border-t align-top" style={{ borderColor: "var(--card-border)" }}>
                  <th className="px-3 py-2 font-bold">{r.name}</th>
                  {r.cells.map((c, i) => (
                    <td
                      key={c.major}
                      className="px-3 py-2"
                      style={c.changed && i > 0 ? { background: "rgba(59,76,202,0.08)" } : c.changed ? undefined : { color: "var(--text-muted)" }}
                    >
                      {c.changed ? c.value : "앞 버전과 같음"}
                    </td>
                  ))}
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </Card>

      <Card>
        <SectionTitle>지금 기준 ({latest.id})</SectionTitle>
        <ul className="dl-list">
          {now.map((s) => (
            <li key={s.topic} className="py-2.5">
              <div className="flex flex-wrap items-center gap-2">
                <span className="text-sm font-bold">{s.name}</span>
                <Tag>{s.since}에서 정함</Tag>
              </div>
              <p className="mt-0.5 text-sm leading-6">{s.value}</p>
            </li>
          ))}
        </ul>
      </Card>

      <Card>
        <SectionTitle>고친 순서 (최근 것이 위)</SectionTitle>
        <ol className="space-y-3">
          {log.map((r) => (
            <li key={r.id} className="rounded-xl border p-3" style={{ borderColor: "var(--card-border)" }}>
              <div className="flex flex-wrap items-center gap-2">
                <Tag tone="new">{r.id}</Tag>
                <span className="text-base font-bold leading-6">{r.title}</span>
                <span className="text-xs" style={{ color: "var(--text-muted)" }}>{r.date}</span>
              </div>
              <p className="mt-1 text-sm leading-6"><b>왜</b> {r.why}</p>
              <ul className="mt-2 space-y-2">
                {r.diffs.map((d) => (
                  <li key={d.topic} className="rounded-lg px-2.5 py-2 text-sm leading-6" style={{ background: "var(--input-bg)" }}>
                    <div className="font-bold">{d.name}</div>
                    {d.before && <div style={{ color: "var(--text-muted)" }}><span className="font-bold">전</span> {d.before}</div>}
                    <div><span className="font-bold" style={{ color: "var(--primary)" }}>{d.before ? "후" : "처음"}</span> {d.after}</div>
                  </li>
                ))}
              </ul>
            </li>
          ))}
        </ol>
        <Help className="mt-3">규칙을 고칠 때마다 기록 한 덩어리를 더하면 위 비교표와 「지금 기준」이 함께 바뀝니다. 개발자용 위치: lib/version-log.ts</Help>
      </Card>

      <div className="flex flex-wrap gap-2">
        <Link href="/business-model" className={btnPrimary}>비즈니스 모델 보기</Link>
        <Link href="/modules" className={btnLine} style={{ borderColor: "var(--input-border)" }}>연산 모듈 보기</Link>
      </div>
    </PageShell>
  );
}
