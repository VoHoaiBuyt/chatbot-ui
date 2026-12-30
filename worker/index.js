const MAX_BODY_BYTES = 1_048_576;
const CHAT_TIMEOUT_MS = 60_000;
const CONVERSATION_TIMEOUT_MS = 15_000;
const HEALTH_TIMEOUT_MS = 3_000;

function jsonResponse(status, payload, extraHeaders = {}) {
  return new Response(JSON.stringify(payload), {
    status,
    headers: {
      "Content-Type": "application/json; charset=utf-8",
      "Cache-Control": "no-store",
      ...extraHeaders,
    },
  });
}

function getApiUrl(env) {
  return typeof env?.CHATBOT_API_URL === "string"
    ? env.CHATBOT_API_URL.trim().replace(/\/+$/, "")
    : "";
}

function buildBackendHeaders(request, env) {
  const headers = {
    Accept: "application/json",
    "Content-Type": "application/json",
  };
  const apiKey = typeof env?.CHATBOT_API_KEY === "string" ? env.CHATBOT_API_KEY.trim() : "";
  if (apiKey) {
    headers.Authorization = `Bearer ${apiKey}`;
  }
  const visitorToken = request.headers.get("x-visitor-token");
  if (visitorToken && visitorToken.trim()) {
    headers["X-Visitor-Token"] = visitorToken.trim();
  }
  return headers;
}

async function readJsonBody(request) {
  const contentLengthHeader = request.headers.get("content-length");
  if (contentLengthHeader !== null) {
    const contentLength = Number.parseInt(contentLengthHeader, 10);
    if (Number.isFinite(contentLength) && contentLength > MAX_BODY_BYTES) {
      throw Object.assign(new Error("Dữ liệu gửi lên quá lớn."), { statusCode: 413 });
    }
  }

  const raw = await request.text();
  if (new TextEncoder().encode(raw).byteLength > MAX_BODY_BYTES) {
    throw Object.assign(new Error("Dữ liệu gửi lên quá lớn."), { statusCode: 413 });
  }
  if (raw.length === 0) {
    return {};
  }

  try {
    return JSON.parse(raw);
  } catch {
    throw Object.assign(new Error("Dữ liệu JSON không hợp lệ."), { statusCode: 400 });
  }
}

async function fetchWithTimeout(url, init, timeoutMs, clientSignal) {
  const controller = new AbortController();
  const timer = setTimeout(() => {
    controller.abort(new DOMException("Timeout", "TimeoutError"));
  }, timeoutMs);

  const onClientAbort = () => {
    controller.abort(clientSignal?.reason || new DOMException("Aborted", "AbortError"));
  };

  if (clientSignal) {
    if (clientSignal.aborted) {
      onClientAbort();
    } else {
      clientSignal.addEventListener("abort", onClientAbort, { once: true });
    }
  }

  try {
    return await fetch(url, {
      ...init,
      signal: controller.signal,
    });
  } finally {
    clearTimeout(timer);
    if (clientSignal) {
      clientSignal.removeEventListener("abort", onClientAbort);
    }
  }
}

function mapNetworkError(err) {
  const name = String(err?.name || "");
  const causeCode = String(err?.cause?.code || "");
  if (name === "AbortError" || name === "TimeoutError" || causeCode === "AbortError") {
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
    return "Xác thực với máy chủ API thất bại. Vui lòng kiểm tra cấu hình CHATBOT_API_KEY.";
  }
  if (statusCode === 429) {
    return "Hệ thống đang nhận quá nhiều yêu cầu. Anh/chị vui lòng đợi một lát rồi thử lại.";
  }
  if (statusCode >= 500) {
    return "Máy chủ API gặp lỗi khi xử lý yêu cầu. Anh/chị vui lòng thử lại.";
  }
  return fallbackDetail || "Không thể xử lý yêu cầu. Anh/chị vui lòng thử lại.";
}

async function parseJsonSafely(response) {
  const rawText = await response.text();
  if (!rawText) return {};
  try {
    return JSON.parse(rawText);
  } catch {
    return {};
  }
}

async function handleHealth(request, env) {
  const apiUrl = getApiUrl(env);
  if (!apiUrl) {
    return jsonResponse(200, { ok: false });
  }
  try {
    const upstream = await fetchWithTimeout(
      `${apiUrl}/health`,
      { method: "GET" },
      HEALTH_TIMEOUT_MS,
      request.signal
    );
    return jsonResponse(200, { ok: upstream.ok });
  } catch (err) {
    console.error(
      JSON.stringify({
        message: "upstream health check failed",
        error: err instanceof Error ? err.message : String(err),
      })
    );
    return jsonResponse(200, { ok: false });
  }
}

