// 「다랜드 계산 원리」 문서를 만든다. 숫자는 business-model.ts, 버전 기록은 version-log.ts 에서 읽는다.
// 쓰는 법 (Node 24 이상):  node docs/make-calc-doc.mjs   →  docs/계산-원리.html
import { writeFileSync } from "node:fs";
import path from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";

const here = path.dirname(fileURLToPath(import.meta.url));
const lib = (f) => import(pathToFileURL(path.join(here, "..", "app", "src", "lib", f)).href);
const bm = await lib("business-model.ts");
const vl = await lib("version-log.ts");

const esc = (s) => String(s).replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;");
const man = (n) => (n / 10000).toLocaleString("ko-KR") + "만";
const r1 = (n) => (Math.round(n * 10) / 10).toLocaleString("ko-KR");

const UNIT = bm.ACCOUNT_UNIT;
const DEP = bm.DEPOSIT_POINTS;
const FEE = bm.referralFee(UNIT);
const RELEASE = Math.round((UNIT * bm.REFERRAL_RELEASE_PERCENT) / 100);
const CONTRACTS = bm.contractsForAchievement();

// 계약 1건 손익 — 네 경우
const cases = [
  { name: "추가 20만P를 포인트로 쓸 때", cash: UNIT, parts: [["상품", UNIT + DEP]] },
  { name: "추가 20만P를 돈으로 돌려줄 때", cash: UNIT - DEP, parts: [["상품", UNIT]] },
  { name: "캐시백 + 소개 감사 포인트", cash: UNIT - DEP, parts: [["상품", UNIT], ["소개 감사 포인트", FEE]] },
].map((c) => {
  const goods = c.parts.reduce((s, p) => s + p[1], 0);
  const supply = (c.cash / goods) * 100;
  return { ...c, goods, supply, margin: 100 - supply };
});
const profitAt = (c, marginPct) => c.cash - (c.goods * (100 - marginPct)) / 100;
const marginSteps = [10, 20, 25, 30, 40];

const majors = vl.majors();
const matrix = vl.versionMatrix();
const diffs = vl.revisionDiffs();
const latest = vl.REVISIONS[vl.REVISIONS.length - 1];

const flow = (steps) =>
  `<ol class="flow">${steps.map((s) => `<li class="blk${s.tone ? " " + s.tone : ""}"><span class="blk-k">${esc(s.k)}</span><b>${esc(s.t)}</b><span class="blk-d">${esc(s.d)}</span></li>`).join("")}</ol>`;

