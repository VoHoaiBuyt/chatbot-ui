const STARTER_PROMPTS = [
  "Tư vấn giúp em các dòng yến sào hiện có",
  "Rong nho DT Food có những loại nào và cách bảo quản?",
  "Chính sách giao hàng và thanh toán như thế nào?",
  "Em muốn đặt thử 1 hộp yến sào, cần cung cấp thông tin gì?",
];

interface EmptyStateProps {
  onPickPrompt: (prompt: string) => void;
  disabled: boolean;
}

export function EmptyState({ onPickPrompt, disabled }: EmptyStateProps) {
  return (
    <section className="empty-state" aria-label="Bắt đầu cuộc trò chuyện">
      <span className="dt-monogram dt-monogram--lg" aria-hidden="true">
        DT
      </span>
      <h1 className="empty-heading">Hôm nay em có thể hỗ trợ anh/chị điều gì?</h1>
      <p className="empty-subtitle">
        Hỏi về yến sào, rong nho, chính sách giao hàng hoặc đặt thử đơn hàng DT Food.
      </p>

      <div className="starter-grid">
        {STARTER_PROMPTS.map((prompt) => (
          <button
            key={prompt}
            type="button"
            className="starter-card"
            onClick={() => onPickPrompt(prompt)}
            disabled={disabled}
          >
            {prompt}
          </button>
        ))}
      </div>
    </section>
  );
}
