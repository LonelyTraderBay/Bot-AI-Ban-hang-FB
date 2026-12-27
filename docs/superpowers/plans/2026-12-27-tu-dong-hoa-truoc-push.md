# Tự động hóa kiểm tra trước khi đẩy nhánh

Phạm vi đã duyệt ngày 27/12/2026 trên PR #72. Mốc Git `da3efe26`.
Kế hoạch này tiếp nối [đợt cân tải CI](2026-12-26-toi-uu-ci.md).
Giữ nguyên giới hạn audit, ma trận hai trình duyệt, bảo vệ main, lịch sử bằng chứng
và các thay đổi cá nhân ở hai thư mục làm việc riêng.

| Ưu tiên | Việc và nơi thực hiện | Điều kiện hoàn thành |
| --- | --- | --- |
| P0.1 | Chuẩn hóa kích hoạt `.githooks` thông qua bộ cài tại `.github/scripts` | Chạy lại an toàn, bảo vệ hook sẵn có, thử đẩy thật vào kho cục bộ và từ chối đẩy thẳng main. |
| P0.2 | Phân loại manifest và lockfile trong `pre-push-check.mjs` | Chạy audit đúng workspace, FE mức low và BE mức high gồm dev. Lỗi chặn push. |
| P0.3 | Kiểm Backend theo mã và hợp đồng dùng chung | Chạy `npm run verify` gồm lint, db:validate, build, verify:matrix và test một lần. |
| P0.4 | Kiểm Frontend tự động theo tệp ảnh hưởng | Chạy `npm run verify` trọn bộ khi cần. Giữ nguyên dữ liệu người dùng, trả lỗi đúng. |
| P0.5 | Thêm kiểm thử công cụ vào `repository-hygiene.yml` | Kiểm hook, bộ chọn kiểm thử, trình theo dõi CI và kiểm thử mới trên hai hệ điều hành. |
| P1.1 | Mở rộng chọn Playwright dựa trên nguồn và danh mục route FE | Đối chiếu 67 màn hình, chạy hai trình duyệt khi chỉ sửa component. Không lặp spec, báo lỗi khi thiếu dữ liệu bắt buộc. |
| P1.2 | Thêm `post-commit` cập nhật chỉ mục Graphify theo thay đổi | Đúng worktree, bỏ qua tài liệu thuần, tránh chạy chồng và quét lại toàn bộ. Xác minh SHA qua MCP. |
| P1.3 | Đo và bỏ công việc trùng trong cùng lượt kiểm | So sánh kiểm mặc định với kiểm cùng phạm vi, ghi thời gian thực và giới hạn. Không dùng lại kết quả lỗi hay khác đầu vào. |

## Xác minh tích hợp

- Đối chiếu từng nhóm thay đổi bằng `node .github/scripts/pre-push-check.mjs --plan`.
  Kiểm riêng thay đổi chỉ có tài liệu, hợp đồng chung, dependency, mã UI và từng workspace.
- Chạy các bộ `node --test` của repository, thử Git trên kho tạm, kiểm cả ca lỗi và ca đạt.
  Chạy verify, audit hai workspace và E2E trọng điểm. Giữ đủ kiểm trên PR và main.
- Rà lại fingerprint S17 và checkpoint FE liên quan, lưu bằng chứng mới đúng phạm vi.
  Kiểm bằng `npm run test:evidence` trong Frontend và `node scripts/progress.mjs status` trong Kit.
- Ghi thời gian thực trên cùng máy, tách chi phí mới khỏi phần loại bỏ lặp.
  So sánh GitHub Actions theo đúng SHA và lượt chạy. Giữ lịch sử các lần đo trước.

Xem [số đo P1.3 trên Windows](../../DO_LUONG_CI.md#kiểm-trước-push-trên-windows)
ở hai mốc `da3efe26` và `29bb1892`.
