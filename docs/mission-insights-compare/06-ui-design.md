# Thiết kế UX/UI cho Compare

R4 · [File chính](../mission-insights-compare-plan.md) · [Component và API](07-ui-components.md) · [Bằng chứng và review](08-ui-review.md)

Đây là quyết định thiết kế cho lần triển khai, suy ra từ code Studio và workflow Desktop. Chưa có xác nhận bằng trình duyệt. Worker dùng trực tiếp các vùng V01–V09. Khi ràng buộc thực tế làm thiết kế không khả thi, trả đúng mã vùng và bằng chứng cho Coordinator trước khi đổi bố cục.

## 1. Mục tiêu và trật tự đọc

Người kiểm tra sau chuyến bay cần biết đang so lần nào với lần nào, đâu là điểm khác biệt và có đủ bằng chứng để kết luận không. Chiều đọc cố định từ trái sang phải, trên xuống dưới. Đặt lần gốc trước, đối tác sau. Khi so tài sản, giữ danh sách ngoại lệ cạnh ảnh để người dùng kiểm tra nhiều hàng liên tiếp. Khi so drone, đặt các giá trị cùng đơn vị trên một hàng để đọc chênh lệch mà không cần nhớ số.

| Nguồn Studio dưới src/features | Giữ lại cho Compare |
|---|---|
| studio/report-table.tsx | PageHeader, action ở góc phải, khoảng đệm bảng, tìm kiếm và phân trang |
| mission-insights/mission-insights-page.tsx và mission-insights-page-toolbar.tsx | Header hiện có, thông tin run thu gọn, Copy URL, Download report và lối quay lại |
| mission-insights/mission-insights-report-tabs.tsx | TabsList line, panel, ReportWorkspace wide và vùng cuộn tab ngang |
| mission-insights/mission-insights-report-overview.tsx | Grid 12 cột ở xl, gap-6 giữa module, số tabular-nums, nền card-nested cho nhóm số liên quan |
| mission-insights/mission-insights-page-sections.tsx | DetailSection có title và toolbar, border-border, bg-card, rounded-(--radius), shadow-xs, p-6, gap-4 |
| mission-insights/mission-insights-report-timeline-event-table.tsx | Bảng dày, tiêu đề cột tương phản nhẹ, border chia hàng, cell px-3 py-2, vùng cuộn riêng |

## 2. Khung render và heading

```text
Shell đang có / main
  PageHeader Mission Insights                  Copy URL   Download report
    Thông tin run và tab strip hiện tại
  TabsPanel Compare
    ReportWorkspace wide
      V03 Compare runs     Baseline | Compare with                 Export list*
      V04 Assets           V05 Sơ đồ tuyến trong Map and photos
                           V06 Cặp ảnh trong cùng section
      V07 World top view   Baseline | Compared run
    hoặc sau V03
      V08 Drones           All drones
        Drone 1            Metric | Baseline | Compared run | Change
        Drone 2            Cảnh báo nếu có, rồi bảng
        Drone 3            Cảnh báo nếu có, rồi bảng
```

Dấu * chỉ vị trí Export list khi có kết quả assets. V01 nằm ở Mission Reports. V02 là shell chi tiết. V09 là trạng thái thay thế nội dung tại chỗ. Chỉ render một nhánh kết quả.

| Ngữ cảnh | Semantic và lớp hiển thị | Yêu cầu |
|---|---|---|
| List hoặc detail đang hiện | Một main đang hiển thị, PageHeader sinh h1.h3 | Giữ main của shell. Không tạo thêm main hoặc h1 trong tab. List hidden không được còn trong accessibility tree |
| Compare runs, Assets, Map and photos, World top view, Drones | h2, visual .h4 từ DetailSection | Truyền title là ReactNode h2 với m-0 và kế thừa font khi wrapper đang là div.h4. Xác minh computed. Không sửa DetailSection toàn app |
| Drone 1–3, tên tài sản đang xem nếu dùng làm tiêu đề nhóm | h3, text-lg font-medium text-(--foreground) | Theo thứ tự DOM, không nhảy cấp. Trong bảng dùng caption và th, không dùng heading để giả header bảng |
| Baseline, Compare with, Show detections, nhãn ảnh | Label, legend hoặc figcaption đúng phần tử | Dùng text-muted-foreground cho metadata. Tên run, đơn vị và giá trị chính phải đọc được |

