# So drone và fixture Survey

R4 · [Bắt đầu từ file chính](../mission-insights-compare-plan.md). File này chỉ có hiệu lực trong route của WI đã giao. Đọc kèm [quy trình UI](08-ui-review.md) khi có giao diện.

## 10. So sánh nhiều drone và cặp hỗn hợp

### 10.1. Chọn chế độ trước khi đọc ảnh

Desktop dùng `V/use-compare-data.ts` và `H/drones.ts`. Với Studio, quyết định sau khi đọc được **cả hai report thô**. Đây là điều chỉnh thứ tự so với guard baseline thiếu input trong hook Desktop, để run đơn thiếu ảnh vẫn ghép với fleet. Trên danh sách, manifest có thể khai báo loại report để sàng lọc sớm. Xác minh lại từ JSON trước khi kết luận.

| Baseline | Compared run | Hàm | Kết quả |
|---|---|---|---|
| Đơn | Đơn | extractCompareInput hai bên rồi compareRuns | Assets, ảnh, map, review và CSV |
| Đơn | Fleet | compareDrones | Run đơn ở slot drone_0 bên trái. Các slot còn lại chỉ có bên phải |
| Fleet | Đơn | compareDrones | Run đơn ở slot drone_0 bên phải. Các slot còn lại chỉ có bên trái |
| Fleet | Fleet | compareDrones | Hợp các slot có mặt, theo thứ tự Drone 1, 2, 3 |

Tạo `src/domain/mission-compare/compare-reports.ts` làm nơi duy nhất chọn thuật toán. UI chỉ tiêu thụ kết quả. Mẫu hợp đồng dưới đây dùng kiểu từ H. `RunIdentity` là identity tối thiểu do adapter xác minh, độc lập với ảnh.

```ts
type Comparison =
  | { kind: "assets", result: CompareResult, base: CompareRunInput, current: CompareRunInput }
  | { kind: "fleet", drones: readonly DroneComparison[], base: RunIdentity, current: RunIdentity }

type CompareOutcome =
  | { state: "ready", comparison: Comparison }
  | { state: "unavailable", side: "base" | "current" | "pair",
      reason: "no-input" | "incompatible" | "unsupported-drone-id" | "invalid-report" }
```

1. Kiểm identity, hai ID khác nhau, đúng mission và report đọc được. Với nguồn đăng ký bị thiếu run_id trong payload gốc như fixture Jest, bọc identity tại lúc tạo fixture. Không suy ID từ tên file tùy ý.
2. Phân tích roster từng phía trước guard ảnh, phát hiện định dạng không hỗ trợ trước khi thu nhỏ về đơn. Nếu một bên có nhiều slot hợp lệ, gọi compareDrones bằng raw. Không gọi extractCompareInput, không yêu cầu flight_path, detections_geo hay world/top_view. Không cần hai report cùng số drone hoặc cùng model.
3. Nếu cả hai là đơn, giữ đầy đủ điều kiện §3.2–4. Hai run đơn chỉ có telemetry chưa hỗ trợ so tài sản. Hiện lý do cụ thể khi chọn cặp này. Không áp dụng chế độ fleet để lấp kết quả trống.
4. Ánh xạ unavailable về trạng thái có hành động chọn lại. Báo lỗi tải tách khỏi lỗi nội dung. UI dùng switch exhaustive theo kind. Ngay lúc đổi đối tác, bỏ panel cũ và hủy cập nhật trễ. Dọn phiên review, ảnh và filter drone khi chuyển nhánh. Không còn nút export đang trỏ tới cặp cũ.

### 10.2. Hợp đồng nhận diện drone

| Nguồn | Cần port hoặc tham chiếu |
|---|---|
| `shared/fleet/index.ts` tại gốc ZIP | FIRST_DRONE_ID = drone_0, MAX_FLEET_SIZE = 3, thứ tự drone_0, drone_1, drone_2, tên hiển thị Drone 1, Drone 2, Drone 3 |
| `mission-report-v2/helper/insights/fleet.ts` | readDrones, isFleetReport, readFleetReport, phần dựng insights từng thành viên |
| `helper/insights/index.ts`, `recorded-time.ts`, `types.ts` dưới mission-report-v2 | buildInsights, withRecordedTime, readWaypoints, pathStats, buildMedia, buildAi và phần phụ thuộc cần cho DroneSide |
| H/drones.ts | sidesOf, sideOf, mismatchOf, compareDrones |
| V/drones-comparison.tsx và V/index.tsx | rowsOf, figure, resultText, filter drone và tắt Export list |
| [mission-fleet.ts](../../src/domain/mission-fleet.ts), [mission-code-fleet.ts](../../src/domain/mission-code-fleet.ts) | Studio có ID thành viên, profileId và thứ tự primary thay đổi được. Import có thể sinh ID mới. Không dùng đội hình đang chỉnh sửa để ghép report lịch sử |

