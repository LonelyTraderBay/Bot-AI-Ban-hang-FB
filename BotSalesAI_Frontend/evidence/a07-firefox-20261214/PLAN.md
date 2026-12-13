# A07 · Mở bản nháp trên Firefox

Mốc kiểm là `main@2bdfde47`. [Firefox 3/9, lượt 1](https://github.com/LonelyTraderBay/Bot-AI-Ban-hang-FB/actions/runs/49143821644/job/151174706409) hết 15 giây ở bước tìm nút “Sửa đơn nháp”. Bản ghi cuối còn ở danh sách đơn, khung rộng 1440 px. Lượt 2 đạt 72/72 ca trong nhóm này.

## Phạm vi và kế hoạch

1. Đối chiếu `tests/ui-component-layout.spec.ts` với `installReadonlyAddressFixture`, `OrdersPage`, `OrderCustomerName` và `OrderDetailPage`. Dùng Playwright trên bản demo để đo thứ tự cập nhật dữ liệu, thao tác mở DH-1001 và chuyển trang. Kiểm chứng giả thuyết bằng tình huống có kiểm soát trước khi sửa.
2. Đặt kiểm thử hồi quy ở nơi sở hữu A07. Xác nhận ca mới bắt được lỗi cũ và đạt sau sửa. Giữ liên kết thật, thao tác sửa, địa chỉ dài, số lượng, bàn phím, kiểm axe và các khung 320/768/1440 px. Không tăng timeout, tự bấm lại hoặc bỏ kiểm.
3. Chạy nhóm component trên Chromium và Firefox, đối chiếu hồ sơ S17 và các checkpoint bị ảnh hưởng. Chạy `npm run verify` trong Frontend, `node .github/scripts/pre-push-check.mjs` ở gốc và kiểm tra CI theo SHA của PR.

Chỉ thay đổi hành vi sản phẩm khi có bằng chứng lỗi ở ứng dụng. Giữ nguyên dữ liệu lịch sử và các tệp cục bộ tại checkout chính.

## Kết quả điều tra

Ở bản cũ, Escape chỉ đóng danh sách sản phẩm. Hộp thoại còn giữ số lượng đã sửa. Khi A07 mở lại danh sách đơn trên cùng trang, trình duyệt phát sự kiện `beforeunload`. Trong bản demo, `apps/web/src/mocks/browser.ts` xử lý sự kiện ở pha bắt và yêu cầu trình duyệt xác nhận khi còn bản nháp. Trình xử lý chung của tệp kiểm thử tự chấp nhận yêu cầu này. Cả Chromium và Firefox đều phát hiện lần rời bản nháp ngoài dự kiến khi chuyển sang 768 px.

Trong sáu lần chạy Firefox, cả 12 lần chuyển kích thước đều xuất hiện xác nhận rời trang và lỗi Service Worker. Sáu lần đó vẫn mở được đơn. Thử trì hoãn tên khách hàng rồi trả kết quả giữa lúc nhấn và thả chuột cũng vẫn mở được đơn ở cả ba chiều rộng. Chưa tái hiện được chính xác lượt CI mất điều hướng ở 1440 px.

[Kết quả sau sửa](browser-results.json) ghi từng nhóm kiểm tra. Mỗi chiều rộng có trang riêng. A07 xác nhận URL và phản hồi tải chi tiết DH-1001 sau khi bấm liên kết, trước khi tìm nút sửa. Cách này phân biệt được lỗi mở đơn với lỗi hiển thị nút.
