# Nguồn, dữ liệu và điều hướng

R4 · [Bắt đầu từ file chính](../mission-insights-compare-plan.md). File này chỉ có hiệu lực trong route của WI đã giao. Đọc kèm [quy trình UI](08-ui-review.md) khi có giao diện.

## 2. Bản đồ tái sử dụng

Đọc trực tiếp từng file bằng mẫu lệnh sau. Khi port, giữ hành vi thuần TypeScript, tách theo trách nhiệm để phù hợp giới hạn kiến trúc. Ghi nguồn phiên bản tại module đích. Tránh kéo theo alias Electron, dịch vụ local/cloud, CSS hoặc bộ component của Desktop.

```sh
unzip -p ~/Downloads/skytrack-desktop-source-1.2.69-20261229.zip '*/mission-report-v2/helper/compare/index.ts'
```

| Nguồn trong ZIP | Đích đề xuất | Phần cần giữ |
|---|---|---|
| H `types.ts`, `index.ts:25–151` | `src/domain/mission-compare/types.ts`, `extract.ts` | RunInfo, CompareRunInput, Artifact, GeoDetection, AssetRow, CompareOptions, CompareResult, phân tích unknown, giá trị mặc định |
| H `index.ts:154–400` | cùng thư mục, `captures.ts`, `assets.ts`, `evidence.ts` | Pair theo context, gom cụm, ghép một đối một, polygon, chọn chứng cứ, lý do thiếu quan sát |
| H `index.ts:401–500`, `:505–end` | `compare-runs.ts`, `csv.ts` | resolveOptions, compareRuns, toCsv. Giữ thứ tự, biên số học và giá trị null |
| `mission-studio-v2/view/report/compare-selection.ts`, `__tests__/compare-selection.test.ts` cùng thư mục report | `src/features/mission-insights/compare/selection.ts` | toggleSelection, pairForCompare, giới hạn hai, chỉ chọn run khả dụng. Thay mcReport và downloadUrl bằng catalog Studio |
| V `use-compare-data.ts`, `index.tsx`, `status.ts` | dưới `src/features/mission-insights/compare/`, gọi là C, tạo `catalog.ts`, `use-compare-data.ts`, `compare-tab.tsx`, `presentation.ts` | Trạng thái load, vai trò hai run, filter, chọn dòng, reset, nhãn và test id. Thay service bằng fetch từ nguồn có đăng ký |
| V `summary-bar/`, `asset-table/` kể cả `class-words.ts` | C `compare-summary.tsx`, `asset-table.tsx` | Chọn run, tổng số, lọc, tên thay thế khi thiếu label, review |
| V `top-down-map/`, `photo-pair/` kể cả `label-placement.ts` | C `route-map.tsx`, `photo-pair.tsx`, `photo-viewport.ts` | Lớp dữ liệu, chọn marker, zoom chung, giới hạn pan, tránh nhãn che box. SVG cho tọa độ mét theo mẫu Flight Path của Studio |
| V `world-top-view/world-objects.ts`, `world-top-view/index.tsx` | C `world-objects.ts`, `world-comparison.tsx` | isTopViewMeta, fitsWorld, panelContent, fitView, đánh dấu vị trí dự kiến, đồng bộ hai khung |
| H `drones.ts`, V `drones-comparison.tsx` | Domain fleet và giao diện bắt buộc §10 | Desktop tách fleet trước khi so tài sản. Không gộp detection của nhiều drone |

### Các điểm dễ tích hợp sai trong Studio