Tách `fleet-report.ts`, `drone-insights.ts`, `compare-drones.ts` dưới domain. Dùng helper thuần cho từng phần. Nếu port nhánh buildInsights rút gọn, ghi danh sách trường giữ lại và so với fixture nguồn ở G2F. Không lấy tổng `fleet.all` chia theo số drone.

1. Lấy hợp ID từ `execution_metadata.drones[].drone_id` và `execution_report[].drone_id`. Với mỗi slot, dùng metadata đầu tiên và bản execution cuối cùng đúng ID trong mảng theo Desktop. Bỏ phụ thuộc vào vị trí mảng. Hai bản ghi cùng ID không tạo thành hai drone. `isFleetReport` đúng khi có hơn một slot đã nhận diện.
2. Metadata có mặt nhưng execution thiếu vẫn là thành viên. Giữ model, hasResult false, status trống. Phân biệt với slot hoàn toàn không tồn tại ở một run. Execution có mặt, thiếu metadata vẫn đọc được số liệu và model để trống.
3. Lấy model theo vehicle_name rồi vehicle. Dùng final_status, failure_reason và average_ground_speed từ status_summary của chính drone. Hoàn thành khi status khớp `/^(succe|complet)/i`. Khi dựng input cho buildInsights, xóa status và duration cấp đội, chỉ truyền execution của slot, gắn drone_id đúng cho event và giữ clock riêng. Tránh đưa một danh sách ảnh hoặc detection cấp run vào từng slot.
4. Báo cáo đơn kiểu Desktop không gắn drone_id dùng FIRST_DRONE_ID trong cặp hỗn hợp. Dùng buildInsights(report) và summary đầu tiên cho tốc độ trung bình, lý do lỗi. Model phía đơn theo H/drones.ts mặc định rỗng. Slot là vị trí logic trong report, không khẳng định cùng thiết bị vật lý.
5. Ghép theo ID slot, không ghép theo màu, tên model, vị trí sau sort hoặc tên người dùng đặt. Tạo hàng cho mọi slot có ở ít nhất một phía. Không tự tạo drone_1 nếu cặp chỉ chứa drone_0 và drone_2.
6. Đề xuất adapter web cho schema khác Desktop. Chỉ ánh xạ ID Studio nếu snapshot của run cung cấp mapping rõ ràng sang slot. ID lạ, vượt ba slot, nhiều execution không gắn ID nhưng khai báo nhiều drone, mapping mâu thuẫn hoặc run đơn chỉ gắn slot khác drone_0 mà không có quy tắc ánh xạ thì báo unsupported thay vì ghép nhầm. Không cắt roster âm thầm. Giới hạn ba thuộc reader Desktop 1.2.69, không áp giới hạn vào editor Studio.

### 10.3. Số liệu và quy tắc Change

Mỗi DroneComparison chứa id, index, label, base?, current?, mismatch?. UI dùng bảng bốn cột Metric, Baseline, Compared run, Change. Giữ số gốc đến khi format. Không tự chọn màu tốt/xấu theo dấu.

| Metric | Nguồn từng phía | Định dạng |
|---|---|---|
| Model | vehicle_name hoặc vehicle | Text, Change để trống |
| Result | status hoặc No result, kèm failureReason khi có | Text, Change để trống |
| Flight time | overview.stats.durationS, ưu tiên summary.duration_seconds | 1 chữ số, s |
| Distance flown | trajectory.path_length_m, thiếu thì pathStats theo samples | 1 chữ số, m |
| Average speed | summary.average_ground_speed | 2 chữ số, m/s |
| Maximum speed | trajectory.ground_speed_m_s.max, rồi summary.max_ground_speed, rồi pathStats | 2 chữ số, m/s |
| Maximum altitude | trajectory.altitude_m.max, rồi pathStats | 2 chữ số, m |
| Waypoints reached | số phần tử reached trong flight.waypoints, giữ cả total trong DTO | Số nguyên, Change chỉ dùng reached |
| Captures | insights.media.counts.captures từ summary.media.captures, mặc định 0 theo helper | Số nguyên |
| Detections | tổng numDetections trong insights.ai.requests của drone | Số nguyên |

