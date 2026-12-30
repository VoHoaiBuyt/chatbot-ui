import { useEffect, useRef, useState } from "react";
import type { ConversationMeta } from "../types";
import {
  CheckIcon,
  CloseIcon,
  PencilIcon,
  PlusIcon,
  SearchIcon,
  TrashIcon,
  UserSwitchIcon,
} from "./Icons";

interface SidebarProps {
  conversations: ConversationMeta[];
  activeId: string | null;
  demoUserId: string;
  isDesktop: boolean;
  isOpen: boolean;
  onCloseDrawer: () => void;
  onSelect: (id: string) => void;
  onNewChat: () => void;
  onRename: (id: string, title: string) => void;
  onDelete: (id: string) => void;
  onSwitchDemoUser: () => void;
  restoreFocusRef: React.RefObject<HTMLButtonElement | null>;
}

export function Sidebar({
  conversations,
  activeId,
  demoUserId,
  isDesktop,
  isOpen,
  onCloseDrawer,
  onSelect,
  onNewChat,
  onRename,
  onDelete,
  onSwitchDemoUser,
  restoreFocusRef,
}: SidebarProps) {
  const [query, setQuery] = useState("");
  const [editingId, setEditingId] = useState<string | null>(null);
  const [draftTitle, setDraftTitle] = useState("");
  const sidebarRef = useRef<HTMLElement | null>(null);
  const closeBtnRef = useRef<HTMLButtonElement | null>(null);
  const renameInputRef = useRef<HTMLInputElement | null>(null);
  const prevOpenRef = useRef(false);

  const normalizedQuery = query.trim().toLowerCase();
  const filtered = normalizedQuery
    ? conversations.filter((conv) => {
        if (conv.title.toLowerCase().includes(normalizedQuery)) return true;
        return conv.messages.some((m) =>
          m.content.toLowerCase().includes(normalizedQuery)
        );
      })
    : conversations;

  useEffect(() => {
    if (editingId) {
      renameInputRef.current?.focus();
      renameInputRef.current?.select();
    }
  }, [editingId]);

  useEffect(() => {
    const wasOpen = prevOpenRef.current;
    prevOpenRef.current = isOpen;

    if (isDesktop) return;

    if (isOpen && !wasOpen) {
      requestAnimationFrame(() => {
        closeBtnRef.current?.focus();
      });
    } else if (!isOpen && wasOpen) {
      requestAnimationFrame(() => {
        restoreFocusRef.current?.focus();
      });
    }
  }, [isDesktop, isOpen, restoreFocusRef]);

  useEffect(() => {
    if (isDesktop || !isOpen) return;

    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key === "Escape") {
        if (editingId) {
          setEditingId(null);
          return;
        }
        event.preventDefault();
        onCloseDrawer();
        return;
      }

      if (event.key === "Tab" && sidebarRef.current) {
        const focusable = Array.from(
          sidebarRef.current.querySelectorAll<HTMLElement>(
            'button:not(:disabled), input:not(:disabled), a[href], [tabindex]:not([tabindex="-1"])'
          )
        ).filter((el) => el.offsetParent !== null);
        if (focusable.length === 0) return;
        const first = focusable[0];
        const last = focusable[focusable.length - 1];
        if (event.shiftKey && document.activeElement === first) {
          event.preventDefault();
          last.focus();
        } else if (!event.shiftKey && document.activeElement === last) {
          event.preventDefault();
          first.focus();
        }
      }
    };

    document.addEventListener("keydown", handleKeyDown);
    return () => document.removeEventListener("keydown", handleKeyDown);
  }, [isDesktop, isOpen, editingId, onCloseDrawer]);

  const startRename = (conv: ConversationMeta) => {
    setEditingId(conv.id);
    setDraftTitle(conv.title);
  };

  const commitRename = (id: string) => {
    const cleaned = draftTitle.trim();
    if (cleaned) {
      onRename(id, cleaned);
    }
    setEditingId(null);
  };

  const handleSelect = (id: string) => {
    onSelect(id);
    if (!isDesktop) {
      onCloseDrawer();
    }
  };

  const handleNewChatClick = () => {
    onNewChat();
    if (!isDesktop) {
      onCloseDrawer();
    }
  };

  const handleSwitchUserClick = () => {
    onSwitchDemoUser();
    if (!isDesktop) {
      onCloseDrawer();
    }
  };

  const isDrawerModal = !isDesktop && isOpen;

  return (
    <>
      {!isDesktop && isOpen && (
        <div
          className="sidebar-backdrop"
          aria-hidden="true"
          onClick={onCloseDrawer}
        />
      )}

      <aside
        ref={sidebarRef}
        id="conversation-sidebar"
        className={`sidebar ${isDesktop ? "sidebar--desktop" : "sidebar--drawer"} ${
          isOpen ? "is-open" : "is-closed"
        }`}
        role={isDrawerModal ? "dialog" : undefined}
        aria-modal={isDrawerModal ? true : undefined}
        aria-label="Danh sách cuộc trò chuyện"
        aria-hidden={!isOpen ? true : undefined}
      >
        <div className="sidebar-inner">
          <div className="sidebar-brand">
            <div className="brand-mark-group">
              <span className="dt-monogram" aria-hidden="true">
                DT
              </span>
              <span className="brand-name">DT Food AI</span>
            </div>
            {!isDesktop && (
              <button
                ref={closeBtnRef}
                type="button"
                className="icon-btn"
                onClick={onCloseDrawer}
                aria-label="Đóng danh sách hội thoại"
              >
                <CloseIcon />
              </button>
            )}
          </div>

          <button
            type="button"
            className="new-chat-btn"
            onClick={handleNewChatClick}
          >
            <PlusIcon />
            <span>Cuộc trò chuyện mới</span>
          </button>

          <div className="search-field">
            <label htmlFor="conv-search" className="sr-only">
              Tìm kiếm cuộc trò chuyện
            </label>
            <span className="search-icon" aria-hidden="true">
              <SearchIcon />
            </span>
            <input
              id="conv-search"
              type="search"
              className="search-input"
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder="Tìm cuộc trò chuyện..."
              autoComplete="off"
            />
          </div>

          <nav className="conversation-list-wrap" aria-label="Lịch sử trò chuyện">
            {conversations.length > 0 && (
              <div className="list-group-label">Gần đây</div>
            )}

            {conversations.length === 0 ? (
              <p className="sidebar-empty">
                Chưa có cuộc trò chuyện nào. Bắt đầu bằng một câu hỏi ở khung chat.
              </p>
            ) : filtered.length === 0 ? (
              <p className="sidebar-empty">
                Không tìm thấy cuộc trò chuyện nào khớp từ khóa.
              </p>
            ) : (
              <ul className="conversation-list">
                {filtered.map((conv) => {
                  const isActive = conv.id === activeId;
                  const isEditing = conv.id === editingId;
                  return (
                    <li
                      key={conv.id}
                      className={`conversation-item ${isActive ? "is-active" : ""}`}
                    >
                      {isEditing ? (
                        <form
                          className="rename-form"
                          onSubmit={(e) => {
                            e.preventDefault();
                            commitRename(conv.id);
                          }}
                        >
                          <label htmlFor={`rename-${conv.id}`} className="sr-only">
                            Đổi tên cuộc trò chuyện
                          </label>
                          <input
                            ref={renameInputRef}
                            id={`rename-${conv.id}`}
                            type="text"
                            className="rename-input"
                            value={draftTitle}
                            onChange={(e) => setDraftTitle(e.target.value)}
                            onKeyDown={(e) => {
                              if (e.key === "Escape") {
                                e.stopPropagation();
                                setEditingId(null);
                              }
                            }}
                            maxLength={80}
                          />
                          <button
                            type="submit"
                            className="item-action-btn"
                            aria-label="Lưu tên mới"
                          >
                            <CheckIcon />
                          </button>
                          <button
                            type="button"
                            className="item-action-btn"
                            onClick={() => setEditingId(null)}
                            aria-label="Hủy đổi tên"
                          >
                            <CloseIcon size={15} />
                          </button>
                        </form>
                      ) : (
                        <>
                          <button
                            type="button"
                            className="conversation-select-btn"
                            onClick={() => handleSelect(conv.id)}
                            aria-current={isActive ? "page" : undefined}
                          >
                            <span className="conversation-title">{conv.title}</span>
                          </button>
                          <div className="item-actions">
                            <button
                              type="button"
                              className="item-action-btn"
                              onClick={() => startRename(conv)}
                              aria-label={`Đổi tên ${conv.title}`}
                            >
                              <PencilIcon />
                            </button>
                            <button
                              type="button"
                              className="item-action-btn item-action-btn--danger"
                              onClick={() => onDelete(conv.id)}
                              aria-label={`Xóa ${conv.title}`}
                            >
                              <TrashIcon />
                            </button>
                          </div>
                        </>
                      )}
                    </li>
                  );
                })}
              </ul>
            )}
          </nav>

          <div className="sidebar-footer">
            <div className="demo-user-meta">
              <span className="demo-user-label">Khách demo hiện tại</span>
              <span className="demo-user-id">{demoUserId}</span>
            </div>
            <button
              type="button"
              className="switch-user-btn"
              onClick={handleSwitchUserClick}
            >
              <UserSwitchIcon />
              <span>Đổi khách hàng demo</span>
            </button>
          </div>
        </div>
      </aside>
    </>
  );
}
