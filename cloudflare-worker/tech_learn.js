// ── Technology-Wise 3-Level Interactive Learning Hub (/learn) ─────────────────
// Standalone ES module for cloudflare-worker/worker.js (zero merge conflicts).
// Always-Light (#ffffff / #f6f8fc) + Classic Navy (#0a2463) design system.

export const LEVEL_ORDER = ["beginner", "intermediate", "advanced"];

export const LEVEL_META = {
  beginner: { key: "beginner", label: "Beginner", short: "Beg", icon: "🟢", badgeClass: "beg" },
  intermediate: { key: "intermediate", label: "Intermediate", short: "Int", icon: "🟡", badgeClass: "int" },
  advanced: { key: "advanced", label: "Advanced", short: "Adv", icon: "🔴", badgeClass: "adv" },
};

export const TECH_TRACKS = {
  python: {
    slug: "python",
    title: "Python",
    icon: "🐍",
    category: "Backend & Data",
    tagline: "Core syntax, data structures, OOP, decorators & async Python APIs",
    estimatedMins: 45,
    levels: {
      beginner: {
        key: "beginner",
        title: "Variables, Lists & Loops",
        goal: "Write bug-free Python expressions using dynamic types, list slicing, and clean loops.",
        conceptBites: [
          {
            heading: "Dynamic Typing & Clean Collections",
            summary: "Python binds names to objects at runtime. Choosing between lists, tuples, and sets prevents accidental mutations and speeds up lookups.",
            bullets: [
              "Strings and tuples are immutable; lists and dicts can be mutated in place.",
              "Negative indexing (-1) reads from the end; slicing [start:stop:step] creates a shallow copy.",
              "Use enumerate(items, start=1) instead of manual index counters inside for-loops.",
            ],
          },
          {
            heading: "List Comprehensions Over Manual Append Loops",
            summary: "Comprehensions express filtering and transformation in a single readable expression without boilerplate.",
            bullets: [
              "[x * 2 for x in nums if x > 0] filters first, then transforms each kept item.",
              "Avoid side effects like print() inside comprehensions; keep them pure.",
            ],
          },
        ],
        comparisonTable: {
          caption: "Core Python beginner sequence & collection comparison",
          headers: ["Type", "Syntax", "Mutable?", "Lookup Speed", "Best Interview Use"],
          rows: [
            ["list", "[10, 20, 30]", "Yes", "O(n) scan", "Ordered items, stacks, queues"],
            ["tuple", "(10, 20)", "No", "O(n) scan", "Fixed coordinates, dict keys"],
            ["set", "{10, 20}", "Yes", "O(1) avg", "Deduplication & membership checks"],
            ["dict", "{\"id\": 1}", "Yes", "O(1) avg", "Key-value mapping & frequency counts"],
          ],
        },
        proTips: [
          { trap: "Modifying a list while iterating over it skips elements.", fix: "Iterate over a slice copy (items[:]) or build a new list with a comprehension." },
          { trap: "Using `==` to compare with `None`.", fix: "Always check `if value is None:` because `is` tests object identity." },
        ],
        codeLab: {
          mode: "pyodide",
          title: "Fix the Fresher Shortlist Filter",
          prompt: "The snippet below crashes or includes duplicates. Update it to keep scores >= 75, remove duplicates using a set or sorted unique list, and print the sorted passing scores.",
          starterCode: `scores = [82, 64, 91, 82, 75, 58]\n# BUG: includes < 75 and keeps duplicates\npassed = [s for s in scores if s > 75]\nprint("Passed:", passed)`,
          solutionCode: `scores = [82, 64, 91, 82, 75, 58]\npassed = sorted({s for s in scores if s >= 75})\nprint("Passed:", passed)`,
          expectedOutput: `Passed: [75, 82, 91]`,
          hint: "Include 75 with `>= 75`, deduplicate with `set(...)` or `{...}`, and sort with `sorted(...)`.",
          checks: [
            { desc: "Include boundary score 75 using >= 75", regexSource: ">=\\s*75", regexFlags: "" },
            { desc: "Deduplicate values using set() or set comprehension", regexSource: "(set\\(|\\{[^}]+for\\s+[^}]+\\})", regexFlags: "" },
            { desc: "Sort the resulting passing scores with sorted()", regexSource: "sorted\\(", regexFlags: "" },
          ],
        },
        microExercises: [
          {
            id: "py-beg-1",
            type: "mcq",
            question: "What does `[10, 20, 30, 40][-2:]` evaluate to in Python?",
            options: ["[10, 20]", "[30, 40]", "[40, 30]", "IndexError"],
            correctIdx: 1,
            hint: "Index -2 starts two elements from the end and slices to the end.",
            explanation: "Negative index -2 points to 30, so [-2:] returns [30, 40].",
          },
          {
            id: "py-beg-2",
            type: "mcq",
            question: "Which built-in gives both the 0-based position and element inside a for-loop?",
            options: ["zip()", "range()", "enumerate()", "items()"],
            correctIdx: 2,
            hint: "Think of numbering each item during iteration.",
            explanation: "enumerate(seq) yields (index, value) pairs cleanly.",
          },
          {
            id: "py-beg-3",
            type: "fill",
            question: "Write the Python keyword used to test identity against `None` (`if x ___ None:`).",
            answer: "is",
            accept: ["is", "is not"],
            hint: "Two-letter identity operator recommended by PEP 8.",
            explanation: "PEP 8 specifies `is None` / `is not None` for singleton identity checks.",
          },
          {
            id: "py-beg-4",
            type: "mcq",
            question: "Which collection preserves insertion order AND disallows duplicate values with O(1) lookup?",
            options: ["list", "dict.fromkeys() / set", "tuple", "str"],
            correctIdx: 1,
            hint: "Sets guarantee O(1) unique values; dict keys also guarantee uniqueness and insertion order.",
            explanation: "A set offers O(1) uniqueness; dict.fromkeys(seq) preserves order while deduplicating.",
          },
        ],
      },
      intermediate: {
        key: "intermediate",
        title: "Functions, Dicts & Error Handling",
        goal: "Build safe reusable functions using default-argument discipline, dict.get(), and specific try/except blocks.",
        conceptBites: [
          {
            heading: "Avoiding the Mutable Default Argument Trap",
            summary: "Default parameter values are evaluated once when `def` runs, not on every function call.",
            bullets: [
              "Never write `def add_item(x, bucket=[])`; all calls will share the same list!",
              "Use `bucket=None` and initialize `if bucket is None: bucket = []` inside the body.",
              "Use `*args` for positional tuples and `**kwargs` for keyword dicts when building wrappers.",
            ],
          },
          {
            heading: "Safe Dictionary Access & Structured Exceptions",
            summary: "Production Python avoids bare `except:` clauses and raw `d[key]` lookups on untrusted data.",
            bullets: [
              "Use `counts.get(k, 0) + 1` or `collections.Counter` for frequency aggregation.",
              "Catch narrow exceptions like `(ValueError, KeyError)` and log context rather than swallowing errors.",
              "Use `with open(...) as f:` context managers so file handles close even if an exception fires.",
            ],
          },
        ],
        comparisonTable: {
          caption: "Safe vs risky Python function & dictionary patterns",
          headers: ["Scenario", "Risky Pattern", "Production Pattern", "Why It Matters"],
          rows: [
            ["Default list arg", "def fn(items=[]):", "def fn(items=None):", "Prevents cross-call state leaks"],
            ["Missing dict key", "cfg['timeout']", "cfg.get('timeout', 5)", "Avoids KeyError crash"],
            ["Error catching", "except Exception: pass", "except ValueError as err:", "Preserves real bugs & stack traces"],
            ["File I/O", "f = open(p); f.close()", "with open(p) as f:", "Guarantees handle cleanup on failure"],
          ],
        },
        proTips: [
          { trap: "Using `try ... except` around 30 lines of logic.", fix: "Wrap only the exact line that can raise, and put normal continuation inside `else:`." },
          { trap: "Swallowing `KeyboardInterrupt` with bare `except:`.", fix: "Always specify an exception class derived from `Exception`." },
        ],
        codeLab: {
          mode: "pyodide",
          title: "Fix Mutable Default & Unsafe Dict Lookup",
          prompt: "Refactor `add_skill` so `skills` defaults safely to `None` (no shared list bug across calls) and `get_rate` uses `.get()` with a fallback of `0`.",
          starterCode: `def add_skill(skill, skills=[]):\n    skills.append(skill)\n    return skills\n\ndef get_rate(rates, role):\n    return rates[role]\n\nprint(add_skill("SQL"))\nprint(add_skill("Python"))`,
          solutionCode: `def add_skill(skill, skills=None):\n    if skills is None:\n        skills = []\n    skills.append(skill)\n    return skills\n\ndef get_rate(rates, role):\n    return rates.get(role, 0)\n\nprint(add_skill("SQL"))\nprint(add_skill("Python"))`,
          expectedOutput: `['SQL']\n['Python']`,
          hint: "Replace `skills=[]` with `skills=None`, create `[]` when `skills is None`, and use `rates.get(role, 0)`.",
          checks: [
            { desc: "Default skills parameter to None", regexSource: "skills\\s*=\\s*None", regexFlags: "" },
            { desc: "Initialize a fresh list when skills is None", regexSource: "if\\s+skills\\s+is\\s+None\\s*:", regexFlags: "" },
            { desc: "Use rates.get(...) with default 0", regexSource: "rates\\.get\\(\\s*role\\s*,\\s*0\\s*\\)", regexFlags: "" },
          ],
        },
        microExercises: [
          {
            id: "py-int-1",
            type: "mcq",
            question: "When are default parameter expressions evaluated in Python?",
            options: ["On every function call", "Once when `def` executes", "Only if no argument is passed", "At program exit"],
            correctIdx: 1,
            hint: "Function objects store `__defaults__` when defined.",
            explanation: "Defaults evaluate once at `def` time, causing mutable defaults to persist across calls.",
          },
          {
            id: "py-int-2",
            type: "mcq",
            question: "In a `try / except / else / finally` block, when does `else` run?",
            options: ["Always, even on error", "Only when an exception occurred", "Only when `try` completed with NO exception", "Before `try`"],
            correctIdx: 2,
            hint: "Think of `else` as 'no error happened'.",
            explanation: "`else` executes strictly when the `try` suite raises no exception; `finally` always runs.",
          },
          {
            id: "py-int-3",
            type: "fill",
            question: "Which dict method returns a fallback value instead of raising KeyError when a key is absent?",
            answer: "get",
            accept: ["get", ".get", "get()"],
            hint: "Three-letter method name: `user.___('role', 'guest')`.",
            explanation: "`dict.get(key, default)` safely returns `default` without mutating the dictionary.",
          },
          {
            id: "py-int-4",
            type: "mcq",
            question: "Which module offers `Counter` and `defaultdict` in the Python standard library?",
            options: ["itertools", "collections", "functools", "operator"],
            correctIdx: 1,
            hint: "It specializes container datatypes.",
            explanation: "`collections` provides `Counter`, `defaultdict`, `deque`, and `namedtuple`.",
          },
        ],
      },
      advanced: {
        key: "advanced",
        title: "Decorators, Generators & Async I/O",
        goal: "Design memory-efficient streaming pipelines with `yield`, preserve metadata in decorators, and run concurrent I/O with `asyncio`.",
        conceptBites: [
          {
            heading: "Generators & Lazy Evaluation",
            summary: "Generators produce values on demand using `yield`, keeping memory usage O(1) even across million-row logs.",
            bullets: [
              "A generator function returns an iterator object; execution pauses at each `yield`.",
              "Generator expressions `(x for x in stream)` avoid allocating giant intermediate lists.",
              "Use `itertools.islice` to take the first N items from an infinite or large stream.",
            ],
          },
          {
            heading: "Production Decorators & `asyncio.gather`",
            summary: "Decorators wrap cross-cutting behavior (timing, retries, auth) while `asyncio` overlaps network waits.",
            bullets: [
              "Always decorate the wrapper with `@functools.wraps(fn)` so `__name__` and docstrings survive.",
              "`asyncio.gather(*tasks)` runs multiple `async def` coroutines concurrently on one event loop.",
              "Never call blocking `time.sleep()` inside `async def`; use `await asyncio.sleep()`.",
            ],
          },
        ],
        comparisonTable: {
          caption: "Concurrency & iteration tool selection in Python",
          headers: ["Mechanism", "Best Workload", "Memory Profile", "Key Caveat"],
          rows: [
            ["Generator (`yield`)", "Large files / ETL streams", "O(1) per item", "Single-pass; exhausted after iteration"],
            ["`asyncio`", "Many HTTP / DB waits", "Low (single thread)", "CPU-heavy code blocks the event loop"],
            ["`threading`", "Blocking SDK I/O", "Shared heap", "GIL limits pure-Python CPU parallelism"],
            ["`multiprocessing`", "CPU-bound math / ML", "Higher (separate processes)", "Inputs must be picklable"],
          ],
        },
        proTips: [
          { trap: "Forgetting `@wraps(fn)` breaks FastAPI/Flask route names and pytest introspection.", fix: "Import `wraps` from `functools` and apply `@wraps(fn)` to every decorator wrapper." },
          { trap: "Re-iterating a consumed generator silently yields zero items.", fix: "Convert small outputs to `tuple` or re-invoke the generator factory function." },
        ],
        codeLab: {
          mode: "pyodide",
          title: "Build a Metadata-Safe Timing Decorator & Stream Generator",
          prompt: "Fix the decorator by adding `@wraps(fn)` and turn `even_stream` into a lazy generator using `yield` instead of building a full list.",
          starterCode: `from functools import wraps\n\ndef log_call(fn):\n    def wrapper(*args, **kwargs):\n        return fn(*args, **kwargs)\n    return wrapper\n\ndef even_stream(limit):\n    out = []\n    for n in range(0, limit, 2):\n        out.append(n)\n    return out\n\n@log_call\ndef sample_job():\n    return list(even_stream(8))\n\nprint(sample_job.__name__, sample_job())`,
          solutionCode: `from functools import wraps\n\ndef log_call(fn):\n    @wraps(fn)\n    def wrapper(*args, **kwargs):\n        return fn(*args, **kwargs)\n    return wrapper\n\ndef even_stream(limit):\n    for n in range(0, limit, 2):\n        yield n\n\n@log_call\ndef sample_job():\n    return list(even_stream(8))\n\nprint(sample_job.__name__, sample_job())`,
          expectedOutput: `sample_job [0, 2, 4, 6]`,
          hint: "Place `@wraps(fn)` directly above `def wrapper` and replace the list accumulator in `even_stream` with `yield n`.",
          checks: [
            { desc: "Apply @wraps(fn) to wrapper", regexSource: "@wraps\\(\\s*fn\\s*\\)", regexFlags: "" },
            { desc: "Yield items lazily in even_stream", regexSource: "\\byield\\s+n\\b", regexFlags: "" },
          ],
        },
        microExercises: [
          {
            id: "py-adv-1",
            type: "mcq",
            question: "What does `@functools.wraps(fn)` preserve on a decorated function?",
            options: ["Execution speed", "Original `__name__`, `__doc__`, and signature metadata", "Global variables", "GIL release"],
            correctIdx: 1,
            hint: "Without it, `my_fn.__name__` becomes `'wrapper'`.",
            explanation: "`@wraps(fn)` copies `__name__`, `__doc__`, `__annotations__`, and sets `__wrapped__`.",
          },
          {
            id: "py-adv-2",
            type: "mcq",
            question: "Which statement suspends a generator and emits one value at a time?",
            options: ["return", "await", "yield", "pass"],
            correctIdx: 2,
            hint: "Any function containing this keyword becomes a generator factory.",
            explanation: "`yield` pauses frame state and returns a single item to the caller's `next()`.",
          },
          {
            id: "py-adv-3",
            type: "fill",
            question: "Which `asyncio` function awaits multiple coroutines concurrently and collects results in order (`asyncio.____`)?",
            answer: "gather",
            accept: ["gather", "gather()"],
            hint: "Starts with 'g', 6 letters.",
            explanation: "`await asyncio.gather(t1, t2)` schedules coroutines concurrently on the loop.",
          },
          {
            id: "py-adv-4",
            type: "mcq",
            question: "Why is `time.sleep(2)` dangerous inside an `async def` handler?",
            options: ["It raises SyntaxError", "It blocks the entire event loop for all concurrent tasks", "It leaks file descriptors", "It converts coroutines to threads"],
            correctIdx: 1,
            hint: "Asyncio runs on a single thread by default.",
            explanation: "Blocking calls freeze the event loop; always use `await asyncio.sleep(2)`.",
          },
        ],
      },
    },
  },

  sql: {
    slug: "sql",
    title: "SQL & Databases",
    icon: "🗄️",
    category: "Backend & Data",
    tagline: "SELECT filtering, JOINs, GROUP BY aggregations, CTEs & Window Functions",
    estimatedMins: 45,
    levels: {
      beginner: {
        key: "beginner",
        title: "SELECT, WHERE, ORDER BY & Aggregates",
        goal: "Query relational tables accurately with filtering, sorting, DISTINCT, and COUNT/AVG aggregations.",
        conceptBites: [
          {
            heading: "Logical Execution Order of a SQL Query",
            summary: "SQL reads top-to-bottom (`SELECT ... FROM ... WHERE`), but the engine executes `FROM` and `WHERE` before `SELECT`.",
            bullets: [
              "Because `WHERE` runs before `SELECT`, you cannot reference a `SELECT` column alias inside `WHERE`.",
              "Always test `NULL` with `IS NULL` or `IS NOT NULL` — `= NULL` evaluates to UNKNOWN.",
              "Use `LIMIT` (or `FETCH FIRST`) when inspecting large tables in production.",
            ],
          },
          {
            heading: "Pattern Matching & Range Filters",
            summary: "`BETWEEN` is inclusive on both ends, while `IN (...)` simplifies multiple `OR` equality checks.",
            bullets: [
              "`LIKE 'A%'` matches prefix `'A'` (`%` = zero or more chars, `_` = single char).",
              "`COALESCE(bonus, 0)` turns NULL numbers into 0 before arithmetic.",
            ],
          },
        ],
        comparisonTable: {
          caption: "SQL logical execution order vs written clause order",
          headers: ["Exec Step", "Clause", "Purpose", "Alias Visible?"],
          rows: [
            ["1", "FROM / JOIN", "Identify & combine source tables", "Table aliases only"],
            ["2", "WHERE", "Filter individual rows before grouping", "No SELECT aliases"],
            ["3", "GROUP BY / HAVING", "Aggregate rows and filter groups", "No SELECT aliases"],
            ["4", "SELECT / ORDER BY", "Project columns & sort final rows", "Yes (in ORDER BY)"],
          ],
        },
        proTips: [
          { trap: "Writing `WHERE manager_id = NULL` returns 0 rows.", fix: "Use `WHERE manager_id IS NULL` for missing values." },
          { trap: "Using `SELECT *` in production APIs.", fix: "List explicit columns so index-only scans work and schema changes don't break callers." },
        ],
        codeLab: {
          mode: "sql-wasm",
          title: "Live SQLite Lab: Top Paid Engineers in Ahmedabad",
          prompt: "Run and refine the SQL query against the live `employees` table to list `name`, `role`, and `salary` for employees in `'Ahmedabad'` with `salary >= 55000`, ordered from highest salary to lowest.",
          starterCode: `-- Seeded tables: employees(id, name, dept_id, city, role, salary)\n--                departments(id, dept_name)\nSELECT name, role, salary\nFROM employees\nWHERE city = 'Ahmedabad'\n  AND salary >= 55000\nORDER BY salary DESC;`,
          solutionCode: `SELECT name, role, salary\nFROM employees\nWHERE city = 'Ahmedabad'\n  AND salary >= 55000\nORDER BY salary DESC;`,
          expectedOutput: `Ananya | Backend Dev | 78000\nRohan  | QA Lead     | 62000`,
          hint: "Filter with `WHERE city = 'Ahmedabad' AND salary >= 55000` and sort with `ORDER BY salary DESC`.",
          checks: [
            { desc: "Select explicit columns (not SELECT *)", regexSource: "SELECT\\s+(?!\\*)[\\w\\s,]+FROM", regexFlags: "i" },
            { desc: "Filter by city = 'Ahmedabad' and salary >= 55000", regexSource: "WHERE[\\s\\S]*Ahmedabad[\\s\\S]*55000", regexFlags: "i" },
            { desc: "Order by salary descending", regexSource: "ORDER\\s+BY\\s+salary\\s+DESC", regexFlags: "i" },
          ],
        },
        microExercises: [
          {
            id: "sql-beg-1",
            type: "mcq",
            question: "Which clause runs FIRST logically when a SQL database executes a query?",
            options: ["SELECT", "ORDER BY", "FROM", "WHERE"],
            correctIdx: 2,
            hint: "The engine must locate the table rows before filtering or projecting them.",
            explanation: "`FROM` (and `JOIN`) executes first, followed by `WHERE`, `GROUP BY`, `HAVING`, `SELECT`, `ORDER BY`.",
          },
          {
            id: "sql-beg-2",
            type: "mcq",
            question: "How do you safely test whether a column `email` has no value?",
            options: ["email = NULL", "email == NULL", "email IS NULL", "email = ''"],
            correctIdx: 2,
            hint: "NULL represents unknown; equality yields UNKNOWN.",
            explanation: "Standard SQL requires `IS NULL` / `IS NOT NULL` for NULL checks.",
          },
          {
            id: "sql-beg-3",
            type: "fill",
            question: "Which keyword removes duplicate rows from a `SELECT` result set?",
            answer: "DISTINCT",
            accept: ["distinct", "DISTINCT"],
            hint: "8 letters, placed right after `SELECT`.",
            explanation: "`SELECT DISTINCT city FROM employees` returns each unique city once.",
          },
          {
            id: "sql-beg-4",
            type: "mcq",
            question: "What does `COUNT(*)` vs `COUNT(bonus)` measure?",
            options: ["Both ignore NULLs", "COUNT(*) counts all rows; COUNT(bonus) counts only non-NULL bonus values", "COUNT(bonus) is slower because it sums", "They are always identical"],
            correctIdx: 1,
            hint: "Column-specific COUNT skips NULLs.",
            explanation: "`COUNT(*)` counts every row in the group; `COUNT(col)` skips rows where `col IS NULL`.",
          },
        ],
      },
      intermediate: {
        key: "intermediate",
        title: "JOINs, GROUP BY & HAVING",
        goal: "Combine normalized tables with INNER/LEFT JOINs and filter aggregated groups with HAVING.",
        conceptBites: [
          {
            heading: "INNER JOIN vs LEFT JOIN",
            summary: "`INNER JOIN` keeps only matching pairs; `LEFT JOIN` keeps every row from the left table and fills unmatched right columns with `NULL`.",
            bullets: [
              "To find customers with ZERO orders, `LEFT JOIN orders` and filter `WHERE o.id IS NULL`.",
              "Putting a right-table filter in `WHERE` (e.g. `o.status = 'PAID'`) silently converts a `LEFT JOIN` into an `INNER JOIN`! Put it inside `ON` instead.",
            ],
          },
          {
            heading: "WHERE vs HAVING",
            summary: "`WHERE` filters raw rows before aggregation; `HAVING` filters groups created by `GROUP BY`.",
            bullets: [
              "Every non-aggregated column in `SELECT` must appear in `GROUP BY`.",
              "Example: `HAVING COUNT(*) >= 2` keeps only departments with at least 2 hires.",
            ],
          },
        ],
        comparisonTable: {
          caption: "SQL JOIN behavior & missing-match handling",
          headers: ["Join Type", "Keeps Unmatched Left?", "Keeps Unmatched Right?", "Common Use Case"],
          rows: [
            ["INNER JOIN", "No", "No", "Orders with valid existing users"],
            ["LEFT JOIN", "Yes (NULL right)", "No", "All departments + headcount (including 0)"],
            ["CROSS JOIN", "Cartesian product", "Cartesian product", "Size × color matrix generation"],
            ["SELF JOIN", "Depends on INNER/LEFT", "Depends", "Employee -> Manager hierarchy"],
          ],
        },
        proTips: [
          { trap: "Counting `COUNT(*)` on a LEFT JOIN returns 1 even for unmatched rows.", fix: "Use `COUNT(right_table.id)` so unmatched NULLs count as 0." },
          { trap: "Using `WHERE COUNT(*) > 1` causes a SQL syntax error.", fix: "Move aggregate predicates into `HAVING COUNT(*) > 1`." },
        ],
        codeLab: {
          mode: "sql-wasm",
          title: "Live SQLite Lab: Department Headcount & Average Salary",
          prompt: "Write a `LEFT JOIN` from `departments d` to `employees e` to list every department's `dept_name`, employee `COUNT(e.id) AS headcount`, and `ROUND(AVG(e.salary), 0) AS avg_salary`, grouped by department.",
          starterCode: `SELECT d.dept_name,\n       COUNT(e.id) AS headcount,\n       ROUND(COALESCE(AVG(e.salary), 0), 0) AS avg_salary\nFROM departments d\nLEFT JOIN employees e ON e.dept_id = d.id\nGROUP BY d.id, d.dept_name\nORDER BY headcount DESC;`,
          solutionCode: `SELECT d.dept_name,\n       COUNT(e.id) AS headcount,\n       ROUND(COALESCE(AVG(e.salary), 0), 0) AS avg_salary\nFROM departments d\nLEFT JOIN employees e ON e.dept_id = d.id\nGROUP BY d.id, d.dept_name\nORDER BY headcount DESC;`,
          expectedOutput: `Engineering | 3 | 73000\nQA          | 2 | 56000\nAI Research | 0 | 0`,
          hint: "Use `LEFT JOIN employees e ON e.dept_id = d.id`, `COUNT(e.id)`, and `GROUP BY d.id, d.dept_name`.",
          checks: [
            { desc: "Use LEFT JOIN to preserve empty departments", regexSource: "LEFT\\s+JOIN\\s+employees", regexFlags: "i" },
            { desc: "Count e.id (not *) so empty depts show 0", regexSource: "COUNT\\(\\s*e\\.id\\s*\\)", regexFlags: "i" },
            { desc: "Group by department", regexSource: "GROUP\\s+BY", regexFlags: "i" },
          ],
        },
        microExercises: [
          {
            id: "sql-int-1",
            type: "mcq",
            question: "Which JOIN preserves a department with 0 employees in a headcount report?",
            options: ["INNER JOIN", "LEFT JOIN (departments on left)", "NATURAL JOIN", "EQUI JOIN"],
            correctIdx: 1,
            hint: "You want every row from `departments` even when `employees` has no match.",
            explanation: "`LEFT JOIN` keeps all left rows and yields `NULL` for unmatched right columns, so `COUNT(e.id)` returns 0.",
          },
          {
            id: "sql-int-2",
            type: "mcq",
            question: "Where must `AVG(salary) > 60000` be placed in a grouped query?",
            options: ["WHERE", "ON", "HAVING", "ORDER BY"],
            correctIdx: 2,
            hint: "Aggregates cannot appear in `WHERE`.",
            explanation: "`HAVING` filters groups after `GROUP BY` computes aggregates.",
          },
          {
            id: "sql-int-3",
            type: "fill",
            question: "To find rows in table `A` with NO match in `B`, use `LEFT JOIN B` and check `WHERE B.id IS ____`.",
            answer: "NULL",
            accept: ["null", "NULL"],
            hint: "Unmatched right-side columns become this 4-letter SQL value.",
            explanation: "This anti-join pattern (`LEFT JOIN ... WHERE B.id IS NULL`) efficiently finds orphaned/unmatched records.",
          },
          {
            id: "sql-int-4",
            type: "mcq",
            question: "Why can `WHERE b.status = 'active'` break a `LEFT JOIN a LEFT JOIN b`?",
            options: ["It causes syntax error", "NULL rows from unmatched `a` fail `b.status = 'active'` and get dropped", "It duplicates rows", "It disables indexes"],
            correctIdx: 1,
            hint: "`NULL = 'active'` is UNKNOWN, so WHERE filters out unmatched left rows.",
            explanation: "Move right-table conditions into the `ON` clause (`ON b.a_id = a.id AND b.status = 'active'`) to keep unmatched `a` rows.",
          },
        ],
      },
      advanced: {
        key: "advanced",
        title: "CTEs, Window Functions & Query Tuning",
        goal: "Solve top-N-per-group interview problems cleanly using `WITH` CTEs and `DENSE_RANK() OVER (PARTITION BY ...)`.",
        conceptBites: [
          {
            heading: "Window Functions Keep Detail Rows Intact",
            summary: "Unlike `GROUP BY`, window functions compute rankings or running totals across partitions without collapsing rows.",
            bullets: [
              "`ROW_NUMBER()` assigns unique 1,2,3,4; `RANK()` leaves gaps on ties (1,1,3); `DENSE_RANK()` leaves no gaps (1,1,2).",
              "Common Table Expressions (`WITH ranked AS (...)`) separate ranking from outer filtering.",
              "Remember: window functions run AFTER `WHERE` and `GROUP BY`, so filter on their output in an outer query or CTE.",
            ],
          },
          {
            heading: "B-Tree Indexing Basics for Interviews",
            summary: "Composite indexes follow the leftmost prefix rule `(dept_id, salary)`.",
            bullets: [
              "An index on `(dept_id, salary)` speeds up `WHERE dept_id = 1` and `WHERE dept_id = 1 AND salary > 50000`.",
              "Wrapping an indexed column in a function like `WHERE YEAR(created_at) = 2026` disables index seeks (non-sargable); use range predicates instead.",
            ],
          },
        ],
        comparisonTable: {
          caption: "SQL ranking window functions on tied salaries [90k, 90k, 80k]",
          headers: ["Function", "Output Sequence", "Tie Handling", "Best Use Case"],
          rows: [
            ["ROW_NUMBER()", "1, 2, 3", "Arbitrary tie-break unless ORDER BY unique", "Strict pagination / deduplication"],
            ["RANK()", "1, 1, 3", "Skips next rank number", "Competition / Olympic standings"],
            ["DENSE_RANK()", "1, 1, 2", "No gaps after ties", "\"2nd highest salary\" interview classic"],
          ],
        },
        proTips: [
          { trap: "Trying to write `WHERE DENSE_RANK() OVER (...) = 1` in the same SELECT.", fix: "Wrap the window query inside a `WITH cte AS (...)` and filter `WHERE rnk = 1` outside." },
          { trap: "Over-indexing every column slows down INSERT/UPDATE writes.", fix: "Index high-selectivity `WHERE` / `JOIN` keys and verify with `EXPLAIN QUERY PLAN`." },
        ],
        codeLab: {
          mode: "sql-wasm",
          title: "Live SQLite Lab: Top Earner Per Department (CTE + Window)",
          prompt: "Use a CTE (`WITH ranked AS (...)`) and `DENSE_RANK() OVER (PARTITION BY dept_id ORDER BY salary DESC)` to return the highest-paid employee(s) in each department.",
          starterCode: `WITH ranked AS (\n  SELECT name, dept_id, salary,\n         DENSE_RANK() OVER (PARTITION BY dept_id ORDER BY salary DESC) AS rnk\n  FROM employees\n)\nSELECT name, dept_id, salary, rnk\nFROM ranked\nWHERE rnk = 1\nORDER BY salary DESC;`,
          solutionCode: `WITH ranked AS (\n  SELECT name, dept_id, salary,\n         DENSE_RANK() OVER (PARTITION BY dept_id ORDER BY salary DESC) AS rnk\n  FROM employees\n)\nSELECT name, dept_id, salary, rnk\nFROM ranked\nWHERE rnk = 1\nORDER BY salary DESC;`,
          expectedOutput: `Ananya | 1 | 78000 | 1\nRohan  | 2 | 62000 | 1`,
          hint: "Keep `PARTITION BY dept_id ORDER BY salary DESC` inside `OVER (...)` and filter `WHERE rnk = 1` in the outer SELECT.",
          checks: [
            { desc: "Use WITH CTE", regexSource: "\\bWITH\\s+\\w+\\s+AS\\s*\\(", regexFlags: "i" },
            { desc: "Use DENSE_RANK() or RANK() OVER (PARTITION BY ...)", regexSource: "(DENSE_RANK|RANK|ROW_NUMBER)\\(\\)\\s+OVER\\s*\\(\\s*PARTITION\\s+BY", regexFlags: "i" },
            { desc: "Filter top rank in outer query", regexSource: "WHERE\\s+rnk\\s*=\\s*1", regexFlags: "i" },
          ],
        },
        microExercises: [
          {
            id: "sql-adv-1",
            type: "mcq",
            question: "For values `[100, 100, 90]`, what does `DENSE_RANK() OVER (ORDER BY val DESC)` assign to `90`?",
            options: ["1", "2", "3", "NULL"],
            correctIdx: 1,
            hint: "`DENSE_RANK` never leaves gaps after ties.",
            explanation: "Both 100s receive rank 1, and 90 receives rank 2 (unlike `RANK()`, which gives 3).",
          },
          {
            id: "sql-adv-2",
            type: "mcq",
            question: "Why is `WHERE created_at >= '2026-01-01' AND created_at < '2027-01-01'` faster than `WHERE YEAR(created_at) = 2026`?",
            options: ["YEAR() is deprecated", "Range predicates stay sargable so the B-Tree index can be used", "Strings sort faster than integers", "It skips NULL checks"],
            correctIdx: 1,
            hint: "Think about calling a function on every row vs an index range scan.",
            explanation: "Applying a function to an indexed column forces a full scan; range comparisons use the index directly.",
          },
          {
            id: "sql-adv-3",
            type: "fill",
            question: "Which keyword starts a Common Table Expression (CTE) in SQL?",
            answer: "WITH",
            accept: ["with", "WITH"],
            hint: "4-letter keyword before the temporary named subquery.",
            explanation: "`WITH cte_name AS (...)` defines a readable named result set for the main query.",
          },
          {
            id: "sql-adv-4",
            type: "mcq",
            question: "On a composite index `(city, role)`, which filter CANNOT efficiently use the index's leading edge?",
            options: ["WHERE city = 'Surat'", "WHERE city = 'Surat' AND role = 'QA'", "WHERE role = 'QA'", "WHERE city IN ('Surat', 'Pune')"],
            correctIdx: 2,
            hint: "Remember the leftmost prefix rule.",
            explanation: "Without `city` in the filter, a B-Tree ordered by `(city, role)` cannot seek directly to `role`.",
          },
        ],
      },
    },
  },

  javascript: {
    slug: "javascript",
    title: "JavaScript",
    icon: "⚡",
    category: "Frontend & UI",
    tagline: "ES6+ syntax, array transforms, closures, Promises, async/await & event loop",
    estimatedMins: 45,
    levels: {
      beginner: {
        key: "beginner",
        title: "let/const, Functions & Array Methods",
        goal: "Write predictable ES6+ JavaScript using `const`, arrow functions, `map`, `filter`, and `reduce`.",
        conceptBites: [
          {
            heading: "Block Scope & Strict Equality",
            summary: "Modern JS avoids `var` because `var` is function-scoped and hoisted as `undefined`.",
            bullets: [
              "Default to `const`; use `let` only when reassignment is genuinely required.",
              "Always prefer `===` and `!==` so `'5' === 5` stays `false` without coercion surprises.",
              "Template literals `` `Hello, ${name}` `` replace fragile `+` string concatenation.",
            ],
          },
          {
            heading: "Pure Array Pipelines",
            summary: "`map`, `filter`, and `reduce` return new values without mutating the original array.",
            bullets: [
              "`items.filter(fn)` keeps elements where `fn` returns truthy.",
              "`items.map(fn)` transforms 1-to-1 into an array of the same length.",
              "`items.reduce((acc, cur) => ..., init)` folds an array into a sum, object, or lookup map.",
            ],
          },
        ],
        comparisonTable: {
          caption: "JavaScript declaration keywords at a glance",
          headers: ["Keyword", "Scope", "Reassignable?", "TDZ Error Before Init?"],
          rows: [
            ["var", "Function", "Yes", "No (hoisted as undefined)"],
            ["let", "Block {}", "Yes", "Yes (ReferenceError)"],
            ["const", "Block {}", "No (binding)", "Yes (ReferenceError)"],
          ],
        },
        proTips: [
          { trap: "`const user = { name: 'A' }; user.name = 'B'` does NOT throw.", fix: "`const` locks the variable binding, not nested object properties (`Object.freeze` locks shallow properties)." },
          { trap: "Using `array.sort()` on numbers sorts alphabetically (`[10, 2]` -> `[10, 2]`).", fix: "Pass a comparator: `nums.sort((a, b) => a - b)`." },
        ],
        codeLab: {
          mode: "iframe-js",
          title: "Live JS Sandbox: Filter & Total Cart Pipeline",
          prompt: "Fix the bug in `totalInStock` so it filters `inStock === true`, sums `price * qty`, and logs the exact total (`1350`). Click Run Code to execute live in the sandbox!",
          starterCode: `const cart = [\n  { item: "Mouse", price: 450, qty: 2, inStock: true },\n  { item: "Desk", price: 5000, qty: 1, inStock: false },\n  { item: "Cable", price: 150, qty: 3, inStock: true }\n];\n\n// BUG: ignores inStock and qty\nconst totalInStock = cart.reduce((sum, x) => sum + x.price, 0);\nconsole.log("In-stock total:", totalInStock);`,
          solutionCode: `const cart = [\n  { item: "Mouse", price: 450, qty: 2, inStock: true },\n  { item: "Desk", price: 5000, qty: 1, inStock: false },\n  { item: "Cable", price: 150, qty: 3, inStock: true }\n];\n\nconst totalInStock = cart\n  .filter((x) => x.inStock)\n  .reduce((sum, x) => sum + x.price * x.qty, 0);\nconsole.log("In-stock total:", totalInStock);`,
          expectedOutput: `In-stock total: 1350`,
          hint: "Chain `.filter((x) => x.inStock)` before `.reduce((sum, x) => sum + x.price * x.qty, 0)`.",
          checks: [
            { desc: "Filter items by inStock", regexSource: "inStock", regexFlags: "" },
            { desc: "Multiply price by qty in reduce", regexSource: "price\\s*\\*\\s*(?:[A-Za-z_$][\\w$]*\\.)?qty|qty\\s*\\*\\s*(?:[A-Za-z_$][\\w$]*\\.)?price", regexFlags: "" },
          ],
        },
        microExercises: [
          {
            id: "js-beg-1",
            type: "mcq",
            question: "What does `[10, 2, 1].sort()` return in JavaScript without a comparator?",
            options: ["[1, 2, 10]", "[10, 2, 1]", "[1, 10, 2]", "TypeError"],
            correctIdx: 2,
            hint: "Default `.sort()` converts elements to UTF-16 strings.",
            explanation: "Lexicographically `'1' < '10' < '2'`, so default `.sort()` gives `[1, 10, 2]`.",
          },
          {
            id: "js-beg-2",
            type: "mcq",
            question: "What happens if you access a `let` variable inside its block before its declaration line?",
            options: ["Returns undefined", "Returns null", "Throws ReferenceError (Temporal Dead Zone)", "Throws SyntaxError"],
            correctIdx: 2,
            hint: "`let` and `const` stay uninitialized in the TDZ until evaluated.",
            explanation: "Accessing `let`/`const` before initialization throws a `ReferenceError`.",
          },
          {
            id: "js-beg-3",
            type: "fill",
            question: "Which strict equality operator checks both value AND type without coercion?",
            answer: "===",
            accept: ["==="],
            hint: "Three equal signs.",
            explanation: "`===` avoids implicit conversions such as `0 == ''` being true.",
          },
          {
            id: "js-beg-4",
            type: "mcq",
            question: "Which array method returns the FIRST matching element rather than an array?",
            options: ["filter()", "map()", "find()", "some()"],
            correctIdx: 2,
            hint: "Stops iterating as soon as the predicate returns true.",
            explanation: "`find()` returns the first matching item (or `undefined`); `filter()` returns a new array.",
          },
        ],
      },
      intermediate: {
        key: "intermediate",
        title: "Closures, Destructuring & `this` Binding",
        goal: "Master lexical closures, object/array destructuring, spread immutability, and safe `this` context.",
        conceptBites: [
          {
            heading: "Lexical Closures in Real Apps",
            summary: "A closure occurs when an inner function remembers variables from its outer lexical scope even after the outer function returns.",
            bullets: [
              "Closures power private counters, debouncers, memoization caches, and React hooks.",
              "Arrow functions do NOT have their own `this`; they inherit `this` lexically from the enclosing scope.",
            ],
          },
          {
            heading: "Destructuring, Optional Chaining & Nullish Coalescing",
            summary: "Cleanly extract nested API payloads without crashing on missing keys.",
            bullets: [
              "`const { role = 'Fresher', city } = profile ?? {};` supplies defaults safely.",
              "`user?.address?.pin` short-circuits to `undefined` instead of throwing TypeError.",
              "`count ?? 10` falls back ONLY on `null` or `undefined` (preserving `0` and `''`, unlike `||`).",
            ],
          },
        ],
        comparisonTable: {
          caption: "Fallback operators: `||` vs `??`",
          headers: ["Left Value", "`val || 5`", "`val ?? 5`", "Key Difference"],
          rows: [
            ["0", "5", "0", "`??` keeps valid zero"],
            ["'' (empty string)", "5", "''", "`??` keeps empty string"],
            ["null / undefined", "5", "5", "Both fall back on nullish"],
            ["false", "5", "false", "`??` keeps boolean false"],
          ],
        },
        proTips: [
          { trap: "Using `retries || 3` resets `0` retries to `3`!", fix: "Use nullish coalescing `retries ?? 3` when `0` is a valid config value." },
          { trap: "Shallow spread `{ ...obj }` does not clone nested objects.", fix: "Use `structuredClone(obj)` for deep cloning plain data." },
        ],
        codeLab: {
          mode: "iframe-js",
          title: "Live JS Sandbox: Debounced Counter Closure & Nullish Fallback",
          prompt: "Implement `createCounter(start)` using a closure (keeping `count` private) with `inc()` and `value()`, and fix `port` fallback so `0` is preserved via `??`.",
          starterCode: `function createCounter(start) {\n  let count = start ?? 0;\n  return {\n    inc() { count += 1; return count; },\n    value() { return count; }\n  };\n}\n\nconst portInput = 0;\n// BUG: || turns 0 into 8080\nconst port = portInput || 8080;\n\nconst c = createCounter(10);\nc.inc();\nconsole.log("Counter:", c.value(), "Port:", port);`,
          solutionCode: `function createCounter(start) {\n  let count = start ?? 0;\n  return {\n    inc() { count += 1; return count; },\n    value() { return count; }\n  };\n}\n\nconst portInput = 0;\nconst port = portInput ?? 8080;\n\nconst c = createCounter(10);\nc.inc();\nconsole.log("Counter:", c.value(), "Port:", port);`,
          expectedOutput: `Counter: 11 Port: 0`,
          hint: "Replace `portInput || 8080` with `portInput ?? 8080`.",
          checks: [
            { desc: "Use nullish coalescing ?? for port", regexSource: "portInput\\s*\\?\\?\\s*8080", regexFlags: "" },
            { desc: "Keep private count inside createCounter closure", regexSource: "let\\s+count", regexFlags: "" },
          ],
        },
        microExercises: [
          {
            id: "js-int-1",
            type: "mcq",
            question: "What does `0 ?? 42` evaluate to?",
            options: ["42", "0", "undefined", "false"],
            correctIdx: 1,
            hint: "`??` only triggers on `null` or `undefined`.",
            explanation: "Because `0` is neither `null` nor `undefined`, `0 ?? 42` returns `0`.",
          },
          {
            id: "js-int-2",
            type: "mcq",
            question: "Where does an arrow function `() => this.id` get its `this` value?",
            options: ["From the caller object at invocation time", "Always `window`", "Lexically from the enclosing scope where it was defined", "From `.bind()`"],
            correctIdx: 2,
            hint: "Arrow functions have no own `this` binding.",
            explanation: "Arrow functions capture `this` lexically from their surrounding function/module scope.",
          },
          {
            id: "js-int-3",
            type: "fill",
            question: "Which built-in global function performs a native deep clone of JSON-safe/transferable JS objects (`_____(obj)`)?",
            answer: "structuredClone",
            accept: ["structuredClone", "structuredClone()"],
            hint: "CamelCase: `structured` + `Clone`.",
            explanation: "`structuredClone(obj)` deep-copies nested arrays, objects, Maps, Sets, and Dates without `JSON.stringify` quirks.",
          },
          {
            id: "js-int-4",
            type: "mcq",
            question: "What does `const { a: alpha = 5 } = { a: undefined };` assign to `alpha`?",
            options: ["undefined", "5", "null", "ReferenceError"],
            correctIdx: 1,
            hint: "Destructuring defaults apply when the property is `undefined`.",
            explanation: "Destructuring defaults activate for missing or `undefined` properties (not `null`), so `alpha === 5`.",
          },
        ],
      },
      advanced: {
        key: "advanced",
        title: "Event Loop, Microtasks & `Promise.allSettled`",
        goal: "Predict microtask vs macrotask execution order and handle parallel API failures gracefully.",
        conceptBites: [
          {
            heading: "Call Stack, Microtasks & Macrotasks",
            summary: "After every synchronous call stack finishes, the JS runtime drains the entire Microtask queue (`Promise.then`, `queueMicrotask`) before taking one Macrotask (`setTimeout`).",
            bullets: [
              "Order: Synchronous code -> ALL queued Microtasks -> Next Macrotask -> Render.",
              "A recursive microtask loop can starve timers and UI rendering.",
            ],
          },
          {
            heading: "Choosing the Right Promise Combinator",
            summary: "Pick `Promise.all`, `Promise.allSettled`, or `Promise.race` based on failure tolerance.",
            bullets: [
              "`Promise.all`: fails fast as soon as ANY promise rejects.",
              "`Promise.allSettled`: waits for ALL promises and returns `{ status: 'fulfilled' | 'rejected' }`.",
              "`AbortController` lets you cancel in-flight `fetch` requests on timeout or route change.",
            ],
          },
        ],
        comparisonTable: {
          caption: "JavaScript Promise combinator behavior",
          headers: ["Combinator", "Resolves When", "Rejects When", "Ideal Dashboard Case"],
          rows: [
            ["Promise.all", "All fulfill", "First rejection", "Critical dependent API calls"],
            ["Promise.allSettled", "All finish (pass/fail)", "Never rejects", "Partial-ok widgets & batch checks"],
            ["Promise.race", "First settles (win/fail)", "First settles with reject", "Request timeout race"],
            ["Promise.any", "First fulfills", "All reject (AggregateError)", "Fastest mirror / fallback CDN"],
          ],
        },
        proTips: [
          { trap: "`await` inside `array.forEach(async x => ...)` does NOT wait sequentially.", fix: "Use `for (const x of items) { await ... }` for sequential, or `Promise.all(items.map(...))` for parallel." },
          { trap: "Forgetting `try/catch` around `await` leaves unhandled rejections.", fix: "Wrap `async` handlers in `try { ... } catch (err) { ... }`." },
        ],
        codeLab: {
          mode: "iframe-js",
          title: "Live JS Sandbox: Parallel Fetch Simulation with `Promise.allSettled`",
          prompt: "Fix the aggregator so it uses `Promise.allSettled` (instead of `Promise.all`, which crashes when one service fails) and logs the count of fulfilled results (`2`).",
          starterCode: `const tasks = [\n  Promise.resolve("Jobs OK"),\n  Promise.reject(new Error("Cache timeout")),\n  Promise.resolve("XP OK")\n];\n\nasync function loadDashboard() {\n  // BUG: Promise.all rejects completely on one failure\n  const results = await Promise.all(tasks);\n  console.log("Fulfilled:", results.length);\n}\nloadDashboard().catch((e) => console.log("Crashed:", e.message));`,
          solutionCode: `const tasks = [\n  Promise.resolve("Jobs OK"),\n  Promise.reject(new Error("Cache timeout")),\n  Promise.resolve("XP OK")\n];\n\nasync function loadDashboard() {\n  const results = await Promise.allSettled(tasks);\n  const ok = results.filter((r) => r.status === "fulfilled");\n  console.log("Fulfilled:", ok.length);\n}\nloadDashboard();`,
          expectedOutput: `Fulfilled: 2`,
          hint: "Replace `Promise.all(tasks)` with `Promise.allSettled(tasks)` and count entries where `r.status === 'fulfilled'`.",
          checks: [
            { desc: "Use Promise.allSettled", regexSource: "Promise\\.allSettled\\(", regexFlags: "" },
            { desc: "Filter by status === 'fulfilled'", regexSource: "fulfilled", regexFlags: "" },
          ],
        },
        microExercises: [
          {
            id: "js-adv-1",
            type: "mcq",
            question: "What is the exact console order of: `console.log(1); setTimeout(() => console.log(2), 0); Promise.resolve().then(() => console.log(3)); console.log(4);`?",
            options: ["1, 2, 3, 4", "1, 4, 2, 3", "1, 4, 3, 2", "1, 3, 4, 2"],
            correctIdx: 2,
            hint: "Sync runs first, then microtasks, then macrotasks.",
            explanation: "1 and 4 run synchronously, Promise `.then` (3) runs in the microtask queue, and `setTimeout` (2) runs last.",
          },
          {
            id: "js-adv-2",
            type: "mcq",
            question: "Why does `items.forEach(async (item) => await save(item))` NOT await completion before the next line?",
            options: ["forEach ignores returned Promises", "async callbacks throw", "forEach is parallel-safe", "await is illegal inside callbacks"],
            correctIdx: 0,
            hint: "`Array.prototype.forEach` invokes callbacks synchronously and discards their return values.",
            explanation: "Use `for...of` for sequential awaits or `Promise.all(items.map(...))` for concurrent awaits.",
          },
          {
            id: "js-adv-3",
            type: "fill",
            question: "Which Web API class creates a `signal` to cancel an in-flight `fetch()` request?",
            answer: "AbortController",
            accept: ["AbortController", "abortcontroller"],
            hint: "`const ctrl = new _____(); fetch(url, { signal: ctrl.signal });`",
            explanation: "`AbortController` lets you call `ctrl.abort()` to cancel pending fetch or event listeners cleanly.",
          },
          {
            id: "js-adv-4",
            type: "mcq",
            question: "Which Promise combinator never rejects and reports every outcome as `'fulfilled'` or `'rejected'`?",
            options: ["Promise.all", "Promise.race", "Promise.any", "Promise.allSettled"],
            correctIdx: 3,
            hint: "It waits until every promise settles.",
            explanation: "`Promise.allSettled` resolves to an array of outcome objects regardless of individual rejections.",
          },
        ],
      },
    },
  },

  react: {
    slug: "react",
    title: "React",
    icon: "⚛️",
    category: "Frontend & UI",
    tagline: "Components, JSX, useState, useEffect cleanup, custom hooks & memoization",
    estimatedMins: 45,
    levels: {
      beginner: {
        key: "beginner",
        title: "Components, Props, Keys & `useState`",
        goal: "Build declarative React components with immutable state updates and stable list keys.",
        conceptBites: [
          {
            heading: "Props Flow Down, State Lives Locally",
            summary: "Components receive read-only `props` from parents and manage interactive data with `useState`.",
            bullets: [
              "Never mutate state arrays/objects directly (`items.push(x)`); return a new copy (`[...items, x]`).",
              "Use functional updaters `setCount(c => c + 1)` whenever the next value depends on the previous state.",
            ],
          },
          {
            heading: "Stable List `key` Props",
            summary: "React uses `key` to match DOM nodes across renders during reconciliation.",
            bullets: [
              "Always use a unique, stable ID (`job.id`), never array index `i`, when lists can reorder, filter, or delete.",
            ],
          },
        ],
        comparisonTable: {
          caption: "Props vs State in React",
          headers: ["Trait", "Props", "State (`useState`)"],
          rows: [
            ["Owner", "Parent component", "Current component"],
            ["Mutability", "Read-only inside child", "Updated via setter function"],
            ["Re-render trigger", "When parent passes new value", "When `Object.is` detects change"],
          ],
        },
        proTips: [
          { trap: "Calling `setCount(count + 1)` twice in one click handler only increments by 1.", fix: "Use functional updates `setCount(prev => prev + 1)` to queue against the latest state." },
          { trap: "Using `index` as `key` on filterable lists scrambles input focus and state.", fix: "Bind `key={item.id}` to a stable entity ID." },
        ],
        codeLab: {
          mode: "validator",
          title: "Fix Immutable State Update & List Key",
          prompt: "Fix `JobList` so `addJob` creates a new array (`setJobs(prev => [...prev, newJob])`) instead of mutating `jobs.push`, and uses `key={job.id}` instead of array index.",
          starterCode: `function JobList({ initialJobs }) {\n  const [jobs, setJobs] = useState(initialJobs);\n  function addJob(title) {\n    jobs.push({ id: Date.now(), title });\n    setJobs(jobs);\n  }\n  return (\n    <ul>\n      {jobs.map((job, idx) => (\n        <li key={idx}>{job.title}</li>\n      ))}\n    </ul>\n  );\n}`,
          solutionCode: `function JobList({ initialJobs }) {\n  const [jobs, setJobs] = useState(initialJobs);\n  function addJob(title) {\n    setJobs((prev) => [...prev, { id: Date.now(), title }]);\n  }\n  return (\n    <ul>\n      {jobs.map((job) => (\n        <li key={job.id}>{job.title}</li>\n      ))}\n    </ul>\n  );\n}`,
          expectedOutput: `New array reference triggers re-render; stable key={job.id} preserves DOM identity`,
          hint: "Remove `jobs.push`, call `setJobs((prev) => [...prev, ...])`, and replace `key={idx}` with `key={job.id}`.",
          checks: [
            { desc: "Avoid direct .push() mutation on state", regexSource: "^(?!.*jobs\\.push)", regexFlags: "s" },
            { desc: "Use immutable spread update in setJobs", regexSource: "setJobs\\([\\s\\S]*\\.\\.\\.", regexFlags: "" },
            { desc: "Use stable job.id as key", regexSource: "key=\\{job\\.id\\}", regexFlags: "" },
          ],
        },
        microExercises: [
          {
            id: "re-beg-1",
            type: "mcq",
            question: "Why does `jobs.push(x); setJobs(jobs);` fail to re-render the component?",
            options: ["push() is async", "React compares state by `Object.is` reference, and the mutated array has the exact same reference", "JSX forbids arrays", "useState only accepts strings"],
            correctIdx: 1,
            hint: "React checks reference equality on state values.",
            explanation: "Mutating in place keeps the same array reference, so React bails out of re-rendering.",
          },
          {
            id: "re-beg-2",
            type: "mcq",
            question: "When is using the array index as `key` acceptable in React?",
            options: ["Always", "Only when the list is static, never reordered, filtered, or edited", "Whenever items have IDs", "Only in forms"],
            correctIdx: 1,
            hint: "Index keys break when items shift positions.",
            explanation: "Static, read-only lists with no insertions/reordering are the only safe case for index keys.",
          },
          {
            id: "re-beg-3",
            type: "fill",
            question: "Which React hook creates local state inside a function component (`const [x, setX] = ____(0)`)?",
            answer: "useState",
            accept: ["useState", "React.useState"],
            hint: "Starts with `use`.",
            explanation: "`useState(initialValue)` returns a `[value, setter]` pair.",
          },
          {
            id: "re-beg-4",
            type: "mcq",
            question: "What happens if `setCount(count + 1)` is called three times in a single event handler?",
            options: ["Count increases by 3", "Count increases by 1 due to stale closure value", "React throws an error", "Count resets to 0"],
            correctIdx: 1,
            hint: "All three read the same render's `count`.",
            explanation: "Use `setCount(c => c + 1)` so React chains updates onto the latest queued value.",
          },
        ],
      },
      intermediate: {
        key: "intermediate",
        title: "`useEffect` Cleanup, Forms & Lifting State",
        goal: "Synchronize external subscriptions/fetches cleanly with `AbortController` cleanup and controlled inputs.",
        conceptBites: [
          {
            heading: "`useEffect` Cleanup Prevents Memory Leaks & Race Conditions",
            summary: "Whenever an effect starts a timer, event listener, or `fetch`, return a cleanup function that tears it down.",
            bullets: [
              "Always list every reactive value read inside `useEffect` in the dependency array `[query]`.",
              "Use `AbortController` in fetch effects so slow earlier responses never overwrite newer searches.",
            ],
          },
          {
            heading: "Controlled Inputs & Derived State",
            summary: "Compute derived values like `filteredJobs` directly during render instead of duplicating them in extra `useState` + `useEffect`.",
            bullets: [
              "Redundant state causes extra renders and sync bugs.",
            ],
          },
        ],
        comparisonTable: {
          caption: "`useEffect` dependency array behaviors",
          headers: ["Dependency Array", "When Effect Runs", "When Cleanup Runs"],
          rows: [
            ["Omitted", "After EVERY render", "Before every re-run & unmount"],
            ["`[]` (empty)", "Once on mount (twice in StrictMode dev)", "On unmount"],
            ["`[query]`", "Mount + whenever `query` changes", "Before next run & on unmount"],
          ],
        },
        proTips: [
          { trap: "Storing `filteredItems` in `useState` and updating it via `useEffect`.", fix: "Derive `const filtered = items.filter(...)` directly during render." },
          { trap: "Missing cleanup on `setInterval` leaks timers across route changes.", fix: "Return `() => clearInterval(id)` from `useEffect`." },
        ],
        codeLab: {
          mode: "validator",
          title: "Fix Fetch Race Condition with AbortController Cleanup",
          prompt: "Update `useEffect` so it passes `controller.signal` to `fetch`, ignores `AbortError`, and returns a cleanup function calling `controller.abort()` with `[query]` in dependencies.",
          starterCode: `function SearchJobs({ query }) {\n  const [items, setItems] = useState([]);\n  useEffect(() => {\n    fetch("/api/jobs?q=" + encodeURIComponent(query))\n      .then((r) => r.json())\n      .then((d) => setItems(d.jobs || []));\n  }, []);\n  return <div>{items.length} jobs</div>;\n}`,
          solutionCode: `function SearchJobs({ query }) {\n  const [items, setItems] = useState([]);\n  useEffect(() => {\n    const controller = new AbortController();\n    fetch("/api/jobs?q=" + encodeURIComponent(query), { signal: controller.signal })\n      .then((r) => r.json())\n      .then((d) => setItems(d.jobs || []))\n      .catch((err) => { if (err.name !== "AbortError") console.error(err); });\n    return () => controller.abort();\n  }, [query]);\n  return <div>{items.length} jobs</div>;\n}`,
          expectedOutput: `Stale requests abort cleanly when query changes; dependency [query] triggers refetch`,
          hint: "Create `new AbortController()`, pass `{ signal: controller.signal }`, return `() => controller.abort()`, and change `[]` to `[query]`.",
          checks: [
            { desc: "Create AbortController and pass signal to fetch", regexSource: "AbortController[\\s\\S]*signal\\s*:", regexFlags: "" },
            { desc: "Return cleanup calling controller.abort()", regexSource: "return\\s*\\(\\)\\s*=>\\s*controller\\.abort\\(\\)", regexFlags: "" },
            { desc: "Include query in dependency array", regexSource: "\\},\\s*\\[\\s*query\\s*\\]", regexFlags: "" },
          ],
        },
        microExercises: [
          {
            id: "re-int-1",
            type: "mcq",
            question: "Why does React 18/19 StrictMode run `useEffect` mount + cleanup + mount in development?",
            options: ["To double-charge APIs", "To expose missing cleanup functions early", "Because of a Babel bug", "Only for class components"],
            correctIdx: 1,
            hint: "It tests whether your effect is resilient to remounting.",
            explanation: "StrictMode stress-tests effect cleanup in dev so leaks and race conditions surface immediately.",
          },
          {
            id: "re-int-2",
            type: "mcq",
            question: "You have `items` state and `search` state. How should `visibleItems` be stored?",
            options: ["In a third useState synced by useEffect", "Computed inline during render (`const visibleItems = ...`)", "In localStorage", "In a global window variable"],
            correctIdx: 1,
            hint: "Don't store what can be derived!",
            explanation: "Derived values computed during render stay 100% in sync without extra renders.",
          },
          {
            id: "re-int-3",
            type: "fill",
            question: "What function does `useEffect` return when it needs to unsubscribe or cancel timers on unmount?",
            answer: "cleanup",
            accept: ["cleanup", "a cleanup function", "function"],
            hint: "Called automatically before the next effect run or unmount.",
            explanation: "Returning a cleanup function `() => ...` tears down listeners, timers, and AbortControllers.",
          },
          {
            id: "re-int-4",
            type: "mcq",
            question: "What does 'lifting state up' mean in React?",
            options: ["Moving state to Redux always", "Moving shared state to the closest common parent and passing props down", "Using CSS position: sticky", "Storing state in URL hash"],
            correctIdx: 1,
            hint: "How two sibling components share synchronized state.",
            explanation: "Placing shared state in the lowest common ancestor keeps sibling views synchronized.",
          },
        ],
      },
      advanced: {
        key: "advanced",
        title: "Custom Hooks, `useMemo`/`useCallback` & Context Performance",
        goal: "Extract reusable hooks, prevent unnecessary Context re-renders, and apply memoization only where measured.",
        conceptBites: [
          {
            heading: "Custom Hooks & Rules of Hooks",
            summary: "Custom hooks (`useDebounce`, `useLocalStorage`) share stateful logic cleanly without wrapper hell.",
            bullets: [
              "Always call hooks at the top level — never inside `if`, loops, or nested callbacks.",
              "Prefix custom hook names with `use` so React's linter enforces Rules of Hooks.",
            ],
          },
          {
            heading: "Context Splitting & `useMemo`",
            summary: "Every Context consumer re-renders when the Provider's `value` reference changes.",
            bullets: [
              "Split fast-changing values (e.g., timer/scroll) from stable actions (`dispatch`) into separate Contexts.",
              "Wrap Provider object values in `useMemo` so unrelated parent renders don't pass a fresh `{}` reference.",
            ],
          },
        ],
        comparisonTable: {
          caption: "React performance hooks compared",
          headers: ["Tool", "Caches What?", "When Worth It"],
          rows: [
            ["useMemo(fn, deps)", "Computed value", "Expensive filtering/sorting or stable Context value object"],
            ["useCallback(fn, deps)", "Function reference", "Callback passed to `React.memo` child or `useEffect` dep"],
            ["React.memo(Comp)", "Rendered subtree", "Heavy pure child receiving unchanged props frequently"],
            ["useRef(init)", "Mutable box across renders", "DOM refs, timer IDs, previous values without re-render"],
          ],
        },
        proTips: [
          { trap: "Passing inline `value={{ user, login }}` to `<AuthContext.Provider>` re-renders all consumers on every parent render.", fix: "Memoize the object with `useMemo(() => ({ user, login }), [user, login])`." },
          { trap: "Wrapping trivial arithmetic in `useMemo` adds overhead without benefit.", fix: "Profile first with React DevTools Profiler before memoizing." },
        ],
        codeLab: {
          mode: "validator",
          title: "Build a Clean `useDebounce` Custom Hook & Memoized Provider",
          prompt: "Complete `useDebounce(value, delay)` with cleanup, and memoize the Context `value` object in `ThemeProvider` using `useMemo`.",
          starterCode: `function useDebounce(value, delay = 300) {\n  const [debounced, setDebounced] = useState(value);\n  useEffect(() => {\n    const id = setTimeout(() => setDebounced(value), delay);\n    // BUG: missing timer cleanup\n  }, [value, delay]);\n  return debounced;\n}\n\nfunction AuthProvider({ user, logout, children }) {\n  // BUG: fresh object on every render\n  return <AuthCtx.Provider value={{ user, logout }}>{children}</AuthCtx.Provider>;\n}`,
          solutionCode: `function useDebounce(value, delay = 300) {\n  const [debounced, setDebounced] = useState(value);\n  useEffect(() => {\n    const id = setTimeout(() => setDebounced(value), delay);\n    return () => clearTimeout(id);\n  }, [value, delay]);\n  return debounced;\n}\n\nfunction AuthProvider({ user, logout, children }) {\n  const value = useMemo(() => ({ user, logout }), [user, logout]);\n  return <AuthCtx.Provider value={value}>{children}</AuthCtx.Provider>;\n}`,
          expectedOutput: `Timer clears cleanly on rapid typing; Context value stays referentially stable`,
          hint: "Return `() => clearTimeout(id)` inside `useDebounce` and wrap `{ user, logout }` in `useMemo(..., [user, logout])`.",
          checks: [
            { desc: "Clear timeout in useDebounce cleanup", regexSource: "return\\s*\\(\\)\\s*=>\\s*clearTimeout\\(\\s*id\\s*\\)", regexFlags: "" },
            { desc: "Memoize Context provider value with useMemo", regexSource: "useMemo\\(\\s*\\(\\)\\s*=>\\s*\\(\\s*\\{\\s*user\\s*,\\s*logout\\s*\\}\\s*\\)", regexFlags: "" },
          ],
        },
        microExercises: [
          {
            id: "re-adv-1",
            type: "mcq",
            question: "Why must hooks NEVER be called conditionally inside an `if` statement?",
            options: ["Hooks are async", "React tracks hook state by call order index across renders", "JSX compiler forbids `if`", "It disables CSS modules"],
            correctIdx: 1,
            hint: "React stores hooks in an internal linked list per fiber.",
            explanation: "Skipping a hook shifts subsequent call indices and corrupts state alignment.",
          },
          {
            id: "re-adv-2",
            type: "mcq",
            question: "Which hook stores a mutable value (like a timer ID or DOM node) WITHOUT triggering re-renders when `.current` changes?",
            options: ["useState", "useReducer", "useRef", "useMemo"],
            correctIdx: 2,
            hint: "Persists across renders with a `.current` property.",
            explanation: "Mutating `ref.current` never schedules a re-render.",
          },
          {
            id: "re-adv-3",
            type: "fill",
            question: "What prefix must all React custom hook names start with?",
            answer: "use",
            accept: ["use"],
            hint: "3 lowercase letters.",
            explanation: "The `use` prefix lets React's ESLint plugin validate Rules of Hooks automatically.",
          },
          {
            id: "re-adv-4",
            type: "mcq",
            question: "If `<Provider value={{ user, setUser }}>` re-renders with the same `user`, what happens to Context consumers?",
            options: ["Nothing", "All consumers re-render because `{}` creates a new object reference", "Only children with key re-render", "React throws a warning"],
            correctIdx: 1,
            hint: "`{} !== {}` in JavaScript.",
            explanation: "Wrap `value` in `useMemo` so consumer components don't re-render unnecessarily.",
          },
        ],
      },
    },
  },

  java: {
    slug: "java",
    title: "Java",
    icon: "☕",
    category: "Backend & Data",
    tagline: "OOP principles, Collections & Generics, Streams API & concurrency basics",
    estimatedMins: 45,
    levels: {
      beginner: {
        key: "beginner",
        title: "Types, Strings & Core OOP",
        goal: "Master primitives vs wrapper classes, String immutability, and encapsulation with constructors.",
        conceptBites: [
          {
            heading: "String Pool, Immutability & `equals()`",
            summary: "`String` objects are immutable in Java; comparing text with `==` tests memory reference, not characters.",
            bullets: [
              "Always compare Strings with `\"admin\".equals(role)` to stay safe even if `role` is `null`.",
              "Use `StringBuilder` inside loops to avoid creating O(n^2) temporary String objects.",
            ],
          },
          {
            heading: "Encapsulation & Constructors",
            summary: "Keep fields `private` and validate invariants inside constructors or setters.",
            bullets: [
              "Java 16+ `record JobCard(String title, int ctc) {}` generates immutable getters, `equals`, `hashCode`, and `toString` cleanly.",
            ],
          },
        ],
        comparisonTable: {
          caption: "Java text & comparison building blocks",
          headers: ["Construct", "Mutable?", "Thread-Safe?", "Use Case"],
          rows: [
            ["String", "No", "Yes (immutable)", "Keys, constants, method arguments"],
            ["StringBuilder", "Yes", "No (fast single-thread)", "Building strings inside loops"],
            ["StringBuffer", "Yes", "Yes (synchronized)", "Legacy multi-threaded buffers"],
          ],
        },
        proTips: [
          { trap: "Comparing `Integer a = 200; Integer b = 200; a == b` returns `false`!", fix: "Integer cache only covers -128..127; always use `.equals()` for wrapper objects." },
          { trap: "Calling `role.equals(\"admin\")` throws `NullPointerException` if `role` is null.", fix: "Flip it: `\"admin\".equals(role)`." },
        ],
        codeLab: {
          mode: "validator",
          title: "Fix Null-Safe String Comparison & Loop Concatenation",
          prompt: "Fix `greetVerified` so it uses `\"YES\".equals(flag)` instead of `==`, and builds the CSV tag list using `StringBuilder` instead of `+=` in a loop.",
          starterCode: `public class ProfileHelper {\n  public static boolean isVerified(String flag) {\n    return flag == "YES";\n  }\n  public static String joinSkills(String[] skills) {\n    String out = "";\n    for (String s : skills) { out += s + ","; }\n    return out;\n  }\n}`,
          solutionCode: `public class ProfileHelper {\n  public static boolean isVerified(String flag) {\n    return "YES".equals(flag);\n  }\n  public static String joinSkills(String[] skills) {\n    StringBuilder out = new StringBuilder();\n    for (String s : skills) { out.append(s).append(","); }\n    return out.toString();\n  }\n}`,
          expectedOutput: `"YES".equals(flag) avoids NullPointerException & reference bugs; StringBuilder runs in O(n)`,
          hint: "Replace `flag == \"YES\"` with `\"YES\".equals(flag)` and switch `out` to `new StringBuilder()` with `.append(...)`.",
          checks: [
            { desc: "Use .equals() for String comparison", regexSource: "\"YES\"\\.equals\\(\\s*flag\\s*\\)|flag\\.equals\\(\"YES\"\\)", regexFlags: "" },
            { desc: "Use StringBuilder inside the loop", regexSource: "StringBuilder", regexFlags: "" },
          ],
        },
        microExercises: [
          {
            id: "java-beg-1",
            type: "mcq",
            question: "Why does `\"YES\".equals(input)` beat `input.equals(\"YES\")`?",
            options: ["It runs 10x faster", "It returns `false` cleanly instead of throwing NullPointerException when `input` is null", "It ignores case", "It mutates `input`"],
            correctIdx: 1,
            hint: "Think about what happens when `input == null`.",
            explanation: "Calling a method on a `null` reference throws `NullPointerException`, whereas `\"YES\"` is never null.",
          },
          {
            id: "java-beg-2",
            type: "mcq",
            question: "Which class avoids creating quadratic garbage when concatenating Strings inside a 10,000-iteration loop?",
            options: ["String", "StringBuilder", "CharSequence", "StringTokenizer"],
            correctIdx: 1,
            hint: "Single-threaded mutable character sequence.",
            explanation: "`StringBuilder` appends into an internal resizable char/byte buffer in amortized O(n) time.",
          },
          {
            id: "java-beg-3",
            type: "fill",
            question: "Which Java keyword restricts a class field so only methods inside the same class can access it directly?",
            answer: "private",
            accept: ["private"],
            hint: "7-letter access modifier.",
            explanation: "`private` enforces encapsulation so callers go through validated methods/constructors.",
          },
          {
            id: "java-beg-4",
            type: "mcq",
            question: "For `Integer x = 200; Integer y = 200;`, what does `x == y` evaluate to?",
            options: ["true", "false (outside -128..127 cache)", "Compile error", "NullPointerException"],
            correctIdx: 1,
            hint: "Java only caches boxed Integers from -128 to 127.",
            explanation: "Boxed objects above 127 are distinct heap instances, so `==` compares references (`false`); use `.equals()`.",
          },
        ],
      },
      intermediate: {
        key: "intermediate",
        title: "Collections, `equals`/`hashCode` & Exceptions",
        goal: "Choose between `ArrayList`, `HashMap`, and `HashSet`, and honor the `equals`/`hashCode` contract.",
        conceptBites: [
          {
            heading: "The `equals()` & `hashCode()` Contract",
            summary: "`HashMap` and `HashSet` locate buckets using `hashCode()`, then confirm equality via `equals()`.",
            bullets: [
              "If two objects are equal via `equals()`, they MUST return the same `hashCode()`.",
              "Overriding `equals()` without `hashCode()` breaks `HashSet.contains()` and `HashMap.get()`.",
            ],
          },
          {
            heading: "Checked vs Unchecked Exceptions & Try-With-Resources",
            summary: "Always implement `AutoCloseable` cleanup with `try (var res = ...)`.",
            bullets: [
              "Checked exceptions (`IOException`) must be caught or declared with `throws`; unchecked (`IllegalArgumentException`) signal caller/runtime bugs.",
            ],
          },
        ],
        comparisonTable: {
          caption: "Core Java Collections Framework choices",
          headers: ["Collection", "Ordering", "Duplicates?", "Lookup Time"],
          rows: [
            ["ArrayList", "Insertion index", "Yes", "O(1) by index, O(n) search"],
            ["LinkedHashSet", "Insertion order", "No", "O(1) avg"],
            ["HashMap", "Unordered", "Unique keys", "O(1) avg"],
            ["TreeMap", "Sorted by key", "Unique keys", "O(log n)"],
          ],
        },
        proTips: [
          { trap: "Removing items from an `ArrayList` inside a `for-each` loop throws `ConcurrentModificationException`.", fix: "Use `list.removeIf(cond)` or `Iterator.remove()`." },
          { trap: "Using mutable fields inside `hashCode()` loses keys in a `HashMap` after mutation.", fix: "Base `hashCode` on immutable IDs/keys." },
        ],
        codeLab: {
          mode: "validator",
          title: "Fix Safe Collection Removal & Try-With-Resources",
          prompt: "Replace the unsafe `for-each` removal (which throws `ConcurrentModificationException`) with `scores.removeIf(s -> s < 60)` and add `hashCode()` alongside `equals()` in `Tag`.",
          starterCode: `import java.util.*;\n\npublic class Cleaner {\n  public static void prune(List<Integer> scores) {\n    for (Integer s : scores) {\n      if (s < 60) scores.remove(s);\n    }\n  }\n  static class Tag {\n    final String code;\n    Tag(String code) { this.code = code; }\n    @Override public boolean equals(Object o) {\n      return (o instanceof Tag t) && Objects.equals(code, t.code);\n    }\n  }\n}`,
          solutionCode: `import java.util.*;\n\npublic class Cleaner {\n  public static void prune(List<Integer> scores) {\n    scores.removeIf(s -> s < 60);\n  }\n  static class Tag {\n    final String code;\n    Tag(String code) { this.code = code; }\n    @Override public boolean equals(Object o) {\n      return (o instanceof Tag t) && Objects.equals(code, t.code);\n    }\n    @Override public int hashCode() {\n      return Objects.hash(code);\n    }\n  }\n}`,
          expectedOutput: `prune() removes < 60 safely without ConcurrentModificationException; Tag works in HashSet/HashMap`,
          hint: "Replace the loop in `prune` with `scores.removeIf(s -> s < 60);` and implement `public int hashCode() { return Objects.hash(code); }`.",
          checks: [
            { desc: "Use removeIf() instead of mutating inside for-each", regexSource: "scores\\.removeIf\\(", regexFlags: "" },
            { desc: "Override hashCode() alongside equals()", regexSource: "public\\s+int\\s+hashCode\\(\\)", regexFlags: "" },
          ],
        },
        microExercises: [
          {
            id: "java-int-1",
            type: "mcq",
            question: "What happens if you override `equals()` on a class used as a `HashMap` key without overriding `hashCode()`?",
            options: ["Compile error", "Two equal keys may hash to different buckets and `map.get()` fails to find them", "Keys sort alphabetically", "HashMap becomes thread-safe"],
            correctIdx: 1,
            hint: "HashMap checks bucket `hashCode()` first before calling `equals()`.",
            explanation: "Equal objects MUST produce identical `hashCode()` values so hash-based collections find the same bucket.",
          },
          {
            id: "java-int-2",
            type: "mcq",
            question: "Which `Map` implementation maintains keys in sorted natural/Comparator order?",
            options: ["HashMap", "LinkedHashMap", "TreeMap", "WeakHashMap"],
            correctIdx: 2,
            hint: "Backed by a Red-Black tree.",
            explanation: "`TreeMap` stores entries in a Red-Black tree ordered by key (`O(log n)`).",
          },
          {
            id: "java-int-3",
            type: "fill",
            question: "Which Java interface allows an object to be auto-closed in a `try (var r = ...)` block?",
            answer: "AutoCloseable",
            accept: ["AutoCloseable", "Closeable"],
            hint: "`Auto` + `Closeable`.",
            explanation: "Resources implementing `AutoCloseable` have `.close()` invoked automatically when exiting the `try` block.",
          },
          {
            id: "java-int-4",
            type: "mcq",
            question: "What exception occurs when calling `list.remove(x)` directly inside an enhanced `for (var x : list)` loop?",
            options: ["IndexOutOfBoundsException", "ConcurrentModificationException", "IllegalStateException", "NoSuchElementException"],
            correctIdx: 1,
            hint: "The iterator detects structural modification outside its own `.remove()`.",
            explanation: "Use `list.removeIf(...)` or `iterator.remove()` to avoid `ConcurrentModificationException`.",
          },
        ],
      },
      advanced: {
        key: "advanced",
        title: "Streams API, `Optional` & Concurrency",
        goal: "Write declarative Java Streams pipelines, avoid `Optional.get()` traps, and use `CompletableFuture` safely.",
        conceptBites: [
          {
            heading: "Java Streams & `Collectors.groupingBy`",
            summary: "Streams are lazy: intermediate operations (`filter`, `map`) only run when a terminal operation (`toList`, `collect`, `count`) executes.",
            bullets: [
              "Keep stream lambdas stateless and side-effect-free.",
              "Prefer `.toList()` (Java 16+) or `Collectors.toUnmodifiableList()` for clean immutable outputs.",
            ],
          },
          {
            heading: "`Optional` Best Practices & `ExecutorService`",
            summary: "`Optional<T>` communicates possible absence in return types — never use it for fields or method params.",
            bullets: [
              "Prefer `.orElseGet(() -> expensiveFallback())` over `.orElse(expensiveFallback())` because `orElse` evaluates eagerly even when present!",
              "Use `ConcurrentHashMap` and bounded thread pools (`Executors.newFixedThreadPool`) instead of unbounded thread creation.",
            ],
          },
        ],
        comparisonTable: {
          caption: "`Optional` fallback & concurrency primitives",
          headers: ["Pattern", "Evaluates Fallback When Present?", "Recommended For"],
          rows: [
            ["opt.orElse(defaultVal)", "YES (eager)", "Cheap constants like `\"Guest\"` or `0`"],
            ["opt.orElseGet(() -> fn())", "NO (lazy)", "DB queries, object allocation, I/O"],
            ["opt.orElseThrow()", "Throws if empty", "Required domain lookups"],
          ],
        },
        proTips: [
          { trap: "Calling `opt.get()` without `isPresent()` defeats the whole purpose of `Optional`.", fix: "Chain `.map(...)`, `.orElse(...)`, or `.orElseThrow(...)`." },
          { trap: "Using `orElse(createDefault())` calls `createDefault()` even when the Optional has a value!", fix: "Switch to `orElseGet(this::createDefault)`." },
        ],
        codeLab: {
          mode: "validator",
          title: "Refactor Stream Pipeline & Lazy Optional Fallback",
          prompt: "Update `topTitles` to use a Stream (`filter` active, `map` title, `.toList()`), and switch `orElse(loadFallback())` to lazy `orElseGet(() -> loadFallback())`.",
          starterCode: `import java.util.*;\n\npublic class JobService {\n  record Job(String title, boolean active) {}\n  public static List<String> activeTitles(List<Job> jobs) {\n    return jobs.stream()\n      .filter(Job::active)\n      // TODO: map to title and collect with .toList()\n      .map(j -> j.title())\n      .collect(java.util.stream.Collectors.toList());\n  }\n  public static String pickCity(Optional<String> city) {\n    // BUG: eager evaluation even when city is present\n    return city.orElse(loadDefaultCity());\n  }\n  static String loadDefaultCity() { return "Ahmedabad"; }\n}`,
          solutionCode: `import java.util.*;\n\npublic class JobService {\n  record Job(String title, boolean active) {}\n  public static List<String> activeTitles(List<Job> jobs) {\n    return jobs.stream()\n      .filter(Job::active)\n      .map(Job::title)\n      .toList();\n  }\n  public static String pickCity(Optional<String> city) {\n    return city.orElseGet(JobService::loadDefaultCity);\n  }\n  static String loadDefaultCity() { return "Ahmedabad"; }\n}`,
          expectedOutput: `Stream returns immutable List<String>; orElseGet skips loadDefaultCity() when Optional is present`,
          hint: "Replace `.collect(...)` with `.toList()` and change `city.orElse(loadDefaultCity())` to `city.orElseGet(() -> loadDefaultCity())` or `city.orElseGet(JobService::loadDefaultCity)`.",
          checks: [
            { desc: "Use Stream .filter() and .toList()", regexSource: "\\.filter\\([\\s\\S]*\\.toList\\(\\)", regexFlags: "" },
            { desc: "Use lazy orElseGet instead of eager orElse", regexSource: "\\.orElseGet\\(", regexFlags: "" },
          ],
        },
        microExercises: [
          {
            id: "java-adv-1",
            type: "mcq",
            question: "When does a Java Stream execute its `filter()` and `map()` steps?",
            options: ["Immediately as each method is called", "Lazily only when a terminal operation like `toList()` or `count()` runs", "On a background thread automatically", "At compile time"],
            correctIdx: 1,
            hint: "Intermediate operations build a pipeline descriptor.",
            explanation: "Streams are lazy; without a terminal operation, intermediate stages never execute.",
          },
          {
            id: "java-adv-2",
            type: "mcq",
            question: "Why should `orElseGet(Supplier)` be preferred over `orElse(value)` when the fallback invokes a method?",
            options: ["orElseGet caches results globally", "orElse evaluates its argument eagerly even when the Optional is non-empty", "orElse throws on null", "orElseGet is deprecated"],
            correctIdx: 1,
            hint: "Java evaluates method arguments before calling `.orElse(...)`.",
            explanation: "`orElseGet` defers execution to the lambda Supplier and only runs if the Optional is empty.",
          },
          {
            id: "java-adv-3",
            type: "fill",
            question: "Which thread-safe `Map` implementation in `java.util.concurrent` uses fine-grained bucket locking instead of locking the entire map?",
            answer: "ConcurrentHashMap",
            accept: ["ConcurrentHashMap"],
            hint: "`Concurrent` + `HashMap`.",
            explanation: "`ConcurrentHashMap` supports high-concurrency reads and partitioned writes without global lock contention.",
          },
          {
            id: "java-adv-4",
            type: "mcq",
            question: "Which statement about `Optional<T>` is an accepted Java best practice?",
            options: ["Use Optional for entity fields", "Use Optional for constructor parameters", "Use Optional primarily as a method return type when absence is expected", "Call `.get()` directly"],
            correctIdx: 2,
            hint: "Optional is not Serializable and adds wrapper overhead in fields.",
            explanation: "Return `Optional<T>` from query/finder methods so callers handle empty results explicitly.",
          },
        ],
      },
    },
  },

  "html-css": {
    slug: "html-css",
    title: "HTML & CSS",
    icon: "🎨",
    category: "Frontend & UI",
    tagline: "Semantic landmarks, Flexbox/Grid, container queries, logical CSS & WCAG a11y",
    estimatedMins: 45,
    levels: {
      beginner: {
        key: "beginner",
        title: "Semantic HTML5 & Box Model",
        goal: "Structure accessible documents with semantic landmarks and predictable `border-box` layouts.",
        conceptBites: [
          {
            heading: "Semantic Landmarks & Native Controls",
            summary: "Use `<header>`, `<nav>`, `<main>`, `<article>`, and `<footer>` instead of `<div>` soup so screen readers and search engines understand page structure.",
            bullets: [
              "Use `<button type=\"button\">` for actions and `<a href=\"...\">` strictly for navigation.",
              "Always pair `<label for=\"id\">` with `<input id=\"id\">` for click target size and assistive tech.",
            ],
          },
          {
            heading: "`box-sizing: border-box` & Logical Spacing",
            summary: "`border-box` keeps `padding` and `border` inside the declared `inline-size`, preventing surprise overflow.",
            bullets: [
              "Prefer `rem` for font-size and unitless `line-height: 1.5` so browser zoom/OS text scaling works.",
            ],
          },
        ],
        comparisonTable: {
          caption: "Semantic HTML element selection guide",
          headers: ["Intent", "Avoid", "Use Instead", "Built-in Benefit"],
          rows: [
            ["Trigger JS action", "<div onclick>", "<button type=\"button\">", "Enter/Space + focus + role"],
            ["Navigate to URL", "<span onclick>", "<a href=\"/jobs\">", "Right-click, open tab, link role"],
            ["Primary page content", "<div class=\"main\">", "<main>", "Skip-link & landmark jump target"],
            ["Data table", "Nested <div> grid", "<table><caption><th>", "Row/column screen-reader headers"],
          ],
        },
        proTips: [
          { trap: "Setting fixed `height: 36px` on buttons clips wrapped text when users zoom 200%.", fix: "Use `min-block-size: 44px; padding: 0.5rem 1rem;` so buttons grow safely." },
          { trap: "Omitting `alt` on decorative images makes screen readers read the filename.", fix: "Use `alt=\"\"` on decorative images and descriptive `alt` on informative ones." },
        ],
        codeLab: {
          mode: "iframe-html",
          title: "Live HTML+CSS Sandbox: Accessible Fresher Badge Card",
          prompt: "Fix the card below in the live preview: replace the clickable `<div class=\"btn\">` with a semantic `<button type=\"button\" class=\"btn\">`, and add `box-sizing: border-box` so the card stays inside its container.",
          starterCode: `<style>\n  body { font-family: system-ui, sans-serif; background: #f6f8fc; color: #0a1931; padding: 16px; margin: 0; }\n  .card { width: 100%; background: #ffffff; border: 1px solid #cbd5e1; border-radius: 14px; padding: 16px; }\n  .btn { display: inline-block; background: #0a2463; color: #fff; padding: 10px 18px; border-radius: 999px; font-weight: 700; border: 0; cursor: pointer; }\n</style>\n<article class="card">\n  <h2 style="margin:0 0 6px;font-size:1.1rem">Backend Intern Role</h2>\n  <p style="margin:0 0 12px;color:#475569;font-size:.9rem">Ahmedabad · Python + SQL</p>\n  <!-- Replace div with semantic button -->\n  <div class="btn">Apply Now</div>\n</article>`,
          solutionCode: `<style>\n  * { box-sizing: border-box; }\n  body { font-family: system-ui, sans-serif; background: #f6f8fc; color: #0a1931; padding: 16px; margin: 0; }\n  .card { width: 100%; background: #ffffff; border: 1px solid #cbd5e1; border-radius: 14px; padding: 16px; }\n  .btn { display: inline-flex; align-items: center; min-block-size: 44px; background: #0a2463; color: #fff; padding: 10px 18px; border-radius: 999px; font-weight: 700; border: 0; cursor: pointer; }\n</style>\n<article class="card">\n  <h2 style="margin:0 0 6px;font-size:1.1rem">Backend Intern Role</h2>\n  <p style="margin:0 0 12px;color:#475569;font-size:.9rem">Ahmedabad · Python + SQL</p>\n  <button type="button" class="btn">Apply Now</button>\n</article>`,
          expectedOutput: `Live card renders in #ffffff + #0a2463 Navy with semantic <button type="button"> and border-box sizing`,
          hint: "Change `<div class=\"btn\">Apply Now</div>` to `<button type=\"button\" class=\"btn\">Apply Now</button>` and add `box-sizing: border-box;`.",
          checks: [
            { desc: "Use semantic <button type=\"button\">", regexSource: "<button[^>]*type=[\"']button[\"'][^>]*>", regexFlags: "i" },
            { desc: "Include box-sizing: border-box", regexSource: "box-sizing\\s*:\\s*border-box", regexFlags: "i" },
          ],
        },
        microExercises: [
          {
            id: "hc-beg-1",
            type: "mcq",
            question: "Which element should you use for an interactive action that opens a modal on the same page?",
            options: ["<div role='link'>", "<a href='#'>", "<button type='button'>", "<span>"],
            correctIdx: 2,
            hint: "Buttons trigger actions; anchors navigate.",
            explanation: "`<button type='button'>` gives native keyboard activation (Enter & Space) and accurate screen-reader role.",
          },
          {
            id: "hc-beg-2",
            type: "mcq",
            question: "Why prefer `rem` over `px` for `font-size`?",
            options: ["rem renders sharper fonts", "rem honors the user's browser root font-size and accessibility scale settings", "px is deprecated in CSS", "rem disables zooming"],
            correctIdx: 1,
            hint: "Respect user OS/browser text size preferences.",
            explanation: "`rem` scales proportionally when users adjust their root browser font size.",
          },
          {
            id: "hc-beg-3",
            type: "fill",
            question: "Which `box-sizing` value includes padding and border inside an element's declared width?",
            answer: "border-box",
            accept: ["border-box"],
            hint: "Opposite of `content-box`.",
            explanation: "`box-sizing: border-box` prevents padding and borders from inflating element widths.",
          },
          {
            id: "hc-beg-4",
            type: "mcq",
            question: "How many `<main>` landmarks should a standard HTML document contain?",
            options: ["Zero", "One visible `<main>` per page", "One per card", "At least three"],
            correctIdx: 1,
            hint: "Screen readers jump directly to the primary content landmark.",
            explanation: "A single `<main>` landmark identifies the page's unique primary content.",
          },
        ],
      },
      intermediate: {
        key: "intermediate",
        title: "Flexbox, CSS Grid & Responsive Fluidity",
        goal: "Build 1D Flexbox toolbars and 2D CSS Grid bento layouts that never overflow on 320px screens.",
        conceptBites: [
          {
            heading: "Flexbox (1D) vs CSS Grid (2D)",
            summary: "Use Flexbox when items flow along one axis; use CSS Grid when rows and columns align together.",
            bullets: [
              "`grid-template-columns: repeat(auto-fit, minmax(min(240px, 100%), 1fr))` creates responsive cards with zero media queries.",
              "Add `min-inline-size: 0` on flex/grid children so long text wraps instead of stretching tracks horizontally.",
            ],
          },
          {
            heading: "Fluid Typography with `clamp()`",
            summary: "`clamp(min, preferred, max)` scales smoothly across viewports while remaining zoom-friendly.",
            bullets: [
              "Combine `rem` + `vw` like `clamp(1.1rem, 0.9rem + 1vw, 1.75rem)` and keep max <= 2.5x min for WCAG 200% zoom.",
            ],
          },
        ],
        comparisonTable: {
          caption: "Flexbox vs CSS Grid layout decision matrix",
          headers: ["Layout Need", "Best Choice", "Key CSS Property"],
          rows: [
            ["Top navbar with space-between", "Flexbox", "display: flex; flex-wrap: wrap; gap: 10px"],
            ["Auto-responsive card grid", "CSS Grid", "repeat(auto-fit, minmax(min(240px, 100%), 1fr))"],
            ["Aligned card headers + footers", "Grid Subgrid", "grid-template-rows: subgrid"],
          ],
        },
        proTips: [
          { trap: "`minmax(280px, 1fr)` overflows a 260px narrow container!", fix: "Wrap the minimum in `min()`: `minmax(min(280px, 100%), 1fr)`." },
          { trap: "Setting `font-size: 4vw` alone becomes microscopic on mobile.", fix: "Always bound viewport font units inside `clamp(1rem, ..., 2rem)`." },
        ],
        codeLab: {
          mode: "iframe-html",
          title: "Live HTML+CSS Sandbox: Responsive 2-Column Skill Grid",
          prompt: "Update `.grid` to use `display: grid` with `grid-template-columns: repeat(auto-fit, minmax(min(180px, 100%), 1fr))` and `gap: 12px` so the 3 cards wrap cleanly.",
          starterCode: `<style>\n  * { box-sizing: border-box; }\n  body { font-family: system-ui, sans-serif; background: #f6f8fc; padding: 14px; margin: 0; }\n  .grid { /* Add responsive CSS Grid here */ }\n  .tile { background: #fff; border: 1px solid #cbd5e1; border-top: 3px solid #0a2463; border-radius: 12px; padding: 12px; }\n  .tile strong { display: block; color: #0a2463; }\n</style>\n<div class="grid">\n  <div class="tile"><strong>Python</strong><span>Beginner 80%</span></div>\n  <div class="tile"><strong>SQL</strong><span>Intermediate 60%</span></div>\n  <div class="tile"><strong>React</strong><span>In Progress</span></div>\n</div>`,
          solutionCode: `<style>\n  * { box-sizing: border-box; }\n  body { font-family: system-ui, sans-serif; background: #f6f8fc; padding: 14px; margin: 0; }\n  .grid { display: grid; grid-template-columns: repeat(auto-fit, minmax(min(180px, 100%), 1fr)); gap: 12px; }\n  .tile { background: #fff; border: 1px solid #cbd5e1; border-top: 3px solid #0a2463; border-radius: 12px; padding: 12px; min-inline-size: 0; }\n  .tile strong { display: block; color: #0a2463; }\n</style>\n<div class="grid">\n  <div class="tile"><strong>Python</strong><span>Beginner 80%</span></div>\n  <div class="tile"><strong>SQL</strong><span>Intermediate 60%</span></div>\n  <div class="tile"><strong>React</strong><span>In Progress</span></div>\n</div>`,
          expectedOutput: `3 navy-accented cards align in responsive multi-column grid with 12px gap`,
          hint: "Set `.grid { display: grid; grid-template-columns: repeat(auto-fit, minmax(min(180px, 100%), 1fr)); gap: 12px; }`.",
          checks: [
            { desc: "Enable CSS Grid on .grid", regexSource: "display\\s*:\\s*grid", regexFlags: "i" },
            { desc: "Use repeat(auto-fit, minmax(...))", regexSource: "repeat\\(\\s*auto-fit\\s*,\\s*minmax\\(", regexFlags: "i" },
          ],
        },
        microExercises: [
          {
            id: "hc-int-1",
            type: "mcq",
            question: "Why wrap the minimum track size in `min(260px, 100%)` inside `minmax(min(260px, 100%), 1fr)`?",
            options: ["It centers text", "It prevents horizontal overflow when the container is narrower than 260px", "It enables subgrid", "It disables wrapping"],
            correctIdx: 1,
            hint: "Think about tiny viewports or narrow sidebars.",
            explanation: "If the parent is 220px wide, `min(260px, 100%)` resolves to 220px instead of overflowing by 40px.",
          },
          {
            id: "hc-int-2",
            type: "mcq",
            question: "Why does a Grid/Flex child with a long unbroken URL sometimes blow out its column width?",
            options: ["Missing `z-index`", "Default `min-width: auto` prevents shrinking below content min-size; fix with `min-inline-size: 0`", "Too much gap", "Grid ignores padding"],
            correctIdx: 1,
            hint: "Flex and grid items default to `min-width: auto`.",
            explanation: "Adding `min-inline-size: 0` lets the item shrink and wrap properly inside its track.",
          },
          {
            id: "hc-int-3",
            type: "fill",
            question: "Which CSS function clamps a fluid value between a minimum and maximum (`____(1rem, 2vw, 1.5rem)`)?",
            answer: "clamp",
            accept: ["clamp", "clamp()"],
            hint: "5-letter math function.",
            explanation: "`clamp(min, preferred, max)` provides responsive scaling with safe lower and upper bounds.",
          },
          {
            id: "hc-int-4",
            type: "mcq",
            question: "Which CSS property aligns sibling card titles and footers across adjacent Grid cards?",
            options: ["float: left", "grid-template-rows: subgrid", "position: sticky", "display: inline-grid"],
            correctIdx: 1,
            hint: "Child grids inherit parent row tracks.",
            explanation: "`subgrid` lets card sections share track sizing across cards in the same row.",
          },
        ],
      },
      advanced: {
        key: "advanced",
        title: "Modern CSS (`:has()`, `@layer`, Container Queries & Focus A11y)",
        goal: "Build zero-JS state styling with `:has()`, scope components with `@container`, and ensure WCAG `:focus-visible` & forced-colors compliance.",
        conceptBites: [
          {
            heading: "`:has()` Parent Selector & Container Queries",
            summary: "Modern CSS styles parent containers based on checked inputs (`label:has(:checked)`) and adapts components to their own container width.",
            bullets: [
              "`container-type: inline-size` on a wrapper lets `@container (min-width: 420px)` restyle cards regardless of viewport width.",
              "Style `:focus-visible` (not `:focus`) with `outline` + `outline-offset` so keyboard users see clear rings without mouse-click clutter.",
            ],
          },
          {
            heading: "Accessible Non-Color-Alone State & `@media (prefers-reduced-motion)`",
            summary: "Never rely on color alone for active tabs or validation errors.",
            bullets: [
              "Combine color with a border/underline/icon so `forced-colors: active` and color-blind users still distinguish active state.",
              "Wrap animations in `@media (prefers-reduced-motion: no-preference)`.",
            ],
          },
        ],
        comparisonTable: {
          caption: "Modern CSS native features vs legacy workarounds",
          headers: ["Feature", "Legacy Workaround", "Modern Standard", "Benefit"],
          rows: [
            ["Parent checked state", "JS toggle `.is-active`", ".opt:has(:checked)", "Zero JS sync bugs"],
            ["Component breakpoints", "Global `@media` guesses", "@container (min-width: 400px)", "Portable across sidebars & grids"],
            ["Keyboard focus ring", "Removing outline", ":focus-visible { outline: 2.5px solid ... }", "WCAG 2.4.7 compliant"],
          ],
        },
        proTips: [
          { trap: "Using `box-shadow` alone for focus rings disappears in Windows High Contrast (`forced-colors`) mode.", fix: "Use `outline` + `outline-offset`, which forced-colors preserves automatically." },
          { trap: "Nesting `:has()` inside `:has()` is disallowed by CSS Selectors Level 4.", fix: "Keep `:has()` flat on the outer container." },
        ],
        codeLab: {
          mode: "iframe-html",
          title: "Live HTML+CSS Sandbox: Zero-JS `:has(:checked)` Option Cards & `:focus-visible`",
          prompt: "Add a `.quiz-opt:has(:checked)` rule that highlights the selected option with `border-color: #0a2463; background: #eef3fb;` and add `:focus-visible` outline styling.",
          starterCode: `<style>\n  * { box-sizing: border-box; }\n  body { font-family: system-ui, sans-serif; background: #f6f8fc; padding: 14px; margin: 0; display: grid; gap: 8px; }\n  .quiz-opt { display: flex; align-items: center; gap: 10px; min-block-size: 44px; padding: 10px 14px; border-radius: 12px; border: 1.5px solid #cbd5e1; background: #fff; cursor: pointer; font-weight: 600; }\n  /* Add .quiz-opt:has(:checked) and :focus-visible rules */\n</style>\n<label class="quiz-opt"><input type="radio" name="q1" checked> Option A: Semantic &lt;button&gt;</label>\n<label class="quiz-opt"><input type="radio" name="q1"> Option B: Clickable &lt;div&gt;</label>`,
          solutionCode: `<style>\n  * { box-sizing: border-box; }\n  body { font-family: system-ui, sans-serif; background: #f6f8fc; padding: 14px; margin: 0; display: grid; gap: 8px; }\n  .quiz-opt { display: flex; align-items: center; gap: 10px; min-block-size: 44px; padding: 10px 14px; border-radius: 12px; border: 1.5px solid #cbd5e1; background: #fff; cursor: pointer; font-weight: 600; }\n  .quiz-opt:has(:checked) { border-color: #0a2463; background: #eef3fb; color: #0a2463; }\n  .quiz-opt:focus-within { outline: 2.5px solid #0a2463; outline-offset: 2px; }\n  input:focus-visible { outline: 2.5px solid #0a2463; outline-offset: 2px; }\n</style>\n<label class="quiz-opt"><input type="radio" name="q1" checked> Option A: Semantic &lt;button&gt;</label>\n<label class="quiz-opt"><input type="radio" name="q1"> Option B: Clickable &lt;div&gt;</label>`,
          expectedOutput: `Checked option highlights in Navy #0a2463 + #eef3fb with zero JavaScript`,
          hint: "Add `.quiz-opt:has(:checked) { border-color: #0a2463; background: #eef3fb; }` and a `:focus-visible` outline rule.",
          checks: [
            { desc: "Use :has(:checked) parent selector", regexSource: ":has\\(\\s*:checked\\s*\\)", regexFlags: "" },
            { desc: "Style :focus-visible outline", regexSource: ":focus-visible", regexFlags: "" },
          ],
        },
        microExercises: [
          {
            id: "hc-adv-1",
            type: "mcq",
            question: "Why prefer `outline` over `box-shadow` for custom keyboard focus indicators?",
            options: ["outline animates faster", "Windows Forced Colors Mode strips box-shadow but preserves outline", "box-shadow breaks Grid", "outline has zero contrast rules"],
            correctIdx: 1,
            hint: "Think about High Contrast Mode accessibility.",
            explanation: "Forced-colors mode removes `box-shadow` and backgrounds, leaving `outline` as the reliable focus indicator.",
          },
          {
            id: "hc-adv-2",
            type: "mcq",
            question: "What CSS property turns an element into a container query reference?",
            options: ["display: container", "container-type: inline-size", "contain: strict", "grid-auto-flow: dense"],
            correctIdx: 1,
            hint: "Measures the inline axis without collapsing block height.",
            explanation: "`container-type: inline-size` enables `@container (min-width: ...)` queries on descendants.",
          },
          {
            id: "hc-adv-3",
            type: "fill",
            question: "Which relational pseudo-class styles a `<label>` when its child `<input>` is `:checked` (`label:___(:checked)`)?",
            answer: "has",
            accept: ["has", ":has"],
            hint: "3-letter pseudo-class.",
            explanation: "`:has(:checked)` eliminates JS class toggling for custom radio/checkbox cards.",
          },
          {
            id: "hc-adv-4",
            type: "mcq",
            question: "Why should selected tabs use a border/underline in addition to color change?",
            options: ["To satisfy WCAG 1.4.1 (Use of Color) and remain visible in forced-colors mode", "Because CSS variables don't work on tabs", "To increase page height", "For SEO"],
            correctIdx: 0,
            hint: "Color alone fails for color-blind and high-contrast users.",
            explanation: "Pairing color with a structural border indicator ensures accessibility across all vision modes.",
          },
        ],
      },
    },
  },

  "excel-powerbi": {
    slug: "excel-powerbi",
    title: "Excel & Power BI",
    icon: "📊",
    category: "Analytics & QA",
    tagline: "XLOOKUP, PivotTables, Power Query, Star Schema & DAX CALCULATE mastery",
    estimatedMins: 40,
    levels: {
      beginner: {
        key: "beginner",
        title: "Formulas, `XLOOKUP`, `SUMIFS` & PivotTables",
        goal: "Replace fragile `VLOOKUP` formulas with `XLOOKUP`, multi-criteria `SUMIFS`, and clean Excel Tables.",
        conceptBites: [
          {
            heading: "Why `XLOOKUP` Replaced `VLOOKUP`",
            summary: "`VLOOKUP` breaks whenever a column is inserted and cannot look left without `INDEX/MATCH`.",
            bullets: [
              "`=XLOOKUP(lookup_val, lookup_array, return_array, \"Not Found\")` defaults to exact match and handles missing keys natively.",
              "Always convert raw ranges into Excel Tables (`Ctrl + T`) so PivotTables auto-expand when new rows arrive.",
            ],
          },
          {
            heading: "Multi-Criteria Aggregation with `SUMIFS` & `COUNTIFS`",
            summary: "`SUMIFS(sum_range, criteria_range1, criteria1, ...)` filters across multiple columns without helper columns.",
            bullets: [
              "Lock fixed lookup ranges with `$A$2:$A$500` (or structured Table references like `Sales[Amount]`) before dragging formulas down.",
            ],
          },
        ],
        comparisonTable: {
          caption: "Excel lookup & aggregation formula comparison",
          headers: ["Function", "Exact Match Default?", "Looks Left?", "Missing Key Fallback"],
          rows: [
            ["VLOOKUP", "No (requires FALSE)", "No", "Requires IFERROR wrapper"],
            ["INDEX + MATCH", "No (requires 0)", "Yes", "Requires IFERROR wrapper"],
            ["XLOOKUP", "Yes (built-in)", "Yes", "Built-in 4th argument"],
          ],
        },
        proTips: [
          { trap: "Forgetting `$` on lookup table ranges shifts the table down row by row when auto-filling.", fix: "Use structured Table columns (`Emp[Salary]`) or `$` absolute references." },
          { trap: "Leaving `VLOOKUP` 4th argument blank performs an approximate match on unsorted text!", fix: "Always use `XLOOKUP` or pass `FALSE` / `0`." },
        ],
        codeLab: {
          mode: "validator",
          title: "Upgrade Fragile `VLOOKUP` to Safe `XLOOKUP` & `SUMIFS`",
          prompt: "Rewrite the Excel formulas below: use `XLOOKUP` with `\"Unassigned\"` fallback to fetch department name by `A2`, and use `SUMIFS` to sum `Sales[Revenue]` where `Sales[City]` is `\"Surat\"` and `Sales[Status]` is `\"Paid\"`.",
          starterCode: `-- Formula 1 (replace fragile VLOOKUP)\n=VLOOKUP(A2, D2:E50, 2)\n\n-- Formula 2 (add Paid status criterion)\n=SUMIF(Sales[City], "Surat", Sales[Revenue])`,
          solutionCode: `-- Formula 1\n=XLOOKUP(A2, $D$2:$D$50, $E$2:$E$50, "Unassigned")\n\n-- Formula 2\n=SUMIFS(Sales[Revenue], Sales[City], "Surat", Sales[Status], "Paid")`,
          expectedOutput: `Exact-match XLOOKUP with "Unassigned" fallback + dual-criteria SUMIFS for Surat Paid revenue`,
          hint: "Use `=XLOOKUP(A2, ..., ..., \"Unassigned\")` and `=SUMIFS(Sales[Revenue], Sales[City], \"Surat\", Sales[Status], \"Paid\")`.",
          checks: [
            { desc: "Use XLOOKUP with fallback argument", regexSource: "=XLOOKUP\\([^)]*\"Unassigned\"", regexFlags: "i" },
            { desc: "Use SUMIFS with City and Status criteria", regexSource: "=SUMIFS\\([\\s\\S]*Sales\\[Revenue\\][\\s\\S]*\"Surat\"[\\s\\S]*\"Paid\"", regexFlags: "i" },
          ],
        },
        microExercises: [
          {
            id: "ex-beg-1",
            type: "mcq",
            question: "What happens if you omit the 4th argument in `=VLOOKUP(id, A2:C100, 3)`?",
            options: ["Exact match", "Approximate match (TRUE), returning wrong rows if unsorted", "Throws #NAME?", "Returns blank"],
            correctIdx: 1,
            hint: "VLOOKUP defaults to approximate match!",
            explanation: "VLOOKUP defaults to `TRUE`; `XLOOKUP` defaults safely to exact match (`0`).",
          },
          {
            id: "ex-beg-2",
            type: "mcq",
            question: "Which argument comes FIRST in `SUMIFS(...)` (unlike `SUMIF`)?",
            options: ["criteria1", "criteria_range1", "sum_range", "match_mode"],
            correctIdx: 2,
            hint: "SUMIFS puts the column you want to sum at the very beginning.",
            explanation: "`SUMIFS(sum_range, criteria_range1, criteria1, ...)` places `sum_range` first so unlimited criteria pairs can follow.",
          },
          {
            id: "ex-beg-3",
            type: "fill",
            question: "Which Excel shortcut converts a data range into a dynamic structured Table (`Ctrl + ___`)?",
            answer: "T",
            accept: ["t", "T", "Ctrl+T"],
            hint: "First letter of Table.",
            explanation: "`Ctrl + T` creates an Excel Table whose ranges auto-expand for PivotTables and formulas.",
          },
          {
            id: "ex-beg-4",
            type: "mcq",
            question: "Which `XLOOKUP` feature replaces wrapping `VLOOKUP` inside `IFERROR(...)`?",
            options: ["5th match_mode arg", "4th `[if_not_found]` arg", "6th search_mode arg", "Array spilling"],
            correctIdx: 1,
            hint: "`=XLOOKUP(key, colA, colB, \"Missing\")`.",
            explanation: "The built-in 4th parameter catches `#N/A` cleanly without hiding unrelated formula errors like `#REF!`.",
          },
        ],
      },
      intermediate: {
        key: "intermediate",
        title: "Power Query ETL & Star Schema Modeling",
        goal: "Clean messy CSVs reproducibly in Power Query and model Power BI reports using a 1-to-Many Star Schema.",
        conceptBites: [
          {
            heading: "Power Query (M) Repeatable Transformations",
            summary: "Never clean monthly exports manually in Excel cells — record repeatable steps in Power Query.",
            bullets: [
              "Always Unpivot wide month columns (`Jan`, `Feb`, `Mar`) into tidy `(Month, Revenue)` rows before building visuals.",
              "Set explicit Data Types (`Date`, `Decimal Number`) as the final step after trimming/cleaning text.",
            ],
          },
          {
            heading: "Star Schema: Fact vs Dimension Tables",
            summary: "A Star Schema separates tall transactional Fact tables (`FactSales`) from descriptive Dimension tables (`DimDate`, `DimProduct`).",
            bullets: [
              "Connect Dimensions to Facts with single-direction `1 -> *` relationships (`Dim` filters `Fact`).",
              "Avoid bidirectional cross-filtering unless strictly required, as it causes ambiguous filter paths and slower DAX.",
            ],
          },
        ],
        comparisonTable: {
          caption: "Star Schema components in Power BI",
          headers: ["Table Role", "Example", "Cardinality Side", "Contains"],
          rows: [
            ["Fact Table", "FactOrders", "Many (`*`)", "Numeric measures, timestamps, foreign keys"],
            ["Dimension Table", "DimCustomer, DimDate", "One (`1`)", "Unique keys, slicing attributes (City, Category)"],
            ["Calendar Table", "DimDate", "One (`1`)", "Continuous dates marked as Date Table for Time Intelligence"],
          ],
        },
        proTips: [
          { trap: "Keeping a single flat 60-column table in Power BI slows visuals and breaks Time Intelligence.", fix: "Split repeating attributes into Dimension tables linked `1:*` to the Fact table." },
          { trap: "Using `Auto Date/Time` on every date column bloats PBIX file size.", fix: "Disable Auto Date/Time and create one dedicated `DimDate` table." },
        ],
        codeLab: {
          mode: "validator",
          title: "Power Query M Cleaning & Star Schema Design Check",
          prompt: "Complete the Power Query M snippet to trim whitespace (`Text.Trim`), unpivot the monthly columns (`Table.UnpivotOtherColumns`), and change types cleanly.",
          starterCode: `let\n  Source = Csv.Document(File.Contents("sales.csv"), [Delimiter=",", Encoding=65001]),\n  Promoted = Table.PromoteHeaders(Source, [PromoteAllScalars=true]),\n  // TODO: Unpivot columns other than {"Region", "Product"}\n  Trimmed = Table.TransformColumns(Promoted, {{"Region", Text.Trim, type text}}),\n  Typed = Table.TransformColumnTypes(Trimmed, {{"Region", type text}})\nin\n  Typed`,
          solutionCode: `let\n  Source = Csv.Document(File.Contents("sales.csv"), [Delimiter=",", Encoding=65001]),\n  Promoted = Table.PromoteHeaders(Source, [PromoteAllScalars=true]),\n  Trimmed = Table.TransformColumns(Promoted, {{"Region", Text.Trim, type text}}),\n  Unpivoted = Table.UnpivotOtherColumns(Trimmed, {"Region", "Product"}, "Month", "Revenue"),\n  Typed = Table.TransformColumnTypes(Unpivoted, {{"Revenue", Currency.Type}})\nin\n  Typed`,
          expectedOutput: `Wide monthly columns unpivoted into tidy Month + Revenue rows ready for Star Schema`,
          hint: "Call `Table.UnpivotOtherColumns(Trimmed, {\"Region\", \"Product\"}, \"Month\", \"Revenue\")` before setting `Revenue` type.",
          checks: [
            { desc: "Use Table.UnpivotOtherColumns to normalize month columns", regexSource: "Table\\.UnpivotOtherColumns\\(", regexFlags: "" },
            { desc: "Trim Region whitespace with Text.Trim", regexSource: "Text\\.Trim", regexFlags: "" },
          ],
        },
        microExercises: [
          {
            id: "ex-int-1",
            type: "mcq",
            question: "When an Excel report has separate columns `Jan_26`, `Feb_26`, `Mar_26`, what Power Query step makes it Time-Intelligence ready?",
            options: ["Merge Columns", "Unpivot Other Columns", "Group By", "Transpose"],
            correctIdx: 1,
            hint: "Turns wide month headers into an Attribute (`Month`) and Value (`Amount`) column.",
            explanation: "Unpivoting produces normalized rows that filter cleanly by `DimDate`.",
          },
          {
            id: "ex-int-2",
            type: "mcq",
            question: "What is the recommended relationship cardinality & cross-filter direction in a Power BI Star Schema?",
            options: ["Many-to-Many Bidirectional", "One-to-Many (`1 -> *`) Single Direction from Dimension to Fact", "One-to-One Bidirectional", "Fact filters Dimension"],
            correctIdx: 1,
            hint: "Dimensions slice Facts.",
            explanation: "Single-direction `1:*` keeps filter propagation unambiguous and fast.",
          },
          {
            id: "ex-int-3",
            type: "fill",
            question: "What type of table stores transactional metrics like `OrderQty` and `SalesAmount` in a Star Schema (`____ Table`)?",
            answer: "Fact",
            accept: ["fact", "Fact", "Fact Table"],
            hint: "4 letters, paired with Dimension tables.",
            explanation: "Fact tables hold quantitative events/measurements and foreign keys to Dimensions.",
          },
          {
            id: "ex-int-4",
            type: "mcq",
            question: "Why should you disable Power BI's built-in 'Auto Date/Time' and build a dedicated `DimDate` table?",
            options: ["Auto Date/Time removes months", "Hidden date tables bloat model size and prevent shared slicing across multiple Fact tables", "DAX forbids Auto Date/Time", "It disables charts"],
            correctIdx: 1,
            hint: "One shared Calendar Dimension slices Orders, Returns, and Targets together.",
            explanation: "A single marked `DimDate` table keeps memory low and powers cross-fact Time Intelligence.",
          },
        ],
      },
      advanced: {
        key: "advanced",
        title: "DAX Filter Context, `CALCULATE` & Time Intelligence",
        goal: "Write accurate DAX Measures using `CALCULATE`, `ALL`/`REMOVEFILTERS`, and `SAMEPERIODLASTYEAR`.",
        conceptBites: [
          {
            heading: "Row Context vs Filter Context & `CALCULATE`",
            summary: "Calculated columns run in Row Context; Measures run in Filter Context from slicers, rows, and visuals.",
            bullets: [
              "`CALCULATE(<expression>, <filter1>, ...)` is the ONLY DAX function that modifies Filter Context.",
              "Use `DIVIDE(num, den, 0)` instead of `/` so zero denominators return 0 instead of `Infinity` or errors.",
            ],
          },
          {
            heading: "Share-of-Total & YoY Measures",
            summary: "Combine `CALCULATE` with `REMOVEFILTERS()` and `SAMEPERIODLASTYEAR()`.",
            bullets: [
              "`% of Total = DIVIDE([Total Sales], CALCULATE([Total Sales], REMOVEFILTERS(DimProduct[Category])))`.",
              "Wrap `TOTALYTD` / `SAMEPERIODLASTYEAR` against `DimDate[Date]` (continuous calendar).",
            ],
          },
        ],
        comparisonTable: {
          caption: "Calculated Column vs Measure in Power BI DAX",
          headers: ["Aspect", "Calculated Column", "Measure"],
          rows: [
            ["Evaluated When", "Data refresh (stored in RAM)", "Query time (dynamic per visual/slicer)"],
            ["Context", "Row Context", "Filter Context"],
            ["Best Used For", "Row categories / slicer buckets", "KPIs, ratios, YoY %, share of total"],
          ],
        },
        proTips: [
          { trap: "Writing `SUM(Sales[Price]) / SUM(Sales[Qty])` inside a Calculated Column computes across the whole table!", fix: "Put aggregations in Measures and use `DIVIDE()`." },
          { trap: "Using `FILTER(Sales, Sales[City] = \"Pune\")` inside `CALCULATE` scans the full table row-by-row.", fix: "Use simple column predicate `CALCULATE([Sales], DimCity[City] = \"Pune\")`." },
        ],
        codeLab: {
          mode: "validator",
          title: "Write Safe `DIVIDE` & `CALCULATE` Share-of-Total + YoY Measures",
          prompt: "Fix the two DAX measures: replace unsafe `/` with `DIVIDE(..., ..., 0)` and use `REMOVEFILTERS(DimProduct)` inside `CALCULATE` so `% of Total` computes against all products.",
          starterCode: `-- Measure 1: % of All Products\nPct Of Total =\n[Total Revenue] / [Total Revenue]\n\n-- Measure 2: Prior Year Revenue\nPY Revenue =\nCALCULATE([Total Revenue], SAMEPERIODLASTYEAR(DimDate[Date]))`,
          solutionCode: `-- Measure 1: % of All Products\nPct Of Total =\nDIVIDE(\n  [Total Revenue],\n  CALCULATE([Total Revenue], REMOVEFILTERS(DimProduct)),\n  0\n)\n\n-- Measure 2: Prior Year Revenue\nPY Revenue =\nCALCULATE([Total Revenue], SAMEPERIODLASTYEAR(DimDate[Date]))`,
          expectedOutput: `Pct Of Total divides current revenue by grand-total revenue safely with 0 fallback`,
          hint: "Wrap numerator and `CALCULATE([Total Revenue], REMOVEFILTERS(DimProduct))` inside `DIVIDE(..., ..., 0)`.",
          checks: [
            { desc: "Use DIVIDE() with 0 alternate result", regexSource: "DIVIDE\\(", regexFlags: "i" },
            { desc: "Clear DimProduct filter using REMOVEFILTERS or ALL inside CALCULATE", regexSource: "CALCULATE\\([^)]*(REMOVEFILTERS|ALL)\\(\\s*DimProduct", regexFlags: "i" },
          ],
        },
        microExercises: [
          {
            id: "ex-adv-1",
            type: "mcq",
            question: "Which DAX function is able to modify or override the active Filter Context?",
            options: ["SUMX", "RELATED", "CALCULATE", "VALUES"],
            correctIdx: 2,
            hint: "The core engine of DAX measures.",
            explanation: "`CALCULATE` evaluates an expression under modified filters and performs context transition.",
          },
          {
            id: "ex-adv-2",
            type: "mcq",
            question: "Why should ratios like Margin % be written as Measures using `DIVIDE([Profit], [Sales], 0)` rather than a Calculated Column?",
            options: ["Columns don't support division", "Ratio of sums differs from sum of ratios when aggregated across slicers, and DIVIDE handles zero denominators", "Measures compress better on disk only", "Columns cannot reference other columns"],
            correctIdx: 1,
            hint: "Think about `SUM(Profit)/SUM(Sales)` at category level.",
            explanation: "Measures dynamically aggregate numerator and denominator in the active Filter Context.",
          },
          {
            id: "ex-adv-3",
            type: "fill",
            question: "Which modern DAX function clears filters from a table or column (semantic alias of `ALL` inside `CALCULATE`)?",
            answer: "REMOVEFILTERS",
            accept: ["REMOVEFILTERS", "removefilters", "ALL", "all"],
            hint: "Literally `REMOVE` + `FILTERS`.",
            explanation: "`REMOVEFILTERS(Table)` explicitly communicates filter removal inside `CALCULATE`.",
          },
          {
            id: "ex-adv-4",
            type: "mcq",
            question: "Why is `CALCULATE([Sales], DimCity[City] = \"Pune\")` faster than `CALCULATE([Sales], FILTER(DimCity, DimCity[City] = \"Pune\"))`?",
            options: ["Simple boolean predicates map directly to VertiPaq column filters without row-by-row iteration", "FILTER() is deprecated", "It skips relationships", "It caches in Excel"],
            correctIdx: 0,
            hint: "Avoid iterating a table with `FILTER()` when a column predicate suffices.",
            explanation: "Filtering a single column directly lets the storage engine evaluate the predicate in compressed columnar form.",
          },
        ],
      },
    },
  },

  "qa-testing": {
    slug: "qa-testing",
    title: "QA & Automation Testing",
    icon: "🧪",
    category: "Analytics & QA",
    tagline: "Test design, bug reporting, REST API validation, Playwright & CI reliability",
    estimatedMins: 40,
    levels: {
      beginner: {
        key: "beginner",
        title: "Test Design Techniques & Bug Triage",
        goal: "Design high-coverage test cases using Boundary Value Analysis, Equivalence Partitioning, and Severity vs Priority.",
        conceptBites: [
          {
            heading: "Equivalence Partitioning (EP) & Boundary Value Analysis (BVA)",
            summary: "Testing every single integer is impossible; BVA targets the edges where off-by-one bugs hide.",
            bullets: [
              "For a valid age field `[18, 60]`, test exact boundaries `17, 18, 19` and `59, 60, 61` plus one mid-range value like `30`.",
              "Always pair Positive cases (happy path) with Negative cases (empty, invalid type, boundary overflow).",
            ],
          },
          {
            heading: "Severity vs Priority in Bug Reports",
            summary: "Severity measures technical/user impact; Priority measures business urgency to fix.",
            bullets: [
              "Checkout crash -> High Severity, High Priority.",
              "Company logo typo on footer -> Low Severity, High Priority (brand risk).",
              "Crash on IE11 legacy page with 0.01% traffic -> High Severity, Low Priority.",
            ],
          },
        ],
        comparisonTable: {
          caption: "Black-box test design techniques",
          headers: ["Technique", "What It Targets", "Example Input Set"],
          rows: [
            ["Equivalence Partitioning", "One representative per valid/invalid class", "Discount 1..50%: test `-5`, `25`, `75`"],
            ["Boundary Value Analysis", "Exact min/max edges (±1)", "Password 8..20 chars: `7, 8, 9, 19, 20, 21`"],
            ["Decision Table", "Combinations of business rules", "Prime Member × Coupon × Cart >= 500"],
            ["State Transition", "Order/ticket lifecycle flows", "Draft -> Paid -> Shipped -> Cancelled"],
          ],
        },
        proTips: [
          { trap: "Writing vague bug steps like 'Login broken'.", fix: "Include Environment, Exact Steps, Expected vs Actual Result, HTTP status/console error, and screenshot." },
          { trap: "Testing only inside valid boundaries (`25`) misses `<` vs `<=` bugs.", fix: "Always test `min - 1`, `min`, `max`, `max + 1`." },
        ],
        codeLab: {
          mode: "validator",
          title: "Complete the BVA Test Matrix & Bug Report Spec",
          prompt: "Given a coupon input accepting integers `10` to `50` inclusive, fill `bvaInputs` with ALL 6 boundary values (`9, 10, 11, 49, 50, 51`) and set `severity` / `priority` for a broken 'Submit Order' button on production checkout.",
          starterCode: `const couponSpec = {\n  validRange: [10, 50],\n  // BUG: missing boundary edges\n  bvaInputs: [10, 50],\n  checkoutCrash: {\n    severity: "Low",\n    priority: "Low"\n  }\n};`,
          solutionCode: `const couponSpec = {\n  validRange: [10, 50],\n  bvaInputs: [9, 10, 11, 49, 50, 51],\n  checkoutCrash: {\n    severity: "High",\n    priority: "High"\n  }\n};`,
          expectedOutput: `All 6 BVA edges (9, 10, 11, 49, 50, 51) covered; checkout crash triaged High/High`,
          hint: "Put `9, 10, 11, 49, 50, 51` in `bvaInputs` and update both `severity` and `priority` to `\"High\"` (or `\"Critical\"`).",
          checks: [
            { desc: "Include lower boundary neighbors 9, 10, 11", regexSource: "9\\s*,\\s*10\\s*,\\s*11", regexFlags: "" },
            { desc: "Include upper boundary neighbors 49, 50, 51", regexSource: "49\\s*,\\s*50\\s*,\\s*51", regexFlags: "" },
            { desc: "Set High/Critical severity and priority", regexSource: "severity\\s*:\\s*\"(High|Critical)\"[\\s\\S]*priority\\s*:\\s*\"(High|P0|P1|Critical)\"", regexFlags: "i" },
          ],
        },
        microExercises: [
          {
            id: "qa-beg-1",
            type: "mcq",
            question: "For an OTP field requiring exactly 6 digits, which boundary lengths should BVA test?",
            options: ["1 and 10", "5, 6, 7", "6 only", "0 and 100"],
            correctIdx: 1,
            hint: "Test `n - 1`, `n`, and `n + 1` around exact length 6.",
            explanation: "5 (just below), 6 (valid exact), and 7 (just above) catch off-by-one length validation bugs.",
          },
          {
            id: "qa-beg-2",
            type: "mcq",
            question: "A spelling mistake in the main homepage headline has NO functional crash. How is it typically triaged?",
            options: ["High Severity, Low Priority", "Low Severity, High Priority", "High Severity, High Priority", "Invalid Bug"],
            correctIdx: 1,
            hint: "Low technical impact, high visibility/brand urgency.",
            explanation: "Cosmetic typos are Low Severity, yet homepage visibility gives them High business Priority.",
          },
          {
            id: "qa-beg-3",
            type: "fill",
            question: "Which testing level checks whether a newly fixed bug broke previously working features (________ testing)?",
            answer: "Regression",
            accept: ["regression", "Regression"],
            hint: "10 letters, starts with `R`.",
            explanation: "Regression testing verifies existing functionality remains intact after code changes.",
          },
          {
            id: "qa-beg-4",
            type: "mcq",
            question: "Who decides the **Severity** vs **Priority** of a defect in standard Agile teams?",
            options: ["QA assesses technical Severity; Product/Triage sets business Priority", "Users set both", "Only DBAs set Severity", "They mean the exact same thing"],
            correctIdx: 0,
            hint: "Technical impact vs release scheduling urgency.",
            explanation: "QA documents technical impact (Severity), while Product/Lead balances business urgency (Priority).",
          },
        ],
      },
      intermediate: {
        key: "intermediate",
        title: "REST API Testing, Status Codes & Assertions",
        goal: "Verify API contracts with accurate HTTP status codes, JSON schema assertions, and idempotency checks.",
        conceptBites: [
          {
            heading: "HTTP Status Codes & Contract Validation",
            summary: "Checking `200 OK` alone misses silent bugs — assert status code, headers, JSON schema types, and DB side effects.",
            bullets: [
              "`201 Created` for `POST` resource creation; `400 Bad Request` for validation errors; `401` unauthenticated vs `403` forbidden.",
              "`PUT` / `DELETE` should be idempotent: repeating the same request produces the same state without duplicates.",
            ],
          },
          {
            heading: "Negative & Auth Boundary Tests",
            summary: "Test missing JWT (`401`), wrong role/IDOR (`403`), malformed JSON (`400`), and duplicate unique key (`409`).",
            bullets: [
              "Always assert response time SLA (e.g. `< 500ms`) in API test suites.",
            ],
          },
        ],
        comparisonTable: {
          caption: "Must-know HTTP status codes for QA API testing",
          headers: ["Code", "Meaning", "Expected Trigger"],
          rows: [
            ["201 Created", "Resource persisted", "Valid POST /api/jobs"],
            ["400 Bad Request", "Invalid payload/fields", "Missing required email or bad JSON"],
            ["401 Unauthorized", "Missing/expired auth token", "Request without valid session/JWT"],
            ["403 Forbidden", "Authenticated but lacks permission", "Student accessing /admin route"],
            ["409 Conflict", "Duplicate/state conflict", "Registering already existing email"],
          ],
        },
        proTips: [
          { trap: "Confusing `401` and `403`.", fix: "`401` = 'Who are you?' (unauthenticated); `403` = 'I know who you are, but you cannot do this' (unauthorized role)." },
          { trap: "Hardcoding IDs in Postman/Playwright API tests breaks parallel runs.", fix: "Create fresh test data in setup and extract `res.json().id` dynamically." },
        ],
        codeLab: {
          mode: "validator",
          title: "Fix API Contract Assertions (401 vs 403 & Schema Checks)",
          prompt: "Update the API test assertions so an unauthenticated request expects `401`, a student hitting `/admin/users` expects `403`, and a valid `POST /api/apply` checks `201` + `data.applicationId`.",
          starterCode: `async function testJobApplyApi(api) {\n  const unauth = await api.post("/api/apply", { jobId: 10 }, { auth: null });\n  assertEqual(unauth.status, 200); // BUG: should be 401\n\n  const wrongRole = await api.get("/admin/users", { role: "student" });\n  assertEqual(wrongRole.status, 404); // BUG: should be 403\n\n  const created = await api.post("/api/apply", { jobId: 10 }, { role: "student" });\n  assertEqual(created.status, 201);\n}`,
          solutionCode: `async function testJobApplyApi(api) {\n  const unauth = await api.post("/api/apply", { jobId: 10 }, { auth: null });\n  assertEqual(unauth.status, 401);\n\n  const wrongRole = await api.get("/admin/users", { role: "student" });\n  assertEqual(wrongRole.status, 403);\n\n  const created = await api.post("/api/apply", { jobId: 10 }, { role: "student" });\n  assertEqual(created.status, 201);\n  assertTruthy(created.body.applicationId);\n}`,
          expectedOutput: `All 3 API security & creation assertions pass (401, 403, 201 + applicationId)`,
          hint: "Change `200` -> `401`, `404` -> `403`, and assert `created.body.applicationId` (or `applicationId`).",
          checks: [
            { desc: "Assert 401 for unauthenticated request", regexSource: "unauth\\.status\\s*,\\s*401", regexFlags: "" },
            { desc: "Assert 403 for forbidden student access to admin route", regexSource: "wrongRole\\.status\\s*,\\s*403", regexFlags: "" },
            { desc: "Assert applicationId exists on 201 created response", regexSource: "applicationId", regexFlags: "" },
          ],
        },
        microExercises: [
          {
            id: "qa-int-1",
            type: "mcq",
            question: "A logged-in `student` tries to `DELETE /api/admin/user/5`. Which HTTP status should the API return?",
            options: ["400 Bad Request", "401 Unauthorized", "403 Forbidden", "500 Server Error"],
            correctIdx: 2,
            hint: "User is already authenticated, just lacks admin privilege.",
            explanation: "`403 Forbidden` indicates valid authentication but insufficient authorization.",
          },
          {
            id: "qa-int-2",
            type: "mcq",
            question: "Which HTTP methods are expected to be idempotent?",
            options: ["POST only", "GET, PUT, DELETE", "POST and PATCH", "CONNECT only"],
            correctIdx: 1,
            hint: "Repeating the call leaves server state identical to calling it once.",
            explanation: "`GET`, `PUT`, and `DELETE` are idempotent by HTTP spec; `POST` creates new resources on repeats.",
          },
          {
            id: "qa-int-3",
            type: "fill",
            question: "Which 3-digit HTTP status code indicates a newly created resource (`POST`)?",
            answer: "201",
            accept: ["201"],
            hint: "`200` + 1.",
            explanation: "`201 Created` signals successful resource creation, often accompanied by a `Location` header or ID.",
          },
          {
            id: "qa-int-4",
            type: "mcq",
            question: "Why test APIs with malformed types (e.g. `salary: \"abc\"`)?",
            options: ["To verify schema validation returns 400/422 instead of crashing with 500", "To benchmark CPU", "To test CSS", "To clear cache"],
            correctIdx: 0,
            hint: "APIs must reject invalid input cleanly without unhandled server exceptions.",
            explanation: "Input validation should return deterministic `400`/`422` errors rather than `500 Internal Server Error`.",
          },
        ],
      },
      advanced: {
        key: "advanced",
        title: "Playwright Auto-Wait, POM & Zero-Flake CI Suites",
        goal: "Eliminate flaky UI tests using semantic role locators, web-first assertions, and Page Object Model (POM).",
        conceptBites: [
          {
            heading: "User-Facing Locators & Web-First Assertions",
            summary: "Brittle CSS paths like `div > div:nth-child(3) > span` break on minor UI refactors; semantic locators test accessibility simultaneously.",
            bullets: [
              "Prefer `page.getByRole('button', { name: 'Submit' })` and `page.getByLabel('Email')`.",
              "Never use `await page.waitForTimeout(3000)`! Use auto-retrying `await expect(locator).toBeVisible()`.",
            ],
          },
          {
            heading: "Page Object Model (POM) & Test Isolation",
            summary: "Encapsulate selectors/actions inside Page classes and keep every test independent with isolated browser contexts.",
            bullets: [
              "Tests must run in ANY order and in parallel (`fullyParallel: true`).",
              "Use `await expect(page).toHaveURL(/dashboard/)` instead of fixed sleeps after login.",
            ],
          },
        ],
        comparisonTable: {
          caption: "Flaky vs resilient UI automation patterns",
          headers: ["Concern", "Flaky Anti-Pattern", "Resilient Playwright Pattern"],
          rows: [
            ["Waiting for UI", "page.waitForTimeout(3000)", "await expect(banner).toBeVisible()"],
            ["Element locator", "div.wrap > ul > li:nth-child(2)", "page.getByRole('tab', { name: 'Code Lab' })"],
            ["Test data", "Shared global user across workers", "Isolated per-test context & unique fixture"],
          ],
        },
        proTips: [
          { trap: "`const text = await el.textContent(); expect(text).toBe('Saved')` does NOT auto-retry!", fix: "Use web-first `await expect(el).toHaveText('Saved')`, which retries until timeout." },
          { trap: "Hardcoded `waitForTimeout(5000)` slows CI and still flakes under slow runners.", fix: "Await network responses or web-first DOM assertions." },
        ],
        codeLab: {
          mode: "validator",
          title: "Eliminate Flake: Semantic Locators & Web-First Assertions",
          prompt: "Refactor the Playwright test to remove `waitForTimeout`, use `page.getByRole('button', { name: 'Run Code' })`, and replace manual `textContent()` with auto-retrying `await expect(output).toContainText('Passed')`.",
          starterCode: `test("runs code lab cleanly", async ({ page }) => {\n  await page.goto("/learn?tech=python&level=beginner");\n  await page.locator("div.box > button:nth-child(1)").click();\n  await page.waitForTimeout(2000);\n  const txt = await page.locator("#out").textContent();\n  expect(txt).toContain("Passed");\n});`,
          solutionCode: `test("runs code lab cleanly", async ({ page }) => {\n  await page.goto("/learn?tech=python&level=beginner");\n  await page.getByRole("button", { name: "Run Code" }).click();\n  await expect(page.locator("#out")).toContainText("Passed");\n});`,
          expectedOutput: `Zero hardcoded sleeps; semantic getByRole locator + auto-retrying web-first expect()`,
          hint: "Delete `waitForTimeout`, use `page.getByRole(\"button\", { name: \"Run Code\" })`, and use `await expect(page.locator(\"#out\")).toContainText(\"Passed\")`.",
          checks: [
            { desc: "Remove hardcoded waitForTimeout sleep", regexSource: "^(?!.*waitForTimeout)", regexFlags: "s" },
            { desc: "Use semantic getByRole locator", regexSource: "getByRole\\(", regexFlags: "" },
            { desc: "Use auto-retrying await expect(...).toContainText", regexSource: "await\\s+expect\\([\\s\\S]+?\\)\\.toContainText\\(", regexFlags: "" },
          ],
        },
        microExercises: [
          {
            id: "qa-adv-1",
            type: "mcq",
            question: "Why is `await expect(status).toHaveText('Saved')` far less flaky than `expect(await status.textContent()).toBe('Saved')`?",
            options: ["It skips network calls", "`toHaveText` automatically retries until the DOM matches or timeout expires", "textContent returns HTML", "It disables CSS transitions"],
            correctIdx: 1,
            hint: "Web-first assertions poll safely instead of reading a one-shot snapshot.",
            explanation: "One-shot `textContent()` fails immediately if an async update finishes 50ms later; `toHaveText()` auto-waits.",
          },
          {
            id: "qa-adv-2",
            type: "mcq",
            question: "Which Playwright locator best mirrors how both users and screen readers find a Submit button?",
            options: ["page.locator('.btn-1 > span')", "page.getByRole('button', { name: 'Submit' })", "page.locator('xpath=//div[4]/button')", "page.locator('#app > button')"],
            correctIdx: 1,
            hint: "Role + accessible name.",
            explanation: "`getByRole` resists CSS refactors and automatically catches missing accessible button names.",
          },
          {
            id: "qa-adv-3",
            type: "fill",
            question: "Which design pattern encapsulates page locators and user actions into reusable classes (`____ Object Model`)?",
            answer: "Page",
            accept: ["page", "Page"],
            hint: "4 letters: POM.",
            explanation: "The Page Object Model (POM) centralizes selectors so UI changes require updating one class instead of 50 tests.",
          },
          {
            id: "qa-adv-4",
            type: "mcq",
            question: "What causes tests to pass locally sequentially yet fail randomly in parallel CI?",
            options: ["Shared mutable database records / logged-in state across workers", "Fast CPUs", "Using `const`", "Using `getByRole`"],
            correctIdx: 0,
            hint: "Parallel workers collide when mutating the same test user.",
            explanation: "Each parallel worker/test needs isolated fixtures or unique test entities.",
          },
        ],
      },
    },
  },
};



