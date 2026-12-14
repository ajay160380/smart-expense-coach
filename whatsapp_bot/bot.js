require('dotenv').config({ path: '../.env' });
const { default: makeWASocket, DisconnectReason, downloadMediaMessage, fetchLatestWaWebVersion, fetchLatestBaileysVersion, Browsers } = require('@whiskeysockets/baileys');
const pino = require('pino');
const { Pool } = require('pg');
const express = require('express');
const cron = require('node-cron');
const crypto = require('crypto');
const QRCodeGen = require('qrcode-terminal/vendor/QRCode');
const QRErrorCorrectLevel = require('qrcode-terminal/vendor/QRCode/QRErrorCorrectLevel');
const usePostgresAuthState = require('./postgresAuthState');

const DAILY_TIP_SECRET = process.env.DAILY_TIP_SECRET;
const INTERNAL_BOT_SECRET = process.env.INTERNAL_BOT_SECRET;

if (!DAILY_TIP_SECRET) {
    console.error("FATAL: DAILY_TIP_SECRET environment variable is missing.");
    process.exit(1);
}
if (!INTERNAL_BOT_SECRET) {
    console.error("FATAL: INTERNAL_BOT_SECRET environment variable is missing.");
    process.exit(1);
}
if (!process.env.DATABASE_URL) {
    console.error("FATAL: DATABASE_URL environment variable is missing.");
    process.exit(1);
}

const PORT = process.env.PORT || 10000;
const BOT_LISTEN_PORT = Number(process.env.BOT_PORT || (process.env.DJANGO_API_BASE ? process.env.PORT : 3001)) || 3001;
const BOT_LISTEN_HOST = process.env.HOST || '127.0.0.1';
const PUBLIC_API_URL = process.env.PUBLIC_APP_URL || process.env.RENDER_EXTERNAL_URL || 'https://expense-coach-prxm.onrender.com';

let cachedWorkingBaseUrl = null;

// Prioritize ultra-fast local loopback (2ms) / Docker service URL over slow public URLs
const DJANGO_URL_CANDIDATES = [...new Set([
    process.env.DJANGO_URL,
    process.env.DJANGO_API_BASE,
    `http://127.0.0.1:${PORT}`,
    'http://127.0.0.1:10000',
    'http://127.0.0.1:8000',
    PUBLIC_API_URL
].filter(Boolean))];

function safeTimingEqual(a, b) {
    const ba = Buffer.from(String(a || ''));
    const bb = Buffer.from(String(b || ''));
    if (ba.length === 0 || ba.length !== bb.length) return false;
    return crypto.timingSafeEqual(ba, bb);
}

async function callDjangoApi(endpoint, options = {}) {
    let lastError = null;
    const mergedHeaders = {
        'Content-Type': 'application/json',
        'X-Internal-Secret': INTERNAL_BOT_SECRET,
        ...(options.headers || {})
    };

    const candidates = cachedWorkingBaseUrl
        ? [cachedWorkingBaseUrl, ...DJANGO_URL_CANDIDATES.filter(u => u !== cachedWorkingBaseUrl)]
        : DJANGO_URL_CANDIDATES;

    for (const baseUrl of candidates) {
        let timeout = null;
        try {
            const cleanBase = baseUrl.replace(/\/+$/, '');
            const cleanEndpoint = '/' + endpoint.replace(/^\/+/, '');
            const targetUrl = `${cleanBase}${cleanEndpoint}`;

            const controller = new AbortController();
            const isImage = options.body && (typeof options.body === 'string' && options.body.includes('image_base64'));
            const isAudio = options.body && (typeof options.body === 'string' && options.body.includes('audio_base64'));
            const timeoutMs = isImage ? 60000 : (isAudio ? 30000 : (baseUrl.includes('127.0.0.1') ? 15000 : 25000));
            timeout = setTimeout(() => controller.abort(), timeoutMs);

            const response = await fetch(targetUrl, {
                ...options,
                headers: mergedHeaders,
                signal: controller.signal
            });

            const contentType = response.headers.get('content-type') || '';
            if (!contentType.includes('application/json')) {
                const text = await response.text();
                throw new Error(`Non-JSON response (HTTP ${response.status}): ${text.slice(0, 120)}`);
            }

            const data = await response.json();
            cachedWorkingBaseUrl = baseUrl;
            return data;
        } catch (err) {
            lastError = err;
            if (cachedWorkingBaseUrl === baseUrl) {
                cachedWorkingBaseUrl = null;
            }
            console.warn(`[API Candidate] ${baseUrl} failed: ${err.message}. Trying next candidate...`);
        } finally {
            if (timeout) clearTimeout(timeout);
        }
    }
    throw lastError || new Error(`All Django API candidates failed for ${endpoint}`);
}

const pool = new Pool({
    connectionString: process.env.DATABASE_URL,
    ssl: process.env.DATABASE_URL.includes('localhost') || process.env.DATABASE_URL.includes('127.0.0.1')
        ? false
        : { rejectUnauthorized: false }
});

pool.on('error', (err) => {
    console.error('PostgreSQL pool idle client error:', err.message);
});

const allowedAdmins = new Set([
    "917905398965",
    "7905398965",
    "917379053923",
    "260391116484637",
    ...(process.env.MY_WHATSAPP_NUMBER ? [process.env.MY_WHATSAPP_NUMBER] : []),
    ...(process.env.ADMIN_PHONES ? process.env.ADMIN_PHONES.split(',') : []),
].map(s => String(s).split('@')[0].split(':')[0].replace(/\D/g, '')).filter(Boolean));

