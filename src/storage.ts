import type { ConversationMeta, ThemeMode } from "./types";

const STORAGE_KEYS = {
  conversations: "dt_chat_conversations_v1",
  activeId: "dt_chat_active_id_v1",
  demoUserId: "dt_chat_demo_user_id_v1",
  theme: "dt_chat_theme",
} as const;

function randomShortId(length = 6): string {
  const alphabet = "abcdefghijklmnopqrstuvwxyz0123456789";
  if (typeof crypto !== "undefined" && typeof crypto.getRandomValues === "function") {
    const bytes = new Uint8Array(length);
    crypto.getRandomValues(bytes);
    return Array.from(bytes, (b) => alphabet[b % alphabet.length]).join("");
  }
  let out = "";
  for (let i = 0; i < length; i += 1) {
    out += alphabet[Math.floor(Math.random() * alphabet.length)];
  }
  return out;
}

export function createDemoUserId(): string {
  return `demo-khach-${randomShortId(6)}`;
}

export function createLocalId(prefix = "conv"): string {
  return `${prefix}-${Date.now().toString(36)}-${randomShortId(5)}`;
}

export function loadTheme(): ThemeMode {
  try {
    const raw = localStorage.getItem(STORAGE_KEYS.theme);
    if (raw === "dark" || raw === "light") return raw;
  } catch {
    // Ignore storage read errors
  }
  if (typeof window !== "undefined" && window.matchMedia?.("(prefers-color-scheme: dark)").matches) {
    return "dark";
  }
  return "light";
}

export function saveTheme(theme: ThemeMode): void {
  try {
    localStorage.setItem(STORAGE_KEYS.theme, theme);
  } catch {
    // Ignore storage write errors
  }
}

export function loadDemoUserId(): string {
  try {
    const raw = localStorage.getItem(STORAGE_KEYS.demoUserId);
    if (raw && raw.trim()) return raw.trim();
  } catch {
    // Ignore storage read errors
  }
  const fresh = createDemoUserId();
  saveDemoUserId(fresh);
  return fresh;
}

export function saveDemoUserId(userId: string): void {
  try {
    localStorage.setItem(STORAGE_KEYS.demoUserId, userId);
  } catch {
    // Ignore storage write errors
  }
}

export function loadConversations(): ConversationMeta[] {
  try {
    const raw = localStorage.getItem(STORAGE_KEYS.conversations);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    if (!Array.isArray(parsed)) return [];
    return parsed.filter(
      (item): item is ConversationMeta =>
        item &&
        typeof item === "object" &&
        typeof item.id === "string" &&
        typeof item.backendConversationId === "string" &&
        typeof item.userId === "string" &&
        typeof item.title === "string" &&
        typeof item.updatedAt === "string" &&
        Array.isArray(item.messages)
    );
  } catch {
    return [];
  }
}

export function saveConversations(conversations: ConversationMeta[]): void {
  try {
    localStorage.setItem(STORAGE_KEYS.conversations, JSON.stringify(conversations));
  } catch {
    // Ignore quota/storage errors
  }
}

export function loadActiveConversationId(): string | null {
  try {
    const raw = localStorage.getItem(STORAGE_KEYS.activeId);
    return raw && raw.trim() ? raw.trim() : null;
  } catch {
    return null;
  }
}

export function saveActiveConversationId(id: string | null): void {
  try {
    if (id) {
      localStorage.setItem(STORAGE_KEYS.activeId, id);
    } else {
      localStorage.removeItem(STORAGE_KEYS.activeId);
    }
  } catch {
    // Ignore storage write errors
  }
}