- [report-table.tsx](../../src/features/studio/report-table.tsx) sở hữu `simulationReports`, `missionReportsWithKnownStatus`, `buildColumns`, `SimulationReportTable`. Danh sách và lookup chi tiết phải dùng cùng catalog. `reportSampleFor` ánh xạ nhiều dòng về một sample đại diện. Lấy ID gốc trước bước đó khi tick.
- [mission-insights-data.ts](../../src/features/mission-insights/mission-insights-data.ts) có `sampleForRun` và nhánh Leeville. [Page](../../src/features/mission-insights/mission-insights-page.tsx) chỉ dựng tabs khi có sample. Chỉ thêm hàng vào danh sách sẽ chưa tạo report Ma Lam chính xác.
- [Adapter](../../src/features/mission-insights/mission-insights-report-data-adapter.ts) đọc `reports[sample.key]`. `sampleWorldImage` có nhánh trả ảnh Leeville khi tồn tại missionId. [Toolbar](../../src/features/mission-insights/mission-insights-page-toolbar.tsx) trả null nếu thiếu sample và đang dùng `replayTimeline` chung. Chặn cả ba đường rơi về dữ liệu khác mission.
- [URL](../../src/shared/mission-report-url.ts), [Tabs](../../src/features/mission-insights/mission-insights-report-tabs.tsx) và [Surface](../../src/features/mission-insights/mission-insights-surface.ts) là ba nơi khác nhau. Cập nhật đồng bộ, giữ `TabsList` cuộn ngang và `ReportWorkspace`. Đường dẫn cũ dưới `studio/mission-insights` trong tài liệu entity đã lệch checkout.
- Giữ chiều import `studio` dùng `mission-insights` qua `index.ts`. Đưa dữ liệu cần thiết xuống bằng props. Không cho feature import ngược report-table. Dùng alias `@/` khi qua thư mục nguồn, relative khi cùng thư mục. Domain không biết React, fetch, DOM hay storage.

## 3. Đưa hai run vào Studio

### 3.1. Dữ liệu đầu vào

| Trường | Baseline mặc định | Compared run mặc định |
|---|---|---|
| run_id | MALAM-RUN-01 | MALAM-RUN-02 |
| started_at UTC | 2026-12-01T01:30:00.000Z | 2026-12-08T01:30:00.000Z |
| world | Ma Lam expressway (malam_assets_full) | Ma Lam expressway (malam_assets_missing) |
| Ảnh chụp / ảnh toàn cảnh | 90 / 1 | 90 / 1 |
| Số detection / tài sản | 53 / 30 | 43 / 25 |
| Video | 0 | 0 |

Cả hai có `mission_id = MALAM-ASSET-PATROL`, `mission_name = Ma Lam Asset Patrol`, `duration_ms = 298120`, `environment = simulation`, `status = completed`, frame `world_enu`. Schema `2.1-compare-demo` cần adapter giới hạn theo nguồn. Giữ nguyên raw khi đọc. Không nâng phiên bản schema chung.