// ── Shared Escaping & Progress Normalization Helpers ──────────────────────────
function fallbackEscHtml(s) {
  return String(s ?? "")
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;");
}

function safeJsonScript(value) {
  return JSON.stringify(value)
    .replace(/</g, "\\u003c")
    .replace(/>/g, "\\u003e")
    .replace(/&/g, "\\u0026");
}

function resolveHelpers(helpers = {}) {
  const esc = typeof helpers.escHtml === "function" ? helpers.escHtml : fallbackEscHtml;
  const baseCss = typeof helpers.STUDENT_PORTAL_CSS === "string" ? helpers.STUDENT_PORTAL_CSS : FALLBACK_PORTAL_CSS;
  const renderTopbar = typeof helpers.renderStudentTopbar === "function"
    ? helpers.renderStudentTopbar
    : (student, opts = {}) => `<header class="topbar"><a class="brand" href="${esc(opts.brandHref || "/")}"><span class="brand-mark" aria-hidden="true">💼</span><span>${esc(opts.brandLabel || "IT Jobs India")}</span> · <span>${esc(opts.brandSub || "Tech Learning Hub")}</span></a><nav class="nav-actions" aria-label="Student Workspace"><a class="nav-pill" href="/learn" aria-current="page">📚 Tech Learn</a><span class="wallet-pill">⚡ <strong id="top-xp-val">${Number(opts.stats?.totalXp || 0)}</strong> XP</span></nav></header>`;
  const renderShell = typeof helpers.renderWorkspaceShell === "function"
    ? helpers.renderWorkspaceShell
    : (student, opts = {}) => `<main class="wrap app-shell"><aside class="ws-sidebar" aria-label="Workspace Sidebar"><div class="ws-profile-card"><strong>${esc(student?.full_name || "Student")}</strong><span>⚡ <strong id="side-xp-val">${Number(opts.stats?.totalXp || 0)}</strong> XP</span></div></aside><div class="ws-main">${opts.bodyHtml || ""}</div></main>`;
  const accountScript = typeof helpers.ACCOUNT_MENU_SCRIPT === "string" ? helpers.ACCOUNT_MENU_SCRIPT : "";
  return { esc, baseCss, renderTopbar, renderShell, accountScript };
}