Giữ canvas ở cấp route qua mission-insights-surface.ts. Bề mặt chính bg-card, nhóm con cần phân biệt dùng bg-card-nested. Không thêm hero, gradient, bộ điều hướng thứ hai hoặc mỗi số một card. Dùng gap-2 giữa control liên quan, gap-3 cho cụm nhãn, gap-4 giữa nhóm, gap-6 giữa section. Không ép font riêng, màu palette hoặc bo góc tùy ý. Không lặp timestamp nếu tên run đã đủ phân biệt, vẫn cho xem ngày giờ đầy đủ trong định danh từng phía.

## 3. Chỉ dẫn theo vùng

### V01 · Chọn hai lần bay · C4

- Trạng thái nghỉ. Đặt Button outline “Compare reports” trong toolbar của PageHeader. Giữ View report và menu cũ. Khi thiếu cặp hợp lệ, disable và giải thích “Two compatible reports are required.”
- Trạng thái chọn. Thay action bằng “0 of 2 selected”, Cancel dạng ghost, Confirm dạng default. Dưới header, trước DataTable, hiện “Select 2 runs to compare” khi chưa có lựa chọn. Khi đã chọn, hiện tên từng run và nút bỏ riêng có accessible name. Tên có thể xuống dòng. Không dùng modal.
- Thêm cột đầu chỉ trong chế độ chọn, giữ row id, không có Select all. Focus vào checkbox hợp lệ đầu tiên đang thấy hoặc Cancel nếu trang hiện tại không có lựa chọn hợp lệ. Chặn chọn dòng thứ ba nhưng giữ hai checkbox đã tick có thể bỏ. Lý do disabled ưu tiên khác mission, thiếu report, đủ hai lượt. Confirm active đúng hai ID hợp lệ. Esc khi không có menu mở thực hiện Cancel. Phục hồi focus và filter theo §5.1.
- Sau Confirm vào tab với một lần điều hướng. Focus tab Compare khi vào từ list, không kéo focus về tab mỗi lần chọn tài sản.

### V02 · Mission Insights · C3, C4

Giữ thứ tự Overview, Flight path, Media & Files, AI Models, Timeline, **Compare**, Mission Logic, Raw JSON. Dùng TabsPanel value compare, ReportWorkspace width wide, padding mặc định. Tại viewport hẹp bảo đảm tab active nhìn thấy sau khôi phục history. Giữ thao tác bàn phím do Tabs cung cấp. Copy URL ở header lấy URL thực. Download report luôn thuộc baseline. Không tự chọn đối tác khi mở tab từ report.

### V03 · Compare runs · C4, I6

- DetailSection full width, title “Compare runs”. Trong thân dùng grid một cột, từ md hai cột bằng nhau, gap-4. Trái là Baseline chỉ đọc gồm tên và thời điểm. Phải là Select “Compare with”, placeholder “Choose a run”, hiển thị tên kèm ngày. Có nút Clear dạng ghost ở cạnh khi đã chọn. Danh sách bỏ baseline, sắp mới nhất trước. Không đặt hai dropdown thay thế vai trò baseline.
- Assets ready. Nút Export list outline ở toolbar section, disabled nếu không có row. Dưới selector là một dải bốn ô thống kê chung nền nested, thứ tự Missing, New, Not observed, Kept. Mỗi ô gồm nhãn và số tabular-nums theo Overview, hiện cả số 0. Các ô chỉ đọc, không nhân đôi bộ lọc. Dùng border-border giữa ô.
- Fleet ready. Giữ cặp selector, không còn thống kê tài sản hoặc Export list. Hiện số hoàn thành n/N từng bên ngay dưới tên nếu có đủ dữ liệu. Dùng mẫu “1 of 3 completed”, không suy ra thành công từ thiếu dữ liệu. Khi chưa chọn chỉ hiện V03 và hướng dẫn V09.

