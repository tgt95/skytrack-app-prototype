# Create Mission · World 2D — Một bản đồ, một nguồn địa hình

T-803 · R1 · Kế hoạch sản phẩm và kiến trúc · 29/12/2026
Owner đã duyệt hướng UX. Tài liệu này chỉ lập kế hoạch. Cần lệnh triển khai riêng để mở G0.
Đọc theo thứ tự §1–§4 để hiểu trải nghiệm, §5–§6 để thiết kế kỹ thuật, §7–§9 để giao việc và nghiệm thu.
Nếu lần sửa sau vượt 500 dòng, giữ file này làm router và tách theo ba nhóm trên. Mỗi quyết định chỉ có một nơi định nghĩa.

## 1. Mục tiêu và phạm vi

Người thiết kế mission xác định nơi làm việc, bổ sung công trình nếu cần, rồi chọn bề mặt địa hình. Trước khi bấm Next, họ nhìn thấy trên cùng bản đồ vị trí và phạm vi dữ liệu sẽ được dùng.

| Vướng mắc trên màn hình hiện tại | Thay đổi đã duyệt | Dấu hiệu đạt |
|---|---|---|
| Map picker gắn với GEDTM30 | Location độc lập | Dùng Flat vẫn tìm và chọn được điểm |
| Terrain và Elevation ở hai cột | Một nhóm Terrain | Tối đa một nơi tải DEM riêng |
| Imported terrain or none gộp hai ý định | GEDTM30 / Upload file / Flat | Chọn Flat không phải đọc hướng dẫn import |
| Dataset có thể mang DEM riêng | DEM của Map data luôn thắng | Không có nút Prepare hay upload thay thế khi đã có DEM |
| Drawer phủ dialog và có preview riêng | Import tại panel bên phải | Một bản đồ, một lớp modal, một nhóm hành động chính |
| Nhiều lời giải thích cố định | Hướng dẫn theo trạng thái | Biết nguồn đang dùng, lý do bị chặn và cách xử lý |

Giữ General → World → Drone, World 3D, Library import độc lập, nguồn GEDTM30, API, attribution và dữ liệu mission cũ.
Không mở rộng sang ghép DEM, cache nguồn dự phòng, tính an toàn bay, thay thư viện bản đồ hoặc sửa package dùng chung.
Các giá trị mặc định, xử lý ngoài vùng và cách bố trí chi tiết dưới đây là đề xuất của Brain để chốt ở G0. Không xem là bằng chứng đã triển khai.

## 2. Bố cục và thứ tự tương tác

~~~text
Create mission                         General — World — Drone
World type   [2D] [3D]
┌──────────────────────────────────┬──────────────────────────────┐
│ Search address, lat/lon or URL   │ Location                     │
│                                  │ Selected place               │
│                              +   │ Latitude       Longitude     │
│     Map features             −   │ ──────────────────────────── │
│        ╭───────╮                 │ Map features (Optional)      │
│        │   •   │                 │ [No dataset              ▾]  │
│        ╰───────╯                 │ Import map data              │
│                                  │ ──────────────────────────── │
│                                  │ Terrain                      │
│                                  │ [GEDTM30][Upload file][Flat] │
│                                  │ Coverage radius       2 km   │
│                                  │ ──────●────────              │
│ Attribution                      │ Prepare terrain              │
└──────────────────────────────────┴──────────────────────────────┘
Back                                             Cancel     Next
~~~

