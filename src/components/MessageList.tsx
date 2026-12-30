import { Fragment, useState } from "react";
import type { ChatMessage } from "../types";
import { AlertIcon, CheckIcon, CloseIcon, CopyIcon, RefreshIcon } from "./Icons";

interface MessageListProps {
  messages: ChatMessage[];
  isLoading: boolean;
  errorMessage: string | null;
  canRetry: boolean;
  onRetry: () => void;
  onDismissError: () => void;
}

const URL_PATTERN = /(https?:\/\/[^\s<>()]+[^\s<>().,;:!?'"])/g;

function renderTextWithLinks(text: string): React.ReactNode[] {
  const parts = text.split(URL_PATTERN);
  return parts.map((part, idx) => {
    if (/^https?:\/\//.test(part)) {
      return (
        <a
          key={`${idx}-${part}`}
          href={part}
          target="_blank"
          rel="noopener noreferrer"
          className="message-link"
        >
          {part}
        </a>
      );
    }
    return <Fragment key={idx}>{part}</Fragment>;
  });
}

function FormattedMessageText({ content }: { content: string }) {
  const blocks = content.replace(/\r\n/g, "\n").split(/\n{2,}/);

  return (
    <div className="message-prose">
      {blocks.map((block, blockIdx) => {
        const lines = block.split("\n");
        const nodes: React.ReactNode[] = [];
        let listItems: string[] = [];
        let paragraphLines: string[] = [];

        const flushParagraph = () => {
          if (paragraphLines.length === 0) return;
          nodes.push(
            <p key={`p-${nodes.length}`}>
              {paragraphLines.map((line, i) => (
                <Fragment key={i}>
                  {i > 0 && <br />}
                  {renderTextWithLinks(line)}
                </Fragment>
              ))}
            </p>
          );
          paragraphLines = [];
        };

        const flushList = () => {
          if (listItems.length === 0) return;
          nodes.push(
            <ul key={`ul-${nodes.length}`}>
              {listItems.map((item, i) => (
                <li key={i}>{renderTextWithLinks(item)}</li>
              ))}
            </ul>
          );
          listItems = [];
        };

        for (const rawLine of lines) {
          const bulletMatch = rawLine.match(/^\s*(?:[-•])\s+(.+)$/);
          if (bulletMatch) {
            flushParagraph();
            listItems.push(bulletMatch[1]);
          } else {
            flushList();
            if (rawLine.trim().length > 0 || paragraphLines.length > 0) {
              paragraphLines.push(rawLine);
            }
          }
        }
        flushParagraph();
        flushList();

        return <Fragment key={blockIdx}>{nodes}</Fragment>;
      })}
    </div>
  );
}

export function MessageList({
  messages,
  isLoading,
  errorMessage,
  canRetry,
  onRetry,
  onDismissError,
}: MessageListProps) {
  const [copiedId, setCopiedId] = useState<string | null>(null);

  const handleCopy = async (id: string, text: string) => {
    try {
      await navigator.clipboard.writeText(text);
      setCopiedId(id);
      window.setTimeout(() => {
        setCopiedId((prev) => (prev === id ? null : prev));
      }, 1800);
    } catch {
      const textarea = document.createElement("textarea");
      textarea.value = text;
      textarea.setAttribute("readonly", "true");
      textarea.style.position = "fixed";
      textarea.style.opacity = "0";
      document.body.appendChild(textarea);
      textarea.select();
      try {
        document.execCommand("copy");
        setCopiedId(id);
        window.setTimeout(() => {
          setCopiedId((prev) => (prev === id ? null : prev));
        }, 1800);
      } finally {
        document.body.removeChild(textarea);
      }
    }
  };

  return (
    <div className="thread-column">
      {messages.map((msg) => {
        if (msg.role === "user") {
          return (
            <article
              key={msg.id}
              className="message-row message-row--user"
              aria-label="Tin nhắn của bạn"
            >
              <div className="user-bubble">
                <FormattedMessageText content={msg.content} />
              </div>
            </article>
          );
        }

        const isCopied = copiedId === msg.id;
        const showEscalationNotice = Boolean(msg.escalated || msg.handoffStatus);

        return (
          <article
            key={msg.id}
            className="message-row message-row--assistant"
            aria-label="Phản hồi từ DT Food AI"
          >
            <span className="dt-monogram dt-monogram--sm" aria-hidden="true">
              DT
            </span>
            <div className="assistant-body">
              <FormattedMessageText content={msg.content} />

              {showEscalationNotice && (
                <div className="handoff-notice" role="status">
                  <AlertIcon />
                  <span>Yêu cầu này đã được chuyển tới nhân viên tư vấn của DT Food.</span>
                </div>
              )}

              <div className="message-actions">
                <button
                  type="button"
                  className="copy-btn"
                  onClick={() => handleCopy(msg.id, msg.content)}
                >
                  {isCopied ? <CheckIcon /> : <CopyIcon />}
                  <span>{isCopied ? "Đã sao chép" : "Sao chép"}</span>
                </button>
              </div>
            </div>
          </article>
        );
      })}

      {isLoading && (
        <div
          className="message-row message-row--assistant"
          role="status"
          aria-live="polite"
        >
          <span className="dt-monogram dt-monogram--sm" aria-hidden="true">
            DT
          </span>
          <div className="assistant-body">
            <p className="loading-text">Đang soạn câu trả lời...</p>
          </div>
        </div>
      )}

      {errorMessage && (
        <div className="error-banner" role="alert">
          <div className="error-content">
            <AlertIcon />
            <p>{errorMessage}</p>
          </div>
          <div className="error-actions">
            {canRetry && (
              <button type="button" className="retry-btn" onClick={onRetry}>
                <RefreshIcon />
                <span>Thử lại</span>
              </button>
            )}
            <button
              type="button"
              className="dismiss-error-btn"
              onClick={onDismissError}
              aria-label="Đóng thông báo lỗi"
            >
              <CloseIcon size={16} />
            </button>
          </div>
        </div>
      )}
    </div>
  );
}
