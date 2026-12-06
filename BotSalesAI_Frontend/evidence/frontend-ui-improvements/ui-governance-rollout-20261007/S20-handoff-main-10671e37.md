# S20 · Bàn giao kỹ thuật sau PR #59

Ngày đối chiếu 06/12/2026. Bản dựng và các phép đo dùng mã Frontend tại `main@10671e37b9b6b97fb38dadf5d6a851f0961a30f1` với API mô phỏng MSW. [S18](S18-main-10671e37.json) · [S19](S19-current-evidence-main-10671e37.json)

| Hạng mục | Kết quả |
| --- | --- |
| Verify và bản dựng | Demo dựng thành công. 12/12 bước `npm run verify` đạt với mã của main và các liên kết báo cáo đã cập nhật. S17 xác thực bằng chứng thành công, trạng thái `IN_PROGRESS`. [S18](S18-main-10671e37.json) |
| Render và hồi quy | 16/16 ca, Chromium 8/8 và Firefox 8/8. Mỗi trình duyệt đi qua R01–R67. R59 kiểm focus, vùng bấm tối thiểu 44 × 44 CSS px và luồng Enter/Escape ở 320/390 px. R49 kiểm nút cao 44 CSS px, cách thông báo rỗng 8 CSS px. FE013.C04 đạt trên cả hai trình duyệt. [S18](S18-main-10671e37.json) |
| R53 | Cả 18 phép đo nhãn ngày ở 320, 390 và 1440 CSS px đều không chồng nhau. Với khoảng ngày 7 ngày ở 390 px, khoảng cách nhỏ nhất là 28,00 CSS px trên Chromium và 26,43 CSS px trên Firefox. [S18](S18-main-10671e37.json) · [Bằng chứng trước sửa](R53-date-axis-verification-20261206.json) |
| CI trên main | Lần 1 Chromium đạt 9/9, Firefox đạt 8/9 do FE013.C04 hết thời gian chờ tiêu đề trang vận đơn. Lần 2 chạy toàn bộ trên cùng SHA đạt 23/23 job gồm Chromium 9/9, Firefox 9/9 và built-demo cả hai engine. [Job lỗi lần 1](https://github.com/LonelyTraderBay/Bot-AI-Ban-hang-FB/actions/runs/47551865076/job/145773160524) · [Lần 2](https://github.com/LonelyTraderBay/Bot-AI-Ban-hang-FB/actions/runs/47551865076/attempts/2) |
| Kế hoạch FE | `FEPLAN-004` bổ sung tham chiếu từ R55 đến R67 theo nhóm chức năng và các task kiểm toàn ứng dụng. Giữ 28 task, 140 checkpoint cùng trọng số. Việc render 67 route ở lượt này có bằng chứng riêng trong S18–S19. [Kế hoạch sinh từ tracker](../../../../botsales-kit/IMPLEMENTATION_PLAN.md) · [Migration](../../../../botsales-kit/execution/frontend-plan-migrations/FEPLAN-004.json) |

Ma trận trạng thái và phân quyền, phép đo native trước đây và các hồ sơ PR #54, R59/R49 giữ nguyên mốc kiểm. S17 chỉ được cập nhật dấu vân tay của hai tệp tài liệu trỏ sang báo cáo mới. Kết quả đo R04 và bản ghi âm được giữ làm lịch sử. [S17 hiện hành](S17-current-evidence.json) · [S19 PR #54](S19-current-evidence-20261203.json) · [S20 R59/R49](S20-r59-r49-20261205.md) · [Lịch sử R04](S17-r04-talkback-pixel-tablet-20261205.json) · [Âm thanh R04](r04-talkback-pixel-tablet-20261205.ogg)

S17 còn tám mục OPEN. FE-G05 vẫn cần bằng chứng thủ công và thiết bị thật theo phạm vi hiện hành. FE-G09 vẫn chờ nghiệm thu người dùng. TalkBack và phát âm vi-VN nằm ngoài phạm vi nghiệm thu hiện hành. Phiên bàn giao này xác nhận Frontend/MSW.
