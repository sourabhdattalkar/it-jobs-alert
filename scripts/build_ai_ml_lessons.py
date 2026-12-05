#!/usr/bin/env python3
"""Standalone builder, validator, and SQL seed generator for AI-ML Engineer roadmap lessons.

Validates:
1. Exact 100% topic_id and phase_num match against remote D1 roadmaps.content_json
   (matching renderRoadmapDetailHtml's global itemIndex++ counter in cloudflare-worker/worker.js).
2. Strict 3-page lesson JSON schema matching renderTopicLessonHtml:
   - 3 pages per lesson, 3 pitfalls on Page 1, 3 tiers (Beginner/Intermediate/Advanced) on Page 2,
     1 scenario + 5 exam_points on Page 3, zero literal '**' outside code/output spans.
3. Python ast.parse() on EVERY code block (0 syntax errors).
4. Live execution + exact stdout verification for all pure-Python stdlib / sqlite3 / asyncio snippets.
5. In-memory SQLite execution of data/seed_ai_ml_lessons.sql (PRAGMA integrity_check + exact 32-row check).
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

from ai_ml_data import AI_ML_LESSONS, EXPECTED_AI_ML_TOPICS  # noqa: E402

ROLE_SLUG = "ai-ml-engineer"

EXTERNAL_MODULES = {
    "agents",
    "anthropic",
    "chromadb",
    "cohere",
    "crewai",
    "datasets",
    "docling",
    "e2b_code_interpreter",
    "faster_whisper",
    "fastapi",
    "google",
    "httpx",
    "langchain_core",
    "langchain_google_genai",
    "langchain_mcp_adapters",
    "langchain_openai",
    "langfuse",
    "langgraph",
    "livekit",
    "mcp",
    "numpy",
    "openai",
    "pgvector",
    "phoenix",
    "pinecone",
    "playwright",
    "presidio_analyzer",
    "presidio_anonymizer",
    "psycopg",
    "pydantic",
    "pydantic_ai",
    "qdrant_client",
    "ragas",
    "redisvl",
    "sklearn",
    "torch",
    "ultralytics",
    "unstructured",
    "xgboost",
}


def compute_topic_map_from_roadmap_json(roadmap_json_path: Path, slug: str = ROLE_SLUG) -> dict[str, tuple[int, str]]:
    """Mirror renderRoadmapDetailHtml's exact global itemIndex++ topic ID assignment."""
    raw = json.loads(roadmap_json_path.read_text(encoding="utf-8-sig"))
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


def validate_code_block(label: str, code: str, expected_output: str, strict_stdout: bool = True) -> tuple[bool, str]:
    """Parse Python AST on every block and execute pure-Python blocks to verify exact stdout."""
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
    if strict_stdout and expected and actual != expected:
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
        errors.append(f"{path}: contains literal '**' markdown outside code/output")


