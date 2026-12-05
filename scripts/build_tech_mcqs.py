#!/usr/bin/env python3
"""Deterministic builder, validator, and SQL seed generator for the 1,200-question Tech MCQ Bank.

Schema:
  8 core technologies x 3 levels (beginner, intermediate, advanced) x 50 MCQs = 1,200 MCQs.

Usage:
  python scripts/build_tech_mcqs.py
  python scripts/build_tech_mcqs.py --validate-only
"""

from __future__ import annotations

import argparse
import ast
import json
import re
import sqlite3
import sys
from collections import Counter
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
sys.path.insert(0, str(ROOT / "scripts"))

TECH_SPECS: list[tuple[str, str]] = [
    ("python", "Python Programming & Backend"),
    ("sql", "SQL & Relational Databases"),
    ("javascript", "JavaScript (ES6+ & DOM/Async)"),
    ("react", "React & Modern Frontend"),
    ("java", "Core Java & OOP/Collections"),
    ("html-css", "HTML5 & Modern CSS"),
    ("excel-powerbi", "Excel, Power Query & Power BI / DAX"),
    ("qa-testing", "QA Manual, Selenium/Playwright & API Testing"),
]

LEVELS: tuple[str, ...] = ("beginner", "intermediate", "advanced")
QUESTIONS_PER_LEVEL = 50
EXPECTED_TOTAL = len(TECH_SPECS) * len(LEVELS) * QUESTIONS_PER_LEVEL  # 1,200

PLACEHOLDER_PATTERNS = (
    re.compile(r"\boption\s*[a-d1-4]\b", re.IGNORECASE),
    re.compile(r"\bplaceholder\b", re.IGNORECASE),
    re.compile(r"\btodo\b", re.IGNORECASE),
    re.compile(r"\btbd\b", re.IGNORECASE),
    re.compile(r"\blorem\s+ipsum\b", re.IGNORECASE),
    re.compile(r"\bdummy\s+answer\b", re.IGNORECASE),
)

# Detect unescaped markdown bold tokens like **bold** outside backtick spans/fences.
MARKDOWN_BOLD_RE = re.compile(r"\*\*[^*\n]+?\*\*")
FENCED_CODE_RE = re.compile(r"```(?:python|py)?\s*\n(.*?)```", re.DOTALL)
INLINE_CODE_RE = re.compile(r"`[^`]*`")

SCHEMA_SQL = """CREATE TABLE IF NOT EXISTS mcq_bank (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  tech_slug TEXT NOT NULL,
  level TEXT NOT NULL,
  q_num INTEGER NOT NULL,
  question TEXT NOT NULL,
  options_json TEXT NOT NULL,
  correct_idx INTEGER NOT NULL,
  explanation TEXT NOT NULL,
  UNIQUE(tech_slug, level, q_num)
);"""


def load_all_mcqs() -> dict[str, dict[str, list[dict]]]:
    """Load the 8 technology MCQ banks from scripts/mcq_data."""
    from mcq_data import ALL_TECH_MCQS  # noqa: E402

    return ALL_TECH_MCQS


def strip_code_spans(text: str) -> str:
    """Remove fenced and inline backtick code spans so **kwargs / 2**3 are not flagged as markdown bold."""
    cleaned = FENCED_CODE_RE.sub(" ", text)
    cleaned = INLINE_CODE_RE.sub(" ", cleaned)
    return cleaned


def extract_python_snippets(question_text: str) -> list[str]:
    """Extract fenced or multi-line backtick Python snippets for ast.parse verification."""
    snippets: list[str] = []
    for match in FENCED_CODE_RE.finditer(question_text):
        code = match.group(1).strip()
        if code:
            snippets.append(code)
    # Also check multi-line inline backticks if any exist outside fences
    no_fences = FENCED_CODE_RE.sub("", question_text)
    for match in re.finditer(r"`([^`]+)`", no_fences):
        inner = match.group(1)
        if "\n" in inner and inner.strip():
            snippets.append(inner.strip())
    return snippets


