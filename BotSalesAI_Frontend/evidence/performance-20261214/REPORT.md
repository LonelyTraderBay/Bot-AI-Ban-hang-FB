# Hiệu năng BotSales AI ngày 14/12/2026

So sánh mã tại `a88104ea` (đã có bản sửa A07) với các thay đổi cục bộ trên `codex/toi-uu-hieu-nang-botsales`. Windows, Node 24.22.3, npm 11.17.0, Chromium qua Chrome 159.0.8154.58, Firefox 155.0. Dữ liệu tổng hợp. Không truy cập đơn hay thông tin khách hàng đang kinh doanh.

[Phạm vi](PLAN.md) · [Kết quả gốc theo nhóm](results.json) · [Từng màn hình](routes.csv) · [Đo bổ sung](supplement.json)

## 1. R17 giảm số yêu cầu theo số khách

Trước sửa, trang danh sách gọi `listOrders` và tra chi tiết từng khách có mã khác nhau. Với 20 khách, cần tổng cộng 21 yêu cầu. Dữ liệu khách đã có trong truy vấn đơn. Backend nay chỉ chiếu thêm trường tên được phép hiển thị. Đã kiểm tên ở danh sách, quyền, dữ liệu bị che, thông tin bị xóa, API cũ và dữ liệu mới sau khi sửa khách.

| 20 đơn, số khách khác nhau | Yêu cầu HTTP | Lần gọi trình điều khiển PostgreSQL | Trung vị, ms | P95, ms | Byte phản hồi |
|---|---:|---:|---:|---:|---:|
| 1 | 2 → 1 | 26 → 20 | 8,953 → 6,371 | 10,061 → 9,811 | 27.930 → 28.198 |
| 5 | 6 → 1 | 50 → 20 | 11,896 → 5,454 | 14,679 → 6,644 | 29.658 → 28.198 |
| 20 | 21 → 1 | 140 → 20 | 23,270 → 5,191 | 32,710 → 6,502 | 36.178 → 28.238 |

**Phép đo API.** NestJS thật và PostgreSQL 18.7 riêng trên cùng máy, 61 đơn, 208 sự kiện và 40 job. Mỗi nhóm có 20 đơn nháp, làm nóng 5 lượt, đo 30 lượt. Đo từ lúc gửi yêu cầu đến khi đọc và giải mã JSON, kể cả bước tra khách song song ở bản cũ. Số lần gọi `pg.Client.query` gồm cả điều khiển giao dịch. P95 là thời gian mà khoảng 95% mẫu hoàn thành trong ngưỡng đó.

**Phạm vi cải thiện.** Với 20 khách, thời gian lấy đủ tên giảm 77,7% ở trung vị. Nếu chỉ lấy danh sách, cùng nhóm này đo 5,868 → 5,914 ms và tăng 700 byte. Khi cả trang chung một khách, tổng phản hồi có thêm 268 byte. Phần tiết kiệm chủ yếu đến từ bỏ truy vấn phụ.

**Kiểm tra bản tích hợp cuối.** Sau khi gom helper HTTP và chạy bộ kiểm thử, DB có 167 đơn, 2.300 sự kiện và 72 job. Cả ba nhóm vẫn chỉ 1 yêu cầu và 20 lần gọi PostgreSQL. Với 20 khách, trung vị là 8,397 ms và P95 là 10,146 ms. Quy mô khác nên không ghép các số này vào cặp đo phía trên.

**Phép đo trình duyệt.** Bản build production chạy với phản hồi tổng hợp chặn ở Playwright, khung 1.440 × 960 px. Mỗi nhóm 1, 5, 20 khách đo 5 lượt trên mỗi trình duyệt, kiểm đủ 20 liên kết tên. Trước sửa lần lượt 2, 6, 21 yêu cầu liên quan đến danh sách và tên. Sau sửa đúng 1 ở cả 30 lượt. Thời gian từ lúc điều hướng đến khi có đủ tên với 20 khách là 528 → 500 ms trên Chromium và 545 → 516 ms trên Firefox. Đây là số đo trình duyệt với phản hồi mô phỏng, độc lập với phép đo API thật.

- [Backend](../../../BotSalesAI_Backend/apps/api/src/modules/orders/orders-service.ts) lấy `customerName` trên danh sách, không trả tên khi thiếu quyền `customers.read`, khi tên bị che hoặc khi đã xóa thông tin. Giữ hợp đồng 2.6.1 với trường tùy chọn, không thay đường dẫn.
- [R17](../../apps/web/src/modules/orders/index.tsx) dùng tên trực tiếp. Thiếu trường trên API cũ mới tra cứu khi có quyền. Giá trị null hoặc cờ che tên không kích hoạt truy vấn. Sửa hồ sơ làm mới danh sách, kể cả khi ngắt luồng sự kiện. Không thay luồng chi tiết R19.
- [Test R17](../../apps/web/tests/order-customer-name.test.tsx) kiểm số lần gọi, tương thích và phân quyền. Mock khi thiếu quyền hoặc khách bị xóa cũng ẩn thông tin giao hàng trên R17. Ảnh phiếu lấy hàng vẫn cần yêu cầu riêng để kiểm quyền tệp.

