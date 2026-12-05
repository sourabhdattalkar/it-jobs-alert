import assert from "node:assert/strict";
import vm from "node:vm";
import {
  TECH_TRACKS,
  LEVEL_ORDER,
  LEVEL_META,
  TECH_LEARN_CSS,
  renderTechLearnHubHtml,
  renderTechLevelHtml,
  renderConceptBlock,
  renderCodeSandbox,
  renderMicroExercises,
  renderLevelQuizDrawer,
} from "../cloudflare-worker/tech_learn.js";

const EXPECTED_TECHS = [
  "python",
  "sql",
  "javascript",
  "react",
  "java",
  "html-css",
  "excel-powerbi",
  "qa-testing",
];

function escHtml(s) {
  return String(s ?? "")
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;");
}

const MOCK_PORTAL_CSS = `
:root{
  color-scheme:light;
  --bg:#f6f8fc;--surface:#ffffff;--surface-alt:#f1f5f9;--border:#cbd5e1;
  --text:#0a1931;--muted:#475569;--brand:#0a2463;--brand-hover:#14368a;
  --brand-soft:#eef3fb;--brand-text:#ffffff;--accent:#0f2952;--emerald:#059669;
  --ok-bg:#ecfdf5;--ok-fg:#065f46;--warn-bg:#fef3c7;--warn-fg:#92400e;--err-bg:#fee2e2;--err-fg:#991b1b;
  --hairline:rgba(10,36,99,.11);--shadow-card:0 1px 3px rgba(10,36,99,.05);--shadow-lift:0 4px 12px rgba(10,36,99,.09);
}`;

const mockHelpers = {
  escHtml,
  STUDENT_PORTAL_CSS: MOCK_PORTAL_CSS,
  renderStudentTopbar(student, { activePage = "learn", brandHref = "/", brandLabel = "IT Jobs India", brandSub = "Tech Learning Hub", stats = {} } = {}) {
    return `<header class="topbar"><a class="brand" href="${escHtml(brandHref)}">${escHtml(brandLabel)} · ${escHtml(brandSub)}</a><nav class="nav-actions" aria-label="Student Workspace"><a class="nav-pill" href="/learn"${activePage === "learn" ? ' aria-current="page"' : ""}>📚 Tech Learn</a><span class="wallet-pill">⚡ <strong id="top-xp-val">${Number(stats.totalXp || 0)}</strong> XP</span></nav></header>`;
  },
  renderWorkspaceShell(student, { activeNav = "learn", stats = {}, bodyHtml = "" } = {}) {
    return `<main class="wrap app-shell"><aside class="ws-sidebar" aria-label="Workspace Sidebar"><div class="ws-profile-card"><strong>${escHtml(student.full_name)}</strong><span id="side-xp-val">${Number(stats.totalXp || 0)}</span></div><nav class="ws-nav-card" aria-label="Workspace navigation"><a class="ws-link" href="/learn"${activeNav === "learn" ? ' aria-current="page"' : ""}>Tech Learn</a></nav></aside><div class="ws-main">${bodyHtml}</div></main>`;
  },
};

const mockStudent = {
  email: "fresher@example.com",
  full_name: "Aarav <script>alert(1)</script> Patel",
  telegram_chat_id: "123456789",
  target_city: "ahm",
  ats_credits_left: 2,
};

const mockProgress = {
  python: {
    beginner: { qualifiedPct: 85, xpEarned: 25, microDone: 4, labPassed: true },
    intermediate: { qualifiedPct: 45, xpEarned: 0, microDone: 2, labPassed: false },
  },
  sql: {
    beginner: { qualifiedPct: 100, xpEarned: 35, microDone: 4, labPassed: true },
  },
};

const mockStats = { totalXp: 160, streak: 4, rank: 12 };

function assertCleanScriptTags(html, label) {
  const openCount = (html.match(/<script\b/gi) || []).length;
  const closeCount = (html.match(/<\/script>/gi) || []).length;
  assert.equal(openCount, closeCount, `${label}: mismatched <script> open (${openCount}) vs close (${closeCount})`);
  for (const m of html.matchAll(/<script\b[^>]*>([\s\S]*?)<\/script>/gi)) {
    new vm.Script(m[1], { filename: `${label}.inline.js` });
  }
}

function assertSingleH1AndLandmarks(html, label) {
  const h1Count = (html.match(/<h1\b/gi) || []).length;
  assert.equal(h1Count, 1, `${label}: expected exactly 1 <h1>, got ${h1Count}`);
  assert.ok(html.includes("<header"), `${label}: missing <header> landmark`);
  assert.ok(html.includes("<main"), `${label}: missing <main> landmark`);
  assert.ok(html.includes("<nav"), `${label}: missing <nav> landmark`);
}