- Giữ kích thước, title, stepper, World type và footer theo Create Mission. Thử tỉ lệ 55/45 trong khung hiện có. Ưu tiên đủ chỗ cho tọa độ và ba nhãn nguồn.
- Desktop dùng hai vùng ngang hàng. Map giữ trong tầm nhìn, panel cuộn riêng khi cần. Header và footer thuộc dialog, không tạo thanh sticky mới.
- Khi panel không đủ chỗ, chuyển một cột theo breakpoint hiện có. Search → map → Location → Map features → Terrain. Cho phép tọa độ xuống hàng và lựa chọn nguồn xếp dọc. Một vùng cuộn nội dung, footer luôn tới được.
- Không bọc từng section trong card. Dùng heading cùng cấp, khoảng cách và đường phân cách nhẹ. Một dòng mô tả tại điểm cần quyết định. Đưa metadata dài vào View details.
- Trên map chỉ giữ search, zoom, marker, geometry, footprint và attribution. Chấm là tâm mission, vòng tròn là vùng GEDTM30, đường bao là extent của file. Phân biệt bằng nét và nhãn, không chỉ màu.
- Pan/zoom chỉ đổi camera. Click map, chọn kết quả hoặc nhập tọa độ hợp lệ mới đổi tâm. Không gọi prepare khi kéo slider hoặc di chuyển map.
- Giữ copy sản phẩm bằng tiếng Anh. Ví dụ trong wireframe là nhãn, mọi con số preview phải lấy từ dữ liệu.

## 3. Luồng sử dụng và quy tắc Next

### Location

Một điểm hợp lệ dùng chung cho map, form, prepare và origin của mission mới. Giữ tìm địa chỉ, tọa độ và Google Maps URL trong picker hiện có.
Khi chưa có điểm đã xác nhận, bản đồ có thể hiển thị vùng mặc định. Phân biệt camera mặc định với điểm được chọn. Chọn một vị trí để tiếp tục.
Đồng bộ marker và hai ô khi chọn điểm. Giữ chuỗi nhập dở tại field, báo lỗi tại chỗ, không biến ô trống thành 0. Kiểm tra số hữu hạn, đúng trục và miền tọa độ của picker. GEDTM30 hiện giới hạn |lat| ≤ 85, |lng| ≤ 180.
Nếu chưa chọn điểm, dataset/scene hoặc DEM hợp lệ có thể cung cấp tâm ban đầu và hiển thị marker. Khi đã chọn rõ, giữ nguyên điểm. Dùng hành động “Use dataset center” để đổi có chủ đích nếu có tâm khả dụng.
Khi tâm nằm ngoài map features, báo thiếu ngữ cảnh và cho phép tiếp tục nếu terrain hợp lệ. Tách điều kiện này khỏi kiểm tra DEM.

### Map features (Optional)

Mặc định No dataset. Basemap vẫn dùng được. Chọn dataset đã lưu hoặc Import map data. Chỉ hiện Scene khi có nhiều scene hợp lệ.
Hiển thị tên, số building/tree nếu có và trạng thái elevation. View details mở rộng tại chỗ. Remove bỏ liên kết trong wizard, không xóa asset của Library.
Khi đổi scene, dùng DEM của scene đang chọn, sau đó DEM dùng chung của dataset, sau đó không có DEM từ bản đồ. Không dùng DEM của scene khác làm fallback.
Nếu có DEM, hiển thị “Elevation is included with the selected map dataset.”, tên nguồn và coverage trong Terrain. Ẩn toàn bộ bộ chọn nguồn, uploader và Prepare. Đổi hoặc bỏ dataset để chọn nguồn khác.
Nếu không có DEM, map features và nguồn terrain độc lập có thể cùng tồn tại.

### Terrain

| Trạng thái | Nội dung và thao tác | Điều kiện qua bước |
|---|---|---|
| Chưa chọn | Ba lựa chọn, không mở uploader mặc định | Chọn một nguồn, kể cả Flat |
| GEDTM30 chưa chuẩn bị | Radius mặc định 2.000 m, 500–5.000 m, bước 100 m. Map vẽ vòng tròn. Prepare terrain | Chặn |
| Đang chuẩn bị | Loading và trạng thái đang xử lý. Không gửi trùng | Chặn đến khi validate và lưu thành công |
| Terrain ready | Coverage, kích thước grid, min/max theo mét, Update terrain | Grid đã lưu khớp tâm và radius hiện tại |
| Lỗi hoặc dữ liệu cũ | Nêu nguyên nhân có thể xử lý. Retry hoặc đổi nguồn | Chặn, không dùng grid cũ |
| Upload file | Một GeoTIFF/COG, progress, lỗi, preview bounds, thông tin độ cao, Replace/Remove | File đọc được, có DEM hợp lệ và phủ tâm |
| Flat | “Use a flat ground surface.” Không có radius hay file | Không cần elevation |
| Map DEM | Trạng thái included, View coverage đưa camera tới footprint | DEM của scene/dataset hiện tại hợp lệ và phủ tâm |

