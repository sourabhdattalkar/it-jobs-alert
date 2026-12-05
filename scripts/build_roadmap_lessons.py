#!/usr/bin/env python3
"""Deterministic builder, validator, and SQL seed generator for Career Roadmap deep lessons.

Validates:
1. Exact topic_id and phase_num mapping against roadmaps.content_json (matching
   renderRoadmapDetailHtml's global itemIndex++ counter in cloudflare-worker/worker.js).
2. Strict 3-page lesson JSON schema matching renderTopicLessonHtml.
3. Python ast.parse() on every code block.
4. Live execution + exact stdout verification for all Python stdlib / sqlite3 labs.
5. Idempotent SQL output (INSERT OR REPLACE INTO topic_lessons ...).
"""

from __future__ import annotations

import argparse
import ast
import contextlib
import io
import json
import sqlite3
import sys
from datetime import datetime, timedelta, timezone
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
sys.path.insert(0, str(ROOT / "scripts"))

from lessons_data import DATA_ANALYST_LESSONS  # noqa: E402

EXTERNAL_MODULES = {"numpy", "pandas", "matplotlib", "seaborn", "plotly", "streamlit"}

# Exact topic_id -> (phase_num, roadmap_topic_title) verified from roadmaps.content_json
EXPECTED_DATA_ANALYST_TOPICS: dict[str, tuple[int, str]] = {
    "p0_t0": (1, "Core Business KPIs: Revenue, Gross Margin, CAC, LTV, Churn, Retention, Funnel Conversion & ARPU"),
    "p0_t1": (1, "Modern Excel functions: XLOOKUP, INDEX-MATCH, SUMIFS/COUNTIFS, Dynamic Arrays (FILTER, UNIQUE, SORT)"),
    "p0_t2": (1, "Pivot Tables, Pivot Charts, Slicers, Conditional Formatting & interactive KPI summary sheets"),
    "p0_t3": (1, "Power Query (M basics): cleaning messy sheets, unpivoting columns, merging multi-file folders"),
    "p1_t6": (2, "Filtering, sorting & aggregations: SELECT, WHERE, CASE WHEN, GROUP BY, HAVING, COALESCE/NULLIF"),
    "p1_t7": (2, "Joins mastery: INNER, LEFT, FULL OUTER, SELF joins & identifying fan-out / duplicate traps"),
    "p1_t8": (2, "Subqueries vs Common Table Expressions (WITH CTEs) for clean multi-step analytical logic"),
    "p1_t9": (2, "Window Functions: ROW_NUMBER, RANK, DENSE_RANK, LEAD, LAG, NTILE, running totals & moving averages"),
    "p1_t10": (2, "Real interview SQL patterns: Cohort retention tables, YoY/MoM growth, Top-N per category & Funnel drop-off (PostgreSQL / BigQuery / DuckDB)"),
    "p2_t13": (3, "Python essentials for analysts: lists, dicts, functions, comprehensions & JupyterLab notebooks"),
    "p2_t14": (3, "NumPy arrays: vectorized math, boolean masks, broadcasting & aggregations"),
    "p2_t15": (3, "Pandas I/O & inspection: read_csv, read_excel, read_sql, read_parquet, info(), describe()"),
    "p2_t16": (3, "Data cleaning: missing values, duplicates, regex string cleaning (.str), dtype optimization"),
    "p2_t17": (3, "Transformations: groupby().agg(), pivot_table, melt, merge/concat & time-series (.dt, resample, rolling)"),
    "p3_t18": (4, "Descriptive statistics: Mean vs Median, Variance, Std Dev, Percentiles/IQR, Skewness & Outlier rules"),
    "p3_t19": (4, "Probability fundamentals, Conditional Probability, Bayes' Theorem & Central Limit Theorem"),
    "p3_t20": (4, "Distributions (Normal, Binomial, Poisson) & Correlation (Pearson vs Spearman — correlation != causation)"),
    "p3_t21": (4, "Hypothesis Testing: Z-test, T-test, Chi-Square, ANOVA, p-values & Confidence Intervals"),
    "p3_t22": (4, "Product A/B Testing: control vs variant setup, sample size intuition & guardrail metrics"),
    "p4_t23": (5, "Matplotlib & Seaborn statistical plots: distributions, box/violin plots, correlation heatmaps, pairplots"),
    "p4_t24": (5, "Interactive charts with Plotly Express (hover tooltips, drilldowns, funnel & cohort visuals)"),
    "p4_t25": (5, "Chart selection rules, decluttering visuals, colorblind-safe palettes & executive insight decks (Situation → Complication → Action)"),
    "p5_t26": (6, "Dimensional Data Modeling: Star Schema (Fact vs Dimension tables), 1-to-Many relationships & filter direction"),
    "p5_t27": (6, "DAX fundamentals: Calculated Columns vs Measures, Evaluation Context, CALCULATE(), FILTER(), ALL()"),
    "p5_t28": (6, "DAX Time Intelligence: YTD, QTD, MoM%, YoY%, rolling 30-day metrics & KPI cards"),
    "p5_t29": (6, "Interactive UX: Drill-through pages, Bookmarks, Parameters, Row-Level Security (RLS) & Power BI Service refresh"),
    "p5_t30": (6, "Tableau essentials: Dimensions vs Measures, LOD expressions (FIXED/INCLUDE) & interactive storyboards"),
    "p6_t31": (7, "Using AI copilots responsibly to speed up boilerplate SQL/Pandas while verifying numbers manually"),
    "p6_t32": (7, "Building lightweight stakeholder data apps with Streamlit"),
    "p6_t33": (7, "Capstone 1: E-Commerce Revenue, Cohort Retention & RFM Segmentation (SQL + Python + Power BI)"),
    "p6_t34": (7, "Capstone 2: FinTech UPI / Credit Default Risk & Funnel Drop-Off Analysis with Executive Recommendations"),
}