def validate_lessons(lessons: list[dict], expected_map: dict[str, tuple[int, str]], strict_stdout: bool = True) -> dict:
    errors: list[str] = []
    seen_ids: set[str] = set()
    stats = {
        "lessons": 0,
        "pages": 0,
        "code_blocks": 0,
        "executed": 0,
        "ast_only": 0,
        "pitfalls": 0,
        "tiers": 0,
        "scenarios": 0,
        "exam_points": 0,
    }

    for lesson in lessons:
        tid = lesson.get("topic_id", "")
        if lesson.get("role_slug") != ROLE_SLUG:
            errors.append(f"{tid}: role_slug={lesson.get('role_slug')!r} != {ROLE_SLUG!r}")
        if tid in seen_ids:
            errors.append(f"Duplicate topic_id: {tid}")
            continue
        seen_ids.add(tid)

        if tid not in expected_map:
            errors.append(f"{tid}: extra/unknown topic_id not in expected roadmap map")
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
        pitfalls = p1.get("pitfalls", [])
        if len(pitfalls) != 3:
            errors.append(f"{tid} Page 1 expected 3 pitfalls, got {len(pitfalls)}")
        for pf_idx, pf in enumerate(pitfalls):
            if not pf.get("trap") or not pf.get("fix"):
                errors.append(f"{tid} Page 1 pitfall[{pf_idx}] missing trap or fix")
        stats["pitfalls"] += len(pitfalls)

        for s_idx, sec in enumerate(p1.get("sections", [])):
            if not sec.get("title"):
                errors.append(f"{tid} Page 1 section[{s_idx}] missing title")
            if sec.get("code"):
                stats["code_blocks"] += 1
                ok, mode = validate_code_block(f"{tid}.p1.sec[{s_idx}]", sec["code"], sec.get("output", ""), strict_stdout)
                if not ok:
                    errors.append(mode)
                else:
                    stats["executed" if mode == "executed" else "ast_only"] += 1

        # Page 2: 3-Tier Code Labs
        p2 = pages[1]
        for req in ("tab", "heading", "tiers"):
            if not p2.get(req):
                errors.append(f"{tid} Page 2 missing '{req}'")
        tiers = p2.get("tiers", [])
        if [t.get("level") for t in tiers] != ["Beginner", "Intermediate", "Advanced"]:
            errors.append(f"{tid} Page 2 tiers must be [Beginner, Intermediate, Advanced]")
        stats["tiers"] += len(tiers)
        for t in tiers:
            for req in ("title", "goal", "code", "output", "explanation"):
                if not t.get(req):
                    errors.append(f"{tid} Page 2 tier {t.get('level')} missing '{req}'")
            stats["code_blocks"] += 1
            ok, mode = validate_code_block(f"{tid}.p2.{t.get('level')}", t["code"], t.get("output", ""), strict_stdout)
            if not ok:
                errors.append(mode)
            else:
                stats["executed" if mode == "executed" else "ast_only"] += 1

        # Page 3: Real-World Scenario & Exam Prep
        p3 = pages[2]
        for req in ("tab", "heading", "scenario", "exam_points"):
            if not p3.get(req):
                errors.append(f"{tid} Page 3 missing '{req}'")
        sc = p3.get("scenario", {})
        for req in ("title", "company_context", "problem", "code", "output", "walkthrough"):
            if not sc.get(req):
                errors.append(f"{tid} Page 3 scenario missing '{req}'")
        if sc:
            stats["scenarios"] += 1
        if sc.get("code"):
            stats["code_blocks"] += 1
            ok, mode = validate_code_block(f"{tid}.p3.scenario", sc["code"], sc.get("output", ""), strict_stdout)
            if not ok:
                errors.append(mode)
            else:
                stats["executed" if mode == "executed" else "ast_only"] += 1

        eps = p3.get("exam_points", [])
        if len(eps) != 5:
            errors.append(f"{tid} Page 3 expected 5 exam_points, got {len(eps)}")
        stats["exam_points"] += len(eps)
        for e_idx, ep in enumerate(eps):
            for req in ("concept", "mcq_trap", "interview_answer"):
                if not ep.get(req):
                    errors.append(f"{tid} Page 3 exam_points[{e_idx}] missing '{req}'")

    missing = sorted(set(expected_map) - seen_ids)
    extra = sorted(seen_ids - set(expected_map))
    if missing:
        errors.append(f"Missing lessons for topic_ids: {missing}")
    if extra:
        errors.append(f"Extra lessons for unknown topic_ids: {extra}")

    if errors:
        raise AssertionError("Validation failed:\n- " + "\n- ".join(errors))
    return stats


def sql_quote(val: str) -> str:
    return "'" + val.replace("'", "''") + "'"


