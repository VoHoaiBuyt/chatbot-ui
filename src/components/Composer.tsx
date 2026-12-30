import { useEffect, useRef } from "react";
import { ArrowUpIcon, StopIcon } from "./Icons";

interface ComposerProps {
  value: string;
  onChange: (value: string) => void;
  onSubmit: () => void;
  onStop: () => void;
  isLoading: boolean;
}

export function Composer({
  value,
  onChange,
  onSubmit,
  onStop,
  isLoading,
}: ComposerProps) {
  const textareaRef = useRef<HTMLTextAreaElement | null>(null);

  useEffect(() => {
    const el = textareaRef.current;
    if (!el) return;
    el.style.height = "auto";
    el.style.height = `${Math.min(el.scrollHeight, 200)}px`;
  }, [value]);

  const handleKeyDown = (event: React.KeyboardEvent<HTMLTextAreaElement>) => {
    if (event.key !== "Enter" || event.shiftKey) return;
    if (event.nativeEvent.isComposing) return;
    event.preventDefault();
    if (!isLoading && value.trim()) {
      onSubmit();
    }
  };

  const handleFormSubmit = (event: React.FormEvent) => {
    event.preventDefault();
    if (isLoading) {
      onStop();
      return;
    }
    if (value.trim()) {
      onSubmit();
    }
  };

  return (
    <div className="composer-region">
      <form className="composer-card" onSubmit={handleFormSubmit}>
        <label htmlFor="chat-input" className="sr-only">
          Nhập tin nhắn cho DT Food AI
        </label>
        <textarea
          ref={textareaRef}
          id="chat-input"
          className="composer-textarea"
          rows={1}
          value={value}
          onChange={(e) => onChange(e.target.value)}
          onKeyDown={handleKeyDown}
          placeholder="Nhập câu hỏi của anh/chị..."
          enterKeyHint="send"
          disabled={false}
        />
        {isLoading ? (
          <button
            type="button"
            className="send-btn send-btn--stop"
            onClick={onStop}
            aria-label="Dừng yêu cầu"
            title="Dừng yêu cầu"
          >
            <StopIcon />
          </button>
        ) : (
          <button
            type="submit"
            className="send-btn"
            disabled={!value.trim()}
            aria-label="Gửi tin nhắn"
            title="Gửi tin nhắn"
          >
            <ArrowUpIcon />
          </button>
        )}
      </form>
      <p className="composer-hint">Nhấn Enter để gửi, Shift + Enter để xuống dòng.</p>
    </div>
  );
}
