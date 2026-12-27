# Phân loại runtime theo spec và browser

Runtime được suy từ source/config không đổi và receipt môi trường của từng lượt; không có capture độc lập cho mọi request.
Các số là số case ID khác nhau theo mode; một case chạy ở nhiều mode có thể được đếm trong nhiều cột.
Chi tiết từng case ID, lượt chạy, nguồn và giới hạn nằm trong [runtime-by-test-v2.json](runtime-by-test-v2.json).

| Spec | Browser | Runtime và số case ID |
|---|---|---|
| tests/accessibility/routes.spec.ts | chromium | default preview; endpoint chưa capture riêng: 5 |
| tests/accessibility/routes.spec.ts | firefox | default preview; endpoint chưa capture riêng: 5 |
| tests/artifacts/demo-preview.spec.ts | chromium | built-demo preview theo source/config: 2; kiểm tĩnh tệp production: 1 |
| tests/artifacts/demo-preview.spec.ts | firefox | built-demo preview theo source/config: 2; kiểm tĩnh tệp production: 1 |
| tests/browser-runtime-identity.spec.ts | chromium | chỉ browser/UA: 1 |
| tests/browser-runtime-identity.spec.ts | firefox | chỉ browser/UA: 1 |
| tests/built-demo-regression.spec.ts | chromium | built-demo preview theo source/config: 3 |
| tests/built-demo-regression.spec.ts | firefox | built-demo preview theo source/config: 3 |
| tests/data-sync-cross-page.spec.ts | chromium | default preview; endpoint chưa capture riêng: 10 |
| tests/data-sync-cross-page.spec.ts | firefox | default preview; endpoint chưa capture riêng: 10 |
| tests/fe013.spec.ts | chromium | default preview; endpoint chưa capture riêng: 4 |
| tests/fe013.spec.ts | firefox | default preview; endpoint chưa capture riêng: 4 |
| tests/fe015.spec.ts | chromium | dev/demo ép theo source: 15 |
| tests/fe015.spec.ts | firefox | dev/demo ép theo source: 15 |
| tests/fe016.spec.ts | chromium | dev/demo ép theo source: 28 |
| tests/fe016.spec.ts | firefox | dev/demo ép theo source: 28 |
| tests/fe017.spec.ts | chromium | default dev; endpoint chưa capture riêng: 11; default preview; endpoint chưa capture riêng: 11 |
| tests/fe017.spec.ts | firefox | default dev; endpoint chưa capture riêng: 11 |
| tests/fe018.spec.ts | chromium | default preview; endpoint chưa capture riêng: 15; kiểm tĩnh source/contract: 1 |
| tests/fe018.spec.ts | firefox | default preview; endpoint chưa capture riêng: 15; kiểm tĩnh source/contract: 1 |
| tests/fe019.spec.ts | chromium | default preview; endpoint chưa capture riêng: 9; kiểm tĩnh source/contract: 1 |
| tests/fe019.spec.ts | firefox | default preview; endpoint chưa capture riêng: 9; kiểm tĩnh source/contract: 1 |
| tests/fe021.spec.ts | chromium | default preview; endpoint chưa capture riêng: 14 |
| tests/fe021.spec.ts | firefox | default preview; endpoint chưa capture riêng: 14 |
| tests/frontend.spec.ts | chromium | built-demo preview theo source/config: 1; dev/demo ép theo source: 6; live Vite + API giả Playwright: 2; live Vite + request bị chặn: 1 |
| tests/frontend.spec.ts | firefox | built-demo preview theo source/config: 1; dev/demo ép theo source: 6; live Vite + API giả Playwright: 2; live Vite + request bị chặn: 1 |
| tests/p1-commerce-inventory.spec.ts | chromium | default preview; endpoint chưa capture riêng: 6 |
| tests/p1-commerce-inventory.spec.ts | firefox | default preview; endpoint chưa capture riêng: 6 |
| tests/pilot-shipping-exceptions.spec.ts | chromium | default preview; endpoint chưa capture riêng: 2 |
| tests/pilot-shipping-exceptions.spec.ts | firefox | default preview; endpoint chưa capture riêng: 2 |
| tests/route-role-matrix.spec.ts | chromium | default preview; endpoint chưa capture riêng: 1 |
| tests/route-role-matrix.spec.ts | firefox | default preview; endpoint chưa capture riêng: 1 |
| tests/security.spec.ts | chromium | default preview; endpoint chưa capture riêng: 4 |
| tests/security.spec.ts | firefox | default preview; endpoint chưa capture riêng: 4 |
| tests/session/session-revocation.spec.ts | chromium | live Vite + API giả Playwright: 1 |
| tests/session/session-revocation.spec.ts | firefox | live Vite + API giả Playwright: 1 |
| tests/states/route-role-command-unknown-master-actions.spec.ts | chromium | default preview; endpoint chưa capture riêng: 42 |
| tests/states/route-role-command-unknown-master-actions.spec.ts | firefox | default preview; endpoint chưa capture riêng: 42 |
| tests/states/route-role-empty-list-composition.spec.ts | chromium | default preview; endpoint chưa capture riêng: 7 |
| tests/states/route-role-empty-list-composition.spec.ts | firefox | default preview; endpoint chưa capture riêng: 7 |
| tests/states/route-role-ready-composition.spec.ts | chromium | default preview; endpoint chưa capture riêng: 7 |
| tests/states/route-role-ready-composition.spec.ts | firefox | default preview; endpoint chưa capture riêng: 7 |
| tests/states/route-role-state-composition.spec.ts | chromium | default preview; endpoint chưa capture riêng: 14 |
| tests/states/route-role-state-composition.spec.ts | firefox | default preview; endpoint chưa capture riêng: 14 |
| tests/ui-finance-layout.spec.ts | chromium | default preview; endpoint chưa capture riêng: 5 |
| tests/ui-finance-layout.spec.ts | firefox | default preview; endpoint chưa capture riêng: 5 |
| tests/ui-inbox-parity.spec.ts | chromium | dev/demo ép theo source: 1; default preview; endpoint chưa capture riêng: 9 |
| tests/ui-inbox-parity.spec.ts | firefox | dev/demo ép theo source: 1; default preview; endpoint chưa capture riêng: 9 |
| tests/ui-marketing-chart-ticks.spec.ts | chromium | default preview; endpoint chưa capture riêng: 3 |
| tests/ui-marketing-chart-ticks.spec.ts | firefox | default preview; endpoint chưa capture riêng: 3 |
| tests/ui012-keyboard.spec.ts | chromium | dev/demo ép theo source: 12 |
| tests/ui012-keyboard.spec.ts | firefox | dev/demo ép theo source: 12 |
| tests/ui61-consistency.spec.ts | chromium | default preview; endpoint chưa capture riêng: 11 |
| tests/ui61-consistency.spec.ts | firefox | default preview; endpoint chưa capture riêng: 11 |
| tests/vertical-slices/fe022-flows.spec.ts | chromium | default preview; endpoint chưa capture riêng: 4; kiểm tĩnh source/contract: 1 |
| tests/vertical-slices/fe022-flows.spec.ts | firefox | default preview; endpoint chưa capture riêng: 4; kiểm tĩnh source/contract: 1 |

Ngoại lệ quan trọng: FE015/FE016/UI012 ép dev; một ca UI-inbox ép dev; frontend có dev, built-preview và live qua API giả hoặc request bị chặn; session-revocation dùng live + API/SSE giả.
Các ca FE018.S01, FE019.S01, FE022.S05 và quét production chỉ kiểm tĩnh; browser-runtime-identity chỉ kiểm browser/UA.