def validate_bank(bank: dict[str, dict[str, list[dict]]]) -> dict:
    """Validate structure, counts, uniqueness, answer balance, formatting, and Python AST."""
    errors: list[str] = []
    expected_slugs = [slug for slug, _ in TECH_SPECS]
    actual_slugs = list(bank.keys())
    if set(actual_slugs) != set(expected_slugs):
        missing = sorted(set(expected_slugs) - set(actual_slugs))
        extra = sorted(set(actual_slugs) - set(expected_slugs))
        errors.append(f"Tech slug mismatch. Missing={missing}, Extra={extra}")

    seen_questions: dict[str, str] = {}
    global_idx_counts: Counter[int] = Counter()
    tech_counts: dict[str, dict[str, int]] = {}
    tech_idx_counts: dict[str, Counter[int]] = {}
    ast_checked = 0
    total_questions = 0

    for slug in expected_slugs:
        if slug not in bank:
            continue
        levels_dict = bank[slug]
        if set(levels_dict.keys()) != set(LEVELS):
            errors.append(f"[{slug}] Level keys mismatch: {sorted(levels_dict.keys())}")
            continue

        tech_counts[slug] = {}
        tech_idx_counts[slug] = Counter()

        for level in LEVELS:
            items = levels_dict[level]
            tech_counts[slug][level] = len(items)
            if len(items) != QUESTIONS_PER_LEVEL:
                errors.append(f"[{slug}/{level}] Expected {QUESTIONS_PER_LEVEL} questions, got {len(items)}")

            for idx, item in enumerate(items, start=1):
                total_questions += 1
                loc = f"{slug}/{level}#{idx}"

                if not isinstance(item, dict):
                    errors.append(f"{loc}: Item must be a dict")
                    continue

                question = item.get("question", "")
                options = item.get("options", [])
                correct_idx = item.get("correct_idx")
                explanation = item.get("explanation", "")

                if not isinstance(question, str) or len(question.strip()) < 12:
                    errors.append(f"{loc}: Question missing or too short")
                    continue

                norm_q = re.sub(r"\s+", " ", question.strip()).lower()
                if norm_q in seen_questions:
                    errors.append(f"{loc}: Duplicate question (also at {seen_questions[norm_q]})")
                else:
                    seen_questions[norm_q] = loc

                if not isinstance(options, list) or len(options) != 4:
                    errors.append(f"{loc}: Must have exactly 4 options, got {len(options) if isinstance(options, list) else type(options).__name__}")
                    continue

                stripped_opts = []
                for o_i, opt in enumerate(options):
                    if not isinstance(opt, str) or not opt.strip():
                        errors.append(f"{loc}: Option {o_i} is empty")
                    else:
                        stripped_opts.append(opt.strip())
                if len(set(stripped_opts)) != 4:
                    errors.append(f"{loc}: Options are not 4 unique strings: {options}")

                if not isinstance(correct_idx, int) or isinstance(correct_idx, bool) or correct_idx not in (0, 1, 2, 3):
                    errors.append(f"{loc}: Invalid correct_idx={correct_idx!r}")
                else:
                    global_idx_counts[correct_idx] += 1
                    tech_idx_counts[slug][correct_idx] += 1

                if not isinstance(explanation, str) or len(explanation.strip()) < 15:
                    errors.append(f"{loc}: Explanation missing or too short")

                # Check formatting rules: no placeholder text, no unescaped markdown **bold**
                for field_name, text_val in [
                    ("question", question),
                    ("explanation", explanation),
                    *((f"option[{i}]", o) for i, o in enumerate(options)),
                ]:
                    prose_only = strip_code_spans(text_val)
                    for pat in PLACEHOLDER_PATTERNS:
                        target_text = prose_only if "placeholder" in pat.pattern else text_val
                        if pat.search(target_text):
                            errors.append(f"{loc} ({field_name}): Placeholder pattern matched: {pat.pattern!r}")
                    if MARKDOWN_BOLD_RE.search(prose_only) or "**" in prose_only:
                        errors.append(f"{loc} ({field_name}): Unescaped '**' token outside code spans in {text_val!r}")

                # AST check for Python snippets
                if slug == "python":
                    for snip in extract_python_snippets(question):
                        try:
                            ast.parse(snip)
                            ast_checked += 1
                        except SyntaxError as exc:
                            errors.append(f"{loc}: Python snippet SyntaxError at line {exc.lineno}: {exc.msg}\n{snip}")

    if total_questions != EXPECTED_TOTAL:
        errors.append(f"Total question count mismatch: expected {EXPECTED_TOTAL}, got {total_questions}")

    # Balance check: globally each index 0..3 should be >= 220 (~18%+) and per-tech >= 20 (~13%+)
    for i in range(4):
        if global_idx_counts[i] < 220:
            errors.append(
                f"Global correct_idx={i} underrepresented: {global_idx_counts[i]} / {EXPECTED_TOTAL} "
                f"(counts={dict(sorted(global_idx_counts.items()))})"
            )
    for slug, counts in tech_idx_counts.items():
        for i in range(4):
            if counts[i] < 20:
                errors.append(
                    f"[{slug}] correct_idx={i} underrepresented: {counts[i]} / 150 "
                    f"(counts={dict(sorted(counts.items()))})"
                )

    if errors:
        preview = "\n- ".join(errors[:50])
        more = f"\n... and {len(errors) - 50} more errors." if len(errors) > 50 else ""
        raise AssertionError(f"MCQ Bank Validation FAILED ({len(errors)} errors):\n- {preview}{more}")

    return {
        "total": total_questions,
        "tech_counts": tech_counts,
        "global_idx_counts": dict(sorted(global_idx_counts.items())),
        "tech_idx_counts": {k: dict(sorted(v.items())) for k, v in tech_idx_counts.items()},
        "ast_checked": ast_checked,
    }


def sql_quote(val: str) -> str:
    return "'" + val.replace("'", "''") + "'"