1. Đưa hai thư mục run vào `public/demo-assets/malam/<runId>/`. Giữ `report.json`, `artifacts/images/cap_0001.jpg` đến `cap_0090.jpg`, `world/top_view.jpg` và `world/top_view.json`. Bộ nguồn khoảng 33 MiB. Kiểm tra quy ước ignore và đóng gói asset hiện có. Để expected JSON trong fixture kiểm tra riêng nếu cần, ngoài public và ngoài dependency runtime.
2. Tạo manifest nhỏ bằng cách trích `run` từ mỗi report. Với mỗi entry lưu id, missionId, runName, project lấy từ mission_name, world, type Simulation, status Succeeded, startedAt ISO, startedAtLabel theo định dạng danh sách, durationSeconds = 298.12, basePath tương đối và định danh hệ tọa độ chung của tuyến Ma Lam. Sinh nhãn hiển thị 298.1 s, không làm tròn đầu vào. ID phải duy nhất. Đối chiếu manifest với JSON khi nạp.
3. Merge manifest vào danh sách trước khi lọc Unknown, cho hai hàng Ma Lam mới nhất đứng trước theo ngày, giữ thứ tự tương đối các hàng cũ. Giữ `getRowId`, tìm kiếm, pageSize 10. Tính eligibility trên toàn bộ catalog để đổi trang không mất lựa chọn.
4. Tạo `loadReport(runId, signal)` trong C. Lookup manifest bằng ID, ghép với `import.meta.env.BASE_URL` để chạy ở subpath. Chỉ resolve URI tương đối thuộc thư mục run, loại path thoát gốc, URL ngoài và scheme tùy ý. Bắt riêng HTTP lỗi, HTML fallback trả 200, JSON hỏng, run_id hoặc mission_id lệch. Cache bản đọc thành công theo runId. Không cache lỗi, không chia sẻ request đã abort.
5. Đọc JSON khi vào report hoặc Compare. Không tải 180 JPEG lúc vào danh sách. Chỉ resolve ảnh cặp đang chọn và top view khi cần. Khóa ảnh gồm runId, artifact_id và uri. Khi đổi cặp, hủy tác vụ cũ hoặc bỏ kết quả trễ theo generation. Khi đổi dòng, xóa trạng thái ảnh cũ ngay cả khi hai bên trùng tên file.
6. Định nghĩa `resolveReportContext(run)` trả một trong `legacy`, `registered`, `unavailable`. Phân nhánh registered theo catalog trước `sampleForRun`. Tránh suy ra từ việc có missionId. Giữ hook ổn định bằng cách tách component con, dùng chung header, tab navigation, copy và history. So sánh đọc report thô của từng bên, không đi qua sample bị tổng hợp.
7. Cho View report của Ma Lam mở Overview như route hiện có. Tạo view model từ run, status_summary, execution_events, flight_path.samples, artifacts và detections_geo. Chia sẻ phần hiển thị đã nhận đủ dữ liệu. Với tab gắn cứng sample, tách adapter hoặc render panel riêng trong cùng TabsPanel. Overview hiện run, thời lượng, số ảnh và detection. Flight path dùng tọa độ mét. Media & Files dùng ảnh của run và box theo source_artifact_id. Timeline dùng event nếu có thời điểm hợp lệ. Raw JSON lấy đúng file. AI Models và Mission Logic hiện trạng thái thiếu dữ liệu khi thiếu model hay source. Không dựng video, AI confidence, bản đồ địa lý hay nút Apply từ dữ liệu khác.
8. Để toolbar nhận dữ liệu qua props cho registered. Copy URL luôn khả dụng trong report hợp lệ. Download report giữ tên file và ba trường F064, `selectedRun` là dòng gốc, `sample` là dữ liệu report Ma Lam, `replay` lấy từ samples của run, không dùng timeline mẫu chung. Export list là tác vụ độc lập. Kiểm tra schema người tiêu thụ trước khi thay kiểu replay. Giữ nguyên payload legacy.

### 3.2. Điều kiện so sánh

Tại [mission-insights-report-data-mission.ts](../../src/features/mission-insights/mission-insights-report-data-mission.ts), `missionReportForSample` có thể dựng dữ liệu từ mission đang lưu hoặc seed. Với Ma Lam, lấy snapshot của lần bay trước khi đi qua hàm này. Chỉnh mission trong Studio sau chuyến bay không được làm thay đổi kết quả Compare.

Khi triển khai adapter, giữ ba loại mốc thời gian riêng. `run.started_at` để sắp run. `execution_report[0].execution_events[].t_sim_s` để đặt event trên Timeline, có thể đối chiếu với timestamp và sequence. `metadata.capture_time_s` để hiển thị thời điểm ảnh. Event đầu là NAVIGATION_STATUS ở giây 10, có data.x/y/z và ground_speed. Mỗi flight_path có 90 samples. Không lấy thứ tự event làm capture_index.

Đề xuất cho Studio dùng catalog có nguồn report xác định như cách Desktop xét id và downloadUrl. Hai ID khác nhau, cùng missionId có giá trị. Chỉ yêu cầu chung hệ tọa độ vật lý khi so tài sản. Nếu ít nhất một bên là fleet, dùng chỉ số theo drone kể cả khi không có ảnh hoặc tọa độ chung. Đối chiếu lại sau khi đọc report. Tên world khác nhau là hợp lệ với cặp Ma Lam. Chỉ riêng chuỗi `world_enu` không chứng minh hai world tùy ý có chung gốc. Tách kiểm tra metadata ảnh nền từng bên khỏi kiểm tra tương thích hai run.