function readProgressEntry(progressMap, techSlug, levelKey) {
  if (!progressMap) return { qualifiedPct: 0, xpEarned: 0, microDone: 0, labPassed: false, attempts: 0 };
  const techObj = progressMap instanceof Map ? progressMap.get(techSlug) : progressMap[techSlug];
  const raw = techObj && typeof techObj === "object" ? techObj[levelKey] : null;
  if (!raw || typeof raw !== "object") {
    return { qualifiedPct: 0, xpEarned: 0, microDone: 0, labPassed: false, attempts: 0 };
  }
  return {
    qualifiedPct: Math.max(0, Math.min(100, Math.round(Number(raw.qualifiedPct ?? raw.bestPct ?? raw.pct ?? 0)))),
    xpEarned: Math.max(0, Math.round(Number(raw.xpEarned ?? raw.xp ?? 0))),
    microDone: Math.max(0, Math.round(Number(raw.microDone ?? 0))),
    labPassed: Boolean(raw.labPassed),
    attempts: Math.max(0, Math.round(Number(raw.attempts ?? 0))),
  };
}

function summarizeTechTrack(track, progressMap) {
  let pctSum = 0;
  let xpSum = 0;
  let qualifiedLevels = 0;
  const levels = {};
  for (const lvl of LEVEL_ORDER) {
    const p = readProgressEntry(progressMap, track.slug, lvl);
    levels[lvl] = p;
    pctSum += p.qualifiedPct;
    xpSum += p.xpEarned;
    if (p.qualifiedPct >= 70) qualifiedLevels++;
  }
  return {
    overallPct: Math.round(pctSum / LEVEL_ORDER.length),
    totalXp: xpSum,
    qualifiedLevels,
    levels,
  };
}

