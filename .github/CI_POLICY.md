# Chính sách CI trên PR và main

Xem [quy trình làm việc với Codex](../docs/QUY_TRINH_CODEX.md) để xác định phạm vi và kiểm tra trên máy. GitHub Actions chạy độc lập với các công cụ Codex cục bộ.

## Cấu hình hiện hành

Cả ba workflow chạy khi mở, mở lại hoặc cập nhật PR và khi push vào `main`. Không có bộ lọc đường dẫn. Push riêng lên nhánh tính năng không tạo thêm lượt CI trùng với PR. Lượt mới có thể hủy lượt cũ của cùng workflow và cùng ref. Backend còn cho phép chạy thủ công.

| Workflow | Số job khi chạy đủ | Phạm vi |
|---|---:|---|
| [Frontend](workflows/frontend.yml) | 23 | `verify`, `build-artifacts`, 18 phần E2E, một job built demo và hai job tổng hợp |
| [Repository hygiene](workflows/repository-hygiene.yml) | 3 | Kiểm tra độc lập trên Ubuntu và Windows, sau đó tổng hợp kết quả |
| [Backend](workflows/backend.yml) | 1 | `verify backend (matrix and HTTP)` kiểm tra mã, dịch vụ và gói ứng viên |
| **Tổng** | **27** | Ba workflow có mã lần chạy và số lần thử riêng |

Frontend chạy `npm audit --audit-level=low`. Backend chạy `npm audit --include=dev --audit-level=high`, kiểm tra PostgreSQL, OIDC, quyền truy cập workspace và kho đối tượng. Trên cả PR và `main`, Backend đóng gói đúng SHA, kiểm tra checksum, phụ thuộc và chạy thử từ gói đã giải nén. Chỉ bước tải gói ứng viên đã kiểm tra lên GitHub yêu cầu `refs/heads/main` và sự kiện khác `pull_request`. Bước này không triển khai ứng dụng.

## Hợp đồng

`require-success.mjs` đối chiếu `needs` với danh sách job từ Actions API của **cùng workflow, run ID và attempt**. Mỗi job bắt buộc phải có `status=completed` và `conclusion=success`. Các job tổng hợp dùng `if: ${{ always() }}` để kiểm tra cả khi một job trước đó lỗi hoặc bị bỏ qua.

- `e2e (chromium all)` giữ tên cũ trong quy tắc bảo vệ nhánh. Job này kiểm đủ 21 job Frontend gồm verify, build, built demo, 9 phần Chromium và 9 phần Firefox. Chỉ `gate frontend (success only)` được phép còn chờ ở phía sau.
- `gate frontend (success only)` kiểm lại 21 job trên và cả `e2e (chromium all)`.
- `gate repository hygiene (success only)` kiểm riêng cả hai hệ điều hành trong chính lượt chạy của `repository-hygiene`.

`skipped`, `neutral`, lỗi, hủy, hết giờ, thiếu hoặc trùng job, job lạ, sai lần thử và lỗi API đều khiến bước tổng hợp thất bại. Nếu chạy lại một phần khiến danh sách thiếu job, dùng **Re-run all jobs**. Mỗi yêu cầu API có tối đa 30 giây. Mỗi job tổng hợp có tối đa 5 phút và chỉ dùng `contents: read`, `actions: read`. Không ghi token vào log.

## Vòng commit, push và merge

