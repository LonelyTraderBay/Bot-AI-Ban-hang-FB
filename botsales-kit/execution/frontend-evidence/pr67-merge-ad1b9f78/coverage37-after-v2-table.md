# Đối chiếu specsVerified sau kiểm bổ sung

Snapshot HEAD 6ee7a76c026790b798f1c486419fc8f2ecd1fb50; tree a2a5006673b038489954b0ffef550efaace33cff.
Chỉ tính case ID có kết quả passed một lần, không retry/skip/fail; không suy rộng thành full suite hoặc hoàn thành checkpoint.
Mặc định nhóm FE016/FE017 là dev; interactive, shard và bổ sung là preview; đây là cấu hình nhóm, không chứng minh endpoint từng ca.
FE015/FE016/UI012 ép dev; một ca UI-inbox ép dev; frontend trộn dev, built-preview và live qua API giả hoặc request bị chặn; session-revocation dùng live + API/SSE giả.
Một số ca chỉ kiểm tĩnh/browser; runtime từng ID suy từ source/config và receipt, không phải telemetry độc lập của mọi request.
Đối chiếu toàn tệp spec theo từng browser không thay cho acceptance, review, screen-reader, thiết bị hoặc nghiệm thu thực tế.

| Checkpoint | Loại | specsVerified | Chromium | Firefox |
|---|---|---|---|---|
| FE001.S04 | artifact_review | Không khai báo spec | Không áp dụng | Không áp dụng |
| FE002.S04 | test_run | Không khai báo spec | Không áp dụng | Không áp dụng |
| FE016.S02 | test_run | tests/fe016.spec.ts | đủ 28/28 | đủ 28/28 |
| FE016.S03 | test_run | tests/fe016.spec.ts | đủ 28/28 | đủ 28/28 |
| FE016.S04 | test_run | tests/fe016.spec.ts | đủ 28/28 | đủ 28/28 |
| FE016.S05 | test_run | tests/fe016.spec.ts | đủ 28/28 | đủ 28/28 |
| FE016.S05 | test_run | tests/ui-inbox-parity.spec.ts | đủ 10/10 | đủ 10/10 |
| FE017.S02 | test_run | tests/fe017.spec.ts | đủ 11/11 | đủ 11/11 |
| FE017.S03 | test_run | tests/fe017.spec.ts | đủ 11/11 | đủ 11/11 |
| FE017.S04 | test_run | tests/fe017.spec.ts | đủ 11/11 | đủ 11/11 |
| FE017.S05 | test_run | tests/fe017.spec.ts | đủ 11/11 | đủ 11/11 |
| FE021.S02 | test_run | tests/fe021.spec.ts | đủ 14/14 | đủ 14/14 |
| FE021.S02 | test_run | tests/ui012-keyboard.spec.ts | đủ 12/12 | đủ 12/12 |
| FE021.S03 | test_run | tests/artifacts/demo-preview.spec.ts | đủ 3/3 | đủ 3/3 |
| FE021.S03 | test_run | tests/fe015.spec.ts | đủ 15/15 | đủ 15/15 |
| FE021.S03 | test_run | tests/fe021.spec.ts | đủ 14/14 | đủ 14/14 |
| FE021.S04 | test_run | tests/fe021.spec.ts | đủ 14/14 | đủ 14/14 |
| FE021.S05 | test_run | tests/fe015.spec.ts | đủ 15/15 | đủ 15/15 |
| FE021.S05 | test_run | tests/fe021.spec.ts | đủ 14/14 | đủ 14/14 |
| FE021.S05 | test_run | tests/ui-marketing-chart-ticks.spec.ts | đủ 3/3 | đủ 3/3 |
| FE021.S05 | test_run | tests/ui012-keyboard.spec.ts | đủ 12/12 | đủ 12/12 |
| FE022.S01 | test_run | tests/frontend.spec.ts | đủ 10/10 | đủ 10/10 |
| FE022.S01 | test_run | tests/vertical-slices/fe022-flows.spec.ts | đủ 5/5 | đủ 5/5 |
| FE022.S02 | test_run | tests/vertical-slices/fe022-flows.spec.ts | đủ 5/5 | đủ 5/5 |
| FE022.S03 | test_run | tests/data-sync-cross-page.spec.ts | đủ 10/10 | đủ 10/10 |
| FE022.S03 | test_run | tests/fe015.spec.ts | đủ 15/15 | đủ 15/15 |
| FE022.S03 | test_run | tests/fe018.spec.ts | đủ 16/16 | đủ 16/16 |
| FE022.S03 | test_run | tests/frontend.spec.ts | đủ 10/10 | đủ 10/10 |
| FE022.S03 | test_run | tests/states/route-role-command-unknown-master-actions.spec.ts | đủ 42/42 | đủ 42/42 |
| FE022.S03 | test_run | tests/vertical-slices/fe022-flows.spec.ts | đủ 5/5 | đủ 5/5 |
| FE022.S04 | test_run | tests/fe015.spec.ts | đủ 15/15 | đủ 15/15 |
| FE022.S04 | test_run | tests/fe018.spec.ts | đủ 16/16 | đủ 16/16 |
| FE022.S04 | test_run | tests/states/route-role-command-unknown-master-actions.spec.ts | đủ 42/42 | đủ 42/42 |
| FE022.S04 | test_run | tests/vertical-slices/fe022-flows.spec.ts | đủ 5/5 | đủ 5/5 |
| FE022.S05 | test_run | tests/frontend.spec.ts | đủ 10/10 | đủ 10/10 |
| FE022.S05 | test_run | tests/p1-commerce-inventory.spec.ts | đủ 6/6 | đủ 6/6 |
| FE022.S05 | test_run | tests/pilot-shipping-exceptions.spec.ts | đủ 2/2 | đủ 2/2 |
| FE022.S05 | test_run | tests/vertical-slices/fe022-flows.spec.ts | đủ 5/5 | đủ 5/5 |
| FE023.S01 | test_run | tests/frontend.spec.ts | đủ 10/10 | đủ 10/10 |
| FE023.S01 | test_run | tests/route-role-matrix.spec.ts | đủ 1/1 | đủ 1/1 |
| FE023.S01 | test_run | tests/states/route-role-empty-list-composition.spec.ts | đủ 7/7 | đủ 7/7 |
| FE023.S01 | test_run | tests/states/route-role-ready-composition.spec.ts | đủ 7/7 | đủ 7/7 |
| FE023.S01 | test_run | tests/states/route-role-state-composition.spec.ts | đủ 14/14 | đủ 14/14 |
| FE024.S01 | test_run | tests/fe019.spec.ts | đủ 10/10 | đủ 10/10 |
| FE024.S01 | test_run | tests/route-role-matrix.spec.ts | đủ 1/1 | đủ 1/1 |
| FE024.S01 | test_run | tests/security.spec.ts | đủ 4/4 | đủ 4/4 |
| FE024.S02 | test_run | tests/artifacts/demo-preview.spec.ts | đủ 3/3 | đủ 3/3 |
| FE024.S02 | test_run | tests/fe019.spec.ts | đủ 10/10 | đủ 10/10 |
| FE024.S02 | test_run | tests/frontend.spec.ts | đủ 10/10 | đủ 10/10 |
| FE024.S02 | test_run | tests/security.spec.ts | đủ 4/4 | đủ 4/4 |
| FE024.S03 | test_run | tests/fe015.spec.ts | đủ 15/15 | đủ 15/15 |
| FE024.S03 | test_run | tests/fe018.spec.ts | đủ 16/16 | đủ 16/16 |
| FE024.S03 | test_run | tests/frontend.spec.ts | đủ 10/10 | đủ 10/10 |
| FE024.S03 | test_run | tests/session/session-revocation.spec.ts | đủ 1/1 | đủ 1/1 |
| FE024.S03 | test_run | tests/states/route-role-command-unknown-master-actions.spec.ts | đủ 42/42 | đủ 42/42 |
| FE024.S04 | test_run | tests/fe019.spec.ts | đủ 10/10 | đủ 10/10 |
| FE024.S04 | test_run | tests/fe021.spec.ts | đủ 14/14 | đủ 14/14 |
| FE024.S04 | test_run | tests/frontend.spec.ts | đủ 10/10 | đủ 10/10 |
| FE024.S04 | test_run | tests/security.spec.ts | đủ 4/4 | đủ 4/4 |
| FE024.S05 | test_run | tests/artifacts/demo-preview.spec.ts | đủ 3/3 | đủ 3/3 |
| FE024.S05 | test_run | tests/frontend.spec.ts | đủ 10/10 | đủ 10/10 |
| FE025.S04 | test_run | tests/accessibility/routes.spec.ts | đủ 5/5 | đủ 5/5 |
| FE025.S04 | test_run | tests/browser-runtime-identity.spec.ts | đủ 1/1 | đủ 1/1 |
| FE025.S04 | test_run | tests/built-demo-regression.spec.ts | đủ 3/3 | đủ 3/3 |
| FE025.S04 | test_run | tests/fe013.spec.ts | đủ 4/4 | đủ 4/4 |
| FE025.S04 | test_run | tests/ui-finance-layout.spec.ts | đủ 5/5 | đủ 5/5 |
| FE025.S04 | test_run | tests/ui012-keyboard.spec.ts | đủ 12/12 | đủ 12/12 |
| FE025.S04 | test_run | tests/ui61-consistency.spec.ts | đủ 11/11 | đủ 11/11 |
| FE025.S05 | test_run | tests/artifacts/demo-preview.spec.ts | đủ 3/3 | đủ 3/3 |
| FE025.S05 | test_run | tests/browser-runtime-identity.spec.ts | đủ 1/1 | đủ 1/1 |
| FE025.S05 | test_run | tests/built-demo-regression.spec.ts | đủ 3/3 | đủ 3/3 |
| FE025.S05 | test_run | tests/fe013.spec.ts | đủ 4/4 | đủ 4/4 |
| FE025.S05 | test_run | tests/ui-finance-layout.spec.ts | đủ 5/5 | đủ 5/5 |
| FE025.S05 | test_run | tests/ui012-keyboard.spec.ts | đủ 12/12 | đủ 12/12 |
| FE025.S05 | test_run | tests/ui61-consistency.spec.ts | đủ 11/11 | đủ 11/11 |
| FE026.S01 | test_run | tests/artifacts/demo-preview.spec.ts | đủ 3/3 | đủ 3/3 |
| FE026.S01 | test_run | tests/frontend.spec.ts | đủ 10/10 | đủ 10/10 |
| FE026.S02 | test_run | tests/artifacts/demo-preview.spec.ts | đủ 3/3 | đủ 3/3 |
| FE026.S02 | test_run | tests/frontend.spec.ts | đủ 10/10 | đủ 10/10 |
| FE026.S03 | test_run | tests/artifacts/demo-preview.spec.ts | đủ 3/3 | đủ 3/3 |
| FE026.S03 | test_run | tests/frontend.spec.ts | đủ 10/10 | đủ 10/10 |
| FE027.S01 | test_run | tests/frontend.spec.ts | đủ 10/10 | đủ 10/10 |
| FE027.S01 | test_run | tests/p1-commerce-inventory.spec.ts | đủ 6/6 | đủ 6/6 |
| FE027.S01 | test_run | tests/pilot-shipping-exceptions.spec.ts | đủ 2/2 | đủ 2/2 |
| FE027.S01 | test_run | tests/route-role-matrix.spec.ts | đủ 1/1 | đủ 1/1 |
| FE027.S01 | test_run | tests/vertical-slices/fe022-flows.spec.ts | đủ 5/5 | đủ 5/5 |
| FE027.S02 | test_run | tests/fe015.spec.ts | đủ 15/15 | đủ 15/15 |
| FE027.S02 | test_run | tests/fe018.spec.ts | đủ 16/16 | đủ 16/16 |
| FE027.S02 | test_run | tests/frontend.spec.ts | đủ 10/10 | đủ 10/10 |
| FE027.S02 | test_run | tests/p1-commerce-inventory.spec.ts | đủ 6/6 | đủ 6/6 |
| FE027.S02 | test_run | tests/pilot-shipping-exceptions.spec.ts | đủ 2/2 | đủ 2/2 |
| FE027.S02 | test_run | tests/route-role-matrix.spec.ts | đủ 1/1 | đủ 1/1 |
| FE027.S02 | test_run | tests/states/route-role-command-unknown-master-actions.spec.ts | đủ 42/42 | đủ 42/42 |
| FE027.S02 | test_run | tests/vertical-slices/fe022-flows.spec.ts | đủ 5/5 | đủ 5/5 |
| FE027.S04 | test_run | tests/fe015.spec.ts | đủ 15/15 | đủ 15/15 |
| FE027.S04 | test_run | tests/p1-commerce-inventory.spec.ts | đủ 6/6 | đủ 6/6 |
| FE027.S04 | test_run | tests/pilot-shipping-exceptions.spec.ts | đủ 2/2 | đủ 2/2 |
| FE027.S04 | test_run | tests/vertical-slices/fe022-flows.spec.ts | đủ 5/5 | đủ 5/5 |
| FE027.S05 | test_run | tests/browser-runtime-identity.spec.ts | đủ 1/1 | đủ 1/1 |
| FE027.S05 | test_run | tests/built-demo-regression.spec.ts | đủ 3/3 | đủ 3/3 |
| FE027.S05 | test_run | tests/frontend.spec.ts | đủ 10/10 | đủ 10/10 |
| FE028.S02 | artifact_review | tests/vertical-slices/fe022-flows.spec.ts | đủ 5/5 | đủ 5/5 |
| FE028.S03 | artifact_review | tests/artifacts/demo-preview.spec.ts | đủ 3/3 | đủ 3/3 |
| FE028.S03 | artifact_review | tests/built-demo-regression.spec.ts | đủ 3/3 | đủ 3/3 |
| FE028.S03 | artifact_review | tests/frontend.spec.ts | đủ 10/10 | đủ 10/10 |
| FE028.S05 | artifact_review | tests/built-demo-regression.spec.ts | đủ 3/3 | đủ 3/3 |
| FE028.S05 | artifact_review | tests/frontend.spec.ts | đủ 10/10 | đủ 10/10 |

Chi tiết nguồn và kết quả: [coverage37-after-v2-details.json](coverage37-after-v2-details.json).
Runtime theo spec: [runtime-by-spec-v2.md](runtime-by-spec-v2.md); từng ID: [runtime-by-test-v2.json](runtime-by-test-v2.json).
Bản v2 thay thế mô tả runtime của báo cáo v1; v1 được giữ nguyên để bảo toàn SHA lịch sử.
