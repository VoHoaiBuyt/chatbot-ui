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