- Chỉ có một phía thì cảnh báo “Drone 3 flew only in the baseline” hoặc câu tương ứng cho compared run. Cột bên vắng và mọi Change số hiện “—”. Khi chỉ khai báo mà chưa có execution, đề xuất dùng “Listed only in the baseline” để tránh khẳng định đã bay.
- Nếu cả hai model có nội dung và khác nhau, hiển thị hai model và cảnh báo. Khóa tất cả Change số của đúng drone đó. Thiếu model một phía không tự tạo mismatch theo Desktop. Không khóa các drone khác.
- Nếu hai giá trị hữu hạn và không mismatch, Change = Number((current − base).toFixed(decimals)). Hiện dấu + khi dương, chuẩn hóa âm 0. Không lấy hiệu của hai chuỗi đã làm tròn. Một giá trị null thì Change là “—”. Số 0 có thật vẫn hiện 0. Drone FAILED có dữ liệu vẫn cho so chỉ số đã ghi.
- Đề xuất riêng cho web khi slot có metadata nhưng không có execution. Giữ cờ hasExecution ngoài DTO Desktop, UI hiện No result và “—” cho mọi số bên đó, khóa delta. Tránh hiểu các số đếm mặc định 0 của helper là số đo thực. Nếu có execution nhưng thiếu final_status, giữ số đo hợp lệ và ghi No result.
- Không tái tính thời lượng từ timestamp của drone khác. Đối chiếu clock riêng bằng M08. Không cộng các kết quả drone thành một thay đổi toàn đội khi model hoặc thành viên thay đổi.

### 10.4. Giao diện, deep link và trạng thái

Đặt `C/drone-comparison.tsx`, `C/drone-filter.tsx`, `C/drone-metrics.ts`. Dùng header Compare runs và selector chung. Bên dưới là Drones, bộ lọc All drones mặc định và các slot thuộc hợp hai run. Mỗi drone có tiêu đề và ký hiệu màu kèm chữ, cảnh báo gần tiêu đề, bảng 10 dòng theo §10.3. Hiện đủ tất cả drone khi chưa lọc. Giữ hai cột run cạnh nhau. Màn hẹp cuộn cục bộ và giữ tên metric dễ theo dõi. Dùng caption, scope cho header, selector có nhãn và focus thấy rõ.

- Fleet không mount Assets, Map and photos, World top view, bộ đếm Missing, review hay Export list. Copy URL và Download report ở cấp report vẫn có. Download lấy snapshot baseline đầy đủ mọi drone, không cắt theo filter. Với report fleet, Overview dùng số drone hoàn thành trên tổng, Raw JSON giữ mọi execution. Các tab chưa có dữ liệu phù hợp dùng empty state, không hiển thị drone đầu như toàn đội.
- Đề xuất thêm `compareDroneId=drone_1` cho filter trong URL. All drones bỏ tham số. Đổi filter push một entry theo §5.3, tăng depth như khi đổi đối tác. Thêm filter vào kiểm tra no-op và popstate. Đổi cặp, rời tab, về list hay mở mission design xóa tham số. Validate sau khi roster ready. ID không có trong hợp hoặc gắn vào cặp assets thì replaceState về mặc định, không push vòng lặp. Tham số không ép chế độ.
- Khi đọc chậm, hiển thị loading, không vẽ kết quả cặp trước. Đổi filter chỉ lọc DTO, không fetch lại, không chạy lại compareDrones. Dùng test id `compare-drone-<id>` như Desktop. Thiếu report toàn run hiện lỗi có Retry. Thiếu execution chỉ ảnh hưởng slot liên quan.

## 11. Fixture và nghiệm thu nhánh drone

### 11.1. Tạo cặp có thể mở từ Mission Reports

Thư mục Ma Lam chỉ chứa hai run đơn. Nguồn cho fleet là `renderer/modules/mission-report-v2/helper/insights/__tests__/fleet.test.ts` trong ZIP. Đọc hàm execution, fleetReport, oneDroneReport và phần compare drone by drone. Tạo bản JSON xác định, độc lập Jest, không chạy mã trong archive. Phân biệt **bản đối chứng Desktop** giữ nguyên input của test với **bộ Survey cho Studio** có bổ sung identity và số đo dưới đây. Các giá trị bổ sung là dữ liệu kiểm tra đề xuất.

Đặt ba file `public/demo-assets/compare-survey/<runId>/report.json`, đăng ký trong catalog thực dùng cho list và lookup. Dùng cùng mission_id `SURVEY-COMPARE`, mission_name Survey, environment simulation, mỗi run có ID, tên, started_at và status nhất quán. Chọn ngày 10, 11, 12 tháng 11/2026 lúc 10 giờ UTC lần lượt S, A, B để không che hai dòng Ma Lam. Dịch timestamp của event theo ngày, giữ offset và t_sim_s. Cả ba không cần ảnh. Cho thấy rõ tên và ngày trong selector. Không nối Survey với Ma Lam.

| Run ID | Roster và execution | Kỳ vọng |
|---|---|---|
| SURVEY-S | Một execution không drone_id như oneDroneReport, SUCCESS, 10 s, tốc độ trung bình 1.5 | Đối tác hỗn hợp, chỉ có drone_0 |
| SURVEY-A | drone_0 X500 SUCCESS, drone_1 S500 FAILED với Low battery, drone_2 X500 chỉ có metadata | 1/3 hoàn thành. Hai execution dùng clock 100 và 900, drone_1 bắt đầu trễ 2 s |
| SURVEY-B | drone_0 X500 SUCCESS, drone_1 X500 SUCCESS. Đảo thứ tự execution, bỏ drone_2 khỏi cả metadata lẫn execution | 2/2 hoàn thành, Drone 2 đổi model, Drone 3 chỉ ở A |