let currentSessionName = 'baileys_session';
let globalSock = null;
let isConnecting = false;
let isBotConnected = false;
let reconnectAttempts = 0;
let latestQR = null;
const MAX_RECONNECT_ATTEMPTS = 10;
const BASE_RECONNECT_DELAY = 5000;
const CONFLICT_RECONNECT_DELAY = 30000;

async function getNextAvailableSession(failedSessionName = null) {
    try {
        const res = await pool.query("SELECT DISTINCT session_name FROM baileys_auth WHERE session_name LIKE 'baileys_session_%' OR session_name = 'baileys_session'");
        let availableSessions = res.rows.map(r => r.session_name);
        if (failedSessionName) {
            availableSessions = availableSessions.filter(s => s !== failedSessionName);
        }
        availableSessions.sort();
        if (availableSessions.length > 0) {
            return availableSessions[0];
        }
    } catch (err) {
        console.error("Error fetching sessions from DB:", err);
    }
    return null;
}

// ── Helper: Normalize JID ──
function normalizeJid(jid) {
    if (!jid) return '';
    const s = String(jid).trim();
    if (s.includes('@')) {
        const [userPart, serverPart] = s.split('@');
        const cleanUser = userPart.split(':')[0].replace(/[^0-9]/g, '');
        return `${cleanUser}@${serverPart}`;
    }
    const clean = s.split(':')[0].replace(/[^0-9]/g, '');
    if (!clean) return '';
    // Baileys multi-device LID IDs are >12 digits and do not use @s.whatsapp.net
    return clean.length > 13 ? `${clean}@lid` : `${clean}@s.whatsapp.net`;
}

// ── Helper: Detect APK / App Download Requests (excluding CSV/PDF report exports) ──
function isApkDownloadRequest(text) {
    if (!text || typeof text !== 'string') return false;
    const t = text.trim().toLowerCase();

    // Never intercept export/report requests as APK download requests
    if (/\b(pdf|csv|excel|sheet|statement|report|summary|hisab|kharcha|expense|expenses)\b/i.test(t)) {
        return false;
    }

    const exactMatches = [
        'apk', 'app', 'download', 'app link', 'apk link', 'download app', 'download apk',
        'app download', 'apk download', 'app link please', 'apk link please',
        'application', 'download link', 'app download link', 'apk download link',
        'get app', 'get apk', 'app bhej do', 'apk bhej do', 'app bhejo', 'apk bhejo'
    ];
    if (exactMatches.includes(t)) return true;

    if (t.startsWith('link ') && /\d+/.test(t)) {
        return false;
    }

    const hasApk = /\bapk\b/i.test(t);
    const hasApp = /\b(app|application|applicaion)\b/i.test(t);
    const hasDownload = /\b(download|dawnload|downlod|install|insttall)\b/i.test(t);
    const hasLink = /\b(link|linck)\b/i.test(t);
    const hasRequestVerb = /\b(bhejo|bhej|do|de|dedo|chahiye|mang|mange|send|kahan|kaise|milega|karo)\b/i.test(t);
    const hasDigits = /\d+/.test(t);

    if (hasApk && (hasLink || hasDownload || hasRequestVerb || !hasDigits)) {
        return true;
    }
    if (hasApp && (hasDownload || hasLink || (hasRequestVerb && !hasDigits))) {
        return true;
    }
    if (hasDownload && !hasDigits) {
        return true;
    }
    return false;
}

function renderLocalQrSvg(qrData) {
    const qr = new QRCodeGen(0, QRErrorCorrectLevel.M);
    qr.addData(qrData);
    qr.make();
    const count = qr.getModuleCount();
    const cell = 6;
    const margin = 16;
    const size = count * cell + margin * 2;
    let rects = '';
    for (let r = 0; r < count; r++) {
        for (let c = 0; c < count; c++) {
            if (qr.isDark(r, c)) {
                rects += `<rect x="${margin + c * cell}" y="${margin + r * cell}" width="${cell}" height="${cell}" fill="#0B0F19"/>`;
            }
        }
    }
    return `<svg xmlns="http://www.w3.org/2000/svg" width="300" height="300" viewBox="0 0 ${size} ${size}" shape-rendering="crispEdges"><rect width="${size}" height="${size}" fill="#FFFFFF"/>${rects}</svg>`;
}

// ── Helper: Safe Reply ──
async function safeReply(jid, text, quotedMsg = null) {
    if (!globalSock) throw new Error("WhatsApp socket not ready");
    const targetJid = normalizeJid(jid) || jid;
    try {
        await globalSock.sendPresenceUpdate('paused', targetJid);
    } catch (e) {}
    try {
        const options = quotedMsg ? { quoted: quotedMsg } : undefined;
        await globalSock.sendMessage(targetJid, { text }, options);
    } catch (e) {
        console.warn('⚠️ Failed to send message (possibly invalid quote), retrying without quote:', e.message);
        try {
            await globalSock.sendMessage(targetJid, { text });
        } catch (e2) {
            console.error(`❌ Failed to send message to ${targetJid}:`, e2.message);
            throw e2;
        }
    }
}

// ── Helper: Interactive Tap-to-Respond WhatsApp Polls ──
const sentPolls = new Map();