## 2. Thời gian mở 67 màn hình

Mỗi bản demo chạy 3 lượt qua 67 đường dẫn trên mỗi trình duyệt. Cả 804 lần mở đều đạt điều kiện của [kịch bản đo](../../scripts/measure-routes.mjs). Chạy trong thư mục Frontend sau khi dựng demo với `VITE_E2E_MOCK_CONTROL=1`.

```powershell
node scripts/measure-routes.mjs "$env:TEMP/routes.json" apps/web/dist-demo 3
```

Playwright dùng cùng trang trong mỗi phiên đo, khung 1.440 × 900 px và MSW. Đồng hồ chạy từ điều hướng đến khi có tiêu đề chính, không còn chỉ báo tải trong vùng chính và thêm hai khung hình. 63 đường dẫn cửa hàng còn phải có phản hồi GET chính đúng trạng thái, gồm 404 dự kiến ở R14 và R36. Bốn trang còn lại kiểm điều kiện hiển thị. Cột GET trong CSV đếm yêu cầu đọc khởi tạo dưới `/api/v2/`, kể cả phiên, luồng sự kiện hoặc yêu cầu bị hủy. Phép đo không bao quát mọi thao tác hay mọi phản hồi nền.

| Mỗi trình duyệt, 201 lượt mỗi bản | Trung vị trước | Trung vị sau | P95 trước | P95 sau |
|---|---:|---:|---:|---:|
| Chromium | 483 ms | 483 ms | 850 ms | 583 ms |
| Firefox | 567 ms | 583 ms | 942 ms | 949 ms |

R17 với dữ liệu demo mặc định giảm tổng GET quan sát từ 6 xuống 5 ở cả 6 lượt sau sửa. R11 trên Chromium dao động 6–7 GET cả trước và sau. Ba mẫu mỗi màn hình và tải máy thay đổi trong lúc chạy kiểm thử khác chưa đủ chứng minh tốc độ toàn ứng dụng tăng. Không dùng các thời gian cục bộ làm ngưỡng CI.

**Đo lại xen kẽ.** Sau một lượt làm nóng, đổi thứ tự bản cũ và mới trong 10 cặp đo cho 12 tổ hợp màn hình và trình duyệt. R42 trên Firefox ban đầu có trung vị 566 → 1.260 ms. Khi đo xen kẽ, cả hai đều 600 ms, mỗi lượt 6 GET. R55 và R56 trên Firefox đo lại lần lượt 566,5 → 566,5 ms và 566,5 → 575 ms. R17 đo lại 510 → 500 ms trên Chromium và 600 → 583 ms trên Firefox. Cả 20 cặp R17 đều giảm từ 6 xuống 5 GET. Xem [dữ liệu từng lượt](supplement.json) để đối chiếu các màn hình còn lại.

## 3. Ngày giờ và kích thước mã tải đầu

| Phép đo | Trước | Sau |
|---|---:|---:|
| Định dạng 1.000 ngày cùng múi giờ, Chromium | 41,74 ms | 0,88 ms |
| Định dạng 1.000 ngày cùng múi giờ, Firefox | 16,80 ms | 0,60 ms |
| JavaScript đầu vào và preload | 2.785.281 B | 2.733.990 B |
| Các tệp trên nén gzip mức 6 từng tệp | 432.007 B | 430.849 B |
| Riêng khối kiểm tra schema | 1.519.719 B | 1.468.094 B |

[dateTime](../../apps/web/src/shared/model/format.ts) chỉ giữ một bộ định dạng theo múi giờ gần nhất. 20 dòng cùng múi giờ cần tạo 1 thay cho 20 bộ. Trên mỗi engine, đối chiếu 96 kết quả ở 4 múi giờ, kể cả giá trị thiếu và sai. Sau khi làm nóng, đo 9 lần xen kẽ, mỗi lần 5.000 phép định dạng và quy đổi về 1.000. Mức giảm này chỉ áp dụng cho hàm định dạng.

[Trình sinh Ajv](../../scripts/contract-validators.mjs) giảm mã lặp kiểm tra các trường bắt buộc. So sánh cùng schema với `loopRequired` 4 và 2 cho kết quả và chi tiết lỗi giống nhau ở 398 schema và 23 tham số × 17 đầu vào, tổng 7.157 phép đối chiếu. Vẫn kiểm tra hợp đồng và giữ CSP. Chi phí xác thực 10.000 đối tượng Order hợp lệ trong phép đo riêng, trung vị 11 lượt, là 13,4 → 14,0 ms trên Chromium và 19 → 20 ms trên Firefox. Lợi ích đo được ở kích thước tệp. Tốc độ xác thực riêng không tăng. Gzip đầu trang chỉ giảm 1.158 byte và bản build vẫn có cảnh báo khối JavaScript lớn.