Quy tắc chung cho 2D là Location hợp lệ, không có thao tác thay dữ liệu đang chờ, không ở Import và dòng Terrain tương ứng đã đạt. Cả nút Next và phím Enter dùng cùng điều kiện.
Không yêu cầu user chọn lại nguồn nếu Map DEM đã hợp lệ. Khi DEM không phủ tâm hoặc không có mẫu hợp lệ tại tâm, nêu rõ lỗi và cho đổi điểm hoặc dữ liệu. Không tự chuyển sang Flat.
Chỉ kiểm tra tâm khi tạo mission. Không tuyên bố toàn bộ đường bay nằm trong vùng. Giữ cảnh báo ngoài coverage ở editor.
Hiển thị nguồn và giấy phép đúng lớp đang dùng. Giữ attribution OSM trên map. Với GEDTM30 giữ Ho & Hengl, phiên bản, CC BY 4.0, liên kết và ghi chú xử lý khi áp dụng, kể cả DEM đã đóng gói nếu có provenance. Không gán nhãn GEDTM30 cho file khác.

## 4. Import ngay trong World 2D

1. Import map data thay nội dung panel phải. Lưu snapshot cấu hình, camera và focus. Giữ map bên trái. Hiện “Back to World” và tiêu đề Import map data.
2. Source files hỗ trợ GeoJSON, GeoPackage, GeoTIFF/COG theo parser hiện có. Giữ giới hạn hiện hành 25 MB/file, 50 MB tổng, 100 file và Use sample map data. Kiểm tra lại giới hạn từ source ở G0.
3. Detected layers cho chọn file hợp lệ, xem loại, số đối tượng, lỗi và dung lượng. File lỗi không được tính là layer hợp lệ. Chọn layer để xem preview tạm trên cùng map.
4. Giữ yêu cầu ít nhất một file map features. Với DEM đơn lẻ, hướng dẫn quay về Terrain → Upload file. Không thêm đường lưu dataset chỉ có DEM trong wizard.
5. Dataset name dùng validation hiện có. Trong chế độ này thay hành động footer bằng Cancel import / Import. Khóa Next, stepper và đổi World type khi còn trong import. Không để Enter submit mission.
6. Chỉ lưu khi Import hợp lệ. Thành công chọn dataset vừa lưu, tính lại scene và terrain, quay về panel chính, đưa focus tới dataset. Không tạo dataset trùng nếu bấm lặp.
7. Lỗi giữ draft cho retry, không áp dụng dữ liệu dở dang. Nếu đã lưu nhưng tải lại lỗi, retry bằng ID đã có. Cancel hoặc Back khôi phục snapshot, kể cả nguồn độc lập hợp lệ và camera. Không tự xóa dataset đã lưu.
8. Escape đóng popup con trước, sau đó quay về World theo cùng quy tắc Cancel import. Giữ cơ chế xác nhận bỏ thay đổi hiện có nếu có. Không để Escape đóng cả wizard trong cùng sự kiện.
9. Library tiếp tục dùng Drawer. Tách phần nội dung, validation và callbacks dùng chung khỏi vỏ Drawer. Wizard cung cấp panel và map, Library giữ preview riêng trong luồng độc lập.

## 5. Quyết định component và DNA Mission Studio

Căn cứ là [wizard](../src/features/library/create-wizard.tsx), [World step](../src/features/library/create-wizard/world-step.tsx), [map picker](../src/features/library/worlds/world-origin-map-picker.tsx), [import drawer](../src/features/library/dialogs/map-data-import-drawer.tsx) và skytrack-ui 0.1.9 tại thời điểm lập plan.
Bảng chọn theo ý định tương tác. Tên subpath tương ứng skytrack-ui/<tên>. Đây là lựa chọn thiết kế, API cụ thể phải được xác minh ở G1.

