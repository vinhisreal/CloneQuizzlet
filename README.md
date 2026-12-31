# LexiFlip

LexiFlip là ứng dụng web học từ vựng tiếng Anh với nhiều chế độ ôn tập, quản lý bộ thẻ và lưu dữ liệu ngay trong trình duyệt.

## Tính năng

- Học từ vựng qua các chế độ Learn, Flashcards, Quiz, Write và Match.
- Tạo và quản lý nhiều bộ từ vựng.
- Nhập từ vựng hàng loạt từ văn bản, với dấu phân cách tab hoặc tùy chỉnh.
- Theo dõi tiến độ ghi nhớ và xem tổng quan bộ thẻ.
- Giao diện sáng/tối; bộ thẻ và tùy chọn được lưu trong `localStorage` của trình duyệt.

## Chạy trên máy

Yêu cầu Node.js 20 trở lên và npm.

```bash
npm ci
npm run dev
```

Mở URL được Vite hiển thị trong terminal (thường là `http://localhost:5173`).

## Kiểm tra

```bash
npm test
npm run build
```

## Chạy bằng Docker

```bash
docker compose up --build
```

Sau khi build xong, mở `http://localhost:8080`.

## Công nghệ

- React 19 và TypeScript
- Vite
- Vitest
- Nginx (Docker)

## Dữ liệu

Bộ thẻ và tiến độ học được lưu trong bộ nhớ cục bộ của trình duyệt. Xóa dữ liệu trang web trong trình duyệt có thể làm mất dữ liệu này.
