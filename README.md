# Lam's Little Kitty 🎀

Starter PWA dùng React + TypeScript + Vite. Thiết kế ưu tiên màn hình iPhone.

## Mở bằng VS Code và chạy lần đầu

1. Giải nén file ZIP.
2. Mở VS Code → File → Open Folder → chọn thư mục `lams-little-kitty`.
3. Mở Terminal → New Terminal.
4. Kiểm tra đã cài Node.js bản LTS: `node -v` và `npm -v`.
5. Chạy các lệnh:

```bash
npm install
npm run dev
```

6. Mở địa chỉ local mà Vite in ra trong terminal (thường là `http://localhost:5173`).

Mở URL Vite hiển thị trong terminal.

## Build production

```bash
npm run build
npm run preview
```

## Deploy

Đẩy project lên GitHub, import repository vào Vercel và deploy với:
- Build command: `npm run build`
- Output directory: `dist`

Sau khi deploy bằng HTTPS, mở link bằng Safari trên iPhone:
1. Chạm nút Share.
2. Chọn Add to Home Screen.
3. Bật Open as Web App nếu iOS hiển thị tùy chọn.
4. Chạm Add.

## Thêm ảnh

Đặt ảnh vào `public/assets/` theo cấu trúc:

```text
public/assets/
  characters/
  backgrounds/
  stickers/
  items/
  branding/
```

Thay emoji placeholder trong `src/App.tsx` bằng ảnh của bạn, ví dụ:
`<img src="/assets/characters/kitty-happy.png" alt="Kitty" />`

Đặt icon 192x192 hoặc 512x512 tại:
`public/assets/branding/app-icon.png`

## Lưu ý dữ liệu

- Nhật ký và tâm trạng hiện được lưu bằng `localStorage` trên trình duyệt/thiết bị.
- Dữ liệu không tự đồng bộ sang điện thoại khác và có thể mất nếu xóa dữ liệu Safari.
- Service worker cache cơ bản cho app shell; cần mở app online ít nhất một lần để tải tài nguyên.
- Chưa có tài khoản, đồng bộ đám mây, thông báo đẩy hoặc mã PIN.
- Nhật ký chu kỳ và tâm trạng là dữ liệu riêng tư: nếu bổ sung đồng bộ, hãy thiết kế xác thực và quyền truy cập cẩn thận.

## Gợi ý bước tiếp theo

1. Thay emoji bằng bộ ảnh nhân vật thống nhất.
2. Tách từng màn hình thành component riêng.
3. Thêm trang cài đặt và nút xóa/xuất dữ liệu.
4. Nếu cần đồng bộ, tích hợp Supabase Auth + database với chính sách Row Level Security.
