import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { ApiError, fetchConversationHistory, sendChatMessage } from "./api";
import { Composer } from "./components/Composer";
import { EmptyState } from "./components/EmptyState";
import { MessageList } from "./components/MessageList";
import { Sidebar } from "./components/Sidebar";
import { TopBar } from "./components/TopBar";
import {
  createDemoUserId,
  createLocalId,
  loadActiveConversationId,
  loadConversations,
  loadDemoUserId,
  loadTheme,
  saveActiveConversationId,
  saveConversations,
  saveDemoUserId,
  saveTheme,
} from "./storage";
import type { ChatMessage, ConversationMeta, ThemeMode } from "./types";

const DESKTOP_MEDIA = "(min-width: 1024px)";

function buildConversationTitle(question: string): string {
  const cleaned = question.replace(/\s+/g, " ").trim();
  if (cleaned.length <= 42) return cleaned;
  return `${cleaned.slice(0, 41)}…`;
}

export function App() {
  const [theme, setTheme] = useState<ThemeMode>(() => loadTheme());
  const [demoUserId, setDemoUserId] = useState<string>(() => loadDemoUserId());
  const [conversations, setConversations] = useState<ConversationMeta[]>(() =>
    loadConversations()
  );
  const [activeId, setActiveId] = useState<string | null>(() => {
    const saved = loadActiveConversationId();
    const list = loadConversations();
    if (saved && list.some((c) => c.id === saved)) return saved;
    return null;
  });

  const [isDesktop, setIsDesktop] = useState<boolean>(() =>
    typeof window !== "undefined" ? window.matchMedia(DESKTOP_MEDIA).matches : true
  );
  const [isSidebarOpen, setIsSidebarOpen] = useState<boolean>(() =>
    typeof window !== "undefined" ? window.matchMedia(DESKTOP_MEDIA).matches : true
  );

  const [draft, setDraft] = useState("");
  const [isLoading, setIsLoading] = useState(false);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const [failedPrompt, setFailedPrompt] = useState<string | null>(null);
  const [pendingConversationId, setPendingConversationId] = useState<string | null>(null);

  const abortRef = useRef<AbortController | null>(null);
  const scrollEndRef = useRef<HTMLDivElement | null>(null);
  const toggleBtnRef = useRef<HTMLButtonElement | null>(null);
  const hydratedIdsRef = useRef<Set<string>>(new Set());

  const activeConversation = useMemo(
    () => conversations.find((c) => c.id === activeId) ?? null,
    [conversations, activeId]
  );

  useEffect(() => {
    document.documentElement.setAttribute("data-theme", theme);
    saveTheme(theme);
  }, [theme]);

  useEffect(() => {
    saveConversations(conversations);
  }, [conversations]);

  useEffect(() => {
    saveActiveConversationId(activeId);
  }, [activeId]);

  useEffect(() => {
    saveDemoUserId(demoUserId);
  }, [demoUserId]);

  useEffect(() => {
    const mql = window.matchMedia(DESKTOP_MEDIA);
    const handleChange = (event: MediaQueryListEvent) => {
      setIsDesktop(event.matches);
      setIsSidebarOpen(event.matches);
    };
    mql.addEventListener("change", handleChange);
    return () => mql.removeEventListener("change", handleChange);
  }, []);

  useEffect(() => {
    scrollEndRef.current?.scrollIntoView({ behavior: "smooth", block: "end" });
  }, [activeConversation?.messages.length, isLoading, errorMessage]);

  useEffect(() => {
    if (!activeConversation) return;
    if (hydratedIdsRef.current.has(activeConversation.id)) return;
    if (!activeConversation.sessionToken) return;
    if (isLoading && pendingConversationId === activeConversation.id) return;

    hydratedIdsRef.current.add(activeConversation.id);
    let cancelled = false;

    fetchConversationHistory({
      conversationId: activeConversation.backendConversationId,
      userId: activeConversation.userId,
      sessionToken: activeConversation.sessionToken,
    })
      .then((history) => {
        if (cancelled || history.messages.length === 0) return;
        setConversations((prev) =>
          prev.map((conv) => {
            if (conv.id !== activeConversation.id) return conv;
            if (conv.messages.length > history.messages.length) return conv;
            const mergedMessages: ChatMessage[] = history.messages.map((m, idx) => {
              const existing = conv.messages[idx];
              return {
                id: existing?.id ?? createLocalId("msg"),
                role: m.role === "user" ? "user" : "assistant",
                content: m.content,
                createdAt: m.created_at,
                escalated: existing?.escalated,
                handoffStatus: existing?.handoffStatus,
              };
            });
            return {
              ...conv,
              messages: mergedMessages,
            };
          })
        );
      })
      .catch(() => {
        // Keep local messages if backend is offline or token expired
      });

    return () => {
      cancelled = true;
    };
  }, [activeConversation, isLoading, pendingConversationId]);

  const stopActiveRequest = useCallback(() => {
    if (abortRef.current) {
      abortRef.current.abort();
      abortRef.current = null;
    }
    setIsLoading(false);
    setPendingConversationId(null);
  }, []);

  const handleNewChat = useCallback(() => {
    stopActiveRequest();
    setActiveId(null);
    setDraft("");
    setErrorMessage(null);
    setFailedPrompt(null);
    requestAnimationFrame(() => {
      document.getElementById("chat-input")?.focus();
    });
  }, [stopActiveRequest]);

  const handleSelectConversation = useCallback(
    (id: string) => {
      if (id === activeId) return;
      stopActiveRequest();
      setActiveId(id);
      setErrorMessage(null);
      setFailedPrompt(null);
    },
    [activeId, stopActiveRequest]
  );

  const handleRenameConversation = useCallback((id: string, title: string) => {
    setConversations((prev) =>
      prev.map((conv) =>
        conv.id === id ? { ...conv, title, updatedAt: new Date().toISOString() } : conv
      )
    );
  }, []);

  const handleDeleteConversation = useCallback(
    (id: string) => {
      if (pendingConversationId === id) {
        stopActiveRequest();
      }
      setConversations((prev) => prev.filter((conv) => conv.id !== id));
      setActiveId((prevActive) => (prevActive === id ? null : prevActive));
      if (activeId === id) {
        setErrorMessage(null);
        setFailedPrompt(null);
      }
    },
    [activeId, pendingConversationId, stopActiveRequest]
  );

  const handleSwitchDemoUser = useCallback(() => {
    stopActiveRequest();
    const freshUser = createDemoUserId();
    setDemoUserId(freshUser);
    setActiveId(null);
    setDraft("");
    setErrorMessage(null);
    setFailedPrompt(null);
    requestAnimationFrame(() => {
      document.getElementById("chat-input")?.focus();
    });
  }, [stopActiveRequest]);

  const sendMessage = useCallback(
    async (rawQuestion: string, options?: { isRetry?: boolean }) => {
      const question = rawQuestion.trim();
      if (!question || isLoading) return;

      setErrorMessage(null);
      setFailedPrompt(null);

      const nowIso = new Date().toISOString();
      let targetConvId = activeConversation?.id ?? null;
      let backendConvId = activeConversation?.backendConversationId ?? "";
      let userId = activeConversation?.userId ?? demoUserId;
      let sessionToken = activeConversation?.sessionToken;

      const userMessage: ChatMessage = {
        id: createLocalId("msg"),
        role: "user",
        content: question,
        createdAt: nowIso,
      };

      if (!activeConversation) {
        const newId = createLocalId("conv");
        targetConvId = newId;
        backendConvId = newId;
        userId = demoUserId;
        const newConv: ConversationMeta = {
          id: newId,
          backendConversationId: backendConvId,
          userId,
          title: buildConversationTitle(question),
          updatedAt: nowIso,
          messages: [userMessage],
        };
        hydratedIdsRef.current.add(newId);
        setConversations((prev) => [newConv, ...prev]);
        setActiveId(newId);
      } else if (!options?.isRetry) {
        const convId = activeConversation.id;
        setConversations((prev) =>
          prev
            .map((conv) =>
              conv.id === convId
                ? {
                    ...conv,
                    updatedAt: nowIso,
                    messages: [...conv.messages, userMessage],
                  }
                : conv
            )
            .sort((a, b) => (a.updatedAt < b.updatedAt ? 1 : -1))
        );
      }

      if (!options?.isRetry) {
        setDraft("");
      }

      const controller = new AbortController();
      abortRef.current = controller;
      setIsLoading(true);
      setPendingConversationId(targetConvId);

      try {
        const resp = await sendChatMessage({
          userId,
          conversationId: backendConvId,
          question,
          sessionToken,
          signal: controller.signal,
        });

        const assistantMessages: ChatMessage[] = [];
        const welcome = resp.welcome_message?.trim() || "";
        const answer = resp.answer?.trim() || "";

        if (welcome && welcome !== answer) {
          assistantMessages.push({
            id: createLocalId("msg"),
            role: "assistant",
            content: welcome,
            createdAt: resp.created_at,
          });
        }

        assistantMessages.push({
          id: createLocalId("msg"),
          role: "assistant",
          content: answer || "Em chưa nhận được nội dung phản hồi. Anh/chị vui lòng thử lại ạ.",
          createdAt: resp.created_at,
          escalated: resp.escalated,
          handoffStatus: resp.handoff_status,
        });

        const finishedAt = new Date().toISOString();
        setConversations((prev) =>
          prev
            .map((conv) => {
              if (conv.id !== targetConvId) return conv;
              return {
                ...conv,
                backendConversationId: resp.conversation_id || conv.backendConversationId,
                userId: resp.user_id || conv.userId,
                sessionToken: resp.session_token || conv.sessionToken,
                updatedAt: finishedAt,
                messages: [...conv.messages, ...assistantMessages],
              };
            })
            .sort((a, b) => (a.updatedAt < b.updatedAt ? 1 : -1))
        );
      } catch (err) {
        if (err instanceof DOMException && err.name === "AbortError") {
          return;
        }
        const message =
          err instanceof ApiError
            ? err.message
            : "Có lỗi xảy ra khi kết nối máy chủ. Anh/chị vui lòng thử lại.";
        setErrorMessage(message);
        setFailedPrompt(question);
        if (!options?.isRetry) {
          setDraft(question);
        }
      } finally {
        if (abortRef.current === controller) {
          abortRef.current = null;
        }
        setIsLoading(false);
        setPendingConversationId(null);
      }
    },
    [activeConversation, demoUserId, isLoading]
  );

  const handleSubmit = useCallback(() => {
    void sendMessage(draft);
  }, [draft, sendMessage]);

  const handlePickStarter = useCallback(
    (prompt: string) => {
      void sendMessage(prompt);
    },
    [sendMessage]
  );

  const handleRetry = useCallback(() => {
    if (!failedPrompt) return;
    void sendMessage(failedPrompt, { isRetry: true });
  }, [failedPrompt, sendMessage]);

  const handleToggleTheme = useCallback(() => {
    setTheme((prev) => (prev === "dark" ? "light" : "dark"));
  }, []);

  const topbarTitle = activeConversation ? activeConversation.title : "DT Food AI";
  const hasMessages = Boolean(activeConversation && activeConversation.messages.length > 0);

  return (
    <div className="app-shell">
      <a href="#chat-main" className="skip-link">
        Chuyển tới khung chat
      </a>

      <Sidebar
        conversations={conversations}
        activeId={activeId}
        demoUserId={demoUserId}
        isDesktop={isDesktop}
        isOpen={isSidebarOpen}
        onCloseDrawer={() => setIsSidebarOpen(false)}
        onSelect={handleSelectConversation}
        onNewChat={handleNewChat}
        onRename={handleRenameConversation}
        onDelete={handleDeleteConversation}
        onSwitchDemoUser={handleSwitchDemoUser}
        restoreFocusRef={toggleBtnRef}
      />

      <div className="main-workspace">
        <TopBar
          title={topbarTitle}
          theme={theme}
          isDesktop={isDesktop}
          isSidebarOpen={isSidebarOpen}
          toggleButtonRef={toggleBtnRef}
          onToggleSidebar={() => setIsSidebarOpen((prev) => !prev)}
          onNewChat={handleNewChat}
          onToggleTheme={handleToggleTheme}
        />

        <main id="chat-main" className="chat-scroll">
          {hasMessages && activeConversation ? (
            <MessageList
              messages={activeConversation.messages}
              isLoading={isLoading}
              errorMessage={errorMessage}
              canRetry={Boolean(failedPrompt)}
              onRetry={handleRetry}
              onDismissError={() => {
                setErrorMessage(null);
                setFailedPrompt(null);
              }}
            />
          ) : (
            <EmptyState onPickPrompt={handlePickStarter} disabled={isLoading} />
          )}
          <div ref={scrollEndRef} aria-hidden="true" />
        </main>

        <Composer
          value={draft}
          onChange={setDraft}
          onSubmit={handleSubmit}
          onStop={stopActiveRequest}
          isLoading={isLoading}
        />
      </div>
    </div>
  );
}