const html = `<!DOCTYPE html>
<html lang="ko">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<title>다랜드 계산 원리</title>
<link rel="preconnect" href="https://fonts.googleapis.com">
<link href="https://fonts.googleapis.com/css2?family=IBM+Plex+Sans+KR:wght@400;500;600;700&display=swap" rel="stylesheet">
<style>
/* 배치: 한 단 문서. 위에서 아래로 「숫자 → 한 바퀴 → 돈의 흐름 → 손익 → 수수료·업적 → 버전」 */
:root {
  --bg: #F7F8FC; --panel: #FFFFFF; --ink: #1A1F36; --muted: #5B6384; --line: #DDE1EE;
  --navy: #3B4CCA; --navy-soft: #E9ECFB; --gold: #B97F00; --gold-soft: #FFF3D1;
  --good: #0B7F5A; --bad: #C22F2F;
  --font: "IBM Plex Sans KR", "Apple SD Gothic Neo", "Malgun Gothic", sans-serif;
}
@media (prefers-color-scheme: dark) {
  :root:not([data-theme="light"]) {
    color-scheme: dark;
    --bg: #12141F; --panel: #1B1E2E; --ink: #ECEEF8; --muted: #A3AAC6; --line: #323750;
    --navy: #9AA6FF; --navy-soft: #262C52; --gold: #FFC94D; --gold-soft: #3B3113;
    --good: #4FD3A5; --bad: #FF8A8A;
  }
}
:root[data-theme="dark"] {
  color-scheme: dark;
  --bg: #12141F; --panel: #1B1E2E; --ink: #ECEEF8; --muted: #A3AAC6; --line: #323750;
  --navy: #9AA6FF; --navy-soft: #262C52; --gold: #FFC94D; --gold-soft: #3B3113;
  --good: #4FD3A5; --bad: #FF8A8A;
}
* { box-sizing: border-box; }
html { -webkit-text-size-adjust: 100%; }
body { margin: 0; background: var(--bg); color: var(--ink); font-family: var(--font); font-size: 15px; line-height: 1.7; }
main { max-width: 960px; margin: 0 auto; padding: 28px 16px 64px; display: flex; flex-direction: column; gap: 20px; }
header h1 { margin: 0; font-size: 28px; line-height: 1.3; font-weight: 700; text-wrap: balance; }
header p { margin: 6px 0 0; color: var(--muted); max-width: 62ch; }
section { background: var(--panel); border: 1px solid var(--line); border-radius: 14px; padding: 20px; }
h2 { margin: 0 0 4px; font-size: 19px; line-height: 1.4; font-weight: 700; text-wrap: balance; }
h3 { margin: 18px 0 6px; font-size: 15px; font-weight: 700; }
p { margin: 6px 0; max-width: 68ch; }
.lead { color: var(--muted); margin-bottom: 14px; }
.note { color: var(--muted); font-size: 13px; }
b, th { font-weight: 600; }
.num { font-variant-numeric: tabular-nums; white-space: nowrap; }

.facts { display: grid; grid-template-columns: repeat(auto-fit, minmax(150px, 1fr)); gap: 10px; margin: 0; padding: 0; list-style: none; }
.facts li { border: 1px solid var(--line); border-radius: 10px; padding: 10px 12px; }
.facts .v { display: block; font-size: 21px; font-weight: 700; color: var(--navy); font-variant-numeric: tabular-nums; line-height: 1.35; }
.facts .l { display: block; font-size: 13px; color: var(--muted); line-height: 1.5; }

.flow { list-style: none; margin: 0; padding: 0; display: flex; gap: 26px; }
.flow .blk { position: relative; flex: 1 1 0; min-width: 0; border: 1.5px solid var(--line); border-radius: 10px; padding: 10px 12px; display: flex; flex-direction: column; gap: 2px; }
.flow .blk + .blk::before { content: "→"; position: absolute; left: -22px; top: 50%; transform: translateY(-50%); color: var(--muted); font-size: 18px; font-weight: 700; }
.blk-k { font-size: 12px; font-weight: 600; color: var(--muted); }
.blk b { font-size: 15px; line-height: 1.45; }
.blk-d { font-size: 13px; color: var(--muted); line-height: 1.55; }
.blk.navy { border-color: var(--navy); background: var(--navy-soft); }
.blk.gold { border-color: var(--gold); background: var(--gold-soft); }
.blk.good { border-color: var(--good); }
.blk.bad { border-color: var(--bad); }
.split { display: grid; grid-template-columns: 1fr 1fr; gap: 10px; margin-top: 10px; }
.split .blk { border: 1.5px solid var(--line); border-radius: 10px; padding: 10px 12px; display: flex; flex-direction: column; gap: 2px; }
.join { text-align: center; color: var(--muted); font-size: 13px; font-weight: 600; margin: 8px 0; }
@media (max-width: 640px) {
  .flow { flex-direction: column; gap: 24px; }
  .flow .blk + .blk::before { content: "↓"; left: 50%; top: -24px; transform: translateX(-50%); }
  .split { grid-template-columns: 1fr; }
}

figure { margin: 0; }
.scroll { overflow-x: auto; }
.scroll svg { display: block; min-width: 660px; width: 100%; height: auto; }
figcaption { color: var(--muted); font-size: 13px; margin-top: 8px; }
svg text { font-family: var(--font); fill: currentColor; }
.box { fill: var(--panel); stroke: currentColor; stroke-width: 1.5; }
.box-main { fill: var(--navy-soft); stroke: var(--navy); stroke-width: 1.5; }
.cash { stroke: var(--gold); stroke-width: 2.2; fill: none; }
.pts { stroke: currentColor; stroke-width: 1.6; fill: none; stroke-dasharray: 6 4; }
.lbl { font-size: 13px; font-weight: 500; }
.ttl { font-size: 15px; font-weight: 700; }
.sub { font-size: 12px; opacity: .75; }

.tbl { overflow-x: auto; border: 1px solid var(--line); border-radius: 10px; margin-top: 10px; }
table { border-collapse: collapse; width: 100%; font-size: 14px; line-height: 1.6; }
th, td { text-align: left; padding: 9px 12px; border-top: 1px solid var(--line); vertical-align: top; }
thead th { border-top: 0; background: var(--bg); font-size: 13px; }
td.r, th.r { text-align: right; font-variant-numeric: tabular-nums; white-space: nowrap; }
.plus { color: var(--good); font-weight: 600; }
.minus { color: var(--bad); font-weight: 600; }
.changed { background: var(--navy-soft); }
.same { color: var(--muted); }
.wide table { min-width: 720px; table-layout: fixed; }
.wide th:first-child { width: 19%; }
.formula { background: var(--bg); border: 1px solid var(--line); border-radius: 10px; padding: 10px 14px; font-weight: 600; margin: 10px 0; }
.formula small { display: block; font-weight: 400; color: var(--muted); font-size: 13px; }

.revs { list-style: none; margin: 12px 0 0; padding: 0; display: flex; flex-direction: column; gap: 10px; }
.revs > li { border: 1px solid var(--line); border-radius: 10px; padding: 12px 14px; }
.rev-h { display: flex; flex-wrap: wrap; align-items: baseline; gap: 8px; }
.pill { background: var(--navy-soft); color: var(--navy); font-weight: 700; font-size: 13px; border-radius: 999px; padding: 1px 10px; font-variant-numeric: tabular-nums; }
.rev-h b { font-size: 15px; }
.rev-h span.d { color: var(--muted); font-size: 13px; }
.diff { margin: 8px 0 0; padding: 0; list-style: none; display: grid; gap: 6px; font-size: 14px; }
.diff li { background: var(--bg); border-radius: 8px; padding: 7px 10px; }
.diff .was { color: var(--muted); }
.diff .tag { font-weight: 700; margin-right: 4px; }
.diff .now .tag { color: var(--navy); }
</style>
</head>
<body>
<main>
<header>
  <h1>다랜드 계산 원리</h1>
  <p>버전 ${esc(latest.id)} 기준입니다. 숫자가 어디서 나오는지, 버전마다 무엇을 왜 고쳤는지 정리했습니다.</p>
</header>

<section>
  <h2>1. 규칙 숫자 다섯 개</h2>
  <p class="lead">아래 계산은 모두 이 숫자에서 나옵니다. 계정 하나의 단위는 100만입니다.</p>
  <ul class="facts">
    <li><span class="v">${man(UNIT)}원</span><span class="l">계정 하나를 여는 결제액</span></li>
    <li><span class="v">${man(UNIT + DEP)}P</span><span class="l">120 장보기로 생기는 포인트 (결제액 × ${bm.CHARGE_RATE_PERCENT}%)</span></li>
    <li><span class="v">${man(DEP)}P</span><span class="l">그중 따로 잠기는 추가 20만P (20%)</span></li>
    <li><span class="v">${bm.REFERRAL_FEE_PERCENT}% = ${man(FEE)}P</span><span class="l">소개 감사 포인트 (소개한 회원의 결제 1건마다)</span></li>
    <li><span class="v">${bm.REFERRAL_RELEASE_PERCENT}% = ${man(RELEASE)}원</span><span class="l">대기 소개 감사 포인트가 풀리는 남은 금액 기준</span></li>
  </ul>
</section>

<section>
  <h2>2. 계정 한 바퀴</h2>
  <p class="lead">100만원을 결제한 회원의 계정은 네 단계를 돕니다. 네 번째 단계를 마치면 다시 2단계로 돌아가 다음 100만 계정을 엽니다. 결제하지 않는 길은 6번에 있습니다.</p>
  ${flow([
    { k: "1단계 · 가입", t: `${man(UNIT)}P 계정 받기`, d: "아직 쓸 수 없는 대기 상태" },
    { k: "2단계 · 120 장보기", t: `${man(UNIT)}원 결제`, d: `쓸 수 있는 ${man(UNIT)}P + 추가 20만P ${man(DEP)}P`, tone: "navy" },
    { k: "3단계 · 사용", t: `${man(UNIT)}P 쓰기`, d: "여섯 종목 상품 구매. 쓴 만큼만 빠짐" },
    { k: "4단계 · 추가 20만P 받기", t: `${man(DEP)}P 고르기`, d: `${man(UNIT)}P를 다 써야 열림`, tone: "gold" },
  ])}
  <div class="join">4단계에서 둘 중 하나를 고릅니다</div>
  <div class="split">
    <div class="blk"><span class="blk-k">고르기 A</span><b>포인트로 쓰기</b><span class="blk-d">잔액 + ${man(DEP)}P. 회사는 ${man(UNIT)}원을 받고 ${man(UNIT + DEP)}P어치를 내줌</span></div>
    <div class="blk"><span class="blk-k">고르기 B</span><b>캐시백으로 받기</b><span class="blk-d">${man(DEP)}원 캐시백. 회사는 ${man(UNIT - DEP)}원을 남기고 ${man(UNIT)}P어치를 내줌</span></div>
  </div>
</section>

<section>
  <h2>3. 돈과 포인트가 움직이는 길</h2>
  <p class="lead">회사에 들어오는 돈은 ①번 결제 하나입니다. 나가는 것은 ④ 공급가, ⑤ 소개 감사 포인트, 그리고 추가 20만P입니다.</p>
  <figure>
    <div class="scroll">
    <svg viewBox="0 0 720 300" role="img" aria-label="회원이 100만원을 결제하면 다랜드가 120만 포인트를 주고, 회원이 포인트로 업체 상품을 사면 다랜드가 업체에 공급가를 준다. 소개자는 소개 감사 포인트를 받는다.">
      <defs>
        <marker id="ah" viewBox="0 0 10 10" refX="9" refY="5" markerWidth="7" markerHeight="7" orient="auto-start-reverse"><path d="M0 0 L10 5 L0 10 z" fill="context-stroke"/></marker>
      </defs>
      <rect class="box" x="290" y="14" width="140" height="56" rx="8"/>
      <text class="ttl" x="360" y="38" text-anchor="middle">소개자</text>
      <text class="sub" x="360" y="57" text-anchor="middle">회원 누구나</text>

      <rect class="box" x="10" y="130" width="130" height="76" rx="8"/>
      <text class="ttl" x="75" y="163" text-anchor="middle">회원</text>
      <text class="sub" x="75" y="183" text-anchor="middle">사는 사람</text>

      <rect class="box-main" x="290" y="130" width="140" height="76" rx="8"/>
      <text class="ttl" x="360" y="158" text-anchor="middle">다랜드</text>
      <text class="sub" x="360" y="177" text-anchor="middle">남는 돈 =</text>
      <text class="sub" x="360" y="194" text-anchor="middle">판매가 − 공급가</text>

      <rect class="box" x="580" y="130" width="130" height="76" rx="8"/>
      <text class="ttl" x="645" y="163" text-anchor="middle">공급업체</text>
      <text class="sub" x="645" y="183" text-anchor="middle">상품 · 재고</text>

      <line class="cash" x1="142" y1="150" x2="286" y2="150" marker-end="url(#ah)"/>
      <text class="lbl" x="214" y="141" text-anchor="middle">① ${man(UNIT)}원 결제</text>
      <line class="pts" x1="288" y1="186" x2="144" y2="186" marker-end="url(#ah)"/>
      <text class="lbl" x="214" y="206" text-anchor="middle">② 포인트 ${man(UNIT + DEP)}P</text>
      <text class="sub" x="214" y="223" text-anchor="middle">(${man(DEP)}P는 추가 20만P)</text>

      <path class="pts" d="M645 208 V262 H75 V210" marker-end="url(#ah)"/>
      <text class="lbl" x="360" y="282" text-anchor="middle">③ 상품 · 서비스 (회원 포인트에서 판매가만큼 빠짐)</text>

      <line class="cash" x1="432" y1="168" x2="576" y2="168" marker-end="url(#ah)"/>
      <text class="lbl" x="504" y="159" text-anchor="middle">④ 공급가</text>
      <text class="sub" x="504" y="186" text-anchor="middle">제공 완료한 주문만</text>

      <line class="pts" x1="360" y1="128" x2="360" y2="74" marker-end="url(#ah)"/>
      <text class="lbl" x="372" y="98">⑤ 소개 감사 포인트 ${man(FEE)}P</text>
      <text class="sub" x="372" y="116">결제 1건에 한 번만</text>
    </svg>
    </div>
    <figcaption>굵은 금색 선은 돈, 점선은 포인트와 상품입니다. 회사가 내준 포인트는 판매 마진(판매가 − 공급가)으로만 메웁니다.</figcaption>
  </figure>
</section>

<section>
  <h2>4. 계약 1건의 손익 계산</h2>
  <p class="lead">회원 한 사람이 ${man(UNIT)}원을 결제하고 포인트를 끝까지 썼을 때를 계산합니다.</p>
  <div class="formula">회사 손익 = 남는 돈 − 내줄 값 × 공급가 비율
    <small>공급가 비율 = 공급가 ÷ 판매가. 판매 마진 = 100% − 공급가 비율. 손익이 0이 되는 판매 마진 = 1 − (남는 돈 ÷ 내줄 값)</small>
  </div>
  <div class="tbl"><table>
    <thead><tr><th>경우</th><th class="r">남는 돈</th><th>내줄 값 (포인트)</th><th class="r">합계</th><th class="r">필요한 판매 마진</th></tr></thead>
    <tbody>
    ${cases.map((c) => `<tr><th>${esc(c.name)}</th><td class="r">${man(c.cash)}원</td><td>${c.parts.map((p) => `${esc(p[0])} ${man(p[1])}`).join(" + ")}</td><td class="r">${man(c.goods)}P</td><td class="r"><b>${r1(c.margin)}% 이상</b></td></tr>`).join("\n    ")}
    </tbody>
  </table></div>
  <p class="note">소개 감사 포인트 ${man(FEE)}P는 결제 1건에 한 번만 나갑니다. 업적은 이 소개 감사 포인트의 누적일 뿐이라 따로 더 나가는 것이 없습니다.</p>

  <h3>판매 마진별로 회사에 남는 금액 (계약 1건)</h3>
  <div class="tbl"><table>
    <thead><tr><th>판매 마진</th>${cases.map((c) => `<th class="r">${esc(c.name)}</th>`).join("")}</tr></thead>
    <tbody>
    ${marginSteps.map((m) => `<tr><th class="num">${m}%</th>${cases.map((c) => { const v = profitAt(c, m) / 10000; return `<td class="r ${v >= 0 ? "plus" : "minus"}">${v >= 0 ? "+" : "−"}${r1(Math.abs(v))}만원</td>`; }).join("")}</tr>`).join("\n    ")}
    </tbody>
  </table></div>
  <p class="note">읽는 법: 마진 25%인 상품만 팔리면 캐시백과 소개 감사 포인트까지 다 치르고 ${r1(profitAt(cases[2], 25) / 10000)}만원이 남습니다. 마진 20%면 ${r1(Math.abs(profitAt(cases[2], 20) / 10000))}만원이 모자랍니다. 그래서 판매 마진이 높은 상품과 서비스의 비중이 계속 늘어야 합니다.</p>
</section>

<section>
  <h2>5. 소개 감사 포인트가 풀리는 순서</h2>
  <p class="lead">소개한 회원이 ${man(UNIT)}원을 결제해 결제하면 소개 감사 포인트 ${man(FEE)}P가 생깁니다. 바로 쓸 수 있는지는 몇 번째 유치인지로 갈립니다.</p>
  <h3>첫 번째 유치</h3>
  ${flow([
    { k: "소개한 회원", t: `${man(UNIT)}원 결제`, d: "120 장보기" },
    { k: "소개자", t: `소개 감사 포인트 ${man(FEE)}P`, d: "바로 쓸 수 있음 (초록불)", tone: "good" },
  ])}
  <h3>두 번째 유치부터</h3>
  ${flow([
    { k: "소개한 회원", t: `${man(UNIT)}원 결제`, d: "120 장보기" },
    { k: "소개자", t: `소개 감사 포인트 ${man(FEE)}P 대기`, d: "아직 못 씀 (빨간불)", tone: "bad" },
    { k: "소개한 회원의 주문", t: "제공 완료될 때마다", d: "판매가 − 공급가를 쌓음" },
    { k: `쌓인 금액 ${man(RELEASE)}원 도달`, t: `소개 감사 포인트 ${man(FEE)}P 풀림`, d: "쓸 수 있음 (초록불)", tone: "good" },
  ])}
  <p class="note">${man(RELEASE)}원 = 결제액의 ${bm.REFERRAL_RELEASE_PERCENT}% = 추가 20만P 20% + 소개 감사 포인트 5%. 회사가 그 회원에게서 내준 만큼을 벌었을 때 풀어 줍니다. 마진 25% 상품으로 ${man(UNIT)}P를 다 쓰면 정확히 ${man(RELEASE)}원이 쌓입니다.</p>
</section>

<section>
  <h2>6. 결제 없이 여는 길: 소개 감사 포인트를 하나씩 쌓기</h2>
  <p class="lead">가입한 회원은 누구나 추천 코드를 갖습니다. 사용자와 소개자가 같은 사람일 수 있습니다.</p>
  <div class="formula">업적 = 초록불이 된 소개 감사 포인트의 누적
    <small>소개 감사 포인트가 풀릴 때마다 그만큼만 쓸 수 있는 포인트가 됩니다. ${man(UNIT)}P를 한꺼번에 주지 않고, 추가 20만P도 생기지 않습니다.</small>
  </div>
  <div class="tbl"><table>
    <thead><tr><th>소개한 회원의 결제 계약</th><th class="r">쓸 수 있게 된 포인트</th><th>가입 계정 ${man(UNIT)}P 중</th></tr></thead>
    <tbody>
    ${[1, 5, 10, CONTRACTS].map((n) => `<tr><th class="num">${n}건</th><td class="r">${man(FEE * n)}P</td><td>${FEE * n >= bm.ACHIEVEMENT_TARGET ? `<span class="plus">전부 열림</span>` : `${man(bm.ACHIEVEMENT_TARGET - FEE * n)}P 남음`}</td></tr>`).join("\n    ")}
    </tbody>
  </table></div>
  <h3>앞 버전에서 두 번 계산되던 곳</h3>
  <div class="tbl"><table>
    <thead><tr><th>계약 20건이 모였을 때 소개자가 받는 것</th><th class="r">3.4까지 (잘못)</th><th class="r">지금</th></tr></thead>
    <tbody>
      <tr><th>소개 감사 포인트 ${man(FEE)}P × ${CONTRACTS}건</th><td class="r">${man(FEE * CONTRACTS)}P</td><td class="r">${man(FEE * CONTRACTS)}P</td></tr>
      <tr><th>업적 ${man(UNIT)}P 달성으로 여는 계정</th><td class="r minus">+ ${man(UNIT + DEP)}P</td><td class="r">없음</td></tr>
      <tr><th>합계</th><td class="r minus">${man(FEE * CONTRACTS + UNIT + DEP)}P</td><td class="r plus">${man(FEE * CONTRACTS)}P</td></tr>
    </tbody>
  </table></div>
  <p class="note">3.4까지는 같은 계약 20건에 대해 소개 감사 포인트와 업적 계정을 따로 줘서 ${man(UNIT + DEP)}P가 더 나갔습니다. 지금은 소개 감사 포인트 한 번만 나갑니다.</p>
  <p class="note">생태계 신호등은 4번 표의 첫 줄(${r1(bm.ECO_YELLOW_MARGIN)}%)과 마지막 줄(${r1(bm.ECO_GREEN_MARGIN)}%)을 기준선으로 삼아 실제 판매 마진을 빨간불 · 노란불 · 초록불로 보여 줍니다.</p>
</section>

<section>
  <h2>7. 버전별 비교표</h2>
  <p class="lead">색이 든 칸이 그 버전에서 바뀐 곳입니다.</p>
  <div class="tbl wide"><table>
    <thead><tr><th>항목</th>${majors.map((m) => `<th>버전 ${m}${m === latest.major ? " (지금)" : ""}</th>`).join("")}</tr></thead>
    <tbody>
    ${matrix.map((row) => `<tr><th>${esc(row.name)}</th>${row.cells.map((c, i) => `<td class="${c.changed ? (i > 0 ? "changed" : "") : "same"}">${c.changed ? esc(c.value) : "앞 버전과 같음"}</td>`).join("")}</tr>`).join("\n    ")}
    </tbody>
  </table></div>
</section>

<section>
  <h2>8. 고친 순서</h2>
  <p class="lead">지금까지 ${diffs.length}번 고쳤습니다. 최근 것이 위에 있습니다.</p>
  <ol class="revs">
  ${[...diffs].reverse().map((r) => `<li>
    <div class="rev-h"><span class="pill">${esc(r.id)}</span><b>${esc(r.title)}</b><span class="d">${esc(r.date)}</span></div>
    <p><b>왜</b> ${esc(r.why)}</p>
    <ul class="diff">${r.diffs.map((d) => `<li><b>${esc(d.name)}</b>${d.before ? `<div class="was"><span class="tag">전</span>${esc(d.before)}</div>` : ""}<div class="now"><span class="tag">${d.before ? "후" : "처음"}</span>${esc(d.after)}</div></li>`).join("")}</ul>
  </li>`).join("\n  ")}
  </ol>
  <p class="note">앱의 「버전 기록」 화면과 같은 기록에서 만든 표입니다. 기록에 한 덩어리를 더하면 두 곳이 함께 바뀝니다.</p>
</section>
</main>
</body>
</html>
`;

const out = path.join(here, "계산-원리.html");
writeFileSync(out, html, "utf8");
console.log(out, html.length);
