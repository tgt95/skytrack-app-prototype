# Chọn component và lắp giao diện

R4 · [File chính](../mission-insights-compare-plan.md) · [Thiết kế](06-ui-design.md) · [Quy tắc nghiệm thu](08-ui-review.md)

## 1. Căn cứ và giới hạn

Tại thời điểm lập plan, package.json của Studio trỏ `file:vendor/skytrack-ui-0.1.9.tgz`. Manifest cài trong `node_modules/skytrack-ui/package.json` ghi 0.1.9. Đã đọc mã route, export, các declaration và entry liên quan, tham chiếu demo. Đây là bản thiết kế kỹ thuật. Chưa chạy probe so byte tarball, audit, typecheck hay xem UI render. Coordinator phải đối chiếu lại đúng bản cài trước khi giao code. Không đổi package để khớp tài liệu.

Với từng tên `x` bên dưới, dùng các đường dẫn sau để điền bằng chứng thật, mở tiếp chunk được entry re-export. Các đường dẫn tính từ root Studio.

| Loại | Vị trí |
|---|---|
| Import | `skytrack-ui/x`, đối chiếu `exports["./x"]` trong manifest cài |
| Declaration | `node_modules/skytrack-ui/dist-lib/components/ui/x.d.ts` |
| Runtime | `node_modules/skytrack-ui/dist-lib/x.js`. Button hiện trỏ chunks/button-BoVji3MJ.js, Toggle trỏ chunks/toggle-D_swbwEW.js. Theo đường dẫn cài thực tế khi thay phiên bản |
| Demo | `../../components/skytrack-ui/src/demos/x.demo.tsx`. Chỉ dùng để xác nhận cách phối hợp tương thích |
| Guide | `../../components/skytrack-ui/skills/skytrack-ui/references/knowledge/components/x.md` khi có. Đọc mục liên quan và Demo variants |
| Style | `src/app/main.tsx:3` import skytrack-ui/styles.css. Manifest trỏ dist-lib/styles.css, có --radius 2px và tham chiếu font trong assets. Giữ đúng một import |

## 2. Danh mục theo nhu cầu

Mã N dùng để tra cứu. Khi chuyển thành COMPONENT-COVERAGE-MAP, đánh số nguyên, giữ mã N trong Distinct UI need. Một nhu cầu có nhiều export phải ghi đủ cặp path tương ứng hoặc tách dòng con. Cùng một control xuất hiện nhiều lần có thể dùng cùng bằng chứng nếu hành vi và API giống nhau.

