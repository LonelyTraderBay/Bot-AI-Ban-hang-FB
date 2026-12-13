# Chuẩn hóa tài liệu BotSales AI

Kế hoạch ngày 13/12/2026, xuất phát từ `main@6a8879cd`. Phạm vi theo
[danh mục](../../DANH_MUC_TAI_LIEU.md) và [quy trình tiếp nhận Kit](../../../botsales-kit/UPGRADE.md).
Thực hiện theo Superpowers subagent-driven-development, kiểm tra độc lập từng phần.

## Giới hạn và tiêu chí

- Dùng JSON của Kit làm nguồn. Giữ nguyên hành vi ứng dụng, màu đã duyệt và hồ sơ lịch sử.
- Bảo toàn 28 việc FE, 140 checkpoint, trọng số, trạng thái, bằng chứng, kế hoạch T và 114 tệp cục bộ.
- Kiểm cả trường hợp phiên bản trùng nhưng nội dung đổi, token ngoài phạm vi,
  checksum không đúng, liên kết sau khi chuyển thư mục và bản tổng hợp chưa sinh lại.

## P0. Nguồn và đầu ra

- [x] Đồng bộ `botsales-kit/execution/frontend-plan.json` và `FRONTEND_PLAN_GUIDE.md`
  với `contracts/openapi.json` 2.6.1. Ghi chuyển đổi có kiểm soát, xác minh
  `scripts/progress.mjs` và `.github/scripts/pre-push-evidence.mjs` cùng phát hiện
  tệp bị thay ngoài phạm vi. Sinh lại kế hoạch bằng `node botsales-kit/scripts/progress.mjs report`.
  Kiểm `validate`, `status` và biên nhận cũ trên đúng SHA-256.
- [x] Đối chiếu `design/tokens.json` với bản duyệt và Frontend, khóa đúng 30 khóa mới
  và thay đổi duy nhất ở `layout.sidebarCompact` từ 72 xuống 64. Cập nhật hồ sơ
  mở rộng, kiểm thử từ chối thay đổi ngoài phạm vi, chạy `generate-theme.py`
  và `prototype/build.py`. Chạy lại cả hai với `--check` và validator phát hành
  với 9 hợp đồng lịch sử. Giữ nguyên bản duyệt.

## P1. Điều hướng và phiên bản

- [x] Phân định mốc phát hành, phiên bản khai báo và bản nội dung trong danh mục.
  Kiểm nhãn phiên bản ở các đầu mối hiện hành. Dùng `sync-release.py --check`
  cho tài liệu sinh từ đặc tả Kit.
- [x] Sửa 10 đường dẫn trong hai báo cáo tháng 10 ở `BotSalesAI_Frontend/docs`,
  giữ kết luận tại ngày kiểm. Quét lại đích liên kết nội bộ ngoài kho bằng chứng.

## P2. Bảo toàn và ngăn tái diễn

- [x] Phân loại 22 nhóm trùng SHA-256 ở mốc gốc, xác định bản phân phối và
  bằng chứng cần giữ. Hướng dẫn tra theo nguồn, commit, ngày và checksum.
- [x] Thêm phép kiểm tài liệu và ca sai lệch vào `.github/workflows/repository-hygiene.yml`.
  Chạy kiểm thử tại chỗ, kiểm tra đầu ra Frontend, `git diff --check`,
  đối chiếu quyền sở hữu tệp và xác minh lại 114 mã SHA-256 trước khi bàn giao.

## Kết quả xác minh ngày 13/12/2026

- [Kiểm Kit và chính sách](../../../BotSalesAI_Frontend/evidence/frontend-ui-improvements/ui-governance-rollout-20261007/docs-api-tokens-20261213.json) đạt 287/287 với chín hợp đồng lịch sử từ `61fb29eb`, 18/18 ca tự kiểm, 14/14 ca đồng bộ. Kiểm tracker trong bản sao riêng đạt 27/27.
- [Nhật ký Frontend](../../../botsales-kit/execution/frontend-evidence/FE001/verification-docs-20261213.json) ghi 12 bước verify, 301 ca đơn vị, 123 ca mô phỏng và 36 ca Playwright đạt ở lượt kiểm cuối. Bản demo sử dụng MSW. Chromium và Firefox đều hiển thị 67 route ở 390 và 1440 px. Bốn ca tương tác cần dựng lại với cờ điều khiển mock. Giữ kết quả ban đầu trong nhật ký.
- Tái xác minh 17 checkpoint của FE001, FE003, FE006, FE025–FE028 và giữ liên kết với bản cũ. Có 18 biên nhận mới do [FE001.S04](../../../botsales-kit/execution/frontend-evidence/FE001/S04-ci-policy-20261213.json) được kiểm thêm một lần khi bổ sung hướng dẫn CI. Lượt bổ sung đạt 11/11 ca kiểm S17. [Tracker FE](../../../botsales-kit/execution/FRONTEND_PROGRESS.md) xác minh đủ 140 checkpoint. S17 giữ `IN_PROGRESS`. Kiểm trước push đạt 8/8, đối chiếu 141 hồ sơ không lệch checksum.
- [Chính sách CI](../../../.github/CI_POLICY.md) mô tả kiểm tra mới. Kết quả trên là kiểm cục bộ Windows. Chưa chạy GitHub Actions, API thật hoặc kiểm nghiệm thu trên thiết bị trong lần chuẩn hóa này.
- Đối chiếu tên và SHA-256 của 114 tệp cục bộ với danh sách ban đầu trên checkout chính, không có sai lệch.