function pruneSentPolls() {
    const cutoff = Date.now() - 30 * 60 * 1000;
    for (const [k, v] of sentPolls.entries()) {
        if (v.createdAt < cutoff) sentPolls.delete(k);
    }
    while (sentPolls.size > 300) {
        const firstKey = sentPolls.keys().next().value;
        if (!firstKey) break;
        sentPolls.delete(firstKey);
    }
}

async function sendInteractivePoll(sock, remoteJid, pollSpec, meta = {}) {
    const targetJid = normalizeJid(remoteJid) || remoteJid;
    const options = pollSpec.options.slice(0, 12).map(String);
    const sentPoll = await sock.sendMessage(targetJid, {
        poll: {
            name: String(pollSpec.question || 'Tap an option:'),
            values: options,
            selectableCount: 1,
        }
    });
    if (sentPoll?.key?.id) {
        pruneSentPolls();
        sentPolls.set(sentPoll.key.id, {
            msg: sentPoll,
            options,
            remoteJid,
            phone: meta.phone || '',
            pushName: meta.pushName || 'Friend',
            actionMap: pollSpec.map || {},
            handled: false,
            createdAt: Date.now(),
        });
    }
}

function resolveSelectedPollOption(optionsList, pollUpdates) {
    const hashToOption = new Map();
    for (const optText of (optionsList || [])) {
        const hex = crypto.createHash('sha256').update(String(optText), 'utf8').digest('hex');
        hashToOption.set(hex, String(optText));
    }
    for (const upd of (pollUpdates || [])) {
        const selected = upd?.vote?.selectedOptions || [];
        for (const rawOpt of selected) {
            const hex = Buffer.from(rawOpt).toString('hex');
            if (hashToOption.has(hex)) {
                return hashToOption.get(hex);
            }
        }
    }
    return null;
}

async function dispatchPollChoice(sock, remoteJid, phone, pushName, mappedText, msgId) {
    try {
        const data = await callDjangoApi('/api/voice-expense/', {
            method: 'POST',
            body: JSON.stringify({
                phone,
                text: mappedText,
                name: pushName,
                message_id: msgId,
                sender_id: remoteJid || phone,
            })
        });
        if (data.message && !data.silent) {
            await safeReply(remoteJid, data.message);
        }
        if (data.poll && Array.isArray(data.poll.options) && data.poll.options.length >= 2) {
            await sendInteractivePoll(sock, remoteJid, data.poll, { phone, pushName }).catch(() => {});
        }
    } catch (err) {
        console.error('❌ Error processing poll choice:', err.message || err);
        await safeReply(remoteJid, '⚠️ Server was temporarily busy, please try tapping again.').catch(() => {});
    }
}