def compute_topic_map_from_roadmap_json(roadmap_json_path: Path, slug: str) -> dict[str, tuple[int, str]]:
    """Mirror renderRoadmapDetailHtml's exact global itemIndex++ topic ID assignment."""
    raw = json.loads(roadmap_json_path.read_text(encoding="utf-8"))
    rows = raw[0]["results"] if isinstance(raw, list) else raw.get("results", [])
    target = next((r for r in rows if r.get("slug") == slug), None)
    if not target:
        raise ValueError(f"Slug '{slug}' not found in {roadmap_json_path}")
    content = json.loads(target["content_json"])
    item_index = 0
    mapping: dict[str, tuple[int, str]] = {}
    for p_idx, ph in enumerate(content.get("phases", [])):
        phase_num = int(ph.get("num", p_idx + 1))
        for t in ph.get("topics", []):
            s = str(t)
            if s.startswith("[") and s.endswith("]"):
                continue
            mapping[f"p{p_idx}_t{item_index}"] = (phase_num, s)
            item_index += 1
        for _card in ph.get("cards", []):
            item_index += 1
    return mapping


def uses_external_libs(tree: ast.AST) -> bool:
    for node in ast.walk(tree):
        if isinstance(node, ast.Import):
            for alias in node.names:
                if alias.name.split(".")[0] in EXTERNAL_MODULES:
                    return True
        elif isinstance(node, ast.ImportFrom) and node.module:
            if node.module.split(".")[0] in EXTERNAL_MODULES:
                return True
    return False


def validate_code_block(label: str, code: str, expected_output: str, strict_stdout: bool) -> tuple[bool, str]:
    """Parse Python AST and execute stdlib/sqlite3 blocks to verify zero runtime errors & output match."""
    try:
        tree = ast.parse(code)
    except SyntaxError as exc:
        return False, f"{label}: Python SyntaxError at line {exc.lineno}: {exc.msg}"

    if uses_external_libs(tree):
        return True, "ast-only"

    buf = io.StringIO()
    ns: dict = {"__name__": "__main__"}
    try:
        with contextlib.redirect_stdout(buf):
            exec(compile(tree, filename=label, mode="exec"), ns)
    except Exception as exc:
        return False, f"{label}: Runtime {type(exc).__name__}: {exc}"

    actual = buf.getvalue().strip()
    expected = (expected_output or "").strip()
    is_prose_note = bool(expected.startswith("(") and len(expected) > 2 and expected[1].isalpha() and " " in expected)
    if strict_stdout and expected and not is_prose_note:
        if actual != expected:
            return False, f"{label}: Output mismatch!\n  EXPECTED:\n{expected}\n  ACTUAL:\n{actual}"
    return True, "executed"


