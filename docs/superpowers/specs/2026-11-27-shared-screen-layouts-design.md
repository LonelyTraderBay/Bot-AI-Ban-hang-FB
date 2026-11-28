# Thiết kế bộ mẫu bố cục 63 màn hình BotSales AI

> Bản thiết kế ngày 27/11/2026 được lưu để truy lại các quyết định ban đầu. Quy định đã chốt ngày 28/11 cho toàn bộ 67 tuyến, gồm lề 8 px và tám màn thí điểm, được duy trì trong [Chuẩn bố cục Frontend](../../../BotSalesAI_Frontend/docs/FRONTEND_SPACING_STANDARD.md). Kết quả kiểm thử từng đợt nằm trong [báo cáo Frontend](../../../BotSalesAI_Frontend/evidence/REPORT.md).

Ngày 27/11/2026. Hướng thiết kế và quy tắc nhận hội thoại trong một lần bấm đã được chọn. Bản này cập nhật mật độ, cỡ chữ và tỷ lệ nút Tạo đơn theo phản hồi. Tài liệu để chủ dự án duyệt.

## Mục tiêu và phạm vi

Giữ nhận diện tối và vàng Graphite Gold. Chuẩn hóa cách sắp xếp nội dung, kích thước ô, khoảng cách và thao tác cho 63 tuyến trong cửa hàng. Bố cục chính phục vụ máy tính. Điện thoại có cách trình bày phù hợp với màn hình hẹp và thao tác một chạm ở luồng cần dùng thường xuyên. Dùng Hộp thư → Tạo đơn, Sổ cái và Tồn kho làm thí điểm.

Danh mục hiện có 67 tuyến trong 16 module. Thiết kế này áp dụng cho 63 tuyến có `/s/:shopId/`. Bốn tuyến Đăng nhập R01, Chọn cửa hàng R02, Thiết lập cửa hàng R03 và Xác nhận quyền marketing R61 nằm ngoài phạm vi chuyển đổi. Chúng tiếp tục dùng nguồn token hiện hành. Tuyến con, tab và hộp thoại có thể dùng một cấu trúc phụ bên trong mẫu chính.

Giữ một nguồn token, một theme MUI và các ranh giới module hiện có. Chức năng, quyền, quy tắc số liệu và hợp đồng nghiệp vụ vẫn do module sở hữu. Cơ chế bản nháp hội thoại liên thiết bị và chuyển quyền sửa là phần chức năng mới cần kiểm chứng ở cả Frontend và Backend. [Danh mục tuyến](../../../botsales-kit/contracts/route-manifest.json) · [Chuẩn bố cục](../../../BotSalesAI_Frontend/docs/FRONTEND_SPACING_STANDARD.md) · [Danh mục Shared UI](../../../BotSalesAI_Frontend/apps/web/src/shared/ui/README.md)

## Phương án đã xem xét

- **Khung chung trước, thí điểm sau.** Chốt cấu trúc từng họ màn hình và bản đồ đủ 63 tuyến. Thí điểm các trường hợp khó để kiểm tra chuyển đổi giữa hội thoại và đơn, quy tắc giữ dữ liệu và cách đọc bảng hẹp. Chủ dự án đã chọn hướng này.
- **Theo luồng trước, rút mẫu sau.** Thiết kế hoàn chỉnh từng luồng riêng sớm hơn. Việc hợp nhất sau đó có thể kéo theo lần chỉnh thứ hai cho các quy tắc đã được áp dụng khác nhau.

## Các lớp dùng chung

1. **Nền thị giác.** Dùng token Graphite Gold cho nền, màu chữ, điểm nhấn, viền và trạng thái. Dùng vai trò chữ và khoảng cách đã có trong chuẩn dự án. Các thao tác chính và mở giá trị phải có vùng bấm đủ lớn, tên truy cập và dấu hiệu focus.
2. **Khung ứng dụng.** Một `Shell` sở hữu thanh trái, đầu trang, mép nội dung và trạng thái điều hướng. Trên máy tính, mẫu nhiều vùng có thể mặc định thu menu còn biểu tượng để dành chỗ. Người dùng mở rộng thủ công và giữ lựa chọn trong phiên làm việc. Mỗi mục khi thu gọn vẫn có tên truy cập và nhãn khi dùng chuột hoặc bàn phím. Trên điện thoại, menu mở theo yêu cầu.
3. **Mẫu màn hình.** Mỗi họ quyết định thứ tự tiêu đề, hành động chính, vùng lọc, nội dung, cảnh báo và vùng cuộn. Thành phần dùng chung như `PageHeader`, `Toolbar`, `DataTable`, `Stats`, `FormFields` và `Panel` giữ đúng phần việc của mình. Các module đặt nội dung, điều kiện lọc, cột, quyền và thao tác của nghiệp vụ vào mẫu phù hợp. Mỗi biến thể mới cần có màn sử dụng thực tế và lý do xuất phát từ nghiệp vụ.

