# Cân tải Firefox và đo lại E2E trên PR #72

> Thực hiện từng việc theo quy trình subagent và kiểm tra độc lập trước khi tích hợp.

**Mục tiêu** Giảm thời gian chờ các nhóm E2E bằng số liệu chạy thật, giữ toàn bộ tiêu chuẩn kiểm thử hiện có.

**Thiết kế** Đo nhiều lượt tuần tự cùng commit và cấu hình, dùng báo cáo Playwright gốc để xem cách phân bổ và chọn dữ liệu đại diện gần trung vị khi đủ chứng cứ. Sửa tối thiểu phần cân tải nếu kết quả chứng minh cải thiện, sau đó đo lại nhiều lượt trên GitHub và công bố cả các kết quả bất lợi.

**Công nghệ** GitHub Actions, Node.js, Playwright, Chromium và Firefox.

## Ràng buộc và dữ liệu ban đầu

- Mốc PR `6b1c30f0dafcd1db7019813a1bc9c0a80e3241a2`. Giữ nguyên 43 thay đổi local trong các checkout khác.
- Giữ 802 ID mỗi trình duyệt, 9 nhóm mỗi trình duyệt, 3 worker mỗi nhóm và 6 ca demo. Không giảm audit, Verify, ngưỡng, yêu cầu thành công hay thời hạn.
- Graphify tại mốc trên cho thấy `partitionBrowserTests()` gọi `partitionTests()`, được `run-ci-e2e.mjs` và `ci-partitions.test.mjs` sử dụng. Xác minh trực tiếp các quan hệ và file thay đổi trước khi sửa.
- Firefox 6 cùng 92 ca mất khoảng 5,2, 7,4 và 7,8 phút qua ba lượt. Chưa xác định nguyên nhân chắc chắn. `ci-timings.json` hiện dựa trên một lượt `52117756851`, nên ước lượng là gợi ý.
- Không giả định thời gian chạy giảm ở mọi lượt. Ghi rõ số mẫu, biến động cấp máy, điều kiện và các ca không thành công.

## Phạm vi file

- `BotSalesAI_Frontend/scripts/update-ci-timings.mjs` đọc 18 báo cáo và provenance của một lượt, kiểm mã băm, số worker, tình trạng từng ca và khớp inventory. Chỉ sửa nếu thực sự cần và có test bảo vệ.
- `BotSalesAI_Frontend/scripts/ci-timings.json` là dữ liệu đầu vào dự báo. Sinh bằng lệnh hiện có từ lượt đại diện đã xác minh.
- `BotSalesAI_Frontend/scripts/ci-partitions.mjs`, `BotSalesAI_Frontend/scripts/run-ci-e2e.mjs` và `BotSalesAI_Frontend/tests/ci-partitions.test.mjs` chỉ thay đổi khi số liệu chỉ ra cần thiết.
- `docs/DO_LUONG_CI.md`, S17 và tracker FE cập nhật qua quy trình và công cụ sở hữu tương ứng nếu checksum hoặc phạm vi hồ sơ thay đổi.
- `.github/workflows/frontend.yml`, các gate và cấu hình test giữ nguyên trừ khi kiểm chứng yêu cầu một thay đổi cần thiết và không giảm tiêu chuẩn.

## Các điểm review bắt buộc

1. Lượt thiếu artifact, báo cáo sai checksum hoặc sai SHA không được dùng.
2. Ca thiếu, trùng, bị bỏ qua, retry hoặc thất bại không được tính thành đầy đủ.
3. Danh sách test hiện tại là nguồn sự thật, dữ liệu lịch sử chỉ ảnh hưởng lịch chạy.
4. Thời gian chờ máy, thời gian kiểm thử và thời gian toàn workflow phải tách riêng.
5. Không ghi đè thay đổi local, không sửa bằng chứng lịch sử.

## Việc 1 · Thu số đo trước thay đổi

- [ ] Kiểm tra nhánh, SHA PR, Git status, Graphify và checksum của 43 thay đổi được bảo vệ.
- [ ] Thu ít nhất ba lượt GitHub tuần tự cùng SHA và cùng cấu hình hiện hành. Không chạy chồng vì GitHub có thể hủy lượt cũ và tải máy thay đổi kết quả.
- [ ] Lưu run ID, attempt, SHA, thời gian từng job, thời gian chờ, số ca, lỗi, skip và retry. Thu native JSON đủ 18 nhóm mỗi lượt cùng ID, SHA-256 artifact và báo cáo.
- [ ] Kiểm chứng 802 ID duy nhất mỗi trình duyệt, 6 demo và tất cả gate. Ghi kết quả thiếu hoặc thất bại, không thay bằng kết quả đo ước lượng.
- [ ] So sánh trung vị và khoảng biến thiên từng trình duyệt, nhóm 6 và toàn workflow. Chọn lượt hoàn chỉnh gần trung vị làm đầu vào generator nếu hợp lệ.

## Việc 2 · Cân tải và kiểm thử

- [ ] Đối chiếu các ca và thời gian native với inventory, phân tích nhóm dài nhất và mô phỏng phân bổ theo đúng quy tắc nhóm tệp hiện hành.
- [ ] Nếu có cơ sở cải thiện, sinh `ci-timings.json` bằng `node scripts/update-ci-timings.mjs <thư-mục-bằng-chứng>` từ gốc Frontend, chỉ sau khi xác minh provenance. Không sửa tay đầu ra.
- [ ] Nếu cần đổi thuật toán, viết test thất bại trước cho trường hợp nhóm chậm, danh sách đầy đủ và bất biến khi đầu vào sai. Chạy `node --test tests/ci-partitions.test.mjs`, sửa tối thiểu rồi chạy lại.
- [ ] Với cả Chromium và Firefox, chạy `node scripts/run-ci-e2e.mjs <trình-duyệt> <1/9..9/9> --list` cho đủ 18 nhóm với `BOTSALES_E2E_WORKERS=3`. So sánh tập ID với Playwright discovery, yêu cầu 802 ID duy nhất mỗi trình duyệt.
- [ ] Chạy kiểm tra liên quan, Frontend Verify và kiểm trước push. Review độc lập diff, tác động và test trước khi đẩy.

## Việc 3 · Đo sau và cập nhật bằng chứng

- [ ] Trên commit đã đẩy lên PR #72, chạy ít nhất ba lượt GitHub tuần tự cùng SHA. Thu và kiểm chứng như Việc 1, gồm audit, Chromium, Firefox và demo.
- [ ] So sánh trung vị, khoảng biến thiên, chờ cấp máy, thời gian test nhóm chậm nhất và thời gian CI với các lượt trước. Nêu số liệu từng lượt và giới hạn khi môi trường cấp máy thay đổi.
- [ ] Nếu thay đổi không cải thiện hoặc làm một trình duyệt chậm đáng kể, phân tích bằng chứng và điều chỉnh hoặc loại thay đổi chưa chứng minh hiệu quả. Không hạ tiêu chuẩn để đạt thời gian.
- [ ] Tái xác minh S17 và tracker FE khi checksum thay đổi, giữ liên kết và bằng chứng cũ. Ghi kết quả thực vào báo cáo và PR, phân biệt lỗi sẵn có, các lượt chưa hoàn thành và số liệu đã xác nhận.
- [ ] Xác nhận lần cuối SHA, trạng thái PR và 43 thay đổi local. Không merge nếu chưa được yêu cầu.