const FALLBACK_PORTAL_CSS = `
:root{
  color-scheme:light;
  --bg:#f6f8fc;--surface:#ffffff;--surface-alt:#f1f5f9;--border:#cbd5e1;--border-strong:#94a3b8;
  --text:#0a1931;--muted:#475569;--brand:#0a2463;--brand-hover:#14368a;
  --brand-soft:#eef3fb;--brand-text:#ffffff;--accent:#0f2952;--emerald:#059669;--emerald-soft:#ecfdf5;
  --ok-bg:#ecfdf5;--ok-fg:#065f46;--warn-bg:#fef3c7;--warn-fg:#92400e;--err-bg:#fee2e2;--err-fg:#991b1b;
  --hairline:rgba(10,36,99,.11);--shadow-card:0 1px 3px rgba(10,36,99,.05),0 8px 24px rgba(10,36,99,.06);
  --shadow-lift:0 4px 12px rgba(10,36,99,.09),0 18px 36px rgba(10,36,99,.12);
}
*{box-sizing:border-box;margin:0;padding:0}
html,body{min-block-size:100dvh;background:var(--bg);color:var(--text);font-family:'Segoe UI',system-ui,-apple-system,sans-serif;line-height:1.5;accent-color:var(--brand)}
`;

export const TECH_LEARN_CSS = `
.tl-hero{background:linear-gradient(135deg,#ffffff 0%,var(--brand-soft) 100%);border:1px solid rgba(10,36,99,.16);border-radius:20px;padding:clamp(1rem,2.8vw,1.85rem);box-shadow:var(--shadow-card);display:grid;gap:14px}
.tl-hero h1{font-size:clamp(1.35rem,1rem + 1.5vw,2.05rem);font-weight:800;line-height:1.2;letter-spacing:-.02em;text-wrap:balance;color:var(--text)}
.tl-hero p{font-size:.95rem;color:var(--muted);max-inline-size:66ch;text-wrap:pretty}
.tl-track-grid{display:grid;grid-template-columns:repeat(auto-fill,minmax(min(290px,100%),1fr));gap:16px}
.tl-track-card{background:var(--surface);border:1px solid var(--border);border-radius:18px;padding:18px;box-shadow:var(--shadow-card);display:grid;gap:12px;align-content:space-between;transition:border-color .15s,box-shadow .15s,transform .15s;min-inline-size:0}
.tl-track-card:hover{border-color:var(--brand);box-shadow:var(--shadow-lift);transform:translateY(-2px)}
.tl-track-head{display:flex;align-items:flex-start;justify-content:space-between;gap:10px}
.tl-track-id{display:flex;align-items:center;gap:11px;min-inline-size:0}
.tl-track-icon{inline-size:46px;block-size:46px;border-radius:13px;background:var(--brand-soft);border:1px solid rgba(10,36,99,.16);display:grid;place-items:center;font-size:1.4rem;flex-shrink:0}
.tl-track-head h2{font-size:1.08rem;font-weight:800;line-height:1.25;margin:0}
.tl-track-cat{font-size:.75rem;font-weight:700;color:var(--muted)}
.tl-lvl-pills{display:flex;flex-wrap:wrap;gap:6px}
.tl-lvl-chip{display:inline-flex;align-items:center;gap:5px;min-block-size:32px;padding:4px 10px;border-radius:999px;font-size:.75rem;font-weight:700;text-decoration:none;border:1px solid var(--border);background:var(--surface-alt);color:var(--text);transition:border-color .15s,background .15s}
.tl-lvl-chip:hover{border-color:var(--brand);background:var(--brand-soft)}
.tl-lvl-chip.is-done{background:var(--ok-bg);color:var(--ok-fg);border-color:rgba(5,150,105,.35)}
.tl-lvl-chip.is-active{background:var(--brand-soft);color:var(--brand);border-color:rgba(10,36,99,.3)}
.tl-workspace-layout{display:grid;grid-template-columns:minmax(0,1fr);gap:16px;align-items:start}
@media(min-width:1040px){.tl-workspace-layout{grid-template-columns:232px minmax(0,1fr);gap:18px}}
.tl-level-rail{background:var(--surface);border:1px solid var(--border);border-radius:18px;padding:12px;box-shadow:var(--shadow-card);display:grid;gap:8px}
.tl-level-rail h2{font-size:.78rem;font-weight:800;text-transform:uppercase;letter-spacing:.06em;color:var(--muted);padding:4px 6px}
.tl-level-link{display:grid;gap:3px;min-block-size:44px;padding:10px 12px;border-radius:12px;border:1px solid var(--border);background:var(--surface-alt);color:var(--text);text-decoration:none;transition:border-color .15s,background .15s}
.tl-level-link:hover{border-color:var(--brand);background:var(--brand-soft)}
.tl-level-link[aria-current="page"]{background:var(--brand);border-color:var(--brand);color:#ffffff}
.tl-level-link[aria-current="page"] .tl-lvl-sub{color:rgba(255,255,255,.85)}
.tl-lvl-sub{font-size:.76rem;color:var(--muted);font-weight:600}
.tl-mastery-banner{background:linear-gradient(135deg,#ffffff 0%,var(--brand-soft) 100%);border:1.5px solid rgba(10,36,99,.22);border-radius:18px;padding:15px 18px;box-shadow:var(--shadow-card);display:flex;flex-wrap:wrap;align-items:center;justify-content:space-between;gap:12px}
.tl-mastery-meta{display:grid;gap:6px;min-inline-size:220px;flex:1}
.tl-mastery-meta strong{font-size:.96rem;font-weight:800;color:var(--brand)}
.tl-mastery-meta span{font-size:.82rem;color:var(--muted)}
.tl-mastery-bar{inline-size:100%;block-size:10px;border-radius:999px;accent-color:var(--brand)}
.tl-tablist{position:relative;display:flex;gap:4px;overflow-x:auto;scroll-snap-type:inline proximity;border-bottom:1px solid var(--hairline);background:var(--surface);border-radius:14px 14px 0 0;padding-inline:8px;scrollbar-width:thin}
.tl-tab{position:relative;flex:none;scroll-snap-align:start;display:inline-flex;align-items:center;gap:7px;min-block-size:46px;padding:10px 16px;border:0;background:transparent;color:var(--muted);font:inherit;font-size:.88rem;font-weight:700;cursor:pointer;white-space:nowrap}
.tl-tab:hover{color:var(--text)}
.tl-tab:focus-visible{outline:3px solid var(--brand);outline-offset:-3px;border-radius:8px}
.tl-tab[aria-selected="true"]{color:var(--brand);anchor-name:--tl-active-tab}
.tl-tablist::before{content:"";position:absolute;position-anchor:--tl-active-tab;inset-block-end:0;inset-inline-start:anchor(self-start);inset-inline-end:anchor(self-end);border-block-end:3px solid var(--brand);pointer-events:none}
@media(prefers-reduced-motion:no-preference){.tl-tablist::before{transition:inset .2s}}
@supports not (position-anchor:--tl-active-tab){
  .tl-tablist::before{content:none}
  .tl-tab[aria-selected="true"]::after{content:"";position:absolute;inset:auto 0 0;border-block-end:3px solid var(--brand)}
}
.tl-tab-shell{background:var(--surface);border:1px solid var(--border);border-radius:18px;box-shadow:var(--shadow-card);overflow:clip}
.tl-panel-inner{padding:clamp(1rem,2.6vw,1.5rem);display:grid;gap:16px}
.tl-study-footer{display:flex;flex-wrap:wrap;align-items:center;justify-content:space-between;gap:10px;padding:14px 16px;background:var(--surface);border:1px solid var(--border);border-radius:16px;box-shadow:var(--shadow-card)}
.tl-py-note{font-size:.78rem;color:var(--muted);line-height:1.45}
.tl-prose-card{background:var(--surface-alt);border:1px solid var(--border);border-inline-start:4px solid var(--brand);border-radius:14px;padding:14px 16px;display:grid;gap:8px}
.tl-prose-card h3{font-size:1.02rem;font-weight:800;color:var(--text);text-wrap:balance}
.tl-prose-card p,.tl-prose-card li{font-size:.93rem;line-height:1.65;max-inline-size:66ch;color:var(--text);text-wrap:pretty}
.tl-prose-card ul{padding-inline-start:1.2rem;display:grid;gap:5px}
.tl-table-wrap{overflow-x:auto;max-inline-size:100%;border:1px solid var(--border);border-radius:12px;background:var(--surface)}
.tl-table{inline-size:100%;border-collapse:collapse;font-size:.88rem}
.tl-table caption{text-align:start;padding:10px 13px;font-size:.82rem;font-weight:800;color:var(--brand);background:var(--brand-soft);border-bottom:1px solid var(--border)}
.tl-table th,.tl-table td{padding:9px 12px;border-bottom:1px solid var(--border);text-align:start;vertical-align:top}
.tl-table th{background:var(--surface-alt);font-weight:800;color:var(--accent);text-wrap:balance}
.tl-table tr:last-child td{border-bottom:0}
.tl-tip-grid{display:grid;grid-template-columns:repeat(auto-fit,minmax(min(260px,100%),1fr));gap:10px}
.tl-tip-card{background:var(--surface);border:1px solid var(--border);border-inline-start:4px solid #d97706;border-radius:12px;padding:11px 13px;display:grid;gap:5px;font-size:.86rem}
.tl-sandbox{border:1.5px solid rgba(10,36,99,.22);border-radius:16px;background:var(--surface);overflow:clip;display:grid}
.tl-sandbox-bar{display:flex;flex-wrap:wrap;align-items:center;justify-content:space-between;gap:8px;padding:11px 14px;background:var(--brand-soft);border-bottom:1px solid var(--border)}
.tl-sandbox-grid{display:grid;grid-template-columns:minmax(0,1fr);gap:0}
@media(min-width:860px){.tl-sandbox-grid{grid-template-columns:minmax(0,1.1fr) minmax(0,.9fr)}}
.tl-editor-col{padding:12px;display:grid;gap:10px;border-bottom:1px solid var(--border)}
@media(min-width:860px){.tl-editor-col{border-bottom:0;border-inline-end:1px solid var(--border)}}
.tl-code-surface{color-scheme:only dark;background:#0b1220;color:#e2e8f0;border:1px solid #24334d;border-radius:12px}
textarea.tl-editor{inline-size:100%;min-block-size:210px;padding:12px;font-family:'Cascadia Code','Fira Code',Consolas,monospace;font-size:.86rem;line-height:1.55;resize:vertical;tab-size:2;color-scheme:only dark;background:#0b1220;color:#e2e8f0;border:1px solid #24334d;border-radius:12px}
pre.tl-code{color-scheme:only dark;background:#0b1220;color:#e2e8f0;border:1px solid #24334d;border-radius:12px;padding:12px 44px 12px 14px;font-family:'Cascadia Code','Fira Code',Consolas,monospace;font-size:.84rem;line-height:1.55;overflow-x:auto;margin:0}
.tl-copy-wrap{position:relative}
.tl-copy{position:absolute;inset-block-start:8px;inset-inline-end:8px;display:inline-flex;align-items:center;gap:4px}
.tl-copy-btn{min-inline-size:44px;min-block-size:44px;padding:6px 10px;border-radius:9px;border:1px solid #334155;background:#1e293b;color:#f8fafc;font-size:.76rem;font-weight:700;cursor:pointer}
.tl-copy-btn:hover{border-color:#60a5fa}
.tl-copy-tip{font-size:.74rem;font-weight:700;padding:4px 8px;border-radius:8px;background:#0f172a;color:#f8fafc;opacity:0;pointer-events:none;transition:opacity .15s}
.tl-copy-btn[data-copied] + .tl-copy-tip,.tl-copy-btn[data-failed] + .tl-copy-tip{opacity:1}
.tl-output-col{padding:12px;display:grid;gap:10px;align-content:start;background:var(--surface-alt)}
.tl-output-box{background:#ffffff;border:1px solid var(--border);border-radius:12px;padding:11px 13px;min-block-size:135px;font-family:'Cascadia Code','Fira Code',Consolas,monospace;font-size:.83rem;line-height:1.55;overflow:auto;white-space:pre-wrap;color:var(--text)}
iframe.tl-preview-frame{inline-size:100%;min-block-size:210px;border:1px solid var(--border);border-radius:12px;background:#ffffff}
.tl-ex-list{display:grid;gap:12px}
.tl-ex-card{border:1px solid var(--border);border-radius:14px;padding:14px;background:var(--surface-alt);display:grid;gap:9px}
.tl-ex-card.is-pass{border-color:var(--emerald);background:var(--ok-bg)}
.tl-ex-opt{display:flex;align-items:flex-start;gap:9px;min-block-size:44px;padding:9px 12px;border-radius:10px;border:1px solid var(--border);background:var(--surface);cursor:pointer;font-size:.88rem;font-weight:500}
.tl-ex-opt:has(:checked){border-color:var(--brand);background:var(--brand-soft);font-weight:700;color:var(--brand)}
.tl-ex-opt input{margin-block-start:3px;flex-shrink:0}
dialog.tl-dialog{margin:auto;max-inline-size:min(720px,calc(100vw - 24px));inline-size:100%;max-block-size:90dvh;border:1px solid var(--border);border-radius:20px;padding:0;background:var(--surface);color:var(--text);box-shadow:0 24px 60px rgba(10,36,99,.25)}
dialog.tl-dialog::backdrop{background:rgba(10,25,49,.55);backdrop-filter:blur(2px)}
.tl-dialog-head{display:flex;align-items:center;justify-content:space-between;gap:12px;padding:14px 18px;border-bottom:1px solid var(--hairline);background:var(--brand-soft)}
.tl-dialog-body{padding:16px 18px;display:grid;gap:12px;overflow-y:auto;max-block-size:calc(90dvh - 130px)}
.tl-dialog-foot{display:flex;flex-wrap:wrap;align-items:center;justify-content:space-between;gap:10px;padding:12px 18px;border-top:1px solid var(--hairline);background:var(--surface-alt)}
@media(forced-colors:active){
  .tl-tablist::before{border-block-end-color:Highlight}
  .tl-tab[aria-selected="true"]::after{border-block-end-color:Highlight}
  .tl-level-link[aria-current="page"]{border:2px solid Highlight}
}
@media(prefers-reduced-motion:reduce){
  .tl-track-card,.tl-copy-tip{transition:none}
}
@media print{
  .tl-tablist,.tl-next-step,.tl-study-footer,#tl-btn-run,#tl-btn-pyodide,#tl-btn-check,#tl-btn-reset,#tl-open-quiz-btn{display:none!important}
  [role="tabpanel"][hidden]{display:block!important;content-visibility:visible!important}
  .tl-panel-inner{border-top:1px solid var(--border)}
}
`;