def generate_sql(lessons: list[dict], out_path: Path, timestamp_ist: str) -> None:
    total_pages = sum(len(x.get("pages", [])) for x in lessons)
    lines = [
        f"-- Auto-generated idempotent seed for {ROLE_SLUG} ({len(lessons)} topics x 3 pages = {total_pages} pages)",
        "-- Generated by scripts/build_ai_ml_lessons.py",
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


def verify_sql_sqlite(sql_path: Path, expected_map: dict[str, tuple[int, str]]) -> dict[str, object]:
    """Load generated SQL into an in-memory SQLite DB matching D1 schema and verify PRAGMA integrity_check."""
    if not sql_path.exists():
        raise FileNotFoundError(f"SQL seed file not found: {sql_path}")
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
    integrity = conn.execute("PRAGMA integrity_check").fetchone()[0]
    assert integrity == "ok", f"SQLite PRAGMA integrity_check failed: {integrity}"

    rows = conn.execute(
        "SELECT topic_id, phase_num, title, summary, content_json FROM topic_lessons WHERE role_slug = ?",
        (ROLE_SLUG,),
    ).fetchall()
    assert len(rows) == len(expected_map), f"Expected {len(expected_map)} SQL rows, got {len(rows)}"

    seen: dict[str, int] = {}
    for tid, pnum, title, summary, cjson in rows:
        assert title.strip() and summary.strip(), f"Empty title/summary in SQL row {tid}"
        parsed = json.loads(cjson)
        assert len(parsed.get("pages", [])) == 3, f"SQL row {tid} has != 3 pages"
        seen[tid] = pnum

    expected_phases = {tid: phase for tid, (phase, _title) in expected_map.items()}
    assert seen == expected_phases, f"SQL topic_id/phase_num mismatch: {set(seen) ^ set(expected_phases)}"
    conn.close()
    return {
        "integrity_check": integrity,
        "sql_rows": len(rows),
        "sql_bytes": sql_path.stat().st_size,
    }


def main() -> int:
    parser = argparse.ArgumentParser(description="Build & validate AI-ML Engineer roadmap lessons SQL seed.")
    parser.add_argument("--roadmap-json", type=Path, help="Optional remote roadmaps JSON dump to cross-verify topic IDs")
    parser.add_argument("--out", type=Path, default=ROOT / "data" / "seed_ai_ml_lessons.sql")
    parser.add_argument("--validate-only", action="store_true", help="Validate lessons + existing SQL without regenerating SQL")
    args = parser.parse_args()

    expected_map = EXPECTED_AI_ML_TOPICS
    if args.roadmap_json:
        live_map = compute_topic_map_from_roadmap_json(args.roadmap_json, ROLE_SLUG)
        assert live_map == expected_map, f"Live roadmap mismatch! {set(live_map) ^ set(expected_map)}"
        print(f"Verified exact {len(live_map)} topic IDs against {args.roadmap_json.name}")

    stats = validate_lessons(AI_ML_LESSONS, expected_map, strict_stdout=True)
    print(
        f"Lesson validation PASSED: {stats['lessons']} topics x 3 = {stats['pages']} pages | "
        f"{stats['code_blocks']} code blocks ({stats['executed']} live-executed, {stats['ast_only']} ast-verified) | "
        f"{stats['pitfalls']} pitfalls, {stats['tiers']} tiers, {stats['scenarios']} scenarios, {stats['exam_points']} exam_points."
    )

    if not args.validate_only:
        ist_now = datetime.now(timezone(timedelta(hours=5, minutes=30))).strftime("%Y-%m-%d %H:%M IST")
        generate_sql(AI_ML_LESSONS, args.out, ist_now)
        print(f"Generated SQL seed: {args.out}")

    sql_stats = verify_sql_sqlite(args.out, expected_map)
    print(
        f"SQLite verification PASSED: PRAGMA integrity_check={sql_stats['integrity_check']}, "
        f"rows={sql_stats['sql_rows']}/{len(expected_map)}, size={sql_stats['sql_bytes']:,} bytes."
    )
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