// 1. Verify all 8 technologies & LEVEL_META exist
assert.deepEqual(Object.keys(TECH_TRACKS), EXPECTED_TECHS, "Expected exact 8 core technologies");
assert.deepEqual(Object.keys(LEVEL_META), LEVEL_ORDER, "Expected LEVEL_META keys to match LEVEL_ORDER");

// 2. Verify /learn hub rendering
const hubHtml = renderTechLearnHubHtml(mockStudent, mockProgress, mockStats, mockHelpers);
assert.ok(hubHtml.startsWith("<!DOCTYPE html>"), "Hub must start with <!DOCTYPE html>");
assert.ok(hubHtml.includes('<meta name="color-scheme" content="light">'), "Hub must enforce Always-Light color-scheme");
assert.ok(hubHtml.includes("#0a2463"), "Hub must include Deep Classic Navy #0a2463 token");
assert.ok(hubHtml.includes("Technology-Wise 3-Level Learning Hub"), "Hub must render main heading");
assert.ok(hubHtml.includes('aria-label="Breadcrumb"'), "Hub must include Breadcrumb landmark");
assert.ok(!hubHtml.includes("<script>alert(1)</script>"), "Hub must escape XSS in student name");
assertCleanScriptTags(hubHtml, "Hub");
assertSingleH1AndLandmarks(hubHtml, "Hub");

for (const slug of EXPECTED_TECHS) {
  const track = TECH_TRACKS[slug];
  assert.ok(hubHtml.includes(escHtml(track.title)), `Hub missing technology title: ${track.title}`);
  assert.ok(hubHtml.includes(`/learn?tech=${encodeURIComponent(slug)}`), `Hub missing CTA link for ${slug}`);
}