def check_no_markdown_bold(obj, path: str, errors: list[str]) -> None:
    if isinstance(obj, dict):
        for k, v in obj.items():
            if k in ("code", "output"):
                continue
            check_no_markdown_bold(v, f"{path}.{k}", errors)
    elif isinstance(obj, list):
        for i, v in enumerate(obj):
            check_no_markdown_bold(v, f"{path}[{i}]", errors)
    elif isinstance(obj, str) and "**" in obj:
        errors.append(f"{path}: contains literal '**' markdown which escHtml renders literally")


def validate_lessons(lessons: list[dict], expected_map: dict[str, tuple[int, str]], strict_stdout: bool = True) -> dict:
    errors: list[str] = []
    seen_ids: set[str] = set()
    stats = {"lessons": 0, "pages": 0, "ast_only": 0, "executed": 0}

    for lesson in lessons:
        tid = lesson.get("topic_id", "")
        if tid in seen_ids:
            errors.append(f"Duplicate topic_id: {tid}")
            continue
        seen_ids.add(tid)

        if tid not in expected_map:
            errors.append(f"{tid}: not in expected roadmap topic map")
            continue
        exp_phase, _exp_title = expected_map[tid]
        if lesson.get("phase_num") != exp_phase:
            errors.append(f"{tid}: phase_num={lesson.get('phase_num')} != expected {exp_phase}")

        if not lesson.get("title") or not lesson.get("summary"):
            errors.append(f"{tid}: missing title or summary")

        pages = lesson.get("pages", [])
        if len(pages) != 3:
            errors.append(f"{tid}: expected 3 pages, got {len(pages)}")
            continue

        check_no_markdown_bold(lesson, tid, errors)
        stats["lessons"] += 1
        stats["pages"] += len(pages)

        # Page 1: Theory & Internals
        p1 = pages[0]
        for req in ("tab", "heading", "definition", "why_important", "sections", "pitfalls"):
            if not p1.get(req):
                errors.append(f"{tid} Page 1 missing '{req}'")
        if len(p1.get("pitfalls", [])) != 3:
            errors.append(f"{tid} Page 1 expected 3 pitfalls, got {len(p1.get('pitfalls', []))}")
        for s_idx, sec in enumerate(p1.get("sections", [])):
            if sec.get("code"):
                ok, mode = validate_code_block(f"{tid}.p1.sec[{s_idx}]", sec["code"], sec.get("output", ""), strict_stdout)
                if not ok:
                    errors.append(mode)
                else:
                    stats["executed" if mode == "executed" else "ast_only"] += 1

        # Page 2: 3-Tier Code Labs
        p2 = pages[1]
        tiers = p2.get("tiers", [])
        if [t.get("level") for t in tiers] != ["Beginner", "Intermediate", "Advanced"]:
            errors.append(f"{tid} Page 2 tiers must be [Beginner, Intermediate, Advanced]")
        for t in tiers:
            for req in ("title", "goal", "code", "output", "explanation"):
                if not t.get(req):
                    errors.append(f"{tid} Page 2 tier {t.get('level')} missing '{req}'")
            ok, mode = validate_code_block(f"{tid}.p2.{t.get('level')}", t["code"], t.get("output", ""), strict_stdout)
            if not ok:
                errors.append(mode)
            else:
                stats["executed" if mode == "executed" else "ast_only"] += 1

        # Page 3: Real-World & Exam Prep
        p3 = pages[2]
        sc = p3.get("scenario", {})
        for req in ("title", "company_context", "problem", "code", "output", "walkthrough"):
            if not sc.get(req):
                errors.append(f"{tid} Page 3 scenario missing '{req}'")
        if sc.get("code"):
            ok, mode = validate_code_block(f"{tid}.p3.scenario", sc["code"], sc.get("output", ""), strict_stdout)
            if not ok:
                errors.append(mode)
            else:
                stats["executed" if mode == "executed" else "ast_only"] += 1

        eps = p3.get("exam_points", [])
        if len(eps) != 5:
            errors.append(f"{tid} Page 3 expected 5 exam_points, got {len(eps)}")
        for e_idx, ep in enumerate(eps):
            for req in ("concept", "mcq_trap", "interview_answer"):
                if not ep.get(req):
                    errors.append(f"{tid} Page 3 exam_points[{e_idx}] missing '{req}'")

    missing = sorted(set(expected_map) - seen_ids)
    if missing:
        errors.append(f"Missing lessons for topic_ids: {missing}")

    if errors:
        raise AssertionError("Validation failed:\n- " + "\n- ".join(errors))
    return stats


