# Tiếp nhận bộ chuẩn 2.1.1 mà không mất tiến độ

## Dự án mới hoặc chưa có code/tiến độ
Giải nén cả folder, đặt tên `botsales-kit` cạnh workspace `BotSalesAI_Frontend` trong repository root. Chỉ định folder này là nguồn hiện hành qua hướng dẫn gốc phù hợp. Không chép đè root AGENTS.md/AI_RULES.md. Gửi PROJECT_BUILD_PROMPT_VI.txt cho AI có quyền làm việc; trong phạm vi frontend bắt đầu FE001 hoặc bước đủ dependency từ `node scripts/progress.mjs next` tại kit. Nguồn là `execution/frontend-plan.json` và `frontend-progress.json`; T001–T084 chỉ tham chiếu full-product ngoài scope. Dùng prototype/index.html để xem lại, không lấy làm source sản phẩm.

## Repo đã dùng 2.0/2.1 và có thay đổi riêng
1. Xác minh revision/diff và người đang ghi; sao lưu nguồn kit hiện hành, progress, evidence, handoff, owner-inputs, command-map và các thay đổi riêng. Không reset/clean/stash hoặc chép ZIP chồng tùy tiện.
2. Giải nén bộ mới sang vị trí staging riêng. Bản ZIP 2.1.1 giữ nguyên byte token của 2.1. Trong repo, kiểm thêm [hồ sơ mở rộng](execution/frontend-token-extension-record.json) trước khi thay nguồn hoặc sinh lại theme. So sánh `reference/baseline-v2.1-hashes.json`, `execution/design-adoption.json` và source thật; repo 2.0 cần migrate palette theo docs/03,19.
3. Cập nhật tài liệu/governance/generator và nguồn màu trong phạm vi cho phép. Giữ Universal nguyên bản. Không tạo hai nguồn token chỉnh tay; ánh xạ package sản phẩm như design/IMPLEMENTATION_NOTES.md.
4. Plan mới chỉ bổ sung read-first/điều kiện màu, làm rõ progressRule và T010. Giữ task ID, step ID, priority, dependencies, phase/step weights. Nếu plan repo đã đổi phạm vi, cần reconcile thực; không tự lấy plan của ZIP thay mọi tùy chỉnh.
5. Giữ nguyên task states/owner/history/sourceRootRelative và file evidence thật. Mở các task UI trong execution/design-adoption.json; bản đã làm cần đối chiếu tiêu chí mới. Có thay đổi source thì invalidate đúng task/bằng chứng liên quan bằng cơ chế tracker, không giả PASS. Việc bổ sung tiêu chí chưa được kiểm không tự được xem là đạt chỉ vì hash source không đổi.
6. Sau review diff và quyền tiếp nhận thật, ghi adoption record của repo: hash plan cũ/mới, các tiêu chí ảnh hưởng, cách giữ/kiểm lại bằng chứng, owner và lý do. Cập nhật planSha256 trong tracker một lần như thao tác rebaseline được kiểm soát; không chạy helper đổi hash mù quáng để vượt cổng. Không có lệnh migrate tự động trong gói vì chưa biết tiến độ/tùy chỉnh repo của bạn.
7. Chạy generate/check/validator của gói và test ứng dụng đúng phạm vi; sinh lại báo cáo, xác minh tiến độ không tăng nhờ demo. Cập nhật root loader tới một nguồn hiện hành; cất bộ cũ ở archive rõ ràng, không để AI tự chọn giữa hai bộ cùng hiệu lực.

## Các phiên bản cố ý không cùng số
Phiên bản gói, token, API, baseline nghiệp vụ và Universal được ghi riêng trong `release.json`. API hiện hành phải khớp `info.version` trong OpenAPI. Giữ phiên bản và ngày của các bằng chứng lịch sử theo mốc đã chạy.

## Kiểm tra tại thư mục kit
```bash
python scripts/generate-theme.py --check
python scripts/sync-release.py --check
python prototype/build.py --check
python scripts/test_release_sync.py
node scripts/progress.mjs validate
python scripts/validate-release.py --no-write --historical-contracts "$KIT_21_CONTRACTS"
python scripts/test_release.py --no-write --historical-contracts "$KIT_21_CONTRACTS"
```
Chỉ chạy thêm `node scripts/validate-kit.mjs` trên bản sao riêng vì lệnh này ghi lại `evidence/kit-validation.json`. Các kiểm tra này không kết nối Meta/AI, gửi thông báo hay triển khai hosting. Chúng không thay test sản phẩm hoặc cấp quyền phát hành.

Với Kit đang dùng trong repository này, lấy đúng byte của các tệp hợp đồng lịch sử từ commit `61fb29eb` vào thư mục kiểm riêng. Đặt biến `KIT_21_CONTRACTS` trong shell trỏ tới thư mục đó trước khi chạy hai lệnh dùng `--historical-contracts`. Validator so SHA-256 từng tệp với baseline 2.1 và kiểm tài liệu sinh ở Kit hiện hành. Khi kiểm một bản phân phối lịch sử nguyên vẹn, chạy validator trong chính bản đó.
