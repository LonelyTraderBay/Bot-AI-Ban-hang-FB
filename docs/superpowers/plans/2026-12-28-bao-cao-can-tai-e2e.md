# Báo cáo cân tải E2E trên PR #72

## Phạm vi và cách đo

Đối chiếu ba lần chạy Frontend thành công trước điều chỉnh, tại commit `6b1c30f0`, với ba lần chạy Frontend thành công sau điều chỉnh, tại commit `93895055`. Mỗi lần chạy có 23 job Frontend, gồm chín nhóm Chromium, chín nhóm Firefox và job demo. Toàn bộ 23 job của sáu lần trong bảng đều thành công.

Thời gian hoàn tất workflow được tính từ `run_started_at` đến `updated_at` của lần chạy. Thời điểm hoàn tất Chromium và Firefox là thời điểm job cuối trong chín nhóm của trình duyệt kết thúc, tính từ `run_started_at`. Thời gian Firefox 6 là thời lượng bước chạy E2E của riêng nhóm 6. Các cột dùng giây. Thời gian workflow Frontend không phải tổng thời gian của cả ba workflow trong mọi lần chạy.

## Kết quả GitHub Actions

| Phiên bản | Lần chạy | Workflow Frontend | Chromium hoàn tất | Firefox hoàn tất | Bước E2E Firefox 6 |
| --- | --- | ---: | ---: | ---: | ---: |
| Trước | [52161042245 lần 1](https://github.com/LonelyTraderBay/Bot-AI-Ban-hang-FB/actions/runs/52161042245/attempts/1) | 580 | 473 | 555 | 476 |
| Trước | [52161042245 lần 2](https://github.com/LonelyTraderBay/Bot-AI-Ban-hang-FB/actions/runs/52161042245/attempts/2) | 567 | 421 | 537 | 323 |
| Trước | [52161042245 lần 3](https://github.com/LonelyTraderBay/Bot-AI-Ban-hang-FB/actions/runs/52161042245/attempts/3) | 572 | 431 | 545 | 478 |
| **Trung vị trước** | | **572** | **431** | **545** | **476** |
| Sau | [52233518859 lần 1](https://github.com/LonelyTraderBay/Bot-AI-Ban-hang-FB/actions/runs/52233518859/attempts/1) | 635 | 479 | 605 | 310 |
| Sau | [52233518859 lần 2](https://github.com/LonelyTraderBay/Bot-AI-Ban-hang-FB/actions/runs/52233518859/attempts/2) | 653 | 501 | 599 | 521 |
| Sau | [52233518859 lần 4](https://github.com/LonelyTraderBay/Bot-AI-Ban-hang-FB/actions/runs/52233518859/attempts/4) | 649 | 422 | 616 | 397 |
| **Trung vị sau** | | **649** | **479** | **605** | **397** |

Trung vị workflow Frontend tăng 77 giây, khoảng 13,5%. Chromium tăng 48 giây, khoảng 11,1%, và Firefox tăng 60 giây, khoảng 11,0%. Riêng bước E2E Firefox 6 giảm 79 giây, khoảng 16,6%. Thành phần ca của từng nhóm đã thay đổi sau cân tải, nên các nhóm mang cùng số không có cùng nội dung. Tên nhóm và thời gian của riêng nhóm 6 không đủ để kết luận toàn bộ bộ kiểm thử nhanh hơn.

Các số này là ba mẫu cho mỗi phiên bản. Hàng đợi cấp máy và thời gian chạy các ca thay đổi giữa các lần. Ví dụ, lần sau thứ nhất có nhóm Firefox 4 chờ cấp máy 136 giây. Lần sau thứ hai các nhóm Firefox chờ từ 5 đến 7 giây, nhưng nhóm 6 chạy E2E 521 giây. Dữ liệu chưa xác định được phần chậm hơn do thay đổi phân bổ và phần do môi trường GitHub.

## Tình trạng kiểm thử và giới hạn so sánh

- Các báo cáo native đã đối chiếu có 802 ID Chromium và 802 ID Firefox, giữ chín nhóm và ba worker cho mỗi nhóm. Các lượt thành công giữ nguyên Verify, audit, gate và sáu ca demo.
- Trên commit `0193ad5d`, [lượt Frontend 52229846041](https://github.com/LonelyTraderBay/Bot-AI-Ban-hang-FB/actions/runs/52229846041/attempts/1) thất bại ở ca báo cáo marketing trên Firefox. Commit `93895055` đã có bản sửa test chờ phản hồi API và kiểm tra HTTP 200 trước khi tiếp tục kiểm tra địa chỉ. Test này có cùng tên và ID nhưng cách chờ đã đổi giữa hai mốc, nên thời gian hai bộ đo không hoàn toàn cùng điều kiện.
- [Lần 3 của run 52233518859](https://github.com/LonelyTraderBay/Bot-AI-Ban-hang-FB/actions/runs/52233518859/attempts/3) thất bại ở ca kiểm tra focus R37 trên Chromium. Lần này được giữ trong lịch sử và không đưa vào trung vị của các lần thành công. Probe local đầu có năm lượt ở 1440 px dừng vì Axe báo vi phạm trước bước kiểm tra focus. Probe đó quét khi hiệu ứng mở dialog chưa kết thúc. Sau khi bổ sung bước chờ độ mờ đạt 1 như test gốc, probe local cuối đạt 10/10 lượt tại 390 và 1440 px và không tái hiện lỗi focus. Probe cuối chạy trên Windows trong một tiến trình có công cụ theo dõi, nên chưa xác định được nguyên nhân gốc trên GitHub.
- Kiểm thử trên GitHub chạy bản preview với dữ liệu mô phỏng. Probe R37 là kiểm thử local. Các kết quả này không chứng minh hành vi với API thật hoặc trên môi trường sản xuất.

## Nhận xét về dữ liệu phân bổ

Timing thử nghiệm được sinh từ một lượt native của commit `6b1c30f0`. Mô hình dự báo phân bổ mới cân hơn trên chính lượt dùng làm nguồn. Khi dùng hai lượt sau để đánh giá mô phỏng độc lập, dự báo nhóm dài nhất lại cao hơn cách cũ trên cả hai trình duyệt. Đây là dấu hiệu có thể quá khớp một snapshot, không phải bằng chứng trực tiếp về thời gian thực của phương án đối chứng trên cùng máy.

Giữa các lần đo, số job, số worker và điều kiện thành công được giữ nguyên. Lấy trung vị từ nhiều nguồn có thể giảm phụ thuộc vào một lần chạy, nhưng muốn thực hiện cần đối chiếu đầy đủ nguồn, commit, test và checksum của từng báo cáo, đồng thời kiểm chứng bằng các lượt độc lập.

## Quyết định và trạng thái tiếp theo

Khôi phục `ci-timings.json` về dữ liệu trước thử nghiệm vì ba lần đo thành công sau cân tải chưa cho thấy cải thiện toàn bộ Frontend. Giữ lại số liệu thử nghiệm và các kiểm tra hiện hành làm lịch sử. Bản sửa test marketing được xử lý riêng.

**Đang chờ kiểm chứng sau khôi phục.** Chưa có kết quả CI trên commit khôi phục trong báo cáo này. Cần đối chiếu lại checksum hồ sơ liên quan, chạy các kiểm tra và đo trên GitHub trước khi kết luận trạng thái sau cùng.
