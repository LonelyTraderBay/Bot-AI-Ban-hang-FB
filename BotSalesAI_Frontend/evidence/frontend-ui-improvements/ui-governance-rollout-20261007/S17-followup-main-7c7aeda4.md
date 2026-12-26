# Kiểm tiếp S17 trên bản demo main 7c7aeda4

Ngày 04/12/2026. Lượt kiểm trên Windows lấy đúng bản dựng demo của GitHub Actions 47274528394. Đã so SHA-256 của toàn bộ 51 tệp với hồ sơ bản dựng; hai phép đo dùng API mô phỏng MSW. [Nguồn bản dựng và CI](main-7c7aeda4-20261204/HANDOFF.md)

## Kết quả mới trên bản demo

| Màn hình và kích thước | Quan sát | Chromium | Firefox |
|---|---|---|---|
| R04, 1440 CSS px | Tab vào liên kết bỏ qua, Enter đưa focus vào nội dung chính, Tab đến **Xem việc cần làm**. Viền focus đặc 2 px, kích hoạt bằng Enter tới R37. | Đạt | Đạt |
| R23, 1440 CSS px | Mở **Nguồn kiến thức mới** bằng bàn phím. Lỗi 422 mô phỏng đưa focus về **Nội dung**, gắn trạng thái không hợp lệ, hiển thị thông báo theo tên ô và giữ hai giá trị nhập. Escape mở xác nhận bỏ thay đổi. Xác nhận xong, focus về **Thêm nguồn kiến thức**. | Đạt | Đạt |
| R37, 390 và 1440 CSS px | Khi vùng bảng giữ focus trước khi mở, Escape đóng hộp thoại và trả focus về đúng nút **Chi tiết thao tác** của dòng đã mở. | 2/2 | 2/2 |
| R54, 390 và 1440 CSS px | Tên tiêu đề hộp thoại và hai nút đóng được nhận diện riêng. Nút biểu tượng đo 44 × 44, nút ở chân đo 64 × 44 CSS px. Escape trả focus về nút mở. | 2/2 | 2/2 |

Tổng **12/12 ca bàn phím và ngữ nghĩa trình duyệt**, mỗi trình duyệt 6/6. Dữ liệu gốc ghi Chrome 158.0.8127.91 và Firefox do Playwright cung cấp 155.0. [Kết quả chi tiết](main-7c7aeda4-20261204/s17-built-demo-keyboard.json)

### R54 ở mức 200% của trình duyệt

Phép đo dùng hộp thoại **Chi tiết yêu cầu sau bán**, sau khi dữ liệu tải và hiệu ứng mở kết thúc. Hộp thoại **Yêu cầu mới** đã có phép đo riêng trong S19. [Số đo R54 mới](main-7c7aeda4-20261204/s17-r54-detail-native-200.json) · [Số đo S19](main-7c7aeda4-20261204/fe006-native-settled.json)

| Trình duyệt | Chế độ | Viewport và chiều rộng tài liệu | Vùng bấm nhỏ nhất | Quan sát |
|---|---|---|---|---|
| Chromium | Zoom trang 200% | 390 / 390 CSS px | 44 CSS px | Dòng cuối thấy được ngay, phần nội dung không tràn ngang. |
| Firefox | Phóng chữ 200%, tắt zoom toàn trang trong profile kiểm | 320 / 320 CSS px | 53,5 CSS px | Cuộn 334 CSS px đến dòng cuối, chân hộp thoại đứng yên, phần nội dung không tràn ngang. |

## Đối chiếu toàn bộ tám dòng OPEN của S17

