import http from "node:http";
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const ENV_PATH = path.join(__dirname, ".env");
const DIST_DIR = path.join(__dirname, "dist");
const MAX_BODY_BYTES = 1_048_576;
const CHAT_TIMEOUT_MS = 60_000;
const HEALTH_TIMEOUT_MS = 3_000;

function loadEnvFile(filePath) {
  if (!fs.existsSync(filePath)) return;
  const raw = fs.readFileSync(filePath, "utf8");
  for (const line of raw.split(/\r?\n/)) {
    const trimmed = line.trim();
    if (!trimmed || trimmed.startsWith("#")) continue;
    const eqIndex = trimmed.indexOf("=");
    if (eqIndex <= 0) continue;
    const key = trimmed.slice(0, eqIndex).trim();
    let value = trimmed.slice(eqIndex + 1).trim();
    if (
      (value.startsWith('"') && value.endsWith('"')) ||
      (value.startsWith("'") && value.endsWith("'"))
    ) {
      value = value.slice(1, -1);
    }
    if (!(key in process.env)) {
      process.env[key] = value;
    }
  }
}

loadEnvFile(ENV_PATH);

const PORT = Number.parseInt(process.env.PORT || "3000", 10) || 3000;
const HOST = (process.env.HOST || "127.0.0.1").trim() || "127.0.0.1";
const CHATBOT_API_URL = (process.env.CHATBOT_API_URL || "http://localhost:8000")
  .trim()
  .replace(/\/+$/, "");
const CHATBOT_API_KEY = (process.env.CHATBOT_API_KEY || "").trim();

const MIME_TYPES = {
  ".html": "text/html; charset=utf-8",
  ".js": "application/javascript; charset=utf-8",
  ".mjs": "application/javascript; charset=utf-8",
  ".css": "text/css; charset=utf-8",
  ".json": "application/json; charset=utf-8",
  ".svg": "image/svg+xml",
  ".png": "image/png",
  ".jpg": "image/jpeg",
  ".jpeg": "image/jpeg",
  ".webp": "image/webp",
  ".ico": "image/x-icon",
  ".woff2": "font/woff2",
};

function sendJson(res, statusCode, payload, extraHeaders = {}) {
  const body = JSON.stringify(payload);
  res.writeHead(statusCode, {
    "Content-Type": "application/json; charset=utf-8",
    "Cache-Control": "no-store",
    ...extraHeaders,
  });
  res.end(body);
}

function buildBackendHeaders(req) {
  const headers = {
    Accept: "application/json",
    "Content-Type": "application/json",
  };
  if (CHATBOT_API_KEY) {
    headers.Authorization = `Bearer ${CHATBOT_API_KEY}`;
  }
  const visitorToken = req.headers["x-visitor-token"];
  if (typeof visitorToken === "string" && visitorToken.trim()) {
    headers["X-Visitor-Token"] = visitorToken.trim();
  }
  return headers;
}

function readJsonBody(req) {
  return new Promise((resolve, reject) => {
    const chunks = [];
    let total = 0;

    req.on("data", (chunk) => {
      total += chunk.length;
      if (total > MAX_BODY_BYTES) {
        reject(Object.assign(new Error("Dữ liệu gửi lên quá lớn."), { statusCode: 413 }));
        req.destroy();
        return;
      }
      chunks.push(chunk);
    });

    req.on("end", () => {
      if (total === 0) {
        resolve({});
        return;
      }
      try {
        resolve(JSON.parse(Buffer.concat(chunks).toString("utf8")));
      } catch {
        reject(Object.assign(new Error("Dữ liệu JSON không hợp lệ."), { statusCode: 400 }));
      }
    });

    req.on("error", (err) => {
      reject(err);
    });
  });
}

function mapNetworkError(err) {
  const message = String(err?.cause?.code || err?.code || err?.name || "");
  if (message === "AbortError" || message === "TimeoutError") {
    return {
      statusCode: 504,
      detail: "Hệ thống phản hồi quá thời gian chờ. Anh/chị vui lòng thử lại sau ít giây.",
    };
  }
  return {
    statusCode: 503,
    detail: "Không kết nối được tới máy chủ DT Food API. Vui lòng kiểm tra backend đã khởi động chưa.",
  };
}