// ── Modular Renderers ─────────────────────────────────────────────────────────
export function renderConceptBlock(levelData, esc = fallbackEscHtml) {
  const bitesHtml = (levelData.conceptBites || []).map((b) => `
    <article class="tl-prose-card">
      <h3>📘 ${esc(b.heading)}</h3>
      <p>${esc(b.summary)}</p>
      ${Array.isArray(b.bullets) && b.bullets.length ? `<ul>${b.bullets.map((pt) => `<li>${esc(pt)}</li>`).join("")}</ul>` : ""}
    </article>`).join("");

  const tbl = levelData.comparisonTable;
  const tableHtml = tbl && Array.isArray(tbl.headers) && Array.isArray(tbl.rows)
    ? `<div class="tl-table-wrap">
        <table class="tl-table">
          <caption>${esc(tbl.caption || "Quick Reference Comparison")}</caption>
          <thead><tr>${tbl.headers.map((h) => `<th scope="col">${esc(h)}</th>`).join("")}</tr></thead>
          <tbody>${tbl.rows.map((r) => `<tr>${r.map((c) => `<td>${esc(c)}</td>`).join("")}</tr>`).join("")}</tbody>
        </table>
      </div>`
    : "";

  const tipsHtml = Array.isArray(levelData.proTips) && levelData.proTips.length
    ? `<section aria-labelledby="tl-tips-heading" style="display:grid;gap:8px">
        <h3 id="tl-tips-heading" style="font-size:1rem;font-weight:800">⚠️ Common Interview Traps &amp; Clean Fixes</h3>
        <div class="tl-tip-grid">
          ${levelData.proTips.map((t) => `<div class="tl-tip-card">
            <strong>❌ Trap: ${esc(t.trap)}</strong>
            <span style="color:var(--muted)"><strong>✅ Fix:</strong> ${esc(t.fix)}</span>
          </div>`).join("")}
        </div>
      </section>`
    : "";

  return `<div style="display:grid;gap:14px">
    ${bitesHtml}
    ${tableHtml}
    ${tipsHtml}
  </div>`;
}

