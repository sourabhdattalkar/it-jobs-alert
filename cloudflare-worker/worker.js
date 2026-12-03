/**
 * IT Jobs Ahmedabad & Gujarat – 24/7 Cloudflare Worker Telegram Bot
 * ==================================================================
 * Runs serverless 24/7 (even when your laptop is OFF).
 * Reads daily_jobs/jobs_YYYY-MM-DD.md & gujarat_jobs_YYYY-MM-DD.md directly
 * from your GitHub repo so every `git push` updates the bot automatically.
 *
 * Required Wrangler Secrets:
 *   BOT_TOKEN   - Telegram Bot Token from @BotFather
 * Optional Wrangler Secrets:
 *   ADMIN_KEY   - Secret key to read /admin/stats from your laptop
 *   WEBHOOK_SECRET - Secret token verified via X-Telegram-Bot-Api-Secret-Token
 * Optional KV Binding:
 *   BOT_KV      - Cloudflare KV namespace for 24/7 user stats, feedback & step state
 */

const FOOTER = "\n\n━━━━━━━━━━━━━━━━━━━━\n👨‍💻 Developed by Sourabh Dattalkar\n🎓 AI/ML Trainer | Python Developer";

const SCOPES = {
  ahm: { prefix: "jobs_", label: "Ahmedabad" },
  gnr: { prefix: "gandhinagar_jobs_", label: "Gandhinagar" },
  guj: { prefix: "gujarat_jobs_", label: "All Gujarat" },
  pune: { prefix: "pune_jobs_", label: "Pune" },
  blr: { prefix: "bangalore_jobs_", label: "Bangalore" },
  hyd: { prefix: "hyderabad_jobs_", label: "Hyderabad" },
  mum: { prefix: "mumbai_jobs_", label: "Mumbai" },
};

function getISTDate() {
  const now = new Date(Date.now() + 5.5 * 60 * 60 * 1000);
  const yyyy = now.getUTCFullYear();
  const mm = String(now.getUTCMonth() + 1).padStart(2, "0");
  const dd = String(now.getUTCDate()).padStart(2, "0");
  const hh = String(now.getUTCHours()).padStart(2, "0");
  const mi = String(now.getUTCMinutes()).padStart(2, "0");
  const ss = String(now.getUTCSeconds()).padStart(2, "0");
  return {
    date: `${yyyy}-${mm}-${dd}`,
    timestamp: `${yyyy}-${mm}-${dd} ${hh}:${mi}:${ss} IST`,
  };
}

async function tgApi(token, method, payload, retries = 3) {
  const bodyPayload =
    method === "sendMessage" && payload && payload.protect_content === undefined
      ? { ...payload, protect_content: true }
      : payload;
  for (let attempt = 0; attempt <= retries; attempt++) {
    const res = await fetch(`https://api.telegram.org/bot${token}/${method}`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(bodyPayload),
    });
    const data = await res.json();
    if ((res.status === 429 || data?.error_code === 429) && attempt < retries) {
      const waitSec = Math.min(Number(data?.parameters?.retry_after) || 1, 10);
      await new Promise((r) => setTimeout(r, waitSec * 1000));
      continue;
    }
    return data;
  }
}

async function fetchLatestJobsFile(scope, env) {
  const owner = env.GITHUB_OWNER || "sourabhdattalkar";
  const repo = env.GITHUB_REPO || "it-jobs-alert";
  const branch = env.GITHUB_BRANCH || "main";
  const prefix = SCOPES[scope].prefix;
  const { date: today } = getISTDate();

  const todayName = `${prefix}${today}.md`;
  const rawTodayUrl = `https://raw.githubusercontent.com/${owner}/${repo}/${branch}/daily_jobs/${todayName}`;
  const todayRes = await fetch(rawTodayUrl, { cf: { cacheTtl: 60 } });
  if (todayRes.ok) {
    return { text: await todayRes.text(), dateLabel: today };
  }

  // Fallback: list daily_jobs/ via GitHub API to get newest matching file
  const apiUrl = `https://api.github.com/repos/${owner}/${repo}/contents/daily_jobs?ref=${branch}`;
  const listRes = await fetch(apiUrl, {
    headers: { "User-Agent": "it-jobs-gujarat-worker" },
    cf: { cacheTtl: 120 },
  });
  if (!listRes.ok) return null;

  const files = await listRes.json();
  const re = new RegExp(`^${prefix}(\\d{4}-\\d{2}-\\d{2})\\.md$`);
  const matching = files
    .map((f) => ({ name: f.name, m: f.name.match(re), url: f.download_url }))
    .filter((x) => x.m)
    .sort((a, b) => a.name.localeCompare(b.name));

  if (!matching.length) return null;
  const latest = matching[matching.length - 1];
  const fileRes = await fetch(latest.url, { cf: { cacheTtl: 60 } });
  if (!fileRes.ok) return null;
  return { text: await fileRes.text(), dateLabel: latest.m[1] };
}