## 4. Mã dùng chung và hệ thống nền

- [HTTP](../../../BotSalesAI_Backend/apps/api/src/http/response.ts) gom 87 biểu thức lấy mã yêu cầu và [pipe](../../../BotSalesAI_Backend/apps/api/src/http/contract-source.ts) gom 63 chỗ tạo bộ kiểm tra. Giữ nguyên thứ tự, vòng đời và xử lý lỗi. Rà soát đối chiếu sau khai triển helper trên 45 tệp. Giảm 50 dòng nguồn ở phần này trước khi thêm test.
- [Điều hướng](../../tests/session/demo-controls.ts) và [kiểm tra kích thước](../../tests/design/viewport.ts) dùng chung các phép kiểm tương đương. Giữ các bước chờ riêng và dung sai khác nhau. Danh mục Playwright trước và sau đều 1.592 ca ở cấu hình chính. Riêng thư mục tests giảm ròng 101 dòng sau khi cộng tệp helper mới. Không dùng số dòng làm thước đo tốc độ.
- Không bỏ thư viện còn được dùng. Audit Frontend không có cảnh báo. Backend đạt ngưỡng CI high. Audit mọi mức còn 1 cảnh báo low ở `minimatch@11.0.9` qua nhóm ESLint. Không đổi lockfile trong đợt tối ưu này.
- Đọc PostgreSQL của Worker trên cặp dữ liệu ban đầu cho trung vị `pendingOutbox` 0,549 → 0,622 ms và `dueJobs` 0,965 → 0,968 ms, mỗi hàm 2 lần gọi DB. Chưa có cơ sở thay thuật toán. Cơ chế phê duyệt tự động chặn khởi động Redis riêng theo chính sách. Chưa đo toàn tuyến BullMQ/Redis hay công suất xử lý hàng đợi.

## 5. Kiểm chứng

- Kit đạt 544/544 kiểm tra, OpenAPI JSON và YAML khớp, 398 schema hợp lệ. Đã đối chiếu 9 mã băm nguồn của Backend, 67 màn hình, 270 thao tác và 124 kịch bản. Frontend khớp 15 đầu ra, kiểm thử generator đạt 7/7.
- Backend đạt lint, build và 47/47 kiểm thử. Bộ đơn hàng đạt 30/30 trên PostgreSQL riêng. Đã dừng DB thử nghiệm sau khi đo.
- Frontend đạt 12/12 bước verify, gồm 307/307 Vitest. S17 qua 285 bản ghi, 182 dòng phạm vi và 463 mã băm. Trạng thái S17 giữ IN_PROGRESS. Bản demo cuối đạt 6/6 ca Playwright, bao gồm kiểm tra cả 67 màn hình ở 390 và 1.440 px trên hai trình duyệt.
- Lượt kiểm tra sớm đạt 135/136. Ở R18, Firefox tải lại trang do Vite nhận thay đổi tệp mock khi ca đang chạy. Trace xác nhận điều hướng lại ngay sau khi nhập số lượng, trước khi gửi yêu cầu dự toán. Giữ nguyên điều kiện kiểm thử và chạy lại khi mã ổn định.
- Sau khi mã ổn định, 60 tệp Playwright liên quan đạt 1.002/1.002 ca trong một lượt, mỗi trình duyệt 501/501, không bỏ qua, không thử lại. R18 tính dự toán đạt ở 390 px. A07 đạt ở 320, 768 và 1.440 px. [Kết quả theo tệp và task](../../../botsales-kit/execution/frontend-evidence/FE012/verification-performance-20261214.json) tách riêng các ca trên bản demo dựng sẵn.
- Đã đối chiếu và đăng ký lại 97 checkpoint của 26 task, giữ nguyên bằng chứng trước đó. [Tracker Frontend](../../../botsales-kit/execution/FRONTEND_PROGRESS.md) đạt 140/140 trong phạm vi Frontend với API mô phỏng.
- Lệnh `node .github/scripts/pre-push-check.mjs` so với `origin/main` tại `2bdfde47` đạt 15/15, không bỏ qua mục nào. 141 hồ sơ không lệch checksum. 448/448 ca Playwright do lệnh chọn đạt, gồm 224 Chromium và 224 Firefox. Các ca có giao với nhóm 1.002 bên trên, không cộng dồn. SHA-256 log cục bộ là `9ad653953e1f59ab520d14e378d1c487293b726fef1895f57f39abd82583a61c`.
- Kết quả chỉ áp dụng cho bản sửa local, không xác nhận GitHub Actions hoặc triển khai production. Chỉ truy vấn Graphify hiện có và đối chiếu với mã tại checkout. Giữ nguyên 114 tệp chưa theo dõi ở thư mục làm việc chính.