export function renderCodeSandbox(track, levelData, esc = fallbackEscHtml) {
  const lab = levelData.codeLab || {};
  const mode = lab.mode || "validator";
  const editorId = `tl-editor-${track.slug}-${levelData.key}`;
  const modeBadge = mode === "iframe-html"
    ? "Live HTML/CSS Sandboxed Preview"
    : mode === "iframe-js"
      ? "Live Sandboxed JS Runner"
      : mode === "sql-wasm"
        ? "In-Browser SQLite (sql.js WebAssembly)"
        : mode === "pyodide"
          ? "In-Browser Python 3 (Pyodide WebAssembly)"
          : "Interactive Bug-Fix & Output Validator";

  const initialOutputMsg = mode === "pyodide"
    ? 'Click "🐍 Run Real Python ❯" to run real Python 3 in WebAssembly (lazy-loaded on click), or "Run Code ❯" for instant offline checks.'
    : 'Click "Run Code ❯" to execute &amp; validate your solution.';

  const previewHtml = (mode === "iframe-html" || mode === "iframe-js")
    ? `<iframe id="tl-preview-frame" class="tl-preview-frame" sandbox="allow-scripts" title="Interactive ${esc(track.title)} code output preview"></iframe>`
    : `<div id="tl-lab-output" class="tl-output-box" role="region" aria-label="Code execution output" aria-live="polite">${initialOutputMsg}</div>`;

  const actionButtonsHtml = mode === "pyodide"
    ? `<button type="button" id="tl-btn-pyodide" class="btn-primary" style="inline-size:auto;padding:8px 16px">🐍 Run Real Python ❯</button>
        <button type="button" id="tl-btn-run" class="btn-secondary" style="padding:8px 14px">Run Code ❯</button>
        <button type="button" id="tl-btn-check" class="btn-secondary" style="padding:8px 14px">Check Fix ✓</button>
        <button type="button" id="tl-btn-reset" class="btn-secondary" style="padding:8px 14px">Reset</button>`
    : `<button type="button" id="tl-btn-run" class="btn-primary" style="inline-size:auto;padding:8px 16px">Run Code ❯</button>
        <button type="button" id="tl-btn-check" class="btn-secondary" style="padding:8px 14px">Check Fix ✓</button>
        <button type="button" id="tl-btn-reset" class="btn-secondary" style="padding:8px 14px">Reset</button>`;

  const solId = `tl-sol-${track.slug}-${levelData.key}`;

  return `<section class="tl-sandbox" aria-labelledby="tl-lab-heading">
    <div class="tl-sandbox-bar">
      <div>
        <h3 id="tl-lab-heading" style="font-size:1rem;font-weight:800;color:var(--brand)">💻 ${esc(lab.title || "Interactive Code Lab")}</h3>
        <span style="font-size:.78rem;color:var(--muted);font-weight:600">Runtime: ${esc(modeBadge)} · Zero Server Cost</span>
      </div>
      <div style="display:flex;flex-wrap:wrap;gap:8px;align-items:center">
        ${actionButtonsHtml}
      </div>
    </div>
    <div class="tl-sandbox-grid">
      <div class="tl-editor-col">
        <p id="tl-lab-prompt" style="font-size:.88rem;color:var(--text);font-weight:600">${esc(lab.prompt || "")}</p>
        <label for="${esc(editorId)}" style="margin:0;font-size:.8rem;color:var(--muted)">Code Editor (${esc(track.title)}):</label>
        <textarea id="${esc(editorId)}" class="tl-editor" spellcheck="false" aria-describedby="tl-lab-prompt">${esc(lab.starterCode || "")}</textarea>
        <details class="setup" style="margin:0">
          <summary>💡 Need a Hint or Reference Solution?</summary>
          <div style="display:grid;gap:8px;padding-top:8px">
            <p style="font-size:.84rem;color:var(--text)"><strong>Hint:</strong> ${esc(lab.hint || "")}</p>
            <div class="tl-copy-wrap">
              <span class="tl-copy">
                <button type="button" class="tl-copy-btn" command="--copy" commandfor="${esc(solId)}" aria-label="Copy reference solution">Copy</button>
                <span class="tl-copy-tip" role="status"></span>
              </span>
              <pre class="tl-code" role="region" aria-label="Reference solution" tabindex="0"><code id="${esc(solId)}">${esc(lab.solutionCode || "")}</code></pre>
            </div>
          </div>
        </details>
      </div>
      <div class="tl-output-col">
        <div style="display:flex;align-items:center;justify-content:space-between;gap:8px">
          <strong style="font-size:.84rem;color:var(--brand)">📤 Output &amp; Validation</strong>
          <span id="tl-lab-badge" class="lvl-pill">Ready</span>
        </div>
        ${previewHtml}
        <div id="tl-lab-status" class="alert" hidden role="status"></div>
        ${mode === "pyodide" ? `<p class="tl-py-note">Pyodide WebAssembly runs CPython 3 directly in your browser and loads on demand only when you click <strong>🐍 Run Real Python ❯</strong>.</p>` : ""}
        <div style="display:flex;flex-wrap:wrap;align-items:center;justify-content:space-between;gap:8px;font-size:.8rem;color:var(--muted)">
          <span><strong>Expected Goal:</strong> <code>${esc(lab.expectedOutput || "")}</code></span>
          <a class="btn-secondary" href="/playground" style="padding:6px 12px;font-size:.78rem">🧪 Open Full Playground ↗</a>
        </div>
      </div>
    </div>
  </section>`;
}

