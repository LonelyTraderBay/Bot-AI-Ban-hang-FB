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