function parseJobs(mdText) {
  const parts = mdText.split(/(?=^###\s*🚨\s*IT JOBS\b)/m);
  const jobs = [];
  for (const rawPart of parts) {
    const part = rawPart.trim();
    if (!part.startsWith("###")) continue;
    const block = part.split(/\r?\n---\s*(?:\r?\n|$)|\r?\n##\s+📊/)[0].trim();
    if (block) jobs.push(block);
  }
  return jobs;
}

function formatForTelegram(rawBlock) {
  return rawBlock
    .split(/\r?\n/)
    .map((line) => {
      if (line.startsWith("### ")) return line.slice(4).trim();
      if (line.startsWith("* ")) return "• " + line.slice(2).trim();
      return line;
    })
    .join("\n")
    .trim();
}

function extractApplyUrl(rawBlock) {
  const m = rawBlock.match(/Apply Here:\s*(https?:\/\/\S+)/);
  return m ? m[1].trim() : null;
}

function extractCompanyLine(rawBlock) {
  const m = rawBlock.match(/^🔥\s*(.+)$/m);
  return m ? m[1].trim() : "IT Job Opportunity";
}

function buildMenuKeyboard() {
  return {
    inline_keyboard: [
      [
        { text: "📍 Ahmedabad", callback_data: "job:ahm:0" },
        { text: "📍 Gandhinagar", callback_data: "job:gnr:0" },
      ],
      [
        { text: "🗺️ All Gujarat", callback_data: "job:guj:0" },
        { text: "📍 Pune", callback_data: "job:pune:0" },
      ],
      [
        { text: "📍 Bangalore", callback_data: "job:blr:0" },
        { text: "📍 Hyderabad", callback_data: "job:hyd:0" },
      ],
      [
        { text: "📍 Mumbai", callback_data: "job:mum:0" },
        { text: "📝 Feedback / Issue", callback_data: "feedback" },
      ],
    ],
  };
}

function buildJobKeyboard(scope, idx, total, applyUrl) {
  const rows = [];
  if (applyUrl) {
    rows.push([{ text: "🔗 Apply Now (Official Link)", url: applyUrl }]);
  }
  const navRow = [];
  if (idx > 0) navRow.push({ text: "⬅️ Prev", callback_data: `job:${scope}:${idx - 1}` });
  navRow.push({ text: `📄 ${idx + 1}/${total}`, callback_data: "noop" });
  if (idx < total - 1) navRow.push({ text: "Next ➡️", callback_data: `job:${scope}:${idx + 1}` });
  rows.push(navRow);

  rows.push([
    { text: "🏙️ All Cities (Menu)", callback_data: "menu" },
    { text: "📝 Feedback / Issue", callback_data: "feedback" },
  ]);
  return { inline_keyboard: rows };
}

async function sendMainMenu(token, chatId) {
  await tgApi(token, "sendMessage", {
    chat_id: chatId,
    text:
      "👋 Welcome to *IT Jobs India (Fresher & 0–2 Yrs) Bot*!\n\n" +
      "Select your city below or send a command:\n" +
      "• /jobs — Ahmedabad IT fresher jobs\n" +
      "• /gnrjobs — Gandhinagar (GIFT City / Infocity) jobs\n" +
      "• /gujobs — All Gujarat (Surat, Rajkot, Gandhinagar)\n" +
      "• /punejobs — Pune IT fresher jobs\n" +
      "• /blrjobs — Bangalore IT fresher jobs\n" +
      "• /hydjobs — Hyderabad IT fresher jobs\n" +
      "• /mumjobs — Mumbai IT fresher jobs\n" +
      "• /feedback — Share feedback or report an issue" +
      FOOTER,
    parse_mode: "Markdown",
    reply_markup: buildMenuKeyboard(),
  });
}

async function sendJobCard(token, env, chatId, scope, idx, editMsgId = null) {
  const label = SCOPES[scope].label;
  const fileData = await fetchLatestJobsFile(scope, env);
  if (!fileData) {
    await tgApi(token, "sendMessage", {
      chat_id: chatId,
      text: `⚠️ No ${label} jobs file found yet.`,
    });
    return;
  }
  const jobs = parseJobs(fileData.text);
  if (!jobs.length) {
    await tgApi(token, "sendMessage", {
      chat_id: chatId,
      text: `⚠️ No jobs found for ${label}.`,
    });
    return;
  }

  const safeIdx = Math.max(0, Math.min(idx, jobs.length - 1));
  const raw = jobs[safeIdx];
  const text =
    `📍 ${label}  |  📅 ${fileData.dateLabel}  |  Job ${safeIdx + 1}/${jobs.length}\n\n` +
    formatForTelegram(raw) +
    FOOTER;
  const keyboard = buildJobKeyboard(scope, safeIdx, jobs.length, extractApplyUrl(raw));

  if (editMsgId) {
    const edited = await tgApi(token, "editMessageText", {
      chat_id: chatId,
      message_id: editMsgId,
      text,
      disable_web_page_preview: true,
      reply_markup: keyboard,
    });
    if (edited.ok) return;
  }

  await tgApi(token, "sendMessage", {
    chat_id: chatId,
    text,
    disable_web_page_preview: true,
    reply_markup: keyboard,
  });
}

async function sendAllJobs(token, env, chatId, scope = "ahm") {
  const label = SCOPES[scope].label;
  const fileData = await fetchLatestJobsFile(scope, env);
  if (!fileData) {
    await tgApi(token, "sendMessage", {
      chat_id: chatId,
      text: `⚠️ No ${label} jobs file found.`,
    });
    return;
  }
  const jobs = parseJobs(fileData.text);
  await tgApi(token, "sendMessage", {
    chat_id: chatId,
    text: `🚨 Sending all ${jobs.length} verified ${label} IT jobs (${fileData.dateLabel}):` + FOOTER,
  });
  for (let i = 0; i < jobs.length; i++) {
    const raw = jobs[i];
    const applyUrl = extractApplyUrl(raw);
    const payload = {
      chat_id: chatId,
      text: `[${i + 1}/${jobs.length}]\n\n` + formatForTelegram(raw) + FOOTER,
      disable_web_page_preview: true,
    };
    if (applyUrl) {
      payload.reply_markup = { inline_keyboard: [[{ text: "🔗 Apply Now", url: applyUrl }]] };
    }
    await tgApi(token, "sendMessage", payload);
  }
}

async function sendSummary(token, env, chatId) {
  const sections = [];
  for (const scope of ["ahm", "guj"]) {
    const label = SCOPES[scope].label;
    const fileData = await fetchLatestJobsFile(scope, env);
    if (!fileData) continue;
    const jobs = parseJobs(fileData.text);
    const lines = [`📊 ${label} (${fileData.dateLabel}) — ${jobs.length} Companies:`];
    jobs.forEach((raw, i) => {
      lines.push(`${i + 1}. ${extractCompanyLine(raw)}\n   📩 ${extractApplyUrl(raw) || "N/A"}`);
    });
    sections.push(lines.join("\n"));
  }

  if (!sections.length) {
    await tgApi(token, "sendMessage", { chat_id: chatId, text: "⚠️ No jobs files found." });
    return;
  }
  await tgApi(token, "sendMessage", {
    chat_id: chatId,
    text:
      sections.join("\n\n") +
      "\n\nTap /jobs (Ahmedabad) or /gujobs (All Gujarat) to browse with buttons." +
      FOOTER,
    disable_web_page_preview: true,
  });
}

function normalizeMobile(raw) {
  const digits = raw.replace(/\D/g, "");
  if (digits.length === 10) return digits;
  if ([11, 12, 13].includes(digits.length) && (digits.startsWith("0") || digits.startsWith("91"))) {
    return digits.slice(-10);
  }
  return null;
}

function escHtml(s) {
  return String(s ?? "")
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;");
}

async function recordStats(env, fromUser, chatId, action) {
  if (!env.DB) return;
  try {
    const uid = String(fromUser?.id || chatId);
    const firstName = fromUser?.first_name || "";
    const username = fromUser?.username || "";
    const { date, timestamp } = getISTDate();

    await env.DB.batch([
      env.DB.prepare(
        `INSERT INTO users (user_id, first_name, username, first_seen_ist, last_seen_ist, interactions)
         VALUES (?, ?, ?, ?, ?, 1)
         ON CONFLICT(user_id) DO UPDATE SET
           first_name = CASE WHEN excluded.first_name != '' THEN excluded.first_name ELSE users.first_name END,
           username = CASE WHEN excluded.username != '' THEN excluded.username ELSE users.username END,
           last_seen_ist = excluded.last_seen_ist,
           interactions = users.interactions + 1`
      ).bind(uid, firstName, username, timestamp, timestamp),
      env.DB.prepare(
        `INSERT INTO daily_stats (date, interactions) VALUES (?, 1)
         ON CONFLICT(date) DO UPDATE SET interactions = daily_stats.interactions + 1`
      ).bind(date),
      env.DB.prepare(
        `INSERT OR IGNORE INTO daily_users (date, user_id) VALUES (?, ?)`
      ).bind(date, uid),
      env.DB.prepare(
        `INSERT INTO daily_actions (date, action, count) VALUES (?, ?, 1)
         ON CONFLICT(date, action) DO UPDATE SET count = daily_actions.count + 1`
      ).bind(date, action),
    ]);
  } catch (err) {
    console.error("Stats D1 error:", err);
  }
}

async function loadStatsAndFeedback(env) {
  if (!env.DB) {
    const stats = (await env.BOT_KV?.get("stats:summary", "json")) || { total_interactions: 0, users: {}, daily: {} };
    const feedback = (await env.BOT_KV?.get("feedback:list", "json")) || [];
    return { stats, feedback };
  }
  const [usersRes, dailyRes, dailyUsersRes, actionsRes, fbRes] = await env.DB.batch([
    env.DB.prepare("SELECT user_id, first_name, username, first_seen_ist, last_seen_ist, interactions FROM users ORDER BY last_seen_ist DESC"),
    env.DB.prepare("SELECT date, interactions FROM daily_stats ORDER BY date DESC LIMIT 30"),
    env.DB.prepare("SELECT date, user_id FROM daily_users"),
    env.DB.prepare("SELECT date, action, count FROM daily_actions"),
    env.DB.prepare("SELECT timestamp_ist, chat_id, telegram_username, name, mobile, feedback FROM feedback ORDER BY id DESC LIMIT 100"),
  ]);

  const users = {};
  let totalInteractions = 0;
  for (const row of usersRes.results || []) {
    users[row.user_id] = {
      first_name: row.first_name,
      username: row.username,
      first_seen_ist: row.first_seen_ist,
      last_seen_ist: row.last_seen_ist,
      interactions: row.interactions,
    };
    totalInteractions += Number(row.interactions || 0);
  }

  const daily = {};
  for (const row of dailyRes.results || []) {
    daily[row.date] = { unique_users: [], interactions: row.interactions, actions: {} };
  }
  for (const row of dailyUsersRes.results || []) {
    if (daily[row.date]) daily[row.date].unique_users.push(row.user_id);
  }
  for (const row of actionsRes.results || []) {
    if (daily[row.date]) daily[row.date].actions[row.action] = row.count;
  }

  // Note: feedback returned in chronological order for compatibility with existing callers
  const feedback = [...(fbRes.results || [])].reverse();
  return { stats: { total_interactions: totalInteractions, users, daily }, feedback };
}

async function migrateKvToD1(env) {
  if (!env.DB || !env.BOT_KV) return { migratedUsers: 0, migratedDays: 0, migratedFeedback: 0 };
  const stats = await env.BOT_KV.get("stats:summary", "json");
  const fbList = (await env.BOT_KV.get("feedback:list", "json")) || [];
  const stmts = [];
  let migratedUsers = 0;
  let migratedDays = 0;

  if (stats?.users) {
    for (const [uid, u] of Object.entries(stats.users)) {
      stmts.push(
        env.DB.prepare(
          `INSERT INTO users (user_id, first_name, username, first_seen_ist, last_seen_ist, interactions)
           VALUES (?, ?, ?, ?, ?, ?)
           ON CONFLICT(user_id) DO UPDATE SET
             interactions = MAX(users.interactions, excluded.interactions),
             last_seen_ist = CASE WHEN excluded.last_seen_ist > users.last_seen_ist THEN excluded.last_seen_ist ELSE users.last_seen_ist END`
        ).bind(uid, u.first_name || "", u.username || "", u.first_seen_ist || "", u.last_seen_ist || "", u.interactions || 0)
      );
      migratedUsers++;
    }
  }
  if (stats?.daily) {
    for (const [date, d] of Object.entries(stats.daily)) {
      stmts.push(
        env.DB.prepare(
          `INSERT INTO daily_stats (date, interactions) VALUES (?, ?)
           ON CONFLICT(date) DO UPDATE SET interactions = MAX(daily_stats.interactions, excluded.interactions)`
        ).bind(date, d.interactions || 0)
      );
      for (const uid of d.unique_users || []) {
        stmts.push(env.DB.prepare(`INSERT OR IGNORE INTO daily_users (date, user_id) VALUES (?, ?)`).bind(date, String(uid)));
      }
      for (const [act, cnt] of Object.entries(d.actions || {})) {
        stmts.push(
          env.DB.prepare(
            `INSERT INTO daily_actions (date, action, count) VALUES (?, ?, ?)
             ON CONFLICT(date, action) DO UPDATE SET count = MAX(daily_actions.count, excluded.count)`
          ).bind(date, act, cnt || 0)
        );
      }
      migratedDays++;
    }
  }

  const existingFbCount = (await env.DB.prepare("SELECT COUNT(*) as c FROM feedback").first())?.c || 0;
  let migratedFeedback = 0;
  if (existingFbCount === 0 && fbList.length) {
    for (const fb of fbList) {
      stmts.push(
        env.DB.prepare(
          `INSERT INTO feedback (timestamp_ist, chat_id, telegram_username, name, mobile, feedback) VALUES (?, ?, ?, ?, ?, ?)`
        ).bind(fb.timestamp_ist || "", String(fb.chat_id || ""), fb.telegram_username || "", fb.name || "", fb.mobile || "", fb.feedback || "")
      );
      migratedFeedback++;
    }
  }

  if (stmts.length) await env.DB.batch(stmts);
  return { migratedUsers, migratedDays, migratedFeedback };
}

async function saveAndNotifyFeedback(token, env, entry) {
  if (env.DB) {
    await env.DB.prepare(
      `INSERT INTO feedback (timestamp_ist, chat_id, telegram_username, name, mobile, feedback) VALUES (?, ?, ?, ?, ?, ?)`
    )
      .bind(entry.timestamp_ist, String(entry.chat_id), entry.telegram_username || "", entry.name, entry.mobile, entry.feedback)
      .run();
  } else if (env.BOT_KV) {
    const existing = (await env.BOT_KV.get("feedback:list", "json")) || [];
    existing.push(entry);
    await env.BOT_KV.put("feedback:list", JSON.stringify(existing.slice(-200)));
  }

  const adminIds = (env.ADMIN_CHAT_IDS || "1029695127")
    .split(",")
    .map((s) => s.trim())
    .filter(Boolean);
  const uname = entry.telegram_username ? `@${entry.telegram_username}` : "N/A";
  const alert =
    "📩 New Bot Feedback / Issue Received!\n\n" +
    `👤 Name: ${entry.name}\n` +
    `📱 Mobile: ${entry.mobile}\n` +
    `💬 Feedback/Issue:\n${entry.feedback}\n\n` +
    `🆔 User: ${uname} (chat_id: ${entry.chat_id})\n` +
    `🕒 Time: ${entry.timestamp_ist}`;
  for (const id of adminIds) {
    await tgApi(token, "sendMessage", { chat_id: id, text: alert, protect_content: false });
  }
}

async function startFeedbackFlow(token, env, chatId) {
  if (!env.BOT_KV) {
    await tgApi(token, "sendMessage", {
      chat_id: chatId,
      text:
        "📝 *Feedback & Issue Report*\n\n" +
        "Send your feedback in this format:\n" +
        "`/feedback Your Name | 9876543210 | Your message`",
      parse_mode: "Markdown",
    });
    return;
  }
  await env.BOT_KV.put(`fb_state:${chatId}`, JSON.stringify({ step: "name", data: {} }), {
    expirationTtl: 1800,
  });
  await tgApi(token, "sendMessage", {
    chat_id: chatId,
    text:
      "📝 *Feedback & Issue Report*\n\n" +
      "Please enter your *Full Name*:\n" +
      "_(Send /cancel anytime to exit)_",
    parse_mode: "Markdown",
  });
}

async function handleFeedbackStep(token, env, chatId, username, rawText) {
  if (!env.BOT_KV) return false;
  const session = await env.BOT_KV.get(`fb_state:${chatId}`, "json");
  if (!session) return false;

  if (session.step === "name") {
    if (rawText.length < 2) {
      await tgApi(token, "sendMessage", {
        chat_id: chatId,
        text: "⚠️ Please enter a valid *Full Name* (or /cancel):",
        parse_mode: "Markdown",
      });
      return true;
    }
    session.data.name = rawText;
    session.step = "mobile";
    await env.BOT_KV.put(`fb_state:${chatId}`, JSON.stringify(session), { expirationTtl: 1800 });
    await tgApi(token, "sendMessage", {
      chat_id: chatId,
      text: "📱 Great! Now please enter your *10-digit Mobile Number*:\n_(or /cancel to stop)_",
      parse_mode: "Markdown",
    });
    return true;
  }

  if (session.step === "mobile") {
    const mobile = normalizeMobile(rawText);
    if (!mobile) {
      await tgApi(token, "sendMessage", {
        chat_id: chatId,
        text: "⚠️ Invalid mobile number. Enter a valid *10-digit Mobile Number*, or /cancel:",
        parse_mode: "Markdown",
      });
      return true;
    }
    session.data.mobile = mobile;
    session.step = "message";
    await env.BOT_KV.put(`fb_state:${chatId}`, JSON.stringify(session), { expirationTtl: 1800 });
    await tgApi(token, "sendMessage", {
      chat_id: chatId,
      text: "💬 Thanks! Now type your *Feedback or Issue Found* in the bot:",
      parse_mode: "Markdown",
    });
    return true;
  }

  if (session.step === "message") {
    if (rawText.length < 3) {
      await tgApi(token, "sendMessage", {
        chat_id: chatId,
        text: "⚠️ Please write a few words describing your feedback or issue (or /cancel):",
      });
      return true;
    }
    const { timestamp } = getISTDate();
    const entry = {
      timestamp_ist: timestamp,
      chat_id: chatId,
      telegram_username: username || "",
      name: session.data.name,
      mobile: session.data.mobile,
      feedback: rawText,
    };
    await env.BOT_KV.delete(`fb_state:${chatId}`);
    await saveAndNotifyFeedback(token, env, entry);
    await tgApi(token, "sendMessage", {
      chat_id: chatId,
      text:
        "✅ Thank you! Your feedback has been saved.\n\n" +
        `👤 Name: ${entry.name}\n` +
        `📱 Mobile: ${entry.mobile}\n` +
        `💬 Feedback: ${entry.feedback}\n\n` +
        "Send /start anytime to view the main menu." +
        FOOTER,
    });
    return true;
  }
  return false;
}

async function handleMessage(token, env, msg) {
  const chatId = msg.chat.id;
  const fromUser = msg.from || {};
  const rawText = (msg.text || "").trim();
  const text = rawText.toLowerCase();
  const cmdTag = text.startsWith("/") ? text.split(/\s+/)[0] : "text";

  await recordStats(env, fromUser, chatId, cmdTag);

  if (text.startsWith("/cancel")) {
    if (env.BOT_KV) await env.BOT_KV.delete(`fb_state:${chatId}`);
    await tgApi(token, "sendMessage", {
      chat_id: chatId,
      text: "❌ Cancelled. Send /start to view the menu anytime.",
    });
    return;
  }

  if (text.startsWith("/feedback") || text === "feedback") {
    // Support single-line `/feedback Name | Mobile | Message` if provided
    const body = rawText.replace(/^\/feedback\s*/i, "");
    if (body.includes("|")) {
      const [name, mobRaw, ...rest] = body.split("|").map((x) => x.trim());
      const mobile = normalizeMobile(mobRaw || "");
      const fb = rest.join(" | ").trim();
      if (name && mobile && fb) {
        const { timestamp } = getISTDate();
        const entry = {
          timestamp_ist: timestamp,
          chat_id: chatId,
          telegram_username: fromUser.username || "",
          name,
          mobile,
          feedback: fb,
        };
        await saveAndNotifyFeedback(token, env, entry);
        await tgApi(token, "sendMessage", {
          chat_id: chatId,
          text: "✅ Thank you! Your feedback has been saved.",
        });
        return;
      }
    }
    await startFeedbackFlow(token, env, chatId);
    return;
  }

  if (!text.startsWith("/") && (await handleFeedbackStep(token, env, chatId, fromUser.username, rawText))) {
    return;
  }

  if (env.BOT_KV) await env.BOT_KV.delete(`fb_state:${chatId}`);

  if (text.startsWith("/gujobs") || text === "gujobs" || text === "gujarat") {
    await sendJobCard(token, env, chatId, "guj", 0);
  } else if (text.startsWith("/gnrjobs") || text.startsWith("/gandhinagar") || text === "gandhinagar" || text === "gnr") {
    await sendJobCard(token, env, chatId, "gnr", 0);
  } else if (text.startsWith("/punejobs") || text === "pune" || text === "punejobs") {
    await sendJobCard(token, env, chatId, "pune", 0);
  } else if (text.startsWith("/blrjobs") || text.startsWith("/bangalore") || text === "bangalore" || text === "blr") {
    await sendJobCard(token, env, chatId, "blr", 0);
  } else if (text.startsWith("/hydjobs") || text.startsWith("/hyderabad") || text === "hyderabad" || text === "hyd") {
    await sendJobCard(token, env, chatId, "hyd", 0);
  } else if (text.startsWith("/mumjobs") || text.startsWith("/mumbai") || text === "mumbai" || text === "mum") {
    await sendJobCard(token, env, chatId, "mum", 0);
  } else if (text.startsWith("/jobs") || text === "jobs" || text.startsWith("/today") || text.startsWith("/all")) {
    await sendJobCard(token, env, chatId, "ahm", 0);
  } else {
    await sendMainMenu(token, chatId);
  }
}

async function handleCallback(token, env, cb) {
  const cbId = cb.id;
  const data = cb.data || "";
  const msg = cb.message || {};
  const chatId = msg.chat?.id;
  const msgId = msg.message_id;

  await recordStats(env, cb.from, chatId, data ? `btn:${data.split(":")[0]}` : "btn");

  try {
    await tgApi(token, "answerCallbackQuery", { callback_query_id: cbId });
  } catch {}
  if (!chatId) return;

  if (data === "menu") {
    await sendMainMenu(token, chatId);
  } else if (data === "today" || data.startsWith("all:")) {
    await sendJobCard(token, env, chatId, "ahm", 0, msgId);
  } else if (data === "feedback") {
    await startFeedbackFlow(token, env, chatId);
  } else if (data.startsWith("job:")) {
    const [, scope, idxStr] = data.split(":");
    await sendJobCard(token, env, chatId, scope, Number(idxStr) || 0, msgId);
  }
}

async function verifyToken(provided, expected) {
  if (!provided || !expected) return false;
  const encoder = new TextEncoder();
  const [providedHash, expectedHash] = await Promise.all([
    crypto.subtle.digest("SHA-256", encoder.encode(String(provided))),
    crypto.subtle.digest("SHA-256", encoder.encode(String(expected))),
  ]);
  return crypto.subtle.timingSafeEqual(providedHash, expectedHash);
}

function hexToBytes(hex) {
  const bytes = new Uint8Array(hex.length / 2);
  for (let i = 0; i < bytes.length; i++) {
    bytes[i] = parseInt(hex.slice(i * 2, i * 2 + 2), 16);
  }
  return bytes;
}

function bytesToHex(buf) {
  return [...new Uint8Array(buf)].map((b) => b.toString(16).padStart(2, "0")).join("");
}

function toBase64Url(str) {
  return btoa(unescape(encodeURIComponent(str))).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "");
}

function fromBase64Url(b64) {
  const pad = b64.replace(/-/g, "+").replace(/_/g, "/") + "===".slice((b64.length + 3) % 4);
  return decodeURIComponent(escape(atob(pad)));
}

async function hashPassword(password, saltHex) {
  const enc = new TextEncoder();
  const keyMat = await crypto.subtle.importKey("raw", enc.encode(password), "PBKDF2", false, ["deriveBits"]);
  const bits = await crypto.subtle.deriveBits(
    { name: "PBKDF2", salt: hexToBytes(saltHex), iterations: 100000, hash: "SHA-256" },
    keyMat,
    256
  );
  return bytesToHex(bits);
}

async function verifyPassword(password, saltHex, expectedHashHex) {
  if (!password || !saltHex || !expectedHashHex) return false;
  const computed = await hashPassword(password, saltHex);
  return verifyToken(computed, expectedHashHex);
}

async function signSessionToken(payloadObj, secret) {
  const body = toBase64Url(JSON.stringify(payloadObj));
  const enc = new TextEncoder();
  const key = await crypto.subtle.importKey(
    "raw",
    enc.encode(secret),
    { name: "HMAC", hash: "SHA-256" },
    false,
    ["sign"]
  );
  const sig = await crypto.subtle.sign("HMAC", key, enc.encode(body));
  return `${body}.${bytesToHex(sig)}`;
}

async function verifySessionToken(tokenStr, secret) {
  if (!tokenStr || !secret || !tokenStr.includes(".")) return null;
  const [body, sigHex] = tokenStr.split(".");
  if (!body || !sigHex || !/^[0-9a-f]+$/i.test(sigHex) || sigHex.length !== 64) return null;
  const enc = new TextEncoder();
  const key = await crypto.subtle.importKey(
    "raw",
    enc.encode(secret),
    { name: "HMAC", hash: "SHA-256" },
    false,
    ["verify"]
  );
  const ok = await crypto.subtle.verify("HMAC", key, hexToBytes(sigHex), enc.encode(body));
  if (!ok) return null;
  try {
    const data = JSON.parse(fromBase64Url(body));
    if (!data.exp || Date.now() > data.exp) return null;
    return data;
  } catch {
    return null;
  }
}

function getCookie(request, name) {
  const hdr = request.headers.get("Cookie") || "";
  for (const part of hdr.split(";")) {
    const idx = part.indexOf("=");
    if (idx === -1) continue;
    if (part.slice(0, idx).trim() === name) return part.slice(idx + 1).trim();
  }
  return "";
}

async function getAuthSession(request, url, env) {
  const rawKey = request.headers.get("Authorization")?.replace("Bearer ", "") || url.searchParams.get("key") || "";
  if (rawKey && (await verifyToken(rawKey, env.ADMIN_KEY))) {
    return { username: "sourabh", role: "owner", label: "Owner", keyParam: rawKey };
  }
  const sessCookie = getCookie(request, "itjobs_sess");
  if (sessCookie && env.ADMIN_KEY) {
    const data = await verifySessionToken(sessCookie, env.ADMIN_KEY);
    if (data) {
      return { username: data.u, role: data.role || "partner", label: data.label || "Partner", keyParam: "" };
    }
  }
  return null;
}

function authNavSuffix(session) {
  return session?.keyParam ? `?key=${encodeURIComponent(session.keyParam)}` : "";
}

function maskChatId(uid, role) {
  if (role === "owner") return String(uid);
  const s = String(uid);
  return s.length > 4 ? "***" + s.slice(-4) : "****";
}

function formatActionLabel(act) {
  const map = {
    "/start": "🏠 /start Menu",
    "/jobs": "📍 Ahmedabad",
    "/gnrjobs": "📍 Gandhinagar",
    "/gujobs": "🗺️ All Gujarat",
    "/punejobs": "📍 Pune",
    "/blrjobs": "📍 Bangalore",
    "/hydjobs": "📍 Hyderabad",
    "/mumjobs": "📍 Mumbai",
    "/feedback": "📝 Feedback",
    "btn:job": "🃏 Job Card Tap",
    "btn:menu": "🏠 Back to Menu",
    "btn:feedback": "📝 Feedback Btn",
    "btn:noop": "📄 Page Info",
    "text": "💬 Text Msg",
  };
  return map[act] || act;
}

const COMMON_DASHBOARD_CSS = `
*{box-sizing:border-box;margin:0;padding:0}
html,body{max-width:100%;overflow-x:hidden;background:#0f172a;color:#f1f5f9;font-family:'Segoe UI',sans-serif}
header{background:linear-gradient(90deg,#1e3a5f,#1e1b4b);padding:clamp(12px,3vw,18px) clamp(14px,4vw,28px);
  display:flex;align-items:center;justify-content:space-between;flex-wrap:wrap;gap:10px;border-bottom:1px solid #1e293b}
header h1{font-size:clamp(16px,3.6vw,19px);font-weight:700;line-height:1.3}
header span{font-size:12px;color:#94a3b8}
.hdr-right{display:flex;align-items:center;gap:8px;flex-wrap:wrap;max-width:100%}
.container{max-width:1180px;width:100%;margin:0 auto;padding:clamp(14px,3vw,24px) clamp(12px,3vw,18px)}
.cards{display:grid;grid-template-columns:repeat(auto-fit,minmax(min(138px,100%),1fr));gap:12px;margin-bottom:20px}
.card{background:#1e293b;border:1px solid #334155;border-radius:12px;padding:clamp(12px,2.5vw,18px);text-align:center;min-width:0}
.card .num{font-size:clamp(24px,5vw,32px);font-weight:800;color:#38bdf8;line-height:1.15}
.card .lbl{font-size:12.5px;color:#94a3b8;margin-top:5px}
.card .sub{font-size:11px;color:#64748b;margin-top:3px}
.filters{background:#1e293b;border:1px solid #334155;border-radius:12px;padding:12px 14px;margin-bottom:22px;
  display:flex;align-items:center;gap:10px;flex-wrap:wrap}
.filters label{font-size:12.5px;color:#cbd5e1;display:flex;align-items:center;gap:6px;min-width:0;max-width:100%}
select,input[type=text],button.go{padding:8px 10px;border-radius:8px;border:1px solid #475569;background:#0f172a;color:#f1f5f9;font-size:13px;min-width:0;max-width:100%}
input[type=text]{min-width:150px}
button.go{background:#2563eb;border-color:#2563eb;cursor:pointer;font-weight:600}
button.go:hover{background:#1d4ed8}
.reset-link{color:#94a3b8;font-size:12.5px;text-decoration:none;margin-left:auto}
.reset-link:hover{color:#f8fafc}
section{margin-bottom:26px}
h2{font-size:clamp(14.5px,3vw,16px);font-weight:600;color:#e2e8f0;margin-bottom:12px;border-left:3px solid #3b82f6;padding-left:10px;
  display:flex;align-items:center;justify-content:space-between;flex-wrap:wrap;gap:8px}
h2 small{font-size:12px;color:#94a3b8;font-weight:400}
.chips{display:flex;flex-wrap:wrap;gap:8px}
.chip{background:#1e293b;border:1px solid #334155;border-radius:10px;padding:7px 11px;display:flex;align-items:center;gap:8px;font-size:12.5px;max-width:100%}
.chip strong{background:#1d4ed8;color:#dbeafe;padding:2px 8px;border-radius:12px;font-size:11.5px}
.tbl-wrap{width:100%;max-width:100%;overflow-x:auto;-webkit-overflow-scrolling:touch;border-radius:10px;border:1px solid #1e293b}
table{width:100%;border-collapse:collapse;font-size:13px}
th{background:#1e293b;color:#94a3b8;padding:10px 12px;text-align:left;font-weight:600;white-space:nowrap}
td{padding:10px 12px;border-top:1px solid #1e293b;vertical-align:top}
tr:hover td{background:#1e293b55}
.badge{background:#1d4ed8;color:#bfdbfe;padding:3px 10px;border-radius:20px;font-size:12px;font-weight:600;display:inline-block}
.mini-pill{display:inline-block;background:#0f172a;border:1px solid #334155;color:#cbd5e1;padding:2px 8px;border-radius:6px;font-size:11.5px;margin:2px 3px 2px 0;white-space:nowrap}
.pill{background:#0f172a;border:1px solid #334155;color:#cbd5e1;padding:6px 10px;border-radius:8px;font-size:12px;text-decoration:none;font-weight:600;white-space:nowrap}
.pill.on{background:#065f46;border-color:#10b981;color:#d1fae5}
.user-tag{background:#312e81;color:#c7d2fe;padding:4px 10px;border-radius:14px;font-size:12px;font-weight:600;white-space:nowrap}
.logout{background:#dc2626;color:#fff;padding:6px 12px;border-radius:8px;font-size:12px;font-weight:600;text-decoration:none;white-space:nowrap}
.logout:hover{background:#b91c1c}
.btn-link{display:inline-block;background:#1d4ed8;color:#fff;padding:5px 10px;border-radius:6px;font-size:12px;text-decoration:none;margin-bottom:4px;white-space:nowrap}
.btn-link:hover{background:#2563eb}
.tag{padding:3px 9px;border-radius:16px;font-size:11.5px;font-weight:600;white-space:nowrap;display:inline-block}
.tag.new{background:#065f46;color:#a7f3d0}
.tag.rep{background:#78350f;color:#fde68a}
.errbox{background:#1e293b;border:1px solid #475569;border-radius:10px;padding:24px;text-align:center;color:#94a3b8}
code{color:#93c5fd;font-size:12px}
@media(max-width:640px){
  .filters{flex-direction:column;align-items:stretch}
  .filters label{width:100%;justify-content:space-between}
  .filters select,.filters input[type=text]{flex:1;min-width:0;width:100%}
  button.go{width:100%;padding:10px}
  .reset-link{margin-left:0;text-align:center;padding:4px 0}
  th,td{padding:8px 10px;font-size:12.5px}
}`;

function getAdminPortalPath(env) {
  const raw = String(env.ADMIN_PORTAL_PATH || "").trim();
  if (!raw) return "";
  return raw.startsWith("/") ? raw : `/${raw}`;
}

function renderLoginHtml(actionPath = "", nextPath = "/stats", errorMsg = "") {
  const safeNext = nextPath.startsWith("/") && !nextPath.startsWith("//") ? nextPath : "/stats";
  return `<!DOCTYPE html>
<html lang="en"><head><meta charset="UTF-8"><meta name="viewport" content="width=device-width,initial-scale=1">
<title>IT Jobs India Bot – Partner & Admin Login</title>
<style>
*{box-sizing:border-box;margin:0;padding:0}
body{min-height:100vh;display:flex;align-items:center;justify-content:center;max-width:100%;overflow-x:hidden;
  background:radial-gradient(circle at top,#1e3a5f 0%,#0f172a 70%);font-family:'Segoe UI',sans-serif;padding:16px}
.card{background:#1e293b;border:1px solid #334155;border-radius:18px;padding:clamp(24px,5vw,38px) clamp(18px,5vw,34px);
  max-width:400px;width:100%;box-shadow:0 24px 64px rgba(0,0,0,.55);text-align:center}
.icon{font-size:46px;margin-bottom:12px}
h1{color:#f8fafc;font-size:21px;font-weight:700;margin-bottom:6px}
.sub{color:#94a3b8;font-size:13.5px;margin-bottom:24px;line-height:1.45}
label{display:block;text-align:left;color:#cbd5e1;font-size:12.5px;font-weight:600;margin-bottom:6px}
input{width:100%;padding:12px 14px;border-radius:10px;border:1px solid #475569;
  background:#0f172a;color:#f8fafc;font-size:14.5px;outline:none;margin-bottom:16px}
input:focus{border-color:#3b82f6;box-shadow:0 0 0 3px rgba(59,130,246,.2)}
button{width:100%;padding:13px;border-radius:10px;border:none;
  background:linear-gradient(90deg,#2563eb,#7c3aed);color:#fff;font-size:15.5px;
  font-weight:600;cursor:pointer;transition:.2s}
button:hover{opacity:.92}
.err{background:#7f1d1d55;border:1px solid #ef4444;color:#fecaca;border-radius:8px;padding:10px 12px;font-size:13px;margin-bottom:16px}
.note{margin-top:20px;font-size:12px;color:#64748b;border-top:1px solid #334155;padding-top:14px}
</style></head><body>
<div class="card">
  <div class="icon">🤖</div>
  <h1>IT Jobs India Analytics Portal</h1>
  <p class="sub">Sign in with your assigned Partner or Admin credentials to view live user stats &amp; daily job archives.</p>
  ${errorMsg ? `<div class="err">${escHtml(errorMsg)}</div>` : ""}
  <form method="POST" action="${escHtml(actionPath)}">
    <input type="hidden" name="next" value="${escHtml(safeNext)}">
    <label for="u">Username</label>
    <input type="text" id="u" name="username" placeholder="Enter username" autocomplete="username" required>
    <label for="p">Password</label>
    <input type="password" id="p" name="password" placeholder="Enter password" autocomplete="current-password" required>
    <button type="submit">🔓 Sign In</button>
  </form>
  <div class="note">🔒 Private Partner &amp; Admin Portal · Restricted Access.</div>
</div>
</body></html>`;
}

// ── Student Portal Helpers & Views (Phase 1 Web View) ────────────────────────
function getStudentSecret(env) {
  return env.STUDENT_SESSION_SECRET || env.ADMIN_KEY || "";
}

function buildCookieAttr(url, maxAge) {
  const sec = url.protocol === "https:" ? "; Secure" : "";
  return `Path=/; HttpOnly${sec}; SameSite=Lax; Max-Age=${maxAge}`;
}

function studentHtmlResponse(html, status = 200, extraHeaders = {}) {
  return new Response(html, {
    status,
    headers: {
      "Content-Type": "text/html;charset=UTF-8",
      "Referrer-Policy": "strict-origin-when-cross-origin",
      "Permissions-Policy": "geolocation=(), camera=(), microphone=(), accelerometer=()",
      "X-Content-Type-Options": "nosniff",
      ...extraHeaders,
    },
  });
}

async function ensureStudentTable(env) {
  if (!env.DB) return;
  await env.DB.prepare(
    `CREATE TABLE IF NOT EXISTS student_accounts (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      google_sub TEXT UNIQUE,
      email TEXT NOT NULL UNIQUE,
      full_name TEXT NOT NULL DEFAULT '',
      avatar_url TEXT NOT NULL DEFAULT '',
      telegram_chat_id TEXT NOT NULL DEFAULT '',
      target_city TEXT NOT NULL DEFAULT 'ahm',
      plan TEXT NOT NULL DEFAULT 'free',
      ats_credits_left INTEGER NOT NULL DEFAULT 1,
      created_at_ist TEXT NOT NULL,
      last_login_ist TEXT NOT NULL
    )`
  ).run();
}

async function getStudentSession(request, env) {
  const secret = getStudentSecret(env);
  const raw = getCookie(request, "itjobs_student");
  if (!secret || !raw) return null;
  const payload = await verifySessionToken(raw, secret);
  if (!payload || !payload.email) return null;
  if (env.DB) {
    try {
      await ensureStudentTable(env);
      const row = await env.DB.prepare(
        "SELECT id, google_sub, email, full_name, avatar_url, telegram_chat_id, target_city, plan, ats_credits_left, created_at_ist, last_login_ist FROM student_accounts WHERE email = ?"
      )
        .bind(payload.email)
        .first();
      if (row) return row;
    } catch {
      return null;
    }
  }
  return {
    email: payload.email,
    full_name: payload.name || "Student",
    avatar_url: "",
    telegram_chat_id: "",
    target_city: "ahm",
    plan: "free",
    ats_credits_left: 1,
    created_at_ist: "",
    last_login_ist: "",
  };
}

const STUDENT_PORTAL_CSS = `
:root{
  color-scheme:light dark;
  --bg:#f4f7fb;--surface:#ffffff;--surface-alt:#f8fafc;--border:#e2e8f0;
  --text:#121224;--muted:#475569;--brand:#275df5;--brand-hover:#1d4ed8;
  --brand-soft:#eff6ff;--brand-text:#ffffff;--accent:#275df5;--coral:#f05537;
  --ok-bg:#dcfce7;--ok-fg:#166534;--warn-bg:#fef3c7;--warn-fg:#92400e;--err-bg:#fee2e2;--err-fg:#991b1b;
  --hero-grad:radial-gradient(circle at 12% 10%, rgba(39,93,245,.11), transparent 52%), radial-gradient(circle at 88% 12%, rgba(240,85,55,.09), transparent 46%);
}
@media(prefers-color-scheme:dark){
  :root{
    --bg:#090f1e;--surface:#111b31;--surface-alt:#0d1629;--border:#24334d;
    --text:#f1f5f9;--muted:#94a3b8;--brand:#3b82f6;--brand-hover:#60a5fa;
    --brand-soft:#172554;--brand-text:#ffffff;--accent:#60a5fa;--coral:#fb7185;
    --ok-bg:#064e3b;--ok-fg:#a7f3d0;--warn-bg:#451a03;--warn-fg:#fde68a;--err-bg:#450a0a;--err-fg:#fecaca;
    --hero-grad:radial-gradient(circle at 12% 10%, rgba(59,130,246,.16), transparent 52%), radial-gradient(circle at 88% 12%, rgba(251,113,133,.10), transparent 46%);
  }
}
@supports(color:light-dark(white,black)){
  :root{
    --bg:light-dark(#f4f7fb,#090f1e);
    --surface:light-dark(#ffffff,#111b31);
    --surface-alt:light-dark(#f8fafc,#0d1629);
    --border:light-dark(#e2e8f0,#24334d);
    --text:light-dark(#121224,#f1f5f9);
    --muted:light-dark(#475569,#94a3b8);
    --brand:light-dark(#275df5,#3b82f6);
    --brand-hover:light-dark(#1d4ed8,#60a5fa);
    --brand-soft:light-dark(#eff6ff,#172554);
    --accent:light-dark(#275df5,#60a5fa);
  }
}
*{box-sizing:border-box;margin:0;padding:0}
html,body{min-block-size:100dvh;inline-size:100%;max-inline-size:100%;overflow-x:hidden;background:var(--bg);color:var(--text);
  font-family:'Segoe UI',system-ui,-apple-system,sans-serif;line-height:1.5;accent-color:var(--brand)}
.topbar{position:sticky;inset-block-start:0;z-index:20;display:flex;align-items:safe center;justify-content:space-between;flex-wrap:wrap;gap:12px;
  padding-block:12px;padding-inline:clamp(14px,4vw,32px);background:var(--surface);border-bottom:1px solid var(--border)}
.brand{display:flex;align-items:center;gap:10px;font-weight:800;font-size:clamp(1rem,0.9rem + 0.6vw,1.25rem);color:var(--text);text-decoration:none}
.brand-mark{display:inline-grid;place-items:center;inline-size:32px;block-size:32px;border-radius:9px;background:var(--brand);color:#fff;font-size:17px}
.nav-actions{display:flex;align-items:center;gap:8px;flex-wrap:wrap;flex-wrap:balance}
.nav-pill{display:inline-flex;align-items:center;gap:6px;padding:7px 13px;border-radius:999px;
  border:1px solid var(--border);background:var(--surface-alt);color:var(--text);font-size:13px;font-weight:600;text-decoration:none}
.nav-pill.cta{background:var(--brand);border-color:var(--brand);color:#fff}
.nav-pill:hover{border-color:var(--accent)}
.hero-band{background-image:var(--hero-grad);padding-block:clamp(22px,4vw,46px);padding-inline:clamp(14px,3.5vw,24px);border-bottom:1px solid var(--border)}
.wrap{max-inline-size:1120px;inline-size:100%;margin-inline:auto}
.hero-grid{display:grid;grid-template-columns:1fr;gap:clamp(20px,4vw,38px);align-items:start}
@media(min-width:860px){.hero-grid{grid-template-columns:minmax(0,1.18fr) minmax(0,0.88fr)}}
.hero-copy{min-inline-size:0;padding-block-start:clamp(2px,1vw,10px)}
.eyebrow{display:inline-flex;align-items:center;gap:7px;padding:5px 13px;border-radius:999px;font-size:12.5px;font-weight:700;
  background:var(--brand-soft);color:var(--accent);border:1px solid var(--border);margin-block-end:14px}
.hero-copy h1{font-size:clamp(1.6rem,1.1rem + 2.2vw,2.5rem);font-weight:800;line-height:1.18;letter-spacing:-.02em;margin-block-end:12px}
.hero-copy h1 span{color:var(--brand)}
.hero-lead{font-size:clamp(.95rem,.9rem + .25vw,1.08rem);color:var(--muted);max-inline-size:54ch;margin-block-end:20px}
.hub-box{background:var(--surface);border:1px solid var(--border);border-radius:16px;padding:14px 16px;box-shadow:0 8px 24px rgba(15,23,42,.06);margin-block-end:18px}
.hub-title{font-size:12px;font-weight:700;text-transform:uppercase;letter-spacing:.05em;color:var(--muted);margin-block-end:10px}
.pill-row{display:flex;flex-wrap:wrap;flex-wrap:balance;gap:8px}
.hub-pill{display:inline-flex;align-items:center;gap:5px;padding:6px 12px;border-radius:999px;font-size:12.5px;font-weight:600;
  background:var(--surface-alt);border:1px solid var(--border);color:var(--text)}
.trust-strip{display:grid;grid-template-columns:repeat(3,minmax(0,1fr));gap:10px}
.trust-stat{background:var(--surface);border:1px solid var(--border);border-radius:12px;padding:11px 12px}
.trust-stat strong{display:block;font-size:clamp(1rem,.9rem + .5vw,1.3rem);color:var(--brand);font-weight:800}
.trust-stat span{font-size:12px;color:var(--muted)}
.auth-shell{min-inline-size:0;background:var(--surface);border:1px solid var(--border);border-radius:20px;
  padding:clamp(20px,4vw,30px);box-shadow:0 18px 46px rgba(15,23,42,.12)}
.pill-badge{display:inline-block;padding:4px 11px;border-radius:999px;font-size:12px;font-weight:700;background:var(--ok-bg);color:var(--ok-fg);margin-block-end:10px}
.auth-shell h2{font-size:clamp(1.2rem,1rem + .8vw,1.45rem);font-weight:800;margin-block-end:5px}
.sub{color:var(--muted);font-size:13.5px;margin-block-end:16px}
.alert{border-radius:10px;padding:11px 13px;font-size:13px;margin-block-end:14px;border:1px solid transparent}
.alert.err{background:var(--err-bg);color:var(--err-fg);border-color:currentColor}
.alert.warn{background:var(--warn-bg);color:var(--warn-fg);border-color:currentColor}
.alert.ok{background:var(--ok-bg);color:var(--ok-fg);border-color:currentColor}
.field{margin-block-end:14px}
label{display:block;font-size:13px;font-weight:600;margin-block-end:6px;color:var(--text)}
input[type=email],input[type=text],select{inline-size:100%;padding:12px 13px;border-radius:10px;border:1px solid var(--border);
  background:var(--surface-alt);color:var(--text);font-size:15px}
input:focus,select:focus{outline:2px solid var(--accent);outline-offset:1px}
.privacy-aside{font-size:12px;color:var(--muted);margin-block-start:6px}
.btn-google{inline-size:100%;display:flex;align-items:center;justify-content:center;gap:10px;padding:13px 16px;
  border-radius:999px;border:1px solid #cbd5e1;background:#ffffff;color:#1e293b;
  font-size:15px;font-weight:700;cursor:pointer;box-shadow:0 3px 10px rgba(15,23,42,.08);transition:.15s}
.btn-google:hover{background:#f8fafc;border-color:#94a3b8}
.btn-google:focus-visible,.btn-primary:focus-visible{outline:3px solid var(--accent);outline-offset:2px}
.unlock-list{list-style:none;margin-block-start:16px;padding-block-start:14px;border-top:1px solid var(--border);display:grid;gap:7px;font-size:13px;color:var(--muted)}
.unlock-list li strong{color:var(--text)}
.btn-primary{inline-size:100%;padding:12px 16px;border-radius:999px;border:none;background:var(--brand);
  color:var(--brand-text);font-size:14.5px;font-weight:700;cursor:pointer}
.btn-primary:hover{background:var(--brand-hover)}
.btn-danger{padding:8px 14px;border-radius:8px;border:1px solid #ef4444;background:transparent;color:#ef4444;font-size:13px;font-weight:600;cursor:pointer}
.btn-danger:hover{background:#ef4444;color:#fff}
details.setup{margin-block-start:14px;border:1px dashed var(--border);border-radius:10px;padding:10px 12px;background:var(--surface-alt)}
details.setup summary{cursor:pointer;font-size:12.5px;font-weight:700;color:var(--accent)}
details.setup p,details.setup code{font-size:12px;color:var(--muted);word-break:break-all}
.sec-block{padding-block:clamp(22px,4vw,36px);padding-inline:clamp(14px,3.5vw,24px)}
.sec-head{display:flex;align-items:baseline;justify-content:space-between;flex-wrap:wrap;gap:8px;margin-block-end:16px}
.sec-head h2{font-size:clamp(1.1rem,1rem + .6vw,1.35rem);font-weight:800}
.sec-head span{font-size:13px;color:var(--muted)}
.perks{display:grid;grid-template-columns:repeat(auto-fit,minmax(min(220px,100%),1fr));gap:14px}
.perk{grid-row:span 2;display:grid;grid-template-rows:auto 1fr;grid-template-rows:subgrid;gap:6px;
  background:var(--surface);border:1px solid var(--border);border-radius:16px;padding:18px;box-shadow:0 4px 16px rgba(15,23,42,.04)}
.perk h3{font-size:15px;font-weight:700}
.perk p{font-size:13px;color:var(--muted)}
.dash-grid{display:grid;grid-template-columns:repeat(auto-fit,minmax(min(280px,100%),1fr));gap:16px;margin-block-start:18px}
.panel{background:var(--surface);border:1px solid var(--border);border-radius:16px;padding:20px}
.panel h2{font-size:16px;font-weight:700;margin-block-end:10px}
.profile-row{display:flex;align-items:center;gap:14px;flex-wrap:wrap;margin-block-end:14px}
.avatar{inline-size:52px;block-size:52px;border-radius:50%;object-fit:cover;border:2px solid var(--accent);background:var(--surface-alt);
  display:flex;align-items:center;justify-content:center;font-weight:800;font-size:20px;color:var(--accent)}
.meta-list{list-style:none;display:grid;gap:8px;font-size:13.5px;color:var(--muted)}
.meta-list strong{color:var(--text)}
.footer-note{text-align:center;padding:20px 14px 28px;font-size:12px;color:var(--muted);border-top:1px solid var(--border)}`;

function renderStudentAuthHtml(origin, { oauthConfigured, errorCode = "", setupHint = false }) {
  const callbackUri = `${origin}/student/auth/callback`;
  const errorMap = {
    oauth_not_configured: "Google Sign-In is waiting for GOOGLE_CLIENT_ID & GOOGLE_CLIENT_SECRET configuration on this Worker.",
    state_mismatch: "Sign-in session expired or could not be verified. Please click Continue with Google again.",
    cancelled: "Google sign-in was cancelled. You can retry anytime below.",
    token_failed: "Could not complete Google token verification. Please retry.",
    unverified_email: "Only verified Google / Gmail email addresses can register.",
    account_deleted: "Your student account and saved profile have been permanently deleted.",
    db_missing: "Student database binding is not configured yet.",
  };
  const noticeMsg = errorMap[errorCode] || "";
  const isOkNotice = errorCode === "account_deleted";

  return `<!DOCTYPE html>
<html lang="en"><head>
<meta charset="UTF-8">
<meta name="viewport" content="width=device-width,initial-scale=1">
<meta name="color-scheme" content="light dark">
<title>IT Jobs India – Fresher Career Hub &amp; Student Gmail Sign Up</title>
<style>${STUDENT_PORTAL_CSS}</style>
</head><body>
<header class="topbar">
  <a class="brand" href="/"><span class="brand-mark" aria-hidden="true">💼</span><span>IT Jobs India</span></a>
  <nav class="nav-actions" aria-label="Student Navigation">
    <a class="nav-pill" href="#prep-modules">Prep Suite</a>
    <a class="nav-pill cta" href="https://t.me/TrendingITjobsbot" target="_blank" rel="noopener">🤖 Telegram Job Bot</a>
  </nav>
</header>

<section class="hero-band">
  <div class="wrap hero-grid">
    <div class="hero-copy">
      <div class="eyebrow">✅ 0–2 Yrs Fresher &amp; Trainee Portal · Live Verified Daily</div>
      <h1>Find your first <span>IT job</span> &amp; build a recruiter-ready profile</h1>
      <p class="hero-lead">Verified fresher openings across Gujarat &amp; top Indian tech hubs — pulled live from company career pages, LinkedIn, and Unstop with zero fake links.</p>

      <div class="hub-box">
        <div class="hub-title">7 Daily Verified Tech Hubs</div>
        <div class="pill-row">
          <span class="hub-pill">📍 Ahmedabad</span>
          <span class="hub-pill">🏛️ Gandhinagar</span>
          <span class="hub-pill">🗺️ All Gujarat</span>
          <span class="hub-pill">💻 Pune</span>
          <span class="hub-pill">🚀 Bangalore</span>
          <span class="hub-pill">🌐 Hyderabad</span>
          <span class="hub-pill">🏙️ Mumbai</span>
        </div>
      </div>

      <div class="trust-strip" aria-label="Platform highlights">
        <div class="trust-stat"><strong>149+</strong><span>Verified Gujarat Companies</span></div>
        <div class="trust-stat"><strong>0–2 Yrs</strong><span>Strict Fresher Filter</span></div>
        <div class="trust-stat"><strong>Free</strong><span>Student Launch Access</span></div>
      </div>
    </div>

    <section class="auth-shell" aria-labelledby="signup-title">
      <span class="pill-badge">Student Account · 1 Gmail = 1 Profile</span>
      <h2 id="signup-title">Sign up with your Gmail</h2>
      <p class="sub">Save preferred job cities, track roadmaps, and unlock your monthly ATS resume credit.</p>

      ${noticeMsg ? `<div class="alert ${isOkNotice ? "ok" : "err"}" role="status">${escHtml(noticeMsg)}</div>` : ""}
      ${!oauthConfigured && !noticeMsg ? `<div class="alert warn" role="status">⚙️ Google OAuth keys are pending in Worker secrets — UI preview active.</div>` : ""}

      <form method="GET" action="/student/auth/google">
        <div class="field">
          <label for="gmail-hint">Your Gmail Address (optional quick-select)</label>
          <input type="email" id="gmail-hint" name="login_hint" placeholder="studentname@gmail.com"
            autocomplete="username" spellcheck="false" enterkeyhint="done" inputmode="email">
          <aside class="privacy-aside">🔒 Verified via Google OAuth only. Prevents duplicate accounts and protects your free credits.</aside>
        </div>
        <button type="submit" class="btn-google">
          <svg width="20" height="20" viewBox="0 0 24 24" aria-hidden="true">
            <path fill="#4285F4" d="M23.745 12.27c0-.7-.06-1.4-.19-2.07H12v4.51h6.6c-.29 1.52-1.14 2.82-2.4 3.68v3.05h3.88c2.27-2.09 3.665-5.17 3.665-9.17Z"/>
            <path fill="#34A853" d="M12 24c3.24 0 5.95-1.08 7.93-2.91l-3.88-3.05c-1.08.72-2.45 1.16-4.05 1.16-3.12 0-5.77-2.11-6.72-4.96H1.29v3.14C3.26 21.3 7.31 24 12 24Z"/>
            <path fill="#FBBC05" d="M5.28 14.24c-.24-.72-.38-1.49-.38-2.24s.14-1.52.38-2.24V6.62H1.29C.47 8.24 0 10.06 0 12s.47 3.76 1.29 5.38l3.99-3.14Z"/>
            <path fill="#EA4335" d="M12 4.75c1.77 0 3.35.61 4.6 1.8l3.42-3.42C17.95 1.19 15.24 0 12 0 7.31 0 3.26 2.7 1.29 6.62l3.99 3.14c.95-2.85 3.6-4.96 6.72-4.96Z"/>
          </svg>
          <span>Continue with Google (Gmail)</span>
        </button>
      </form>

      <ul class="unlock-list">
        <li>✅ <strong>Daily Alerts:</strong> Direct company &amp; LinkedIn Apply links</li>
        <li>✅ <strong>Role Roadmaps:</strong> AI/ML, Python, Full Stack, QA paths</li>
        <li>✅ <strong>ATS Resume Check:</strong> 1 free tailored check per month</li>
      </ul>

      ${(!oauthConfigured || setupHint) ? `
      <details class="setup"${setupHint ? " open" : ""}>
        <summary>Admin Setup: Connect Google Cloud OAuth</summary>
        <div style="margin-top:8px;display:grid;gap:6px">
          <p>Authorized Redirect URI:<br><code>${escHtml(callbackUri)}</code></p>
          <p>Run: <code>npx wrangler secret put GOOGLE_CLIENT_ID</code> &amp; <code>GOOGLE_CLIENT_SECRET</code></p>
        </div>
      </details>` : ""}
    </section>
  </div>
</section>

<main class="wrap sec-block" id="prep-modules">
  <div class="sec-head">
    <h2>Popular Fresher Roles &amp; Prep Suite</h2>
    <span>Built for 2025–2027 IT graduates &amp; trainees</span>
  </div>
  <div class="pill-row" style="margin-block-end:22px">
    <span class="hub-pill">🤖 AI / ML Trainee</span>
    <span class="hub-pill">🐍 Python Developer</span>
    <span class="hub-pill">⚛️ Full Stack / React</span>
    <span class="hub-pill">📱 Flutter Developer</span>
    <span class="hub-pill">🧪 QA / Software Testing</span>
    <span class="hub-pill">🎨 UI / UX Designer</span>
  </div>

  <section aria-label="Included Student Modules" class="perks">
    <article class="perk">
      <h3>🗺️ Role Roadmaps (Phase 1)</h3>
      <p>Step-by-step skill paths matched directly to today's active fresher openings.</p>
    </article>
    <article class="perk">
      <h3>📄 ATS Resume Builder (Phase 2)</h3>
      <p>1 free tailored ATS-friendly PDF resume check per month for verified Gmail users.</p>
    </article>
    <article class="perk">
      <h3>📝 MCQ Mock Tests (Phase 3)</h3>
      <p>Python, AI/ML, Web &amp; SQL practice quizzes with instant score and weak-topic insights.</p>
    </article>
    <article class="perk">
      <h3>📚 Study Cheat Sheets (Phase 4)</h3>
      <p>Concise interview Q&amp;A notes curated specifically for 0–2 yr IT interviews.</p>
    </article>
  </section>
</main>
<footer class="footer-note">Developed by Sourabh Dattalkar · AI/ML Trainer &amp; Python Developer</footer>
</body></html>`;
}

function renderStudentDashboardHtml(student, savedMsg = "") {
  const initial = (student.full_name || student.email || "S").trim().charAt(0).toUpperCase();
  const avatarHtml = student.avatar_url
    ? `<img class="avatar" src="${escHtml(student.avatar_url)}" alt="">`
    : `<div class="avatar" aria-hidden="true">${escHtml(initial)}</div>`;
  const cityOptions = Object.entries(SCOPES)
    .map(([k, v]) => `<option value="${escHtml(k)}"${student.target_city === k ? " selected" : ""}>${escHtml(v.label)}</option>`)
    .join("");

  return `<!DOCTYPE html>
<html lang="en"><head>
<meta charset="UTF-8">
<meta name="viewport" content="width=device-width,initial-scale=1">
<meta name="color-scheme" content="light dark">
<title>Student Workspace – ${escHtml(student.full_name || student.email)}</title>
<style>${STUDENT_PORTAL_CSS}</style>
</head><body>
<header class="topbar">
  <a class="brand" href="/student">🎓 IT Jobs India <span style="font-weight:500;color:var(--muted)">· Student Workspace</span></a>
  <nav class="nav-actions" aria-label="Student Account">
    <span class="nav-pill">✅ ${escHtml(student.email)}</span>
    <a class="nav-pill" href="https://t.me/TrendingITjobsbot" target="_blank" rel="noopener">🤖 Open Telegram Bot</a>
    <a class="nav-pill" href="/student/logout">Sign out</a>
  </nav>
</header>

<main class="wrap">
  ${savedMsg ? `<div class="alert ok" role="status">${escHtml(savedMsg)}</div>` : ""}

  <section class="panel" aria-labelledby="welcome-heading">
    <div class="profile-row">
      ${avatarHtml}
      <div>
        <h1 id="welcome-heading" style="font-size:clamp(18px,3.8vw,22px)">Welcome, ${escHtml(student.full_name || "Student")}!</h1>
        <p style="font-size:13.5px;color:var(--muted)">Verified Gmail account active · Free Launch Tier</p>
      </div>
    </div>
    <ul class="meta-list">
      <li><strong>Gmail:</strong> ${escHtml(student.email)}</li>
      <li><strong>Telegram Link:</strong> ${student.telegram_chat_id ? `✅ Linked (<code>${escHtml(student.telegram_chat_id)}</code>)` : "⏳ Pending (will link via /portal in Telegram when bot opens)"}</li>
      <li><strong>ATS Resume Credits:</strong> ${Number(student.ats_credits_left ?? 1)} available this month (Phase 2)</li>
    </ul>
  </section>

  <div class="dash-grid">
    <section class="panel" aria-labelledby="profile-heading">
      <h2 id="profile-heading">Your Preferences</h2>
      <form method="POST" action="/student/profile">
        <div class="field">
          <label for="full-name">Full Name</label>
          <input type="text" id="full-name" name="full_name" value="${escHtml(student.full_name || "")}"
            autocomplete="name" enterkeyhint="next" required>
        </div>
        <div class="field">
          <label for="target-city">Preferred Job City</label>
          <select id="target-city" name="target_city">${cityOptions}</select>
        </div>
        <button type="submit" class="btn-primary">Save Profile</button>
      </form>
    </section>

    <section class="panel" aria-labelledby="next-heading">
      <h2 id="next-heading">Upcoming Student Modules</h2>
      <ul class="meta-list">
        <li>🗺️ <strong>Phase 1:</strong> Role Roadmaps — Building next</li>
        <li>📄 <strong>Phase 2:</strong> ATS Resume Builder (1/month)</li>
        <li>📝 <strong>Phase 3:</strong> MCQ Practice Tests</li>
        <li>📚 <strong>Phase 4:</strong> Interview Study Material</li>
      </ul>
      <details class="setup" style="margin-top:16px">
        <summary style="color:#ef4444">Account &amp; Privacy Controls</summary>
        <p style="margin:8px 0">You can permanently erase your student account from our database at any time.</p>
        <form method="POST" action="/student/delete">
          <button type="submit" class="btn-danger">Delete My Account</button>
        </form>
      </details>
    </section>
  </div>
  <p class="footer-note">Developed by Sourabh Dattalkar · AI/ML Trainer &amp; Python Developer</p>
</main>
</body></html>`;
}

function parseJobDetails(rawBlock) {
  const company = (rawBlock.match(/^🏢\s*Company:\s*(.+)$/m) || [])[1]?.trim() || extractCompanyLine(rawBlock);
  const location = (rawBlock.match(/^📍\s*Location:\s*(.+)$/m) || [])[1]?.trim() || "—";
  const type = (rawBlock.match(/^💼\s*Type:\s*(.+)$/m) || [])[1]?.trim() || "—";
  const duration = (rawBlock.match(/^⏳\s*Duration:\s*(.+)$/m) || [])[1]?.trim() || "—";
  const applyUrl = extractApplyUrl(rawBlock);
  const email = (rawBlock.match(/^📧\s*Direct Email:\s*(.+)$/m) || [])[1]?.trim() || "";

  const positions = [];
  const posSection = rawBlock.match(/🔹\s*Open Positions:\s*\r?\n([\s\S]*?)(?:\r?\n\r?\n|\r?\n🌟|\r?\n⚡|\r?\n📩|$)/);
  if (posSection) {
    for (const line of posSection[1].split(/\r?\n/)) {
      const cleaned = line.replace(/^\s*[\*\-•]\s*/, "").trim();
      if (cleaned) positions.push(cleaned);
    }
  }
  return { company, location, type, duration, positions, applyUrl, email };
}

async function fetchJobsArchive(env, selectedDate = "all", selectedScope = "all") {
  const owner = env.GITHUB_OWNER || "sourabhdattalkar";
  const repo = env.GITHUB_REPO || "it-jobs-alert";
  const branch = env.GITHUB_BRANCH || "main";

  const apiUrl = `https://api.github.com/repos/${owner}/${repo}/contents/daily_jobs?ref=${branch}`;
  const listRes = await fetch(apiUrl, {
    headers: { "User-Agent": "it-jobs-gujarat-worker" },
    cf: { cacheTtl: 60 },
  });
  if (!listRes.ok) return { dates: [], entries: [], error: `GitHub API returned ${listRes.status}` };

  const files = await listRes.json();
  const entriesMeta = [];
  for (const f of files) {
    for (const [scopeKey, cfg] of Object.entries(SCOPES)) {
      const m = f.name.match(new RegExp(`^${cfg.prefix}(\\d{4}-\\d{2}-\\d{2})\\.md$`));
      if (m) {
        entriesMeta.push({ date: m[1], scope: scopeKey, label: cfg.label, name: f.name, url: f.download_url });
      }
    }
  }

  const allDates = [...new Set(entriesMeta.map((e) => e.date))].sort((a, b) => b.localeCompare(a));
  const filteredMeta = entriesMeta
    .filter((e) => (selectedDate === "all" || e.date === selectedDate) && (selectedScope === "all" || e.scope === selectedScope))
    .sort((a, b) => b.date.localeCompare(a.date) || a.scope.localeCompare(b.scope))
    .slice(0, 30);

  const fetched = await Promise.all(
    filteredMeta.map(async (meta) => {
      const res = await fetch(meta.url, { cf: { cacheTtl: 60 } });
      if (!res.ok) return { ...meta, jobs: [] };
      const text = await res.text();
      const blocks = parseJobs(text);
      return { ...meta, jobs: blocks.map(parseJobDetails) };
    })
  );

  // Track company names across older dates in chronological order to tag New vs Repeated
  const chronological = [...fetched].sort((a, b) => a.date.localeCompare(b.date));
  const seenByScope = Object.fromEntries(Object.keys(SCOPES).map((k) => [k, new Set()]));
  for (const item of chronological) {
    const seen = seenByScope[item.scope];
    for (const job of item.jobs) {
      const norm = job.company.split("(")[0].trim().toLowerCase();
      job.isRepeat = seen.has(norm);
    }
    for (const job of item.jobs) {
      const norm = job.company.split("(")[0].trim().toLowerCase();
      seen.add(norm);
    }
  }

  return { dates: allDates, entries: fetched, error: null };
}

export default {
  async fetch(request, env, ctx) {
    try {
      const url = new URL(request.url);

      if (request.method === "GET" && url.pathname === "/health") {
        return Response.json({ ok: true, mode: "cloudflare-worker", kv: Boolean(env.BOT_KV), d1: Boolean(env.DB) });
      }

      // Laptop-only admin stats endpoint (hidden from Telegram bot)
      if (request.method === "GET" && url.pathname === "/admin/stats") {
        const auth = request.headers.get("Authorization")?.replace("Bearer ", "") || url.searchParams.get("key");
        if (!(await verifyToken(auth, env.ADMIN_KEY))) {
          return Response.json({ error: "Unauthorized" }, { status: 401 });
        }
        if (!env.DB && !env.BOT_KV) {
          return Response.json({ error: "Database binding not configured" }, { status: 500 });
        }
        const { stats, feedback } = await loadStatsAndFeedback(env);
        return Response.json({ stats, feedback });
      }

      // One-time KV -> D1 migration endpoint (admin-key protected)
      if (request.method === "POST" && url.pathname === "/admin/migrate-kv") {
        const auth = request.headers.get("Authorization")?.replace("Bearer ", "") || url.searchParams.get("key");
        if (!(await verifyToken(auth, env.ADMIN_KEY))) {
          return Response.json({ error: "Unauthorized" }, { status: 401 });
        }
        const result = await migrateKvToD1(env);
        return Response.json({ ok: true, ...result });
      }

      // Owner-only endpoint to create/update separate partner logins anytime
      if (request.method === "POST" && url.pathname === "/admin/portal-users") {
        const auth = request.headers.get("Authorization")?.replace("Bearer ", "") || url.searchParams.get("key");
        if (!(await verifyToken(auth, env.ADMIN_KEY))) {
          return Response.json({ error: "Unauthorized" }, { status: 401 });
        }
        if (!env.DB) return Response.json({ error: "D1 DB not configured" }, { status: 500 });
        const body = await request.json();
        const uname = String(body.username || "").trim().toLowerCase();
        const pwd = String(body.password || "");
        const role = body.role === "owner" ? "owner" : "partner";
        const label = String(body.label || "Brand Collaboration Partner").trim();
        if (!/^[a-z0-9_.-]{3,32}$/.test(uname) || pwd.length < 8) {
          return Response.json({ error: "Invalid username (3-32 alnum) or password (min 8 chars)" }, { status: 400 });
        }
        const saltBytes = crypto.getRandomValues(new Uint8Array(16));
        const saltHex = bytesToHex(saltBytes);
        const pwdHash = await hashPassword(pwd, saltHex);
        const { timestamp } = getISTDate();
        await env.DB.prepare(
          `INSERT INTO portal_users (username, salt, password_hash, role, label, created_at)
           VALUES (?, ?, ?, ?, ?, ?)
           ON CONFLICT(username) DO UPDATE SET salt=excluded.salt, password_hash=excluded.password_hash, role=excluded.role, label=excluded.label`
        )
          .bind(uname, saltHex, pwdHash, role, label, timestamp)
          .run();
        return Response.json({ ok: true, username: uname, role, label });
      }

      if (request.method === "POST" && (url.pathname === "/webhook" || url.pathname === "/")) {
        if (env.WEBHOOK_SECRET) {
          const hdr = request.headers.get("X-Telegram-Bot-Api-Secret-Token");
          if (!(await verifyToken(hdr, env.WEBHOOK_SECRET))) {
            return new Response("Forbidden", { status: 403 });
          }
        }
        const update = await request.json();
        const token = env.BOT_TOKEN;
        if (!token) return new Response("BOT_TOKEN missing", { status: 500 });

        const work = async () => {
          try {
            if (update.message) await handleMessage(token, env, update.message);
            else if (update.callback_query) await handleCallback(token, env, update.callback_query);
          } catch (err) {
            console.error(JSON.stringify({
              message: "webhook update failed",
              error: err instanceof Error ? err.message : String(err),
            }));
          }
        };
        ctx.waitUntil(work());
        return new Response("OK");
      }

      const adminPortalPath = getAdminPortalPath(env);

      // ── GET & POST ${adminPortalPath} — Secret Partner & Admin Login ───────
      if (adminPortalPath && request.method === "GET" && url.pathname === adminPortalPath) {
        const session = await getAuthSession(request, url, env);
        const nextUrl = url.searchParams.get("next") || "/stats";
        const safeNext = nextUrl.startsWith("/") && !nextUrl.startsWith("//") ? nextUrl : "/stats";
        if (session) {
          return new Response(null, {
            status: 302,
            headers: { Location: `${safeNext}${authNavSuffix(session)}` },
          });
        }
        const errMsg = url.searchParams.get("err") ? "Invalid username or password. Please try again." : "";
        return new Response(renderLoginHtml(adminPortalPath, safeNext, errMsg), {
          status: 200,
          headers: { "Content-Type": "text/html;charset=UTF-8" },
        });
      }

      if (adminPortalPath && request.method === "POST" && url.pathname === adminPortalPath) {
        const form = await request.formData();
        const uname = String(form.get("username") || "").trim().toLowerCase();
        const pwd = String(form.get("password") || "");
        const rawNext = String(form.get("next") || "/stats");
        const safeNext = rawNext.startsWith("/") && !rawNext.startsWith("//") ? rawNext : "/stats";

        let userRecord = null;
        if ((uname === "owner" || uname === "sourabh") && (await verifyToken(pwd, env.ADMIN_KEY))) {
          userRecord = { username: "sourabh", role: "owner", label: "Owner" };
        } else if (env.DB && uname) {
          const row = await env.DB.prepare(
            "SELECT username, salt, password_hash, role, label FROM portal_users WHERE username = ?"
          )
            .bind(uname)
            .first();
          if (row && (await verifyPassword(pwd, row.salt, row.password_hash))) {
            userRecord = { username: row.username, role: row.role || "partner", label: row.label || "Partner" };
          }
        }

        if (!userRecord || !env.ADMIN_KEY) {
          return new Response(renderLoginHtml(adminPortalPath, safeNext, "Invalid username or password. Access denied."), {
            status: 401,
            headers: { "Content-Type": "text/html;charset=UTF-8" },
          });
        }

        const sessToken = await signSessionToken(
          { u: userRecord.username, role: userRecord.role, label: userRecord.label, exp: Date.now() + 24 * 60 * 60 * 1000 },
          env.ADMIN_KEY
        );
        return new Response(null, {
          status: 302,
          headers: {
            Location: safeNext,
            "Set-Cookie": `itjobs_sess=${sessToken}; ${buildCookieAttr(url, 86400)}`,
          },
        });
      }

      // ── GET /logout ────────────────────────────────────────────────────────
      if (request.method === "GET" && url.pathname === "/logout") {
        return new Response(null, {
          status: 302,
          headers: {
            Location: adminPortalPath || "/",
            "Set-Cookie": `itjobs_sess=; ${buildCookieAttr(url, 0)}`,
          },
        });
      }

      // ── /stats — Protected Dashboard (404 unless authenticated) ───────────
      if (request.method === "GET" && url.pathname === "/stats") {
        const session = await getAuthSession(request, url, env);
        if (!session) {
          return new Response("Not Found", { status: 404 });
        }

        if (!env.DB && !env.BOT_KV) {
          return new Response("<h2>Database not configured</h2>", { status: 500, headers: { "Content-Type": "text/html" } });
        }
        const { stats, feedback: feedbackList } = await loadStatsAndFeedback(env);
        const { timestamp } = getISTDate();
        const todayDate = timestamp.split(" ")[0];
        const keySuffix = authNavSuffix(session);

        // Read clean filter query params
        const allDates = Object.keys(stats.daily || {}).sort((a, b) => b.localeCompare(a));
        const selectedDate = url.searchParams.get("date") || "all";
        const searchQ = (url.searchParams.get("q") || "").trim().toLowerCase();
        const minInt = Math.max(0, Number(url.searchParams.get("min_int") || 0));
        const sortBy = url.searchParams.get("sort") === "active" ? "active" : "recent";
        const limitParam = url.searchParams.get("limit") || "25";
        const autoRefresh = url.searchParams.get("auto") === "1";

        const activeDateKey = selectedDate !== "all" ? selectedDate : todayDate;
        const focusDayData = stats.daily?.[activeDateKey] || { unique_users: [], interactions: 0, actions: {} };
        const focusUniqueSet = selectedDate !== "all" ? new Set(focusDayData.unique_users || []) : null;

        // Aggregate feature/command popularity (scoped to selectedDate or all dates)
        const actionTotals = {};
        const datesToSum = selectedDate !== "all" ? (stats.daily?.[selectedDate] ? [selectedDate] : []) : allDates;
        for (const d of datesToSum) {
          for (const [act, cnt] of Object.entries(stats.daily?.[d]?.actions || {})) {
            actionTotals[act] = (actionTotals[act] || 0) + Number(cnt || 0);
          }
        }
        const topActionsHtml = Object.entries(actionTotals)
          .sort((a, b) => b[1] - a[1])
          .slice(0, 12)
          .map(([act, cnt]) => `<div class="chip"><span>${escHtml(formatActionLabel(act))}</span><strong>${cnt}</strong></div>`)
          .join("") || `<span style="color:#64748b;font-size:13px">No actions recorded for this selection</span>`;

        // Filter & sort users cleanly
        let userList = Object.entries(stats.users || {}).map(([uid, u]) => ({ uid, ...u }));
        if (focusUniqueSet) {
          userList = userList.filter((u) => focusUniqueSet.has(u.uid));
        }
        if (minInt > 0) {
          userList = userList.filter((u) => Number(u.interactions || 0) >= minInt);
        }
        if (searchQ) {
          userList = userList.filter((u) => {
            const hay = `${u.first_name || ""} ${u.username || ""} ${session.role === "owner" ? u.uid : ""}`.toLowerCase();
            return hay.includes(searchQ);
          });
        }
        if (sortBy === "active") {
          userList.sort((a, b) => (b.interactions || 0) - (a.interactions || 0) || (b.last_seen_ist || "").localeCompare(a.last_seen_ist || ""));
        } else {
          userList.sort((a, b) => (b.last_seen_ist || "").localeCompare(a.last_seen_ist || ""));
        }

        const totalMatchedUsers = userList.length;
        const cap = limitParam === "all" ? userList.length : Math.max(10, Number(limitParam) || 25);
        const visibleUsers = userList.slice(0, cap);

        const userRows = visibleUsers.map((u, idx) => `
          <tr>
            <td style="color:#64748b">${idx + 1}</td>
            <td><code>${escHtml(maskChatId(u.uid, session.role))}</code></td>
            <td><strong>${escHtml(u.first_name || "—")}</strong></td>
            <td>${u.username ? "@" + escHtml(u.username) : "—"}</td>
            <td><span class="badge">${u.interactions || 0}</span></td>
            <td>${escHtml(u.first_seen_ist || "—")}</td>
            <td>${escHtml(u.last_seen_ist || "—")}</td>
          </tr>`).join("") || `<tr><td colspan="7" style="text-align:center;color:#64748b">No users match the selected filters</td></tr>`;

        // Clean daily activity table (clickable date links + compact top 4 pills)
        const dailyToShow = selectedDate !== "all" ? allDates.filter((d) => d === selectedDate) : allDates.slice(0, 15);
        const dailyRows = dailyToShow.map((date) => {
          const d = stats.daily[date] || {};
          const topDayActs = Object.entries(d.actions || {})
            .sort((a, b) => b[1] - a[1])
            .slice(0, 4)
            .map(([a, c]) => `<span class="mini-pill">${escHtml(formatActionLabel(a))}: <b>${c}</b></span>`)
            .join(" ");
          const dateHref = `/stats?${new URLSearchParams({ ...(session.keyParam ? { key: session.keyParam } : {}), date }).toString()}`;
          return `
          <tr>
            <td><a href="${dateHref}" style="color:#60a5fa;text-decoration:none;font-weight:600">${escHtml(date)}</a></td>
            <td><span class="badge">${(d.unique_users || []).length}</span></td>
            <td><strong>${d.interactions || 0}</strong></td>
            <td>${topDayActs || "—"}</td>
          </tr>`;
        }).join("") || `<tr><td colspan="4" style="text-align:center;color:#64748b">No daily data</td></tr>`;

        // Feedback visible ONLY to Owner (protects student mobile privacy from external partners)
        const fbSectionHtml = session.role === "owner" ? `
          <section>
            <h2>📝 Feedback / Issues (Owner Only · Latest 20)</h2>
            <div class="tbl-wrap"><table>
              <thead><tr><th>Time (IST)</th><th>Name</th><th>Mobile</th><th>Telegram</th><th>Message</th></tr></thead>
              <tbody>${[...feedbackList].reverse().slice(0, 20).map((fb) => `
                <tr>
                  <td>${escHtml(fb.timestamp_ist || "—")}</td>
                  <td>${escHtml(fb.name || "—")}</td>
                  <td>${escHtml(fb.mobile || "—")}</td>
                  <td>${fb.telegram_username ? "@" + escHtml(fb.telegram_username) : "—"}</td>
                  <td style="max-width:260px;word-break:break-word">${escHtml(fb.feedback || "—")}</td>
                </tr>`).join("") || `<tr><td colspan="5" style="text-align:center;color:#64748b">No feedback yet</td></tr>`}</tbody>
            </table></div>
          </section>` : "";

        const totalUsers = Object.keys(stats.users || {}).length;
        const totalInteractions = stats.total_interactions || 0;
        const focusUsersCount = (focusDayData.unique_users || []).length;
        const focusActionsCount = focusDayData.interactions || 0;

        const dateOptions = [
          `<option value="all"${selectedDate === "all" ? " selected" : ""}>All Dates (${allDates.length} days)</option>`,
          ...allDates.map((d) => `<option value="${escHtml(d)}"${selectedDate === d ? " selected" : ""}>${escHtml(d)}${d === todayDate ? " (Today)" : ""}</option>`),
        ].join("");

        const autoQuery = new URLSearchParams({
          ...(session.keyParam ? { key: session.keyParam } : {}),
          date: selectedDate,
          q: searchQ,
          min_int: String(minInt),
          sort: sortBy,
          limit: limitParam,
          auto: autoRefresh ? "0" : "1",
        }).toString();

        const dashHtml = `<!DOCTYPE html>
<html lang="en"><head><meta charset="UTF-8"><meta name="viewport" content="width=device-width,initial-scale=1">
${autoRefresh ? '<meta http-equiv="refresh" content="10">' : ""}
<title>IT Jobs Bot — Analytics Dashboard</title>
<style>${COMMON_DASHBOARD_CSS}</style></head><body>
<header>
  <h1>🤖 IT Jobs India Bot — Analytics <small style="font-size:12px;color:#34d399">(D1 Live)</small></h1>
  <div class="hdr-right">
    <span class="user-tag">👤 ${escHtml(session.username)} (${escHtml(session.label)})</span>
    <span>🕒 ${timestamp}</span>
    <a href="/jobs-history${keySuffix}" class="pill">📋 Jobs History</a>
    <a href="/stats?${autoQuery}" class="pill ${autoRefresh ? "on" : ""}">${autoRefresh ? "🟢 Live 10s ON" : "⚪ Auto-Refresh"}</a>
    <a href="/logout" class="logout">🔓 Logout</a>
  </div>
</header>
<div class="container">

  <div class="cards">
    <div class="card"><div class="num">${totalUsers}</div><div class="lbl">👥 Total Users</div><div class="sub">All-time unique</div></div>
    <div class="card"><div class="num">${totalInteractions}</div><div class="lbl">📊 Total Interactions</div><div class="sub">All-time actions</div></div>
    <div class="card"><div class="num">${focusUsersCount}</div><div class="lbl">📅 ${selectedDate === "all" ? "Today's Users" : "Date Users"}</div><div class="sub">${escHtml(activeDateKey)}</div></div>
    <div class="card"><div class="num">${focusActionsCount}</div><div class="lbl">⚡ ${selectedDate === "all" ? "Today's Actions" : "Date Actions"}</div><div class="sub">${escHtml(activeDateKey)}</div></div>
    ${session.role === "owner"
      ? `<div class="card"><div class="num">${feedbackList.length}</div><div class="lbl">📝 Feedbacks</div><div class="sub">Owner view</div></div>`
      : `<div class="card"><div class="num">${Object.keys(SCOPES).length}</div><div class="lbl">🏙️ Active Cities</div><div class="sub">India Tech Hubs</div></div>`}
  </div>

  <form class="filters" method="GET" action="/stats">
    ${session.keyParam ? `<input type="hidden" name="key" value="${escHtml(session.keyParam)}">` : ""}
    <label>📅 Date: <select name="date">${dateOptions}</select></label>
    <label>🔍 Search: <input type="text" name="q" value="${escHtml(url.searchParams.get("q") || "")}" placeholder="Name or @username"></label>
    <label>⚡ Activity:
      <select name="min_int">
        <option value="0"${minInt === 0 ? " selected" : ""}>All Users</option>
        <option value="2"${minInt === 2 ? " selected" : ""}>2+ Interactions</option>
        <option value="5"${minInt === 5 ? " selected" : ""}>5+ Power Users</option>
      </select>
    </label>
    <label>↕️ Sort:
      <select name="sort">
        <option value="recent"${sortBy === "recent" ? " selected" : ""}>Most Recent</option>
        <option value="active"${sortBy === "active" ? " selected" : ""}>Most Active</option>
      </select>
    </label>
    <label>📄 Show:
      <select name="limit">
        <option value="25"${limitParam === "25" ? " selected" : ""}>Top 25</option>
        <option value="50"${limitParam === "50" ? " selected" : ""}>Top 50</option>
        <option value="all"${limitParam === "all" ? " selected" : ""}>All (${totalMatchedUsers})</option>
      </select>
    </label>
    <button class="go" type="submit">Apply Filters</button>
    <a class="reset-link" href="/stats${keySuffix}">↺ Reset</a>
  </form>

  <section>
    <h2>🔥 Feature &amp; City Traction <small>${selectedDate === "all" ? "All-time aggregated" : `Filtered: ${escHtml(selectedDate)}`}</small></h2>
    <div class="chips">${topActionsHtml}</div>
  </section>

  <section>
    <h2>📅 Date-Wise Activity <small>Click any date to filter</small></h2>
    <div class="tbl-wrap"><table>
      <thead><tr><th>Date</th><th>Unique Users</th><th>Total Actions</th><th>Top Breakdown</th></tr></thead>
      <tbody>${dailyRows}</tbody>
    </table></div>
  </section>

  <section>
    <h2>👥 Users Directory <small>Showing ${visibleUsers.length} of ${totalMatchedUsers} matching users</small></h2>
    <div class="tbl-wrap"><table>
      <thead><tr><th>#</th><th>User ID</th><th>Name</th><th>Username</th><th>Interactions</th><th>First Seen (IST)</th><th>Last Seen (IST)</th></tr></thead>
      <tbody>${userRows}</tbody>
    </table></div>
  </section>

  ${fbSectionHtml}

</div>
</body></html>`;

        return new Response(dashHtml, { status: 200, headers: { "Content-Type": "text/html;charset=UTF-8" } });
      }
      // ────────────────────────────────────────────────────────────────────────

      // ── /jobs-history (and /job-history) — protected (404 unless authenticated)
      if (request.method === "GET" && (url.pathname === "/jobs-history" || url.pathname === "/job-history")) {
        const session = await getAuthSession(request, url, env);
        if (!session) {
          return new Response("Not Found", { status: 404 });
        }

        const keySuffix = authNavSuffix(session);
        const selectedDate = url.searchParams.get("date") || "all";
        const selectedScope = url.searchParams.get("scope") || "all";
        const { timestamp } = getISTDate();
        const archive = await fetchJobsArchive(env, selectedDate, selectedScope);

        const totalShown = archive.entries.reduce((acc, e) => acc + e.jobs.length, 0);
        const ahmCount = archive.entries.filter((e) => e.scope === "ahm").reduce((acc, e) => acc + e.jobs.length, 0);
        const gujCount = archive.entries.filter((e) => e.scope === "guj").reduce((acc, e) => acc + e.jobs.length, 0);

        const dateOptions = [
          `<option value="all"${selectedDate === "all" ? " selected" : ""}>All Dates (${archive.dates.length})</option>`,
          ...archive.dates.map((d) => `<option value="${escHtml(d)}"${selectedDate === d ? " selected" : ""}>${escHtml(d)}</option>`),
        ].join("");

        const sectionsHtml = archive.error
          ? `<div class="errbox">⚠️ ${escHtml(archive.error)}</div>`
          : archive.entries.length === 0
            ? `<div class="errbox">No jobs files found for this filter.</div>`
            : archive.entries.map((entry) => {
                const rows = entry.jobs.map((j, idx) => `
                  <tr>
                    <td>${idx + 1}</td>
                    <td><strong>${escHtml(j.company)}</strong><br><span style="font-size:12px;color:#94a3b8">${escHtml(j.location)}</span></td>
                    <td>${j.positions.length ? j.positions.map((p) => "• " + escHtml(p)).join("<br>") : "—"}</td>
                    <td>${escHtml(j.type)}<br><span style="font-size:12px;color:#94a3b8">${escHtml(j.duration)}</span></td>
                    <td>${j.isRepeat ? '<span class="tag rep">🔁 Repeated</span>' : '<span class="tag new">🆕 New</span>'}</td>
                    <td>${j.applyUrl ? `<a class="btn-link" href="${escHtml(j.applyUrl)}" target="_blank" rel="noopener">🔗 Open Link</a>` : "—"}${j.email ? `<br><span style="font-size:11.5px;color:#94a3b8">📧 ${escHtml(j.email)}</span>` : ""}</td>
                  </tr>`).join("") || `<tr><td colspan="6" style="text-align:center;color:#64748b">No jobs parsed in this file</td></tr>`;

                return `
                  <section>
                    <h2>📅 ${escHtml(entry.date)} — 📍 ${escHtml(entry.label)} <span style="font-size:13px;color:#94a3b8;font-weight:400">(${entry.jobs.length} companies · ${escHtml(entry.name)})</span></h2>
                    <div class="tbl-wrap"><table>
                      <thead><tr><th>#</th><th>Company & Location</th><th>Open Positions / Role</th><th>Type & Duration</th><th>Status</th><th>Apply Link / Email</th></tr></thead>
                      <tbody>${rows}</tbody>
                    </table></div>
                  </section>`;
              }).join("");

        const historyHtml = `<!DOCTYPE html>
<html lang="en"><head><meta charset="UTF-8"><meta name="viewport" content="width=device-width,initial-scale=1">
<title>IT Jobs Bot — Jobs History</title>
<style>${COMMON_DASHBOARD_CSS}</style></head><body>
<header>
  <h1>📋 IT Jobs India Bot — Date-wise Jobs History</h1>
  <div class="hdr-right">
    <span class="user-tag">👤 ${escHtml(session.username)} (${escHtml(session.label)})</span>
    <span>🕒 ${timestamp}</span>
    <a href="/stats${keySuffix}" class="pill">📊 User Stats</a>
    <a href="/logout" class="logout">🔓 Logout</a>
  </div>
</header>
<div class="container">
  <div class="cards">
    <div class="card"><div class="num">${archive.dates.length}</div><div class="lbl">📅 Saved Dates</div></div>
    <div class="card"><div class="num">${totalShown}</div><div class="lbl">💼 Jobs Shown</div></div>
    <div class="card"><div class="num">${ahmCount}</div><div class="lbl">📍 Ahmedabad</div></div>
    <div class="card"><div class="num">${gujCount}</div><div class="lbl">🗺️ All Gujarat</div></div>
  </div>

  <form class="filters" method="GET" action="/jobs-history">
    ${session.keyParam ? `<input type="hidden" name="key" value="${escHtml(session.keyParam)}">` : ""}
    <label>📅 Date: <select name="date">${dateOptions}</select></label>
    <label>📍 Region:
      <select name="scope">
        <option value="all"${selectedScope === "all" ? " selected" : ""}>All Cities</option>
        ${Object.entries(SCOPES).map(([k, v]) => `<option value="${k}"${selectedScope === k ? " selected" : ""}>${escHtml(v.label)}</option>`).join("")}
      </select>
    </label>
    <button class="go" type="submit">🔍 Filter</button>
  </form>

  ${sectionsHtml}
</div>
</body></html>`;

        return new Response(historyHtml, { status: 200, headers: { "Content-Type": "text/html;charset=UTF-8" } });
      }

      // ── Student Homepage & Gmail OAuth Routes (/, /student, /portal) ────────
      if (request.method === "GET" && (url.pathname === "/" || url.pathname === "/student" || url.pathname === "/portal")) {
        const student = await getStudentSession(request, env);
        if (student) {
          const savedMsg = url.searchParams.get("saved") ? "Profile preferences saved." : "";
          return studentHtmlResponse(renderStudentDashboardHtml(student, savedMsg));
        }
        const oauthConfigured = Boolean(env.GOOGLE_CLIENT_ID && env.GOOGLE_CLIENT_SECRET);
        const errCode = url.searchParams.get("err") || "";
        const setupHint = url.searchParams.get("setup") === "1";
        return studentHtmlResponse(renderStudentAuthHtml(url.origin, { oauthConfigured, errorCode: errCode, setupHint }));
      }

      if (request.method === "GET" && url.pathname === "/student/auth/google") {
        const clientId = env.GOOGLE_CLIENT_ID || "";
        const clientSecret = env.GOOGLE_CLIENT_SECRET || "";
        const secret = getStudentSecret(env);
        if (!clientId || !clientSecret || !secret) {
          return new Response(null, { status: 302, headers: { Location: "/student?err=oauth_not_configured&setup=1" } });
        }

        const nonce = crypto.randomUUID();
        const tgCode = (url.searchParams.get("tg") || "").trim();
        const loginHint = (url.searchParams.get("login_hint") || "").trim();
        const stateToken = await signSessionToken(
          { n: nonce, tg: tgCode, exp: Date.now() + 10 * 60 * 1000 },
          secret
        );

        const redirectUri = env.GOOGLE_REDIRECT_URI || `${url.origin}/student/auth/callback`;
        const authUrl = new URL("https://accounts.google.com/o/oauth2/v2/auth");
        authUrl.searchParams.set("client_id", clientId);
        authUrl.searchParams.set("redirect_uri", redirectUri);
        authUrl.searchParams.set("response_type", "code");
        authUrl.searchParams.set("scope", "openid email profile");
        authUrl.searchParams.set("state", stateToken);
        authUrl.searchParams.set("prompt", "select_account");
        if (loginHint && loginHint.includes("@")) {
          authUrl.searchParams.set("login_hint", loginHint);
        }

        return new Response(null, {
          status: 302,
          headers: {
            Location: authUrl.toString(),
            "Set-Cookie": `itjobs_oauth_state=${stateToken}; ${buildCookieAttr(url, 600)}`,
          },
        });
      }

      if (request.method === "GET" && url.pathname === "/student/auth/callback") {
        const oauthErr = url.searchParams.get("error");
        if (oauthErr) {
          return new Response(null, { status: 302, headers: { Location: "/student?err=cancelled" } });
        }

        const secret = getStudentSecret(env);
        const stateParam = url.searchParams.get("state") || "";
        const stateCookie = getCookie(request, "itjobs_oauth_state");
        const code = url.searchParams.get("code") || "";

        const clearStateCookie = `itjobs_oauth_state=; ${buildCookieAttr(url, 0)}`;
        if (!secret || !stateParam || !stateCookie || !(await verifyToken(stateParam, stateCookie))) {
          return new Response(null, {
            status: 302,
            headers: { Location: "/student?err=state_mismatch", "Set-Cookie": clearStateCookie },
          });
        }
        const parsedState = await verifySessionToken(stateParam, secret);
        if (!parsedState || !code) {
          return new Response(null, {
            status: 302,
            headers: { Location: "/student?err=state_mismatch", "Set-Cookie": clearStateCookie },
          });
        }

        const redirectUri = env.GOOGLE_REDIRECT_URI || `${url.origin}/student/auth/callback`;
        const tokenRes = await fetch("https://oauth2.googleapis.com/token", {
          method: "POST",
          headers: { "Content-Type": "application/x-www-form-urlencoded" },
          body: new URLSearchParams({
            code,
            client_id: env.GOOGLE_CLIENT_ID || "",
            client_secret: env.GOOGLE_CLIENT_SECRET || "",
            redirect_uri: redirectUri,
            grant_type: "authorization_code",
          }),
        });
        if (!tokenRes.ok) {
          return new Response(null, {
            status: 302,
            headers: { Location: "/student?err=token_failed", "Set-Cookie": clearStateCookie },
          });
        }
        const tokenJson = await tokenRes.json();
        const userRes = await fetch("https://openidconnect.googleapis.com/v1/userinfo", {
          headers: { Authorization: `Bearer ${tokenJson.access_token}` },
        });
        if (!userRes.ok) {
          return new Response(null, {
            status: 302,
            headers: { Location: "/student?err=token_failed", "Set-Cookie": clearStateCookie },
          });
        }
        const profile = await userRes.json();
        const email = String(profile.email || "").trim().toLowerCase();
        if (!email || !profile.email_verified) {
          return new Response(null, {
            status: 302,
            headers: { Location: "/student?err=unverified_email", "Set-Cookie": clearStateCookie },
          });
        }

        const fullName = String(profile.name || email.split("@")[0]).trim();
        const avatarUrl = String(profile.picture || "").trim();
        const googleSub = String(profile.sub || "").trim();
        const { timestamp } = getISTDate();

        if (env.DB) {
          await ensureStudentTable(env);
          await env.DB.prepare(
            `INSERT INTO student_accounts (google_sub, email, full_name, avatar_url, telegram_chat_id, target_city, plan, ats_credits_left, created_at_ist, last_login_ist)
             VALUES (?, ?, ?, ?, '', 'ahm', 'free', 1, ?, ?)
             ON CONFLICT(email) DO UPDATE SET
               google_sub = COALESCE(NULLIF(excluded.google_sub, ''), student_accounts.google_sub),
               full_name = CASE WHEN student_accounts.full_name = '' THEN excluded.full_name ELSE student_accounts.full_name END,
               avatar_url = excluded.avatar_url,
               last_login_ist = excluded.last_login_ist`
          )
            .bind(googleSub, email, fullName, avatarUrl, timestamp, timestamp)
            .run();
        }

        const stuSess = await signSessionToken(
          { email, name: fullName, exp: Date.now() + 7 * 24 * 60 * 60 * 1000 },
          secret
        );
        const headers = new Headers({ Location: "/student" });
        headers.append("Set-Cookie", clearStateCookie);
        headers.append("Set-Cookie", `itjobs_student=${stuSess}; ${buildCookieAttr(url, 7 * 24 * 60 * 60)}`);
        return new Response(null, { status: 302, headers });
      }

      if (request.method === "POST" && url.pathname === "/student/profile") {
        const student = await getStudentSession(request, env);
        if (!student) {
          return new Response(null, { status: 302, headers: { Location: "/student" } });
        }
        const form = await request.formData();
        const fullName = String(form.get("full_name") || "").trim().slice(0, 80) || student.full_name;
        const rawCity = String(form.get("target_city") || "ahm").trim();
        const targetCity = SCOPES[rawCity] ? rawCity : "ahm";
        if (env.DB) {
          await ensureStudentTable(env);
          await env.DB.prepare("UPDATE student_accounts SET full_name = ?, target_city = ? WHERE email = ?")
            .bind(fullName, targetCity, student.email)
            .run();
        }
        return new Response(null, { status: 302, headers: { Location: "/student?saved=1" } });
      }

      if (request.method === "GET" && url.pathname === "/student/logout") {
        return new Response(null, {
          status: 302,
          headers: {
            Location: "/",
            "Set-Cookie": `itjobs_student=; ${buildCookieAttr(url, 0)}`,
          },
        });
      }

      if (request.method === "POST" && url.pathname === "/student/delete") {
        const student = await getStudentSession(request, env);
        if (!student) {
          return new Response(null, { status: 302, headers: { Location: "/student" } });
        }
        if (env.DB) {
          await ensureStudentTable(env);
          await env.DB.prepare("DELETE FROM student_accounts WHERE email = ?").bind(student.email).run();
        }
        return new Response(null, {
          status: 302,
          headers: {
            Location: "/student?err=account_deleted",
            "Set-Cookie": `itjobs_student=; ${buildCookieAttr(url, 0)}`,
          },
        });
      }
      // ────────────────────────────────────────────────────────────────────────

      return new Response("Not Found", { status: 404 });
    } catch (err) {
      console.error(JSON.stringify({
        message: "unhandled worker error",
        error: err instanceof Error ? err.message : String(err),
      }));
      return Response.json({ error: "Internal server error" }, { status: 500 });
    }
  },
};
