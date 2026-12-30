# DT Food AI UI

Giao diện chat web tách riêng dành cho buổi demo, kết nối tới DT Chatbot API (`d:\chat-bot-2`) thông qua proxy server nội bộ (`server.mjs`) để không lộ API key ra trình duyệt và không cần chỉnh sửa mã nguồn của backend.

## Yêu cầu

- Node.js 20 trở lên (máy hiện tại đang dùng Node 26).
- Backend DT Chatbot API (`d:\chat-bot-2`) đang chạy tại `http://localhost:8000` (hoặc cập nhật `CHATBOT_API_URL` trong `.env`).

## Cấu hình `.env`

Sao chép `.env.example` thành `.env` (nếu chưa có) và điền thông tin:

```env
PORT=3000
HOST=127.0.0.1
CHATBOT_API_URL=http://localhost:8000
CHATBOT_API_KEY=your_team_api_key
```

`CHATBOT_API_KEY` chỉ được đọc ở phía server (`server.mjs`) và gắn vào header `Authorization: Bearer <key>` khi gọi `/v1/chat` và `/v1/conversations/{id}`. Trình duyệt không bao giờ nhận giá trị key này.

## Cách chạy demo (2 bước)

1. Terminal 1, khởi động backend DT Chatbot API:

```powershell
cd d:\chat-bot-2
.\.venv\Scripts\python.exe -m uvicorn app.main:app --host 0.0.0.0 --port 8000 --workers 1
```

2. Terminal 2, khởi động giao diện chat:

```powershell
cd d:\dt-chat-ui
npm start
```

Mở trình duyệt tại: `http://localhost:3000`.

## Lệnh phát triển

- `npm install`: cài đặt dependencies.
- `npm run build`: kiểm tra TypeScript và build giao diện vào thư mục `dist/`.
- `npm start`: chạy server BFF proxy + phục vụ bản build tại `http://localhost:3000`.
- `npm run dev:api` và `npm run dev`: chạy riêng proxy (3000) và Vite HMR (5173) khi cần sửa giao diện.

## Tính năng chính

- Quản lý nhiều cuộc trò chuyện: tạo mới, tìm kiếm lọc nhanh, đổi tên, xóa (lưu cục bộ trên trình duyệt).
- Đổi khách hàng demo nhanh (`user_id` mới) để trình bày lại luồng chào hỏi lần đầu và tư vấn/đặt hàng từ đầu.
- Hỗ trợ giao diện Sáng / Tối, responsive trên máy tính, máy tính bảng và điện thoại.
- Thông báo khi yêu cầu được chuyển tới nhân viên tư vấn của DT Food.
- Không hiển thị nguồn RAG hay tên model trên giao diện demo.

## Deploy lên Cloudflare Workers

Repo đã kèm `wrangler.jsonc` và `worker/index.js` để phục vụ đồng thời giao diện tĩnh (SPA trong `dist/`) và các route proxy `/api/*` (`/api/health`, `/api/chat`, `/api/conversations/:id`) trên Cloudflare Workers. Server Node.js `server.mjs` vẫn giữ nguyên cho môi trường chạy cục bộ (`npm start`).

Trên **Cloudflare Dashboard → Workers & Pages → `chatbot-ui`**:

- **Settings → Build**:
  - Build command: `npm run build`
  - Deploy command: `npx wrangler deploy`
- **Settings → Variables and Secrets**:
  - `CHATBOT_API_URL`: URL công khai của backend DT Chatbot API.
  - `CHATBOT_API_KEY` (**Secret**): API key xác thực với backend.

Không ghi `CHATBOT_API_URL` hoặc `CHATBOT_API_KEY` trực tiếp vào `wrangler.jsonc`. Khi chạy thử bằng Wrangler ở máy cục bộ, hãy đặt chúng trong file `.dev.vars` (đã được thêm vào `.gitignore`).