// 3. Verify all 8 technologies x 3 levels = 24 modules
let verifiedModules = 0;
for (const slug of EXPECTED_TECHS) {
  const track = TECH_TRACKS[slug];
  for (const levelKey of LEVEL_ORDER) {
    const level = track.levels[levelKey];
    assert.ok(level, `Missing level ${levelKey} for ${slug}`);
    assert.ok(Array.isArray(level.conceptBites) && level.conceptBites.length >= 2, `${slug}/${levelKey}: needs >=2 conceptBites`);
    assert.ok(level.comparisonTable?.headers?.length >= 3, `${slug}/${levelKey}: needs comparisonTable`);
    assert.ok(Array.isArray(level.proTips) && level.proTips.length >= 2, `${slug}/${levelKey}: needs >=2 proTips`);
    assert.ok(level.codeLab?.starterCode && level.codeLab?.solutionCode, `${slug}/${levelKey}: needs codeLab starter + solution`);
    assert.ok(Array.isArray(level.microExercises) && level.microExercises.length >= 3 && level.microExercises.length <= 4, `${slug}/${levelKey}: needs 3-4 microExercises`);

    // Verify every solutionCode satisfies all client-side codeLab checks
    for (const chk of level.codeLab.checks || []) {
      const re = new RegExp(chk.regexSource, chk.regexFlags || "");
      assert.ok(
        re.test(level.codeLab.solutionCode),
        `${slug}/${levelKey} solutionCode failed check: ${chk.desc}`
      );
    }

    // Render full level page HTML
    const html = renderTechLevelHtml(mockStudent, slug, levelKey, mockProgress, mockStats, mockHelpers);
    const label = `${slug}/${levelKey}`;

    assert.ok(html.startsWith("<!DOCTYPE html>"), `${label}: invalid DOCTYPE`);
    assert.ok(html.includes('<meta name="color-scheme" content="light">'), `${label}: missing light color-scheme meta`);
    assert.ok(html.includes("#0a2463"), `${label}: missing #0a2463 Navy styling`);
    assert.ok(html.includes('aria-label="Breadcrumb"'), `${label}: missing breadcrumb`);
    assert.ok(html.includes('role="tablist"'), `${label}: missing accessible tablist`);
    assert.ok(html.includes('focusgroup="tablist nomemory"'), `${label}: missing focusgroup="tablist nomemory"`);
    assert.ok(html.includes("focusgroupstart"), `${label}: missing focusgroupstart on initial tab`);
    assert.ok(html.includes('role="tabpanel"'), `${label}: missing tabpanel`);
    assert.ok(html.includes('hidden="until-found"'), `${label}: missing hidden="until-found"`);
    assert.ok(html.includes("beforematch"), `${label}: missing beforematch tab sync handler`);
    assert.ok(html.includes("1. Learn Concepts") && html.includes("2. Live Code Sandbox") && html.includes("3. Exercises &amp; Level Test"), `${label}: missing 3-step Unit Stepper tabs`);
    assert.ok(html.includes("Next: Try Live Code →") && html.includes("Next: Practice Exercises →"), `${label}: missing stepper CTA buttons`);
    assert.ok(html.includes("Run Code ❯"), `${label}: missing Run Code button`);
    assert.ok(html.includes("Micro-Exercise Checkpoints"), `${label}: missing micro-exercise checkpoints`);
    assert.ok(html.includes("tl-level-mastery-bar"), `${label}: missing Level Mastery Progress Bar`);
    assert.ok(html.includes("🚀 Take 20-Q Level Quiz (+25 XP)"), `${label}: missing 20-Q quiz launcher`);
    assert.ok(html.includes("/api/tech-quiz/start") && html.includes("/api/tech-quiz/submit"), `${label}: missing quiz API endpoints`);
    assert.ok(html.includes('href="/playground"'), `${label}: missing /playground link`);
    assert.ok(html.includes("tl-study-footer"), `${label}: missing study continuity footer`);
    if (levelKey === "beginner") {
      assert.ok(html.includes("Next: Intermediate Level →"), `${label}: missing Next Intermediate Level link`);
    } else if (levelKey === "intermediate") {
      assert.ok(html.includes("← Previous: Beginner Level") && html.includes("Next: Advanced Level →"), `${label}: missing Prev/Next level links`);
    } else {
      assert.ok(html.includes("← Previous: Intermediate Level"), `${label}: missing Previous Intermediate Level link`);
    }
    assert.ok(!html.includes("<script>alert(1)</script>"), `${label}: unescaped XSS in student name`);
    assertCleanScriptTags(html, label);
    assertSingleH1AndLandmarks(html, label);

    if (slug === "python") {
      assert.equal(level.codeLab.mode, "pyodide", `${label}: python codeLab must use pyodide mode`);
      assert.ok(html.includes("🐍 Run Real Python ❯"), `${label}: missing Pyodide run button`);
      assert.ok(html.includes("tl-btn-pyodide"), `${label}: missing tl-btn-pyodide id`);
      assert.ok(html.includes("https://cdn.jsdelivr.net/pyodide/v0.27.2/full/pyodide.js"), `${label}: missing Pyodide v0.27.2 CDN lazy-loader`);
      assert.ok(!html.includes('<script src="https://cdn.jsdelivr.net/pyodide/'), `${label}: Pyodide must be lazy-loaded on click, not eager <script src>`);
      assert.ok(html.includes("redirect_stdout") && html.includes("traceback.format_exc()"), `${label}: missing Pyodide stdout/traceback capture`);
    }
    if (slug === "html-css" || slug === "javascript") {
      assert.ok(html.includes('sandbox="allow-scripts"'), `${label}: missing sandbox="allow-scripts" iframe`);
      assert.ok(!html.includes("allow-same-origin"), `${label}: sandbox iframe must not allow-same-origin`);
    }
    if (slug === "sql") {
      assert.ok(html.includes("sql-wasm.js"), `${label}: missing sql.js WebAssembly loader`);
      if (levelKey === "beginner") {
        assert.ok(html.includes("✅ Qualified (100%)"), `${label}: missing >= 70 qualification badge`);
      }
    }

    // Verify modular helpers directly
    assert.ok(renderConceptBlock(level, escHtml).includes("<table"), `${label}: renderConceptBlock missing semantic table`);
    assert.ok(renderCodeSandbox(track, level, escHtml).includes("tl-btn-run"), `${label}: renderCodeSandbox missing run button`);
    assert.ok(renderMicroExercises(track, level, escHtml).includes("tl-ex-card"), `${label}: renderMicroExercises missing cards`);
    assert.ok(renderLevelQuizDrawer(track, level, mockProgress[slug]?.[levelKey], escHtml).includes("<dialog"), `${label}: renderLevelQuizDrawer missing <dialog>`);

    verifiedModules++;
  }
}

assert.equal(verifiedModules, 24, "Must verify all 8 x 3 = 24 modules");
assert.ok(TECH_LEARN_CSS.includes("color-scheme:only dark"), "Dark code blocks must scope color-scheme:only dark with background");
assert.ok(TECH_LEARN_CSS.includes("background:#0b1220"), "Dark code blocks must include #0b1220 background");
assert.ok(TECH_LEARN_CSS.includes("anchor-name:--tl-active-tab") && TECH_LEARN_CSS.includes("@supports not (position-anchor:--tl-active-tab)"), "Tab underline must use anchor positioning with @supports fallback");
assert.ok(TECH_LEARN_CSS.includes("@media print"), "TECH_LEARN_CSS must preserve all-visible print styles for hidden=until-found panels");

console.log(`PASS: Verified Tech Learning Hub (/learn) + all ${verifiedModules} modules (8 technologies x 3 levels).`);
console.log(`Tracks: ${EXPECTED_TECHS.join(", ")}`);
console.log(`Checks: light color-scheme, #0a2463 Navy tokens, focusgroup="tablist nomemory" + hidden="until-found" + beforematch, Pyodide v0.27.2 lazy-loader, <iframe sandbox="allow-scripts">, sql.js Wasm, /playground & Prev/Next continuity, 24x solutionCode regex validations, XSS escaping, vm.Script syntax.`);
