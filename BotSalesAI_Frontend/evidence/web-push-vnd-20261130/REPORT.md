# Kiểm thử Web Push với Android Emulator

## Lượt xác minh ngày 30/11/2026

**Đạt. Pixel Tablet nhận đúng một thông báo Web Push của shop mẫu BotSales P0 A (VND).** Lượt kiểm dùng Android Studio Emulator (Android 16, Chrome 133), tài khoản p0-pilot và bản main tại commit d04665f9. Thiết bị đăng ký qua localhost. Worker gửi thông báo qua FCM thật. Các mốc giờ bên dưới dùng UTC+7.

| Bước | Kết quả |
|---|---|
| Đăng ký thiết bị | API ghi nhận thiết bị **Pixel Tablet · VND · 30/11**. Chrome đã cấp quyền thông báo, service worker hoạt động và thiết bị ở trạng thái **Đang hoạt động** sau lần gửi. |
| Gửi thử | Gửi **một** lệnh thử. API trả HTTP 202. Worker xử lý một lần và gửi **một** yêu cầu đến Firebase Cloud Messaging (FCM), nhận HTTP 201 lúc **00:32:35**. Tác vụ `4ade83f1-8572-4f2b-b0ee-3daada49134d` hoàn tất thành công. |
| Xác nhận trên Pixel Tablet | Lúc **00:32:51**, kiểm tra trên Chrome ghi nhận đúng **một** thông báo khớp tác vụ. Khay thông báo Android hiển thị tiêu đề **Thông báo kiểm tra** và nội dung **Mở BotSales AI để kiểm tra thiết bị.** |
| R37 · Công việc hôm nay | Web Push hiển thị **Bình thường** và **Nhà cung cấp đã tiếp nhận lần gửi thử.** Dấu kiểm mới ghi **00:32:35 30/11/2026**. Nút **Kiểm tra lại** trả HTTP 200 và giữ nguyên mốc của lần gửi thử. |
| R52 · Bản tin & sức khỏe | Web Push hiển thị **Bình thường** với cùng dấu kiểm **00:32:35 30/11/2026**. Nút **Kiểm tra lại** trả HTTP 200 và giữ nguyên mốc. |

Dấu kiểm Web Push của lượt này có hiệu lực đến **00:32:35 01/12/2026**. Ảnh khay Android ghi nhận việc thiết bị hiển thị thông báo. Dấu kiểm R37/R52 ghi nhận việc FCM tiếp nhận yêu cầu gửi.

### Ảnh xác minh

**Pixel Tablet · Thông báo hiển thị trong khay Android**

![Pixel Tablet hiển thị thông báo kiểm tra của BotSales AI](pixel-tablet-notification.png)

**R37 · Dấu kiểm Web Push**

![R37 hiển thị Web Push Bình thường và mốc kiểm tra mới](r37-web-push.png)

**R52 · Dấu kiểm Web Push**

![R52 hiển thị Web Push Bình thường và mốc kiểm tra mới](r52-web-push.png)

Hồ sơ kiểm thử cục bộ lưu biên nhận API, kết quả FCM, kết quả quan sát từ Chrome Android và dấu kiểm R37/R52 theo cùng mã tác vụ.

## Lượt kiểm thử ngày 29/11/2026

29/11/2026 · BotSales AI · shop mẫu BotSales P0 A (VND)

| Bước | Kết quả |
|---|---|
| Mở ứng dụng từ máy ảo | Chrome 133 trên Pixel Tablet Android 16 mở R40 và đọc API shop VND qua localhost cổng 5187. |
| Đăng ký | Chrome và Android đã cấp quyền hiển thị thông báo. Service worker hoạt động. Android tạo đăng ký FCM thật. Lượt lưu đầu trả 503 vì cấu hình Web Push chưa được truyền vào API thử. Sau khi sửa cấu hình, UI lưu bằng HTTP 201 và có đúng một thiết bị. |
| Gửi thử | UI gửi đúng một yêu cầu kiểm tra, API trả 202. Worker xử lý một lần và gửi đúng một POST đến FCM. FCM trả HTTP 201. API đọc lại tác vụ `succeeded`, thiết bị `active`. |
| Android nhận thông báo | Chưa xác minh. Sau 133 giây, khay thông báo và danh sách thông báo của service worker đều chưa có thông báo khớp mã tác vụ. Thông báo có TTL 60 giây. |

Mã tác vụ `24b0bece-5e3b-4cbf-b32f-52ac6dc8ae6f`. Tại thời điểm kết thúc lượt kiểm này, tiến trình thử riêng và bản desktop cổng 5177 vẫn hoạt động. Cấu hình tạm giới hạn vào bản thử localhost. Lượt này xác minh được đăng ký và FCM tiếp nhận, còn thiếu bằng chứng Android hiển thị thông báo.

Hồ sơ kiểm thử cục bộ lưu ảnh đăng ký thiết bị và nhật ký quan sát của lượt này. Dùng chuyển tiếp cổng ADB cho bản localhost. [Tài liệu Android Developers](https://developer.android.com/develop/ui/views/layout/webapps/access-local-server)
