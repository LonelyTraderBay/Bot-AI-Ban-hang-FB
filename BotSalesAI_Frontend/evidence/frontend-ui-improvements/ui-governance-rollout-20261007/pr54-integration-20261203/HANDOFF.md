# Tái xác minh UI028.C04, C05 và S19 trên bản tích hợp PR #54

Các bộ kiểm dùng cây mã ed136c5c5d000e0a9ae8a9aef678faf07f31a3aa, Node 24.22.0 và dữ liệu tổng hợp MSW. Bộ Playwright dùng demo preview. Ca có fixture gắn với mã nguồn dùng dev theo cấu hình của ca đó. Bản demo gồm 51 tệp. [Dấu vân tay mã nguồn, dependency và bản dựng](final-record-inputs.json)

| Phép kiểm | Kết quả |
|---|---|
| Kiểm mã nguồn | Kiểm kê 129 tệp ứng dụng và đối chiếu đủ 67 route. [Log verify](final-verify.log) · [Kiểm kê](s19-source-inventory.json) |
| E2E và built demo | Chromium 783/783, Firefox 783/783, built-demo 6/6. Bộ kiểm W28 đạt 268 lượt đo, không có lỗi trang hoặc bố cục. [Tổng hợp E2E](final-browser-summary.json) · [Bản dựng demo](final-built-serial.log) · [Số đo W28](final-geometry-summary.json) |
| Route, vai trò và trạng thái | 64 tính năng thuộc 67 màn hình, 7 vai trò, 534 ô trạng thái và 1349/1349 ô màn hình × vai trò × trạng thái áp dụng được kiểm trực tiếp. [Ma trận vai trò](../../../../docs/route-state-role-matrix.json) · [Ma trận tính năng](../../../../docs/route-implementation.json) |
| Zoom và hồi quy | Chrome zoom trang và Firefox phóng chữ đạt 6/6 ở 200% trên R30, R38 và R54. Hai ca hồi quy R38 và R19 có số đo theo chiều rộng. [Zoom](fe006-native-settled.json) · [R38](r38-measurements.json) · [R19](r19-measurement.json) |
| Dung lượng JavaScript mở Tổng quan | Chromium 509.073 byte gzip, Firefox 509.073 byte gzip. Ngưỡng là 512.000 byte. [Chromium](demo-preview-metrics-chromium.json) · [Firefox](demo-preview-metrics-firefox.json) |

Có 1 ca cần chạy lại trên cùng cây mã và bản dựng. Bản tổng hợp giữ kết quả lần đầu và lần chạy lại cho từng ca. [Bằng chứng chạy lại](final-browser-summary.json)

## Chạy lại, đặt lại dữ liệu mẫu và quay lại mốc trước sửa

Chạy từ BotSalesAI_Frontend. Dùng npm ci để cài theo lockfile, npm run build:demo để dựng demo và npm run preview để mở bản dựng ở cổng 4173. Đặt VITE_E2E_MOCK_CONTROL=1 cho tiến trình dựng demo khi tái hiện lượt Playwright này. Dùng npm run build để dựng bản live. Bộ kiểm cục bộ chạy npm run verify và node scripts/run-ci-built-demo.mjs. Khi cần đặt lại dữ liệu mẫu, mở demo trong browser context mới. Ca tự động có công cụ mô phỏng gọi setDemoControl với dataset=seed để khởi tạo lại dữ liệu, vai trò và lỗi mô phỏng. [Lệnh Frontend](../../../../README.md#2-chế-độ-chạy)

Chế độ live dùng npm run dev:live, giữ đường dẫn cùng origin /api/v2 và dùng API_PROXY_TARGET trong .env.local cho proxy Vite khi phát triển. Khi cần quay lại mốc trước sửa R38 để so sánh, tạo worktree riêng bằng git worktree add --detach ../botsales-before-r38 73add1cc. Đối chiếu lockfile và checksum theo từng bản dựng. [Cấu hình API](../../../../README.md) · [Phạm vi bàn giao](../../../../docs/FRONTEND_SCOPE.md)

Phạm vi xác minh là Frontend với API tổng hợp. Nghiệm thu người dùng, thiết bị vật lý, lời đọc của trình đọc màn hình, API thật, backend, provider và GitHub Actions có bằng chứng riêng. [Mốc S19 trước tích hợp](../S19-handoff-20261203.md) · [Hồ sơ S19 hiện hành](../S19-current-evidence-20261203.json)
