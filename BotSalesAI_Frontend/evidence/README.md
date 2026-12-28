# Lưu trữ bằng chứng Frontend

Tra kết quả mới nhất ở [báo cáo hiện hành](REPORT.md). Khi tra một lần chạy cũ, tìm đường dẫn trong [danh mục ngày 15/12/2026](ARCHIVE-20261215.csv). Mỗi dòng ghi đường dẫn từ gốc repo, số byte, SHA-256 của tệp gốc và tên gói lưu trữ.

## Hồ sơ theo commit

- [R38 và R42 với API thật tại `026c646b`](frontend-ui-improvements/ui-governance-rollout-20261007/S17-r38-r42-api-that-main-026c646b.md) ghi lại bốn ca Chromium và Firefox ngày 05/12/2026.

## Đợt ngày 15/12/2026

Đã lưu riêng 230 tệp, tổng cộng 401,31 MiB, gồm 124 ZIP, 70 log và 36 mã thoát. Danh mục giữ cả lần kiểm thử thất bại. Kết quả trong báo cáo cũ chỉ áp dụng cho phiên bản đã đo.

| Thư mục trong `BotSalesAI_Frontend/evidence/` | Tệp đã lưu riêng |
|---|---:|
| [github-delivery-20261010](github-delivery-20261010/README.md) | 120 |
| github-delivery-20261012 | 9 |
| github-delivery-20261013 | 3 |
| frontend-completeness-20261013-aaf74b7 | 17 |
| frontend-completeness-20261015-aaf74b7 | 38 |
| frontend-completeness-20261015-dashboard-r44 | 2 |
| frontend-completeness-20261016-1f483c8 | 2 |
| frontend-completeness-20261016-3762bc0 | 30 |
| header-polish-20261110 | 1 |
| unslop-ui-20261110 | 8 |

Các đường dẫn và hash trong biên bản cũ mô tả cây thư mục lúc kiểm thử. Khi cần mở trace, đối chiếu mã thoát hoặc đọc một đường dẫn cục bộ trong JSON, hãy phục hồi đúng lô vào một thư mục riêng. Giữ nguyên thư mục làm việc.

### Khôi phục từ Git

Từ gốc repo có lịch sử chứa commit `2bdfde47bb21e4d7c15fa635e7044a9b57d159d3`, chạy ví dụ PowerShell sau. Đổi `$batch` theo bảng nếu cần lô khác.

```powershell
$batch = 'github-delivery-20261010'
$source = '2bdfde47bb21e4d7c15fa635e7044a9b57d159d3'
$folder = "BotSalesAI_Frontend/evidence/$batch/"
$output = Join-Path ([IO.Path]::GetTempPath()) ("$batch-" + [guid]::NewGuid() + '.zip')
git archive --format=zip -0 --output="$output" $source -- "$folder"
if ($LASTEXITCODE -ne 0) { throw 'Không thể xuất thư mục từ Git' }
Write-Output $output
```

Giải nén gói vừa tạo vào thư mục trống, giữ nguyên đường dẫn. Dùng `Get-FileHash -Algorithm SHA256 -LiteralPath` trên tệp cần kiểm rồi đối chiếu cột `sha256`. Hash trong danh mục áp dụng cho từng tệp gốc, kể cả tệp trace ZIP bên trong gói.

Nếu dùng kho lưu trữ ngoại tuyến, chọn gói theo cột `batch`. Các gói có thể chứa cả tệp vẫn được giữ trong repo. Lấy đúng đường dẫn trong danh mục. Bản sao 30 tệp JSON tham chiếu trace nằm trong `historic-context.zip`, giải nén cùng gốc khi cần đối chiếu.

## Quy tắc cho lần chạy sau

- Ghi log thô, trace và các lần chạy thử vào thư mục kết quả ngoài cây nguồn khi công cụ hỗ trợ. Giữ trong repo các báo cáo và đầu vào mà CI, test, tracker hoặc bộ kiểm checksum đang đọc.
- Trước khi chuyển tệp, kiểm tra cả đường dẫn tương đối, file đi kèm, liên kết tài liệu và các hash đã đăng ký. Giữ nguyên hồ sơ gốc và tệp local chưa commit. Không bỏ qua hàng loạt thư mục bằng chứng.
- Lưu theo từng lô, ghi commit nguồn cùng đường dẫn, số byte và SHA-256. Khôi phục thử vào thư mục trống, đối chiếu từng hash rồi mới dọn. Luôn giữ cách khôi phục từ Git hoặc kho lưu trữ chung được phê duyệt.
- Kiểm tra liên kết trên cây dự kiến bàn giao. Chạy `npm run test:evidence` tại Frontend, `node botsales-kit/scripts/progress.mjs status` và `node .github/scripts/pre-push-check.mjs` tại gốc repo. Nếu thiếu tệp bắt buộc, phục hồi bản gốc trước khi bàn giao.