async function handleChat(request, env) {
  const apiUrl = getApiUrl(env);
  if (!apiUrl) {
    console.error(JSON.stringify({ message: "missing CHATBOT_API_URL", path: "/api/chat" }));
    return jsonResponse(503, {
      detail: "Chưa cấu hình biến môi trường CHATBOT_API_URL trên Cloudflare Workers.",
    });
  }

  let body;
  try {
    body = await readJsonBody(request);
  } catch (err) {
    return jsonResponse(err?.statusCode || 400, {
      detail: err?.message || "Yêu cầu không hợp lệ.",
    });
  }

  const question = typeof body?.question === "string" ? body.question.trim() : "";
  if (!question) {
    return jsonResponse(400, { detail: "Nội dung tin nhắn không được để trống." });
  }

  const userId = typeof body?.user_id === "string" ? body.user_id.trim() : "";
  const conversationId =
    typeof body?.conversation_id === "string" ? body.conversation_id.trim() : "";

  try {
    const upstream = await fetchWithTimeout(
      `${apiUrl}/v1/chat`,
      {
        method: "POST",
        headers: buildBackendHeaders(request, env),
        body: JSON.stringify({
          user_id: userId,
          conversation_id: conversationId,
          question,
        }),
      },
      CHAT_TIMEOUT_MS,
      request.signal
    );

    const parsed = await parseJsonSafely(upstream);
    if (!upstream.ok) {
      console.error(
        JSON.stringify({
          message: "upstream chat error",
          status: upstream.status,
        })
      );
      const detail = mapBackendStatusError(
        upstream.status,
        typeof parsed?.detail === "string" ? parsed.detail : undefined
      );
      return jsonResponse(upstream.status, { detail });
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
    return jsonResponse(200, responsePayload, extraHeaders);
  } catch (err) {
    console.error(
      JSON.stringify({
        message: "upstream chat network error",
        error: err instanceof Error ? err.message : String(err),
      })
    );
    const mapped = mapNetworkError(err);
    return jsonResponse(mapped.statusCode, { detail: mapped.detail });
  }
}

async function handleGetConversation(request, env, urlObj) {
  const apiUrl = getApiUrl(env);
  if (!apiUrl) {
    console.error(
      JSON.stringify({ message: "missing CHATBOT_API_URL", path: urlObj.pathname })
    );
    return jsonResponse(503, {
      detail: "Chưa cấu hình biến môi trường CHATBOT_API_URL trên Cloudflare Workers.",
    });
  }

  const encodedId = urlObj.pathname.slice("/api/conversations/".length);
  let conversationId = "";
  try {
    conversationId = decodeURIComponent(encodedId).trim();
  } catch {
    return jsonResponse(400, { detail: "Mã cuộc trò chuyện không hợp lệ." });
  }
  if (!conversationId || conversationId.includes("/") || conversationId.includes("..")) {
    return jsonResponse(400, { detail: "Mã cuộc trò chuyện không hợp lệ." });
  }

  const userId = (urlObj.searchParams.get("user_id") || "anonymous").trim() || "anonymous";
  const targetUrl = new URL(`${apiUrl}/v1/conversations/${encodeURIComponent(conversationId)}`);
  targetUrl.searchParams.set("user_id", userId);

  try {
    const upstream = await fetchWithTimeout(
      targetUrl.toString(),
      {
        method: "GET",
        headers: buildBackendHeaders(request, env),
      },
      CONVERSATION_TIMEOUT_MS,
      request.signal
    );

    const parsed = await parseJsonSafely(upstream);
    if (!upstream.ok) {
      console.error(
        JSON.stringify({
          message: "upstream conversation error",
          status: upstream.status,
        })
      );
      const detail = mapBackendStatusError(
        upstream.status,
        typeof parsed?.detail === "string" ? parsed.detail : undefined
      );
      return jsonResponse(upstream.status, { detail });
    }

    return jsonResponse(200, {
      user_id: parsed.user_id ?? userId,
      conversation_id: parsed.conversation_id ?? conversationId,
      messages: Array.isArray(parsed.messages) ? parsed.messages : [],
      handoff_status: parsed.handoff_status ?? null,
      handoff_taken_over: Boolean(parsed.handoff_taken_over),
    });
  } catch (err) {
    console.error(
      JSON.stringify({
        message: "upstream conversation network error",
        error: err instanceof Error ? err.message : String(err),
      })
    );
    const mapped = mapNetworkError(err);
    return jsonResponse(mapped.statusCode, { detail: mapped.detail });
  }
}

export default {
  async fetch(request, env) {
    const urlObj = new URL(request.url);
    const { pathname } = urlObj;
    const method = request.method.toUpperCase();

    if (pathname === "/api/health" && method === "GET") {
      return handleHealth(request, env);
    }

    if (pathname === "/api/chat" && method === "POST") {
      return handleChat(request, env);
    }

    if (pathname.startsWith("/api/conversations/") && method === "GET") {
      return handleGetConversation(request, env, urlObj);
    }

    if (pathname.startsWith("/api/")) {
      return jsonResponse(404, { detail: "Không tìm thấy endpoint API." });
    }

    if (env?.ASSETS?.fetch) {
      return env.ASSETS.fetch(request);
    }

    return new Response("Not Found", { status: 404 });
  },
};