async function startBot(sessionName = null) {
    if (isConnecting) {
        console.log('⏳ Already connecting, skipping duplicate startBot call...');
        return;
    }
    isConnecting = true;

    try {
        if (!sessionName) {
            sessionName = await getNextAvailableSession(null) || 'baileys_session';
        }
        currentSessionName = sessionName;
        console.log(`🔄 Starting WhatsApp Bot (Baileys) with session: ${currentSessionName}... (attempt ${reconnectAttempts + 1})`);

        const { state, saveCreds, clearSession } = await usePostgresAuthState(pool, currentSessionName);

        if (globalSock) {
            try {
                globalSock.ev.removeAllListeners();
                globalSock.ws?.close();
            } catch (e) {}
            globalSock = null;
            isBotConnected = false;
        }

        let waVersion;
        try {
            const fetched = await Promise.race([
                (typeof fetchLatestWaWebVersion === 'function' ? fetchLatestWaWebVersion({}) : fetchLatestBaileysVersion()),
                new Promise((_, reject) => setTimeout(() => reject(new Error('WA version fetch timeout')), 6000))
            ]);
            if (fetched?.version && fetched.isLatest !== false) {
                waVersion = fetched.version;
                console.log(`📡 Using live WA Web version: ${waVersion.join('.')}`);
            } else if (typeof fetchLatestBaileysVersion === 'function') {
                const fb = await fetchLatestBaileysVersion();
                if (fb?.version) {
                    waVersion = fb.version;
                    console.log(`📡 Using fallback WA Web version: ${waVersion.join('.')}`);
                }
            }
        } catch (vErr) {
            console.warn('⚠️ Could not fetch latest WA version, using default:', vErr.message);
        }

        const sock = makeWASocket({
            ...(waVersion ? { version: waVersion } : {}),
            auth: state,
            logger: pino({ level: 'silent' }),
            browser: Browsers.ubuntu('Chrome'),
            keepAliveIntervalMs: 25000,
            connectTimeoutMs: 60000,
            defaultQueryTimeoutMs: 60000,
            retryRequestDelayMs: 2000,
            syncFullHistory: false,
            markOnlineOnConnect: false,
            generateHighQualityLinkPreview: false,
            getMessage: async (key) => {
                const entry = sentPolls.get(key?.id);
                return entry?.msg?.message || undefined;
            },
        });
        globalSock = sock;

        sock.ev.on('creds.update', saveCreds);

        sock.ev.on('connection.update', async (update) => {
            try {
                const { connection, lastDisconnect, qr } = update;

                if (qr) {
                    const nextSession = await getNextAvailableSession(currentSessionName);
                    if (nextSession) {
                        console.log(`⚠️ Session ${currentSessionName} requires QR login. Deleting it and falling back to: ${nextSession}`);
                        await clearSession().catch(() => {});
                        setTimeout(() => startBot(nextSession).catch(() => {}), 500);
                    } else {
                        console.log(`\n📌 QR Code updated. Scan securely via authenticated staff panel: /qr/\n`);
                        latestQR = qr;
                    }
                    return;
                }

                if (connection === 'close') {
                    isBotConnected = false;
                    const statusCode = lastDisconnect?.error?.output?.statusCode;
                    const shouldReconnect = statusCode !== DisconnectReason.loggedOut;
                    const isConflict = statusCode === 440 || lastDisconnect?.error?.data?.tag === 'conflict';

                    console.log(`❌ Connection closed (statusCode: ${statusCode}, conflict: ${isConflict}), reconnecting: ${shouldReconnect}`);

                    if (!shouldReconnect) {
                        console.log(`🗑️ Logged out from ${currentSessionName}. Clearing session...`);
                        await clearSession().catch(() => {});
                        reconnectAttempts = 0;

                        const nextSession = await getNextAvailableSession(currentSessionName);
                        const fallbackName = nextSession || 'baileys_session';
                        console.log(`🔄 Initializing clean session (${fallbackName}) so /qr stays active...`);
                        setTimeout(() => startBot(fallbackName).catch(() => {}), 3000);
                    } else {
                        reconnectAttempts++;
                        if (reconnectAttempts > MAX_RECONNECT_ATTEMPTS) {
                            console.log(`🚨 Max reconnect attempts (${MAX_RECONNECT_ATTEMPTS}) reached. Waiting 2 minutes...`);
                            reconnectAttempts = 0;
                            setTimeout(() => startBot(currentSessionName).catch(() => {}), 120000);
                            return;
                        }
                        const delay = isConflict ? CONFLICT_RECONNECT_DELAY : Math.min(BASE_RECONNECT_DELAY * reconnectAttempts, 60000);
                        console.log(`⏳ Reconnecting in ${delay / 1000}s... (attempt ${reconnectAttempts}/${MAX_RECONNECT_ATTEMPTS})`);
                        setTimeout(() => startBot(currentSessionName).catch(() => {}), delay);
                    }
                } else if (connection === 'open') {
                    isBotConnected = true;
                    reconnectAttempts = 0;
                    latestQR = null;
                    console.log(`✅ WhatsApp Bot is ready and connected using ${currentSessionName}!`);
                }
            } catch (err) {
                console.error('Unhandled connection.update error:', err.message);
            }
        });

        sock.ev.on('messages.upsert', async (m) => {
            const nowSec = Math.floor(Date.now() / 1000);
            for (const msg of (m.messages || [])) {
                const msgTs = Number(msg?.messageTimestamp || 0);
                if (m.type && m.type !== 'notify' && (nowSec - msgTs > 120)) continue;
                await handleIncomingMessage(sock, msg).catch(err => {
                    console.error('❌ Unhandled message handler error:', err.message);
                });
            }
        });

        sock.ev.on('messages.update', async (updates) => {
            for (const { key, update } of (updates || [])) {
                if (!update?.pollUpdates || !key?.id) continue;
                const entry = sentPolls.get(key.id);
                if (!entry || entry.handled) continue;
                try {
                    const chosenName = resolveSelectedPollOption(entry.options, update.pollUpdates);
                    if (!chosenName) continue;
                    entry.handled = true;
                    const mappedText = entry.actionMap[chosenName] || chosenName;
                    await dispatchPollChoice(sock, entry.remoteJid, entry.phone, entry.pushName, mappedText, `poll_${key.id}_${Date.now()}`);
                } catch (pollErr) {
                    console.error('⚠️ Poll vote handling error:', pollErr.message || pollErr);
                }
            }
        });
    } catch (err) {
        console.error('❌ startBot initialization error:', err.message);
        const delay = Math.min(BASE_RECONNECT_DELAY * (reconnectAttempts + 1), 60000);
        reconnectAttempts++;
        setTimeout(() => startBot(sessionName).catch(() => {}), delay);
    } finally {
        isConnecting = false;
    }
}

