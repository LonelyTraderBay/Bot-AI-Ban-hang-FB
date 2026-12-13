# Tiếp tục Frontend — 18/10/2026

> Bản lưu tháng 10/2026. Các nhãn “hiện hành” bên dưới chỉ áp dụng tại ngày ghi. Xem [UI §16.6](FRONTEND_UI_IMPROVEMENT_PLAN.md#ui-rollout-status) và chạy `node botsales-kit/scripts/progress.mjs status` từ gốc repo để kiểm tra trạng thái hiện tại.

## Cập nhật tiếp tục — 18/10/2026

Checkout chính của người dùng được giữ nguyên; worktree release riêng ở branch codex/uic07-corrected-sequence, local HEAD UIC10 85e2a677951e0e46aef6919e775de3e0c0d54103. Remote origin/codex/ui-consistency-plan-20261016 hiện ở UIC07 corrective SHA 8f4ada345e03af18e607ee87b8044dce418df8db. Xem bảng [UIC00–UIC13](FRONTEND_UI_IMPROVEMENT_PLAN.md#ui-rollout-status) và [UIC10 report](../evidence/frontend-ui-consistency-20261017/UIC10/REPORT.md).

Push Actions #39071935869 và PR Actions #39071938654 trên 8f4 còn Chromium và Firefox shard 2/3, 3/3 chạy tại lần kiểm gần nhất; không đẩy SHA kế tiếp khi run cùng branch còn hoạt động. Sau terminal result, tiếp tục từng SHA, mỗi commit chờ đủ push và PR jobs trước SHA sau: UIC08 5ae1c411a6db494cb76358fc9355c25a16ae94ff, UIC09 a76ebc0252ce6bb5b480880c452445efdcb4658a, UIC10 85e2a677951e0e46aef6919e775de3e0c0d54103, rồi UIC11 tài liệu. Lưu attempt/failure; CI của parent không tính cho child SHA.

UIC10 local proof: verify exit 0, discovery 1.082/79, built-demo 6/6, 244 route opens, không finding. Full E2E exact SHA còn pending; Firefox full local historical run INCOMPLETE, không tính PASS. UIC11 đo 329 inventory entry, 801 diff paths, không thiếu disposition/owner, 4 inventory hash lịch sử lệch Git baseline; FE owner CLI 0/140 checkpoint hiệu lực và 28/28 STALE, không sửa ledger. Backend/provider, staging/production, screen-reader/human review và user acceptance vẫn ngoài bằng chứng hiện có.
## Điểm tiếp tục sau audit đồng bộ UI

[Bảng việc và trạng thái hiện hành UIC00–UIC13](FRONTEND_UI_IMPROVEMENT_PLAN.md#ui-rollout-status), [phiếu chi tiết](FRONTEND_UI_IMPROVEMENT_PLAN.md#ui-consistency-20261016), [audit thực tế và giới hạn](../evidence/frontend-ui-consistency-20261016/REPORT.md). Đọc Git/source revision mới rồi nhận việc theo dependency; không kế thừa closure từ source cũ. Scope Frontend/mock; mỗi việc kiểm chứng, commit và push tiếng Việt riêng theo kế hoạch.

## UIC01 — Đã push, exact-SHA Actions PASS

[Báo cáo UIC01](../evidence/frontend-ui-consistency-20261017/UIC01/REPORT.md), [inventory và hashes](../evidence/frontend-ui-consistency-20261017/UIC01/inventory.json), [route/owner/role closure](../evidence/frontend-ui-consistency-20261017/UIC01/route-closure.json), [baseline trước sửa](../evidence/frontend-ui-consistency-20261017/UIC01/baseline.json). Đo baseline trên `4a502be79a40cd7dc02c1eaa80445665a226b55f`; route map khớp 61/61, 427/427 role expectation khớp, 3.402 ô route-role-state mới kiểm kê chứ chưa chạy lại. Sau commit UIC01 `679f94380745fb42aae440c247cdcf275510127d`, regression Firefox về giữ `status=active` được sửa trong follow-up `5610e0bff36da57bd2604a83968845042ac191d2`; branch local và origin cùng SHA. Hai workflow exact-SHA [push #38969265018](https://github.com/LonelyTraderBay/Bot-AI-Ban-hang-FB/actions/runs/38969265018) và [PR #38969272554](https://github.com/LonelyTraderBay/Bot-AI-Ban-hang-FB/actions/runs/38969272554) đều `success`: verify/build, Chromium E2E + built-demo, và ba Firefox shard hoàn tất. Gate UIC01 đạt; chuyển UIC02 sang commit/push riêng.

## UIC02 — Local proof đạt, dependency UIC01 PASS, sẵn sàng giao riêng

[Báo cáo và dữ liệu trước/sau](../evidence/frontend-ui-consistency-20261017/UIC02/REPORT.md). Chrome 155/Firefox 155 ở 390/1440px: 0/18 lớp phủ visible khớp trước sửa, 18/18 khớp sau; menu Select vẫn trong suốt 4/4. Forced-colors kiểm riêng 8 mẫu; paper, draft/destructive guard, close/focus và pageerror giữ đúng. Playwright Chromium/Firefox 4/4, shared UI 54/54, typecheck/lint/generator/source/boundary/visual/evidence gates local PASS. S17 đã được đối chiếu lại và validator đạt 281 fingerprint. Dependency UIC01 đã đạt exact-SHA push/PR Actions success; bước tiếp theo là commit UIC02 riêng theo subject trong plan, push và kiểm workflow trên SHA mới.

Các kết quả bên dưới là snapshot trước đợt UIC, không chứng minh finding mới đã sửa. Không lấy `next` hoặc số phần trăm cũ thay current task table và canonical FE CLI.

## HISTORICAL_SNAPSHOT — continuation trước audit 16/10/2026

<!-- CORRECTIONS_CURRENT -->
## Bằng chứng source cuối — 13/10/2026

[Báo cáo](../evidence/frontend-completeness-20261013-aaf74b7/REPORT.md), [nghiệm thu](../evidence/frontend-completeness-20261013-aaf74b7/ACCEPTANCE_GUIDE.md), [quality matrix](../evidence/frontend-completeness-20261013-aaf74b7/quality-gates-final.json). Trạng thái UI chỉ ở [plan §16.6](FRONTEND_UI_IMPROVEMENT_PLAN.md#ui-rollout-status). Full browser 878/878, unit 242/242, domain/HTTP 117/117, built-demo 6/6 và 244 route opens; full matrix Chrome 155/Firefox 155, mỗi engine 439 cases. Hash ứng dụng/mock/test/config giữ nguyên từ full PASS; bốn tên test trong generator báo cáo sửa sau đó và được kiểm riêng (proof-tool-delta.json). UA Chrome 153 do preset; binary đo thực là Chrome 155. Cold 13/13; production 35 file/demo 39 file trùng checksum. Native affected detail: Chromium 8/8, Firefox text-only 16/16 và installed Chrome 8/8.

61 route/16 module và 64 feature có owner; API references 222/224 (99,11%), giữ mẫu số và hai operation stepUp/approvePrivacyRequest unavailable theo FE009.S03 OIDC policy. Không lấy references/test ratio làm tỷ lệ correctness. Đọc CLI canonical cho FE freshness; các snapshot 140/140 cũ không thay trạng thái hiện tại.

Rubric 7/9 fully verified; FE-G05 speech/human NOT_RUN, FE-G09 user acceptance PENDING; hosted CI NOT_RUN. Raw premium scanner FAIL/14 có semantic action review riêng, không scanner PASS hoặc accepted exception mới. Scope React/MSW local; Backend/provider/staging/production chưa xác minh. Baseline FAIL/partial runs và lịch sử được giữ trong hồ sơ.
<!-- END_CORRECTIONS_CURRENT -->

## HISTORICAL_SNAPSHOT — hồ sơ trước đợt F01–F09

## Trạng thái kiểm chứng hiện hành

- Frontend source/runtime review mới nhất: [FE028 handoff](../../botsales-kit/execution/frontend-evidence/FE028/handoff.md); gate states: [quality matrix](../../botsales-kit/execution/frontend-evidence/FE028/quality-gate-matrix-current-20261008.json); detailed source review: [architecture](../../botsales-kit/execution/frontend-evidence/FE028/architecture-review-current-20261008.md).
- FE026 clean build/artifact hashes và FE027 route/feature/state/role evidence là current snapshot 08/10. `npm run verify` đạt; full built-demo E2E 512/512. Scope vẫn local React + synthetic MSW.
- Sau FE028 evidence capture, current `VERIFIED/STALE/BLOCKED/next` lấy duy nhất bằng `node ../botsales-kit/scripts/progress.mjs validate` và `status`; generated summary được cập nhật bằng `report`. FE checkpoint count không phải code percentage.
- UI spacing rollout có status độc lập trong `FRONTEND_UI_IMPROVEMENT_PLAN.md` §16.6. Bảng hiện ghi S20 `READY_FOR_ACCEPTANCE_LOCAL_SCOPE`; không gộp UI rows vào FE tracker.
- Mở để người dùng quyết định/đánh giá: FE-G05 thiếu Narrator transcript và broad human conformance review; FE-G09 là nghiệm thu cuối. Hosted CI và live backend/provider vẫn `NOT_RUN`/ngoài scope. Không tự ghi các mục này thành PASS.

**Current navigation:** implementation proceeds in canonical FE task/checkpoint dependency order until the authorized frontend work is closed. Preserve all existing working-tree changes and keep the scope Frontend-only. The separate spacing/UI rollout and prior architecture review remain documented in [plan §16.6](FRONTEND_UI_IMPROVEMENT_PLAN.md#ui-rollout-status) and [§16.17](FRONTEND_UI_IMPROVEMENT_PLAN.md#preimplementation-review-20261007).

**Current next step:** read the live FE checkpoint and dependency order from `frontend-plan.json` with the canonical CLI described below. The spacing/UI rollout has its own source of truth in [plan §16.6](FRONTEND_UI_IMPROVEMENT_PLAN.md#ui-rollout-status); do not infer its state from the FE tracker or vice versa. This file is a continuation pointer, not a second status ledger. Preserve scoped closeouts and do not record acceptance or UI status beyond evidence.

**Policy authority:** [FRONTEND_SPACING_STANDARD](FRONTEND_SPACING_STANDARD.md#unified-workflow) is the sole normative spacing-role rule/workflow source; [shared catalog](../apps/web/src/shared/ui/README.md) describes CURRENT/TARGET APIs; [plan §16](FRONTEND_UI_IMPROVEMENT_PLAN.md#steel-plan) owns spacing/UI rollout priority, dependencies, and status. FE implementation priority and checkpoints are owned by `botsales-kit/execution/frontend-plan.json` and its progress ledger. §16.17 records the pre-source architecture review and baseline; §16.6 is the live status for that UI rollout. Historical policy snapshots remain historical.

## Công việc hiện hành

FE implementation order is the canonical Frontend task plan and tracker described below. Separately, spacing-role work follows [FRONTEND_UI_IMPROVEMENT_PLAN §16](FRONTEND_UI_IMPROVEMENT_PLAN.md#steel-plan), its single normative workflow [FRONTEND_SPACING_STANDARD](FRONTEND_SPACING_STANDARD.md#unified-workflow), SPC-001–075, and the [CURRENT/TARGET shared catalog](../apps/web/src/shared/ui/README.md). This file only points to current owners and evidence; it is not another task ledger. Run the acceptance checks required by the active FE checkpoint and, for the UI rollout, the gates in its own plan; one does not close the other.

**Historical snapshot — S06 partial** (replaced by the S06/S07 closeouts and current status above). Refresh inventory/baseline per batch, preserve dirty work, and do not treat a scoped tooling PASS as full UI acceptance.

## Trạng thái và bằng chứng

[Historical specification audit — 06/10/2026](../evidence/frontend-ui-improvements/ui-governance-unified-20261006/REPORT.md) ghi scope/inventory/mapping/docs verification và các giới hạn. **HISTORICAL_SNAPSHOT — audit v15.0:** [report cũ](../evidence/frontend-ui-improvements/ui-policy-steel-20261006/REPORT.md) có27 shared exports/112 semantic roles,176composition occurrences,68TS/TSX, ba strict gates0finding và24/24existing fixtures; adversarial probes vẫn vượt gate. Browser diagnostic Finance/Imports chỉ chứng minh state đã kiểm, không thay full E2E/native200/speech review.

§15/report shared-composition là source/runtime snapshot trước lượt docs-only:216current renders;114comparable/102partial baseline;full485/486FAIL +retest6/6 riêng. W36/FE28 snapshots cũ và FE003.S05/W33 journal không là task next hiện hành. Lịch sử giữ trong plan và evidence/REPORT; không ghi đè baseline hoặc dùng after làm before.

Đọc số liệu hiện hành bằng CLI canonical; không chép lại con số từ snapshot lịch sử hay addendum. Tại thư mục gốc repository, chạy riêng `node botsales-kit/scripts/progress.mjs validate`, `node botsales-kit/scripts/progress.mjs status`, và `node botsales-kit/scripts/progress.mjs next`. `botsales-kit/execution/FRONTEND_PROGRESS.md` là báo cáo sinh từ cùng tracker sau `node botsales-kit/scripts/progress.mjs report`; không sửa tay ledger hoặc báo cáo sinh. FE tracker đo checkpoint bằng chứng còn hiệu lực, không phải tỷ lệ phần trăm code đã viết. Tracker Frontend tách biệt với tracker toàn sản phẩm.

## Chạy lại Frontend trên Windows và CI

Lệnh ứng dụng được chạy từ thư mục gốc `BotSalesAI_Frontend`. Ví dụ bên dưới giới hạn `PATH` trong tiến trình PowerShell hiện tại để CMD con tìm được Node ngay cả khi `PATH` kế thừa quá dài; giá trị ban đầu được khôi phục sau khi chạy. Không thay PATH cấp user/máy.

```powershell
$frontendRoot = (Get-Location).Path
if ((Split-Path $frontendRoot -Leaf) -ne 'BotSalesAI_Frontend') { throw 'Run this block from the BotSalesAI_Frontend root.' }
$nodeExe = (Get-Command node.exe -ErrorAction Stop).Source
$npmCmd = (Get-Command npm.cmd -ErrorAction Stop).Source
$systemRoot = $env:SystemRoot
$savedPath = $env:Path
try {
  $pathEntries = @(
    (Split-Path $nodeExe),
    (Split-Path $npmCmd),
    "$systemRoot\System32",
    "$systemRoot\System32\WindowsPowerShell\v1.0",
    $systemRoot
  ) | Select-Object -Unique
  $env:Path = $pathEntries -join ';'

  & $npmCmd --script-shell=cmd.exe run doctor
  if ($LASTEXITCODE -ne 0) { throw "doctor exited $LASTEXITCODE" }
  & $npmCmd --script-shell=cmd.exe run verify
  if ($LASTEXITCODE -ne 0) { throw "verify exited $LASTEXITCODE" }
  & $npmCmd --script-shell=cmd.exe run test:e2e
  if ($LASTEXITCODE -ne 0) { throw "test:e2e exited $LASTEXITCODE" }
}
finally {
  $env:Path = $savedPath
}
```

`npm ci` thay thế `node_modules`; chỉ chạy trong checkout/copy cô lập dành cho cài sạch. Không chạy nó trong working tree cần giữ nguyên dependency đã cài. CI hiện cấu hình ở [`../../.github/workflows/frontend.yml`](../../.github/workflows/frontend.yml): Ubuntu, Node 24, npm 11.17.0, sau đó `npm ci`, `npm audit --audit-level=low`, `npm run setup`, `npm run verify`, cài Chromium/Firefox và `npm run test:e2e`. Đây là nội dung workflow đã kiểm tra trong source; chỉ run GitHub Actions mới chứng minh CI đã chạy. Cảnh báo npm `allowScripts` của esbuild/MSW cần được xem xét theo package hiện tại; không tự phê duyệt script để làm sạch cảnh báo.

Để xem thứ tự checkpoint Frontend, chạy `node botsales-kit/scripts/progress.mjs status` và `node botsales-kit/scripts/progress.mjs next` từ thư mục gốc repository; xác thực evidence bằng `node botsales-kit/scripts/progress.mjs validate`. Cập nhật báo cáo sinh bằng `node botsales-kit/scripts/progress.mjs report`. Chỉ checkpoint receipt có source snapshot, hash log và kết quả lệnh thực tế; không biến một run local thành CI PASS.

## Điều kiện bàn giao

Điều kiện bàn giao/closing nằm ở [workflow canonical](FRONTEND_SPACING_STANDARD.md#unified-workflow) và acceptance của bước hiện hành trong [plan §16](FRONTEND_UI_IMPROVEMENT_PLAN.md#steel-plan). Strict FAIL/UNKNOWN hoặc mandatory NOT_RUN không DONE; paired proof bị thiếu giữ giới hạn mở. Không ghi owner acceptance hoặc tăng FE-G01..09 từ policy/component count; docs-only không tạo runtime PASS.

Phạm vi duy nhất React Frontend với synthetic MSW. Không server/liveprovider/persistence/staging/deploy; giữcontracts/tokens canonical vàAI_RULES nguyên bản. Git root ở folder cha; workflow thật là [`../../.github/workflows/frontend.yml`](../../.github/workflows/frontend.yml). Cấu hình workflow không là hosted run PASS; local equivalent được scope cho phép. Không commit/push/merge/deploy nếu chưa được giao riêng.
