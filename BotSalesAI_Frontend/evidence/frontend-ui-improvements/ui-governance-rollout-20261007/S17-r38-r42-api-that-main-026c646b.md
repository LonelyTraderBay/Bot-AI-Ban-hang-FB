# Hồ sơ lịch sử API thật R38 và R42 · 05/12/2026

Bốn ca trình duyệt chạy ở chiều rộng 390 CSS px và mức phóng mặc định trên bản tích hợp PR #58. Frontend dùng bản dựng live từ artifact `15861064038`. Backend được dựng cục bộ từ cùng commit và dùng PostgreSQL, Redis với dữ liệu kiểm thử cô lập. Trình duyệt dùng tài khoản owner của bộ dữ liệu thử. [Commit `026c646b`](https://github.com/LonelyTraderBay/Bot-AI-Ban-hang-FB/commit/026c646b549a571f5588243aee8993488ccf3252) · [Lượt dựng Frontend](https://github.com/LonelyTraderBay/Bot-AI-Ban-hang-FB/actions/runs/47378720366)

## Kết quả trình duyệt

| Màn hình | Trình duyệt | Rộng | Phản hồi GET ghi nhận | Kết quả |
|---|---|---:|---:|---|
| R38 | Chromium 153.0.8010.12 | 390 CSS px | 10/10 HTTP 200 | Đạt |
| R42 | Chromium 153.0.8010.12 | 390 CSS px | 5/5 HTTP 200 | Đạt |
| R38 | Firefox 155.0 | 390 CSS px | 10/10 HTTP 200 | Đạt |
| R42 | Firefox 155.0 | 390 CSS px | 5/5 HTTP 200 | Đạt |

Cả bốn ca mở được hộp thoại, hiển thị các trường cần kiểm và vô hiệu hóa nút gửi khi biểu mẫu chưa đủ dữ liệu. Chiều rộng cuộn của trang là 390 CSS px. Nhật ký ghi nhận phiên API hợp lệ, 0 service worker và 0 yêu cầu ghi từ trình duyệt. Hai bộ kiểm Backend đi kèm đạt 11/11 ca Operations và 26/26 ca Orders trên các bộ dữ liệu thử độc lập.

## Đối chiếu bằng chứng

Tám tệp dưới thư mục kết quả `real-api/` của lần chạy cục bộ khớp SHA-256 với biên bản gốc. Ba tệp mã thoát ghi `0`.

| Tệp trong `real-api/` | SHA-256 |
|---|---|
| `real-api-browser.json` | `f2a81e9e246dec67830a93cd3eed797f98ad07fc4604563de6ba7c7362a64431` |
| `real-api-browser.log` | `3806fbbcbe97a4d482c9e714a0307ff7e8c8f1866548bf368c26c0d40f9c2580` |
| `real-api-browser.exit` | `13bf7b3039c63bf5a50491fa3cfd8eb4e699d1ba1436315aef9cbe5711530354` |
| `r38-backend-full.log` | `3ea7309017dfd39bba11d572eb6d536fcaf3ae9523905f4d0e94470a5b76e2c6` |
| `r38-backend-full.exit` | `13bf7b3039c63bf5a50491fa3cfd8eb4e699d1ba1436315aef9cbe5711530354` |
| `r42-backend-orders-clean.log` | `5250ecd104c50837963c659c4806dd18e67af84f7d74dd49c6a50019e4037150` |
| `r42-backend-orders-clean.exit` | `13bf7b3039c63bf5a50491fa3cfd8eb4e699d1ba1436315aef9cbe5711530354` |
| `stopped-fixtures.json` | `40a12015d360fb4271b7b13693e23a3b52d6f4f26ae120caeb9794927cbd3d9c` |

Kết quả trên áp dụng cho commit `026c646b549a571f5588243aee8993488ccf3252` và phạm vi bốn ca trong bảng. Các phép đo phóng chữ 200% có hồ sơ riêng. [Phóng chữ R38/R42](S17-r38-r42-text-resize-20261204.md) · [S17 hiện hành](S17-current-evidence.json)