async function handleIncomingMessage(sock, msg) {
    if (!msg.message || msg.key.fromMe || !msg.key.remoteJid || msg.key.remoteJid.includes('@g.us') || msg.key.remoteJid === 'status@broadcast' || msg.key.remoteJid.includes('@newsletter')) {
        return;
    }

    const innerMsg = msg.message?.ephemeralMessage?.message || msg.message?.viewOnceMessage?.message || msg.message?.viewOnceMessageV2?.message || msg.message;
    const text = (innerMsg?.conversation || innerMsg?.extendedTextMessage?.text || innerMsg?.imageMessage?.caption || '').trim();
    const audioMsg = innerMsg?.audioMessage;
    const imageMsg = innerMsg?.imageMessage || (innerMsg?.documentMessage?.mimetype?.startsWith('image/') ? innerMsg.documentMessage : null);

    if (!text && !audioMsg && !imageMsg) return;

    const remoteJid = msg.key.remoteJid;
    const phone = remoteJid.split('@')[0].split(':')[0];
    const cleanSenderDigits = phone.replace(/\D/g, '');
    const pushName = msg.pushName || "User";
    const maskedPhone = phone.length >= 7 ? `${phone.slice(0, 3)}***${phone.slice(-3)}` : '***';
    console.log(`📩 Received ${audioMsg ? 'voice note' : (imageMsg ? 'bill/receipt photo' : 'message')} from ${maskedPhone} (${pushName})`);

    try {
        await sock.readMessages([msg.key]);
        await sock.sendPresenceUpdate(audioMsg ? 'recording' : 'composing', remoteJid);
    } catch (e) {}

    let audioBase64 = null;
    if (audioMsg) {
        try {
            const buffer = await downloadMediaMessage(msg, 'buffer', {}, { logger: pino({ level: 'silent' }) });
            audioBase64 = buffer.toString('base64');
        } catch (err) {
            console.error('❌ Failed to download audio media:', err);
            await safeReply(remoteJid, '⚠️ Voice note download nahi ho paya. Kripya dobara boliye ya type karke bhejiye! 😊', msg).catch(() => {});
            return;
        }
    }

    let imageBase64 = null;
    if (imageMsg) {
        try {
            sock.sendPresenceUpdate('composing', remoteJid).catch(() => {});
            const [buffer] = await Promise.all([
                downloadMediaMessage(msg, 'buffer', {}, { logger: pino({ level: 'silent' }) }),
                safeReply(remoteJid, '⏳ Analyzing your photo/bill... 📸', msg).catch(() => {})
            ]);
            imageBase64 = buffer.toString('base64');
        } catch (err) {
            console.error('❌ Failed to download image media:', err);
            await safeReply(remoteJid, '⚠️ Bill photo download nahi ho paya. Kripya dobara bhej kar dekhein! 📸', msg).catch(() => {});
            return;
        }
    }

    const lowerBody = text.toLowerCase();
    const isAllowedAdmin = Boolean(cleanSenderDigits && allowedAdmins.has(cleanSenderDigits));

    if (isAllowedAdmin && (lowerBody.includes('!admin_help') || lowerBody.includes('!help_admin') || lowerBody.includes('kaise bheju'))) {
        const helpText = `👑 *Admin Commands Guide*\n\n1️⃣ *App Push Notification*\n\`!push 1\` se lekar \`!push 6\`\n\n2️⃣ *Custom Push*\n\`!custom_push Title | Message\`\n\n3️⃣ *Broadcast*\n\`!broadcast Hello sabhi ko!\`\n\n4️⃣ *Update Broadcast*\n\`!broadcast_update [Message]\`\n\n5️⃣ *Daily Tips Trigger*\n\`!trigger_morning [force]\` / \`!goodmorning\`\n\`!trigger_night [force]\` / \`!goodnight\``;
        await safeReply(remoteJid, helpText, msg).catch(() => {});
        return;
    }

    if (isAllowedAdmin && (lowerBody.startsWith('!goodnight') || lowerBody.startsWith('!good night') || lowerBody.startsWith('!trigger_night') || lowerBody.startsWith('!goodmorning') || lowerBody.startsWith('!good morning') || lowerBody.startsWith('!trigger_morning'))) {
        const tipType = lowerBody.includes('night') ? 'night' : 'morning';
        const tipLabel = tipType === 'night' ? 'Night' : 'Morning';
        const tipEmoji = tipType === 'night' ? '🌙' : '☀️';
        const isForce = lowerBody.includes('force');

        await safeReply(remoteJid, `⏳ Fetching and triggering ${tipLabel} Tips manually${isForce ? ' (FORCE mode)' : ''}...`, msg).catch(() => {});
        try {
            const data = await callDjangoApi('/api/trigger-daily-tips/', {
                method: 'POST',
                body: JSON.stringify({ secret: DAILY_TIP_SECRET, type: tipType, force: isForce })
            });

            if (data.tips && data.tips.length > 0) {
                await safeReply(remoteJid, `${tipEmoji} Found ${data.tips.length} tips. Sending now...`, msg).catch(() => {});
                for (const tip of data.tips) {
                    try {
                        const targetJid = normalizeJid(tip.whatsapp_number);
                        if (!targetJid) continue;
                        await safeReply(targetJid, tip.message);
                        await callDjangoApi('/api/confirm-tip-sent/', {
                            method: 'POST',
                            body: JSON.stringify({ secret: DAILY_TIP_SECRET, user_id: tip.user_id, type: tipType })
                        }).catch(() => {});
                        await new Promise(r => setTimeout(r, 4000));
                    } catch (e) {
                        console.warn(`Failed to send to ${tip.whatsapp_number}:`, e.message);
                    }
                }
                await safeReply(remoteJid, `✅ ${tipLabel} tips manual broadcast complete!`, msg).catch(() => {});
            } else {
                await safeReply(remoteJid, `${tipEmoji} No ${tipType} tips to send today.`, msg).catch(() => {});
            }
        } catch (err) {
            await safeReply(remoteJid, `❌ Failed to trigger ${tipType} tips: ${err.message}`, msg).catch(() => {});
        }
        return;
    }

    if (isAllowedAdmin && (lowerBody.startsWith('!broadcast ') || lowerBody.startsWith('!broadcast_update'))) {
        const isUpdate = lowerBody.startsWith('!broadcast_update');
        const downloadLink = "https://github.com/ajay160380/smart-expense-coach/releases/latest/download/ExpenseTracker.apk";
        const defaultUpdateMsg = `🚀 *Expense Tracker - Update Available!*\n\n✨ *What's New:*\n• Smart Notepad\n• Refreshed Branding\n\n📲 *Download Now:* ${downloadLink}`;
        const customMessage = isUpdate
            ? (text.replace(/^!broadcast_update/i, '').trim() || defaultUpdateMsg)
            : text.replace(/^!broadcast /i, '').trim();
        if (!customMessage) return;

        try {
            const result = await pool.query("SELECT DISTINCT phone_number FROM tracker_userprofile WHERE phone_number ~ '^[0-9]{10,15}$'");
            const numbers = result.rows.map(r => {
                const d = String(r.phone_number).replace(/\D/g, '');
                return d.length === 10 ? `91${d}` : d;
            });
            await safeReply(remoteJid, `✅ Starting ${isUpdate ? 'Update ' : ''}Broadcast to ${numbers.length} users...`, msg).catch(() => {});

            let successCount = 0;
            for (const number of numbers) {
                try {
                    const targetJid = normalizeJid(number);
                    if (!targetJid) continue;
                    await safeReply(targetJid, customMessage);
                    successCount++;
                    await new Promise(r => setTimeout(r, 3000));
                } catch (e) {}
            }
            await safeReply(remoteJid, `🎉 Broadcast complete! Sent to ${successCount}/${numbers.length} users.`, msg).catch(() => {});
        } catch (e) {
            await safeReply(remoteJid, "❌ DB error during broadcast.", msg).catch(() => {});
        }
        return;
    }

    if (isAllowedAdmin && (lowerBody.startsWith('!push ') || lowerBody.startsWith('!custom_push '))) {
        let title = "🔔 Notification";
        let body = "Update";
        if (lowerBody.startsWith('!push ')) {
            const optionMatch = text.match(/^!push\s+(\d+)/i);
            const option = optionMatch ? optionMatch[1] : null;
            const pushMessages = {
                '1': { title: "🚀 Keep tracking!", body: "Don't forget to add your recent expenses! 💰" },
                '2': { title: "💡 Tip of the day!", body: "Small savings everyday make a big difference! 📊" },
                '3': { title: "☕ Coffee Time?", body: "Did you buy tea or coffee? Add it! 📝" },
                '4': { title: "💸 Wallet Check", body: "Review your daily spending. 💸" },
                '5': { title: "📊 Financial Fitness", body: "Log your expenses today! 💪" },
                '6': { title: "☀️ Good Morning!", body: "Start your day off right by logging your first expense! ☕" }
            };
            const selected = pushMessages[option];
            if (!selected) {
                await safeReply(remoteJid, "❌ Invalid option.", msg).catch(() => {});
                return;
            }
            title = selected.title;
            body = selected.body;
        } else {
            const content = text.replace(/^!custom_push /i, '').trim();
            const parts = content.split('|');
            if (parts.length >= 2) {
                title = parts[0].trim();
                body = parts.slice(1).join('|').trim();
            } else {
                body = content;
            }
        }

        const adminPushSecret = process.env.ADMIN_PUSH_SECRET;
        if (!adminPushSecret) {
            await safeReply(remoteJid, "❌ ADMIN_PUSH_SECRET is not configured on the bot.", msg).catch(() => {});
            return;
        }

        try {
            await safeReply(remoteJid, `⏳ Sending Push: *${title}*...`, msg).catch(() => {});
            const data = await callDjangoApi('/api/send-admin-push/', {
                method: 'POST',
                body: JSON.stringify({ secret: adminPushSecret, title, body })
            });
            if (data.status === 'success') {
                await safeReply(remoteJid, `✅ Push successfully broadcasted!`, msg).catch(() => {});
            } else {
                await safeReply(remoteJid, `❌ Failed to send push: ${data.message}`, msg).catch(() => {});
            }
        } catch (err) {
            await safeReply(remoteJid, `❌ Error triggering push: ${err.message}`, msg).catch(() => {});
        }
        return;
    }

    if (isApkDownloadRequest(text)) {
        const apkMessage = `📱 *Expense Tracker (PaisaMitra) Android App* 🚀\n\n` +
            `You can download the official latest Android App from the links below:\n\n` +
            `📥 *Official Download Page:*\n${PUBLIC_API_URL}/download-apk/\n\n` +
            `⚡ *Direct Fast CDN Download:*\nhttps://github.com/ajay160380/smart-expense-coach/releases/latest/download/ExpenseTracker.apk\n\n` +
            `✨ *Key Features:*\n` +
            `• Instant Voice & Text expense tracking\n` +
            `• AI Natural Language expense categorization\n` +
            `• Real-time budget alerts & Home screen widgets\n\n` +
            `💡 *How to Install:*\n` +
            `1️⃣ Tap the download link above to get the APK file.\n` +
            `2️⃣ Open the file from notifications or your Downloads folder.\n` +
            `3️⃣ Tap *Install* (enable "Allow from this source" if prompted).\n` +
            `4️⃣ Open the app and log in with your WhatsApp number! 😊`;

        await safeReply(remoteJid, apkMessage, msg).catch(() => {});
        return;
    }

    try {
        const data = await callDjangoApi('/api/voice-expense/', {
            method: 'POST',
            body: JSON.stringify({
                phone,
                text: text || '',
                audio_base64: audioBase64,
                audio_format: '.ogg',
                image_base64: imageBase64,
                image_format: '.jpg',
                name: pushName,
                message_id: msg.key?.id || '',
                sender_id: remoteJid || phone
            })
        });

        if (data.media) {
            const mediaBuffer = Buffer.from(data.media.base64, 'base64');
            const mimetype = data.media.mimetype || 'application/pdf';
            const targetJid = normalizeJid(remoteJid);
            await sock.sendMessage(targetJid, {
                document: mediaBuffer,
                mimetype,
                fileName: data.media.filename,
                caption: data.message
            });
        } else if (data.message && !data.silent) {
            await safeReply(remoteJid, data.message, msg);
        }

        if (data.poll && Array.isArray(data.poll.options) && data.poll.options.length >= 2) {
            await sendInteractivePoll(sock, remoteJid, data.poll, { phone, pushName }).catch(err => {
                console.warn('⚠️ Failed to send poll:', err.message || err);
            });
        }
    } catch (err) {
        console.error('❌ Error processing message:', err.message || err);
        await safeReply(remoteJid, "⚠️ Server was temporarily busy, please resend your message in a few seconds.").catch(() => {});
    }
}

