export type ThemeMode = "light" | "dark";

export interface ChatMessage {
  id: string;
  role: "user" | "assistant";
  content: string;
  createdAt: string;
  escalated?: boolean;
  handoffStatus?: string | null;
}

export interface ConversationMeta {
  id: string;
  backendConversationId: string;
  userId: string;
  sessionToken?: string;
  title: string;
  updatedAt: string;
  messages: ChatMessage[];
}

export interface SendChatResponse {
  user_id: string;
  conversation_id: string;
  welcome_message: string | null;
  answer: string;
  created_at: string;
  escalated: boolean;
  handoff_status: string | null;
  handoff_taken_over: boolean;
  session_token: string | null;
}

export interface ConversationHistoryResponse {
  user_id: string;
  conversation_id: string;
  messages: Array<{
    role: string;
    content: string;
    created_at: string;
  }>;
  handoff_status: string | null;
  handoff_taken_over: boolean;
}
