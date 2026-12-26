# Tái xác minh S19 trên main 7c7aeda4

Hồ sơ ngày 04/12/2026 đối chiếu SHA 7c7aeda4f0e10d387a985e690d03d321bd7d535d với [GitHub Actions 47274528394](https://github.com/LonelyTraderBay/Bot-AI-Ban-hang-FB/actions/runs/47274528394). Bản dựng demo có 51 tệp và SHA-256 94b8972af885cec2d3baac553f32c027c1efefe6ada342321420007d82379210. [Dấu vân tay mã và bản dựng](final-record-inputs.json)

| Phép kiểm | Kết quả |
|---|---|
| CI source và build | 12/12 bước npm run verify đạt. Chromium 785/785 và Firefox 785/785, đủ 18 shard và khớp toàn bộ ID với Playwright discovery tại Windows. Built-demo đạt 6/6. [Verify](exact-hosted-verify.log) · [Playwright](final-browser-summary.json) · [Built-demo](built-demo-summary.json) |
| Bố cục và trạng thái | W28 đo 268 lượt và 2770 vùng bấm trên 67 màn hình, 0 lỗi bố cục/trang. Ma trận có 64 tính năng, 534 ô trạng thái, 7 vai trò và 1349 ô vai trò–trạng thái áp dụng được kiểm trực tiếp. [Số đo](final-geometry-summary.json) · [Ma trận vai trò](route-state-role-matrix.json) · [Ma trận tính năng](route-implementation.json) |
| Hồi quy R37, R38 và R19 | Hai trình duyệt trả focus sau Escape ở R37 tại 390 và 1440 CSS px. Các ca R38 đo inset và vùng bấm. Các ca R19 xác minh phản hồi kho 404 và ngưỡng vùng bấm liên kết khách hàng. [R37](r37-focus-cases.json) · [R38](r38-measurements.json) · [R19](r19-browser-cases.json) |
| Windows | 300/300 Vitest, 59 ca render-contract, 129 tệp ứng dụng được phân loại và 6/6 ca zoom gốc 200% tại R30, R38, R54. Chrome dùng zoom trang và Firefox dùng phóng chữ trên cùng bytes bản dựng CI. [Unit](final-unit-verbose.log) · [Kiểm kê](s19-source-inventory.json) · [Zoom](fe006-native-settled.json) |

Các phép kiểm nghiệp vụ dùng API tổng hợp MSW. Thiết bị vật lý, lời đọc của trình đọc màn hình, API thật, nhà cung cấp ngoài và nghiệm thu người dùng có phạm vi xác minh riêng. [Hồ sơ mới](../S19-current-evidence-main-7c7aeda4.json) · [Hồ sơ PR54](../S19-current-evidence-20261203.json)