let isProcessingTips = false;

async function dispatchTipsForType(type) {
    if (isProcessingTips) return;
    isProcessingTips = true;
    const tipLabel = type === 'morning' ? 'Morning' : 'Night';
    const tipEmoji = type === 'morning' ? '☀️' : '🌙';

    try {
        let attempts = 0;
        while ((!isBotConnected || !globalSock) && attempts < 18) {
            await new Promise(r => setTimeout(r, 10000));
            attempts++;
        }
        if (!isBotConnected || !globalSock) {
            console.error(`❌ Could not deliver ${tipLabel} tips: WhatsApp bot remained disconnected.`);
            return;
        }

        const data = await callDjangoApi('/api/trigger-daily-tips/', {
            method: 'POST',
            body: JSON.stringify({ secret: DAILY_TIP_SECRET, type })
        });
        if (data.tips && data.tips.length > 0) {
            console.log(`${tipEmoji} Delivering ${data.tips.length} ${tipLabel} tips...`);
            for (const tip of data.tips) {
                try {
                    const targetJid = normalizeJid(tip.whatsapp_number);
                    if (!targetJid) continue;
                    await safeReply(targetJid, tip.message);
                    await callDjangoApi('/api/confirm-tip-sent/', {
                        method: 'POST',
                        body: JSON.stringify({ secret: DAILY_TIP_SECRET, user_id: tip.user_id, type })
                    }).catch(() => {});
                    await new Promise(r => setTimeout(r, 4000));
                } catch (e) {
                    console.error(`❌ Failed delivering ${tipLabel} tip to ${tip.whatsapp_number}:`, e.message);
                }
            }
        }
    } catch (err) {
        console.error(`❌ ${tipLabel} tips fetch/send error:`, err.message);
    } finally {
        isProcessingTips = false;
    }
}

