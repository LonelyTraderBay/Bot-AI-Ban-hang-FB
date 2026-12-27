# Làm việc với Codex trong BotSales AI

Đọc [AGENTS.md ở gốc repo](../AGENTS.md) và `AGENTS.md` gần tệp cần sửa nhất trong từng workspace liên quan. Nếu chỉ được yêu cầu phân tích, giữ nguyên tệp và cấu hình.

| Workspace | Nguồn công việc hiện hành |
|---|---|
| [Frontend](../BotSalesAI_Frontend/AGENTS.md) | Đọc [phạm vi](../BotSalesAI_Frontend/docs/FRONTEND_SCOPE.md). Từ gốc repo chạy `node botsales-kit/scripts/progress.mjs status` để xem tiến độ FE. Việc UI theo [§16.6](../BotSalesAI_Frontend/docs/FRONTEND_UI_IMPROVEMENT_PLAN.md#ui-rollout-status) và [bằng chứng](../BotSalesAI_Frontend/evidence/REPORT.md). |
| [Backend](../BotSalesAI_Backend/AGENTS.md) | Chọn mã BE và phép kiểm trong [kế hoạch Backend](../BotSalesAI_Backend/BACKEND_PLAN.md#bảng-theo-dõi). |
| [Kit](../botsales-kit/AGENTS.md) | Đọc [START_HERE](../botsales-kit/START_HERE.md). Sửa nguồn chuẩn và dùng công cụ của Kit để sinh lại đầu ra. |

Hai bản Universal `AI_RULES.md` nằm ở [Frontend](../BotSalesAI_Frontend/AI_RULES.md) và [Kit](../botsales-kit/AI_RULES.md), không có bản ở gốc Git. Giữ nguyên từng byte. [STACK_LOCK](../BotSalesAI_Frontend/STACK_LOCK.md) ghi mốc tháng 10/2026. Khi đọc [hướng dẫn kế hoạch FE](../botsales-kit/execution/FRONTEND_PLAN_GUIDE.md), đối chiếu phiên bản với [manifest](../BotSalesAI_Frontend/package.json) và [lockfile](../BotSalesAI_Frontend/package-lock.json), yêu cầu trình duyệt với [README Frontend](../BotSalesAI_Frontend/README.md) mục 2.

## Trước khi sửa hoặc giao triển khai

1. Kiểm quyền đọc, ghi, truy cập GitHub và phân việc cần cho yêu cầu. Xem danh sách skill và công cụ MCP của phiên, đọc `SKILL.md` liên quan và thử truy vấn chỉ đọc đúng đích. Chỉ báo đã dùng những gì thực sự chạy được. Không hỏi lại quyền đã cấp trong cùng phạm vi.
2. Chọn worktree của PR khi xử lý PR và checkout `main` khi yêu cầu áp dụng cho `main`. Tại checkout đã chọn, xác nhận thư mục gốc, nhánh, commit và các thay đổi cần giữ.

   ```sh
   git rev-parse --show-toplevel
   git branch --show-current
   git rev-parse HEAD
   git status --short --branch --untracked-files=all
   git diff --cached
   git diff
   ```

3. Nếu chỉ sửa lời văn, kiểm liên kết và nguồn tham chiếu rồi chuyển đến bước 6. Khi phân tích tác động tới mã hoặc hành vi, mọi lệnh Graphify MCP dùng `project_path` tuyệt đối từ `git rev-parse --show-toplevel`. Đổi worktree thì làm lại bước 2 và gọi lại `graph_stats`. Nếu đường dẫn sai, sửa đích truy vấn trước khi tiếp tục.
4. Đối chiếu commit trong `graph_stats` với `HEAD` và kiểm cả thay đổi cục bộ. Nếu đã bật [hook của worktree](../README.md#kiểm-trước-push), `post-commit` chạy nền `graphify update .` khi có thay đổi mã hoặc cấu hình được nhận diện và chỉ mục đã tồn tại. Chờ lượt đang chạy xong rồi kiểm lại SHA. Khi có lỗi, xem thông báo lúc commit và tệp do `git rev-parse --git-path graphify-post-commit.log` chỉ ra. Nếu đồ thị còn lệch hoặc thiếu mã liên quan, cập nhật đúng chỉ mục khi được phép rồi kiểm lại `graph_stats` và truy vấn MCP. Không bật tiến trình theo dõi hay dựng lại toàn bộ sau mỗi commit. Phiên chỉ đọc giữ nguyên chỉ mục và báo phần còn thiếu.
5. Dùng `get_node` hoặc `query_graph` tìm tệp hay symbol, `get_neighbors` xem phụ thuộc, `affected` lần ngược nơi gọi. Tăng độ sâu khi cần. Đối chiếu mã, hợp đồng, test và workflow với Git và `rg`, kể cả phần thay đổi từ khi lập chỉ mục, đã stage, chưa stage và tệp chưa được theo dõi. Kiểm lại quan hệ suy đoán, kết quả bị cắt hoặc thiếu dữ liệu. Chỉ mục chỉ chứa mã có thể bỏ sót Markdown.
6. Dùng Karpathy (`karpathy-guidelines`) nêu yêu cầu hoặc nguyên nhân đã xác minh, giả định, tệp, luồng ảnh hưởng và tiêu chí đo được. Dùng Ponytail (`full`) sửa nguyên nhân, ưu tiên mã dự án, thư viện chuẩn, tính năng nền tảng rồi thư viện đã cài. Giải thích phần bổ sung, giữ kiểm tra dữ liệu, xử lý lỗi và khả năng truy cập.

## Khi phiên áp dụng quy tắc cá nhân Fast Path và Full Path

**Giải thích và chờ người dùng quyết định trước khi sửa, giao triển khai hoặc đổi cách làm** nếu thiếu đồ thị đúng dự án, Graphify MCP, khả năng phân việc hoặc review bắt buộc, nếu tác động chưa rõ hoặc chỉ dẫn xung đột đáng kể. Chỉ dùng phương án thay thế của repo như Graphify CLI khi quy tắc phiên cho phép.

- **Fast Path** chỉ dành cho việc cục bộ, rõ phạm vi, ít rủi ro, kiểm độc lập được. Ghi kế hoạch, tệp và phép kiểm trong phiên. Triển khai trực tiếp, thêm test khi đổi hành vi và giao một agent khác review.
- **Full Path** dành cho các việc còn lại, gồm kiến trúc, thay đổi nhiều thành phần, phụ thuộc mới hoặc dùng chung, API công khai, migration, logic trọng yếu, bảo mật, tài chính, xử lý đồng thời và rủi ro dữ liệu. Dùng Superpowers `writing-plans` xếp việc theo phụ thuộc và lập kế hoạch kiểm hồi quy. Chờ xác nhận nếu kế hoạch chưa được duyệt hoặc miễn rõ ràng. Với `subagent-driven-development`, giao tuần tự mỗi việc cho một agent riêng. Kiểm thử, tự rà và review độc lập trước khi chuyển việc. Rà độc lập cả bản tích hợp.

Chỉ trưởng phiên phân việc. Mỗi lúc chỉ một người hoặc agent ghi. Chỉ chạy song song các việc đọc độc lập. Người triển khai không tự duyệt. Dùng `ponytail-review` để góp ý trong lần review cuối. Sửa, rà và kiểm lại lỗi thuộc phạm vi.

## Đọc kết quả trên máy

- Chạy Git, tìm kiếm, đọc mã và test bằng lệnh thông thường. RTK lọc đầu ra được hỗ trợ khi bật. Khi chạy riêng lint hoặc gate, dùng lệnh chính thức của workspace hoặc repo. Giữ `npm run lint` và `npm run-script lint` trong danh sách loại trừ RTK của người dùng. Dùng `rtk bypass` khi cần diff gốc, dữ liệu cho máy đọc hoặc lỗi đầy đủ.
- Trong PowerShell mới, chạy `node --version`, `npm --version`, `npx --version` và `python --version`. Đối chiếu `.node-version` và các trường `engines`, `packageManager` trong `package.json` của workspace. Frontend hỗ trợ Node 24, Backend ghim Node 24.22.3 và cả hai ghim npm 11.17.0. Kiểm tra Python trong phiên Codex đang sử dụng công cụ. Nếu lệnh `python` trỏ tới lối tắt Microsoft Store, dùng Python do uv quản lý. GitHub Actions lấy phiên bản và lệnh kiểm tra từ workflow của commit cần xác minh.
- Với log lớn hoặc nhiều tệp, dùng trực tiếp Context Mode. `ctx_execute` lọc dữ kiện, `ctx_batch` gom lượt đọc độc lập. Để tra nhiều lần, dùng `ctx_index` một lần rồi `ctx_search`. Khi cần, dùng `ctx_resume` sau khi rút gọn ngữ cảnh và kiểm lại nguồn đã đổi. Không lồng RTK, không lập chỉ mục bí mật hoặc vượt quyền.
- `ctx-doctor` chẩn đoán lỗi, `ctx-stats` báo số liệu sử dụng. `ctx-upgrade` nâng cấp công cụ. `ctx_purge` xóa dữ liệu đã lập chỉ mục. Chỉ nâng cấp hoặc xóa khi người dùng yêu cầu rõ.

### Ngân sách token cho đầu ra công cụ

Mốc tham khảo cho mỗi lượt đọc là 300 token để kiểm trạng thái, 500 cho một danh sách ca hoặc kết quả CI và 1.500 để lần theo một lỗi hay phụ thuộc. Mở rộng khi cần xem đầy đủ lỗi, diff hoặc bằng chứng. Không cắt phép kiểm hay bỏ qua dữ liệu thiếu để đạt mốc.

Khi có số đo, so sánh đầu ra cho cùng câu hỏi, đầu vào và bộ đếm. Mục tiêu giảm ít nhất 30% số token đưa vào ngữ cảnh, tính bằng `(1 − sau / trước) × 100%`. Chưa đo thì ghi rõ. Không suy ra tổng token hoặc chi phí cả phiên.

Mẫu Playwright `--list` dùng checkout `76c333d2` với `BotSalesAI_Frontend/scripts/ci-timings.json` đã cập nhật (SHA-256 `59583a3c7b76b512dff060f2ab73b59204f9a0cd51ad323e6ad09b0a0d8f4eaf`). Trước khi tóm tắt, đối chiếu SHA, mã băm, số lượng và tập ID của 9 nhóm mỗi trình duyệt. Mỗi trình duyệt có 802 ID duy nhất, không thiếu khóa thời lượng, không lỗi liệt kê.

Đo riêng bước liệt kê bằng `tiktoken 0.14.0` với `o200k_base`. Khi rút gọn JSON và giữ mã băm danh sách ID đã sắp xếp, Chromium giảm từ 129.863 xuống 149 token và Firefox từ 130.030 xuống 148.

## Kiểm tra và bàn giao

Áp dụng Superpowers `verification-before-completion` cho từng việc và bản tích hợp. Khi có thể, tái hiện lỗi rồi kiểm lại sau sửa. Chạy lại phép kiểm của workspace trên bản cuối, đọc kết quả và mã thoát. Báo tệp, luồng ảnh hưởng, lệnh, kết quả thực, mô phỏng, lỗi còn mở và phần chưa chạy.

Không tự push, merge hoặc triển khai. Khi được phép đẩy, [kiểm tra hook của worktree](../README.md#kiểm-trước-push). Dùng `node .github/scripts/pre-push-check.mjs --plan` nếu cần xem trước. Khi hook đã bật, để `git push` chạy bộ kiểm một lần. Chỉ chạy lệnh thủ công bỏ `--plan` khi chưa bật hook.

GitHub Actions không phụ thuộc công cụ Codex trên máy. Kết quả cục bộ không xác nhận CI của một commit. Xem [chính sách CI](../.github/CI_POLICY.md).

Từ gốc repo, dùng biến môi trường `GITHUB_TOKEN` hoặc `GH_TOKEN` có quyền chỉ đọc Actions. Không in giá trị token.

```sh
node .github/scripts/watch-ci.mjs <40-hex-sha> [--main] [--watch]
```

Thay `<40-hex-sha>` bằng SHA đầy đủ. Mặc định lệnh kiểm một lần cho PR. Thêm `--main` cho lượt push lên `main` và `--watch` để chờ tối đa một giờ. Mã thoát `0` khi đủ ba workflow đạt, `1` khi có workflow kết thúc không thành công, `2` khi chưa thể xác nhận, gồm cả sai đầu vào, thiếu quyền hoặc hết thời gian chờ.
