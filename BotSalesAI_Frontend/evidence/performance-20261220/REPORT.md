# Hiệu năng BotSales AI đợt hai, 20–21/12/2026

So sánh từ `cb8b86e7` đến `50507b53` trên Windows, Node 24.22.3, Playwright 1.63.0. [Số đo từng bước và SHA-256 của 33 tệp cục bộ](results.json) tách phiên demo dùng MSW khỏi phép đo NestJS và PostgreSQL với dữ liệu tổng hợp. Giảm rõ nhất ở số yêu cầu tìm kiếm, số lần đọc của tracker và truy vấn thông báo nhiều người. Chưa thấy cải thiện đồng đều về thời gian mở trang.

## 67 màn hình trên Chromium và Firefox

Bản ứng dụng sau sửa ở `37aceb36`. Các bước sau chỉ đổi backend và kiểm thử. Chạy [measure-routes.mjs](../../scripts/measure-routes.mjs) từ Frontend trên mỗi bản demo với `node scripts/measure-routes.mjs <đầu-ra.json> apps/web/dist-demo 3`. Mỗi trình duyệt dùng lại một trang 1.440 × 900 px. Cả 804 lượt mở đều đạt điều kiện đo. Đo tới khi có tiêu đề, hết chỉ báo tải, có phản hồi chính đúng trạng thái nếu áp dụng và thêm hai khung hình. GET gồm cả phiên, sự kiện và yêu cầu khởi tạo có thể bị hủy.

| 201 lượt mỗi bản | Tổng GET trước → sau | Trung vị, ms | P95, ms |
|---|---:|---:|---:|
| Chromium qua Chrome 159.0.8154.108 | 1.199 → 1.182 | 483 → 483 | 601 → 583 |
| Firefox 155.0 | 1.200 → 1.182 | 567 → 583 | 934 → 950 |

P95 là ngưỡng thời gian chứa 95% mẫu nhanh nhất. Chỉ có ba lượt mỗi màn hình. Firefox tăng 16 ms ở cả hai chỉ số. Bộ demo dựng sẵn đạt 6/6 ca trên hai trình duyệt. Chưa kiểm tải production, thiết bị thật, phóng chữ hay trình đọc màn hình trong phép đo này.

## 1. Kiểm tiến độ Frontend · OPT-01 · `1d97d8ac`

Đo xen kẽ sáu lượt mỗi bản của [progress.mjs](../../../botsales-kit/scripts/progress.mjs) với lệnh `status`, sau một lượt làm nóng mỗi bản. Cùng dữ liệu ban đầu, đầu ra khớp 140/140 checkpoint. Trung vị 1.981,65 → 487,95 ms. Số lần đọc tệp 4.280 → 518, tổng số byte 420.117.333 → 24.409.896. Chỉ dùng lại mã băm trong một lần tính trạng thái. Kiểm thử tracker từ 28/29 lên 29/29, gồm phát hiện nguồn đã đổi.

## 2. Tra cứu và tìm kiếm · OPT-02–04 · `36d220b7`

Mỗi kịch bản chạy ba lượt trên mỗi trình duyệt. R38 hoãn dữ liệu hộp thoại, còn 10 thay vì 13 GET khi mở trang. Giữ thao tác chọn thủ công khi dữ liệu đến muộn hoặc cần xác minh lại. R23 với vai trò `bot_admin` giảm 5 → 4 GET khi chuyển trang trong ứng dụng. R18 giữ 8 GET khi mở.

Gõ `IPHONE` cách nhau 45 ms ở năm ô trên R06, R18 (sản phẩm và khách hàng), R64 và R66. Tổng 30 cặp đo, giảm 180 → 30 truy vấn, mỗi ô từ sáu xuống một và giữ đúng từ khóa cuối. Đổi lại, ứng dụng chờ 250 ms sau khi gõ, xóa từ khóa có hiệu lực ngay.

## 3. Hồ sơ khách và lịch sử kho · OPT-05–06 · `37aceb36`

Trên cả hai trình duyệt, ba lượt mỗi bên, R08 giữ 9 GET và R16 giảm 9 → 6 GET. Bảng dưới chỉ đo nhóm API liên quan, gửi song song, đọc cả JSON. Mỗi kịch bản API và thông báo dùng bốn lượt làm nóng, 20 lượt đo. Số lần gọi PostgreSQL đếm qua `pg.Client.query`, gồm cả giao dịch.

| Nhóm API | HTTP | Gọi PostgreSQL | Byte | Trung vị, ms | P95, ms |
|---|---:|---:|---:|---:|---:|
| R08 | 4 → 4 | 39 → 39 | 46.988 → 4.393 | 8,974 → 9,493 | 14,457 → 11,246 |
| R16 | 4 → 1 | 28 → 11 | 12.415 → 13.358 | 5,392 → 3,827 | 7,464 → 4,665 |

