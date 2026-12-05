#!/usr/bin/env python3
"""Deterministic builder, validator, and SQL seed generator for Full Stack Web Developer lessons.

Validates:
1. Exact topic_id and phase_num mapping against roadmaps.content_json for slug 'fullstack-react-node'
   (matching renderRoadmapDetailHtml's global itemIndex++ counter in cloudflare-worker/worker.js).
2. Strict 3-page lesson JSON schema matching renderTopicLessonHtml (pages[0..2], 3 pitfalls,
   3 tiers [Beginner/Intermediate/Advanced], 1 scenario, 5 exam_points, zero '**' in prose).
3. Syntax and runtime validation:
   - Pure JS/ESM blocks via `node --check` (and live execution when marked `node_exec`).
   - TypeScript blocks via Node native TS execution when marked `ts_exec`.
   - Standalone SQL blocks via in-memory `sqlite3` when marked `sqlite_exec`.
4. Idempotent SQL output (`INSERT OR REPLACE INTO topic_lessons ...`) and in-memory SQLite load check.
"""

from __future__ import annotations

import argparse
import json
import shutil
import sqlite3
import subprocess
import sys
import tempfile
from datetime import datetime, timedelta, timezone
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
sys.path.insert(0, str(ROOT / "scripts"))

from fullstack_data import FULLSTACK_LESSONS  # noqa: E402

ROLE_SLUG = "fullstack-react-node"