| Họ bố cục | Cấu trúc và hành vi chính | Tuyến|
|---|---|---|
| Danh sách | Hàng tiêu đề và thao tác chính. Tìm kiếm, bộ lọc chính và các hàng đầu nằm trong phần nhìn thấy trước khi cuộn. Bộ lọc phụ mở qua một nút có số điều kiện. Phân trang gần kết quả và giữ trạng thái khi quay lại. | R07, R09, R12, R16, R17, R21, R23, R28, R32, R34, R39, R42, R44, R48, R54, R55, R56, R64, R66, R67 |
| Bảng đối chiếu | Cột ưu tiên đứng đầu. Cuộn ngang trong vùng bảng để xem cột phụ. Giữ nhãn, đơn vị và điều hướng bàn phím. Có thao tác một chạm xem đầy đủ các ô dài. | R15, R58, R59, R60 |
| Chi tiết | Định danh, trạng thái và thao tác chính ở đầu. Thông tin, lịch sử và mục liên quan có thứ tự rõ. Phân biệt thông tin chưa tải, chưa có và người dùng thiếu quyền. | R08, R11, R14, R19, R24, R36 |
| Biểu mẫu và thiết lập | Chia thành nhóm có tiêu đề. Form dài có lối nhảy theo nhóm trên máy tính, một cột trên điện thoại. Khi lưu lỗi, hiển thị lỗi tại trường và đưa focus đến vùng cần sửa. Giữ thao tác lưu và trạng thái lưu trong vùng dễ tìm. | R10, R18, R26, R29, R30, R33, R40, R51, R57, R62 |
| Tổng quan và báo cáo | Kỳ dữ liệu hoặc thời điểm cập nhật ở đầu, sau đó đến KPI và các nhóm biểu đồ hoặc bảng. Dùng dải KPI chung khi các chỉ số cùng cấp. Nhóm độc lập cao theo nội dung. | R04, R20, R22, R31, R52, R53 |
| Không gian xử lý | Một đối tượng hoặc hàng đợi đang xử lý, cùng vùng nội dung và ngữ cảnh. Trên màn rộng có thể mở hai vùng tác nghiệp cạnh nhau. Trên màn hẹp, chuyển vùng theo tác vụ và giữ vị trí, dữ liệu, focus. | R05, R06, R13, R25, R27, R35, R37, R38, R41, R43, R45, R46, R47, R49, R50, R63, R65 |

Bản đồ chỉ định một họ chính cho mỗi tuyến. Ví dụ R49 có bảng trong luồng đối soát, R57 có danh sách hồ sơ bên cạnh biểu mẫu và R63 có ba tab của cùng một hàng đợi. Hộp thoại, ngăn thông tin, thông báo lỗi và xem đầy đủ giá trị dùng cùng chuẩn thành phần ở mọi họ. Bản đồ được kiểm bằng nguồn manifest và cần đối chiếu lại render từng tuyến khi chuyển đổi.

### Bộ bản phác để duyệt

| Họ bố cục | Màn hình mẫu | Thao tác thử |
|---|---|---|
| Danh sách | R17 Đơn hàng | Tìm mã đơn hoặc khách, mở bộ lọc, xem chi tiết rồi quay lại đúng bộ lọc. |
| Bảng đối chiếu | R58 Sổ cái và R15 Tồn kho | Đổi bảng, xem và sao chép số nguyên gốc, tìm SKU, cuộn ngang trong bảng trên màn hình hẹp. |
| Chi tiết | R19 Chi tiết đơn hàng | Phân biệt trạng thái đơn, giao hàng và thanh toán. Mở hội thoại của khách. |
| Biểu mẫu và thiết lập | R18 Tạo đơn nháp | Nhập theo nhóm, đưa focus vào trường thiếu, xem tạm tính và lưu nháp trong bản phác. |
| Tổng quan và báo cáo | R04 Tổng quan | Đổi kỳ số liệu, xem hai chỉ số doanh thu và tiền đã thu, mở hàng đợi đơn chờ. |
| Không gian xử lý | R06 Hộp thư và Tạo đơn | Đọc, trả lời và nhập đơn cạnh nhau trên máy tính, chuyển vùng và nhận quyền sửa mô phỏng trên điện thoại. |

