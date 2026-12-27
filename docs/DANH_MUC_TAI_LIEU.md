# Danh mục tài liệu và kế hoạch BotSales AI

Trang này dẫn tới nguồn có thẩm quyền cho từng phạm vi. Mốc đối chiếu ban đầu là `main@7c7aeda4` ngày 04/12/2026. Kết quả bổ sung ghi rõ mốc kiểm tương ứng.

| Nhóm | Nguồn cần đọc | Cách dùng |
|---|---|---|
| Quy định repo và CI | [AGENTS](../AGENTS.md), [chính sách CI](../.github/CI_POLICY.md), [vệ sinh repository](../REPOSITORY_HYGIENE.md) | Áp dụng đúng workspace và kiểm theo commit. |
| Làm việc với Codex | [Quy trình Codex](QUY_TRINH_CODEX.md) | Phân biệt quy định repo, hướng dẫn cá nhân trong phiên và công cụ cục bộ. |
| Tối ưu CI | [Kế hoạch ngày 26/12/2026](superpowers/plans/2026-12-26-toi-uu-ci.md) | Đối chiếu số đo với mô phỏng và tiêu chí quyết định từng thử nghiệm. |
| Quy định UI | [Quy trình UI](../BotSalesAI_Frontend/docs/FRONTEND_SPACING_STANDARD.md#unified-workflow), [catalog component](../BotSalesAI_Frontend/apps/web/src/shared/ui/README.md), [phạm vi Frontend](../BotSalesAI_Frontend/docs/FRONTEND_SCOPE.md) | Lấy quy trình từ chuẩn UI và đối chiếu API đã triển khai trong catalog. |
| Hợp đồng, quyền và thiết kế | [OpenAPI](../botsales-kit/contracts/openapi.json), [route manifest](../botsales-kit/contracts/route-manifest.json), [danh mục tính năng](../botsales-kit/contracts/feature-catalog.json), [phân quyền](../botsales-kit/contracts/permission-catalog.json), [token](../botsales-kit/design/tokens.json) | Dùng làm đầu vào cho mã, kiểm thử và generator. [Chỉ mục Kit](../botsales-kit/DOCUMENT_INDEX.md) dẫn tới đặc tả chi tiết. |
| Kế hoạch Frontend | [Kế hoạch FE](../botsales-kit/execution/frontend-plan.json), [ledger FE](../botsales-kit/execution/frontend-progress.json), [command map](../botsales-kit/execution/frontend-command-map.json) | Đọc dependency và checkpoint trong nguồn. Xem [bản kế hoạch sinh](../botsales-kit/IMPLEMENTATION_PLAN.md) và [báo cáo FE](../botsales-kit/execution/FRONTEND_PROGRESS.md). |
| Kế hoạch cải tiến UI | [UI §16.6](../BotSalesAI_Frontend/docs/FRONTEND_UI_IMPROVEMENT_PLAN.md#ui-rollout-status), [bằng chứng Frontend](../BotSalesAI_Frontend/evidence/REPORT.md) | Theo dõi UI028 và S01–S20. Đối chiếu số đo với đúng bản dựng và mốc kiểm. |
| Kế hoạch và vận hành Backend | [Bảng BE](../BotSalesAI_Backend/BACKEND_PLAN.md#bảng-theo-dõi), [README Backend](../BotSalesAI_Backend/README.md), [runbook](../BotSalesAI_Backend/infra/RELEASE_RUNBOOK.md) | Theo dõi BE-01–BE-24. Chọn đúng môi trường fixture, pilot hoặc staging trước khi dùng runbook. |
| Kế hoạch toàn sản phẩm | [84 task](../botsales-kit/execution/plan.json), [ledger chỉ đọc](../botsales-kit/execution/progress.json), [hướng dẫn](../botsales-kit/execution/PLAN_GUIDE.md) | Truy vết yêu cầu `Txxx`. Dùng `--full-product status` để đọc trạng thái của hồ sơ này. |
| Đối chiếu và dọn dự án | [Báo cáo BE–FE](../BAO_CAO_DOI_CHIEU_CHUC_NANG_BE_FE.md), [kế hoạch audit và dọn](../PROJECT_AUDIT_CLEANUP_PLAN.md), [sơ đồ kiến trúc](botsales-ai-architecture.html) | Theo dõi phát hiện, phạm vi từng đợt kiểm và việc còn mở. |
| Bằng chứng và lịch sử | [Frontend evidence](../BotSalesAI_Frontend/evidence/), [receipt FE](../botsales-kit/execution/frontend-evidence/), [bản lưu Kit](../botsales-kit/reference/) | Tra theo commit, ngày, môi trường và hash. Các nhãn như `CURRENT` trong bản lưu có hiệu lực tại mốc của bản lưu. |

## Chọn đúng phiên bản

Đối chiếu ngày 13/12/2026 trên nhánh chuẩn hóa tách từ `main@6a8879cd`. Mỗi dòng có vòng đời riêng. Chỉ sửa nguồn thuộc phạm vi được giao. Với API, sửa OpenAPI JSON rồi dùng `scripts/generate-reference.py` của Kit để sinh YAML và chỉ mục thao tác. Với thiết kế, giữ quyết định và bản duyệt gốc, ghi riêng phần mở rộng trước khi sinh theme và prototype.

| Phạm vi | Nguồn phiên bản | Cách đọc |
|---|---|---|
| Phát hành | [Kit 2.1.1](../botsales-kit/release.json) | Gói phát hành ngày 29/09/2026. Nghiệp vụ 2.0, tài liệu task 2.1.1 và quy tắc Universal 3.1 có số riêng. |
| API | [OpenAPI JSON](../botsales-kit/contracts/openapi.json), [YAML](../botsales-kit/contracts/openapi.yaml), [kế hoạch FE](../botsales-kit/execution/frontend-plan.json) | API **2.6.1** theo `info.version`, dùng định dạng OpenAPI 3.1.0. [FEPLAN-005](../botsales-kit/execution/frontend-plan-migrations/FEPLAN-005.json) ghi chuyển đổi từ 2.0.0. Đối chiếu 270 thao tác theo ID, phương thức và đường dẫn, 398 schema theo hợp đồng. |
| Phạm vi | [Route 2.3](../botsales-kit/contracts/route-manifest.json), [tính năng](../botsales-kit/contracts/feature-catalog.json), [quyền 2.2](../botsales-kit/contracts/permission-catalog.json) | 67 màn hình, 64 tính năng và 56 quyền. Mốc 54 route thuộc đặc tả cũ. Dùng mã R, ID tính năng và quyền để tra từng mục. |
| Thiết kế | [Quyết định 2.1](../botsales-kit/design/decision.json), [token hiện hành](../botsales-kit/design/tokens.json), [hồ sơ mở rộng](../botsales-kit/execution/frontend-token-extension-record.json) | Graphite Gold giữ nguyên bảng màu. Frontend bổ sung 30 khóa và đổi `layout.sidebarCompact` từ 72 xuống 64 px. So SHA-256 của nguồn với hai bản phân phối Frontend và prototype. |
| Giao diện | [Chuẩn spacing](../BotSalesAI_Frontend/docs/FRONTEND_SPACING_STANDARD.md#unified-workflow), [kế hoạch UI §16.6](../BotSalesAI_Frontend/docs/FRONTEND_UI_IMPROVEMENT_PLAN.md#ui-rollout-status) | Dùng chuẩn để thiết kế, kế hoạch để tra trạng thái. Số mục §16.6 chỉ vị trí trong tài liệu. Luôn đọc kết quả S17–S20 cùng commit và phạm vi đã đo. |

Với tài liệu thiếu số phiên bản hoặc giữ nguyên nhãn qua nhiều lần sửa, tra lần đổi gần nhất bằng `git log -1 --format=%H -- <đường-dẫn>`. Kiểm tra thêm `git status --short` và SHA-256 của tệp đang mở bằng `Get-FileHash -Algorithm SHA256 -LiteralPath <đường-dẫn>` trên PowerShell. Bản có sửa cục bộ cần ghi cả commit gốc và SHA-256 của nội dung đã kiểm.

### Bản phân phối và bằng chứng

Kiểm kê Markdown tại `6a8879cd` có 22 nhóm trùng SHA-256, gồm 46 tệp. Số liệu này mô tả mốc gốc trước khi cập nhật liên kết và hướng dẫn.

| Loại | Nhóm | Tệp | Xử lý |
|---|---:|---:|---|
| Quy tắc đóng gói | 1 | 2 | Giữ `AI_RULES.md` tại Kit và Frontend. Đối chiếu cả hai với [mã băm Universal](../botsales-kit/execution/universal-source.json). |
| Tài liệu có bản chụp kiểm thử | 6 | 14 | Gồm DESIGN, UX-CONTRACT, hai báo cáo kiểm kế hoạch 04–05/10, IMPLEMENTATION_NOTES và PALETTE. Sửa tại nguồn hoặc trình sinh. Giữ bản chụp theo lần chạy. |
| Chỉ nằm trong bằng chứng | 15 | 30 | Giữ cấu trúc từng lần kiểm để truy lại tài liệu, ngữ cảnh lỗi và đường dẫn trong log. |

Các thư mục `evidence/`, `execution/frontend-evidence/` và `reference/` lưu kết quả hoặc bản đối chiếu theo mốc. Khi kiểm lại, lập biên nhận mới và giữ liên kết với lần trước. Bản chụp cục bộ ngoài Git không thuộc bản phân phối. Không di chuyển hoặc xóa tệp chỉ vì trùng mã băm.

## Kết quả lịch sử tại main@7c7aeda4 và các mốc ghi riêng

Giữ nguyên số liệu bên dưới để đối chiếu. [Đợt chuẩn hóa 13/12](superpowers/plans/2026-12-13-chuan-hoa-tai-lieu.md) đã xử lý năm lỗi ở mốc 279/284. [Nhật ký kiểm tại máy](../BotSalesAI_Frontend/evidence/frontend-ui-improvements/ui-governance-rollout-20261007/docs-api-tokens-20261213.json) ghi 287/287 phép kiểm Kit với chín hợp đồng lịch sử, 18/18 ca tự kiểm validator và 14/14 ca kiểm đồng bộ. Tổng số phép kiểm tăng do bổ sung liên kết trong tài liệu.

| Phạm vi | Kết quả và phần cần theo dõi |
|---|---|
| Tracker FE | Cấu trúc **28 task, 140 checkpoint** hợp lệ. Đã tái xác minh FE012.S02/S05 và FE020.S01–S05 trên `7c7aeda4`. Tracker hiện ghi **140/140 checkpoint còn hiệu lực, 0 STALE, 0 BLOCKED** trong phạm vi API mô phỏng. [Báo cáo sinh](../botsales-kit/execution/FRONTEND_PROGRESS.md) |
| Rollout UI | S17 qua validator và còn `IN_PROGRESS`. [Hồ sơ S19](../BotSalesAI_Frontend/evidence/frontend-ui-improvements/ui-governance-rollout-20261007/S19-current-evidence-main-10671e37.json) ghi `COMPLETE` cho bản demo dùng API mô phỏng MSW tại `main@10671e37`, với 4 phép kiểm, 7 nhóm độ bao phủ và 406 dấu vân tay. [Bàn giao kỹ thuật S20](../BotSalesAI_Frontend/evidence/frontend-ui-improvements/ui-governance-rollout-20261007/S20-handoff-main-10671e37.md) ghi phạm vi kiểm và phần nghiệm thu còn mở ở cùng mốc. [S19 của PR #54](../BotSalesAI_Frontend/evidence/frontend-ui-improvements/ui-governance-rollout-20261007/S19-current-evidence-20261203.json) lưu kết quả theo bản tích hợp cũ đã đo. |
| Backend | Bảng BE ghi BE-01–BE-21 đã có bằng chứng kiểm, BE-22–BE-24 có kết quả local và còn điều kiện staging/UAT. Bộ kiểm nguồn đối chiếu **24 việc, 16 module, 67 màn hình, 270 operation, 398 schema và 124 kịch bản**, với ngoại lệ `journal.updated` đã được ghi cho BE-10. [Bảng tiến độ BE](../BotSalesAI_Backend/BACKEND_PLAN.md#bảng-theo-dõi) · [Bộ kiểm nguồn](../BotSalesAI_Backend/scripts/matrix-source.mjs) |
| Toàn sản phẩm | Lệnh kiểm cấu trúc đạt **84 task, 420 checkpoint**. Hồ sơ truy vết ghi **0/420** checkpoint có bằng chứng theo ledger toàn sản phẩm. Tiến độ thực hiện theo phạm vi đọc ở tracker FE và bảng BE. |
| Kit | Hợp đồng hiện hành là **API 2.6.1**. `sync-release.py --check` đạt sau khi đồng bộ tài liệu. Validator phát hành dùng 9 hợp đồng lịch sử đã so SHA-256 đạt **279/284**. Năm phép kiểm còn lỗi tập trung vào token đã duyệt, hồ sơ mở rộng token và đầu ra theme/prototype. [Phiên bản Kit](../botsales-kit/release.json) · [Cách chạy validator](../botsales-kit/UPGRADE.md) |
| CI trên GitHub | Workflow sau merge PR #57 đạt **Chromium 9/9, Firefox 9/9, Frontend 23/23**, cùng Backend và Repository Hygiene trên `7c7aeda4`. [GitHub Actions](https://github.com/LonelyTraderBay/Bot-AI-Ban-hang-FB/actions/runs/47274528394/attempts/1) |

## Cập nhật đúng nguồn

Từ gốc repo, dùng các lệnh sau để kiểm cấu trúc và trạng thái tracker FE, rồi sinh lại kế hoạch, báo cáo và phiếu FE.

```bash
node botsales-kit/scripts/progress.mjs validate
node botsales-kit/scripts/progress.mjs status
node botsales-kit/scripts/progress.mjs report
```

- Cập nhật kết quả kiểm bằng receipt của đúng phiên bản và đúng môi trường trước khi ghi điểm ledger. Giữ kết quả cũ trong hồ sơ của mốc đã đo.
- Sinh chỉ mục và bản đặc tả tổng hợp Kit bằng `python -B botsales-kit/scripts/sync-release.py`. Dùng `--check` để kiểm độ khớp mà không ghi tệp.
- Quyết định về token chạy ứng dụng thuộc [nguồn token](../botsales-kit/design/tokens.json) và [quyết định thiết kế](../botsales-kit/design/decision.json). Đối chiếu quyết định trước khi xử lý các điểm lệch phát hành Kit.