function mapBackendStatusError(statusCode, fallbackDetail) {
  if (statusCode === 401 || statusCode === 403) {
    return "Xác thực với máy chủ API thất bại. Vui lòng kiểm tra cấu hình CHATBOT_API_KEY trong file .env.";
  }
  if (statusCode === 429) {
    return "Hệ thống đang nhận quá nhiều yêu cầu. Anh/chị vui lòng đợi một lát rồi thử lại.";
  }
  if (statusCode >= 500) {
    return "Máy chủ API gặp lỗi khi xử lý yêu cầu. Anh/chị vui lòng thử lại.";
  }
  return fallbackDetail || "Không thể xử lý yêu cầu. Anh/chị vui lòng thử lại.";
}

async function handleHealth(res) {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), HEALTH_TIMEOUT_MS);
  try {
    const upstream = await fetch(`${CHATBOT_API_URL}/health`, {
      method: "GET",
      signal: controller.signal,
    });
    sendJson(res, 200, { ok: upstream.ok });
  } catch {
    sendJson(res, 200, { ok: false });
  } finally {
    clearTimeout(timer);
  }
}

async function handleChat(req, res) {
  let body;
  try {
    body = await readJsonBody(req);
  } catch (err) {
    sendJson(res, err?.statusCode || 400, {
      detail: err?.message || "Yêu cầu không hợp lệ.",
    });
    return;
  }

  const question = typeof body?.question === "string" ? body.question.trim() : "";
  if (!question) {
    sendJson(res, 400, { detail: "Nội dung tin nhắn không được để trống." });
    return;
  }

  const userId = typeof body?.user_id === "string" ? body.user_id.trim() : "";
  const conversationId =
    typeof body?.conversation_id === "string" ? body.conversation_id.trim() : "";

  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), CHAT_TIMEOUT_MS);

  req.on("close", () => {
    if (!res.writableEnded) {
      controller.abort();
    }
  });

  try {
    const upstream = await fetch(`${CHATBOT_API_URL}/v1/chat`, {
      method: "POST",
      headers: buildBackendHeaders(req),
      body: JSON.stringify({
        user_id: userId,
        conversation_id: conversationId,
        question,
      }),
      signal: controller.signal,
    });

    const rawText = await upstream.text();
    let parsed = {};
    try {
      parsed = rawText ? JSON.parse(rawText) : {};
    } catch {
      parsed = {};
    }

    if (!upstream.ok) {
      const detail = mapBackendStatusError(
        upstream.status,
        typeof parsed?.detail === "string" ? parsed.detail : undefined
      );
      sendJson(res, upstream.status, { detail });
      return;
    }

    const visitorToken = upstream.headers.get("x-visitor-token") || parsed.session_token || null;
    const responsePayload = {
      user_id: parsed.user_id ?? userId,
      conversation_id: parsed.conversation_id ?? conversationId,
      welcome_message: parsed.welcome_message ?? null,
      answer: typeof parsed.answer === "string" ? parsed.answer : "",
      created_at: parsed.created_at ?? new Date().toISOString(),
      escalated: Boolean(parsed.escalated),
      handoff_status: parsed.handoff_status ?? null,
      handoff_taken_over: Boolean(parsed.handoff_taken_over),
      session_token: visitorToken,
    };

    const extraHeaders = {};
    if (visitorToken) {
      extraHeaders["X-Visitor-Token"] = visitorToken;
    }
    sendJson(res, 200, responsePayload, extraHeaders);
  } catch (err) {
    if (res.writableEnded) return;
    const mapped = mapNetworkError(err);
    sendJson(res, mapped.statusCode, { detail: mapped.detail });
  } finally {
    clearTimeout(timer);
  }
}