export function renderMicroExercises(track, levelData, esc = fallbackEscHtml) {
  const items = Array.isArray(levelData.microExercises) ? levelData.microExercises : [];
  const cardsHtml = items.map((ex, idx) => {
    const num = idx + 1;
    const inputArea = ex.type === "fill"
      ? `<div style="display:flex;flex-wrap:wrap;gap:8px;align-items:center">
          <label for="tl-ex-in-${esc(ex.id)}" class="visually-hidden">Answer for checkpoint ${num}</label>
          <input type="text" id="tl-ex-in-${esc(ex.id)}" class="tl-ex-fill" data-ex-id="${esc(ex.id)}" placeholder="Type your short answer..." style="max-inline-size:260px">
        </div>`
      : `<fieldset style="border:0;padding:0;display:grid;gap:6px">
          <legend style="position:absolute;inline-size:1px;block-size:1px;overflow:hidden;clip-path:inset(50%)">Checkpoint ${num} choices</legend>
          ${(ex.options || []).map((opt, oi) => `
            <label class="tl-ex-opt">
              <input type="radio" name="tl_ex_${esc(ex.id)}" value="${oi}">
              <span>${esc(opt)}</span>
            </label>`).join("")}
        </fieldset>`;

    return `<article class="tl-ex-card" id="tl-ex-card-${esc(ex.id)}" data-ex-id="${esc(ex.id)}">
      <div style="display:flex;align-items:center;justify-content:space-between;gap:8px;flex-wrap:wrap">
        <strong style="font-size:.94rem;color:var(--brand)">Checkpoint ${num} of ${items.length}</strong>
        <span id="tl-ex-badge-${esc(ex.id)}" class="lvl-pill">Unchecked</span>
      </div>
      <p style="font-size:.92rem;font-weight:600">${esc(ex.question)}</p>
      ${inputArea}
      <div style="display:flex;flex-wrap:wrap;align-items:center;gap:8px">
        <button type="button" class="btn-secondary tl-ex-check" data-ex-id="${esc(ex.id)}" style="min-block-size:40px;padding:7px 14px">Check Answer ✓</button>
        <details class="setup" style="margin:0;padding:4px 10px">
          <summary style="min-block-size:32px;font-size:.78rem">💡 Hint</summary>
          <p style="font-size:.8rem;color:var(--text);padding-top:4px">${esc(ex.hint || "")}</p>
        </details>
      </div>
      <div id="tl-ex-fb-${esc(ex.id)}" class="alert" hidden role="status"></div>
    </article>`;
  }).join("");

  return `<section aria-labelledby="tl-micro-heading" style="display:grid;gap:12px">
    <div style="display:flex;align-items:center;justify-content:space-between;flex-wrap:wrap;gap:8px">
      <div>
        <h3 id="tl-micro-heading" style="font-size:1.05rem;font-weight:800">⚡ Micro-Exercise Checkpoints (${items.length})</h3>
        <p style="font-size:.85rem;color:var(--muted)">Verify every concept with instant inline feedback before launching the 20-Question Level Quiz.</p>
      </div>
      <span id="tl-micro-score-pill" class="lvl-pill">0 / ${items.length} Cleared</span>
    </div>
    <div class="tl-ex-list">${cardsHtml}</div>
  </section>`;
}

export function renderLevelQuizDrawer(track, levelData, levelProgress, esc = fallbackEscHtml) {
  const meta = LEVEL_META[levelData.key] || LEVEL_META.beginner;
  const pct = Number(levelProgress?.qualifiedPct || 0);
  const xpEarned = Number(levelProgress?.xpEarned || 0);
  const microDone = Number(levelProgress?.microDone || 0);
  const microTotal = Array.isArray(levelData.microExercises) ? levelData.microExercises.length : 0;
  const labPassed = Boolean(levelProgress?.labPassed);
  const isQualified = pct >= 70;

  return `<section class="tl-mastery-banner" aria-labelledby="tl-mastery-heading">
    <div class="tl-mastery-meta">
      <strong id="tl-mastery-heading">${meta.icon} Current Level: ${pct}% Qualified | ${xpEarned} XP Earned</strong>
      <div class="tl-mastery-meter">
        <progress class="ats-bar tl-mastery-bar" id="tl-level-mastery-bar" max="100" value="${pct}" aria-label="Level mastery score ${pct}% (70% required)"></progress>
      </div>
      <span>${isQualified
        ? `✅ Qualified (${pct}% >= 70% threshold). Micro-Checks: ${microDone}/${microTotal} · Code Lab: ${labPassed ? "✅ Passed" : "Optional"}. Retake anytime to sharpen speed!`
        : `Micro-Checks: ${microDone}/${microTotal} · Code Lab: ${labPassed ? "✅ Passed" : "Pending"} · Score ≥70% on the 20-Q Level Quiz to qualify (+25 XP).`}</span>
    </div>
    <div style="display:flex;flex-wrap:wrap;gap:8px;align-items:center">
      <button type="button" id="tl-open-quiz-btn" class="btn-primary" style="inline-size:auto;padding:10px 18px">🚀 Take 20-Q Level Quiz (+25 XP)</button>
    </div>
  </section>

  <dialog id="tl-quiz-dialog" class="tl-dialog" aria-labelledby="tl-quiz-title">
    <div class="tl-dialog-head">
      <div>
        <h2 id="tl-quiz-title" style="font-size:1.08rem;font-weight:800;color:var(--brand)">🎯 ${esc(track.title)} · ${esc(meta.label)} Qualification Quiz (20 Questions)</h2>
        <span style="font-size:.78rem;color:var(--muted)">Pass with ≥70% to earn +25 XP and unlock qualification badge</span>
      </div>
      <button type="button" id="tl-quiz-close" class="btn-secondary" style="min-block-size:40px;padding:6px 14px" aria-label="Close level quiz">✕ Close</button>
    </div>
    <div id="tl-quiz-body" class="tl-dialog-body">
      <p style="font-size:.9rem;color:var(--muted)">Loading 20 questions for <strong>${esc(track.title)} (${esc(meta.label)})</strong>...</p>
    </div>
    <div class="tl-dialog-foot">
      <span id="tl-quiz-progress-txt" style="font-size:.82rem;font-weight:700;color:var(--muted)">0 / 20 answered</span>
      <div style="display:flex;gap:8px;flex-wrap:wrap">
        <button type="button" id="tl-quiz-cancel" class="btn-secondary" style="min-block-size:40px;padding:7px 14px">Cancel</button>
        <button type="button" id="tl-quiz-submit" class="btn-primary" style="inline-size:auto;min-block-size:40px;padding:8px 18px" disabled>Submit 20-Q Quiz</button>
      </div>
    </div>
  </dialog>`;
}

// ── Hub Page Renderer: /learn ─────────────────────────────────────────────────
export function renderTechLearnHubHtml(student, techProgressMap = {}, stats = {}, helpers = {}) {
  const { esc, baseCss, renderTopbar, renderShell, accountScript } = resolveHelpers(helpers);
  const tracks = Object.values(TECH_TRACKS);

  let totalLevelsQualified = 0;
  let totalTechXp = 0;
  for (const t of tracks) {
    const s = summarizeTechTrack(t, techProgressMap);
    totalLevelsQualified += s.qualifiedLevels;
    totalTechXp += s.totalXp;
  }
  const totalModules = tracks.length * LEVEL_ORDER.length;

  const cardsHtml = tracks.map((t) => {
    const summary = summarizeTechTrack(t, techProgressMap);
    const nextLevel = LEVEL_ORDER.find((l) => summary.levels[l].qualifiedPct < 70) || "advanced";
    const pillsHtml = LEVEL_ORDER.map((lvlKey) => {
      const m = LEVEL_META[lvlKey];
      const lp = summary.levels[lvlKey];
      const cls = lp.qualifiedPct >= 70 ? "is-done" : lp.qualifiedPct > 0 ? "is-active" : "";
      const suffix = lp.qualifiedPct > 0 ? ` ${lp.qualifiedPct}%` : "";
      return `<a class="tl-lvl-chip ${cls}" href="/learn?tech=${encodeURIComponent(t.slug)}&amp;level=${encodeURIComponent(lvlKey)}">${m.icon} ${m.short}${esc(suffix)}</a>`;
    }).join("");

    return `<article class="tl-track-card" data-cat="${esc(t.category)}">
      <div style="display:grid;gap:10px">
        <div class="tl-track-head">
          <div class="tl-track-id">
            <span class="tl-track-icon" aria-hidden="true">${esc(t.icon)}</span>
            <div>
              <h2>${esc(t.title)}</h2>
              <span class="tl-track-cat">${esc(t.category)} · ~${Number(t.estimatedMins || 45)}m</span>
            </div>
          </div>
          <span class="lvl-pill ${summary.overallPct >= 70 ? "beg" : summary.overallPct > 0 ? "int" : ""}">${summary.overallPct}%</span>
        </div>
        <p style="font-size:.85rem;color:var(--muted);line-height:1.5">${esc(t.tagline)}</p>
        <div class="tl-lvl-pills" aria-label="${esc(t.title)} levels">${pillsHtml}</div>
      </div>
      <div style="display:grid;gap:8px;padding-top:8px;border-top:1px solid var(--hairline)">
        <div style="display:flex;justify-content:space-between;font-size:.78rem;font-weight:700;color:var(--muted)">
          <span>${summary.qualifiedLevels}/3 Levels Qualified</span>
          <span style="color:var(--brand)">⚡ ${summary.totalXp} XP</span>
        </div>
        <progress class="ats-bar" max="100" value="${summary.overallPct}" aria-label="${esc(t.title)} overall mastery ${summary.overallPct}%"></progress>
        <a class="btn-primary" style="text-decoration:none" href="/learn?tech=${encodeURIComponent(t.slug)}&amp;level=${encodeURIComponent(nextLevel)}">${summary.overallPct > 0 ? "Continue Learning →" : "Start Beginner Level →"}</a>
      </div>
    </article>`;
  }).join("");

  const categories = ["All", "Backend & Data", "Frontend & UI", "Analytics & QA"];
  const filterBtnsHtml = categories.map((cat, i) => `
    <button type="button" class="filter-btn tl-cat-btn" data-cat="${esc(cat)}" aria-pressed="${i === 0 ? "true" : "false"}">${esc(cat)}</button>`).join("");

  const bodyHtml = `
    <nav class="breadcrumb" aria-label="Breadcrumb">
      <ol>
        <li><a href="/">Workspace</a></li>
        <li><a href="/learn" aria-current="page">Tech Learning Hub</a></li>
      </ol>
    </nav>

    <section class="tl-hero" aria-labelledby="tl-hub-title">
      <div style="display:flex;flex-wrap:wrap;align-items:center;justify-content:space-between;gap:12px">
        <div>
          <span class="pill-badge" style="margin-block-end:6px">🧪 W3Schools-Style Interactive Labs · 8 Core Technologies × 3 Levels</span>
          <h1 id="tl-hub-title">Technology-Wise 3-Level Learning Hub</h1>
        </div>
        <div style="display:flex;flex-wrap:wrap;gap:8px">
          <span class="lvl-pill beg">✅ ${totalLevelsQualified} / ${totalModules} Levels Qualified</span>
          <span class="lvl-pill adv">⚡ ${totalTechXp} Tech XP</span>
        </div>
      </div>
      <p>Master every core fresher skill through a structured <strong>Learn → Micro MCQ → Live Browser Code Lab → 20-Q Level Quiz (+25 XP)</strong> pipeline. All sandboxes run directly in your browser at zero server cost.</p>
      <div class="filter-strip" style="margin-block-end:0" role="group" aria-label="Filter technologies by track">${filterBtnsHtml}</div>
    </section>

    <section class="tl-track-grid" aria-label="Core Technology Tracks">
      ${cardsHtml}
    </section>`;

  return `<!DOCTYPE html>
<html lang="en">
<head>
  <meta charset="UTF-8">
  <meta name="viewport" content="width=device-width,initial-scale=1">
  <meta name="color-scheme" content="light">
  <title>Tech Learning Hub (8 Technologies × 3 Levels) | IT Jobs India</title>
  <style>${baseCss}\n${TECH_LEARN_CSS}</style>
</head>
<body class="has-ws-rail">
${renderTopbar(student, { activePage: "learn", brandHref: "/", brandLabel: "IT Jobs India", brandSub: "Tech Learning Hub", hasRail: true, stats })}
${renderShell(student, { activeNav: "learn", stats, bodyHtml })}
<script>
(function(){
  const btns = Array.from(document.querySelectorAll(".tl-cat-btn"));
  const cards = Array.from(document.querySelectorAll(".tl-track-card"));
  btns.forEach((btn) => {
    btn.addEventListener("click", () => {
      const cat = btn.dataset.cat;
      btns.forEach((b) => b.setAttribute("aria-pressed", String(b === btn)));
      cards.forEach((card) => {
        card.hidden = !(cat === "All" || card.dataset.cat === cat);
      });
    });
  });
})();
</script>
${accountScript}
</body>
</html>`;
}

