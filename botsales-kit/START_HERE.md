# BotSales AI — bắt đầu frontend với mock API

Phạm vi người dùng xác nhận ngày 30/09/2026: frontend React/TypeScript hiện có, mock data đủ để nghiệm thu UI và các luồng. Production-Ready/Enterprise-Grade Frontend Architecture là mục tiêu kiểm chứng theo AI_RULES.md, chưa phải kết quả đã đạt. Kit mang phiên bản tài liệu 2.1.1. Metadata và hợp đồng hiện hành ghi API 2.6.1, 67 route và palette Graphite Gold 2.1. [Metadata](release.json) · [OpenAPI](contracts/openapi.json) · [Route manifest](contracts/route-manifest.json)

Trong repo BotSales AI, đọc [AGENTS cấp repo](../AGENTS.md) và [quy trình Codex](../docs/QUY_TRINH_CODEX.md). Tại Kit, đọc [AGENTS](AGENTS.md), [AI_RULES_PROJECT](AI_RULES_PROJECT.md), [kế hoạch FE](IMPLEMENTATION_PLAN.md) và các tài liệu 02, 06, 18 trong `docs/`.

Tại `../BotSalesAI_Frontend/`, đọc `AGENTS.md`, `AI_RULES.md` nguyên bản, `docs/FRONTEND_SCOPE.md` và `evidence/REPORT.md`. Đọc thêm các bản lưu tháng 10/2026 trong `docs/` gồm `PROJECT_CONTEXT.md`, `CONTINUE_FRONTEND.md` và `KNOWN_GAPS.md`. Dùng [lời giao việc](PROJECT_BUILD_PROMPT_VI.txt) khi triển khai FE. Giữ mã hiện có, không chuyển nguyên mẫu HTML thành ứng dụng hay dựng lại stack.

| Vai trò | Nguồn |
|---|---|
| Kế hoạch đọc | IMPLEMENTATION_PLAN.md — 28 task/140 bước frontend |
| Task/tiến độ chuẩn | execution/frontend-plan.json / frontend-progress.json |
| Phiếu/tiến độ đọc | execution/frontend-tasks/FE*.md / FRONTEND_PROGRESS.md |
| Hướng dẫn sinh | execution/FRONTEND_PLAN_GUIDE.md |
| API/UI | contracts/openapi.json, route-manifest.json, permission-catalog.json, design/tokens.json |
| Full-product ngoài scope | execution/plan.json, progress.json, tasks/T*.md, PROGRESS.* — giữ nguyên, chỉ đọc |

Tại Kit, dùng `node scripts/progress.mjs validate`, `node scripts/progress.mjs status` và `node scripts/progress.mjs next` để kiểm tra và xem tiến độ FE ở chế độ chỉ đọc. `node scripts/progress.mjs report` ghi lại báo cáo và phiếu việc, chỉ chạy khi cần sinh lại đầu ra. `--full-product validate|status|next` chỉ đọc kế hoạch 84 task/420 bước gốc. Chạy lệnh ứng dụng theo [README Frontend](../BotSalesAI_Frontend/README.md) trong workspace Frontend.

Nghiệm thu dùng React build demo thật, browser/contract/component tests và dữ liệu MSW tổng hợp có nhãn. Build production phải tách mocks/seed; chưa có backend thật không chặn nghiệm thu mock frontend. Gap contract hoặc gate frontend chưa đạt vẫn cần giải quyết/ghi rõ; không claim từ số route/tài liệu. Không cần credentials provider thật cho UAT mock và không tự gửi tin/chi tiền/triển khai.

Universal3.1 giữ nguyên. Quyết định duyệt Graphite Gold dark-only nằm ở design/decision.json. design/tokens.json là nguồn token hiện hành. Xem execution/FRONTEND_SCOPE_ADOPTION.md về cách bảo toàn ledger toàn sản phẩm.

**Tiếp tục theo quyết định 04/10/2026:** đọc [scope hiện hành](../BotSalesAI_Frontend/docs/FRONTEND_SCOPE.md), [backlog UI + kiến trúc](../BotSalesAI_Frontend/docs/FRONTEND_UI_IMPROVEMENT_PLAN.md) và [trạng thái UI §16.6](../BotSalesAI_Frontend/docs/FRONTEND_UI_IMPROVEMENT_PLAN.md#ui-rollout-status). AI hoàn thiện code/checks/evidence/handoff trong phạm vi frontend, không đặt owner/manual/hosted CI thành prerequisite giữa chừng; người dùng chỉ nghiệm thu cuối. Dùng [kế hoạch BE](../BotSalesAI_Backend/BACKEND_PLAN.md) cho workspace Backend. Tracker T trong Kit phục vụ truy vết toàn sản phẩm.
