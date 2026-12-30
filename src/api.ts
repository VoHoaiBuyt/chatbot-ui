import type { ConversationHistoryResponse, SendChatResponse } from "./types";

export class ApiError extends Error {
  status: number;

  constructor(message: string, status: number) {
    super(message);
    this.name = "ApiError";
    this.status = status;
  }
}

function getFriendlyStatusMessage(status: number, serverDetail?: string): string {
  if (serverDetail && serverDetail.trim()) return serverDetail.trim();
  if (status === 401 || status === 403) {
    return "Xác thực với máy chủ API thất bại. Vui lòng kiểm tra cấu hình CHATBOT_API_KEY.";
  }
  if (status === 429) {
    return "Hệ thống đang nhận quá nhiều yêu cầu. Anh/chị vui lòng đợi một lát rồi thử lại.";
  }
  if (status === 503 || status === 502) {
    return "Không kết nối được tới máy chủ DT Food API. Vui lòng kiểm tra backend đã khởi động chưa.";
  }
  if (status === 504) {
    return "Hệ thống phản hồi quá thời gian chờ. Anh/chị vui lòng thử lại sau ít giây.";
  }
  return "Có lỗi xảy ra khi gửi tin nhắn. Anh/chị vui lòng thử lại.";
}

export async function sendChatMessage(params: {
  userId: string;
  conversationId: string;
  question: string;
  sessionToken?: string;
  signal?: AbortSignal;
}): Promise<SendChatResponse> {
  const headers: Record<string, string> = {
    "Content-Type": "application/json",
  };
  if (params.sessionToken) {
    headers["X-Visitor-Token"] = params.sessionToken;
  }

  let response: Response;
  try {
    response = await fetch("/api/chat", {
      method: "POST",
      headers,
      body: JSON.stringify({
        user_id: params.userId,
        conversation_id: params.conversationId,
        question: params.question,
      }),
      signal: params.signal,
    });
  } catch (err) {
    if (err instanceof DOMException && err.name === "AbortError") {
      throw err;
    }
    throw new ApiError(
      "Mất kết nối tới máy chủ giao diện. Vui lòng kiểm tra kết nối mạng hoặc dịch vụ cục bộ.",
      0
    );
  }

  let payload: Record<string, unknown> = {};
  try {
    payload = (await response.json()) as Record<string, unknown>;
  } catch {
    payload = {};
  }

  if (!response.ok) {
    const detail = typeof payload.detail === "string" ? payload.detail : undefined;
    throw new ApiError(getFriendlyStatusMessage(response.status, detail), response.status);
  }

  const headerToken = response.headers.get("X-Visitor-Token");
  return {
    user_id: String(payload.user_id ?? params.userId),
    conversation_id: String(payload.conversation_id ?? params.conversationId),
    welcome_message:
      typeof payload.welcome_message === "string" ? payload.welcome_message : null,
    answer: typeof payload.answer === "string" ? payload.answer : "",
    created_at:
      typeof payload.created_at === "string" ? payload.created_at : new Date().toISOString(),
    escalated: Boolean(payload.escalated),
    handoff_status:
      typeof payload.handoff_status === "string" ? payload.handoff_status : null,
    handoff_taken_over: Boolean(payload.handoff_taken_over),
    session_token:
      typeof payload.session_token === "string"
        ? payload.session_token
        : headerToken || params.sessionToken || null,
  };
}

export async function fetchConversationHistory(params: {
  conversationId: string;
  userId: string;
  sessionToken?: string;
}): Promise<ConversationHistoryResponse> {
  const headers: Record<string, string> = {};
  if (params.sessionToken) {
    headers["X-Visitor-Token"] = params.sessionToken;
  }
  const url = `/api/conversations/${encodeURIComponent(params.conversationId)}?user_id=${encodeURIComponent(params.userId)}`;
  const response = await fetch(url, { method: "GET", headers });
  let payload: Record<string, unknown> = {};
  try {
    payload = (await response.json()) as Record<string, unknown>;
  } catch {
    payload = {};
  }
  if (!response.ok) {
    const detail = typeof payload.detail === "string" ? payload.detail : undefined;
    throw new ApiError(getFriendlyStatusMessage(response.status, detail), response.status);
  }
  return {
    user_id: String(payload.user_id ?? params.userId),
    conversation_id: String(payload.conversation_id ?? params.conversationId),
    messages: Array.isArray(payload.messages)
      ? (payload.messages as ConversationHistoryResponse["messages"])
      : [],
    handoff_status:
      typeof payload.handoff_status === "string" ? payload.handoff_status : null,
    handoff_taken_over: Boolean(payload.handoff_taken_over),
  };
}

export async function checkApiHealth(): Promise<boolean> {
  try {
    const res = await fetch("/api/health", { method: "GET" });
    if (!res.ok) return false;
    const data = (await res.json()) as { ok?: boolean };
    return Boolean(data.ok);
  } catch {
    return false;
  }
}