Bộ xem trước minh họa bảy màn đại diện của sáu họ. Có thể đổi giữa bố cục máy tính và điện thoại trong cùng bản phác. Dữ liệu, lưu nháp và chuyển quyền sửa đều mô phỏng. Các màn còn lại có bản đồ bố cục ở bảng trên và sẽ được kiểm riêng khi chuyển sang mã ứng dụng.

## Mật độ và phân cấp chữ

Giữ họ chữ và bảng màu hiện tại. Mỗi loại chữ có một vai trò dùng chung. Biến thể gọn áp dụng cho bố cục tác nghiệp. Nội dung hướng dẫn dài, cảnh báo và các trạng thái nhiều dòng được tăng chiều cao theo nội dung.

| Vai trò | Giá trị thiết kế | Nơi áp dụng |
|---|---|---|
| Tiêu đề màn tác nghiệp | 22 px máy tính, 20 px điện thoại. | Danh sách, chi tiết, bảng, thiết lập và hàng đợi. |
| Tiêu đề Tổng quan | Tối đa 28 px máy tính, 24 px điện thoại. | Màn tổng quan chính. Tiêu đề báo cáo nghiệp vụ dùng cỡ tác nghiệp. |
| Tiêu đề khối và nhóm biểu mẫu | 16 px, nét vừa đậm. | Panel, vùng hội thoại và nhóm nhập liệu. |
| Chữ nội dung, nhãn và nút | Nội dung 14 px, nút gọn 13 px, nhãn phụ 12 px. Bo và nét chữ theo theme. | Bảng, biểu mẫu, mô tả và thanh thao tác. |
| Khoảng cách | 4 px giữa nhãn và giá trị. 8 px giữa điều khiển hoặc nhóm liên quan. 12 px cho đệm khối gọn. 16 px giữa hai khối độc lập. | Đặt một chủ sở hữu cho mỗi khoảng. Giữ mép nội dung của Shell 16 px máy tính và 12 px điện thoại trong biến thể tác nghiệp. |
| Ô tương tác và bảng | Vùng chạm tối thiểu 44 × 44 px. Hàng có nút xem giá trị tận dụng chiều cao đó bằng cách giảm đệm dọc của ô. | Thanh công cụ, hàng dữ liệu, nút sao chép, nút lọc, nút chuyển vùng và thao tác chính. |

- **Danh sách và bảng.** Thao tác chính cùng hàng với tiêu đề khi đủ chỗ. Tìm kiếm và điều kiện chính đứng sát hàng dữ liệu đầu. Một hàng lọc phụ chỉ xuất hiện khi người dùng mở nó. Cỡ chữ nhãn bảng ổn định, dữ liệu dài tăng chiều cao hoặc mở chi tiết theo quy tắc cột.
- **Chi tiết và biểu mẫu.** Một tiêu đề chính ở đầu. Bỏ tiêu đề lặp lại trong vùng đã được đặt tên. Lỗi và hướng dẫn ngắn nằm sát trường liên quan. Nút lưu bám theo vùng tác nghiệp khi cần và chừa điểm cuối cuộn để không che trường, lỗi hoặc nút khác.
- **Tổng quan và báo cáo.** Giới hạn chữ hiển thị lớn ở tiêu đề chính và số trọng tâm. Tránh lồng nhiều thẻ chỉ để ngăn cách. Bảng, biểu đồ và thẻ cạnh nhau cao theo nội dung của mỗi nhóm, trừ các vùng cuộn có yêu cầu công việc riêng. Bản phác R04 dùng lưới KPI 2 × 2 với vùng bấm cao tối thiểu 44 px. Máy tính đặt danh sách đơn chờ cạnh KPI và dùng một dải dòng tiền chạy ngang bên dưới cả hai khung, cách 12 px. Điện thoại xếp KPI, đơn chờ, rồi dòng tiền. Mỗi dòng đơn có khách, trạng thái giao và tổng tiền để đối chiếu ngay trước khi mở chi tiết. Tên truy cập của dòng ghi rõ trạng thái giao hàng và tổng tiền.
- **Phần dưới dòng tiền trong bản phác R04.** Thử hai danh sách ngắn dùng dữ liệu mẫu hiện có. **Đơn đã hoàn tất** hiển thị tối đa ba đơn trong kỳ và mở được chi tiết hoặc danh sách đã lọc. **Tồn kho khả dụng** hiển thị ba SKU theo mức khả dụng tăng dần, đặt SKU có số khả dụng bằng 0 lên đầu và mở Tồn kho theo đúng SKU. Hai khung đặt cạnh nhau trên máy tính và xếp dọc sau dòng tiền trên điện thoại. Khi kỳ chưa có đơn hoàn tất, dùng một dòng trạng thái rỗng có chiều cao theo nội dung.
- **Không gian xử lý.** Menu thu gọn thử ở 64 px, giữ vùng bấm biểu tượng. Trên máy tính, ô trả lời nằm ở chân khung chat. Lịch sử dùng chiều cao còn lại và cuộn riêng khi dài. Tin mới nhất nằm sát ô trả lời cả khi hội thoại ngắn. Trên điện thoại, tên khách hiện một lần và nhãn tab xác định vùng đang mở.