| Nhu cầu | Lựa chọn | Lý do và ràng buộc |
|---|---|---|
| Wizard và điều hướng | dialog, Stepper hiện có, tabs cho 2D/3D | Giữ focus trap, thứ tự bước, variant filled và footer đang dùng. Không thêm modal trong wizard |
| Search và bản đồ | WorldOriginMapPicker, input, button | Giữ hành vi địa lý riêng của Studio. Chỉ dùng combobox nếu thực sự có danh sách gợi ý và điều hướng bàn phím |
| Latitude / Longitude | field + input theo coverage hiện tại | Nhập số thập phân, dán tọa độ, giữ giá trị đang gõ. FieldRoot bao label, description, error của chính field |
| Dataset và scene | select cho danh sách đơn, một lựa chọn | Thu gọn danh sách Attachment + radio hiện có, giữ tên và metadata ngoài trigger. No dataset là lựa chọn rõ ràng. Kiểm tra portal trong Dialog |
| Nguồn terrain | radio với RadioGroup và RadioRoot, trình bày nhóm lựa chọn gọn | Đây là giá trị form loại trừ nhau. Mỗi mục có tên truy cập và trạng thái checked. Dùng pattern lựa chọn của MapDatasetSelection. Không tạo tab giả hoặc tự viết xử lý phím |
| Radius | slider với control, track, indicator, thumb như WorldStepCoverage | Giữ bước và giới hạn, công bố giá trị kèm đơn vị cho trình đọc màn hình. Hỗ trợ phím mũi tên |
| File terrain / import | dropzone, attachment, checkbox cho chọn nhiều layer | Dùng lại ElevationSelection cho một file và pattern import cho nhiều file. Giữ nút Choose files cho người không kéo thả |
| Feedback | FieldDescription, FieldError trong FieldRoot, Badge khi cần, vùng announce hiện có | Lỗi gắn đúng control. Thông báo async một lần. Không lặp lỗi qua toast và panel |
| Actions và phân vùng | button, separator hoặc border-border theo pattern hiện hữu | Next là hành động chính của wizard. Prepare là hành động trong section. Import là hành động chính duy nhất khi import |

**Quy tắc thị giác**
- Giữ nền dialog, typography, radius, density, icon và màu primary của Studio. Bám các class hiện có như gap-2, gap-3, gap-4, text-muted-foreground, border-border, ring-ring. Không hardcode màu tím, màu nền hoặc tạo thang spacing riêng.
- Dùng kích thước button hiện có ở footer và thao tác cục bộ. Trạng thái selected cần indicator và focus-visible. Không dùng badge trang trí hoặc icon không có accessible name.
- Kiểm tra light/dark theo theme được project hỗ trợ. Không để overlay che zoom, điểm chọn hoặc attribution. Dùng lớp phủ và z-index theo quy tắc Map and chart overlays.
- Tất cả thao tác bắt buộc làm được qua bàn phím, kể cả nhập tâm thay thao tác map. Thứ tự focus theo layout. Lỗi đầu tiên nhận focus khi submit không hợp lệ. Vùng ẩn không còn trong tab order.

**Bằng chứng package bắt buộc trước code**
Đọc workspace skytrack-product-ui-pipeline, package AGENTS.md và skill skytrack-ui, references/implementation-gates.md, UI_RULES.md, guide liên quan. Từ checkout Studio, package nguồn nằm tại ../../components/skytrack-ui.
Ghi từng need → subpath/version cài đặt → export/type → runtime → demo gần nhất trong src/demos → consumer tương ứng → quyết định. Kiểm tra stylesheet package được nạp đúng một lần.
Ưu tiên demo radio, select, field, slider, dropzone, tabs, dialog. Kiểm tra trạng thái disabled, focus, portal và lỗi. Nếu có khoảng trống API, ghi CONCERNS và đề xuất fallback nhỏ nhất, không tự sửa package.

## 6. Kiến trúc và chuyển trạng thái

