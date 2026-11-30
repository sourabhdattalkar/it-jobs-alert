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

const SCOPES = {
  ahm: { prefix: "jobs_", label: "Ahmedabad", switchCmd: "guj" },
  guj: { prefix: "gujarat_jobs_", label: "All Gujarat", switchCmd: "ahm" },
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

async function tgApi(token, method, payload) {
  const res = await fetch(`https://api.telegram.org/bot${token}/${method}`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(payload),
  });
  return res.json();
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
        { text: "📍 Ahmedabad Jobs", callback_data: "job:ahm:0" },
        { text: "🗺️ All Gujarat Jobs", callback_data: "job:guj:0" },
      ],
      [
        { text: "📊 Today Summary", callback_data: "today" },
        { text: "📋 All Ahmedabad Jobs", callback_data: "all:ahm" },
      ],
      [{ text: "📝 Feedback / Issue", callback_data: "feedback" }],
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

  const otherScope = SCOPES[scope].switchCmd;
  const otherLabel = SCOPES[otherScope].label;
  rows.push([
    { text: "📋 All Jobs", callback_data: `all:${scope}` },
    { text: `🗺️ ${otherLabel}`, callback_data: `job:${otherScope}:0` },
  ]);
  rows.push([
    { text: "🏠 Main Menu", callback_data: "menu" },
    { text: "📝 Feedback", callback_data: "feedback" },
  ]);
  return { inline_keyboard: rows };
}

async function sendMainMenu(token, chatId) {
  await tgApi(token, "sendMessage", {
    chat_id: chatId,
    text:
      "👋 Welcome to *IT Jobs Gujarat & Ahmedabad Bot*!\n\n" +
      "Select an option below or send a command:\n" +
      "• /jobs — Ahmedabad IT fresher jobs (0–2 yrs)\n" +
      "• /gujobs — All Gujarat IT fresher jobs (Surat, Rajkot, Gandhinagar, Ahmedabad)\n" +
      "• /today — Quick summary of all companies & links\n" +
      "• /all — Send all Ahmedabad job messages\n" +
      "• /feedback — Share feedback or report an issue",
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
    formatForTelegram(raw);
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
    text: `🚨 Sending all ${jobs.length} verified ${label} IT jobs (${fileData.dateLabel}):`,
  });
  for (let i = 0; i < jobs.length; i++) {
    const raw = jobs[i];
    const applyUrl = extractApplyUrl(raw);
    const payload = {
      chat_id: chatId,
      text: `[${i + 1}/${jobs.length}]\n\n` + formatForTelegram(raw),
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
      "\n\nTap /jobs (Ahmedabad) or /gujobs (All Gujarat) to browse with buttons.",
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

async function recordStats(env, fromUser, chatId, action) {
  if (!env.BOT_KV) return;
  try {
    const uid = String(fromUser?.id || chatId);
    const { date, timestamp } = getISTDate();
    const raw = await env.BOT_KV.get("stats:summary", "json");
    const stats = raw || { total_interactions: 0, users: {}, daily: {} };

    stats.total_interactions = (stats.total_interactions || 0) + 1;
    stats.users = stats.users || {};
    const existing = stats.users[uid] || {
      first_name: fromUser?.first_name || "",
      username: fromUser?.username || "",
      first_seen_ist: timestamp,
      last_seen_ist: timestamp,
      interactions: 0,
    };
    if (fromUser?.first_name) existing.first_name = fromUser.first_name;
    if (fromUser?.username) existing.username = fromUser.username;
    existing.last_seen_ist = timestamp;
    existing.interactions = (existing.interactions || 0) + 1;
    stats.users[uid] = existing;

    stats.daily = stats.daily || {};
    const day = stats.daily[date] || { unique_users: [], interactions: 0, actions: {} };
    if (!day.unique_users.includes(uid)) day.unique_users.push(uid);
    day.interactions = (day.interactions || 0) + 1;
    day.actions[action] = (day.actions[action] || 0) + 1;
    stats.daily[date] = day;

    await env.BOT_KV.put("stats:summary", JSON.stringify(stats));
  } catch (err) {
    console.error("Stats error:", err);
  }
}

async function saveAndNotifyFeedback(token, env, entry) {
  if (env.BOT_KV) {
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
    await tgApi(token, "sendMessage", { chat_id: id, text: alert });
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
        "Send /start anytime to view the main menu.",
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
  } else if (text.startsWith("/jobs") || text === "jobs") {
    await sendJobCard(token, env, chatId, "ahm", 0);
  } else if (text.startsWith("/all")) {
    await sendAllJobs(token, env, chatId, "ahm");
  } else if (text.startsWith("/today")) {
    await sendSummary(token, env, chatId);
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
  } else if (data === "today") {
    await sendSummary(token, env, chatId);
  } else if (data === "feedback") {
    await startFeedbackFlow(token, env, chatId);
  } else if (data.startsWith("job:")) {
    const [, scope, idxStr] = data.split(":");
    await sendJobCard(token, env, chatId, scope, Number(idxStr) || 0, msgId);
  } else if (data.startsWith("all:")) {
    const [, scope] = data.split(":");
    await sendAllJobs(token, env, chatId, scope || "ahm");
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

export default {
  async fetch(request, env, ctx) {
    try {
      const url = new URL(request.url);

      if (request.method === "GET" && url.pathname === "/health") {
        return Response.json({ ok: true, mode: "cloudflare-worker", kv: Boolean(env.BOT_KV) });
      }

      // Laptop-only admin stats endpoint (hidden from Telegram bot)
      if (request.method === "GET" && url.pathname === "/admin/stats") {
        const auth = request.headers.get("Authorization")?.replace("Bearer ", "") || url.searchParams.get("key");
        if (!(await verifyToken(auth, env.ADMIN_KEY))) {
          return Response.json({ error: "Unauthorized" }, { status: 401 });
        }
        if (!env.BOT_KV) {
          return Response.json({ error: "BOT_KV binding not configured" }, { status: 500 });
        }
        const stats = (await env.BOT_KV.get("stats:summary", "json")) || { total_interactions: 0, users: {}, daily: {} };
        const feedback = (await env.BOT_KV.get("feedback:list", "json")) || [];
        return Response.json({ stats, feedback });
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

      return new Response("IT Jobs Gujarat Bot Worker is running.", { status: 200 });
    } catch (err) {
      console.error(JSON.stringify({
        message: "unhandled worker error",
        error: err instanceof Error ? err.message : String(err),
      }));
      return Response.json({ error: "Internal server error" }, { status: 500 });
    }
  },
};