| Mã | Vùng | Export x hoặc thành phần hiện tại | Cách lắp và kiểm tra |
|---|---|---|---|
| N01 | V01, V02 | page-header | PageHeader title và toolbar. Giữ children metadata và navigation. Runtime sinh h1.h3 |
| N02 | V02 | tabs | Tabs controlled value, onValueChange, TabsList variant line, TabsTab, TabsPanel. Dùng helper URL hiện tại |
| N03 | V02 | toolbar | Toolbar, ToolbarGroup hiện có chứa Copy URL, Download report. Tái sử dụng toolbar cấp page |
| N04 | V01 | data-table | DataTable của report-table. Bảo toàn getRowId, pageSize, search. Đối chiếu demo Batch actions và Selectable rows với giới hạn §3 |
| N05 | V01 | checkbox | CheckboxRoot trong cell cột chọn, controlled checked, disabled, onCheckedChange. Có indicator mặc định. Tên chứa run |
| N06 | V01 | button | Compare reports outline, Cancel ghost, Confirm default, bỏ run bằng ghost hoặc icon-sm có Tooltip |
| N07 | V03–V08 | DetailSection của Studio, đối chiếu card | Giữ layout section cùng heading slot, không wrap thêm Card. Dùng title ReactNode và toolbar. Không sửa primitive chung |
| N08 | V03 | select | Compare with theo recipe §3, value là ID, callback ghi history. Không dùng URL ảnh làm value |
| N09 | V03 | button | Clear ghost, Export list outline. Chỉ mount export ở assets ready |
| N10 | V03 | Overview, đối chiếu card | Dải số read-only cùng một nhóm dl/dt/dd. Không đưa số đếm qua Badge có giới hạn maxCount |
| N11 | V04 | toggle-group và toggle | Filter multi controlled. ToggleGroup multiple, variant outline, size sm. Toggle value là status, text gồm label và tổng. Giữ thứ tự cố định |
| N12 | V04 | đối chiếu data-table | Bảng asset theo §4. Chọn một hàng, focus, scroll và callback theo asset_key |
| N13 | V04 | badge | Badge count là chuỗi nhãn, variant subtle. status error cho Missing, info cho New, default cho Not observed, success cho Kept. Giữ typography mặc định |
| N14 | V04 | toggle-group và toggle | Review single, mảng rỗng hoặc một phần tử. Hai Toggle value confirmed và rejected. Accessible name của group chứa mã asset |
| N15 | V04, V06 | button | Show all outline và Back to selected asset link. Dùng action thật với focus restore |
| N16 | V05 | đối chiếu chart và map Studio | SVG đường bay đồng tỷ lệ x/y, point xử lý chọn asset, legend riêng. Xem §4 |
| N17 | V06 | image và SVG, đối chiếu chart | Hai ảnh contain, box đúng pixel và label. Một transform dùng chung, trạng thái từng phía độc lập |
| N18 | V06, V07 | button | Zoom in, Zoom out, Reset view. Button variant outline size icon-sm với tên kèm phạm vi photos hoặc world. Mỗi nhóm sở hữu zoom riêng |
| N19 | V07 | checkbox | CheckboxRoot và label Show detections mặc định true. Ẩn layer raw, giữ object và ghost |
| N20 | V07 | đối chiếu chart và map Studio | Hai top view theo metadata riêng, đồng bộ tâm mét, chọn marker. Không gộp bản đồ tuyến và world thành một dòng evidence |
| N21 | V08 | select | Show drone, value UI all hoặc slot hợp lệ. all xóa compareDroneId. Selector không kích hoạt fetch |
| N22 | V08 | đối chiếu data-table | Bảng metric cố định theo §4. Một caption/slot, đúng 10 hàng. Change chỉ áp dụng khi đủ điều kiện |
| N23 | V08 | alert | Alert variant warning với AlertDescription. Cảnh báo có sẵn khi render dùng role note để không cùng lúc đọc nhiều alert. Không phát toast mismatch |
| N24 | V09 | empty | Empty, EmptyTitle, EmptyDescription và EmptyContent khi có hành động. Dùng bản cục bộ cho ảnh và filter rỗng |
| N25 | V09 | spinner | Spinner aria-label “Loading comparison” có role status mặc định. aria-busy trên container. Không lặp thông báo |
| N26 | V09 | alert và button | Alert destructive khi lỗi fetch, warning khi không tương thích, AlertDescription và AlertAction với Retry hoặc Clear |
| N27 | V02, V09 | toast | Tái sử dụng ToastHost và missionInsightsToastManager trong page. Không tạo host thứ hai |
| N28 | N05, N06, N18 | tooltip | Tooltip, TooltipTrigger, TooltipPortal, TooltipPositioner, TooltipPopup. Dùng render để không lồng button. Icon có aria-label, tooltip bổ sung lý do disabled khi chưa rõ |
| N29 | V05, V07 | chú giải, đối chiếu chart | Dùng legend có label và mẫu nét hoặc marker đúng với layer. Không dùng màu làm dấu hiệu duy nhất |
| N30 | V03, V08 | định danh và chỉ số hoàn thành, đối chiếu badge | Text n of N completed từ roster. Không tự thêm phần trăm hoặc Progress vì đây là kết quả đã chốt |

### 3. Các điểm Worker không cần tự chọn lại

**Selection ở list.** DataTable 0.1.9 có enableRowSelection và selectionMode nhưng không có prop controlled rowSelection hoặc giới hạn hai dòng trong DataTableProps. Dùng chính DataTable với enableRowSelection tắt, thêm DataTableColumnDef có id riêng, enableSorting false, enableHiding false, cell dùng CheckboxRoot. Guard ở selection helper và kiểm lại khi Confirm, không chỉ dựa vào disabled. Chỉ render cột khi bật mode. Không remount bảng để reset. Đo header và cell dài nhất sau render gồm padding và affordance, ghi số px trước khi đặt meta.width. Khi dùng cột linh hoạt, lưu căn cứ không chồng chữ.