### V04 · Assets · A5

- DetailSection “Assets”. Đầu thân là bốn Toggle có nhãn và số, nhóm “Filter assets by status”. Thay đổi ngay, cho phép tắt hết. Selected state có cả dấu chọn hoặc trạng thái pressed. Dùng giá trị tổng để người dùng còn thấy Kept 25 khi đang ẩn.
- Bảng 3 cột Status, Asset, Review. Status là badge. Asset chứa mã hoặc class, label ở dòng kế, lý do nếu Not observed. Review gồm Confirm và Reject trong một nhóm chọn tối đa một, bấm lại để bỏ. Dòng dưới hiện Not reviewed, Confirmed hoặc Rejected. Không dùng màu đỏ kiểu thao tác xóa cho Reject.
- Vùng cuộn giới hạn 60vh khi hai cột, 40vh khi xếp dọc. Header bảng sticky trong vùng này. Chọn hàng qua click hoặc Enter/Space theo §6.2. Hàng active dùng bg-accent và dấu chọn có tên, hover:bg-accent, có focus-visible ring. Khi thao tác nút review không vô tình chọn dòng khác. Chọn từ marker cuộn hàng vào view, không cướp focus.
- Khi bảng hết kết quả lọc, thay tbody bằng một hàng spanning chứa Empty và Show all. Giữ filter, tổng và Export list. Khi chưa chọn asset, V06 không giữ ảnh cũ.

### V05–V06 · Map and photos · A5

- Một DetailSection. Thứ tự là sơ đồ tuyến cao 270 CSS px lúc desktop, chú giải, tên asset và status, thông tin drift, cặp ảnh, metadata. Không tạo card lồng cho từng ảnh. Đường gốc liền, current đứt nét, hai label rõ khi chồng nhau. Marker phân biệt bằng shape và text ngoài màu, selected có outline. Zoom control của ảnh đặt sát cặp ảnh, không lẫn với zoom toàn cảnh.
- Cặp ảnh mỗi bên có figcaption “Baseline” hoặc “Compared run”, file, thời gian và nguồn. Kích thước theo tỷ lệ ảnh, hai khung ngang bằng nhau. Dùng cùng transform như §7.2. Phía không có detection vẫn giữ ảnh và vị trí. Không gán box ảo. Khi lỗi một ảnh giữ chiều cao khung, Retry chỉ tải bên lỗi.
- Trên màn hẹp, chọn dòng bằng thao tác chủ ý thì đưa đầu vùng bằng chứng vào tầm nhìn nếu ngoài viewport, tôn trọng reduced motion. Có “Back to selected asset” bằng Button link ở cuối bằng chứng để quay lại dòng. Không tự cuộn khi fetch, lọc hay resize. Khi focus bàn phím ở bảng, giữ khả năng đi tiếp bằng Tab.

### V07 · World top view · A5

Một section full width. Toolbar gồm Checkbox “Show detections”, Zoom out, Reset view, Zoom in. Đặt hai figure theo thứ tự baseline trước. Hiển thị tên run và số detections, objects riêng. Với Ma Lam, phía phải có thêm “5 missing points”. Vị trí dự kiến dùng marker rỗng, không vẽ thành detection thật. Giữ tâm và tỷ lệ chung theo §7.3. Khi overlay nằm đè bản đồ dùng bg-background/75 dark:bg-background/70 backdrop-blur-sm trên lớp chứa control. Ưu tiên chú giải ngoài ảnh để không che bằng chứng.

### V08 · Drones · F5