- Wizard sở hữu draft xuyên bước. WorldStep điều phối Location, Map features, Terrain và chế độ configure/import. Map là view dùng chung. Không lưu hai bản sao độc lập của tâm hoặc terrain active.
- Tách camera khỏi mission origin. Chuẩn hóa lat/lng khi giao tiếp với wizard, đổi lon tại adapter dữ liệu khi cần. Không tráo trục GeoJSON. So sánh số theo dung sai đo được, không so tên thuộc tính.
- [Khôi phục terrain](../src/domain/terrain-coverage.ts) hiện lấy mapSceneLayer.center trước terrainLayer.center. Cần đưa origin user chọn qua WizardResult, submitWizard, khởi tạo Studio và reopen. Ưu tiên origin đã lưu, sau đó điểm đã chọn khi tạo, cuối cùng fallback cũ cho mission legacy. Flat không layer cũng phải giữ được điểm.
- [Lưu mission](../src/features/library/workspace/use-library-projects.ts) và [mở mission](../src/features/studio/use-studio-routing.ts) phải thống nhất. GEDTM30 dùng coverageTerrainId đã lưu, Map DEM hoặc Upload dùng terrainLayer, Flat không có cả hai. Không ghi hai nguồn active. Không xóa asset có mission khác tham chiếu.
- [Resolver hiện có](../src/features/library/create-wizard/map-data-dataset-selection.ts) cần phân biệt DEM chung với DEM nhúng của từng scene. Dùng cùng resolver cho lần chọn đầu, chuyển scene, preview và submit. Xác minh kiểu file thực tế bằng fixture trước khi sửa.
- Đặt quy tắc thuần ngoài React theo architecture của Studio. UI chỉ dẫn xuất trạng thái từ draft và kết quả hợp lệ. Không đưa storage hoặc DOM vào domain.

| Sự kiện | Kết quả bắt buộc |
|---|---|
| Đổi tâm hoặc radius | Hủy request cũ, bỏ ready và ID cũ của GEDTM30. Với file hoặc Map DEM kiểm tra lại coverage |
| Đổi nguồn | Xóa active reference không tương thích, không hiển thị tên file cũ nếu layer đã mất |
| Chọn/đổi/bỏ dataset hoặc scene | Khóa Next khi tải. DEM hiện tại thắng. Nếu mất DEM, chỉ phục hồi lựa chọn độc lập còn hợp lệ, nếu không yêu cầu chọn lại |
| Hai lần tải hoàn tất ngược thứ tự | Chỉ thế hệ mới nhất được thay layer, lỗi, busy, label và Next |
| Upload đọc xong sau khi đổi nguồn hoặc chọn Map DEM | Bỏ kết quả cũ, không ghi đè map, terrain hoặc ID |
| Prepare đang fetch hoặc save khi đổi nguồn | Abort khi có thể, kiểm tra ID và eligibility trước và sau await. Kết quả cũ không thể kích hoạt Next |
| Back, chuyển 3D, đóng wizard | Hủy việc không còn hợp lệ. 3D không nhận origin/terrain 2D. Trở lại chỉ dùng draft đã kiểm tra lại |
| Lỗi API, storage, thiếu asset lúc reopen | Cho retry hoặc chọn nguồn khác khi tạo. Khi reopen giữ hành vi báo thiếu coverage, không tự thay bằng Flat |

## 7. Vai trò và khóa chất lượng

Brain Astra → Coordinator Luna High → Worker Luna High → Reviewer Luna High độc lập → Coordinator đối chiếu → Brain nhận bàn giao.
Reviewer có quyền chặn cả brief trước dispatch và diff sau sửa. Coordinator và Reviewer là hai agent riêng. Không ai tự phê duyệt đầu ra mình tạo.