Các giá trị này là đề xuất cho lần chuẩn hóa. Khi triển khai, đưa các vai trò mới vào nguồn token và chủ sở hữu phù hợp, rồi kiểm ảnh và kích thước tính toán ở màn đại diện. Giữ chuẩn hiện hành làm mốc so sánh. Chỉ dùng một nguồn số đo sau khi chuẩn mới được duyệt và cập nhật đồng bộ.

### Nút gọn và thứ tự ưu tiên

- Thanh thao tác gọn dùng cỡ chữ 13 px. Thử mặt nút cao tối thiểu 32 px trên máy tính và 36 px trên điện thoại, với phần điều khiển thật tối thiểu 44 × 44 px. Mặt nút tăng theo chữ và nội dung. Đo riêng kích thước nhìn thấy, vùng nhận bấm và focus, kể cả phần đệm bên ngoài mặt nút.
- Trong phần Tạo đơn, dùng nền vàng cho thao tác gửi biểu mẫu hoàn tất. Nút **Tạo đơn** ở trạng thái chưa nhận hội thoại có viền để thể hiện đây là bước mở bản đang nhập. Khi ô nhập đơn và ô gửi tin nằm cạnh nhau trên máy tính, **Gửi** dùng viền trung tính. Khi màn chỉ hiển thị tin nhắn, **Gửi** là thao tác chính của màn đó. Giữ tên nút rõ, dấu focus và các trạng thái đang xử lý, lỗi hoặc chỉ xem.
- Cách phân cấp và áp dụng nút gọn tham khảo hướng dẫn của các hệ thiết kế. Các kích thước trên do BotSales AI chọn cho bố cục này. Vùng bấm 44 × 44 px theo chuẩn nội bộ và phù hợp với tham chiếu mục tiêu nâng cao của W3C. [Atlassian Button](https://atlassian.design/components/button/usage) · [Shopify Polaris Button](https://shopify.dev/docs/api/app-home/latest/web-components/actions/button) · [IBM Carbon Button](https://www.carbondesignsystem.com/building-blocks/core/components/button/guidelines) · [W3C Target Size Enhanced](https://www.w3.org/WAI/WCAG22/Understanding/target-size-enhanced)

## Thí điểm Hộp thư → Tạo đơn

### Bố cục bản phác

- **Máy tính.** Thanh biểu tượng 64 px, danh sách hội thoại 208 px và khung đơn co giãn từ 350 đến 424 px trong bản phác. Khung chat chiếm phần rộng và chiều cao còn lại. Khung đơn có viền riêng, căn mép trên với khung chat và cách 12 px. Ô tìm và bộ lọc chính đứng ngay trên danh sách. Tiêu đề hội thoại hiển thị khách, kênh và người phụ trách. Hồ sơ khách mở theo yêu cầu. Ô trả lời bám chân khung chat và lịch sử phía trên nhận cuộn bằng chuột hoặc bàn phím. Khi nội dung đơn cao hơn vùng làm việc, các trường cuộn riêng, còn tạm tính và nút **Tạo đơn** vẫn hiện ở chân khung.
- **Khung đơn.** Thứ tự nhập là sản phẩm và số lượng, rồi đến người nhận, giao hàng và thanh toán. Trên máy tính, khi có bản đang nhập, hàng **Tạo đơn** căn mép dưới cùng ô trả lời. Ô tìm theo tên hoặc SKU nằm trong nhóm sản phẩm. Khung kết quả cao theo số hàng và chỉ cuộn khi danh sách vượt chiều cao khả dụng. Khi không có kết quả, hiện một dòng thông báo sát ô tìm. Lọc danh sách giữ nguyên vị trí ghi chú, tạm tính và hàng thao tác. Trên màn hình thấp, mở bộ chọn qua **Thêm sản phẩm**. Ghi chú giữ chiều cao mặc định và nằm ngay trước phần tạm tính, cách 8 px trên máy tính khi các trường vừa trong khung hoặc khi cuộn xuống cuối. Phần tạm tính hiển thị tiền hàng, phí giao dự kiến và tổng ngay trên nút **Tạo đơn**. Dùng đường phân cách nhẹ giữa các nhóm, đệm 8–12 px và tiêu đề vùng 16 px. Trạng thái **Chỉ xem** và nút **Tiếp tục chỉnh sửa** nằm trên cùng một hàng ở đầu khung.
- **Điện thoại.** Tên khách và kênh nằm trên dải thông tin chung, cạnh nút mở danh sách **Hội thoại**. Hai tab **Tin nhắn** và **Đơn đang nhập** có vùng chạm tối thiểu 44 px và bám đầu màn khi cuộn. Form dùng cùng nhóm thông tin và tạm tính như máy tính. Bộ chọn sản phẩm mở khi cần. Bản phác mô phỏng chuyển quyền giữa hai cách xem trong cùng phiên trình duyệt.

### Mẫu tham khảo thực tế

- **Gorgias.** Cho phép tạo đơn hoặc đơn nháp từ thanh bên của ticket. BotSales AI dùng cùng nguyên tắc giữ ngữ cảnh hội thoại và để khung nhập cạnh tin nhắn trên máy tính. [Gorgias Shopify Actions](https://docs.gorgias.com/en-US/shopify-actions-461552)
- **Zendesk Agent Workspace.** Đưa ngữ cảnh khách vào vùng cạnh ticket để nhân viên tra cứu trong khi xử lý. BotSales AI giữ thông tin thường dùng ở tiêu đề và mở chi tiết theo yêu cầu. [Zendesk context panel](https://support.zendesk.com/hc/en-us/articles/4408836526362-Using-the-context-panel)
- **Shopify Admin.** Luồng tạo đơn nháp gom sản phẩm, khách hàng, giao hàng và thanh toán theo nhiệm vụ. BotSales AI gộp các mục thành hai nhóm nhập và một vùng tạm tính. [Shopify draft orders](https://help.shopify.com/en/manual/fulfillment/managing-orders/create-orders/create-draft)

### Trải nghiệm

- Anh mở hội thoại, xem thông tin khách, trả lời và mở **Tạo đơn** ngay trong luồng. Máy tính hiển thị tin nhắn và biểu mẫu song song khi đủ chỗ. Danh sách hội thoại và hồ sơ khách mở khi cần. Hàng thao tác và vùng gửi tin tiếp tục dùng quy tắc quyền, tiếp quản và cửa sổ gửi của kênh hiện có.
- Khi hội thoại đang mở và chưa có người phụ trách, một lần bấm **Tạo đơn** nhận hội thoại cho nhân viên đủ quyền và mở bản đang nhập ngay cạnh tin nhắn. Trong lúc xử lý, nút hiển thị đang mở đơn. Nếu nhân viên khác nhận trước, hiển thị người đang phụ trách theo quyền đọc và cập nhật ngữ cảnh ngay trong hội thoại.
- Trên điện thoại có hai lựa chọn rõ ràng **Tin nhắn** và **Đơn đang nhập**. Một chạm chuyển vùng. Cùng hội thoại giữ nội dung, nhóm đang điền và vị trí trong biểu mẫu khi anh quay lại sau khi trả lời. Trên thiết bị khác, khôi phục nhóm hoặc trường gần nhất đã lưu, dựa vào mốc theo trường thay vì số pixel cuộn của thiết bị trước.
- Quyền chỉnh sửa bản nháp đơn tách khỏi quyền trả lời tin nhắn. Việc chuyển thiết bị chỉ chuyển quyền sửa đơn. Mở hội thoại chỉ để xem sẽ giữ quyền sửa ở thiết bị đang làm việc. Khi muốn nhập tiếp ở thiết bị mới, dùng **Tiếp tục chỉnh sửa**. Sau khi máy chủ xác nhận, thiết bị mới tải bản nháp mới nhất và được sửa. Thiết bị cũ chuyển sang chỉ xem.

### Bản nháp, bàn giao và đồng bộ

- Một bản đang nhập của nhân viên cho mỗi cặp cửa hàng và hội thoại. Bản nháp đi theo hội thoại. Bản tự lưu có thể chứa thông tin chưa hoàn chỉnh và tồn tại riêng với đơn nghiệp vụ. Khi bấm **Tạo đơn**, áp dụng luồng kiểm tra và tạo đơn của Orders. Thành công thì đánh dấu bản đang nhập đã được dùng và mở được đơn vừa tạo. Bản nháp tự lưu không xác nhận đơn, giữ tồn hoặc ghi sổ.
- Chỉ người đang có quyền sửa mới được bỏ bản đang nhập sau khi xác nhận. Sau khi tạo đơn thành công hoặc bỏ bản đang nhập, người dùng chọn thao tác tạo một bản mới nếu khách đặt thêm. Đơn đã tạo vẫn có liên kết riêng và giữ quy tắc đọc, sửa của Orders.
- Khi phân công hoặc bàn giao hội thoại, người phụ trách mới đủ quyền xem và sửa được bản nháp đã lưu. Người trước chuyển sang chỉ xem khi họ còn quyền đọc hội thoại và dữ liệu tương ứng. Thao tác bàn giao cập nhật người phụ trách và vô hiệu hóa quyền ghi cũ trong cùng ranh giới giao dịch. Việc nhận quyền trên thiết bị mới chỉ thành công khi phiên và người dùng hiện tại đủ quyền.
- Khi hội thoại đã có người phụ trách, quản lý sử dụng luồng phân công hiện có để đổi người giữ quyền. Xem bản nháp vẫn theo quyền đọc hội thoại và dữ liệu liên quan. Với hội thoại chưa phân công, thao tác một lần bấm dùng quyền nhận hội thoại hiện hành và quyền tạo đơn. Backend kiểm tra membership hoạt động, shop, trạng thái hội thoại và tình trạng chưa có người nhận trong cùng giao dịch với việc chuyển hội thoại sang nhân viên, mở hoặc khởi tạo bản đang nhập và cấp quyền sửa. Giữ hiệu lực việc vô hiệu hóa các tác vụ bot cũ theo quy tắc tiếp quản hiện có.
- Giao dịch hoàn tất toàn bộ việc nhận và mở nháp, hoặc trả lỗi và giữ nguyên dữ liệu. Hai người bấm đồng thời chỉ có một người nhận được hội thoại và quyền sửa. Gửi lại cùng thao tác trả về bản nháp đã có theo quyền hiện tại, với tối đa một bản đang nhập cho hội thoại. Người gửi đến sau được báo xung đột trên chính hội thoại, theo quyền đọc.
- Backend quyết định quyền ghi. Mỗi lượt nhận quyền sửa có một thế hệ riêng và mỗi bản lưu có phiên bản dữ liệu. Lượt ghi đối chiếu cửa hàng, hội thoại, người dùng được phép, thiết bị đang giữ quyền và phiên bản mới nhất trước khi ghi. Yêu cầu từ tab hoặc thiết bị cũ bị từ chối sau khi quyền đã chuyển. Hai thao tác nhận quyền hoặc tạo đơn đồng thời chỉ có một kết quả hợp lệ. UI cập nhật khi nhận sự kiện và đồng bộ lại khi quay về tab hoặc kết nối lại.
- Trong cùng một trình duyệt, tab đang giữ quyền tiếp tục sau khi tải lại nếu phiên và lượt giữ quyền vẫn còn hiệu lực. Tab khác mở ở chế độ chỉ xem và có thể dùng cùng thao tác **Tiếp tục chỉnh sửa** nếu đủ quyền. Phiên đã đóng hoặc không còn hiệu lực không cản người có quyền nhận lại thao tác chỉnh sửa.
- Phân biệt **Đang lưu**, **Đã lưu** và **Chưa lưu**. Chỉ báo đã lưu sau khi máy chủ xác nhận. Khi chuyển hội thoại, gửi ngay thay đổi đang chờ nếu còn quyền và kết nối. Thiết bị hoặc người nhận tiếp tục từ bản đã được máy chủ xác nhận. Nếu quyền đã chuyển trong lúc còn thay đổi chưa lưu, giữ thay đổi trong phiên cũ và báo rõ trạng thái. Trong thí điểm, người đang giữ quyền có thể nhập lại phần cần thiết khi đã đối chiếu. Bản đang nhập tiếp tục dùng bản đã xác nhận và việc tự lưu chỉ chạy nếu người dùng còn quyền tại lúc kết nối trở về.
- Gửi lại cùng thao tác tạo đơn cần trả về kết quả cũ theo cơ chế chống lặp hiện có. Có kiểm tra quyền theo shop và cấp đối tượng, dữ liệu đầu vào và nhật ký thay quyền. Nội dung ghi chú và thông tin cá nhân áp dụng chính sách dữ liệu hiện hành của shop. Nhật ký chuyển quyền ghi định danh thao tác và thời điểm, với nội dung bản nháp nằm ngoài nhật ký này.

### Ranh giới với luồng hiện hành

Nút trong R06 hiện điều hướng đến R18. `DraftForm` nhận dữ liệu ban đầu từ URL và gửi `createOrder` hoặc `updateOrderDraft` khi người dùng lưu. Dùng lại nội dung form và quy tắc tạo đơn qua lớp kết hợp ở cấp ứng dụng. Giữ R18 hoạt động độc lập. Bổ sung khả năng đọc bản đang nhập, nhận quyền sửa, tự lưu theo phiên bản và tạo đơn từ bản đang nhập vào hợp đồng chuẩn. Dùng cùng giao diện trạng thái trong bản thử và bản nối Backend. Luồng báo giá của bot và xác nhận khách hiện tại giữ riêng. [Nút tạo đơn R06](../../../BotSalesAI_Frontend/apps/web/src/modules/inbox/conversation-components.tsx#L451) · [Biểu mẫu hiện tại](../../../BotSalesAI_Frontend/apps/web/src/modules/orders/draft-form.tsx) · [Hợp đồng API](../../../botsales-kit/contracts/openapi.json)

## Thí điểm Sổ cái và Tồn kho

- **Sổ cái R58.** Trên điện thoại, phần đầu bảng ưu tiên ngày, mã chứng từ, Nợ, Có và số dư. Tài khoản, diễn giải và cột phụ xem qua cuộn ngang trong bảng. Xem đầy đủ mã chứng từ vẫn cho phép đi đến chứng từ qua thao tác riêng. Không đổi kỳ, tài khoản lọc hoặc ý nghĩa số dư hiện hành.
- **Tồn kho R15.** Phần đầu bảng ưu tiên mã sản phẩm SKU, tồn thực tế, số đã giữ và số khả dụng. Thông tin kho, thời điểm cập nhật, tình trạng, cột nghiệp vụ phụ và thao tác giữ đúng quyền hiện có. Số hiển thị dùng giá trị API. Không tính lại bằng phép trừ ở giao diện.
- **Giá trị dài.** Mã hoặc số tiền vượt bề ngang có dấu hiệu mở đầy đủ. Một lần chạm hoặc một lần kích hoạt bằng bàn phím mở hộp giá trị đầy đủ và nút **Sao chép**. Nội dung dùng số gốc từ API, giữ dấu, đơn vị và phần thập phân đang có. Bản sao của số là chuỗi số gốc, không làm tròn, đổi độ chính xác hoặc mất chữ số do chuyển sang `Number`. Đóng hộp trả focus về ô đã mở. Trình đọc màn hình đọc được tên cột và giá trị đầy đủ.

R58 đã có bảng cuộn đối chiếu nhưng mã chứng từ đứng cuối danh sách cột. R15 hiện dùng thẻ điện thoại với số đã giữ không nằm trong tóm tắt mặc định. Hai trường hợp này giúp kiểm cùng một mẫu bảng ở tài chính và kho. [Sổ cái hiện tại](../../../BotSalesAI_Frontend/apps/web/src/modules/finance/management.tsx#L47) · [Tồn kho hiện tại](../../../BotSalesAI_Frontend/apps/web/src/modules/inventory/index.tsx#L125)

## Tiêu chí duyệt và nghiệm thu

- **Bộ mẫu chung.** 63 ID có đúng một họ chính. Với mỗi họ có màn đại diện và quy tắc kiểm layout, trạng thái tải/rỗng/lỗi, quyền, bàn phím và nội dung dài. Chỉ thêm thành phần khi cấu trúc lặp lại thực sự. Bốn tuyến ngoài cửa hàng tiếp tục được kiểm hồi quy nếu chạm tới theme hoặc Shell.
- **Desktop và điện thoại.** Dùng mốc so sánh 1.440×900 và 390×844, thử thêm 320 px, 768 px và màn desktop thấp. Với danh sách tiêu biểu, mục tiêu thấy được tối thiểu ba hàng dữ liệu đầu tại 1.440×900 khi có dữ liệu và không có cảnh báo bắt buộc chiếm chỗ. Kiểm điều hướng, focus, zoom trình duyệt và tăng cỡ chữ độc lập. Ảnh đối chiếu dùng cùng bộ dữ liệu và quyền.
- **Hộp thư.** Kiểm một lần bấm để nhận hội thoại và mở nháp, hai nhân viên cùng bấm, gửi lại yêu cầu, thiếu quyền nhận hoặc thiếu quyền tạo đơn, và lỗi giữa hai bước. Đổi giữa hai hội thoại có hai bản đang nhập. Trên máy tính, thử hội thoại ngắn và dài, cuộn riêng lịch sử và giữ ô trả lời cùng nút tạo đơn trong khung nhìn khi nhập. Chuyển một chạm trên điện thoại và quay về đúng chỗ. Chuyển quyền sửa máy tính → điện thoại → máy tính và kiểm ghi từ thiết bị cũ bị từ chối. Bàn giao cho nhân viên đủ quyền, kiểm người cũ chỉ đọc, thay đổi đang chờ, xung đột, phiên hết hạn, ngắt mạng, shop đóng và thao tác tạo đơn gửi lặp. Xác minh trên hai trình duyệt hoặc thiết bị độc lập với cùng Backend thử nghiệm, tách khỏi kết quả mô phỏng.
- **Bảng đối chiếu.** Dùng 320 và 390 px ở cỡ chữ mặc định để kiểm các cột chính xuất hiện ngay trong vùng đầu bảng. Giá trị dài mở đầy đủ theo cơ chế một chạm. Khi phóng lớn làm các cột không còn vừa, giữ thứ tự ưu tiên, chữ đọc được và cho cuộn trong vùng bảng để tới mọi cột. Kiểm mã dài, số âm, chuỗi số lớn, dấu thập phân, sao chép chính xác, bàn phím, trình đọc màn hình, cột phụ và quyền xem giá vốn. Trang ngoài bảng không bị tràn ngang.
- **Trình tự.** Duyệt bộ mẫu rồi thí điểm ba luồng. Sau thí điểm, sửa mẫu theo kết quả kiểm trước khi áp dụng dần theo họ màn hình. Nghiệm thu Frontend dựa trên gate hiện có và bằng chứng trình duyệt. Nghiệm thu tự lưu liên thiết bị và quyền bàn giao dựa trên hợp đồng và kiểm thử Backend. Mục tiêu chất lượng là Enterprise-Grade, xác nhận theo các gate của dự án.

## Các quyết định đưa vào để duyệt

- **Tiếp tục chỉnh sửa** là thao tác chủ động nhận quyền trên thiết bị mới. Chỉ mở bản nháp để đọc sẽ không tự chuyển quyền.
- Điểm nối tiếp là nhóm hoặc trường cuối đã ghi nhận. Bản nháp chưa đồng bộ ở thiết bị cũ vẫn hiển thị trạng thái để nhân viên biết thay đổi nào chưa lên máy chủ.
- Mốc ba hàng danh sách là mức đo cho dữ liệu đại diện trên desktop. Mẫu ưu tiên khả năng đọc và thao tác khi cần mở rộng phần xác thực, cảnh báo hoặc chữ lớn.
- Chi tiết tên API, cấu trúc dữ liệu lưu trữ và cách kết hợp với các hook hiện tại được làm rõ ở bước lập kế hoạch sau khi thiết kế được duyệt.