- R08 lọc theo khách trước khi phân trang. Với 122 vận đơn và 122 yêu cầu, tìm được cả hai bản ghi cũ của khách trong mỗi nhóm, trước đó không tìm thấy bản ghi nào. Giới hạn vận đơn 100 → 10. Đối chứng sau sửa giữ 100 cho 4.394 byte, trung vị 7,697 ms. Lợi ích rõ ở dữ liệu trả về và độ chính xác.
- R16 nhận nhãn theo quyền ngay trong danh sách. Với 20 dòng cùng biến thể, nhãn lặp làm tăng 943 byte. Nhóm đo loại trừ truy vấn bộ lọc kho vốn giữ nguyên. Hai màn hình xóa dữ liệu cũ khi API từ chối đọc, kể cả khi lần thử tiếp theo gặp lỗi tạm thời.

## 4. Thông báo · OPT-07 · `4b6846f2`

[Truy vấn theo sự kiện](../../../BotSalesAI_Backend/apps/api/src/modules/notifications/operation-notices.ts) vẫn giới hạn 10 việc mỗi người. Đo bốn sự kiện đã phát, giữ 40 thông báo. Kiểm thử operations đạt 12/12, gồm chạy đồng thời và chống trùng.

| Số người nhận | Gọi PostgreSQL | Trung vị, ms | P95, ms |
|---|---:|---:|---:|
| 1 | 13 → 13 | 4,896 → 6,239 | 5,488 → 6,732 |
| 5 | 29 → 13 | 12,770 → 6,415 | 13,737 → 6,884 |
| 10 (lượt cuối) | 49 → 13 | 21,424 → 5,836 | 22,643 → 6,130 |

Lượt 10 người đầu đo 23,467 → 7,113 ms. Đo lại khi ít tải cho trung vị 5,862 / 5,719 / 5,229 ms với 1 / 5 / 10 người ở lượt cuối. Một người chậm hơn. Chưa đo chi phí ghi mới hay toàn tuyến Worker, Redis và dịch vụ ngoài.

## 5. Khởi tạo 30 tệp Playwright · OPT-08 · `1c4fef81`

Giảm 8.576 → 8.358 dòng. Trung vị ba lần liệt kê toàn tiến trình 1.080,25 → 1.097,82 ms, cùng 460 ID, mỗi trình duyệt 230. Hai ca FE011 và FE015 trên hai trình duyệt đạt 4/4 mỗi lượt trước và sau. Chế độ dev 20,763 → 20,692 giây, preview 19,374 → 20,652 giây (FE015 giữ dev). Một lượt mỗi chế độ chưa chứng minh tăng tốc. Kiểm TypeScript riêng ngoài cấu hình web vẫn có cùng 37 lỗi trước và sau.

## 6. Phân trang API · OPT-09 · `50c8738e`

Dùng [pagedEnvelope](../../../BotSalesAI_Backend/apps/api/src/http/response.ts) ở 60 điểm thuộc 34 controller, giảm ròng 54 dòng triển khai. Kiểm HTTP đạt 12/12, kiểm đơn vị backend đạt 48/48. Gọi trực tiếp 60 phương thức với dịch vụ mô phỏng. Trên API thật, số HTTP, lần gọi PostgreSQL và byte của ba mẫu giữ nguyên. Trung vị R08 với giới hạn 10 và 100 lần lượt 7,878 → 8,707 và 7,096 → 7,598 ms, R16 3,455 → 4,088 ms. Đo lại tương ứng 8,443 / 7,791 / 3,922 ms. Chưa có bằng chứng tăng tốc.

Một ca danh sách cửa hàng thất bại trước sửa do dữ liệu thừa trên DB dùng lại. Khi dùng bộ dữ liệu độc lập, hai ca cửa hàng đạt 2/2 cả trước và sau. Kiểm catalog đạt 9/10, bỏ qua một ca cần daemon ClamAV.

## 7. Dùng chung thao tác và kiểm phân vùng · OPT-11, OPT-10 · `50507b53`

- Chín tệp kiểm thử và hai hàm dùng chung giảm 2.911 → 2.881 dòng. Trung vị ba lần liệt kê 743,83 → 726,27 ms, giữ nguyên 154 ID. Chạy thật đạt 77/77 trên mỗi trình duyệt, không thử lại hay bỏ qua.
- `node --test tests/ci-partitions.test.mjs` đạt 14/14. Hai trình duyệt kiểm danh sách đồng thời, giữ 20 lệnh, chín phân vùng và 802/802 ID mỗi trình duyệt. Thời gian 21,839 → 11,085 giây, đo khi có bộ kiểm khác chạy cùng là 12,980 giây. Đây là chi phí đối chiếu danh sách. Chưa chạy toàn bộ 1.604 ca trong phép đo này.

## Giới hạn xác minh

[S17](../frontend-ui-improvements/ui-governance-rollout-20261007/S17-current-evidence.json) giữ trạng thái `IN_PROGRESS` và các mục còn mở. Kết quả trên thuộc từng mốc mã cục bộ và các nhóm kiểm cụ thể. Chưa xác nhận GitHub Actions, nghiệm thu của người dùng hay triển khai thực tế.