| Vai trò | Được làm | Điều kiện bàn giao |
|---|---|---|
| Owner | Chốt hướng sản phẩm, phạm vi và quyền tích hợp | Mọi thay đổi vượt hướng đã duyệt phải được trả lại Owner |
| Brain | Plan, kiến trúc, quyết định trong scope, nhận handback | Chốt revision và acceptance. Không code, không tự bỏ qua BLOCKER, không tự cấp PASS |
| Coordinator | Quản lý task, baseline, dependency, hợp đồng và bằng chứng | Kiểm tra trực tiếp receipt, file, diff, lệnh và kết quả. Không sửa sản phẩm hoặc duyệt thay Reviewer |
| Worker | Chỉ ghi file trong allowlist của gói được mở | Nộp diff, checks, bằng chứng cho từng tiêu chí và phần chưa chạy. Không đổi tiêu chí hoặc tự đóng việc |
| Reviewer | Đọc độc lập, kiểm chứng và ghi verdict | Đối chiếu nguồn, tiêu chí và bản thực tế. Chỉ viết báo cáo. Không sửa code hay test để đạt PASS |

**Khóa mở và đóng áp dụng cho mọi gói**
1. Coordinator ghi ID, revision, owner, phạm vi file/symbol, exclusions, phụ thuộc COMPLETE, baseline HEAD và hash nội dung kể cả untracked, profile, lệnh, tiêu chí, giới hạn phục hồi và đường dẫn bằng chứng. Ghi model được yêu cầu và model thực tế nếu xác minh được.
2. Reviewer kiểm tra brief theo plan. Chỉ dispatch khi Reviewer PASS và Coordinator ghi Dispatch readiness PASS trên cùng revision. Thiếu input hoặc quyền thì trả về Brain. Không tự thay model.
3. Worker kiểm lại baseline trước ghi. Nếu sai, dừng gói. Không cho hai writer sửa cùng file. Giữ task state ở root, bằng chứng ở agents/task-work/<ID>/ trong checkout.
4. Worker nộp manifest file, hash sau sửa, lệnh và exit code, ảnh hoặc log cần thiết, tiêu chí đạt/chưa đạt và rủi ro. Coordinator đối chiếu trực tiếp và chuyển artifact cùng tiêu chí cho Reviewer.
5. Reviewer xác nhận đúng hash, kiểm tra độc lập cả negative case và ghi PASS, CONCERNS, BLOCKER hoặc SKIPPED-ERROR. Chỉ PASS mở bước kế tiếp. Thiếu bằng chứng là chưa đạt. Không dùng điểm trung bình để bù lỗi.
6. Phát hiện lỗi → trả đúng Worker với bước tái hiện và kết quả mong đợi → sửa → chạy lại kiểm tra bị ảnh hưởng → review lại. Hai vòng không tiến triển thì Brain tách nhỏ hoặc đổi kiến trúc. Không tự nới gate.
7. Thay đổi nội dung sau review làm mất PASS của phần bị ảnh hưởng. Coordinator kiểm tra lại hash và cập nhật task/dashboard. Brain chỉ nhận khi tất cả tiêu chí bắt buộc của phạm vi tương ứng PASS trên cùng bản tích hợp.

## 8. Thứ tự triển khai sau khi có lệnh

| Gate | Phụ thuộc | Đầu ra phải kiểm được trước khi đóng |
|---|---|---|
| G0 · Baseline | Owner cho triển khai | Xác minh main, local diff, T-800 và lockfile. Worktree riêng có đủ GEDTM30 cùng WI-01, kể cả file untracked. So manifest với bản nguồn. Không copy thay đổi không liên quan |
| G1 · UX và API | G0 | Sơ đồ state, wireframe configure/import/locked/error/narrow, component matrix §5 và hợp đồng origin §6 được review. Chốt tiêu chí A1–A8 |
| G2 · Domain | G1 | Worker A sở hữu resolver, origin và quy tắc Next. Test transition, precedence, dữ liệu cũ và race. Công bố interface đã duyệt |
| G3 · UI song song | G2 | Worker B sở hữu picker/map và Location. C sở hữu Terrain và Elevation. D sở hữu import body và Library adapter. Mỗi nhánh có gate riêng, không cùng ghi WorldStep |
| G4 · Ghép wizard | G3 B+C+D COMPLETE | Worker E độc quyền WorldStep, CreateWizard, kết nối submit/restore theo interface. Kiểm tra phụ thuộc, phạm vi, styling, import và 3D |
| G5 · Nghiệm thu | G4 | Kiểm tra tích hợp A1–A8 trên cùng diff. Reviewer xác nhận bằng chứng từng ca và các giới hạn |
| G6 · Bàn giao | G5 | Coordinator đối chiếu manifest cuối, Reviewer PASS độc lập, Brain đối chiếu mục tiêu và nhận. Chỉ tích hợp về main khi có quyền. Sau tích hợp phải kiểm lại diff và ca bị ảnh hưởng |

