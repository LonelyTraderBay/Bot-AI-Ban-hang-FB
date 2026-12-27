# BotSales AI

Repository tổng hợp cho đặc tả sản phẩm, Frontend React/TypeScript và API Backend NestJS. Mỗi phạm vi có nguồn kế hoạch và bằng chứng riêng.

## Tìm tài liệu và kế hoạch

- [Làm việc với Codex](docs/QUY_TRINH_CODEX.md) hướng dẫn chọn đúng workspace, xác định phạm vi và kiểm tra trước khi bàn giao.
- [Kế hoạch tối ưu CI](docs/superpowers/plans/2026-12-26-toi-uu-ci.md) xếp thứ tự thử nghiệm và nêu cách đo hiệu quả trên GitHub Actions.
- [Danh mục tài liệu và trạng thái kiểm chứng](docs/DANH_MUC_TAI_LIEU.md) dẫn đến nguồn chuẩn, báo cáo sinh và các mốc lịch sử.
- [Kế hoạch Frontend sinh từ tracker](botsales-kit/IMPLEMENTATION_PLAN.md) và [kế hoạch cải tiến UI](BotSalesAI_Frontend/docs/FRONTEND_UI_IMPROVEMENT_PLAN.md#ui-rollout-status) theo dõi hai phạm vi FE và UI riêng.
- [Kế hoạch Backend](BotSalesAI_Backend/BACKEND_PLAN.md#bảng-theo-dõi) ghi tiến độ theo mã BE, kiểm local và điều kiện staging.

## Cấu trúc

- [`botsales-kit/`](botsales-kit/README.md) — sở hữu hợp đồng API, route, quyền, token và tracker FE. Kế hoạch toàn sản phẩm mang mã `Txxx` là tài liệu truy vết chỉ đọc.
- [`BotSalesAI_Frontend/`](BotSalesAI_Frontend/README.md) — workspace React/TypeScript độc lập. `apps/`, `packages/`, `tests/`, `scripts/`, `docs/` và `evidence/` bên trong thuộc phạm vi Frontend.
- `.github/` — workflow cấp repository; workflow Frontend chạy trong `BotSalesAI_Frontend/` và workflow Backend chạy trong `BotSalesAI_Backend/`.
- `AGENTS.md` và `.gitignore` — hướng dẫn ranh giới chung và quy tắc bỏ qua artifact/cache cấp repository; mỗi workspace vẫn giữ hướng dẫn và ignore rule riêng khi cần.
- [`BotSalesAI_Backend/`](BotSalesAI_Backend/README.md) — workspace NestJS độc lập. Phạm vi và bằng chứng của từng đầu việc lưu trong [kế hoạch BE](BotSalesAI_Backend/BACKEND_PLAN.md).

## Chạy Frontend

Mở terminal trong `BotSalesAI_Frontend/`, sau đó chạy:

```bash
npm ci
npm run setup
npm run dev
```

Frontend dùng API mock trong chế độ demo. Tài liệu và trạng thái Backend, dịch vụ ngoài, staging hoặc production không được xác nhận bởi các bước chạy Frontend này.

## Kiểm trước push

Chạy lệnh sau từ gốc repository bằng Node.js 24.

```bash
node .github/scripts/pre-push-check.mjs
```

Lệnh dùng `origin/main` đang có trên máy làm mốc. Kết quả liệt kê thay đổi đã commit, đã stage, chưa stage và chưa được Git theo dõi. Dùng `--plan` để chỉ xem phân loại và danh sách kiểm tra, hoặc `--base <ref>` khi PR nhắm đến nhánh khác.

Lượt kiểm chạy trên nội dung hiện có trong worktree. Lệnh kiểm whitespace của diff, quy tắc Git và SHA-256 của hồ sơ S17 cùng biên nhận Frontend đã đăng ký. Khi kiểm tra thất bại hoặc checksum lệch, lệnh trả mã thoát khác `0` và chỉ ra hồ sơ hoặc tệp liên quan.

Thay đổi Frontend chọn kiểm mã sinh, lint, kiểu dữ liệu và unit test. Các tệp Playwright còn tồn tại trong diff được chạy trên Chromium và Firefox. Thay đổi Backend chọn lint, build và unit test. Thay đổi chỉ gồm tài liệu hoặc bằng chứng lịch sử dùng bộ kiểm Git và checksum.

### Kết hợp với kiểm tra đầy đủ Frontend

Khi kế hoạch chọn đủ bộ kiểm Frontend, thêm `--verify-frontend` để chạy cả `npm run verify` trong cùng lượt.

```bash
node .github/scripts/pre-push-check.mjs --verify-frontend
```

Trong cùng tiến trình, lệnh có thể dùng lại kết quả của `generate:check`, `lint`, `typecheck` và `test`. Cả `verify` và bước tương ứng phải đạt. Nếu thiếu bằng chứng hoặc lệnh, đầu vào hay môi trường thay đổi, bước đó chạy lại. Không lưu kết quả giữa các lượt.

Khi sửa `BotSalesAI_Frontend/scripts/run-verify.mjs`, đối chiếu lại bốn bước và định dạng kết quả trước khi cập nhật SHA-256 `runnerHash` trong [pre-push-check.mjs](.github/scripts/pre-push-check.mjs).

`npm run verify` ghi lại ba báo cáo Git đang theo dõi trong `BotSalesAI_Frontend/evidence/` gồm `source-check.json`, `boundaries.json` và `domain-tests.json`, cùng nhật ký `logs/mock-typecheck.log`. Kiểm tra `git status` trước khi chạy, sao lưu thay đổi cần giữ ngoài worktree và xem `git diff` sau đó.

### Bật Git hook riêng cho worktree (tùy chọn)

Kiểm tra cấu hình hiện có từ gốc repository.

```bash
git config --local --bool --get extensions.worktreeConfig
git config --show-origin --get-all core.hooksPath
git rev-parse --git-path hooks
```

Chỉ bật khi lệnh đầu trả `true`, lệnh thứ hai không có giá trị (mã thoát 1) và thư mục ở lệnh cuối không có hook nào ngoài tệp mẫu `*.sample`. Nếu chưa đủ điều kiện, chạy lệnh kiểm thủ công và giữ nguyên cấu hình chung. Không đặt `core.hooksPath` ở cấp toàn cục hoặc cấp repository.

```bash
git config --worktree core.hooksPath .githooks
```

- [pre-commit](.githooks/pre-commit) kiểm khoảng trắng của thay đổi đã stage và chạy kiểm tra vệ sinh repository.
- [pre-push](.githooks/pre-push) chạy lệnh mặc định với mốc `origin/main` trên máy. Commit đẩy lên phải khớp `HEAD` và worktree phải sạch, kể cả tệp chưa theo dõi. Hook chặn đẩy trực tiếp hoặc xóa `main` và chặn đẩy hoặc xóa tag. Nếu chỉ xóa nhánh khác, hook bỏ qua bộ kiểm.

Để tắt, chạy `git config --worktree --unset core.hooksPath` nếu giá trị vẫn là `.githooks` đã đặt ở trên.

GitHub Actions vẫn phải chạy đầy đủ trên PR và trên `main`. Xem [quy trình Codex](docs/QUY_TRINH_CODEX.md) và [chính sách CI](.github/CI_POLICY.md).

## Giữ repository sạch

Từ repository root, chạy trước khi commit:

```bash
node --test .github/scripts/check-repository-hygiene.test.mjs
node .github/scripts/check-repository-hygiene.mjs
```

Sau khi commit, thêm `--require-clean` để kiểm cả trạng thái checkout. Workflow `repository-hygiene` chạy cùng bộ kiểm trên Ubuntu và Windows cho push/PR. Quy tắc giữ bằng chứng, nơi đặt output tạm và cách khôi phục thay đổi cũ nằm trong [REPOSITORY_HYGIENE.md](REPOSITORY_HYGIENE.md).