| Dòng trong S17 | Bằng chứng hiện có và phần còn thiếu |
|---|---|
| `unslop-paired-desktop-screens-20261110` | Có 7/61 cặp ảnh trước/sau của đợt cũ. Còn 54 cặp ở đúng mốc đó. S19 kiểm bố cục 67 màn hình theo bản hiện hành. [Đo bố cục S19](main-7c7aeda4-20261204/final-geometry-summary.json) |
| `ui-followup-acceptance-20261110` | S19 bổ sung ma trận trạng thái và quyền, có mẫu zoom và phóng chữ. Hồ sơ cũ vẫn thiếu các cặp ảnh, lượt đọc màn hình và kiểm thiết bị thật cho phạm vi đợt đó. [Ma trận hiện hành](main-7c7aeda4-20261204/route-state-role-matrix.json) |
| `ui-remaining-acceptance-20261110` | Đợt cũ có ảnh cho sáu tuyến và ghi các bảng còn cuộn ngang. Chuẩn hiện hành cho phép bảng cần đọc theo hai chiều cuộn trong vùng riêng. Số đo S19 xác minh bề ngang tài liệu ở 390 và 1440 CSS px. Review bảng theo trạng thái, nội dung dài và cách đọc vẫn cần bằng chứng tương ứng. [Kết quả đợt cũ](../../ui-remaining-tables-20261110/RESULT.md) · [Chuẩn bố cục](../../../docs/FRONTEND_SPACING_STANDARD.md#verified-ui-patterns) |
| `pr20-ui-acceptance-20261111` | S19 có CI, ma trận quyền và kiểm trạng thái trên main hiện hành. Trạng thái PR #20 vẫn phản ánh phạm vi đã kiểm của đợt đó. Chưa có nghiệm thu cuối cho phạm vi yêu cầu. [Kết quả S19](main-7c7aeda4-20261204/HANDOFF.md) |
| `accessibility-followup-acceptance-20261111` | Lượt này bổ sung đúng ca còn thiếu là phóng chữ gốc Firefox 200% trong hộp thoại chi tiết R54, kèm phép đo Chromium 200%. Vẫn thiếu các ca hỗ trợ đọc, thiết bị thật và review rộng của dòng này. [Kết quả đợt cũ](../../ui-accessibility-20261111/RESULT.md) |
| `heading-screen-reader-acceptance-20261111` | Có Speech Recap lịch sử cho một luồng R54. Lượt này kiểm lại bằng ngữ nghĩa trình duyệt, số đo và bàn phím. Cần lời đọc thực trên bản hiện hành cho các luồng cần nghiệm thu. [Speech Recap lịch sử](../../ui-screen-reader-heading-20261111/narrator-observation.md) |
| `table-reflow-acceptance-20261112` | Bằng chứng reflow trực tiếp của đợt cũ áp dụng cho R16 và R32. Phạm vi các bảng nhiều thao tác hoặc chỉ đọc khác còn cần review theo chuẩn, loại nội dung và vai trò. [Kết quả bảng](../../ui-table-reflow-20261112/RESULT.md) |
| `zoom-historical-screenshot-reconciliation-20261112` | 16 ảnh W30 của bốn snapshot cũ bị trống. Các ảnh trên bản hiện hành và lượt dựng lại về sau có môi trường riêng. Dòng đối chiếu ảnh gốc vẫn thiếu 16/16 ảnh. [Hồ sơ đối chiếu ảnh](../../ui-zoom-capture-20261112/RESULT.md) |

## Trạng thái nghiệm thu

- **FE-G05** có thêm 12 ca bàn phím/ngữ nghĩa và 2 ca resize gốc ở trên. Windows Narrator đã cài, nhưng Computer Use và môi trường điều khiển giao diện trả `failed to write kernel assets: The system cannot find the path specified. (os error 3)`. Khởi tạo lại vẫn lỗi, nên lượt này chưa thu được Speech Recap. Android Debug Bridge không liệt kê thiết bị. Đánh giá thủ công trên phạm vi rộng, lời đọc thực và thiết bị vật lý còn mở. [Runbook Narrator](../UI012/S36-narrator-speech-recap-runbook-20261004.md) · [Hướng dẫn Speech Recap của Microsoft](https://support.microsoft.com/en-us/accessibility/windows/narrator/chapter-2-narrator-basics)
- **FE-G09** chờ người dùng xác nhận nghiệm thu. [Hướng dẫn gate FE](../../../../botsales-kit/execution/FRONTEND_PLAN_GUIDE.md)
- Hồ sơ [S17](S17-current-evidence.json) tiếp tục `IN_PROGRESS`. Phần theo dõi kỹ thuật [S19](S19-current-evidence-main-7c7aeda4.json) và [bàn giao S20](S20-handoff-main-7c7aeda4.md) áp dụng trong phạm vi demo trên SHA đã ghi.