# Exact topic_id -> (phase_num, roadmap_topic_title) verified from remote D1 roadmaps.content_json
EXPECTED_FULLSTACK_TOPICS: dict[str, tuple[int, str]] = {
    "p0_t0": (1, "Semantic HTML5 landmarks, accessible forms, native dialog/popover & SEO metadata"),
    "p0_t1": (1, "CSS Flexbox, CSS Grid, responsive mobile-first layouts, fluid clamp() typography & Dark Mode variables"),
    "p0_t2": (1, "Tailwind CSS utility workflow, reusable design tokens & Chrome DevTools (DOM, Network, Lighthouse Core Web Vitals)"),
    "p0_t3": (1, "Git & GitHub fundamentals (branching, pull requests, resolving merge conflicts)"),
    "p1_t4": (2, "Closures, scope, hoisting, event loop (microtasks vs macrotasks), prototypes & ES modules"),
    "p1_t5": (2, "Array/Object transformations (map, filter, reduce), destructuring, Promises, async/await & Fetch API"),
    "p1_t6": (2, "TypeScript essentials: interfaces, union/literal types, generics, utility types (Partial, Pick, Omit) & Zod runtime validation"),
    "p2_t7": (3, "React components, JSX, props, state, controlled forms, custom hooks & rendering lifecycle"),
    "p2_t8": (3, "Server state & caching with TanStack Query + lightweight client state with Zustand / Context"),
    "p2_t9": (3, "Next.js App Router: Server vs Client Components, file-based routing, SSR/SSG, Server Actions & API routes"),
    "p2_t10": (3, "Accessible UI components, optimistic updates, pagination, URL search-param filters & error boundaries"),
    "p3_t11": (4, "Node.js runtime, streams, middleware architecture in Express / Hono & structured REST API design"),
    "p3_t12": (4, "Input validation with Zod, centralized error handling, file uploads (S3/Cloudflare R2 presigned URLs)"),
    "p3_t13": (4, "Authentication & Security: Argon2/bcrypt hashing, HttpOnly JWT / Session cookies, Google OAuth 2.0, RBAC, CORS, Rate-limiting & OWASP XSS/CSRF/SQLi protection"),
    "p4_t14": (5, "Relational SQL with PostgreSQL: schema design, Primary/Foreign keys, INNER/LEFT Joins, Aggregations, Indexes & Transactions"),
    "p4_t15": (5, "Type-safe ORM workflows with Prisma or Drizzle ORM (migrations, relations, preventing N+1 queries)"),
    "p4_t16": (5, "Document DB basics with MongoDB (indexes, aggregation pipeline) & Redis caching / rate-limiting"),
    "p5_t17": (6, "Unit/Component testing with Vitest + End-to-End browser testing with Playwright"),
    "p5_t18": (6, "Dockerizing full-stack apps, GitHub Actions CI & deploying on Cloudflare / Vercel / Render / AWS"),
    "p5_t19": (6, "AI API integration for web devs (streaming LLM chat / smart search inside Next.js/Node)"),
    "p5_t20": (6, "Capstones: (1) SaaS Job & Applicant Tracking Portal (Next.js + Postgres + OAuth), (2) Real-Time Collaborative Workspace / E-Commerce Platform"),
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


def strip_internal_keys(obj):
    """Recursively strip underscore-prefixed validator metadata before JSON serialization."""
    if isinstance(obj, dict):
        return {k: strip_internal_keys(v) for k, v in obj.items() if not str(k).startswith("_")}
    if isinstance(obj, list):
        return [strip_internal_keys(v) for v in obj]
    return obj


def check_no_markdown_bold(obj, path: str, errors: list[str]) -> None:
    if isinstance(obj, dict):
        for k, v in obj.items():
            if k in ("code", "output") or str(k).startswith("_"):
                continue
            check_no_markdown_bold(v, f"{path}.{k}", errors)
    elif isinstance(obj, list):
        for i, v in enumerate(obj):
            check_no_markdown_bold(v, f"{path}[{i}]", errors)
    elif isinstance(obj, str) and "**" in obj:
        errors.append(f"{path}: contains literal '**' markdown which escHtml renders literally")


def _detect_verify_mode(block: dict) -> str:
    explicit = block.get("_verify")
    if explicit:
        return str(explicit)
    code = (block.get("code") or "").lstrip()
    upper = code.upper()
    if upper.startswith(("CREATE TABLE", "WITH ", "SELECT ", "INSERT ", "PRAGMA ", "-- SQL")):
        if not any(kw in upper for kw in ("SERIAL", "TIMESTAMPTZ", "JSONB", "RETURNING", "EXPLAIN ANALYZE", "ILIKE", "CREATE TYPE")):
            return "sqlite_exec"
    return "snippet"


def validate_code_block(
    label: str,
    block: dict,
    node_bin: str | None,
    tmp_dir: Path,
    strict_stdout: bool,
) -> tuple[bool, str]:
    """Validate JS via node --check/run, TS via node run, or standalone SQL via sqlite3."""
    code = block.get("code", "")
    expected_output = (block.get("output") or "").strip()
    mode = _detect_verify_mode(block)

    if mode in ("node_check", "node_exec"):
        if not node_bin:
            return True, "node_skipped"
        ext = ".cjs" if ("require(" in code or "module.exports" in code) and "import " not in code else ".mjs"
        file_path = tmp_dir / f"{label.replace('.', '_')}{ext}"
        file_path.write_text(code, encoding="utf-8")
        chk = subprocess.run([node_bin, "--check", str(file_path)], capture_output=True, text=True, timeout=15)
        if chk.returncode != 0:
            return False, f"{label}: node --check failed:\n{chk.stderr.strip()}"
        if mode == "node_exec":
            run = subprocess.run([node_bin, str(file_path)], capture_output=True, text=True, timeout=15)
            if run.returncode != 0:
                return False, f"{label}: node execution failed (rc={run.returncode}):\n{run.stderr.strip()}"
            actual = run.stdout.strip()
            if strict_stdout and expected_output and actual != expected_output:
                return False, f"{label}: Node output mismatch!\n  EXPECTED:\n{expected_output}\n  ACTUAL:\n{actual}"
            return True, "node_exec"
        return True, "node_check"

    if mode == "ts_exec":
        if not node_bin:
            return True, "node_skipped"
        file_path = tmp_dir / f"{label.replace('.', '_')}.ts"
        file_path.write_text(code, encoding="utf-8")
        run = subprocess.run([node_bin, str(file_path)], capture_output=True, text=True, timeout=15)
        if run.returncode != 0:
            return False, f"{label}: TypeScript execution failed (rc={run.returncode}):\n{run.stderr.strip()}"
        actual = run.stdout.strip()
        if strict_stdout and expected_output and actual != expected_output:
            return False, f"{label}: TS output mismatch!\n  EXPECTED:\n{expected_output}\n  ACTUAL:\n{actual}"
        return True, "ts_exec"

    if mode == "sqlite_exec":
        conn = sqlite3.connect(":memory:")
        try:
            conn.executescript(code)
            # If the final statement is a SELECT, run it to verify row count/execution
            stmts = [s.strip() for s in code.split(";") if s.strip()]
            if stmts and stmts[-1].upper().lstrip().startswith(("SELECT", "WITH", "EXPLAIN")):
                rows = conn.execute(stmts[-1]).fetchall()
                if block.get("_expected_rows") is not None and len(rows) != block["_expected_rows"]:
                    return False, f"{label}: SQLite row count {len(rows)} != expected {block['_expected_rows']}"
        except sqlite3.Error as exc:
            return False, f"{label}: SQLite error: {exc}"
        finally:
            conn.close()
        return True, "sqlite_exec"

    return True, "snippet"


def validate_lessons(lessons: list[dict], expected_map: dict[str, tuple[int, str]], strict_stdout: bool = True) -> dict:
    errors: list[str] = []
    seen_ids: set[str] = set()
    stats = {
        "lessons": 0,
        "pages": 0,
        "node_exec": 0,
        "node_check": 0,
        "ts_exec": 0,
        "sqlite_exec": 0,
        "snippet": 0,
        "node_skipped": 0,
    }
    node_bin = shutil.which("node")

    with tempfile.TemporaryDirectory() as td:
        tmp_dir = Path(td)
        for lesson in lessons:
            tid = lesson.get("topic_id", "")
            if tid in seen_ids:
                errors.append(f"Duplicate topic_id: {tid}")
                continue
            seen_ids.add(tid)

            if lesson.get("role_slug") != ROLE_SLUG:
                errors.append(f"{tid}: role_slug={lesson.get('role_slug')} != {ROLE_SLUG}")
                continue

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
            for pf_idx, pf in enumerate(p1.get("pitfalls", [])):
                if not pf.get("trap") or not pf.get("fix"):
                    errors.append(f"{tid} Page 1 pitfall[{pf_idx}] missing trap or fix")
            for s_idx, sec in enumerate(p1.get("sections", [])):
                if not sec.get("title"):
                    errors.append(f"{tid} Page 1 section[{s_idx}] missing title")
                if sec.get("code"):
                    ok, mode = validate_code_block(f"{tid}.p1.sec{s_idx}", sec, node_bin, tmp_dir, strict_stdout)
                    if not ok:
                        errors.append(mode)
                    else:
                        stats[mode] += 1

            # Page 2: 3-Tier Code Labs
            p2 = pages[1]
            for req in ("tab", "heading"):
                if not p2.get(req):
                    errors.append(f"{tid} Page 2 missing '{req}'")
            tiers = p2.get("tiers", [])
            if [t.get("level") for t in tiers] != ["Beginner", "Intermediate", "Advanced"]:
                errors.append(f"{tid} Page 2 tiers must be [Beginner, Intermediate, Advanced]")
            for t in tiers:
                for req in ("title", "goal", "code", "output", "explanation"):
                    if not t.get(req):
                        errors.append(f"{tid} Page 2 tier {t.get('level')} missing '{req}'")
                ok, mode = validate_code_block(f"{tid}.p2.{t.get('level')}", t, node_bin, tmp_dir, strict_stdout)
                if not ok:
                    errors.append(mode)
                else:
                    stats[mode] += 1

            # Page 3: Real-World & Exam Prep
            p3 = pages[2]
            for req in ("tab", "heading"):
                if not p3.get(req):
                    errors.append(f"{tid} Page 3 missing '{req}'")
            sc = p3.get("scenario", {})
            for req in ("title", "company_context", "problem", "code", "output", "walkthrough"):
                if not sc.get(req):
                    errors.append(f"{tid} Page 3 scenario missing '{req}'")
            if sc.get("code"):
                ok, mode = validate_code_block(f"{tid}.p3.scenario", sc, node_bin, tmp_dir, strict_stdout)
                if not ok:
                    errors.append(mode)
                else:
                    stats[mode] += 1

            eps = p3.get("exam_points", [])
            if len(eps) != 5:
                errors.append(f"{tid} Page 3 expected 5 exam_points, got {len(eps)}")
            for e_idx, ep in enumerate(eps):
                for req in ("concept", "mcq_trap", "interview_answer"):
                    if not ep.get(req):
                        errors.append(f"{tid} Page 3 exam_points[{e_idx}] missing '{req}'")

    missing = sorted(set(expected_map) - seen_ids)
    extra = sorted(seen_ids - set(expected_map))
    if missing:
        errors.append(f"Missing lessons for topic_ids: {missing}")
    if extra:
        errors.append(f"Extra unexpected topic_ids: {extra}")

    if errors:
        raise AssertionError("Validation failed:\n- " + "\n- ".join(errors))
    return stats


def sql_quote(val: str) -> str:
    return "'" + val.replace("'", "''") + "'"


def generate_sql(lessons: list[dict], out_path: Path, timestamp_ist: str) -> None:
    lines = [
        f"-- Auto-generated idempotent seed for Full Stack Web Developer ({len(lessons)} topics x 3 pages = {len(lessons) * 3} pages)",
        "-- Generated by scripts/build_fullstack_lessons.py",
        "",
    ]
    for lesson in lessons:
        clean_pages = strip_internal_keys(lesson["pages"])
        content_obj = {
            "estimated_mins": lesson["estimated_mins"],
            "pages": clean_pages,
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
    rows = conn.execute(
        "SELECT topic_id, phase_num, content_json FROM topic_lessons WHERE role_slug=?",
        (ROLE_SLUG,),
    ).fetchall()
    assert len(rows) == expected_count, f"Expected {expected_count} SQL rows, got {len(rows)}"
    for tid, pnum, cjson in rows:
        parsed = json.loads(cjson)
        assert len(parsed["pages"]) == 3, f"{tid} has != 3 pages"
        assert pnum >= 1
    conn.close()


def main() -> int:
    parser = argparse.ArgumentParser(description="Build & validate Full Stack Web Developer roadmap lessons SQL seed.")
    parser.add_argument("--roadmap-json", type=Path, help="Optional remote roadmaps JSON dump to cross-verify topic IDs")
    parser.add_argument("--out", type=Path, default=ROOT / "data" / "seed_fullstack_lessons.sql")
    parser.add_argument("--validate-only", action="store_true", help="Only validate lessons and SQL seed without regenerating SQL")
    args = parser.parse_args()

    expected_map = EXPECTED_FULLSTACK_TOPICS
    if args.roadmap_json:
        live_map = compute_topic_map_from_roadmap_json(args.roadmap_json, ROLE_SLUG)
        assert live_map == expected_map, f"Live roadmap mismatch! {set(live_map) ^ set(expected_map)}"
        print(f"Verified exact {len(expected_map)} topic IDs against {args.roadmap_json.name}")

    stats = validate_lessons(FULLSTACK_LESSONS, expected_map, strict_stdout=True)
    print(
        f"Validation PASSED: {stats['lessons']} lessons, {stats['pages']} pages | "
        f"node_exec={stats['node_exec']}, node_check={stats['node_check']}, "
        f"ts_exec={stats['ts_exec']}, sqlite_exec={stats['sqlite_exec']}, "
        f"snippets={stats['snippet']}, node_skipped={stats['node_skipped']}."
    )

    if not args.validate_only:
        ist_now = datetime.now(timezone(timedelta(hours=5, minutes=30))).strftime("%Y-%m-%d %H:%M IST")
        generate_sql(FULLSTACK_LESSONS, args.out, ist_now)
        verify_sql_sqlite(args.out, len(expected_map))
        print(f"Generated & SQLite-verified: {args.out} ({args.out.stat().st_size:,} bytes)")
    elif args.out.exists():
        verify_sql_sqlite(args.out, len(expected_map))
        print(f"SQLite-verified existing seed: {args.out} ({args.out.stat().st_size:,} bytes)")
    else:
        raise FileNotFoundError(f"Expected SQL seed not found for --validate-only verification: {args.out}")

    return 0


if __name__ == "__main__":
    raise SystemExit(main())