- Các điều kiện ảnh và geo sau đây chỉ áp dụng khi cả hai run đều đơn. Nếu một run đơn thiếu geo nhưng còn báo cáo thực thi và có đối tác fleet, vẫn cho chọn cặp đó.
- Run legacy chưa có nguồn geo đáng tin vẫn xem được report cũ. Trong Compare hiện trạng thái thiếu dữ liệu. Không mượn dữ liệu Ma Lam để làm run khác trở nên hợp lệ.
- Có ảnh hợp lệ và `detections_geo: []` là trường hợp hợp lệ. Nếu cả hai rỗng, kết quả 0 tài sản. Nếu chỉ một bên rỗng, vẫn áp dụng quy tắc bằng chứng. Desktop extractor coi trường bị thiếu như mảng rỗng. Đề xuất adapter web báo thiếu dữ liệu khi nguồn đăng ký thiếu hoàn toàn trường hoặc mọi detection đều hỏng, tránh kết luận mất hàng loạt. Giữ extractor gốc để kiểm tra tương đương.
- Nếu manifest có run nhưng không tải được, cho Retry ở đúng bên. Không tự chuyển sang run khác. Không dùng giá trị query làm đường dẫn fetch.

## 5. Điều hướng và trạng thái

### 5.1. Từ Mission Reports

1. Trong `SimulationReportTable`, thêm action **Compare reports** vào PageHeader. Chỉ enable khi tồn tại ít nhất một cặp tương thích, không chỉ đếm số hàng. Khi chưa đủ, giải thích ngắn tại control. Bấm để vào chế độ chọn. Hiện “Select 2 runs to compare”, “0 of 2 selected”, Cancel, Confirm. Checkbox chỉ xuất hiện trong chế độ này. Không thêm Select all.
2. Selection là danh sách ID gốc tối đa hai phần tử. Dùng cột có ID ổn định, checkbox có accessible name kèm tên run. Chặn sự kiện lan sang View report. Không thay cấu hình sort/search của cột tên. Giữ selection khi lọc hoặc phân trang, hiện tên hai lựa chọn cạnh bộ đếm để bỏ tick cả hàng đang ẩn.
3. Sau lựa chọn đầu, disable dòng không tương thích kèm lý do. Sau lựa chọn thứ hai, khóa các dòng còn lại, luôn cho bỏ tick. Validate lần nữa khi Confirm. Cancel xóa draft, phục hồi focus và giữ trang, search. Mở View report riêng cũng thoát chế độ chọn.
4. Studio dùng `startedAt` vì không có mcReport.createdAt. So thời điểm ISO theo epoch, không so nhãn hiển thị. Khi bằng nhau giữ thứ tự tick như Desktop. Với thời gian lỗi, không tự chọn mốc sai, cho mở từng report để chọn chiều thủ công.
5. Confirm gọi một hàm mở report có tham số tab và compared ID, push **một** entry trỏ thẳng vào Compare, set openedFromList và depth 0, gọi onSubpageChange như luồng thường. Clear draft. Giữ danh sách mounted và hidden theo mẫu hiện tại. Không push Overview trung gian.

### 5.2. Từ report đang mở

Thêm **Compare** sau Timeline, trước Mission Logic trong cả union tab và tabItems. Chọn surface canvas. Dùng TabsPanel và ReportWorkspace wide. Khi mở tab, run trong URL là Baseline cố định. Hiện **Compare with** cho các run tương thích còn lại, mới nhất trước. Chưa chọn thì để trống. Chọn một run cập nhật URL ngay. Cho đổi hoặc xóa lựa chọn. Với cặp đơn Ma Lam, nếu người dùng mở 02 và chọn 01, giữ nguyên chiều. Kết quả mong đợi 5 New, 25 Kept. Không tự sắp xếp lại sau bước chọn trực tiếp.

### 5.3. URL đề xuất và history

```text
?tab=report&report=mission-insights&runId=MALAM-RUN-01&reportTab=compare&compareRunId=MALAM-RUN-02
```