const isCronScheduled = process.env.NODE_APP_INSTANCE === '0' || !process.env.NODE_APP_INSTANCE;
if (isCronScheduled) {
    cron.schedule('0 8 * * *', () => dispatchTipsForType('morning'), { timezone: "Asia/Kolkata" });
    cron.schedule('0 22 * * *', () => dispatchTipsForType('night'), { timezone: "Asia/Kolkata" });
    cron.schedule('*/10 * * * *', async () => {
        try {
            await fetch(`${PUBLIC_API_URL}/health/`).catch(() => {});
        } catch (e) {}
    });
}

// ── EXPRESS API SERVER ──
const app = express();
app.use(express.json());

function isAuthorizedInternalRequest(req) {
    const headerSecret = req.get('x-internal-secret') || '';
    if (headerSecret && safeTimingEqual(headerSecret, INTERNAL_BOT_SECRET)) {
        return true;
    }
    const remote = req.socket?.remoteAddress || req.ip || '';
    return remote.includes('127.0.0.1') || remote === '::1' || remote.includes('::ffff:127.0.0.1');
}

app.post('/api/send-message', async (req, res) => {
    if (!isAuthorizedInternalRequest(req)) {
        return res.status(403).json({ error: "Access denied. Invalid internal secret or remote host." });
    }

    const to = req.body.to || req.body.phone_number || req.body.whatsapp_number;
    const altWa = req.body.whatsapp_number;
    const message = req.body.message;
    if (!to || !message) return res.status(400).json({ error: "Missing to/message" });

    try {
        const cleanPhone = String(to).replace(/[^0-9]/g, '');
        if (!isBotConnected || !globalSock) {
            return res.status(503).json({ error: "WhatsApp bot not connected yet" });
        }

        let sent = false;
        try {
            const exists = await globalSock.onWhatsApp(cleanPhone);
            if (exists && exists[0]?.jid) {
                await globalSock.sendMessage(exists[0].jid, { text: message });
                sent = true;
            }
        } catch (e) {}

        if (!sent && cleanPhone) {
            const targetJid = normalizeJid(cleanPhone);
            if (targetJid) {
                await globalSock.sendMessage(targetJid, { text: message });
                sent = true;
            }
        }

        if (!sent && altWa && String(altWa).replace(/[^0-9]/g, '') !== cleanPhone) {
            const altJid = normalizeJid(altWa);
            if (altJid) {
                await globalSock.sendMessage(altJid, { text: message }).catch(() => {});
                sent = true;
            }
        }

        res.json({ success: true, message: "Message sent" });
    } catch (err) {
        console.error('API Send Error:', err.message);
        res.status(500).json({ error: err.message });
    }
});