Kiểm diff, lint, kiểu dữ liệu và test liên quan trước khi chốt thay đổi mã. Với thay đổi CI, chạy các test quy tắc repository và hợp đồng workflow. [Bộ kiểm trước push](../README.md#kiểm-trước-push) tự chạy `npm run verify` theo workspace bị ảnh hưởng. Khi đã bật hook, để `git push` chạy bộ kiểm một lần. Nếu nguồn bằng chứng thay đổi, tạo lại bằng công cụ quản lý bằng chứng tương ứng.

Gom commit cùng công việc trên nhánh PR ngắn hạn. Mọi thay đổi vào `main` đi qua PR. Chờ cả ba workflow thành công trên PR trước khi merge. Sau merge, kiểm lại toàn bộ CI trên SHA thực tế của `main`.

### Xác minh và bản dựng Frontend

Trong `BotSalesAI_Frontend/`, `npm run verify` gọi [run-verify.mjs](../BotSalesAI_Frontend/scripts/run-verify.mjs). Sau khi `generate:check` đạt, ba nhóm chạy song song. Các lệnh trong từng nhóm chạy theo thứ tự.

1. `test:source` → `boundaries` → `lint` → `typecheck` → `test:domain` → `test` → `build`.
2. `test:layout`.
3. `test:visual-tokens` → `test:ui-composition`.

Nhóm gặp lỗi dừng tại lệnh lỗi. Các nhóm khác chạy tiếp để thu kết quả. Chỉ khi cả ba nhóm đạt mới chạy `test:evidence`. Bất kỳ lỗi nào cũng làm `verify` thất bại.

`build-artifacts` chạy song song với `verify`. Sau `npm run setup`, cùng một máy chạy đồng thời `npm run build` và `npm run build:demo`. Chỉ lệnh demo nhận `VITE_E2E_MOCK_CONTROL=1`. CI đợi cả hai lệnh, ghi từng mã thoát và chỉ tải lên khi cả hai cùng đạt.

Các job E2E và `built-demo` có thể cài trình duyệt ngay khi nhận máy. Trước khi tải bản dựng, [wait-for-build.mjs](scripts/wait-for-build.mjs) chờ tối đa 15 phút để xác nhận danh sách nhất quán và đúng một job build thành công trong cùng lần thử. Tên [artifact](https://docs.github.com/en/actions/how-tos/writing-workflows/choosing-what-your-workflow-does/storing-and-sharing-data-from-a-workflow) gắn run ID, attempt và SHA. Mỗi phần E2E dùng bản dựng chung và lưu báo cáo, trace riêng.

`verify` và hai job kiểm tra hệ điều hành lấy đầy đủ mã nguồn. Build và E2E dùng [sparse checkout](https://github.com/actions/checkout#fetch-only-the-root-files-and-github-and-src-folder) để loại các tệp PNG, JPEG và ZIP trong `BotSalesAI_Frontend/evidence/` cùng thư mục `botsales-kit/execution/frontend-evidence/`. Hai job tổng hợp Frontend chỉ định `.github/scripts` trong `sparse-checkout`.

### Trình duyệt và phân bổ test

- **E2E** có 9 phần cho mỗi trình duyệt, mỗi phần dùng **3 worker** và kiểm tra khả năng đáp ứng của CPU. Dự án `chromium` dùng Google Chrome qua `channel: 'chrome'`. CI dùng `preview`, các ca cần mã nguồn dùng `dev` riêng. Cấu hình local mặc định dùng `dev` và một worker.
- **Built demo** chạy trong job riêng, giới hạn 15 phút gồm cả thời gian cài trình duyệt và chờ bản dựng. CI đặt `BOTSALES_BUILT_DEMO_WORKERS=2` cho [run-ci-built-demo.mjs](../BotSalesAI_Frontend/scripts/run-ci-built-demo.mjs). Chrome và Firefox dùng chung máy chủ preview. Mỗi trình duyệt chạy tuần tự 3 ca trên một worker, tổng cộng 6 ca. Cấu hình Playwright mặc định dùng một worker.
- [run-ci-e2e.mjs](../BotSalesAI_Frontend/scripts/run-ci-e2e.mjs) chia danh sách hiện tại thành các phần không trùng, đối chiếu [danh sách chọn](https://playwright.dev/docs/test-cli#test-list) trước khi chạy và kiểm tra báo cáo JSON sau khi chạy. Mỗi ID phải đạt đúng một lần, không bỏ qua hay chạy lại. `--max-failures=1` dừng từng phần ngay khi phần đó gặp lỗi. `fail-fast: false` cho các phần khác tiếp tục.

[ci-partitions.mjs](../BotSalesAI_Frontend/scripts/ci-partitions.mjs) ưu tiên nhóm có thời lượng dài và ước tính hàng đợi của từng worker. Chỉ sáu tệp trong `independentTestFiles` được chia theo từng ca. Job built demo chạy riêng nên `builtDemoReserved` là `false`. Danh sách Playwright phát hiện quyết định phạm vi, kể cả các ca mới chưa có số đo.

Chỉ với Chromium dùng 3 worker, bộ chia nhân thời gian dự kiến của nhóm 1 với 6 khi so điểm để xếp ca. Nhóm này nhận ít việc hơn để có thể sớm nhường máy cho job đang đợi. Hệ số không làm thay đổi `seconds`, `estimatedWallSeconds` hay dữ liệu lịch sử. GitHub quyết định thứ tự cấp máy, nên nhóm 1 có thể không bắt đầu trước.

[ci-timings.json](../BotSalesAI_Frontend/scripts/ci-timings.json) dùng mốc `a8b7b701`, lượt chạy `52117756851`, lần thử 1. Có 18 báo cáo, gồm 9 phần cho Chromium và 9 phần cho Firefox, mỗi phần dùng 3 worker. Mỗi trình duyệt chạy đủ 802 ca. Mốc `2b23ec2d` (lượt chạy `40217030508`, lần thử 1) chỉ dùng để đối chiếu lịch sử. Khi cập nhật, lấy đủ báo cáo JSON từ ZIP đã xác minh digest và CRC, lập `provenance.json` theo [hướng dẫn timing](../BotSalesAI_Frontend/evidence/ci-speed-v3-20261024/TIMINGS.md) với số phần và worker thực tế. Chạy `node scripts/update-ci-timings.mjs <verified-report-directory>` từ Frontend. Công cụ nhận 3, 6, 8 hoặc 9 phần mỗi trình duyệt và từ 1 đến 4 worker. Trước khi ghi, công cụ đối chiếu SHA-256 của từng báo cáo JSON và số worker với `provenance.json`, so khớp toàn bộ ID với danh sách hiện tại và chỉ kiểm tra định dạng của `artifactDigest` vì digest và CRC của ZIP phải được xác minh riêng trước đó.

Chỉ dùng thời lượng từng ca để phân tải. Đánh giá thời gian tiết kiệm bằng lượt CI đầy đủ trên GitHub, tính cả hàng đợi, cài đặt trình duyệt và phần chậm nhất. Giữ nguyên phạm vi, Firefox, số lần thử và thời hạn của từng ca.

## Branch protection của main

Ngày 27/12/2026, khi `main` ở `a8b7b701`, API `GET /repos/LonelyTraderBay/Bot-AI-Ban-hang-FB/branches/main/protection` xác nhận **10 check bắt buộc** của GitHub Actions, App ID `15368`. Nhánh PR phải cập nhật với `main` trước khi merge (`strict=true`). Quy tắc áp dụng cả cho quản trị viên (`enforce_admins.enabled=true`). Số phê duyệt bắt buộc là 0.

| Nhóm | Tên check |
|---|---|
| Frontend | `verify (source and build)`, `e2e (chromium all)`, `gate frontend (success only)` |
| Firefox | `e2e (firefox 1-of-9)`, `e2e (firefox 2-of-9)`, `e2e (firefox 3-of-9)` |
| Repository hygiene | `repository-hygiene (ubuntu-latest)`, `repository-hygiene (windows-latest)`, `gate repository hygiene (success only)` |
| Backend | `verify backend (matrix and HTTP)` |

Các phần trình duyệt còn lại vẫn bắt buộc qua hai job tổng hợp Frontend. Bỏ qua cả workflow hoặc đổi tên check có thể khiến PR thiếu kết quả bắt buộc. Trước khi đổi tên, kiểm tra cấu hình trên GitHub và giữ đủ phạm vi bảo vệ.

## Kiểm chứng và giới hạn

- Regression local/Ubuntu/Windows: `node --test .github/scripts/check-repository-hygiene.test.mjs .github/scripts/require-success.test.mjs`.
- Kiểm bộ chọn trước push, Git hook và trình theo dõi CI trên cả hai hệ điều hành bằng `node --test .github/scripts/pre-push-check.test.mjs .github/scripts/git-hooks.test.mjs .github/scripts/watch-ci.test.mjs`.
- Trên Ubuntu và Windows, `repository-hygiene` kiểm thêm API, bản phân phối token, quy tắc Universal và các trường hợp sai lệch biên nhận bằng `node --test .github/scripts/document-sources.test.mjs .github/scripts/check-document-links.test.mjs .github/scripts/pre-push-evidence.test.mjs`. Kiểm cấu trúc FE bằng `node botsales-kit/scripts/progress.mjs validate`.
- Từ gốc repo, `node .github/scripts/check-document-links.mjs` kiểm đường dẫn nội bộ trong Markdown một dòng theo danh sách tệp trong Git index. Khi chạy local, đích mới cần có trong index. Bỏ qua nguồn trong kho bằng chứng và thư mục reference, URL ngoài repo và tên mục sau dấu `#`.
- Kiểm Kit bằng `python -B botsales-kit/scripts/test_release_sync.py` và chạy `generate-theme.py`, `prototype/build.py`, `sync-release.py` của Kit với `--check`. Kiểm phát hành đầy đủ dùng chín hợp đồng lịch sử theo [UPGRADE](../botsales-kit/UPGRADE.md) khi có bản gốc cục bộ. CI không tự tải bản lưu này.
- Regression kiểm `skipped/neutral` tại từng producer, kể cả trường hợp `needs` gộp báo success; kiểm inventory và lỗi API; kiểm hai workflow giữ `always()` và quyền đọc.
- S17 theo dõi workflow frontend. Cập nhật evidence bằng owning refresh với log, exit code và source hash thực; không sửa hash bằng tay để né validator.
- Hosted CI phải được kiểm theo SHA/run/event/attempt, gồm kết luận hai gate và bằng chứng browser. CI hoặc kiểm chứng âm cố ý thất bại phải được ghi riêng, không gộp thành kết quả CI sản phẩm.
- Gate và regression giả định mã workflow và công cụ kiểm tra đáng tin cậy. Người có quyền quản trị có thể đổi chính sách. Review độc lập khi làm việc với Codex tuân theo [quy trình của dự án](../docs/QUY_TRINH_CODEX.md).

Nguồn GitHub: [required status checks](https://docs.github.com/en/pull-requests/how-tos/merge-and-close-pull-requests/troubleshooting-required-status-checks), [job dependencies và always()](https://docs.github.com/en/actions/reference/workflows-and-actions/workflow-syntax#jobsjob_idneeds), [jobs của một workflow attempt](https://docs.github.com/en/rest/actions/workflow-jobs#list-jobs-for-a-workflow-run-attempt).

## Lịch sử cấu hình và bằng chứng

Các ghi chép dưới đây giữ nguyên bối cảnh từng đợt đo và sửa lỗi. Các con số 25 hoặc 26 job, hai worker E2E, hai nhóm verify, cách dự trù built demo và tên check cũ chỉ áp dụng tại những mốc đó. Xem [cấu hình hiện hành](#cấu-hình-hiện-hành) khi vận hành.

### Kích hoạt bảo vệ nhánh

Quy trình kích hoạt yêu cầu giữ bảy check cũ và chỉ thêm hai check tổng hợp sau khi chạy thành công. Khi chuyển từ 8 lên 9 phần, ba tên Firefox `1/2/3-of-8` chuyển thành `1/2/3-of-9`. Bản ghi lúc kích hoạt nêu yêu cầu PR, cập nhật với main, áp dụng cho quản trị viên, 0 ngoại lệ, chặn force-push và xóa nhánh, giải quyết mọi thảo luận và 0 phê duyệt bắt buộc.

Ngày 26/12/2026, API nhánh tại `c1f1e50e` ghi nhận 9 check bắt buộc. Lần đọc cấu hình bảo vệ chi tiết khi đó trả về HTTP 403.

Ngày 27/12/2026, job `verify backend (matrix and HTTP)` thành công trên PR #72 tại `76c333d2` ([lượt chạy 52128832711](https://github.com/LonelyTraderBay/Bot-AI-Ban-hang-FB/actions/runs/52128832711/attempts/1), lần thử 1). Sau khi đối chiếu tên job với [workflow Backend](workflows/backend.yml), quy tắc bảo vệ `main` được bổ sung check này và giữ nguyên 9 check cũ.

### Các lần đo và sửa lỗi trước đây

Mốc `5f280e4f`, run `40184460484` dùng 8 phần mỗi trình duyệt, 2 worker và dự trù 109 giây Chromium, 142 giây Firefox cho built demo ở phần đầu. Thử nghiệm 4 worker ở PR #15 bị loại vì 5 trong 16 job kiểm tra thất bại. Phép thử bỏ ảnh chụp timeline không cho thấy lợi ích nên vẫn giữ trace đầy đủ khi lỗi. Bộ test tại mốc 561 ca mỗi trình duyệt và 6 ca built demo có 1.128 lượt thực thi.

Ma trận loading tạo page/document mới cho mỗi route và đóng page trong `finally`, giữ đủ role/route/assertion theo contract. Cách này cô lập lifecycle của tab thay vì reload liên tiếp một tab Firefox; mọi pageerror vẫn được thu thập và phải rỗng. Client-fetch barrier đợi Shell/bootstrap sẵn sàng, giữ GET của operation khai báo trong contract, xác nhận query thực sự được gọi và UI loading hiển thị, rồi thả ngay để kiểm nội dung/404. `finally` luôn thả barrier; request ngoài phạm vi vẫn chạy. R33 tiếp tục không có trạng thái loading chặn nội dung: giữ snapshot của Shell hiển thị trong lúc refresh nền được giữ, rồi xác nhận refresh trả 200. Kiểm thêm title chuẩn để không nhận nhầm nội dung của route bootstrap. Không thêm API kiểm thử vào ứng dụng, không tăng timeout hoặc retry.

CI v6: bốn suite bổ sung có case độc lập được chia nhỏ để tránh một worker rảnh khi worker kia còn chạy cả file. Route-error chờ GET khởi tạo chuẩn của route bootstrap trả200/finished trước khi mở demo controls; giữ nguyên deadline DOM và mọi assertion lỗi/rỗng. Toolbar trên CI preview dùng built demo cho sáu ca render/interaction; hai ca /@fs vẫn dùng dev riêng. Local mặc định dev giữ nguyên. Server handles/cache là worker-local; cache dev có UUID riêng. Không tăng runner/worker, đổi context bảo vệ hoặc giảm coverage. Native timing chỉ là gợi ý phân tải, không phải cam kết elapsed.

Fixture error/role-state/role-ready chờ surface của listbox MUI đạt opacity1/transform none trước cú click option gốc. Trace lỗi main cho thấy pointer click trong Grow transition có thể không chọn role dù actionability tạm báo stable. Chỉ đồng bộ trạng thái menu; không sửa app, tắt animation, bỏ assertion, thêm sleep/retry hoặc tăng deadline. Main lỗi được lưu riêng và phải được thay bằng closing CI thành công của bản sửa.

Bootstrap gắn listener trước navigation để không bỏ lỡ response nhanh, nhưng chỉ bắt đầu budget15s cho điều kiện API sau khi navigation hoàn tất theo chế độ gốc. Navigation giữ timeout riêng;200/finished và deadline DOM gốc vẫn bắt buộc. Listener được tháo trong finally. Cách này không tính thời gian tải HTML/script vào đồng hồ chờ API và không tăng giá trị timeout.

Planner mô phỏng hàng đợi hiện hành để tránh cân tổng duration nhưng còn đuôi tuần tự: file thường là một nhóm; sáu suite parallel có all-hooks chia case theo số lượng worker và thứ tự discovery; các nhóm vào worker theo thứ tự file. Mỗi lựa chọn longest-first thử ước lượng thời điểm kết thúc trên từng partition, chỉ cộng built-demo tuần tự ở lane1 khi caller giữ ownership kết hợp. CI v9 gọi reserveBuiltDemo=false vì job riêng sở hữu demo; timing lịch sử vẫn giữ111/138s và plan ghi builtDemoReserved:false. `historicalSeconds` vẫn là tổng trọng số, `estimatedWallSeconds` là dự báo riêng; cả hai không thay số đo CI hay quyết định coverage. Không import API nội bộ Playwright. Regression bảo vệ giả định grouping và native CLI kiểm đúng mọi ID hiện hành, kể cả case mới chưa có timing.

Build/E2E checkout chọn toàn repo rồi loại riêng `BotSalesAI_Frontend/evidence/**/*.png`, `**/*.jpeg`, `**/*.zip` và `botsales-kit/execution/frontend-evidence/`. Source, contracts, design, configs, test/fixture và mọi file ngoài danh sách này vẫn hiện diện; các thư mục output còn đủ. Source verify/hygiene dùng checkout đầy đủ và tiếp tục kiểm archive/S17. Probe Git thực, npm ci/setup/live+demo build và native discovery đã xác nhận561 ID gốc mỗi engine với payload này; CI đầy đủ vẫn phải chứng minh mọi test chạy thành công. Action checkout đã ghim tự dùng blob:none cho sparse checkout ([source chính thức](https://github.com/actions/checkout/blob/3d3c42e5aac5ba805825da76410c181273ba90b1/src/git-source-provider.ts)); không đặt filter riêng ghi đè patterns. Dữ liệu lịch sử trong Git được giữ nguyên.

Checkpoint CI v8 dùng9 partition mỗi engine/2 worker:18 browser producers,25 jobs gồm hygiene,19 native/build ZIPs. Hai aggregate yêu cầu đủ18 producers trong đúng run/attempt. Sau PR đủ25/25 SUCCESS chỉ đổi ba required Firefox contexts1/2/3-of-8 thành1/2/3-of-9, giữ nguyên9 checks/App15368/strict/admin/0approval và mọi field protection khác. Tần suất full PR/main giữ nguyên. Timing hiện hiệu chỉnh từ run40184460484/main5f280e4f có8 partition/2 worker; metadata nguồn8 không được sửa thành9. Ngưỡng song song matrix18 tránh đẩy20 browser jobs vào account có giới hạn standard20 trong lúc source còn chạy; queue thực vẫn phải đo. Pilot4 worker PR15 đã bị loại vì5/16 producers FAIL, không dùng529s lỗi làm timing thành công.


CI v9 giữ9 partition/engine,18 native producers và một built-demo producer riêng;2 worker mỗi native runner và1 worker tuần tự cho built-demo. Cần đủ26 job/full1128 executions và20 archive/protection proof trước khi chấp nhận;9 required contexts giữ nguyên. Full PR và exact-main vẫn bắt buộc theo lựa chọn trực tiếp của người dùng; không chuyển sang nightly. Native preparation chồng với build nhưng download chỉ sau same-attempt build SUCCESS. Full trace/deadline/assertions/frequency không đổi. Timing hiện từ complete same-graph PR head6f290f81/run40209480990 SUCCESS26/26; tested-merge4aac trùng source tree,20 ZIP đã SHA/CRC/ID/role/PNG/build fingerprint verify. Đủ18 native reports, actual2 workers/9 partitions. Built native walls101.908/123.165s chỉ là metadata và không dự trù lane1. Run519s này không đạt tiêu chí speed nên chưa merge; timing chỉ phân tải, full PR/main mới quyết định. Source two-lane speed phải đo trên hosted runner; followup dfa7c973 PASS25/25 nhưng566s/127.45 job-minutes bị loại vì chậm hơn baseline537s/118.8333.

Lệnh npm run verify gọi scripts/run-verify.mjs: generate:check hoàn tất trước hai lane độc lập; source/boundaries/lint/typecheck/domain/unit/build giữ thứ tự riêng, layout/visual-token/composition giữ thứ tự riêng. Mỗi command chạy một lần; output được flush trọn command để không trộn JSON. Lane lỗi dừng các bước sau trong lane đó, lane kia hoàn tất chẩn đoán; mọi lỗi trả nonzero và không chạy evidence gate. test:evidence chỉ chạy khi cả hai lane thành công. Sáu regression mới bảo vệ concurrency, barriers, failure từng lane và final evidence; nằm trong test:source. Các thay đổi lịch CI không đổi checker behavior và dependency/lockfile. Sửa ứng dụng nhỏ được nêu riêng dưới đây khi full gate tìm thấy race.

V9 followup: keep2 workers after rejected3 focus failure. A distinct network outlier in failed run40203495805 Firefox4 spent447s in browser installation, including51.6MB APT packages fetched in430s from azure.archive.ubuntu.com; native tests in that partition passed in312.1s. Before browser dependency installation, source and E2E jobs rewrite only that Ubuntu mirror URL to https://archive.ubuntu.com/ubuntu in the hosted runner mirrorlist, print and require the target endpoint. Keep install --with-deps, package signatures, suites and all browser/assertion gates. Ubuntu documents archive.ubuntu.com as its primary archive: https://ubuntu.com/project/docs/how-ubuntu-is-made/concepts/package-archive/. No local machine configuration change; hosted success and phase timing still required.


CI v9 focus correction: full run40211006478 rejected the original Firefox skip-link assertion at2 workers. Trace and two deterministic component regressions show async default dates using search-only navigation cleared a newly activated #main-content. Only ReportsPage/MarketingPage automatic canonicalization now navigates the same query with the current live browser hash, preserving replace/flushSync options. Manual filter behavior, layout, native assertions/timeouts and original561 IDs/engine remain. Component regressions add2 to Vitest (258 total); original browser accessibility/contrast file4/4 passes on both engines. Source/CI PASS is not backend/UAT acceptance; final full26-job exact-main/archive/protection proof remains required.


Post-focus bounded concurrency pilot: native3 workers on actual4-CPU runners is re-evaluated only after the deterministic application race and full26-job hosted correction. The initial failed3 run remains excluded from performance; timing provenance stays actual2. Source now has three bounded independent lanes (source chain, layout, visual-token/composition), generation first and evidence last; all12 commands once and any lane failure closes. CLI checkers are read-only and test fixtures are unique mkdtemp roots. Built-demo uses two configured workers across two projects in one CLI/server, each engine retains one serial file/worker with exact6 IDs, zero skips/retries and local default1. No deadline/assertion/retry/producer/protection change. Current source regression count42 includes eight runner barriers and strict multi-project discovery; root138 and UI14 remain. Full26-job PR/actual-main and all20 native/build archives, original1128 executions, role/PNG proof and unchanged9-context protection remain acceptance requirements.


Timing followup: complete3-worker run40217030508/head2b23ec2d/tested-mergef8be passed26/26 and all20 ZIP/native/role/PNG/build checks, but503s fails the speed threshold. Use all18 reports with actual3 workers/9 partitions; built metadata121.852/148.555s is each engine result window in the shared CLI, independent producer/reserve false. Create nine Firefox matrix entries before Chromium to reduce late Firefox exposure; creation order does not guarantee runner allocation. Preserve all18 entries,26 jobs, full1128 executions,9 required contexts and exact-main/archive/protection acceptance. Full native assertions and strict aggregate implementation unchanged.

F06 setup correction:301e attempt2 failed after a lookup-driven68px button movement lost the mouse click; the unchanged dirty guard correctly saw one clean row. A deterministic pending-fetch probe reproduces lost click versus ready-data success on the same button/form identity. F06 now waits for all three exact successful lookup responses and their rendered counts, then requires the second row and dirty marker before all original guard/logout/reload/save assertions. Only readiness/assertions are added: original test statements, IDs, deadlines, retries, all1128 executions and full26-job/protection requirements remain. No extra app/guard/layout change. Cancelled contention trial and failed attempt remain excluded from timing.

UI006 readiness correction:11205d54 exposed count1 followed by isEnabled waiting on a button removed by the last cursor page. Read optional presence/enabled state in one DOM snapshot, reject duplicate buttons, preserve the same30000ms poll deadline and every original pagination/150-record/target/POST assertion. Controlled Firefox detach probe and full original six local UI006 executions verify separately from full hosted1128/26-job/main/archive/protection closure. No application, query hook, dependency or worker/config change; failed458s is not a performance result.

UX05 collection readiness: generic main-table first matched a product preview while the knowledge collection was pending. Bind the same original context-return cases to verified named collection tables; assert detail collection href/URL and backlink collection before the unchanged final filter URL. Controlled held-knowledge GET probe demonstrates wrong generic product href versus correct named-source return. All original IDs/business assertions/deadlines/retries and full1128/26-job/protection gates remain; no app/navigation/layout change for this setup fix.