// ── Level Interactive Workspace Renderer: /learn?tech=<slug>&level=<key> ───────
export function renderTechLevelHtml(student, techSlug, levelKey = "beginner", techProgressMap = {}, stats = {}, helpers = {}) {
  const { esc, baseCss, renderTopbar, renderShell, accountScript } = resolveHelpers(helpers);
  const track = TECH_TRACKS[techSlug] || TECH_TRACKS.python;
  const safeLevelKey = LEVEL_ORDER.includes(levelKey) ? levelKey : "beginner";
  const levelData = track.levels[safeLevelKey] || track.levels.beginner;
  const levelMeta = LEVEL_META[safeLevelKey];
  const levelProgress = readProgressEntry(techProgressMap, track.slug, safeLevelKey);
  const trackSummary = summarizeTechTrack(track, techProgressMap);

  const levelSwitcherHtml = LEVEL_ORDER.map((lk) => {
    const m = LEVEL_META[lk];
    const lp = trackSummary.levels[lk];
    const isCur = lk === safeLevelKey;
    const statusText = lp.qualifiedPct >= 70
      ? `✅ Qualified (${lp.qualifiedPct}%)`
      : lp.qualifiedPct > 0
        ? `⏳ ${lp.qualifiedPct}% Best`
        : "▶ Start Level";
    return `<a class="tl-level-link" href="/learn?tech=${encodeURIComponent(track.slug)}&amp;level=${encodeURIComponent(lk)}"${isCur ? ' aria-current="page"' : ""}>
      <strong style="font-size:.88rem">${m.icon} ${esc(m.label)}</strong>
      <span class="tl-lvl-sub">${esc(track.levels[lk].title)}</span>
      <span class="tl-lvl-sub">${esc(statusText)}</span>
    </a>`;
  }).join("");

  const conceptHtml = renderConceptBlock(levelData, esc);
  const sandboxHtml = renderCodeSandbox(track, levelData, esc);
  const microHtml = renderMicroExercises(track, levelData, esc);
  const masteryBannerAndQuizHtml = renderLevelQuizDrawer(track, levelData, levelProgress, esc);

  const curLevelIdx = LEVEL_ORDER.indexOf(safeLevelKey);
  const prevLevelKey = curLevelIdx > 0 ? LEVEL_ORDER[curLevelIdx - 1] : null;
  const nextLevelKey = curLevelIdx + 1 < LEVEL_ORDER.length ? LEVEL_ORDER[curLevelIdx + 1] : null;
  const prevLevelLinkHtml = prevLevelKey
    ? `<a class="btn-secondary" href="/learn?tech=${encodeURIComponent(track.slug)}&amp;level=${encodeURIComponent(prevLevelKey)}">← Previous: ${esc(LEVEL_META[prevLevelKey].label)} Level</a>`
    : `<a class="btn-secondary" href="/learn">← All 8 Technologies</a>`;
  const nextLevelLinkHtml = nextLevelKey
    ? `<a class="btn-primary" style="inline-size:auto;text-decoration:none;padding:9px 16px" href="/learn?tech=${encodeURIComponent(track.slug)}&amp;level=${encodeURIComponent(nextLevelKey)}">Next: ${esc(LEVEL_META[nextLevelKey].label)} Level →</a>`
    : `<a class="btn-primary" style="inline-size:auto;text-decoration:none;padding:9px 16px" href="/learn">🏆 All 8 Technologies →</a>`;

  const clientConfig = {
    techSlug: track.slug,
    techTitle: track.title,
    levelKey: safeLevelKey,
    levelLabel: levelMeta.label,
    codeLab: {
      mode: levelData.codeLab?.mode || "validator",
      starterCode: levelData.codeLab?.starterCode || "",
      expectedOutput: levelData.codeLab?.expectedOutput || "",
      checks: levelData.codeLab?.checks || [],
    },
    microExercises: (levelData.microExercises || []).map((ex) => ({
      id: ex.id,
      type: ex.type,
      correctIdx: ex.correctIdx,
      accept: ex.accept || (ex.answer ? [ex.answer] : []),
      explanation: ex.explanation || "",
    })),
  };

  const bodyHtml = `
    <nav class="breadcrumb" aria-label="Breadcrumb">
      <ol>
        <li><a href="/">Workspace</a></li>
        <li><a href="/learn">Tech Learning Hub</a></li>
        <li><a href="/learn?tech=${encodeURIComponent(track.slug)}&amp;level=beginner">${esc(track.icon)} ${esc(track.title)}</a></li>
        <li><a href="/learn?tech=${encodeURIComponent(track.slug)}&amp;level=${encodeURIComponent(safeLevelKey)}" aria-current="page">${esc(levelMeta.label)}</a></li>
      </ol>
    </nav>

    <section class="tl-hero" aria-labelledby="tl-level-title">
      <div style="display:flex;flex-wrap:wrap;align-items:flex-start;justify-content:space-between;gap:12px">
        <div style="display:flex;align-items:center;gap:12px">
          <span class="tl-track-icon" style="inline-size:52px;block-size:52px;font-size:1.6rem" aria-hidden="true">${esc(track.icon)}</span>
          <div>
            <span class="lvl-pill ${levelMeta.badgeClass}">${levelMeta.icon} ${esc(track.title)} · ${esc(levelMeta.label)} Tier</span>
            <h1 id="tl-level-title" style="margin-top:6px">${esc(levelData.title)}</h1>
          </div>
        </div>
        <a class="btn-secondary" href="/learn">← All 8 Tech Tracks</a>
      </div>
      <p><strong>🎯 Outcome Goal:</strong> ${esc(levelData.goal)}</p>
    </section>

    <div class="tl-workspace-layout">
      <nav class="tl-level-rail" aria-label="Level switcher">
        <h2>3-Level Progression</h2>
        ${levelSwitcherHtml}
        <div style="padding:8px 6px 2px;border-top:1px solid var(--hairline);font-size:.78rem;color:var(--muted)">
          Track Mastery: <strong style="color:var(--brand)">${trackSummary.overallPct}%</strong> (${trackSummary.qualifiedLevels}/3 qualified)
        </div>
      </nav>

      <div style="display:grid;gap:16px;min-inline-size:0">
        <div class="tl-tab-shell">
          <div class="tl-tablist" role="tablist" focusgroup="tablist nomemory" aria-label="Interactive unit stepper">
            <button type="button" role="tab" class="tl-tab" id="tl-tab-learn" aria-selected="true" focusgroupstart tabindex="0">1. Learn Concepts</button>
            <button type="button" role="tab" class="tl-tab" id="tl-tab-lab" aria-selected="false" tabindex="-1">2. Live Code Sandbox</button>
            <button type="button" role="tab" class="tl-tab" id="tl-tab-practice" aria-selected="false" tabindex="-1">3. Exercises &amp; Level Test (${(levelData.microExercises || []).length})</button>
          </div>

          <div id="tl-panel-learn" role="tabpanel" aria-labelledby="tl-tab-learn" tabindex="0">
            <div class="tl-panel-inner">
              ${conceptHtml}
              <div style="display:flex;justify-content:flex-end;gap:10px;flex-wrap:wrap">
                <button type="button" class="btn-primary tl-next-step" data-goto="tl-tab-lab" style="inline-size:auto;padding:10px 18px">Next: Try Live Code →</button>
              </div>
            </div>
          </div>

          <div id="tl-panel-lab" role="tabpanel" aria-labelledby="tl-tab-lab" hidden="until-found">
            <div class="tl-panel-inner">
              ${sandboxHtml}
              <div style="display:flex;justify-content:space-between;gap:10px;flex-wrap:wrap;padding-top:6px;border-top:1px solid var(--hairline)">
                <button type="button" class="btn-secondary tl-next-step" data-goto="tl-tab-learn">← Back to Concepts</button>
                <button type="button" class="btn-primary tl-next-step" data-goto="tl-tab-practice" style="inline-size:auto;padding:10px 18px">Next: Practice Exercises →</button>
              </div>
            </div>
          </div>

          <div id="tl-panel-practice" role="tabpanel" aria-labelledby="tl-tab-practice" hidden="until-found">
            <div class="tl-panel-inner">
              ${microHtml}
              ${masteryBannerAndQuizHtml}
              <div style="display:flex;justify-content:space-between;gap:10px;flex-wrap:wrap;padding-top:6px;border-top:1px solid var(--hairline)">
                <button type="button" class="btn-secondary tl-next-step" data-goto="tl-tab-lab">← Back to Live Code</button>
                ${nextLevelLinkHtml}
              </div>
            </div>
          </div>
        </div>

        <nav class="tl-study-footer" aria-label="Level and playground navigation">
          ${prevLevelLinkHtml}
          <a class="btn-secondary" href="/playground">🧪 Open Full Playground ↗</a>
          ${nextLevelLinkHtml}
        </nav>
      </div>
    </div>`;

  return `<!DOCTYPE html>
<html lang="en">
<head>
  <meta charset="UTF-8">
  <meta name="viewport" content="width=device-width,initial-scale=1">
  <meta name="color-scheme" content="light">
  <title>${esc(track.title)} (${esc(levelMeta.label)}): ${esc(levelData.title)} | IT Jobs India</title>
  <style>${baseCss}\n${TECH_LEARN_CSS}</style>
</head>
<body class="has-ws-rail">
${renderTopbar(student, { activePage: "learn", brandHref: "/learn", brandLabel: "← Tech Learning Hub", brandSub: `${track.title} · ${levelMeta.label}`, hasRail: true, stats })}
${renderShell(student, { activeNav: "learn", stats, bodyHtml })}
<script>
(function(){
  const CFG = ${safeJsonScript(clientConfig)};

  // ── 1. Accessible Tabs with focusgroup + hidden="until-found" & beforematch ──
  const tabs = Array.from(document.querySelectorAll('.tl-tab[role="tab"]'));
  const panels = [
    document.getElementById("tl-panel-learn"),
    document.getElementById("tl-panel-lab"),
    document.getElementById("tl-panel-practice"),
  ];

  function activateTab(tab, moveFocus) {
    const idx = tabs.indexOf(tab);
    if (idx < 0) return;
    tabs.forEach((t, i) => {
      const sel = i === idx;
      t.setAttribute("aria-selected", String(sel));
      t.toggleAttribute("focusgroupstart", sel);
      t.setAttribute("tabindex", sel ? "0" : "-1");
    });
    panels.forEach((p, i) => {
      if (!p) return;
      if (i === idx) {
        p.removeAttribute("hidden");
        p.setAttribute("tabindex", "0");
      } else {
        p.hidden = "until-found";
        p.removeAttribute("tabindex");
      }
    });
    tab.scrollIntoView({ block: "nearest", inline: "nearest", container: "nearest" });
    if (moveFocus) tab.focus();
  }

  tabs.forEach((tab, idx) => {
    tab.addEventListener("click", () => activateTab(tab, false));
    tab.addEventListener("keydown", (e) => {
      let nextIdx = -1;
      if (e.key === "ArrowRight") nextIdx = (idx + 1) % tabs.length;
      else if (e.key === "ArrowLeft") nextIdx = (idx - 1 + tabs.length) % tabs.length;
      else if (e.key === "Home") nextIdx = 0;
      else if (e.key === "End") nextIdx = tabs.length - 1;
      if (nextIdx >= 0) {
        e.preventDefault();
        activateTab(tabs[nextIdx], true);
      }
    });
  });

  panels.forEach((p, idx) => {
    p?.addEventListener("beforematch", () => activateTab(tabs[idx], false));
  });

  document.querySelectorAll(".tl-next-step").forEach((btn) => {
    btn.addEventListener("click", () => {
      const targetTab = document.getElementById(btn.dataset.goto);
      if (targetTab) {
        activateTab(targetTab, true);
        targetTab.closest(".tl-tab-shell")?.scrollIntoView({ block: "start", behavior: "smooth" });
      }
    });
  });

  function syncTabFromLocation() {
    const params = new URLSearchParams(window.location.search);
    const tabParam = (params.get("tab") || "").toLowerCase();
    const mapByParam = {
      learn: "tl-tab-learn",
      lab: "tl-tab-lab",
      sandbox: "tl-tab-lab",
      practice: "tl-tab-practice",
      exercises: "tl-tab-practice",
      quiz: "tl-tab-practice",
    };
    if (tabParam && mapByParam[tabParam]) {
      const t = document.getElementById(mapByParam[tabParam]);
      if (t) activateTab(t, false);
      return;
    }
    const hash = window.location.hash;
    if (!hash || hash.length < 2) return;
    const target = document.getElementById(hash.slice(1));
    if (!target) return;
    const tabMatch = tabs.find((t) => t === target);
    if (tabMatch) {
      activateTab(tabMatch, false);
      return;
    }
    const hostPanel = target.closest ? target.closest('[role="tabpanel"]') : null;
    if (hostPanel) {
      const pIdx = panels.indexOf(hostPanel);
      if (pIdx >= 0 && tabs[pIdx]) {
        activateTab(tabs[pIdx], false);
        target.scrollIntoView({ block: "nearest" });
      }
    }
  }
  syncTabFromLocation();
  window.addEventListener("hashchange", syncTabFromLocation);

  // ── 2. Accessible Copy Button (Invoker Commands + Fallback + VoiceOver guard)
  let lastCopyMsg = "";
  const copyTimers = new WeakMap();
  function reportCopy(button, ok) {
    const tip = button?.nextElementSibling;
    if (!tip) return;
    clearTimeout(copyTimers.get(button));
    button.removeAttribute("data-copied");
    button.removeAttribute("data-failed");
    let msg = ok ? "Copied" : "Copy failed";
    if (msg === lastCopyMsg) msg += "\\u00A0";
    lastCopyMsg = msg;
    tip.textContent = "";
    void button.offsetWidth;
    button.setAttribute(ok ? "data-copied" : "data-failed", "");
    requestAnimationFrame(() => { tip.textContent = msg; });
    copyTimers.set(button, setTimeout(() => {
      button.removeAttribute("data-copied");
      button.removeAttribute("data-failed");
      tip.textContent = "";
    }, 2000));
  }
  async function copyFromTarget(button, target) {
    const text = target.matches("input, textarea") ? target.value : (target.innerText || target.textContent || "").trim();
    if (!text) return;
    try {
      await navigator.clipboard.writeText(text);
      reportCopy(button, true);
    } catch {
      reportCopy(button, false);
    }
  }
  if ("CommandEvent" in window) {
    document.addEventListener("command", (e) => {
      if (e.command && e.command.startsWith("--copy") && e.target) copyFromTarget(e.source, e.target);
    }, true);
  } else {
    document.addEventListener("click", (e) => {
      const btn = e.target.closest ? e.target.closest('button[command^="--copy"]') : null;
      if (!btn) return;
      const target = document.getElementById(btn.getAttribute("commandfor") || "");
      if (target) copyFromTarget(btn, target);
    });
  }

  // ── 3. Micro-Exercise Inline Checker ────────────────────────────────────────
  const clearedIds = new Set();
  const microPill = document.getElementById("tl-micro-score-pill");
  const totalEx = CFG.microExercises.length;

  function updateMicroPill() {
    if (!microPill) return;
    microPill.textContent = clearedIds.size + " / " + totalEx + " Cleared";
    if (clearedIds.size === totalEx && totalEx > 0) microPill.className = "lvl-pill beg";
  }

  document.querySelectorAll(".tl-ex-check").forEach((btn) => {
    btn.addEventListener("click", () => {
      const exId = btn.dataset.exId;
      const ex = CFG.microExercises.find((x) => x.id === exId);
      const card = document.getElementById("tl-ex-card-" + exId);
      const badge = document.getElementById("tl-ex-badge-" + exId);
      const fb = document.getElementById("tl-ex-fb-" + exId);
      if (!ex || !fb) return;

      let passed = false;
      let answered = true;
      if (ex.type === "fill") {
        const inp = document.getElementById("tl-ex-in-" + exId);
        const val = (inp?.value || "").trim();
        if (!val) answered = false;
        passed = ex.accept.some((a) => a.toLowerCase() === val.toLowerCase());
      } else {
        const sel = card?.querySelector('input[name="tl_ex_' + exId + '"]:checked');
        if (!sel) answered = false;
        passed = sel ? Number(sel.value) === Number(ex.correctIdx) : false;
      }

      fb.hidden = false;
      if (!answered) {
        fb.className = "alert warn";
        fb.textContent = "Please select or enter an answer first.";
        return;
      }
      if (passed) {
        clearedIds.add(exId);
        card?.classList.add("is-pass");
        if (badge) { badge.className = "lvl-pill beg"; badge.textContent = "✅ Passed"; }
        fb.className = "alert ok";
        fb.textContent = "✅ Correct! " + ex.explanation;
      } else {
        clearedIds.delete(exId);
        card?.classList.remove("is-pass");
        if (badge) { badge.className = "lvl-pill"; badge.textContent = "Retry"; }
        fb.className = "alert err";
        fb.textContent = "❌ Not quite — open the Hint above and try again.";
      }
      updateMicroPill();
    });
  });

  // ── 4. Live In-Browser Code Sandbox, Pyodide Python 3 & Validator ──────────
  const editor = document.getElementById("tl-editor-" + CFG.techSlug + "-" + CFG.levelKey);
  const pyodideBtn = document.getElementById("tl-btn-pyodide");
  const runBtn = document.getElementById("tl-btn-run");
  const checkBtn = document.getElementById("tl-btn-check");
  const resetBtn = document.getElementById("tl-btn-reset");
  const outBox = document.getElementById("tl-lab-output");
  const frame = document.getElementById("tl-preview-frame");
  const labBadge = document.getElementById("tl-lab-badge");
  const labStatus = document.getElementById("tl-lab-status");

  function evaluateCodeChecks(code) {
    const checks = CFG.codeLab.checks || [];
    const results = checks.map((c) => {
      const re = new RegExp(c.regexSource, c.regexFlags || "");
      return { desc: c.desc, ok: re.test(code) };
    });
    const failed = results.filter((r) => !r.ok);
    return { ok: failed.length === 0, results, failed };
  }

  function applyCheckStatus(checkSummary, verifyOnly, runtimeError) {
    if (!labStatus) return;
    labStatus.hidden = false;
    if (runtimeError) {
      labStatus.className = "alert err";
      labStatus.textContent = "❌ Python Runtime/Syntax Error" + (checkSummary.ok ? "" : " · Remaining checks: " + checkSummary.failed.map((f) => f.desc).join(" · "));
      if (labBadge) { labBadge.className = "lvl-pill adv"; labBadge.textContent = "Runtime Error"; }
      return;
    }
    if (checkSummary.ok) {
      labStatus.className = "alert ok";
      labStatus.textContent = "✅ All " + checkSummary.results.length + " code checks passed! Ready for the 20-Q Level Quiz.";
      if (labBadge) { labBadge.className = "lvl-pill beg"; labBadge.textContent = "✅ Lab Passed"; }
    } else {
      labStatus.className = verifyOnly ? "alert err" : "alert warn";
      labStatus.textContent = "Remaining checks: " + checkSummary.failed.map((f) => f.desc).join(" · ");
      if (labBadge) { labBadge.className = "lvl-pill int"; labBadge.textContent = "Needs Fix"; }
    }
  }

  let pyodidePromise = null;
  async function getPyodideRuntime() {
    if (!pyodidePromise) {
      pyodidePromise = (async () => {
        if (typeof window.loadPyodide !== "function") {
          await new Promise((resolve, reject) => {
            const s = document.createElement("script");
            s.src = "https://cdn.jsdelivr.net/pyodide/v0.27.2/full/pyodide.js";
            s.async = true;
            s.onload = resolve;
            s.onerror = () => reject(new Error("Pyodide CDN unavailable"));
            document.head.appendChild(s);
          });
        }
        return await window.loadPyodide({
          indexURL: "https://cdn.jsdelivr.net/pyodide/v0.27.2/full/",
        });
      })().catch((err) => {
        pyodidePromise = null;
        throw err;
      });
    }
    return pyodidePromise;
  }

  async function executePythonInBrowser(code) {
    const py = await getPyodideRuntime();
    py.globals.set("_tl_user_code", String(code || ""));
    const runnerPy = [
      "import io, contextlib, traceback, json",
      "_tl_out = io.StringIO()",
      "_tl_err = io.StringIO()",
      "_tl_ns = {'__name__': '__main__'}",
      "_tl_ok = True",
      "try:",
      "    with contextlib.redirect_stdout(_tl_out), contextlib.redirect_stderr(_tl_err):",
      "        exec(compile(_tl_user_code, '<lab.py>', 'exec'), _tl_ns)",
      "except Exception:",
      "    _tl_ok = False",
      "    _tl_err.write(traceback.format_exc())",
      "json.dumps({'ok': _tl_ok, 'stdout': _tl_out.getvalue(), 'stderr': _tl_err.getvalue()})"
    ].join("\\n");
    const rawJson = await py.runPythonAsync(runnerPy);
    return JSON.parse(rawJson);
  }

  async function runPyodideLab() {
    const code = editor ? editor.value : "";
    const checkSummary = evaluateCodeChecks(code);
    applyCheckStatus(checkSummary, false, false);
    if (outBox) outBox.textContent = "⏳ Loading Python 3 WebAssembly (Pyodide v0.27.2)... first run may take a few seconds.";
    if (labBadge) { labBadge.className = "lvl-pill int"; labBadge.textContent = "Loading Python..."; }
    if (pyodideBtn) { pyodideBtn.disabled = true; pyodideBtn.setAttribute("aria-busy", "true"); }
    try {
      const res = await executePythonInBrowser(code);
      const stdout = (res.stdout || "").trimEnd();
      const stderr = (res.stderr || "").trimEnd();
      if (outBox) {
        if (res.ok) {
          outBox.textContent = (stdout || "(Executed cleanly with no stdout. Add print(...) to inspect values.)") +
            (stderr ? "\\n\\n⚠️ stderr:\\n" + stderr : "");
        } else {
          outBox.textContent = (stdout ? stdout + "\\n\\n" : "") + "❌ Python Traceback:\\n" + (stderr || "Unknown Python error.");
        }
      }
      applyCheckStatus(checkSummary, false, !res.ok);
    } catch {
      if (outBox) {
        outBox.textContent = checkSummary.ok
          ? "⚠️ Pyodide CDN unavailable offline — fast offline validator passed:\\n" + CFG.codeLab.expectedOutput
          : "⚠️ Pyodide CDN unavailable offline — running fast offline validator. Fix the remaining checks below.";
      }
      applyCheckStatus(checkSummary, false, false);
    } finally {
      if (pyodideBtn) { pyodideBtn.disabled = false; pyodideBtn.removeAttribute("aria-busy"); }
    }
  }

  let sqlDbPromise = null;
  async function runSqlWasm(sqlText) {
    if (!sqlDbPromise) {
      sqlDbPromise = (async () => {
        if (!window.initSqlJs) {
          await new Promise((resolve, reject) => {
            const s = document.createElement("script");
            s.src = "https://cdn.jsdelivr.net/npm/sql.js@1.11.0/dist/sql-wasm.js";
            s.onload = resolve;
            s.onerror = reject;
            document.head.appendChild(s);
          });
        }
        const SQL = await window.initSqlJs({
          locateFile: (file) => "https://cdn.jsdelivr.net/npm/sql.js@1.11.0/dist/" + file,
        });
        const db = new SQL.Database();
        db.run(\`
          CREATE TABLE departments (id INTEGER PRIMARY KEY, dept_name TEXT);
          INSERT INTO departments VALUES (1, 'Engineering'), (2, 'QA'), (3, 'AI Research');
          CREATE TABLE employees (id INTEGER PRIMARY KEY, name TEXT, dept_id INTEGER, city TEXT, role TEXT, salary INTEGER);
          INSERT INTO employees VALUES
            (1, 'Ananya', 1, 'Ahmedabad', 'Backend Dev', 78000),
            (2, 'Kabir', 1, 'Surat', 'Frontend Dev', 68000),
            (3, 'Rohan', 2, 'Ahmedabad', 'QA Lead', 62000),
            (4, 'Meera', 1, 'Pune', 'Platform Eng', 73000),
            (5, 'Dev', 2, 'Ahmedabad', 'QA Tester', 50000);
        \`);
        return db;
      })();
    }
    const db = await sqlDbPromise;
    return db.exec(sqlText);
  }

  function renderSqlResults(resSets) {
    if (!resSets || !resSets.length) return "Query executed cleanly (0 rows returned).";
    return resSets.map((rs) => {
      const head = rs.columns.join(" | ");
      const sep = rs.columns.map(() => "---").join("-|-");
      const rows = rs.values.map((r) => r.join(" | ")).join("\\n");
      return head + "\\n" + sep + "\\n" + rows;
    }).join("\\n\\n");
  }

  async function runLab(verifyOnly) {
    const code = editor ? editor.value : "";
    const mode = CFG.codeLab.mode;
    const checkSummary = evaluateCodeChecks(code);

    if (mode === "iframe-html" && frame) {
      frame.srcdoc = code;
    } else if (mode === "iframe-js" && frame) {
      const wrapped = "<!DOCTYPE html><html><body style='font-family:monospace;padding:12px;margin:0;background:#fff;color:#0a1931;font-size:13px'><pre id='log' style='margin:0;white-space:pre-wrap'></pre>\\x3cscript>" +
        "const out=[];const logEl=document.getElementById('log');" +
        "console.log=(...a)=>{out.push(a.map(x=>typeof x==='object'?JSON.stringify(x):String(x)).join(' '));logEl.textContent=out.join('\\\\n');};" +
        "console.error=console.log;try{" + code.replace(/<\\/script>/gi, "\\\\x3c/script>") + "}catch(e){out.push('Error: '+e.message);logEl.textContent=out.join('\\\\n');}" +
        "\\x3c/script></body></html>";
      frame.srcdoc = wrapped;
    } else if (mode === "sql-wasm" && outBox) {
      outBox.textContent = "Running SQL query in browser WebAssembly SQLite...";
      try {
        const res = await runSqlWasm(code);
        outBox.textContent = renderSqlResults(res);
      } catch (err) {
        outBox.textContent = (checkSummary.ok
          ? "✅ Offline SQL Fallback Output:\\n" + CFG.codeLab.expectedOutput
          : "⚠️ SQLite Wasm unavailable offline; syntax check running.\\nExpected:\\n" + CFG.codeLab.expectedOutput);
      }
    } else if (outBox) {
      if (mode === "pyodide") {
        outBox.textContent = checkSummary.ok
          ? "✅ Offline Validator Passed (Expected Output):\\n" + CFG.codeLab.expectedOutput + "\\n\\nTip: Click 🐍 Run Real Python ❯ to execute in CPython WebAssembly."
          : "⏳ Offline check pending fix. Click 🐍 Run Real Python ❯ to run live Python or review the checks below.";
      } else {
        outBox.textContent = checkSummary.ok
          ? "✅ Simulated Output:\\n" + CFG.codeLab.expectedOutput
          : "⏳ Output pending fix. Review the checklist below and click Check Fix ✓.";
      }
    }

    applyCheckStatus(checkSummary, verifyOnly, false);
  }

  pyodideBtn?.addEventListener("click", runPyodideLab);
  runBtn?.addEventListener("click", () => runLab(false));
  checkBtn?.addEventListener("click", () => runLab(true));
  resetBtn?.addEventListener("click", () => {
    if (editor) editor.value = CFG.codeLab.starterCode;
    if (labStatus) labStatus.hidden = true;
    if (labBadge) { labBadge.className = "lvl-pill"; labBadge.textContent = "Ready"; }
    if (outBox) {
      outBox.textContent = CFG.codeLab.mode === "pyodide"
        ? 'Reset to starter code. Click "🐍 Run Real Python ❯" or "Run Code ❯" to test.'
        : 'Reset to starter code. Click "Run Code ❯" to test.';
    }
    if (frame) frame.srcdoc = "";
  });

  // ── 5. 20-Q Level Qualification Quiz Launcher (/api/tech-quiz/start & submit)
  const openQuizBtn = document.getElementById("tl-open-quiz-btn");
  const dialog = document.getElementById("tl-quiz-dialog");
  const quizBody = document.getElementById("tl-quiz-body");
  const quizClose = document.getElementById("tl-quiz-close");
  const quizCancel = document.getElementById("tl-quiz-cancel");
  const quizSubmit = document.getElementById("tl-quiz-submit");
  const quizProgTxt = document.getElementById("tl-quiz-progress-txt");
  let activeQuiz = { attemptId: null, questions: [] };

  function syncQuizCount() {
    const total = activeQuiz.questions.length || 20;
    const answered = activeQuiz.questions.filter((_, qi) =>
      quizBody?.querySelector('input[name="tlq_' + qi + '"]:checked')
    ).length;
    if (quizProgTxt) quizProgTxt.textContent = answered + " / " + total + " answered";
    if (quizSubmit) quizSubmit.disabled = answered < total || total === 0;
  }

  function closeQuiz() {
    dialog?.close();
    openQuizBtn?.focus();
  }
  quizClose?.addEventListener("click", closeQuiz);
  quizCancel?.addEventListener("click", closeQuiz);

  openQuizBtn?.addEventListener("click", async () => {
    if (!dialog || !quizBody) return;
    const practiceTab = document.getElementById("tl-tab-practice");
    if (practiceTab && practiceTab.getAttribute("aria-selected") !== "true") {
      activateTab(practiceTab, false);
    }
    dialog.showModal();
    quizSubmit.disabled = true;
    quizBody.innerHTML = '<p style="font-size:.9rem;color:var(--muted)"></p>';
    quizBody.firstElementChild.textContent = "Loading 20 questions for " + CFG.techTitle + " (" + CFG.levelLabel + ")...";
    try {
      const res = await fetch("/api/tech-quiz/start", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ tech: CFG.techSlug, level: CFG.levelKey }),
      });
      const data = await res.json();
      if (!res.ok || !Array.isArray(data.questions) || !data.questions.length) {
        quizBody.innerHTML = '<div class="alert warn" role="status"></div>';
        quizBody.firstElementChild.textContent = String(data.error || "Level Quiz API returned no questions yet.");
        return;
      }
      activeQuiz = { attemptId: data.attemptId || data.attempt_id || null, questions: data.questions };
      quizBody.innerHTML = activeQuiz.questions.map((q, qi) => {
        const opts = (q.options || []).map((opt, oi) =>
          '<label class="tl-ex-opt"><input type="radio" name="tlq_' + qi + '" value="' + oi + '"><span></span></label>'
        ).join("");
        return '<fieldset style="border:1px solid var(--border);border-radius:12px;padding:12px;background:var(--surface-alt);display:grid;gap:7px"><legend style="font-size:.86rem;font-weight:800;color:var(--brand);padding-inline:6px"></legend><div style="display:grid;gap:6px">' + opts + "</div></fieldset>";
      }).join("");
      const fieldsets = quizBody.querySelectorAll("fieldset");
      activeQuiz.questions.forEach((q, qi) => {
        const fs = fieldsets[qi];
        if (!fs) return;
        const leg = fs.querySelector("legend");
        if (leg) leg.textContent = "Q" + (qi + 1) + ". " + (q.q || q.question || "");
        const spans = fs.querySelectorAll("label span");
        (q.options || []).forEach((opt, oi) => { if (spans[oi]) spans[oi].textContent = String(opt); });
      });
      quizBody.addEventListener("change", syncQuizCount);
      syncQuizCount();
    } catch (err) {
      quizBody.innerHTML = '<div class="alert err" role="status">Could not reach /api/tech-quiz/start. Check your connection and retry.</div>';
    }
  });

  quizSubmit?.addEventListener("click", async () => {
    const answers = activeQuiz.questions.map((_, qi) => {
      const sel = quizBody?.querySelector('input[name="tlq_' + qi + '"]:checked');
      return sel ? Number(sel.value) : -1;
    });
    if (answers.some((a) => a < 0)) return;
    quizSubmit.disabled = true;
    try {
      const res = await fetch("/api/tech-quiz/submit", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          tech: CFG.techSlug,
          level: CFG.levelKey,
          attemptId: activeQuiz.attemptId,
          answers,
        }),
      });
      const data = await res.json();
      const pct = Number(data.pct ?? 0);
      const passed = Boolean(data.passed ?? (pct >= 70));
      const xpAdded = Number(data.xpAdded ?? 0);
      if (data.totalXp !== undefined) {
        const tx = document.getElementById("top-xp-val"); if (tx) tx.textContent = String(data.totalXp);
        const sx = document.getElementById("side-xp-val"); if (sx) sx.textContent = String(data.totalXp);
      }
      quizBody.innerHTML = '<div class="alert ' + (passed ? "ok" : "warn") + '" role="status" style="font-size:.95rem">' +
        (passed ? "🏆 Level Qualified! " : "📝 Keep Practicing! ") +
        "Score: <strong>" + Number(data.score ?? 0) + " / " + Number(data.total ?? activeQuiz.questions.length) + " (" + pct + "%)</strong>" +
        (xpAdded ? " · <strong>+" + xpAdded + " XP Awarded!</strong>" : "") +
        "</div>";
      const heading = document.getElementById("tl-mastery-heading");
      if (heading && passed) {
        heading.textContent = "✅ Current Level: " + pct + "% Qualified | +" + xpAdded + " XP Earned";
      }
      const masteryBar = document.getElementById("tl-level-mastery-bar");
      if (masteryBar) masteryBar.value = pct;
    } catch {
      quizSubmit.disabled = false;
    }
  });
})();
</script>
${accountScript}
</body>
</html>`;
}