| Thao tác | Cập nhật |
|---|---|
| View report bình thường | `missionInsightsSearch` đặt overview, xóa compareRunId cũ |
| Mở Compare chưa có đối tác | `reportTab=compare`, bỏ compareRunId. Không tự chọn để tránh sai chiều |
| Chọn hoặc đổi run | Giữ runId, đặt compareRunId. Cùng cặp thì no-op. Thay đổi thật push một lần |
| Rời Compare | Xóa compareRunId khỏi URL tab mới. Back phục hồi cặp trước |
| Trở về list | `missionReportsSearch` xóa report, runId, reportTab và compareRunId. Rà cả đoạn dọn query trong `studio/mission-workbench.tsx` khi chuyển view |
| Copy URL / reload | Đọc đúng hai ID, kể cả khi mở trực tiếp ngoài list. Giữ pathname, hash và tham số workspace khác |
| ID current trống, trùng, không tồn tại hoặc không tương thích | Trống thì choose. Sai thì báo lựa chọn không hợp lệ, cho chọn lại, dọn tham số bằng replaceState giữ history state. Không fetch ID sai |
| ID baseline không tồn tại | Giữ empty state và Back to Mission Reports hiện có. reportTab lạ vẫn fallback overview |

Gộp `activeTab` và `compareRunId` thành snapshot đọc qua helper thuần trong shared. `report-table` vẫn quản lý runId và subpage. Page đọc cả tab lẫn đối tác trên mount và popstate. Đừng để guard `nextTab === activeTab` nuốt thay đổi đối tác. Dùng chung hàm push kế thừa history.state và tăng `__skytrackMissionInsightsHistoryDepth` đúng một lần nếu `__skytrackMissionInsightsOpenedFromList`. Không tăng khi popstate hoặc replace. Back cấp trang dùng `returnToMissionReports` hiện có. Khi mở link trực tiếp dùng nhánh replace về list. Filter, chọn asset, zoom và review không ghi history.

### 5.4. Trạng thái dữ liệu và review

Dùng loading, choose, no-other-run và load-error cho cả hai chế độ. Chỉ áp dụng điều kiện thiếu ảnh và các trạng thái ready theo rows dưới đây cho nhánh assets. Với fleet, ready mang drones và không cấp result tài sản. Xem §10.1 trước khi viết guard.

| Trạng thái | Điều kiện | Hiển thị và hành động |
|---|---|---|
| loading | Đang đọc baseline hoặc đối tác | Giữ phần chọn run khi có thể, aria-busy, bỏ kết quả cũ, khóa export |
| no-data | Baseline không có input dùng được | “This run has no capture or detection data to compare.”, quay lại danh sách |
| no-other-run | Không còn run phù hợp | “No other run of this mission to compare with.” |
| choose | Có lựa chọn nhưng chưa chọn | “Choose a run of this mission to compare with this baseline.” và selector |
| load-error | HTTP, parse hoặc identity lỗi | Nêu bên bị lỗi, Retry, đổi đối tác nếu lỗi current |
| selected-no-data | Đọc thành công nhưng current thiếu dữ liệu | “The selected run has no capture or detection data to compare.”, chọn lại |
| ready, 0 rows | Cặp hợp lệ, không có tài sản | Tổng đều 0, vẫn xem tuyến, báo không có tài sản, không render ảnh cũ |
| ready, có rows nhưng lọc hết | Không có hàng phù hợp | “No assets match the selected filters.”, Show all, export vẫn dùng toàn bộ |
| ready, có rows | Có kết quả | Dựng bảng, sơ đồ, ảnh và toàn cảnh |

Chỉ ready của nhánh assets mới có result. Memo hóa theo hai input đã nạp và options ổn định. Tách state chọn cặp khỏi `selectedKey`, `statusFilter`, `decisions`, zoom. Đặt khóa phiên bằng bộ có thứ tự [baseId, currentId, phiên bản dữ liệu]. Đổi cặp phải xóa selection, zoom và quyết định cũ. Render lại, resize hay lọc không được xóa review. Đề xuất giữ phiên tại Page khi đổi tab rồi Back về cùng cặp, xóa khi đổi baseline, đổi đối tác, rời report hoặc reload. Không lưu quyết định vào URL, mission document hay undo stack. Nếu chọn lưu về sau, cần identity bền hơn asset_key.