app.get('/qr', (req, res) => {
    if (!isAuthorizedInternalRequest(req)) {
        return res.status(403).send("Forbidden: Internal QR access only.");
    }
    if (!latestQR && !isBotConnected) {
        return res.send(`
            <!DOCTYPE html>
            <html>
            <head>
                <title>WhatsApp Bot - Connecting</title>
                <meta http-equiv="refresh" content="3">
                <style>
                    body { font-family: 'Segoe UI', sans-serif; display: flex; flex-direction: column; align-items: center; justify-content: center; height: 100vh; background: #1a1a2e; color: #eee; margin: 0; }
                    .card { background: #16213e; padding: 40px; border-radius: 16px; box-shadow: 0 8px 32px rgba(0,0,0,0.3); text-align: center; }
                    h1 { color: #f59e0b; margin-bottom: 10px; }
                    p { color: #aaa; font-size: 16px; }
                </style>
            </head>
            <body>
                <div class="card">
                    <div style="font-size:48px;margin-bottom:16px;">⏳</div>
                    <h1>Connecting to WhatsApp...</h1>
                    <p>Session: ${currentSessionName || 'baileys_session'}</p>
                    <p style="color:#666;font-size:13px;">Auto-refreshing every 3 seconds.</p>
                </div>
            </body>
            </html>
        `);
    }
    if (!latestQR) {
        res.send(`
            <!DOCTYPE html>
            <html>
            <head>
                <title>WhatsApp Bot - Status</title>
                <meta http-equiv="refresh" content="5">
                <style>
                    body { font-family: 'Segoe UI', sans-serif; display: flex; flex-direction: column; align-items: center; justify-content: center; height: 100vh; background: #1a1a2e; color: #eee; margin: 0; }
                    .card { background: #16213e; padding: 40px; border-radius: 16px; box-shadow: 0 8px 32px rgba(0,0,0,0.3); text-align: center; }
                    h1 { color: #25D366; margin-bottom: 10px; }
                    p { color: #aaa; font-size: 18px; }
                    .status { font-size: 48px; margin-bottom: 20px; }
                </style>
            </head>
            <body>
                <div class="card">
                    <div class="status">✅</div>
                    <h1>Bot Connected!</h1>
                    <p>WhatsApp Bot is already connected and running.</p>
                    <p style="color:#666; font-size:14px;">This page auto-refreshes every 5 seconds.</p>
                </div>
            </body>
            </html>
        `);
    } else {
        const localQrSvg = renderLocalQrSvg(latestQR);
        res.send(`
            <!DOCTYPE html>
            <html>
            <head>
                <title>Scan WhatsApp QR Code</title>
                <meta http-equiv="refresh" content="10">
                <style>
                    body { font-family: 'Segoe UI', sans-serif; display: flex; flex-direction: column; align-items: center; justify-content: center; height: 100vh; background: #1a1a2e; color: #eee; margin: 0; }
                    .card { background: #16213e; padding: 40px; border-radius: 16px; box-shadow: 0 8px 32px rgba(0,0,0,0.3); text-align: center; }
                    h1 { color: #25D366; margin-bottom: 10px; }
                    .qr-container { background: white; padding: 14px; border-radius: 12px; display: inline-block; margin: 20px 0; }
                    p { color: #aaa; font-size: 16px; }
                    .warning { color: #ff6b6b; font-weight: bold; }
                    .steps { text-align: left; color: #ccc; margin-top: 15px; line-height: 2; }
                </style>
            </head>
            <body>
                <div class="card">
                    <h1>📱 Scan QR Code</h1>
                    <p>Link your WhatsApp to the Expense Tracker Bot</p>
                    <div class="qr-container">${localQrSvg}</div>
                    <div class="steps">
                        <p>📋 <strong>Steps:</strong></p>
                        <p>1️⃣ Open WhatsApp on your phone</p>
                        <p>2️⃣ Go to Settings → Linked Devices</p>
                        <p>3️⃣ Tap "Link a Device"</p>
                        <p>4️⃣ Scan this QR code</p>
                    </div>
                    <p class="warning">⚠️ QR refreshes every ~20s. Page auto-refreshes every 10s.</p>
                </div>
            </body>
            </html>
        `);
    }
});

app.get('/health', (req, res) => {
    res.json({
        connected: isBotConnected,
        connecting: isConnecting,
        hasQr: Boolean(latestQR),
        session: currentSessionName || null,
    });
});

app.listen(BOT_LISTEN_PORT, BOT_LISTEN_HOST, () => {
    console.log(`🌐 Internal Bot API listening on ${BOT_LISTEN_HOST}:${BOT_LISTEN_PORT}`);
});

// Watchdog: recover automatically if socket silently stalls without QR or active connection
setInterval(() => {
    if (!isBotConnected && !isConnecting && !latestQR) {
        console.log('🩺 Watchdog detected disconnected bot without QR — restarting socket...');
        startBot(currentSessionName).catch(() => {});
    }
}, 3 * 60 * 1000);

process.on('unhandledRejection', (reason) => {
    console.error('⚠️ Unhandled rejection in bot:', reason?.message || reason);
});

startBot().catch((err) => {
    console.error('Fatal startBot error:', err);
});
