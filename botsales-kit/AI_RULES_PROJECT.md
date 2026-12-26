# BotSales AI — policy frontend với mock API

Phạm vi FE theo yêu cầu ngày 30/09/2026 gồm `apps/web`, kiểm thử, cấu hình, công cụ Frontend và mock API tổng hợp. Áp dụng [AGENTS cấp repo](../AGENTS.md) và hướng dẫn của [Kit](AGENTS.md), [Frontend](../BotSalesAI_Frontend/AGENTS.md). Giữ nguyên Universal 3.1 ở [Kit](AI_RULES.md) và [Frontend](../BotSalesAI_Frontend/AI_RULES.md). Backend có [kế hoạch riêng](../BotSalesAI_Backend/BACKEND_PLAN.md).

Đọc [START_HERE](START_HERE.md), [kế hoạch sinh](IMPLEMENTATION_PLAN.md) và nguồn task. [SESSION_HANDOFF](execution/SESSION_HANDOFF.md) là bản lưu tháng 10/2026. Dùng `execution/frontend-plan.json` và `execution/frontend-progress.json` cho FE001–FE028. Không nhận T001–T084 hoặc thay `execution/progress.json` toàn sản phẩm. Không sửa tay kế hoạch và phiếu sinh tự động.

Quy tắc quyết định chung theo original `AI_RULES.md`; AI tự tìm dữ kiện trong repo và chỉ hỏi quyết định chưa thể xác minh. Với UI Frontend, áp dụng [workflow duy nhất](../BotSalesAI_Frontend/docs/FRONTEND_SPACING_STANDARD.md#unified-workflow), v1.29 SPC-001–075; không tạo quy trình/checklist cạnh tranh trong kit. Không được skip required `npm run verify`, che stale/failing evidence hoặc đánh dấu task hoàn thành thiếu coverage.

Một MUI/theme/Router/Query; module không import module khác, app ghép public entries, shared không nghiệp vụ. Không generic CRUD engine hoặc framework vì dự đoán mở rộng. DTO/routes/tokens sinh từ canonical JSON, không sửa output. Graphite Gold dark-only giữ nguyên.

MSW chỉ demo/test ở lớp HTTP. Dữ liệu tổng hợp/schema-valid, seed/reset/clock/scenarios phủ success/error/permission/shop/version/unknown và các luồng; chạy React/browser thật. Không fixture JSX, provider SDK/secret trong bundle, mock fallback production hoặc thành công giả. Mock service không chứng minh DB/ledger/provider thật.

Production-Ready/Enterprise-Grade Frontend là mục tiêu FE-G01..09 trong IMPLEMENTATION_PLAN.md. Đạt frontend mock không đồng nghĩa toàn hệ thống production. Ghi ĐẠT/CHƯA ĐẠT/CHƯA XÁC MINH/N/A đúng scope; missing/test chưa chạy không PASS. Thiếu backend credentials không chặn UAT mock; thiếu contract/test frontend bắt buộc chặn đúng phần.

Một writer cho shared/router/contracts/tokens/lockfile/CI/ledger. Không tự push/merge/deploy/gửi tin/chi tiền hoặc giả peer review/owner acceptance. Handoff mỗi phiên ghi task/step/revision+diff/log/environment/gaps/next thật.

Quyết định 04/10/2026: thực hiện tự động đến hồ sơ bàn giao frontend; chỉ người dùng nghiệm thu cuối. Đọc `../BotSalesAI_Frontend/docs/FRONTEND_SCOPE.md` và `../BotSalesAI_Frontend/docs/FRONTEND_UI_IMPROVEMENT_PLAN.md` để áp dụng đúng luồng UI012/022/023/024. Không chờ người dùng chạy screen reader, chọn lại matrix đã duyệt hoặc publish workflow giữa chừng. Clean local checks là bằng chứng frontend được FE-G08 cho phép; chưa chạy hosted CI vẫn ghi NOT_RUN. FE-G05 manual và FE-G09 acceptance chưa có không được nhận PASS, nhưng không ngăn AI chuẩn bị và hoàn tất phần việc tự động.

Đường vào UI: [catalog CURRENT/TARGET](../BotSalesAI_Frontend/apps/web/src/shared/ui/README.md), [plan §16.6](../BotSalesAI_Frontend/docs/FRONTEND_UI_IMPROVEMENT_PLAN.md#ui-rollout-status) và [evidence report hiện hành](../BotSalesAI_Frontend/evidence/REPORT.md). [Report audit/specification 06/10](../BotSalesAI_Frontend/evidence/frontend-ui-improvements/ui-governance-unified-20261006/REPORT.md) cùng [§16.17](../BotSalesAI_Frontend/docs/FRONTEND_UI_IMPROVEMENT_PLAN.md#preimplementation-review-20261007) là lịch sử review. Không nhân bản trạng thái S-step tại entrypoint; không dùng snapshot cũ làm current evidence. Strict FAIL/UNKNOWN hoặc mandatory NOT_RUN không được ghi PASS.

Approved visual baseline: Graphite Gold dark-only theo design/decision.json (ADR-VIS-021). Nguồn giá trị duy nhất là design/tokens.json. So với mốc 2.1 đã duyệt, Frontend bổ sung 30 khóa ngoài bảng màu và đổi riêng layout.sidebarCompact từ 72 xuống 64 px. Xem execution/frontend-token-extension-record.json. Giữ nguyên bảng màu và phạm vi phê duyệt.