G0 phải xử lý riêng rủi ro main có GEDTM30 chưa commit. Tạo worktree từ HEAD đơn thuần có thể thiếu tính năng. Không reset, clean, stash hay stage thay đổi của Owner. Chưa xác minh được baseline thì dừng.
T-800 còn thiếu bằng chứng hệ thống. Không lấy PASS của WI-01 thay cho reopen/import/3D. Có thể dùng lại bằng chứng chỉ khi đúng đầu vào, hành vi và môi trường. Nếu thiếu, phải chạy và lưu bằng chứng mới trước khi đóng G5.

## 9. Ma trận nghiệm thu

| ID | Thao tác | Bằng chứng cần thấy |
|---|---|---|
| A1 | Chọn điểm bằng search, click, nhập tọa độ, pan rồi tạo Flat | Marker và form khớp. Pan không đổi tâm. Reopen đúng origin, không terrain ID/layer |
| A2 | GEDTM30 tại 10.939705, 107.978056, 2 km. Thử 500 m và 5 km | Map features còn hiện, upload ẩn, API đúng tâm/radius. Ready sau save, reopen khớp ID, grid, origin |
| A3 | Giả lập 503, retry, đổi radius khi fetch, đổi nguồn khi save, storage lỗi | Không crash FieldError, không bật Next sớm, không nhận callback cũ. Retry thành công |
| A4 | Upload hợp lệ, sai định dạng, ngoài vùng, Remove, chuyển Flat | Bounds và label đúng file, lỗi tại chỗ. Không giữ grid cũ hoặc gọi GEDTM30 |
| A5 | Dataset DEM chung, scene A/B có DEM khác nhau, scene trống, dataset không DEM, chọn nhanh hai dataset | Đúng DEM hiện tại kể cả khi tải ngược thứ tự. Khi locked không có request GEDTM30 mới, không coverage ID, reopen đúng DEM |
| A6 | Import sample, file thật, thiếu feature, hủy, lỗi lưu, retry | Một modal, một preview. Cancel khôi phục state, thành công chỉ tạo một dataset. Library Drawer vẫn hoạt động |
| A7 | Map features có tâm khác điểm user chọn, Back/Next, 2D → 3D → 2D, mở mission cũ | Origin đúng, không rò terrain sang 3D, import world và dữ liệu legacy hoạt động |
| A8 | Keyboard, Escape, zoom trình duyệt, desktop và hẹp, theme hỗ trợ | Focus trở lại đúng nơi, không cuộn ngang, footer truy cập được, không che attribution, control ẩn không nhận focus |

**Chế độ kiểm tra khi triển khai**
- STANDARD / DEVELOPMENT / UI-QC-LIGHT. Static gồm typecheck, architecture, lint/format đúng phạm vi và diff check. Test logic bằng hành vi thực, không chỉ regex source.
- Runtime dùng fixture có và không có DEM, promise hoàn tất đảo thứ tự, kiểm tra payload và dữ liệu đọc lại. So sánh origin sau chuẩn hóa lng/lon và kiểm tra cả hai trục.
- System cần trình duyệt cho wizard thực, tương tác, persistence và focus. Ghi browser, tool và quan sát cần có trước thao tác. Theo validation-review.md và quyền còn hiệu lực. Không mặc định tái sử dụng phiên T-800.
- Lưu ảnh configure, import, ready, locked, lỗi và narrow cùng log request, số lần gọi, snapshot dữ liệu tối thiểu và digest diff. Không đưa dữ liệu riêng tư vào evidence.
- Không build trong UI-QC-LIGHT. Không commit, push, deploy hoặc thay đổi main theo tài liệu này. Bất kỳ ca bắt buộc nào NOT_RUN đều giữ gate tương ứng mở.
