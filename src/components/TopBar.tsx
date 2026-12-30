import type { ThemeMode } from "../types";
import { MenuIcon, MoonIcon, PlusIcon, SidebarToggleIcon, SunIcon } from "./Icons";

interface TopBarProps {
  title: string;
  theme: ThemeMode;
  isDesktop: boolean;
  isSidebarOpen: boolean;
  toggleButtonRef: React.RefObject<HTMLButtonElement | null>;
  onToggleSidebar: () => void;
  onNewChat: () => void;
  onToggleTheme: () => void;
}

export function TopBar({
  title,
  theme,
  isDesktop,
  isSidebarOpen,
  toggleButtonRef,
  onToggleSidebar,
  onNewChat,
  onToggleTheme,
}: TopBarProps) {
  const nextThemeLabel =
    theme === "dark" ? "Chuyển sang giao diện sáng" : "Chuyển sang giao diện tối";

  return (
    <header className="topbar">
      <div className="topbar-left">
        <button
          ref={toggleButtonRef}
          type="button"
          className={isDesktop ? "icon-btn" : "topbar-menu-btn"}
          onClick={onToggleSidebar}
          aria-expanded={isSidebarOpen}
          aria-controls="conversation-sidebar"
          aria-label={isSidebarOpen ? "Ẩn danh sách hội thoại" : "Mở danh sách hội thoại"}
        >
          {isDesktop ? (
            <SidebarToggleIcon />
          ) : (
            <>
              <MenuIcon />
              <span>Hội thoại</span>
            </>
          )}
        </button>

        <span className="topbar-title" title={title}>
          {title}
        </span>
      </div>

      <div className="topbar-right">
        <button
          type="button"
          className="topbar-new-btn"
          onClick={onNewChat}
          aria-label="Bắt đầu đoạn chat mới"
        >
          <PlusIcon />
          <span className="topbar-new-label">Chat mới</span>
        </button>

        <button
          type="button"
          className="icon-btn"
          onClick={onToggleTheme}
          aria-label={nextThemeLabel}
          title={nextThemeLabel}
        >
          {theme === "dark" ? <SunIcon /> : <MoonIcon />}
        </button>
      </div>
    </header>
  );
}