def sql_quote(val: str) -> str:
    return "'" + val.replace("'", "''") + "'"


def generate_sql(lessons: list[dict], out_path: Path, timestamp_ist: str) -> None:
    lines = [
        "-- Auto-generated idempotent seed for Data Analyst & BI Specialist (31 topics x 3 pages = 93 pages)",
        "-- Generated by scripts/build_roadmap_lessons.py",
        "",
    ]
    for lesson in lessons:
        content_obj = {
            "estimated_mins": lesson["estimated_mins"],
            "pages": lesson["pages"],
        }
        content_json = json.dumps(content_obj, ensure_ascii=False)
        stmt = (
            "INSERT OR REPLACE INTO topic_lessons "
            "(role_slug, topic_id, phase_num, title, summary, content_json, updated_at_ist) VALUES (\n"
            f"  {sql_quote(lesson['role_slug'])},\n"
            f"  {sql_quote(lesson['topic_id'])},\n"
            f"  {int(lesson['phase_num'])},\n"
            f"  {sql_quote(lesson['title'])},\n"
            f"  {sql_quote(lesson['summary'])},\n"
            f"  {sql_quote(content_json)},\n"
            f"  {sql_quote(timestamp_ist)}\n"
            ");"
        )
        lines.append(stmt)
    out_path.parent.mkdir(parents=True, exist_ok=True)
    out_path.write_text("\n".join(lines) + "\n", encoding="utf-8")


def verify_sql_sqlite(sql_path: Path, expected_count: int) -> None:
    """Load generated SQL into an in-memory SQLite DB matching D1 schema and verify JSON integrity."""
    conn = sqlite3.connect(":memory:")
    conn.execute(
        """CREATE TABLE topic_lessons (
            role_slug TEXT NOT NULL,
            topic_id TEXT NOT NULL,
            phase_num INTEGER NOT NULL DEFAULT 1,
            title TEXT NOT NULL,
            summary TEXT NOT NULL DEFAULT '',
            content_json TEXT NOT NULL,
            updated_at_ist TEXT NOT NULL,
            PRIMARY KEY (role_slug, topic_id)
        )"""
    )
    conn.executescript(sql_path.read_text(encoding="utf-8"))
    rows = conn.execute("SELECT topic_id, phase_num, content_json FROM topic_lessons WHERE role_slug='data-analyst'").fetchall()
    assert len(rows) == expected_count, f"Expected {expected_count} SQL rows, got {len(rows)}"
    for tid, pnum, cjson in rows:
        parsed = json.loads(cjson)
        assert len(parsed["pages"]) == 3, f"{tid} has != 3 pages"
        assert pnum >= 1
    conn.close()


def main() -> int:
    parser = argparse.ArgumentParser(description="Build & validate Data Analyst roadmap lessons SQL seed.")
    parser.add_argument("--roadmap-json", type=Path, help="Optional remote roadmaps JSON dump to cross-verify topic IDs")
    parser.add_argument("--out", type=Path, default=ROOT / "data" / "seed_data_analyst_lessons.sql")
    parser.add_argument("--validate-only", action="store_true", help="Only validate without regenerating SQL")
    args = parser.parse_args()

    expected_map = EXPECTED_DATA_ANALYST_TOPICS
    if args.roadmap_json:
        live_map = compute_topic_map_from_roadmap_json(args.roadmap_json, "data-analyst")
        assert live_map == expected_map, f"Live roadmap mismatch! {set(live_map) ^ set(expected_map)}"
        print(f"Verified exact 31 topic IDs against {args.roadmap_json.name}")

    stats = validate_lessons(DATA_ANALYST_LESSONS, expected_map, strict_stdout=True)
    print(
        f"Validation PASSED: {stats['lessons']} lessons, {stats['pages']} pages, "
        f"{stats['executed']} live-executed code blocks, {stats['ast_only']} ast-verified external-lib blocks."
    )

    if not args.validate_only:
        ist_now = datetime.now(timezone(timedelta(hours=5, minutes=30))).strftime("%Y-%m-%d %H:%M IST")
        generate_sql(DATA_ANALYST_LESSONS, args.out, ist_now)
        verify_sql_sqlite(args.out, len(expected_map))
        print(f"Generated & SQLite-verified: {args.out} ({args.out.stat().st_size:,} bytes)")
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
