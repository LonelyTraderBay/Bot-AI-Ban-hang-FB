# PR #72 · Dựng song song và chuẩn bị demo sớm

## Mốc đối chiếu

Ở [lượt Frontend tại `cd23857d`](https://github.com/LonelyTraderBay/Bot-AI-Ban-hang-FB/actions/runs/52154047194/attempts/1),
job build chạy 76 giây và hoàn tất ở giây 84 tính từ khi tạo workflow.
Job demo chờ máy 255 giây, chạy 224 giây và hoàn tất ở giây 563.
Nhóm Chromium cuối cùng xong ở giây 451, Firefox ở giây 503 và toàn bộ Frontend ở giây 592.

## 1. Dựng hai bản trên cùng máy

Trong [workflow Frontend](../../../.github/workflows/frontend.yml), chạy đồng thời
`npm run build` và `npm run build:demo` sau khi thiết lập môi trường.
Chỉ đặt `VITE_E2E_MOCK_CONTROL=1` cho lệnh demo. Đợi cả hai lệnh kết thúc,
ghi nhận từng mã thoát và chỉ tải lên khi cả hai thành công.
Thử lỗi riêng từng lệnh và lỗi đồng thời. Trên máy, đối chiếu đường dẫn và SHA-256
của 92 tệp với lượt dựng tuần tự. Bản live phải loại `mockServiceWorker.js`.

## 2. Chuẩn bị trình duyệt trước khi có bản dựng

Cho `built-demo` cài trình duyệt sớm như các nhóm E2E. Trước khi tải bản dựng,
dùng [wait-for-build.mjs](../../../.github/scripts/wait-for-build.mjs) để xác nhận
build thành công. Chỉ nhận đúng SHA, lượt chạy và lần thử. Nếu build lỗi hoặc
hết thời gian chờ, dừng trước khi tải và chạy demo.

Từ gốc repo, chạy `node --test .github/scripts/require-success.test.mjs`.
Trong `BotSalesAI_Frontend`, chạy `node --test tests/ui-shared-api-contract.test.mjs`.
Giữ cả 27 job, Verify, audit và các cổng tổng hợp. Mỗi trình duyệt chạy 9 nhóm,
3 worker mỗi nhóm, đủ 802 ca. Sáu ca demo vẫn chạy riêng trên hai trình duyệt.

## 3. Xác minh và đo trên GitHub

Đồng bộ [quy định CI](../../../.github/CI_POLICY.md) và hồ sơ S17, giữ lịch sử.
Trong Frontend, chạy `npm run test:evidence` và `npm run verify`.
Dùng công cụ Kit tái xác minh `FE001.S04`, `FE006.S05`, kiểm tracker đủ
140/140 và không có checksum lệch. Đối chiếu 43 thay đổi local trước và sau.

Đẩy lên PR #72 qua hook, chưa merge. Đối chiếu cùng commit và lần thử trên cả ba
workflow. Đo riêng thời gian chờ máy, chờ bản dựng và chạy demo để tránh cộng
trùng các bước song song. So sánh thời điểm hoàn tất build, demo, mỗi trình duyệt
và toàn bộ CI với mốc trên. Nếu E2E chậm hơn, kiểm tra nhóm kết thúc cuối và
thời gian xếp hàng, điều chỉnh lịch chạy rồi đo lại.

## 4. Điều chỉnh khi nhóm Chromium phải chờ máy

Ở [lượt `4a2cb3cc`](https://github.com/LonelyTraderBay/Bot-AI-Ban-hang-FB/actions/runs/52158444692),
demo xong ở giây 246 nhưng nhóm Chromium 7 đến giây 252 mới bắt đầu.
Nhóm này kết thúc cuối ở giây 639, chậm hơn mốc Chromium cũ 188 giây.

Thử [cách phân bổ mới](../../../.github/CI_POLICY.md#trình-duyệt-và-phân-bổ-test)
để nhóm Chromium 1 có thể nhường máy sớm. Trong mô phỏng, thời lượng nhóm này
giảm từ 253 xuống 46 giây, tám nhóm còn lại cần 278–281 giây. Giữ 9 nhóm mỗi
trình duyệt và quy tắc gom tệp. Lệnh kiểm tra trong Frontend đạt 29/29 ca.

```sh
node --test tests/ci-partitions.test.mjs tests/ui-shared-api-contract.test.mjs
```

Đối chiếu đủ 802 ID mỗi trình duyệt. Tái xác minh S17, `FE001.S04`,
`FE006.S05` và `FE028.S01`. Đo lại trên GitHub
và ghi kết quả thực tế của cả hai trình duyệt cùng thời gian toàn lượt trên PR #72.
