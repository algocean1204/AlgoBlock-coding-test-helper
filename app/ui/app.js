"use strict";
/* AlgoBlock 화면. 틀: 상태(S) → 그리기(render*) → 동작(서버 요청) → 다시 그리기.
   입력 칸은 누를 때 .value를 읽는다(도구가 값을 직접 넣고 단추를 눌러도 된다). 알림창(alert)은 쓰지 않는다. */

const $ = (id) => document.getElementById(id);
const esc = (t) => String(t ?? "").replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
const ico = (name) => `<svg class="ico" aria-hidden="true"><use href="#${name}"/></svg>`;

// 블록 종류: 이름과 한 줄 뜻(사용자가 스스로 묻는 순서의 낱말)
const KIND = {
  var_from_problem: ["문제에서 바로 오는 변수", "문제 글에 이미 나와 있는 값에 이름을 붙이는 자리"],
  var_during: ["풀이 중에 만드는 변수", "풀다 보니 새로 필요해진 값을 담아 두는 자리"],
  loop: ["반복", "같은 일을 여러 번 되풀이하는 자리"],
  condition: ["조건", "'이럴 때만'을 가려내는 자리"],
  branch: ["분기", "경우에 따라 다른 길로 갈라지는 자리"],
};
const LANG = { python: "Python", java: "Java", javascript: "JavaScript", cpp: "C++", rust: "Rust", go: "Go", kotlin: "Kotlin" }; // 이름 표시용. go·kotlin은 지원을 접어 예전 제출 기록의 이름을 보이려고만 둔다(고르는 목록은 CHOICES)
const TOOL = { python: "Python 3", java: "JDK(javac와 java)", javascript: "Node.js", cpp: "g++ 또는 clang++", rust: "Rust(rustc)" };
const CHOICES = Object.keys(TOOL); // 고를 수 있는 풀이 언어
// 푸는 방식 넷의 설명 한 곳. 방식 탭 곁의 ⓘ로 펴는 설명, 연결 안내, 해설 시작 칸이 모두 여기서 읽는다.
// 엔진의 이름은 solo·guide(가이드)·chair(생각하는 의자). explain은 튜터의 해설(혼자 풀기의 해설 칸에서 간다)
const WAY_INFO = {
  solo: { name: "혼자 풀기", line: "튜터 없이 풀어요. 막히면 힌트를 하나씩 봐요.", needsAi: false,
    does: "문제를 읽고 코드를 쓰고 제출해요. 막히면 미리 만들어 둔 힌트를 하나씩 열 수 있어요. 통과하면 해설과 실전 신호가 열려요.",
    when: "실전처럼 풀어 보고 싶을 때. 처음이라면 여기서 시작해요.",
    ai: "없음 — 힌트와 해설은 미리 만든 글이에요.",
    ready: "힌트와 해설을 열지 않고 제출 3번 안에 통과하면 ‘도움 없이 통과’로 세요." },
  chair: { name: "튜터의 질문으로", line: "튜터가 질문만 해요. 풀이 순서를 내가 찾아요.", needsAi: true,
    does: "튜터가 한 번에 질문 하나를 던져요. 답을 알려 주지 않고, 풀이를 이루는 블록을 내가 하나씩 찾아내게 이끌어요. 지금 블록의 코드를 적어 ‘블록 코드 확인’을 통과하면 다음 블록이 열려요.",
    when: "어디서부터 시작할지 모르겠지만, 풀이는 스스로 떠올리고 싶을 때.",
    ai: "보통 — 내가 답할 때마다 튜터가 읽고 다음 질문을 해요.",
    ready: "‘그 밖의 통과’로 남아요." },
  guide: { name: "튜터와 차례로", line: "튜터가 풀이 순서를 블록으로 보여 줘요. 블록마다 코드는 내가 써요.", needsAi: true,
    does: "튜터가 풀이를 블록으로 나눠 이름을 먼저 보여 주고, 앞에서부터 하나씩 열어요. 블록마다 내가 코드를 적고 ‘블록 코드 확인’으로 맞는지 봐요.",
    when: "풀이의 흐름은 받고, 코드로 옮기는 연습을 하고 싶을 때. 처음 보는 유형일 때.",
    ai: "적음~보통 — 블록 코드는 대부분 직접 돌려서 확인하고, 튜터의 말이 필요할 때만 AI를 써요.",
    ready: "‘그 밖의 통과’로 남아요." },
  explain: { name: "튜터의 해설", line: "튜터가 풀이 전체를 순서대로 설명해요.", needsAi: true,
    does: "튜터가 이 문제의 풀이를 처음부터 끝까지 글로 설명해요. 내가 답하는 것은 없어요.",
    when: "충분히 해 보고도 막혔을 때, 또는 풀고 난 뒤 다른 설명을 읽고 싶을 때. 스스로 찾아보고 싶다면 ‘튜터의 질문으로’를 먼저 해 보세요.",
    ai: "적음 — 문제와 언어마다 한 번만 써요.",
    ready: "통과하기 전에 받으면 ‘그 밖의 통과’로 남아요." },
};
// 시작하는 동안의 말. 튜터 둘은 탭을 누르면 바로 시작하고, 해설은 단추로 시작한다(유료 호출이고 답을 보는 일이라)
const START = { chair: "튜터가 문제를 읽고 첫 질문을 준비하는 중…", guide: "튜터가 문제를 읽고 첫 블록을 준비하는 중…", explain: "해설을 쓰는 중…" };
/** 방식 하나의 설명(무엇을 해요 · 이럴 때 · AI 사용량 · 준비도). ⓘ로 펴는 칸이 쓴다. */
const wayInfoHtml = (k) => { const w = WAY_INFO[k]; return `<dl><dt>무엇을 해요</dt><dd>${w.does}</dd><dt>이럴 때</dt><dd>${w.when}</dd><dt>AI 사용량</dt><dd>${w.ai}</dd><dt>준비도</dt><dd>${w.ready}</dd></dl>`; };
/** ⓘ 단추와 그 설명 칸. where는 같은 방식이 한 화면에 둘 나올 때 구분한다(머리·해설 단추). */
const infoBtn = (k, where) => `<button type="button" class="info-btn" data-way-info="${k}:${where}" aria-expanded="${S.wayInfo === `${k}:${where}`}" aria-controls="wayinfo-${k}-${where}" aria-label="${WAY_INFO[k].name} 설명">${ico("i-info")}</button>`;
const infoBox = (k, where) => `<div class="info" id="wayinfo-${k}-${where}" role="region" aria-label="${WAY_INFO[k].name} 설명"${S.wayInfo === `${k}:${where}` ? "" : " hidden"}>${wayInfoHtml(k)}</div>`;
/* 색 이름표(7번): 단계 1~5, 주제 다섯 갈래, 쓰는 방법(태그. 색 없음), 검증. 색만으로 뜻을 전하지 않게 글자와 같이 쓴다 */
const GROUP = { hash: "ds", stack_queue: "ds", heap: "ds", brute_force: "search", dfs: "search", bfs: "search", binary_search: "search",
  graph: "graph", dijkstra: "graph", greedy: "design", dp: "design", two_pointer: "design", sort: "impl", simulation: "impl", implementation: "impl" };
const GROUP_NAME = { ds: "자료구조", search: "탐색", graph: "그래프", design: "설계", impl: "구현" };
const lvBadge = (n) => (n ? `<span class="lvb l${n}">${n}단계</span>` : "");
const themeChip = (key, name) => (name ? `<span class="theme-chip g-${GROUP[key] || "none"}"${GROUP[key] ? ` title="${GROUP_NAME[GROUP[key]]} 갈래"` : ""}>${esc(name)}</span>` : "");
/** 문제 화면의 풀이법 태그: 풀기 전에는 가리고 '풀이법 태그 보기'로 연다. 통과했거나 힌트·해설을 봤으면 이미 보인다.
    연 것은 화면에서만 바뀌고 도움으로 세지 않는다(준비도·기록에 영향 없음). 목록은 통과한 문제의 태그만 보인다. */
const tagsHtml = (p) => (!(p.tags || []).length ? "" : p.passed > 0 || p.study.hints_seen > 0 || p.study.solution_open || S.tagsOpen ? tagChips(p.tags)
  : '<button type="button" id="tags-open" class="chip chip-btn">풀이법 태그 보기</button>');
const tagChips = (tags) => (tags || []).map((t) => `<span class="chip">${esc(t)}</span>`).join("");
const VERIFIED = { all: ["ok", "검증됨"], examples: ["mid", "예시만"], none: ["warn", "검증 못 함"] };
const verifiedBadge = (p) => (VERIFIED[p.verified] ? `<span class="vbadge ${VERIFIED[p.verified][0]}" title="${esc(p.verified_name)}"><i aria-hidden="true"></i>${VERIFIED[p.verified][1]}</span>` : "");
const MANY_HEAD = "예시와 다른 답이에요 — 맞는지 가릴 수 없어요"; // 답이 여럿일 수 있는 문제에서 값만 달랐다(틀렸다고 단정하지 않는다)
const CASE_STATE = { passed: "통과", failed: "답이 달라요", runtime_error: "실행 중 오류", timeout: "시간 초과", skipped: "돌리지 않음", output_limit: "출력이 너무 많아요", memory_limit: "메모리를 너무 많이 썼어요" };
const JUDGE_STATE = {
  entry_missing: ["solution 함수를 찾지 못했어요", "함수 이름과 인자를 시작 코드와 같게 써 주세요."],
  undecided: ["채점할 함수를 찾지 못했어요", "solution이라는 이름의 함수 하나에 풀이를 담아 주세요."],
  toolchain_missing: ["이 기기에 이 언어를 실행할 도구가 없어요", ""],
  no_cases: ["채점할 테스트 케이스가 없어요", ""],
  bad_case: ["테스트 케이스를 읽지 못했어요", "넣을 값이 대괄호로 감싼 목록인지 확인해 주세요."],
  unsupported_signature: ["이 함수 모양은 채점할 수 없어요", "solution 함수의 인자와 형을 시작 코드 그대로 두었는지 확인해 주세요."],
  compile_error: ["컴파일 오류가 났어요", ""], // Python·JavaScript는 컴파일하지 않으니 '문법 오류'(judgeFail)
  timeout: ["시간 안에 끝나지 않았어요", ""],
};
const JUDGE_PROGRAM = { entry_missing: ["프로그램의 시작점을 찾지 못했어요", "시작 코드처럼 main(Java는 public class Main 안의 main)에서 표준 입력을 읽어 주세요."] }; // 표준 입출력 문제에서 다른 말을 쓰는 것
const program = () => !!(S.problem && S.problem.mode === "program"); // 지금 문제가 표준 입출력(프로그램 방식)인가
// 코드가 어느 언어처럼 보이는가(고른 언어와 다르면 알린다). 앞에서부터 처음 맞는 것. C++의 class Solution { public: 은 #include가 없으면 Java로 보일 수 있다
const LOOKS = [["cpp", /#include/], ["rust", /\bfn solution\b/], ["python", /\bdef solution\b/], ["javascript", /\bfunction solution\b/], ["java", /\bclass Solution\b[\s\S]*\bpublic\b/]];
const looksLike = (code) => (LOOKS.find(([, re]) => re.test(code)) || [null])[0];
const ERR = {
  llm_timeout: "튜터 응답이 너무 오래 걸려 멈췄어요. 한 번 더 보내 주세요.",
  llm_not_configured: "AI가 연결되어 있지 않아요. 오른쪽 위 ‘설정’의 ‘AI 연결’에서 연결해 주세요.",
  llm_failed: "튜터가 답을 만들지 못했어요. 잠시 뒤 다시 보내 주세요. 계속되면 ‘설정’의 ‘AI 연결’에서 연결 상태를 확인해 주세요.",
  file_missing: "필요한 파일을 찾지 못했어요. 앱을 닫았다가 다시 열어 주세요.",
  invalid_output: "튜터의 답이 규칙에 맞지 않아 보여 주지 않았어요. 한 번 더 보내 주세요.",
  already_started: "이미 시작한 대화예요.",
  not_submitted: "코드를 한 번 제출한 뒤에 피드백을 받을 수 있어요.",
  network: "앱과 연결이 끊겼어요. 앱을 닫았다가 다시 열어 주세요.",
};

const S = {
  view: "", pid: null, problem: null, session: null, facts: {}, hasFeedback: false,
  mode: null, // 오른쪽 칸: solo, guide, chair, explain(튜터의 해설). 문제를 받기 전에만 null
  tried: null, // 이 문제에서 스스로 시작해 본 튜터 방식(같은 방식을 다시 스스로 시작하지 않는다. 탭을 누르면 다시 한다)
  startAfter: false, // 다른 일을 기다리느라 시작하지 못했다(그 일이 끝나면 시작한다)
  soloOpen: null, // 혼자 풀기에서 펼친 칸: null(접힘), hint, sol
  talk: "chair", // 블록 이름을 어느 대화 기준으로 볼지(해설을 보는 동안에도 직전 대화 기준)
  codeTab: "direct",
  blockCode: {}, // 블록 id → {code, by: "me" | "tutor"}
  result: null, // 마지막 채점 결과 또는 {alert: 알림}. 예시 실행이면 run: true, 직접 입력이면 own: true(서버의 error는 오류 글이라 알림과 이름을 나눈다)
  solo: null, // 혼자 풀기: {shown: 본 힌트들, seen, total, sol: 해설, ask: 포기 확인 중, note}
  codeAsk: null, // 코드 칸 확인을 기다리는 일: restore(체크포인트로 되돌리기), clear(초기화), pull(블록 코드 가져오기로 바꾸기)
  fillAsk: null, // '이 블록 채우기'로 적은 코드를 바꿀지 묻는 블록 id
  ownAsk: null, // 의자에서 '끝까지 내 방식으로 쓰기'를 묻는 블록 id(찾지 않은 뒤 블록의 이름이 보인다)
  casesOpen: null, // 케이스 목록을 사용자가 펼쳤는지(null이면 기본값)
  sending: null, // 보내는 중인 내 말 {where, text}
  debug: null, // {open, messages, line, code, passed, note}
  note: {}, // 자리별 알림 {chat, start, blocks}
  codeNote: "",
  fb: null, wantFeedback: false,
  busy: null, // AI 줄의 기다림 {label, where, t0}: 대화·시작·채우기·해설·피드백·디버그와 그 밖의 일
  running: null, // 실행 줄의 기다림(예시 실행·제출). AI 줄과 서로 기다리지 않는다
  skipping: false, // '이대로 넘어가기'·'끝까지 내 방식으로 쓰기' 요청이 끝나지 않았다(두 줄과 따로. 그동안 두 단추를 잠근다)
};

/* ── 서버 ── */
let leaving = false; // 창을 닫는 중이면 저장 요청이 끊기지 않게 한다
const MODEL_PATHS = ["/api/turn", "/api/fill", "/api/explain", "/api/feedback", "/api/debug", "/api/problems/read"]; // 모델을 부를 수 있는 요청
let keyBad = false; // 모델 키가 맞지 않다는 답을 받았다(다음 모델 요청이 성공하거나 키를 다시 넣으면 걷는다)
async function api(path, body) {
  try {
    const r = await fetch(path, { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(body || {}), keepalive: leaving });
    const data = await r.json();
    const out = r.ok ? { ok: true, data } : { ok: false, error: data.detail || { code: "unknown", message: "" } };
    if (out.ok ? MODEL_PATHS.includes(path) || ["/api/key", "/api/key/delete"].includes(path) : out.error.code === "llm_auth_failed") setKeyBad(!out.ok);
    return out;
  } catch (e) {
    return { ok: false, error: { code: "network", message: "" } };
  }
}

/** 머리글의 연결 표시: 키가 맞지 않으면 경고색 '키 확인 필요'. */
function setKeyBad(bad) {
  if (keyBad === bad) return;
  keyBad = bad;
  if (ACCOUNTS) renderAccounts(ACCOUNTS);
}

function errorNote(error) {
  const known = ERR[error.code];
  const text = known || error.message || "알 수 없는 오류가 났어요. 다시 해 보세요.";
  return { type: "error", text, conn: error.code === "llm_not_configured" || error.code === "llm_auth_failed" }; // 키가 틀렸으면 설정의 AI 연결로 가는 단추
}

/** 도움 없이 푼 문제의 기준 한 줄(#111). 기본 문제를 이번 풀이에서 아직 도움 없이 풀고 있을 때만 보인다. 서버가 준 값에, 이 화면에서 방금 쓴 도움을 더해 거른다. */
const talkedWith = () => !!S.session && ((S.session.chair || []).length > 0 || (S.session.guide || []).length > 0 || !!S.session.explain);
const aidOpen = () => !!S.problem && S.problem.builtin && S.problem.study.unaided_open && !(S.solo && S.solo.seen) && !talkedWith();
const aidNote = () => (aidOpen() ? '<p class="aid-note hint">힌트·튜터·해설을 쓰고 통과하면 ‘그 밖의 통과’로 남아요. 준비도는 도움 없이 통과한 문제만 세요.</p>' : "");
const noteHtml = (n) => !n ? "" : `<div class="note ${n.type || ""}" role="${n.type === "error" ? "alert" : "status"}"><span>${esc(n.text)}</span>${n.conn ? '<button type="button" class="btn small" id="note-conn">연결하기</button>' : ""}${n.again ? '<button type="button" class="btn small" id="prep-again" data-model>다시 준비</button>' : ""}${n.retry ? '<button type="button" class="btn small" id="start-again" data-model>다시 시작</button>' : ""}</div>`;
const PREP_FAILED = { type: "error", text: "튜터가 풀이 순서를 준비하지 못했어요.", again: true }; // 보낸 것이 없으니 '한 번 더 보내 주세요'라고 하지 않는다
const say = (text) => { $("status").textContent = text || ""; };
let carried = ""; // 다음 화면에서 보여 줄 상태 문구(화면을 옮기면 상태 문구를 지우므로, 옮기며 남길 말은 여기에)
const sayNext = (text) => { carried = text; };

/* ── 기다림: 무엇을 하는지와 지난 초를 보여 주고, 모델을 부르는 단추를 잠근다.
   줄이 둘이다: AI 줄(S.busy)과 실행 줄(S.running, 예시 실행·제출). AI가 답하는 동안에도 실행·제출이 되고, 같은 줄 안에서는 겹치지 않는다.
   언어 바꾸기는 두 줄을 다 잡는다(코드와 대화가 함께 바뀐다). 실행 줄의 단추는 data-model="run" ── */
const laneOf = (where) => (where === "result" ? "running" : "busy");
const langBusy = () => !!(S.busy && S.busy.where === "lang");
const secs = (b = S.busy) => (b ? Math.round((Date.now() - b.t0) / 1000) : 0);
const since = (t0) => Math.round((Date.now() - (t0 || Date.now())) / 1000);
const LATE = "조금 더 걸리고 있어요.";
const late = (n, text) => (n > 30 ? LATE : text); // 걸린다고 말한 시간(30초)을 넘기면 말을 바꾼다
setInterval(() => {
  document.querySelectorAll("[data-since]").forEach((el) => { el.textContent = `${since(Number(el.dataset.since))}초`; }); // 기다림 밖의 진행 줄(튜터 준비)도 초를 센다
  document.querySelectorAll("[data-slow]").forEach((el) => { el.textContent = secs() > 10 ? ` · ${el.dataset.slow}` : ""; });
  document.querySelectorAll("[data-late]").forEach((el) => { el.textContent = late(parseInt(el.parentElement.querySelector(".secs").textContent, 10) || 0, el.dataset.late); });
}, 1000);

function applyBusy() {
  // 기다리는 동안 단추를 disabled로 잠그면 초점이 문서 맨 위로 떨어진다. aria-disabled로 두어 초점을 지키고, 누름은 막는다(아래 click)
  document.querySelectorAll("[data-model]").forEach((el) => { el.disabled = false; if (el.dataset.model === "run" ? S.running || langBusy() : S.busy) el.setAttribute("aria-disabled", "true"); else el.removeAttribute("aria-disabled"); });
  if (S.view === "code" && noTool()) $("run").disabled = $("submit").disabled = $("run-own-go").disabled = true; // 이 기기에 언어 도구가 없으면 실행·제출을 못 한다
  $("timer").textContent = S.busy || S.running ? `${secs(S.busy || S.running)}초` : "";
  document.querySelectorAll("[data-secs]").forEach((el) => { el.textContent = `${secs(S[el.dataset.secs])}초`; });
}

async function work(label, where, fn, slow) { // slow: 10초를 넘기면 덧붙일 말(모델이 아니라 코드를 돌리는 기다림)
  const lane = laneOf(where);
  if (S[lane] || (lane === "running" ? langBusy() : where === "lang" && S.running)) return null;
  S[lane] = { label, where, t0: Date.now(), slow, pid: S.pid }; // pid: 이 기다림을 시작한 문제(다른 문제 화면에서 진행 글을 그 문제의 것으로 보이지 않게)
  say(label);
  render();
  const ticker = setInterval(applyBusy, 1000);
  try {
    return await fn();
  } finally {
    clearInterval(ticker);
    S[lane] = null;
    if (lane === "busy") S.sending = null;
    render();
    perfDone();
    if (S.startAfter && !S.busy && !S.running) { S.startAfter = false; maybeStart(); } // 기다리는 동안 누른 튜터 탭
  }
}

const DOTS = '<span class="dots" aria-hidden="true"><i></i><i></i><i></i></span>';
const waitLine = (where) => { // 문구가 걸리는 시간을 말하면(…걸려요) 따로 붙이지 않는다
  const lane = laneOf(where), b = S[lane];
  return b && b.where === where ? `${DOTS}<span>${esc(b.label)} <span class="secs" data-secs="${lane}">${secs(b)}초</span>${b.slow ? `<span data-slow="${esc(b.slow)}"></span>` : /걸려요$/.test(b.label) ? "" : " · 보통 5~25초 걸려요"}</span>` : "";
};

/* ── 반응 속도(개발용 연결로 띄웠을 때만): 누름 → 첫 화면 변화 → 끝을 performance.mark로 찍고 window.__ab.perf에 둔다. 기기 밖으로 보내지 않는다 ── */
const perfBox = () => (ACCOUNTS && ACCOUNTS.dev ? (window.__ab ??= { perf: {} }).perf : null);
let pressed = null; // 마지막 누름 {key, t0}
/** key: 남길 이름(press_to_paint_ms, send_to_clear_ms, tab_to_change_ms). 첫 화면 변화는 누른 뒤 처음 그려진 때다. */
function perfPress(e, key) {
  const perf = perfBox();
  if (!perf) return;
  const at = pressed = { key, t0: e.timeStamp };
  performance.mark("ab-press", { startTime: at.t0, detail: key });
  requestAnimationFrame(() => setTimeout(() => { // 다음 그림이 그려진 뒤
    performance.mark("ab-paint", { detail: key });
    perf.press_to_paint_ms = perf[key] = Math.round(performance.now() - at.t0);
  }));
}
function perfDone() {
  const perf = perfBox();
  if (!perf || !pressed) return;
  performance.mark("ab-done", { detail: pressed.key });
  perf.press_to_done_ms = Math.round(performance.now() - pressed.t0);
  pressed = null;
}
const pending = (where) => (S.busy && S.busy.where === where ? `<div class="msg tutor pending"><span class="who">튜터</span><div class="bubble">${waitLine(where)}</div></div>` : "");

/* ── 글 꾸미기: 코드 울타리, 표(| a | b |), 목록(- ), 소제목, `코드`, **굵게**, 표준 입출력 문제의 예제 구역 ── */
/* rich-pure:start 글 꾸미기 전체(esc 말고는 다른 것에 기대지 않는다). node로도 시험한다 */
/* inline-pure:start 코드와 수식 구간은 먼저 떼어 두고 나머지만 굵게·위첨자를 바꾼 뒤 되돌린다(코드·수식 속 **나 ^가 바뀌지 않는다). 수식은 $…$, $$…$$, \(…\), \[…\]: 여는 $ 뒤나 닫는 $ 앞이 공백이거나 닫는 $ 뒤가 숫자면 수식이 아니다(금액). 줄 단위라 여러 줄에 걸친 수식은 보지 않는다 */
function inline(t) {
  const kept = [], raws = [];
  const hold = (html, raw) => `\u0000${kept.push(html) && raws.push(raw ?? html) - 1}\u0000`;
  const back = (x) => x.replace(/\u0000(\d+)\u0000/g, (_, n) => raws[n]); // 수식 안에 든 코드 자리는 쓴 그대로
  const text = String(t ?? "").replace(/\u0000/g, "").replace(/`([^`\n]+)`/g, (_, code) => hold(`<code>${esc(code)}</code>`, `\`${code}\``))
    .replace(/\$\$(.+?)\$\$|\\\[((?:(?!\\\[).)+?)\\\]|\\\(((?:(?!\\\().)+?)\\\)|\$(?=[^\s$])([^$\n]*?\S)\$(?![\d$])/g, (all, d1, d2, i1, i2, at, whole) => {
      const tex = back(d1 ?? d2 ?? i1 ?? i2);
      // 받은 수식만 코드 자리를 쓴 그대로 되돌린다. 거절한 구간(앞에 \$나 $$가 붙은 $…$)은 코드 자리를 그대로 두어 코드로 보인다
      return tex.trim() && !(i2 !== undefined && /[\\$]/.test(whole[at - 1] || "")) ? hold(`<span class="math" data-tex="${esc(tex)}"${i1 === undefined && i2 === undefined ? ' data-display="1"' : ""}>${esc(back(all))}</span>`) : all;
    });
  return esc(text).replace(/\*\*([^*\n]+)\*\*/g, "<strong>$1</strong>").replace(/(^|[^\w.^])(\d+)\^(\d+)(?![\w^])/g, "$1$2<sup>$3</sup>")
    .replace(/\u0000(\d+)\u0000/g, (_, n) => kept[n]);
}
/* inline-pure:end */
const HEADING = /^(문제 설명|제한 ?사항|입출력 예( 설명)?|입출력 예 ?#\d+|입력|출력|예시)$/;
// 예제 구역의 머리(서버 sample_cases와 같은 규칙): 머리 다음부터 다음 머리나 빈 줄 둘 전까지가 그 예제의 글이다
const SAMPLE_HEAD = /^(?:#+\s*)?(예제\s*입력|입력\s*예|sample\s+input|예제\s*출력|출력\s*예|sample\s+output)\s*(\d+)\s*(?:복사)?\s*:?$/i;

/** program: 표준 입출력 문제. 예제 구역은 글 그대로 <pre>에 담고, 같은 번호의 입력·출력은 두 칸으로 나란히 둔다. */
// 탭·공백으로 나눈 입출력 예 표(서버 table_cases·flat_table과 같은 규칙의 가장 작은 판정): 머리 줄의 마지막 칸이 결과 낱말이고 뒤 줄들의 칸 수가 맞을 때만 표다
const RESULT_HEADS = new Set(["result", "return", "answer", "결과", "반환", "출력"]);
const tabCells = (line) => line.trim().split(/\t|\s{2,}/).filter((cell) => cell.trim());
/** 칸 구분이 공백 하나로 접힌 표 한 줄('[1, 2, 3] 5 "a b"')의 값들. 값(수, 따옴표 글, 괄호로 묶은 것, 참·거짓·null)이 아닌 것이 있으면 null. */
function flatCells(line) {
  const out = [], row = line.trim();
  let at = 0;
  while (at < row.length) {
    let end = at, depth = 0, quote = "";
    do {
      const c = row[end];
      if (quote) { if (c === "\\") end += 1; else if (c === quote) quote = ""; }
      else if (c === '"' || c === "'") quote = c;
      else if ("[{".includes(c)) depth += 1;
      else if ("]}".includes(c)) depth -= 1;
      end += 1;
    } while (end < row.length && (quote || depth > 0 || !/\s/.test(row[end])));
    const cell = row.slice(at, end);
    if (quote || depth || !(/^["'[{]/.test(cell) || /^-?\d+(\.\d+)?([eE][-+]?\d+)?$|^(true|false|null|True|False|None)$/.test(cell))) return null;
    out.push(cell);
    at = end;
    while (at < row.length && /\s/.test(row[at])) at += 1;
  }
  return out;
}
/** 글 안의 탭·공백 표를 마크다운 표 줄(| a | b |)로 바꾼다. 마크다운 표는 그대로. */
function plainTables(text) {
  const lines = text.split("\n");
  for (let at = 0; at < lines.length; at += 1) {
    if (lines[at].trim().startsWith("|")) continue;
    const tabbed = tabCells(lines[at]), cells = tabbed.length >= 2 ? tabbed : lines[at].trim().split(/\s+/), read = tabbed.length >= 2 ? tabCells : flatCells;
    if (cells.length < 2 || !RESULT_HEADS.has(cells[cells.length - 1].replace(/[`* ]/g, "").toLowerCase())) continue;
    const rows = [];
    let end = at + 1;
    for (; end < lines.length; end += 1) {
      if (!lines[end].trim()) { if (rows.length) break; continue; }
      const row = read(lines[end]);
      if (!row || row.length !== cells.length) break;
      rows.push(row);
    }
    if (!rows.length) continue;
    const md = [cells, ...rows].map((row) => `| ${row.join(" | ")} |`);
    lines.splice(at, end - at, ...md);
    at += md.length - 1;
  }
  return lines.join("\n");
}

function rich(text, headings, program, figs) { // figs(n): 그림 n의 주소(없으면 자리 표시만). 그림 주소는 글이 아니라 이 앱이 정한다
  const out = [];
  let pairable = null; // 바로 앞에 놓은 예제 입력 {n, at}(같은 번호의 출력이 오면 두 칸으로 묶는다)
  String(text || "").split(/```[a-zA-Z0-9]*\n?/).forEach((part, i) => {
    if (i % 2) return out.push(`<pre class="code"><code>${esc(part.replace(/\s+$/, ""))}</code></pre>`);
    if (headings && !program) part = plainTables(part); // 문제 글(함수 방식)의 탭·공백 표
    let para = [], list = [], numbered = [], table = [], sample = null;
    const endSample = () => {
      if (!sample) return;
      const rows = sample.rows.join("\n").replace(/^\s*\n|\n\s*$/g, ""); // 앞뒤 빈 줄만 뗀다(줄 앞 공백은 답이다)
      const html = `<div class="sample"><h3>${esc(sample.head)}</h3>${rows.trim() ? `<pre class="code"><code>${esc(rows)}</code></pre>` : ""}</div>`;
      if (!sample.input && pairable && pairable.n === sample.n && pairable.at === out.length - 1) out[out.length - 1] = `<div class="io-pair">${out[out.length - 1]}${html}</div>`;
      else out.push(html);
      pairable = sample.input ? { n: sample.n, at: out.length - 1 } : null;
      sample = null;
    };
    const flush = (...keep) => {
      const what = (name) => keep.includes(name);
      if (para.length && !what("para")) { out.push(`<p>${para.map(inline).join("<br>")}</p>`); para = []; }
      if (list.length && !what("list")) { out.push(`<ul>${list.map((x) => `<li>${inline(x)}</li>`).join("")}</ul>`); list = []; }
      if (numbered.length && !what("numbered")) { out.push(`<ol${numbered[0][0] === 1 ? "" : ` start="${numbered[0][0]}"`}>${numbered.map(([, x]) => `<li>${inline(x)}</li>`).join("")}</ol>`); numbered = []; }
      if (table.length && !what("table")) {
        const rows = table.map((row) => row.replace(/^\||\|$/g, "").split("|").map((cell) => cell.trim())).filter((cells) => !cells.every((cell) => /^[-: ]*$/.test(cell)));
        out.push(`<div class="table-wrap"><table>${rows.map((cells, n) => `<tr>${cells.map((cell) => (n ? `<td>${inline(cell)}</td>` : `<th scope="col">${inline(cell)}</th>`)).join("")}</tr>`).join("")}</table></div>`);
        table = [];
      }
    };
    for (const line of part.split("\n")) {
      const t = line.trim(), head = program && SAMPLE_HEAD.exec(t);
      if (head) { flush(); endSample(); sample = { head: t.replace(/^#+\s*|\s*복사\s*:?$/g, ""), n: head[2], input: /입력|input/i.test(head[1]), rows: [], blank: 0 }; continue; }
      if (sample) {
        sample.blank = t ? 0 : sample.blank + 1;
        if (sample.blank < 2) { sample.rows.push(line); continue; }
        endSample();
        continue;
      }
      if (!t) { flush("table", "list", "numbered"); continue; } // 빈 줄은 문단만 끊는다. 표와 목록은 다른 글이 올 때까지 잇는다
      const fig = /^!\[[^\]\n]*\]\(fig:(\d{1,3})\)$/.exec(t); // 문제 글의 그림 한 줄 ![그림 n](fig:n)
      if (fig) {
        flush();
        const src = figs && figs(Number(fig[1]));
        out.push(src ? `<figure class="fig"><img src="${esc(src)}" alt="그림 ${fig[1]}"></figure>` : `<p class="fig-missing">[그림 ${fig[1]}]</p>`);
        continue;
      }
      if (t.startsWith("|") && t.length > 1) { flush("table"); table.push(t); continue; }
      if (/^[-•]\s+/.test(t)) { flush("list"); list.push(t.replace(/^[-•]\s+/, "")); continue; }
      const num = /^(\d{1,2})[.)]\s+(\S.*)$/.exec(t);
      if (num) { flush("numbered"); numbered.push([+num[1], num[2]]); continue; }
      const title = /^#{1,4}\s+(.+)$/.exec(t);
      if (title || (headings && HEADING.test(t))) { flush(); out.push(`<h3>${inline(title ? title[1] : t)}</h3>`); continue; }
      flush("para");
      para.push(t);
    }
    flush();
    endSample();
  });
  return out.join("");
}
/* rich-pure:end */

/* 수식: 글에 수식 구간(.math)이 생길 때만 KaTeX를 이 앱 안에서 불러온다(원격 주소 없음). 실패하면 원문 글이 그대로 남는다 */
let katexReady = null;
function loadKatex() {
  katexReady ??= new Promise((ok, fail) => {
    const css = document.createElement("link"), js = document.createElement("script");
    css.rel = "stylesheet"; css.href = "/katex/katex.min.css"; js.src = "/katex/katex.min.js";
    js.onload = () => ok(window.katex); js.onerror = () => { css.remove(); js.remove(); fail(); };
    document.head.append(css, js);
  }).catch(() => { katexReady = null; return null; }); // 받지 못하면 다음 수식에서 다시 받는다
  return katexReady;
}
async function renderMath() {
  const todo = [...document.querySelectorAll(".math[data-tex]:not([data-done])")];
  if (!todo.length) return;
  todo.forEach((el) => el.setAttribute("data-done", "1"));
  const katex = await loadKatex();
  if (!katex) return todo.forEach((el) => el.removeAttribute("data-done")); // 받지 못했으면 원문 그대로, 다음 글에서 다시 시도
  for (const el of todo) {
    if (!el.isConnected) continue;
    const original = el.textContent;
    try { katex.render(el.dataset.tex, el, { throwOnError: false, displayMode: "display" in el.dataset }); } catch { el.textContent = original; }
    if (el.querySelector(".katex-error")) el.textContent = original; // 깨진 수식은 KaTeX의 빨간 글 대신 쓴 그대로
  }
}
new MutationObserver(() => renderMath()).observe(document.body, { childList: true, subtree: true });

const kindChip = (kind) => (kind ? `<span class="kind kind-${esc(kind)}">${KIND[kind] ? ico("k-" + kind) : ""}${esc((KIND[kind] || [kind])[0])}</span>` : ""); // 종류가 없으면(코드와 맞지 않아 서버가 비웠다) 꼬리표를 그리지 않는다
/** 같은 HTML이면 다시 그리지 않는다(노드·초점·선택 범위가 그대로). 다시 그렸으면 참. 이 도우미로 그리는 칸은 다른 곳에서 innerHTML을 바꾸지 않는다. */
function setHtml(el, html) {
  if (el._html === html) return false;
  el.innerHTML = el._html = html;
  return true;
}
const meMsg = (text, sending) => `<div class="msg me${sending ? " sending" : ""}"><span class="who">나</span><div class="bubble">${esc(text)}</div></div>`;
/* long-pure:start 튜터 말 속의 긴 입력(대괄호 목록이나 `…` 안의 글)이 max자를 넘으면 앞부분만 남기고 전체는 따로 돌려준다(node로도 시험한다) */
function foldLong(text, max = 80) {
  const longs = [];
  let out = "", i = 0;
  while (i < text.length) {
    const c = text[i];
    if (c === "[" || c === "`") {
      let end = -1;
      if (c === "`") end = text.indexOf("`", i + 1);
      else { let depth = 0; for (let k = i; k < text.length; k += 1) { if (text[k] === "[") depth += 1; else if (text[k] === "]" && (depth -= 1) === 0) { end = k; break; } } }
      if (end > 0 && end + 1 - i > max) { longs.push(text.slice(i, end + 1)); out += `${text.slice(i, i + 40)}…${c === "`" ? "`" : "]"}`; i = end + 1; continue; }
    }
    out += c;
    i += 1;
  }
  return { text: out, longs };
}
/* long-pure:end */
const tutorBubble = (text) => `<div class="msg tutor"><span class="who">튜터</span><div class="bubble">${rich(text)}</div></div>`;

/* ── 화면 이동 ── */
function show(view) {
  const moved = S.view && S.view !== view;
  S.view = view;
  for (const name of ["home", "list", "new", "code", "feedback", "report", "settings"]) $("view-" + name).hidden = name !== view;
  const editing = location.hash.startsWith("#/edit/"); // 문제 수정은 등록 화면을 쓰지만 문제 목록에 속한다
  for (const [id, on] of [["nav-home", view === "home"], ["nav-list", editing || view === "list" || view === "code" || view === "feedback"], ["nav-report", view === "report"], ["nav-new", view === "new" && !editing]]) on ? $(id).setAttribute("aria-current", "page") : $(id).removeAttribute("aria-current");
  $("main").scrollTop = 0;
  if (view !== "settings") $("settings-link").removeAttribute("aria-current");
  if (moved) { say(carried); carried = ""; } // 앞 화면의 상태 문구를 남기지 않는다
  if (view !== "code") document.title = "AlgoBlock";
  if (!S.first) { S.first = true; if (view === "home") $("home-title").focus(); } // 첫 로드에서도 제목에 초점: Tab 한 번에 주 단추
  if (moved) $({ home: "home-title", list: "list-title", new: "new-title-h", code: "p-title", feedback: "fb-title", report: "report-title", settings: "set-title" }[view]).focus();
}

let lastHash = "";
const SET_PARTS = ["ai", "models", "solve", "look", "update"];
/** 설정: 분류마다 한 칸(#/settings/<분류>). 예전 연결 창의 칸을 그대로 옮겼다. 분류를 바꾸면 초점이 그 분류의 제목으로 간다. */
function showSettings(part, from) {
  const was = S.view === "settings";
  if (!SET_PARTS.includes(part)) part = "ai";
  if (!was) S.setFrom = from && from.startsWith("#/p/") ? from : ""; // 문제를 풀다 왔으면 돌아갈 길
  show("settings");
  document.title = "설정 · AlgoBlock";
  for (const k of SET_PARTS) {
    $("set-" + k).hidden = k !== part;
    k === part ? $("set-nav-" + k).setAttribute("aria-current", "page") : $("set-nav-" + k).removeAttribute("aria-current");
  }
  $("settings-link").setAttribute("aria-current", "page");
  $("set-back").hidden = !S.setFrom;
  if (S.setFrom) $("set-back").href = S.setFrom;
  if (!was) { $("conn-note").textContent = $("tools-note").textContent = ""; accounts(); loadTools(false); }
  else $("set-h-" + part).focus();
  if (part === "models" && ACCOUNTS) renderModels();
}

function route() {
  flushSaves();
  // 화면을 옮기면(뒤로 가기 포함) 코드 칸·블록·문제의 확인 줄과 원본 보기 창을 닫는다(돌아왔을 때 남은 확인 줄을 눌러 코드를 잃지 않게)
  S.codeAsk = S.fillAsk = S.ownAsk = null;
  $("reset-confirm").hidden = $("del-confirm").hidden = true;
  $("reset").hidden = $("p-edit").hidden = $("p-delete").hidden = false;
  if ($("asset").open) closeAsset();
  const [a, b, c] = location.hash.replace(/^#\/?/, "").split("/");
  const from = lastHash; lastHash = location.hash;
  if (S.view === "settings" && a !== "settings") setKeyShown(false); // 화면을 떠나면 입력한 키는 다시 가린다
  if (a === "settings") return showSettings(b, from);
  if (a === "p" && b) return c === "feedback" ? showFeedback(b) : showCode(b);
  if (a === "new") return showNew();
  if (a === "edit" && b) return showEdit(b);
  if (a === "report") return showReport();
  if (a === "list") return showList();
  return showHome();
}

function render() {
  const t0 = performance.now(), perf = perfBox();
  if (S.view === "code") renderCode();
  if (S.view === "feedback") renderFeedback();
  applyBusy();
  if (perf) perf.rerender_ms = Math.round(performance.now() - t0);
}

/* ── 02 문제 목록(홈): 입구 셋(문제 풀기 · 내 문제 넣기 · 내 기록) → 내 문제 → 기본 문제 단계(주제마다 한 줄, 단계마다 한 칸) ── */
const connected = () => !!(ACCOUNTS && ACCOUNTS.connected);
/** 다음 문제는 여기서 하나로 정한다: 학습 보고서의 ‘다음에 풀 문제’ 첫 문제(skipId는 뺀다). 홈의 ‘이어서 풀기’, 결과, 피드백, 보고서가 같이 쓴다. */
const nextOf = (next, skipId) => (next || []).find((n) => n.id !== skipId) || null;
const levelState = (p) => (p.solved ? ["done", "통과"] : p.submitted || p.touched ? ["tried", "푸는 중"] : ["", "아직 안 풂"]); // 제출이 없어도 코드를 손댔으면 푸는 중
/** 한 주제의 단계 칸들. 칸마다 그 단계의 문제로 간다(잠그지 않는다). 색은 단계, 채움·테두리·흐림은 상태. */
const levelCells = (name, mine) => `<span class="levels">${mine.map((p) => {
  const [cls, word] = levelState(p);
  return `<a class="lv l${p.level} ${cls}" href="#/p/${esc(p.id)}" title="${p.level}단계 · ${esc(p.title)} (${word})" aria-label="${esc(name)} ${p.level}단계 ${esc(p.title)}, ${word}">${p.level}</a>`;
}).join("")}</span>`;
const gdot = (key) => (GROUP[key] ? `<i class="gdot g-${GROUP[key]}" aria-hidden="true"></i>` : "");
const LEGEND = `<p class="hint legend"><span><i class="lv l1 done">1</i>통과(채움)</span><span><i class="lv l2 tried">2</i>푸는 중(테두리)</span><span><i class="lv l3">3</i>아직 안 풂(흐림)</span>
  <span>숫자가 단계예요. 1단계 청록에서 5단계 빨강으로 갈수록 어려워요.</span><span class="groups">${Object.entries(GROUP_NAME).map(([k, n]) => `<span><i class="gdot g-${k}" aria-hidden="true"></i>${n}</span>`).join("")}</span></p>`;

let LIST_LANG = ""; // 등록한 문제 목록에서 고른 언어(빈 글은 전체)
/** 홈(대시보드): '오늘 할 일' 하나. 문제는 서버의 큐 첫 문제(nextOf)이고 결과·피드백·학습 보고서의 '다음 문제'와 같은 규칙이다. */
async function showHome() {
  show("home");
  const [rep] = await Promise.all([api("/api/report"), api("/api/problems")]); // /api/problems가 오늘 출석을 찍는다
  if (S.view !== "home") return;
  S.homeAi = connected();
  const box = $("home-body");
  if (!rep.ok) return void (box.innerHTML = `${noteHtml(errorNote(rep.error))}<p class="home-links"><a class="btn" href="#/list">문제 목록 열기</a></p>`);
  const d = rep.data, sum = d.summary, next = nextOf(d.next), fresh = !sum.submissions && !d.themes.some((t) => t.state !== "new");
  const today = `<section class="today" aria-labelledby="today-h"><h2 id="today-h" class="entry-label">오늘 할 일</h2>
    ${next ? `<p class="today-title">${esc(next.title)}</p><p class="today-why">${lvBadge(next.level)}${next.theme_name ? `<span>${esc(next.theme_name)}</span>` : ""}<span>${fresh ? "첫 문제예요." : esc(next.why)}</span></p>
      <div class="today-do"><a class="btn primary big" href="#/p/${esc(next.id)}">${fresh ? "첫 문제 풀기" : "이어서 풀기"}</a>${fresh ? "" : '<a class="link" href="#/list">다른 문제 고르기</a>'}</div>`
    : '<p class="today-title">기본 문제를 모두 풀었어요</p><div class="today-do"><a class="btn primary big" href="#/list">문제 목록에서 고르기</a></div>'}</section>`;
  const more = fresh ? `<ol class="steps3"><li><strong>1 문제를 읽고 코드를 써요</strong><span>다섯 언어로 풀 수 있어요.</span></li>
      <li><strong>2 제출하면 바로 채점해요</strong><span>AI를 연결하지 않아도 돼요.</span></li>
      <li><strong>3 막히면 힌트나 튜터</strong><span>힌트는 미리 만들어 둔 것이고, 튜터는 AI를 연결하면 써요.</span></li></ol>
    <p class="home-links"><a class="link" href="#/list">다른 문제 고르기</a> · <a class="link" href="#/new">가진 문제 넣기</a> · <button type="button" class="link-btn" id="note-conn">AI 연결하기</button> · <button type="button" class="link-btn" id="tour-open2">1분 사용법 보기</button></p>`
    : `<p class="home-links muted">통과 ${sum.solved} / ${sum.total} · 출석 ${d.attendance.days}일 · <a class="link" href="#/list">문제 목록</a> · <a class="link" href="#/new">가진 문제 넣기</a></p>`;
  box.innerHTML = today + (fresh ? "" : homeStatus(d)) + more;
}

/** 홈의 준비도 칸: 도움 없이·그 밖의 통과를 막대와 글로 가르고(기준은 ⓘ로 편다), 남은 주제 셋과 더 공부할 주제, 그다음에 풀 문제를 둔다. */
function homeStatus(d) {
  const rd = d.readiness, sum = d.summary, aided = sum.solved - rd.solved, byKey = Object.fromEntries(d.themes.map((t) => [t.key, t]));
  const pct = (n) => (sum.total ? Math.round((100 * n) / sum.total) : 0);
  const open = S.ruleOpen === true;
  const left = rd.remaining.slice(0, 3).map((x) => { const nx = byKey[x.key] && byKey[x.key].next;
    return `<li><strong>${esc(x.name)}</strong><span>${esc(x.todo)}</span>${nx ? `<a class="link" href="#/p/${esc(nx.id)}">${esc(nx.title)}</a>` : ""}</li>`; }).join("");
  const weak = d.weaknesses.filter((x) => x.next).slice(0, 3), more = d.next.slice(1, 4);
  return `<section class="card ready" aria-labelledby="ready-h"><div class="ready-head"><h2 id="ready-h">준비도 <span class="muted">${esc(rd.label)}</span></h2><a class="link" href="#/report">학습 보고서에서 자세히</a></div>
    <p>${esc(rd.line)}</p>
    <div class="ready-bar" role="img" aria-label="통과한 기본 문제 ${sum.total}개 가운데 도움 없이 ${rd.solved}개, 그 밖의 통과 ${aided}개"><i class="a" style="width:${pct(rd.solved)}%"></i><i class="b" style="width:${pct(aided)}%"></i></div>
    <p class="ready-nums"><span><i class="swatch a" aria-hidden="true"></i>도움 없이 통과 ${rd.solved}</span><span><i class="swatch b" aria-hidden="true"></i>그 밖의 통과 ${aided}</span><span>기본 문제 ${sum.total}</span>
      <button type="button" class="info-btn" id="rule-info" aria-expanded="${open}" aria-controls="rule-short" aria-label="도움 없이 통과의 기준">${ico("i-info")}</button></p>
    <p class="info" id="rule-short"${open ? "" : " hidden"}>${esc(rd.rule_short)}</p>
    ${left ? `<ul class="points plain ready-left">${left}</ul>` : ""}</section>
    ${weak.length || more.length ? `<div class="sides${weak.length && more.length ? "" : " full"}">
      ${weak.length ? `<section class="card side weak"><h2>더 공부할 주제</h2><ul class="points">${weak.map((x) => `<li><strong>${esc(x.name)}</strong><span>${esc(x.why)}</span><a class="link" href="#/p/${esc(x.next.id)}">${esc(x.next.title)}</a></li>`).join("")}</ul></section>` : ""}
      ${more.length ? `<section class="side"><h2 class="list-label">그다음에 풀 문제</h2><ul class="rows">${more.map((n) => `<li><a class="row" href="#/p/${esc(n.id)}"><span><span class="row-title">${esc(n.title)}</span>
        <span class="badges">${lvBadge(n.level)}${n.theme_name ? `<span class="theme-chip">${esc(n.theme_name)}</span>` : ""}</span><span class="row-meta">${esc(n.why)}</span></span><span></span>${ico("i-caret")}<span class="sr-only">열기</span></a></li>`).join("")}</ul></section>` : ""}</div>` : ""}`;
}

async function showList() {
  show("list");
  const r = await api("/api/problems");
  if (S.view !== "list") return;
  if (!r.ok) return void ($("list-body").innerHTML = noteHtml(errorNote(r.error)));
  const all = r.data.problems, built = all.filter((p) => p.builtin);
  // 등록한 문제가 6개 이상이면 머리 옆에 언어 칩(전체 + 목록에 있는 언어). 화면에서만 거르고, 새로 고치면 전체로
  const ownLangs = [...new Set(all.filter((p) => !p.sample).map((p) => p.language))];
  if (!ownLangs.includes(LIST_LANG)) LIST_LANG = "";
  const chips = (list) => (list.length < 6 ? "" : `<div class="picks lang-filter" role="group" aria-label="등록한 문제를 언어로 거르기">${["", ...ownLangs].map((k) =>
    `<button type="button" class="pick" data-lang-filter="${esc(k)}" aria-pressed="${k === LIST_LANG}">${k ? esc(LANG[k] || k) : "전체"}</button>`).join("")}</div>`);
  const group = (id, title, list, filter) => (!list.length ? "" : `<div class="list-head"><h2 class="list-label" id="${id}">${title} ${list.length}개</h2>${filter ? chips(list) : ""}</div>
    <ul class="rows" aria-labelledby="${id}">${list.map((p) => `<li${filter ? ` data-lang="${esc(p.language)}"${LIST_LANG && p.language !== LIST_LANG && list.length >= 6 ? " hidden" : ""}` : ""}><a class="row" href="#/p/${esc(p.id)}">
      <span><span class="row-title">${esc(p.title)}</span>
        <span class="badges">${lvBadge(p.level)}${themeChip(p.theme, p.theme_name)}${verifiedBadge(p)}${p.passed > 0 ? tagChips(p.tags) : ""}</span>
        <span class="row-meta">${esc(LANG[p.language] || p.language)} · ${p.submitted ? `통과 ${p.passed} · 제출 ${p.submitted}` : "아직 풀지 않았어요"}</span></span>
      <span></span>${ico("i-caret")}<span class="sr-only">열기</span></a></li>`).join("")}</ul>`);
  let html = group("list-own", "내 문제", all.filter((p) => !p.sample), true);
  if (built.length) {
    html += `<div class="list-head"><h2 class="list-label" id="list-builtin">기본 문제 · 주제 ${r.data.themes.length}개</h2><span class="hint">주제마다 1단계부터 5단계까지 차례로 풀어요. 칸을 누르면 그 단계 문제가 열려요.</span></div>${LEGEND}
      <ul class="ladders" aria-labelledby="list-builtin">${r.data.themes.map((t) => `<li class="ladder-row">
        <span class="ladder-name">${gdot(t.key)}${esc(t.name)}<small>${t.solved}/${t.total}</small></span>
        ${levelCells(t.name, built.filter((p) => p.theme === t.key))}
        ${!t.next ? `<span class="ladder-next all">${ico("i-check")}모두 풀었어요</span>`
    : `<a class="ladder-next" href="#/p/${esc(t.next.id)}"><span class="muted">다음</span><span class="ladder-next-title">${esc(t.next.title)}</span>${ico("i-caret")}</a>`}
      </li>`).join("")}</ul>`;
  }
  html += group("list-sample", "예시 문제", all.filter((p) => p.sample && !p.builtin)); // 개발할 때만 보인다
  $("list-body").innerHTML = html || '<div class="card"><div class="prose"><p>아직 문제가 없어요. ‘내 문제 넣기’로 가진 문제를 넣어 보세요.</p></div></div>';
}

/* ── 학습 보고서: 서버가 기록에서 계산해 준 것을 그린다(모델 0회) ── */
const STATE_WORD = { strong: "강점", weak: "더 공부", progress: "진행 중", new: "새로" };
const FAIL_WORD = { failed: "오답", runtime_error: "실행 오류", timeout: "시간 초과", compile_error: "컴파일·형식 오류" }; // 언어를 잘못 골라 함수를 못 찾은 제출도 컴파일·형식 오류로 센다
/** 통과하지 못한 제출의 가장 많은 종류와 할 일. 수가 같으면 하나를 고르지 않고 나란히 말한다. */
const FAIL_TIP = { timeout: "제한사항의 입력 크기를 먼저 보고 방법을 고르세요.", failed: "제출 전에 ‘예시 실행’과 경계 입력(가장 작은 값, 같은 값)을 손으로 따져 보세요.",
  other: "빈 입력과 범위를 벗어나는 위치를 확인하세요." };
function failTip(fails) {
  const used = fails.filter(([, n]) => n > 0); // 비교할 종류가 둘 이상일 때만 ‘가장 많아요’라고 한다
  if (used.length === 1) return `${used[0][1] === 1 ? "한 번뿐이라 어떤 실패가 많은지는 아직 몰라요." : `통과하지 못한 제출은 모두 ‘${FAIL_WORD[used[0][0]]}’ 한 가지예요.`} ${FAIL_TIP[used[0][0]] || FAIL_TIP.other}`;
  const max = Math.max(...fails.map(([, n]) => n)), top = fails.filter(([, n]) => n === max).map(([kind]) => kind);
  const tips = [...new Set(top.map((kind) => FAIL_TIP[kind] || FAIL_TIP.other))].join(" ");
  if (top.length > 1) return `가장 많은 것: ${top.map((kind) => FAIL_WORD[kind]).join(" · ")}(같은 수). ${tips}`;
  return `${top[0] === "timeout" ? "시간 초과가 가장 많아요." : top[0] === "failed" ? "오답이 가장 많아요." : "코드가 돌다가 멈추는 일이 많아요."} ${tips}`;
}
const when = (at) => String(at || "").slice(0, 16).replace("T", " ");

/* report-pure:start 보고서의 ‘첫 할 일은 하나’ 분기(node로도 시험한다). 맨 위 ‘이어서 풀기’(target)와 같은 문제만 가리키고, 다른 문제는 링크로 내지 않는다. */
const focusTail = (focus, target) => (!focus.next ? "" : target && focus.next.id === target.id ? " · 첫 문제는 위의 ‘이어서 풀기’예요" : " — ‘이어서 풀기’를 끝낸 뒤");
const sideNext = (x, target) => (x.next && !(target && x.next.id === target.id) ? `‘이어서 풀기’를 끝낸 뒤: ${x.next.title}` : "");
/** ‘다음에 풀 문제’ 위의 설명: 첫 줄이 정말 ‘이어서 풀기’(쓰던 문제·풀던 주제)일 때만 위의 단추와 같다고 한다. 다시 풀기·새 주제 같은 첫 줄에는 그 말을 쓰지 않는다. */
const nextNote = (nexts) => (nexts[0] && /^(쓰던 문제|이어서 풀기)/.test(nexts[0].why || "") ? "첫 줄이 위의 ‘이어서 풀기’와 같아요. 나머지는 그다음 후보예요." : "첫 줄이 위 단추로 여는 문제예요(왜 이 문제인지는 줄마다 적었어요). 나머지는 그다음 후보예요.");
/* report-pure:end */
async function showReport() {
  show("report");
  const [rep, ps] = await Promise.all([api("/api/report"), api("/api/problems")]);
  if (S.view !== "report") return;
  if (!rep.ok) return void ($("report-body").innerHTML = noteHtml(errorNote(rep.error)));
  const d = rep.data, sum = d.summary, built = ps.ok ? ps.data.problems.filter((p) => p.builtin) : [];
  const touched = d.themes.some((t) => t.state !== "new"), fresh = !sum.submissions && !touched;
  const att = d.attendance, came = att.recent.filter(Boolean).length; // 출석 칸의 색은 단계 색이 아니다(출석·결석만)
  // 맨 위: 한 줄 요약과 주 동작 하나(기록이 없으면 첫 문제, 있으면 약한 주제의 다음 문제)
  const target = nextOf(d.next); // 홈의 '오늘 할 일'과 같은 규칙(서버의 큐 첫 문제). 약한 주제의 문제는 아래 '더 공부할 주제'에서
  const label = fresh ? "첫 문제 풀기" : "이어서 풀기";
  let html = `<section class="report-top"><div><p class="report-line">${fresh ? "아직 기록이 없어요. 문제를 풀고 제출하면 주제별 진행과 약한 주제가 여기에 쌓여요."
    : `통과 <strong>${sum.solved}</strong> / ${sum.total} · 제출 ${sum.submissions}번 · 첫 제출에 통과 ${Math.round(100 * sum.first_try_rate)}% · 출석 ${att.days}일`}</p>
    ${target ? `<p class="hint">${fresh ? "" : `${esc(target.why)} · `}${esc(target.title)}</p>` : ""}</div>
    ${target ? `<a class="btn primary big" href="#/p/${esc(target.id)}">${label}</a>` : ""}</section>`;
  if (fresh) return void ($("report-body").innerHTML = html);
  const fails = Object.keys(FAIL_WORD).map((kind) => [kind, sum.fails[kind] || 0]); // 기본 문제와 등록한 문제의 제출을 모두 센다
  const failMax = Math.max(1, ...fails.map(([, n]) => n)), failAll = fails.reduce((n, [, c]) => n + c, 0);
  const langs = Object.entries(sum.languages).sort((x, y) => y[1] - x[1]).map(([k, n]) => `${LANG[k] || k} ${n}`).join(" · ");
  html += `<section class="tiles" aria-label="요약">
    <div class="tile"><span class="tile-label">통과한 기본 문제</span><strong>${sum.solved}<small> / ${sum.total}</small></strong><span class="bar" aria-hidden="true"><i style="width:${sum.total ? Math.round(100 * sum.solved / sum.total) : 0}%"></i></span><span class="tile-sub">도움 없이 ${d.readiness.solved} · 그 밖의 통과 ${sum.solved - d.readiness.solved}</span>${sum.own.total ? `<span class="tile-sub">등록한 문제 ${sum.own.solved} / ${sum.own.total}</span>` : ""}</div>
    <div class="tile"><span class="tile-label">제출</span><strong>${sum.submissions}<small>번</small></strong><span class="tile-sub">${esc(langs || "아직 없어요")}</span></div>
    <div class="tile"><span class="tile-label">첫 제출에 통과</span><strong>${Math.round(100 * sum.first_try_rate)}<small>%</small></strong><span class="tile-sub">제출한 문제 가운데 첫 제출에 통과한 비율</span></div>
    <div class="tile"><span class="tile-label">출석</span><strong>${att.days}<small>일</small></strong><span class="tile-sub">앱을 연 날을 세요. 아래 점은 최근 14일이에요.</span>
      <span class="days" role="img" aria-label="최근 14일 가운데 ${came}일 출석">${att.recent.map((on) => `<i${on ? ' class="on"' : ""}></i>`).join("")}</span></div>
  </section>`;
  // 준비도(도움 없이 푼 기본 문제로만)와 다음 단계까지 남은 주제(학습 지도 순서), 여러 주제에서 되풀이된 실패. 빈 카드는 보이지 않는다
  const rd = d.readiness, focus = rd.focus, SHOWN = 5; // 남은 주제는 앞의 다섯 줄만 펼쳐 두고 나머지는 접는다
  const lefts = (rows) => `<ul class="points plain">${rows.map((x) => `<li><strong>${esc(x.name)}</strong>
      <span>${esc(x.todo)}${x.after.length ? ` · 먼저 ${esc(x.after.join(", "))}` : ""}</span></li>`).join("")}</ul>`;
  html += `<div class="sides${d.patterns.length ? "" : " full"}"><section class="card side"><h2>준비도 <span class="muted">${esc(rd.label)}</span></h2><p class="hint">도움(튜터·힌트·해설) 없이 푼 기본 문제가 얼마나 쌓였는지 보는 단계예요. 단계는 주제별로 익힌 정도로 정해져요.</p><p>${esc(rd.line)}</p>
    ${focus ? `<p class="hint">다음에 배울 주제: <strong>${esc(focus.name)}</strong>${focusTail(focus, target)}</p>` : ""}
    ${rd.remaining.length ? `<p class="hint">${esc(rd.goal)}까지 남은 주제</p>${lefts(rd.remaining.slice(0, SHOWN))}` : ""}
    ${rd.remaining.length > SHOWN ? `<details class="signal-group"><summary>나머지 ${rd.remaining.length - SHOWN}개 주제 보기</summary>${lefts(rd.remaining.slice(SHOWN))}</details>` : ""}
    <details class="signal-group"><summary>준비도 기준 보기(어떤 통과를 도움 없이 푼 것으로 세는지)</summary><ul class="plain-list">${rd.rules.map((x) => `<li>${esc(x)}</li>`).join("")}</ul></details>
    <p class="hint">${esc(rd.basis)}</p></section>
    ${d.patterns.length ? `<section class="card side"><h2>여러 주제에서 되풀이된 실패</h2><ul class="points">${d.patterns.map((x) => `<li>${esc(x.line)}</li>`).join("")}</ul></section>` : ""}</div>`;
  const side = (title, rows, cls) => `<section class="card side ${cls}"><h2>${title}</h2><ul class="points">${rows.map((x) => `<li><strong>${esc(x.name)}</strong><span>${esc(x.why)}</span>
    ${sideNext(x, target) ? `<span class="hint">${esc(sideNext(x, target))}</span>` : ""}</li>`).join("")}</ul></section>`;
  const sides = [d.weaknesses.length ? side("더 공부할 주제", d.weaknesses, "weak") : "", d.strengths.length ? side("강한 주제", d.strengths, "strong") : ""].filter(Boolean); // 빈 카드는 보이지 않는다
  if (sides.length) html += `<div class="sides">${sides.join("")}</div>`;
  const nexts = d.next; // 첫 줄이 홈의 ‘이어서 풀기’와 결과·피드백의 ‘다음 문제’다
  if (nexts.length) html += `<h2 class="list-label">다음에 풀 문제</h2><p class="hint">${nextNote(nexts)}</p><ul class="rows">${nexts.map((n) => `<li><a class="row" href="#/p/${esc(n.id)}"><span><span class="row-title">${esc(n.title)}</span>
    <span class="badges">${lvBadge(n.level)}${n.theme_name ? `<span class="theme-chip">${esc(n.theme_name)}</span>` : ""}</span><span class="row-meta">${esc(n.why)}</span></span><span></span>${ico("i-caret")}<span class="sr-only">열기</span></a></li>`).join("")}</ul>`;
  const fold = (title, count, body) => `<details class="fold card"><summary>${ico("i-caret")}<span>${title}</span> <span class="muted">${count}</span></summary>${body}</details>`;
  html += fold("주제별 진행", `${d.themes.length}개 주제 · 통과 ${sum.solved}`, `${LEGEND}<ul class="ladders report">${d.themes.map((t) => `<li class="ladder-row">
    <span class="ladder-name">${gdot(t.key)}${esc(t.name)}<small>${t.solved}/${t.total}</small></span>
    ${levelCells(t.name, built.filter((p) => p.theme === t.key))}
    <span class="state ${t.state}">${STATE_WORD[t.state]}</span>
    <span class="ladder-why">${esc(t.why)}${t.solved ? ` <span class="muted">· 도움 없이 ${t.unaided} · 그 밖의 통과 ${t.solved - t.unaided}</span>` : ""}${t.submissions ? ` <span class="muted">제출 ${t.submissions}번${t.hints ? ` · 힌트 ${t.hints}개` : ""}${t.solution_before_pass ? ` · 해설 먼저 ${t.solution_before_pass}문제` : ""}</span>` : ""}${(t.plan_differs || []).map((x) => // 고른 주제와 풀이 계획의 유형을 나란히
      ` <span class="muted">· ‘${esc(x.title)}’: 고른 주제 ${esc(t.name)}, 풀이 계획 ${esc(x.planned)}</span>`).join("")}</span>
  </li>`).join("")}</ul>`);
  const early = d.themes.flatMap((t) => t.early_problems || []); // 통과하기 전에 해설을 연 문제(해설을 열 때 확인 창이 ‘보고서에 남아요’라고 한 그 기록)
  const cards = [early.length ? `<section class="card side"><h2>해설을 먼저 본 문제</h2><p class="hint">통과하기 전에 해설을 열면 남아요. 약한 주제를 가릴 때 쓰고, 도움 없이 푼 것으로는 세지 않아요.</p>
      <ul class="points plain">${early.map((x) => `<li><a class="link" href="#/p/${esc(x.id)}">${esc(x.title)}</a></li>`).join("")}</ul></section>` : "", failAll ? `<section class="card side"><h2>통과하지 못한 제출</h2><p class="hint">모든 문제의 제출을 합친 수예요. 한 문제의 수가 아니에요.</p><ul class="bars">${fails.map(([kind, n]) => `<li><span>${FAIL_WORD[kind]}</span><span class="bar" aria-hidden="true"><i class="${kind}" style="width:${Math.round(100 * n / failMax)}%"></i></span><b>${n}</b></li>`).join("")}</ul>
      <p class="hint">${failTip(fails)}</p></section>` : "",
    `<section class="card side"><h2>되풀이한 실수</h2>${d.pitfalls.length ? "" : `<p class="hint">같은 실수를 두 번 이상 하면 여기에 모여요. ‘틀린 곳 같이 찾기’를 쓰면 쌓여요(제출이 틀린 것만으로는 쌓이지 않아요).</p>`}<ul class="points plain">${d.pitfalls.map((x) => `<li><strong>${esc(x.name)}</strong><span>${x.count}번</span>${x.problems.length ? `<span class="pit-from muted">${x.problems.map((p) => `<a href="#/p/${esc(p.id)}">${esc(p.title)}</a>`).join(" · ")}</span>` : ""}</li>`).join("")}</ul></section>`].filter(Boolean);
  if (cards.length) html += `<div class="sides">${cards.join("")}</div>`;
  if (d.signals.length) html += fold("실전 신호 모음", `${d.signals.reduce((n, g) => n + g.items.length, 0)}개`, `<p class="hint">실전 신호는 풀이 가이드가 짚어 준 단서예요. 어떤 표현이 어떤 방법을 떠올리게 하는지 통과한 문제에서 모았어요. 실전에서 이런 표현을 보면 이 방법을 떠올려요.</p>
    ${d.signals.map((g) => `<details class="signal-group"><summary>${ico("i-caret")}${esc(g.name)} <span class="muted">${g.items.length}개</span></summary><ul class="signals">${g.items.map((x) => `<li class="signal"><q>${esc(x.phrase)}</q><span>${esc(x.means)}</span><small>${esc(x.title)}</small></li>`).join("")}</ul></details>`).join("")}`);
  if (d.feedbacks.length) html += `<h2 class="list-label">받은 AI 피드백</h2><ul class="rows">${d.feedbacks.map((f) => `<li><a class="row" href="#/p/${esc(f.id)}/feedback"><span><span class="row-title">${esc(f.title)}</span>
    <span class="row-meta">${esc(when(f.at))}${f.summary ? ` · ${esc(f.summary.length > 90 ? `${f.summary.slice(0, 90).replace(/\s*\S*$/, "")}…` : f.summary)}` : ""}</span></span><span></span>${ico("i-caret")}<span class="sr-only">피드백 열기</span></a></li>`).join("")}</ul>`;
  if (d.recent.length) html += fold("최근 제출", `${d.recent.length}개`, `<ul class="rows recent">${d.recent.map((x) => `<li><a class="row" href="#/p/${esc(x.id)}"><span><span class="row-title">${esc(x.title)}</span>
    <span class="row-meta">${esc(LANG[x.language] || x.language)} · ${esc(when(x.at))}</span></span><span class="state ${x.ok ? "strong" : "weak"}">${x.ok ? "통과" : esc(FAIL_WORD[x.status] || CASE_STATE[x.status] || "통과 못 함")}</span>${ico("i-caret")}</a></li>`).join("")}</ul>`);
  $("report-body").innerHTML = html;
}

/* ── 03 문제 등록 ── */
function addCaseRow() {
  const n = $("case-rows").children.length + 1, stdin = $("new-mode").value === "program";
  const row = document.createElement("div");
  row.className = `case-row${stdin ? " program" : ""}`;
  const text = (id, label, hint) => `<textarea id="${id}" class="case-val" rows="2" aria-label="${label}" placeholder="${hint}" spellcheck="false" autocapitalize="off" wrap="off"></textarea>`;
  row.innerHTML = `<span class="no">${n}</span>
    ${stdin ? text(`case-input-${n}`, `${n}번 케이스 입력`, "입력  예: 3 5") + text(`case-expected-${n}`, `${n}번 케이스 기대 출력`, "기대 출력  예: 8")
    : `<input type="text" id="case-input-${n}" class="case-val" aria-label="${n}번 케이스 넣을 값" aria-describedby="case-call-${n}" placeholder="넣을 값  예: [[1, 2, 3], 5]" autocomplete="off" spellcheck="false">
    <input type="text" id="case-expected-${n}" class="case-val" aria-label="${n}번 케이스 기대 결과" placeholder="기대 결과  예: 2" autocomplete="off" spellcheck="false">`}
    <label class="case-hide" title="켜면 숨은 테스트: 제출할 때만 돌리고 통과 여부만 보여요"><input type="checkbox" id="case-hidden-${n}" aria-label="${n}번 케이스 숨김">숨김</label>
    <button type="button" class="btn quiet small" data-case-clear="${n}" aria-label="${n}번 케이스 비우기">비우기</button>
    ${stdin ? "" : `<small class="case-call" id="case-call-${n}"></small>`}<small class="case-diff" hidden>글의 표와 달라요</small>`;
  $("case-rows").append(row);
}

/** 케이스 줄의 [넣을 값(입력), 기대 결과(기대 출력), 숨김]. 함수 방식은 한 줄 칸, 표준 입출력은 여러 줄 칸이다. */
const caseCells = (row) => [...row.querySelectorAll(".case-val"), row.querySelector("input[type=checkbox]")];
/** 케이스 줄을 rows로 다시 그린다(빈 목록이면 빈 줄 하나). 지금 방식의 꼴로 그린다. */
function putRows(rows) {
  $("case-rows").innerHTML = "";
  for (const x of rows.length ? rows : [{ input: "", expected: "" }]) {
    addCaseRow();
    const [a, b, h] = caseCells($("case-rows").lastElementChild);
    a.value = x.input || "";
    b.value = x.expected || "";
    h.checked = !!x.hidden;
    showCall(a);
  }
}

/** 푸는 방식에 맞춘 케이스 안내. */
function caseHelp() {
  const stdin = $("new-mode").value === "program";
  $("case-help").textContent = stdin ? "입력은 프로그램의 표준 입력에 그대로 넣어요." : "넣을 값은 인자 목록 전체를 대괄호로 감싸 적어요. 인자가 둘이면 [1, 2], 배열 하나가 인자면 [[1, 2, 3]]처럼 한 번 더 감싸요.";
}

/** 방식을 바꾸면 적던 값은 그대로 새 꼴의 줄로 옮긴다. */
function setCaseMode() {
  putRows(formCases());
  caseHelp();
  syncForm();
  markTableDiff();
}

/** 케이스 줄의 '넣을 값'이 풀이 함수에 어떻게 넘어가는지 그 아래에 보여 준다(JSON 목록으로 읽힐 때만). */
/* case-pure:start 넣을 값의 인자 수 안내(node로도 시험한다). expected: 시작 코드의 인자 수(모르면 null) */
const argNote = (count, expected) => (expected === null || count === expected ? ""
  : `인자가 ${expected}개인데 ${count}개로 읽혀요. ${expected === 1 ? "배열 하나를 인자로 넘기려면 [[1, 2]]처럼 인자 목록 전체를 대괄호로 한 번 더 감싸요." : "인자 목록 전체를 대괄호로 한 번만 감싸 [1, 2]처럼 적어요."}`);
/* case-pure:end */
/** 이 줄이 기대하는 인자 수: 표 머리·직접 적은 인자 이름이 있으면 그 수, 없으면 첫 줄의 수(줄마다 다르면 알린다). */
function expectedArgs(row) {
  const typed = $("case-names-field").hidden ? [] : $("case-names").value.split(",").map((x) => x.trim()).filter(Boolean);
  if (NAMES) return NAMES.length;
  if (typed.length) return typed.length;
  for (const other of document.querySelectorAll("#case-rows .case-row")) { // 첫 줄로 읽히는 줄이 기준. 이 줄이 그 줄이면 견줄 것이 없다
    try { const args = JSON.parse(other.querySelector(".case-val").value); if (Array.isArray(args)) return other === row ? null : args.length; } catch (e) { /* 읽히지 않는 줄은 건너뛴다 */ }
  }
  return null;
}
function showCall(input) {
  const row = input.closest(".case-row"), out = row.querySelector(".case-call");
  if (!out) return void row.querySelectorAll("textarea").forEach(grow); // 표준 입출력은 입력을 그대로 넣는다. 칸 높이만 글에 맞춘다
  let args = null;
  try { args = JSON.parse(input.value); } catch (e) { /* 아직 읽히지 않는다 */ }
  const note = Array.isArray(args) ? argNote(args.length, expectedArgs(row)) : "";
  out.textContent = Array.isArray(args) ? `→ ${callText(input.value)}` : "";
  out.classList.toggle("warn", !!note);
  if (note) out.textContent += ` — ${note}`;
}
/** 모든 줄의 안내를 다시 맞춘다(인자 이름이나 다른 줄이 바뀌면 이 줄의 기대 수도 바뀐다). */
const showCalls = () => document.querySelectorAll("#case-rows .case-row").forEach((r) => { const first = r.querySelector(".case-val"); if (first) showCall(first); });

/* NAMES: 표 머리의 인자 이름(감지가 채웠을 때만 등록·수정에 같이 보내 시작 코드의 인자 이름이 된다). TABLE: 감지가 채운 케이스(고친 값을 견준다), readOcr: 글자 읽기로 읽은 글 */
let NAMES = null, TABLE = null, readOcr = false;
const sameVal = (a, b) => { try { return JSON.stringify(JSON.parse(a)) === JSON.stringify(JSON.parse(b)); } catch (e) { return a.trim() === b.trim(); } };
/** 감지가 채운 케이스를 글과 다르게 고친 줄에 '글의 표와 달라요'(막지는 않는다). */
function markTableDiff() {
  [...$("case-rows").children].forEach((row, i) => {
    const t = TABLE && TABLE[i], [a, b] = caseCells(row), note = row.querySelector(".case-diff");
    if (note) note.hidden = !t || !(a.value.trim() || b.value.trim()) || (sameVal(a.value, t.input) && sameVal(b.value, t.expected));
  });
}

/* 입출력 예 칸: 처음에는 읽기 전용 카드로 보이고 [고치기]를 누르면 케이스 칸(#case-rows)이 열린다 */
const MODE_NAME = { function: "함수(solution)", program: "표준 입출력" };
function openCases(on) {
  $("case-box").hidden = !on;
  $("case-cards").hidden = on;
  $("case-edit").setAttribute("aria-expanded", String(on));
  $("case-edit").textContent = on ? "접기" : "고치기";
}
function renderCards() {
  const stdin = $("new-mode").value === "program", rows = formCases().filter((x) => x.input.trim() || x.expected.trim());
  const block = (label, v) => `<div><span class="muted">${label}</span><pre>${esc(String(v).replace(/\n$/, ""))}</pre></div>`;
  $("case-cards").innerHTML = rows.length ? rows.map((x, i) => `<li class="case-card"><span class="no">예시 ${i + 1}${x.hidden ? " · 숨김" : ""}</span>${stdin
    ? `<div class="io-pair">${block("입력", x.input)}${block("출력", x.expected)}</div>` : `<code>${esc(callText(x.input))} → ${esc(x.expected)}</code>`}</li>`).join("")
    : '<li class="hint">아직 예시가 없어요. ‘고치기’를 눌러 넣어 주세요.</li>';
}

/** 등록 화면의 작은 안내: 실수 허용 오차(함수 방식에서 케이스에 실수가 있을 때), '새로 쓰기'(적은 것이 있을 때. 수정 화면은 아니다). */
const hasFloat = (t) => /\d\.\d|\d[eE][-+]?\d/.test(String(t).replace(/"(?:\\.|[^"\\])*"/g, "")); // 문자열 안은 보지 않는다
/** 제목 칸 아래 안내: 정말 글에서 찾아 채웠을 때만 그렇게 말한다. 찾지 못했거나 내가 적었으면 그에 맞게. */
function titleNote() {
  const title = $("new-title").value.trim();
  $("new-title-note").textContent = !title ? "제목을 찾지 못했어요. 문제 이름을 직접 적어 주세요."
    : autoTitle && title === autoTitle.trim() ? "글에서 찾은 제목이에요. 고쳐도 돼요." : "문제 목록에 보이는 이름이에요.";
}
function syncForm() {
  titleNote();
  showCalls();
  const rows = formCases(), stdin = $("new-mode").value === "program";
  $("case-float").hidden = stdin || !rows.some((x) => hasFloat(x.input) || hasFloat(x.expected));
  $("case-names-field").hidden = stdin || !!NAMES; // 표 머리에서 이름을 얻지 못한 함수 문제만: 글의 이름을 직접 적을 수 있다
  $("case-flags").hidden = !stdin; // 답 비교 표시(실수 답·답이 여럿)는 표준 입출력 문제에만
  const filled = !!$("new-text").value.trim() || !!EDIT;
  $("title-field").hidden = $("new-split").hidden = !filled; // 글을 넣기 전에는 붙여 넣을 자리만
  $("new-form").classList.toggle("filled", filled);
  $("mode-chip").textContent = MODE_NAME[$("new-mode").value];
  renderCards();
  const draft = !!($("new-title").value.trim() || $("new-text").value.trim() || $("new-theme").value || FILES.length || rows.some((x) => x.input.trim() || x.expected.trim()));
  $("new-clear").hidden = !!EDIT || !draft || !$("new-clear-confirm").hidden;
  if (!draft) $("new-clear-confirm").hidden = true;
  newNote();
  renderLine();
  saveDraft();
}

/** 등록 단추 옆 한 줄: 등록하면 생기는 일. */
function newNote() {
  $("new-submit").toggleAttribute("data-ai", !EDIT && connected()); // 새로 등록하면 AI가 풀이를 준비한다(연결했을 때). 고쳐 저장하는 것은 아니다
  const ai = connected(), many = $("new-mode").value === "program" && $("new-many").checked, hold = DET && DET.text === $("new-text").value && DET.problem === false;
  $("new-note").textContent = EDIT ? (editRedo() && ai ? "글이나 케이스, 답 비교가 바뀌어 튜터가 풀이를 다시 준비할 수 있어요. 모델을 쓰고 1분 안팎 걸려요." : "저장하면 바로 바뀌어요.")
    : !ai ? `AI가 연결되지 않아 적은 예시만으로 채점해요.${many ? "" : " 연결하면 튜터가 숨은 테스트를 만들어 줘요."}`
    : hold ? "등록해도 풀이 준비는 문제 화면에서 ‘준비 시작’을 누를 때까지 미뤄요."
    : `등록하면 튜터가 풀이${many ? "를" : "와 숨은 테스트를"} 준비해요. 모델을 쓰고 1분 안팎 걸려요. 그동안 풀기 시작해도 돼요.`;
}

/* 적던 글(#115): 새로고침해도 남게 이 탭의 sessionStorage에 둔다. 초안을 서버에 저장하지 않고, 탭을 닫으면 사라진다.
   파일 목록은 남기지 않는다(글로 읽어 온 것만 남는다). 등록하거나 비우면 지운다(emptyForm). 수정 화면은 남기지 않는다 */
const DRAFT = "algoblock.draft";
let restoring = false, draftTried = false;
function saveDraft() {
  if (EDIT || restoring || S.view !== "new") return;
  try {
    const cases = formCases();
    if (!$("new-title").value.trim() && !$("new-text").value.trim() && !$("new-theme").value && !cases.some((x) => x.input.trim() || x.expected.trim())) return sessionStorage.removeItem(DRAFT);
    sessionStorage.setItem(DRAFT, JSON.stringify({ title: $("new-title").value, text: $("new-text").value, theme: $("new-theme").value, level: $("new-level").value, lang: $("new-lang").value,
      mode: $("new-mode").value, cases, float: $("new-float").checked, many: $("new-many").checked, typed: $("case-names").value, names: NAMES, autoTitle, touched: [...TOUCHED], keep: [...KEEP], det: DET }));
  } catch (e) { /* 저장하지 못해도 화면은 그대로 */ }
}
function restoreDraft() {
  let d = null;
  try { d = JSON.parse(sessionStorage.getItem(DRAFT)); } catch (e) { /* 깨진 보관은 없는 것으로 */ }
  if (!d || typeof d !== "object" || !Array.isArray(d.cases)) return;
  restoring = true;
  try {
    $("new-title").value = d.title || "";
    $("new-text").value = d.text || "";
    $("new-theme").value = d.theme || "";
    $("new-level").value = d.level || "";
    if (d.lang) $("new-lang").value = CHOICES.includes(d.lang) ? d.lang : "python";
    $("new-mode").value = d.mode === "program" ? "program" : "function";
    $("new-float").checked = !!d.float;
    $("new-many").checked = !!d.many;
    $("case-names").value = d.typed || "";
    autoTitle = d.autoTitle || "";
    putRows(d.cases);
    caseHelp();
    NAMES = Array.isArray(d.names) && d.names.length ? d.names : null;
    TOUCHED.clear();
    (Array.isArray(d.touched) ? d.touched : []).filter((k) => TOUCH_KEYS.includes(k)).forEach((k) => TOUCHED.add(k));
    KEEP.clear();
    (Array.isArray(d.keep) ? d.keep : []).filter((x) => typeof x === "string").forEach((x) => KEEP.add(x));
    DET = d.det && typeof d.det === "object" && d.det.text === d.text && Array.isArray(d.det.kinds) ? d.det : null; // 감지가 끝난 글이면 다시 묻지 않는다
    modelText = DET && DET.model ? DET.text : "";
  } finally { restoring = false; }
}

/* 감지(/api/problems/detect): 글이 바뀌면 규칙만으로(fast, 모델 0회) 곧바로 제목·방식·예시를 채우고, AI가 연결돼 있으면 잠시 뒤 한 번 더 본다(모델 1회).
   사용자가 고친 칸(TOUCHED)은 덮지 않는다. 모델이 그 칸을 다르게 봤으면 제안으로만 보인다(SUGGEST). 케이스를 고쳤으면 방식도 그대로 둔다(방식이 바뀌면 케이스 꼴이 바뀐다).
   수정 화면은 모든 칸을 고친 것으로 보고, 모델을 부르지 않는다(미리보기의 구역만 나눈다) */
const TOUCH_KEYS = ["title", "mode", "cases", "many"];
const TOUCHED = new Set();
const KEEP = new Set(); // 문제 밖으로 본 줄 가운데 사용자가 남긴 줄(줄 글 그대로. 다시 감지해도 남는다)
let DET = null; // 반영한 감지 {응답…, text: 그 글, model: 모델이 끼었나}
let SUGGEST = {}, detectTimer = null, modelTimer = null, modelText = "", modelBusy = false, detectSaid = ""; // modelText: 모델에게 보낸 마지막 글(같은 글은 다시 보내지 않는다)
const LINE_BREAK = /\r\n|[\n\v\f\r\x1c-\x1e\x85\u2028\u2029]/; // 서버(str.splitlines)와 같은 줄 나눔이라 kinds의 줄 번호가 맞는다
/** 줄마다의 구역. 문제 밖으로 본 줄이어도 사용자가 남겼으면 빈 구역(문제 글)으로 본다. */
const kindAt = (d, lines, i) => (d.kinds[i] === "noise" && KEEP.has(lines[i]) ? "" : d.kinds[i] || "");
/** 저장할 글: 감지가 문제 밖으로 본 줄을 뺀다(남긴 줄은 둔다). 지금 글의 감지가 아직이면 그대로. */
function keptText() {
  const text = $("new-text").value, d = DET && DET.text === text ? DET : null;
  if (!d || !d.kinds.includes("noise")) return text;
  const lines = text.split(LINE_BREAK);
  return lines.filter((_, i) => kindAt(d, lines, i) !== "noise").join("\n");
}
const detectSoon = () => { clearTimeout(detectTimer); clearTimeout(modelTimer); detectTimer = setTimeout(() => detect(true), 250); };
/** 감지 한 번. fast: 규칙만. remode: 방식을 바꿔 예시만 그 방식으로 다시 읽는다(모델이 이미 본 글이면 모델이 본 구역·제목은 둔다). */
async function detect(fast, remode) {
  const text = $("new-text").value;
  clearTimeout(detectTimer);
  if (!text.trim()) { DET = null; SUGGEST = {}; return void renderDetect(); }
  if (!fast && text === modelText) return; // 같은 글은 모델에게 다시 보내지 않는다(모델 감지는 방식과 상관없다)
  if (!fast) { modelText = text; modelBusy = true; renderLine(); }
  const r = await api("/api/problems/detect", { text, mode: $("new-mode").value, touched: EDIT ? TOUCH_KEYS : [...TOUCHED], ...(fast ? { fast: true } : {}) });
  if (!fast) modelBusy = false;
  if (S.view !== "new" || text !== $("new-text").value) return void renderLine(); // 그사이 글이 바뀌었다(새 감지가 뒤따른다)
  const seen = DET && DET.text === text && DET.model; // 같은 글을 모델이 이미 봤다
  if (!r.ok) { // 감지를 못 해도 글은 그대로 미리 본다. 모델 요청만 실패했으면 규칙 결과를 그대로 둔다
    if (fast ? !seen : !(DET && DET.text === text)) DET = { text, kinds: [], problem: true, failed: true };
    return void renderDetect();
  }
  if (fast && seen && !remode) return;
  const { cases: oldCases, names: oldNames, mode: oldMode, ...rest } = (seen && DET.suggest) || {}; // 예전 방식으로 읽은 예시 제안은 버린다
  const d = fast && seen ? { ...DET, suggest: rest, mode: r.data.mode, names: r.data.names, cases: r.data.cases, skipped: r.data.skipped, missed: r.data.missed, spill: r.data.spill } : r.data;
  applyDetect(d, text, !fast || seen);
  if (fast && connected() && !EDIT && text !== modelText) { clearTimeout(modelTimer); modelTimer = setTimeout(() => detect(false), 800); }
}
function applyDetect(d, text, model) {
  const got = { ...d, ...(d.suggest || {}) }, offer = {}; // got: 감지가 본 값(고친 칸은 서버가 suggest에 싣는다)
  const held = (key) => !!EDIT || TOUCHED.has(key) || (key === "mode" && TOUCHED.has("cases"));
  const now = { title: $("new-title").value.trim(), mode: $("new-mode").value, cases: caseKey(formCases()) };
  if (!held("title")) $("new-title").value = autoTitle = got.title || "";
  else if (got.title && got.title !== now.title) offer.title = got.title;
  if (!held("mode")) $("new-mode").value = got.mode;
  if (!held("cases") && got.mode === $("new-mode").value) {
    putRows(got.cases);
    NAMES = got.names && got.names.length ? got.names : null;
    TABLE = got.cases.length ? got.cases : null;
    openCases(!got.cases.length); // 찾지 못했으면 바로 적을 수 있게 연다
    const stdin = got.mode === "program", notes = [d.skipped ? (stdin ? `예제 ${d.skipped}개는 출력을 찾지 못해 넣지 않았어요.` : `표의 ${d.skipped}줄은 읽지 못했어요.`) : "",
      (d.missed || []).length ? `예시처럼 보이는 줄 ${d.missed.length}개를 읽지 못했어요.` : "", ...(d.spill || []), readOcr && got.cases.length ? "글자 읽기로 읽은 글이라 원본의 예시 수와 견줘 주세요." : ""].filter(Boolean);
    $("case-note").textContent = notes.join(" ");
    $("case-note").hidden = !notes.length;
  } else if (got.cases.length && (got.mode !== $("new-mode").value || caseKey(got.cases) !== now.cases)) Object.assign(offer, { cases: got.cases, names: got.names, mode: got.mode });
  if (!held("many")) $("new-many").checked = !!got.many;
  else if (!!got.many !== $("new-many").checked) offer.many = !!got.many;
  SUGGEST = model && !EDIT ? offer : {}; // 규칙 결과는 제안하지 않는다(내가 고친 칸이 규칙보다 앞선다)
  DET = { ...d, text, model };
  caseHelp();
  syncForm();
  markTableDiff();
  renderDetect();
}
/** 제안(모델이 다르게 본 칸)을 받아들인다. 받아들인 칸은 다시 감지가 채운다. */
function useSuggest() {
  const s = SUGGEST;
  SUGGEST = {};
  if (s.title) { $("new-title").value = autoTitle = s.title; TOUCHED.delete("title"); }
  if (s.mode) { $("new-mode").value = s.mode; TOUCHED.delete("mode"); }
  if (s.cases) { putRows(s.cases); NAMES = s.names && s.names.length ? s.names : null; TABLE = s.cases; TOUCHED.delete("cases"); openCases(false); }
  if (s.many !== undefined) { $("new-many").checked = s.many; TOUCHED.delete("many"); }
  caseHelp();
  syncForm();
  markTableDiff();
  renderDetect();
  say("AI가 읽은 대로 바꿨어요.");
  $("new-title").focus();
}
/** 감지 줄과 두 칸 미리보기. 감지가 아직이면(글이 막 바뀌었으면) 앞 미리보기를 둔다. */
function renderDetect() {
  renderPreview(DET && DET.text === $("new-text").value ? DET : null);
  renderLine();
}
/** 감지 줄: 채운 것, 문제 밖 줄(빈 줄은 세지 않는다), 제안. 칸을 고칠 때마다(syncForm) 맞춘다. 감지가 아직이면 앞 줄을 둔다. */
function renderLine() {
  const text = $("new-text").value, d = DET && DET.text === text ? DET : null, line = $("detect-line");
  if (!d) return void (line.hidden = line.hidden || !text.trim() || !DET);
  line.hidden = !!d.failed;
  if (line.hidden) return;
  const lines = text.split(LINE_BREAK), noise = lines.filter((x, i) => d.kinds[i] === "noise" && x.trim()), cut = noise.filter((x) => !KEEP.has(x)).length;
  const n = formCases().filter((x) => x.expected.trim()).length, warn = !d.problem && !EDIT; // 수정은 이미 등록한 문제라 문제 아님 경고를 띄우지 않는다
  const said = [warn ? d.notice : "", EDIT || TOUCHED.has("cases") ? `예시 ${n}개` : n ? `예시 ${n}개를 채웠어요` : "입출력 예를 찾지 못했어요. ‘입출력 예’ 칸에 직접 넣어 주세요",
    cut ? `문제 밖 글 ${cut}줄을 뺐어요` : noise.length ? "문제 밖으로 본 줄을 모두 남겼어요" : ""].filter(Boolean).join(" · ");
  $("detect-text").textContent = said + (modelBusy ? " · AI가 한 번 더 보는 중…" : "");
  line.classList.toggle("warn", warn);
  $("noise-show").hidden = !noise.length;
  if (!noise.length) { $("noise-lines").hidden = true; $("noise-show").setAttribute("aria-expanded", "false"); $("noise-show").textContent = "보기"; }
  $("noise-lines").innerHTML = `<p class="hint">되돌린 줄은 문제 글에 남겨요.</p><ul>${noise.map((x) => `<li${KEEP.has(x) ? ' class="kept"' : ""}><span>${esc(x)}</span>
    <button type="button" class="btn quiet small" data-noise-restore="${esc(x)}" aria-pressed="${KEEP.has(x)}">${KEEP.has(x) ? "다시 빼기" : "되돌리기"}</button></li>`).join("")}</ul>`;
  const s = SUGGEST, offer = [s.title && `제목 ‘${s.title}’`, s.mode && MODE_NAME[s.mode], s.cases && `예시 ${s.cases.length}개`, s.many !== undefined && (s.many ? "답이 여럿일 수 있음" : "답이 하나")].filter(Boolean);
  $("detect-suggest").hidden = !offer.length;
  $("detect-suggest-text").textContent = offer.length ? `AI는 다르게 읽었어요: ${offer.join(" · ")}.` : "";
  if (said !== detectSaid) { detectSaid = said; say(said); } // 읽어 주는 도구에 감지 결과를 한 번 알린다
}
/** 두 칸: 문제(구역 제목과 설명. 제목·입출력 예·문제 밖 줄은 뺀다) | 입출력 예(읽기 전용 카드와 글의 입출력 예). 문제 화면과 같은 꾸미기(rich)라 수식도 같게 보인다. */
function renderPreview(d) {
  const text = $("new-text").value;
  if (!text.trim()) { $("preview").innerHTML = $("io-raw").innerHTML = ""; return void ($("io-raw-box").hidden = true); }
  if (!d) return;
  const lines = text.split(LINE_BREAK), program = $("new-mode").value === "program", out = EDIT ? ["sample", "noise"] : ["title", "sample", "noise"];
  const part = (keep) => lines.filter((_, i) => keep(kindAt(d, lines, i))).join("\n");
  $("preview").innerHTML = rich(part((k) => !out.includes(k)), true, program, figSrc);
  const io = part((k) => k === "sample");
  $("io-raw").innerHTML = io.trim() ? rich(io, true, program, figSrc) : "";
  $("io-raw-box").hidden = !io.trim();
}

/* 웹 페이지에서 복사한 글(text/html)을 글로: 메뉴·머리글·바닥글·옆 칸·단추·스크립트·숨긴 것은 빼고, 위첨자는 ^, 아래첨자는 _, TeX가 달린 수식은 $…$로 둔다.
   DOMParser로 읽기만 하고 화면에 HTML로 넣지 않는다(스크립트가 돌거나 그림을 부르지 않는다). 사이트를 가리지 않는 일반 태그·역할만 본다.
   figs({from, srcs})를 주면 본문의 그림(<img>)은 그 자리에 ![그림 n](fig:n) 한 줄로 두고 주소를 srcs에 모은다(n은 from 다음부터). 아이콘처럼 작은 그림은 뺀다 */
const PAGE_JUNK = "nav, aside, form, button, select, input, script, style, noscript, template, iframe, object, embed, svg, canvas, img, picture, video, audio, [hidden], [aria-hidden=true], [role=navigation], [role=banner], [role=contentinfo], [role=complementary], [role=search]";
const PAGE_BLOCK = /^(ADDRESS|ARTICLE|BLOCKQUOTE|CAPTION|DD|DETAILS|DIV|DL|DT|FIELDSET|FIGCAPTION|FIGURE|FOOTER|H[1-6]|HEADER|HR|LI|MAIN|OL|P|PRE|SECTION|SUMMARY|TABLE|TBODY|TFOOT|THEAD|TR|UL)$/;
function pageText(html, figs) {
  const doc = new DOMParser().parseFromString(html, "text/html");
  for (const el of doc.querySelectorAll('annotation[encoding="application/x-tex"]')) (el.closest("math") || el).replaceWith(`$${el.textContent.trim()}$`);
  for (const el of doc.querySelectorAll('script[type^="math/tex"]')) el.replaceWith(/mode=display/.test(el.type) ? `$$${el.textContent.trim()}$$` : `$${el.textContent.trim()}$`);
  for (const el of [...doc.querySelectorAll("msup, msub, msubsup")].reverse()) { // TeX가 없는 MathML: 안쪽부터 a^b, a_b
    const [a, b, c] = [...el.children].map((x) => x.textContent.trim());
    el.replaceWith(el.localName === "msup" ? `${a}^${b}` : el.localName === "msub" ? `${a}_${b}` : `${a}_${b}^${c}`);
  }
  for (const el of doc.querySelectorAll("header, footer")) if (!el.parentElement.closest("article, main, section")) el.remove(); // 쪽 전체의 머리글·바닥글만(글 안의 머리글은 문제 제목일 수 있다)
  if (figs) { // 메뉴·옆 칸·숨긴 것 안의 그림은 먼저 뺀다
    doc.querySelectorAll(PAGE_JUNK.replace("img, picture, ", "")).forEach((el) => el.remove());
    doc.querySelectorAll("[style]").forEach((el) => { if (el.style.display === "none" || el.style.visibility === "hidden") el.remove(); });
    for (const img of doc.querySelectorAll("img")) {
      const src = img.getAttribute("src") || "", small = ["width", "height"].some((k) => img.hasAttribute(k) && Number(img.getAttribute(k)) < 24); // 아이콘·추적 점(0 크기 포함)
      if (small || !/^(https?:|data:image\/(png|jpeg|gif|webp);base64,)/i.test(src)) continue;
      figs.srcs.push(src);
      const line = doc.createElement("p");
      line.textContent = `![그림 ${figs.from + figs.srcs.length}](fig:${figs.from + figs.srcs.length})`;
      (img.closest("picture") || img).replaceWith(line);
    }
  }
  doc.querySelectorAll(PAGE_JUNK).forEach((el) => el.remove());
  doc.querySelectorAll("[style]").forEach((el) => { if (el.style.display === "none" || el.style.visibility === "hidden") el.remove(); });
  for (const el of doc.querySelectorAll("sup, sub")) el.replaceWith(`${el.localName === "sup" ? "^" : "_"}${el.textContent.trim()}`);
  let out = "", gap = 0; // gap: 다음 글 앞에 와야 할 줄바꿈 수(덩어리는 1, 문단은 2)
  const put = (s) => {
    if (!s) return;
    if (gap && out) { out = out.replace(/ +$/, ""); out += "\n".repeat(Math.max(0, gap - /\n*$/.exec(out)[0].length)); }
    gap = 0;
    out += s;
  };
  const walk = (node, pre) => node.childNodes.forEach((n) => {
    if (n.nodeType === 3) {
      const s = pre ? n.data : n.data.replace(/\s+/g, " ");
      return put(!pre && (gap || !out || out.endsWith("\n")) ? s.replace(/^ /, "") : s);
    }
    if (n.nodeType !== 1) return;
    const tag = n.tagName, block = tag === "P" ? 2 : PAGE_BLOCK.test(tag) ? 1 : 0;
    if (tag === "BR") return put("\n");
    if ((tag === "TD" || tag === "TH") && n.previousElementSibling) put("\t"); // 표의 칸은 탭(입출력 예 표를 그대로 읽는다)
    gap = Math.max(gap, block);
    if (tag === "LI") put(n.parentElement.tagName === "OL" ? `${[...n.parentElement.children].indexOf(n) + 1}. ` : "- ");
    walk(n, pre || tag === "PRE" || tag === "TEXTAREA" || /^pre/.test(n.style.whiteSpace || ""));
    gap = Math.max(gap, block);
  });
  walk(doc.body, false);
  return out.replace(/ +$/gm, "").replace(/\n{3,}/g, "\n\n").replace(/^\n+|\s+$/g, "");
}
/** 문제 글 칸에 붙여 넣기: HTML이 있으면 글로 바꿔 넣는다. 바꾼 글이 글만 복사한 것의 절반보다 짧으면 브라우저에 맡긴다. 넣은 뒤 input이 감지를 부른다. */
document.addEventListener("paste", (e) => {
  const ta = e.target;
  if (!ta || ta.id !== "new-text" || !e.clipboardData) return;
  const html = e.clipboardData.getData("text/html"), plain = e.clipboardData.getData("text/plain");
  if (!html) return;
  let text = "";
  const figs = { from: lastFig(), srcs: [] };
  try { text = pageText(html, figs); } catch (err) { return; }
  if (!text.trim() || text.trim().length * 2 < plain.trim().length) return;
  e.preventDefault();
  ta.focus();
  if (!document.execCommand("insertText", false, text)) { // 되돌리기(Ctrl+Z)가 되는 길. 안 되면 직접 넣는다
    ta.setRangeText(text, ta.selectionStart, ta.selectionEnd, "end");
    ta.dispatchEvent(new Event("input", { bubbles: true }));
  }
  if (figs.srcs.length) pastedFigures(figs);
});

/** 지금 글과 그림에서 가장 큰 그림 번호(새 그림은 그다음부터). */
const lastFig = () => Math.max(0, ...Object.keys(FIGS || {}).map(Number), ...figNumbers($("new-text").value), ...(EDIT ? EDIT.figures : []));
/** 붙여 넣은 웹 글의 그림을 받아 둔다. 웹 주소는 서버가 받고(이 화면은 다른 사이트를 부르지 않는다), 데이터 URL은 그대로 그린다. 받지 못한 그림은 자리 표시로 남는다.
    수정 화면에서 처음 그림을 더하면 저장된 그림도 함께 담아 둔다(저장할 때 그림을 통째로 바꾸므로) */
async function pastedFigures({ from, srcs }) {
  await keepFigs($("new-text").value); // 새 그림 번호(from 다음)는 저장된 그림 번호보다 크다
  const mine = FIGS; // 받는 사이 등록하거나 화면을 비우면(FIGS가 바뀐다) 받은 것을 버린다
  say(`그림 ${srcs.length}개를 받는 중…`);
  let missed = 0;
  for (const [i, src] of srcs.entries()) {
    const got = /^data:/i.test(src) ? { ok: true, data: { data: src } } : await api("/api/figures/fetch", { url: src });
    const png = got.ok && (await asPng(got.data.data));
    if (FIGS !== mine) return;
    if (png) FIGS[from + i + 1] = png; else missed += 1;
  }
  renderDetect();
  const note = missed ? `그림 ${srcs.length - missed}개를 넣었어요. ${missed}개는 받지 못해 [그림 n] 자리만 남겼어요. 원본에서 캡처해 올려 주세요.` : `그림 ${srcs.length}개를 넣었어요.`;
  $("read-note").textContent = note;
  $("read-note").hidden = false;
  say(note);
}

/** 등록 화면의 케이스 칸을 처음으로(케이스 한 줄, 카드 보기, 알림 숨김). */
function resetCases() {
  putRows([]);
  NAMES = TABLE = null;
  $("case-note").hidden = true;
  openCases(false);
  caseHelp();
  syncForm();
}

/** 등록 화면을 비운다(등록·수정 뒤, 수정에서 등록으로 올 때, '새로 쓰기'). */
function emptyForm() {
  $("new-form").reset();
  showDoubts([]);
  readOcr = false;
  autoTitle = "";
  $("new-lang")._filled = false;
  clearTimeout(detectTimer);
  clearTimeout(modelTimer);
  DET = null;
  SUGGEST = {};
  TOUCHED.clear();
  KEEP.clear();
  modelText = detectSaid = "";
  resetCases();
  setFiles([]);
  renderDetect();
  try { sessionStorage.removeItem(DRAFT); } catch (e) { /* 없어도 된다 */ }
}

/* 같은 화면을 문항 수정에도 쓴다(#/edit/<id>). EDIT: 고치는 문항 {id, text, cases}(바뀌었는지 볼 원래 값) */
let EDIT = null;
const formCases = () => [...$("case-rows").children].map((row) => { const [a, b, h] = caseCells(row); return { input: a.value, expected: b.value, hidden: h.checked }; });
/** 답 비교 표시(표준 입출력 문제만 보낸다. 사용자가 켤 때만 켜진다). flagKey: 수정에서 바뀌었는지 견줄 값 */
const answerFlags = () => ($("new-mode").value === "program" ? { float_output: $("new-float").checked, many_answers: $("new-many").checked } : {});
const flagKey = () => `${$("new-float").checked} ${$("new-many").checked}`;
const caseKey = (rows) => JSON.stringify(rows.map((x) => [String(x.input).trim(), String(x.expected).trim(), !!x.hidden]).filter(([a, b]) => a || b));
const langOptions = (list) => list.map((x) => `<option value="${esc(x)}">${esc(LANG[x] || x)}${TOOLS && TOOLS[x] === false ? " · 도구 없음" : ""}</option>`).join("");

/* 올린 파일: 올린 순서대로 1부터. 항목은 {name, kind, image, url, file}(새로 올린 것) 또는 {…, asset}(수정 화면에서 보관된 원본).
   수정 화면에서는 목록을 건드렸을 때만(filesTouched) 원본을 통째로 바꾼다 */
const FILE_KINDS = ["png", "jpg", "jpeg", "webp", "gif", "pdf", "md", "txt"];
const IMAGE_KINDS = ["png", "jpg", "jpeg", "webp", "gif"];
const TEXT_KINDS = ["md", "txt", "pdf"];
let FILES = [];
let filesTouched = false;
let filesRead = false; // 지금 파일 목록에서 글을 읽어 왔다
let readBase = null; // 처음 읽어 오기 전에 사용자가 적은 글(다시 읽을 때는 이것만 보낸다. 읽어 온 글이 두 벌이 되지 않게)
let FIGS = null; // 이번에 읽어 온 글의 그림 {n: PNG 데이터 URL}. null이면 읽지 않았다(수정이면 저장된 그림 그대로)
const figSrc = (n) => (FIGS ? FIGS[n] : EDIT && EDIT.figures.includes(n) ? `/figure/${EDIT.id}/${n}` : "");
const kindOf = (name) => (/\.([^.]+)$/.exec(name) || ["", ""])[1].toLowerCase();

function newError(text, conn, field) {
  const box = $("new-error"), el = field && $(field);
  box.innerHTML = `<span>${esc(text)}</span>${conn ? '<button type="button" class="btn small" id="note-conn">연결하기</button>' : ""}`;
  if (el) { (el.closest(".field, fieldset") || el).after(box); el.setAttribute("aria-invalid", "true"); el.focus(); } // 그 칸 바로 아래
  else $("new-form").querySelector(".wizard-nav").before(box);
  box.hidden = false;
}
/** 오류를 걷는다(칸을 고치면). */
function clearError() {
  $("new-error").hidden = true;
  document.querySelectorAll("#new-form [aria-invalid]").forEach((el) => el.removeAttribute("aria-invalid"));
}

/** 수정에서 글(공백 차이는 빼고)이나 케이스를 바꿨다: 서버가 풀이를 다시 준비할 수 있다(edit). */
const editRedo = () => !!EDIT && (EDIT.text.split(/\s+/).join(" ") !== keptText().trim().split(/\s+/).join(" ") || EDIT.cases !== caseKey(formCases()) || EDIT.flags !== flagKey());

/** 확인 화면: 읽어 온 글(수정 화면이면 저장한 글) 옆에 원본 이미지를 장 차례로 둔다. 확인이 필요한 곳의 장을 누르면 그 장으로 간다. */
function renderOriginals() {
  const pages = filesRead || EDIT ? FILES.filter((x) => x.image) : [];
  setHtml($("originals"), pages.map((x, i) => `<figure class="orig-page" id="page-${i + 1}" tabindex="-1"><figcaption>${i + 1}번째 장</figcaption><img src="${esc(x.url)}" alt="원본 ${i + 1}번째 장"></figure>`).join(""));
  $("originals").hidden = !pages.length;
  $("text-row").classList.toggle("with-originals", !!pages.length);
}

function renderFiles() {
  $("file-list").hidden = !FILES.length;
  $("read-files").toggleAttribute("data-ai", connected() && FILES.some((x) => x.image)); // 사진은 AI가 읽는다
  $("read-files").hidden = !FILES.length || filesRead; // 읽어 온 뒤에는 파일 목록이 바뀌기 전까지 숨긴다(같은 글이 또 붙지 않게)
  $("read-done").hidden = !FILES.length || !filesRead || !!S.busy;
  syncForm();
  $("file-list").innerHTML = FILES.map((x, i) => `<li class="file"><span class="no">${i + 1}</span>${x.image ? `<img src="${esc(x.url)}" alt="${esc(x.name)}" title="${esc(x.name)}">` : `<span class="file-name">${esc(x.name)}</span>`}
    <button type="button" class="btn quiet small" data-file-drop="${i}" aria-label="${i + 1}번 파일 빼기">빼기</button></li>`).join("");
  renderOriginals();
}

function setFiles(list) {
  FILES.forEach((x) => { if (x.file) URL.revokeObjectURL(x.url); });
  FILES = list;
  filesTouched = false;
  filesRead = false;
  readBase = null;
  FIGS = null;
  $("read-note").hidden = true;
  renderFiles();
}

function addFiles(list) {
  let why = "", added = 0;
  const bad = [], twice = []; // 받지 않는 형식, 이미 올린 파일(이름과 크기가 같은 것)은 모두 알린다
  for (const file of list) {
    const kind = kindOf(file.name), image = IMAGE_KINDS.includes(kind);
    if (!FILE_KINDS.includes(kind)) { bad.push(file.name); continue; }
    if (FILES.some((x) => x.file && x.name === file.name && x.file.size === file.size)) { twice.push(file.name); continue; }
    const no = file.size > 8 * 1024 * 1024 ? `파일 하나는 8MB까지 올릴 수 있어요: ${file.name}`
      : image && FILES.filter((x) => x.image).length >= 20 ? "이미지는 20장까지 올릴 수 있어요."
      : kind === "pdf" && FILES.some((x) => x.kind === "pdf") ? "PDF는 하나만 올릴 수 있어요." : "";
    if (no) { why ||= no; continue; }
    FILES.push({ name: file.name, kind, image, file, url: URL.createObjectURL(file) });
    filesTouched = true;
    filesRead = false;
    added += 1;
  }
  why = [bad.length ? `받지 않는 형식이에요: ${bad.join(", ")}. 이미지, 텍스트, md, pdf만 받아요.` : "", twice.length ? `이미 올린 파일이에요: ${twice.join(", ")}` : "", why].filter(Boolean).join(" ");
  if (why) newError(why); else clearError();
  renderFiles();
  // 글 파일(md·txt·pdf)만 올렸고 문제 글 칸이 비었으면 바로 읽어 온다(모델을 쓰지 않으니 기다릴 까닭이 없다). 이미지가 섞이면 단추로
  if (added && FILES.every((x) => TEXT_KINDS.includes(x.kind)) && !$("new-text").value.trim()) readFiles(!!why); // 받지 않은 파일 알림은 남긴다
}

const dataUrl = (blob) => new Promise((done, fail) => { const r = new FileReader(); r.onload = () => done(r.result); r.onerror = () => fail(r.error); r.readAsDataURL(blob); });
async function filesBody() { // 보관된 원본은 서버에서 다시 받아 같이 보낸다
  return Promise.all(FILES.map(async (x) => {
    let blob = x.file;
    if (!blob) { const r = await fetch(x.url); if (!r.ok) throw new Error(x.name); blob = await r.blob(); }
    return { name: x.name, data: await dataUrl(blob) };
  }));
}

const FIG_MAX = 7.5 * 1024 * 1024; // 그림 하나(디코드 뒤)의 상한. 서버는 8MB를 넘는 그림이 있으면 등록을 거절한다
const pngBytes = (url) => Math.floor(((url.length - url.indexOf(",") - 1) * 3) / 4);
/** 캔버스를 PNG로. 상한을 넘으면 줄여 다시 그린다(사진처럼 큰 그림). 그래도 넘으면 null */
function canvasPng(source, sx, sy, sw, sh) {
  for (let scale = 1; scale >= 0.1; scale *= 0.7) {
    const c = document.createElement("canvas");
    c.width = Math.max(1, Math.round(sw * scale));
    c.height = Math.max(1, Math.round(sh * scale));
    c.getContext("2d").drawImage(source, sx, sy, sw, sh, 0, 0, c.width, c.height);
    const url = c.toDataURL("image/png");
    if (pngBytes(url) <= FIG_MAX) return url;
  }
  return null;
}
const figNumbers = (text) => [...new Set([...String(text).matchAll(/\]\(fig:(\d+)\)/g)].map((m) => Number(m[1])))];
/** 그림(데이터 URL이나 이 앱의 주소)을 PNG 데이터 URL로. 그리지 못하면 null */
async function asPng(url) {
  try {
    const img = new Image();
    img.src = url;
    await img.decode();
    return canvasPng(img, 0, 0, img.naturalWidth, img.naturalHeight);
  } catch (e) { return null; }
}
/** 그림을 더하기 전에: 아직 그림을 담지 않았으면(FIGS가 null) 빈 것으로 시작하고, 수정 화면이면 글(text)에 있는 저장된 그림을 받아 둔다(저장할 때 그림을 통째로 바꾸므로). */
async function keepFigs(text) {
  if (FIGS) return;
  FIGS = {};
  if (EDIT) for (const n of figNumbers(text).filter((n) => EDIT.figures.includes(n))) { const png = await asPng(`/figure/${EDIT.id}/${n}`); if (png) FIGS[n] = png; }
}
/** 읽어 온 글의 그림: 올린 이미지 가운데 page번째에서 자리(0~1000)를 테두리가 잘리지 않게 조금 넉넉히 잘라 PNG로. {n: 데이터 URL}. 못 자른 그림은 자리 표시로 남는다 */
async function cropFigures(list) {
  const pages = FILES.filter((x) => x.image), out = {}, PAD = 8; // 가로·세로의 0.8%
  for (const f of list || []) {
    if (!pages[f.page]) continue;
    try {
      const img = new Image();
      img.src = pages[f.page].url;
      await img.decode();
      const [x0, y0, x1, y1] = f.box.map((v, i) => Math.round((Math.min(1000, Math.max(0, v + (i < 2 ? -PAD : PAD))) / 1000) * (i % 2 ? img.naturalHeight : img.naturalWidth)));
      if (x1 - x0 < 2 || y1 - y0 < 2) continue;
      const png = canvasPng(img, x0, y0, x1 - x0, y1 - y0);
      if (png) out[f.n] = png;
    } catch (e) { /* 이미지를 그리지 못했다 */ }
  }
  return out;
}

let autoTitle = ""; // 감지가 글에서 찾은 제목(사용자가 고치지 않았으면 등록할 때 본문에서 그 줄을 뺀다)
/** 본문에서 제목으로 쓴 줄(과 바로 뒤 빈 줄)을 뺀다. */
function dropTitleLine(text, title) {
  const lines = String(text).split("\n"), at = lines.findIndex((raw) => raw.trim().replace(/^#{1,6}\s+/, "") === title);
  if (at < 0) return text;
  lines.splice(at, lines[at + 1] !== undefined && !lines[at + 1].trim() ? 2 : 1);
  return lines.join("\n").trim() ? lines.join("\n") : text;
}
/** 읽은 글을 대조해 어긋난 곳(서버가 한 번 다시 읽고도 남은 것). 글 칸 바로 위에 목록으로. */
function showDoubts(list) {
  const rows = (list || []).map((d) => [d.note ? `${d.where}: ${d.note}` : `${d.where}: AI는 ${d.ai}, 글자 읽기는 ${d.ocr}`, (/^(\d+)번째 장/.exec(d.where || "") || [])[1]]);
  const item = ([text, page]) => (page && document.getElementById(`page-${page}`) ? `<li><button type="button" class="link-btn" data-doubt-page="${page}" aria-controls="originals">${esc(text)}</button></li>` : `<li>${esc(text)}</li>`); // 원본 칸에 그 장이 있으면 눌러 그 장으로
  $("doubts").innerHTML = rows.length ? `<span><strong>확인이 필요한 곳 ${rows.length}개</strong><ul>${rows.map(item).join("")}</ul></span>` : "";
  $("doubts").hidden = !rows.length;
}

/** 파일에서 글을 읽어 '문제 글' 칸을 바꾼다(사용자가 직접 적은 글은 같이 보내 엔진이 앞에 잇는다). 읽었으면 true. keep: 알림 줄을 지우지 않는다. */
async function readFiles(keep) {
  if (S.busy) return false; // 읽는 중이면 다시 부르지 않는다
  if (keep !== true) clearError();
  $("read-note").hidden = true; // '읽어 온 글이에요'는 읽은 뒤에만
  if (readBase === null) readBase = $("new-text").value;
  const wait = $("read-wait"); // 단추 옆 진행 줄(읽는 동안 단추와 올리는 자리는 data-model로 잠긴다)
  const r = await work("파일에서 글을 읽는 중…", "new", async () => {
    wait.innerHTML = `${DOTS}<span>파일에서 글을 읽는 중… <span class="secs" data-secs>0초</span></span>`;
    wait.hidden = false;
    let files;
    try { files = await filesBody(); } catch (e) { return { ok: false, error: { code: "files", message: "올린 파일을 불러오지 못했어요. 빼고 다시 올려 주세요." } }; }
    return api("/api/problems/read", { text: readBase, files, mode: $("new-mode").value });
  });
  wait.hidden = true;
  if (!r) return false;
  if (!r.ok) {
    const n = errorNote(r.error);
    newError(n.text, n.conn);
    say("");
    return false;
  }
  await keepFigs(readBase); // 읽기 전 글에 있던 그림(붙여 넣은 웹 그림, 수정 화면의 저장된 그림)은 남긴다. 새 그림은 그다음 번호다
  Object.assign(FIGS, await cropFigures(r.data.figures));
  $("new-text").value = r.data.text;
  filesRead = true;
  renderFiles();
  $("read-note").textContent = r.data.ocr === "ai_failed" ? "AI로 읽지 못한 장이 있어 이 기기의 글자 읽기로 읽었어요. 틀린 글자가 많을 수 있으니 원본과 견줘 고쳐 주세요." // 엔진이 주는 표시를 서버가 그대로 넘긴다
    : r.data.ocr ? "이 기기의 글자 읽기로 읽었어요. 틀린 글자가 많을 수 있으니 원본과 견줘 고쳐 주세요. AI를 연결하면 더 정확하게 읽어요."
    : "읽어 온 글이에요. 틀린 곳이 없는지 확인하고 고쳐 주세요.";
  showDoubts(r.data.doubts);
  readOcr = !!r.data.ocr;
  $("read-note").hidden = false;
  say("파일에서 글을 읽어 왔어요.");
  $("new-text").focus();
  detect(true); // 읽어 온 글로 제목·예시를 채운다
  return true;
}

/** 수정 화면: AI가 대조로 만든 숨은 테스트(읽기만). 효율성 테스트는 입력이 커서 수만 */
function renderMade(p) {
  const list = p.made_cases || [], large = p.made_large || 0, word = Object.fromEntries(MADE_KINDS);
  $("made-sum").textContent = `AI가 만든 테스트 ${list.length + large}개`;
  $("made-list").innerHTML = list.map((c) => `<li>${word[c.tag] ? `<span class="tag">${word[c.tag]}</span> ` : ""}<code>${esc(c.input)}</code> → <code>${esc(c.expected)}</code></li>`).join("")
    + (large ? `<li class="muted">효율성 테스트 ${large}개(입력이 커서 보이지 않아요)</li>` : "");
  $("made-box").hidden = !(list.length + large);
}

function formMode(editing) {
  $("new-title-h").textContent = editing ? "문제 수정" : "내 문제 넣기";
  // 수정은 준비 없이 바로 저장한다. 등록 화면의 글을 그대로 쓰지 않는다
  $("new-lead").textContent = editing ? "바꿀 곳을 고친 뒤 저장해요." : "문제 글을 붙여 넣으면 제목과 입출력 예를 스스로 채워요. 확인하고 등록하면 바로 풀어요.";
  $("new-submit").textContent = editing ? "바꿔서 저장" : "등록하고 풀러 가기";
  $("new-title-note").hidden = editing; // '글에서 찾은 제목이에요'는 새로 넣을 때만(수정의 제목은 저장해 둔 것이다)
  $("new-lang-field").hidden = editing; // 언어는 코드 화면에서 바꾼다
  $("new-mode").disabled = editing; // 입출력 방식은 등록할 때만 고른다(바꾸면 케이스와 코드가 모두 달라진다)
  $("new-mode-note").hidden = !editing;
  $("edit-confirm").hidden = true;
  if (!editing) $("made-box").hidden = true;
  clearError();
}

/** 등록 화면의 언어 고르기. 처음(또는 등록·수정 뒤 비운 뒤)에는 마지막으로 고른 풀이 언어, 그다음에는 고르던 값을 둔다. */
function fillLangs() {
  const pick = $("new-lang"), was = pick._filled ? pick.value : (ACCOUNTS && ACCOUNTS.language) || "python";
  pick.innerHTML = langOptions(CHOICES);
  pick.value = was;
  pick._filled = true;
  const topic = $("new-theme"); // 주제: 정하지 않음 + 서버의 주제 15개(한 번만 채운다)
  if (ACCOUNTS && topic.options.length === 1) topic.insertAdjacentHTML("beforeend", ACCOUNTS.topics.map((x) => `<option value="${esc(x.key)}">${esc(x.name)}</option>`).join(""));
}

function showNew() {
  show("new");
  if (EDIT) { // 수정하던 값을 등록 화면에 남기지 않는다
    EDIT = null;
    emptyForm();
  }
  formMode(false);
  fillLangs();
  if (!draftTried) { draftTried = true; restoreDraft(); } // 새로고침 뒤 처음 열 때만 적던 글을 되살린다
  syncForm();
  renderDetect();
  if ($("new-text").value.trim() && !(DET && DET.text === $("new-text").value)) detect(true);
  if (!TOOLS) loadTools(false);
}

async function showEdit(pid) {
  show("new");
  formMode(true);
  setFiles([]);
  const r = await api("/api/state", { id: pid });
  if (S.view !== "new") return;
  if (!r.ok && r.error.code === "not_found") { // 지워진 문제의 수정 주소: 목록으로 보낸다
    sayNext("없는 문제예요. 지워졌거나 주소가 달라요.");
    return void (location.hash = "#/list");
  }
  if (!r.ok) return void newError(errorNote(r.error).text);
  const p = r.data.problem;
  const own = p.own_cases || p.examples; // 수정 화면은 숨긴 케이스도 값을 보여 준다
  $("new-float").checked = !!p.float_output;
  $("new-many").checked = !!p.many_answers;
  EDIT = { id: pid, text: p.text.trim(), cases: caseKey(own), flags: flagKey(), figures: p.figures || [] };
  fillLangs();
  $("new-mode").value = p.mode || "function";
  $("new-title").value = p.title;
  $("new-theme").value = p.theme || "";
  $("new-level").value = p.level_by === "user" ? String(p.level) : ""; // 분석이 붙인 단계는 내가 고른 것이 아니다: 그대로 저장하면 고른 단계로 굳는다
  $("new-text").value = p.text;
  DET = null;
  SUGGEST = {};
  KEEP.clear();
  resetCases();
  setFiles(p.assets.map((a) => ({ name: a.name, kind: a.type, image: IMAGE_KINDS.includes(a.type), url: `/asset/${pid}/${a.n}`, asset: a }))); // 새로 올리지 않으면 그대로 둔다
  putRows(own);
  renderMade(p);
  syncForm();
  renderDetect();
  detect(true); // 미리보기의 구역만 나눈다(수정은 칸을 덮지 않는다)
  $("new-title").focus();
}

let dupText = null; // 같은 글을 이미 넣었다고 알린 글. 그대로 한 번 더 누르면 넣는다
async function registerProblem(sure) {
  const cases = formCases(), editing = EDIT, stdin = $("new-mode").value === "program", saved = keptText(); // saved: 문제 밖 줄을 뺀 글
  formMode(!!editing);
  if (!editing && FILES.length && !filesRead) return void readFiles(); // 올린 파일을 아직 읽지 않았다: 먼저 읽고 채운 것을 본 뒤 다시 누른다
  if (!$("new-text").value.trim()) return newError("문제 글을 붙여 넣거나 파일을 넣어 주세요.", false, "new-text");
  if (!$("new-title").value.trim()) return newError("제목을 적어 주세요.", false, "new-title");
  if (!cases.some((x) => x.expected.trim() && (stdin || x.input.trim()))) { // 표준 입출력은 입력 없는 문제도 있다
    openCases(true);
    return newError("테스트 케이스를 하나 이상 적어 주세요.", false, "case-input-1");
  }
  if (editing && !sure && (saved.trim() !== editing.text || caseKey(cases) !== editing.cases || flagKey() !== editing.flags)) { // 글이나 케이스(답 비교 표시 포함)를 바꾸면 지워질 것을 먼저 알린다
    const what = [saved.trim() !== editing.text && "문제 글", caseKey(cases) !== editing.cases && "케이스", flagKey() !== editing.flags && "답 비교 표시"].filter(Boolean);
    const textOnly = what.length === 1 && what[0] === "문제 글"; // 글이 바뀌면 늘 지운다. 케이스·답 비교만 바뀌면 튜터의 풀이가 새 케이스로 통과하지 못할 때만
    $("edit-confirm-text").textContent = `${what.join(", ")}${textOnly ? "을" : "를"} 바꾸면 튜터와 나눈 대화와 블록 진행이 ${what[0] === "문제 글" ? "지워져요" : "지워질 수 있어요"}. 제출 기록과 코드는 남아요.`;
    $("edit-confirm").hidden = false;
    return $("edit-no").focus();
  }
  const text = !editing && autoTitle && $("new-title").value === autoTitle ? dropTitleLine(saved, autoTitle) : saved;
  const typed = $("case-names-field").hidden ? [] : $("case-names").value.split(",").map((x) => x.trim()).filter(Boolean);
  if (typed.length) { // 직접 적은 인자 이름: 이름 꼴이고 서로 다르고 넣을 값의 수와 같아야 한다(어긋나면 말없이 버리지 않고 알린다)
    let count = null;
    try { count = JSON.parse((cases.find((x) => x.input.trim()) || {}).input).length; } catch (e) { /* 넣을 값이 틀렸으면 서버가 그 칸을 짚는다 */ }
    const wrong = typed.some((x) => !/^[A-Za-z_][A-Za-z0-9_]*$/.test(x)) || new Set(typed).size !== typed.length, uneven = count !== null && count !== typed.length;
    if (wrong || uneven) openCases(true); // 그 칸이 있는 케이스 칸을 열어 칸 아래에 알린다
    if (wrong) return newError("인자 이름은 영문자·숫자·밑줄로, 서로 다르게 적어 주세요. 예: numbers, k", false, "case-names");
    if (uneven) return newError(`인자 이름이 ${typed.length}개인데 넣을 값은 ${count}개예요. 수를 맞춰 주세요.`, false, "case-names");
  }
  const names = NAMES || (typed.length ? typed : null);
  const hold = !editing && DET && DET.text === $("new-text").value && DET.problem === false; // 문제 글로 보이지 않았다: 등록은 하고 뒤 준비는 미룬다
  const body = { title: $("new-title").value, text, theme: $("new-theme").value, level: Number($("new-level").value) || 0, cases, ...(names ? { names } : {}), ...answerFlags() };
  const r = await work(editing ? "고친 내용을 저장하는 중…" : "문제를 등록하는 중…", "new", async () => {
    try {
      if (editing ? filesTouched : FILES.length) body.files = await filesBody(); // 수정에서 파일을 건드리지 않았으면 보내지 않는다(원본 그대로)
      if (FIGS) body.figures = Object.entries(FIGS).filter(([n]) => figNumbers(text).includes(Number(n))).map(([n, data]) => ({ n: Number(n), data })); // 다시 읽었을 때만(수정이면 저장된 그림을 바꾼다). 글에서 지운 그림은 보내지 않는다
    } catch (e) { return { ok: false, error: { code: "files", message: "올린 파일을 불러오지 못했어요. 빼고 다시 올려 주세요." } }; }
    return editing ? api("/api/problems/edit", { ...body, id: editing.id })
      : api("/api/problems/new", { ...body, language: $("new-lang").value, mode: $("new-mode").value, ...(hold ? { problem: false } : {}), ...(dupText === text ? { again: true } : {}) });
  });
  if (!r) return;
  dupText = !r.ok && r.error.code === "duplicate" ? text : null;
  if (!r.ok) { // 서버가 짚은 칸을 열어 그 칸 아래에 알린다
    const n = errorNote(r.error);
    const field = { title: "new-title", text: "new-text", language: "new-lang", theme: "new-theme", mode: "new-mode", level: "new-level", cases: "case-input-1" }[r.error.field] || r.error.field;
    if (field && $(field)) { if ($("case-box").contains($(field))) openCases(true); if ($("new-more").contains($(field))) $("new-more").open = true; }
    newError(n.text, n.conn, field && $(field) ? field : null);
    return say("");
  }
  sayNext(editing ? "고친 내용을 저장했어요." : "문제를 등록했어요.");
  EDIT = null;
  emptyForm(); // 등록하면 초안은 비운다
  delete KEPT[r.data.id]; // 고치기 전에 담아 둔 보내지 않은 글과 결과도 버린다(예전 케이스로 받은 결과다)
  S.pid = null; // 고친 문항을 다시 열 때 예전 글을 쓰지 않게 새로 받는다
  location.hash = `#/p/${r.data.id}`;
}

/* 05-6 원본 보기: 이미지는 창에 맞춰, PDF는 내장 보기, md·txt는 글 그대로 */
async function openAsset(n) {
  const a = S.problem.assets.find((x) => x.n === n), url = `/asset/${S.pid}/${n}`, box = $("asset"), body = $("asset-body");
  $("asset-title").textContent = `원본 ${n}`;
  $("asset-name").textContent = a.name;
  body.innerHTML = "";
  if (IMAGE_KINDS.includes(a.type)) body.append(Object.assign(document.createElement("img"), { src: url, alt: a.name }));
  else if (a.type === "pdf") body.append(Object.assign(document.createElement("iframe"), { src: url, title: a.name }));
  else body.append(Object.assign(document.createElement("pre"), { textContent: "불러오는 중…" }));
  if (!box.open) box.showModal ? box.showModal() : box.setAttribute("open", "");
  $("asset-title").focus();
  const pre = body.querySelector("pre");
  if (pre) { const r = await fetch(url).catch(() => null); pre.textContent = r && r.ok ? await r.text() : "원본을 불러오지 못했어요."; }
}
const closeAsset = () => { const box = $("asset"); box.close ? box.close() : box.removeAttribute("open"); };

/* ── 05–08 코드 화면 ── */
function clearProblem(pid) {
  Object.assign(S, { pid, problem: null, session: null, facts: {}, hasFeedback: false, mode: null, tried: null, startAfter: false, soloOpen: null, talk: "chair", codeTab: "direct", blockCode: {}, result: null,
    sending: null, debug: null, note: {}, codeNote: "", fb: null, solo: null, codeAsk: null, fillAsk: null, ownAsk: null, prepAt: 0, keptNote: false, keptSeen: false, nextUp: null, pullThenRun: false, tagsOpen: false });
  for (const id of ["code", ...DRAFTS]) $(id).value = "";
  for (const id of ["p-title", "p-text", "explain-box", "tutor-note", "result", "solo-box"]) $(id).innerHTML = "";
  for (const id of ["blocks", "chat-log"]) setHtml($(id), "");
  for (const id of ["result", "sep-result", "result-big", "debug-sheet", "composer", "chat-log", "explain-box", "old-feedback", "solo-box"]) $(id).hidden = true;
  splitBig = false; // '결과 크게 보기'는 그 문제의 결과에만
  splitShow();
  $("code")._seen = "";
  say(""); // 앞 문제의 상태 문구('튜터가 블록 코드를 봤어요')를 남기지 않는다
  $("reset-confirm").hidden = $("del-confirm").hidden = true;
  $("reset").hidden = $("p-edit").hidden = $("p-delete").hidden = false;
  $("code-error").hidden = true;
  $("more").open = false;
}

const tutorWay = (mode) => mode === "chair" || mode === "guide";
/* 문제마다 보내지 않은 글과 마지막 결과. 앱이 켜진 동안만 둔다(다른 문제를 열었다 돌아와도 남게). 고른 방식은 서버가 문제마다 남긴다(/api/way)
   langs: 다른 언어에 두고 온 대화·디버그 칸의 글(언어를 바꿀 때 담고, 그 언어로 돌아오면 꺼낸다) */
const DRAFTS = ["say", "debug-say", "run-input"], TALKS = ["say", "debug-say"], KEPT = {};

async function showCode(pid) {
  show("code");
  if (S.pid !== pid) {
    if (S.pid && S.problem) KEPT[S.pid] = { ...KEPT[S.pid], result: S.result, ...Object.fromEntries(DRAFTS.map((id) => [id, $(id).value])) };
    clearProblem(pid);
    const kept = KEPT[pid];
    if (kept) { S.result = kept.result; for (const id of DRAFTS) $(id).value = kept[id] || ""; }
  }
  render();
  await loadState(true);
}

let stateAsked = 0; // 마지막으로 보내거나 화면에 적용한 상태의 번호(이보다 작은 번호의 늦은 응답은 버린다)
async function loadState(open) {
  const pid = S.pid, asked = S.talk, n = ++stateAsked;
  const r = await api("/api/state", { id: pid, mode: asked, open: !!open });
  if (S.pid !== pid || n !== stateAsked) return; // 뒤에 보낸 요청이 있으면 버린다(늦게 온 앞 응답이 시작한 대화를 옛 상태로 덮지 않게)
  $("code-error").hidden = r.ok;
  if (!r.ok && r.error.code === "not_found") { // 지워진(없는) 문제: 목록으로 보낸다
    S.pid = null;
    sayNext("없는 문제예요. 지워졌거나 주소가 달라요.");
    return void (location.hash = "#/list");
  }
  if (!r.ok) return void ($("code-error").textContent = errorNote(r.error).text);
  applyState(r.data, asked);
  if (S.talk !== asked && S.pid === pid) return loadState(); // 처음 열며 그 문제의 방식이 정해졌다: 서버가 이름을 가리는 것은 방식마다 달라, 정해진 방식으로 다시 받는다
}

/** 서버가 준 문제 상태를 화면 상태로 옮긴다. 처음 받았을 때만 코드 칸과 문제 글을 채운다(적던 글을 덮지 않게). mode: 상태를 받을 때 보낸 방식 */
function applyState(data, mode = S.talk) {
  stateAsked++; // 이보다 먼저 보낸 상태 요청의 늦은 응답은 버린다(언어 바꾸기·체크포인트 되돌리기의 응답을 그 전 상태로 덮지 않게)
  const first = !S.problem;
  S.problem = data.problem;
  TOOLS = data.problem.tools;
  S.session = data.session;
  S.facts[mode] = data.block_facts || null; // 지금 블록의 사실(만든 이름, 가이드의 할 일): 가장 최근 튜터 말의 근거 목록에 더한다. 할 일은 방식마다 달라 방식마다 둔다(탭을 오갈 때 글이 바뀌었다 돌아오지 않게)
  S.hasFeedback = data.has_feedback;
  S.ownWay = data.own_way === true; // '끝까지 내 방식으로 쓰기'(서버가 문항마다 남긴다: 다시 열어도 그대로)
  if (first) {
    const p = S.problem;
    $("code").value = $("code")._seen = p.code || p.starter || ""; // 아직 쓴 코드가 없으면 그 언어의 시작 코드(함수 틀)
    S.blockCode = data.blocks || {};
    $("p-text").innerHTML = rich(p.text, true, p.mode === "program", (n) => (p.figures.includes(n) ? `/figure/${S.pid}/${n}` : "")) + (p.assets.length ? `<p class="assets"><span class="muted">원본</span>${p.assets.map((a) => `<button type="button" class="btn small" data-asset="${a.n}" title="${esc(a.name)}">원본 ${a.n}</button>`).join("")}</p>` : "");
    document.title = `${p.title} · AlgoBlock`;
    S.solo = { shown: [], seen: p.study.hints_seen, total: p.study.hints_total, blocks: null, sol: null, ask: false, note: null };
    if (p.study.hints_seen) loadHints(true); // 전에 본 힌트와 블록 목차를 다시 보여 준다(새 힌트를 열지 않는다. 처음 보면 힌트 칸을 열 때 목차를 받는다)
    if (p.passed > 0) loadNextUp(); // 통과한 문제를 다시 열어도 '다음 문제'로 갈 수 있게
    if (p.study.has_guide && p.study.passed_now) loadSolution(false); // 이번 풀이에서 통과한 문제는 실전 신호를 준비해 둔다('처음부터' 뒤에는 열 때만 보인다)
    // 방식: 서버가 문제마다 남긴 것(고른 적이 없으면 대화가 있는 쪽, 없으면 혼자 풀기). 연결이 없으면 혼자 풀기로 연다
    // 이 상태를 받기 전에 탭을 눌렀으면 그 방식(서버가 저장보다 이 요청을 먼저 처리했을 수 있다. 연결이 없을 때 누른 튜터 탭은 연 뒤에 누른 것처럼 연결 안내를 보인다)
    let way = data.way || "solo";
    if (tutorWay(way) && !connected()) way = "solo";
    S.mode = way = S.mode || way;
    if (tutorWay(way)) { S.talk = way; S.codeTab = "blocks"; if (!codeEmpty()) S.keptNote = S.keptSeen = true; }
  }
  S.solo.total = S.problem.study.hints_total; // 튜터가 뒤에서 계획을 다 만들면 힌트가 생긴다(새로 고침하지 않아도)
  S.prepAt = S.problem.preparing ? S.prepAt || Date.now() : 0; // 준비 진행 줄에 지난 초를 보여 준다(새 준비는 0초부터)
  render();
  clearTimeout(prepTimer);
  prepTimer = null;
  if ((S.problem.preparing || S.problem.checking) && connected()) prepWatch(S.pid); // 튜터가 뒤에서 풀이 순서나 숨은 테스트를 준비하는 중: 끝나면 표시를 걷는다
  maybeStart(); // 튜터 탭에 대화가 없으면 바로 시작한다(준비가 끝나 다시 받은 상태에서도)
}
let prepTimer = null;
/** 준비 중에는 3초마다 가벼운 /api/prep(준비·대조 표시)만 묻고, 값이 바뀌면 전체 상태를 한 번 받는다(문제 화면을 떠나면 멈춘다). */
function prepWatch(pid) {
  const id = prepTimer = setTimeout(async () => {
    if (S.view !== "code" || S.pid !== pid) return;
    const r = await api("/api/prep", { id: pid });
    if (prepTimer !== id || S.view !== "code" || S.pid !== pid) return; // 그사이 상태를 다시 받았다(그쪽이 다시 건다)
    if (r.ok && r.data.preparing === !!S.problem.preparing && r.data.checking === !!S.problem.checking && (r.data.tries || []).length === (S.problem.tries || []).length) prepWatch(pid);
    else loadState();
  }, 3000);
}

/** 코드 전체 칸이 비었는가(시작 코드만 있는 것도 빈 것으로 본다). */
const codeEmpty = () => { const text = $("code").value.trim(); return !text || text === ((S.problem && S.problem.starter) || "").trim(); };

function renderCode() {
  const p = S.problem;
  if (!p || !S.session) return;
  $("p-title").textContent = p.title;
  if (!connected() && S.mode === "explain") S.mode = "solo"; // 모델이 없으면 해설을 쓸 수 없다(튜터 탭은 그 안에서 연결하는 길을 보인다)
  if (!connected()) S.codeTab = "direct"; // 블록은 튜터와 쌓는 것이라, 모델이 없으면 코드 전체만 보여 준다
  $("p-badges").innerHTML = lvBadge(p.level) + themeChip(p.theme, p.theme_name) + (p.sample ? "" : verifiedBadge(p)) + tagsHtml(p);
  renderCheckLine(p);
  $("p-own").hidden = p.sample; // 내가 등록한 문제만 고치고 지운다
  const picker = $("p-lang-select"), many = p.languages.length > 1, key = p.languages.join(",") + JSON.stringify(TOOLS);
  $("p-lang").hidden = many;
  picker.hidden = !many;
  $("p-lang").textContent = LANG[p.language] || p.language;
  if (picker._key !== key) { picker._key = key; picker.innerHTML = langOptions(p.languages); }
  picker.value = p.language;
  picker.disabled = !!(S.busy || S.running); // 언어 바꾸기는 두 줄을 다 잡는다
  $("code-tools").hidden = !!S.codeAsk;
  $("code-confirm").hidden = !S.codeAsk;
  $("cp-save").disabled = $("code-clear").disabled = !!S.busy;
  $("cp-restore").disabled = !!S.busy || !p.checkpoint_at; // 남긴 체크포인트가 없으면 되돌릴 것이 없다
  if (S.codeAsk) { // 초기화의 단추는 '시작 코드로'(체크포인트 '되돌리기'와 헷갈리지 않게)
    const back = S.codeAsk === "clear" && S.codeTab === "direct" && p.starter; // 코드 전체 칸은 시작 코드로 돌아간다
    $("code-confirm-text").textContent = S.codeAsk === "restore" ? `마지막 체크포인트(${when(p.checkpoint_at)})로 되돌릴까요? 지금 코드는 사라져요.`
      : S.codeAsk === "pull" ? (S.pullNudge ? "블록 칸의 코드를 아직 모으지 않았어요 — 모을까요? ‘코드 전체’ 칸의 코드는 모은 코드로 바뀌어요." : "‘코드 전체’ 칸의 코드를 블록을 모은 코드로 바꿀까요?") : back ? "코드 칸을 시작 코드로 되돌릴까요?" : "코드 칸을 비울까요?";
    $("code-yes").textContent = S.codeAsk === "restore" ? "되돌리기" : S.codeAsk === "pull" ? (S.pullNudge ? "모으기" : "바꾸기") : back ? "시작 코드로" : "비우기";
  }
  const aided = p.builtin && !p.study.passed_now && !aidOpen() && (p.study.hints_seen > 0 || p.study.solution_seen || talkedWith()); // 이번 풀이에서 도움을 썼다
  $("p-count").textContent = [p.submitted ? `통과 ${p.passed} · 제출 ${p.submitted}` : "", aided ? "도움 받아 푸는 중" : ""].filter(Boolean).join(" · ");
  $("old-feedback").hidden = !S.hasFeedback;
  renderBlocks();
  renderCodePane();
  renderResult();
  syncGutter(); // 결과 칸을 그린 뒤(편집기 높이가 정해진 뒤)에 짚은 줄을 맞춘다
  paintCode($("code")); // 글이나 언어가 바뀌었으면 바로 칠한다(입력 중에는 codeChanged가 한 프레임에 한 번)
  renderTutor();
  renderDebug();
  const stage = nextAction();
  renderSteps(stage, applyPrimary(stage));
}

let prepAsking = false; // 다시 준비 요청 중(두 번 눌러 겹치지 않게)
async function prepAgain() {
  if (prepAsking) return;
  prepAsking = true;
  document.querySelectorAll("#prep-again, #prep-again-top").forEach((el) => { el.disabled = true; });
  try { S.note.start = null; S.tried = null; S.problem.prepare_failed = false; S.prepAt = 0; await loadState(true); say(S.problem.preparing ? "튜터가 풀이 순서를 다시 준비해요." : ""); } finally { prepAsking = false; }
}

/** 문제 글로 보이지 않아 미뤄 둔 준비를 시작한다(등록 화면이 문제 아님 경고를 띄운 문제). */
async function prepHold() {
  if (prepAsking) return;
  const pid = S.pid;
  prepAsking = true;
  $("prep-hold").disabled = true;
  try {
    const r = await api("/api/problems/prepare", { id: pid });
    if (S.pid !== pid) return;
    if (!r.ok) { $("code-error").textContent = errorNote(r.error).text; $("code-error").hidden = false; }
    S.prepAt = 0;
    await loadState();
    say(S.problem.preparing ? "튜터가 풀이 순서를 준비해요." : "");
  } finally { prepAsking = false; }
}

/** 숨은 테스트를 만들며 찾은 더 정확한 풀이로 바꾼다(대화를 시작해 저절로 바꾸지 않은 것). 대화·블록 진행은 서버가 지우고 코드 칸은 그대로 둔다. */
async function swapGuide() {
  if (prepAsking) return;
  const pid = S.pid;
  prepAsking = true;
  $("swap-guide").disabled = true;
  clearTimeout(blocksTimer); blocksTimer = null; // 지워질 블록 칸을 다시 보내지 않는다
  try {
    const r = await api("/api/swap", { id: pid });
    if (S.pid !== pid) return;
    if (r.ok) { Object.assign(S, { blockCode: {}, debug: null, prepAt: 0, tried: null }); S.note.start = null; } // 대화가 지워졌으니 준비가 끝나면 다시 시작한다
    await loadState();
    say(r.ok && S.problem.preparing ? "튜터가 새 풀이로 풀이 순서를 다시 준비해요." : "");
  } finally { prepAsking = false; }
}

/* made-pure:start 자동으로 만든 테스트의 머리 요약, 결과 칸의 '자동' 표시, 자동 테스트에서만 틀렸는지(node로도 시험한다) */
const MADE_KINDS = [["edge", "경계"], ["tricky", "함정"], ["random", "무작위"]];
/** 대조 결과(check)의 요약 "숨은 테스트 20개(경계 6 · 함정 5 · 무작위 9) · 효율성 3개". 종류별 수가 없는 예전 결과는 수만. 단순 풀이도 큰 입력을 끝냈으면(indistinct) 그렇다고 붙인다 */
function madeLine(c) {
  const hidden = Number(c.hidden) || 0, eff = Number(c.efficiency) || 0, n = c.counts || {};
  const kinds = MADE_KINDS.filter(([k]) => n[k]).map(([k, word]) => `${word} ${n[k]}`).join(" · ");
  return [hidden ? `숨은 테스트 ${hidden}개${kinds ? `(${kinds})` : ""}` : "", eff ? `효율성 ${eff}개${c.indistinct ? "(느린 풀이를 가리지 못함)" : ""}` : ""].filter(Boolean).join(" · ");
}
const autoMark = (c) => (c.made ? " <em>자동</em>" : "");
/** 공개 예시는 다 맞고, 답이 다른 테스트가 있으며, 통과하지 못한 것이 모두 자동으로 만든 테스트다 */
const madeOnly = (cases) => cases.some((c) => c.made && c.status === "failed") && cases.every((c) => c.status === "passed" || c.made);
/* made-pure:end */

/** 등록한 문제의 준비·검증 한 줄: "풀이 준비 중 · 숨은 테스트 n개(경계 · 함정 · 무작위) · 효율성 n개 · 검증: 예시와 대조 모두 통과". 준비는 두 걸음이다(풀이 순서 → 숨은 테스트) */
/** 준비의 진행: 이번 실행에서 풀이 가이드를 예시로 채점한 결과(tries)로 지금 어디쯤인지. 풀이는 세 번까지 쓴다 */
const RETRIED = ["failed", "timeout", "compile_error", "runtime_error", "entry_missing"]; // 엔진이 한 급 올려 다시 푸는 채점 결과
function triesLine(p) {
  const t = p.tries || [], last = t[t.length - 1];
  if (p.checking) return last === "passed" ? "AI 풀이가 예시를 통과했어요" : "";
  if (!p.preparing || !t.length) return ""; // 아직 채점 전(풀이를 쓰는 중이거나 이미 있는 풀이로 블록을 나누는 중): '풀이 준비 중'만 보인다
  if (last === "passed") return "AI 풀이가 예시를 통과했어요 · 블록 나누는 중";
  if (!RETRIED.includes(last)) return "AI 풀이를 채점하지 못했어요 · 블록 나누는 중"; // 도구 없음·인자 형 등: 다시 풀지 않는다
  if (t.length >= 3) return "AI 풀이가 예시를 통과하지 못했어요 · 블록 나누는 중";
  return `AI 풀이가 예시를 통과하지 못해 다시 푸는 중(${t.length + 1}번째)`;
}
function renderCheckLine(p) {
  const c = p.check || {}, better = p.better && !p.preparing, hold = p.hold && !p.preparing && connected();
  const parts = p.sample ? [] : [p.preparing ? "풀이 준비 중" : p.checking ? "숨은 테스트 만드는 중" : "", triesLine(p), hold ? "문제 글로 보이지 않아 풀이 준비를 미뤘어요" : "", madeLine(c), p.verified_name ? `검증: ${p.verified_name}` : "", c.why && p.verified !== "all" ? String(c.why) : "", p.prepare_failed && !p.preparing ? "튜터가 풀이 순서를 준비하지 못했어요." : "",
    better ? "튜터의 풀이를 더 정확한 것으로 바꿀 수 있어요" : "", better ? "다시 준비하면 대화·해설·블록 칸은 처음부터예요(코드 칸과 제출 기록은 남아요)" : ""].filter(Boolean).map(esc); // 준비가 실패로 끝났으면 말하고 다시 준비하는 길을 둔다
  if (p.preparing) parts[0] += ` <span class="secs" data-since="${S.prepAt}">${since(S.prepAt)}초</span> · 보통 1분 안팎`; // 다른 기다림 표시처럼 지난 초
  const doubts = !p.sample && p.verified !== "all" && Array.isArray(c.doubts) ? c.doubts.filter((d) => d && d.where && d.note) : []; // 대조가 남긴 확인이 필요한 곳(예시가 풀이와 맞지 않음, 원본과 다르게 읽힌 예시 등)
  const doubtList = doubts.length ? `<ul class="check-doubts" aria-label="확인이 필요한 곳">${doubts.slice(0, 6).map((d) => `<li>${esc(d.where)}: ${esc(d.note)}</li>`).join("")}${doubts.length > 6 ? `<li>그 밖에 ${doubts.length - 6}곳</li>` : ""}</ul>` : "";
  $("p-check").innerHTML = parts.length ? `${p.preparing || p.checking ? DOTS : ""}<span>${parts.join(" · ")}</span>${p.prepare_failed && !p.preparing ? ' <button type="button" class="btn small" id="prep-again-top" data-model>다시 준비</button>' : ""}${better ? ' <button type="button" class="btn small" id="swap-guide" data-model>다시 준비</button>' : ""}${hold ? ' <button type="button" class="btn small" id="prep-hold" data-model data-ai>준비 시작</button>' : ""}${doubtList}` : "";
  $("p-check").hidden = !parts.length;
}

/** 상태마다 주 동작 하나(파란 채움): 그 단추에만 primary를 붙이고 나머지에서는 뗀다. 붙인 단추를 돌려준다. */
const PRIMARY = { run: "#run", submit: "#submit", compose: "#compose-run", start: "#explain-start", talk: "#send",
  check: ".block.is-current [data-check]", debug: "#debug-send", find: "#debug-start", hint: "#result-hint", next: "#result-next", review: "#result-next", feedback: "#to-feedback" };
function applyPrimary(stage) {
  document.querySelectorAll("#view-code .primary").forEach((el) => el.classList.remove("primary"));
  const shown = (sel) => { const el = document.querySelector(`#view-code ${sel}`); return el && !el.closest("[hidden]") && !el.disabled && el.getAttribute("aria-disabled") !== "true" ? el : null; };
  const el = shown(PRIMARY[stage]) || shown("#run") || shown("#submit");
  if (el) el.classList.add("primary");
  return el;
}

/** 풀이 순서 네 걸음 중 지금 어디인지만 짚고, 그 걸음의 주 동작 이름을 곁에 쓴다(앞 걸음을 끝냈다고 표시하지 않는다: 건너뛰고 올 수도 있다). */
const STEPS = ["생각하기", "코드 쓰기", "제출·고치기", "돌아보기"];
const STEP_OF = { check: 1, start: 0, talk: 0, compose: 1, run: 1, submit: 2, find: 2, hint: 2, debug: 2, feedback: 3, next: 3, review: 3 };
function renderSteps(stage, el) {
  const at = STEP_OF[stage] ?? 1, doing = stage === "review" ? "통과한 문제" : el ? el.textContent.trim() : "";
  $("steps").innerHTML = STEPS.map((name, i) => `<li${i === at ? ' class="now" aria-current="step"' : ""}><span class="step-no" aria-hidden="true">${i + 1}</span>${name}${i === at && doing ? `<span class="step-do"> · ${esc(doing)}</span>` : ""}</li>`).join("");
}

/** 효율성 테스트에서 실행 오류(재귀가 너무 깊음, 메모리 부족 등)로 실패한 첫 케이스. 시간이 모자란 것이 아니라 큰 입력에서 코드가 멈춘 것이다. */
const effCrash = (r) => r.cases.find((c) => c.kind === "efficiency" && c.status === "runtime_error");
/** 답은 맞고 큰 입력에서 시간만 모자랐다(돌리지 않은 테스트는 앞선 시간 초과 탓). 큰 입력에서 답이 다르거나 오류가 났으면 틀린 곳이 있다. */
const slowOnlyOf = (r) => !r.ok && !r.run && r.cases.length > 0 && r.cases.every((c) => c.status === "passed" || (c.kind === "efficiency" && (c.status === "timeout" || c.status === "skipped")));
/** 이번 풀이에서 이미 통과했다: 풀던 중의 실패 말과 '끝까지 쓰는 중' 안내를 지금 상태처럼 보이지 않는다. */
const passedNow = () => !!(S.problem && S.problem.study.passed_now);
/** '끝까지 내 방식으로 쓰기'가 지금 보이는 튜터 방식(의자·가이드)에 켜져 있다. */
const ownWayOn = () => !!S.ownWay && tutorWay(S.mode) && S.talk === S.mode;
/** 튜터 블록을 다 열고(의자는 다 찾고) 빈 칸이 없다: 모아서 실행할 때. */
const blocksReady = () => S.session.blocks.length > 0 && (S.mode === "chair" ? allFound() : S.session.open_count >= S.session.blocks.length || passedAloneAt() >= 0) && !emptyBlocks().length;

/** 지금 가장 먼저 할 일 하나. 그 단추만 채워서 보여 준다. */
function nextAction() {
  const s = S.session, r = S.result, ai = connected();
  if (S.debug && S.debug.open && !S.debug.passed) return "debug";
  if (r && r.run && !r.own && !r.ok && !r.alert && !r.stale && r.cases.length && ai && tutorWay(S.mode) && !slowOnlyOf(r)) return "find"; // 튜터 방식에서 예시가 틀렸다
  if (r && !r.alert && !r.stale && !r.run && !r.own && r.cases.length) { // 제출 결과 바로 아래의 다음 할 일
    if (r.ok) return "next";
    if (ai && !slowOnlyOf(r)) return "find";
    if (S.solo && S.solo.total && !(S.mode === "solo" && S.soloOpen === "hint")) return "hint"; // 힌트를 이미 열었으면 다음은 코드를 고쳐 실행
    if (ai) return "feedback";
  }
  if (!r && S.problem.passed > 0) return "review"; // 통과한 문제를 다시 열었다: 쓰는 걸음이 아니라 돌아보는 걸음이다
  if (tutorWay(S.mode) || S.mode === "explain") {
    if (S.mode === "explain" ? !s.explain : !s[S.mode].length) return "start";
    if (ownWayOn()) return "compose"; // 끝까지 내 방식으로 쓰기: 블록마다 확인하지 않고 모아서 실행으로 확인한다
    if (tutorWay(S.mode) && (s[S.mode].filter((m) => m.role === "service").pop() || {}).move === "write") return "check"; // 튜터의 마지막 말이 코드를 적으라는 것(두 방식): 다음은 다시 보내기가 아니라 그 블록의 코드 확인
    if (tutorWay(S.mode) && !blocksReady()) return "talk";
    if (tutorWay(S.mode) && (S.codeTab === "blocks" || codeEmpty())) return "compose";
  }
  if (r && r.run && r.ok && !r.stale) return "submit";
  return S.problem.cases && S.problem.cases.example ? "run" : "submit";
}

/** 의자에서 블록을 모두 찾았다: 이름이 다 보이고, 튜터가 지금 계획에서 마지막 블록까지 찾은 뒤의 말(정리 질문·마침)을 했다.
    마지막 블록 이름은 코드로 적으라는 말에도 드러난다. 그때는 아직 그 블록의 확인이 남았다. */
const allFound = () => {
  const s = S.session;
  if (S.mode !== "chair" || !s.blocks.length || !s.blocks.every((b) => b.name)) return false;
  const said = s.chair.filter((m) => m.role === "service").map((m) => m.move);
  return said.slice(said.lastIndexOf("replan") + 1).some((m) => ["recap", "run", "close"].includes(m));
};

/** 블록 자리: 잠김(아직 안 열림), 지나옴(지금 블록보다 앞), 지금. 의자의 지금 블록도 이름이 드러나기 전부터 코드 칸과 확인이 있다. */
function blockState(b, i) {
  const current = S.session.open_count - 1;
  return i > current ? "locked" : i < current ? "found" : "current";
}

/** 의자에서 아직 찾지 못한 지금 블록인가(이름이 가려져 있다. 채우면 찾을 답인 이름과 코드가 드러난다). */
const unfoundBlock = (id) => S.talk === "chair" && S.session.blocks.some((b, i) => b.id === id && !b.name && blockState(b, i) === "current");

/** 블록 칸에 사람이(또는 도구가) 넣은 값을 상태로 옮긴다. 그리기 전에 부르면 적던 글이 남는다. */
function harvest() {
  document.querySelectorAll("#blocks textarea[data-block]").forEach((ta) => {
    if (ta.value === ta._seen) return;
    ta._seen = ta.value;
    S.blockCode[ta.dataset.block] = { code: ta.value, by: "me" };
    saveBlocksSoon();
  });
}

/** 칸 글이 마지막으로 확인받은 글과 같은가. */
const sameCode = (b, saved) => typeof b.checked === "string" && (saved.code || "").trim() === b.checked.trim();
/** 블록 상태: 글과 모양으로 보인다(원의 색만으로 가르지 않는다). 칸이 비면 그리지 않는다.
    pass: 확인받아 통과, wait: 확인 전(확인받지 않았거나 글을 고쳤다), skip: 확인하지 않고 넘어감, stale: 앞 블록이 바뀌어 통과를 물렸다, fail: 마지막 확인이 통과하지 못했다. */
function blockStatus(b, saved) {
  if (!sameCode(b, saved)) return "wait";
  const line = saved.line || {};
  if (b.verdict === "Y") return "pass";
  if (line.skipped) return "skip"; // '이대로 넘어가기'로 둔 블록: 그냥 확인 전과 구별한다
  if ((b.verdict === "N" && !line.unsure) || line.ok === false) return "fail"; // '?'인데 내가 방금 다시 확인해 실패했다. 실행이 뒷받침하지 못한 실패(unsure)는 '확인 전'이다
  return line.withdrawn && !(S.problem && S.problem.passed > 0) ? "stale" : "wait"; // 통과한 문제에는 ‘앞 블록이 바뀌었어요’를 남기지 않는다
}
const STATUS = {
  get pass() { return `${ico("i-check")}${S.problem && S.problem.cases && S.problem.cases.accuracy === 0 ? "예시 통과" : "통과"}`; }, // 숨은 테스트가 없으면 공개 예시로만 돌려 본 통과다
  wait: `${ico("i-info")}확인 전`, skip: `${ico("i-info")}넘어감 · 확인 전`, stale: `${ico("i-info")}확인 전 · 앞 블록이 바뀌었어요`, fail: `${ico("i-x")}이어지지 않아요`,
};

function renderBlocks() {
  harvest();
  const s = S.session, list = $("blocks");
  if (!s.blocks.length) {
    setHtml(list, '<li class="empty"><strong>아직 블록이 없어요</strong><span>튜터와 시작하면 풀이 순서대로 블록이 하나씩 놓여요.</span></li>');
  } else if (!s[S.talk].length) { // 튜터의 첫 말 전에는 블록 칸을 열어 두지 않는다
    setHtml(list, '<li class="empty"><span>튜터를 시작하면 블록이 하나씩 열려요</span></li>');
  } else {
    const html = s.blocks.map((b, i) => {
      const state = blockState(b, i), n = i + 1;
      if (state === "locked") {
        return `<li class="block is-locked"><span class="no" aria-hidden="true">${n}</span><div class="block-head"><span class="sr-only">블록 ${n}, 아직 열리지 않음.</span>${kindChip(b.kind) || '<span class="kind" aria-hidden="true">아직 열리지 않았어요</span>'}<span class="lock">${ico("i-lock")}</span></div></li>`;
      }
      const saved = S.blockCode[b.id] || { code: "", by: "" };
      const current = state === "current";
      const empty = !saved.code.trim(), unfound = unfoundBlock(b.id);
      const check = showCheck(b, state, current), st = empty ? "" : blockStatus(b, saved), line = saved.line || {};
      const result = !passedNow() && st && st !== "pass" && sameCode(b, saved) && line.text ? `<p class="block-result is-${line.ok === false ? "fail" : "wait"}">${inline(line.text)}${line.skipped ? "" : ' <span class="muted">자세한 말은 오른쪽 튜터의 말에 있어요.</span>'}</p>` : "";
      const skip = current && (st === "fail" || st === "wait") && sameCode(b, saved) && !!line.text; // 마지막 확인이 통과가 아니면 갇히지 않게 넘어갈 길을 준다
      return `<li class="block is-${state}${st ? ` st-${st}` : ""}"${current ? ' aria-current="step"' : ""}>
        <span class="no" aria-hidden="true">${n}</span>
        <div class="block-head"><span class="sr-only">블록 ${n}.</span>${kindChip(b.kind)}<span class="block-name">${esc(b.name || "지금 찾는 블록")}</span>
          ${st ? `<span class="st">${saved.by === "tutor" ? '<span class="by">튜터가 채움</span>' : ""}<span class="st-chip">${STATUS[st]}</span></span>` : ""}</div>
        ${current && KIND[b.kind] ? `<p class="kind-desc">${esc(KIND[b.kind][1])}</p>` : ""}
        <div class="code-stack codey-box"><pre class="hl" aria-hidden="true"></pre><textarea class="codey" data-block="${esc(b.id)}" aria-label="블록 ${n} 코드" spellcheck="false" autocapitalize="off" wrap="off" placeholder="${unfound ? "찾은 생각을 이 블록의 코드로 적어 보세요. 이름은 찾으면 보여요" : "이 블록의 코드 (들여쓰기는 쓴 그대로 모여요)"}">${esc(saved.code)}</textarea></div>
        ${result}
        <div class="block-actions">
          ${check ? `<button type="button" class="btn small" data-check="${esc(b.id)}" data-model${current ? "" : ` aria-label="블록 ${n} 코드 확인"`}>블록 코드 확인</button>` : ""}
          ${skip ? `<button type="button" class="btn quiet small" data-skip="${esc(b.id)}"${S.skipping ? ' aria-disabled="true"' : ""}>이대로 넘어가기</button>` : ""}
          ${skip && !S.ownWay ? (S.ownAsk === b.id ? `<span class="confirm"><span>아직 찾지 않은 뒤 블록이 모두 열려요. 마지막 블록을 뺀 블록은 이름도 보여요.</span><button type="button" class="btn danger small" data-own-yes="${esc(b.id)}"${S.skipping ? ' aria-disabled="true"' : ""}>그래도 열기</button><button type="button" class="btn quiet small" data-own-no="${esc(b.id)}">더 생각해 보기</button></span>`
            : `<button type="button" class="btn quiet small" data-own="${esc(b.id)}"${S.skipping ? ' aria-disabled="true"' : ""} title="이 블록은 넘어가고 남은 블록을 모두 열어요. 블록마다 확인하지 않고, 다 쓴 뒤 ‘모아서 실행’으로 확인해요">끝까지 내 방식으로 쓰기</button>`) : ""}
          ${S.fillAsk === b.id ? (unfound ? `<span class="confirm"><span>아직 찾지 못한 블록이에요. 채우면 ${i < s.blocks.length - 1 ? "이 블록의 이름과 " : ""}튜터의 코드가 보여요.</span><button type="button" class="btn danger small" data-fill-yes="${esc(b.id)}" data-model>그래도 채우기</button><button type="button" class="btn quiet small" data-fill-no="${esc(b.id)}">더 생각해 보기</button></span>`
      : `<span class="confirm"><span>적은 코드를 튜터의 코드로 바꿀까요?</span><button type="button" class="btn danger small" data-fill-yes="${esc(b.id)}" data-model>바꾸기</button><button type="button" class="btn quiet small" data-fill-no="${esc(b.id)}">그대로 두기</button></span>`)
    : `<button type="button" class="btn quiet small" data-fill="${esc(b.id)}" data-model${current ? "" : ` aria-label="블록 ${n} 채우기"`}>이 블록 채우기</button>`}
        </div>
      </li>`;
    }).join("");
    // 같은 HTML이면 다시 그리지 않는다(쓰던 칸의 커서가 그대로). 다시 그리면 초점이 있던 블록 칸과 선택 범위를 되살린다
    const a = document.activeElement, was = a && a.dataset && a.dataset.block && list.contains(a) ? { id: a.dataset.block, from: a.selectionStart, to: a.selectionEnd, dir: a.selectionDirection, top: a.scrollTop, left: a.scrollLeft } : null;
    if (setHtml(list, html)) {
      list.querySelectorAll("textarea").forEach((ta) => { ta._seen = ta.value; paintCode(ta); }); // 새로 그린 칸은 바로 칠한다(한 프레임 동안 글이 비어 보이지 않게)
      const ta = was && list.querySelector(`textarea[data-block="${CSS.escape(was.id)}"]`);
      if (ta) { ta.focus({ preventScroll: true }); ta.setSelectionRange(was.from, was.to, was.dir); ta.scrollTop = was.top; ta.scrollLeft = was.left; }
    }
    const at = `${S.pid}:${S.talk}`, opened = list._opened || {}; // 새 블록이 열리면 그 블록이 보이게 목록을 옮긴다(처음 그릴 때는 옮기지 않는다)
    if (opened.at === at && s.open_count > opened.n) { const now = list.querySelector('[aria-current="step"]') || list.querySelectorAll(".block:not(.is-locked)")[s.open_count - 1]; if (now) now.scrollIntoView({ block: "nearest" }); }
    list._opened = { at, n: s.open_count };
  }
  const own = ownWayOn() && !passedNow() ? `<div class="note" role="status">내 방식으로 끝까지 쓰는 중이에요. 블록마다 확인하지 않고, 다 쓴 뒤 ‘모아서 실행’으로 확인해요. <button type="button" class="btn quiet small" data-own-off>튜터 차례로 돌아가기</button></div>` : "";
  $("blocks-note").innerHTML = (S.busy && S.busy.where === "blocks" ? `<div class="note">${waitLine("blocks")}</div>` : "") + own + noteHtml(S.note.blocks);
}

/** '블록 코드 확인' 단추를 보이는가: 지금 블록(두 방식), 의자에서 지나온 블록, 가이드의 앞 블록 가운데 칸 글이 저장된 글과 다르거나 '확인 전'(stale)인 것.
    고쳐도 곧바로 단추가 보이지 않았고, 실패한 다시 확인 뒤에는 단추가 사라졌다. */
function showCheck(b, state, current) {
  if (ownWayOn()) return false; // 끝까지 내 방식으로 쓰는 동안은 블록마다 확인하지 않는다
  const s = S.session, saved = S.blockCode[b.id] || { code: "" };
  // 대화로 찾은 앞 블록(확인 기록이 없다)도 코드를 적으면 단추가 보인다
  const edited = state === "found" && S.mode === "guide" && !!saved.code.trim() && (!sameCode(b, saved) || b.verdict !== "Y");
  return (current && tutorWay(S.mode) && s[S.talk].length > 0) || edited || (state === "found" && S.mode === "chair" && S.talk === "chair" && s.chair.length > 0);
}
/** 입력 때 그 블록의 단추만 다시 그린다(칸을 다시 그리지 않아 커서가 그대로다). */
function syncCheck(ta) {
  const i = S.session.blocks.findIndex((b) => b.id === ta.dataset.block);
  if (i < 0) return;
  const b = S.session.blocks[i], state = blockState(b, i), box = ta.closest("li").querySelector(".block-actions");
  const btn = box.querySelector("[data-check]"), want = showCheck(b, state, state === "current");
  if (want && !btn) box.insertAdjacentHTML("afterbegin", `<button type="button" class="btn small" data-check="${esc(b.id)}" data-model aria-label="블록 ${i + 1} 코드 확인">블록 코드 확인</button>`);
  if (!want && btn) btn.remove();
  // 상태 칩과 결과 줄도 지금 글에 맞춘다(고친 글은 '확인 전', 지난 결과 줄은 걷는다)
  const li = ta.closest("li"), now = { ...(S.blockCode[b.id] || {}), code: ta.value }, st = ta.value.trim() ? blockStatus(b, now) : "", chip = li.querySelector(".st-chip");
  if (chip && st) chip.innerHTML = STATUS[st];
  li.classList.remove("st-pass", "st-wait", "st-skip", "st-stale", "st-fail");
  if (st) li.classList.add(`st-${st}`);
  if (!sameCode(b, now)) { const res = li.querySelector(".block-result"); if (res) res.remove(); }
}

/** 블록 칸의 코드를 실행되는 한 파일의 조각으로 모은다 [[블록 순번(0부터), 글], …]. 모으기는 서버 한 곳(/api/compose)에서 한다:
    블록 코드 확인이 잇는 것과 같은 함수로 만들어 '확인이 돌린 프로그램'과 '모은 코드'가 같은 글이 된다.
    요청이 실패하면 알림을 남기고 null(모으지 않는다). */
async function composedParts() {
  harvest();
  const r = await api("/api/compose", { id: S.pid, mode: S.talk, blocks: S.blockCode });
  if (!r.ok) { S.codeNote = errorNote(r.error).text; render(); return null; }
  return r.data.parts;
}

/** 문자열·문자·주석 밖의 중괄호를 차례로: 여는 것 1, 닫는 것 -1. 문자 리터럴('{', '\'')만 건너뛰고 Rust 수명('a)은 글자로 본다. */
function braceMarks(text) {
  const out = [];
  for (let i = 0; i < text.length; i += 1) {
    const c = text[i], two = text.slice(i, i + 2);
    if (two === "//") { i = text.indexOf("\n", i); if (i < 0) break; }
    else if (two === "/*") { i = text.indexOf("*/", i + 2); if (i < 0) break; i += 1; }
    else if (c === '"' || c === "`") { for (i += 1; i < text.length && text[i] !== c; i += 1) if (text[i] === "\\" && c === '"') i += 1; }
    else if (c === "'") { const m = /^'(?:\\.[^'\n]{0,5}|[^\\'\n])'/.exec(text.slice(i, i + 10)); if (m) i += m[0].length - 1; }
    else if (c === "{" || c === "}") out.push(c === "{" ? 1 : -1);
  }
  return out;
}
const BRACE_LANGS = new Set(["java", "cpp", "rust", "javascript"]);
/** 모은 코드의 중괄호 수가 맞지 않으면 살펴볼 블록 번호(1부터): 처음으로 닫는 괄호가 더 많아지는 블록, 없으면 마지막으로 열린 채 남은 블록. 맞으면(또는 Python이면) 0. */
function braceGap(composedList) {
  if (!BRACE_LANGS.has(S.problem.language)) return 0;
  const parts = composedList.map(([i, text]) => [i, braceMarks(text)]);
  if (!parts.reduce((n, [, marks]) => n + marks.reduce((a, b) => a + b, 0), 0)) return 0;
  const open = [];
  for (const [i, marks] of parts) for (const m of marks) {
    if (m > 0) open.push(i);
    else if (!open.length) return i + 1;
    else open.pop();
  }
  return open.length ? open[open.length - 1] + 1 : 0;
}
/** 블록을 모은 뒤: 중괄호 짝이 맞지 않으면 알린다(모은 코드는 그대로 둔다). */
function warnBraces(parts) {
  const n = braceGap(parts || []), box = $("code-error");
  if (n) box.textContent = `모은 코드의 중괄호 짝이 맞지 않아요. 블록 ${n}의 코드에서 여는 괄호와 닫는 괄호를 확인해 주세요.`;
  if (n || box.textContent.startsWith("모은 코드의 중괄호")) box.hidden = !n; // 다시 모아 맞으면 지난 알림을 걷는다
}

/** 튜터가 '지금까지 쓴 코드만으로 이미 통과해요'(엔진 ALONE_OK)라 말한 마지막 확인의 블록 순번(0부터). 그 뒤 블록은 건너뛰어도 된다고 했다. 없으면 -1. */
function passedAloneAt() {
  let at = -1;
  for (const chat of [S.session.guide, S.session.chair]) chat.forEach((m, n) => {
    if (m.role === "service" && m.text.startsWith("지금까지 쓴 코드만으로 이미 통과해요") && n > 0 && chat[n - 1].role === "user") at = Math.max(at, chat[n - 1].block_index);
  });
  return at;
}

/** 열린 블록 가운데 코드 칸이 빈 것의 순번(0부터). 잠긴 블록과 튜터가 건너뛰어도 된다고 한 블록(passedAloneAt 뒤)은 보지 않는다. */
function emptyBlocks() {
  harvest();
  if (!S.session) return [];
  const alone = passedAloneAt();
  return S.session.blocks.map((b, i) => [b, i, blockState(b, i)])
    .filter(([b, i, state]) => state !== "locked" && !(alone >= 0 && i > alone) && !((S.blockCode[b.id] || {}).code || "").trim()).map(([, i]) => i);
}
const gapText = (gaps) => `블록 ${gaps.map((i) => i + 1).join(", ")}의 코드 칸이 비어 있어요. 직접 적거나 ‘이 블록 채우기’를 눌러 주세요.`;

/** 빈 블록이 있으면 모으지 않고 블록 탭에서 알린다(첫 빈 칸으로 스크롤하고 초점). 알렸으면 true. */
function warnGaps() {
  const gaps = emptyBlocks();
  if (!gaps.length) return false;
  S.codeTab = "blocks";
  S.note.blocks = { type: "warn", text: gapText(gaps), gap: true };
  render();
  const ta = document.querySelector(`#blocks textarea[data-block="${CSS.escape(S.session.blocks[gaps[0]].id)}"]`);
  if (ta) { ta.scrollIntoView({ block: "center" }); ta.focus(); }
  return true;
}

/** 튜터 말의 블록 번호 표를 눌렀다: 블록 탭으로 옮겨 그 블록 칸을 보이고 코드 칸에 초점을 둔다(잠긴 블록은 칸이 없어 자리만 보인다). */
function gotoBlock(i) {
  S.codeTab = "blocks";
  render();
  const li = $("blocks").children[i], ta = li && li.querySelector("textarea");
  if (li) li.scrollIntoView({ block: "nearest" });
  if (ta) ta.focus({ preventScroll: true });
}

/** 코드 전체 칸이 비어 있으면(시작 코드뿐이어도) 지금까지의 블록을 한 파일로 보여 준다. 열린 블록에 빈 칸이 있으면 모으지 않고 블록 탭에서 알린다(알렸으면 true).
    how: "tab"(사용자가 탭을 눌렀다. 알린 뒤 한 번 더 누르면 모으지 않고 옮긴다), "quiet"(해설·혼자 풀기로 갈 때. 알리지 않고, 빈 칸이 있으면 모으지 않는다) */
function setCodeTab(tab, how) {
  const gather = tab === "direct" && S.session && codeEmpty() && S.session.blocks.length > 0;
  const gaps = gather ? emptyBlocks().length > 0 : false;
  if (gaps && how !== "quiet" && !(how === "tab" && S.note.blocks && S.note.blocks.gap)) return warnGaps();
  S.codeTab = tab;
  S.gathering = gather && !gaps ? gatherBlocks() : null; // 서버가 모은다(비동기): 제출·예시 실행은 이것을 기다린다
  if (tab === "direct" && S.note.blocks && S.note.blocks.gap) S.note.blocks = null;
  return false;
}

/** 코드 전체 칸이 비었을 때 블록을 모아 넣는다(서버가 모은다). */
async function gatherBlocks() {
  const pid = S.pid, parts = await composedParts();
  if (!parts || !parts.length || S.pid !== pid || !codeEmpty()) return;
  $("code").value = parts.map(([, text]) => text).join("\n\n") + "\n"; codeChanged(); S.codeNote = "블록 칸의 코드를 모아 왔어요"; say(S.codeNote); warnBraces(parts); render();
}

/** 모아서 실행: 블록을 '코드 전체'로 모아 예시를 실행한다. 코드 전체에 적은 것이 있으면 바꿀지 먼저 묻는다. */
async function composeRun() {
  if (warnGaps()) return;
  if (!codeEmpty()) { S.pullThenRun = true; return askCode("pull"); }
  await pullBlocks();
  S.codeTab = "direct";
  await judgeCode(true);
}

async function pullBlocks() {
  S.codeAsk = null;
  const parts = await composedParts();
  if (!parts) return;
  $("code").value = parts.map(([, text]) => text).join("\n\n") + "\n";
  codeChanged();
  S.codeNote = "블록 칸의 코드를 모아 왔어요";
  say(S.codeNote);
  warnBraces(parts);
  render();
  $("pull-blocks").focus();
}

function renderCodePane() {
  const tutor = tutorWay(S.mode) && connected();
  $("code-tabs").hidden = !tutor; // 블록으로 쓰기는 튜터 방식에서만
  if (!tutor && S.codeTab !== "direct") setCodeTab("direct", "quiet");
  for (const tab of document.querySelectorAll("#code-tabs [role=tab]")) selectTab(tab, tab.dataset.tab === S.codeTab);
  $("tab-direct").textContent = tutor && !codeEmpty() ? "코드 전체 · 적어 둔 코드 있음" : "코드 전체"; // 코드가 사라진 것처럼 보이지 않게
  $("kept-note").hidden = !(tutor && S.keptNote && S.codeTab === "blocks");
  const direct = S.codeTab === "direct";
  $("panel-direct").hidden = !direct;
  $("panel-blocks").hidden = direct;
  $("compose-run").hidden = !tutor || !S.session.blocks.length || !S.session[S.talk].length; // 시작 전에는 블록 칸이 없다
  $("pull-blocks").hidden = !direct || !S.session.blocks.length || !tutor;
  $("code-note").textContent = direct ? S.codeNote : "제출하면 ‘코드 전체’ 칸의 코드를 채점해요";
  $("run").hidden = !(S.problem.cases && S.problem.cases.example);
  const away = S.running && S.running.pid !== S.pid; // 다른 문제에서 실행·채점하는 중이면 실행·제출이 잠긴다
  const why = noTool() ? `이 기기에 ${LANG[S.problem.language] || S.problem.language} 도구가 없어 실행과 제출을 할 수 없어요.` : "";
  $("tool-note").textContent = why || (away ? "다른 문제에서 실행·채점하는 중이에요. 끝나면 이 문제도 실행하고 제출할 수 있어요." : "");
  $("run").title = $("submit").title = $("run-own-go").title = why;
  const ex = S.problem.examples[0];
  $("run-input").placeholder = ex ? `예: ${ex.input}` : ""; // 회색 글은 값이 아니라 본보기다(그대로 실행되지 않는다)
  $("run-fill").hidden = !ex;
  $("code").placeholder = program() ? "여기에 전체 코드를 써요. 표준 입력을 읽고 답을 출력해요." : "여기에 전체 코드를 써요. 풀이는 solution 함수에 담아요.";
  $("tool-note").hidden = !why && !away;
  $("starter-note").hidden = S.problem.sample || program() || !!S.problem.starter || !direct; // 등록한 함수 문제인데 케이스에서 형을 정하지 못했다
  const line = S.debug && !S.debug.passed ? S.debug.line : null;
  $("line-note").hidden = !line;
  if (line) $("line-note").innerHTML = `<span>튜터가 짚은 줄: ${line}번째 줄</span><button type="button" class="btn small" id="goto-line">짚은 줄로 가기</button>`;
}

/** 편집기에 표시할 줄: 틀린 곳 같이 찾기에서 튜터가 짚은 줄, 없으면 마지막 결과의 오류 줄(컴파일 오류 줄, 처음 오류가 난 케이스의 줄). 코드를 고치면 사라진다. */
function hitLine() {
  if (S.debug && !S.debug.passed && S.debug.line) return S.debug.line;
  const r = S.result;
  return r && !r.alert && !r.stale ? r.compile_line || r.line || ((r.cases || []).find((c) => c.line) || {}).line || null : null;
}

/* 줄 번호와 짚은 줄 표시. 글상자는 줄바꿈을 하지 않으므로(wrap=off) 줄 번호가 어긋나지 않는다. */
let gutterKey = "", shownHit = null;
function syncGutter() {
  const ta = $("code"), mark = $("line-mark");
  const hit = hitLine();
  const count = ta.value.split("\n").length;
  if (gutterKey !== `${count}:${hit}`) {
    gutterKey = `${count}:${hit}`;
    $("gutter").innerHTML = Array.from({ length: count }, (_, i) => `<span${i + 1 === hit ? ' class="hit"' : ""}>${i + 1}</span>`).join("");
  }
  const height = parseFloat(getComputedStyle(ta).lineHeight) || 22, box = $("code-scroll");
  if (hit !== shownHit && box.clientHeight) { // 새로 짚은 줄이 편집기 밖이면 그 줄이 보이게 스크롤한다(한 번만. 그 뒤의 스크롤은 사용자 것)
    shownHit = hit;
    const top = 10 + (hit - 1) * height;
    if (hit && (top < box.scrollTop || top + height > box.scrollTop + box.clientHeight)) box.scrollTop = Math.max(0, top - box.clientHeight / 3);
  }
  mark.hidden = !hit || hit > count;
  mark.style.top = `${10 + (hit - 1) * height}px`; // 줄 번호·짚은 줄·글이 한 스크롤 칸 안에 있어 스크롤 값을 빼지 않는다
}

/* 문법 색: 글상자 바로 앞의 pre에 같은 글을 칠해 겹친다(highlight.js). 입력은 글상자가 그대로 받는다.
   pre에는 줄마다 div 하나를 두고, 한 프레임에 한 번 바뀐 줄만 바꿔 넣는다(전체를 다시 넣으면 긴 코드에서 배치가 입력을 늦춘다).
   너무 긴 코드는 색 없이 글만 둔다(pre는 크기만 맡는다). */
const PAINT_MAX_LINES = 500, PAINT_MAX_CHARS = 30000, painting = new Set();
function paintCode(ta) {
  const pre = ta.previousElementSibling, lang = (S.problem && S.problem.language) || "", code = ta.value;
  const plain = code.length > PAINT_MAX_CHARS || code.split("\n").length > PAINT_MAX_LINES, key = (plain ? "" : lang) + "\0" + code;
  if (!pre || pre._key === key) return;
  pre._key = key;
  ta.parentElement.classList.toggle("plain", plain);
  // ponytail: 글 전체를 매번 다시 나눈다(맥 웹뷰 500줄에서 2~5ms). 한도를 올리려면 바뀐 줄 근처만 다시 나누기로
  const rows = window.AlgoBlockHighlight.lines(code, plain ? "" : lang), old = pre._rows || [];
  const [head, tail] = window.AlgoBlockHighlight.same(old, rows); // 앞뒤에서 같은 줄을 건너뛰고 가운데만 바꾼다
  for (let i = old.length - tail - 1; i >= head; i--) pre.children[i].remove();
  const html = rows.slice(head, rows.length - tail).map((row) => `<div>${row}\n</div>`).join(""); // 줄 끝의 \n: 글이 글상자와 같아 커서 자리 계산이 맞는다
  const next = pre.children[head];
  if (html && next) next.insertAdjacentHTML("beforebegin", html);
  else if (html) pre.insertAdjacentHTML("beforeend", html);
  pre._rows = rows;
  ta.scrollTop = ta.scrollLeft = 0; // 글상자가 제 안에서 밀렸으면(긴 글을 붙여 넣은 때) 되돌린다. 스크롤은 바깥 칸의 몫이다
}
function paintSoon(ta) {
  if (!painting.size) requestAnimationFrame(() => { painting.forEach(paintCode); painting.clear(); followCaret(); });
  painting.add(ta);
}
/** 커서가 보이게 바깥 스크롤 칸을 민다. 글상자는 제 안에서 스크롤하지 않으므로 웹뷰가 커서를 따라 바깥 칸을 밀어 주지 않을 때를 위해 스크립트가 맡는다.
    세로는 줄 수로, 가로는 색 글(pre)에서 커서 앞 글자의 자리로 잰다(한글처럼 폭이 다른 글자도 맞다). */
function followCaret() {
  const ta = document.activeElement;
  if (!ta || !ta.matches(".code-stack > textarea")) return;
  const box = ta.closest(".code-scroll, .codey-box"), pre = ta.previousElementSibling, style = getComputedStyle(ta);
  const at = ta.selectionDirection === "backward" ? ta.selectionStart : ta.selectionEnd, before = ta.value.slice(0, at);
  const line = before.split("\n").length - 1, col = at - before.lastIndexOf("\n") - 1, height = parseFloat(style.lineHeight) || 22;
  const edge = box.getBoundingClientRect(), stack = ta.getBoundingClientRect();
  const top = stack.top - edge.top + box.scrollTop + parseFloat(style.paddingTop) + line * height;
  let x = stack.left - edge.left + box.scrollLeft + parseFloat(style.paddingLeft);
  if (col) { // 커서 앞 글자의 오른쪽 끝
    const walk = document.createTreeWalker(pre, NodeFilter.SHOW_TEXT);
    let node, left = at;
    while ((node = walk.nextNode()) && left > node.length) left -= node.length;
    if (node && left) { const range = document.createRange(); range.setStart(node, left - 1); range.setEnd(node, left); x = range.getBoundingClientRect().right - edge.left + box.scrollLeft; }
  }
  const gutter = box.querySelector(".gutter"), from = gutter ? gutter.offsetWidth : 0, pad = 8;
  if (top < box.scrollTop) box.scrollTop = top - pad;
  else if (top + height > box.scrollTop + box.clientHeight) box.scrollTop = top + height - box.clientHeight + pad;
  if (x < box.scrollLeft + from + pad) box.scrollLeft = Math.max(0, x - from - 4 * pad);
  else if (x > box.scrollLeft + box.clientWidth - pad) box.scrollLeft = x - box.clientWidth + 4 * pad;
}
let following = false;
document.addEventListener("selectionchange", () => { // 화살표·Home·End·누르기로 커서만 옮겼을 때
  if (following) return;
  following = true;
  requestAnimationFrame(() => { following = false; followCaret(); });
});

function gotoLine() {
  const ta = $("code"), lines = ta.value.split("\n"), n = Math.min(S.debug.line, lines.length);
  const start = lines.slice(0, n - 1).reduce((sum, row) => sum + row.length + 1, 0);
  ta.focus();
  ta.setSelectionRange(start, start + lines[n - 1].length);
  $("code-scroll").scrollTop = Math.max(0, (n - 4) * (parseFloat(getComputedStyle(ta).lineHeight) || 22));
  syncGutter();
}

function codeChanged() {
  syncGutter();
  paintSoon($("code"));
  S.codeNote = "";
  if (S.result && !S.result.alert && !S.result.stale) { S.result.stale = true; render(); }
  saveCodeSoon();
}

/* 저장: 적다가 잠깐 멈추면 저장한다(코드 전체 → 엔진 문항, 블록 칸 → 화면 서버 파일). */
let codeTimer = null, blocksTimer = null;
function saveCodeSoon() { clearTimeout(codeTimer); codeTimer = setTimeout(saveCode, 1200); }
function saveBlocksSoon() { clearTimeout(blocksTimer); blocksTimer = setTimeout(saveBlocks, 1200); }
async function saveCode() {
  clearTimeout(codeTimer); codeTimer = null;
  if (!S.pid || !S.problem) return;
  $("code")._seen = $("code").value;
  const r = await api("/api/code", { id: S.pid, code: $("code").value, language: S.problem.language }); // 어느 언어의 코드인지(언어를 바꾸는 사이의 옛 코드는 서버가 받지 않는다)
  if (r.ok && !r.data.stale && S.codeTab === "direct" && !S.codeNote) $("code-note").textContent = "저장했어요";
}
function saveBlocks() {
  clearTimeout(blocksTimer); blocksTimer = null;
  if (S.pid && S.problem) api("/api/blocks", { id: S.pid, blocks: S.blockCode, language: S.problem.language });
}
function flushSaves() {
  if (!S.problem) return;
  harvest();
  if (codeTimer || $("code").value !== $("code")._seen) saveCode();
  if (blocksTimer) saveBlocks();
}

/* ── 체크포인트·되돌리기·초기화: 코드 칸만 다룬다(대화와 블록 진행은 그대로. 그것은 '이 문제 처음부터') ── */
function codeError(error) {
  $("code-error").textContent = errorNote(error).text;
  $("code-error").hidden = false;
}

async function saveCheckpoint() {
  harvest();
  const pid = S.pid;
  const r = await work("체크포인트를 남기는 중…", "code", () => api("/api/checkpoint", { id: pid, code: $("code").value, blocks: S.blockCode }));
  if (!r || S.pid !== pid) return;
  if (!r.ok) return codeError(r.error);
  S.problem.checkpoint_at = r.data.at;
  render();
  say("체크포인트를 남겼어요.");
}

function askCode(kind) {
  S.codeAsk = kind;
  S.pullNudge = false;
  render();
  $("code-no").focus();
}

async function restoreCheckpoint() {
  const pid = S.pid;
  S.codeAsk = null;
  clearTimeout(codeTimer); clearTimeout(blocksTimer); codeTimer = blocksTimer = null;
  const talk = S.talk, r = await work("체크포인트로 되돌리는 중…", "code", () => api("/api/checkpoint/restore", { id: pid, mode: talk }));
  if (!r || S.pid !== pid) return;
  if (!r.ok) return codeError(r.error);
  $("code").value = $("code")._seen = r.data.problem.code || r.data.problem.starter || "";
  S.blockCode = r.data.blocks || {};
  if (S.result && !S.result.alert) S.result.stale = true;
  applyState(r.data, talk); // 요청에 실은 방식(기다리는 사이 탭을 바꿨어도 그 방식의 사실로 둔다)
  say("체크포인트로 되돌렸어요.");
  $("cp-restore").focus();
}

/** 초기화: 지금 보는 칸만 비운다. 코드 전체는 시작 코드로, 블록 탭은 블록 칸을 비운다. 자동 저장으로 저장된다. */
function clearCode() {
  S.codeAsk = null;
  if (S.codeTab === "direct") {
    $("code").value = S.problem.starter || "";
    codeChanged();
  } else {
    harvest();
    S.blockCode = {};
    saveBlocksSoon();
  }
  render();
  say(S.codeTab === "direct" && S.problem.starter ? "코드 칸을 시작 코드로 되돌렸어요." : "코드 칸을 비웠어요.");
  $("code-clear").focus();
}

/* ── 채점 결과 ── */
/** 복사 단추. what: 무엇을 복사하는지(단추 이름) */
const copyBtn = (what) => `<button type="button" class="btn quiet small copy" data-copy aria-label="${esc(what)} 복사">복사</button>`;
/** 복사 단추를 단 코드 상자. 코드 칸과 같은 문법 색을 칠한다(AlgoBlockHighlight가 &, <, >를 바꾸고, 모르는 언어는 글만 둔다). */
const codeBlock = (text, lang, what) => `<div class="code-wrap"><pre class="code"><code>${window.AlgoBlockHighlight.lines(text, lang).join("\n")}</code></pre>${copyBtn(what)}</div>`;
/** 터미널 출력: 내가 찍은 것(표준 출력) 다음에 표준 오류(색을 달리한다). 둘은 따로 모아 섞인 차례는 알 수 없다. 둘 다 없으면 빈 글 */
const termBox = (out, err) => (out || err ? `<div class="code-wrap"><pre class="code term" tabindex="0" aria-label="터미널 출력"><code>${esc(out || "")}${out && err ? "\n" : ""}${
  err ? `<span class="term-err">${esc(err)}</span>` : ""}</code></pre>${copyBtn("터미널 출력")}</div>` : "");
/** 복사 단추: 같은 상자의 코드 글을 클립보드에 넣는다. 클립보드를 쓰지 못하면 글을 골라 두어 복사 단축키로 가져가게 한다. */
async function copyCode(el) {
  const pre = el.closest(".code-wrap").querySelector("pre"), text = pre.textContent;
  let done = false;
  try {
    await navigator.clipboard.writeText(text);
    done = true;
  } catch (e) {
    const range = document.createRange(), pick = getSelection();
    range.selectNodeContents(pre);
    pick.removeAllRanges();
    pick.addRange(range);
    try { done = document.execCommand("copy"); } catch (x) { done = false; }
  }
  el.textContent = done ? "복사했어요" : "골라 두었어요";
  say(done ? "코드를 복사했어요" : "코드를 골라 두었어요. 복사 단축키로 가져가세요");
  clearTimeout(el._reset);
  el._reset = setTimeout(() => { el.textContent = "복사"; }, 1600);
}

const jsonText = (x) => (Array.isArray(x) ? `[${x.map(jsonText).join(", ")}]` : JSON.stringify(x)); // 배열은 쉼표 뒤에 한 칸
function callText(raw) {
  try { const args = JSON.parse(raw); return Array.isArray(args) ? `solution(${args.map(jsonText).join(", ")})` : raw; } catch (e) { return raw; }
}

const MAX_OWN = 20000; // 직접 입력 글자 수(서버 MAX_INPUT과 같다)
const took = (ms) => (ms >= 1000 ? `${(ms / 1000).toFixed(1)}초` : `${ms}ms`);
// Python에서 아무것도 돌려주지 않으면 None, float('inf')·nan은 inf·-inf·nan(채점기의 JSON은 Infinity·NaN이다. 문자열 안은 그대로)
const shownValue = (v) => (S.problem.language !== "python" ? v : v === "null" ? "None"
  : String(v).replace(/"(?:\\.|[^"\\])*"|-?Infinity|NaN/g, (m) => ({ Infinity: "inf", "-Infinity": "-inf", NaN: "nan" }[m] || m)));
const errText = (c) => `${c.error}${c.line ? ` (${c.line}번째 줄)` : ""}`; // 오류 한 줄 + 채점기가 알려 준 내 코드의 줄
const errHint = (c) => (c.hint ? `<span class="err-hint">${inline(c.hint)}</span>` : ""); // 가져오기 문장(`import heapq`)은 코드로

/** 돌리지 않은 테스트 수를 수치 옆에(계산은 그대로): " · 16개는 돌리지 않음". eff: 효율성 테스트를 센다. */
const unrun = (r, eff) => { const n = r.cases.filter((c) => c.status === "skipped" && (c.kind === "efficiency") === eff).length; return n ? ` · ${n}개는 돌리지 않음` : ""; };

/** 정확성 테스트(공개 예시 + 숨은 테스트)와 효율성 테스트를 나눠 테스트마다 통과 여부와 걸린 시간을 보여 준다.
    숨은 테스트는 통과 여부만 보인다(서버가 입력·기대값을 싣지 않는다). 실행 오류일 때만 예외 이름과 줄 번호, 한 줄 풀이를 칩 아래에 적는다. */
function testsHtml(r) {
  const none = (c, what) => (c.status === "timeout" ? "제한 시간 안에 끝나지 않아 멈췄어요" : c.status === "skipped" ? "돌리지 않았어요" : `(아무것도 ${what} 않았어요)`); // 멈춘 케이스를 return을 빠뜨린 것처럼 말하지 않는다
  const chip = (c, label) => {
    const cls = c.status === "passed" ? "pass" : c.status === "skipped" ? "skip" : "fail";
    const time = c.status === "skipped" ? "" : `<span class="ms">${took(c.ms || 0)}${c.status === "timeout" ? " 넘음" : ""}</span>`; // 시간 초과는 제한을 넘은 것
    return `<span class="test ${cls}">${label}${c.kind === "example" ? " <em>예시</em>" : autoMark(c)} <b>${esc(CASE_STATE[c.status] || c.status)}</b> ${time}</span>`;
  };
  const acc = r.cases.filter((c) => c.kind !== "efficiency"), eff = r.cases.filter((c) => c.kind === "efficiency");
  const rank = (c) => (c.status === "passed" ? 2 : c.status === "skipped" ? 1 : 0);
  const worstFirst = (list) => (r.ok ? list : [...list].sort((a, b) => rank(a[0]) - rank(b[0]))); // 틀린 제출은 실패한 테스트를 맨 위에(번호는 그대로, 같은 무리 안은 번호 순서)
  const pre = (label, text, bad) => `<div><span class="io-label">${label}</span><pre class="code${bad ? " bad" : ""}"><code>${esc(text)}</code></pre></div>`;
  const io = (c, ok) => `<div class="io-case">${pre("입력", c.input || "(입력 없음)")}<div class="io-pair">${pre("기대 출력", c.expected)}${pre("내 출력", c.got || none(c, "출력하지"), !ok)}</div>
    ${c.error ? `<p class="hint bad">${esc(errText(c))}${errHint(c)}</p>` : ""}${c.stderr ? `<div><span class="io-label">터미널 출력(표준 오류)</span>${termBox("", c.stderr)}</div>` : ""}</div>`; // 표준 입출력: 기대 출력과 내 출력을 나란히 두고 줄마다 견준다
  const detail = (c, n) => {
    const ok = c.status === "passed";
    const head = `<summary class="case-head"><span>테스트 ${n} · 예시</span><span class="state">${esc(CASE_STATE[c.status] || c.status)}${c.status === "skipped" ? "" : ` <span class="ms">${took(c.ms || 0)}</span>`}</span></summary>`;
    if (program()) return `<details class="case ${ok ? "pass" : "fail"}"${ok ? "" : " open"}>${head}${io(c, ok)}</details>`;
    return `<details class="case ${ok ? "pass" : "fail"}"${ok ? "" : " open"}>${head}
      <dl><dt>넣은 값</dt><dd>${esc(callText(c.input))}</dd><dt>기대한 결과</dt><dd>${esc(c.expected)}</dd>
        <dt>내 코드의 결과</dt><dd${ok ? "" : ' class="bad"'}>${esc(c.got ? shownValue(c.got) : none(c, "돌려주지"))}</dd>${c.error ? `<dt>오류</dt><dd class="bad">${esc(errText(c))}${errHint(c)}</dd>` : ""}
        ${c.stdout || c.stderr ? `<dt>터미널 출력</dt><dd>${termBox(c.stdout, c.stderr)}</dd>` : ""}</dl></details>`;
  };
  const score = r.score || { accuracy: [acc.filter((c) => c.status === "passed").length, acc.length], efficiency: [0, 0] };
  const hiddenErrors = (list, label) => { // 숨은 테스트의 오류 → 그 오류가 난 테스트 번호들(같은 오류는 한 줄로)
    const errors = new Map();
    list.forEach((c, i) => { if (c.kind !== "example" && c.error) { const key = errText(c); if (!errors.has(key)) errors.set(key, { c, ns: [] }); errors.get(key).ns.push(i + 1); } });
    return [...errors].map(([line, { c, ns }]) => `<p class="hint bad">${label} ${ns.join(", ")} · ${esc(line)}${errHint(c)}</p>`).join("");
  };
  let html = `<h4 class="tests-title">${r.run ? "공개 예시" : "정확성 테스트"} <span>${score.accuracy[0]} / ${score.accuracy[1]}${unrun(r, false)}</span></h4>
    ${worstFirst(acc.map((c, i) => [c, i + 1]).filter(([c]) => c.kind === "example")).map(([c, n]) => detail(c, n)).join("")}
    <div class="tests">${worstFirst(acc.map((c, i) => [c, i + 1]).filter(([c]) => c.kind !== "example")).map(([c, n]) => chip(c, `테스트 ${n}`)).join("")}</div>
    ${hiddenErrors(acc, "테스트")}`;
  if (eff.length) {
    html += `<h4 class="tests-title">효율성 테스트 <span>${score.efficiency[0]} / ${score.efficiency[1]}${unrun(r, true)}</span></h4>
      <p class="hint">아주 큰 입력에서 제한 시간 안에 끝나는지 봐요. 입력은 보여 주지 않아요.</p>
      <div class="tests">${worstFirst(eff.map((c, i) => [c, i + 1])).map(([c, n]) => chip(c, `효율성 ${n}`)).join("")}</div>${hiddenErrors(eff, "효율성")}`;
  }
  return html;
}

/** 채점기가 코드를 돌리지 못한 까닭(함수 없음, 컴파일 오류, 도구 없음 …). */
function judgeFail(r) {
  const p = S.problem;
  let [title, tip] = (program() && JUDGE_PROGRAM[r.status]) || JUDGE_STATE[r.status] || ["채점하지 못했어요", ""];
  if (r.status === "compile_error" && ["python", "javascript"].includes(p.language)) title = "문법 오류가 났어요"; // 컴파일하지 않는 언어
  const tool = r.status === "toolchain_missing" ? `필요한 도구: ${TOOL[p.language] || p.language}. 설치한 뒤 다시 제출하거나, 위에서 다른 언어를 골라 주세요.` : tip;
  const other = ["entry_missing", "undecided"].includes(r.status) && r.looks && r.looks !== p.language ? r.looks : null;
  return `<p class="verdict fail"><span class="badge">${ico("i-x")}</span>${esc(title)}</p>${tool ? `<p class="hint">${esc(tool)}</p>` : ""}
    ${other ? `<p class="hint bad">고른 언어는 ${esc(LANG[p.language] || p.language)}인데 코드는 ${esc(LANG[other])}처럼 보여요. 언어를 바꾸거나 코드를 고쳐 주세요.</p>` : ""}
    ${r.compile ? `<pre class="code"><code>${esc(r.compile)}</code></pre>` : ""}${r.compile_hint ? `<p class="hint">${inline(r.compile_hint)}</p>` : ""}`;
}

/** 직접 넣은 값으로 한 번 실행한 결과: 넣은 값, 돌려준 값, 걸린 시간, 오류 한 줄. 맞았는지는 판정하지 않는다.
    기본 문제는 정답 풀이의 결과를 함께 보이고 돌려준 값과 같은지 알린다(제출이 아니다). */
function ownHtml(r) {
  if (r.status !== "ran" && !CASE_STATE[r.status]) return judgeFail(r); // 돌리지 못했다
  if (program()) { // 표준 입출력: 넣은 글과 출력 전체(오류로 멈췄으면 그때까지 쓴 것)
    const box = (text) => `<pre class="code"><code>${esc(text)}</code></pre>`;
    return `<h4 class="tests-title">직접 넣은 입력으로 실행 <span>${r.status === "ran" ? took(r.ms || 0) : esc(CASE_STATE[r.status])}</span></h4>
      <dl class="own-run"><dt>입력</dt><dd>${box(r.input || "(입력 없음)")}</dd><dt>출력</dt><dd>${box(r.got || (r.status === "timeout" ? "제한 시간 안에 끝나지 않아 멈췄어요" : "(아무것도 출력하지 않았어요)"))}</dd>
        ${r.error ? `<dt>오류</dt><dd class="bad">${esc(errText(r))}${errHint(r)}</dd>` : ""}${r.stderr ? `<dt>터미널 출력</dt><dd>${termBox("", r.stderr)}</dd>` : ""}</dl>`;
  }
  const value = (v) => `<pre class="code"><code>${esc(v ? shownValue(v) : "(아무것도 돌려주지 않았어요)")}</code></pre>`;
  return `<h4 class="tests-title">직접 넣은 값으로 실행 <span>${r.status === "ran" ? took(r.ms || 0) : esc(CASE_STATE[r.status])}</span></h4>
    <dl class="own-run"><dt>넣은 값</dt><dd>${esc(callText(r.input))}</dd>
      ${r.status === "ran" ? `<dt>돌려준 값</dt><dd>${value(r.got)}</dd>` : ""}
      ${r.reference !== undefined ? `<dt>정답 풀이의 결과</dt><dd>${value(r.reference)}${r.same === undefined ? "" : `<span class="same ${r.same ? "pass" : "fail"}">${r.same ? "같아요" : "달라요"}</span>`}</dd>` : ""}
      ${r.error ? `<dt>오류</dt><dd class="bad">${esc(errText(r))}${errHint(r)}</dd>` : ""}
      ${r.stdout || r.stderr ? `<dt>터미널 출력</dt><dd>${termBox(r.stdout, r.stderr)}</dd>` : ""}</dl>
    ${r.reference_note ? `<p class="hint">${esc(r.reference_note)}</p>` : ""}`;
}

/** 틀린 까닭에 맞는 안내 한 줄(위에서부터 처음 맞는 것). */
function failGuide(r, slowOnly) {
  const stuck = (c) => c.status === "timeout" || c.status === "skipped";
  const examplesOk = r.cases.every((c) => c.kind !== "example" || c.status === "passed"), hidden = r.cases.filter((c) => c.kind === "accuracy");
  if (r.cases.length && r.cases.every(stuck)) return "코드가 끝나지 않았어요. 반복이 끝나는 조건을 확인해 보세요.";
  if (r.run) return "";
  if (examplesOk && hidden.some(stuck)) return "숨은 테스트에서 시간 초과가 났어요. 어떤 입력에서 반복이 끝나지 않거나 아주 오래 도는지 확인해 보세요.";
  if (examplesOk && hidden.some((c) => c.status !== "passed")) return "예시는 통과했지만 숨은 테스트에서 틀렸어요. 가장 작은 입력, 같은 값이 여러 개인 입력, 가장 큰 입력을 직접 만들어 확인해 보세요."
    + (program() && madeOnly(r.cases) ? ` 답이 여럿인 문제라면 <a class="link" href="#/edit/${esc(S.pid)}">문제 고치기</a>에서 ‘답이 여럿일 수 있음’을 켜 주세요.` : ""); // 자동 테스트만 틀렸다: 정답 풀이의 답 하나와 달랐을 수 있다
  if (slowOnly) // 답은 맞고 큰 입력에서 시간만 모자랐다. 틀린 곳이 아니라 방법의 문제라 ‘틀린 곳 같이 찾기’는 없다
    return `답은 모두 맞아요. 입력이 아주 클 때 시간이 모자라요. 제한사항의 입력 크기를 보고, 같은 것을 되풀이해 세거나 찾는 곳이 없는지 살펴보세요.${connected() ? " 답이 맞아서 ‘틀린 곳 같이 찾기’는 열지 않아요." : ""}`;
  const crash = effCrash(r); // 작은 입력은 다 맞고 큰 입력에서 틀렸다: 시간 이야기가 아니다
  if (examplesOk && crash) return `작은 입력은 모두 맞았지만 아주 큰 입력에서 실행 중 오류가 났어요: ${esc(errText(crash))}.${crash.hint ? ` ${inline(crash.hint)}` : " 아래 효율성 테스트의 오류를 보세요."}`;
  if (examplesOk && r.cases.some((c) => c.kind === "efficiency" && c.status === "failed")) return "작은 입력은 모두 맞았지만 아주 큰 입력에서 답이 달라요. 값이나 입력이 아주 커질 때 코드가 어떻게 되는지 따라가 보세요.";
  return "";
}

/** 통과한 문제에서 갈 곳: 다음 문제(그 주제의 다음 단계). 곁에 덜 눈에 띄게 피드백, 실전 신호. 방금 통과했을 때와 다시 열었을 때가 같이 쓴다. */
function passActions(ai, learn) {
  const nx = S.nextUp, way = tutorWay(S.mode);
  return `<a id="result-next" class="btn" href="${nx ? `#/p/${esc(nx.id)}` : "#/list"}"${nx ? ` title="${esc(nx.title)}"` : ""}>${nx ? "다음 문제" : "문제 목록으로"}</a>${nx ? `<span class="hint next-title">${esc(nx.title)}</span>` : ""}
      ${ai ? '<button type="button" id="to-feedback" class="btn quiet" data-model data-ai>피드백 받기</button>' : ""}${learn ? `<button type="button" id="result-learn" class="btn quiet"${way ? ' title="오른쪽 칸이 튜터 대화에서 해설로 바뀌어요. 튜터 대화는 그대로 남아요"' : ""}>실전 신호 보기${way ? " · 오른쪽 칸이 해설로 바뀌어요" : ""}</button>` : ""}`;
}

function renderResult() {
  const box = $("result"), r = S.result, mine = !!S.running && S.running.pid === S.pid;
  const review = !r && !mine && !!S.problem && S.problem.passed > 0; // 통과한 문제를 다시 열었다: 마지막 결과는 없어도 갈 길은 남긴다
  box.hidden = $("sep-result").hidden = !r && !mine && !review;
  $("result-big").hidden = box.hidden;
  if (mine) return void (box.innerHTML = `<div class="note">${waitLine("result").replace(" · 보통 5~25초 걸려요", "")}</div>`);
  if (review) return void (box.innerHTML = `<div class="result-actions">${passActions(connected(), S.problem.study.has_guide && S.problem.study.passed_now)}</div>`); // '처음부터' 뒤에는 해설을 여는 것이 도움이라, 단추 하나로 열지 않는다
  if (!r) return void (box.innerHTML = "");
  if (r.alert) return void (box.innerHTML = noteHtml(r.alert));
  const notice = r.notice ? `<p class="hint">${esc(r.notice)}</p>` : ""; // 채점 실행 제한을 걸지 못했다(Windows 작업 객체)
  if (r.own) return void (box.innerHTML = ownHtml(r) + notice + (r.stale ? '<div class="note warn" role="status">코드를 고쳤어요. 다시 실행하면 새로 돌려요.</div>' : ""));
  const total = r.cases.length, p = S.problem;
  const finding = S.debug && S.debug.open;
  const score = r.score || { accuracy: [0, 0], efficiency: [0, 0] };
  const counts = `정확성 ${score.accuracy[0]}/${score.accuracy[1]}${unrun(r, false)}${score.efficiency[1] ? ` · 효율성 ${score.efficiency[0]}/${score.efficiency[1]}${unrun(r, true)}` : ""}`;
  const slowOnly = slowOnlyOf(r);
  const hidden = p.cases.accuracy + p.cases.efficiency > 0; // 숨은 테스트가 있는가(등록한 문제는 '숨김'을 켠 케이스)
  const skipped = r.cases.filter((c) => c.status === "skipped").length, near = r.cases.find((c) => c.near);
  let html = "";
  if (r.run) html += r.ok ? `<p class="verdict pass"><span class="badge">${ico("i-check")}</span>예시 통과 <small>공개 예시 ${total}개를 맞혔어요. ${hidden ? "제출하면 숨은 테스트까지 채점해요" : "제출하면 기록으로 남아요"}</small></p>`
    : total ? `<p class="verdict ${r.many ? "unsure" : "fail"}"><span class="badge">${ico(r.many ? "i-warn" : "i-x")}</span>${r.many ? MANY_HEAD : "예시에서 틀려요"} <small>공개 예시 ${total}개 중 ${score.accuracy[0]}개 통과</small></p>` : "";
  else if (r.ok) html += `<p class="verdict pass"><span class="badge">${ico("i-check")}</span>통과 <small>${counts}${hidden ? "" : ` · 공개 예시 ${total}개로만 채점했어요`}</small></p>`;
  else if (total) html += `<p class="verdict ${r.many ? "unsure" : "fail"}"><span class="badge">${ico(r.many ? "i-warn" : "i-x")}</span>${r.many ? MANY_HEAD : slowOnly ? "답은 맞지만 느려요" : "아직 틀려요"} <small>${counts}${hidden ? "" : ` · 공개 예시 ${total}개로만 채점했어요`}</small></p>`;
  if (!total) html += judgeFail(r);
  const ai = connected(), learn = p.study.has_guide && (r.ok || p.passed > 0);
  const tutorSide = ai && tutorWay(S.mode), talked = tutorSide && S.session[S.mode].length > 0; // 튜터 방식: 도움도 그 안에서(방식을 말없이 바꾸지 않는다)
  let acts = "";
  if (!r.run && r.ok) { // 통과: 다음 문제(그 주제의 다음 단계). 곁에 덜 눈에 띄게 피드백, 실전 신호
    acts = passActions(ai, learn);
  } else if (!r.ok && total) {
    const finds = ai && !slowOnly && (!r.run || tutorSide); // 튜터 방식이면 예시 실행에서 틀렸을 때도 틀린 곳 같이 찾기가 먼저다
    if (finds) acts += '<button type="button" id="debug-start" class="btn" data-model data-ai>틀린 곳 같이 찾기</button>';
    if (talked) acts += `<button type="button" id="result-tutor-hint" class="btn quiet" data-model title="튜터가 지금 블록의 다음 힌트를 말해요">${ico("i-bulb")}이 블록 힌트 받기</button>`;
    else if (S.solo && S.solo.total) acts += `<button type="button" id="result-hint" class="btn${finds ? " quiet" : ""}" title="${tutorWay(S.mode) ? "오른쪽 칸이 튜터 대화에서 힌트로 바뀌어요(풀이를 처음부터 하나씩 짚어요). 튜터 대화는 그대로 남아요" : "풀이를 처음부터 하나씩 짚는 힌트예요"}">${ico("i-bulb")}풀이 힌트 보기${tutorWay(S.mode) ? " · 오른쪽 칸이 힌트로 바뀌어요" : ""}</button>`;
    if (!r.run && ai) acts += '<button type="button" id="to-feedback" class="btn quiet" data-model data-ai>피드백 받기</button>';
  }
  if (acts) html += `<div class="result-actions">${acts}</div>${!r.ok && total && ai ? aidNote() : ""}`; // 틀린 곳 같이 찾기·힌트를 누르기 전에
  const right = !r.ok && ((S.debug && S.debug.open) || (S.mode === "solo" && S.soloOpen === "hint"));
  if (right) html += '<p class="flow-note" role="status">오른쪽에서 이어져요 →</p>'; // 도움은 오른쪽 칸에 뜬다
  const guide = !r.ok && total ? failGuide(r, slowOnly) : "";
  if (guide) html += `<div class="note warn" role="status">${guide}</div>`;
  if (r.stale) html += `<div class="note warn" role="status">코드를 고쳤어요. 다시 ${r.run ? "실행" : "제출"}하면 새로 채점해요.</div>`;
  if (skipped) html += `<p class="hint">시간 초과가 세 번 이어져 남은 테스트 ${skipped}개는 돌리지 않았어요.</p>`;
  if (near) html += `<p class="hint">제한 시간에 가까워요(${(near.ms / 1000).toFixed(1)}초 / ${Number(near.limit).toFixed(1)}초). 기기 상태에 따라 결과가 달라질 수 있어요.</p>`;
  // 테스트 목록은 틀렸을 때와 예시 실행 때 펼쳐 둔다. 다 맞았거나 틀린 곳을 찾는 중이면 접는다. 사용자가 펼치면 그대로 둔다
  if (total) html += `<details class="case-fold"${(S.casesOpen ?? (!finding && !r.ok)) ? " open" : ""}><summary>테스트별 결과</summary>${testsHtml(r)}</details>`;
  if (r.repeat) html += '<p class="hint">직전 제출과 같은 코드라 제출 기록은 그대로예요.</p>';
  if (r.unsaved) html += '<p class="hint">틀린 곳을 찾으며 다시 채점한 결과라 제출 기록에는 남지 않았어요. 남기려면 제출해 주세요.</p>';
  box.innerHTML = html + notice;
}

let judgeNo = 0; // 채점 요청의 순번(실행·제출, 디버그의 다시 채점). 결과에 붙여, 늦게 온 옛 요청의 결과가 더 새 결과를 덮지 않게 한다
const newerThanShown = (no) => no > ((S.result && S.result.no) || 0);

async function submitCode() {
  await judgeCode(false);
}

/** 예시 실행(run: 공개 예시만, 제출로 남지 않는다), 직접 넣은 값으로 실행(input: 한 번, 판정 없음)과 제출(모든 테스트). */
async function judgeCode(run, input) {
  const pid = S.pid;
  if (S.codeAsk === "pull") { // 모을지 묻는 중이다: 답하기 전에는 옛 코드를 말없이 채점하지 않고, 같은 자리에서 다시 묻는다
    S.pullNudge = true;
    render();
    return void $("code-no").focus();
  }
  if (codeEmpty()) {
    if (setCodeTab("direct")) return; // 빈 블록이 있어 모으지 않고 알렸다
    await S.gathering;
    if (S.pid !== pid) return;
    const pulled = !codeEmpty();
    S.result = { alert: { type: "warn", text: pulled ? `블록 칸의 코드를 ‘코드 전체’에 모아 왔어요. ${program() ? "프로그램으로" : "solution 함수로"} 완성한 뒤 다시 제출해 주세요.`
      : $("code").value.trim() ? "아직 시작 코드 그대로예요. 풀이를 쓴 뒤 다시 눌러 주세요." // 칸에 시작 코드가 보이는데 '코드를 써야'라고 하면 헷갈린다
      : `${tutorWay(S.mode) && connected() ? "‘코드 전체’ 칸" : "코드 칸"}에 코드를 써야 채점할 수 있어요.` } }; // 탭이 보일 때만 탭 이름을 쓴다
    render();
    return $("code").focus();
  }
  const code = $("code").value;
  const own = input !== undefined;
  if (own && input.length > MAX_OWN) { S.result = { alert: { type: "error", text: "직접 입력은 20,000자까지 넣을 수 있어요." } }; return render(); } // 서버의 본문 상한(1MB)보다 먼저 알린다
  const no = ++judgeNo;
  const r = await work(own ? "직접 넣은 값으로 실행하는 중…" : run ? "예시를 실행하는 중…" : "채점하는 중…", "result", () => api(run ? "/api/run" : "/api/submit", { id: pid, code, ...(own ? { input } : {}) }));
  if (!r || S.pid !== pid) return;
  $("code")._seen = code;
  if (!newerThanShown(no)) return void (run ? render() : loadState()); // 그사이 보낸 디버그의 다시 채점(더 새 코드)이 먼저 와 결과 칸에 있다
  S.result = r.ok ? { ...r.data, run, own, looks: looksLike(code), no } : { alert: errorNote(r.error), no };
  S.casesOpen = null;
  if (r.ok && r.data.ok && !run && !own && S.debug) { S.debug.passed = true; S.debug.line = null; } // 제출로 통과했다: 틀린 곳 찾기의 옛 질문과 짚은 줄을 걷는다
  say(!r.ok ? "" : own ? "직접 넣은 값으로 실행했어요." : run ? (r.data.ok ? "예시를 모두 맞혔어요." : r.data.many ? `${MANY_HEAD}.` : "예시에서 틀려요.") : r.data.ok ? "채점 결과: 통과" : `채점 결과: ${r.data.many ? MANY_HEAD : "아직 틀려요"}`);
  if (run) return render();
  await loadState();
  if (r.ok && r.data.ok) { await loadNextUp(); if (S.problem.study.has_guide) await loadSolution(false); } // 통과하면 결과 바로 아래 '다음 문제'를 채우고 해설을 연다
}

/** 다음 문제(nextOf)를 학습 보고서에서 받아 둔다. 결과·해설 칸이 이것을 쓴다. */
async function loadNextUp() {
  const pid = S.pid, rep = await api("/api/report");
  if (S.pid !== pid) return;
  S.nextUp = rep.ok ? nextOf(rep.data.next, pid) : null;
  render();
}

/* ── 오른쪽 칸: 푸는 방식 탭(혼자 풀기 · 튜터의 질문으로 · 튜터와 차례로) ── */
function selectTab(tab, on) {
  tab.setAttribute("aria-selected", on ? "true" : "false");
  tab.tabIndex = on ? 0 : -1;
}

/** 방식을 바꾼다. remember: 탭을 눌러 고른 것(서버가 이 문제에 남긴다). 대화는 지우지 않는다. 튜터 방식에 대화가 없으면 바로 시작한다(maybeStart). */
function setMode(mode, remember) {
  if (remember) { if (connected() || !tutorWay(mode)) api("/api/way", { id: S.pid, way: mode }); S.tried = null; } // 누르면 실패한 시작도 다시 한다. 연결이 없으면 튜터 방식을 남기지 않는다(연결한 뒤 열자마자 시작해 도움으로 세지 않게)
  S.note.start = null; // 앞 방식의 시작 실패 글을 옮기지 않는다
  if (mode === S.mode && !(S.debug && S.debug.open)) { render(); return maybeStart(); }
  S.mode = mode;
  if (S.debug) S.debug.open = false;
  const tutor = tutorWay(mode);
  if (tutor) S.talk = mode;
  if (tutor && !codeEmpty() && !S.keptSeen) S.keptNote = S.keptSeen = true; // 적어 둔 코드가 있는 채 튜터를 시작: 한 번 알린다
  setCodeTab(tutor ? "blocks" : "direct", "quiet"); // 혼자 풀기·해설은 코드 전체, 튜터 둘은 블록이 먼저
  render();
  const loaded = loadState(); // 서버가 블록 이름을 가리는 것이 방식마다 달라 다시 받는다
  maybeStart(); // 다시 받기를 기다리지 않고 시작한다(대화는 이미 받아 두었다)
  return loaded;
}

/** 튜터 방식인데 대화가 없으면 바로 시작한다(준비해 둔 계획이 있으면 모델 0회). 준비 중이면 준비가 끝나 다시 받은 상태에서,
    다른 일을 기다리는 중이면 그 일이 끝난 뒤에 시작한다. 연결이 없거나 시작이 실패했으면 그 탭 안에서 알린다. */
function maybeStart() {
  const p = S.problem, mode = S.mode;
  if (S.view !== "code" || !p || !S.session || !tutorWay(mode) || S.session[mode].length || S.tried === mode || !connected() || p.preparing || p.prepare_failed || S.note.start) return;
  if (S.busy || S.running) { if (!S.startAfter) { S.startAfter = true; render(); } return; } // 스스로 시작은 실행·채점도 끝난 뒤에(누른 시작 단추는 기다리지 않는다)
  startMode();
}

/** 튜터 탭에 아직 대화가 없을 때 그 탭 안의 글: 연결 안내, 준비 중, 시작하는 중, 실패. */
function tutorNote(mode) {
  const w = WAY_INFO[mode], about = `<h3>${w.name}</h3><p>${w.line}</p>`;
  if (!connected()) return `${about}<div class="note"><span>튜터 방식은 AI를 연결하면 쓸 수 있어요. 연결하지 않아도 ‘혼자 풀기’로 풀 수 있어요.</span><a class="btn small" href="#/settings/ai">연결하기</a></div>`;
  if (S.busy && S.busy.where === "start") return `<div class="note">${waitLine("start").replace("보통 5~25초 걸려요", `<span data-late="처음은 30초쯤 걸려요">${late(secs(), "처음은 30초쯤 걸려요")}</span>`)}</div>`;
  if (S.problem.preparing) return `${about}<div class="note" role="status">${DOTS}<span>튜터가 이 문제의 풀이 순서를 준비하고 있어요. 끝나면 바로 시작해요. <span class="secs" data-since="${S.prepAt}">${since(S.prepAt)}초</span> · <span data-late="30초쯤 걸려요">${late(since(S.prepAt), "30초쯤 걸려요")}</span></span></div>`;
  if (S.problem.prepare_failed && !S.note.start) return about + noteHtml(PREP_FAILED); // 뒤에서 준비하다 실패했다: 다시 준비(미리 만들기를 다시 탄다)
  if (S.note.start) return about + noteHtml(S.note.start);
  if (S.startAfter) return `${about}<p class="hint">지금 하는 일이 끝나면 바로 시작해요.</p>`;
  return S.tried === mode ? `${about}<button type="button" class="btn small" id="start-again" data-model>다시 시작</button>` : ""; // 시작한 뒤 대화가 지워졌다: 스스로 다시 시작하지 않으니 단추를 둔다
}

/* badge-pure:start 튜터 말마다 붙일 블록 번호 표의 글('블록 2/5 · 반복', 붙이지 않으면 null). node로도 시험한다.
   그 말이 겨눈 블록(엔진이 준다)의 번호와 종류만 쓴다. 이름은 쓰지 않는다(의자에서는 찾을 답이다).
   번호가 없는 예전 말, 지금 계획에 없는 번호, 다시 짠 계획의 첫 말(replan)보다 앞의 말(옛 계획의 번호)에는 붙이지 않는다 */
const badgeTexts = (chat, blocks) => {
  const cut = chat.map((m) => m.role === "service" && m.move === "replan").lastIndexOf(true);
  return chat.map((m, k) => {
    const b = m.role === "service" && k >= cut && Number.isInteger(m.block_index) && blocks[m.block_index];
    return b ? `블록 ${m.block_index + 1}/${blocks.length}${KIND[b.kind] ? ` · ${KIND[b.kind][0]}` : ""}` : null;
  });
};
/* badge-pure:end */

/* slots-pure:start 튜터 말의 칸(엔진이 남긴 parts. 없는 말은 null이라 글로 그린다). node로도 시험한다.
   결과 줄 → 질문 하나 → 근거 목록 → 단추. 근거는 엔진의 되받기(note)에, facts(상태 응답의 block_facts)가 같은 블록이면 만든 이름과 할 일을 한 줄씩 더한다.
   엔진이 준 글 칸이 하나도 없고 단추만 있으면 단추가 덩그러니 남지 않게 말 글을 결과 자리에 한 번 둔다 */
const replySlots = (m, facts) => {
  const p = m.parts;
  if (m.role !== "service" || !p) return null;
  const lines = (x) => (x ? String(x).split("\n") : []); // 결과 줄에는 실행에서 본 여러 줄 출력(코드 울타리)이 들 수 있어 빈 줄도 남긴다
  const result = lines(p.result), question = p.question || "", evidence = lines(p.note), buttons = p.buttons || [];
  if (!result.length && !question && !evidence.length && buttons.length && m.text) result.push(m.text);
  if (facts && facts.index === p.block_index) {
    if (facts.names.length) evidence.push(`지금까지 만든 이름: ${facts.names.map((name) => `\`${name}\``).join(", ")}`);
    if (facts.goal) evidence.push(`이 블록에서 할 일: ${facts.goal}`);
  }
  return { result, question, evidence, buttons };
};
/* slots-pure:end */

const SLOT_ACTS = { fill: "이 블록 채우기", skip: "이대로 넘어가기", run: "모아서 실행" }; // 블록 칸의 같은 단추와 이름도 일도 같다(엔진의 안내 글이 이 이름을 부른다)
/** 칸으로 나눈 튜터 말. 칸 이름 글자 대신 모양이 다른 작은 표(.slot-mark)와 색으로 가르고, 읽어 주는 도구에는 칸 이름(aria-label)을 준다.
    live: 가장 최근 튜터 말. 단추는 그 말에서만 켠다(앞의 말은 disabled. data-model을 달지 않아 기다림이 끝나도 다시 켜지지 않는다). */
function slotsHtml(x, index, live) {
  const mark = (name) => `<span class="slot-mark" aria-hidden="true">${ico(name)}</span>`;
  const acts = x.buttons.filter((act) => Object.prototype.hasOwnProperty.call(SLOT_ACTS, act)); // 상속한 이름(constructor 같은)은 거른다. macOS 12 웹뷰가 모르는 새 함수 대신 쓴다
  return `<div class="reply-parts">${x.result.length ? `<div class="slot-result" role="group" aria-label="결과">${mark("i-info")}<div>${rich(x.result.join("\n"))}</div></div>` : ""}${
    x.question ? `<div class="slot-question" role="group" aria-label="질문">${mark("i-ask")}<div>${rich(x.question)}</div></div>` : ""}${
    x.evidence.length ? `<ul class="slot-evidence" role="list" aria-label="근거">${x.evidence.map((row) => `<li>${mark("i-bulb")}<span>${inline(row)}</span></li>`).join("")}</ul>` : ""}${
    acts.length ? `<div class="slot-buttons" role="group" aria-label="할 수 있는 일">${acts.map((act) => `<button type="button" class="btn small" data-act="${act}" data-act-block="${index}"${
      !live ? " disabled" : act === "fill" ? " data-model" : act === "run" ? ' data-model="run"' : S.skipping ? ' aria-disabled="true"' : ""}>${SLOT_ACTS[act]}</button>`).join("")}</div>` : ""}</div>`;
}

function renderTutor() {
  const s = S.session, mode = S.mode, finding = !!(S.debug && S.debug.open);
  const solo = mode === "solo", railed = solo && !S.soloOpen && !finding;
  $("panes").classList.toggle("railed", railed); // 혼자 풀기는 오른쪽 칸을 접어 '힌트'·'해설' 두 단추만 둔다
  for (const tab of document.querySelectorAll("#way-tabs [role=tab]")) selectTab(tab, tab.dataset.way === (mode === "explain" ? "solo" : mode)); // 튜터의 해설은 혼자 풀기의 해설 칸에서 간다
  $("way-title").textContent = finding ? "튜터" : WAY_INFO[mode].name;
  const headInfo = !finding && WAY_INFO[mode];
  $("way-info").innerHTML = headInfo ? infoBtn(mode, "head") : "";
  $("way-info-box").innerHTML = headInfo ? infoBox(mode, "head") : "";
  $("way-note").hidden = !(aidOpen() && connected()); // 튜터 탭은 누르면 바로 시작하니, 도움 없이 풀 수 있는 동안 미리 알린다
  $("solo-tabs").hidden = $("solo-fold").hidden = !solo || !S.soloOpen || finding;
  for (const tab of document.querySelectorAll("#solo-tabs [role=tab]")) selectTab(tab, tab.dataset.solo === S.soloOpen);
  $("rail").hidden = !railed;
  if (railed && S.solo) $("rail-hint").lastChild.textContent = S.solo.total ? `힌트 ${S.solo.seen}/${S.solo.total}` : "힌트";
  $("solo-box").hidden = finding || !solo || !S.soloOpen;
  if (solo && S.soloOpen) renderSolo();
  const tutor = tutorWay(mode), chat = tutor ? s[mode] : [];
  const started = mode === "explain" ? !!s.explain : chat.length > 0, live = started && connected(); // 연결이 없으면 튜터 탭은 대화 대신 연결하는 길을 보인다(예전 대화는 그대로 남는다)
  $("tutor-note").hidden = finding || !tutor || live;
  $("explain-box").hidden = finding || mode !== "explain";
  $("chat-log").hidden = finding || !tutor || !live;
  $("composer").hidden = finding || !tutor || !live;
  if (mode === "explain") {
    const w = WAY_INFO.explain;
    $("explain-box").innerHTML = started ? s.explain.sections.map((x, i) => `<section class="section"><h3><span class="no">${i + 1}</span>${esc(x.title)}</h3>${rich(x.body)}</section>`).join("")
      : `<div class="start"><h3>${w.name}</h3><p>${w.does}</p><button type="button" id="explain-start" class="btn" data-model data-ai>해설 받기</button>${aidNote()}${S.busy && S.busy.where === "start" ? `<div class="note">${waitLine("start")}</div>` : ""}${noteHtml(S.note.start)}</div>`;
    return;
  }
  if (!tutor) return;
  if (!live) return void ($("tutor-note").innerHTML = tutorNote(mode));

  let n = 0, html = "";
  const badges = badgeTexts(chat, s.blocks), latest = chat.map((m) => m.role).lastIndexOf("service");
  const facts = S.facts[mode];
  chat.forEach((m, k) => {
    if (m.role !== "service") return void (html += meMsg(m.text));
    n += 1;
    const no = m.block_index + 1, slots = replySlots(m, k === latest ? facts : null); // 표를 누르면 그 블록 칸으로 간다
    const body = slots ? slotsHtml(slots, m.block_index, k === latest) : rich(m.text);
    html += badges[k] ? `<div class="msg tutor" data-msg="${esc(m.id)}" role="group" aria-label="블록 ${no}에 대한 튜터 말"><span class="who">튜터</span>
      <button type="button" class="btn quiet small block-badge" data-goto-block="${m.block_index}" title="이 블록 칸으로 가기">${esc(badges[k])}</button><div class="bubble">${body}</div></div>`
      : `<div class="msg tutor" data-msg="${esc(m.id)}"><span class="who">튜터</span><div class="bubble">${body}</div></div>`;
    const thread = (s.followups.find((t) => t.quote_id === m.id) || { messages: [] }).messages; // 꼬리질문 단추가 있던 때의 기록: 읽기만 한다
    if (thread.length) html += `<div class="thread" role="group" aria-label="${n}번째 튜터 말의 꼬리질문"><span class="thread-title">꼬리질문</span>${thread.map((x) => (x.role === "service" ? tutorBubble(x.text) : meMsg(x.text))).join("")}</div>`;
  });
  const last = chat[chat.length - 1], gaps = last && last.role === "service" && /^블[록럭]을 모두 채웠어요/.test(last.text) ? emptyBlocks() : [];
  if (passedNow()) html += '<p class="notice" role="status">이번 풀이는 통과했어요. 위 대화는 풀던 중의 기록이에요.</p>'; // 맨 아래 말이 옛 실패 말이어도 지금 상태로 읽히지 않게
  else if (gaps.length) html += `<p class="notice warn" role="status">${esc(gapText(gaps))}</p>`; // 엔진의 고정 안내 아래에 빈 칸을 알린다
  if (S.busy && S.busy.where === "chat") html += (S.sending ? meMsg(S.sending.text, true) : "") + pending("chat");
  else if (allFound()) html += '<p class="notice" role="status">블록을 모두 찾았어요. 블록 칸을 채우고 ‘모아서 실행’을 눌러 보세요.</p>';
  html += noteHtml(S.note.chat);
  const log = $("chat-log"), key = `${mode}:${chat.length}:${s.followups.reduce((sum, t) => sum + t.messages.length, 0)}:${S.busy ? S.busy.where : ""}:${(S.note.chat || {}).text}`;
  setHtml(log, html);
  if (log._key !== key) { // 새 말이 오면 그 말이 보이게
    log._key = key;
    log.scrollTop = log.scrollHeight;
  }
}

/* ── 혼자 풀기: 미리 만들어 둔 힌트와 해설(모델 0회) ── */
/* code-open-pure:start 해설의 '풀이 해설과 정답 코드'를 펼칠지(node로도 시험한다): 사용자가 펼치거나 접었으면 그대로, 아니면 통과 전에만 펼친다 */
const codeOpen = (solo, passed) => (solo && typeof solo.codeOpen === "boolean" ? solo.codeOpen : !passed);
/** 요약을 누른 때의 펼침 상태로 사용자가 고른 것을 적는다(누름이 그 뒤에 상태를 뒤집는다). 다시 그려도, 언어를 바꿔도 이 값을 따른다 */
const noteCodeToggle = (solo, wasOpen) => { if (solo) solo.codeOpen = !wasOpen; };
/* code-open-pure:end */
function solutionHtml(sol, passed) {
  const guide = sol.approach || sol.clues.length || sol.steps.length;
  const r = S.result, shownNext = (r && r.ok && !r.run && !r.stale) || (!r && S.problem.passed > 0); // 결과 상자에 '다음 문제'가 있으면 여기에는 두지 않는다(같은 곳으로 가는 길은 하나)
  const next = shownNext ? "" : `<div class="solo-next">${S.nextUp ? `<a class="btn" href="#/p/${esc(S.nextUp.id)}">다음 문제: ${esc(S.nextUp.title)}</a>` : ""}</div>`;
  return `${passed ? `<p class="verdict pass"><span class="badge">${ico("i-check")}</span>통과했어요 <small>이 문제에서 가져갈 것</small></p>${next}` : ""}
    <h4>실전 신호</h4><p class="hint">실전에서 문제 글에 이런 표현이 보이면 이렇게 떠올려요.</p>
    <ul class="signals">${sol.signals.map((x) => `<li class="signal">${x.phrase ? `<q>${esc(x.phrase)}</q>` : ""}<span>${esc(x.means)}</span></li>`).join("")}</ul>
    ${sol.pattern || sol.learn ? `<h4>이 문제로 익힌 것 <span class="tag">${esc(sol.pattern)}</span></h4><p>${esc(sol.learn)}</p>` : ""}
    ${sol.pitfalls.length ? `<h4>흔한 실수</h4><ul class="plain-list">${sol.pitfalls.map((x) => `<li>${esc(x)}</li>`).join("")}</ul>` : ""}
    <details class="solution"${codeOpen(S.solo, passed) ? " open" : ""}><summary>풀이 해설과 정답 코드</summary>
      ${sol.verified === false || sol.verified === null ? '<p class="hint">이 풀이는 테스트로 확인하지 못했어요.</p>' : ""}
      ${sol.approach ? `<h4>푸는 방향</h4><p>${esc(sol.approach)}</p>` : ""}
      ${sol.clues.length ? `<h4>문제 글에서 읽어낸 것</h4><ul class="plain-list">${sol.clues.map((x) => `<li>${inline(x)}</li>`).join("")}</ul>` : ""}
      ${sol.steps.length ? `<h4>푸는 순서</h4><ol class="plain-list numbered">${sol.steps.map((x) => `<li>${inline(x)}</li>`).join("")}</ol>` : ""}
      <h4>정답 풀이 <span class="tag">${esc(LANG[sol.language] || sol.language)}</span></h4>${guide ? "" : '<p class="hint">이 문제는 글로 된 해설이 아직 없어요. 정답 코드만 있어요.</p>'}
      ${(sol.traps || []).length ? `<div class="traps"><h5>이 언어로 풀 때 조심할 것</h5><ul class="plain-list">${sol.traps.map((x) => `<li>${inline(x.what)} ${inline(x.fix)}${(x.at || []).length ? ` <small>이 문제에서 걸리는 곳: ${x.at.map((at) => `<q>${esc(at)}</q>`).join(" · ")}</small>` : ""}</li>`).join("")}</ul></div>` : ""}
      ${codeBlock(sol.code.replace(/\s+$/, ""), sol.language, "정답 코드")}</details>${passed ? "" : next}`;
}

function renderSolo() {
  const p = S.problem, o = S.solo, ai = connected();
  if (S.soloOpen === "hint") {
    let hints = `<section class="solo-sec" aria-labelledby="solo-hints"><h3 id="solo-hints">${ico("i-bulb")}풀이 힌트${o.total ? ` <span class="muted">${o.seen} / ${o.total}</span>` : ""}</h3>`;
    if (!o.total) hints += `<p class="hint">이 문제에는 미리 만들어 둔 힌트가 없어요. ${ai ? "위의 ‘튜터의 질문으로’를 누르면 튜터가 질문으로 도와줘요." : "튜터를 연결하면 질문으로 도와줘요."}</p>`;
    else if (!o.blocks) { hints += '<p class="hint">힌트 목차를 불러오는 중…</p>'; if (!o.loading) loadHints(true); }
    else {
      // 블록 목차: 막힌 블록의 힌트부터 연다. 머리는 블록 번호와 종류, 그 블록의 힌트를 모두 본 뒤에는 블록 이름(서버가 그때만 보낸다)
      hints += `<p class="hint">막힌 블록을 골라 그 블록의 힌트부터 보세요. 답을 알려 주지 않고 생각할 거리를 하나씩 드려요. 블록마다 힌트가 세 개까지 있어요.</p>${aidNote()}
        <ol class="hint-blocks">${o.blocks.map((b) => {
    const mine = o.shown.filter((h) => h.block === b.block), done = b.seen >= b.total;
    return `<li data-hint-of="${b.block}"><span class="hint-no">${b.kind ? kindChip(b.kind) : ""}블록 ${b.block}${b.name ? ` · ${esc(b.name)}` : ""} · 힌트 ${b.seen}/${b.total}</span>
          ${mine.length ? `<ol class="hints">${mine.map((h) => `<li><span class="sr-only">힌트 ${h.step}. </span><p>${esc(h.hint)}</p></li>`).join("")}</ol>` : ""}
          ${done ? "" : `<button type="button" class="btn small${mine.length ? " quiet" : ""}" data-hint-block="${b.block}" aria-label="블록 ${b.block}의 ${mine.length ? "다음" : "첫"} 힌트 보기">${mine.length ? "다음 힌트" : "이 블록 힌트 보기"}</button>`}</li>`;
  }).join("")}</ol>
        ${!o.blocks.length && o.seen < o.total ? '<button type="button" class="btn" data-hint-block="0">첫 힌트 보기</button>' : ""}
        ${o.seen >= o.total ? '<p class="hint">힌트를 모두 봤어요. 여기까지 보고도 막히면 ‘해설’을 열어 보세요.</p>' : ""}${noteHtml(o.note)}`;
    }
    $("solo-box").innerHTML = hints + "</section>";
    return;
  }
  let sol = `<section class="solo-sec" aria-labelledby="solo-sol"><h3 id="solo-sol">${ico("i-check")}실전 신호와 해설</h3>`;
  const tutorExplain = ai ? `<span class="btn-info"><button type="button" id="to-explain" class="btn quiet small" data-model data-ai>튜터의 해설 받기</button>${infoBtn("explain", "solo")}</span>${infoBox("explain", "solo")}` : ""; // 모델이 쓰는 해설(예전 '해설' 탭)
  if (!p.study.has_guide) sol += `<p class="hint">이 문제에는 미리 만든 해설이 없어요. ${ai ? "튜터가 써 줄 수 있어요." : "튜터를 연결하면 해설을 써 줘요."}</p>${tutorExplain}`;
  else if (o.sol) sol += solutionHtml(o.sol, p.passed > 0) + tutorExplain;
  else if (p.study.solution_open) sol += `${p.passed && !p.study.passed_now ? '<p class="hint">다시 푸는 중이에요. 지금 해설을 열면 이번 풀이는 도움을 받은 것으로 남아요.</p>' : ""}<button type="button" id="solo-open" class="btn">해설 보기</button>`; // '처음부터' 뒤에 이미 통과한 문제
  else if (o.ask) sol += `<div class="note warn"><span>통과하기 전에 해설을 보면 학습 보고서에 ‘해설을 먼저 봄’으로 남아요. 힌트를 끝까지 본 뒤에 여는 것을 권해요.</span></div>
    <div class="solo-actions"><button type="button" id="solo-force-yes" class="btn danger small">그래도 해설 보기</button><button type="button" id="solo-force-no" class="btn small">더 풀어 볼게요</button></div>`;
  else sol += `<p class="hint lock-line">${ico("i-lock")}통과하면 이 문제의 실전 신호와 해설이 열려요.</p><button type="button" id="solo-force" class="btn quiet small">포기하고 해설 보기</button>`;
  $("solo-box").innerHTML = sol + `${noteHtml(o.note)}</section>`;
}

/** 힌트를 연다(peek: 본 것과 목차만 다시 받는다). block: 그 블록의 다음 힌트(1부터). 없으면 아직 다 보지 않은 첫 블록. */
async function loadHints(peek, block) {
  const pid = S.pid;
  if (S.solo) S.solo.loading = true;
  const r = await api("/api/hint", { id: pid, peek, ...(block ? { block } : {}) });
  if (S.pid !== pid || !S.solo) return;
  S.solo.loading = false;
  if (r.ok) {
    Object.assign(S.solo, { shown: r.data.shown, seen: r.data.seen, total: r.data.total, blocks: r.data.blocks, note: null });
    S.problem.study.hints_seen = r.data.seen; // 문제 상태의 '본 힌트 수'도 같이 올린다(태그 보임처럼 이것을 보는 화면이 새로고침 없이 따라오게)
  } else if (!peek || !S.solo.blocks) { S.solo.blocks = S.solo.blocks || []; S.solo.note = errorNote(r.error); } // 목차를 받지 못해도 다시 부르기를 되풀이하지 않는다
  render();
  if (r.ok && !peek) {
    say("힌트를 하나 열었어요.");
    const box = $("solo-box").querySelector(`[data-hint-of="${r.data.block}"]`), last = box && box.querySelector(".hints li:last-child");
    if (last) last.scrollIntoView({ block: "nearest" });
    const again = box && box.querySelector("[data-hint-block]");
    if (again && block) again.focus(); // 고른 블록의 단추에 초점을 둔다(다 봤으면 단추가 없다)
  }
}

async function loadSolution(force) {
  const pid = S.pid, r = await api("/api/solution", { id: pid, force });
  if (S.pid !== pid || !S.solo) return;
  if (r.ok) { S.solo.sol = r.data; S.solo.ask = false; S.problem.study.solution_open = true; }
  else if (r.error.code !== "unknown") S.solo.note = errorNote(r.error); // 잠겨 있으면(409) 그대로 둔다
  render();
  if (r.ok && !S.nextUp) await loadNextUp(); // 해설 칸의 ‘다음 문제’
}

/** 언어를 바꾼다. 대화·블록 진행은 서버가 언어마다 보관하고 돌아오면 되살린다(묻지 않는다). */
async function changeLanguage(language) {
  harvest();
  const pid = S.pid, from = S.problem.language, code = $("code").value, blocks = S.blockCode, talk = S.talk; // 아직 저장하지 않은 블록 칸도 예전 언어의 것으로 함께 보낸다
  clearTimeout(codeTimer); clearTimeout(blocksTimer); codeTimer = blocksTimer = null;
  $("code").readOnly = true; // 바꾸는 동안 적은 옛 언어의 코드가 새 언어 칸에 저장되지 않게 잠근다. 다 바꾸면 서버가 준 새 언어의 코드로 채운다
  // 열어 둔 해설 칸·받은 해설·펼친 정답 코드는 새 언어로 다시 받아 그대로 둔다. 기다리는 동안 다시 그리기 전에 적어 둔다
  const kept = { mode: S.mode, open: S.soloOpen, sol: !!(S.solo && S.solo.sol), code: S.solo ? S.solo.codeOpen : undefined };
  // 튜터가 뒤에서 이 문제의 계획을 만드는 중이면 그것이 끝날 때까지 기다린다(길면 30초쯤). 그동안 무엇을 하는지 보여 준다
  const r = await work(`언어를 바꾸는 중: ${LANG[language] || language}…`, "lang", () => api("/api/language", { id: pid, language, blocks, mode: talk, ...(codeEmpty() ? {} : { code }) })) // 시작 코드뿐이면 저장하지 않는다
    .finally(() => { $("code").readOnly = false; });
  if (!r || (!r.ok && S.pid !== pid)) return;
  if (!r.ok) { $("code-error").textContent = errorNote(r.error).text; $("code-error").hidden = false; return render(); }
  // 보내지 않은 대화·디버그 글은 서버에 보내지 않고 언어마다 여기 둔다. 기다리는 동안 다른 문제로 옮겼으면 떠나며 담아 둔 글(KEPT[pid])을 바꾼다
  const away = S.pid !== pid, k = (KEPT[pid] ??= {}), langs = (k.langs ??= {}), back = langs[language] || {};
  langs[from] = Object.fromEntries(TALKS.map((id) => [id, away ? k[id] || "" : $(id).value]));
  delete langs[language];
  if (away) { TALKS.forEach((id) => { k[id] = back[id] || ""; }); return void Object.assign(k, { "run-input": "", result: null }); } // 그 자리에서 바꿀 때(clearProblem)처럼 실행 입력 칸과 마지막 결과도 비운다
  clearProblem(pid);
  for (const id of TALKS) $(id).value = back[id] || "";
  applyState(r.data, talk);
  if (kept.mode === "solo" && kept.open) S.mode = "solo"; // 기억하지 않은 방식(결과에서 연 해설)이어도 그 칸에 머문다
  S.soloOpen = kept.open;
  S.solo.codeOpen = kept.code;
  if (kept.sol && !(S.problem.study.has_guide && S.problem.study.passed_now)) loadSolution(false); // applyState가 이미 부른 경우는 빼고
  else render();
  if (ACCOUNTS) ACCOUNTS.language = language; // 서버가 기억한 마지막 언어(등록 화면의 기본값)
  say(`언어를 바꿨어요: ${LANG[language] || language}`);
}

async function startMode() {
  const pid = S.pid, mode = S.mode;
  S.note.start = null;
  if (tutorWay(mode)) S.tried = mode;
  const prep = S.problem.preparing || (S.problem.builtin && S.session.strategy == null); // 기본 문제는 열 때 준비하지 않아 계획이 없으면 시작이 준비부터 한다
  // 상태를 다시 받을 때까지 기다림 안에 둔다(받기 전에 그리면 대화가 없어 '다시 시작'이 잠깐 보였다)
  const r = await work(prep ? "풀이 순서를 준비하는 중…" : START[mode], "start", async () => {
    const out = await (mode === "explain" ? api("/api/explain", { id: pid }) : api("/api/turn", { id: pid, mode, event: "start" }));
    if (S.pid !== pid) return out;
    if (!out.ok && out.error.code !== "already_started") S.note.start = mode === "explain" ? errorNote(out.error) : out.error.code === "invalid_output" ? PREP_FAILED : { ...errorNote(out.error), retry: true }; // 튜터 탭에는 시작 단추가 없어 다시 시작하는 단추를 단다
    await loadState();
    return out;
  });
  if (!r || S.pid !== pid) return;
  say(r.ok ? (mode === "explain" ? "해설이 준비됐어요." : "튜터가 첫 질문을 했어요.") : "");
}

/* ── 대화 칸 보내기: 보내는 즉시 칸을 비우고 내 말을 올린다. 보내지 못하면 글을 칸에 되돌린다 ── */
const talkBox = (el) => !!el && el.tagName === "TEXTAREA" && !!el.closest(".composer");
/** 대화 칸에서 Enter로 보낸다. 빈 칸이면 아무것도 하지 않는다(조합을 확정한 뒤 한 번 더 오는 Enter가 '적은 뒤 보내 주세요'를 띄우지 않게). */
function sendTalk(el, e) {
  if (!el.value.trim()) return;
  perfPress(e, "send_to_clear_ms");
  $(el.dataset.send).click(); // 잠긴(기다리는 중) 단추면 click이 막는다
}
function takeText(ta) { ta.value = ""; ta.style.height = ""; }
/** 보내지 못한 글을 칸에 되돌린다. 그사이 새로 쓴 글은 뒤에 남긴다. 다른 문제로 옮겼으면 그 문제의 보내지 않은 글에 넣는다. */
function giveBack(id, pid, text) {
  const join = (now) => (now ? `${text}\n${now}` : text);
  if (S.pid !== pid) return void (KEPT[pid] && (KEPT[pid][id] = join(KEPT[pid][id])));
  const ta = $(id);
  ta.value = join(ta.value);
  if (ta.offsetParent) grow(ta);
}

async function sendAnswer(given) {
  const pid = S.pid, mode = S.mode, typed = typeof given !== "string", text = typed ? $("say").value.trim() : given;
  if (!text) { S.note.chat = { type: "warn", text: "답을 적은 뒤 보내 주세요." }; render(); return $("say").focus(); }
  S.note.chat = null;
  S.sending = { text };
  if (typed) takeText($("say"));
  const r = await work("튜터가 생각하는 중…", "chat", () => api("/api/turn", { id: pid, mode, event: "message", text }));
  if (typed && !(r && r.ok)) giveBack("say", pid, text);
  if (!r || S.pid !== pid) return;
  if (!r.ok) S.note.chat = errorNote(r.error);
  say(r.ok ? "튜터가 답했어요." : "");
  await loadState();
}

/** 결과의 '이 블록 힌트 받기': 튜터 방식 안에서 지금 블록의 다음 힌트를 청한다(‘힌트 주세요’는 튜터가 규칙으로 힌트를 주는 말). */
const tutorHint = () => sendAnswer("힌트 주세요");

/** '이 블록 채우기': 칸에 적은 것이 있으면 바꿀지 먼저 묻는다. 의자에서 찾기 전 블록도 먼저 묻는다. */
function askFill(id) {
  harvest();
  if (!((S.blockCode[id] || {}).code || "").trim() && !unfoundBlock(id)) return void fillBlock(id);
  S.fillAsk = id;
  render();
  document.querySelector(`[data-fill-no="${CSS.escape(id)}"]`).focus();
}

async function fillBlock(blockId) {
  harvest();
  const pid = S.pid, s = S.session, before = s.open_count;
  const filled = s.blocks.filter((b) => b.id !== blockId && ((S.blockCode[b.id] || {}).code || "").trim()).map((b) => ({ id: b.id, code: S.blockCode[b.id].code }));
  S.note.blocks = null;
  await work("블록을 채우는 중…", "blocks", async () => {
    const r = await api("/api/fill", { id: pid, block_id: blockId, filled });
    if (S.pid !== pid) return;
    if (!r.ok) return void (S.note.blocks = errorNote(r.error));
    S.blockCode[blockId] = { code: r.data.code, by: "tutor" };
    saveBlocks();
    if (r.data.note) S.note.blocks = { type: "warn", text: r.data.note }; // 내 이름에 맞춰 채우지 못했거나 확인 전으로 남겼다
    say("블록을 채웠어요.");
    if (r.data.open_count > before) { // 새 블록이 열렸으면 그 블록의 첫 질문을 받는다(모델을 부르지 않는다)
      const next = await api("/api/turn", { id: pid, mode: S.talk, event: "next" });
      if (!next.ok && S.session[S.talk].length) S.note.chat = errorNote(next.error);
    } else if (S.talk === "guide" && blockId === s.blocks[s.blocks.length - 1].id) { // 가이드 마지막 블록을 채웠다: 채운 코드를 확인받아 끝 안내를 대화에 받는다(모델 0회)
      const done = await api("/api/turn", { id: pid, mode: "guide", event: "block_filled", block_id: blockId, code: r.data.code, quiet: true }); // 채운 코드는 '나'의 말이 아니다
      if (!done.ok && S.session.guide.length) S.note.chat = errorNote(done.error);
    }
  });
  if (S.pid === pid) await loadState();
}

const REPEATED = "코드가 그대로라 확인 결과도 같아서 대화에 다시 적지 않았어요. 튜터의 마지막 말을 보고 코드를 고친 뒤 다시 확인해 보세요.";
/** 블록 코드 확인: 지금 블록은 통과하면 다음 블록이 열린다(두 방식). 앞 블록은 맞는지만 알려 주고 진행은 그대로다. */
async function checkBlock(blockId) {
  harvest();
  const pid = S.pid, mode = S.talk, block = S.session.blocks.find((b) => b.id === blockId);
  const code = block ? (S.blockCode[block.id] || {}).code || "" : "";
  if (!code.trim()) { S.note.blocks = { type: "warn", text: "이 블록의 코드를 먼저 적어 주세요." }; return render(); }
  S.note.blocks = S.note.chat = null;
  S.sending = { text: code };
  const r = await work("코드를 이어 돌려 보는 중…", "chat", () => api("/api/turn", { id: pid, mode, event: "block_filled", block_id: block.id, code }), "언어에 따라 오래 걸릴 수 있어요");
  if (!r || S.pid !== pid) return;
  if (!r.ok) S.note.chat = errorNote(r.error);
  say(r.ok ? "튜터가 블록 코드를 봤어요." : "");
  await loadState();
  if (r.ok && S.pid === pid && r.data.repeated) S.note.blocks = { type: "warn", text: REPEATED }; // 대화에 같은 말을 또 쌓지 않았다: 그 까닭을 블록 칸에 한 번 알린다
  if (r.ok && S.pid === pid) markChecked(block.id, code, r.data);
}

/** 이대로 넘어가기: 확인하지 않고 그 블록을 '확인 전'으로 둔 채 다음 블록을 연다(모델·실행 없이). 실패한 확인에 갇히지 않게 한다.
    ownWay: 끝까지 내 방식으로 쓰기. 이 블록은 넘어가기와 같게 두고 남은 블록을 모두 연다. 이 문제의 튜터 방식 동안 블록 코드 확인을 숨긴다. */
async function skipBlock(blockId, ownWay = false) {
  harvest();
  const pid = S.pid, mode = S.talk, block = S.session.blocks.find((b) => b.id === blockId);
  const code = block ? (S.blockCode[block.id] || {}).code || "" : "";
  if (!code.trim() || S.skipping) return; // 보낸 넘어가기·내 방식이 끝나기 전에는 둘 다 다시 보내지 않는다(같은 블록의 확인 말이 두 번 쌓인다)
  S.note.blocks = S.note.chat = null;
  S.skipping = true;
  render();
  try {
    const r = await api("/api/turn", { id: pid, mode, event: "block_filled", block_id: block.id, code, skip: true, quiet: true, ...(ownWay ? { own_way: true } : {}) });
    if (S.pid !== pid) return;
    if (!r.ok) S.note.chat = errorNote(r.error);
    say(!r.ok ? "" : ownWay ? "남은 블록을 모두 열었어요. 다 쓴 뒤 모아서 실행으로 확인해요." : "확인 전으로 두고 다음 블록을 열었어요.");
    await loadState();
    if (r.ok && S.pid === pid) markChecked(block.id, code, r.data, true);
  } finally {
    S.skipping = false; // 실패해도 다시 누를 수 있다
    render();
  }
}

/** 튜터 차례로 돌아가기: 블록 코드 확인을 다시 보인다(열린 블록과 칸의 글은 그대로). */
async function ownWayOff() {
  const pid = S.pid, r = await api("/api/own_way", { id: pid, on: false });
  if (S.pid !== pid) return;
  if (!r.ok) { S.note.blocks = errorNote(r.error); return render(); }
  S.ownWay = r.data.own_way;
  say("튜터 차례로 돌아왔어요. 블록마다 ‘블록 코드 확인’을 쓸 수 있어요.");
  render();
}

/** 확인 결과를 그 블록 칸 바로 아래 한 줄로 남긴다(누른 곳과 결과가 먼 오른쪽 대화에만 떴다). 통과를 물린 뒤 블록에는 그 표시를.
    블록 칸의 글과 함께 저장해(blocks) 다시 열어도 남는다. 칸 글을 고치면 harvest가 지운다. */
function markChecked(blockId, code, data, skipped) {
  const b = S.session.blocks.find((x) => x.id === blockId), saved = S.blockCode[blockId];
  if (!b || !saved || saved.code !== code) return;
  const said = [...(data.messages || [])].reverse().find((m) => m.role === "service"), text = ((said && said.text) || "").replace(/^이 코드로는 아직 넘어가지 않아요\.\s*/, "");
  const first = (/^[\s\S]*?(?:요|다)\.(?=\s|$)/.exec(text) || [text.split("\n")[0]])[0].trim();
  // 실행이 뒷받침하지 못한 판정(unsure: 결론까지 돌리지 못한 것, 확인 전으로 넘어옴)은 '이어지지 않아요'가 아니라 '확인 전'으로, 그 까닭을 보인다
  saved.line = skipped ? { unsure: true, skipped: true, text: "이대로 넘어갔어요. 이 블록은 확인하지 않았어요." }
    : b.verdict === "Y" ? { ok: true, text: "통과예요" } : data.unsure ? { unsure: true, text: first } : { ok: false, text: first };
  for (const id of data.withdrawn || []) if (S.blockCode[id]) S.blockCode[id].line = { withdrawn: true };
  saveBlocks();
  renderBlocks();
}

/* ── 틀린 곳 같이 찾기 ── */
function renderDebug() {
  const d = S.debug, open = !!(d && d.open);
  $("debug-sheet").hidden = !open;
  if (!open) return;
  const t0 = performance.now(), perf = perfBox();
  const said = (m) => { const f = foldLong(m.text); return tutorBubble(f.text) + (f.longs.length ? `<details class="old-talk long-in"><summary>전체 입력 보기</summary>${f.longs.map((x) => `<pre class="code"><code>${esc(x)}</code></pre>`).join("")}</details>` : ""); };
  let html = d.messages.map((m) => (m.role === "service" ? said(m) : m.role === "regrade" ? `<p class="regrade" role="separator">${esc(m.text)}</p>` : meMsg(m.text))).join("");
  if (d.passed && html) html = `<details class="old-talk"><summary>풀던 대화 보기</summary>${html}</details>`; // 통과한 뒤에는 옛 질문이 맨 아래에 남지 않게 접는다
  if (S.busy && S.busy.where === "debug") html += (S.sending ? meMsg(S.sending.text, true) : "") + pending("debug");
  if (d.passed) html += '<div class="note ok" role="status">고친 코드가 모든 케이스를 통과했어요. 채점 결과 칸에서 피드백을 받아 보세요.</div>';
  html += noteHtml(d.note);
  const log = $("debug-log"), key = `${d.messages.length}:${S.busy ? 1 : 0}:${d.passed}:${(d.note || {}).text}`;
  setHtml(log, html);
  if (log._key !== key) { log._key = key; log.scrollTop = log.scrollHeight; }
  $("debug-composer").hidden = !!d.passed;
  if (perf) perf.debug_rerender_ms = Math.round(performance.now() - t0);
}

/** 다시 채점한 결과 한 줄(결과 상자의 제목과 같은 말). */
function judgedLine(j) {
  const score = j.score || { accuracy: [0, 0], efficiency: [0, 0] };
  if (j.ok) return "통과";
  if (!j.cases.length) return "실행하지 못했어요";
  return `${j.many ? MANY_HEAD : slowOnlyOf(j) ? "답은 맞지만 느려요" : "아직 틀려요"} · 정확성 ${score.accuracy[0]}/${score.accuracy[1]}${score.efficiency[1] ? ` · 효율성 ${score.efficiency[0]}/${score.efficiency[1]}` : ""}`;
}

async function debugCall(text) {
  const pid = S.pid, code = $("code").value, d = S.debug;
  d.note = null;
  S.sending = text ? { text } : null;
  if (text) takeText($("debug-say"));
  const no = ++judgeNo; // 디버그는 고친 코드를 다시 채점한다. 기다리는 동안 실행·제출한 더 새 결과를 늦게 온 답이 덮지 않게
  const r = await work(text ? "튜터가 답을 읽는 중…" : "튜터가 코드를 보는 중…", "debug", () => api("/api/debug", { id: pid, code, text }));
  if (text && !(r && r.ok)) giveBack("debug-say", pid, text); // 보낸 글이 사라지지 않게
  if (!r || S.pid !== pid) return;
  if (!r.ok) {
    d.note = errorNote(r.error);
    if (text) d.note = { ...d.note, text: `${d.note.text} 쓴 글은 입력 칸에 그대로 있어요.` };
  } else {
    const fresh = newerThanShown(no);
    if (fresh && r.data.judged) S.result = { ...r.data.judged, no };
    d.code = code;
    if (fresh) d.passed = !!r.data.passed;
    // 대화를 바꿔 끼우지 않고 잇는다. 서버 기록(r.data.messages)은 쌓이기만 해서 새로 온 것만 더한다(d.seen: 이미 더한 수)
    const said = r.data.messages ? r.data.messages.slice(d.seen || 0) : [...(text ? [{ role: "user", text }] : []), { role: "service", text: r.data.message }];
    if (r.data.messages) d.seen = r.data.messages.length;
    const at = said.findIndex((m) => m.role === "service"), regraded = r.data.judged && d.messages.length && !r.data.passed;
    if (regraded && at >= 0) said.splice(at, 0, { role: "regrade", text: `다시 채점했어요: ${judgedLine(r.data.judged)}` }); // 고친 코드를 다시 채점했다: 구분선 아래에 새 질문
    d.messages = d.messages.concat(said);
    if (fresh && !d.passed) d.line = r.data.efficiency_only ? null : r.data.line;
    $("code")._seen = code;
  }
  say(!r.ok ? "" : d.passed ? "고친 코드가 통과했어요." : d.line ? `튜터가 ${d.line}번째 줄을 짚었어요.` : "튜터가 물었어요.");
  if (r.ok && r.data.judged) await loadState();
  else render();
}

function debugStart() {
  setCodeTab("direct", "quiet");
  const kept = S.session.debug || []; // 앞서 나눈 디버그 대화(서버가 문제마다 남긴다). 다시 열어도 이어서 보인다
  const code = $("code").value, d = S.debug || (S.debug = { messages: kept.slice(), seen: kept.length, line: null, code: null, passed: false, note: null });
  d.open = true;
  if (d.messages.length && d.code === code && !d.passed) { render(); return void $("debug-say").focus(); } // 하던 대화를 다시 연다
  d.passed = false;
  debugCall(null).then(() => { if (S.debug && S.debug.open && !S.debug.passed) $("debug-say").focus(); });
}

function debugSend() {
  const text = $("debug-say").value.trim();
  if (!text && $("code").value === S.debug.code) { S.debug.note = { type: "warn", text: "답을 적거나, 코드를 고친 뒤 보내 주세요." }; render(); return $("debug-say").focus(); }
  debugCall(text || null);
}

/* ── 09 피드백 ── */
async function showFeedback(pid) {
  show("feedback");
  $("fb-back").href = `#/p/${pid}`;
  api("/api/report").then((rep) => { // 다음 문제: 학습 보고서가 권하는 것 가운데 이 문제가 아닌 첫 문제
    const nx = rep.ok && nextOf(rep.data.next, pid);
    $("fb-next").href = nx ? `#/p/${nx.id}` : "#/list";
    $("fb-next").textContent = nx ? "다음 문제" : "문제 목록으로";
    $("fb-next").title = nx ? nx.title : "";
  });
  if (S.pid !== pid) clearProblem(pid);
  const want = S.wantFeedback;
  S.wantFeedback = false;
  S.fb = { data: S.fb ? S.fb.data : null, note: null, loading: true };
  render();
  if (!S.problem) await loadState();
  if (S.pid !== pid) return;
  const r = want ? await work("제출한 코드와 이번 풀이의 기록을 읽고 피드백을 쓰는 중…", "feedback", () => api("/api/feedback", { id: pid })) : await api("/api/feedback/get", { id: pid });
  if (!r || S.pid !== pid) return;
  S.fb.loading = false;
  if (r.ok) S.fb.data = r.data;
  else if (want || r.error.code !== "not_found") S.fb.note = errorNote(r.error);
  if (want) say(r.ok ? "피드백이 준비됐어요." : "");
  S.hasFeedback = S.hasFeedback || r.ok;
  render();
}

function renderFeedback() {
  const fb = S.fb || {}, d = fb.data, p = S.problem;
  const fbLang = (d && d.language) || (p && p.language); // 피드백이 본 제출의 언어(지금 고른 언어가 아니다)
  $("fb-sub").textContent = p ? `${p.title} · ${LANG[fbLang] || fbLang}` : "";
  const advice = { keep_flow: "지금 흐름을 살려서 고칠 곳", canonical: "정석 순서로 다시 짜 보기" }[d && d.strategy] || "다음에는 이렇게 해 보세요";
  // 분석은 [확실]·[가능성 높음]·[추측]을 그 표시가 가리키는 주장 문장의 앞에 붙여 온다(질문 문장에는 없다).
  // 표시는 뒤따르는 한 문장에 붙이고, 표시 없는 문장(표시 앞의 글, 주장 뒤의 질문)은 표시 없이 한 줄로 그린다
  const claims = (text) => {
    const parts = String(text).split(/\[(확실|가능성 높음|추측)\]/);
    if (parts.length < 3) return rich(text);
    const rows = [["", parts[0]]];
    for (let i = 1; i < parts.length; i += 2) {
      const body = parts[i + 1].trim(), first = (/^[\s\S]*?[.?!](?=\s|$)/.exec(body) || [body])[0];
      rows.push([parts[i], first], ["", body.slice(first.length)]);
    }
    return `<ul class="claims">${rows.filter(([, body]) => body.trim()).map(([word, body]) => `<li><span>${inline(body.trim())}</span>${word ? ` <span class="sure s${{ 확실: 1, "가능성 높음": 2, 추측: 3 }[word]}">${word}</span>` : ""}</li>`).join("")}</ul>`;
  };
  let html = "";
  if (S.busy && S.busy.where === "feedback") html += `<div class="note">${waitLine("feedback").replace("보통 5~25초", "30초에서 1분쯤")}</div>`;
  html += noteHtml(fb.note);
  if (d) {
    html += [["내 생각의 흐름 돌아보기", d.analysis], ["비슷한 문제를 만나면", d.similar_hint], [advice, d.advice]].filter(([, body]) => typeof body === "string" && body)
      .map(([title, body], i) => `<section class="card"><h2>${title}</h2><div class="prose">${(i ? rich : claims)(body)}</div></section>`).join("");
  } else if (!S.busy && !fb.loading) {
    html += '<div class="card"><div class="prose"><p>아직 받은 피드백이 없어요. 코드를 한 번 제출한 뒤에 받을 수 있어요.</p></div><div class="page-actions"><button type="button" id="fb-get" class="btn" data-model data-ai>지금 피드백 받기</button></div></div>';
  }
  $("fb-body").innerHTML = html;
  $("fb-again").hidden = !d;
}

function askFeedback() {
  S.wantFeedback = true;
  S.fb = null;
  if (S.view === "feedback") showFeedback(S.pid);
  else location.hash = `#/p/${S.pid}/feedback`;
}

/* ── 연결 ── */
let loginPoll = null;
let CONN = { ready: false, name: "" };
let ACCOUNTS = null;

/* ── 이 기기의 언어 도구: 없는 언어도 고를 수는 있고, 실행·제출만 막는다 ── */
let TOOLS = null; // 언어 → 있음(true)·없음(false). 서버가 채점기와 같은 방법으로 센 것
const noTool = () => !!(TOOLS && S.problem && TOOLS[S.problem.language] === false);

async function loadTools(refresh) {
  const r = await api("/api/tools", { refresh });
  if (!r.ok) return r;
  TOOLS = r.data.tools;
  $("tools-list").innerHTML = Object.entries(TOOLS).map(([key, ok]) => `<li><span>${esc(LANG[key] || key)}</span><span class="state ${ok ? "strong" : "weak"}">${ok ? "있음" : "없음"}</span>${ok ? "" : `<span class="hint">${esc(TOOL[key] || "")}가 필요해요</span>`}</li>`).join("");
  if (S.view === "new") fillLangs();
  render();
  return r;
}

/* ── 과정별 모델 ── */
// 과정 열을 언제 불리는지로 묶고, 상대 사용량을 적는다. 과정마다의 금액은 재지 않아 숫자를 쓰지 않는다(전체 흐름의 실측 값은 설정 화면의 글에 있다)
const THEME_HELP = {
  split: ["붙여 넣은 글에서 문제와 입출력 예시가 있는 줄 구간을 짚어요.", "적음"],
  read: ["사진·PDF에서 글을 읽어요. 글로 넣으면 쓰지 않아요.", "많음"],
  guide: ["문제의 뼈대와 정답 풀이를 만들어요. 뒤의 모든 대화가 이 결과를 따라요. 어려운 문제에서 풀이 확인이 자주 실패하면 급을 올려 보세요.", "많음"],
  verify: ["단순한 풀이를 만들어 정답 풀이와 견줘요. 문제를 넣은 뒤 뒤에서 한 번 써요.", "보통"],
  blocks: ["풀이를 블록으로 나누고 블록마다 힌트 질문을 만들어요.", "많음"],
  talk: ["튜터가 건네는 질문, 되묻는 말의 답, 블록 채우기.", "적음 × 횟수"],
  judge: ["내 답과 블록 코드가 맞는지 보는 짧은 판정.", "적음 × 횟수"],
  explain: ["튜터의 해설. 문제와 언어마다 한 번 써요.", "적음"],
  feedback: ["제출 뒤의 피드백.", "보통"],
  debug: ["틀린 곳 같이 찾기에서 원인이 있는 줄을 찾아요.", "보통"],
};
const THEME_GROUPS = [["문제를 넣을 때 한 번", ["split", "read", "guide", "verify", "blocks"]], ["튜터와 풀 때 매번", ["talk", "judge"]], ["제출한 뒤, 누를 때만", ["explain", "feedback", "debug"]]];
const EFFORT = { low: "낮음", medium: "보통", high: "높음" };

function renderModels() {
  const a = ACCOUNTS;
  const card = (t) => {
    const changed = t.tier !== t.default_tier || t.effort !== t.default_effort;
    return `<section class="theme" aria-labelledby="theme-${t.key}">
      <div class="theme-head"><h4 id="theme-${t.key}">${esc(t.label)}</h4>
        ${changed ? `<button type="button" class="btn quiet small" data-theme="${t.key}" data-pick="" data-effort="" aria-label="${esc(t.label)} 기본값으로">기본값으로</button>` : '<span class="tag">기본값</span>'}</div>
      <p class="hint">${THEME_HELP[t.key][0]} <span class="tag${THEME_HELP[t.key][1] === "많음" ? " heavy" : ""}">사용량 ${THEME_HELP[t.key][1]}</span></p>
      <div class="theme-row"><span class="label">모델</span><div class="picks" role="group" aria-label="${esc(t.label)} 모델">
        ${a.tiers.map((m) => `<button type="button" class="pick" data-theme="${t.key}" data-pick="${m.key}" data-effort="${t.effort}" aria-pressed="${m.key === t.tier}">${esc(m.label)}</button>`).join("")}
      </div></div>
      <div class="theme-row"><span class="label">추론</span><div class="picks" role="group" aria-label="${esc(t.label)} 추론 정도">
        ${Object.entries(EFFORT).map(([key, name]) => `<button type="button" class="pick" data-theme="${t.key}" data-pick="${t.tier}" data-effort="${key}" aria-pressed="${key === t.effort}">${name}</button>`).join("")}
      </div></div>
    </section>`;
  };
  $("models-body").innerHTML = THEME_GROUPS.map(([title, keys]) => `<section class="theme-group" aria-label="${title}"><h3>${title}</h3>${keys.map((key) => card(a.themes.find((t) => t.key === key))).filter(Boolean).join("")}</section>`).join("");
  $("models-note").textContent = a.model ? `개발용 환경 변수 ALGOBLOCK_LLM_MODEL(${a.model})이 있어서, 지금은 모든 과정이 그 모델을 써요.` : "";
}

async function setTheme(theme, tier, effort) {
  const row = ACCOUNTS.themes.find((t) => t.key === theme);
  const r = await api("/api/theme", { theme, tier: tier === row.default_tier ? "" : tier, effort: effort === row.default_effort ? "" : effort });
  if (r.ok) renderAccounts(r.data);
  const now = r.ok && r.data.themes.find((t) => t.key === theme);
  $("models-note").textContent = r.ok ? `저장했어요. ${row.label}: ${now.model_label}, 추론 ${EFFORT[now.effort]}` : errorNote(r.error).text;
}

function renderAccounts(a) {
  const provider = a.keys.claude ? "Claude API 키" : a.chatgpt ? "ChatGPT 로그인" : a.keys.openai ? "OpenAI API 키" : "";
  const ready = a.client === "cli" || !!provider;
  CONN = { ready, name: a.client === "cli" ? "이 PC의 Claude Code" : provider };
  ACCOUNTS = a;
  if (!paneTimer && !paneDrag) { paneSet(a.panes || null, false); if ((a.rows ?? null) !== splitRows) splitSet(a.rows ?? null, false); } // 저장한 칸 너비·결과 높이를 첫 그림 전에(accounts를 기다린 뒤에 route()를 부른다). 같은 높이면 '결과 크게 보기'를 끄지 않는다
  if (S.view === "settings") renderModels();
  $("conn-now").textContent = keyBad ? "키 확인 필요" : a.client === "cli" ? "이 PC의 Claude Code" : provider || "AI 연결 안 됨";
  $("conn-dot").classList.toggle("off", !ready);
  $("conn-state").textContent = keyBad ? "넣은 키가 맞지 않아요. 키를 다시 넣어 주세요." : ready ? `지금 연결: ${CONN.name}` : "아직 연결하지 않았어요. 키를 넣으면 튜터를 쓸 수 있어요.";
  $("key-save").classList.toggle("primary", !ready || keyBad);
  $("conn-dot").classList.toggle("warn", keyBad);
  $("conn-now").classList.toggle("warn", keyBad);
  document.querySelector(".dev-conn").hidden = !a.dev; // 개발용 연결로 띄웠을 때만 이 칸이 있다
  document.querySelectorAll('input[name="client"]').forEach((el) => { el.checked = el.value === a.client; });
  renderScheme();
  renderDefaultLang();
  $("provider-now").textContent = provider ? `지금은 ${provider}` : "아직 없음";
  $("chatgpt-state").textContent = a.chatgpt ? "연결됨 · ChatGPT 요금제를 쓰는 중" : a.chatgpt_note || "연결 안 됨"; // 연결되지 않은 까닭(허락하지 않음, 자격 없음, 다시 로그인 필요)
  $("chatgpt-usage").hidden = !a.chatgpt;
  renderKeyRows();
  renderKeyDelete();
  renderKeyStatus();
  if (a.chatgpt) { clearInterval(loginPoll); $("chatgpt-link").hidden = true; }
  if (S.view === "code" && S.problem) render();
  if (S.view === "home" && S.homeAi !== undefined && S.homeAi !== ready) showHome(); // 홈의 연결 안내를 새로 그린다
}

/** 화면 색: 라디오를 고른 값(저장 중이면 그 값, 아니면 저장된 값)에 맞추고 화면에도 적용한다(적용 함수는 index.html 머리에 있다). */
let schemePicked = null; // 방금 고른 값. 늦게 온 /api/accounts 응답이 예전 값으로 되돌리지 못하게 응답보다 앞선다
/** 설정의 기본 언어: 처음 여는 문제의 언어. 고르면 바로 저장한다. */
function renderDefaultLang() {
  const pick = $("set-lang");
  if (!pick._filled) { pick.innerHTML = CHOICES.map((key) => `<option value="${key}">${LANG[key]}</option>`).join(""); pick._filled = true; }
  pick.value = (ACCOUNTS && ACCOUNTS.language) || "python";
}
function renderScheme() {
  const pref = schemePicked || (ACCOUNTS && ACCOUNTS.scheme) || "system";
  document.querySelectorAll('input[name="scheme"]').forEach((el) => { el.checked = el.value === pref; });
  applyScheme(pref);
}
async function chooseScheme(scheme) {
  schemePicked = scheme;
  renderScheme(); // 응답을 기다리지 않고 바로 칠한다
  const r = await accounts("/api/prefs", { scheme }, "");
  if (r.ok) say("화면 색을 바꿨어요.");
  else if (schemePicked === scheme) { schemePicked = null; renderScheme(); } // 저장하지 못했으면 저장돼 있는 값으로 되돌린다(그사이 다른 값을 골랐으면 그대로)
}

const KEY_LABEL = { claude: "Claude", openai: "OpenAI" };
const KEY_PREFIX = { claude: "sk-ant-", openai: "sk-" }; // 서버(KEY_FORM)와 같은 꼴. 저장 전에 서버가 다시 본다
const KEY_CONSOLE = { claude: "https://console.anthropic.com/settings/keys", openai: "https://platform.openai.com/api-keys" }; // 키를 받는 공식 콘솔
const keyName = () => document.querySelector('input[name="keyname"]:checked').value;
/** 지우기 확인은 누른 줄의 공급자 것만 묻는다. 줄이 다시 그려지면(키가 달라지면) 접는다. */
let keyDeleting = null;
function renderKeyDelete() {
  const name = keyDeleting, has = !!(name && ACCOUNTS && ACCOUNTS.keys_saved[name]); // 화면에서 넣은 키만 지울 수 있다(.env·환경 변수의 키는 아니다)
  if (!has) keyDeleting = null;
  $("key-delete-confirm").hidden = !has;
  if (has) $("key-delete-ask").textContent = `이 기기에 넣은 ${KEY_LABEL[name]} 키를 지울까요? 다른 키는 그대로예요.`;
}
/* ── 공급자마다 키 한 줄: 연결됨·안 됨, 끝 4자리, 마지막 확인, 다시 확인, 지우기 ── */
const KEY_RESULT = { ok: ["ok", "쓸 수 있어요"], invalid: ["error", "거절됨 · 키가 틀려요"], denied: ["warn", "권한이 부족해요 · 모델 목록을 볼 수 없어요"],
  limited: ["warn", "키는 맞아요 · 지금은 요청 한도에 걸려 있어요"], server: ["warn", "확인하지 못했어요 · 공급자 서버가 답하지 않았어요"], offline: ["warn", "확인하지 못했어요"] };
const KEY_ICON = { ok: "i-check", error: "i-x", warn: "i-warn", off: "" };
let keyRechecking = null; // 다시 확인하는 중인 공급자
const keyTime = (iso) => { const d = new Date(iso); return Number.isNaN(d.getTime()) ? "" : d.toLocaleString("ko-KR", { month: "long", day: "numeric", hour: "numeric", minute: "2-digit" }); };
function keyRowState(a, name) {
  const r = a.key_rows[name];
  if (!r.on) return ["off", "연결 안 됨"];
  if (keyBad && a.using === name) return ["error", "거절됨 · 튜터 요청에서 키가 거절됐어요"]; // 튜터를 부르다 키 오류를 받았다
  return KEY_RESULT[r.result] || ["off", "연결됨 · 아직 확인하지 않았어요"];
}
function renderKeyRows() {
  if (!ACCOUNTS || !ACCOUNTS.key_rows) return;
  const a = ACCOUNTS;
  const html = ["claude", "openai"].map((name) => {
    const r = a.key_rows[name], [kind, text] = keyRowState(a, name), working = keyRechecking === name, using = CONN.ready && a.client !== "cli" && a.using === name && r.on;
    return `<li class="key-item">
      <div class="key-item-head"><strong>${KEY_LABEL[name]} API 키</strong>${using ? '<span class="tag">지금 쓰는 중</span>' : ""}${r.tail ? `<span class="mono muted" title="키의 끝 네 글자">…${esc(r.tail)}</span>` : ""}</div>
      <p class="key-state ${kind}">${KEY_ICON[kind] ? ico(KEY_ICON[kind]) : ""}<span>${esc(working ? "확인하는 중이에요…" : text)}</span></p>
      ${r.at && !working ? `<p class="hint">마지막 확인 ${esc(keyTime(r.at))}</p>` : ""}
      ${r.on ? `<div class="key-item-acts"><button type="button" id="key-recheck-${name}" class="btn small"${keyRechecking || keyChecking ? " disabled" : ""}>다시 확인</button>${a.keys_saved[name] ? `<button type="button" id="key-del-${name}" class="btn quiet small"${keyRechecking || keyChecking ? " disabled" : ""}>지우기</button>` : '<span class="hint">.env나 환경 변수의 키예요</span>'}</div>` : ""}
    </li>`;
  }).join("");
  if ($("key-rows").dataset.sig !== html) { // 같은 줄이면 다시 그리지 않는다(ChatGPT 로그인을 기다리며 3초마다 부를 때 초점이 달아나지 않게)
    $("key-rows").dataset.sig = html;
    $("key-rows").innerHTML = html;
  }
}
function askKeyDelete(name) { keyDeleting = name; renderKeyDelete(); $("key-delete-no").focus(); }
async function recheckKey(name) {
  if (keyRechecking || keyChecking) return; // 키를 넣는 중이면 다시 확인하지 않는다(서로 기다린다)
  keyRechecking = name;
  renderKeyStatus();
  const r = await api("/api/key/check", { name });
  keyRechecking = null;
  if (r.ok) {
    renderAccounts(r.data);
    if (r.data.key_check === "invalid") KEYUI[name] = null; // 키가 틀렸다: 칸 아래의 옛 결과(쓸 수 있어요)는 걷는다
    if (ACCOUNTS.using === name && ["ok", "limited"].includes(r.data.key_check)) setKeyBad(false); // 키가 맞다고 확인됐다
    else if (ACCOUNTS.using === name && r.data.key_check === "invalid") setKeyBad(true); // 지금 쓰는 키가 거절되면 머리의 '키 확인 필요'도 따른다. 확인하지 못한 것은 그대로 둔다
    const [, text] = KEY_RESULT[r.data.key_check] || ["", "확인하지 못했어요"];
    say(`${KEY_LABEL[name]} 키를 다시 확인했어요. ${text}`);
  } else $("conn-note").textContent = errorNote(r.error).text;
  renderKeyStatus();
  const again = $(`key-recheck-${name}`);
  if (again) again.focus();
}
/* ── 키 칸의 상태: 비어 있음 → 입력 중(꼴 맞음·틀림) → 확인하는 중 → 쓸 수 있어요 / 거절됨 / 확인하지 못함. 공급자마다 마지막 결과를 따로 둔다 ── */
const KEYUI = { claude: null, openai: null }; // {kind: ok·warn·error, text, retry, raw}. raw: 그 결과를 받은 때의 입력(입력이 달라지면 그 결과는 보이지 않는다)
let keyChecking = false;
/** 입력한 키의 꼴이 맞지 않으면 까닭을, 맞으면 "". */
function keyFormBad(name, raw) {
  const v = raw.trim(), label = KEY_LABEL[name], prefix = KEY_PREFIX[name];
  if (/\s|[^\x21-\x7e]/.test(v)) return "빈칸이나 한글이 섞여 있어요. 키만 붙여 넣어 주세요.";
  if (name === "openai" && v.startsWith("sk-ant-")) return "Claude 키 같아요. 위에서 Claude 키를 골라 주세요.";
  if (!v.startsWith(prefix)) return `${label} 키는 ${prefix}로 시작해요.`;
  if (v.length > 400 || !/^[A-Za-z0-9_-]+$/.test(v)) return "키에는 영문, 숫자, -, _만 있어요.";
  return "";
}
/** 입력한 키를 보이게(true)·가리게(false). 저장하거나 공급자를 바꾸거나 창을 닫으면 가린 상태로 돌린다. */
function setKeyShown(show) {
  $("key-value").type = show ? "text" : "password";
  $("key-reveal").textContent = show ? "숨기기" : "보기";
  $("key-reveal").setAttribute("aria-pressed", String(show));
}
function renderKeyStatus() {
  const name = keyName(), label = KEY_LABEL[name], raw = $("key-value").value.trim(), box = $("key-status"), saved = KEYUI[name];
  let kind = "", icon = "", text = "", retry = false;
  if (keyChecking) text = `${label}에 키를 확인하는 중이에요…`;
  else if (saved && saved.raw === raw) ({ kind, text, retry } = saved);
  else if (!raw) text = ACCOUNTS && ACCOUNTS.keys[name] ? "키를 바꾸려면 새 키를 붙여 넣어 주세요." : "아직 키를 넣지 않았어요.";
  else { const bad = keyFormBad(name, raw); kind = bad ? "error" : "form"; text = bad || `키 꼴이 맞아요. ‘키 넣기’를 누르면 ${label}에 확인해요.`; }
  icon = keyChecking ? DOTS : kind === "ok" || kind === "form" ? ico("i-check") : kind === "error" ? ico("i-x") : kind === "warn" ? ico("i-warn") : "";
  const sig = `${name}|${keyChecking}|${kind}|${text}|${retry}`;
  if (box.dataset.sig !== sig) { // 같은 글이면 다시 그리지 않는다(글자를 칠 때마다 화면 읽기 도구가 같은 글을 읽지 않게)
    box.dataset.sig = sig;
    box.className = `note${kind === "ok" ? " ok" : kind === "error" ? " error" : kind === "warn" ? " warn" : ""}`;
    box.innerHTML = `${icon}<span>${esc(text)}</span>${retry ? '<button type="button" id="key-retry" class="btn small">다시 시도</button><button type="button" id="key-force" class="btn small">그래도 저장</button>' : ""}`;
  }
  $("key-label").textContent = `${label} API 키`; // 칸 위의 이름표와 안내는 고른 공급자를 따른다
  $("key-prefix").textContent = `${KEY_PREFIX[name]}로 시작해요.`;
  $("key-get").href = KEY_CONSOLE[name];
  $("key-get").textContent = `${label} 콘솔에서 키 받기`;
  $("key-save").disabled = keyChecking || !!keyRechecking;
  document.querySelectorAll('input[name="keyname"]').forEach((el) => { el.disabled = keyChecking; });
  renderKeyRows(); // 줄의 단추도 넣는 중·다시 확인하는 중에 같이 잠근다
}
/** 키를 넣는다: 서버가 공급자에 확인한 뒤 쓸 수 있을 때만 저장한다. 확인하지 못했을 때는 force로 그래도 저장한다. */
async function saveKey(force) {
  const name = keyName(), value = $("key-value").value;
  if (keyChecking || keyRechecking) return;
  const bad = value.trim() ? keyFormBad(name, value) : "키를 붙여 넣어 주세요.";
  if (bad) { KEYUI[name] = { kind: "error", text: bad, raw: value.trim() }; renderKeyStatus(); return void $("key-value").focus(); }
  KEYUI[name] = null;
  keyChecking = true;
  renderKeyStatus();
  const r = await api("/api/key", { name, value, ...(force ? { force: true } : {}) });
  keyChecking = false;
  if (r.ok) {
    $("key-value").value = "";
    setKeyShown(false);
    KEYUI[name] = r.data.key_check === "ok" ? { kind: "ok", text: "쓸 수 있는 키예요. 저장했어요.", raw: "" }
      : r.data.key_check === "limited" ? { kind: "warn", text: "키는 맞아요. 지금은 요청 한도에 걸려 있어요. 저장했어요.", raw: "" } // 429: 키는 맞다
      : { kind: "warn", text: "확인하지 못했지만 저장했어요. 튜터를 처음 부를 때 다시 확인해요.", raw: "" };
    renderAccounts(r.data);
  } else {
    const unverified = ["key_unverified", "key_denied"].includes(r.error.code); // 확인하지 못함·권한 없음: 다시 시도하거나 그래도 저장할 수 있다
    KEYUI[name] = { kind: unverified ? "warn" : "error", text: r.error.message || errorNote(r.error).text, retry: unverified, raw: value.trim() };
  }
  renderKeyStatus();
  if (!r.ok) ($("key-retry") || $("key-value")).focus();
}

async function deleteKey() {
  const name = keyDeleting;
  if (!name) return;
  $("key-delete-yes").disabled = $("key-delete-no").disabled = true; // 요청 중에는 다시 누르지 못하게
  const r = await accounts("/api/key/delete", { name }, `${KEY_LABEL[name]} 키를 지웠어요.`);
  $("key-delete-yes").disabled = $("key-delete-no").disabled = false;
  keyDeleting = null;
  if (r.ok) { KEYUI[name] = null; renderKeyStatus(); }
  renderKeyDelete();
  if (r.ok && ACCOUNTS.keys[name]) $("conn-note").textContent = `${KEY_LABEL[name]} 키를 지웠어요. 그래도 .env나 환경 변수에 키가 있어 계속 연결돼 있어요.`;
  $("key-value").focus();
}

async function accounts(path, body, done) {
  const r = await api(path || "/api/accounts", body);
  if (r.ok) renderAccounts(r.data);
  if (path) $("conn-note").textContent = r.ok ? done : errorNote(r.error).text;
  if (r.ok && $("tour").open) renderTour();
  return r;
}

/* ── 처음 안내: 여섯 장. 장마다 글과 단추만 바꾼다. 연결 없이도 풀 수 있다는 것부터 말한다.
   그림은 움직이는 데모(stageshow/에서 미리 빌드한 tour-demos.js, React)이고, 안내를 처음 열 때만 불러온다.
   못 불러오면 index.html의 정적 그림이 그대로 보인다 ── */
const TOUR = [
  ["홈에서 시작해요", "홈 맨 위의 ‘오늘 할 일’이 지금 풀 문제 하나를 보여 줘요. 단추를 누르면 문제가 열려요. 풀다 보면 홈에 준비도와 더 공부할 주제가 쌓여요. 문제 목록, 내 문제 넣기, 학습 보고서는 위의 탭에서 열어요. AI를 연결하지 않아도 풀고 바로 채점받을 수 있어요."],
  ["어떻게 풀지 골라요", "문제를 열면 오른쪽 위의 탭에서 푸는 방식을 골라요. 처음은 ‘혼자 풀기’예요. 튜터 없이 풀고 막히면 힌트를 봐요. ‘튜터의 질문으로’는 답 대신 질문만 하고, ‘튜터와 차례로’는 풀이를 블록으로 나눠 하나씩 열어 줘요. 튜터 탭은 누르면 바로 시작해요. 탭 옆의 ⓘ를 누르면 자세한 설명이 나와요."],
  ["결과 바로 아래에 다음 할 일", "제출하면 결과 아래에 할 일이 하나 나와요. 틀리면 ‘틀린 곳 같이 찾기’나 ‘풀이 힌트 보기’, 통과하면 ‘다음 문제’예요. 통과한 문제는 실전 신호가 열려 비슷한 문제를 알아보는 눈을 길러요."],
  ["내 문제 넣기는 한 화면", "글을 붙여 넣거나 사진·PDF를 넣으면 제목과 입출력 예를 스스로 채워요. 문제와 예시를 나눠 보여 주니 확인하고 등록하면 돼요. 등록한 문제도 같은 방식으로 채점해요."],
  ["학습 보고서로 약한 곳을 찾아요", "제출 기록에서 강한 주제와 더 공부할 주제를 모아 보여 주고, 더 공부할 문제를 바로 열어 줘요. ‘틀린 곳 같이 찾기’를 쓰면 되풀이한 실수도 모아 줘요."],
  ["AI 연결은 선택이에요", "튜터는 언어 모델로 움직여요. 쓰려면 오른쪽 위 ‘설정’의 ‘AI 연결’에서 Claude나 OpenAI 키를 넣거나 ChatGPT로 로그인해요. 키는 이 기기에만 저장해요."],
];
let tourAt = 0;
let tourDemos = null; // 데모 묶음을 불러오는 약속(한 번만 부른다). 실패하면 null로 풀린다
let tourShown = ""; // 지금 데모로 틀고 있는 장과 연결("장:연결"). 같으면 다시 올리지 않는다
let tourRun = 0; // 안내를 열고 닫을 때마다 늘린다. 불러오기가 끝났을 때 그사이 닫혔거나 다시 열렸으면 데모를 올리지 않는다

function loadTourDemos() {
  tourDemos ||= new Promise((done) => {
    const css = Object.assign(document.createElement("link"), { rel: "stylesheet", href: "tour-demos.css" });
    const js = Object.assign(document.createElement("script"), { src: "tour-demos.js" });
    let left = 2;
    const loaded = () => { if (--left === 0) done(window.AlgoBlockTourDemos || null); };
    css.onload = js.onload = loaded;
    css.onerror = js.onerror = () => done(null);
    document.head.append(css, js);
  });
  return tourDemos;
}

async function playTourDemo() {
  const run = tourRun, at = tourAt;
  const demos = await loadTourDemos();
  const conn = CONN.ready ? CONN.name : "", shown = `${at}:${conn}`; // 연결이 바뀌면 그림도 새 연결로 다시 올린다(글의 끝 문장과 그림의 상태가 같게)
  if (!demos || !$("tour").open || run !== tourRun || at !== tourAt || tourShown === shown) return; // 기다리는 사이 닫았거나 장을 넘겼다
  if (!demos.has || !demos.has(tourAt)) { tourShown = ""; $("tour-art").classList.remove("live"); return void demos.clear($("tour-live")); } // 이 장은 정적 그림(새 화면)
  tourShown = shown;
  $("tour-art").classList.add("live");
  demos.show($("tour-live"), tourAt, { conn });
}

function renderTour() {
  const last = tourAt === TOUR.length - 1;
  document.querySelectorAll(".tour-scene").forEach((el) => { el.hidden = Number(el.dataset.scene) !== tourAt; });
  $("tour-count").textContent = `${tourAt + 1} / ${TOUR.length}`;
  $("tour-title").textContent = TOUR[tourAt][0];
  $("tour-body").textContent = TOUR[tourAt][1] + (!last ? "" : CONN.ready ? ` 지금은 ‘${CONN.name}’ 연결을 쓰고 있어요.` : " 지금은 연결 없이 시작해요. 나중에 언제든 연결할 수 있어요.");
  $("tour-dot").classList.toggle("off", !CONN.ready);
  $("tour-conn").textContent = CONN.ready ? "연결됨" : "AI 연결 안 됨";
  $("tour-dots").innerHTML = TOUR.map((_, i) => `<i${i === tourAt ? ' class="on"' : ""}></i>`).join("");
  $("tour-prev").hidden = tourAt === 0;
  $("tour-skip").textContent = last ? (CONN.ready ? "닫기" : "연결하기") : "건너뛰기"; // 마지막 장에도 닫는 길이 있다
  $("tour-next").textContent = last ? "시작하기" : "다음";
  if ($("tour").open) playTourDemo();
}

function openTour() {
  const tour = $("tour");
  tourAt = 0;
  tourRun += 1;
  renderTour();
  if (!tour.open) tour.showModal ? tour.showModal() : tour.setAttribute("open", "");
  playTourDemo();
  $("tour-title").focus();
}

function closeTour() {
  const tour = $("tour");
  stopTourDemo();
  tour.close ? tour.close() : (tour.removeAttribute("open"), api("/api/tour"));
}

function stopTourDemo() { // 닫으면 올린 데모를 반드시 내린다(뒤에서 돌지 않게). Esc로 닫으면 close 이벤트가 부른다
  tourRun += 1;
  tourShown = "";
  $("tour-art").classList.remove("live");
  if (window.AlgoBlockTourDemos) window.AlgoBlockTourDemos.clear($("tour-live"));
}

async function tourStep(by) {
  if (tourAt + by >= TOUR.length) { // 마지막 장의 단추: 홈(입구 셋)으로 간다
    closeTour();
    return void (location.hash = "#/list");
  }
  tourAt = Math.max(0, tourAt + by);
  renderTour();
  $("tour-title").focus();
}

/* ── 업데이트: 새 버전 알림 → 받기(진행 %) → 다시 시작해 바꾸기. 확인·받기·검증·바꾸기는 서버(updater.py)가 한다 ── */
let UPD = null; // 마지막으로 받은 업데이트 상태
let updPoll = null;
const UPD_BUSY = ["downloading", "installing", "restarting"];
async function updAct(action, extra) {
  const r = await api("/api/update", { action, ...extra });
  if (r.ok) renderUpdate(r.data);
  else if (!(UPD && UPD.state === "restarting")) $("upd-msg").textContent = errorNote(r.error).text; // 다시 켜는 중에 끊긴 것은 알리지 않는다
  return r;
}
function renderUpdate(u) {
  UPD = u;
  const v = u.latest && u.latest.version;
  const busy = UPD_BUSY.includes(u.state);
  const top = $("upd-open");
  top.hidden = !(v && (busy || u.state === "ready" || v !== u.skip)); // 건너뛴 버전은 막대에 띄우지 않는다('지금 확인'으로는 연다)
  top.textContent = u.state === "downloading" ? `업데이트 받는 중 ${u.progress}%` : u.state === "ready" && u.can_install ? "다시 시작해 업데이트" : busy ? "업데이트하는 중" : `새 버전 ${v} · 업데이트`;
  $("set-ver").textContent = `지금 버전 ${u.current}`;
  $("upd-now").textContent = `지금 버전 ${u.current}` + (v ? ` · 새 버전이 나왔어요(${v})` : u.state === "latest" ? " · 최신 버전이에요" : "");
  $("upd-auto").checked = u.auto;
  $("upd-title").textContent = v ? `새 버전 ${v}` : "업데이트";
  $("upd-sub").textContent = `지금 쓰는 버전: ${u.current}`;
  const actions = (...buttons) => `<div class="upd-actions">${buttons.join("")}</div>`;
  let body;
  if (!v) body = "<p>지금이 최신 버전이에요.</p>";
  else if (!u.frozen) body = "<p>소스에서 실행 중이라 여기서 바꾸지 않아요. 저장소에서 git으로 새 버전을 받아 주세요(<code>git pull</code>).</p>";
  else if (!u.latest.asset) body = "<p>이 버전에는 이 기기에 맞는 설치 파일이 없어요.</p>";
  else if (u.state === "downloading") body = `<p>내려받는 중이에요 · ${u.progress}%</p><progress max="100" value="${u.progress}" aria-label="내려받기"></progress>`;
  else if (u.state === "installing") body = "<p>새 버전으로 바꾸는 중이에요. 곧 앱이 꺼졌다가 다시 켜져요.</p>";
  else if (u.state === "restarting") body = "<p>앱을 다시 켜는 중이에요.</p>";
  else if (u.state === "ready" && u.can_install) body = "<p>내려받고 파일이 맞는지 확인했어요. 다시 시작하면 새 버전으로 바뀌어요. 쓰던 코드는 저장하고 끝내요.</p>" + actions('<button type="button" id="upd-install" class="btn primary">다시 시작해 업데이트</button>');
  else if (u.state === "ready") body = `<p>받은 파일: <code>${esc(u.file)}</code></p>` + actions('<button type="button" id="upd-reveal" class="btn">파일 위치 열기</button>');
  else body = `<p>새 버전을 내려받아 바꿀 수 있어요(${Math.max(1, Math.round(u.latest.size / 1048576))}MB).</p>`
    + actions(`<button type="button" id="upd-get" class="btn primary">${u.state === "failed" ? "다시 받기" : "내려받기"}</button>`, v !== u.skip ? '<button type="button" id="upd-skip" class="btn quiet">이 버전 건너뛰기</button>' : "");
  if (v) body += `<p><a class="link" href="${esc(u.latest.notes)}" target="_blank" rel="noopener">바뀐 점 보기</a></p>`;
  $("upd-body").innerHTML = body;
  if ($("upd-msg").textContent !== (u.message || "")) $("upd-msg").textContent = u.message || "";
  clearTimeout(updPoll);
  if (busy) updPoll = setTimeout(() => updAct("status"), 1000);
}
function openUpdate() {
  const box = $("upd");
  if (!box.open) box.showModal ? box.showModal() : box.setAttribute("open", "");
  $("upd-title").focus();
}
const closeUpdate = () => { $("upd").close ? $("upd").close() : $("upd").removeAttribute("open"); };

/** 설정의 AI 연결로 간다(연결하기 단추, 마지막 안내 장). */
const openConn = () => { location.hash = "#/settings/ai"; };

async function chatgptLogin() {
  const r = await api("/api/chatgpt/login");
  if (!r.ok) return void ($("conn-note").textContent = errorNote(r.error).text);
  $("chatgpt-link").href = r.data.url;
  $("chatgpt-link").hidden = false;
  $("conn-note").textContent = "‘브라우저에서 로그인 열기’를 눌러 로그인하고 허락하면 여기에 연결됨으로 바뀌어요.";
  clearInterval(loginPoll);
  let left = 100; // 로그인 창구는 5분 열려 있다
  loginPoll = setInterval(() => { if (--left < 0 || S.view !== "settings") clearInterval(loginPoll); else accounts(); }, 3000);
}

/* ── 글상자: Tab 들여쓰기, Enter 때 들여쓰기 잇기 ── */
// 들여쓰기 한 단계: 그 줄이 탭으로 들여 쓰였으면(줄이 들여 쓰이지 않았으면 탭으로 들여 쓴 줄이 있는 파일이면) 탭 하나, 아니면 공백 4칸
const indentUnit = (ta, line) => (/^\t/.test(line) || (!/^\s/.test(line) && /^\t/m.test(ta.value)) ? "\t" : "    ");
function codeKeys(e) {
  const ta = e.target;
  if (e.isComposing || e.ctrlKey || e.metaKey || e.altKey || ta.readOnly) return;
  if (e.key === "Shift") return; // Shift를 먼저 누르는 것만으로 Esc 표시가 지워져 Esc 뒤 Shift+Tab이 막혔다
  if (e.key === "Escape") return void (ta._tabOut = true); // Esc 다음 Tab은 다음 칸으로 간다(키보드로 빠져나가는 길)
  const at = ta.selectionStart, lineStart = ta.value.lastIndexOf("\n", at - 1) + 1;
  const line = ta.value.slice(lineStart, (ta.value.indexOf("\n", at) + 1 || ta.value.length + 1) - 1), unit = indentUnit(ta, line);
  if (e.key === "Tab") {
    if (ta._tabOut) return void (ta._tabOut = false);
    e.preventDefault();
    if (!e.shiftKey) ta.setRangeText(unit, at, ta.selectionEnd, "end");
    else {
      const lead = /^(\t| {1,4})/.exec(line);
      if (lead) { ta.setRangeText("", lineStart, lineStart + lead[0].length, "start"); ta.selectionStart = ta.selectionEnd = Math.max(lineStart, at - lead[0].length); }
    }
  } else if (e.key === "Enter" && !e.shiftKey) {
    e.preventDefault();
    const before = ta.value.slice(lineStart, at);
    ta.setRangeText("\n" + /^\s*/.exec(before)[0] + (/[{([:]\s*$/.test(before) ? unit : ""), at, ta.selectionEnd, "end"); // 여는 괄호·콜론 다음 줄은 한 단계 더
  } else if (e.key === "Backspace" && ta.selectionStart === ta.selectionEnd && / $/.test(ta.value.slice(0, at)) && !/[^ \t]/.test(ta.value.slice(lineStart, at))) {
    // 줄 앞 공백 안(또는 바로 뒤)의 Backspace: 한 칸이 아니라 이전 들여쓰기 자리까지. 폭은 이 파일에서 가장 얕은 들여쓰기(없으면 4). 탭 뒤의 공백은 탭 다음부터 센다
    e.preventDefault();
    const start = lineStart + ta.value.slice(lineStart, at).lastIndexOf("\t") + 1, rows = ta.value.split("\n");
    const here = ta.value.slice(0, lineStart).split("\n").length - 1;
    const widths = rows.filter((x, i) => i !== here && x.trim()).map((x) => /^ */.exec(x)[0].length).filter((n) => n > 0);
    const step = widths.length ? Math.min(...widths) : 4;
    ta.setRangeText("", start + Math.floor((at - start - 1) / step) * step, at, "end");
  } else {
    return void (ta._tabOut = false);
  }
  ta._tabOut = false;
  ta.dispatchEvent(new Event("input", { bubbles: true }));
}

function grow(ta) {
  ta.style.height = "auto";
  ta.style.height = `${Math.min(ta.scrollHeight + 2, 240)}px`;
}

/* ── 칸 너비: 칸 사이 경계(.sep)를 끌거나 글쇠로 옮긴다. 세 칸의 몫(합 100)을 서버에 적어 다시 켜도 남는다 ── */
const PANE = ["problem", "code", "tutor"], PANE_NAME = ["문제", "코드"];
const PANE_DEFAULT = [25.83, 37.75, 36.42]; // 저장한 값이 없을 때의 몫. CSS 기본(0.78 : 1.14 : 1.1)과 같은 비율
let paneShares = null; // 문제·코드·튜터 칸의 몫. null이면 CSS 기본 배치
let paneTimer = null, paneDrag = null;
const paneWidth = (i) => $(`pane-${PANE[i]}`).getBoundingClientRect().width;
const paneMin = (i) => parseFloat(getComputedStyle($("panes")).getPropertyValue(`--min-${PANE[i]}`)); // 최소 너비는 CSS의 한 곳(--min-*)에서 읽는다
const narrowPanes = () => matchMedia("(max-width: 1079px)").matches; // 문제 칸이 위 띠가 되어 코드·튜터 둘만 나뉜다

/** 경계 하나가 가르는 두 칸의 지금 모습: 왼쪽 칸 번호, 오른쪽 몫(혼자 풀기에서는 코드와 튜터가 한 몫), 몫, 두 칸 너비의 합(px), 최소 너비 */
function paneBase(sep) {
  const left = sep.id === "sep-problem" ? 0 : 1, classes = $("panes").classList, railed = classes.contains("railed");
  const width = PANE.map((_, i) => paneWidth(i));
  let shares = (paneShares || PANE_DEFAULT).slice();
  if (!railed && !classes.contains("folded") && !narrowPanes()) { // 세 칸이 모두 몫으로 나뉠 때는 보이는 너비에서 다시 잡는다(최소 너비에 걸린 채 시작해도 손잡이가 포인터를 따라오게)
    const total = width[0] + width[1] + width[2];
    shares = [round2(100 * width[0] / total), round2(100 * width[1] / total)];
    shares.push(round2(100 - shares[0] - shares[1]));
  }
  const right = left === 0 && railed ? [1, 2] : [left + 1];
  return { left, right, shares, from: width[left], span: width[left] + width[left + 1], min: [paneMin(left), paneMin(left + 1)], sum: shares[left] + right.reduce((n, i) => n + shares[i], 0) };
}

/* pane-pure:start (DOM을 읽지 않는 계산. test_server.py가 이 둘레를 떼어 서버가 받는 범위와 맞는지 본다) */
const round2 = (x) => Math.round(x * 100) / 100;

/** 세 몫을 서버가 받는 범위(각각 5에서 90, 합 100)로 맞춘다. 범위 밖으로 나간 만큼은 keep(끈 칸)이 아닌 칸이 여유가 큰 쪽부터 받는다 */
function paneFit(shares, keep) {
  const out = shares.map((x) => Math.min(90, Math.max(5, x)));
  let diff = 100 - out[0] - out[1] - out[2];
  const order = [0, 1, 2].filter((i) => i !== keep).sort((a, b) => (diff > 0 ? out[a] - out[b] : out[b] - out[a]));
  order.push(keep);
  for (const i of order) {
    const step = Math.min(90, Math.max(5, out[i] + diff)) - out[i];
    out[i] += step;
    diff -= step;
  }
  const fit = out.map(round2), room = fit.map((x) => Math.min(x - 5, 90 - x));
  const at = room.indexOf(Math.max(...room)); // 반올림 오차는 여유가 가장 큰 칸이 받는다
  fit[at] = round2(fit[at] + 100 - fit[0] - fit[1] - fit[2]);
  return fit;
}

/** 왼쪽 칸을 want(px)로 옮긴 몫을 돌려준다. 두 칸의 최소 너비 밖으로는 가지 않는다. 두 칸 밖의 몫은 되도록 그대로다 */
function paneNext(b, want) {
  const left = Math.min(Math.max(want, b.min[0]), Math.max(b.min[0], b.span - b.min[1]));
  const next = b.shares.slice(), mine = round2(b.sum * left / b.span), rest = b.sum - mine;
  next[b.left] = mine;
  if (b.right.length === 1) next[b.right[0]] = rest;
  else { next[1] = rest * b.shares[1] / (b.shares[1] + b.shares[2]); next[2] = rest - next[1]; }
  return paneFit(next, b.left);
}
/* pane-pure:end */

function paneMove(b, want, save) {
  paneSet(paneNext(b, want), save);
}

/** 몫을 화면에 적는다(null이면 기본). save가 참이면 잠깐 뒤 서버에 한 번 적는다 */
function paneSet(shares, save) {
  paneShares = shares;
  const style = $("panes").style, now = shares && { problem: shares[0], code: shares[1], tutor: shares[2], "code-wide": round2(shares[1] + shares[2]) };
  for (const name of [...PANE, "code-wide"]) now ? style.setProperty(`--col-${name}`, `${now[name]}fr`) : style.removeProperty(`--col-${name}`);
  $("panes-reset").hidden = !shares;
  paneAria();
  if (!save) return;
  clearTimeout(paneTimer);
  paneTimer = setTimeout(paneSave, 400);
}

async function paneSave() {
  clearTimeout(paneTimer);
  paneTimer = null;
  const r = await api("/api/prefs", { panes: paneShares, rows: splitRows });
  if (!r.ok) return say(errorNote(r.error).text);
  if (ACCOUNTS) Object.assign(ACCOUNTS, { panes: r.data.panes, rows: r.data.rows }); // 연결 상태가 바뀌어 다시 그려도 저장한 값으로 그린다
}

function paneReset() {
  paneSet(null, true);
  say("칸 너비를 기본으로 돌렸어요.");
}

/** 손잡이의 값(왼쪽 칸이 두 칸의 합에서 차지하는 %)을 읽어 주는 도구에 알린다 */
function paneAria() {
  for (const sep of document.querySelectorAll(".sep")) {
    if (!sep.getClientRects().length) continue;
    const b = paneBase(sep), pct = (px) => Math.round(100 * px / b.span), now = pct(b.from);
    sep.setAttribute("aria-valuenow", now);
    sep.setAttribute("aria-valuemin", pct(b.min[0]));
    sep.setAttribute("aria-valuemax", pct(Math.max(b.min[0], b.span - b.min[1])));
    sep.setAttribute("aria-valuetext", `${PANE_NAME[b.left]} 칸 ${now}%`);
  }
}

function paneKey(e) {
  if (e.ctrlKey || e.metaKey || e.altKey) return false;
  const b = paneBase(e.target), step = e.shiftKey ? 96 : 24;
  const want = { ArrowLeft: b.from - step, ArrowRight: b.from + step, Home: 0, End: Infinity }[e.key];
  if (want === undefined) return false; // 다루지 않는 키(Esc 등)는 다른 곳으로 넘긴다
  e.preventDefault();
  paneMove(b, want, true);
  return true;
}

/* ── 결과 높이: 코드 칸 안에서 위(블록·편집기)와 결과 사이 손잡이(#sep-result)를 끌거나 글쇠로 옮긴다. 결과 칸의 몫(15~85)을 서버에 적어 다시 켜도 남는다 ── */
let splitRows = null, splitBig = false; // 결과 칸의 몫(null이면 CSS 기본), '결과 크게 보기'를 켰는가(저장하지 않는다)
/** 위와 결과의 지금 모습: 두 칸이 몫으로 나누는 높이(px), 결과 높이, 최소 높이(CSS의 min-height). 결과 칸의 안쪽 여백은 몫 밖이라 뺀다(빼지 않으면 끄는 손잡이가 포인터에서 밀린다) */
function splitBase() {
  const top = $("code-main"), box = $("result"), h = (el) => el.getBoundingClientRect().height, css = getComputedStyle(box);
  const pad = parseFloat(css.paddingTop) + parseFloat(css.paddingBottom) + parseFloat(css.borderTopWidth) + parseFloat(css.borderBottomWidth);
  return { span: h(top) + h(box) - pad, from: h(box) - pad, min: [parseFloat(getComputedStyle(top).minHeight) || 0, 0] };
}

/* split-pure:start 결과 높이 계산(DOM을 읽지 않는다. test_server.py가 이 둘레를 떼어 서버가 받는 범위와 맞는지 본다) */
/** 결과를 want(px)로 키운 몫(%)을 돌려준다. 두 칸의 최소 높이 밖으로는 가지 않고, 서버가 받는 15~85 안에 둔다 */
function splitNext(b, want) {
  const px = Math.min(Math.max(Number(want) || 0, b.min[1]), Math.max(b.min[1], b.span - b.min[0]));
  return b.span > 0 ? Math.min(85, Math.max(15, Math.round(10000 * px / b.span) / 100)) : 40;
}
/* split-pure:end */

/** 몫을 화면에 적는다(null이면 기본). save가 참이면 잠깐 뒤 칸 너비와 함께 서버에 한 번 적는다 */
function splitSet(rows, save) {
  splitRows = rows;
  splitBig = false;
  splitShow();
  if (!save) return;
  clearTimeout(paneTimer);
  paneTimer = setTimeout(paneSave, 400);
}

function splitShow() {
  const rows = splitBig ? 85 : splitRows;
  $("result").style.flexGrow = rows ?? "";
  $("code-main").style.flexGrow = rows == null ? "" : 100 - rows;
  $("result-big").textContent = splitBig ? "결과 원래 크기로" : "결과 크게 보기";
  splitAria();
}

function splitReset() {
  splitSet(null, true);
  say("결과 칸 높이를 기본으로 돌렸어요.");
}

/** 손잡이의 값(위 칸이 두 칸의 합에서 차지하는 %)을 읽어 주는 도구에 알린다. Home은 위로(결과가 가장 크게), End는 아래로 */
function splitAria() {
  const sep = $("sep-result");
  if (!sep.getClientRects().length) return;
  const b = splitBase(), now = Math.round(100 * b.from / b.span);
  sep.setAttribute("aria-valuenow", 100 - now);
  sep.setAttribute("aria-valuemin", Math.round(100 - splitNext(b, Infinity)));
  sep.setAttribute("aria-valuemax", Math.round(100 - splitNext(b, 0)));
  sep.setAttribute("aria-valuetext", `결과 칸 ${now}%`);
}

function splitKey(e) {
  if (e.ctrlKey || e.metaKey || e.altKey) return false;
  const b = splitBase(), step = e.shiftKey ? 96 : 24;
  const want = { ArrowUp: b.from + step, ArrowDown: b.from - step, Home: Infinity, End: 0 }[e.key];
  if (want === undefined) return false; // 다루지 않는 키(Esc 등)는 다른 곳으로 넘긴다
  e.preventDefault();
  splitSet(splitNext(b, want), true);
  return true;
}

/** 끌기를 마친다. cancel이면 끌기 전으로 되돌린다(Esc·포인터를 빼앗길 때) */
function paneEnd(e, cancel) {
  const d = paneDrag;
  if (!d || (e.pointerId !== undefined && e.pointerId !== d.id)) return;
  paneDrag = null;
  cancelAnimationFrame(d.frame);
  d.sep.classList.remove("dragging");
  document.body.classList.remove("resizing", "rows");
  try { d.sep.releasePointerCapture(d.id); } catch { /* 이미 놓았다 */ }
  if (cancel) return d.undo();
  if (!d.moved) return; // 누르기만 했다(두 번 누르기의 첫 번째 같은)
  if (e[d.axis] === d.x) return d.undo(); // 처음 자리로 돌아와 놓았다. 프레임에 적힌 값을 걷는다
  d.move(e[d.axis] - d.x, true);
}

document.addEventListener("pointerdown", (e) => {
  const sep = e.target.closest && e.target.closest(".sep, .sep-row");
  if (!sep || e.button !== 0 || paneDrag) return;
  e.preventDefault(); // 글자 선택이 시작되지 않게
  sep.focus();
  sep.setPointerCapture(e.pointerId);
  const rows = sep.id === "sep-result", axis = rows ? "clientY" : "clientX";
  let move, undo;
  if (rows) { // 위로 끌면 결과가 커진다
    const base = splitBase(), before = splitRows, big = splitBig;
    move = (delta, save) => splitSet(splitNext(base, base.from - delta), save);
    undo = () => { splitSet(before, false); splitBig = big; splitShow(); };
  } else {
    const base = paneBase(sep), before = paneShares && paneShares.slice();
    move = (delta, save) => paneMove(base, base.from + delta, save);
    undo = () => paneSet(before, false);
  }
  paneDrag = { sep, id: e.pointerId, axis, x: e[axis], move, undo, frame: 0 };
  sep.classList.add("dragging");
  document.body.classList.add("resizing");
  if (rows) document.body.classList.add("rows");
});
document.addEventListener("pointermove", (e) => {
  const d = paneDrag;
  if (!d || e.pointerId !== d.id) return;
  d.at = e[d.axis];
  d.moved = true;
  if (!d.frame) d.frame = requestAnimationFrame(() => { d.frame = 0; d.move(d.at - d.x, false); }); // 한 프레임에 한 번
});
document.addEventListener("pointerup", (e) => paneEnd(e, false));
document.addEventListener("pointercancel", (e) => paneEnd(e, true));
document.addEventListener("dblclick", (e) => { const sep = e.target.closest && e.target.closest(".sep, .sep-row"); if (sep) sep.id === "sep-result" ? splitReset() : paneReset(); });
new ResizeObserver(paneAria).observe($("panes")); // 창이 바뀌거나 칸이 접히고 펴져도 값이 맞게
for (const name of PANE) new ResizeObserver(paneAria).observe($(`pane-${name}`));
new ResizeObserver(splitAria).observe($("code-main")); // 결과가 열리고 닫히거나 창 높이가 바뀌어도

/* ── 이벤트 ── */
document.addEventListener("click", (e) => {
  const el = e.target.closest("button");
  if (!el || el.disabled) return;
  if (el.getAttribute("aria-disabled") === "true") return e.preventDefault(); // 기다리는 중의 단추(초점은 그대로 둔다)
  if (e.isTrusted) perfPress(e, el.dataset.way ? "tab_to_change_ms" : /send$/.test(el.id) ? "send_to_clear_ms" : "press_to_paint_ms"); // Enter로 보낸 것은 keydown에서 잰다
  if (el.dataset.langFilter !== undefined) { // 등록한 문제를 언어로 거른다(화면에서만)
    LIST_LANG = el.dataset.langFilter;
    document.querySelectorAll("#list-body [data-lang]").forEach((li) => { li.hidden = !!LIST_LANG && li.dataset.lang !== LIST_LANG; });
    return void document.querySelectorAll("[data-lang-filter]").forEach((b) => b.setAttribute("aria-pressed", String(b.dataset.langFilter === LIST_LANG)));
  }
  if (el.dataset.copy !== undefined) return void copyCode(el);
  if (el.dataset.gotoBlock) return void gotoBlock(Number(el.dataset.gotoBlock));
  if (el.dataset.hintBlock) return void loadHints(false, Number(el.dataset.hintBlock));
  if (el.dataset.act) { // 튜터 말의 단추: 블록 칸의 같은 단추와 같은 처리기를 부른다(묻는 말과 확인 결과는 블록 칸에 보인다)
    const b = S.session.blocks[Number(el.dataset.actBlock)];
    if (el.dataset.act === "run") return void composeRun();
    if (!b) return;
    S.codeTab = "blocks";
    return void (el.dataset.act === "skip" ? skipBlock(b.id) : askFill(b.id));
  }
  if (el.dataset.fill) return void askFill(el.dataset.fill);
  if (el.dataset.fillYes) { S.fillAsk = null; return void fillBlock(el.dataset.fillYes); }
  if (el.dataset.fillNo) { S.fillAsk = null; render(); return void document.querySelector(`[data-fill="${CSS.escape(el.dataset.fillNo)}"]`).focus(); }
  if (el.dataset.check) return void checkBlock(el.dataset.check);
  if (el.dataset.skip) return void skipBlock(el.dataset.skip);
  if (el.dataset.own) { // 의자는 찾지 않은 뒤 블록의 이름이 보이니 먼저 묻는다('이 블록 채우기'와 같다)
    if (S.talk !== "chair" || S.session.open_count >= S.session.blocks.length) return void skipBlock(el.dataset.own, true);
    S.ownAsk = el.dataset.own;
    render();
    return void document.querySelector(`[data-own-no="${CSS.escape(S.ownAsk)}"]`).focus();
  }
  if (el.dataset.ownYes) { S.ownAsk = null; return void skipBlock(el.dataset.ownYes, true); }
  if (el.dataset.ownNo) { S.ownAsk = null; render(); return void document.querySelector(`[data-own="${CSS.escape(el.dataset.ownNo)}"]`).focus(); }
  if (el.hasAttribute("data-own-off")) return void ownWayOff();
  if (el.dataset.theme) return void setTheme(el.dataset.theme, el.dataset.pick, el.dataset.effort);
  if (el.closest("#more .more-menu") && el.id !== "reset") $("more").open = false; // 더 보기에서 고르면 닫는다. 처음부터의 물음만 그 단추 자리에서 묻는다
  if (el.dataset.wayInfo) { // ⓘ: 눌러 펴고 접는다. 한 번에 하나만 펴지고, 초점은 그 ⓘ에 남는다
    S.wayInfo = S.wayInfo === el.dataset.wayInfo ? null : el.dataset.wayInfo;
    render();
    return void document.querySelector(`[data-way-info="${el.dataset.wayInfo}"]`).focus();
  }
  if (el.dataset.way) return void setMode(el.dataset.way, true); // 방식 탭: 누르면 바로 바뀐다(초점은 탭에 남는다). 튜터 방식에 대화가 없으면 바로 시작한다
  if (el.dataset.soloOpen || el.dataset.solo) { S.soloOpen = el.dataset.soloOpen || el.dataset.solo; render(); return void $(`solo-tab-${S.soloOpen}`).focus(); }
  if (el.dataset.tab) { S.keptNote = false; if (!setCodeTab(el.dataset.tab, "tab")) render(); return; }
  if (el.dataset.fileDrop) { // 한 장을 빼도 나머지는 남는다
    const i = Number(el.dataset.fileDrop), [gone] = FILES.splice(i, 1);
    if (gone.file) URL.revokeObjectURL(gone.url);
    filesTouched = true;
    filesRead = false; // 목록이 바뀌었으니 다시 읽을 수 있다
    renderFiles();
    return void ($("file-list").querySelectorAll("button")[Math.min(i, FILES.length - 1)] || $("drop")).focus();
  }
  if (el.dataset.asset) return void openAsset(Number(el.dataset.asset));
  if (el.dataset.doubtPage) { // 확인이 필요한 곳의 장을 원본 칸에서 보인다(잠깐 테두리로 짚는다)
    const page = $(`page-${el.dataset.doubtPage}`);
    if (!page) return;
    $("originals").scrollIntoView({ block: "nearest" }); // 좁은 창에서는 원본 칸이 글 칸 아래에 있다
    $("originals").scrollTop = page.offsetTop - 8;
    $("originals").querySelectorAll(".flash").forEach((x) => x.classList.remove("flash"));
    void page.offsetWidth; // 다시 누르면 다시 짚는다
    page.classList.add("flash");
    clearTimeout(page._flash);
    page._flash = setTimeout(() => page.classList.remove("flash"), 1600);
    return void page.focus({ preventScroll: true });
  }
  if (el.dataset.noiseRestore !== undefined) { // 문제 밖으로 본 줄을 되돌려 남기거나 다시 뺀다. 다시 그린 뒤 같은 자리의 단추로
    const line = el.dataset.noiseRestore, at = [...$("noise-lines").querySelectorAll("[data-noise-restore]")].indexOf(el);
    KEEP.has(line) ? KEEP.delete(line) : KEEP.add(line);
    renderDetect();
    syncForm();
    return void $("noise-lines").querySelectorAll("[data-noise-restore]")[at].focus();
  }
  if (el.dataset.caseClear) { // 비운 뒤 그 줄의 넣을 값 칸으로
    const inputs = caseCells(el.parentElement);
    inputs.forEach((x) => { if (x.type === "checkbox") x.checked = false; else x.value = ""; });
    showCall(inputs[0]);
    TOUCHED.add("cases");
    syncForm();
    markTableDiff();
    return void inputs[0].focus();
  }
  const actions = {
    "tags-open": () => { S.tagsOpen = true; render(); $("p-badges").focus(); }, // 연 것은 화면에서만(도움으로 세지 않는다)
    "explain-start": startMode, "start-again": () => { S.note.start = null; S.tried = null; maybeStart(); }, "submit": submitCode, "run": () => judgeCode(true), "run-own-go": () => judgeCode(true, $("run-input").value),
    "run-fill": () => { $("run-input").value = S.problem.examples[0].input; $("run-input").focus(); }, // 첫 예시의 입력을 한 번에 채운다
    "solo-open": () => loadSolution(false), "solo-force": () => { S.solo.ask = true; render(); $("solo-force-no").focus(); },
    "solo-force-no": () => { S.solo.ask = false; render(); }, "solo-force-yes": () => loadSolution(true),
    "result-tutor-hint": tutorHint,
    "result-hint": () => { S.soloOpen = "hint"; setMode("solo"); }, // 결과의 힌트는 오른쪽 칸에 블록 목차로 열린다(막힌 블록을 고른다)
    "result-learn": async () => { if (!S.solo.sol) await loadSolution(false); S.soloOpen = "sol"; setMode("solo"); $("solo-box").scrollTop = 0; },
    "solo-fold": () => { S.soloOpen = null; render(); $("rail-hint").focus(); },
    "to-explain": () => setMode("explain"),
    "compose-run": composeRun,
    "panes-reset": paneReset,
    "result-big": () => { splitBig = !splitBig; splitShow(); },
    "problem-peek": () => { const open = $("panes").classList.toggle("peek"); el.setAttribute("aria-expanded", String(open)); el.textContent = open ? "문제 접기" : "문제 펼치기"; },
    "debug-start": debugStart, "to-feedback": askFeedback, "fb-again": askFeedback, "fb-get": askFeedback,
    "old-feedback": () => { location.hash = `#/p/${S.pid}/feedback`; },
    "goto-line": gotoLine,
    "prep-again": prepAgain, "prep-again-top": prepAgain, "swap-guide": swapGuide,
    "cp-save": saveCheckpoint, "cp-restore": () => askCode("restore"), "code-clear": () => askCode("clear"),
    "code-yes": async () => {
      const run = S.codeAsk === "pull" && S.pullThenRun;
      S.pullThenRun = false;
      await ({ restore: restoreCheckpoint, pull: pullBlocks }[S.codeAsk] || clearCode)();
      if (run) { S.codeTab = "direct"; judgeCode(true); } // 모아서 실행에서 물었다
    },
    "code-no": () => { const was = S.codeAsk; S.codeAsk = S.pullThenRun = null; render(); (was === "pull" ? $("pull-blocks").hidden ? $("compose-run") : $("pull-blocks") : $("more").querySelector("summary")).focus(); },
    "pull-blocks": () => { // 덧붙이지 않고 바꾼다. 코드 전체에 시작 코드 말고 적은 것이 있으면 먼저 묻는다
      if (warnGaps()) return;
      if (!Object.values(S.blockCode).some((b) => (b.code || "").trim())) { S.codeNote = "블록 칸에 적은 코드가 아직 없어요"; return render(); }
      return codeEmpty() ? pullBlocks() : askCode("pull");
    },
    "debug-close": () => { S.debug.open = false; render(); },
    "problem-fold": () => {
      const folded = $("panes").classList.toggle("folded");
      el.setAttribute("aria-expanded", folded ? "false" : "true");
      el.textContent = folded ? "문제 칸 펼치기" : "문제 칸 접기";
    },
    "reset": () => { $("reset").hidden = true; $("reset-confirm").hidden = false; $("reset-no").focus(); },
    "reset-no": () => { $("reset-confirm").hidden = true; $("reset").hidden = false; $("more").querySelector("summary").focus(); },
    "reset-yes": async () => {
      const pid = S.pid;
      clearTimeout(codeTimer); clearTimeout(blocksTimer); codeTimer = blocksTimer = null;
      const r = await api("/api/reset", { id: pid });
      if (S.pid !== pid) return;
      if (!r.ok) { $("code-error").textContent = errorNote(r.error).text; return void ($("code-error").hidden = false); }
      clearProblem(pid);
      delete KEPT[pid]; // 담아 둔 보내지 않은 글과 결과도 버린다
      say("처음 상태로 돌렸어요.");
      await loadState();
    },
    "p-edit": () => { location.hash = `#/edit/${S.pid}`; },
    "p-delete": () => { $("p-edit").hidden = $("p-delete").hidden = true; $("del-confirm").hidden = false; $("del-no").focus(); },
    "del-no": () => { $("del-confirm").hidden = true; $("p-edit").hidden = $("p-delete").hidden = false; $("more").querySelector("summary").focus(); },
    "del-yes": async () => {
      const pid = S.pid;
      clearTimeout(codeTimer); clearTimeout(blocksTimer); codeTimer = blocksTimer = null;
      const r = await api("/api/problems/delete", { id: pid });
      if (S.pid !== pid) return;
      if (!r.ok) { $("code-error").textContent = errorNote(r.error).text; return void ($("code-error").hidden = false); }
      S.pid = S.problem = null; // 지운 문제의 코드를 저장하러 가지 않게
      delete KEPT[pid]; // 지운 문제의 보내지 않은 글과 결과도 버린다
      sayNext("문제를 지웠어요.");
      location.hash = "#/list";
    },
    "edit-yes": () => registerProblem(true), "edit-no": () => { $("edit-confirm").hidden = true; $("new-submit").focus(); },
    "tools-refresh": async () => { const r = await loadTools(true); $("tools-note").textContent = r.ok ? "언어 도구를 다시 확인했어요." : errorNote(r.error).text; }, // 창 아래로 밀리지 않게 단추 옆에
    "note-conn": openConn, "rule-info": () => { S.ruleOpen = !S.ruleOpen; $("rule-short").hidden = !S.ruleOpen; $("rule-info").setAttribute("aria-expanded", String(S.ruleOpen)); },
    "chatgpt-login": chatgptLogin,
    "upd-open": openUpdate, "upd-close": closeUpdate, "upd-get": () => updAct("download"), "upd-reveal": () => updAct("reveal"),
    "upd-skip": async () => { const r = await updAct("skip"); if (r.ok) { closeUpdate(); say(`이 버전(${UPD.latest.version})은 건너뛰어요. ‘설정’ → ‘업데이트’ → ‘지금 확인’에서 다시 볼 수 있어요.`); } },
    "upd-install": () => { flushSaves(); return updAct("install"); }, // 쓰던 코드를 먼저 저장한다(앱은 잠시 뒤에 끝난다)
    "upd-check": async () => {
      $("upd-note").textContent = "확인하는 중…";
      const r = await updAct("check");
      if (!r.ok) return void ($("upd-note").textContent = errorNote(r.error).text);
      $("upd-note").textContent = r.data.latest ? "" : r.data.state === "latest" ? "최신 버전이에요." : r.data.message;
      if (r.data.latest) openUpdate();
    },
    "key-reveal": () => { setKeyShown($("key-value").type === "password"); $("key-value").focus(); },
    "key-save": () => saveKey(false), "key-retry": () => saveKey(false), "key-force": () => saveKey(true),
    "key-recheck-claude": () => recheckKey("claude"), "key-recheck-openai": () => recheckKey("openai"),
    "key-del-claude": () => askKeyDelete("claude"), "key-del-openai": () => askKeyDelete("openai"),
    "key-delete-no": () => { const name = keyDeleting; keyDeleting = null; renderKeyDelete(); const back = name && $(`key-del-${name}`); if (back) back.focus(); }, "key-delete-yes": deleteKey,
    "tour-open": openTour, "tour-open2": openTour, "tour-skip": () => { const last = tourAt === TOUR.length - 1; closeTour(); if (last && !CONN.ready) openConn(); }, "tour-prev": () => tourStep(-1), "tour-next": () => tourStep(1),
    "drop": () => $("new-files").click(), "read-files": readFiles, "asset-close": closeAsset,
    "case-add": () => { addCaseRow(); TOUCHED.add("cases"); syncForm(); $("case-rows").lastElementChild.querySelector(".case-val").focus(); },
    "case-edit": () => { const open = $("case-box").hidden; openCases(open); if (open) $("case-input-1").focus(); },
    "raw-edit": () => { $("new-text").focus(); $("new-text").scrollIntoView({ block: "center" }); },
    "noise-show": () => { const open = $("noise-lines").hidden; $("noise-lines").hidden = !open; $("noise-show").setAttribute("aria-expanded", String(open)); $("noise-show").textContent = open ? "접기" : "보기"; },
    "suggest-use": useSuggest, "prep-hold": prepHold,
    "new-clear": () => { $("new-clear").hidden = true; $("new-clear-confirm").hidden = false; $("new-clear-no").focus(); },
    "new-clear-no": () => { $("new-clear-confirm").hidden = true; syncForm(); $("new-clear").focus(); },
    "new-clear-yes": () => { $("new-clear-confirm").hidden = true; emptyForm(); fillLangs(); formMode(false); say("등록 화면을 비웠어요."); $("new-text").focus(); },
  };
  if (!actions[el.id]) return;
  const done = actions[el.id]();
  // 키보드로 누른 실행·제출·힌트: 다시 그리며(잠겼다 풀리며) 초점이 body로 빠지면 같은 단추로 돌려놓는다
  if (e.detail === 0 && ["run", "submit"].includes(el.id)) Promise.resolve(done).then(() => { const again = $(el.id); if (again && !again.disabled && again.offsetParent && document.activeElement === document.body) again.focus(); });
});

document.addEventListener("submit", (e) => {
  e.preventDefault();
  if (S.busy) return;
  ({ "composer": sendAnswer, "debug-composer": debugSend, "new-form": registerProblem }[e.target.id] || (() => {}))();
});

document.addEventListener("change", (e) => {
  if (e.target.id === "new-files") { addFiles(e.target.files); return void (e.target.value = ""); }
  if (e.target.id === "new-mode") { // 고른 방식으로 예시를 다시 찾는다(고친 케이스는 그대로)
    TOUCHED.add("mode");
    setCaseMode();
    if (!TOUCHED.has("cases")) { clearTimeout(modelTimer); detect(true, true); } // 걸려 있던 모델 감지는 이 감지 뒤에 한 번만 다시 건다
    return;
  }
  if (e.target.id === "new-theme") return syncForm();
  if (e.target.id === "p-lang-select") return void (e.target.value !== S.problem.language && changeLanguage(e.target.value));
  if (e.target.id === "upd-auto") return void updAct("auto", { on: e.target.checked });
  if (e.target.name === "keyname") { setKeyShown(false); return renderKeyStatus(); }
  if (e.target.name === "scheme") return void chooseScheme(e.target.value);
  if (e.target.id === "set-lang") return void (async () => { // 기본 언어: 고르면 바로 저장한다
    const r = await accounts("/api/prefs", { language: e.target.value }, "");
    $("set-lang-note").textContent = r.ok ? `저장했어요. 기본 문제를 처음 열 때 ${LANG[e.target.value]}로 시작해요.` : errorNote(r.error).text;
  })();
  if (e.target.name === "client") accounts("/api/client", { client: e.target.value }, e.target.value === "cli" ? "이 PC의 Claude Code로 튜터를 불러요." : "연결한 AI로 튜터를 불러요.");
});

document.addEventListener("input", (e) => {
  const el = e.target;
  if (el.id === "code") return codeChanged();
  if (el.id === "key-value") return renderKeyStatus(); // 글자를 고치면 앞의 결과 대신 꼴을 바로 본다
  if (el.closest("#case-box")) TOUCHED.add("cases"); // 고친 칸은 감지가 덮지 않는다
  if (el.id === "new-title" || el.id === "new-many") TOUCHED.add(el.id.slice(4));
  if (el.closest("#new-form")) { syncForm(); if (el.getAttribute("aria-invalid")) clearError(); }
  if (el.classList.contains("case-val")) markTableDiff();
  if (el.id.startsWith("case-input-")) return showCall(el);
  if (el.id.startsWith("case-expected-") && el.tagName === "TEXTAREA") return grow(el);
  if (el.id === "new-text") return detectSoon();
  if (el.dataset.block) {
    harvest();
    syncCheck(el); // 칸 글이 저장된 글과 달라지면 곧바로 '블록 코드 확인'(같아지면 걷는다)
    return paintSoon(el); // 칸 높이는 색 글(pre)을 따라 자란다
  }
  if (el.matches(".composer textarea")) grow(el);
});

document.addEventListener("keydown", (e) => {
  const el = e.target;
  const modal = e.key === "Tab" && document.querySelector("dialog[open]"); // 열린 창 안에서만 돈다(창 밖의 건너뛰기 링크 등으로 나가지 않게)
  if (modal) {
    const ins = [...modal.querySelectorAll("button, a[href], input, select, textarea, summary, [tabindex]")].filter((x) => x.tabIndex >= 0 && focusable(x));
    if (ins.length && (!modal.contains(el) || (e.shiftKey ? el === ins[0] : el === ins[ins.length - 1]))) { e.preventDefault(); ins[e.shiftKey ? ins.length - 1 : 0].focus(); }
    return;
  }
  if (talkBox(el) && (e.key === "Enter" || e.code === "Enter" || e.code === "NumpadEnter") && !e.shiftKey && !e.altKey) { // 대화 칸은 Enter로 보내고 Shift+Enter로 줄을 바꾼다(Windows 입력기는 조합 중 key가 Process라 code도 본다)
    if (e.isComposing) return void (el._sendAfter = true); // 한글 조합을 확정하는 Enter: 확정된 뒤(compositionend) 한 번 보낸다. 확정 뒤에 한 번 더 오는 Enter는 빈 칸이라 보내지 않는다
    e.preventDefault(); // 확정이 먼저 끝난 Enter(keyCode 229, WebKit)도 마지막 글자까지 들어 있어 바로 보낸다
    return sendTalk(el, e);
  }
  if (e.key === "Enter" && !e.isComposing && el.dataset && el.dataset.send && (el.tagName === "INPUT" || e.ctrlKey || e.metaKey)) { // 한 줄 칸은 Enter, 그 밖의 여러 줄 칸(코드·내 입력·문제 글)은 Ctrl/Cmd+Enter
    e.preventDefault();
    return $(el.dataset.send).click();
  }
  if (e.key === "Escape" && paneDrag) return paneEnd(e, true); // 끌던 것은 처음 너비로
  if (el.classList && el.classList.contains("sep") && paneKey(e)) return;
  if (el.id === "sep-result" && splitKey(e)) return;
  if (e.key === "Escape" && $("more").open) { $("more").open = false; return $("more").querySelector("summary").focus(); }
  if (e.key === "Escape" && S.wayInfo && el.closest && el.closest("#view-code")) { // 펴진 방식 설명을 접고 그 ⓘ로 돌아온다
    const key = S.wayInfo; S.wayInfo = null; render();
    return void (document.querySelector(`[data-way-info="${key}"]`) || document.body).focus();
  }
  if (el.getAttribute && el.getAttribute("role") === "tab" && (e.key === "ArrowRight" || e.key === "ArrowLeft")) {
    const tabs = [...el.parentElement.querySelectorAll("[role=tab]")];
    const next = tabs[(tabs.indexOf(el) + (e.key === "ArrowRight" ? 1 : tabs.length - 1)) % tabs.length];
    next.click();
    return next.focus();
  }
  if (el.id === "code" || (el.dataset && el.dataset.block)) codeKeys(e);
});

document.addEventListener("compositionend", (e) => {
  const el = e.target;
  if (!el._sendAfter) return;
  el._sendAfter = false;
  setTimeout(() => sendTalk(el, e)); // 확정된 글이 칸에 들어간 뒤
});
document.addEventListener("keyup", (e) => { if (e.target._sendAfter && (e.key === "Enter" || e.code === "Enter" || e.code === "NumpadEnter")) e.target._sendAfter = false; }); // 확정 없이 끝난 Enter는 다음 확정에 보내지 않는다

$("more").addEventListener("toggle", () => { if (!$("more").open) { $("reset-confirm").hidden = true; $("reset").hidden = false; } }); // 메뉴를 닫으면 처음부터의 물음도 접는다
/** 더 보기: 키보드로 메뉴 밖으로 나가면(Tab) 닫는다. 열린 채 남은 메뉴가 그 아래 방식 탭을 덮지 않게. */
$("more").addEventListener("focusout", (e) => { if ($("more").open && e.relatedTarget && !$("more").contains(e.relatedTarget)) $("more").open = false; });
/* ── 키보드 초점 ── */
const focusable = (x) => !!x && !x.disabled && !x.closest("[hidden]") && !!x.offsetParent;
/** 키보드로 누른 단추가 다시 그리며 사라지거나 새로 그려져 초점이 문서 맨 위(body)로 떨어지면, 같은 단추나 그 일이 이어지는 자리로 돌려 놓는다.
    기다림(모델·채점)이 끝난 뒤에 한 번 본다. 그 사이 사용자가 초점을 옮겼으면 건드리지 않는다. */
function focusAfter(el) {
  // 튜터 말의 단추는 켜진 것(가장 최근 튜터 말)만 고른다. 앞의 말에도 같은 단추가 꺼진 채 남아 있다
  const own = el.dataset.act ? `[data-act="${CSS.escape(el.dataset.act)}"]:not(:disabled)` : [...el.attributes].filter((a) => a.name.startsWith("data-") && a.name !== "data-model").map((a) => `[${a.name}="${CSS.escape(a.value)}"]`)[0];
  const block = el.dataset.check || el.dataset.fill || el.dataset.skip || el.dataset.own || (el.dataset.actBlock && (S.session.blocks[Number(el.dataset.actBlock)] || {}).id);
  const next = [el.id ? `#${el.id}` : own, el.id === "start-again" && "#say", block && `textarea[data-block="${CSS.escape(block)}"]`, "#p-title"].filter(Boolean); // 같은 단추 → 이어서 할 칸 → 문제 제목
  const t0 = Date.now();
  let waited = false, end = 0, placed = null;
  const put = (x) => { if (x) { x.focus(); placed = x; } };
  const look = () => {
    const now = document.activeElement, lost = !now || now === document.body || !now.isConnected;
    if (!lost && now !== el && now !== placed) return; // 사용자(또는 그 일 자체)가 다른 곳으로 옮겼다
    if (S.busy || S.running) { // 기다림 동안: 다시 그려진 같은 단추나 상태 글에 둔다(잠긴 단추는 aria-disabled라 초점을 받는다)
      waited = true;
      if (lost) put(next.slice(0, 1).map((q) => document.querySelector(`#view-code ${q}`)).find(focusable) || $("status"));
    } else {
      end = end || Date.now();
      if (lost || (placed && placed === $("status") && now === placed)) put(next.map((q) => document.querySelector(`#view-code ${q}`)).find(focusable)); // 끝난 뒤: 결과를 이어 갈 자리로(기다리는 동안 상태 글에 두었다면 거기서 옮긴다). 뒤따르는 다시 그리기가 또 떨어뜨리면 한 번 더
    }
    if (S.busy || S.running ? Date.now() - t0 < 120000 : Date.now() - (waited ? end : t0) < 1500) setTimeout(look, 100); // 기다림이 끝날 때까지, 끝난 뒤(또는 기다림이 없으면) 1.5초
  };
  setTimeout(look, 60);
}
document.addEventListener("click", (e) => {
  const el = e.detail === 0 && e.target.closest("#view-code button");
  if (el) focusAfter(el);
}, true); // 앞서 받아 둔다(다른 처리기가 단추를 다시 그리면 이 단추는 문서에서 빠져 ‘어느 화면의 단추’인지 알 수 없다)
/** 건너뛰기 링크: 주소(#main)를 바꾸면 화면이 홈으로 가므로, 주소는 두고 지금 화면의 본문 제목으로 초점을 옮긴다. */
document.addEventListener("click", (e) => {
  const summary = e.target.closest("#solo-box details.solution > summary");
  if (summary) noteCodeToggle(S.solo, summary.parentElement.open);
}, true);
document.addEventListener("click", (e) => {
  if (!e.target.closest("a.skip")) return;
  e.preventDefault();
  const head = [...$("main").querySelectorAll("h1[tabindex]")].find(focusable) || $("main");
  head.focus();
  head.scrollIntoView({ block: "start" });
});
/** 코드 칸에서 Tab은 들여쓰기라, 칸에 초점이 있는 동안 나가는 길(Esc 다음 Tab)을 눈에 보이게 알린다. */
const codeCell = (t) => !!t && t.tagName === "TEXTAREA" && (t.id === "code" || t.dataset.block !== undefined);
document.addEventListener("focusin", (e) => $("tab-hint").classList.toggle("on", codeCell(e.target)));

document.addEventListener("click", (e) => {
  const summary = e.target.closest("details.case-fold > summary");
  if (summary) S.casesOpen = !summary.parentElement.open;
  if ($("more").open && !e.target.closest("#more")) $("more").open = false;
});
window.addEventListener("hashchange", route);
window.addEventListener("pagehide", () => { leaving = true; flushSaves(); if (paneTimer) paneSave(); });
window.addEventListener("pageshow", () => { leaving = false; });

// 파일은 등록 화면 어디에 놓아도 받는다(놓친 파일을 브라우저가 열어 적던 글을 잃지 않게)
const dragFiles = (e) => S.view === "new" && [...e.dataTransfer.types].includes("Files");
document.addEventListener("dragover", (e) => { if (dragFiles(e)) { e.preventDefault(); $("drop").classList.add("over"); } });
document.addEventListener("dragleave", (e) => { if (!e.relatedTarget) $("drop").classList.remove("over"); });
document.addEventListener("drop", (e) => { if (!dragFiles(e)) return; e.preventDefault(); $("drop").classList.remove("over"); if (!S.busy) addFiles(e.dataTransfer.files); }); // 읽는 중에는 받지 않는다
$("asset").addEventListener("close", () => { $("asset-body").innerHTML = ""; }); // PDF 보기를 내린다

$("tour").addEventListener("close", () => { api("/api/tour"); stopTourDemo(); }); // 닫으면(Esc 포함) 봤다고 적는다. 다시 보려면 위의 ‘사용법’

addCaseRow();
accounts().then((r) => { // 연결 상태를 먼저 알아야 화면을 고른다(모델이 없으면 혼자 풀기)
  route();
  if (r.ok && !r.data.tour_seen) openTour(); // 처음 켰을 때만 안내를 띄운다
});
updAct("status"); // 서버가 켤 때와 24시간마다 새 버전을 본다. 화면은 그 결과만 10분마다 가져온다
setInterval(() => { if (!UPD || !UPD_BUSY.includes(UPD.state)) updAct("status"); }, 10 * 60 * 1000);