- DetailSection “Drones”, Select “Show drone” trong toolbar, mặc định All drones. Khi thiếu chiều rộng, cho selector xuống dòng. Filter áp dụng ngay, đồng bộ compareDroneId. Không biến drone thành các tab route bổ sung.
- Mỗi slot là section con, cách nhau bằng border-t và gap-4. Tiêu đề Drone 1, Drone 2 hoặc Drone 3, có ký hiệu định danh phụ. Nếu mismatch, đặt Alert warning ngay dưới heading và trước bảng. Khi khác model ghi rõ hai model. Với slot chỉ có metadata dùng “Listed only in the baseline” hoặc “Listed only in the compared run”. Khi chỉ thiếu execution một bên, giá trị Result là “No result”, số đo là “—”.
- Bảng Metric, Baseline, Compared run, Change. Giữ đúng 10 dòng §10.3, label trái, số căn phải tabular-nums, đơn vị kèm giá trị, lý do lỗi xuống dòng. Không tô xanh/đỏ cho dấu cộng/trừ. Caption nêu slot và hai run. Không thêm sort, search hoặc pagination cho bảng cố định. Giữ tiêu đề cột khi cuộn ngang. Cột Metric sticky bên trái với nền đặc, kiểm không che số khi zoom.

### V09 · Trạng thái và phục hồi · C3, C4, A5, F5

| Điều kiện | UI và hành động |
|---|---|
| Đang nạp | Giữ context đã biết, aria-busy ở vùng thay đổi và Spinner tên “Loading comparison”. Gỡ dữ liệu cũ |
| Chưa chọn, không còn đối tác, thiếu dữ liệu | EmptyDescription theo §5.4. Không lặp hướng dẫn nếu placeholder đã đủ. Giữ selector khi còn đối tác |
| ID hoặc schema không hợp lệ | Alert warning “These reports can’t be compared.” kèm lý do cụ thể và Clear nếu lỗi ở đối tác |
| Không tải được report | Alert destructive chỉ tên bên lỗi, Button Retry, không xóa lựa chọn hợp lệ |
| 0 tài sản | “No assets found in either run.”, tổng 0, vẫn xem tuyến. Không hiện Show all |
| Filter hết | “No assets match the selected filters.” và Show all. Không hiện lỗi tải |
| Ảnh hoặc top view hỏng | Empty cục bộ, Retry nếu có URL. Giữ bảng và panel khác |
| Copy hoặc export lỗi | Toast theo manager hiện có. Không báo thành công trước khi có kết quả thao tác |

Không có mô hình phân quyền mới trong nguồn tĩnh. Ghi NOT_APPLICABLE cho permission nếu vẫn dùng catalog này. Không hiển thị disclaimer về demo. Giữ nhãn nguồn, thiếu bằng chứng và lý do lỗi có ích.

## 4. Bố cục cần đối chiếu khi render

| Vùng | 1440 px | 1024 px | 390 px |
|---|---|---|---|
| Header và selector | Header hiện tại, selector 2 cột | Cho toolbar xuống dòng nếu cần, selector 2 cột | Toolbar wrap, selector 1 cột, nút nằm trong viewport |
| Tổng và review | 4 ô một hàng, grid xl 12 cột gap-6, V04 chiếm 5 và V05–06 chiếm 7 | 4 ô, V04 trước V05–06, mỗi vùng full width | 2 × 2 ô, filter wrap, bảng cuộn cục bộ |
| Ảnh và world | Hai ảnh cạnh nhau, hai world cạnh nhau | Hai ảnh cạnh nhau, hai world cạnh nhau | Baseline trên, đối tác dưới. Giữ tỷ lệ và đồng bộ zoom |
| Drone | Một bảng ngang trọn chiều rộng mỗi slot | Cùng cấu trúc | Cuộn trong wrapper, thấy tên metric và truy cập được cột Change |

Nếu side rail làm cột 5/12 thiếu chỗ cho tên và hai nút, dùng kích thước khả dụng của container để chuyển về một cột sớm hơn, ghi số đo và ảnh. Không co chữ để vừa khung. Không cho phép cuộn ngang toàn trang. Kiểm cả khi zoom trình duyệt 200%.