Với drone_0 của A và B, đặt các trường dưới đây trong status_summary. Bổ sung event tương ứng để path và captures nhất quán khi mở chi tiết. Dùng event hợp lệ theo buildAi nếu kiểm số detection khác 0. Tạo thêm biến thể nhỏ trong fixtures kiểm tra cho M06–M09, không thêm hàng thừa vào danh sách.

| Trường | A | B | Change A so với B theo chiều B trừ A |
|---|---:|---:|---|
| duration_seconds | 10 | 12 | +2.0 s |
| trajectory.path_length_m | 10 | 13.5 | +3.5 m |
| average_ground_speed | 1.5 | 1.25 | -0.25 m/s |
| trajectory.ground_speed_m_s.max | 2 | 2 | 0.00 m/s |
| trajectory.altitude_m.max | 4 | 5.25 | +1.25 m |
| media.captures | 1 | 3 | +2 |

G1 lưu bản kỳ vọng do Coordinator đối chiếu với công thức và nguồn trước khi Worker nhận việc. Không sinh expected bằng chính hàm sẽ kiểm, không đọc expected trong ứng dụng. Khi thay fixture, tăng revision và tính lại phạm vi kiểm tra bị ảnh hưởng.

### 11.2. Các ca bắt buộc

| ID | Thao tác hoặc biến thể | Dấu hiệu đạt |
|---|---|---|
| M01 | Đọc fixture gốc Desktop và oneDroneReport | Fleet có ba slot, 1 completed, Drone 2 FAILED và Low battery, Drone 3 chưa có kết quả. Báo cáo đơn không thành fleet |
| M02 | A và B có execution đảo thứ tự | Ghép drone_0 với drone_0. Sáu giá trị Change đúng §11.1. Số liệu Drone 2 không chuyển sang Drone 1 |
| M03 | A làm mốc, B đổi model Drone 2 và bỏ Drone 3 | Drone 2 giữ số hai phía, Change khóa. Drone 3 phân biệt No result với vắng mặt. Drone 1 vẫn tính bình thường |
| M04 | B làm mốc, A làm đối tác | Đảo dấu delta hữu hạn, không có -0.00. Drone 3 chỉ có phía compared |
| M05 | S với A và A với S, cả hai thiếu geo | Cả hai hướng ready fleet. Chỉ slot đầu có hai phía. Không gọi extractor ảnh |
| M06 | Hai execution cùng ID, một ID chỉ có execution, một ID lạ, roster có khoảng trống | Dùng execution cuối, chấp nhận thiếu metadata, không bịa slot giữa, từ chối ID ngoài mapping |
| M07 | Một model trống, một giá trị null không có fallback, một số 0 thật, status FAILED có số đo | Model trống không gây mismatch, null không tạo delta, 0 không bị mất, failureReason đúng drone |
| M08 | Clock 100 và 900, delay 2, duration toàn run khác thời lượng drone. Thay thứ tự và profile trong editor | Thời lượng và identity lịch sử giữ nguyên. Không lấy clock chung cho từng drone |
| M09 | Cùng tên ảnh ở hai drone, AI request có số detection riêng, summary khác số file, waypoint tới một phần | Captures theo media.captures, detection theo tổng request từng slot, reached theo waypoint. Không đếm chung hoặc nhân đôi |
| M10 | Chọn B trước A trong list, Confirm | A là baseline, đúng ba bảng 10 dòng, hai cảnh báo đúng slot, không có tác vụ tài sản |
| M11 | Chọn Drone 2, Copy URL, reload, Back/Forward, chọn All drones | URL và filter khớp, không fetch lại khi chỉ lọc, list sạch khi thoát |
| M12 | Chọn B rồi S trong tab của A, thử filter lạ, đổi qua Ma Lam bằng list và history | Không sót filter, cảnh báo, review, nút export hay ảnh cũ. Assets khôi phục đúng |
| M13 | Trì hoãn response B rồi chọn S, cho B trả về sau. Giả lập JSON hỏng và Retry | Chỉ kết quả S được sử dụng. Retry nạp đúng cặp, không gộp dữ liệu |
| M14 | Keyboard, theme, 390/1024/1440 px, tên model và failureReason dài | Đọc được cả hai cột và cảnh báo, filter có focus, không tràn trang |
| M15 | Download khi lọc một drone, mở Raw JSON, kiểm tra network | File giữ đủ roster và execution baseline, không fetch ảnh Ma Lam, không ghi vào mission |