**Select.** Theo select.demo.tsx phần controlled và basic. Dùng Select với items, value, onValueChange. SelectLabel hoặc aria-label liên kết Trigger, bên trong có SelectValue và SelectIcon. SelectPortal chứa SelectPositioner, SelectPopup, SelectList và SelectItem có SelectItemIndicator, SelectItemText. Không dùng SelectContent tự đặt. Chuẩn hóa null và all trước khi cập nhật URL. Tên dài hiển thị đủ trong popup và không đẩy rộng page.

**Toggle.** Dùng Toggle từ skytrack-ui/toggle làm con ToggleGroup từ skytrack-ui/toggle-group. Base UI nhận value dạng mảng kể cả single. Với filter, onValueChange sắp lại theo thứ tự bốn status. Với review, ánh xạ [] thành unreviewed, [confirmed] hoặc [rejected] thành quyết định tương ứng. Không phát hai lần do xử lý thêm onClick nếu đã dùng onValueChange. Kiểm keyboard của roving focus khi group wrap.

**Màu và font.** Dùng text-destructive, text-info, text-muted-foreground, text-success tương ứng bốn trạng thái ngoài Badge. Alert dùng variant warning cho khác model. Màu đường bay dùng palette chart đang cài kèm kiểu nét. Đối chiếu token thực trong CSS cả hai theme. Không chỉnh cỡ chữ mặc định Badge, DataTable, Tooltip hoặc Button. Không thêm CSS toàn cục, literal radius, màu hex hoặc font mới. Biểu tượng dùng @phosphor-icons/react theo route.

### 4. Giới hạn và phương án cụ thể

Ghi mỗi trường hợp dưới đây thành dòng evidence riêng. Xem lại khả năng package khi phiên bản thay đổi. Phân biệt primitive HTML cho cấu trúc với fallback thay component. Nếu phát hiện thiếu khả năng thật, ghi CONCERN cùng cách xử lý trong handoff cho Owner theo pipeline. Reviewer bác trường hợp thay component chỉ vì sở thích.

- **N12**. Runtime DataTable có renderSearch, renderColumnVisibility, renderPagination và showRowCount, nên không dùng lý do thiếu các slot đó. Phiên bản đã xem không có API công khai cho ref từng tr, onRowKeyDown và lựa chọn có điều khiển từ marker kèm scroll chính xác. Dùng table ngữ nghĩa như timeline-event-table, thead, tbody, th scope col, hàng có ref theo asset_key, control con vẫn dùng package. Giữ active state dễ nhận diện và phím tách biệt khỏi review.
- **N22**. Dùng table ngữ nghĩa với caption, th scope row cho metric, th scope col cho run, header hàng sticky ngang khi thiếu chỗ. Kiểm lại DataTable hiện cài có hỗ trợ row header ngữ nghĩa và caption riêng hay chưa. Nếu hỗ trợ đủ, chuyển về composition package và cập nhật map trước code. Không chọn fallback chỉ để bỏ toolbar.
- **N16, N17, N20**. ChartContainer cung cấp composition biểu đồ. Bài toán cần hệ tọa độ mét đồng tỷ lệ, raster gắn metadata, bbox theo source pixel và biến đổi đồng bộ hai viewport. Dùng SVG và img cục bộ theo geometry Studio cho đúng từng nhu cầu. Không đưa control native thay Button hoặc Checkbox. Ghi quyết định riêng cho schematic, photo pair và world pair, kiểm legend và lớp overlay.
- **N07**. DetailSection đang là khối trình bày chuẩn của report. Đối chiếu composition với Card, giữ giao diện và slot sẵn có. Không tạo bản sao DetailSection mới dưới Compare.

Nếu có nhu cầu lồng mới, thêm mã N và evidence vào revision liên quan trước khi viết phần đó. Không để Worker tự coi một dòng cha đã bao phủ control con.