async function handleGetConversation(req, res, urlObj) {
  const encodedId = urlObj.pathname.slice("/api/conversations/".length);
  let conversationId = "";
  try {
    conversationId = decodeURIComponent(encodedId).trim();
  } catch {
    sendJson(res, 400, { detail: "Mã cuộc trò chuyện không hợp lệ." });
    return;
  }
  if (!conversationId || conversationId.includes("/") || conversationId.includes("..")) {
    sendJson(res, 400, { detail: "Mã cuộc trò chuyện không hợp lệ." });
    return;
  }

  const userId = (urlObj.searchParams.get("user_id") || "anonymous").trim() || "anonymous";
  const targetUrl = new URL(
    `${CHATBOT_API_URL}/v1/conversations/${encodeURIComponent(conversationId)}`
  );
  targetUrl.searchParams.set("user_id", userId);

  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), 15_000);
  try {
    const upstream = await fetch(targetUrl, {
      method: "GET",
      headers: buildBackendHeaders(req),
      signal: controller.signal,
    });

    const rawText = await upstream.text();
    let parsed = {};
    try {
      parsed = rawText ? JSON.parse(rawText) : {};
    } catch {
      parsed = {};
    }

    if (!upstream.ok) {
      const detail = mapBackendStatusError(
        upstream.status,
        typeof parsed?.detail === "string" ? parsed.detail : undefined
      );
      sendJson(res, upstream.status, { detail });
      return;
    }

    sendJson(res, 200, {
      user_id: parsed.user_id ?? userId,
      conversation_id: parsed.conversation_id ?? conversationId,
      messages: Array.isArray(parsed.messages) ? parsed.messages : [],
      handoff_status: parsed.handoff_status ?? null,
      handoff_taken_over: Boolean(parsed.handoff_taken_over),
    });
  } catch (err) {
    const mapped = mapNetworkError(err);
    sendJson(res, mapped.statusCode, { detail: mapped.detail });
  } finally {
    clearTimeout(timer);
  }
}

function serveStatic(res, pathname) {
  if (!fs.existsSync(DIST_DIR)) {
    res.writeHead(503, { "Content-Type": "text/plain; charset=utf-8" });
    res.end("Chưa có bản build giao diện. Hãy chạy: npm run build");
    return;
  }

  const requestedPath = pathname === "/" ? "/index.html" : pathname;
  let safeDecoded;
  try {
    safeDecoded = decodeURIComponent(requestedPath);
  } catch {
    res.writeHead(400, { "Content-Type": "text/plain; charset=utf-8" });
    res.end("Bad Request");
    return;
  }

  const normalized = path.normalize(safeDecoded).replace(/^(\.\.(\/|\\|$))+/, "");
  let filePath = path.resolve(DIST_DIR, `.${path.sep}${normalized}`);

  if (!filePath.startsWith(DIST_DIR)) {
    res.writeHead(403, { "Content-Type": "text/plain; charset=utf-8" });
    res.end("Forbidden");
    return;
  }

  if (!fs.existsSync(filePath) || fs.statSync(filePath).isDirectory()) {
    filePath = path.join(DIST_DIR, "index.html");
  }

  const ext = path.extname(filePath).toLowerCase();
  const contentType = MIME_TYPES[ext] || "application/octet-stream";
  const isHtml = ext === ".html";

  res.writeHead(200, {
    "Content-Type": contentType,
    "Cache-Control": isHtml ? "no-cache" : "public, max-age=31536000, immutable",
  });
  fs.createReadStream(filePath).pipe(res);
}

const server = http.createServer(async (req, res) => {
  const urlObj = new URL(req.url || "/", `http://${req.headers.host || "localhost"}`);
  const { pathname } = urlObj;
  const method = (req.method || "GET").toUpperCase();

  if (pathname === "/api/health" && method === "GET") {
    await handleHealth(res);
    return;
  }

  if (pathname === "/api/chat" && method === "POST") {
    await handleChat(req, res);
    return;
  }

  if (pathname.startsWith("/api/conversations/") && method === "GET") {
    await handleGetConversation(req, res, urlObj);
    return;
  }

  if (pathname.startsWith("/api/")) {
    sendJson(res, 404, { detail: "Không tìm thấy endpoint API." });
    return;
  }

  if (method !== "GET" && method !== "HEAD") {
    res.writeHead(405, { "Content-Type": "text/plain; charset=utf-8" });
    res.end("Method Not Allowed");
    return;
  }

  serveStatic(res, pathname);
});

server.listen(PORT, HOST, () => {
  console.log(`DT Food AI UI đang chạy tại http://localhost:${PORT}`);
});
