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

import { renderTechLearnHubHtml, renderTechLevelHtml } from "./tech_learn.js";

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
  const sig = typeof AbortSignal !== "undefined" && AbortSignal.timeout ? AbortSignal.timeout(6000) : undefined;
  const todayRes = await fetch(rawTodayUrl, { cf: { cacheTtl: 60 }, signal: sig }).catch(() => null);
  if (todayRes && todayRes.ok) {
    return { text: await todayRes.text(), dateLabel: today };
  }

  // Fallback: list daily_jobs/ via GitHub API to get newest matching file
  const apiUrl = `https://api.github.com/repos/${owner}/${repo}/contents/daily_jobs?ref=${branch}`;
  const sig2 = typeof AbortSignal !== "undefined" && AbortSignal.timeout ? AbortSignal.timeout(6000) : undefined;
  const listRes = await fetch(apiUrl, {
    headers: { "User-Agent": "it-jobs-gujarat-worker" },
    cf: { cacheTtl: 120 },
    signal: sig2,
  }).catch(() => null);
  if (!listRes || !listRes.ok) return null;

  const files = await listRes.json();
  const re = new RegExp(`^${prefix}(\\d{4}-\\d{2}-\\d{2})\\.md$`);
  const matching = files
    .map((f) => ({ name: f.name, m: f.name.match(re), url: f.download_url }))
    .filter((x) => x.m)
    .sort((a, b) => a.name.localeCompare(b.name));

  if (!matching.length) return null;
  const latest = matching[matching.length - 1];
  const sig3 = typeof AbortSignal !== "undefined" && AbortSignal.timeout ? AbortSignal.timeout(6000) : undefined;
  const fileRes = await fetch(latest.url, { cf: { cacheTtl: 60 }, signal: sig3 }).catch(() => null);
  if (!fileRes || !fileRes.ok) return null;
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

  if (rawText.startsWith("/start link_")) {
    const linkCode = rawText.slice("/start link_".length).trim();
    if (!env.BOT_KV || !linkCode) {
      await tgApi(token, "sendMessage", {
        chat_id: chatId,
        text: "⚠️ Linking service unavailable. Please retry from the Student Portal.",
      });
      return;
    }
    const pending = await env.BOT_KV.get(`tglink:${linkCode}`, "json");
    if (!pending || !pending.email) {
      await tgApi(token, "sendMessage", {
        chat_id: chatId,
        text: "⚠️ This link has expired or was already used. Please click Link Telegram again on the website.",
      });
      return;
    }
    if (env.DB) {
      await ensureStudentTable(env);
      const conflict = await env.DB.prepare(
        "SELECT email FROM student_accounts WHERE telegram_chat_id = ? AND email != ?"
      )
        .bind(String(chatId), pending.email)
        .first();
      if (conflict) {
        await tgApi(token, "sendMessage", {
          chat_id: chatId,
          text: "⚠️ This Telegram account is already linked to another Gmail profile. One Telegram account can link to only 1 student profile.",
        });
        return;
      }
      await env.DB.prepare(
        "UPDATE student_accounts SET telegram_chat_id = ?, telegram_username = ? WHERE email = ?"
      )
        .bind(String(chatId), fromUser.username || "", pending.email)
        .run();
    }
    await env.BOT_KV.delete(`tglink:${linkCode}`);
    await tgApi(token, "sendMessage", {
      chat_id: chatId,
      text:
        `✅ Telegram Verified & Linked!\n\n` +
        `📧 Gmail: ${pending.email}\n` +
        `📄 Your ATS-Friendly Resume Builder is now UNLOCKED on the website:\n` +
        `https://it-jobs-gujarat-bot.sourabhdattalkar.workers.dev/\n\n` +
        `Open the website and tap "Refresh Status" to start building your ATS resume!`,
    });
    return;
  }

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
      telegram_username TEXT NOT NULL DEFAULT '',
      target_city TEXT NOT NULL DEFAULT 'ahm',
      plan TEXT NOT NULL DEFAULT 'free',
      ats_credits_left INTEGER NOT NULL DEFAULT 1,
      ats_reset_month TEXT NOT NULL DEFAULT '',
      created_at_ist TEXT NOT NULL,
      last_login_ist TEXT NOT NULL
    )`
  ).run();
  for (const colDef of [
    "ALTER TABLE student_accounts ADD COLUMN telegram_username TEXT NOT NULL DEFAULT ''",
    "ALTER TABLE student_accounts ADD COLUMN ats_reset_month TEXT NOT NULL DEFAULT ''",
    "ALTER TABLE student_accounts ADD COLUMN current_streak INTEGER NOT NULL DEFAULT 0",
    "ALTER TABLE student_accounts ADD COLUMN longest_streak INTEGER NOT NULL DEFAULT 0",
    "ALTER TABLE student_accounts ADD COLUMN last_active_ist TEXT NOT NULL DEFAULT ''",
    "ALTER TABLE student_accounts ADD COLUMN leaderboard_opt_in INTEGER NOT NULL DEFAULT 1",
  ]) {
    try {
      await env.DB.prepare(colDef).run();
    } catch {
      // Column already exists
    }
  }
  await env.DB.prepare(
    `CREATE TABLE IF NOT EXISTS ats_history (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      email TEXT NOT NULL,
      target_role TEXT NOT NULL DEFAULT '',
      before_score INTEGER NOT NULL DEFAULT 0,
      after_score INTEGER NOT NULL DEFAULT 0,
      template_id TEXT NOT NULL DEFAULT 'classic',
      had_jd INTEGER NOT NULL DEFAULT 0,
      created_at_ist TEXT NOT NULL
    )`
  ).run();
  await env.DB.prepare(
    `CREATE TABLE IF NOT EXISTS roadmaps (
      slug TEXT PRIMARY KEY,
      sort_order INTEGER NOT NULL DEFAULT 99,
      icon TEXT NOT NULL DEFAULT '🗺️',
      title TEXT NOT NULL,
      subtitle TEXT NOT NULL DEFAULT '',
      level TEXT NOT NULL DEFAULT 'Beginner',
      category TEXT NOT NULL DEFAULT 'Data & AI',
      tools_json TEXT NOT NULL DEFAULT '[]',
      content_json TEXT NOT NULL,
      updated_at_ist TEXT NOT NULL
    )`
  ).run();
  await env.DB.prepare(
    `CREATE TABLE IF NOT EXISTS roadmap_progress (
      email TEXT NOT NULL,
      slug TEXT NOT NULL,
      checked_json TEXT NOT NULL DEFAULT '[]',
      updated_at_ist TEXT NOT NULL,
      PRIMARY KEY (email, slug)
    )`
  ).run();
  await env.DB.prepare(
    `CREATE TABLE IF NOT EXISTS topic_lessons (
      role_slug TEXT NOT NULL,
      topic_id TEXT NOT NULL,
      phase_num INTEGER NOT NULL DEFAULT 1,
      title TEXT NOT NULL,
      summary TEXT NOT NULL DEFAULT '',
      content_json TEXT NOT NULL,
      updated_at_ist TEXT NOT NULL,
      PRIMARY KEY (role_slug, topic_id)
    )`
  ).run();
  await env.DB.prepare(
    `CREATE TABLE IF NOT EXISTS student_xp (
      email TEXT PRIMARY KEY,
      total_xp INTEGER NOT NULL DEFAULT 0,
      weekly_xp INTEGER NOT NULL DEFAULT 0,
      week_key TEXT NOT NULL DEFAULT '',
      tier_slug TEXT NOT NULL DEFAULT 'fresher',
      updated_at TEXT NOT NULL DEFAULT ''
    )`
  ).run();
  await env.DB.prepare("CREATE INDEX IF NOT EXISTS idx_student_xp_weekly ON student_xp(week_key, weekly_xp DESC)").run();
  await env.DB.prepare("CREATE INDEX IF NOT EXISTS idx_student_xp_total ON student_xp(total_xp DESC)").run();
  await env.DB.prepare(
    `CREATE TABLE IF NOT EXISTS xp_events (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      email TEXT NOT NULL,
      event_type TEXT NOT NULL,
      ref_id TEXT NOT NULL,
      xp_delta INTEGER NOT NULL,
      event_key TEXT NOT NULL UNIQUE,
      created_at_ist TEXT NOT NULL
    )`
  ).run();
  await env.DB.prepare("CREATE INDEX IF NOT EXISTS idx_xp_events_email ON xp_events(email, created_at_ist DESC)").run();
  await env.DB.prepare(
    `CREATE TABLE IF NOT EXISTS mcq_attempts (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      email TEXT NOT NULL,
      topic_slug TEXT NOT NULL,
      quiz_mode TEXT NOT NULL DEFAULT 'topic_check',
      score INTEGER NOT NULL,
      total_questions INTEGER NOT NULL,
      pct INTEGER NOT NULL,
      passed INTEGER NOT NULL DEFAULT 0,
      created_at_ist TEXT NOT NULL
    )`
  ).run();
  await env.DB.prepare("CREATE INDEX IF NOT EXISTS idx_mcq_attempts_email ON mcq_attempts(email, topic_slug, passed)").run();
  await env.DB.prepare(
    `CREATE TABLE IF NOT EXISTS mcq_bank (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      tech_slug TEXT NOT NULL,
      level TEXT NOT NULL,
      q_num INTEGER NOT NULL,
      question TEXT NOT NULL,
      options_json TEXT NOT NULL,
      correct_idx INTEGER NOT NULL,
      explanation TEXT NOT NULL,
      UNIQUE(tech_slug, level, q_num)
    )`
  ).run();
  await env.DB.prepare("CREATE INDEX IF NOT EXISTS idx_mcq_bank_tl ON mcq_bank(tech_slug, level)").run();
  await env.DB.prepare(
    `CREATE TABLE IF NOT EXISTS tech_progress (
      email TEXT NOT NULL,
      tech_slug TEXT NOT NULL,
      level TEXT NOT NULL,
      best_pct INTEGER NOT NULL DEFAULT 0,
      attempts INTEGER NOT NULL DEFAULT 0,
      qualified INTEGER NOT NULL DEFAULT 0,
      xp_earned INTEGER NOT NULL DEFAULT 0,
      updated_at_ist TEXT NOT NULL,
      PRIMARY KEY (email, tech_slug, level)
    )`
  ).run();
}

function getISTWeekKey(istDateStr) {
  const parts = String(istDateStr || getISTDate().date).split("-").map(Number);
  const d = new Date(Date.UTC(parts[0] || 2026, (parts[1] || 1) - 1, parts[2] || 1));
  const dayNum = d.getUTCDay() || 7;
  d.setUTCDate(d.getUTCDate() + 4 - dayNum);
  const yearStart = new Date(Date.UTC(d.getUTCFullYear(), 0, 1));
  const weekNo = Math.ceil(((d - yearStart) / 86400000 + 1) / 7);
  return `${d.getUTCFullYear()}-W${String(weekNo).padStart(2, "0")}`;
}

function getISTYesterday(istDateStr) {
  const parts = String(istDateStr || getISTDate().date).split("-").map(Number);
  const d = new Date(Date.UTC(parts[0] || 2026, (parts[1] || 1) - 1, parts[2] || 1));
  d.setUTCDate(d.getUTCDate() - 1);
  return d.toISOString().slice(0, 10);
}

const PLACEMENT_TIERS = [
  { slug: "fresher", min: 0, badge: "🌱", label: "Fresher" },
  { slug: "trainee", min: 150, badge: "⚡", label: "Trainee" },
  { slug: "junior-dev", min: 500, badge: "💻", label: "Junior Dev" },
  { slug: "stack-builder", min: 1200, badge: "🏗️", label: "Stack Builder" },
  { slug: "interview-ready", min: 2500, badge: "🎯", label: "Interview Ready" },
  { slug: "placement-pro", min: 5000, badge: "🏆", label: "Placement Pro" },
];

function getPlacementTier(xp) {
  const val = Math.max(0, Number(xp) || 0);
  let idx = 0;
  for (let i = PLACEMENT_TIERS.length - 1; i >= 0; i--) {
    if (val >= PLACEMENT_TIERS[i].min) { idx = i; break; }
  }
  const cur = PLACEMENT_TIERS[idx];
  const next = PLACEMENT_TIERS[idx + 1] || null;
  const pct = next
    ? Math.min(100, Math.round(((val - cur.min) / Math.max(1, next.min - cur.min)) * 100))
    : 100;
  return { ...cur, nextMin: next ? next.min : null, nextLabel: next ? next.label : null, pct };
}

function formatMaskedLearnerName(fullName, optIn, id) {
  if (!Number(optIn)) return `Learner #${Number(id || 100)}`;
  const words = String(fullName || "Student").trim().split(/\s+/).filter(Boolean);
  if (!words.length) return `Learner #${Number(id || 100)}`;
  const first = words[0].slice(0, 18);
  const lastInit = words.length > 1 ? ` ${words[words.length - 1].charAt(0).toUpperCase()}.` : "";
  return `${first}${lastInit}`;
}

async function awardStudentXp(env, student, eventType, refId, xpDelta) {
  const email = student?.email;
  if (!env.DB || !email || xpDelta <= 0) {
    return { awarded: false, xpAdded: 0, totalXp: 0, weeklyXp: 0, streak: Number(student?.current_streak || 0), tier: getPlacementTier(0) };
  }
  await ensureStudentTable(env);
  const { date: today, timestamp } = getISTDate();
  const curWeek = getISTWeekKey(today);
  const safeKey = `${String(eventType).slice(0, 24)}:${email}:${String(refId).slice(0, 120)}`;

  const ins = await env.DB.prepare(
    "INSERT OR IGNORE INTO xp_events (email, event_type, ref_id, xp_delta, event_key, created_at_ist) VALUES (?, ?, ?, ?, ?, ?)"
  )
    .bind(email, eventType, String(refId).slice(0, 120), xpDelta, safeKey, timestamp)
    .run();

  if (!ins.meta?.changes) {
    const existing = await env.DB.prepare("SELECT total_xp, weekly_xp, week_key FROM student_xp WHERE email = ?").bind(email).first();
    const totalXp = Number(existing?.total_xp || 0);
    return {
      awarded: false,
      xpAdded: 0,
      totalXp,
      weeklyXp: existing?.week_key === curWeek ? Number(existing?.weekly_xp || 0) : 0,
      streak: Number(student?.current_streak || 0),
      tier: getPlacementTier(totalXp),
    };
  }

  let totalAdded = xpDelta;
  let newStreak = Number(student?.current_streak || 0);
  let bestStreak = Number(student?.longest_streak || 0);
  const lastActive = String(student?.last_active_ist || "");

  if (lastActive !== today) {
    const yest = getISTYesterday(today);
    newStreak = lastActive === yest ? newStreak + 1 : 1;
    bestStreak = Math.max(bestStreak, newStreak);
    await env.DB.prepare(
      "UPDATE student_accounts SET current_streak = ?, longest_streak = ?, last_active_ist = ? WHERE email = ?"
    )
      .bind(newStreak, bestStreak, today, email)
      .run();

    const dailyIns = await env.DB.prepare(
      "INSERT OR IGNORE INTO xp_events (email, event_type, ref_id, xp_delta, event_key, created_at_ist) VALUES (?, 'daily_streak', ?, 10, ?, ?)"
    )
      .bind(email, today, `daily:${email}:${today}`, timestamp)
      .run();
    if (dailyIns.meta?.changes) totalAdded += 10;

    const milestoneBonus = newStreak === 3 ? 20 : newStreak === 7 ? 50 : newStreak === 30 ? 150 : 0;
    if (milestoneBonus > 0) {
      const mIns = await env.DB.prepare(
        "INSERT OR IGNORE INTO xp_events (email, event_type, ref_id, xp_delta, event_key, created_at_ist) VALUES (?, 'streak_milestone', ?, ?, ?, ?)"
      )
        .bind(email, `${newStreak}d`, milestoneBonus, `streak_m:${email}:${newStreak}:${today}`, timestamp)
        .run();
      if (mIns.meta?.changes) totalAdded += milestoneBonus;
    }
  }

  const prevXpRow = await env.DB.prepare("SELECT total_xp, weekly_xp, week_key FROM student_xp WHERE email = ?").bind(email).first();
  const nextTotal = Number(prevXpRow?.total_xp || 0) + totalAdded;
  const nextWeekly = (prevXpRow?.week_key === curWeek ? Number(prevXpRow?.weekly_xp || 0) : 0) + totalAdded;
  const nextTier = getPlacementTier(nextTotal);

  await env.DB.prepare(
    `INSERT INTO student_xp (email, total_xp, weekly_xp, week_key, tier_slug, updated_at) VALUES (?, ?, ?, ?, ?, ?)
     ON CONFLICT(email) DO UPDATE SET total_xp = excluded.total_xp, weekly_xp = excluded.weekly_xp, week_key = excluded.week_key, tier_slug = excluded.tier_slug, updated_at = excluded.updated_at`
  )
    .bind(email, nextTotal, nextWeekly, curWeek, nextTier.slug, timestamp)
    .run();

  return { awarded: true, xpAdded: totalAdded, totalXp: nextTotal, weeklyXp: nextWeekly, streak: newStreak, tier: nextTier };
}

const WEEKLY_CHALLENGE_MCQS = [
  {
    qid: "wc1",
    q: "Which SQL clause filters groups AFTER aggregate functions like COUNT() or AVG()?",
    options: ["WHERE", "HAVING", "ORDER BY"],
    correctIdx: 1,
    exp: "WHERE filters individual rows before grouping; HAVING filters grouped aggregates after GROUP BY.",
  },
  {
    qid: "wc2",
    q: "In Python, which data structure gives average O(1) membership lookups (`x in s`)?",
    options: ["list", "tuple", "set"],
    correctIdx: 2,
    exp: "Python sets use hash tables so `x in s` runs in O(1) average time vs O(n) for lists.",
  },
  {
    qid: "wc3",
    q: "What HTTP status code should a REST API return when a resource is successfully created via POST?",
    options: ["201 Created", "204 No Content", "302 Found"],
    correctIdx: 0,
    exp: "201 Created explicitly signals a new resource was provisioned (often with Location/ID).",
  },
  {
    qid: "wc4",
    q: "Why should backend code always use parameterized SQL queries instead of Python f-strings?",
    options: ["Prevents SQL Injection & lets DB cache query plans", "Forces automatic transactions", "Converts strings to JSON"],
    correctIdx: 0,
    exp: "Bound parameters keep user values strictly separated from SQL syntax, blocking injection attacks.",
  },
  {
    qid: "wc5",
    q: "In Git, which command creates and switches to a new branch safely without discarding commits?",
    options: ["git reset --hard", "git switch -c feat/api", "git clean -fd"],
    correctIdx: 1,
    exp: "`git switch -c <branch>` cleanly creates and checks out a new branch from your current HEAD.",
  },
];

function buildTopicQuickQuestions(lesson, topicId) {
  const pages = Array.isArray(lesson?.pages) ? lesson.pages : [];
  const pLast = pages[pages.length - 1] || {};
  const eps = Array.isArray(pLast.exam_points) ? pLast.exam_points.filter((e) => e?.concept && e?.interview_answer) : [];
  if (eps.length < 3) return [];
  const seed = String(topicId || "t").split("").reduce((acc, ch) => acc + ch.charCodeAt(0), 0);
  return eps.slice(0, 3).map((ep, idx) => {
    const others = eps.filter((_, j) => j !== idx);
    const d1 = String(others[0]?.interview_answer || "Re-runs the script without checking errors.").slice(0, 140);
    const d2 = String(others[1]?.interview_answer || "Stores everything in global mutable state.").slice(0, 140);
    const ans = String(ep.interview_answer).slice(0, 140);
    const correctIdx = (seed + idx) % 3;
    const opts = [d1, d2];
    opts.splice(correctIdx, 0, ans);
    return {
      qid: `q_${idx}`,
      q: `Concept Check — "${String(ep.concept).slice(0, 110)}": Which statement is accurate?`,
      options: opts,
      correctIdx,
      exp: ep.mcq_trap ? `Exam Trap: ${ep.mcq_trap}` : ans,
    };
  });
}

const TECH_SKILL_META = {
  python: { slug: "python", icon: "🐍", label: "Python" },
  sql: { slug: "sql", icon: "🗄️", label: "SQL" },
  javascript: { slug: "javascript", icon: "🟨", label: "JavaScript" },
  react: { slug: "react", icon: "⚛️", label: "React" },
  java: { slug: "java", icon: "☕", label: "Java" },
  "html-css": { slug: "html-css", icon: "🎨", label: "HTML & CSS" },
  "excel-powerbi": { slug: "excel-powerbi", icon: "📊", label: "Excel & Power BI" },
  "qa-testing": { slug: "qa-testing", icon: "🧪", label: "QA & Testing" },
};

function normalizeQuizLevel(raw) {
  const s = String(raw || "").trim().toLowerCase();
  if (!s || s === "beginner" || s === "beg" || s === "easy" || s === "basic" || s === "l1" || s === "1") return "beginner";
  if (s === "intermediate" || s === "int" || s === "inter" || s === "medium" || s === "med" || s === "l2" || s === "2") return "intermediate";
  if (s === "advanced" || s === "adv" || s === "hard" || s === "expert" || s === "senior" || s === "l3" || s === "3") return "advanced";
  return "";
}

function extractJobTechSlugs(job) {
  const text = [
    job?.company || "",
    ...(Array.isArray(job?.positions) ? job.positions : []),
    job?.highlights || "",
    job?.type || "",
  ]
    .join(" ")
    .toLowerCase();

  const rules = [
    ["python", /\b(python|fastapi|django|flask|pandas|numpy)\b/],
    ["sql", /\b(sql|mysql|postgres|postgresql|sqlite|rdbms|database)\b/],
    ["javascript", /\b(javascript|js|node(?:\.js)?|nodejs|typescript|ts|express)\b/],
    ["react", /\b(react|next(?:\.js)?|nextjs|frontend|redux)\b/],
    ["java", /\b(java|spring|springboot|spring\s+boot)\b/],
    ["html-css", /\b(html|css|html5|css3|tailwind|ui)\b/],
    ["excel-powerbi", /\b(excel|power\s*bi|powerbi|dax|tableau|analyst|analytics)\b/],
    ["qa-testing", /\b(qa|testing|tester|selenium|playwright|pytest|cypress|automation)\b/],
  ];

  const found = [];
  for (const [slug, rx] of rules) {
    if (rx.test(text)) found.push(slug);
  }
  return found.length ? found.slice(0, 5) : ["python", "sql", "html-css"];
}

async function getStudentWorkspaceStats(env, email) {
  const istNow = getISTDate();
  const curWeek = getISTWeekKey(istNow.date);
  const curMonth = istNow.date.slice(0, 7);
  const def = {
    atsCount: 0,
    roadmapCount: 0,
    totalXp: 0,
    weeklyXp: 0,
    streak: 0,
    rank: null,
    tier: getPlacementTier(0),
    quizPassedCount: 0,
    bonusClaimedThisMonth: false,
  };
  if (!env.DB || !email) return def;
  try {
    await ensureStudentTable(env);
    const bonusKey = `bonus_credit:${email}:${curMonth}`;
    const row = await env.DB.prepare(
      `SELECT
        (SELECT COUNT(*) FROM ats_history WHERE email = ?) AS atsCount,
        (SELECT COUNT(*) FROM roadmap_progress WHERE email = ?) AS roadmapCount,
        (SELECT COUNT(DISTINCT slug) FROM (
          SELECT topic_slug AS slug FROM mcq_attempts WHERE email = ? AND passed = 1
          UNION
          SELECT (tech_slug || ':' || level) AS slug FROM tech_progress WHERE email = ? AND qualified = 1
        )) AS quizPassedCount,
        (SELECT COUNT(*) FROM xp_events WHERE email = ? AND event_key = ?) AS bonusClaimed`
    )
      .bind(email, email, email, email, email, bonusKey)
      .first();
    const xpRow = await env.DB.prepare(
      "SELECT sx.total_xp, sx.weekly_xp, sx.week_key, sa.current_streak FROM student_accounts sa LEFT JOIN student_xp sx ON sa.email = sx.email WHERE sa.email = ?"
    )
      .bind(email)
      .first();
    const totalXp = Number(xpRow?.total_xp || 0);
    const weeklyXp = xpRow?.week_key === curWeek ? Number(xpRow?.weekly_xp || 0) : 0;
    const streak = Number(xpRow?.current_streak || 0);
    let rank = null;
    if (weeklyXp > 0) {
      const rRow = await env.DB.prepare(
        "SELECT 1 + COUNT(*) AS rnk FROM student_xp WHERE week_key = ? AND weekly_xp > ?"
      )
        .bind(curWeek, weeklyXp)
        .first();
      rank = Number(rRow?.rnk || 1);
    }
    return {
      atsCount: Number(row?.atsCount || 0),
      roadmapCount: Number(row?.roadmapCount || 0),
      quizPassedCount: Number(row?.quizPassedCount || 0),
      bonusClaimedThisMonth: Number(row?.bonusClaimed || 0) > 0,
      totalXp,
      weeklyXp,
      streak,
      rank,
      tier: getPlacementTier(totalXp),
    };
  } catch {
    return def;
  }
}

async function getStudentSession(request, env) {
  const secret = getStudentSecret(env);
  const raw = getCookie(request, "itjobs_student");
  if (!secret || !raw) return null;
  const payload = await verifySessionToken(raw, secret);
  if (!payload || !payload.email) return null;
  const currentMonth = getISTDate().date.slice(0, 7);
  if (env.DB) {
    try {
      await ensureStudentTable(env);
      const row = await env.DB.prepare(
        "SELECT id, google_sub, email, full_name, avatar_url, telegram_chat_id, telegram_username, target_city, plan, ats_credits_left, ats_reset_month, current_streak, longest_streak, last_active_ist, leaderboard_opt_in, created_at_ist, last_login_ist FROM student_accounts WHERE email = ?"
      )
        .bind(payload.email)
        .first();
      if (row) {
        if (row.ats_reset_month !== currentMonth) {
          await env.DB.prepare("UPDATE student_accounts SET ats_credits_left = 1, ats_reset_month = ? WHERE email = ?")
            .bind(currentMonth, payload.email)
            .run();
          row.ats_credits_left = 1;
          row.ats_reset_month = currentMonth;
        }
        return row;
      }
    } catch {
      return null;
    }
  }
  return {
    email: payload.email,
    full_name: payload.name || "Student",
    avatar_url: "",
    telegram_chat_id: "",
    telegram_username: "",
    target_city: "ahm",
    plan: "free",
    ats_credits_left: 1,
    ats_reset_month: currentMonth,
    created_at_ist: "",
    last_login_ist: "",
  };
}

const STUDENT_PORTAL_CSS = `
:root{
  color-scheme:light;
  --bg:#f6f8fc;--surface:#ffffff;--surface-alt:#f1f5f9;--border:#cbd5e1;--border-strong:#94a3b8;
  --text:#0a1931;--muted:#475569;--brand:#0a2463;--brand-hover:#14368a;
  --brand-soft:#eef3fb;--brand-text:#ffffff;--accent:#0f2952;--coral:#059669;--emerald:#059669;--emerald-soft:#ecfdf5;--indigo:#1e3a8a;
  --ok-bg:#ecfdf5;--ok-fg:#065f46;--warn-bg:#fef3c7;--warn-fg:#92400e;--err-bg:#fee2e2;--err-fg:#991b1b;
  --hero-grad:linear-gradient(180deg,#ffffff 0%,#f4f7fc 100%);
  --hairline:rgba(10,36,99,.11);
  --shadow-card:0 1px 3px rgba(10,36,99,.05),0 8px 24px rgba(10,36,99,.06);
  --shadow-lift:0 4px 12px rgba(10,36,99,.09),0 18px 36px rgba(10,36,99,.12);
}
*{box-sizing:border-box;margin:0;padding:0}
html,body{min-block-size:100dvh;inline-size:100%;max-inline-size:100%;overflow-x:hidden;background:var(--bg);color:var(--text);
  font-family:'Segoe UI',system-ui,-apple-system,sans-serif;line-height:1.5;accent-color:var(--brand)}
h1,h2,h3,h4{text-wrap:balance}
p{text-wrap:pretty}
:where(a,button,summary,input,select,textarea):focus-visible{outline:2.5px solid var(--brand);outline-offset:2px}
.topbar{position:sticky;inset-block-start:0;z-index:20;display:flex;align-items:safe center;justify-content:space-between;flex-wrap:wrap;gap:10px 12px;
  padding-block:10px;padding-inline:clamp(12px,2.5vw,32px);background:var(--surface);border-bottom:1px solid var(--hairline);box-shadow:0 2px 10px rgba(10,36,99,.05)}
.brand{display:flex;align-items:center;flex-wrap:wrap;gap:8px 10px;min-inline-size:0;font-weight:800;font-size:clamp(1rem,0.9rem + 0.6vw,1.25rem);color:var(--text);text-decoration:none;letter-spacing:-.015em}
.brand-mark{display:inline-grid;place-items:center;inline-size:34px;block-size:34px;border-radius:10px;background:var(--brand);color:#fff;font-size:1rem;box-shadow:0 3px 10px rgba(10,36,99,.22);flex-shrink:0}
.nav-actions{display:flex;align-items:center;gap:8px;flex-wrap:wrap;flex-wrap:balance;min-inline-size:0}
.nav-pill{display:inline-flex;align-items:center;justify-content:center;gap:6px;min-block-size:44px;padding:8px 14px;border-radius:999px;
  border:1px solid var(--border);background:var(--surface);color:var(--text);font-size:.84rem;font-weight:600;text-decoration:none;transition:border-color .15s,background .15s,box-shadow .15s}
.nav-pill.cta{background:var(--brand);border-color:var(--brand);color:#fff;box-shadow:0 3px 10px rgba(10,36,99,.18)}
.nav-pill.cta:hover{background:var(--brand-hover);border-color:var(--brand-hover)}
.nav-pill:hover{border-color:var(--brand)}
.hero-band{background-image:var(--hero-grad);padding-block:clamp(22px,4vw,44px);padding-inline:clamp(12px,3vw,36px);border-bottom:1px solid var(--hairline)}
.wrap{max-inline-size:min(1560px,calc(100% - 24px));inline-size:100%;margin-inline:auto}
.hero-grid{display:grid;grid-template-columns:1fr;gap:clamp(20px,4vw,38px);align-items:start}
@media(min-width:860px){.hero-grid{grid-template-columns:minmax(0,1.18fr) minmax(0,0.88fr)}}
.hero-copy{min-inline-size:0;padding-block-start:clamp(2px,1vw,10px)}
.eyebrow{display:inline-flex;align-items:center;gap:7px;padding:6px 13px;border-radius:999px;font-size:.78rem;font-weight:700;
  background:var(--brand-soft);color:var(--accent);border:1px solid rgba(10,36,99,.16);margin-block-end:14px}
.hero-copy h1{font-size:clamp(1.6rem,1.1rem + 2.2vw,2.55rem);font-weight:800;line-height:1.16;letter-spacing:-.025em;margin-block-end:12px}
.hero-copy h1 span{color:var(--brand)}
.hero-lead{font-size:clamp(.95rem,.9rem + .25vw,1.08rem);color:var(--muted);max-inline-size:54ch;margin-block-end:20px}
.hub-box{background:var(--surface);border:1px solid rgba(10,36,99,.14);border-radius:16px;padding:15px 16px;box-shadow:var(--shadow-card);margin-block-end:18px}
.hub-title{font-size:.75rem;font-weight:800;text-transform:uppercase;letter-spacing:.06em;color:var(--brand);padding-block-end:8px;border-block-end:1px solid var(--hairline);margin-block-end:10px}
.pill-row{display:flex;flex-wrap:wrap;flex-wrap:balance;gap:8px}
.hub-pill{display:inline-flex;align-items:center;gap:5px;padding:6px 12px;border-radius:999px;font-size:.78rem;font-weight:600;
  background:var(--surface-alt);border:1px solid var(--border);color:var(--text)}
.trust-strip{display:grid;grid-template-columns:repeat(auto-fit,minmax(min(130px,100%),1fr));gap:10px}
.trust-stat{background:var(--surface);border:1px solid var(--border);border-top:3px solid var(--brand);border-radius:12px;padding:11px 12px;box-shadow:0 2px 8px rgba(10,36,99,.04)}
.trust-stat strong{display:block;font-size:clamp(1rem,.9rem + .5vw,1.3rem);color:var(--brand);font-weight:800}
.trust-stat span{font-size:.76rem;color:var(--muted)}
.auth-shell{min-inline-size:0;background:var(--surface);border:1px solid rgba(10,36,99,.16);border-radius:20px;
  padding:clamp(18px,4vw,30px);box-shadow:0 18px 46px rgba(10,36,99,.11)}
.pill-badge{display:inline-flex;align-items:center;gap:5px;padding:5px 12px;border-radius:999px;font-size:.75rem;font-weight:700;background:var(--ok-bg);color:var(--ok-fg);margin-block-end:10px}
.auth-shell h2{font-size:clamp(1.2rem,1rem + .8vw,1.45rem);font-weight:800;letter-spacing:-.015em;margin-block-end:5px}
.sub{color:var(--muted);font-size:.86rem;margin-block-end:16px}
.alert{border-radius:12px;padding:11px 14px;font-size:.84rem;margin-block-end:14px;border:1px solid transparent}
.alert.err{background:var(--err-bg);color:var(--err-fg);border-color:currentColor}
.alert.warn{background:var(--warn-bg);color:var(--warn-fg);border-color:currentColor}
.alert.ok{background:var(--ok-bg);color:var(--ok-fg);border-color:currentColor}
.field{margin-block-end:14px}
label{display:block;font-size:.84rem;font-weight:700;margin-block-end:6px;color:var(--text)}
input[type=email],input[type=text],select{inline-size:100%;min-block-size:44px;padding:10px 13px;border-radius:10px;border:1px solid var(--border);
  background:var(--surface-alt);color:var(--text);font-size:.95rem}
input:focus,select:focus{outline:2.5px solid var(--brand);outline-offset:1px}
.privacy-aside{font-size:.78rem;color:var(--muted);margin-block-start:6px}
.btn-google{inline-size:100%;min-block-size:48px;display:flex;align-items:center;justify-content:center;gap:10px;padding:12px 16px;
  border-radius:999px;border:1px solid #cbd5e1;background:#ffffff;color:#1e293b;
  font-size:.95rem;font-weight:700;cursor:pointer;box-shadow:0 3px 10px rgba(15,23,42,.08);transition:.15s}
.btn-google:hover{background:#f8fafc;border-color:#94a3b8}
.btn-google:focus-visible,.btn-primary:focus-visible{outline:3px solid var(--accent);outline-offset:2px}
.unlock-list{list-style:none;margin-block-start:16px;padding-block-start:14px;border-top:1px solid var(--hairline);display:grid;gap:7px;font-size:.84rem;color:var(--muted)}
.unlock-list li strong{color:var(--text)}
.btn-primary{inline-size:100%;min-block-size:44px;padding:10px 18px;border-radius:999px;border:none;background:var(--brand);
  color:var(--brand-text);font-size:.9rem;font-weight:700;cursor:pointer;display:inline-flex;align-items:center;justify-content:center;gap:7px;
  box-shadow:0 3px 10px rgba(10,36,99,.18);transition:background .15s,transform .12s}
.btn-primary:hover{background:var(--brand-hover)}
.btn-primary:disabled{opacity:.55;cursor:not-allowed;box-shadow:none}
.btn-danger{min-block-size:44px;padding:9px 16px;border-radius:10px;border:1px solid #ef4444;background:transparent;color:#ef4444;font-size:.84rem;font-weight:700;cursor:pointer;
  display:inline-flex;align-items:center;justify-content:center;gap:6px}
.btn-danger:hover{background:#ef4444;color:#fff}
details.setup{margin-block-start:14px;border:1px dashed var(--border);border-radius:10px;padding:10px 12px;background:var(--surface-alt)}
details.setup summary{cursor:pointer;font-size:.8rem;font-weight:700;color:var(--accent);min-block-size:36px;display:flex;align-items:center}
details.setup p,details.setup code{font-size:.76rem;color:var(--muted);word-break:break-all}
.sec-block{padding-block:clamp(22px,4vw,36px);padding-inline:clamp(12px,3.5vw,24px)}
.sec-head{display:flex;align-items:baseline;justify-content:space-between;flex-wrap:wrap;gap:8px;margin-block-end:16px;padding-block-end:10px;border-block-end:1px solid var(--hairline)}
.sec-head h2{font-size:clamp(1.125rem,1rem + .6vw,1.4rem);font-weight:800;letter-spacing:-.015em}
.sec-head span{font-size:.82rem;color:var(--muted)}
.icon-badge{display:inline-grid;place-items:center;inline-size:38px;block-size:38px;border-radius:11px;background:var(--brand-soft);border:1px solid rgba(10,36,99,.16);color:var(--brand);font-size:1.1rem;flex-shrink:0}
.icon-badge.solid{background:var(--brand);border-color:var(--brand);color:#ffffff;box-shadow:0 4px 12px rgba(10,36,99,.2)}
.icon-badge.lg{inline-size:48px;block-size:48px;border-radius:14px;font-size:1.35rem}
.ws-sec-hdr{display:flex;align-items:flex-start;justify-content:space-between;flex-wrap:wrap;gap:12px;padding-block-end:14px;border-block-end:1px solid var(--hairline);margin-block-end:14px}
.ws-sec-title{display:flex;align-items:flex-start;gap:12px;min-inline-size:0;flex:1 1 240px}
.ws-sec-title h1,.ws-sec-title h2,.ws-sec-title h3{letter-spacing:-.018em;line-height:1.22}
.perks{display:grid;grid-template-columns:repeat(auto-fit,minmax(min(220px,100%),1fr));gap:14px}
.perk{grid-row:span 2;display:grid;grid-template-rows:auto 1fr;grid-template-rows:subgrid;gap:6px;
  background:var(--surface);border:1px solid var(--border);border-radius:16px;padding:18px;box-shadow:var(--shadow-card)}
.perk h3{font-size:.95rem;font-weight:700}
.perk p{font-size:.84rem;color:var(--muted)}
.dash-grid{display:grid;grid-template-columns:repeat(auto-fit,minmax(min(280px,100%),1fr));gap:16px;margin-block-start:18px}
.panel{background:var(--surface);border:1px solid var(--border);border-radius:18px;padding:clamp(15px,2.8vw,22px);min-inline-size:0;box-shadow:var(--shadow-card)}
.panel h2{font-size:1.05rem;font-weight:800;margin-block-end:8px;letter-spacing:-.01em}
.profile-row{display:flex;align-items:center;gap:14px;flex-wrap:wrap;margin-block-end:14px}
.avatar{inline-size:52px;block-size:52px;border-radius:50%;object-fit:cover;border:2px solid var(--accent);background:var(--surface-alt);
  display:flex;align-items:center;justify-content:center;font-weight:800;font-size:1.25rem;color:var(--accent)}
.meta-list{list-style:none;display:grid;gap:8px;font-size:.86rem;color:var(--muted)}
.meta-list strong{color:var(--text)}
.footer-note{text-align:center;padding:20px 14px 28px;font-size:.78rem;color:var(--muted);border-top:1px solid var(--hairline)}
textarea{inline-size:100%;padding:11px 13px;border-radius:10px;border:1px solid var(--border);
  background:var(--surface-alt);color:var(--text);font:inherit;font-size:max(1rem,1em);resize:vertical;min-block-size:120px}
.upload-dropzone{border:2px dashed rgba(10,36,99,.28);border-radius:16px;background:linear-gradient(180deg,#ffffff 0%,var(--brand-soft) 100%);
  padding:15px;display:grid;gap:11px;transition:border-color .16s ease,background .16s ease,box-shadow .16s ease}
.upload-dropzone:hover,.upload-dropzone:focus-within,.upload-dropzone.is-dragover{border-color:var(--brand);background:var(--brand-soft);box-shadow:0 0 0 3px rgba(10,36,99,.09)}
.dropzone-top{display:flex;align-items:flex-start;gap:12px;min-inline-size:0}
.dropzone-copy{min-inline-size:0;display:grid;gap:3px}
.dropzone-copy strong{font-size:.92rem;font-weight:800;color:var(--brand)}
.dropzone-pills{display:flex;flex-wrap:wrap;gap:6px}
.dz-pill{display:inline-flex;align-items:center;gap:4px;padding:3px 10px;border-radius:999px;font-size:.72rem;font-weight:800;letter-spacing:.03em;
  background:var(--surface);border:1px solid rgba(10,36,99,.18);color:var(--brand)}
.dz-pill.ok{background:var(--ok-bg);border-color:rgba(5,150,105,.3);color:var(--ok-fg)}
input[type=file]{inline-size:100%;min-block-size:44px;padding:7px 10px;border-radius:10px;border:1px solid rgba(10,36,99,.2);background:var(--surface);color:var(--text);font-size:.88rem;cursor:pointer}
input[type=file]::file-selector-button{min-block-size:38px;margin-inline-end:12px;padding:7px 14px;border-radius:8px;border:1px solid var(--brand);
  background:var(--brand);color:#fff;font-weight:700;cursor:pointer;transition:background .15s}
input[type=file]::file-selector-button:hover{background:var(--brand-hover)}
.btn-row{display:flex;flex-wrap:wrap;gap:10px;margin-block-start:12px}
.btn-secondary{min-block-size:44px;padding:9px 16px;border-radius:999px;border:1px solid var(--border);background:var(--surface-alt);
  color:var(--text);font-size:.88rem;font-weight:700;cursor:pointer;text-decoration:none;display:inline-flex;align-items:center;justify-content:center;gap:6px;transition:border-color .15s,background .15s}
.btn-secondary:hover{border-color:var(--brand);background:var(--brand-soft)}
fieldset.tpl-group{border:1px solid var(--border);border-radius:14px;padding:12px 14px;margin-block:14px;background:var(--surface)}
fieldset.tpl-group legend{padding-inline:8px;font-size:.84rem;font-weight:800;color:var(--brand)}
.tpl-grid{display:grid;grid-template-columns:repeat(auto-fit,minmax(min(170px,100%),1fr));gap:10px;margin-block-start:6px}
.tpl-opt{display:flex;align-items:flex-start;gap:8px;min-block-size:44px;padding:10px 12px;border-radius:10px;border:1px solid var(--border);
  background:var(--surface-alt);cursor:pointer;font-size:.84rem;transition:border-color .15s,background .15s}
.tpl-opt:has(:checked){border-color:var(--brand);background:var(--brand-soft)}
.tpl-opt input{margin-block-start:3px}
progress.ats-bar{appearance:none;border:0 solid;inline-size:100%;block-size:10px;border-radius:999px;overflow:clip;background:var(--surface-alt)}
progress.ats-bar::-webkit-progress-bar{background:transparent}
progress.ats-bar::-webkit-progress-value{background:var(--brand);border-radius:999px;transition:inline-size .3s}
progress.ats-bar::-moz-progress-bar{background:var(--brand);border-radius:999px;transition:inline-size .3s}
.score-cards{display:grid;grid-template-columns:repeat(auto-fit,minmax(min(130px,100%),1fr));gap:10px;margin-block:12px}
.score-tile{background:var(--surface-alt);border:1px solid var(--border);border-radius:12px;padding:12px;text-align:center}
.score-tile strong{display:block;font-size:clamp(1.3rem,1rem + 1vw,1.8rem);color:var(--brand)}
.paper-wrap{background:#e2e8f0;padding:clamp(10px,2vw,18px);border-radius:14px;margin-block-start:14px;overflow-x:auto;max-inline-size:100%}
.resume-paper{background:#ffffff;color:#111827;max-inline-size:794px;margin-inline:auto;padding:34px 38px;
  border-radius:6px;box-shadow:0 8px 28px rgba(15,23,42,.18);font-family:'Segoe UI',Arial,sans-serif;font-size:13px;line-height:1.45}
.resume-paper.tpl-classic h1{text-align:center;font-size:21px;letter-spacing:.03em;margin-bottom:4px;color:#0f172a}
.resume-paper.tpl-classic .r-contact{text-align:center;font-size:12px;color:#475569;margin-bottom:12px}
.resume-paper.tpl-classic .r-sec-title{font-size:12.5px;font-weight:800;text-transform:uppercase;letter-spacing:.06em;border-bottom:1.5px solid #1e293b;padding-bottom:2px;margin:12px 0 6px;color:#0f172a}
.resume-paper.tpl-tech{border-top:5px solid #1d4ed8}
.resume-paper.tpl-tech h1{font-size:22px;color:#1e3a8a;margin-bottom:3px}
.resume-paper.tpl-tech .r-contact{font-size:12px;color:#334155;margin-bottom:10px}
.resume-paper.tpl-tech .r-sec-title{font-size:12.5px;font-weight:800;text-transform:uppercase;color:#1d4ed8;border-bottom:1px solid #bfdbfe;padding-bottom:2px;margin:12px 0 6px}
.resume-paper.tpl-projects h1{font-size:20px;color:#0f172a;margin-bottom:3px}
.resume-paper.tpl-projects .r-contact{font-size:12px;color:#475569;padding-bottom:8px;border-bottom:2px solid #0f172a;margin-bottom:10px}
.resume-paper.tpl-projects .r-sec-title{font-size:12.5px;font-weight:800;background:#f1f5f9;padding:3px 8px;margin:11px 0 6px;color:#0f172a}
.resume-paper.tpl-compact{padding:24px 28px;font-size:12.2px;line-height:1.38}
.resume-paper.tpl-compact h1{font-size:18.5px;margin-bottom:2px;color:#0f172a}
.resume-paper.tpl-compact .r-contact{font-size:11.5px;color:#475569;margin-bottom:8px}
.resume-paper.tpl-compact .r-sec-title{font-size:11.8px;font-weight:800;text-transform:uppercase;border-bottom:1px solid #94a3b8;margin:9px 0 4px;color:#1e293b}
.resume-paper ul{padding-inline-start:18px;margin-block:3px 6px}
.resume-paper .r-item-hdr{display:flex;justify-content:space-between;gap:8px;font-weight:700;margin-top:5px;flex-wrap:wrap}
@media print{
  body{background:#fff !important;color:#000 !important}
  .topbar,.no-print,.footer-note,.protected-zone,.wm-overlay{display:none !important}
  .print-lock-msg{display:block !important;padding:48px 20px;text-align:center;font-size:18px;font-weight:700}
  .wrap,.panel,.paper-wrap{padding:0 !important;margin:0 !important;border:none !important;background:#fff !important;box-shadow:none !important}
  .resume-paper{box-shadow:none !important;padding:0 !important;max-inline-size:100% !important}
  @page{size:A4;margin:12mm}
}
.print-lock-msg{display:none}
.nav-pill[aria-current="page"]{background:var(--brand);border-color:var(--brand);color:#fff}
.protected-zone{user-select:none;-webkit-user-select:none;-webkit-touch-callout:none;position:relative;min-inline-size:0;display:grid;gap:14px}
.wm-overlay{position:fixed;inset:0;pointer-events:none;z-index:45;opacity:.08;background-repeat:repeat}
.breadcrumb{margin-block-end:2px}
.breadcrumb > ol{list-style:none;display:flex;flex-wrap:wrap;align-items:center;gap:2px 4px;padding:0;margin:0}
.breadcrumb > ol > li{display:inline-flex;align-items:center;gap:4px;min-inline-size:0}
.breadcrumb > ol > li + li::before{content:"›" / "";color:var(--muted);font-weight:700;font-size:1rem;line-height:1}
.breadcrumb > ol > li > a{display:inline-flex;align-items:center;min-block-size:44px;padding:4px 9px;border-radius:8px;
  font-size:.84rem;font-weight:600;color:var(--muted);text-decoration:none;overflow-wrap:anywhere;transition:color .15s,background .15s}
.breadcrumb > ol > li > a:hover{color:var(--brand);background:var(--brand-soft);text-decoration:underline;text-underline-offset:3px}
.breadcrumb > ol > li > a:focus-visible{outline:2.5px solid var(--brand);outline-offset:2px;position:relative;z-index:1}
.breadcrumb > ol > li > a[aria-current="page"]{color:var(--brand);font-weight:800;background:var(--brand-soft)}
@media(forced-colors:active){
  .breadcrumb > ol > li > a[aria-current="page"]{text-decoration:underline;border:1px solid LinkText}
}
.bento-hero{position:relative;overflow:clip;border-radius:22px;padding:clamp(16px,3.4vw,30px);min-inline-size:0;
  background:linear-gradient(135deg,#ffffff 0%,var(--brand-soft) 100%);border:1px solid rgba(10,36,99,.16);
  box-shadow:var(--shadow-card);margin-block-end:16px}
.bento-grid{display:grid;grid-template-columns:repeat(auto-fill,minmax(min(280px,100%),1fr));gap:16px}
.role-bento{grid-row:span 3;display:grid;grid-template-rows:auto 1fr auto;grid-template-rows:subgrid;gap:12px;min-inline-size:0;
  background:var(--surface);border:1px solid var(--border);border-radius:20px;padding:20px;text-decoration:none;color:var(--text);
  box-shadow:var(--shadow-card);transition:transform .18s ease,border-color .18s ease,box-shadow .18s ease}
.role-bento:hover{transform:translateY(-3px);border-color:var(--brand);box-shadow:var(--shadow-lift)}
.role-top{display:flex;align-items:center;justify-content:space-between;gap:10px}
.role-icon{inline-size:46px;block-size:46px;border-radius:14px;background:var(--brand-soft);border:1px solid rgba(10,36,99,.16);
  display:grid;place-items:center;font-size:23px;flex-shrink:0}
.lvl-pill{padding:4px 10px;border-radius:999px;font-size:.74rem;font-weight:700;border:1px solid var(--border);background:var(--surface-alt)}
.lvl-pill.beg{background:var(--ok-bg);color:var(--ok-fg);border-color:transparent}
.lvl-pill.int{background:var(--warn-bg);color:var(--warn-fg);border-color:transparent}
.lvl-pill.adv{background:var(--brand-soft);color:var(--accent);border-color:transparent}
.role-mid h2{font-size:1.06rem;font-weight:800;margin-block-end:4px;line-height:1.25}
.role-mid p{font-size:.84rem;color:var(--muted);margin-block-end:10px}
.chip-mini{display:inline-block;padding:3px 9px;border-radius:7px;font-size:.74rem;font-weight:600;
  background:var(--surface-alt);border:1px solid var(--border);color:var(--muted);margin:0 5px 5px 0}
.role-foot{padding-block-start:10px;border-top:1px solid var(--hairline);display:flex;align-items:center;justify-content:space-between;gap:10px;font-size:.84rem;font-weight:700;color:var(--accent)}
.filter-strip{display:flex;gap:8px;max-inline-size:100%;overflow-x:auto;padding-block-end:6px;margin-block-end:18px;scrollbar-width:auto}
.filter-btn{flex:none;min-block-size:44px;padding:8px 15px;border-radius:999px;border:1px solid var(--border);background:var(--surface);
  color:var(--text);font-size:.84rem;font-weight:700;cursor:pointer;text-decoration:none;display:inline-flex;align-items:center;justify-content:center;gap:6px;transition:border-color .15s,background .15s}
.filter-btn:hover{border-color:var(--brand);background:var(--brand-soft)}
.filter-btn[aria-pressed="true"],.filter-btn[aria-current="page"]{background:var(--brand);border-color:var(--brand);color:#fff}
.phase-stack{display:grid;gap:14px;margin-block-start:12px}
details.phase-bento{background:var(--surface);border:1px solid var(--border);border-radius:18px;overflow:clip;box-shadow:var(--shadow-card)}
details.phase-bento[open]{border-color:var(--brand)}
details.phase-bento > summary{list-style:none;display:flex;align-items:center;flex-wrap:wrap;gap:10px;min-block-size:52px;padding:14px 18px;cursor:pointer;font-weight:800;font-size:clamp(.96rem,.9rem + .3vw,1.08rem)}
details.phase-bento > summary::-webkit-details-marker{display:none}
details.phase-bento > summary::before{content:"▸";display:inline-block;font-size:16px;color:var(--accent);transition:rotate .2s}
details.phase-bento[open] > summary::before{rotate:90deg}
details.phase-bento::details-content{interpolate-size:allow-keywords;overflow:clip;contain:layout}
details.phase-bento:not([open])::details-content{block-size:0}
@media(prefers-reduced-motion:no-preference){
  details.phase-bento::details-content{transition:block-size .24s ease,content-visibility .24s ease allow-discrete}
}
.phase-body{padding:4px 18px 18px;border-top:1px solid var(--hairline);display:grid;gap:12px}
.topic-grid{display:grid;grid-template-columns:repeat(auto-fill,minmax(min(260px,100%),1fr));gap:9px;margin-block-start:8px}
.topic-card{display:flex;align-items:flex-start;gap:10px;min-block-size:44px;padding:11px 13px;border-radius:12px;border:1px solid var(--border);
  background:var(--surface-alt);cursor:pointer;font-size:.86rem;font-weight:500;transition:border-color .15s,background .15s}
.topic-card:hover{border-color:var(--accent)}
.topic-card:has(:checked){border-color:var(--emerald);background:var(--ok-bg);color:var(--ok-fg)}
.topic-card input[type=checkbox]{inline-size:18px;block-size:18px;margin-block-start:2px;flex-shrink:0;cursor:pointer}
.subhead-chip{grid-column:1 / -1;font-size:.76rem;font-weight:800;text-transform:uppercase;letter-spacing:.05em;color:var(--accent);padding-block-start:6px}
.concept-grid{display:grid;grid-template-columns:repeat(auto-fill,minmax(min(250px,100%),1fr));gap:10px;margin-block-start:4px}
.concept-bento{background:var(--surface-alt);border:1px solid var(--border);border-inline-start:3.5px solid var(--brand);border-radius:12px;padding:11px 13px}
.concept-bento strong{display:block;font-size:.86rem;margin-block-end:3px;color:var(--text)}
.concept-bento span{font-size:.8rem;color:var(--muted)}
.copy-toast{position:fixed;inset-block-end:20px;inset-inline:50% auto;translate:-50% 0;z-index:60;
  background:#0f172a;color:#f8fafc;border:1px solid #334155;padding:10px 18px;border-radius:999px;font-size:.84rem;font-weight:700;box-shadow:0 10px 30px rgba(0,0,0,.35)}
.account-trigger{display:inline-flex;align-items:center;gap:8px;min-block-size:44px;padding:5px 12px 5px 6px;border-radius:999px;
  border:1px solid var(--border);background:var(--surface-alt);color:var(--text);font:inherit;font-size:.84rem;font-weight:700;cursor:pointer;transition:border-color .15s,background .15s}
.account-trigger:hover{border-color:var(--accent)}
.account-trigger:focus-visible{outline:2.5px solid var(--accent);outline-offset:2px}
.account-trigger[aria-expanded="true"],.account-trigger.is-current{border-color:var(--brand);background:var(--brand-soft)}
.acct-mini-av{inline-size:28px;block-size:28px;border-radius:50%;object-fit:cover;background:var(--brand);color:#fff;
  display:inline-grid;place-items:center;font-size:.76rem;font-weight:800;flex-shrink:0}
.acct-caret{font-size:11px;color:var(--muted);transition:rotate .15s}
.account-trigger[aria-expanded="true"] .acct-caret{rotate:180deg}
.account-popover{min-inline-size:248px;max-inline-size:min(300px,calc(100vw - 16px));padding:6px;border-radius:16px;
  border:1px solid var(--border);background:var(--surface);color:var(--text);box-shadow:0 18px 42px rgba(15,23,42,.18)}
@supports not selector(:popover-open){[popover]:not(.\\:popover-open){display:none}}
[popover]:is(:popover-open,.\\:popover-open){display:block}
@supports(position-area:block-end){
  [popover]:has(> [focusgroup~="menu"]){
    position-area:block-end span-inline-start;
    position-try-fallbacks:flip-block,flip-inline,flip-block flip-inline;
    inset:auto;
    margin:6px 0 0;
  }
}
@supports not (position-area:block-end){
  .account-popover{position:fixed;inset:auto;margin:0}
}
@media(prefers-reduced-motion:no-preference){
  @supports selector(:popover-open){
    [popover]:has(> [focusgroup~="menu"]){
      opacity:0;
      translate:0 -.25rem;
      transition:opacity,translate,display,overlay;
      transition-duration:.15s;
      transition-behavior:allow-discrete;
    }
    [popover]:has(> [focusgroup~="menu"]):popover-open{
      opacity:1;
      translate:0 0;
      transition-duration:.1s;
    }
    @starting-style{
      [popover]:has(> [focusgroup~="menu"]):popover-open{opacity:0;translate:0 -.25rem}
    }
  }
}
.account-head{padding:10px 12px 9px;border-bottom:1px solid var(--hairline);margin-block-end:4px;display:grid;gap:2px}
.account-head strong{font-size:.86rem;font-weight:800;color:var(--text);overflow:hidden;text-overflow:ellipsis;white-space:nowrap}
.account-head span{font-size:.76rem;color:var(--muted);overflow:hidden;text-overflow:ellipsis;white-space:nowrap}
[focusgroup~="menu"]{--menu-icon-size:1.25rem;display:grid;gap:2px}
[focusgroup~="menu"] > a,[focusgroup~="menu"] > button{
  display:flex;align-items:center;gap:.55rem;inline-size:100%;min-block-size:44px;padding:9px 11px;border-radius:10px;border:0;
  background:transparent;color:var(--text);font:inherit;font-size:.86rem;font-weight:600;text-decoration:none;cursor:pointer;text-align:start}
[focusgroup~="menu"] > a:hover,[focusgroup~="menu"] > button:hover{background:var(--surface-alt)}
[focusgroup~="menu"] > a:focus-visible,[focusgroup~="menu"] > button:focus-visible{background:var(--brand-soft);color:var(--accent);outline:2px solid var(--accent);outline-offset:-2px}
[focusgroup~="menu"] .mi-icon{flex:none;inline-size:var(--menu-icon-size);text-align:center}
[focusgroup~="menu"] .hint{margin-inline-start:auto;font-size:.72rem;font-weight:700;padding:2px 8px;border-radius:999px;background:var(--brand-soft);color:var(--accent)}
[focusgroup~="menu"] > hr{border:0;border-top:1px solid var(--hairline);margin-block:4px}
[focusgroup~="menu"] > a.mi-danger{color:#ef4444}
[focusgroup~="menu"] > a.mi-danger:hover,[focusgroup~="menu"] > a.mi-danger:focus-visible{background:var(--err-bg);color:var(--err-fg)}
.acct-table-wrap{overflow-x:auto;max-inline-size:100%;border:1px solid var(--border);border-radius:12px;margin-block-start:12px}
.acct-table{inline-size:100%;border-collapse:collapse;font-size:.84rem}
.acct-table th,.acct-table td{padding:10px 12px;border-bottom:1px solid var(--border);text-align:start;white-space:nowrap}
.acct-table th{background:var(--surface-alt);font-size:.75rem;font-weight:800;text-transform:uppercase;letter-spacing:.04em;color:var(--muted)}
.acct-table tr:last-child td{border-bottom:0}
.topic-card.has-lesson{position:relative;border:1.5px solid var(--border);transition:border-color .15s,background .15s,transform .15s}
.topic-card.has-lesson input.rm-chk{position:relative;z-index:1}
.topic-card.has-lesson .topic-card-body{display:grid;gap:5px;min-inline-size:0;flex:1}
.topic-card.has-lesson a.card-link{color:var(--text);text-decoration:none;font-weight:700;overflow-wrap:anywhere}
.topic-card.has-lesson a.card-link::after{content:"";position:absolute;inset:0}
.topic-card.has-lesson a.card-link:focus-visible{outline:none}
.topic-card.has-lesson:has(a.card-link:focus-visible){outline:2.5px solid var(--accent);outline-offset:2px}
.topic-card.has-lesson:has(a.card-link:hover){border-color:var(--accent);transform:translateY(-1px)}
.lesson-cta{font-size:.78rem;font-weight:800;color:var(--accent)}
.topic-card:has(:checked) .lesson-cta{color:var(--ok-fg)}
.lesson-tabs{display:flex;flex-wrap:wrap;gap:8px;margin-block:14px 4px}
.lesson-tab{display:inline-flex;align-items:center;gap:6px;min-block-size:44px;padding:.5rem 1rem;border-radius:999px;
  border:1px solid var(--border);background:var(--surface);color:var(--text);font-size:.86rem;font-weight:700;text-decoration:none;transition:border-color .15s,background .15s}
.lesson-tab:hover{border-color:var(--brand);background:var(--brand-soft)}
.lesson-tab[aria-current="page"]{background:var(--brand);border-color:var(--brand);color:#fff}
.lesson-prose{display:grid;gap:1.15rem;min-inline-size:0}
.lesson-prose h1,.lesson-prose h2,.lesson-prose h3{text-wrap:balance;line-height:1.25}
.lesson-prose p,.lesson-prose li{max-inline-size:66ch;line-height:1.68;font-size:.98rem;text-wrap:pretty;overflow-wrap:break-word}
.lesson-sec{background:var(--surface);border:1px solid var(--border);border-radius:18px;padding:clamp(1rem,2.5vw,1.5rem);display:grid;gap:.8rem;min-inline-size:0;box-shadow:var(--shadow-card)}
.lesson-sec h2{font-size:clamp(1.08rem,.95rem + .5vw,1.3rem);color:var(--text);padding-block-end:8px;border-block-end:1px solid var(--hairline)}
.lesson-list{padding-inline-start:1.25rem;display:grid;gap:.55rem}
.lesson-table-wrap{overflow-x:auto;max-inline-size:100%;border:1px solid var(--border);border-radius:12px}
.lesson-table{inline-size:100%;border-collapse:collapse;font-size:.9rem;line-height:1.5}
.lesson-table th,.lesson-table td{padding:.65rem .85rem;border-bottom:1px solid var(--border);text-align:start;vertical-align:top;overflow-wrap:break-word}
.lesson-table th{background:var(--surface-alt);font-weight:800;color:var(--accent);text-wrap:balance}
.lesson-table tr:last-child td{border-bottom:0}
.tier-card{border:1px solid var(--border);border-radius:16px;overflow:clip;background:var(--surface);min-inline-size:0;box-shadow:var(--shadow-card)}
.tier-head{padding:.8rem 1.15rem;border-bottom:1px solid var(--border);display:flex;align-items:center;justify-content:space-between;flex-wrap:wrap;gap:8px;background:var(--surface-alt)}
.tier-head h3{font-size:1.05rem;font-weight:800;margin:0}
.tier-body{padding:1.05rem 1.15rem;display:grid;gap:.8rem;min-inline-size:0}
.code-box{background:#0b1220;color:#e2e8f0;border:1px solid #24334d;border-radius:12px;padding:.9rem 1rem;max-inline-size:100%;
  font-family:'Cascadia Code','Fira Code',Consolas,monospace;font-size:.86rem;line-height:1.58;overflow-x:auto;white-space:pre;tab-size:4}
.out-box{background:var(--surface-alt);border:1px dashed var(--border);border-inline-start:3.5px solid #10b981;max-inline-size:100%;
  border-radius:10px;padding:.75rem .95rem;font-family:'Cascadia Code','Fira Code',Consolas,monospace;font-size:.84rem;line-height:1.5;overflow-x:auto;white-space:pre-wrap;color:var(--text)}
.scenario-card{border:1.5px solid var(--brand);border-radius:18px;padding:clamp(1rem,2.6vw,1.5rem);min-inline-size:0;box-shadow:var(--shadow-card);
  background:linear-gradient(155deg,var(--brand-soft),var(--surface));display:grid;gap:.85rem}
.quiz-prep-item{background:var(--surface-alt);border:1px solid var(--border);border-inline-start:3.5px solid var(--coral);
  border-radius:12px;padding:.85rem 1rem;display:grid;gap:.35rem}
.lesson-foot{display:flex;align-items:center;justify-content:space-between;flex-wrap:wrap;gap:12px;
  background:var(--surface);border:1px solid var(--border);border-radius:18px;padding:1rem 1.2rem;margin-block-start:1rem;box-shadow:var(--shadow-card)}
.wallet-pill{display:inline-flex;align-items:center;gap:6px;min-block-size:44px;padding:6px 13px;border-radius:999px;
  border:1px solid rgba(10,36,99,.2);background:var(--brand-soft);color:var(--accent);font-size:.84rem;font-weight:700;text-decoration:none;white-space:nowrap}
.wallet-pill:hover{border-color:var(--brand)}
.app-shell{max-inline-size:100%;inline-size:100%;padding-inline:clamp(12px,2.2vw,30px);display:grid;grid-template-columns:minmax(0,1fr);gap:18px;align-items:start}
@media(min-width:960px){.app-shell{grid-template-columns:268px minmax(0,1fr);gap:24px}}
.ws-sidebar{min-inline-size:0;display:grid;gap:12px}
@media(min-width:960px){.ws-sidebar{position:sticky;inset-block-start:76px;max-block-size:calc(100dvh - 94px);overflow-y:auto;overscroll-behavior:contain}}
.ws-profile-card{background:var(--surface);border:1px solid var(--border);border-radius:18px;padding:15px;display:flex;align-items:center;gap:12px;box-shadow:var(--shadow-card)}
.ring-wrap{--pct:65;position:relative;inline-size:58px;block-size:58px;border-radius:50%;padding:3.5px;flex-shrink:0;
  background:conic-gradient(var(--emerald) calc(var(--pct) * 1%), var(--border) 0);display:grid;place-items:center}
.ring-inner{inline-size:100%;block-size:100%;border-radius:50%;background:var(--surface);display:grid;place-items:center;overflow:hidden;font-weight:800;font-size:1.125rem;color:var(--brand)}
.ring-inner img{inline-size:100%;block-size:100%;object-fit:cover;display:block}
.ring-tag{position:absolute;inset-block-end:-5px;inset-inline:50% auto;translate:-50% 0;padding:1px 7px;border-radius:999px;
  background:var(--emerald);color:#fff;font-size:10px;font-weight:800;border:2px solid var(--surface);white-space:nowrap}
.ws-nav-card{background:var(--surface);border:1px solid var(--border);border-radius:18px;padding:10px;box-shadow:var(--shadow-card)}
.ws-nav-title{font-size:11px;font-weight:800;text-transform:uppercase;letter-spacing:.06em;color:var(--muted);padding:6px 10px 4px;display:none}
.ws-nav-links{display:flex;gap:8px;max-inline-size:100%;overflow-x:auto;scrollbar-width:none;-webkit-overflow-scrolling:touch}
.ws-nav-links::-webkit-scrollbar{display:none}
.ws-link{flex:none;display:inline-flex;align-items:center;gap:8px;min-block-size:44px;padding:8px 13px;border-radius:12px;
  border:1px solid var(--border);background:var(--surface-alt);color:var(--text);font-size:.86rem;font-weight:600;text-decoration:none;white-space:nowrap;transition:border-color .15s,background .15s}
.ws-link:hover{border-color:var(--accent)}
.ws-link[aria-current="page"]{background:var(--brand);border-color:var(--brand);color:#ffffff;font-weight:800}
.ws-badge{margin-inline-start:auto;font-size:11px;font-weight:800;padding:2px 7px;border-radius:999px;background:var(--brand-soft);color:var(--brand)}
.ws-link[aria-current="page"] .ws-badge{background:rgba(255,255,255,.22);color:#ffffff}
.ws-quest-card{display:none;background:linear-gradient(155deg,var(--brand-soft),var(--surface));border:1px solid rgba(10,36,99,.15);border-radius:16px;padding:14px;box-shadow:var(--shadow-card)}
@media(min-width:960px){
  .ws-nav-card{padding:12px;display:grid;gap:4px}
  .ws-nav-title{display:block}
  .ws-nav-links{flex-direction:column;overflow-x:visible;gap:4px}
  .ws-link{border-color:transparent;background:transparent;inline-size:100%;justify-content:flex-start}
  .ws-link:hover{background:var(--surface-alt);border-color:var(--border)}
  .ws-quest-card{display:grid;gap:8px}
}
@media(max-width:759px){.has-ws-rail .top-desk-link{display:none}}
.ws-main{min-inline-size:0;display:grid;gap:16px}
.kpi-strip{display:grid;grid-template-columns:repeat(2,minmax(0,1fr));gap:10px}
@media(min-width:700px){.kpi-strip{grid-template-columns:repeat(4,minmax(0,1fr));gap:12px}}
.kpi-tile{background:var(--surface);border:1px solid var(--border);border-top:3px solid var(--brand);border-radius:16px;padding:14px 16px;min-inline-size:0;
  display:grid;gap:4px;box-shadow:var(--shadow-card);transition:transform .15s,box-shadow .15s}
.kpi-tile:hover{transform:translateY(-2px);box-shadow:var(--shadow-lift)}
.kpi-tile.ok{border-top-color:var(--emerald)}
.kpi-tile small{font-size:.72rem;font-weight:800;color:var(--muted);text-transform:uppercase;letter-spacing:.05em}
.kpi-tile strong{font-size:clamp(1.1rem,.95rem + .6vw,1.42rem);font-weight:800;color:var(--text)}
.kpi-tile span{font-size:.77rem;color:var(--muted);overflow-wrap:break-word}
.ats-studio-grid{display:grid;grid-template-columns:minmax(0,1fr);gap:16px;align-items:start}
@media(min-width:820px){.ats-studio-grid{grid-template-columns:minmax(0,1.16fr) minmax(0,0.84fr)}}
.studio-col{min-inline-size:0;display:grid;gap:14px}
.ats-radial{--score:0;--ring-col:var(--brand);inline-size:106px;block-size:106px;border-radius:50%;padding:8px;flex-shrink:0;
  background:conic-gradient(var(--ring-col) calc(var(--score) * 1%), var(--border) 0);display:grid;place-items:center}
.ats-radial-in{inline-size:100%;block-size:100%;border-radius:50%;background:var(--surface);display:grid;place-content:center;text-align:center}
.ats-radial-in strong{font-size:1.35rem;font-weight:800;line-height:1.1;color:var(--text)}
.ats-radial-in small{font-size:.7rem;font-weight:700;color:var(--muted)}
.bar-row{display:grid;gap:4px}
.bar-lbl{display:flex;justify-content:space-between;font-size:.78rem;font-weight:700;color:var(--muted)}
.bar-track{block-size:7px;border-radius:999px;background:var(--surface-alt);border:1px solid var(--border);overflow:clip}
.bar-fill{block-size:100%;background:linear-gradient(90deg,var(--brand),var(--emerald));border-radius:999px;transition:inline-size .35s ease}
.demo-card{background:var(--surface);border:1px solid var(--border);border-radius:20px;padding:clamp(16px,2.8vw,22px);box-shadow:var(--shadow-card);display:grid;gap:14px;min-inline-size:0}
.fix-chip{display:flex;align-items:center;justify-content:space-between;gap:10px;inline-size:100%;min-block-size:44px;padding:10px 12px;border-radius:12px;
  border:1px solid var(--border);background:var(--surface-alt);color:var(--text);font:inherit;font-size:.84rem;font-weight:600;cursor:pointer;text-align:start;transition:border-color .15s,background .15s}
.fix-chip:hover{border-color:var(--brand)}
.fix-chip[aria-pressed="true"]{background:var(--ok-bg);border-color:var(--emerald);color:var(--ok-fg)}
.fix-pts{padding:2px 9px;border-radius:999px;font-size:.74rem;font-weight:800;background:var(--brand-soft);color:var(--accent);flex-shrink:0}
.fix-chip[aria-pressed="true"] .fix-pts{background:var(--emerald);color:#fff}
.tab-bar{display:flex;gap:6px;max-inline-size:100%;overflow-x:auto;scroll-snap-type:inline proximity;border-bottom:1px solid var(--hairline);margin-block-end:18px;scrollbar-width:none;-webkit-overflow-scrolling:touch}
.tab-bar::-webkit-scrollbar{display:none}
.tab-btn{position:relative;flex:none;scroll-snap-align:start;display:inline-flex;align-items:center;gap:8px;min-block-size:46px;padding:10px 18px;
  border:0;background:transparent;color:var(--muted);font:inherit;font-size:.9rem;font-weight:700;cursor:pointer;white-space:nowrap}
.tab-btn:hover{color:var(--text)}
.tab-btn[aria-selected="true"]{color:var(--brand)}
.tab-btn[aria-selected="true"]::after{content:"";position:absolute;inset:auto 0 0;border-block-end:3px solid var(--brand)}
@media(forced-colors:active){.tab-btn[aria-selected="true"]::after{border-block-end-color:Highlight}}
.tab-panel-card{background:var(--surface);border:1px solid var(--border);border-radius:20px;padding:clamp(16px,3vw,28px);box-shadow:var(--shadow-card);min-inline-size:0}
.jobs-grid{display:grid;grid-template-columns:repeat(auto-fit,minmax(min(320px,100%),1fr));gap:16px}
.job-card{background:var(--surface);border:1px solid var(--border);border-radius:18px;padding:clamp(15px,2.5vw,20px);min-inline-size:0;display:grid;gap:12px;align-content:space-between;
  box-shadow:var(--shadow-card);transition:border-color .15s,box-shadow .15s,transform .15s}
.job-card:hover{border-color:var(--brand);box-shadow:var(--shadow-lift);transform:translateY(-2px)}
.fit-pill{display:inline-flex;align-items:center;gap:5px;padding:4px 11px;border-radius:999px;font-size:.76rem;font-weight:800;white-space:nowrap}
.fit-pill.high{background:var(--ok-bg);color:var(--ok-fg)}
.fit-pill.mid{background:var(--brand-soft);color:var(--brand)}
.fit-pill.low{background:var(--warn-bg);color:var(--warn-fg)}
.fit-detail-box{background:var(--surface-alt);border:1px solid var(--border);border-inline-start:3px solid var(--brand);border-radius:12px;padding:10px 12px;font-size:.8rem;display:grid;gap:6px;overflow-wrap:break-word}
.prep-grid{display:grid;grid-template-columns:repeat(auto-fit,minmax(min(300px,100%),1fr));gap:15px}
.prep-card{background:var(--surface);border:1px solid var(--border);border-radius:18px;padding:clamp(15px,2.5vw,20px);min-inline-size:0;
  display:grid;grid-template-rows:auto 1fr auto;gap:12px;align-content:start;box-shadow:var(--shadow-card);transition:border-color .15s,box-shadow .15s,transform .15s}
.prep-card:hover{border-color:rgba(10,36,99,.4);box-shadow:var(--shadow-lift);transform:translateY(-2px)}
.prep-card-foot{display:grid;gap:10px}
.prep-ans{background:var(--brand-soft);border-inline-start:3.5px solid var(--brand);border-radius:10px;padding:11px 13px;font-size:.84rem;color:var(--text);display:grid;gap:6px}
.skill-pill-row{display:flex;flex-wrap:wrap;gap:6px;margin-bottom:8px}
.skill-pill{display:inline-flex;align-items:center;gap:4px;padding:3px 9px;border-radius:999px;font-size:.74rem;font-weight:700;background:var(--brand-soft);border:1px solid rgba(10,36,99,.16);color:var(--brand)}
.skill-pill.qualified{background:var(--ok-bg);border-color:rgba(5,150,105,.35);color:var(--ok-fg)}
.skill-pill.attempted{background:var(--warn-bg);border-color:rgba(146,64,14,.28);color:var(--warn-fg)}
dialog.pre-apply-dialog{margin:auto;border:1px solid var(--border);border-radius:20px;padding:0;inline-size:min(760px,calc(100vw - 24px));max-block-size:min(90dvh,860px);background:var(--surface);color:var(--text);box-shadow:var(--shadow-lift);overflow:auto}
dialog.pre-apply-dialog:modal{overscroll-behavior:contain}
dialog.pre-apply-dialog::backdrop{overflow:hidden;overscroll-behavior:contain;background:rgba(10,36,99,.45);backdrop-filter:blur(2px)}
.dlg-head{position:sticky;inset-block-start:0;z-index:2;display:flex;align-items:flex-start;justify-content:space-between;gap:12px;padding:16px 20px;background:var(--surface);border-bottom:1px solid var(--hairline)}
.dlg-head h1{font-size:clamp(1.08rem,.95rem + .6vw,1.32rem);font-weight:800;line-height:1.25;color:var(--brand)}
.dlg-close{flex-shrink:0;min-inline-size:44px;min-block-size:44px;border-radius:999px;border:1px solid var(--border);background:var(--surface-alt);color:var(--text);font-size:1rem;font-weight:800;cursor:pointer;display:grid;place-items:center}
.dlg-close:hover{border-color:var(--brand);background:var(--brand-soft)}
.dlg-body{padding:18px 20px 22px;display:grid;gap:14px}
.quiz-q-card{border:1px solid var(--border);border-radius:14px;padding:14px;background:var(--surface);display:grid;gap:8px}
.quiz-q-card legend{font-size:.9rem;font-weight:800;color:var(--brand);padding-inline:6px}
.quiz-opt-lbl{display:flex;align-items:flex-start;gap:10px;min-block-size:44px;padding:9px 12px;border-radius:10px;border:1px solid var(--border);background:var(--surface-alt);cursor:pointer;font-size:.88rem;font-weight:500;transition:border-color .15s,background .15s;margin:0}
.quiz-opt-lbl:hover{border-color:var(--brand)}
.quiz-opt-lbl:has(:checked){border-color:var(--brand);background:var(--brand-soft);font-weight:700}
.quiz-opt-lbl input[type=radio]{inline-size:18px;block-size:18px;margin-block-start:2px;flex-shrink:0;accent-color:var(--brand);cursor:pointer}
.quiz-review-item{border:1px solid var(--border);border-radius:12px;padding:12px;background:var(--surface-alt);display:grid;gap:5px;font-size:.84rem}
.quiz-review-item.ok{border-inline-start:4px solid var(--emerald);background:var(--ok-bg)}
.quiz-review-item.bad{border-inline-start:4px solid #dc2626;background:var(--err-bg)}
.l2e-card{background:#ffffff;border:1.5px solid #0a2463;border-radius:18px;padding:clamp(16px,2.8vw,22px);box-shadow:var(--shadow-card);display:grid;gap:14px}
.l2e-meters{display:grid;grid-template-columns:repeat(auto-fit,minmax(min(220px,100%),1fr));gap:12px}
.l2e-meter{background:var(--surface-alt);border:1px solid var(--border);border-radius:12px;padding:12px 14px;display:grid;gap:7px}
.l2e-meter-top{display:flex;align-items:center;justify-content:space-between;gap:8px;font-size:.86rem}
.l2e-meter-top strong{color:#0a2463;font-weight:800}
.l2e-foot{display:flex;align-items:center;justify-content:space-between;flex-wrap:wrap;gap:10px;padding-top:4px}
.pg-toolbar{display:flex;align-items:center;justify-content:space-between;flex-wrap:wrap;gap:10px;margin-bottom:12px}
.pg-split{display:grid;grid-template-columns:minmax(0,1fr);gap:14px;align-items:stretch}
@media(min-width:860px){.pg-split{grid-template-columns:minmax(0,1fr) minmax(0,1fr)}}
.pg-pane{display:grid;gap:8px;align-content:start;min-inline-size:0}
.pg-editor{color-scheme:only dark;background:#0b1220;color:#e2e8f0;border:1px solid #24334d;border-radius:12px;padding:14px;inline-size:100%;min-block-size:320px;font-family:'Cascadia Code','Fira Code',Consolas,monospace;font-size:.87rem;line-height:1.55;tab-size:2;resize:vertical}
.pg-editor:focus-visible{outline:3px solid #60a5fa;outline-offset:2px}
.pg-console{color-scheme:only dark;background:#0b1220;color:#e2e8f0;border:1px solid #24334d;border-radius:12px;padding:14px;font-family:'Cascadia Code','Fira Code',Consolas,monospace;font-size:.84rem;line-height:1.55;min-block-size:160px;max-block-size:340px;overflow:auto;white-space:pre-wrap;word-break:break-word}
.pg-iframe{color-scheme:light;background:#ffffff;border:1px solid var(--border);border-radius:12px;inline-size:100%;min-block-size:320px;block-size:100%}
.pg-sql-table-wrap{overflow:auto;max-block-size:280px;border:1px solid var(--border);border-radius:12px;background:#ffffff}
@media(max-width:480px){
  .topbar{padding-inline:12px}
  .hero-band,.sec-block{padding-inline:12px}
  .resume-paper{padding:20px 16px}
  .btn-row{gap:8px}
}
@media print{.ws-sidebar,.no-print{display:none !important}.app-shell{display:block !important;padding:0 !important}}`;

const ACCOUNT_MENU_SCRIPT = `<script>
(function(){
  if (!Object.hasOwn(HTMLElement.prototype, "popover")) {
    import("https://unpkg.com/@oddbird/popover-polyfill@latest/dist/popover.min.js").catch(() => {});
  }
  const trigger = document.getElementById("account-trigger");
  const menu = document.getElementById("account-menu");
  const group = menu ? menu.querySelector('[focusgroup~="menu"]') : null;
  if (!trigger || !menu || !group) return;

  if (!("commandForElement" in HTMLButtonElement.prototype)) {
    trigger.setAttribute("popovertarget", "account-menu");
  }
  if (typeof ToggleEvent !== "undefined" && !("source" in ToggleEvent.prototype)) {
    trigger.style.anchorName = "--acct-anchor";
    menu.style.positionAnchor = "--acct-anchor";
  }

  const enterOnOpen = new WeakSet();
  let pointerTrigger = null;

  function getItems() {
    return Array.from(group.querySelectorAll("a[href], button")).filter(
      (el) => el.closest("[focusgroup]") === group && !el.disabled && el.getAttribute("aria-disabled") !== "true"
    );
  }
  function isOpen() {
    return menu.matches(":popover-open");
  }
  function positionFallback() {
    if (typeof CSS !== "undefined" && CSS.supports("position-area", "block-end")) return;
    const r = trigger.getBoundingClientRect();
    const mr = menu.getBoundingClientRect();
    const mw = mr.width || 256;
    const mh = mr.height || 230;
    let left = r.right - mw;
    left = Math.max(8, Math.min(left, window.innerWidth - mw - 8));
    let top = r.bottom + 6;
    if (top + mh > window.innerHeight - 8 && r.top - mh - 6 >= 8) {
      top = r.top - mh - 6;
    }
    menu.style.left = left + "px";
    menu.style.top = top + "px";
  }

  trigger.addEventListener("pointerdown", () => { pointerTrigger = trigger; });
  trigger.addEventListener("click", () => {
    if (pointerTrigger !== trigger) enterOnOpen.add(menu);
    pointerTrigger = null;
  });
  trigger.addEventListener("keydown", (e) => {
    if (e.key === "ArrowDown") {
      e.preventDefault();
      if (isOpen()) {
        getItems()[0]?.focus({ preventScroll: true });
      } else {
        pointerTrigger = null;
        enterOnOpen.add(menu);
        trigger.click();
      }
    }
  });

  menu.addEventListener("toggle", () => {
    const open = isOpen();
    trigger.setAttribute("aria-expanded", String(open));
    if (!open) return;
    positionFallback();
    if (enterOnOpen.has(menu)) {
      enterOnOpen.delete(menu);
      getItems()[0]?.focus({ preventScroll: true });
    } else {
      trigger.focus({ preventScroll: true });
    }
  });

  if (!("focusGroup" in HTMLElement.prototype)) {
    group.setAttribute("role", "menu");
    getItems().forEach((item) => {
      if (!item.hasAttribute("role")) item.setAttribute("role", "menuitem");
    });
  }

  group.addEventListener("keydown", (e) => {
    const items = getItems();
    const current = items.indexOf(document.activeElement);
    if (e.key === "Home" || e.key === "End") {
      if (!items.length) return;
      e.preventDefault();
      items[e.key === "Home" ? 0 : items.length - 1].focus({ preventScroll: true });
      return;
    }
    if (!("focusGroup" in HTMLElement.prototype) && (e.key === "ArrowDown" || e.key === "ArrowUp")) {
      if (current < 0 || !items.length) return;
      e.preventDefault();
      e.stopImmediatePropagation();
      const next = (current + (e.key === "ArrowUp" ? -1 : 1) + items.length) % items.length;
      items[next].focus({ preventScroll: true });
      return;
    }
    if (e.key === "Tab" && isOpen()) {
      menu.hidePopover?.();
    }
  }, true);

  group.addEventListener("pointermove", (e) => {
    const item = e.target.closest ? e.target.closest("a[href], button") : null;
    if (!item || !group.contains(item)) return;
    const hit = document.elementFromPoint(e.clientX, e.clientY);
    if (hit && item.contains(hit) && document.activeElement !== item) {
      item.focus({ preventScroll: true });
    }
  });

  document.addEventListener("focusin", (e) => {
    if (isOpen() && !menu.contains(e.target) && !trigger.contains(e.target)) {
      menu.hidePopover?.();
    }
  });
})();
</script>`;

function computeProfileCompletion(student, stats = {}) {
  let pct = 25; // Gmail verified
  if (student.full_name && student.full_name.trim().length >= 2) pct += 15;
  if (student.target_city) pct += 10;
  if (student.telegram_chat_id) pct += 30;
  if (Number(stats.atsCount || 0) > 0) pct += 10;
  if (Number(stats.roadmapCount || 0) > 0) pct += 10;
  return Math.min(100, pct);
}

function renderStudentTopbar(student, { activePage = "ats", brandHref = "/", brandLabel = "🎓 IT Jobs India", brandSub = "Student Workspace", hasRail = false, stats = {} } = {}) {
  const tgLinked = Boolean(student.telegram_chat_id);
  const creditsLeft = Number(student.ats_credits_left ?? 1);
  const totalXp = Number(stats?.totalXp || 0);
  const streak = Number(stats?.streak || 0);
  const initial = (student.full_name || student.email || "S").trim().charAt(0).toUpperCase();
  const rawFirst = (student.full_name || student.email.split("@")[0] || "Account").trim().split(/\s+/)[0];
  const shortName = rawFirst.length > 14 ? rawFirst.slice(0, 13) + "…" : rawFirst;
  const miniAvatar = student.avatar_url
    ? `<img class="acct-mini-av" src="${escHtml(student.avatar_url)}" alt="">`
    : `<span class="acct-mini-av" aria-hidden="true">${escHtml(initial)}</span>`;
  const deskCls = hasRail ? "nav-pill top-desk-link" : "nav-pill";

  return `<header class="topbar">
  <a class="brand" href="${escHtml(brandHref)}"><span class="brand-mark" aria-hidden="true" style="font-size:15px">💼</span><span>${escHtml(brandLabel.replace(/^🎓\s*/, ""))}</span> <span style="font-weight:500;color:var(--muted)">· ${escHtml(brandSub)}</span></a>
  <nav class="nav-actions" aria-label="Student Workspace">
    <a class="${deskCls}" href="/"${activePage === "ats" ? ' aria-current="page"' : ""}>📄 ATS Studio</a>
    <a class="${deskCls}" href="/jobs"${activePage === "jobs" ? ' aria-current="page"' : ""}>💼 Live Jobs</a>
    <a class="${deskCls}" href="/learn"${activePage === "learn" ? ' aria-current="page"' : ""}>🏆 Learn Techs</a>
    <a class="${deskCls}" href="/playground"${activePage === "playground" ? ' aria-current="page"' : ""}>🧪 Playground</a>
    ${tgLinked ? `<a class="${deskCls}" href="/roadmaps"${activePage === "roadmaps" ? ' aria-current="page"' : ""}>🗺️ Roadmaps</a>` : ""}
    <a class="${deskCls}" href="/interview-prep"${activePage === "prep" ? ' aria-current="page"' : ""}>🎤 Interview Prep</a>
    <a class="${deskCls}" href="/leaderboard"${activePage === "leaderboard" ? ' aria-current="page"' : ""}>🏆 Rankings</a>
    <a class="wallet-pill" href="/leaderboard" title="View XP Points, Streaks &amp; Weekly Ranking">⚡ <strong id="top-xp-val">${totalXp}</strong> XP${streak > 0 ? ` · 🔥${streak}d` : ""}</a>
    <a class="wallet-pill" href="/account?tab=credits" title="View Credits &amp; Optimization History">💳 <strong id="top-credits-val">${creditsLeft}</strong> ${creditsLeft === 1 ? "Credit" : "Credits"}</a>
    <button id="account-trigger" class="account-trigger${activePage === "account" ? " is-current" : ""}" type="button" aria-haspopup="menu" aria-expanded="false"
      commandfor="account-menu" command="toggle-popover">
      ${miniAvatar}
      <span>${escHtml(shortName)}</span>
      <span class="acct-caret" aria-hidden="true">▾</span>
    </button>
    <div id="account-menu" class="account-popover" popover="auto">
      <div class="account-head">
        <strong>${escHtml(student.full_name || "Student")}</strong>
        <span>${escHtml(student.email)}</span>
        <span style="color:${tgLinked ? "var(--ok-fg)" : "var(--warn-fg)"};font-weight:700;margin-top:2px">${tgLinked ? "✅ Telegram Linked" : "⏳ Telegram Unlinked"}</span>
      </div>
      <div focusgroup="menu nomemory" aria-labelledby="account-trigger">
        <a href="/account?tab=profile"><span class="mi-icon" aria-hidden="true">👤</span><span>My Profile</span></a>
        <a href="/leaderboard"><span class="mi-icon" aria-hidden="true">🏆</span><span>Rankings &amp; XP</span><span class="hint">${totalXp} XP</span></a>
        <a href="/account?tab=credits"><span class="mi-icon" aria-hidden="true">💳</span><span>Credits &amp; Usage</span><span class="hint" id="nav-credits-hint">${creditsLeft} left</span></a>
        <a href="/account?tab=settings"><span class="mi-icon" aria-hidden="true">⚙️</span><span>Settings &amp; Privacy</span></a>
        <hr>
        <a href="/student/logout" class="mi-danger"><span class="mi-icon" aria-hidden="true">🚪</span><span>Sign out</span></a>
      </div>
    </div>
  </nav>
</header>`;
}

function renderWorkspaceShell(student, { activeNav = "ats", stats = {}, bodyHtml = "" } = {}) {
  const tgLinked = Boolean(student.telegram_chat_id);
  const creditsLeft = Number(student.ats_credits_left ?? 1);
  const pct = computeProfileCompletion(student, stats);
  const totalXp = Number(stats?.totalXp || 0);
  const streak = Number(stats?.streak || 0);
  const rankStr = stats?.rank ? `#${stats.rank}` : "—";
  const tier = stats?.tier || getPlacementTier(totalXp);
  const initial = (student.full_name || student.email || "S").trim().charAt(0).toUpperCase();
  const ringInner = student.avatar_url
    ? `<img src="${escHtml(student.avatar_url)}" alt="">`
    : `<span aria-hidden="true">${escHtml(initial)}</span>`;
  const cityLabel = SCOPES[student.target_city]?.label || "Ahmedabad";

  return `<main class="wrap app-shell" style="padding-block:clamp(14px,2.5vw,24px)">
  <aside class="ws-sidebar no-print" aria-label="Workspace Sidebar">
    <section class="ws-profile-card" style="flex-direction:column;align-items:stretch;gap:10px">
      <div style="display:flex;align-items:center;gap:12px">
        <div class="ring-wrap" style="--pct:${pct}" title="Profile ${pct}% complete">
          <div class="ring-inner">${ringInner}</div>
          <span class="ring-tag">${pct}%</span>
        </div>
        <div style="min-inline-size:0;flex:1">
          <strong style="display:block;font-size:14.5px;font-weight:800;overflow:hidden;text-overflow:ellipsis;white-space:nowrap">${escHtml(student.full_name || "Student")}</strong>
          <span style="display:block;font-size:12px;color:var(--muted);overflow:hidden;text-overflow:ellipsis;white-space:nowrap">${escHtml(cityLabel)} · ${tgLinked ? "✅ TG Verified" : "⏳ Link Telegram"}</span>
          <span class="pill-badge" style="margin:4px 0 0;padding:2px 8px;font-size:11px;background:var(--brand-soft);color:var(--brand)">${escHtml(tier.badge)} ${escHtml(tier.label)}</span>
        </div>
      </div>
      <div style="display:grid;grid-template-columns:repeat(3,minmax(0,1fr));gap:6px;padding-top:8px;border-top:1px solid var(--hairline);text-align:center;font-size:11.5px">
        <a href="/leaderboard" style="text-decoration:none;color:var(--text)"><strong style="display:block;font-size:13.5px;color:var(--brand)" id="side-xp-val">${totalXp}</strong><span style="color:var(--muted)">XP</span></a>
        <a href="/leaderboard" style="text-decoration:none;color:var(--text)"><strong style="display:block;font-size:13.5px;color:#d97706">🔥 ${streak}d</strong><span style="color:var(--muted)">Streak</span></a>
        <a href="/leaderboard" style="text-decoration:none;color:var(--text)"><strong style="display:block;font-size:13.5px;color:var(--emerald)">${rankStr}</strong><span style="color:var(--muted)">Rank</span></a>
      </div>
    </section>

    <nav class="ws-nav-card" aria-label="Workspace navigation">
      <div class="ws-nav-title">Career Workspace</div>
      <div class="ws-nav-links">
        <a class="ws-link" href="/"${activeNav === "ats" ? ' aria-current="page"' : ""}>📄 <span>ATS Resume Studio</span></a>
        <a class="ws-link" href="/jobs"${activeNav === "jobs" ? ' aria-current="page"' : ""}>💼 <span>Live Jobs &amp; Fit %</span><span class="ws-badge">${escHtml(cityLabel.slice(0, 3).toUpperCase())}</span></a>
        <a class="ws-link" href="/learn"${activeNav === "learn" ? ' aria-current="page"' : ""}>🏆 <span>Learn Techs</span></a>
        <a class="ws-link" href="/playground"${activeNav === "playground" ? ' aria-current="page"' : ""}>🧪 <span>Playground</span><span class="ws-badge">LIVE</span></a>
        ${tgLinked
          ? `<a class="ws-link" href="/roadmaps"${activeNav === "roadmaps" ? ' aria-current="page"' : ""}>🗺️ <span>Career Roadmaps</span><span class="ws-badge">17</span></a>`
          : `<a class="ws-link" href="/student/telegram-link" target="_blank" rel="noopener">🔗 <span>Verify Telegram</span></a>`}
        <a class="ws-link" href="/interview-prep"${activeNav === "prep" ? ' aria-current="page"' : ""}>🎤 <span>Interview Prep Hub</span></a>
        <a class="ws-link" href="/leaderboard"${activeNav === "leaderboard" ? ' aria-current="page"' : ""}>🏆 <span>Rankings &amp; XP</span><span class="ws-badge">${totalXp}</span></a>
        <a class="ws-link" href="/account?tab=profile"${activeNav === "profile" ? ' aria-current="page"' : ""}>👤 <span>My Profile</span></a>
        <a class="ws-link" href="/account?tab=credits"${activeNav === "credits" ? ' aria-current="page"' : ""}>💳 <span>Credit Wallet</span><span class="ws-badge" id="side-credits-val">${creditsLeft}</span></a>
        <a class="ws-link" href="/account?tab=settings"${activeNav === "settings" ? ' aria-current="page"' : ""}>⚙️ <span>Settings</span></a>
        <a class="ws-link" href="https://t.me/TrendingITjobsbot" target="_blank" rel="noopener">🤖 <span>Telegram Bot</span></a>
      </div>
    </nav>

    <section class="ws-quest-card" aria-label="Completion checklist">
      <div style="display:flex;justify-content:space-between;align-items:center;font-size:12px;font-weight:800;color:var(--brand)">
        <span>🚀 Readiness Checklist</span>
        <span>${pct}%</span>
      </div>
      <progress class="ats-bar" max="100" value="${pct}"></progress>
      <ul style="list-style:none;display:grid;gap:5px;font-size:12px;color:var(--muted)">
        <li>✅ Gmail Sign-In Verified</li>
        <li>${tgLinked ? "✅" : "⬜"} ${tgLinked ? "Telegram Anti-Spam Linked" : `<a href="/student/telegram-link" target="_blank" rel="noopener" style="color:var(--accent);font-weight:700">Link Telegram (+30%) →</a>`}</li>
        <li>${Number(stats.atsCount || 0) > 0 ? "✅" : "⬜"} ${Number(stats.atsCount || 0) > 0 ? "AI ATS Resume Built" : `<a href="/" style="color:var(--accent);font-weight:700">Try ATS Score &amp; Builder →</a>`}</li>
        <li>${Number(stats.roadmapCount || 0) > 0 ? "✅" : "⬜"} ${Number(stats.roadmapCount || 0) > 0 ? "Roadmap Tracking Started" : (tgLinked ? `<a href="/roadmaps" style="color:var(--accent);font-weight:700">Start a Roadmap →</a>` : "Start Target Career Roadmap")}</li>
      </ul>
    </section>
  </aside>

  <div class="ws-main">
    ${bodyHtml}
    <p class="footer-note">Developed by Sourabh Dattalkar · AI/ML Trainer &amp; Python Developer</p>
  </div>
</main>`;
}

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
<meta name="color-scheme" content="light">
<title>IT Jobs India – Fresher Career Hub &amp; Student Gmail Sign Up</title>
<style>${STUDENT_PORTAL_CSS}</style>
</head><body>
<header class="topbar">
  <a class="brand" href="/"><span class="brand-mark" aria-hidden="true">💼</span><span>IT Jobs India</span></a>
  <nav class="nav-actions" aria-label="Student Navigation">
    <a class="nav-pill" href="#trending-roles">Fresher Roles</a>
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
        <li>✅ <strong>Direct Apply Links:</strong> Official career pages &amp; LinkedIn</li>
        <li>✅ <strong>0–2 Yrs Only:</strong> Strictly verified fresher &amp; trainee openings</li>
        <li>✅ <strong>City Preferences:</strong> Quick updates across 7 major IT hubs</li>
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

<main class="wrap sec-block" id="trending-roles">
  <div class="sec-head" style="margin-block-end:12px">
    <h2>Explore Your Full-Stack Fresher Workspace</h2>
    <span>Clean White &amp; Navy Studio · Live Per-Job Resume Matching</span>
  </div>

  <div class="tab-bar" focusgroup="tablist nomemory" aria-label="Workspace features preview">
    <button type="button" class="tab-btn" id="lp-tab-ats" aria-selected="true" focusgroupstart>📄 Per-Job ATS Tailor</button>
    <button type="button" class="tab-btn" id="lp-tab-jobs">💼 Live City Jobs &amp; Fit %</button>
    <button type="button" class="tab-btn" id="lp-tab-prep">🗺️ 17 Roadmaps &amp; Interview Prep</button>
  </div>

  <div role="tabpanel" aria-labelledby="lp-tab-ats" style="margin-block-end:28px">
    <div class="tab-panel-card ats-studio-grid" style="align-items:stretch">
      <section class="demo-card" style="border:0;box-shadow:none;padding:0" aria-labelledby="demo-ats-title">
        <div style="display:flex;align-items:center;justify-content:space-between;flex-wrap:wrap;gap:12px">
          <div>
            <span class="pill-badge" style="margin-block-end:6px;background:var(--brand-soft);color:var(--brand)">Interactive Preview · Zero Sign-up Needed</span>
            <h3 id="demo-ats-title" style="font-size:clamp(1.1rem,1rem + .5vw,1.35rem);font-weight:800">See How ATS Optimization Works</h3>
            <p style="font-size:13px;color:var(--muted)">Tap an optimization toggle below to watch our scoring engine boost a fresher resume live.</p>
          </div>
          <div class="ats-radial" id="demo-radial" style="--score:62;--ring-col:var(--brand)">
            <div class="ats-radial-in"><strong id="demo-score-val">62%</strong><small>ATS Score</small></div>
          </div>
        </div>

        <div style="display:grid;gap:8px">
          <button type="button" class="fix-chip demo-fix" data-pts="16" aria-pressed="false">
            <span>⚡ Quantify project impact ("Built FastAPI service cutting latency 35%")</span>
            <span class="fix-pts">+16%</span>
          </button>
          <button type="button" class="fix-chip demo-fix" data-pts="14" aria-pressed="false">
            <span>🎯 Align missing JD skills (PostgreSQL, Pytest, REST APIs, Docker)</span>
            <span class="fix-pts">+14%</span>
          </button>
        </div>

        <div style="display:flex;align-items:center;justify-content:space-between;flex-wrap:wrap;gap:10px;padding-block-start:4px">
          <span id="demo-hint" style="font-size:12.5px;color:var(--muted)">Current status: <strong>Needs Impact &amp; Keywords</strong></span>
          <a class="nav-pill cta" style="padding:9px 16px" href="#signup-title">Unlock Free with Gmail ↑</a>
        </div>
      </section>

      <section class="demo-card" style="background:var(--surface-alt)" aria-labelledby="roles-hub-title">
        <div>
          <h3 id="roles-hub-title" style="font-size:1.12rem;font-weight:800;margin-block-end:6px">4 Selectable Vector PDF Templates</h3>
          <p style="font-size:13.5px;color:var(--muted);margin-block-end:12px">Tailor your resume individually for every single job opening in your city and export crisp, recruiter-readable PDFs.</p>
        </div>
        <div class="pill-row">
          <span class="hub-pill">📑 Classic Campus</span>
          <span class="hub-pill">💙 Modern Tech</span>
          <span class="hub-pill">🚀 Project-First</span>
          <span class="hub-pill">📄 Compact One-Pager</span>
        </div>
        <div class="alert ok" style="margin:0">🔒 <strong>Zero Server Resume Storage:</strong> PDF/DOCX extraction stays 100% inside your browser.</div>
      </section>
    </div>
  </div>

  <div role="tabpanel" aria-labelledby="lp-tab-jobs" hidden="until-found" style="margin-block-end:28px">
    <div class="tab-panel-card">
      <div class="sec-head" style="margin-block-end:14px">
        <div>
          <h3 style="font-size:1.2rem;font-weight:800">Every Daily Job Matched Against Your Resume</h3>
          <p style="font-size:13.5px;color:var(--muted)">Sign in to browse daily Ahmedabad, Gandhinagar, Gujarat, Pune, Bangalore, Hyderabad &amp; Mumbai openings with live Match % &amp; 1-click Tailoring.</p>
        </div>
        <a class="nav-pill cta" href="#signup-title">Open Live Jobs Board ↑</a>
      </div>
      <div class="jobs-grid">
        <article class="job-card">
          <div>
            <div style="display:flex;justify-content:space-between;align-items:center;gap:8px;margin-bottom:8px">
              <span class="hub-pill">📍 Ahmedabad</span>
              <span class="fit-pill high">✅ 86% Resume Fit</span>
            </div>
            <h4 style="font-size:16px;font-weight:800">Python / FastAPI Trainee Engineer</h4>
            <p style="font-size:13px;color:var(--muted);margin-top:4px">Verified Company Career Page · 0–1 Yrs Fresher</p>
          </div>
          <div class="fit-detail-box"><strong>Matched:</strong> Python, REST API, SQL, Git · <strong>Missing:</strong> Docker</div>
        </article>
        <article class="job-card">
          <div>
            <div style="display:flex;justify-content:space-between;align-items:center;gap:8px;margin-bottom:8px">
              <span class="hub-pill">💻 Pune / Bangalore</span>
              <span class="fit-pill mid">🎯 1-Click Tailor</span>
            </div>
            <h4 style="font-size:16px;font-weight:800">Junior Data Analyst / BI Intern</h4>
            <p style="font-size:13px;color:var(--muted);margin-top:4px">Official Job Portal · Auto-fills JD directly into ATS Studio</p>
          </div>
          <div class="fit-detail-box">Generates an ATS-reorganized resume emphasizing your exact SQL &amp; dashboard projects.</div>
        </article>
      </div>
    </div>
  </div>

  <div role="tabpanel" aria-labelledby="lp-tab-prep" hidden="until-found" style="margin-block-end:28px">
    <div class="tab-panel-card">
      <div class="sec-head" style="margin-block-end:14px">
        <div>
          <h3 style="font-size:1.2rem;font-weight:800">17 Guided Career Roadmaps + 200+ Interview Prep Cards</h3>
          <p style="font-size:13.5px;color:var(--muted)">Complete Python 8-Phase deep study guide (40 topics, 120 interactive pages) + interactive HR &amp; coding flashcards.</p>
        </div>
        <a class="nav-pill cta" href="#signup-title">Unlock Learning Hub ↑</a>
      </div>
      <div class="pill-row">
        <span class="hub-pill">🐍 Python Developer (40 Deep Lessons)</span>
        <span class="hub-pill">🤖 AI / Agentic Engineer (LangGraph + MCP)</span>
        <span class="hub-pill">📊 Data Analyst (SQL + Power BI)</span>
        <span class="hub-pill">🏗️ Data Engineer</span>
        <span class="hub-pill">⚛️ Full Stack React/Node</span>
        <span class="hub-pill">📱 Flutter Mobile</span>
        <span class="hub-pill">🧪 QA / Playwright SDET</span>
        <span class="hub-pill">☕ Java Spring Boot</span>
        <span class="hub-pill">🎤 200+ Interview Flashcards</span>
      </div>
    </div>
  </div>

  <div class="sec-head">
    <h2>Built for Indian IT Freshers (0–2 Years)</h2>
    <span>Everything free to start · Privacy-first zero-resume-storage</span>
  </div>
  <div class="perks">
    <article class="perk"><h3>📄 Per-Job ATS Resume</h3><p>Check your resume fit % against each opening or generate a tailored 4-template selectable PDF.</p></article>
    <article class="perk"><h3>💼 7-City Verified Feed</h3><p>Live fresher jobs scraped daily from 149+ Gujarat company pages, LinkedIn &amp; Unstop.</p></article>
    <article class="perk"><h3>🗺️ 17 Guided Roadmaps</h3><p>Phase-by-phase skill tracks synced to your account with anti-copy interactive study pages.</p></article>
    <article class="perk"><h3>🎤 Interview Prep Hub</h3><p>Interactive technical flashcards &amp; HR fresher scripts synced with our 120+ lesson library.</p></article>
  </div>
</main>
<footer class="footer-note">Developed by Sourabh Dattalkar · AI/ML Trainer &amp; Python Developer</footer>
<script>
(function(){
  const tabBtns = Array.from(document.querySelectorAll('.tab-bar .tab-btn'));
  const panels = Array.from(document.querySelectorAll('[role="tabpanel"]'));
  function activateTab(idx) {
    tabBtns.forEach((btn, i) => {
      const sel = i === idx;
      btn.setAttribute("aria-selected", String(sel));
      btn.toggleAttribute("focusgroupstart", sel);
      if (panels[i]) {
        if (sel) { panels[i].removeAttribute("hidden"); panels[i].setAttribute("tabindex", "0"); }
        else { panels[i].setAttribute("hidden", "until-found"); panels[i].removeAttribute("tabindex"); }
      }
    });
  }
  tabBtns.forEach((btn, i) => {
    btn.addEventListener("click", () => {
      activateTab(i);
      btn.scrollIntoView?.({ block: "nearest", inline: "nearest", container: "nearest" });
    });
    btn.addEventListener("keydown", (e) => {
      if (e.key === "ArrowRight") { e.preventDefault(); const n = (i + 1) % tabBtns.length; tabBtns[n].focus(); activateTab(n); }
      if (e.key === "ArrowLeft") { e.preventDefault(); const n = (i - 1 + tabBtns.length) % tabBtns.length; tabBtns[n].focus(); activateTab(n); }
    });
  });
  panels.forEach((p, i) => p.addEventListener("beforematch", () => activateTab(i)));

  const radial = document.getElementById("demo-radial");
  const valEl = document.getElementById("demo-score-val");
  const hintEl = document.getElementById("demo-hint");
  document.querySelectorAll(".demo-fix").forEach((btn) => {
    btn.addEventListener("click", () => {
      const next = btn.getAttribute("aria-pressed") !== "true";
      btn.setAttribute("aria-pressed", String(next));
      let sc = 62;
      document.querySelectorAll('.demo-fix[aria-pressed="true"]').forEach((b) => {
        sc += Number(b.dataset.pts || 0);
      });
      radial.style.setProperty("--score", String(sc));
      radial.style.setProperty("--ring-col", sc >= 85 ? "var(--emerald)" : "var(--brand)");
      valEl.textContent = sc + "%";
      hintEl.innerHTML = sc >= 85
        ? 'Current status: <strong style="color:var(--ok-fg)">Shortlist Ready!</strong>'
        : sc >= 75 ? 'Current status: <strong>Strong Match — 1 fix left</strong>'
        : 'Current status: <strong>Needs Impact &amp; Keywords</strong>';
    });
  });
})();
</script>
</body></html>`;
}

const ATS_ACTION_VERBS = [
  "built", "developed", "designed", "implemented", "created", "engineered",
  "optimized", "automated", "deployed", "tested", "integrated", "analyzed",
  "reduced", "improved", "led", "architected", "launched", "configured", "debugged",
];

const ATS_TECH_DEFAULTS = [
  "python", "java", "javascript", "typescript", "react", "node", "sql", "mysql",
  "postgresql", "mongodb", "html", "css", "git", "github", "rest", "api", "docker",
  "linux", "flutter", "qa", "testing", "selenium", "machine learning", "ai", "data",
];

function extractSignificantTokens(text) {
  const stop = new Set([
    "about", "above", "after", "again", "against", "all", "also", "and", "any", "are",
    "because", "been", "before", "being", "below", "between", "both", "build", "but",
    "candidate", "company", "create", "degree", "description", "develop", "developer",
    "each", "engineer", "experience", "fast", "for", "fresher", "from", "good", "have",
    "having", "here", "hiring", "intern", "internship", "into", "jobs", "join", "knowledge",
    "looking", "more", "most", "must", "need", "only", "other", "our", "out", "over",
    "position", "preferred", "required", "requirements", "role", "same", "should", "skills",
    "software", "strong", "team", "that", "their", "them", "then", "there", "these",
    "they", "this", "those", "through", "time", "trainee", "understanding", "using",
    "very", "want", "well", "what", "when", "where", "which", "while", "with", "work",
    "working", "year", "years", "your",
  ]);
  const tokens = String(text || "").toLowerCase().match(/[a-z][a-z0-9+#.\-]{1,24}/g) || [];
  const counts = {};
  for (const tok of tokens) {
    const clean = tok.replace(/^[.\-]+|[.\-]+$/g, "");
    if (clean.length < 2 || stop.has(clean)) continue;
    counts[clean] = (counts[clean] || 0) + 1;
  }
  return Object.entries(counts)
    .sort((a, b) => b[1] - a[1])
    .slice(0, 28)
    .map(([k]) => k);
}

function computeAtsScore(resumeText, jdText = "", detectedRole = "") {
  const raw = String(resumeText || "").trim();
  const low = raw.toLowerCase();
  const words = raw.split(/\s+/).filter(Boolean);
  const wordCount = words.length;

  // 1. Contact (20 pts)
  const hasEmail = /[a-z0-9._%+-]+@[a-z0-9.-]+\.[a-z]{2,}/i.test(raw);
  const hasPhone = /(?:\+?\d[\d\s\-()]{8,14}\d)/.test(raw);
  const hasProfileLink = /(linkedin\.com|github\.com|gitlab\.com|portfolio|leetcode)/i.test(low);
  const contactPts = (hasEmail ? 7 : 0) + (hasPhone ? 6 : 0) + (hasProfileLink ? 7 : 0);

  // 2. Core ATS Sections (20 pts)
  const hasSummary = /\b(summary|objective|profile|about me)\b/i.test(low);
  const hasEdu = /\b(education|academic|b\.?tech|b\.?e\.?|bca|mca|b\.?sc|m\.?sc|university|college)\b/i.test(low);
  const hasSkills = /\b(skills|technologies|tech stack|tools|languages|frameworks)\b/i.test(low);
  const hasWorkOrProj = /\b(projects?|experience|internship|training|work history)\b/i.test(low);
  const sectionsPts = (hasSummary ? 5 : 0) + (hasEdu ? 5 : 0) + (hasSkills ? 5 : 0) + (hasWorkOrProj ? 5 : 0);

  // 3. Action Verbs & Impact (20 pts)
  const verbHits = ATS_ACTION_VERBS.filter((v) => new RegExp(`\\b${v}\\b`, "i").test(low)).length;
  const metricHits = (raw.match(/\b\d+(?:\.\d+)?\s*(?:%|ms|s|x|k|users|apis|projects|accuracy|faster|reduction)\b/gi) || []).length;
  const impactPts = Math.min(12, verbHits * 2) + Math.min(8, metricHits * 3);

  // 4. Keyword Relevance (25 pts)
  const hasJd = String(jdText || "").trim().length >= 25;
  const targetKeywords = hasJd
    ? extractSignificantTokens(jdText)
    : ATS_TECH_DEFAULTS;
  const matchedKeywords = [];
  const missingKeywords = [];
  for (const kw of targetKeywords) {
    if (low.includes(kw.toLowerCase())) matchedKeywords.push(kw);
    else missingKeywords.push(kw);
  }
  const kwRatio = targetKeywords.length
    ? (hasJd ? matchedKeywords.length / targetKeywords.length : Math.min(1, matchedKeywords.length / 8))
    : 0.5;
  const keywordPts = Math.round(kwRatio * 25);

  // 5. Formatting & Length Hygiene (15 pts)
  const lenPts = wordCount >= 180 && wordCount <= 900 ? 10 : wordCount >= 110 ? 6 : 3;
  const nonAsciiRatio = raw.length ? ((raw.match(/[^\x20-\x7E\r\n\t]/g) || []).length / raw.length) : 0;
  const cleanPts = nonAsciiRatio < 0.05 ? 5 : 2;
  const formattingPts = lenPts + cleanPts;

  const score = Math.min(100, contactPts + sectionsPts + impactPts + keywordPts + formattingPts);
  const tips = [];
  if (!hasProfileLink) tips.push("Add your LinkedIn and GitHub profile links.");
  if (!hasSummary) tips.push("Include a crisp 2-line fresher summary tailored to your IT track.");
  if (verbHits < 4) tips.push("Start project bullets with strong action verbs (Built, Implemented, Automated, Deployed).");
  if (metricHits < 2) tips.push("Add measurable outcomes or numbers (e.g., 'tested 40+ APIs', 'reduced load time by 30%').");
  if (missingKeywords.length && hasJd) tips.push(`Consider naturally highlighting matching JD skills: ${missingKeywords.slice(0, 6).join(", ")}`);

  return {
    score,
    wordCount,
    hadJd: hasJd,
    detectedRole: detectedRole || (hasJd ? "Target Job Role" : "IT Fresher / Entry-Level"),
    breakdown: {
      contact: Math.round((contactPts / 20) * 100),
      sections: Math.round((sectionsPts / 20) * 100),
      impact: Math.round((impactPts / 20) * 100),
      keywords: Math.round((keywordPts / 25) * 100),
      formatting: Math.round((formattingPts / 15) * 100),
    },
    matchedKeywords: matchedKeywords.slice(0, 12),
    missingKeywords: missingKeywords.slice(0, 8),
    tips,
  };
}

function resumeJsonToPlainText(r) {
  const parts = [
    r.name || "",
    [r.email, r.phone, r.location, ...(r.links || [])].filter(Boolean).join(" | "),
    "SUMMARY",
    r.summary || "",
    "TECHNICAL SKILLS",
    ...(r.skills || []).map((s) => `${s.category}: ${(s.items || []).join(", ")}`),
    "EXPERIENCE",
    ...(r.experience || []).map((e) => `${e.role} ${e.company} ${e.duration}\n${(e.bullets || []).join("\n")}`),
    "PROJECTS",
    ...(r.projects || []).map((p) => `${p.name} (${p.tech})\n${(p.bullets || []).join("\n")}`),
    "EDUCATION",
    ...(r.education || []).map((ed) => `${ed.degree} - ${ed.school} (${ed.year}) ${ed.score || ""}`),
    "CERTIFICATIONS",
    ...(r.certifications || []),
  ];
  return parts.filter(Boolean).join("\n");
}

async function callGeminiAtsResume(env, resumeText, jdText, fallbackName, fallbackEmail) {
  const apiKey = env.GEMINI_API_KEY;
  const models = [env.GEMINI_MODEL || "gemini-3.5-flash-lite", "gemini-3.5-flash"];
  const jdBlock = jdText && jdText.length >= 20
    ? `OPTIONAL TARGET JOB DESCRIPTION:\n${jdText}`
    : "TARGET JOB DESCRIPTION: Not provided. Automatically detect the student's best-fit IT fresher role from their resume and optimize for standard Indian IT ATS screening.";

  const prompt = `You are a strict, honest ATS Resume Optimizer for IT freshers & entry-level engineers.
CRITICAL ANTI-HALLUCINATION RULES:
1. NEVER invent fake companies, fake internships, fake degrees, fake dates, or fake years of experience.
2. Only reorganize, fix grammar/clarity, and rewrite the student's REAL projects, skills, and education using strong ATS action verbs and concise 1-2 line impact bullets.
3. Keep all output single-column plain structured data so it passes Workday / Greenhouse / Naukri RMS ATS parsers cleanly.
4. Return ONLY valid JSON (no markdown fences).

JSON Schema:
{
  "name": "Full Name",
  "email": "Email",
  "phone": "Phone or empty string",
  "location": "City, State",
  "links": ["https://linkedin.com/in/...", "https://github.com/..."],
  "target_role": "Detected or Target IT Role (e.g. Python & AI/ML Fresher)",
  "summary": "Concise 2-3 sentence ATS-ready summary grounded in candidate's real background",
  "skills": [
    { "category": "Languages & Frameworks", "items": ["Python", "SQL"] }
  ],
  "experience": [
    { "role": "Intern Role", "company": "Company Name", "duration": "Dates", "bullets": ["Action verb + task + result"] }
  ],
  "projects": [
    { "name": "Project Title", "tech": "Tech Stack", "bullets": ["Action verb + what built + real outcome"] }
  ],
  "education": [
    { "degree": "B.Tech / MCA / BCA", "school": "College / University", "year": "Year", "score": "CGPA/% if present" }
  ],
  "certifications": ["Certification 1 if present"],
  "improvements": ["Short note explaining 2-3 concrete ATS upgrades applied"],
  "missing_keywords": ["Keywords from JD/role candidate should learn next"]
}

Candidate Hint: Name="${fallbackName}", Email="${fallbackEmail}"

${jdBlock}

ORIGINAL RESUME TEXT:
${resumeText}`;

  let lastErr = "Unknown error";
  for (const model of models) {
    const res = await fetch(
      `https://generativelanguage.googleapis.com/v1beta/models/${encodeURIComponent(model)}:generateContent?key=${encodeURIComponent(apiKey)}`,
      {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          contents: [{ parts: [{ text: prompt }] }],
          generationConfig: { temperature: 0.25 },
        }),
      }
    );
    if (!res.ok) {
      lastErr = `Gemini HTTP ${res.status}`;
      continue;
    }
    const data = await res.json();
    const rawText = data?.candidates?.[0]?.content?.parts?.[0]?.text || "";
    const cleaned = rawText.replace(/^```(?:json)?\s*|\s*```$/g, "").trim();
    const parsed = JSON.parse(cleaned);
    if (!parsed || typeof parsed !== "object") throw new Error("Invalid JSON returned by AI");
    parsed.name = parsed.name || fallbackName || "Student";
    parsed.email = parsed.email || fallbackEmail || "";
    return parsed;
  }
  throw new Error(lastErr);
}

function renderStudentDashboardHtml(student, savedMsg = "", stats = {}) {
  const tgLinked = Boolean(student.telegram_chat_id);
  const creditsLeft = Number(student.ats_credits_left ?? 1);
  const cityLabel = SCOPES[student.target_city]?.label || "Ahmedabad";

  const kpiStripHtml = `
  <section class="kpi-strip no-print" aria-label="Workspace summary">
    <div class="kpi-tile">
      <small>Monthly Credits</small>
      <div style="font-size:clamp(1.1rem,.95rem + .6vw,1.42rem);font-weight:800;color:var(--text)"><strong id="credits-badge">${creditsLeft}</strong> / 1</div>
      <span>Free cycle · Auto-resets monthly</span>
    </div>
    <div class="kpi-tile${tgLinked ? " ok" : ""}">
      <small>Telegram Status</small>
      <strong style="color:${tgLinked ? "var(--ok-fg)" : "var(--warn-fg)"}">${tgLinked ? "✅ Verified" : "⏳ Pending"}</strong>
      <span>${tgLinked ? "ATS Studio unlocked" : "1-tap link required"}</span>
    </div>
    <div class="kpi-tile">
      <small>Career Roadmaps</small>
      <strong>17 Active Paths</strong>
      <span>Interactive topic checklists</span>
    </div>
    <div class="kpi-tile">
      <small>Preferred City</small>
      <strong>${escHtml(cityLabel)}</strong>
      <span>Daily 0–2 yrs fresher feed</span>
    </div>
  </section>`;

  const gateOrAtsSection = !tgLinked
    ? `
    <section class="panel" style="border:1.5px solid var(--brand)" aria-labelledby="tg-gate-heading">
      <div class="ws-sec-hdr">
        <div class="ws-sec-title">
          <span class="icon-badge solid lg" aria-hidden="true">🤖</span>
          <div>
            <span class="pill-badge" style="background:var(--warn-bg);color:var(--warn-fg);margin-block-end:6px">Step 2 Required · Verify Telegram</span>
            <h1 id="tg-gate-heading" style="font-size:clamp(1.18rem,1rem + .8vw,1.45rem);font-weight:800">Link Your Telegram Account to Unlock ATS Resume Builder</h1>
          </div>
        </div>
      </div>
      <p style="font-size:.9rem;color:var(--muted);margin-bottom:14px">
        To keep our free monthly ATS Resume Builder protected from duplicate accounts, link your Telegram account once in 1 tap:
      </p>
      <ol style="margin-inline-start:18px;font-size:.86rem;color:var(--muted);display:grid;gap:6px;margin-bottom:16px">
        <li>Tap <strong>Link Telegram (1-Tap)</strong> below to open <code>@TrendingITjobsbot</code>.</li>
        <li>Press <strong>START</strong> inside Telegram (takes 2 seconds).</li>
        <li>Come back here and click <strong>Refresh Verification</strong> — ATS Resume Studio unlocks automatically!</li>
      </ol>
      <div class="btn-row">
        <a class="nav-pill cta" style="padding:10px 20px;font-size:.9rem" href="/student/telegram-link" target="_blank" rel="noopener">🤖 Link Telegram (1-Tap)</a>
        <a class="btn-secondary" href="/">🔄 Refresh Verification Status</a>
      </div>
    </section>`
    : `
    <section aria-labelledby="ats-heading">
      <form id="ats-form" aria-labelledby="ats-heading">
        <div class="ats-studio-grid">
          <div class="studio-col panel no-print">
            <div class="ws-sec-hdr" style="margin-block-end:0">
              <div class="ws-sec-title">
                <span class="icon-badge solid lg" aria-hidden="true">📄</span>
                <div>
                  <span class="pill-badge" style="margin-block-end:6px">✅ Telegram Verified · ATS Studio Unlocked</span>
                  <h1 id="ats-heading" style="font-size:clamp(1.18rem,1rem + .8vw,1.4rem);font-weight:800;margin-bottom:4px">ATS Resume Studio &amp; Live Scorer</h1>
                  <p style="font-size:.86rem;color:var(--muted)">
                    Upload your <strong>PDF or Word (.docx)</strong> resume (files stay strictly in your browser — never stored on our server).
                  </p>
                </div>
              </div>
              <a class="btn-secondary" style="font-size:.82rem" href="/roadmaps">🗺️ Career Roadmaps →</a>
            </div>
            <div id="tailor-banner" class="alert ok" hidden role="status" style="margin:0"></div>

            <div class="field" style="margin-bottom:0">
              <label for="resume-file">1. Upload Current Resume (.pdf or .docx)</label>
              <div class="upload-dropzone" id="resume-dropzone">
                <div class="dropzone-top">
                  <span class="icon-badge solid" aria-hidden="true">📤</span>
                  <div class="dropzone-copy">
                    <strong>Drop your resume here or choose a file</strong>
                    <span id="file-help" class="privacy-aside" style="margin:0">Supports text PDF and Word .docx files. Scanned image PDFs can be pasted below.</span>
                  </div>
                </div>
                <div class="dropzone-pills" aria-hidden="true">
                  <span class="dz-pill">PDF</span>
                  <span class="dz-pill">DOCX</span>
                  <span class="dz-pill ok">🔒 100% Browser Private</span>
                </div>
                <input type="file" id="resume-file" accept=".pdf,.docx,application/pdf,application/vnd.openxmlformats-officedocument.wordprocessingml.document" aria-describedby="file-help">
              </div>
            </div>

            <div class="field" style="margin-bottom:0">
              <div style="display:flex;align-items:center;justify-content:space-between;gap:8px;flex-wrap:wrap;margin-block-end:6px">
                <label for="resume-text" style="margin:0">2. Resume Content (auto-filled or paste directly) <span aria-hidden="true">*</span></label>
                <button type="button" id="btn-sample-resume" class="btn-secondary" style="font-size:.8rem">📋 Try Sample Resume</button>
              </div>
              <textarea id="resume-text" name="resume_text" placeholder="Upload your PDF/DOCX above or paste your resume text here..." required></textarea>
              <span class="privacy-aside">💾 Saved locally in your browser so <a href="/jobs" style="color:var(--accent);font-weight:700">Live Jobs &amp; Fit %</a> scores openings for you automatically.</span>
            </div>

            <fieldset class="tpl-group" style="margin-block:0">
              <legend>3. Choose ATS-Friendly Template (4 Proven Formats)</legend>
              <div class="tpl-grid">
                <label class="tpl-opt"><input type="radio" name="template_id" value="classic" checked><span><strong>Classic Campus</strong><br><small style="color:var(--muted)">Jake's single-column standard</small></span></label>
                <label class="tpl-opt"><input type="radio" name="template_id" value="tech"><span><strong>Modern Tech</strong><br><small style="color:var(--muted)">Clean cobalt &amp; skills focus</small></span></label>
                <label class="tpl-opt"><input type="radio" name="template_id" value="projects"><span><strong>Project-First</strong><br><small style="color:var(--muted)">Best for strong student projects</small></span></label>
                <label class="tpl-opt"><input type="radio" name="template_id" value="compact"><span><strong>Compact One-Pager</strong><br><small style="color:var(--muted)">Dense layout for internships + certs</small></span></label>
              </div>
            </fieldset>
          </div>

          <div class="studio-col">
            <div class="panel no-print">
              <div class="ws-sec-hdr" style="padding-block-end:10px;margin-block-end:12px">
                <div class="ws-sec-title">
                  <span class="icon-badge" aria-hidden="true">🎯</span>
                  <div>
                    <label for="jd-text" style="margin:0;font-size:.96rem;font-weight:800">4. Target Job Description (Optional)</label>
                    <span class="privacy-aside" style="margin:2px 0 0;display:block">Tailors bullet keywords &amp; impact metrics to any opening</span>
                  </div>
                </div>
              </div>
              <div class="field">
                <textarea id="jd-text" name="job_description" style="min-block-size:116px"
                  placeholder="Optional: Paste a job description here to match keywords. Leave blank for automatic fresher IT optimization."></textarea>
              </div>

              <div id="ats-progress-wrap" hidden style="margin-block:10px">
                <label for="ats-progress" id="ats-progress-lbl" style="font-size:12.5px;color:var(--muted)">Processing...</label>
                <progress id="ats-progress" class="ats-bar" max="100"></progress>
              </div>
              <div id="ats-status" class="alert" hidden role="status" aria-live="polite"></div>

              <div class="btn-row" style="margin-block-start:4px">
                <button type="button" id="btn-score-only" class="btn-secondary" style="flex:1 1 180px">📊 Check Current ATS Score % (Free)</button>
                <button type="submit" id="btn-generate-ats" class="btn-primary" style="inline-size:auto;flex:1 1 220px" ${creditsLeft < 1 ? "disabled" : ""}>
                  ✨ Create ATS-Friendly Resume (${creditsLeft} Credit Left)
                </button>
              </div>
            </div>

            <div id="score-idle-card" class="panel no-print">
              <div class="ws-sec-hdr" style="padding-block-end:12px;margin-block-end:12px">
                <div style="display:flex;align-items:center;gap:14px;min-inline-size:0">
                  <div class="ats-radial" style="--score:15;--ring-col:var(--border)" aria-hidden="true">
                    <div class="ats-radial-in"><strong>--%</strong><small>Ready</small></div>
                  </div>
                  <div style="min-inline-size:0">
                    <h2 style="font-size:1.02rem;margin-bottom:4px">📊 Live ATS Score Preview</h2>
                    <p style="font-size:.84rem;color:var(--muted)">Click <strong>Check Current ATS Score %</strong> for unlimited free keyword, section, and impact analysis.</p>
                  </div>
                </div>
              </div>
              <div class="pill-row">
                <span class="hub-pill">Keywords · 40%</span>
                <span class="hub-pill">Impact Verbs · 25%</span>
                <span class="hub-pill">Sections · 20%</span>
                <span class="hub-pill">Contact Links · 15%</span>
              </div>
            </div>

            <div id="score-panel" class="panel no-print" hidden>
              <div class="ws-sec-hdr" style="padding-block-end:12px;margin-block-end:10px">
                <div style="display:flex;align-items:center;gap:14px;flex-wrap:wrap;min-inline-size:0">
                  <div id="live-ats-radial" class="ats-radial" style="--score:0">
                    <div class="ats-radial-in"><strong id="live-ats-val">0%</strong><small id="live-ats-sub">ATS Score</small></div>
                  </div>
                  <div style="min-inline-size:0;flex:1">
                    <h2 style="font-size:1.05rem;margin-bottom:3px">📊 ATS Compatibility Report</h2>
                    <p style="font-size:.82rem;color:var(--muted)">Deterministic keyword &amp; fresher structure audit</p>
                  </div>
                </div>
              </div>
              <div id="score-cards" class="score-cards"></div>
              <div id="score-bars" style="display:grid;gap:8px;margin-block:10px"></div>
              <div id="score-details" style="font-size:.84rem;color:var(--muted);display:grid;gap:6px"></div>
            </div>
          </div>
        </div>
      </form>

      <div id="preview-panel" class="panel" hidden style="margin-block-start:16px">
        <div class="alert warn no-print" style="margin-bottom:12px" role="note">
          📥 <strong>Important — Save Your PDF Now:</strong> Please download and save your ATS Resume PDF on your device before closing or refreshing this page. To respect your privacy, we never store your uploaded resume files or generated resume content on our servers.
        </div>
        <div class="no-print" style="display:flex;align-items:center;justify-content:space-between;flex-wrap:wrap;gap:10px;margin-bottom:10px">
          <h3 style="font-size:16px">📄 ATS Resume Live Preview (Switch Any Format)</h3>
          <div class="btn-row" style="margin:0">
            <button type="button" id="btn-dl-pdf" class="btn-primary" style="inline-size:auto">📥 Download Selectable ATS PDF</button>
            <button type="button" id="btn-print-pdf" class="btn-secondary">🖨️ Print / Save PDF</button>
          </div>
        </div>
        <div class="no-print" style="display:flex;flex-wrap:wrap;gap:8px;margin-bottom:8px">
          <button type="button" class="nav-pill switch-tpl" data-tpl="classic">Classic Campus</button>
          <button type="button" class="nav-pill switch-tpl" data-tpl="tech">Modern Tech</button>
          <button type="button" class="nav-pill switch-tpl" data-tpl="projects">Project-First</button>
          <button type="button" class="nav-pill switch-tpl" data-tpl="compact">Compact One-Pager</button>
        </div>
        <div class="paper-wrap">
          <article id="resume-paper" class="resume-paper tpl-classic" aria-label="Generated ATS Resume Preview"></article>
        </div>
      </div>
    </section>

    <script type="module">
    (function(){
      const fileEl = document.getElementById("resume-file");
      const dropzoneEl = document.getElementById("resume-dropzone");
      const textEl = document.getElementById("resume-text");
      const jdEl = document.getElementById("jd-text");
      const progWrap = document.getElementById("ats-progress-wrap");
      const progEl = document.getElementById("ats-progress");
      const progLbl = document.getElementById("ats-progress-lbl");
      const statusEl = document.getElementById("ats-status");
      const scorePanel = document.getElementById("score-panel");
      const scoreCards = document.getElementById("score-cards");
      const scoreDetails = document.getElementById("score-details");
      const previewPanel = document.getElementById("preview-panel");
      const paperEl = document.getElementById("resume-paper");
      const btnScore = document.getElementById("btn-score-only");
      const btnGen = document.getElementById("btn-generate-ats");
      const creditsBadge = document.getElementById("credits-badge");
      let currentResume = null;
      let currentTpl = "classic";

      function showStatus(msg, kind = "ok") {
        statusEl.textContent = msg;
        statusEl.className = "alert " + kind;
        statusEl.hidden = false;
      }
      function setProgress(label, val = null) {
        progLbl.textContent = label;
        if (val === null) progEl.removeAttribute("value");
        else progEl.value = val;
        progWrap.hidden = false;
      }
      function hideProgress() { progWrap.hidden = true; }

      function esc(s) {
        return String(s || "").replace(/[&<>"]/g, (c) => ({ "&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;" }[c]));
      }

      const LS_KEY = "itjobs_last_resume";
      function saveLocalResume(v) {
        try { if (v && v.trim().length >= 30) localStorage.setItem(LS_KEY, v); } catch {}
      }
      textEl?.addEventListener("input", () => saveLocalResume(textEl.value));
      try {
        const qp = new URLSearchParams(window.location.search);
        const qJd = qp.get("jd");
        const qCo = qp.get("company");
        if (qJd && jdEl && !jdEl.value.trim()) {
          jdEl.value = qJd;
          const tb = document.getElementById("tailor-banner");
          if (tb) {
            tb.innerHTML = "🎯 <strong>Job-Specific Tailor Active" + (qCo ? " (" + esc(qCo) + ")" : "") + ":</strong> Job description pre-filled on the right — click Check Score or Generate Tailored Resume!";
            tb.hidden = false;
          }
        }
        const savedRes = localStorage.getItem(LS_KEY);
        if (savedRes && textEl && !textEl.value.trim()) textEl.value = savedRes;
      } catch {}

      document.getElementById("btn-sample-resume")?.addEventListener("click", () => {
        const sample = [
          ${JSON.stringify(student.full_name || "Aarav Sharma")},
          ${JSON.stringify(student.email || "student@gmail.com")} + " | +91 9876543210 | " + ${JSON.stringify(cityLabel)} + " | github.com/aarav-dev | linkedin.com/in/aarav-dev",
          "",
          "SUMMARY",
          "B.E. Computer Engineering fresher (0-1 yrs) skilled in Python, FastAPI, SQL, REST APIs, React, and Git. Built production-style projects with automated testing.",
          "",
          "TECHNICAL SKILLS",
          "Languages: Python, JavaScript, SQL | Frameworks: FastAPI, Django, React | Databases: PostgreSQL, MySQL | Tools: Git, GitHub, Linux, Postman",
          "",
          "PROJECTS",
          "Smart Job Tracker API — Python, FastAPI, PostgreSQL",
          "• Engineered REST endpoints and async scraper pipeline cutting query latency by 35%.",
          "• Implemented Pytest integration suite and deployed containerized service on cloud.",
          "",
          "EDUCATION",
          "B.E. Computer Science & Engineering | GTU | 2025 | 8.4 CGPA"
        ].join("\\n");
        if (textEl) {
          textEl.value = sample;
          saveLocalResume(sample);
          showStatus("✅ Sample IT fresher resume loaded! Click 'Check Current ATS Score %' or open Live Jobs to match openings.", "ok");
        }
      });

      if (dropzoneEl && fileEl) {
        ["dragenter", "dragover"].forEach((ev) => {
          dropzoneEl.addEventListener(ev, (e) => {
            e.preventDefault();
            dropzoneEl.classList.add("is-dragover");
          });
        });
        ["dragleave", "drop"].forEach((ev) => {
          dropzoneEl.addEventListener(ev, () => dropzoneEl.classList.remove("is-dragover"));
        });
        dropzoneEl.addEventListener("drop", (e) => {
          e.preventDefault();
          const dropped = e.dataTransfer?.files;
          if (!dropped?.length) return;
          try {
            const dt = new DataTransfer();
            dt.items.add(dropped[0]);
            fileEl.files = dt.files;
          } catch {}
          fileEl.dispatchEvent(new Event("change"));
        });
      }

      fileEl?.addEventListener("change", async () => {
        const f = fileEl.files?.[0];
        if (!f) return;
        statusEl.hidden = true;
        const name = f.name.toLowerCase();
        try {
          setProgress("Extracting text from " + f.name + "...");
          const buf = await f.arrayBuffer();
          let extracted = "";
          if (name.endsWith(".pdf")) {
            const pdfjs = await import("https://cdn.jsdelivr.net/npm/pdfjs-dist@4.10.38/build/pdf.min.mjs");
            pdfjs.GlobalWorkerOptions.workerSrc = "https://cdn.jsdelivr.net/npm/pdfjs-dist@4.10.38/build/pdf.worker.min.mjs";
            const doc = await pdfjs.getDocument({ data: buf }).promise;
            const pages = [];
            for (let i = 1; i <= doc.numPages; i++) {
              const p = await doc.getPage(i);
              const tc = await p.getTextContent();
              pages.push(tc.items.map((it) => it.str).join(" "));
            }
            extracted = pages.join("\\n\\n");
          } else if (name.endsWith(".docx")) {
            if (!window.mammoth) {
              await new Promise((res, rej) => {
                const s = document.createElement("script");
                s.src = "https://cdn.jsdelivr.net/npm/mammoth@1.8.0/mammoth.browser.min.js";
                s.onload = res; s.onerror = rej;
                document.head.appendChild(s);
              });
            }
            const out = await window.mammoth.extractRawText({ arrayBuffer: buf });
            extracted = out.value || "";
          } else {
            extracted = await f.text();
          }
          extracted = extracted.replace(/\\r\\n/g, "\\n").replace(/[ \\t]+/g, " ").trim();
          textEl.value = extracted;
          saveLocalResume(extracted);
          setProgress("Text ready!", 100);
          setTimeout(hideProgress, 700);
          if (extracted.length < 80) {
            showStatus("Extracted very little text (could be an image-only PDF). Please paste text manually.", "warn");
          } else {
            showStatus("✅ Loaded " + extracted.length + " characters from " + f.name + ". Ready to check score or build!", "ok");
          }
        } catch (err) {
          hideProgress();
          showStatus("Could not read file in browser (" + err.message + "). Please copy-paste your resume text below.", "err");
        }
      });

      function renderScore(beforeRep, afterRep) {
        const idle = document.getElementById("score-idle-card");
        if (idle) idle.hidden = true;
        scorePanel.hidden = false;
        const primary = afterRep || beforeRep;
        const b = primary.breakdown || {};
        const radial = document.getElementById("live-ats-radial");
        const radVal = document.getElementById("live-ats-val");
        const radSub = document.getElementById("live-ats-sub");
        if (radial) {
          radial.style.setProperty("--score", String(primary.score || 0));
          radial.style.setProperty("--ring-col", primary.score >= 80 ? "var(--emerald)" : primary.score >= 60 ? "var(--brand)" : "#d97706");
        }
        if (radVal) radVal.textContent = String(primary.score || 0) + "%";
        if (radSub) radSub.textContent = afterRep ? "After Boost" : "Current ATS";

        scoreCards.innerHTML =
          (afterRep
            ? \`<div class="score-tile"><strong>\${beforeRep.score}% → \${afterRep.score}%</strong><span>ATS Score Boost</span></div>\`
            : \`<div class="score-tile"><strong>\${primary.score}%</strong><span>Current ATS Score</span></div>\`) +
          \`<div class="score-tile"><strong>\${b.keywords ?? 0}%</strong><span>Keywords</span></div>
           <div class="score-tile"><strong>\${b.sections ?? 0}%</strong><span>Sections</span></div>
           <div class="score-tile"><strong>\${b.impact ?? 0}%</strong><span>Action Impact</span></div>
           <div class="score-tile"><strong>\${b.contact ?? 0}%</strong><span>Contact Links</span></div>\`;

        const barsEl = document.getElementById("score-bars");
        if (barsEl) {
          const rows = [
            ["Keywords Match", Number(b.keywords ?? 0)],
            ["Core Sections", Number(b.sections ?? 0)],
            ["Action Impact", Number(b.impact ?? 0)],
            ["Contact Links", Number(b.contact ?? 0)],
          ];
          barsEl.innerHTML = rows.map(([lbl, pct]) => \`
            <div class="bar-row">
              <div class="bar-lbl"><span>\${esc(lbl)}</span><span>\${pct}%</span></div>
              <div class="bar-track"><div class="bar-fill" style="inline-size:\${Math.max(0, Math.min(100, pct))}%"></div></div>
            </div>\`).join("");
        }

        const parts = [];
        if (primary.matchedKeywords?.length) parts.push("<div><strong>Matched Keywords:</strong> " + esc(primary.matchedKeywords.join(", ")) + "</div>");
        if (primary.missingKeywords?.length) parts.push("<div><strong>Missing / Suggested Keywords:</strong> " + esc(primary.missingKeywords.join(", ")) + "</div>");
        if (primary.tips?.length) parts.push("<div><strong>Tips:</strong> " + primary.tips.map(esc).join(" · ") + "</div>");
        scoreDetails.innerHTML = parts.join("");
      }

      function renderPaper(r, tpl) {
        currentTpl = tpl;
        paperEl.className = "resume-paper tpl-" + tpl;
        const contactLine = [r.email, r.phone, r.location, ...(r.links || [])].filter(Boolean).map(esc).join("  •  ");
        const skillsHtml = (r.skills || []).map((s) => \`<div><strong>\${esc(s.category)}:</strong> \${esc((s.items || []).join(", "))}</div>\`).join("");
        const expHtml = (r.experience || []).map((e) => \`
          <div class="r-item-hdr"><span>\${esc(e.role)} — \${esc(e.company)}</span><span>\${esc(e.duration)}</span></div>
          <ul>\${(e.bullets || []).map((b) => \`<li>\${esc(b)}</li>\`).join("")}</ul>\`).join("");
        const projHtml = (r.projects || []).map((p) => \`
          <div class="r-item-hdr"><span>\${esc(p.name)}</span><span style="font-weight:500;font-size:12px">\${esc(p.tech)}</span></div>
          <ul>\${(p.bullets || []).map((b) => \`<li>\${esc(b)}</li>\`).join("")}</ul>\`).join("");
        const eduHtml = (r.education || []).map((ed) => \`
          <div class="r-item-hdr"><span>\${esc(ed.degree)} — \${esc(ed.school)}</span><span>\${esc([ed.year, ed.score].filter(Boolean).join(" | "))}</span></div>\`).join("");
        const certHtml = (r.certifications || []).length ? \`<div class="r-sec-title">Certifications</div><ul>\${r.certifications.map((c) => \`<li>\${esc(c)}</li>\`).join("")}</ul>\` : "";

        const projSection = projHtml ? \`<div class="r-sec-title">Projects</div>\${projHtml}\` : "";
        const expSection = expHtml ? \`<div class="r-sec-title">Experience &amp; Internships</div>\${expHtml}\` : "";
        const middleOrder = tpl === "projects" ? projSection + expSection : expSection + projSection;

        paperEl.innerHTML = \`
          <h1>\${esc(r.name)}</h1>
          <div class="r-contact">\${contactLine}</div>
          \${r.summary ? \`<div class="r-sec-title">Summary</div><p>\${esc(r.summary)}</p>\` : ""}
          \${skillsHtml ? \`<div class="r-sec-title">Technical Skills</div>\${skillsHtml}\` : ""}
          \${middleOrder}
          \${eduHtml ? \`<div class="r-sec-title">Education</div>\${eduHtml}\` : ""}
          \${certHtml}
        \`;
      }

      btnScore?.addEventListener("click", async () => {
        const resume_text = textEl.value.trim();
        const job_description = jdEl.value.trim();
        if (resume_text.length < 80) return showStatus("Please upload a file or paste at least 80 characters.", "err");
        setProgress("Calculating ATS Score...");
        try {
          const res = await fetch("/student/ats-check", {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify({ resume_text, job_description }),
          });
          const data = await res.json();
          hideProgress();
          if (!res.ok) return showStatus(data.error || "Score check failed", "err");
          renderScore(data.report, null);
          showStatus("✅ Free ATS Score check complete: " + data.report.score + "%", "ok");
        } catch (e) {
          hideProgress();
          showStatus("Network error while checking score.", "err");
        }
      });

      document.getElementById("ats-form")?.addEventListener("submit", async (e) => {
        e.preventDefault();
        const resume_text = textEl.value.trim();
        const job_description = jdEl.value.trim();
        const template_id = document.querySelector('input[name="template_id"]:checked')?.value || "classic";
        if (resume_text.length < 100) return showStatus("Please provide at least 100 characters of resume text.", "err");
        btnGen.disabled = true;
        setProgress("Optimizing resume with ATS rules...");
        try {
          const res = await fetch("/student/ats-resume", {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify({ resume_text, job_description, template_id }),
          });
          const data = await res.json();
          hideProgress();
          if (!res.ok) {
            btnGen.disabled = false;
            if (data.before) renderScore(data.before, null);
            return showStatus(data.error || "Failed to generate resume.", "err");
          }
          currentResume = data.resume;
          if (creditsBadge) creditsBadge.textContent = String(data.creditsLeft);
          const topVal = document.getElementById("top-credits-val");
          if (topVal) topVal.textContent = String(data.creditsLeft);
          const sideVal = document.getElementById("side-credits-val");
          if (sideVal) sideVal.textContent = String(data.creditsLeft);
          const navHint = document.getElementById("nav-credits-hint");
          if (navHint) navHint.textContent = data.creditsLeft + " left";
          btnGen.disabled = Number(data.creditsLeft) < 1;
          btnGen.textContent = "✨ Create ATS-Friendly Resume (" + data.creditsLeft + " Credit Left)";
          renderScore(data.before, data.after);
          previewPanel.hidden = false;
          renderPaper(currentResume, data.templateId || template_id);
          showStatus("🎉 ATS Resume created! Boosted from " + data.before.score + "% → " + data.after.score + "%.", "ok");
        } catch (err) {
          hideProgress();
          btnGen.disabled = false;
          showStatus("Network error while generating resume.", "err");
        }
      });

      document.querySelectorAll(".switch-tpl").forEach((btn) => {
        btn.addEventListener("click", () => {
          if (currentResume) renderPaper(currentResume, btn.dataset.tpl);
        });
      });

      document.getElementById("btn-print-pdf")?.addEventListener("click", () => window.print());

      document.getElementById("btn-dl-pdf")?.addEventListener("click", async () => {
        if (!currentResume) return;
        setProgress("Building selectable-text PDF...");
        try {
          if (!window.jspdf) {
            await new Promise((res, rej) => {
              const s = document.createElement("script");
              s.src = "https://cdn.jsdelivr.net/npm/jspdf@2.5.2/dist/jspdf.umd.min.js";
              s.onload = res; s.onerror = rej;
              document.head.appendChild(s);
            });
          }
          const { jsPDF } = window.jspdf;
          const doc = new jsPDF({ unit: "pt", format: "a4" });
          const r = currentResume;
          const margin = currentTpl === "compact" ? 34 : 42;
          const maxW = 595.28 - margin * 2;
          let y = margin;

          function needPage(h) { if (y + h > 805) { doc.addPage(); y = margin; } }
          function writeWrapped(text, size, bold = false, gap = 13, align = "left") {
            doc.setFont("helvetica", bold ? "bold" : "normal");
            doc.setFontSize(size);
            const lines = doc.splitTextToSize(String(text || ""), maxW);
            for (const line of lines) {
              needPage(gap);
              const x = align === "center" ? 595.28 / 2 : margin;
              doc.text(line, x, y, align === "center" ? { align: "center" } : undefined);
              y += gap;
            }
          }
          function secHead(title) {
            needPage(24);
            y += 6;
            doc.setFont("helvetica", "bold");
            doc.setFontSize(10.5);
            doc.setTextColor(currentTpl === "tech" ? 29 : 15, currentTpl === "tech" ? 78 : 23, currentTpl === "tech" ? 216 : 42);
            doc.text(title.toUpperCase(), margin, y);
            y += 4;
            doc.setDrawColor(148, 163, 184);
            doc.line(margin, y, 595.28 - margin, y);
            y += 12;
            doc.setTextColor(17, 24, 39);
          }

          doc.setTextColor(15, 23, 42);
          writeWrapped(r.name, 17, true, 20, currentTpl === "classic" ? "center" : "left");
          const contact = [r.email, r.phone, r.location, ...(r.links || [])].filter(Boolean).join(" | ");
          writeWrapped(contact, 9.5, false, 13, currentTpl === "classic" ? "center" : "left");

          if (r.summary) { secHead("Summary"); writeWrapped(r.summary, 9.8, false, 13); }
          if (r.skills?.length) {
            secHead("Technical Skills");
            for (const s of r.skills) writeWrapped(s.category + ": " + (s.items || []).join(", "), 9.8, false, 13);
          }
          const writeExp = () => {
            if (!r.experience?.length) return;
            secHead("Experience & Internships");
            for (const e of r.experience) {
              writeWrapped((e.role || "") + " — " + (e.company || "") + (e.duration ? " (" + e.duration + ")" : ""), 10, true, 13);
              for (const b of (e.bullets || [])) writeWrapped("• " + b, 9.6, false, 12.5);
            }
          };
          const writeProj = () => {
            if (!r.projects?.length) return;
            secHead("Projects");
            for (const p of r.projects) {
              writeWrapped((p.name || "") + (p.tech ? " | " + p.tech : ""), 10, true, 13);
              for (const b of (p.bullets || [])) writeWrapped("• " + b, 9.6, false, 12.5);
            }
          };
          if (currentTpl === "projects") { writeProj(); writeExp(); } else { writeExp(); writeProj(); }

          if (r.education?.length) {
            secHead("Education");
            for (const ed of r.education) {
              writeWrapped([ed.degree, ed.school, ed.year, ed.score].filter(Boolean).join(" — "), 9.8, false, 13);
            }
          }
          if (r.certifications?.length) {
            secHead("Certifications");
            for (const c of r.certifications) writeWrapped("• " + c, 9.6, false, 12.5);
          }
          doc.save((r.name || "student").toLowerCase().replace(/[^a-z0-9]+/g, "_") + "_ats_resume.pdf");
          setProgress("PDF downloaded!", 100);
          setTimeout(hideProgress, 800);
        } catch (err) {
          hideProgress();
          showStatus("PDF library failed to load; please click Print / Save PDF instead.", "warn");
        }
      });
    })();
    </script>`;

  return `<!DOCTYPE html>
<html lang="en"><head>
<meta charset="UTF-8">
<meta name="viewport" content="width=device-width,initial-scale=1">
<meta name="color-scheme" content="light">
<title>Student Workspace – ${escHtml(student.full_name || student.email)}</title>
<style>${STUDENT_PORTAL_CSS}</style>
</head><body class="has-ws-rail">
${renderStudentTopbar(student, { activePage: "ats", brandSub: "Student Workspace", hasRail: true, stats })}
${renderWorkspaceShell(student, {
  activeNav: "ats",
  stats,
  bodyHtml: `
  ${savedMsg ? `<div class="alert ok no-print" role="status">${escHtml(savedMsg)}</div>` : ""}
  ${kpiStripHtml}
  ${gateOrAtsSection}`,
})}
${ACCOUNT_MENU_SCRIPT}
</body></html>`;
}



const LEARN_TO_EARN_SCRIPT = `<script>
(function(){
  const btn = document.getElementById("btn-claim-bonus-credit");
  const statusEl = document.getElementById("l2e-claim-status");
  if (!btn) return;
  btn.addEventListener("click", async () => {
    if (btn.disabled) return;
    const orig = btn.textContent;
    btn.disabled = true;
    btn.textContent = "⏳ Claiming Bonus Credit…";
    try {
      const res = await fetch("/api/xp/redeem-credit", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: "{}",
      });
      const data = await res.json().catch(() => ({}));
      if (res.ok && data.ok) {
        const nextCredits = Number(data.creditsLeft ?? 2);
        const topEl = document.getElementById("top-credits-val");
        const sideEl = document.getElementById("side-credits-val");
        const navHintEl = document.getElementById("nav-credits-hint");
        const acctValEl = document.getElementById("credits-left-val");
        if (topEl) topEl.textContent = String(nextCredits);
        if (sideEl) sideEl.textContent = String(nextCredits);
        if (navHintEl) navHintEl.textContent = nextCredits + " left";
        if (acctValEl) acctValEl.textContent = nextCredits + " / 1";
        btn.outerHTML = '<span class="pill-badge" style="background:var(--ok-bg);color:var(--ok-fg);margin:0">✅ Claimed for ' + (data.bonusMonth || "this month") + '</span>';
        if (statusEl) {
          statusEl.className = "alert ok";
          statusEl.style.marginBlockEnd = "0";
          statusEl.textContent = "🎉 +1 Bonus ATS Resume Credit added! Your Leaderboard XP & Tier remain 100% intact.";
        }
      } else {
        if (res.status === 409) {
          btn.outerHTML = '<span class="pill-badge" style="background:var(--ok-bg);color:var(--ok-fg);margin:0">✅ Already Claimed This Month</span>';
        } else {
          btn.disabled = false;
          btn.textContent = orig;
        }
        if (statusEl) {
          statusEl.className = "alert warn";
          statusEl.style.marginBlockEnd = "0";
          statusEl.textContent = data.error || "Could not claim bonus credit yet.";
        }
      }
    } catch {
      btn.disabled = false;
      btn.textContent = orig;
      if (statusEl) {
        statusEl.className = "alert err";
        statusEl.style.marginBlockEnd = "0";
        statusEl.textContent = "Network error while claiming bonus credit. Please retry.";
      }
    }
  });
})();
</script>`;

function renderLearnToEarnBonusCard(student, stats = {}) {
  const totalXp = Number(stats?.totalXp || 0);
  const quizPassed = Number(stats?.quizPassedCount || 0);
  const currentMonthIST = getISTDate().date.slice(0, 7);
  const claimed = Boolean(stats?.bonusClaimedThisMonth);
  const xpReady = totalXp >= 250;
  const quizReady = quizPassed >= 1;
  const eligible = xpReady && quizReady;

  let actionHtml = "";
  if (claimed) {
    actionHtml = `<span class="pill-badge" style="background:var(--ok-bg);color:var(--ok-fg);margin:0">✅ Claimed for ${escHtml(currentMonthIST)} · Next bonus next month</span>`;
  } else if (eligible) {
    actionHtml = `<button type="button" id="btn-claim-bonus-credit" class="btn-primary" style="inline-size:auto;padding:10px 20px">🎁 Claim +1 Bonus ATS Credit</button>`;
  } else {
    const missingText = !xpReady && !quizReady
      ? `${250 - totalXp} XP &amp; 1 Passed Quiz needed`
      : !xpReady
        ? `${250 - totalXp} more XP needed`
        : "Pass 1 Quiz (>=70%) needed";
    actionHtml = `<div style="display:flex;align-items:center;flex-wrap:wrap;gap:10px">
      <button type="button" id="btn-claim-bonus-credit" class="btn-primary" style="inline-size:auto;padding:10px 20px" disabled>🎁 Claim +1 Bonus ATS Credit</button>
      <span class="pill-badge" style="background:var(--warn-bg);color:var(--warn-fg);margin:0">⏳ ${missingText}</span>
    </div>`;
  }

  return `<section class="l2e-card" aria-labelledby="l2e-bonus-heading">
    <div class="ws-sec-hdr" style="margin-bottom:0">
      <div class="ws-sec-title">
        <span class="icon-badge solid" aria-hidden="true">🎁</span>
        <div>
          <span class="pill-badge" style="background:var(--brand-soft);color:#0a2463;margin-block-end:4px">Learn-to-Earn Perk · Zero Rank Loss</span>
          <h2 id="l2e-bonus-heading" style="font-size:1.12rem;margin:0;color:#0a2463">🎁 Learn-to-Earn Bonus ATS Credit</h2>
        </div>
      </div>
      <span class="hub-pill" style="background:#ffffff;border-color:#0a2463;color:#0a2463">Cycle: ${escHtml(currentMonthIST)} (IST)</span>
    </div>
    <p style="font-size:.86rem;color:var(--muted);margin:0">
      Study lessons &amp; pass skill quizzes to unlock <strong>+1 Bonus ATS Resume Credit</strong> every month. Claiming <strong>never deducts</strong> from your Total XP or Leaderboard Rank!
    </p>
    <div class="l2e-meters">
      <div class="l2e-meter">
        <div class="l2e-meter-top">
          <span>⚡ Total XP Milestone</span>
          <strong>${totalXp} / 250 XP</strong>
        </div>
        <progress class="ats-bar" max="250" value="${Math.min(250, totalXp)}"></progress>
        <span style="font-size:.76rem;color:${xpReady ? "var(--ok-fg)" : "var(--muted)"};font-weight:700">${xpReady ? "✅ 250 XP Milestone Reached" : `${Math.max(0, 250 - totalXp)} XP remaining`}</span>
      </div>
      <div class="l2e-meter">
        <div class="l2e-meter-top">
          <span>✅ Quiz Mastery</span>
          <strong>${quizPassed} / 1 Quiz Passed</strong>
        </div>
        <progress class="ats-bar" max="1" value="${Math.min(1, quizPassed)}"></progress>
        <span style="font-size:.76rem;color:${quizReady ? "var(--ok-fg)" : "var(--muted)"};font-weight:700">${quizReady ? "✅ Skill Quiz Passed (>=70%)" : "Pass 1 Tech or Topic Quiz (>=70%)"}</span>
      </div>
    </div>
    <div class="l2e-foot">
      ${actionHtml}
      <a class="btn-secondary" href="/learn">🏆 Earn XP &amp; Take Quiz →</a>
    </div>
    <div id="l2e-claim-status" role="status" aria-live="polite"></div>
  </section>`;
}

function renderStudentAccountHtml(student, activeTab = "profile", atsHistory = [], savedMsg = "", stats = {}) {
  const tab = ["profile", "credits", "settings"].includes(activeTab) ? activeTab : "profile";
  const initial = (student.full_name || student.email || "S").trim().charAt(0).toUpperCase();
  const avatarHtml = student.avatar_url
    ? `<img class="avatar" src="${escHtml(student.avatar_url)}" alt="">`
    : `<div class="avatar" aria-hidden="true">${escHtml(initial)}</div>`;
  const tgLinked = Boolean(student.telegram_chat_id);
  const creditsLeft = Number(student.ats_credits_left ?? 1);
  const currentMonth = getISTDate().date.slice(0, 7);
  const cityOptions = Object.entries(SCOPES)
    .map(([k, v]) => `<option value="${escHtml(k)}"${student.target_city === k ? " selected" : ""}>${escHtml(v.label)}</option>`)
    .join("");
  const currentCityLabel = SCOPES[student.target_city]?.label || SCOPES.ahm.label;

  let tabBodyHtml = "";
  if (tab === "profile") {
    tabBodyHtml = `
    <div class="dash-grid">
      <section class="panel" aria-labelledby="prof-edit-heading">
        <div class="ws-sec-hdr">
          <div class="ws-sec-title">
            <span class="icon-badge solid" aria-hidden="true">👤</span>
            <div>
              <span class="pill-badge" style="margin-block-end:4px">Personal Details</span>
              <h2 id="prof-edit-heading" style="font-size:1.12rem;margin:0">Edit Student Profile</h2>
            </div>
          </div>
        </div>
        <p class="sub">Keep your full name and preferred job city updated for personalized fresher alerts and ATS templates.</p>
        <form method="POST" action="/student/profile">
          <div class="field">
            <label for="full-name">Full Name</label>
            <input type="text" id="full-name" name="full_name" value="${escHtml(student.full_name || "")}"
              autocomplete="name" enterkeyhint="done" maxlength="80" required>
          </div>
          <div class="field">
            <label for="acct-email">Verified Google Email</label>
            <input type="email" id="acct-email" value="${escHtml(student.email)}" readonly
              style="opacity:.78;cursor:not-allowed">
            <p class="privacy-aside">Authenticated via Google OAuth 2.0 (primary account identifier).</p>
          </div>
          <div class="field">
            <label for="target-city">Preferred Job City</label>
            <select id="target-city" name="target_city">${cityOptions}</select>
          </div>
          <button type="submit" class="btn-primary">💾 Save Profile Changes</button>
        </form>
      </section>

      <section class="panel" aria-labelledby="prof-conn-heading">
        <div class="ws-sec-hdr">
          <div class="ws-sec-title">
            <span class="icon-badge" aria-hidden="true">🔗</span>
            <div>
              <span class="pill-badge" style="background:var(--brand-soft);color:var(--accent);margin-block-end:4px">Connected Accounts</span>
              <h2 id="prof-conn-heading" style="font-size:1.12rem;margin:0">Account &amp; Verification Status</h2>
            </div>
          </div>
        </div>
        <ul class="meta-list" style="margin-block:4px 18px">
          <li>📧 <strong>Google Login:</strong> ${escHtml(student.email)} (Verified)</li>
          <li>📍 <strong>Preferred City:</strong> ${escHtml(currentCityLabel)}</li>
          <li>🤖 <strong>Telegram Link:</strong> ${
            tgLinked
              ? `✅ Verified (ID: <code>${escHtml(student.telegram_chat_id)}</code>${student.telegram_username ? ` · @${escHtml(student.telegram_username)}` : ""})`
              : "⏳ Not linked yet"
          }</li>
          <li>🗓️ <strong>Joined:</strong> ${escHtml(student.created_at_ist || "—")}</li>
          <li>🕒 <strong>Last Sign-in:</strong> ${escHtml(student.last_login_ist || "—")}</li>
        </ul>
        <div class="btn-row">
          ${
            tgLinked
              ? `<a class="nav-pill cta" style="padding:10px 18px" href="https://t.me/TrendingITjobsbot" target="_blank" rel="noopener">🤖 Open @TrendingITjobsbot</a>`
              : `<a class="nav-pill cta" style="padding:10px 18px" href="/student/telegram-link" target="_blank" rel="noopener">🤖 Link Telegram (1-Tap)</a>`
          }
          <a class="btn-secondary" href="/account?tab=credits">💳 Check Credits →</a>
        </div>
      </section>
    </div>`;
  } else if (tab === "credits") {
    const historyRowsHtml = atsHistory.length
      ? `<div class="acct-table-wrap">
          <table class="acct-table">
            <thead>
              <tr>
                <th>Date (IST)</th>
                <th>Target IT Role</th>
                <th>ATS Score Boost</th>
                <th>Template</th>
                <th>JD Mode</th>
              </tr>
            </thead>
            <tbody>
              ${atsHistory.map((h) => {
                const before = Number(h.before_score || 0);
                const after = Number(h.after_score || 0);
                const diff = after - before;
                const diffStr = diff >= 0 ? `+${diff}%` : `${diff}%`;
                return `<tr>
                  <td>${escHtml(h.created_at_ist || "—")}</td>
                  <td><strong>${escHtml(h.target_role || "IT Fresher")}</strong></td>
                  <td>${before}% → <strong>${after}%</strong> <span class="lvl-pill beg" style="margin-inline-start:6px">${diffStr}</span></td>
                  <td style="text-transform:capitalize">${escHtml(h.template_id || "classic")}</td>
                  <td>${Number(h.had_jd) ? "Custom JD" : "Auto Role"}</td>
                </tr>`;
              }).join("")}
            </tbody>
          </table>
        </div>`
      : `<div style="padding:20px;border-radius:12px;border:1px dashed var(--border);background:var(--surface-alt);text-align:center;margin-top:12px">
          <p style="font-size:14px;color:var(--muted);margin-bottom:12px">You haven't generated an AI-optimized ATS resume yet.</p>
          <a class="nav-pill cta" style="padding:10px 18px" href="/">📄 Open ATS Resume Studio</a>
        </div>`;

    tabBodyHtml = `
    <section class="panel" style="margin-block-start:18px" aria-labelledby="cred-overview-heading">
      <div class="ws-sec-hdr" style="margin-bottom:8px">
        <div class="ws-sec-title">
          <span class="icon-badge solid" aria-hidden="true">💳</span>
          <div>
            <span class="pill-badge" style="margin-block-end:4px">Monthly Quota &amp; Perks</span>
            <h2 id="cred-overview-heading" style="font-size:1.15rem;margin:0">Credits &amp; Usage Summary</h2>
          </div>
        </div>
        <a class="nav-pill cta" href="/">✨ Use ATS Resume Builder</a>
      </div>
      <div class="score-cards" style="margin-block:14px">
        <div class="score-tile">
          <strong id="credits-left-val">${creditsLeft} / 1</strong>
          <span style="font-size:12.5px;color:var(--muted)">Monthly ATS Resume Credits Left</span>
        </div>
        <div class="score-tile">
          <strong style="color:#10b981">Unlimited</strong>
          <span style="font-size:12.5px;color:var(--muted)">Free ATS Score % Checks</span>
        </div>
        <div class="score-tile">
          <strong>${escHtml(student.ats_reset_month || currentMonth)}</strong>
          <span style="font-size:12.5px;color:var(--muted)">Current Cycle · Auto-Resets Monthly</span>
        </div>
      </div>
      <div class="alert warn" style="margin-block-end:0">
        💡 <strong>How credits work:</strong> Checking your ATS Score % and reading all 14+ Career Roadmaps are <strong>100% unlimited &amp; free</strong>. Creating a full AI-rewritten ATS Resume uses <strong>1 credit</strong> and automatically refreshes to 1 free credit every new month. Remember to download your PDF right away — we never store your resume files!
      </div>
    </section>

    <div style="margin-block-start:18px">
      ${renderLearnToEarnBonusCard(student, stats)}
    </div>

    <section class="panel" style="margin-block-start:18px" aria-labelledby="cred-hist-heading">
      <h2 id="cred-hist-heading" style="font-size:18px">Recent ATS Resume Optimizations</h2>
      <p style="font-size:13px;color:var(--muted)">🔒 Privacy-first log: only target role and score improvement % are recorded — never your resume text or PDF.</p>
      ${historyRowsHtml}
    </section>`;
  } else {
    tabBodyHtml = `
    <div class="dash-grid">
      <section class="panel" aria-labelledby="set-priv-heading">
        <span class="pill-badge">🛡️ Privacy &amp; Session</span>
        <h2 id="set-priv-heading" style="font-size:18px">Privacy Promise &amp; Job Alerts</h2>
        <ul class="unlock-list" style="margin-block-start:10px;padding-block-start:0;border-top:0">
          <li>🔒 <strong>Zero Resume Storage:</strong> Uploaded <code>.pdf</code> and <code>.docx</code> resumes are parsed directly in your browser. We never store your resume files or PDFs on our servers.</li>
          <li>🗺️ <strong>Synced Roadmap Progress:</strong> Your topic checkmarks across Career Roadmaps save automatically so you can study across phone and laptop.</li>
          <li>🤖 <strong>Telegram Job Alerts:</strong> Manage daily Gujarat &amp; India IT fresher alerts anytime inside <code>@TrendingITjobsbot</code> using <code>/start</code>.</li>
        </ul>
        <div class="btn-row" style="margin-block-start:18px">
          <a class="btn-secondary" href="https://t.me/TrendingITjobsbot" target="_blank" rel="noopener">🤖 Manage Telegram Alerts</a>
          <a class="btn-secondary" href="/student/logout">🚪 Sign out on this device</a>
        </div>
      </section>

      <section class="panel" style="border-color:rgba(239,68,68,.4)" aria-labelledby="set-del-heading">
        <span class="pill-badge" style="background:var(--err-bg);color:var(--err-fg)">⚠️ Danger Zone</span>
        <h2 id="set-del-heading" style="font-size:18px;color:#ef4444">Delete Student Account</h2>
        <p style="font-size:13.5px;color:var(--muted);margin-block-end:14px">
          Permanently erase your student profile (<strong>${escHtml(student.email)}</strong>), Telegram link, ATS score history, and saved roadmap progress from our database.
        </p>
        <form method="POST" action="/student/delete">
          <label style="display:flex;align-items:flex-start;gap:9px;font-size:13px;font-weight:600;cursor:pointer;margin-block-end:14px">
            <input type="checkbox" name="confirm_delete" value="1" required style="inline-size:17px;block-size:17px;margin-top:2px;flex-shrink:0">
            <span>I understand this permanently deletes my account and saved roadmap progress.</span>
          </label>
          <button type="submit" class="btn-danger">🗑️ Permanently Delete My Account</button>
        </form>
      </section>
    </div>`;
  }

  return `<!DOCTYPE html>
<html lang="en"><head>
<meta charset="UTF-8">
<meta name="viewport" content="width=device-width,initial-scale=1">
<meta name="color-scheme" content="light">
<title>Account (${escHtml(tab.charAt(0).toUpperCase() + tab.slice(1))}) – IT Jobs India</title>
<style>${STUDENT_PORTAL_CSS}</style>
</head><body class="has-ws-rail">
${renderStudentTopbar(student, { activePage: "account", brandSub: "Account", hasRail: true, stats })}
${renderWorkspaceShell(student, {
  activeNav: tab,
  stats,
  bodyHtml: `
  ${savedMsg ? `<div class="alert ok" role="status">${escHtml(savedMsg)}</div>` : ""}

  <section class="bento-hero" style="padding:clamp(16px,3vw,24px);margin-block-end:0" aria-labelledby="acct-heading">
    <div style="display:flex;align-items:center;justify-content:space-between;flex-wrap:wrap;gap:14px">
      <div style="display:flex;align-items:center;gap:14px;flex-wrap:wrap">
        ${avatarHtml}
        <div>
          <h1 id="acct-heading" style="font-size:clamp(18px,3.5vw,23px);font-weight:800">${escHtml(student.full_name || "Student")}</h1>
          <p style="font-size:13.5px;color:var(--muted)">${escHtml(student.email)} · ${tgLinked ? "✅ Telegram Linked" : "⏳ Link Telegram to unlock tools"}</p>
        </div>
      </div>
      <nav class="filter-strip" style="margin-block-end:0;padding-block-end:0" aria-label="Account sections">
        <a class="filter-btn" href="/account?tab=profile"${tab === "profile" ? ' aria-current="page"' : ""}>👤 My Profile</a>
        <a class="filter-btn" href="/account?tab=credits"${tab === "credits" ? ' aria-current="page"' : ""}>💳 Credits &amp; Usage</a>
        <a class="filter-btn" href="/account?tab=settings"${tab === "settings" ? ' aria-current="page"' : ""}>⚙️ Settings &amp; Privacy</a>
      </nav>
    </div>
  </section>

  ${tabBodyHtml}`,
})}
${ACCOUNT_MENU_SCRIPT}
${tab === "credits" ? LEARN_TO_EARN_SCRIPT : ""}
</body></html>`;
}

function renderStudentJobsHtml(student, scopeKey, jobs = [], dateLabel = "", stats = {}, fetchErr = "", techProgress = []) {
  const safeScope = SCOPES[scopeKey] ? scopeKey : "ahm";
  const cityLabel = SCOPES[safeScope].label;
  const tgLinked = Boolean(student.telegram_chat_id);
  const scopeTabs = Object.entries(SCOPES).map(([k, v]) =>
    `<a class="filter-btn" href="/jobs?scope=${escHtml(k)}"${k === safeScope ? ' aria-current="page"' : ""}>📍 ${escHtml(v.label)}</a>`
  ).join("");
  const jobsJson = JSON.stringify(jobs).replace(/</g, "\\u003c");
  const techMetaJson = JSON.stringify(TECH_SKILL_META).replace(/</g, "\\u003c");
  const techProgJson = JSON.stringify(Array.isArray(techProgress) ? techProgress : []).replace(/</g, "\\u003c");

  return `<!DOCTYPE html>
<html lang="en"><head>
<meta charset="UTF-8">
<meta name="viewport" content="width=device-width,initial-scale=1">
<meta name="color-scheme" content="light">
<title>Live IT Fresher Jobs &amp; Resume Fit % (${escHtml(cityLabel)}) – IT Jobs India</title>
<style>${STUDENT_PORTAL_CSS}</style>
</head><body class="has-ws-rail">
${renderStudentTopbar(student, { activePage: "jobs", brandSub: `Live Jobs · ${cityLabel}`, hasRail: true, stats })}
${renderWorkspaceShell(student, {
  activeNav: "jobs",
  stats,
  bodyHtml: `
  <section class="panel" aria-labelledby="jobs-heading">
    <div class="ws-sec-hdr" style="margin-bottom:10px">
      <div class="ws-sec-title">
        <span class="icon-badge solid lg" aria-hidden="true">💼</span>
        <div>
          <span class="pill-badge" style="background:var(--brand-soft);color:var(--brand);margin-block-end:6px">Daily Verified 0–2 Yrs Openings · ${escHtml(dateLabel || "Latest Feed")}</span>
          <h1 id="jobs-heading" style="font-size:clamp(1.25rem,1rem + 1vw,1.65rem);font-weight:800;margin-block-end:4px">Live Fresher Jobs + Instant Resume Match %</h1>
          <p style="font-size:.88rem;color:var(--muted)">Compare every job against your resume locally in your browser, test required tech skills before applying, and open a pre-filled Job Tailor in 1 click.</p>
        </div>
      </div>
      <span class="wallet-pill" id="jobs-count-pill">📌 ${jobs.length} Active Companies</span>
    </div>

    <nav class="filter-strip" aria-label="Filter jobs by city hub" style="margin-block:12px 10px">${scopeTabs}</nav>

    <div style="display:flex;flex-wrap:wrap;gap:10px;align-items:center">
      <input type="text" id="job-search" placeholder="Search role, company, or skill (e.g. Python, React, SQL, QA)..."
        style="flex:1 1 260px" aria-label="Search jobs by keyword">
      <div style="display:flex;gap:6px;flex-wrap:wrap" role="group" aria-label="Quick skill filters">
        ${["Python", "SQL", "React", "Java", "QA", "Intern"].map((sk) =>
          `<button type="button" class="btn-secondary quick-q" data-q="${sk}" style="font-size:.8rem">${sk}</button>`
        ).join("")}
      </div>
    </div>
  </section>

  <section class="panel" aria-labelledby="fit-bar-heading">
    <div class="ws-sec-hdr" style="padding-block-end:12px;margin-block-end:0;border-block-end:0">
      <div class="ws-sec-title">
        <span class="icon-badge" aria-hidden="true">🎯</span>
        <div>
          <h2 id="fit-bar-heading" style="font-size:1.02rem;font-weight:800;margin-block-end:3px">Per-Job Resume Match Engine</h2>
          <p id="fit-status-txt" style="font-size:.84rem;color:var(--muted)">Paste your resume (stored strictly in your browser) to unlock live Fit % scores on every job card below.</p>
        </div>
      </div>
      <div style="display:flex;gap:8px;flex-wrap:wrap">
        <button type="button" id="btn-jobs-sample" class="btn-secondary" style="font-size:.84rem">📋 Load Sample Resume</button>
        <button type="button" id="btn-toggle-paste" class="btn-primary" style="inline-size:auto;font-size:.84rem" aria-expanded="false">✏️ Paste / Update Resume</button>
      </div>
    </div>
    <div id="jobs-paste-drawer" hidden style="margin-top:12px;display:grid;gap:8px">
      <textarea id="jobs-resume-box" style="min-block-size:110px" placeholder="Paste your resume text here to score every job card live (saved only in your browser localStorage)..."></textarea>
      <div style="display:flex;gap:8px;justify-content:flex-end;flex-wrap:wrap">
        <button type="button" id="btn-apply-fit" class="btn-primary" style="inline-size:auto;padding:9px 18px">⚡ Score All Jobs Now</button>
      </div>
    </div>
  </section>

  ${fetchErr ? `<div class="alert warn" role="status">⚠️ ${escHtml(fetchErr)}</div>` : ""}
  ${!tgLinked ? `<div class="alert warn" role="note">🤖 Remember to <a href="/student/telegram-link" target="_blank" rel="noopener" style="color:var(--brand);font-weight:800">link Telegram (1-Tap)</a> on Dashboard to unlock full AI PDF generation for any job below.</div>` : ""}

  <section id="jobs-board" class="jobs-grid" aria-label="Verified Job Openings"></section>
  `,
})}

<dialog id="pre-apply-dialog" class="pre-apply-dialog" closedby="any" aria-labelledby="pre-apply-title">
  <div class="dlg-head">
    <div>
      <span class="pill-badge" style="background:var(--brand-soft);color:var(--brand);margin-block-end:6px">🎯 Pre-Apply Skill Readiness Check</span>
      <h1 id="pre-apply-title">Do you want to test your skills before applying to <span id="pre-apply-company">this company</span>?</h1>
    </div>
    <button type="button" id="pre-apply-close" class="dlg-close" aria-label="Close skill test dialog">✕</button>
  </div>

  <div class="dlg-body">
    <section id="pre-apply-gate-step" aria-labelledby="gate-step-label" style="display:grid;gap:14px">
      <p id="gate-step-label" style="font-size:.9rem;color:var(--muted)">Take a quick 20-random MCQ skill check (70%+ qualifies you &amp; awards +25 XP), or skip straight to the official application link anytime.</p>

      <fieldset class="tpl-group" style="margin-block:0">
        <legend>1. Detected Required Skills (Pick One to Test)</legend>
        <div id="pre-apply-tech-radios" class="tpl-grid"></div>
      </fieldset>

      <fieldset class="tpl-group" style="margin-block:0">
        <legend>2. Choose Difficulty Level</legend>
        <div class="tpl-grid">
          <label class="tpl-opt" for="lvl-beg">
            <input type="radio" id="lvl-beg" name="pa_level" value="beginner" checked>
            <span><strong>🟢 Beginner</strong><br><small style="color:var(--muted)">Core syntax &amp; fresher basics</small></span>
          </label>
          <label class="tpl-opt" for="lvl-int">
            <input type="radio" id="lvl-int" name="pa_level" value="intermediate">
            <span><strong>🟡 Intermediate</strong><br><small style="color:var(--muted)">Applied coding &amp; edge cases</small></span>
          </label>
          <label class="tpl-opt" for="lvl-adv">
            <input type="radio" id="lvl-adv" name="pa_level" value="advanced">
            <span><strong>🔴 Advanced</strong><br><small style="color:var(--muted)">Architecture &amp; interview traps</small></span>
          </label>
        </div>
      </fieldset>

      <div id="pre-apply-msg" class="alert warn" hidden role="status" aria-live="polite"></div>

      <div style="display:flex;gap:10px;flex-wrap:wrap;align-items:center">
        <button type="button" id="btn-start-tech-quiz" class="btn-primary" style="inline-size:auto;flex:1 1 240px" autofocus>🎯 Start 20-Random MCQ Test (Free)</button>
        <a id="btn-skip-apply" class="btn-secondary" style="flex:1 1 200px" href="#" target="_blank" rel="noopener">🔗 Skip Test &amp; Apply Now ↗</a>
      </div>
    </section>

    <section id="pre-apply-quiz-step" hidden aria-labelledby="quiz-step-heading" style="display:grid;gap:14px">
      <div style="display:flex;justify-content:space-between;align-items:center;flex-wrap:wrap;gap:8px;padding-bottom:10px;border-bottom:1px solid var(--hairline)">
        <div>
          <h2 id="quiz-step-heading" tabindex="-1" style="font-size:1.05rem;font-weight:800;color:var(--brand)">Skill Assessment</h2>
          <p id="quiz-progress-txt" style="font-size:.82rem;color:var(--muted)">0 of 20 answered</p>
        </div>
        <button type="button" id="btn-quiz-back" class="btn-secondary" style="font-size:.82rem">← Change Skill</button>
      </div>
      <progress id="quiz-progress" class="ats-bar" max="20" value="0"></progress>
      <form id="tech-quiz-form" style="display:grid;gap:12px">
        <div id="tech-quiz-questions" style="display:grid;gap:12px"></div>
        <div id="tech-quiz-err" class="alert err" hidden role="status" aria-live="polite"></div>
        <div style="display:flex;gap:10px;flex-wrap:wrap;align-items:center">
          <button type="submit" id="btn-submit-tech-quiz" class="btn-primary" style="inline-size:auto;flex:1 1 220px">✅ Submit Answers &amp; Grade Test</button>
        </div>
      </form>
    </section>

    <section id="pre-apply-result-step" hidden aria-labelledby="result-step-heading" style="display:grid;gap:14px">
      <h2 id="result-step-heading" tabindex="-1" style="font-size:1.05rem;font-weight:800;color:var(--brand)">Your Skill Test Result</h2>
      <div id="tech-quiz-summary" class="alert ok" role="status" aria-live="polite"></div>
      <div style="display:flex;gap:10px;flex-wrap:wrap;align-items:center">
        <a id="btn-study-tech" class="btn-secondary" href="/learn">📚 Study This Tech →</a>
        <a id="btn-proceed-apply" class="btn-primary" style="inline-size:auto;flex:1 1 220px;text-decoration:none" href="#" target="_blank" rel="noopener">🔗 Proceed to Official Apply Link ↗</a>
        <button type="button" id="btn-retake-gate" class="btn-secondary">🔄 Test Another Skill</button>
      </div>
      <div id="tech-quiz-review" style="display:grid;gap:10px"></div>
    </section>
  </div>
</dialog>

<script>
(function(){
  const JOBS = ${jobsJson};
  const TECH_META = ${techMetaJson};
  const TECH_PROGRESS = ${techProgJson};
  const LS_KEY = "itjobs_last_resume";
  const board = document.getElementById("jobs-board");
  const searchEl = document.getElementById("job-search");
  const pasteBox = document.getElementById("jobs-resume-box");
  const drawer = document.getElementById("jobs-paste-drawer");
  const statusTxt = document.getElementById("fit-status-txt");
  const countPill = document.getElementById("jobs-count-pill");

  const dialog = document.getElementById("pre-apply-dialog");
  const companyEl = document.getElementById("pre-apply-company");
  const gateStep = document.getElementById("pre-apply-gate-step");
  const quizStep = document.getElementById("pre-apply-quiz-step");
  const resultStep = document.getElementById("pre-apply-result-step");
  const techRadiosEl = document.getElementById("pre-apply-tech-radios");
  const msgEl = document.getElementById("pre-apply-msg");
  const skipApplyEl = document.getElementById("btn-skip-apply");
  const proceedApplyEl = document.getElementById("btn-proceed-apply");
  const studyTechEl = document.getElementById("btn-study-tech");
  const startQuizBtn = document.getElementById("btn-start-tech-quiz");
  const quizForm = document.getElementById("tech-quiz-form");
  const quizQuestionsEl = document.getElementById("tech-quiz-questions");
  const quizErrEl = document.getElementById("tech-quiz-err");
  const quizProgEl = document.getElementById("quiz-progress");
  const quizProgTxt = document.getElementById("quiz-progress-txt");
  const quizStepHeading = document.getElementById("quiz-step-heading");
  const resultStepHeading = document.getElementById("result-step-heading");
  const quizSummaryEl = document.getElementById("tech-quiz-summary");
  const quizReviewEl = document.getElementById("tech-quiz-review");

  let activeJob = null;
  let activeTech = "python";
  let activeLevel = "beginner";
  let activeQuestions = [];

  function esc(s) {
    return String(s || "").replace(/[&<>"]/g, (c) => ({ "&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;" }[c]));
  }
  function getTechSummary(slug) {
    const rows = TECH_PROGRESS.filter((r) => r.tech_slug === slug);
    let bestPct = 0;
    let attempts = 0;
    let qualified = false;
    for (const r of rows) {
      bestPct = Math.max(bestPct, Number(r.best_pct || 0));
      attempts += Number(r.attempts || 0);
      if (Number(r.qualified) === 1 || Number(r.best_pct || 0) >= 70) qualified = true;
    }
    return { bestPct, attempts, qualified };
  }

  const STOP = new Set(["and","the","for","with","fresher","trainee","intern","internship","job","jobs","years","year","role","open","positions","company","location","india","hybrid","remote","work"]);
  function tokensFrom(text) {
    const m = String(text || "").toLowerCase().match(/[a-z][a-z0-9+#.-]{1,22}/g) || [];
    return [...new Set(m.map((x) => x.replace(/^[.-]+|[.-]+$/g, "")).filter((x) => x.length >= 2 && !STOP.has(x)))];
  }
  function computeFit(resumeText, job) {
    if (!resumeText || resumeText.trim().length < 50) return null;
    const low = resumeText.toLowerCase();
    const jobText = [job.company, ...(job.positions || []), job.highlights || "", job.type || ""].join(" ");
    let jToks = tokensFrom(jobText).slice(0, 14);
    if (!jToks.length) jToks = ["python","sql","git","html","css","javascript"];
    const matched = [];
    const missing = [];
    for (const t of jToks) {
      if (low.includes(t)) matched.push(t);
      else missing.push(t);
    }
    const base = Math.round((matched.length / Math.max(1, jToks.length)) * 100);
    const score = Math.max(25, Math.min(98, base + (matched.length > 0 ? 15 : 0)));
    return { score, matched: matched.slice(0, 6), missing: missing.slice(0, 6) };
  }

  function render() {
    const q = (searchEl?.value || "").trim().toLowerCase();
    const resText = (pasteBox?.value || "").trim();
    if (resText.length >= 50) {
      statusTxt.innerHTML = "✅ Resume active (" + resText.length + " chars in browser) — showing live Fit % on every job card!";
    } else {
      statusTxt.textContent = "Paste your resume (stored strictly in your browser) to unlock live Fit % scores on every job card below.";
    }
    const filtered = JOBS.filter((j) => {
      if (!q) return true;
      const hay = [j.company, j.location, j.type, j.highlights, ...(j.positions || []), ...(j.techSlugs || [])].join(" ").toLowerCase();
      return hay.includes(q);
    });
    if (countPill) countPill.textContent = "📌 " + filtered.length + " Matching Openings";
    if (!filtered.length) {
      board.innerHTML = '<div class="panel" style="grid-column:1/-1;text-align:center;padding:28px"><h3 style="font-size:17px;margin-bottom:6px">No matching fresher openings found</h3><p style="font-size:13.5px;color:var(--muted)">Try clearing your search filter or switching to All Gujarat / Pune / Bangalore above.</p></div>';
      return;
    }
    board.innerHTML = filtered.map((j) => {
      const jobIdx = JOBS.indexOf(j);
      const fit = computeFit(resText, j);
      const fitBadge = fit
        ? '<span class="fit-pill ' + (fit.score >= 70 ? "high" : fit.score >= 48 ? "mid" : "low") + '">📊 ' + fit.score + '% Fit</span>'
        : '<span class="hub-pill" style="font-size:11.5px">Load resume for Fit %</span>';
      const posHtml = (j.positions || []).slice(0, 4).map((p) => '<span class="chip-mini" style="color:var(--text);font-weight:700">' + esc(p) + '</span>').join("");
      const slugs = Array.isArray(j.techSlugs) && j.techSlugs.length ? j.techSlugs : ["python", "sql", "html-css"];
      const skillPillsHtml = slugs.map((slug) => {
        const meta = TECH_META[slug] || { icon: "💡", label: slug };
        const st = getTechSummary(slug);
        const cls = st.qualified ? "skill-pill qualified" : (st.attempts > 0 ? "skill-pill attempted" : "skill-pill");
        const suffix = st.qualified ? " (✅ " + st.bestPct + "%)" : (st.attempts > 0 ? " (" + st.bestPct + "%)" : "");
        return '<span class="' + cls + '">' + esc(meta.icon) + " " + esc(meta.label) + esc(suffix) + '</span>';
      }).join("");

      const jdPayload = "Company: " + (j.company || "") + "\\nLocation: " + (j.location || "") + "\\nType: " + (j.type || "") + "\\nRoles: " + ((j.positions || []).join(", ") || "IT Fresher") + (j.highlights ? "\\nDetails: " + j.highlights : "");
      const tailorHref = "/?jd=" + encodeURIComponent(jdPayload) + "&company=" + encodeURIComponent(j.company || "");
      const fitDetail = fit
        ? '<div class="fit-detail-box"><div>✅ <strong>Matched:</strong> ' + esc(fit.matched.join(", ") || "General profile") + '</div>' +
          (fit.missing.length ? '<div>🎯 <strong>Add keywords to boost:</strong> ' + esc(fit.missing.join(", ")) + '</div>' : '') + '</div>'
        : (j.highlights ? '<div class="fit-detail-box">' + esc(j.highlights.slice(0, 170)) + '</div>' : "");

      return '<article class="job-card" data-idx="' + jobIdx + '">' +
        '<div>' +
          '<div style="display:flex;justify-content:space-between;align-items:center;gap:8px;flex-wrap:wrap;margin-bottom:8px">' +
            '<span class="hub-pill">📍 ' + esc(j.location) + '</span>' + fitBadge +
          '</div>' +
          '<h3 style="font-size:16.5px;font-weight:800;line-height:1.3;margin-bottom:4px">' + esc(j.company) + '</h3>' +
          '<p style="font-size:12.5px;color:var(--muted);margin-bottom:8px">💼 ' + esc(j.type) + ' · ⏳ ' + esc(j.duration) + '</p>' +
          (posHtml ? '<div style="margin-bottom:8px">' + posHtml + '</div>' : "") +
          '<div class="skill-pill-row" aria-label="Detected required skills">' + skillPillsHtml + '</div>' +
          fitDetail +
        '</div>' +
        '<div style="display:flex;gap:8px;flex-wrap:wrap;padding-top:12px;border-top:1px solid var(--hairline)">' +
          '<a class="btn-primary" style="inline-size:auto;flex:1 1 140px;font-size:.84rem;text-align:center;text-decoration:none" href="' + tailorHref + '">✨ Tailor Resume</a>' +
          '<button type="button" class="btn-secondary btn-test-skills" data-job="' + jobIdx + '" style="flex:1 1 115px;font-size:.84rem">🎯 Test Skills</button>' +
          (j.applyUrl ? '<a class="btn-secondary btn-pre-apply" data-job="' + jobIdx + '" style="flex:1 1 110px;font-size:.84rem" href="' + esc(j.applyUrl) + '" target="_blank" rel="noopener">🔗 Apply ↗</a>' : "") +
        '</div>' +
      '</article>';
    }).join("");
  }

  function showGateStep() {
    gateStep.hidden = false;
    gateStep.style.display = "grid";
    quizStep.hidden = true;
    quizStep.style.display = "none";
    resultStep.hidden = true;
    resultStep.style.display = "none";
    msgEl.hidden = true;
  }

  function openPreApplyDialog(job) {
    if (!dialog || !job) return;
    activeJob = job;
    companyEl.textContent = job.company || "this company";
    const hasUrl = Boolean(job.applyUrl);
    skipApplyEl.hidden = !hasUrl;
    proceedApplyEl.hidden = !hasUrl;
    if (hasUrl) {
      skipApplyEl.href = job.applyUrl;
      proceedApplyEl.href = job.applyUrl;
    }
    const slugs = Array.isArray(job.techSlugs) && job.techSlugs.length ? job.techSlugs : ["python", "sql", "html-css"];
    techRadiosEl.innerHTML = slugs.map((slug, idx) => {
      const meta = TECH_META[slug] || { icon: "💡", label: slug };
      const st = getTechSummary(slug);
      const badge = st.qualified
        ? "✅ Qualified (" + st.bestPct + "%)"
        : (st.attempts > 0 ? "Best: " + st.bestPct + "%" : "Not tested yet");
      return '<label class="tpl-opt" for="pa-tech-' + esc(slug) + '">' +
        '<input type="radio" id="pa-tech-' + esc(slug) + '" name="pa_tech" value="' + esc(slug) + '"' + (idx === 0 ? " checked" : "") + '>' +
        '<span><strong>' + esc(meta.icon) + " " + esc(meta.label) + '</strong><br><small style="color:var(--muted)">' + esc(badge) + '</small></span>' +
      '</label>';
    }).join("");
    showGateStep();
    if (!dialog.open) dialog.showModal();
  }

  if (dialog) {
    dialog.addEventListener("close", () => { dialog.returnValue = ""; });
    if (!("closedBy" in HTMLDialogElement.prototype)) {
      let pressedOutside = false;
      const outside = (e) => {
        const r = dialog.getBoundingClientRect();
        return e.clientX < r.left || e.clientX > r.right || e.clientY < r.top || e.clientY > r.bottom;
      };
      dialog.addEventListener("pointerdown", (e) => { pressedOutside = outside(e); });
      dialog.addEventListener("pointerup", (e) => { if (pressedOutside && outside(e)) dialog.close(); });
    }
  }
  document.getElementById("pre-apply-close")?.addEventListener("click", () => dialog?.close());
  document.getElementById("btn-quiz-back")?.addEventListener("click", () => showGateStep());
  document.getElementById("btn-retake-gate")?.addEventListener("click", () => showGateStep());

  board?.addEventListener("click", (e) => {
    const trigger = e.target.closest(".btn-pre-apply, .btn-test-skills");
    if (!trigger) return;
    const idx = Number(trigger.dataset.job);
    if (!Number.isInteger(idx) || !JOBS[idx]) return;
    if (trigger.classList.contains("btn-pre-apply")) e.preventDefault();
    openPreApplyDialog(JOBS[idx]);
  });

  startQuizBtn?.addEventListener("click", async () => {
    const techInput = dialog.querySelector('input[name="pa_tech"]:checked');
    const lvlInput = dialog.querySelector('input[name="pa_level"]:checked');
    activeTech = techInput ? techInput.value : "python";
    activeLevel = lvlInput ? lvlInput.value : "beginner";
    startQuizBtn.disabled = true;
    msgEl.hidden = true;
    try {
      const res = await fetch("/api/tech-quiz/start", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ tech_slug: activeTech, level: activeLevel })
      });
      const data = await res.json();
      if (!res.ok || data.empty || !data.ok || !Array.isArray(data.questions) || !data.questions.length) {
        const meta = TECH_META[activeTech] || { icon: "💡", label: activeTech };
        msgEl.className = "alert warn";
        msgEl.innerHTML = "⚠️ " + esc(data.error || ("No MCQs available yet for " + meta.label + " (" + activeLevel + ").")) +
          ' <a href="/learn?tech=' + encodeURIComponent(activeTech) + '" style="color:var(--brand);font-weight:800;margin-inline-start:6px">📚 Study This Tech →</a>';
        msgEl.hidden = false;
        return;
      }
      activeQuestions = data.questions;
      const meta = TECH_META[activeTech] || { icon: "💡", label: activeTech };
      quizStepHeading.textContent = meta.icon + " " + meta.label + " · " + activeLevel.charAt(0).toUpperCase() + activeLevel.slice(1) + " (" + activeQuestions.length + " Random MCQs)";
      quizProgEl.max = activeQuestions.length;
      quizProgEl.value = 0;
      quizProgTxt.textContent = "0 of " + activeQuestions.length + " answered";
      quizErrEl.hidden = true;

      quizQuestionsEl.innerHTML = activeQuestions.map((q, qi) => {
        const opts = Array.isArray(q.options) ? q.options : [];
        return '<fieldset class="quiz-q-card">' +
          '<legend>Q' + (qi + 1) + ". " + esc(q.question) + '</legend>' +
          '<div style="display:grid;gap:6px">' +
            opts.map((opt, oi) =>
              '<label class="quiz-opt-lbl" for="tq_' + q.id + "_" + oi + '">' +
                '<input type="radio" id="tq_' + q.id + "_" + oi + '" name="tq_' + q.id + '" value="' + oi + '" required>' +
                '<span>' + esc(opt) + '</span>' +
              '</label>'
            ).join("") +
          '</div>' +
        '</fieldset>';
      }).join("");

      gateStep.hidden = true;
      gateStep.style.display = "none";
      resultStep.hidden = true;
      resultStep.style.display = "none";
      quizStep.hidden = false;
      quizStep.style.display = "grid";
      quizStepHeading.focus();
    } catch {
      msgEl.className = "alert err";
      msgEl.textContent = "Could not load skill quiz right now. Please try again or skip to the apply link.";
      msgEl.hidden = false;
    } finally {
      startQuizBtn.disabled = false;
    }
  });

  quizForm?.addEventListener("change", () => {
    let answered = 0;
    for (const q of activeQuestions) {
      if (quizForm.querySelector('input[name="tq_' + q.id + '"]:checked')) answered++;
    }
    quizProgEl.value = answered;
    quizProgTxt.textContent = answered + " of " + activeQuestions.length + " answered";
  });

  quizForm?.addEventListener("submit", async (e) => {
    e.preventDefault();
    quizErrEl.hidden = true;
    const answers = [];
    for (const q of activeQuestions) {
      const sel = quizForm.querySelector('input[name="tq_' + q.id + '"]:checked');
      if (!sel) {
        quizErrEl.textContent = "Please answer all questions before submitting.";
        quizErrEl.hidden = false;
        return;
      }
      answers.push({ id: q.id, chosen: Number(sel.value) });
    }
    const submitBtn = document.getElementById("btn-submit-tech-quiz");
    if (submitBtn) submitBtn.disabled = true;
    try {
      const res = await fetch("/api/tech-quiz/submit", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ tech_slug: activeTech, level: activeLevel, answers })
      });
      const data = await res.json();
      if (!res.ok || !data.ok) {
        quizErrEl.textContent = data.error || "Could not grade quiz. Please try again.";
        quizErrEl.hidden = false;
        return;
      }
      const passed = Boolean(data.passed);
      quizSummaryEl.className = "alert " + (passed ? "ok" : "warn");
      quizSummaryEl.innerHTML =
        (passed ? "✅ <strong>Qualified!</strong> " : "⚡ <strong>Keep Practicing!</strong> ") +
        "Score: <strong>" + data.score + "/" + data.total + " (" + data.pct + "%)</strong>" +
        (data.xpAdded ? " · <strong>+" + data.xpAdded + " XP Awarded!</strong>" : "") +
        (passed ? " You're ready for this skill requirement." : " Score 70%+ to earn the Qualified badge & +25 XP.");

      studyTechEl.href = "/learn?tech=" + encodeURIComponent(activeTech);
      if (data.totalXp !== undefined) {
        const tx = document.getElementById("top-xp-val"); if (tx) tx.textContent = String(data.totalXp);
        const sx = document.getElementById("side-xp-val"); if (sx) sx.textContent = String(data.totalXp);
      }

      const existingIdx = TECH_PROGRESS.findIndex((r) => r.tech_slug === activeTech && r.level === activeLevel);
      if (existingIdx >= 0) {
        TECH_PROGRESS[existingIdx].best_pct = Math.max(Number(TECH_PROGRESS[existingIdx].best_pct || 0), Number(data.pct || 0));
        TECH_PROGRESS[existingIdx].attempts = Number(TECH_PROGRESS[existingIdx].attempts || 0) + 1;
        if (passed) TECH_PROGRESS[existingIdx].qualified = 1;
      } else {
        TECH_PROGRESS.push({
          tech_slug: activeTech,
          level: activeLevel,
          best_pct: Number(data.pct || 0),
          attempts: 1,
          qualified: passed ? 1 : 0,
          xp_earned: Number(data.xpAdded || 0),
        });
      }
      render();

      const qById = new Map(activeQuestions.map((q) => [Number(q.id), q]));
      quizReviewEl.innerHTML = (Array.isArray(data.review) ? data.review : []).map((rev, idx) => {
        const orig = qById.get(Number(rev.id)) || {};
        const opts = Array.isArray(orig.options) ? orig.options : [];
        const isOk = Number(rev.chosen) === Number(rev.correctIdx);
        const chosenTxt = opts[rev.chosen] !== undefined ? opts[rev.chosen] : ("Option " + rev.chosen);
        const correctTxt = opts[rev.correctIdx] !== undefined ? opts[rev.correctIdx] : ("Option " + rev.correctIdx);
        return '<div class="quiz-review-item ' + (isOk ? "ok" : "bad") + '">' +
          '<strong>' + (isOk ? "✅" : "❌") + " Q" + (idx + 1) + ". " + esc(orig.question || rev.question || "") + '</strong>' +
          '<div>Your answer: <strong>' + esc(chosenTxt) + '</strong>' + (isOk ? "" : ' · Correct: <strong>' + esc(correctTxt) + '</strong>') + '</div>' +
          (rev.explanation ? '<div style="color:var(--muted)">💡 ' + esc(rev.explanation) + '</div>' : "") +
        '</div>';
      }).join("");

      quizStep.hidden = true;
      quizStep.style.display = "none";
      resultStep.hidden = false;
      resultStep.style.display = "grid";
      resultStepHeading.focus();
    } catch {
      quizErrEl.textContent = "Network error submitting test. Please retry.";
      quizErrEl.hidden = false;
    } finally {
      if (submitBtn) submitBtn.disabled = false;
    }
  });

  try {
    const cached = localStorage.getItem(LS_KEY);
    if (cached && pasteBox) pasteBox.value = cached;
  } catch {}

  document.getElementById("btn-toggle-paste")?.addEventListener("click", (e) => {
    const open = drawer.hidden;
    drawer.hidden = !open;
    e.currentTarget.setAttribute("aria-expanded", String(open));
  });
  document.getElementById("btn-jobs-sample")?.addEventListener("click", () => {
    const sample = ${JSON.stringify(student.full_name || "Fresher Student")} + "\\nSkills: Python, FastAPI, SQL, PostgreSQL, JavaScript, React, Git, GitHub, REST API, Linux, QA Testing\\nProjects: Built web API backend with SQL database and React UI. B.E. IT 2025.";
    pasteBox.value = sample;
    try { localStorage.setItem(LS_KEY, sample); } catch {}
    render();
  });
  document.getElementById("btn-apply-fit")?.addEventListener("click", () => {
    try { localStorage.setItem(LS_KEY, pasteBox.value); } catch {}
    render();
  });
  searchEl?.addEventListener("input", render);
  document.querySelectorAll(".quick-q").forEach((b) => {
    b.addEventListener("click", () => {
      searchEl.value = searchEl.value.toLowerCase() === b.dataset.q.toLowerCase() ? "" : b.dataset.q;
      render();
    });
  });
  render();
})();
</script>
${ACCOUNT_MENU_SCRIPT}
</body></html>`;
}

function renderInterviewPrepHtml(student, lessons = [], stats = {}) {
  const builtInScripts = [
    {
      cat: "HR & Project Scripts",
      q: "Tell me about yourself (60-Second Fresher Engineering Pitch)",
      a: "Structure in 3 crisp blocks: (1) Current degree/background + core stack ('I am a 2025 CSE graduate specializing in Python, SQL, and REST APIs'), (2) Top measurable project ('Built a FastAPI + PostgreSQL job analyzer reducing query latency by 35%'), (3) Why this company ('Looking to contribute immediately to reliable backend/full-stack delivery').",
      tip: "Avoid reciting family history or 10th/12th marks verbally unless asked."
    },
    {
      cat: "HR & Project Scripts",
      q: "Explain your Final Year / Capstone Project using STAR",
      a: "Situation: Manual workflow had bottlenecks. Task: Design scalable backend & DB schema. Action: Built modular API endpoints, indexed SQL tables, and wrote Pytest checks. Result: Handled 500+ test records cleanly with 0 unhandled exceptions.",
      tip: "Keep 1 clear diagram / bottleneck fix ready for follow-up questions."
    },
    {
      cat: "SQL & Backend",
      q: "What is the difference between INNER JOIN, LEFT JOIN, and Indexing?",
      a: "INNER JOIN returns only matching rows across both tables; LEFT JOIN keeps every left-table row even without a right-side match (NULLs). A B-Tree Index avoids full table scans during WHERE/JOIN filtering, speeding up reads dramatically at a slight write overhead.",
      tip: "Mention composite index leftmost-prefix rule to stand out as a fresher."
    },
    {
      cat: "SQL & Backend",
      q: "Why use Parameterized SQL Queries instead of String Concatenation?",
      a: "Parameterized bindings separate SQL syntax from user input so malicious strings like ' OR 1=1-- cannot alter query logic, preventing SQL Injection completely while letting the DB reuse query plans.",
      tip: "Never format SQL variables using f-strings or + concatenation."
    }
  ];

  const cards = [...builtInScripts];
  for (const l of lessons) {
    let parsed = {};
    try { parsed = JSON.parse(l.content_json || "{}"); } catch {}
    const pagesArr = Array.isArray(parsed?.pages) ? parsed.pages : [];
    for (const pg of pagesArr) {
      if (Array.isArray(pg.exam_points)) {
        for (const ep of pg.exam_points.slice(0, 2)) {
          if (ep?.concept && ep?.interview_answer) {
            cards.push({
              cat: `Phase ${Number(l.phase_num || 1)} · Python Track`,
              q: String(ep.concept).slice(0, 220),
              a: String(ep.interview_answer).slice(0, 420),
              tip: ep.mcq_trap ? `Trap: ${ep.mcq_trap}` : `Topic: ${l.title || "Python Study Lesson"}`
            });
          }
        }
      }
    }
    const items = Array.isArray(parsed?.goldmine) ? parsed.goldmine : (Array.isArray(parsed?.interview_qa) ? parsed.interview_qa : []);
    for (const item of items.slice(0, 2)) {
      const q = item.q || item.question || "";
      const a = item.a || item.answer || "";
      if (q && a) {
        cards.push({
          cat: `Phase ${Number(l.phase_num || 1)} · Python Track`,
          q: String(q).slice(0, 220),
          a: String(a).slice(0, 420),
          tip: `From topic: ${l.title || "Python Study Lesson"}`
        });
      }
    }
    if (cards.length >= 36) break;
  }

  const curWeek = getISTWeekKey(getISTDate().date);
  const wcHtml = WEEKLY_CHALLENGE_MCQS.map((q, qi) => `
    <fieldset style="border:1px solid var(--border);border-radius:12px;padding:12px 14px;background:var(--surface)">
      <legend style="font-size:13px;font-weight:800;padding-inline:6px;color:var(--brand)">Q${qi + 1}. ${escHtml(q.q)}</legend>
      <div style="display:grid;gap:6px;margin-top:4px">
        ${q.options.map((opt, oi) => `<label style="display:flex;align-items:center;gap:8px;font-size:13.5px;font-weight:500;cursor:pointer;margin:0"><input type="radio" name="wc_${qi}" value="${oi}" required><span>${escHtml(opt)}</span></label>`).join("")}
      </div>
    </fieldset>`).join("");

  const cats = ["All", ...new Set(cards.map((c) => c.cat))];
  const cardsHtml = cards.map((c, idx) => `
    <article class="prep-card" data-cat="${escHtml(c.cat)}" data-idx="${idx}">
      <div style="display:flex;justify-content:space-between;align-items:center;gap:8px;flex-wrap:wrap">
        <span class="hub-pill" style="font-size:.74rem">${escHtml(c.cat)}</span>
        <button type="button" class="btn-secondary btn-master" data-id="${idx}" aria-pressed="false" style="font-size:.78rem">⬜ Mark Mastered</button>
      </div>
      <h2 style="font-size:1rem;font-weight:800;line-height:1.35">${escHtml(c.q)}</h2>
      <div class="prep-card-foot">
        <div class="prep-ans" id="prep-ans-${idx}" hidden>
          <p>${escHtml(c.a)}</p>
          ${c.tip ? `<small style="color:var(--brand);font-weight:700">💡 Interviewer Tip: ${escHtml(c.tip)}</small>` : ""}
        </div>
        <button type="button" class="btn-primary btn-reveal" data-target="prep-ans-${idx}" aria-expanded="false" style="font-size:.84rem">👁️ Reveal Model Answer</button>
      </div>
    </article>`).join("");

  return `<!DOCTYPE html>
<html lang="en"><head>
<meta charset="UTF-8">
<meta name="viewport" content="width=device-width,initial-scale=1">
<meta name="color-scheme" content="light">
<title>Interview Prep Hub &amp; Flashcards – IT Jobs India</title>
<style>${STUDENT_PORTAL_CSS}</style>
</head><body class="has-ws-rail">
${renderStudentTopbar(student, { activePage: "prep", brandSub: "Interview Prep Hub", hasRail: true, stats })}
${renderWorkspaceShell(student, {
  activeNav: "prep",
  stats,
  bodyHtml: `
  <section class="panel" style="border:1.5px solid var(--brand);background:var(--brand-soft)" aria-labelledby="wc-heading">
    <div class="ws-sec-hdr" style="margin-bottom:8px">
      <div>
        <span class="pill-badge" style="background:var(--brand);color:#fff;margin-block-end:6px">⚡ Weekly Placement Challenge · ${escHtml(curWeek)} · +30 XP</span>
        <h2 id="wc-heading" style="font-size:1.15rem;font-weight:800">5-Question Core Tech Check (Instant Grading + Leaderboard XP)</h2>
        <p style="font-size:13px;color:var(--muted)">Score 4/5 or higher on SQL, Python OOP, REST &amp; Git fundamentals to earn +30 XP toward your Weekly Rank.</p>
      </div>
      <button type="button" id="btn-toggle-wc" class="btn-primary" style="inline-size:auto;padding:10px 18px" aria-expanded="false">🚀 Start Weekly Test</button>
    </div>
    <form id="wc-form" hidden style="display:grid;gap:10px;margin-top:12px">
      ${wcHtml}
      <div id="wc-result" class="alert" hidden role="status"></div>
      <button type="submit" class="btn-primary" style="inline-size:auto;justify-self:start;padding:11px 22px">✅ Submit Weekly Challenge (+30 XP)</button>
    </form>
  </section>

  <section class="panel" aria-labelledby="prep-heading">
    <div class="ws-sec-hdr" style="margin-bottom:10px">
      <div class="ws-sec-title">
        <span class="icon-badge solid lg" aria-hidden="true">🎤</span>
        <div>
          <span class="pill-badge" style="background:var(--brand-soft);color:var(--brand);margin-block-end:6px">Free Active Recall · HR + Technical Q&amp;A</span>
          <h1 id="prep-heading" style="font-size:clamp(1.25rem,1rem + 1vw,1.65rem);font-weight:800;margin-block-end:4px">Fresher Interview Prep Flashcards</h1>
          <p style="font-size:.88rem;color:var(--muted)">Practice answers aloud before revealing the ideal structure. Track mastered questions locally.</p>
        </div>
      </div>
      <span class="wallet-pill" id="prep-mastery-pill">🎯 0 / ${cards.length} Mastered</span>
    </div>
    <div class="filter-strip" style="margin-block:10px 0" role="group" aria-label="Filter interview categories">
      ${cats.map((ct, i) => `<button type="button" class="filter-btn prep-filter" data-cat="${escHtml(ct)}" aria-pressed="${i === 0 ? "true" : "false"}">${escHtml(ct)}</button>`).join("")}
    </div>
  </section>

  <section class="prep-grid" id="prep-grid" aria-label="Interview flashcards">
    ${cardsHtml}
  </section>
  `,
})}
<script>
(function(){
  const MASTER_KEY = "itjobs_prep_mastered";
  let done = new Set();
  try { done = new Set(JSON.parse(localStorage.getItem(MASTER_KEY) || "[]")); } catch {}
  const pill = document.getElementById("prep-mastery-pill");
  const total = document.querySelectorAll(".prep-card").length;

  function syncMasterUi() {
    document.querySelectorAll(".btn-master").forEach((b) => {
      const ok = done.has(b.dataset.id);
      b.setAttribute("aria-pressed", String(ok));
      b.textContent = ok ? "✅ Mastered" : "⬜ Mark Mastered";
      if (ok) { b.style.background = "var(--ok-bg)"; b.style.color = "var(--ok-fg)"; b.style.borderColor = "var(--emerald)"; }
      else { b.style.background = ""; b.style.color = ""; b.style.borderColor = ""; }
    });
    if (pill) pill.textContent = "🎯 " + done.size + " / " + total + " Mastered";
  }
  syncMasterUi();

  document.querySelectorAll(".btn-reveal").forEach((b) => {
    b.addEventListener("click", () => {
      const box = document.getElementById(b.dataset.target);
      if (!box) return;
      const open = box.hidden;
      box.hidden = !open;
      b.setAttribute("aria-expanded", String(open));
      b.textContent = open ? "🙈 Hide Answer" : "👁️ Reveal Model Answer";
    });
  });

  document.querySelectorAll(".btn-master").forEach((b) => {
    b.addEventListener("click", () => {
      const id = b.dataset.id;
      if (done.has(id)) done.delete(id); else done.add(id);
      try { localStorage.setItem(MASTER_KEY, JSON.stringify([...done])); } catch {}
      syncMasterUi();
    });
  });

  document.querySelectorAll(".prep-filter").forEach((btn) => {
    btn.addEventListener("click", () => {
      const cat = btn.dataset.cat;
      document.querySelectorAll(".prep-filter").forEach((x) => x.setAttribute("aria-pressed", String(x === btn)));
      document.querySelectorAll(".prep-card").forEach((c) => {
        c.hidden = !(cat === "All" || c.dataset.cat === cat);
      });
    });
  });

  const wcBtn = document.getElementById("btn-toggle-wc");
  const wcForm = document.getElementById("wc-form");
  const wcRes = document.getElementById("wc-result");
  wcBtn?.addEventListener("click", () => {
    const open = wcForm.hidden;
    wcForm.hidden = !open;
    wcBtn.setAttribute("aria-expanded", String(open));
    wcBtn.textContent = open ? "Collapse Weekly Test" : "🚀 Start Weekly Test";
  });
  wcForm?.addEventListener("submit", async (e) => {
    e.preventDefault();
    const answers = [];
    for (let i = 0; i < 5; i++) {
      const sel = wcForm.querySelector('input[name="wc_' + i + '"]:checked');
      if (!sel) return;
      answers.push(Number(sel.value));
    }
    try {
      const res = await fetch("/api/quiz/submit", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ quiz_mode: "weekly_challenge", topic_slug: "weekly", answers }),
      });
      const data = await res.json();
      wcRes.hidden = false;
      wcRes.className = "alert " + (data.passed ? "ok" : "warn");
      wcRes.innerHTML = (data.passed ? "🏆 " : "📝 ") + "Score: <strong>" + data.score + "/" + data.total + " (" + data.pct + "%)</strong>" + (data.xpAdded ? " · <strong>+" + data.xpAdded + " XP Awarded!</strong>" : "") + (data.passed ? ' · <a href="/leaderboard" style="color:var(--brand);font-weight:800">View Your Rank →</a>' : " · Review the flashcards below &amp; retry!");
      if (data.totalXp !== undefined) {
        const tx = document.getElementById("top-xp-val"); if (tx) tx.textContent = String(data.totalXp);
        const sx = document.getElementById("side-xp-val"); if (sx) sx.textContent = String(data.totalXp);
      }
    } catch {}
  });
})();
</script>
${ACCOUNT_MENU_SCRIPT}
</body></html>`;
}

function renderLeaderboardHtml(student, leaderboardRows = [], stats = {}, { mode = "weekly", cityFilter = "all", savedBanner = "" } = {}) {
  const tier = stats?.tier || getPlacementTier(stats?.totalXp || 0);
  const totalXp = Number(stats?.totalXp || 0);
  const weeklyXp = Number(stats?.weeklyXp || 0);
  const streak = Number(stats?.streak || 0);
  const myRank = stats?.rank ? `#${stats.rank}` : "Unranked";
  const optIn = Number(student.leaderboard_opt_in ?? 1) === 1;
  const cityOptions = [`<option value="all"${cityFilter === "all" ? " selected" : ""}>All Cities (India)</option>`]
    .concat(Object.entries(SCOPES).map(([k, v]) => `<option value="${escHtml(k)}"${cityFilter === k ? " selected" : ""}>${escHtml(v.label)}</option>`))
    .join("");

  const rowsHtml = leaderboardRows.length
    ? leaderboardRows.map((r, i) => {
        const rTier = getPlacementTier(r.total_xp);
        const medal = i === 0 ? "🥇" : i === 1 ? "🥈" : i === 2 ? "🥉" : `#${i + 1}`;
        const scoreVal = mode === "all" ? Number(r.total_xp || 0) : Number(r.weekly_xp || 0);
        const cityTxt = SCOPES[r.target_city]?.label || "India";
        const isMe = Boolean(r.is_me);
        return `<tr${isMe ? ' style="background:var(--brand-soft);font-weight:700"' : ""}>
          <td><strong>${medal}</strong></td>
          <td>${escHtml(r.display_name)}${isMe ? ' <span class="pill-badge" style="margin:0 0 0 6px;padding:2px 8px;font-size:10.5px">You</span>' : ""}</td>
          <td>${escHtml(cityTxt)}</td>
          <td>${escHtml(rTier.badge)} ${escHtml(rTier.label)}</td>
          <td>🔥 ${Number(r.current_streak || 0)}d</td>
          <td><strong style="color:var(--brand)">${scoreVal} XP</strong></td>
        </tr>`;
      }).join("")
    : `<tr><td colspan="6" style="text-align:center;color:var(--muted);padding:24px">No XP scores recorded yet for this filter. Read a lesson or pass a Weekly Challenge to claim #1!</td></tr>`;

  return `<!DOCTYPE html>
<html lang="en"><head>
<meta charset="UTF-8">
<meta name="viewport" content="width=device-width,initial-scale=1">
<meta name="color-scheme" content="light">
<title>Student Rankings &amp; XP Leaderboard – IT Jobs India</title>
<style>${STUDENT_PORTAL_CSS}</style>
</head><body class="has-ws-rail">
${renderStudentTopbar(student, { activePage: "leaderboard", brandSub: "Rankings & XP", hasRail: true, stats })}
${renderWorkspaceShell(student, {
  activeNav: "leaderboard",
  stats,
  bodyHtml: `
  ${savedBanner ? `<div class="alert ok" role="status">${escHtml(savedBanner)}</div>` : ""}

  <section class="panel" style="border:1.5px solid var(--brand)" aria-labelledby="lb-heading">
    <div class="ws-sec-hdr" style="margin-bottom:14px">
      <div class="ws-sec-title">
        <span class="icon-badge solid lg" aria-hidden="true">🏆</span>
        <div>
          <span class="pill-badge" style="background:var(--brand-soft);color:var(--brand);margin-block-end:6px">100% Merit-Based · Zero Pay-to-Win Boosters</span>
          <h1 id="lb-heading" style="font-size:clamp(1.25rem,1rem + 1vw,1.65rem);font-weight:800;margin-block-end:4px">Placement Readiness Rankings &amp; XP</h1>
          <p style="font-size:.88rem;color:var(--muted)">Earn XP by completing lessons (+10), roadmap topics (+15), passing quick checks (+25), and tailoring resumes for real jobs (+20).</p>
        </div>
      </div>
    </div>

    <div class="kpi-strip">
      <div class="kpi-tile"><small>Weekly Rank</small><strong>${myRank}</strong><span>Resets Monday 12 AM IST</span></div>
      <div class="kpi-tile"><small>Current Tier</small><strong>${escHtml(tier.badge)} ${escHtml(tier.label)}</strong><span>${tier.nextLabel ? `${tier.pct}% to ${tier.nextLabel}` : "Max Tier Reached!"}</span></div>
      <div class="kpi-tile"><small>Total XP · Week XP</small><strong>${totalXp} · ${weeklyXp}</strong><span>Lifetime &amp; active week</span></div>
      <div class="kpi-tile"><small>Active Streak</small><strong>🔥 ${streak} Days</strong><span>Daily bonus +10 XP</span></div>
    </div>
  </section>

  ${renderLearnToEarnBonusCard(student, stats)}

  <section class="panel" aria-labelledby="lb-table-heading">
    <div style="display:flex;align-items:center;justify-content:space-between;flex-wrap:wrap;gap:12px;margin-bottom:14px">
      <div class="filter-strip" style="margin:0;padding:0">
        <a class="filter-btn" href="/leaderboard?mode=weekly&amp;city=${encodeURIComponent(cityFilter)}"${mode !== "all" ? ' aria-current="page"' : ""}>⚡ This Week (IST)</a>
        <a class="filter-btn" href="/leaderboard?mode=all&amp;city=${encodeURIComponent(cityFilter)}"${mode === "all" ? ' aria-current="page"' : ""}>🏆 All-Time</a>
      </div>
      <form method="GET" action="/leaderboard" style="display:flex;gap:8px;align-items:center;flex-wrap:wrap">
        <input type="hidden" name="mode" value="${escHtml(mode)}">
        <label for="lb-city" style="margin:0;font-size:12.5px">City:</label>
        <select id="lb-city" name="city" style="inline-size:auto;padding:8px 12px;font-size:13px">${cityOptions}</select>
        <button type="submit" class="btn-secondary" style="padding:8px 14px;font-size:13px">Filter</button>
      </form>
    </div>

    <h2 id="lb-table-heading" style="font-size:16px;font-weight:800;margin-bottom:8px">${mode === "all" ? "All-Time Top Freshers" : "This Week's Top Active Freshers"}</h2>
    <div class="acct-table-wrap">
      <table class="acct-table">
        <thead><tr><th>Rank</th><th>Learner (Privacy-Masked)</th><th>City</th><th>Tier</th><th>Streak</th><th>XP Earned</th></tr></thead>
        <tbody>${rowsHtml}</tbody>
      </table>
    </div>

    <form method="POST" action="/api/me/leaderboard-prefs" style="display:flex;align-items:center;justify-content:space-between;flex-wrap:wrap;gap:12px;margin-top:16px;padding-top:14px;border-top:1px solid var(--hairline)">
      <input type="hidden" name="submitted" value="1">
      <label style="display:flex;align-items:center;gap:8px;margin:0;font-size:13px;cursor:pointer">
        <input type="checkbox" name="opt_in" value="1"${optIn ? " checked" : ""} style="inline-size:17px;block-size:17px">
        <span>Show my First Name + Initial (e.g. <code>Riya P.</code>) instead of <code>Learner #ID</code> (emails &amp; phones are never shown)</span>
      </label>
      <button type="submit" class="btn-primary" style="inline-size:auto;padding:8px 16px;font-size:13px">Save Privacy Preference</button>
    </form>
  </section>
  `,
})}
${ACCOUNT_MENU_SCRIPT}
${LEARN_TO_EARN_SCRIPT}
</body></html>`;
}

function renderPlaygroundHtml(student, stats = {}) {
  return `<!DOCTYPE html>
<html lang="en"><head>
<meta charset="UTF-8">
<meta name="viewport" content="width=device-width,initial-scale=1">
<meta name="color-scheme" content="light">
<title>Live Code Playground (HTML/JS, SQL, Python 3) – IT Jobs India</title>
<style>${STUDENT_PORTAL_CSS}</style>
</head><body class="has-ws-rail">
${renderStudentTopbar(student, { activePage: "playground", brandSub: "Live Code Playground", hasRail: true, stats })}
${renderWorkspaceShell(student, {
  activeNav: "playground",
  stats,
  bodyHtml: `
  <section class="panel" style="border:1.5px solid #0a2463" aria-labelledby="pg-heading">
    <div class="ws-sec-hdr" style="margin-bottom:8px">
      <div class="ws-sec-title">
        <span class="icon-badge solid lg" aria-hidden="true">🧪</span>
        <div>
          <span class="pill-badge" style="background:var(--brand-soft);color:#0a2463;margin-block-end:6px">100% Browser Sandbox · Zero Server Execution</span>
          <h1 id="pg-heading" style="font-size:clamp(1.25rem,1rem + 1vw,1.65rem);font-weight:800;margin-block-end:4px;color:#0a2463">Live Code Playground</h1>
          <p style="font-size:.88rem;color:var(--muted)">Practice HTML/CSS/JS UI components, run real SQLite queries with <code>sql.js</code> WASM, and test Python 3 scripts via <code>Pyodide</code> right in your browser.</p>
        </div>
      </div>
      <a class="btn-secondary" href="/learn">🏆 Back to Learn Techs</a>
    </div>
  </section>

  <section aria-label="Playground workspace">
    <div class="tab-bar" focusgroup="tablist nomemory" aria-label="Playground language modes">
      <button type="button" class="tab-btn" id="pg-tab-web" aria-selected="true" focusgroupstart>🌐 HTML / CSS / JS Live Sandbox</button>
      <button type="button" class="tab-btn" id="pg-tab-sql">🗄️ SQL Interactive Lab (sql.js)</button>
      <button type="button" class="tab-btn" id="pg-tab-py">🐍 Python 3 Scratchpad (Pyodide)</button>
    </div>

    <div role="tabpanel" aria-labelledby="pg-tab-web" tabindex="0">
      <div class="tab-panel-card">
        <div class="pg-toolbar">
          <div style="display:flex;align-items:center;gap:8px;flex-wrap:wrap">
            <span style="font-size:.82rem;font-weight:800;color:#0a2463">Presets:</span>
            <button type="button" class="btn-secondary pg-web-preset" data-preset="hero" style="min-block-size:38px;padding:6px 12px;font-size:.8rem">Portfolio Hero</button>
            <button type="button" class="btn-secondary pg-web-preset" data-preset="pricing" style="min-block-size:38px;padding:6px 12px;font-size:.8rem">Flexbox Pricing Card</button>
            <button type="button" class="btn-secondary pg-web-preset" data-preset="fetch" style="min-block-size:38px;padding:6px 12px;font-size:.8rem">Fetch JSON Card</button>
          </div>
          <div style="display:flex;align-items:center;gap:8px;flex-wrap:wrap">
            <button type="button" id="pg-web-run" class="btn-primary" style="inline-size:auto;padding:9px 18px">▶ Run Code</button>
          </div>
        </div>
        <div class="pg-split">
          <div class="pg-pane">
            <label for="pg-web-code" style="font-size:.84rem;font-weight:800;color:#0a2463">HTML / CSS / JS Editor</label>
            <textarea id="pg-web-code" class="pg-editor" spellcheck="false" autocomplete="off"></textarea>
          </div>
          <div class="pg-pane">
            <span style="font-size:.84rem;font-weight:800;color:#0a2463">Live Sandboxed Preview</span>
            <iframe id="pg-web-frame" class="pg-iframe" sandbox="allow-scripts" title="HTML CSS JS Live Sandbox Preview"></iframe>
          </div>
        </div>
      </div>
    </div>

    <div role="tabpanel" aria-labelledby="pg-tab-sql" hidden="until-found">
      <div class="tab-panel-card">
        <div class="pg-toolbar">
          <div style="display:flex;align-items:center;gap:8px;flex-wrap:wrap">
            <span style="font-size:.82rem;font-weight:800;color:#0a2463">Sample Queries:</span>
            <button type="button" class="btn-secondary pg-sql-preset" data-sql="join" style="min-block-size:38px;padding:6px 12px;font-size:.8rem">JOIN Jobs &amp; Employees</button>
            <button type="button" class="btn-secondary pg-sql-preset" data-sql="groupby" style="min-block-size:38px;padding:6px 12px;font-size:.8rem">GROUP BY City</button>
            <button type="button" class="btn-secondary pg-sql-preset" data-sql="create" style="min-block-size:38px;padding:6px 12px;font-size:.8rem">CREATE TABLE + INSERT</button>
          </div>
          <div style="display:flex;align-items:center;gap:8px;flex-wrap:wrap">
            <button type="button" id="pg-sql-reset" class="btn-secondary" style="min-block-size:40px;padding:8px 14px;font-size:.82rem">↺ Reset Sample DB</button>
            <button type="button" id="pg-sql-run" class="btn-primary" style="inline-size:auto;padding:9px 18px">▶ Run SQL</button>
          </div>
        </div>
        <p style="font-size:.82rem;color:var(--muted);margin-bottom:10px">
          Pre-seeded tables: <code>employees(id, name, role, city, salary_lpa, job_id)</code> and <code>jobs(id, company, title, city, min_xp)</code>. <code>sql.js</code> WebAssembly loads lazily on your first SQL run.
        </p>
        <div class="pg-split">
          <div class="pg-pane">
            <label for="pg-sql-code" style="font-size:.84rem;font-weight:800;color:#0a2463">SQLite Query Editor</label>
            <textarea id="pg-sql-code" class="pg-editor" spellcheck="false" autocomplete="off">SELECT e.name, e.role, j.company, j.city, e.salary_lpa
FROM employees e
INNER JOIN jobs j ON e.job_id = j.id
WHERE e.salary_lpa >= 4.5
ORDER BY e.salary_lpa DESC;</textarea>
          </div>
          <div class="pg-pane">
            <span style="font-size:.84rem;font-weight:800;color:#0a2463">Query Results</span>
            <div id="pg-sql-status" role="status" aria-live="polite" style="font-size:.82rem;color:var(--muted);font-weight:700">Click "▶ Run SQL" to initialize sql.js and execute your query.</div>
            <div id="pg-sql-table-host" class="pg-sql-table-wrap" hidden></div>
            <pre id="pg-sql-console" class="pg-console">Ready. Pre-seeded IT fresher database awaits your first query.</pre>
          </div>
        </div>
      </div>
    </div>

    <div role="tabpanel" aria-labelledby="pg-tab-py" hidden="until-found">
      <div class="tab-panel-card">
        <div class="pg-toolbar">
          <div style="display:flex;align-items:center;gap:8px;flex-wrap:wrap">
            <span style="font-size:.82rem;font-weight:800;color:#0a2463">Snippets:</span>
            <button type="button" class="btn-secondary pg-py-preset" data-py="comp" style="min-block-size:38px;padding:6px 12px;font-size:.8rem">Lists &amp; Dicts</button>
            <button type="button" class="btn-secondary pg-py-preset" data-py="twosum" style="min-block-size:38px;padding:6px 12px;font-size:.8rem">Two-Sum Interview</button>
            <button type="button" class="btn-secondary pg-py-preset" data-py="filter" style="min-block-size:38px;padding:6px 12px;font-size:.8rem">Skill Match Filter</button>
          </div>
          <div style="display:flex;align-items:center;gap:8px;flex-wrap:wrap">
            <button type="button" id="pg-py-run" class="btn-primary" style="inline-size:auto;padding:9px 18px">🐍 Run Python 3</button>
          </div>
        </div>
        <p style="font-size:.82rem;color:var(--muted);margin-bottom:10px">
          Real CPython 3 runtime via <code>Pyodide</code> WebAssembly — loaded lazily ONLY when you click <strong>"🐍 Run Python 3"</strong>.
        </p>
        <div class="pg-split">
          <div class="pg-pane">
            <label for="pg-py-code" style="font-size:.84rem;font-weight:800;color:#0a2463">Python 3 Script</label>
            <textarea id="pg-py-code" class="pg-editor" spellcheck="false" autocomplete="off">jobs = [
    {"role": "Python Fresher", "city": "Ahmedabad", "lpa": 4.8},
    {"role": "SQL Analyst", "city": "Pune", "lpa": 5.2},
    {"role": "FastAPI Intern", "city": "Ahmedabad", "lpa": 3.6},
]

ahm_roles = [f"{j['role']} ({j['lpa']} LPA)" for j in jobs if j["city"] == "Ahmedabad"]
avg_lpa = sum(j["lpa"] for j in jobs) / len(jobs)

print("Ahmedabad Roles:", ahm_roles)
print(f"Average Package: {avg_lpa:.2f} LPA")</textarea>
          </div>
          <div class="pg-pane">
            <span style="font-size:.84rem;font-weight:800;color:#0a2463">Python 3 Console (stdout / stderr)</span>
            <div id="pg-py-status" role="status" aria-live="polite" style="font-size:.82rem;color:var(--muted);font-weight:700">Pyodide stays unloaded until you click "🐍 Run Python 3".</div>
            <progress id="pg-py-progress" class="ats-bar" hidden></progress>
            <pre id="pg-py-console" class="pg-console">Click "🐍 Run Python 3" to run real Python 3 in WebAssembly.</pre>
          </div>
        </div>
      </div>
    </div>
  </section>
  `,
})}
${ACCOUNT_MENU_SCRIPT}
<script>
(function(){
  const tabBar = document.querySelector('.tab-bar[aria-label="Playground language modes"]');
  const tabBtns = tabBar ? Array.from(tabBar.querySelectorAll('.tab-btn')) : [];
  const panels = Array.from(document.querySelectorAll('[aria-label="Playground workspace"] > [role="tabpanel"]'));
  const hasFocusGroup = Object.hasOwn(HTMLElement.prototype, "focusGroup");
  if (tabBar && !hasFocusGroup) {
    tabBar.setAttribute("role", "tablist");
    tabBtns.forEach((btn, idx) => {
      btn.setAttribute("role", "tab");
      btn.setAttribute("tabindex", idx === 0 ? "0" : "-1");
    });
  }
  function activateTab(idx) {
    tabBtns.forEach((btn, i) => {
      const sel = i === idx;
      btn.setAttribute("aria-selected", String(sel));
      btn.toggleAttribute("focusgroupstart", sel);
      if (!hasFocusGroup) btn.setAttribute("tabindex", sel ? "0" : "-1");
      if (panels[i]) {
        if (sel) {
          panels[i].removeAttribute("hidden");
          panels[i].setAttribute("tabindex", "0");
        } else {
          panels[i].setAttribute("hidden", "until-found");
          panels[i].removeAttribute("tabindex");
        }
      }
    });
  }
  tabBtns.forEach((btn, i) => {
    btn.addEventListener("click", () => {
      activateTab(i);
      btn.scrollIntoView?.({ block: "nearest", inline: "nearest", container: "nearest" });
    });
    btn.addEventListener("keydown", (e) => {
      let next = -1;
      if (e.key === "ArrowRight") next = (i + 1) % tabBtns.length;
      else if (e.key === "ArrowLeft") next = (i - 1 + tabBtns.length) % tabBtns.length;
      else if (e.key === "Home") next = 0;
      else if (e.key === "End") next = tabBtns.length - 1;
      if (next >= 0) {
        e.preventDefault();
        tabBtns[next].focus();
        activateTab(next);
      }
    });
  });
  panels.forEach((p, i) => p.addEventListener("beforematch", () => activateTab(i)));

  const WEB_PRESETS = {
    hero: [
      '<!DOCTYPE html>',
      '<html lang="en"><head><meta charset="UTF-8"><style>',
      '  body { margin: 0; font-family: system-ui, sans-serif; background: #f6f8fc; color: #0a1931; padding: 24px; }',
      '  .hero { background: #ffffff; border: 1.5px solid #0a2463; border-radius: 16px; padding: 24px; box-shadow: 0 8px 24px rgba(10,36,99,.08); }',
      '  .tag { display: inline-block; background: #eef3fb; color: #0a2463; font-size: 12px; font-weight: 700; padding: 4px 10px; border-radius: 999px; }',
      '  h1 { margin: 10px 0 6px; font-size: 22px; color: #0a2463; }',
      '  button { margin-top: 12px; background: #0a2463; color: #fff; border: 0; border-radius: 999px; padding: 9px 18px; font-weight: 700; cursor: pointer; }',
      '</style></head><body>',
      '  <section class="hero">',
      '    <span class="tag">Fresher Portfolio 2026</span>',
      '    <h1>Hi, I build FastAPI &amp; SQL Backends</h1>',
      '    <p id="msg">Open to Python &amp; Full-Stack fresher roles in Ahmedabad &amp; Pune.</p>',
      '    <button type="button" onclick="document.querySelector(&quot;#msg&quot;).textContent=&quot;✅ Recruiter Ping Sent!&quot;">Say Hello 👋</button>',
      '  </section>',
      '</body></html>'
    ].join("\\n"),
    pricing: [
      '<!DOCTYPE html>',
      '<html lang="en"><head><meta charset="UTF-8"><style>',
      '  body { margin: 0; font-family: system-ui, sans-serif; background: #f6f8fc; padding: 20px; }',
      '  .grid { display: flex; gap: 12px; flex-wrap: wrap; }',
      '  .card { flex: 1 1 180px; background: #fff; border: 1px solid #cbd5e1; border-radius: 14px; padding: 16px; }',
      '  .card.pro { border: 2px solid #0a2463; background: #eef3fb; }',
      '  .price { font-size: 24px; font-weight: 800; color: #0a2463; margin: 6px 0; }',
      '  ul { padding-left: 18px; margin: 8px 0 0; font-size: 13px; color: #334155; }',
      '</style></head><body>',
      '  <div class="grid">',
      '    <article class="card"><strong>Starter</strong><div class="price">₹0 / mo</div><ul><li>Unlimited ATS Checks</li><li>17 Career Roadmaps</li></ul></article>',
      '    <article class="card pro"><strong>Learn-to-Earn</strong><div class="price">250 XP</div><ul><li>+1 Bonus ATS Credit</li><li>Zero Rank Deduction</li></ul></article>',
      '  </div>',
      '</body></html>'
    ].join("\\n"),
    fetch: [
      '<!DOCTYPE html>',
      '<html lang="en"><head><meta charset="UTF-8"><style>',
      '  body { margin: 0; font-family: system-ui, sans-serif; background: #f6f8fc; padding: 20px; color: #0a1931; }',
      '  .card { background: #fff; border: 1px solid #cbd5e1; border-left: 4px solid #0a2463; border-radius: 12px; padding: 12px 14px; margin-top: 10px; }',
      '  button { background: #0a2463; color: #fff; border: 0; border-radius: 999px; padding: 8px 16px; font-weight: 700; cursor: pointer; }',
      '</style></head><body>',
      '  <button type="button" id="load">Load JSON Jobs</button>',
      '  <div id="out"></div>',
      '  <script>',
      '    const payload = [{ role: "Python Trainee", city: "Ahmedabad" }, { role: "SQL Analyst", city: "Pune" }];',
      '    document.getElementById("load").addEventListener("click", async () => {',
      '      const res = await fetch("data:application/json," + encodeURIComponent(JSON.stringify(payload)));',
      '      const data = await res.json();',
      '      document.getElementById("out").innerHTML = data.map(j => "<div class=\\"card\\"><strong>" + j.role + "</strong> · " + j.city + "</div>").join("");',
      '    });',
      '  <\\/script>',
      '</body></html>'
    ].join("\\n"),
  };

  const webEditor = document.getElementById("pg-web-code");
  const webFrame = document.getElementById("pg-web-frame");
  const webRunBtn = document.getElementById("pg-web-run");
  function runWebSandbox() {
    if (!webEditor || !webFrame) return;
    webFrame.srcdoc = webEditor.value;
  }
  if (webEditor) {
    webEditor.value = WEB_PRESETS.hero;
    runWebSandbox();
  }
  webRunBtn?.addEventListener("click", runWebSandbox);
  document.querySelectorAll(".pg-web-preset").forEach((btn) => {
    btn.addEventListener("click", () => {
      const key = btn.getAttribute("data-preset") || "hero";
      if (webEditor && WEB_PRESETS[key]) {
        webEditor.value = WEB_PRESETS[key];
        runWebSandbox();
      }
    });
  });

  const SQL_PRESETS = {
    join: "SELECT e.name, e.role, j.company, j.city, e.salary_lpa\\nFROM employees e\\nINNER JOIN jobs j ON e.job_id = j.id\\nWHERE e.salary_lpa >= 4.5\\nORDER BY e.salary_lpa DESC;",
    groupby: "SELECT city, COUNT(*) AS hires, ROUND(AVG(salary_lpa), 2) AS avg_lpa\\nFROM employees\\nGROUP BY city\\nORDER BY avg_lpa DESC;",
    create: "CREATE TABLE IF NOT EXISTS projects (id INTEGER PRIMARY KEY, title TEXT, stack TEXT);\\nINSERT INTO projects (title, stack) VALUES ('ATS Matcher', 'Python + SQL'), ('Live Sandbox', 'HTML + WASM');\\nSELECT * FROM projects;",
  };
  const SEED_SQL = [
    "DROP TABLE IF EXISTS employees;",
    "DROP TABLE IF EXISTS jobs;",
    "CREATE TABLE jobs (id INTEGER PRIMARY KEY, company TEXT, title TEXT, city TEXT, min_xp INTEGER);",
    "INSERT INTO jobs VALUES (1, 'FinStack Labs', 'Python Backend Trainee', 'Ahmedabad', 250);",
    "INSERT INTO jobs VALUES (2, 'DataPulse Tech', 'Junior SQL Analyst', 'Pune', 150);",
    "INSERT INTO jobs VALUES (3, 'CloudScale Systems', 'Full-Stack Fresher', 'Bangalore', 300);",
    "CREATE TABLE employees (id INTEGER PRIMARY KEY, name TEXT, role TEXT, city TEXT, salary_lpa REAL, job_id INTEGER);",
    "INSERT INTO employees VALUES (101, 'Kavya', 'Python Trainee', 'Ahmedabad', 4.8, 1);",
    "INSERT INTO employees VALUES (102, 'Rohan', 'SQL Analyst', 'Pune', 5.2, 2);",
    "INSERT INTO employees VALUES (103, 'Meera', 'Full-Stack Dev', 'Bangalore', 6.0, 3);",
    "INSERT INTO employees VALUES (104, 'Dev', 'QA Automation', 'Ahmedabad', 4.2, 1);",
  ].join("\\n");

  let sqlInitPromise = null;
  let sqlDb = null;
  function loadScriptOnce(src, globalCheck) {
    if (globalCheck()) return Promise.resolve();
    return new Promise((resolve, reject) => {
      const s = document.createElement("script");
      s.src = src;
      s.async = true;
      s.onload = () => resolve();
      s.onerror = () => reject(new Error("Failed to load " + src));
      document.head.appendChild(s);
    });
  }
  async function ensureSqlDb(reset = false) {
    if (!sqlInitPromise) {
      sqlInitPromise = (async () => {
        await loadScriptOnce("https://cdnjs.cloudflare.com/ajax/libs/sql.js/1.10.3/sql-wasm.js", () => typeof window.initSqlJs === "function");
        const SQL = await window.initSqlJs({
          locateFile: (file) => "https://cdnjs.cloudflare.com/ajax/libs/sql.js/1.10.3/" + file,
        });
        sqlDb = new SQL.Database();
        sqlDb.run(SEED_SQL);
        return sqlDb;
      })();
    }
    await sqlInitPromise;
    if (reset && sqlDb) {
      sqlDb.run(SEED_SQL);
    }
    return sqlDb;
  }

  const sqlEditor = document.getElementById("pg-sql-code");
  const sqlStatus = document.getElementById("pg-sql-status");
  const sqlTableHost = document.getElementById("pg-sql-table-host");
  const sqlConsole = document.getElementById("pg-sql-console");
  function renderSqlResults(results) {
    if (!sqlTableHost || !sqlConsole) return;
    sqlTableHost.innerHTML = "";
    if (!results || !results.length) {
      sqlTableHost.hidden = true;
      sqlConsole.textContent = "✅ Statement executed successfully (0 result rows returned).";
      return;
    }
    const first = results[0];
    const tbl = document.createElement("table");
    tbl.className = "acct-table";
    const cap = document.createElement("caption");
    cap.style.cssText = "text-align:start;padding:8px 12px;font-weight:800;color:#0a2463;font-size:.82rem";
    cap.textContent = "Query Output (" + first.values.length + " rows)";
    tbl.appendChild(cap);
    const thead = document.createElement("thead");
    const trH = document.createElement("tr");
    first.columns.forEach((col) => {
      const th = document.createElement("th");
      th.setAttribute("scope", "col");
      th.textContent = col;
      trH.appendChild(th);
    });
    thead.appendChild(trH);
    tbl.appendChild(thead);
    const tbody = document.createElement("tbody");
    first.values.forEach((row) => {
      const tr = document.createElement("tr");
      row.forEach((val) => {
        const td = document.createElement("td");
        td.textContent = val === null ? "NULL" : String(val);
        tr.appendChild(td);
      });
      tbody.appendChild(tr);
    });
    tbl.appendChild(tbody);
    sqlTableHost.appendChild(tbl);
    sqlTableHost.hidden = false;
    sqlConsole.textContent = "✅ Returned " + first.values.length + " row(s) across " + first.columns.length + " column(s).";
  }
  async function runSqlQuery(resetFirst = false) {
    if (!sqlEditor || !sqlStatus || !sqlConsole) return;
    sqlStatus.textContent = "⏳ Loading sql.js WebAssembly & executing SQL…";
    try {
      const db = await ensureSqlDb(resetFirst);
      const res = db.exec(sqlEditor.value);
      renderSqlResults(res);
      sqlStatus.textContent = resetFirst ? "✅ Sample DB reset & query executed." : "✅ SQL executed in browser.";
    } catch (err) {
      if (sqlTableHost) sqlTableHost.hidden = true;
      sqlStatus.textContent = "⚠️ SQL Error";
      sqlConsole.textContent = String(err && err.message ? err.message : err);
    }
  }
  document.getElementById("pg-sql-run")?.addEventListener("click", () => runSqlQuery(false));
  document.getElementById("pg-sql-reset")?.addEventListener("click", () => runSqlQuery(true));
  document.querySelectorAll(".pg-sql-preset").forEach((btn) => {
    btn.addEventListener("click", () => {
      const k = btn.getAttribute("data-sql");
      if (sqlEditor && SQL_PRESETS[k]) sqlEditor.value = SQL_PRESETS[k];
    });
  });

  const PY_PRESETS = {
    comp: [
      'jobs = [',
      '    {"role": "Python Fresher", "city": "Ahmedabad", "lpa": 4.8},',
      '    {"role": "SQL Analyst", "city": "Pune", "lpa": 5.2},',
      '    {"role": "FastAPI Intern", "city": "Ahmedabad", "lpa": 3.6},',
      ']',
      'ahm_roles = [j["role"] + " (" + str(j["lpa"]) + " LPA)" for j in jobs if j["city"] == "Ahmedabad"]',
      'print("Ahmedabad Roles:", ahm_roles)',
    ].join("\\n"),
    twosum: [
      'def two_sum(nums: list[int], target: int) -> tuple[int, int] | None:',
      '    seen = {}',
      '    for i, n in enumerate(nums):',
      '        need = target - n',
      '        if need in seen:',
      '            return (seen[need], i)',
      '        seen[n] = i',
      '    return None',
      '',
      'print("Indices:", two_sum([2, 7, 11, 15], 9))',
    ].join("\\n"),
    filter: [
      'resume_skills = {"python", "sql", "git", "fastapi"}',
      'job_req = {"python", "sql", "docker", "fastapi"}',
      'matched = sorted(resume_skills & job_req)',
      'missing = sorted(job_req - resume_skills)',
      'fit_pct = round(len(matched) / len(job_req) * 100)',
      'print(f"Fit: {fit_pct}% | Matched: {matched} | Missing: {missing}")',
    ].join("\\n"),
  };

  let pyodidePromise = null;
  async function ensurePyodide() {
    if (!pyodidePromise) {
      pyodidePromise = (async () => {
        await loadScriptOnce("https://cdn.jsdelivr.net/pyodide/v0.26.4/full/pyodide.js", () => typeof window.loadPyodide === "function");
        return await window.loadPyodide({ indexURL: "https://cdn.jsdelivr.net/pyodide/v0.26.4/full/" });
      })();
    }
    return pyodidePromise;
  }

  const pyEditor = document.getElementById("pg-py-code");
  const pyRunBtn = document.getElementById("pg-py-run");
  const pyStatus = document.getElementById("pg-py-status");
  const pyProgress = document.getElementById("pg-py-progress");
  const pyConsole = document.getElementById("pg-py-console");

  pyRunBtn?.addEventListener("click", async () => {
    if (!pyEditor || !pyConsole || !pyStatus) return;
    pyRunBtn.disabled = true;
    if (pyProgress) pyProgress.hidden = false;
    pyStatus.textContent = "⏳ Loading Pyodide Python 3 WebAssembly runtime…";
    try {
      const py = await ensurePyodide();
      if (pyProgress) pyProgress.hidden = true;
      pyStatus.textContent = "🐍 Running Python 3…";
      let outBuf = [];
      py.setStdout({ batched: (msg) => outBuf.push(msg) });
      py.setStderr({ batched: (msg) => outBuf.push("[stderr] " + msg) });
      const result = await py.runPythonAsync(pyEditor.value);
      if (result !== undefined && result !== null && !outBuf.length) {
        outBuf.push(String(result));
      }
      pyConsole.textContent = outBuf.length ? outBuf.join("\\n") : "(Finished with no stdout output)";
      pyStatus.textContent = "✅ Executed in browser Python 3 (Pyodide)";
    } catch (err) {
      if (pyProgress) pyProgress.hidden = true;
      pyStatus.textContent = "⚠️ Python Error";
      pyConsole.textContent = String(err && err.message ? err.message : err);
    } finally {
      pyRunBtn.disabled = false;
    }
  });
  document.querySelectorAll(".pg-py-preset").forEach((btn) => {
    btn.addEventListener("click", () => {
      const k = btn.getAttribute("data-py");
      if (pyEditor && PY_PRESETS[k]) pyEditor.value = PY_PRESETS[k];
    });
  });
})();
</script>
</body></html>`;
}

// ── Phase 2: Modern Bento-Card Career Roadmaps + 5-Layer Anti-Copy Shield ────
function buildWatermarkDataUri(student) {
  const stamp = `${student.email || "student"} • TG:${student.telegram_chat_id || "verified"}`
    .replace(/[&<>"']/g, "");
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="380" height="210"><text x="18" y="115" fill="#64748b" font-family="Segoe UI,Arial,sans-serif" font-size="13" font-weight="700" transform="rotate(-24 190 105)">${stamp}</text></svg>`;
  return `data:image/svg+xml;utf8,${encodeURIComponent(svg)}`;
}

const ANTI_COPY_SHIELD_SCRIPT = `<script>
(function(){
  const toast = document.getElementById("copy-toast");
  let timer = null;
  function warn(){
    if (!toast) return;
    toast.hidden = false;
    clearTimeout(timer);
    timer = setTimeout(() => { toast.hidden = true; }, 2200);
  }
  for (const ev of ["copy", "cut", "contextmenu", "dragstart"]) {
    document.addEventListener(ev, (e) => {
      if (e.target && e.target.tagName === "INPUT" && e.target.type === "text" && ev !== "contextmenu") return;
      e.preventDefault();
      warn();
    });
  }
  document.addEventListener("selectstart", (e) => {
    if (e.target && e.target.tagName === "INPUT" && e.target.type === "text") return;
    e.preventDefault();
  });
  document.addEventListener("keydown", (e) => {
    const k = (e.key || "").toLowerCase();
    const mod = e.ctrlKey || e.metaKey;
    const isInput = e.target && e.target.tagName === "INPUT" && e.target.type === "text";
    if (
      e.key === "F12" ||
      (mod && e.shiftKey && ["i", "j", "c"].includes(k)) ||
      (mod && ["c", "s", "p", "u"].includes(k)) ||
      (mod && k === "a" && !isInput)
    ) {
      e.preventDefault();
      warn();
    }
  });
})();
</script>`;

function countRoadmapItems(contentObj) {
  let total = 0;
  for (const ph of (contentObj?.phases || [])) {
    for (const t of (ph.topics || [])) {
      if (!String(t).startsWith("[")) total++;
    }
    total += (ph.cards || []).length;
  }
  return total;
}

async function callGeminiRoadmap(env, roleTitle) {
  const apiKey = env.GEMINI_API_KEY;
  if (!apiKey) throw new Error("GEMINI_API_KEY is not configured yet.");
  const models = [env.GEMINI_MODEL || "gemini-3.5-flash-lite", "gemini-3.5-flash"];
  const prompt = `Create a comprehensive, 2026 industry-ready IT Career Roadmap for Indian freshers & junior engineers (0-2 years) targeting the role: "${roleTitle}".
CRITICAL QUALITY RULES:
1. Include ALL mandatory real-world interview & production skills for 2026 (e.g., always include SQL & relational DBs for backend/data/QA roles; always include LangChain, LangGraph, AI Agents, MCP, RAG, and workflow automation like n8n/webhooks for AI roles; always include Git, testing, and deployment).
2. Every phase MUST be self-contained with 4-6 concrete topics (never leave a phase empty or say "see another profile").
3. Include 5 to 7 progressive phases from Beginner foundations to Advanced production & portfolio capstones.
Return ONLY valid JSON (no markdown fences) matching this exact schema:
{
  "icon": "🚀",
  "title": "Clean Role Title",
  "subtitle": "4-6 word core stack summary",
  "level": "Beginner",
  "category": "Web & Backend",
  "tools": ["Tool1", "Tool2", "Tool3", "Tool4", "Tool5", "Tool6", "Tool7"],
  "goal": "1-2 sentence practical career goal for this roadmap.",
  "phases": [
    {
      "num": 1,
      "level": "Beginner",
      "title": "Phase Title",
      "note": "",
      "topics": ["Concrete sub-skill 1", "Concrete sub-skill 2", "Concrete sub-skill 3", "Concrete sub-skill 4"],
      "cards": [
        { "title": "Core Concept / Tool", "detail": "When & how it is used in real projects" }
      ]
    }
  ]
}
Include 4 to 6 progressive phases (Beginner -> Intermediate -> Advanced) ending with real portfolio project ideas.`;

  for (const model of models) {
    const res = await fetch(
      `https://generativelanguage.googleapis.com/v1beta/models/${encodeURIComponent(model)}:generateContent?key=${encodeURIComponent(apiKey)}`,
      {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          contents: [{ parts: [{ text: prompt }] }],
          generationConfig: { temperature: 0.3 },
        }),
      }
    );
    if (!res.ok) continue;
    const data = await res.json();
    const raw = (data?.candidates?.[0]?.content?.parts?.[0]?.text || "").replace(/^```(?:json)?\s*|\s*```$/g, "").trim();
    const parsed = JSON.parse(raw);
    if (parsed && Array.isArray(parsed.phases) && parsed.phases.length) return parsed;
  }
  throw new Error("Could not generate roadmap right now. Please try again.");
}

function levelBadgeClass(lvl) {
  const l = String(lvl || "").toLowerCase();
  if (l.includes("beg")) return "beg";
  if (l.includes("int")) return "int";
  return "adv";
}

function renderRoadmapsHubHtml(student, roadmaps, progressMap, stats = {}) {
  const wmUri = buildWatermarkDataUri(student);
  const cardsHtml = roadmaps.map((r) => {
    let tools = [];
    let content = { phases: [] };
    try { tools = JSON.parse(r.tools_json || "[]"); } catch {}
    try { content = JSON.parse(r.content_json || "{}"); } catch {}
    const totalItems = Math.max(1, countRoadmapItems(content));
    const doneCount = (progressMap[r.slug] || []).length;
    const pct = Math.min(100, Math.round((doneCount / totalItems) * 100));
    const lvlCls = levelBadgeClass(r.level);
    const lvlIcon = lvlCls === "beg" ? "🟢" : lvlCls === "int" ? "🟡" : "🔴";

    return `<a class="role-bento" href="/roadmaps?role=${encodeURIComponent(r.slug)}" data-cat="${escHtml(r.category)}" data-lvl="${escHtml(r.level)}">
      <div class="role-top">
        <div class="role-icon" aria-hidden="true">${escHtml(r.icon || "🗺️")}</div>
        <div style="display:flex;gap:6px;align-items:center;flex-wrap:wrap;justify-content:flex-end">
          <span class="lvl-pill ${lvlCls}">${lvlIcon} ${escHtml(r.level)}</span>
          <span class="lvl-pill">${(content.phases || []).length} Phases</span>
        </div>
      </div>
      <div class="role-mid">
        <h2>${escHtml(r.title)}</h2>
        <p>${escHtml(r.subtitle)}</p>
        <div>${tools.slice(0, 8).map((t) => `<span class="chip-mini">${escHtml(t)}</span>`).join("")}</div>
      </div>
      <div class="role-foot">
        <span>${doneCount > 0 ? `✅ ${pct}% Mastered` : `${totalItems} Skill Checkpoints`}</span>
        <span>Open Path →</span>
      </div>
    </a>`;
  }).join("");

  return `<!DOCTYPE html>
<html lang="en"><head>
<meta charset="UTF-8">
<meta name="viewport" content="width=device-width,initial-scale=1">
<meta name="color-scheme" content="light">
<title>Career Roadmaps – Interactive Skill Paths | IT Jobs India</title>
<style>${STUDENT_PORTAL_CSS}</style>
</head><body class="has-ws-rail">
<div class="wm-overlay" style="background-image:url('${wmUri}')" aria-hidden="true"></div>
<div class="print-lock-msg">🔒 Protected Content — Interactive Reading Allowed Only Inside IT Jobs India Portal.</div>

${renderStudentTopbar(student, { activePage: "roadmaps", brandSub: "Career Roadmaps", hasRail: true, stats })}
${renderWorkspaceShell(student, {
  activeNav: "roadmaps",
  stats,
  bodyHtml: `<div class="protected-zone">
  <section class="bento-hero" aria-labelledby="hub-heading">
    <div style="display:grid;grid-template-columns:repeat(auto-fit,minmax(min(280px,100%),1fr));gap:18px;align-items:center">
      <div class="ws-sec-title" style="align-items:flex-start">
        <span class="icon-badge solid lg" aria-hidden="true">🗺️</span>
        <div>
          <span class="pill-badge" style="margin-block-end:6px">🔒 Interactive Web Edition · Progress Auto-Saved</span>
          <h1 id="hub-heading" style="font-size:clamp(1.35rem,1rem + 1.4vw,2rem);font-weight:800;margin-block-end:6px">Choose Your Target IT Career Path</h1>
          <p style="font-size:.88rem;color:var(--muted)">Step-by-step topic checklists, core concepts, and portfolio milestones. Click any card below to begin tracking your mastery.</p>
        </div>
      </div>
      <form id="custom-role-form" style="background:var(--surface);border:1px solid var(--border);border-radius:16px;padding:14px">
        <label for="custom-role-input" style="font-size:12.5px">Need another IT role roadmap? Generate or unlock instantly:</label>
        <div style="display:flex;gap:8px;flex-wrap:wrap;margin-top:6px">
          <input type="text" id="custom-role-input" name="role" placeholder="e.g. .NET Core Developer, Cloud Engineer"
            style="flex:1 1 180px;user-select:text;-webkit-user-select:text" maxlength="60" required>
          <button type="submit" id="custom-role-btn" class="btn-primary" style="inline-size:auto;padding-inline:18px">✨ Open</button>
        </div>
        <div id="custom-role-msg" style="font-size:12px;color:var(--muted);margin-top:6px" role="status" aria-live="polite"></div>
      </form>
    </div>
  </section>

  <div class="filter-strip" role="group" aria-label="Filter roadmaps by category">
    <button type="button" class="filter-btn" data-filter="all" aria-pressed="true">All Paths (${roadmaps.length})</button>
    <button type="button" class="filter-btn" data-filter="Beginner" aria-pressed="false">🟢 Beginner Friendly</button>
    <button type="button" class="filter-btn" data-filter="Data & AI" aria-pressed="false">🤖 Data, AI &amp; GenAI</button>
    <button type="button" class="filter-btn" data-filter="Web & Backend" aria-pressed="false">💻 Web, Mobile &amp; QA</button>
    <button type="button" class="filter-btn" data-filter="Cloud & Data Eng" aria-pressed="false">☁️ Cloud, MLOps &amp; Data Eng</button>
  </div>

  <section class="bento-grid" id="roadmap-cards" aria-label="Career Roadmap Cards">
    ${cardsHtml || `<div class="panel">No roadmaps seeded yet.</div>`}
  </section>
  </div>`,
})}

<div id="copy-toast" class="copy-toast" hidden role="status">🔒 Protected Roadmap — Copying &amp; PDF Export Disabled</div>

<script>
(function(){
  const btns = document.querySelectorAll(".filter-btn[data-filter]");
  const cards = document.querySelectorAll(".role-bento");
  btns.forEach((btn) => {
    btn.addEventListener("click", () => {
      const f = btn.dataset.filter;
      btns.forEach((b) => b.setAttribute("aria-pressed", String(b === btn)));
      cards.forEach((c) => {
        const show = f === "all" || c.dataset.cat === f || c.dataset.lvl === f;
        c.hidden = !show;
      });
    });
  });

  const form = document.getElementById("custom-role-form");
  const input = document.getElementById("custom-role-input");
  const submitBtn = document.getElementById("custom-role-btn");
  const msg = document.getElementById("custom-role-msg");
  form?.addEventListener("submit", async (e) => {
    e.preventDefault();
    const role = input.value.trim();
    if (role.length < 3) return;
    submitBtn.disabled = true;
    msg.textContent = "Preparing structured roadmap for " + role + "...";
    try {
      const res = await fetch("/student/roadmap-generate", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ role }),
      });
      const data = await res.json();
      if (!res.ok) {
        submitBtn.disabled = false;
        msg.textContent = data.error || "Could not create roadmap.";
        return;
      }
      window.location.href = "/roadmaps?role=" + encodeURIComponent(data.slug);
    } catch {
      submitBtn.disabled = false;
      msg.textContent = "Network error. Please try again.";
    }
  });
})();
</script>
${ANTI_COPY_SHIELD_SCRIPT}
${ACCOUNT_MENU_SCRIPT}
</body></html>`;
}



function renderRoadmapDetailHtml(student, row, checkedList, lessonIds = [], doneBanner = "", stats = {}) {
  const wmUri = buildWatermarkDataUri(student);
  let tools = [];
  let content = { goal: "", phases: [] };
  try { tools = JSON.parse(row.tools_json || "[]"); } catch {}
  try { content = JSON.parse(row.content_json || "{}"); } catch {}
  const checkedSet = new Set(Array.isArray(checkedList) ? checkedList : []);
  const lessonSet = new Set(Array.isArray(lessonIds) ? lessonIds : []);
  const lvlCls = levelBadgeClass(row.level);
  const lvlIcon = lvlCls === "beg" ? "🟢" : lvlCls === "int" ? "🟡" : "🔴";

  let itemIndex = 0;
  const phasesHtml = (content.phases || []).map((ph, pIdx) => {
    const pLvlCls = levelBadgeClass(ph.level);
    const pIcon = pLvlCls === "beg" ? "🟢" : pLvlCls === "int" ? "🟡" : "🔴";

    const topicItemsHtml = (ph.topics || []).map((t) => {
      const s = String(t);
      if (s.startsWith("[") && s.endsWith("]")) {
        return `<div class="subhead-chip">📌 ${escHtml(s.slice(1, -1))}</div>`;
      }
      const id = `p${pIdx}_t${itemIndex++}`;
      const isChecked = checkedSet.has(id) ? " checked" : "";
      if (lessonSet.has(id)) {
        return `<article class="topic-card has-lesson" id="topic-${escHtml(id)}">
          <input type="checkbox" class="rm-chk" value="${escHtml(id)}"${isChecked} aria-label="Mark completed: ${escHtml(s)}">
          <div class="topic-card-body">
            <a class="card-link" href="/roadmaps/learn?role=${encodeURIComponent(row.slug)}&amp;topic=${encodeURIComponent(id)}">${escHtml(s)}</a>
            <span class="lesson-cta">${isChecked ? "✅ Studied · Reopen Deep Lesson →" : "📖 Open Deep Lesson (3 Examples + Scenario) →"}</span>
          </div>
        </article>`;
      }
      return `<label class="topic-card"><input type="checkbox" class="rm-chk" value="${escHtml(id)}"${isChecked}><span>${escHtml(s)}</span></label>`;
    }).join("");

    const cardsHtml = (ph.cards || []).map((c) => {
      const id = `p${pIdx}_c${itemIndex++}`;
      const isChecked = checkedSet.has(id) ? " checked" : "";
      return `<label class="concept-bento" style="cursor:pointer;display:flex;gap:10px;align-items:flex-start">
        <input type="checkbox" class="rm-chk" value="${escHtml(id)}"${isChecked} style="inline-size:17px;block-size:17px;margin-top:2px;flex-shrink:0">
        <div><strong>${escHtml(c.title)}</strong><span>${escHtml(c.detail)}</span></div>
      </label>`;
    }).join("");

    return `<details class="phase-bento"${pIdx === 0 ? " open" : ""}>
      <summary>
        <span class="lvl-pill ${pLvlCls}">${pIcon} Phase ${String(ph.num || pIdx + 1).padStart(2, "0")}</span>
        <span style="flex:1">${escHtml(ph.title)}</span>
      </summary>
      <div class="phase-body">
        ${ph.note ? `<div class="alert warn" style="margin:8px 0 0">💡 <strong>Prerequisite:</strong> ${escHtml(ph.note)}</div>` : ""}
        ${topicItemsHtml ? `<div class="topic-grid">${topicItemsHtml}</div>` : ""}
        ${cardsHtml ? `<div class="concept-grid">${cardsHtml}</div>` : ""}
      </div>
    </details>`;
  }).join("");

  const totalCheckboxes = Math.max(1, itemIndex);
  const initialDone = checkedSet.size;
  const initialPct = Math.min(100, Math.round((initialDone / totalCheckboxes) * 100));

  return `<!DOCTYPE html>
<html lang="en"><head>
<meta charset="UTF-8">
<meta name="viewport" content="width=device-width,initial-scale=1">
<meta name="color-scheme" content="light">
<title>${escHtml(row.title)} Roadmap | IT Jobs India</title>
<style>${STUDENT_PORTAL_CSS}</style>
</head><body class="has-ws-rail">
<div class="wm-overlay" style="background-image:url('${wmUri}')" aria-hidden="true"></div>
<div class="print-lock-msg">🔒 Protected Content — Interactive Reading Allowed Only Inside IT Jobs India Portal.</div>

${renderStudentTopbar(student, { activePage: "roadmaps", brandHref: "/roadmaps", brandLabel: "← All Roadmaps", brandSub: row.title, hasRail: true, stats })}

${renderWorkspaceShell(student, {
  activeNav: "roadmaps",
  stats,
  bodyHtml: `<div class="protected-zone">
  <nav class="breadcrumb" aria-label="Breadcrumb">
    <ol>
      <li><a href="/">Workspace</a></li>
      <li><a href="/roadmaps">Career Roadmaps</a></li>
      <li><a href="/roadmaps?role=${encodeURIComponent(row.slug)}" aria-current="page">${escHtml(row.title)}</a></li>
    </ol>
  </nav>
  ${doneBanner ? `<div class="alert ok" role="status">${escHtml(doneBanner)}</div>` : ""}
  <section class="bento-hero" style="margin-block-end:0" aria-labelledby="rm-title">
    <div class="ws-sec-hdr" style="margin-bottom:12px">
      <div class="ws-sec-title" style="align-items:center">
        <div class="role-icon" style="inline-size:56px;block-size:56px;font-size:28px" aria-hidden="true">${escHtml(row.icon || "🗺️")}</div>
        <div>
          <span class="lvl-pill ${lvlCls}">${lvlIcon} ${escHtml(row.level)} · ${escHtml(row.category)}</span>
          <h1 id="rm-title" style="font-size:clamp(1.35rem,1rem + 1.4vw,1.95rem);font-weight:800;margin-top:6px">${escHtml(row.title)}</h1>
        </div>
      </div>
      <button type="button" id="btn-toggle-all" class="btn-secondary" aria-expanded="false">Expand All Phases</button>
    </div>

    ${content.goal ? `<p style="font-size:.9rem;color:var(--muted);margin-bottom:12px">🎯 <strong>Career Goal:</strong> ${escHtml(content.goal)}</p>` : ""}
    <div style="margin-bottom:14px">${tools.map((t) => `<span class="chip-mini">${escHtml(t)}</span>`).join("")}</div>

    <div style="background:var(--surface);border:1px solid var(--border);border-radius:14px;padding:12px 15px">
      <div style="display:flex;justify-content:space-between;flex-wrap:wrap;gap:6px;font-size:.84rem;font-weight:700;margin-bottom:6px">
        <label for="rm-prog" style="margin:0">Your Mastery Progress (tap any topic below to check off)</label>
        <span id="rm-prog-txt">${initialDone} / ${totalCheckboxes} (${initialPct}%)</span>
      </div>
      <progress id="rm-prog" class="ats-bar" max="${totalCheckboxes}" value="${initialDone}"></progress>
    </div>
  </section>

  <section class="phase-stack" id="phases-container" aria-label="Learning Phases">
    ${phasesHtml}
  </section>
  </div>`,
})}

<div id="copy-toast" class="copy-toast" hidden role="status">🔒 Protected Roadmap — Copying &amp; PDF Export Disabled</div>

<script>
(function(){
  const slug = ${JSON.stringify(row.slug)};
  const total = ${totalCheckboxes};
  const prog = document.getElementById("rm-prog");
  const progTxt = document.getElementById("rm-prog-txt");
  const toggleBtn = document.getElementById("btn-toggle-all");
  const detailsList = Array.from(document.querySelectorAll("details.phase-bento"));
  const boxes = Array.from(document.querySelectorAll(".rm-chk"));
  let saveTimer = null;

  function syncProgress() {
    const checked = boxes.filter((b) => b.checked).map((b) => b.value);
    const pct = Math.min(100, Math.round((checked.length / total) * 100));
    prog.value = checked.length;
    progTxt.textContent = checked.length + " / " + total + " (" + pct + "%)";
    boxes.forEach((b) => {
      const cta = b.closest(".has-lesson")?.querySelector(".lesson-cta");
      if (cta) cta.textContent = b.checked ? "✅ Studied · Reopen Deep Lesson →" : "📖 Open Deep Lesson (3 Examples + Scenario) →";
    });
    clearTimeout(saveTimer);
    saveTimer = setTimeout(() => {
      fetch("/student/roadmap-progress", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ slug, checked }),
      }).catch(() => {});
    }, 350);
  }
  boxes.forEach((b) => b.addEventListener("change", syncProgress));

  toggleBtn?.addEventListener("click", () => {
    const expand = toggleBtn.getAttribute("aria-expanded") !== "true";
    detailsList.forEach((d) => { d.open = expand; });
    toggleBtn.setAttribute("aria-expanded", String(expand));
    toggleBtn.textContent = expand ? "Collapse All Phases" : "Expand All Phases";
  });
})();
</script>
${ANTI_COPY_SHIELD_SCRIPT}
${ACCOUNT_MENU_SCRIPT}
</body></html>`;
}



function renderTopicLessonHtml(student, roadmapRow, lessonRow, requestedPage, isCompleted, { prevTopic = null, nextTopic = null, stats = {} } = {}) {
  const wmUri = buildWatermarkDataUri(student);
  let lesson = { estimated_mins: 20, pages: [] };
  try { lesson = JSON.parse(lessonRow.content_json || "{}"); } catch {}
  const pages = Array.isArray(lesson.pages) && lesson.pages.length ? lesson.pages : [{ tab: "Lesson", heading: lessonRow.title }];
  const pageIdx = Math.max(0, Math.min(pages.length - 1, (Number(requestedPage) || 1) - 1));
  const curPage = pages[pageIdx];
  const roleUrl = `/roadmaps?role=${encodeURIComponent(roadmapRow.slug)}`;
  const learnBase = `/roadmaps/learn?role=${encodeURIComponent(roadmapRow.slug)}&topic=${encodeURIComponent(lessonRow.topic_id)}`;

  const tabsHtml = pages.map((pg, idx) => {
    const pNum = idx + 1;
    return `<a class="lesson-tab" href="${learnBase}&amp;page=${pNum}"${idx === pageIdx ? ' aria-current="page"' : ""}>${escHtml(pg.tab || `Page ${pNum}`)}</a>`;
  }).join("");

  const parts = [];

  if (curPage.definition || curPage.why_important) {
    parts.push(`<section class="lesson-sec" aria-labelledby="def-heading">
      <h2 id="def-heading">📘 Core Concept &amp; Definition</h2>
      ${curPage.definition ? `<p>${escHtml(curPage.definition)}</p>` : ""}
      ${curPage.why_important ? `<div class="alert ok" style="margin:0"><strong>💼 Why Industry Cares:</strong> ${escHtml(curPage.why_important)}</div>` : ""}
    </section>`);
  }

  if (Array.isArray(curPage.sections)) {
    for (const sec of curPage.sections) {
      const bulletsHtml = Array.isArray(sec.bullets) && sec.bullets.length
        ? `<ul class="lesson-list">${sec.bullets.map((b) => `<li>${escHtml(b)}</li>`).join("")}</ul>`
        : "";
      let tableHtml = "";
      if (sec.table && Array.isArray(sec.table.headers) && Array.isArray(sec.table.rows)) {
        tableHtml = `<div class="lesson-table-wrap"><table class="lesson-table">
          <thead><tr>${sec.table.headers.map((h) => `<th>${escHtml(h)}</th>`).join("")}</tr></thead>
          <tbody>${sec.table.rows.map((r) => `<tr>${r.map((c) => `<td>${escHtml(c)}</td>`).join("")}</tr>`).join("")}</tbody>
        </table></div>`;
      }
      const codeHtml = sec.code ? `<pre class="code-box"><code>${escHtml(sec.code)}</code></pre>` : "";
      const outHtml = sec.output ? `<div class="out-box"><strong>Expected Output:</strong>\n${escHtml(sec.output)}</div>` : "";
      parts.push(`<section class="lesson-sec">
        <h2>${escHtml(sec.title || "Deep Dive")}</h2>
        ${sec.body ? `<p>${escHtml(sec.body)}</p>` : ""}
        ${bulletsHtml}
        ${tableHtml}
        ${codeHtml}
        ${outHtml}
      </section>`);
    }
  }

  if (Array.isArray(curPage.pitfalls) && curPage.pitfalls.length) {
    parts.push(`<section class="lesson-sec">
      <h2>⚠️ Common Mistakes &amp; Bugs Beginners Hit</h2>
      <div style="display:grid;gap:10px">
        ${curPage.pitfalls.map((p) => `<div class="quiz-prep-item">
          <strong>❌ Trap: ${escHtml(p.trap)}</strong>
          <p style="color:var(--muted)"><strong>✅ Clean Fix:</strong> ${escHtml(p.fix)}</p>
        </div>`).join("")}
      </div>
    </section>`);
  }

  if (Array.isArray(curPage.tiers) && curPage.tiers.length) {
    for (const t of curPage.tiers) {
      const lvl = String(t.level || "Beginner");
      const badgeCls = lvl === "Beginner" ? "beg" : lvl === "Intermediate" ? "int" : "adv";
      const badgeIcon = lvl === "Beginner" ? "🟢" : lvl === "Intermediate" ? "🟡" : "🔴";
      parts.push(`<article class="tier-card">
        <div class="tier-head">
          <h3>${badgeIcon} ${escHtml(lvl)} Level: ${escHtml(t.title || "")}</h3>
          <span class="lvl-pill ${badgeCls}">${escHtml(lvl)} Tier</span>
        </div>
        <div class="tier-body">
          ${t.goal ? `<p><strong>Goal:</strong> ${escHtml(t.goal)}</p>` : ""}
          ${t.code ? `<pre class="code-box"><code>${escHtml(t.code)}</code></pre>` : ""}
          ${t.output ? `<div class="out-box"><strong>Output:</strong>\n${escHtml(t.output)}</div>` : ""}
          ${t.explanation ? `<p style="color:var(--muted)"><strong>Line-by-Line Takeaway:</strong> ${escHtml(t.explanation)}</p>` : ""}
        </div>
      </article>`);
    }
  }

  if (curPage.scenario) {
    const sc = curPage.scenario;
    const walkHtml = Array.isArray(sc.walkthrough) && sc.walkthrough.length
      ? `<ul class="lesson-list">${sc.walkthrough.map((w) => `<li>${escHtml(w)}</li>`).join("")}</ul>`
      : "";
    parts.push(`<section class="scenario-card" aria-labelledby="sc-heading">
      <div>
        <span class="pill-badge" style="margin-bottom:6px">🏢 Real-World Production Scenario</span>
        <h2 id="sc-heading" style="font-size:clamp(1.12rem,1rem + .5vw,1.35rem)">${escHtml(sc.title || "Industry Case Study")}</h2>
      </div>
      ${sc.company_context ? `<p><strong>Context:</strong> ${escHtml(sc.company_context)}</p>` : ""}
      ${sc.problem ? `<p><strong>Problem Statement:</strong> ${escHtml(sc.problem)}</p>` : ""}
      ${sc.code ? `<pre class="code-box"><code>${escHtml(sc.code)}</code></pre>` : ""}
      ${sc.output ? `<div class="out-box"><strong>Production Output / Terminal Result:</strong>\n${escHtml(sc.output)}</div>` : ""}
      ${walkHtml}
    </section>`);
  }

  if (Array.isArray(curPage.exam_points) && curPage.exam_points.length) {
    parts.push(`<section class="lesson-sec" aria-labelledby="mcq-prep-heading">
      <h2 id="mcq-prep-heading">🎯 MCQ &amp; Technical Interview Goldmine</h2>
      <p style="color:var(--muted)">Future Phase 3 MCQs and Interview questions from this topic are built directly from these concepts:</p>
      <div style="display:grid;gap:10px">
        ${curPage.exam_points.map((ep, i) => `<div class="quiz-prep-item">
          <strong>${i + 1}. ${escHtml(ep.concept)}</strong>
          <p><strong>⚡ Common MCQ Trap:</strong> ${escHtml(ep.mcq_trap)}</p>
          <p style="color:var(--muted)"><strong>💬 Interview Answer:</strong> ${escHtml(ep.interview_answer)}</p>
        </div>`).join("")}
      </div>
    </section>`);
  }

  const prevPageBtn = pageIdx > 0
    ? `<a class="btn-secondary" href="${learnBase}&amp;page=${pageIdx}">← Previous Page</a>`
    : `<a class="btn-secondary" href="${roleUrl}#topic-${escHtml(lessonRow.topic_id)}">← Back to Roadmap</a>`;
  const nextPageBtn = pageIdx < pages.length - 1
    ? `<a class="nav-pill cta" style="padding:11px 20px;font-size:14px" href="${learnBase}&amp;page=${pageIdx + 2}">Next Page (${pageIdx + 2}/${pages.length}) →</a>`
    : "";

  const isLastPage = pageIdx === pages.length - 1;
  const completeFormHtml = `
    <form method="POST" action="/student/roadmap-lesson-complete" style="display:flex;gap:10px;flex-wrap:wrap;align-items:center">
      <input type="hidden" name="role_slug" value="${escHtml(roadmapRow.slug)}">
      <input type="hidden" name="topic_id" value="${escHtml(lessonRow.topic_id)}">
      <button type="submit" name="next_topic" value="" class="btn-primary" style="inline-size:auto;padding:11px 20px">
        ${isCompleted ? "✅ Saved in Roadmap (Back to Roadmap)" : "✅ Mark Topic Complete &amp; Return to Roadmap"}
      </button>
      ${nextTopic ? `<button type="submit" name="next_topic" value="${escHtml(nextTopic)}" class="btn-secondary" style="border-color:var(--brand);color:var(--accent)">Complete &amp; Next Topic →</button>` : ""}
    </form>`;

  return `<!DOCTYPE html>
<html lang="en"><head>
<meta charset="UTF-8">
<meta name="viewport" content="width=device-width,initial-scale=1">
<meta name="color-scheme" content="light">
<title>${escHtml(lessonRow.title)} – Lesson Page ${pageIdx + 1}/${pages.length} | IT Jobs India</title>
<style>${STUDENT_PORTAL_CSS}</style>
</head><body class="has-ws-rail">
<div class="wm-overlay" style="background-image:url('${wmUri}')" aria-hidden="true"></div>
<div class="print-lock-msg">🔒 Protected Study Material — Interactive Reading Allowed Only Inside IT Jobs India Portal.</div>

${renderStudentTopbar(student, { activePage: "roadmaps", brandHref: roleUrl, brandLabel: `← ${roadmapRow.title}`, brandSub: `Phase ${lessonRow.phase_num} Study`, hasRail: true, stats })}

${renderWorkspaceShell(student, {
  activeNav: "roadmaps",
  stats,
  bodyHtml: `<div class="protected-zone">
  <nav class="breadcrumb" aria-label="Breadcrumb">
    <ol>
      <li><a href="/">Workspace</a></li>
      <li><a href="/roadmaps">Career Roadmaps</a></li>
      <li><a href="${roleUrl}">${escHtml(roadmapRow.title)}</a></li>
      <li><a href="${learnBase}&amp;page=${pageIdx + 1}" aria-current="page">${escHtml(lessonRow.title)}</a></li>
    </ol>
  </nav>
  <article class="lesson-prose">
    <section class="bento-hero" style="margin-block-end:0" aria-labelledby="lesson-title">
      <div class="ws-sec-hdr" style="margin-bottom:10px">
        <div class="ws-sec-title">
          <span class="icon-badge solid lg" aria-hidden="true">📖</span>
          <div>
            <span class="pill-badge" style="margin-block-end:6px">${isCompleted ? "✅ Completed in Roadmap" : `📖 Phase ${lessonRow.phase_num} Deep Study · Page ${pageIdx + 1} of ${pages.length}`}</span>
            <h1 id="lesson-title" style="font-size:clamp(1.25rem,1rem + 1.2vw,1.8rem);font-weight:800;margin-block-end:4px">${escHtml(lessonRow.title)}</h1>
            ${lessonRow.summary ? `<p style="font-size:.9rem;color:var(--muted)">${escHtml(lessonRow.summary)}</p>` : ""}
          </div>
        </div>
        <span class="lvl-pill beg">⏱️ ~${Number(lesson.estimated_mins || 20)} min read · Interactive Labs</span>
      </div>
      <nav class="lesson-tabs" aria-label="Lesson pages">${tabsHtml}</nav>
    </section>

    <div class="ws-sec-hdr" style="padding-inline:4px;padding-block-end:8px;margin-block-end:0">
      <h2 style="font-size:clamp(1.05rem,.95rem + .45vw,1.28rem);font-weight:800">${escHtml(curPage.heading || curPage.tab || "")}</h2>
      <span style="font-size:.82rem;color:var(--muted);font-weight:700">Page ${pageIdx + 1} / ${pages.length}</span>
    </div>

    ${parts.join("\n")}

    ${isLastPage && buildTopicQuickQuestions(lesson, lessonRow.topic_id).length ? `
    <section class="lesson-sec" style="border:1.5px solid var(--brand);background:var(--brand-soft)" aria-labelledby="qc-heading">
      <h2 id="qc-heading">⚡ Quick Check — Earn +25 XP Before Moving On!</h2>
      <p style="font-size:.88rem;color:var(--muted)">Answer these 3 quick questions based on what you just studied (70%+ earns +25 XP):</p>
      <form id="topic-qc-form" style="display:grid;gap:10px">
        ${buildTopicQuickQuestions(lesson, lessonRow.topic_id).map((q, qi) => `
          <fieldset style="border:1px solid var(--border);border-radius:12px;padding:12px;background:var(--surface)">
            <legend style="font-size:.86rem;font-weight:800;color:var(--brand);padding-inline:6px">Q${qi + 1}. ${escHtml(q.q)}</legend>
            <div style="display:grid;gap:6px;margin-top:4px">
              ${q.options.map((o, oi) => `<label style="display:flex;align-items:flex-start;gap:8px;font-size:.86rem;font-weight:500;cursor:pointer;margin:0"><input type="radio" name="tqc_${qi}" value="${oi}" required style="margin-top:3px"><span>${escHtml(o)}</span></label>`).join("")}
            </div>
          </fieldset>`).join("")}
        <div id="topic-qc-res" class="alert" hidden role="status"></div>
        <button type="submit" class="btn-primary" style="inline-size:auto;justify-self:start;padding:10px 20px">🎯 Check Answers (+25 XP)</button>
      </form>
    </section>` : ""}

    <nav class="lesson-foot" aria-label="Lesson navigation and completion">
      <div style="display:flex;gap:10px;flex-wrap:wrap;align-items:center">
        ${prevPageBtn}
        ${nextPageBtn}
      </div>
      ${isLastPage ? completeFormHtml : (prevTopic ? `<a class="btn-secondary" href="/roadmaps/learn?role=${encodeURIComponent(roadmapRow.slug)}&amp;topic=${encodeURIComponent(prevTopic)}">← Prev Topic</a>` : "")}
    </nav>
    ${!isLastPage ? `<div class="lesson-foot" style="background:var(--surface-alt);padding:.85rem 1.1rem">
      <span style="font-size:.86rem;color:var(--muted);font-weight:600">Already mastered this topic?</span>
      ${completeFormHtml}
    </div>` : ""}
  </article>
  </div>`,
})}

<div id="copy-toast" class="copy-toast" hidden role="status">🔒 Protected Study Material — Copying &amp; PDF Export Disabled</div>

<script>
(function(){
  try {
    setTimeout(() => {
      fetch("/api/xp/lesson-read", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ ref_id: ${JSON.stringify(`${roadmapRow.slug}:${lessonRow.topic_id}:p${pageIdx + 1}`)} })
      }).then((r) => r.json()).then((d) => {
        if (d && d.totalXp !== undefined) {
          const tx = document.getElementById("top-xp-val"); if (tx) tx.textContent = String(d.totalXp);
          const sx = document.getElementById("side-xp-val"); if (sx) sx.textContent = String(d.totalXp);
        }
      }).catch(() => {});
    }, 1200);
  } catch {}

  const qcForm = document.getElementById("topic-qc-form");
  const qcRes = document.getElementById("topic-qc-res");
  qcForm?.addEventListener("submit", async (e) => {
    e.preventDefault();
    const answers = [];
    for (let i = 0; i < 3; i++) {
      const sel = qcForm.querySelector('input[name="tqc_' + i + '"]:checked');
      if (!sel) return;
      answers.push(Number(sel.value));
    }
    try {
      const res = await fetch("/api/quiz/submit", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          quiz_mode: "topic_check",
          role_slug: ${JSON.stringify(roadmapRow.slug)},
          topic_id: ${JSON.stringify(lessonRow.topic_id)},
          answers
        })
      });
      const data = await res.json();
      qcRes.hidden = false;
      qcRes.className = "alert " + (data.passed ? "ok" : "warn");
      qcRes.innerHTML = (data.passed ? "✅ " : "⚡ ") + "Score: <strong>" + data.score + "/" + data.total + " (" + data.pct + "%)</strong>" + (data.xpAdded ? " · <strong>+" + data.xpAdded + " XP Awarded!</strong>" : "");
      if (data.totalXp !== undefined) {
        const tx = document.getElementById("top-xp-val"); if (tx) tx.textContent = String(data.totalXp);
        const sx = document.getElementById("side-xp-val"); if (sx) sx.textContent = String(data.totalXp);
      }
    } catch {}
  });
})();
</script>
${ANTI_COPY_SHIELD_SCRIPT}
${ACCOUNT_MENU_SCRIPT}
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
  const hlMatch = rawBlock.match(/(?:🌟|⚡|📌)\s*(?:Highlights|Requirements|Skills Required|Eligibility):?\s*([\s\S]*?)(?:\r?\n(?:Apply Here:|📧|🔗)|$)/i);
  const highlights = hlMatch ? hlMatch[1].replace(/\s+/g, " ").trim().slice(0, 260) : "";
  return { company, location, type, duration, positions, applyUrl, email, highlights };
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

        // Students & Feedback visible ONLY to Owner (protects student Gmail & mobile privacy from external partners)
        let studentList = [];
        let atsCountTotal = 0;
        if (session.role === "owner" && env.DB) {
          try {
            await ensureStudentTable(env);
            const stuRes = await env.DB.prepare(
              "SELECT id, email, full_name, telegram_chat_id, telegram_username, target_city, plan, ats_credits_left, created_at_ist, last_login_ist FROM student_accounts ORDER BY last_login_ist DESC LIMIT 200"
            ).all();
            studentList = stuRes.results || [];
            const atsRow = await env.DB.prepare("SELECT COUNT(*) as c FROM ats_history").first();
            atsCountTotal = atsRow?.c || 0;
          } catch {
            studentList = [];
          }
        }
        const linkedStudentsCount = studentList.filter((s) => Boolean(s.telegram_chat_id)).length;
        const filteredStudents = searchQ
          ? studentList.filter((s) =>
              `${s.full_name || ""} ${s.email || ""} ${s.telegram_chat_id || ""} ${s.telegram_username || ""}`
                .toLowerCase()
                .includes(searchQ)
            )
          : studentList;

        const studentsSectionHtml = session.role === "owner" ? `
          <section>
            <h2>🎓 Student Accounts — Gmail &amp; Telegram Verified <small>${linkedStudentsCount} / ${studentList.length} Telegram Verified · ${atsCountTotal} ATS Resumes Built</small></h2>
            <div class="tbl-wrap"><table>
              <thead><tr><th>#</th><th>Name</th><th>Gmail</th><th>Telegram Status</th><th>City</th><th>ATS Credits</th><th>Joined (IST)</th><th>Last Login (IST)</th></tr></thead>
              <tbody>${filteredStudents.map((s, idx) => `
                <tr>
                  <td>${idx + 1}</td>
                  <td><strong>${escHtml(s.full_name || "—")}</strong></td>
                  <td><code>${escHtml(s.email || "—")}</code></td>
                  <td>${s.telegram_chat_id
                    ? `<span class="tag new">✅ Linked</span><br><code>${escHtml(s.telegram_chat_id)}</code>${s.telegram_username ? ` (@${escHtml(s.telegram_username)})` : ""}`
                    : `<span class="tag rep">⏳ Pending TG Link</span>`}</td>
                  <td>${escHtml(SCOPES[s.target_city]?.label || s.target_city || "—")}</td>
                  <td>
                    <span class="badge">${Number(s.ats_credits_left ?? 1)}</span>
                    <form method="POST" action="/admin/student-credit" style="display:inline-block;margin-left:6px">
                      ${session.keyParam ? `<input type="hidden" name="key" value="${escHtml(session.keyParam)}">` : ""}
                      <input type="hidden" name="email" value="${escHtml(s.email || "")}">
                      <button type="submit" class="mini-pill" style="cursor:pointer;border-color:#2563eb;color:#93c5fd" title="Add +1 ATS Credit">+1</button>
                    </form>
                  </td>
                  <td>${escHtml(s.created_at_ist || "—")}</td>
                  <td>${escHtml(s.last_login_ist || "—")}</td>
                </tr>`).join("") || `<tr><td colspan="8" style="text-align:center;color:#64748b">No Gmail students signed up yet</td></tr>`}</tbody>
            </table></div>
          </section>` : "";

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
      ? `<div class="card"><div class="num">${studentList.length}</div><div class="lbl">🎓 Gmail Students</div><div class="sub">${linkedStudentsCount} TG Verified · ${feedbackList.length} Feedbacks</div></div>`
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

  ${studentsSectionHtml}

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
          const stats = await getStudentWorkspaceStats(env, student.email);
          return studentHtmlResponse(renderStudentDashboardHtml(student, savedMsg, stats));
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

  const atsResetMonth = getISTDate().date.slice(0, 7);
        const fullName = String(profile.name || email.split("@")[0]).trim();
        const avatarUrl = String(profile.picture || "").trim();
        const googleSub = String(profile.sub || "").trim();
        const { timestamp } = getISTDate();

        if (env.DB) {
          await ensureStudentTable(env);
          await env.DB.prepare(
            `INSERT INTO student_accounts (google_sub, email, full_name, avatar_url, telegram_chat_id, telegram_username, target_city, plan, ats_credits_left, ats_reset_month, created_at_ist, last_login_ist)
             VALUES (?, ?, ?, ?, '', '', 'ahm', 'free', 1, ?, ?, ?)
             ON CONFLICT(email) DO UPDATE SET
               google_sub = COALESCE(NULLIF(excluded.google_sub, ''), student_accounts.google_sub),
               full_name = CASE WHEN student_accounts.full_name = '' THEN excluded.full_name ELSE student_accounts.full_name END,
               avatar_url = excluded.avatar_url,
               last_login_ist = excluded.last_login_ist`
          )
            .bind(googleSub, email, fullName, avatarUrl, atsResetMonth, timestamp, timestamp)
            .run();
        }

        const stuSess = await signSessionToken(
          { email, name: fullName, exp: Date.now() + 7 * 24 * 60 * 60 * 1000 },
          secret
        );
        const headers = new Headers({ Location: "/" });
        headers.append("Set-Cookie", clearStateCookie);
        headers.append("Set-Cookie", `itjobs_student=${stuSess}; ${buildCookieAttr(url, 7 * 24 * 60 * 60)}`);
        return new Response(null, { status: 302, headers });
      }

      if (request.method === "GET" && url.pathname === "/student/telegram-link") {
        const student = await getStudentSession(request, env);
        if (!student) {
          return new Response(null, { status: 302, headers: { Location: "/" } });
        }
        if (!env.BOT_KV) {
          return new Response(null, { status: 302, headers: { Location: "/?err=db_missing" } });
        }
        const bytes = new Uint8Array(10);
        crypto.getRandomValues(bytes);
        const linkCode = bytesToHex(bytes);
        await env.BOT_KV.put(
          `tglink:${linkCode}`,
          JSON.stringify({ email: student.email, ts: Date.now() }),
          { expirationTtl: 900 }
        );
        const botUser = env.BOT_USERNAME || "TrendingITjobsbot";
        return new Response(null, {
          status: 302,
          headers: { Location: `https://t.me/${botUser}?start=link_${linkCode}` },
        });
      }

      if (request.method === "POST" && url.pathname === "/student/ats-check") {
        const student = await getStudentSession(request, env);
        if (!student) return Response.json({ error: "Please sign in with Gmail first." }, { status: 401 });
        if (!student.telegram_chat_id) {
          return Response.json({ error: "Please link your Telegram account first to unlock ATS tools." }, { status: 403 });
        }
        const body = await request.json().catch(() => ({}));
        const resumeText = String(body.resume_text || "").trim();
        const jdText = String(body.job_description || "").trim();
        if (resumeText.length < 80) {
          return Response.json({ error: "Resume text is too short. Upload a PDF/DOCX or paste at least 80 characters." }, { status: 400 });
        }
        const report = computeAtsScore(resumeText, jdText);
        return Response.json({ ok: true, report });
      }

      if (request.method === "POST" && url.pathname === "/student/ats-resume") {
        const student = await getStudentSession(request, env);
        if (!student) return Response.json({ error: "Please sign in with Gmail first." }, { status: 401 });
        if (!student.telegram_chat_id) {
          return Response.json({ error: "Please link your Telegram account first to unlock ATS Resume Builder." }, { status: 403 });
        }
        if (Number(student.ats_credits_left ?? 0) < 1) {
          return Response.json({ error: "You have used your 1 free ATS Resume credit for this month." }, { status: 403 });
        }
        const body = await request.json().catch(() => ({}));
        const resumeText = String(body.resume_text || "").trim().slice(0, 25000);
        const jdText = String(body.job_description || "").trim().slice(0, 8000);
        const templateId = ["classic", "tech", "projects", "compact"].includes(body.template_id) ? body.template_id : "classic";
        if (resumeText.length < 100) {
          return Response.json({ error: "Resume text is too short (minimum 100 characters required)." }, { status: 400 });
        }

        const beforeReport = computeAtsScore(resumeText, jdText);
        if (!env.GEMINI_API_KEY) {
          return Response.json({
            error: "AI generation engine (GEMINI_API_KEY) is not configured in Cloudflare Worker secrets yet.",
            needs_gemini_key: true,
            before: beforeReport,
          }, { status: 503 });
        }

        try {
          const aiResume = await callGeminiAtsResume(env, resumeText, jdText, student.full_name, student.email);
          const afterPlain = resumeJsonToPlainText(aiResume);
          const afterReport = computeAtsScore(afterPlain, jdText, aiResume.target_role);
          const { timestamp } = getISTDate();

          let creditsLeft = Math.max(0, Number(student.ats_credits_left || 1) - 1);
          if (env.DB) {
            await ensureStudentTable(env);
            const dec = await env.DB.prepare(
              "UPDATE student_accounts SET ats_credits_left = ats_credits_left - 1 WHERE email = ? AND ats_credits_left > 0"
            )
              .bind(student.email)
              .run();
            if (!dec.meta?.changes) {
              return Response.json({ error: "No ATS credits left for this month." }, { status: 403 });
            }
            const freshRow = await env.DB.prepare("SELECT ats_credits_left FROM student_accounts WHERE email = ?")
              .bind(student.email)
              .first();
            creditsLeft = Number(freshRow?.ats_credits_left ?? 0);
            await env.DB.prepare(
              "INSERT INTO ats_history (email, target_role, before_score, after_score, template_id, had_jd, created_at_ist) VALUES (?, ?, ?, ?, ?, ?, ?)"
            )
              .bind(
                student.email,
                String(aiResume.target_role || "").slice(0, 120),
                beforeReport.score,
                afterReport.score,
                templateId,
                jdText.length >= 20 ? 1 : 0,
                timestamp
              )
              .run();
            try {
              const todayStr = timestamp.slice(0, 10);
              const cntRow = await env.DB.prepare(
                "SELECT COUNT(*) AS cnt FROM xp_events WHERE email = ? AND event_type = 'job_tailor' AND created_at_ist LIKE ?"
              )
                .bind(student.email, `${todayStr}%`)
                .first();
              if (Number(cntRow?.cnt || 0) < 3) {
                await awardStudentXp(env, student, "job_tailor", `${timestamp}:${beforeReport.score}`, 20);
              }
            } catch {}
          }

          return Response.json({
            ok: true,
            creditsLeft,
            templateId,
            before: beforeReport,
            after: afterReport,
            resume: aiResume,
          });
        } catch (err) {
          return Response.json({
            error: `ATS generation failed: ${err instanceof Error ? err.message : String(err)}`,
          }, { status: 502 });
        }
      }

      if (request.method === "GET" && url.pathname === "/account") {
        const student = await getStudentSession(request, env);
        if (!student) {
          return new Response(null, { status: 302, headers: { Location: "/" } });
        }
        const tabParam = (url.searchParams.get("tab") || "profile").trim().toLowerCase();
        const activeTab = ["profile", "credits", "settings"].includes(tabParam) ? tabParam : "profile";
        const savedMsg = url.searchParams.get("saved") ? "✅ Profile preferences updated successfully." : "";
        let atsHistory = [];
        if (env.DB && activeTab === "credits") {
          await ensureStudentTable(env);
          atsHistory = (
            await env.DB.prepare(
              "SELECT target_role, before_score, after_score, template_id, had_jd, created_at_ist FROM ats_history WHERE email = ? ORDER BY id DESC LIMIT 25"
            )
              .bind(student.email)
              .all()
          ).results || [];
        }
        const stats = await getStudentWorkspaceStats(env, student.email);
        return studentHtmlResponse(renderStudentAccountHtml(student, activeTab, atsHistory, savedMsg, stats));
      }

      if (request.method === "GET" && url.pathname === "/jobs") {
        const student = await getStudentSession(request, env);
        if (!student) {
          return new Response(null, { status: 302, headers: { Location: "/" } });
        }
        const rawScope = (url.searchParams.get("scope") || student.target_city || "ahm").trim().toLowerCase();
        const scopeKey = SCOPES[rawScope] ? rawScope : "ahm";
        let jobs = [];
        let dateLabel = "";
        let fetchErr = "";
        try {
          const fileData = await fetchLatestJobsFile(scopeKey, env);
          if (fileData && fileData.text) {
            dateLabel = fileData.dateLabel || "";
            jobs = parseJobs(fileData.text).map(parseJobDetails).map((j) => ({
              ...j,
              techSlugs: extractJobTechSlugs(j),
            }));
          } else {
            fetchErr = "Could not load today's GitHub jobs feed right now. Try switching city above or checking @TrendingITjobsbot.";
          }
        } catch (err) {
          fetchErr = "Temporary network error loading jobs feed.";
        }
        let techProgress = [];
        if (env.DB) {
          try {
            await ensureStudentTable(env);
            techProgress = (
              await env.DB.prepare(
                "SELECT tech_slug, level, best_pct, attempts, qualified, xp_earned FROM tech_progress WHERE email = ?"
              )
                .bind(student.email)
                .all()
            ).results || [];
          } catch {}
        }
        const stats = await getStudentWorkspaceStats(env, student.email);
        return studentHtmlResponse(renderStudentJobsHtml(student, scopeKey, jobs, dateLabel, stats, fetchErr, techProgress));
      }

      if (request.method === "GET" && url.pathname === "/learn") {
        const student = await getStudentSession(request, env);
        if (!student) {
          return new Response(null, { status: 302, headers: { Location: "/" } });
        }
        const selectedTech = String(url.searchParams.get("tech") || "").trim().toLowerCase();
        const levelKey = String(url.searchParams.get("level") || "beginner").trim().toLowerCase();
        const progressMap = {};
        if (env.DB) {
          try {
            await ensureStudentTable(env);
            const rows = (
              await env.DB.prepare(
                "SELECT tech_slug, level, best_pct, attempts, qualified, xp_earned FROM tech_progress WHERE email = ?"
              )
                .bind(student.email)
                .all()
            ).results || [];
            for (const r of rows) {
              if (!progressMap[r.tech_slug]) progressMap[r.tech_slug] = {};
              progressMap[r.tech_slug][r.level] = {
                qualifiedPct: Number(r.best_pct || 0),
                xpEarned: Number(r.xp_earned || 0),
                attempts: Number(r.attempts || 0),
              };
            }
          } catch {}
        }
        const stats = await getStudentWorkspaceStats(env, student.email);
        const helpers = { escHtml, STUDENT_PORTAL_CSS, renderStudentTopbar, renderWorkspaceShell, ACCOUNT_MENU_SCRIPT };
        const html = selectedTech
          ? renderTechLevelHtml(student, selectedTech, levelKey, progressMap, stats, helpers)
          : renderTechLearnHubHtml(student, progressMap, stats, helpers);
        return studentHtmlResponse(html);
      }

      if (request.method === "GET" && url.pathname === "/playground") {
        const student = await getStudentSession(request, env);
        if (!student) {
          return new Response(null, { status: 302, headers: { Location: "/" } });
        }
        const stats = await getStudentWorkspaceStats(env, student.email);
        return studentHtmlResponse(renderPlaygroundHtml(student, stats));
      }

      if (request.method === "GET" && url.pathname === "/interview-prep") {
        const student = await getStudentSession(request, env);
        if (!student) {
          return new Response(null, { status: 302, headers: { Location: "/" } });
        }
        let lessons = [];
        if (env.DB) {
          try {
            await ensureStudentTable(env);
            lessons = (
              await env.DB.prepare(
                "SELECT role_slug, topic_id, phase_num, title, content_json FROM topic_lessons ORDER BY phase_num ASC LIMIT 40"
              ).all()
            ).results || [];
          } catch {}
        }
        const stats = await getStudentWorkspaceStats(env, student.email);
        return studentHtmlResponse(renderInterviewPrepHtml(student, lessons, stats));
      }

      if (request.method === "GET" && url.pathname === "/leaderboard") {
        const student = await getStudentSession(request, env);
        if (!student) {
          return new Response(null, { status: 302, headers: { Location: "/" } });
        }
        const mode = url.searchParams.get("mode") === "all" ? "all" : "weekly";
        const rawCity = (url.searchParams.get("city") || "all").trim().toLowerCase();
        const cityFilter = SCOPES[rawCity] ? rawCity : "all";
        const savedBanner = url.searchParams.get("saved") ? "✅ Leaderboard privacy preference saved." : "";
        let leaderboardRows = [];
        if (env.DB) {
          await ensureStudentTable(env);
          const curWeek = getISTWeekKey(getISTDate().date);
          const whereCity = cityFilter !== "all" ? " AND sa.target_city = ?" : "";
          const whereWeek = mode === "weekly" ? " AND sx.week_key = ? AND sx.weekly_xp > 0" : " AND sx.total_xp > 0";
          const orderCol = mode === "all" ? "sx.total_xp DESC" : "sx.weekly_xp DESC";
          const sql = `SELECT sa.id, sa.email, sa.full_name, sa.target_city, sa.current_streak, sa.leaderboard_opt_in, sx.total_xp, sx.weekly_xp
            FROM student_accounts sa JOIN student_xp sx ON sa.email = sx.email
            WHERE 1=1${whereWeek}${whereCity}
            ORDER BY ${orderCol}, sa.current_streak DESC LIMIT 25`;
          const binds = [];
          if (mode === "weekly") binds.push(curWeek);
          if (cityFilter !== "all") binds.push(cityFilter);
          const rawRows = (await env.DB.prepare(sql).bind(...binds).all()).results || [];
          leaderboardRows = rawRows.map((r) => ({
            display_name: formatMaskedLearnerName(r.full_name, r.leaderboard_opt_in, r.id),
            target_city: r.target_city,
            current_streak: Number(r.current_streak || 0),
            total_xp: Number(r.total_xp || 0),
            weekly_xp: Number(r.weekly_xp || 0),
            is_me: r.email === student.email,
          }));
        }
        const stats = await getStudentWorkspaceStats(env, student.email);
        return studentHtmlResponse(renderLeaderboardHtml(student, leaderboardRows, stats, { mode, cityFilter, savedBanner }));
      }

      if (request.method === "POST" && url.pathname === "/api/me/leaderboard-prefs") {
        const student = await getStudentSession(request, env);
        if (!student) return new Response(null, { status: 302, headers: { Location: "/" } });
        const form = await request.formData().catch(() => new FormData());
        const optIn = form.get("opt_in") === "1" ? 1 : 0;
        if (env.DB) {
          await ensureStudentTable(env);
          await env.DB.prepare("UPDATE student_accounts SET leaderboard_opt_in = ? WHERE email = ?")
            .bind(optIn, student.email)
            .run();
        }
        return new Response(null, { status: 302, headers: { Location: "/leaderboard?saved=1" } });
      }

      if (request.method === "POST" && url.pathname === "/api/xp/lesson-read") {
        const student = await getStudentSession(request, env);
        if (!student) return Response.json({ error: "Unauthorized" }, { status: 401 });
        const body = await request.json().catch(() => ({}));
        const refId = String(body.ref_id || "").trim().slice(0, 120);
        if (!refId || !env.DB) return Response.json({ ok: false }, { status: 400 });
        const res = await awardStudentXp(env, student, "lesson_read", refId, 10);
        return Response.json({ ok: true, ...res });
      }

      if (request.method === "POST" && url.pathname === "/api/xp/redeem-credit") {
        const student = await getStudentSession(request, env);
        if (!student) return Response.json({ ok: false, error: "Unauthorized" }, { status: 401 });
        if (!env.DB) return Response.json({ ok: false, error: "Database missing" }, { status: 500 });
        await ensureStudentTable(env);

        const { date: istDate, timestamp } = getISTDate();
        const currentMonthIST = istDate.slice(0, 7);

        const xpRow = await env.DB.prepare("SELECT total_xp FROM student_xp WHERE email = ?")
          .bind(student.email)
          .first();
        const totalXp = Number(xpRow?.total_xp || 0);

        const quizRow = await env.DB.prepare(
          `SELECT
            (SELECT COUNT(*) FROM mcq_attempts WHERE email = ? AND passed = 1) AS mcqPassed,
            (SELECT COUNT(*) FROM tech_progress WHERE email = ? AND qualified = 1) AS techQualified`
        )
          .bind(student.email, student.email)
          .first();
        const passedQuizzes = Number(quizRow?.mcqPassed || 0) + Number(quizRow?.techQualified || 0);

        if (totalXp < 250 || passedQuizzes < 1) {
          return Response.json(
            {
              ok: false,
              error: totalXp < 250
                ? `Need at least 250 Total XP to unlock your monthly bonus credit (currently ${totalXp} / 250 XP).`
                : "Pass at least 1 Tech or Topic Quiz (>=70%) to unlock your monthly bonus credit.",
              totalXp,
              passedQuizzes,
            },
            { status: 403 }
          );
        }

        const eventKey = `bonus_credit:${student.email}:${currentMonthIST}`;
        const ins = await env.DB.prepare(
          "INSERT OR IGNORE INTO xp_events (email, event_type, ref_id, xp_delta, event_key, created_at_ist) VALUES (?, 'bonus_credit', ?, 0, ?, ?)"
        )
          .bind(student.email, currentMonthIST, eventKey, timestamp)
          .run();

        if (!ins.meta?.changes) {
          return Response.json(
            {
              ok: false,
              error: `You already claimed your monthly Learn-to-Earn bonus credit for ${currentMonthIST}`,
            },
            { status: 409 }
          );
        }

        await env.DB.prepare(
          "UPDATE student_accounts SET ats_credits_left = ats_credits_left + 1 WHERE email = ?"
        )
          .bind(student.email)
          .run();

        const fresh = await env.DB.prepare("SELECT ats_credits_left FROM student_accounts WHERE email = ?")
          .bind(student.email)
          .first();
        const creditsLeft = Number(fresh?.ats_credits_left ?? (Number(student.ats_credits_left ?? 1) + 1));
        return Response.json({
          ok: true,
          creditsLeft,
          bonusMonth: currentMonthIST,
        });
      }

      if (request.method === "POST" && url.pathname === "/api/quiz/submit") {
        const student = await getStudentSession(request, env);
        if (!student) return Response.json({ error: "Unauthorized" }, { status: 401 });
        if (!env.DB) return Response.json({ error: "Database missing" }, { status: 500 });
        await ensureStudentTable(env);
        const body = await request.json().catch(() => ({}));
        const mode = body.quiz_mode === "weekly_challenge" ? "weekly_challenge" : "topic_check";
        const answers = Array.isArray(body.answers) ? body.answers.map(Number) : [];
        let questions = [];
        let topicSlug = "weekly";
        if (mode === "weekly_challenge") {
          questions = WEEKLY_CHALLENGE_MCQS;
          topicSlug = `weekly_${getISTWeekKey(getISTDate().date)}`;
        } else {
          const rSlug = String(body.role_slug || "").trim().toLowerCase().slice(0, 80);
          const tId = String(body.topic_id || "").trim().slice(0, 24);
          topicSlug = `${rSlug}:${tId}`;
          const lessonRow = await env.DB.prepare("SELECT content_json FROM topic_lessons WHERE role_slug = ? AND topic_id = ?")
            .bind(rSlug, tId)
            .first();
          let lesson = {};
          try { lesson = JSON.parse(lessonRow?.content_json || "{}"); } catch {}
          questions = buildTopicQuickQuestions(lesson, tId);
        }
        if (!questions.length || answers.length !== questions.length) {
          return Response.json({ error: "Invalid quiz submission" }, { status: 400 });
        }
        let score = 0;
        for (let i = 0; i < questions.length; i++) {
          if (answers[i] === questions[i].correctIdx) score++;
        }
        const total = questions.length;
        const pct = Math.round((score / total) * 100);
        const passed = pct >= 70 ? 1 : 0;
        const { timestamp } = getISTDate();
        await env.DB.prepare(
          "INSERT INTO mcq_attempts (email, topic_slug, quiz_mode, score, total_questions, pct, passed, created_at_ist) VALUES (?, ?, ?, ?, ?, ?, ?, ?)"
        )
          .bind(student.email, topicSlug, mode, score, total, pct, passed, timestamp)
          .run();

        let xpAdded = 0;
        let xpRes = null;
        if (passed) {
          if (mode === "weekly_challenge") {
            xpRes = await awardStudentXp(env, student, "weekly_challenge", topicSlug, 30);
            xpAdded += Number(xpRes?.xpAdded || 0);
          } else {
            xpRes = await awardStudentXp(env, student, "quiz_pass", topicSlug, 25);
            xpAdded += Number(xpRes?.xpAdded || 0);
            if (pct === 100) {
              const perf = await awardStudentXp(env, student, "quiz_perf", topicSlug, 10);
              xpAdded += Number(perf?.xpAdded || 0);
              if (perf?.totalXp !== undefined) xpRes = perf;
            }
          }
        }
        const stats = await getStudentWorkspaceStats(env, student.email);
        return Response.json({
          ok: true,
          score,
          total,
          pct,
          passed: Boolean(passed),
          xpAdded,
          totalXp: xpRes?.totalXp ?? stats.totalXp,
        });
      }

      if (request.method === "POST" && url.pathname === "/api/tech-quiz/start") {
        const student = await getStudentSession(request, env);
        if (!student) return Response.json({ error: "Unauthorized" }, { status: 401 });
        if (!env.DB) return Response.json({ error: "Database missing" }, { status: 500 });
        await ensureStudentTable(env);

        const body = await request.json().catch(() => ({}));
        const techSlug = String(body.tech_slug || "").trim().toLowerCase().slice(0, 60);
        const level = normalizeQuizLevel(body.level);
        if (!techSlug) {
          return Response.json({ error: "tech_slug is required" }, { status: 400 });
        }
        if (!level) {
          return Response.json({ error: "Invalid level. Must be beginner, intermediate, or advanced." }, { status: 400 });
        }

        const rows = (
          await env.DB.prepare(
            "SELECT id, question, options_json FROM mcq_bank WHERE tech_slug = ? AND level = ? ORDER BY RANDOM() LIMIT 20"
          )
            .bind(techSlug, level)
            .all()
        ).results || [];

        if (!rows.length) {
          return Response.json({
            ok: false,
            empty: true,
            tech_slug: techSlug,
            level,
            count: 0,
            questions: [],
            error: `No MCQs are seeded yet for ${techSlug} (${level}). Try another difficulty or study this tech first!`,
          });
        }

        const questions = rows.map((r) => {
          let options = [];
          try { options = JSON.parse(r.options_json || "[]"); } catch {}
          return {
            id: Number(r.id),
            question: String(r.question || ""),
            options: Array.isArray(options) ? options : [],
          };
        });

        return Response.json({
          ok: true,
          tech_slug: techSlug,
          level,
          count: questions.length,
          questions,
        });
      }

      if (request.method === "POST" && url.pathname === "/api/tech-quiz/submit") {
        const student = await getStudentSession(request, env);
        if (!student) return Response.json({ error: "Unauthorized" }, { status: 401 });
        if (!env.DB) return Response.json({ error: "Database missing" }, { status: 500 });
        await ensureStudentTable(env);

        const body = await request.json().catch(() => ({}));
        const techSlug = String(body.tech_slug || "").trim().toLowerCase().slice(0, 60);
        const level = normalizeQuizLevel(body.level);
        const rawAnswers = Array.isArray(body.answers) ? body.answers : [];
        if (!techSlug || !level || !rawAnswers.length || rawAnswers.length > 50) {
          return Response.json({ error: "Invalid tech quiz submission" }, { status: 400 });
        }

        const dedup = new Map();
        for (const item of rawAnswers) {
          const qid = Number(item?.id);
          const chosen = Number(item?.chosen);
          if (Number.isInteger(qid) && qid > 0 && !dedup.has(qid)) {
            dedup.set(qid, Number.isInteger(chosen) ? chosen : -1);
          }
        }
        const ids = Array.from(dedup.keys());
        if (!ids.length) {
          return Response.json({ error: "No valid question IDs submitted" }, { status: 400 });
        }

        const placeholders = ids.map(() => "?").join(",");
        const bankRows = (
          await env.DB.prepare(
            `SELECT id, question, correct_idx, explanation FROM mcq_bank WHERE tech_slug = ? AND level = ? AND id IN (${placeholders})`
          )
            .bind(techSlug, level, ...ids)
            .all()
        ).results || [];

        const bankMap = new Map();
        for (const r of bankRows) {
          bankMap.set(Number(r.id), r);
        }

        let score = 0;
        const review = [];
        for (const qid of ids) {
          const row = bankMap.get(qid);
          if (!row) continue;
          const chosen = dedup.get(qid);
          const correctIdx = Number(row.correct_idx);
          if (chosen === correctIdx) score++;
          review.push({
            id: qid,
            question: String(row.question || ""),
            chosen,
            correctIdx,
            explanation: String(row.explanation || ""),
          });
        }

        const total = review.length;
        if (!total) {
          return Response.json({ error: "Submitted questions do not match this tech quiz." }, { status: 400 });
        }

        const pct = Math.round((score / total) * 100);
        const passed = pct >= 70 ? 1 : 0;
        const { timestamp } = getISTDate();

        await env.DB.prepare(
          "INSERT INTO mcq_attempts (email, topic_slug, quiz_mode, score, total_questions, pct, passed, created_at_ist) VALUES (?, ?, ?, ?, ?, ?, ?, ?)"
        )
          .bind(student.email, `${techSlug}:${level}`, `tech_${level}`, score, total, pct, passed, timestamp)
          .run();

        let xpAdded = 0;
        let xpRes = null;
        if (passed) {
          xpRes = await awardStudentXp(env, student, "tech_quiz", `${techSlug}:${level}`, 25);
          xpAdded += Number(xpRes?.xpAdded || 0);
          if (pct === 100) {
            const perf = await awardStudentXp(env, student, "tech_quiz_perf", `${techSlug}:${level}`, 10);
            xpAdded += Number(perf?.xpAdded || 0);
            if (perf?.totalXp !== undefined) xpRes = perf;
          }
        }

        await env.DB.prepare(
          `INSERT INTO tech_progress (email, tech_slug, level, best_pct, attempts, qualified, xp_earned, updated_at_ist)
           VALUES (?, ?, ?, ?, 1, ?, ?, ?)
           ON CONFLICT(email, tech_slug, level) DO UPDATE SET
             best_pct = MAX(tech_progress.best_pct, excluded.best_pct),
             attempts = tech_progress.attempts + 1,
             qualified = MAX(tech_progress.qualified, excluded.qualified),
             xp_earned = tech_progress.xp_earned + excluded.xp_earned,
             updated_at_ist = excluded.updated_at_ist`
        )
          .bind(student.email, techSlug, level, pct, passed, xpAdded, timestamp)
          .run();

        const stats = await getStudentWorkspaceStats(env, student.email);
        return Response.json({
          ok: true,
          tech_slug: techSlug,
          level,
          score,
          total,
          pct,
          passed: Boolean(passed),
          xpAdded,
          totalXp: xpRes?.totalXp ?? stats.totalXp,
          review,
        });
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
        return new Response(null, { status: 302, headers: { Location: "/account?tab=profile&saved=1" } });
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

      if (request.method === "POST" && url.pathname === "/admin/student-credit") {
        const session = await getAuthSession(request, url, env);
        if (!session || session.role !== "owner") {
          return new Response("Not Found", { status: 404 });
        }
        const form = await request.formData();
        const email = String(form.get("email") || "").trim().toLowerCase();
        if (env.DB && email) {
          await ensureStudentTable(env);
          await env.DB.prepare("UPDATE student_accounts SET ats_credits_left = ats_credits_left + 1 WHERE email = ?")
            .bind(email)
            .run();
        }
        return new Response(null, { status: 302, headers: { Location: `/stats${authNavSuffix(session)}` } });
      }

      if (request.method === "GET" && url.pathname === "/roadmaps") {
        const student = await getStudentSession(request, env);
        if (!student || !student.telegram_chat_id) {
          return new Response(null, { status: 302, headers: { Location: "/" } });
        }
        if (!env.DB) return studentHtmlResponse("<h2>Database not configured</h2>", 500);
        await ensureStudentTable(env);

        const roleSlug = (url.searchParams.get("role") || "").trim().toLowerCase();
        if (roleSlug) {
          const row = await env.DB.prepare(
            "SELECT slug, icon, title, subtitle, level, category, tools_json, content_json FROM roadmaps WHERE slug = ?"
          )
            .bind(roleSlug)
            .first();
          if (!row) {
            return new Response(null, { status: 302, headers: { Location: "/roadmaps" } });
          }
          const progRow = await env.DB.prepare("SELECT checked_json FROM roadmap_progress WHERE email = ? AND slug = ?")
            .bind(student.email, roleSlug)
            .first();
          const lessonRows = (
            await env.DB.prepare("SELECT topic_id FROM topic_lessons WHERE role_slug = ?")
              .bind(roleSlug)
              .all()
          ).results || [];
          const lessonIds = lessonRows.map((x) => x.topic_id);
          let checked = [];
          try { checked = JSON.parse(progRow?.checked_json || "[]"); } catch {}
          const doneTopic = (url.searchParams.get("done") || "").trim();
          const doneBanner = doneTopic ? "✅ Lesson completed and automatically checked off on your roadmap!" : "";
          const stats = await getStudentWorkspaceStats(env, student.email);
          return studentHtmlResponse(renderRoadmapDetailHtml(student, row, checked, lessonIds, doneBanner, stats));
        }

        const allRows = (
          await env.DB.prepare(
            "SELECT slug, sort_order, icon, title, subtitle, level, category, tools_json, content_json FROM roadmaps ORDER BY sort_order ASC, title ASC"
          ).all()
        ).results || [];
        const progRows = (
          await env.DB.prepare("SELECT slug, checked_json FROM roadmap_progress WHERE email = ?")
            .bind(student.email)
            .all()
        ).results || [];
        const progressMap = {};
        for (const pr of progRows) {
          try { progressMap[pr.slug] = JSON.parse(pr.checked_json || "[]"); } catch {}
        }
        const stats = await getStudentWorkspaceStats(env, student.email);
        return studentHtmlResponse(renderRoadmapsHubHtml(student, allRows, progressMap, stats));
      }

      if (request.method === "GET" && url.pathname === "/roadmaps/learn") {
        const student = await getStudentSession(request, env);
        if (!student || !student.telegram_chat_id) {
          return new Response(null, { status: 302, headers: { Location: "/" } });
        }
        if (!env.DB) return studentHtmlResponse("<h2>Database not configured</h2>", 500);
        await ensureStudentTable(env);

        const roleSlug = (url.searchParams.get("role") || "").trim().toLowerCase();
        const topicId = (url.searchParams.get("topic") || "").trim();
        const pageNum = Math.max(1, parseInt(url.searchParams.get("page") || "1", 10) || 1);
        if (!roleSlug || !topicId) {
          return new Response(null, { status: 302, headers: { Location: "/roadmaps" } });
        }
        const roadmapRow = await env.DB.prepare("SELECT slug, title FROM roadmaps WHERE slug = ?")
          .bind(roleSlug)
          .first();
        const lessonRow = await env.DB.prepare(
          "SELECT role_slug, topic_id, phase_num, title, summary, content_json FROM topic_lessons WHERE role_slug = ? AND topic_id = ?"
        )
          .bind(roleSlug, topicId)
          .first();
        if (!roadmapRow || !lessonRow) {
          return new Response(null, { status: 302, headers: { Location: roadmapRow ? `/roadmaps?role=${encodeURIComponent(roleSlug)}` : "/roadmaps" } });
        }

        const siblingRows = (
          await env.DB.prepare("SELECT phase_num, topic_id FROM topic_lessons WHERE role_slug = ?")
            .bind(roleSlug)
            .all()
        ).results || [];
        const topicOrderKey = (r) => {
          const m = String(r.topic_id || "").match(/_[tc](\d+)$/);
          return [Number(r.phase_num || 0), m ? Number(m[1]) : 99999];
        };
        siblingRows.sort((a, b) => {
          const [pa, ia] = topicOrderKey(a);
          const [pb, ib] = topicOrderKey(b);
          return pa !== pb ? pa - pb : ia - ib;
        });
        const siblings = siblingRows.map((r) => r.topic_id);
        const curIdx = siblings.indexOf(topicId);
        const prevTopic = curIdx > 0 ? siblings[curIdx - 1] : null;
        const nextTopic = curIdx >= 0 && curIdx < siblings.length - 1 ? siblings[curIdx + 1] : null;

        const progRow = await env.DB.prepare("SELECT checked_json FROM roadmap_progress WHERE email = ? AND slug = ?")
          .bind(student.email, roleSlug)
          .first();
        let checked = [];
        try { checked = JSON.parse(progRow?.checked_json || "[]"); } catch {}
        const isCompleted = Array.isArray(checked) && checked.includes(topicId);
        const stats = await getStudentWorkspaceStats(env, student.email);

        return studentHtmlResponse(
          renderTopicLessonHtml(student, roadmapRow, lessonRow, pageNum, isCompleted, { prevTopic, nextTopic, stats })
        );
      }

      if (request.method === "POST" && url.pathname === "/student/roadmap-lesson-complete") {
        const student = await getStudentSession(request, env);
        if (!student || !student.telegram_chat_id) {
          return new Response(null, { status: 302, headers: { Location: "/" } });
        }
        if (!env.DB) return new Response("Database missing", { status: 500 });
        await ensureStudentTable(env);

        const form = await request.formData();
        const roleSlug = String(form.get("role_slug") || "").trim().toLowerCase().slice(0, 80);
        const topicId = String(form.get("topic_id") || "").trim().slice(0, 24);
        const nextTopic = String(form.get("next_topic") || "").trim().slice(0, 24);
        if (!roleSlug || !topicId) {
          return new Response(null, { status: 302, headers: { Location: "/roadmaps" } });
        }

        const progRow = await env.DB.prepare("SELECT checked_json FROM roadmap_progress WHERE email = ? AND slug = ?")
          .bind(student.email, roleSlug)
          .first();
        let checked = [];
        try { checked = JSON.parse(progRow?.checked_json || "[]"); } catch {}
        if (!Array.isArray(checked)) checked = [];
        if (!checked.includes(topicId)) checked.push(topicId);

        const { timestamp } = getISTDate();
        await env.DB.prepare(
          `INSERT INTO roadmap_progress (email, slug, checked_json, updated_at_ist) VALUES (?, ?, ?, ?)
           ON CONFLICT(email, slug) DO UPDATE SET checked_json = excluded.checked_json, updated_at_ist = excluded.updated_at_ist`
        )
          .bind(student.email, roleSlug, JSON.stringify(checked.slice(0, 300)), timestamp)
          .run();

        await awardStudentXp(env, student, "roadmap_check", `${roleSlug}:${topicId}`, 15);
        await awardStudentXp(env, student, "lesson_read", `${roleSlug}:${topicId}:complete`, 10);

        if (nextTopic) {
          return new Response(null, {
            status: 302,
            headers: { Location: `/roadmaps/learn?role=${encodeURIComponent(roleSlug)}&topic=${encodeURIComponent(nextTopic)}` },
          });
        }
        return new Response(null, {
          status: 302,
          headers: { Location: `/roadmaps?role=${encodeURIComponent(roleSlug)}&done=${encodeURIComponent(topicId)}#topic-${encodeURIComponent(topicId)}` },
        });
      }

      if (request.method === "POST" && url.pathname === "/student/roadmap-progress") {
        const student = await getStudentSession(request, env);
        if (!student || !student.telegram_chat_id) {
          return Response.json({ error: "Unauthorized" }, { status: 401 });
        }
        const body = await request.json().catch(() => ({}));
        const slug = String(body.slug || "").trim().toLowerCase().slice(0, 80);
        const checked = Array.isArray(body.checked)
          ? body.checked.map((x) => String(x).slice(0, 24)).slice(0, 300)
          : [];
        if (!slug || !env.DB) return Response.json({ error: "Invalid request" }, { status: 400 });
        await ensureStudentTable(env);
        const { timestamp } = getISTDate();
        await env.DB.prepare(
          `INSERT INTO roadmap_progress (email, slug, checked_json, updated_at_ist) VALUES (?, ?, ?, ?)
           ON CONFLICT(email, slug) DO UPDATE SET checked_json = excluded.checked_json, updated_at_ist = excluded.updated_at_ist`
        )
          .bind(student.email, slug, JSON.stringify(checked), timestamp)
          .run();
        for (const tid of checked.slice(0, 15)) {
          await awardStudentXp(env, student, "roadmap_check", `${slug}:${tid}`, 15);
        }
        return Response.json({ ok: true, count: checked.length });
      }

      if (request.method === "POST" && url.pathname === "/student/roadmap-generate") {
        const student = await getStudentSession(request, env);
        if (!student || !student.telegram_chat_id) {
          return Response.json({ error: "Please sign in and verify Telegram first." }, { status: 401 });
        }
        const body = await request.json().catch(() => ({}));
        const rawRole = String(body.role || "").trim().slice(0, 60);
        const slug = rawRole.toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-+|-+$/g, "");
        if (slug.length < 3 || !env.DB) {
          return Response.json({ error: "Please enter a valid IT role title." }, { status: 400 });
        }
        await ensureStudentTable(env);

        // Cache hit -> 0 AI cost!
        const existing = await env.DB.prepare("SELECT slug FROM roadmaps WHERE slug = ?").bind(slug).first();
        if (existing) {
          return Response.json({ ok: true, slug, cached: true });
        }

        try {
          const generated = await callGeminiRoadmap(env, rawRole);
          const { timestamp } = getISTDate();
          await env.DB.prepare(
            `INSERT OR REPLACE INTO roadmaps (slug, sort_order, icon, title, subtitle, level, category, tools_json, content_json, updated_at_ist)
             VALUES (?, 50, ?, ?, ?, ?, ?, ?, ?, ?)`
          )
            .bind(
              slug,
              String(generated.icon || "🚀").slice(0, 8),
              String(generated.title || rawRole).slice(0, 80),
              String(generated.subtitle || "Structured Career Path").slice(0, 90),
              ["Beginner", "Intermediate", "Advanced"].includes(generated.level) ? generated.level : "Beginner",
              String(generated.category || "Web & Backend").slice(0, 40),
              JSON.stringify(Array.isArray(generated.tools) ? generated.tools.slice(0, 8) : []),
              JSON.stringify({ goal: generated.goal || "", phases: generated.phases || [] }),
              timestamp
            )
            .run();
          return Response.json({ ok: true, slug, cached: false });
        } catch (err) {
          return Response.json({ error: err instanceof Error ? err.message : String(err) }, { status: 502 });
        }
      }

      if (request.method === "POST" && url.pathname === "/student/delete") {
        const student = await getStudentSession(request, env);
        if (!student) {
          return new Response(null, { status: 302, headers: { Location: "/student" } });
        }
        if (env.DB) {
          await ensureStudentTable(env);
          await env.DB.prepare("DELETE FROM roadmap_progress WHERE email = ?").bind(student.email).run();
          await env.DB.prepare("DELETE FROM ats_history WHERE email = ?").bind(student.email).run();
          await env.DB.prepare("DELETE FROM xp_events WHERE email = ?").bind(student.email).run();
          await env.DB.prepare("DELETE FROM student_xp WHERE email = ?").bind(student.email).run();
          await env.DB.prepare("DELETE FROM mcq_attempts WHERE email = ?").bind(student.email).run();
          await env.DB.prepare("DELETE FROM tech_progress WHERE email = ?").bind(student.email).run();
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