def generate_sql(bank: dict[str, dict[str, list[dict]]], out_path: Path) -> None:
    """Write idempotent SQL seed file for mcq_bank."""
    lines = [
        "-- Auto-generated 1,200-question original Tech MCQ Bank (8 technologies x 150 MCQs)",
        "-- Generated by scripts/build_tech_mcqs.py",
        "",
        SCHEMA_SQL,
        "",
    ]
    for slug, _title in TECH_SPECS:
        lines.append(f"-- === {slug} (150 questions: 50 beginner, 50 intermediate, 50 advanced) ===")
        for level in LEVELS:
            for q_num, item in enumerate(bank[slug][level], start=1):
                options_json = json.dumps([o.strip() for o in item["options"]], ensure_ascii=False)
                stmt = (
                    "INSERT OR REPLACE INTO mcq_bank "
                    "(tech_slug, level, q_num, question, options_json, correct_idx, explanation) VALUES (\n"
                    f"  {sql_quote(slug)},\n"
                    f"  {sql_quote(level)},\n"
                    f"  {q_num},\n"
                    f"  {sql_quote(item['question'].strip())},\n"
                    f"  {sql_quote(options_json)},\n"
                    f"  {int(item['correct_idx'])},\n"
                    f"  {sql_quote(item['explanation'].strip())}\n"
                    ");"
                )
                lines.append(stmt)
        lines.append("")

    out_path.parent.mkdir(parents=True, exist_ok=True)
    out_path.write_text("\n".join(lines), encoding="utf-8")


def verify_sql_sqlite(sql_path: Path) -> dict[str, dict[str, int]]:
    """Execute generated SQL in an in-memory SQLite DB and verify all 1,200 rows."""
    if not sql_path.exists():
        raise FileNotFoundError(f"SQL seed file not found: {sql_path}")

    conn = sqlite3.connect(":memory:")
    conn.executescript(sql_path.read_text(encoding="utf-8"))

    total = conn.execute("SELECT COUNT(*) FROM mcq_bank").fetchone()[0]
    assert total == EXPECTED_TOTAL, f"SQLite expected {EXPECTED_TOTAL} rows, got {total}"

    rows = conn.execute(
        "SELECT tech_slug, level, q_num, question, options_json, correct_idx, explanation FROM mcq_bank"
    ).fetchall()

    counts: dict[str, dict[str, int]] = {}
    seen_q: set[str] = set()
    for tech_slug, level, q_num, question, options_json, correct_idx, explanation in rows:
        counts.setdefault(tech_slug, {}).setdefault(level, 0)
        counts[tech_slug][level] += 1
        assert 1 <= q_num <= QUESTIONS_PER_LEVEL, f"Invalid q_num {q_num} for {tech_slug}/{level}"
        opts = json.loads(options_json)
        assert isinstance(opts, list) and len(opts) == 4 and len(set(opts)) == 4, f"Bad options_json at {tech_slug}/{level}#{q_num}"
        assert correct_idx in (0, 1, 2, 3), f"Bad correct_idx={correct_idx} at {tech_slug}/{level}#{q_num}"
        assert explanation.strip(), f"Empty explanation at {tech_slug}/{level}#{q_num}"
        norm_q = re.sub(r"\s+", " ", question.strip()).lower()
        assert norm_q not in seen_q, f"Duplicate question in SQLite at {tech_slug}/{level}#{q_num}"
        seen_q.add(norm_q)

    for slug, _ in TECH_SPECS:
        for level in LEVELS:
            got = counts.get(slug, {}).get(level, 0)
            assert got == QUESTIONS_PER_LEVEL, f"SQLite count mismatch for {slug}/{level}: {got}"

    conn.close()
    return counts


def main() -> int:
    parser = argparse.ArgumentParser(description="Build & validate the 1,200-question Tech MCQ Bank.")
    parser.add_argument("--out", type=Path, default=ROOT / "data" / "seed_tech_mcqs.sql")
    parser.add_argument("--validate-only", action="store_true", help="Validate Python bank & existing SQL file without regenerating SQL")
    args = parser.parse_args()

    bank = load_all_mcqs()
    stats = validate_bank(bank)

    if not args.validate_only:
        generate_sql(bank, args.out)
        print(f"Generated SQL seed: {args.out} ({args.out.stat().st_size:,} bytes)")

    sqlite_counts = verify_sql_sqlite(args.out)

    print("Validation PASSED!")
    print(f"Total MCQs: {stats['total']} (SQLite verified: {sum(sum(v.values()) for v in sqlite_counts.values())})")
    print(f"Global correct_idx distribution: {stats['global_idx_counts']}")
    print(f"Python AST snippets checked: {stats['ast_checked']}")
    print("Per-tech counts:")
    for slug, _ in TECH_SPECS:
        lvl_str = ", ".join(f"{lvl}={stats['tech_counts'][slug][lvl]}" for lvl in LEVELS)
        idx_str = stats["tech_idx_counts"][slug]
        print(f"  - {slug:14s}: {lvl_str} | total=150 | correct_idx={idx_str}")

    return 0


if __name__ == "__main__":
    raise SystemExit(main())
