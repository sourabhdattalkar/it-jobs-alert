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

function renderLoginHtml(nextPath = "/stats", errorMsg = "") {
  const safeNext = nextPath.startsWith("/") ? nextPath : "/stats";
  return `<!DOCTYPE html>
<html lang="en"><head><meta charset="UTF-8"><meta name="viewport" content="width=device-width,initial-scale=1">
<title>IT Jobs India Bot – Partner & Admin Login</title>
<style>
*{box-sizing:border-box;margin:0;padding:0}
body{min-height:100vh;display:flex;align-items:center;justify-content:center;
  background:radial-gradient(circle at top,#1e3a5f 0%,#0f172a 70%);font-family:'Segoe UI',sans-serif;padding:20px}
.card{background:#1e293b;border:1px solid #334155;border-radius:18px;padding:38px 34px;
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
  <form method="POST" action="/login">
    <input type="hidden" name="next" value="${escHtml(safeNext)}">
    <label for="u">Username</label>
    <input type="text" id="u" name="username" placeholder="Enter username" autocomplete="username" required>
    <label for="p">Password</label>
    <input type="password" id="p" name="password" placeholder="Enter password" autocomplete="current-password" required>
    <button type="submit">🔓 Sign In</button>
  </form>
  <div class="note">🔒 Private Partner &amp; Admin Portal · Accounts are provisioned by admin only.</div>
</div>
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

      // ── GET / — Partner & Admin Login Portal (NO Sign Up) ──────────────────
      if (request.method === "GET" && url.pathname === "/") {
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
        return new Response(renderLoginHtml(safeNext, errMsg), {
          status: 200,
          headers: { "Content-Type": "text/html;charset=UTF-8" },
        });
      }

      // ── POST /login — Verify username + password & set signed cookie ───────
      if (request.method === "POST" && url.pathname === "/login") {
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
          return new Response(renderLoginHtml(safeNext, "Invalid username or password. Access denied."), {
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
            "Set-Cookie": `itjobs_sess=${sessToken}; Path=/; HttpOnly; Secure; SameSite=Lax; Max-Age=86400`,
          },
        });
      }

      // ── GET /logout ────────────────────────────────────────────────────────
      if (request.method === "GET" && url.pathname === "/logout") {
        return new Response(null, {
          status: 302,
          headers: {
            Location: "/",
            "Set-Cookie": "itjobs_sess=; Path=/; HttpOnly; Secure; SameSite=Lax; Max-Age=0",
          },
        });
      }

      // ── /stats — Optimized, Uncluttered & Filterable Dashboard ───────────────
      if (request.method === "GET" && url.pathname === "/stats") {
        const session = await getAuthSession(request, url, env);
        if (!session) {
          return new Response(renderLoginHtml("/stats"), {
            status: 200,
            headers: { "Content-Type": "text/html;charset=UTF-8" },
          });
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
<style>
*{box-sizing:border-box;margin:0;padding:0}
body{background:#0f172a;color:#f1f5f9;font-family:'Segoe UI',sans-serif}
header{background:linear-gradient(90deg,#1e3a5f,#1e1b4b);padding:18px 28px;
  display:flex;align-items:center;justify-content:space-between;flex-wrap:wrap;gap:12px;border-bottom:1px solid #1e293b}
header h1{font-size:19px;font-weight:700}header span{font-size:12.5px;color:#94a3b8}
.container{max-width:1160px;margin:0 auto;padding:24px 18px}
.cards{display:grid;grid-template-columns:repeat(auto-fit,minmax(175px,1fr));gap:14px;margin-bottom:22px}
.card{background:#1e293b;border:1px solid #334155;border-radius:12px;padding:18px;text-align:center}
.card .num{font-size:32px;font-weight:800;color:#38bdf8}
.card .lbl{font-size:13px;color:#94a3b8;margin-top:5px}
.card .sub{font-size:11px;color:#64748b;margin-top:3px}
.filters{background:#1e293b;border:1px solid #334155;border-radius:12px;padding:14px 16px;margin-bottom:24px;
  display:flex;align-items:center;gap:12px;flex-wrap:wrap}
.filters label{font-size:12.5px;color:#cbd5e1;display:flex;align-items:center;gap:6px}
select,input[type=text],button.go{padding:7px 11px;border-radius:8px;border:1px solid #475569;background:#0f172a;color:#f1f5f9;font-size:13px}
input[type=text]{min-width:170px}
button.go{background:#2563eb;border-color:#2563eb;cursor:pointer;font-weight:600}
button.go:hover{background:#1d4ed8}
.reset-link{color:#94a3b8;font-size:12.5px;text-decoration:none;margin-left:auto}
.reset-link:hover{color:#f8fafc}
section{margin-bottom:28px}
h2{font-size:15.5px;font-weight:600;color:#e2e8f0;margin-bottom:12px;border-left:3px solid #3b82f6;padding-left:10px;
  display:flex;align-items:center;justify-content:space-between;flex-wrap:wrap;gap:8px}
h2 small{font-size:12px;color:#94a3b8;font-weight:400}
.chips{display:flex;flex-wrap:wrap;gap:10px}
.chip{background:#1e293b;border:1px solid #334155;border-radius:10px;padding:8px 13px;display:flex;align-items:center;gap:10px;font-size:13px}
.chip strong{background:#1d4ed8;color:#dbeafe;padding:2px 8px;border-radius:12px;font-size:12px}
.tbl-wrap{overflow-x:auto;border-radius:10px;border:1px solid #1e293b}
table{width:100%;border-collapse:collapse;font-size:13.5px}
th{background:#1e293b;color:#94a3b8;padding:10px 13px;text-align:left;font-weight:600}
td{padding:10px 13px;border-top:1px solid #1e293b;vertical-align:middle}
tr:hover td{background:#1e293b55}
.badge{background:#1d4ed8;color:#bfdbfe;padding:3px 10px;border-radius:20px;font-size:12px;font-weight:600}
.mini-pill{display:inline-block;background:#0f172a;border:1px solid #334155;color:#cbd5e1;padding:2px 8px;border-radius:6px;font-size:11.5px;margin:2px 3px 2px 0}
.pill{background:#0f172a;border:1px solid #334155;color:#cbd5e1;padding:6px 12px;border-radius:8px;font-size:12px;text-decoration:none;font-weight:600}
.pill.on{background:#065f46;border-color:#10b981;color:#d1fae5}
.user-tag{background:#312e81;color:#c7d2fe;padding:4px 10px;border-radius:14px;font-size:12px;font-weight:600}
.logout{background:#dc2626;color:#fff;padding:7px 14px;border-radius:8px;font-size:12.5px;font-weight:600;text-decoration:none}
.logout:hover{background:#b91c1c}
code{color:#93c5fd;font-size:12px}
</style></head><body>
<header>
  <h1>🤖 IT Jobs India Bot — Analytics <small style="font-size:12px;color:#34d399">(D1 Live)</small></h1>
  <div style="display:flex;align-items:center;gap:10px;flex-wrap:wrap">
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

      // ── /jobs-history (and /job-history) — protected date-wise jobs archive ──
      if (request.method === "GET" && (url.pathname === "/jobs-history" || url.pathname === "/job-history")) {
        const session = await getAuthSession(request, url, env);
        if (!session) {
          return new Response(renderLoginHtml("/jobs-history"), {
            status: 200,
            headers: { "Content-Type": "text/html;charset=UTF-8" },
          });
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
<style>
*{box-sizing:border-box;margin:0;padding:0}
body{background:#0f172a;color:#f1f5f9;font-family:'Segoe UI',sans-serif}
header{background:linear-gradient(90deg,#1e3a5f,#1e1b4b);padding:18px 28px;
  display:flex;align-items:center;justify-content:space-between;flex-wrap:wrap;gap:12px;border-bottom:1px solid #1e293b}
header h1{font-size:19px;font-weight:700}header span{font-size:12.5px;color:#94a3b8}
.container{max-width:1180px;margin:0 auto;padding:24px 18px}
.cards{display:grid;grid-template-columns:repeat(auto-fit,minmax(170px,1fr));gap:16px;margin-bottom:24px}
.card{background:#1e293b;border:1px solid #334155;border-radius:12px;padding:18px;text-align:center}
.card .num{font-size:32px;font-weight:800;color:#38bdf8}
.card .lbl{font-size:13px;color:#94a3b8;margin-top:4px}
.filters{background:#1e293b;border:1px solid #334155;border-radius:10px;padding:14px 18px;margin-bottom:24px;
  display:flex;align-items:center;gap:14px;flex-wrap:wrap}
select,button.go{padding:8px 12px;border-radius:8px;border:1px solid #475569;background:#0f172a;color:#f1f5f9;font-size:13.5px}
button.go{background:#2563eb;border-color:#2563eb;cursor:pointer;font-weight:600}
section{margin-bottom:30px}
h2{font-size:16px;font-weight:600;color:#cbd5e1;margin-bottom:12px;border-left:3px solid #3b82f6;padding-left:10px}
.tbl-wrap{overflow-x:auto;border-radius:10px;border:1px solid #1e293b}
table{width:100%;border-collapse:collapse;font-size:13.5px}
th{background:#1e293b;color:#94a3b8;padding:10px 14px;text-align:left;font-weight:600}
td{padding:10px 14px;border-top:1px solid #1e293b;vertical-align:top}
tr:hover td{background:#1e293b55}
.pill{background:#0f172a;border:1px solid #334155;color:#cbd5e1;padding:6px 12px;border-radius:8px;font-size:12px;text-decoration:none;font-weight:600}
.user-tag{background:#312e81;color:#c7d2fe;padding:4px 10px;border-radius:14px;font-size:12px;font-weight:600}
.logout{background:#dc2626;color:#fff;padding:7px 14px;border-radius:8px;font-size:12.5px;font-weight:600;text-decoration:none}
.btn-link{display:inline-block;background:#1d4ed8;color:#fff;padding:4px 10px;border-radius:6px;font-size:12px;text-decoration:none;margin-bottom:4px}
.btn-link:hover{background:#2563eb}
.tag{padding:3px 9px;border-radius:16px;font-size:11.5px;font-weight:600;white-space:nowrap}
.tag.new{background:#065f46;color:#a7f3d0}
.tag.rep{background:#78350f;color:#fde68a}
.errbox{background:#1e293b;border:1px solid #475569;border-radius:10px;padding:24px;text-align:center;color:#94a3b8}
</style></head><body>
<header>
  <h1>📋 IT Jobs India Bot — Date-wise Jobs History</h1>
  <div style="display:flex;align-items:center;gap:10px;flex-wrap:wrap">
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
      // ────────────────────────────────────────────────────────────────────────

      return new Response("IT Jobs India Bot Worker is running.", { status: 200 });
    } catch (err) {
      console.error(JSON.stringify({
        message: "unhandled worker error",
        error: err instanceof Error ? err.message : String(err),
      }));
      return Response.json({ error: "Internal server error" }, { status: 500 });
    }
  },
};
