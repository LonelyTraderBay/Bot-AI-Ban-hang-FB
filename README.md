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

**Khi đã duyệt HEAD cho bộ hook, chỉ cần `git push`.** Git chạy bộ kiểm một lần trước khi gửi commit. Để xem trước danh sách tệp và lệnh mà không chạy kiểm tra, dùng `node .github/scripts/pre-push-check.mjs --plan` từ gốc repo với Node.js 24.

### Bật Git hook riêng cho worktree (tùy chọn)

Bản clone mới chưa tự bật hook. Từ gốc worktree đã kiểm tra, duyệt nội dung commit hiện tại rồi truyền SHA đầy đủ của commit đó. Bộ cài dùng nội dung Git của SHA đã duyệt để lưu hook và các script điều phối trong thư mục Git riêng của worktree.

```bash
node .github/scripts/install-git-hooks.mjs --approve="<SHA đã duyệt>"
```

Kiểm tra bằng `git config --show-scope --show-origin --get-all core.hooksPath`. Kết quả cần có đúng một đường dẫn tuyệt đối tới `botsales-hooks/<SHA>/.githooks` ở phạm vi `worktree`. Lệnh có thể chạy lại và nâng cấp cấu hình `.githooks` cũ của dự án. Khi cần đẩy một SHA mới, duyệt SHA đó và chạy lại lệnh trước khi push vì bộ kiểm có thể chạy mã từ checkout. Nếu Git chưa tách cấu hình theo worktree, bộ cài chỉ tự bật `extensions.worktreeConfig` ở repo đơn giản có một worktree. Khi có cấu hình hoặc hook riêng, bộ cài giữ nguyên và báo lý do.

**Khi chưa bật hook**, chạy `node .github/scripts/pre-push-check.mjs` một lần trước khi đẩy. Lệnh dùng tổ tiên chung của `HEAD` và `origin/main` hiện có trên máy. Có thể truyền `--base <ref>` khi kiểm thủ công. Ngoài diff đã commit, lệnh tính cả thay đổi đã stage, chưa stage và tệp chưa được Git theo dõi.

- [pre-commit](.githooks/pre-commit) kiểm khoảng trắng trong diff đã stage và quy tắc vệ sinh repository.
- [post-commit](.githooks/post-commit) chạy nền `graphify update .` cho commit có mã hoặc cấu hình được nhận diện, khi worktree đã có chỉ mục hợp lệ. Hook bỏ qua Markdown thuần và kho bằng chứng, không mở tiến trình theo dõi. Lỗi không làm hỏng commit. Xem thông báo lúc commit và nhật ký lần cập nhật gần nhất tại đường dẫn do `git rev-parse --git-path graphify-post-commit.log` trả về. Đối chiếu SHA bằng `graph_stats` theo [quy trình Codex](docs/QUY_TRINH_CODEX.md).
- [pre-push](.githooks/pre-push) yêu cầu commit đẩy lên khớp `HEAD`, SHA này đã được duyệt và worktree sạch, kể cả tệp chưa theo dõi. Hook chặn đẩy trực tiếp hoặc xóa `main`, chặn đẩy hoặc xóa tag. Nếu chỉ xóa nhánh khác, hook bỏ qua bộ kiểm.

Để tắt, chỉ chạy `git config --worktree --unset core.hooksPath` khi đã xác nhận giá trị và phạm vi như trên.

### Bộ kiểm theo thay đổi

Mọi lượt đều kiểm khoảng trắng trong diff, quy tắc repository và SHA-256 của hồ sơ S17 cùng biên nhận Frontend đã đăng ký. Chỉ sửa Markdown hoặc bằng chứng lịch sử thì dừng ở các bước này.

| Thay đổi | Kiểm tra bổ sung |
|---|---|
| Mã Frontend hoặc workflow Frontend | `npm run verify` trong Frontend và các test Node thay đổi còn tồn tại. |
| Mã Backend hoặc workflow Backend | Một lượt `npm run verify` trong Backend gồm lint, `db:validate`, build, `verify:matrix` và test. |
| Kit | Kiểm kế hoạch. Thay đổi trong `contracts/` hoặc `fixtures/` chọn cả hai workspace, `design/` chọn thêm Frontend. |
| `package.json`, `package-lock.json`, `npm-shrinkwrap.json` hoặc `.npmrc` của workspace | Frontend chạy `npm audit --audit-level=low`, Backend chạy `npm audit --include=dev --audit-level=high` theo workspace thay đổi. |
| CI, Git hook hoặc công cụ repo | Chạy các test công cụ, gồm kiểm trước push, hook và trình theo dõi CI. |

Khi sửa mã web hoặc gói dùng chung của Frontend, bộ chọn đối chiếu [67 route](botsales-kit/contracts/route-manifest.json) với [tệp triển khai](BotSalesAI_Frontend/docs/route-implementation.json). Playwright chạy các kịch bản liên quan và các spec thay đổi còn tồn tại trên Chromium và Firefox. Mã dùng chung hoặc module chưa có trong danh mục dẫn đến kiểm toàn bộ route. Thiếu dữ liệu hoặc spec bắt buộc sẽ làm bước lập kế hoạch thất bại.

Frontend tự chạy `verify` khi được chọn. Cờ `--verify-frontend` chỉ giữ để tương thích. Bốn bước `generate:check`, `lint`, `typecheck` và `test` chỉ dùng lại kết quả trong cùng lượt khi cả `verify` và bước đó đạt, lệnh, đầu vào và môi trường vẫn khớp. Nếu thiếu bằng chứng, bước tương ứng chạy lại. Khi sửa `BotSalesAI_Frontend/scripts/run-verify.mjs`, đối chiếu bốn bước và định dạng kết quả trước khi cập nhật SHA-256 `runnerHash` trong [pre-push-check.mjs](.github/scripts/pre-push-check.mjs).

Lượt kiểm trước push ghi báo cáo Frontend vào thư mục tạm được in khi chạy. Nếu chạy riêng `npm run verify` trong Frontend, xem `git status` và giữ bản sao thay đổi cần bảo vệ trước khi chạy vì lệnh này có thể ghi lại báo cáo trong `evidence/`. Kiểm tra `git diff` sau đó.

Cuối lượt, xem **Bước chậm nhất** và **Tổng thời gian**. Lỗi kiểm tra, checksum lệch hoặc bước bị bỏ qua do thiếu điều kiện đều trả mã khác `0` và chặn push qua hook. Sửa nguyên nhân rồi thử lại.

GitHub Actions vẫn phải chạy đầy đủ trên PR và trên `main`. Xem [quy trình Codex](docs/QUY_TRINH_CODEX.md) và [chính sách CI](.github/CI_POLICY.md).

## Giữ repository sạch

Từ repository root, chạy trước khi commit:

```bash
node --test .github/scripts/check-repository-hygiene.test.mjs
node .github/scripts/check-repository-hygiene.mjs
```

Sau khi commit, thêm `--require-clean` để kiểm cả trạng thái checkout. Workflow `repository-hygiene` chạy cùng bộ kiểm trên Ubuntu và Windows cho push/PR. Quy tắc giữ bằng chứng, nơi đặt output tạm và cách khôi phục thay đổi cũ nằm trong [REPOSITORY_HYGIENE.md](REPOSITORY_HYGIENE.md).
