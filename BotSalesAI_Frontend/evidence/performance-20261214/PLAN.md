# Hiệu năng BotSales AI · 14/12/2026

Mốc đối chiếu là `a88104ea`, bao gồm bản sửa A07. Giữ dữ liệu lịch sử và luồng xác thực, phân quyền, che thông tin, kiểm tra schema, khả năng truy cập và hành vi điều hướng. Tách số đo trình duyệt với dữ liệu mô phỏng khỏi kiểm thử Backend và PostgreSQL. Chỉ so sánh cùng phạm vi đo.

## P0

1. Dựng demo trước sửa. Dùng danh mục 67 route và dữ liệu mẫu của UI028 tại 1440 × 900 px trên Chromium và Firefox. Ghi thời gian mở trang, số request và trạng thái. Đo riêng R17 với 20 đơn và 1, 5, 20 khách. Xác nhận chi phí lấy tên theo từng khách bằng bản build gốc.
2. Kiểm thử hồi quy R17 trước sửa. Đối chiếu `listOrders` trong OpenAPI, `orders-service.ts`, `order-data.ts`, MSW, client và luồng vô hiệu hóa cache. Chỉ trả tên được phép đọc, kể cả khi tài khoản đổi quyền hoặc khách đã bị che. Không tạo yêu cầu chi tiết theo từng dòng. Kiểm chứng cùng dữ liệu, kiểm tra API và PostgreSQL cô lập.
3. Rà các bảng có truy vấn trong mỗi dòng. Chỉ sửa chỗ có căn cứ và hợp đồng dữ liệu thích hợp.

## P1

4. Kiểm `dateTime` và tái sử dụng bộ định dạng có giới hạn. So sánh cùng múi giờ, dữ liệu lỗi và chi phí thực thi trên hai engine.
5. Dùng chung phép đo popup giống nhau và điều hướng Playwright trùng nhau, giữ từng điều kiện chờ và dung sai. Chạy các spec bị ảnh hưởng, kể cả A07.
6. Chuẩn hóa đọc request ID ở HTTP Backend. Giữ nguyên giá trị log, lỗi và vòng đời pipe. Kiểm bằng lint, build và kiểm thử Backend.
7. Đo bundle production và xem xét tối ưu bộ xác thực do công cụ build tạo ra. Không bỏ kiểm dữ liệu hoặc sửa tay đầu ra.

## P2 và xác minh

8. Rà schema pipe, dependency và Worker. Đo thao tác PostgreSQL và công việc nền bằng fixture riêng nếu chạy được. Ưu tiên thay đổi đã có kiểm chứng.
9. Chạy lại phép đo P0, thêm kiểm hồi quy ổn định cho số lần gọi và độ đúng. Dùng Ponytail Review để đối chiếu diff. Không khóa CI theo thời gian phụ thuộc máy.
10. Đối chiếu S17 và checkpoint bị tác động, kiểm tra `npm run verify`, `node .github/scripts/pre-push-check.mjs`, lập báo cáo trước và sau, đối chiếu lại 114 mã băm ở checkout chính.
