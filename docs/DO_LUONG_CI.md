# Đo thời gian CI và token ngày 27/12/2026

**Giữ dữ liệu cân tải E2E.** Ba cặp PR đạt các tiêu chí trong
[kế hoạch](superpowers/plans/2026-12-26-toi-uu-ci.md). Trung vị thời gian Frontend (FE)
giảm từ 771 xuống 637 giây, nhanh hơn 134 giây (17,38%) và dưới ngưỡng 660 giây.
Không ghép [lượt trên main](https://github.com/LonelyTraderBay/Bot-AI-Ban-hang-FB/actions/runs/52117756851/attempts/1) vào mẫu PR.

## Các lượt thực trên GitHub Actions

Ghép theo thứ tự thời gian trong từng nhóm trước (T) và sau (S) khi cập nhật
[thời lượng](../BotSalesAI_Frontend/scripts/ci-timings.json). Cùng mã ứng dụng,
bộ ca và cấu hình máy trong [workflow FE](../.github/workflows/frontend.yml).
Mỗi dòng là `pull_request`, SHA đầu nhánh, lần thử 1. Cả 6 lượt đạt 27/27 job
(23 FE, 1 Backend, 3 kiểm tra repo) và cả hai bước audit theo
[chính sách CI](../.github/CI_POLICY.md). FE kết thúc cuối cả 6 lần.

| Mẫu | SHA | Lượt FE · Backend · repo | Bắt đầu FE → xong cả ba (UTC) | FE (giây) | Chromium | Firefox | Giây máy FE |
| --- | --- | --- | --- | ---: | ---: | ---: | ---: |
| T1 | `459741fd` | [52111054297][T1] · [52111054356][B1] · [52111054580][R1] | 12:49:53 → 13:03:00 | 787 | 501 / 43–427 | 759 / 68–683 | 8.216 |
| T2 | `83d65976` | [52116099844][T2] · [52116099818][B2] · [52116099831][R2] | 13:32:16 → 13:45:07 | 771 | 669 / 48–455 | 736 / 73–650 | 8.592 |
| T3 | `76c333d2` | [52128832670][T3] · [52128832711][B3] · [52128832692][R3] | 15:17:08 → 15:29:58 | 770 | 498 / 48–399 | 740 / 73–657 | 7.797 |
| S1 | `a8c40b11` | [52131019039][S1] · [52131019040][B4] · [52131019038][R4] | 15:34:30 → 15:45:07 | 637 | 426 / 209–357 | 606 / 323–478 | 8.189 |
| S2 | `bf369618` | [52132424750][S2] · [52132424739][B5] · [52132424741][R5] | 15:45:53 → 15:56:01 | 608 | 493 / 223–334 | 573 / 280–488 | 8.035 |
| S3 | `4ae14b66` | [52133829333][S3] · [52133829300][B6] · [52133829327][R6] | 15:57:31 → 16:08:12 | 641 | 439 / 219–364 | 614 / 315–498 | 8.257 |

FE tính từ `created_at` đến `updated_at`. Mỗi ô trình duyệt ghi số giây từ lúc tạo
lượt FE đến khi job cuối trong 9 nhóm xong, rồi khoảng ngắn nhất–dài nhất của bước
`Run sharded browser E2E tests`. Giây máy là tổng `completed_at − started_at`
của 23 job FE, đã gồm bước chờ bản dựng. Không cộng thêm hàng đợi hay thời gian chạy song song vào FE.

- Mức giảm FE `(trước − sau) / trước` từng cặp lần lượt là 19,06%, 21,14% và 16,75%.
  Trung vị **19,06%** vượt mục tiêu 15%. Tổng thời gian FE từ 2.328 xuống 1.886 giây.
- Trung vị thời điểm xong nhóm cuối tính từ lúc tạo FE giảm từ 501 xuống 439 giây
  trên Chromium và từ 740 xuống 606 giây trên Firefox.
- Tổng giây máy FE từ 24.605 xuống 24.481, giảm 124 giây (0,50%). Mẫu chỉ có ba cặp.
  Riêng cặp thứ ba tăng từ 7.797 lên 8.257 giây máy.

Đã đối chiếu SHA-256 với API GitHub, kiểm CRC và đọc báo cáo gốc trong 114 ZIP
(18 nhóm và 1 built demo mỗi lượt). Cả 6 lượt đều đạt 1.610/1.610 ca, cùng 1.604 ID
trình duyệt và 6 ca demo, mỗi ca chạy đúng một lần, không bỏ qua, chạy lại hay có kết quả
thất thường. Cả 54 danh sách nhóm sau đổi khớp với danh sách ở máy.

## P1.6 · Thời gian chờ và bước lặp

Đơn vị giây. Hàng đợi của từng job tính từ `created_at` đến `started_at`.
Cột build và verify ghi chờ / chạy cả job. Các bước bên trong đã nằm trong thời gian chạy.
Cột chờ bản dựng đo bước kiểm tra thành công của bản dựng trên 18 nhóm, gồm cả thời gian hỏi API.

| Mẫu | Hàng đợi 23 job | Build | Live / demo | Verify | `npm run verify` | Chờ bản dựng | Nhóm cuối xong sau job verify |
| --- | ---: | ---: | ---: | ---: | ---: | ---: | ---: |
| [T1] | 5–70 | 6 / 58 | 16 / 15 | 7 / 436 | 378 | 1–19 | 316 |
| [T2] | 5–81 | 7 / 70 | 19 / 19 | 7 / 459 | 386 | 1–30 | 270 |
| [T3] | 5–91 | 7 / 68 | 20 / 18 | 7 / 435 | 380 | 1–30 | 297 |
| [S1] | 5–225 | 5 / 46 | 13 / 11 | 6 / 436 | 377 | 1–2 | 163 |
| [S2] | 5–258 | 7 / 68 | 19 / 18 | 6 / 329 | 275 | 0–24 | 237 |
| [S3] | 5–246 | 17 / 51 | 14 / 13 | 5 / 335 | 282 | 0–24 | 273 |

Job built demo chờ máy lâu nhất ở cả ba lượt sau đổi. Ở S1, Firefox 9 chờ máy
83 giây và xong cuối dù bước E2E mất 456 giây, thấp hơn mức tối đa 478 giây.
Giảm thời gian verify riêng lẻ chưa chứng minh FE sẽ xong sớm hơn.

Theo [lệnh FE](../BotSalesAI_Frontend/package.json) và [trình chạy verify](../BotSalesAI_Frontend/scripts/run-verify.mjs),
mỗi lượt đạt chạy `generate:check` và `typecheck` mỗi lệnh 4 lần, `build` 2 lần,
`build:demo` 1 lần. Verify kiểm mã sinh, kiểu và bản live trong checkout đầy đủ.
Job build dùng checkout có chọn lọc, chạy lại hai phép kiểm trong từng bản dựng
rồi cấp [bản production và demo](../BotSalesAI_Frontend/apps/web/package.json) cho E2E.
Giữ cả hai job vì chưa chứng minh đầu vào, đầu ra và khả năng phát hiện lỗi tương đương.

Trên máy, `verify` riêng mất 110,485 giây. Các bước `generate:check`, `typecheck`
độc lập và `build` lần lượt mất 0,235, 4,653 và 9,994 giây. Trong lượt
[kiểm trước push](../.github/scripts/pre-push-check.mjs) 12/12 đạt, các bước đó mất
0,296, 5,707 và 12,368 giây. Lượt này mất 144,489 giây, dùng lại 4 kết quả
(`generate:check`, `lint`, `typecheck`, `test`). Hai lượt khác phạm vi nên không tính mức tiết kiệm.
Actions chỉ tách thời gian hai bản dựng ở job build, chưa tách từng lệnh con.
Lượt [R16](../BotSalesAI_Frontend/tests/ui-remaining-tables.spec.ts) riêng đạt 10/10
trong 60,231 giây. [Hook trước push](../.githooks/pre-push) đạt 11/11 ở `4ae14b66`.
Các test mới cho hook, công cụ theo dõi CI và kiểm tra trước push chạy cục bộ.
Các workflow GitHub không thay đổi.

## Kiểm trước push trên Windows

Đo thời gian thực trong bản clone cách ly trên cùng máy, không tính `npm ci`.
Giữ nguyên cây Git của từng mốc. Mỗi ca dùng một commit cha giả lập thiếu hai
`package-lock.json` hoặc chỉ thiếu `BotSalesAI_Frontend/README.md` để tạo diff.
Không đổi phiên bản phụ thuộc. Cả 8 lượt đều trả mã 0.

| Phạm vi | Trước `da3efe26` | Sau `29bb1892` | Giảm trong mẫu |
| --- | ---: | ---: | ---: |
| Hai lockfile, audit và verify cả hai workspace, 1 lượt mỗi bên | 173,84 s | 122,28 s | 51,55 s (29,66%) |
| Chỉ README, trung vị 3 lượt mỗi bên | 0,633 s | 0,617 s | 0,016 s |

Chênh lệch tính trước khi làm tròn. Ba lượt README trước mất 0,633 / 0,622 / 0,635 s,
sau mất 0,627 / 0,592 / 0,617 s. Mỗi lượt chỉ chạy 5 phép kiểm Git, vệ sinh repo và bằng chứng.

- **Trước**, chạy audit riêng cho FE và Backend (BE), `npm run verify` trong BE rồi
  `node .github/scripts/pre-push-check.mjs --base refs/bench/both-before --verify-frontend`.
  Lệnh cuối chạy lại lint, build và test BE. Tổng cộng `prisma generate` chạy hai lần.
- **Sau**, `node .github/scripts/pre-push-check.mjs --base refs/bench/both-after`
  tự chạy audit và verify mỗi workspace một lần, gồm `verify:matrix` của BE.
  `prisma generate` chạy một lần. Cả hai mốc đều dùng lại bốn kết quả FE đạt trong cùng lượt.

Riêng `test:layout` của FE giảm từ 128,31 xuống 103,76 s. Một cặp đo chưa tách được
phần tiết kiệm do bỏ lặp khỏi biến động thời gian chạy. Lượt mặc định cũ trên diff PR
mất 21,76 s, thiếu audit và verify đầy đủ nên loại khỏi đối chiếu. Các số này chỉ đo trên máy.

**Các phép kiểm riêng** theo [kế hoạch tự động hóa](superpowers/plans/2026-12-27-tu-dong-hoa-truoc-push.md) đi kèm P1.3.

- Đối chiếu 67 màn hình và 125 tệp TS/TSX, chọn 23 spec. Chromium và Firefox
  đều đạt 104/104 ca trong tổng cộng 612,63 s với hai worker. Nhóm R16 nằm trong
  bộ này, chạy riêng đạt 16/16 trong 80,21 s.
- Lệnh tạo commit `764c6d68` mất 0,316 s. Hook cập nhật Graphify nền trong khoảng
  25 s, `graph_stats` qua MCP xác nhận đúng SHA.
- S17 có 302 bản ghi lệnh và nhật ký, 463 dấu vân tay và 182 dòng bao phủ.
  Trạng thái vẫn là `IN_PROGRESS`. Bảng theo dõi FE có 140 mục.

## P2.3 · Token đầu ra công cụ

| [Mẫu Playwright ở 76c333d2](QUY_TRINH_CODEX.md) | JSON gốc | Tóm tắt giữ mã băm tập ID |
| --- | ---: | ---: |
| Chromium, 802 ID | 129.863 | 149 |
| Firefox, 802 ID | 130.030 | 148 |

Cùng bộ đếm `o200k_base`, cả hai giảm trên 99% cho bước `--list`, vượt mục tiêu 30%.
Chưa đo tổng token và chi phí cả phiên.

## P2.4 · Mô phỏng số worker mỗi nhóm

[Thuật toán chia nhóm](../BotSalesAI_Frontend/scripts/ci-partitions.mjs) dùng
[18 báo cáo ở mốc 3 worker](../BotSalesAI_Frontend/evidence/frontend-ui-improvements/ui-governance-rollout-20261007/pr72-ci-partitions-20261227.log).
Mỗi ô là khoảng thời gian ước tính của 9 nhóm (giây), 802 ID mỗi trình duyệt.

| Worker | Chromium | Firefox |
| ---: | ---: | ---: |
| 2 | 371,3–373,0 | 502,8–504,4 |
| 3 | 251,5–253,5 | 346,4–349,5 |
| 4 | 209,4–229,9 | 265,5–268,6 |

Mô hình giữ thời lượng lịch sử, bỏ qua hàng đợi, khởi chạy, tranh chấp máy, chạy lại
và các job khác. Chỉ cấu hình 3 worker đã đối chiếu danh sách Playwright, đủ 1.604
lượt ca, không trùng hoặc thiếu ID, không thiếu khóa thời lượng. Giữ 9 nhóm mỗi trình duyệt,
3 worker mỗi nhóm, 6 ca built demo riêng trên 2 worker và 27 job.

[S17](../BotSalesAI_Frontend/evidence/frontend-ui-improvements/ui-governance-rollout-20261007/S17-current-evidence.json)
vẫn `IN_PROGRESS` với 301 bản ghi, 182 dòng bao phủ và 463 mã băm hiện hành.
[FE001.S04](../botsales-kit/execution/frontend-evidence/pr72-ci-0ed65df1/FE001.S04.json) đạt,
[kế hoạch FE dùng API mô phỏng](../botsales-kit/execution/frontend-progress-report.json) đạt 140/140 bước.

## Dựng live và demo song song ngày 28/12/2026

Theo [kế hoạch PR #72](superpowers/plans/2026-12-28-build-va-demo.md), đo riêng
hai lệnh `npm run build` và `npm run build:demo` sau khi cài phụ thuộc.
Dùng Git Bash trên Windows, Node 24.22.3, npm 11.17.0 và `CI=true`.
Bản clone cách ly có cây Frontend và Kit trùng với `cd23857d`.

| Cách dựng | Lượt 1 (giây) | Lượt 2 | Lượt 3 | Trung vị |
| --- | ---: | ---: | ---: | ---: |
| Tuần tự | 17,3648 | 17,0026 | 16,9634 | 17,0026 |
| Song song | 9,6745 | 9,7257 | 11,8653 | 9,7257 |

Trung vị giảm **42,8%** trên máy. Cả sáu lượt đều đạt, mỗi lượt kiểm mã sinh
và kiểu dữ liệu hai lần. Đường dẫn và SHA-256 của cả 92 tệp đầu ra trùng nhau.
Chỉ bản demo có `mockServiceWorker.js`. [Kiểm thử với npm mô phỏng](../.github/scripts/require-success.test.mjs)
kiểm cả bốn tổ hợp thành công và thất bại của hai lệnh.

Ở [mốc GitHub trước thay đổi](https://github.com/LonelyTraderBay/Bot-AI-Ban-hang-FB/actions/runs/52154047194/attempts/1),
build chạy 76 giây, xong ở giây 84. Demo chờ máy 255 giây, chạy 224 giây và
xong ở giây 563. Chromium, Firefox và toàn bộ Frontend lần lượt xong ở giây
451, 503 và 592 kể từ khi tạo workflow. Khi đối chiếu trên [PR #72](https://github.com/LonelyTraderBay/Bot-AI-Ban-hang-FB/pull/72),
tách thời gian chờ máy khỏi thời gian chờ build bên trong job demo và so cả
thời điểm kết thúc từng trình duyệt để phát hiện E2E bị chậm.

[T1]: https://github.com/LonelyTraderBay/Bot-AI-Ban-hang-FB/actions/runs/52111054297/attempts/1
[B1]: https://github.com/LonelyTraderBay/Bot-AI-Ban-hang-FB/actions/runs/52111054356/attempts/1
[R1]: https://github.com/LonelyTraderBay/Bot-AI-Ban-hang-FB/actions/runs/52111054580/attempts/1
[T2]: https://github.com/LonelyTraderBay/Bot-AI-Ban-hang-FB/actions/runs/52116099844/attempts/1
[B2]: https://github.com/LonelyTraderBay/Bot-AI-Ban-hang-FB/actions/runs/52116099818/attempts/1
[R2]: https://github.com/LonelyTraderBay/Bot-AI-Ban-hang-FB/actions/runs/52116099831/attempts/1
[T3]: https://github.com/LonelyTraderBay/Bot-AI-Ban-hang-FB/actions/runs/52128832670/attempts/1
[B3]: https://github.com/LonelyTraderBay/Bot-AI-Ban-hang-FB/actions/runs/52128832711/attempts/1
[R3]: https://github.com/LonelyTraderBay/Bot-AI-Ban-hang-FB/actions/runs/52128832692/attempts/1
[S1]: https://github.com/LonelyTraderBay/Bot-AI-Ban-hang-FB/actions/runs/52131019039/attempts/1
[B4]: https://github.com/LonelyTraderBay/Bot-AI-Ban-hang-FB/actions/runs/52131019040/attempts/1
[R4]: https://github.com/LonelyTraderBay/Bot-AI-Ban-hang-FB/actions/runs/52131019038/attempts/1
[S2]: https://github.com/LonelyTraderBay/Bot-AI-Ban-hang-FB/actions/runs/52132424750/attempts/1
[B5]: https://github.com/LonelyTraderBay/Bot-AI-Ban-hang-FB/actions/runs/52132424739/attempts/1
[R5]: https://github.com/LonelyTraderBay/Bot-AI-Ban-hang-FB/actions/runs/52132424741/attempts/1
[S3]: https://github.com/LonelyTraderBay/Bot-AI-Ban-hang-FB/actions/runs/52133829333/attempts/1
[B6]: https://github.com/LonelyTraderBay/Bot-AI-Ban-hang-FB/actions/runs/52133829300/attempts/1
[R6]: https://github.com/LonelyTraderBay/Bot-AI-Ban-hang-FB/actions/runs/52133829327/attempts/1
