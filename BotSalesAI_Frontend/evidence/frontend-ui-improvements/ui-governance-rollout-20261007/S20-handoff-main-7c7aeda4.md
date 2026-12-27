# Bàn giao kỹ thuật Frontend S20 tại 7c7aeda4

Phạm vi bàn giao là Frontend React/TypeScript dùng API mô phỏng MSW. [Hồ sơ S19 hiện hành](S19-current-evidence-main-7c7aeda4.json) khóa mốc mã `7c7aeda4f0e10d387a985e690d03d321bd7d535d`, dấu vân tay và các log kiểm. [Checksum theo tệp và bản dựng](main-7c7aeda4-20261204/final-record-inputs.json)

## Kết quả kỹ thuật

- Tracker FE đạt **140/140 checkpoint**, 28 đầu việc `DONE`, 0 `STALE`, 0 `BLOCKED`. FE012 và FE020 được ghi lại theo dependency qua CLI sau khi kiểm 44 và 104 ca trên hai trình duyệt. [Báo cáo FE](../../../../botsales-kit/execution/FRONTEND_PROGRESS.md) · [Kế hoạch và phiếu FE sinh](../../../../botsales-kit/IMPLEMENTATION_PLAN.md)
- Kiểm nguồn và build đạt 12/12. GitHub Actions kiểm 785/785 ca mỗi trình duyệt, 6/6 built-demo và 268 lượt đo bố cục ở 67 màn hình. Phép đo Windows kiểm lại 6/6 ca zoom gốc 200% trên cùng bản demo CI. [Kết quả S19](main-7c7aeda4-20261204/HANDOFF.md) · [GitHub Actions đúng mốc mã](https://github.com/LonelyTraderBay/Bot-AI-Ban-hang-FB/actions/runs/47274528394/attempts/1)
- Đối chiếu tiêu chuẩn và thành phần qua [catalog UI](../../../apps/web/src/shared/ui/README.md), [quy trình spacing](../../../docs/FRONTEND_SPACING_STANDARD.md) và [ma trận trạng thái](main-7c7aeda4-20261204/route-state-role-matrix.json).

## Chạy bản demo và nghiệm thu

Từ `BotSalesAI_Frontend`, chạy `npm ci`, `npm run setup`, `npm run build:demo`, rồi `npm run preview`. Mở browser context mới để bắt đầu lại dữ liệu mẫu. Cách cấu hình API, tách bản demo/live và các lệnh kiểm có tại [README Frontend](../../../README.md).

| Ca | Điều kiện quan sát |
|---|---|
| R19 · Chi tiết đơn có kho đã mất | Sau phản hồi tra cứu kho `404`, giao diện hiện **Không tìm thấy kho** và ẩn mã kho nội bộ. |
| R37 · Hộp thoại chi tiết thao tác | Mở từ một dòng bằng nút thao tác, nhấn Escape và kiểm focus quay về đúng nút mở tại 390 và 1440 CSS px. |
| R38 · Phê duyệt và ủy quyền | Kiểm đệm 12 px trên và dưới thông báo rỗng, nhịp hàng 12 px trong form ủy quyền và vùng bấm nút tạo tối thiểu 44 px. |
| R05/R06 · Hộp thư | Kiểm bộ lọc, bản nháp khi thu cửa sổ và khả năng bố trí tệp đính kèm. Ba tệp kiểm Inbox đạt 42/42 ca mỗi trình duyệt trong cùng CI. Bản chỉnh Inbox local ngày 25/11 tiếp tục là mốc tham chiếu. |

Khi cần quay lại một mốc để đối chiếu, dùng worktree riêng theo SHA của bảng dấu vân tay và cài lại đúng lockfile. Kết quả nghiệm thu ghi rõ artifact, phương thức quan sát và môi trường đã chạy.

## Phần còn mở

S17 giữ `IN_PROGRESS`. Bằng chứng speech/trình đọc màn hình, kiểm con người, thiết bị thật và quyết định nghiệm thu cuối cần ghi riêng. Các ảnh baseline lịch sử bị lỗi giữ ở đúng mốc lịch sử. Thử nghiệm API thật và phát hành theo điều kiện Backend và môi trường được cấp. [Giới hạn Frontend](../../../docs/KNOWN_GAPS.md) · [Phạm vi](../../../docs/FRONTEND_SCOPE.md)


Lượt kiểm tiếp S17 trên cùng bản demo đạt 12/12 ca bàn phím và 2/2 ca zoom/phóng chữ gốc cho hộp thoại chi tiết R54. [Kết quả và đối chiếu tám dòng còn mở](S17-followup-main-7c7aeda4.md)
