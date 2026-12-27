# Làm việc với Codex trong BotSales AI

Đọc [AGENTS.md ở gốc repo](../AGENTS.md) và `AGENTS.md` gần tệp cần sửa nhất trong từng workspace liên quan. Nếu chỉ được yêu cầu phân tích, giữ nguyên tệp và cấu hình.

| Workspace | Nguồn công việc hiện hành |
|---|---|
| [Frontend](../BotSalesAI_Frontend/AGENTS.md) | Đọc [phạm vi](../BotSalesAI_Frontend/docs/FRONTEND_SCOPE.md). Từ gốc repo chạy `node botsales-kit/scripts/progress.mjs status` để xem tiến độ FE. Việc UI theo [§16.6](../BotSalesAI_Frontend/docs/FRONTEND_UI_IMPROVEMENT_PLAN.md#ui-rollout-status) và [bằng chứng](../BotSalesAI_Frontend/evidence/REPORT.md). |
| [Backend](../BotSalesAI_Backend/AGENTS.md) | Chọn mã BE và phép kiểm trong [kế hoạch Backend](../BotSalesAI_Backend/BACKEND_PLAN.md#bảng-theo-dõi). |
| [Kit](../botsales-kit/AGENTS.md) | Đọc [START_HERE](../botsales-kit/START_HERE.md). Sửa nguồn chuẩn và dùng công cụ của Kit để sinh lại đầu ra. |

Hai bản Universal `AI_RULES.md` nằm ở [Frontend](../BotSalesAI_Frontend/AI_RULES.md) và [Kit](../botsales-kit/AI_RULES.md), không có bản ở gốc Git. Giữ nguyên từng byte. [STACK_LOCK](../BotSalesAI_Frontend/STACK_LOCK.md) ghi mốc tháng 10/2026. Khi đọc [hướng dẫn kế hoạch FE](../botsales-kit/execution/FRONTEND_PLAN_GUIDE.md), đối chiếu phiên bản với [manifest](../BotSalesAI_Frontend/package.json) và [lockfile](../BotSalesAI_Frontend/package-lock.json), yêu cầu trình duyệt với [README Frontend](../BotSalesAI_Frontend/README.md) mục 2.

## Trước khi sửa hoặc giao triển khai

1. Kiểm quyền và công cụ thực sự gọi được trong phiên. Chọn worktree của PR khi xử lý PR và checkout `main` khi yêu cầu áp dụng cho `main`. Tại checkout đã chọn, xác nhận thư mục gốc, nhánh, commit và các thay đổi cần giữ.

   ```sh
   git rev-parse --show-toplevel
   git branch --show-current
   git rev-parse HEAD
   git status --short --branch --untracked-files=all
   git diff --cached
   git diff
   ```

2. Mọi lệnh Graphify MCP dùng `project_path` là đường dẫn tuyệt đối từ `git rev-parse --show-toplevel` của checkout đã chọn. Dùng `graph_stats` để đối chiếu commit của chỉ mục với `HEAD` tại cùng worktree. Khi đổi worktree, kiểm lại thư mục gốc, nhánh, `HEAD`, trạng thái Git và `graph_stats`. Nếu chỉ mục lệch `HEAD`, xác nhận lại đúng đích và kiểm `graph_stats` sau khi cập nhật trong phạm vi được phép.
3. Dùng `get_node` hoặc `query_graph` tìm tệp hay symbol, `get_neighbors` xem phụ thuộc, `affected` lần ngược nơi gọi. Tăng độ sâu khi cần. Đối chiếu mã, hợp đồng, test và workflow với Git và `rg`, kể cả phần thay đổi từ khi lập chỉ mục, đã stage, chưa stage và tệp chưa được theo dõi. Kiểm lại quan hệ suy đoán, kết quả bị cắt hoặc thiếu dữ liệu. Chỉ mục chỉ chứa mã có thể bỏ sót Markdown.
4. Dùng Karpathy (`karpathy-guidelines`) nêu yêu cầu hoặc nguyên nhân đã xác minh, giả định, tệp, luồng ảnh hưởng và tiêu chí đo được. Dùng Ponytail (`full`) sửa nguyên nhân, ưu tiên mã dự án, thư viện chuẩn, tính năng nền tảng rồi thư viện đã cài. Giải thích phần bổ sung, giữ kiểm tra dữ liệu, xử lý lỗi và khả năng truy cập.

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

## Kiểm tra và bàn giao

Áp dụng Superpowers `verification-before-completion` cho từng việc và bản tích hợp. Khi có thể, tái hiện lỗi rồi kiểm lại sau sửa. Chạy lại phép kiểm của workspace trên bản cuối, đọc kết quả và mã thoát. Báo tệp, luồng ảnh hưởng, lệnh, kết quả thực, mô phỏng, lỗi còn mở và phần chưa chạy.

Xem [kiểm trước push](../README.md#kiểm-trước-push) và [chính sách CI](../.github/CI_POLICY.md). GitHub Actions không phụ thuộc công cụ Codex trên máy. Kết quả cục bộ không xác nhận CI của một commit. Không tự push, merge hoặc triển khai.
