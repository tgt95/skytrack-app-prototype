# So tài sản và kiểm tra bằng chứng

R4 · [Bắt đầu từ file chính](../mission-insights-compare-plan.md). File này chỉ có hiệu lực trong route của WI đã giao. Đọc kèm [quy trình UI](08-ui-review.md) khi có giao diện.

## 4. Thuật toán chuẩn để port

Giữ chữ ký `extractCompareInput(report: unknown)`, `pairCaptures(base, current)`, `compareRuns(base, current, options?)`, `toCsv(result, decisions)`. Mở rộng metadata `object_id?: string` để nhận diện bằng chứng Ma Lam. Chỉ dùng object_id cho nhãn và đối chiếu kết quả. Thuật toán chung vẫn chạy được khi thiếu hoặc đổi mã.

1. **Đọc đầu vào.** Cần run.run_id, mảng artifacts và ít nhất một ảnh hợp lệ. Chọn type image, action_id khác rỗng, capture_index nguyên, pose x/y/z hữu hạn. Detection cần class, x/y hữu hạn, source_artifact_id. Giữ detection_id hoặc sinh `det_${index + 1}`, source mặc định model. Flight sample cần x/y hữu hạn, z thiếu lấy 0, t_s tùy chọn. Đầu vào không dùng được trả null. Giữ confidence null và bbox pixel gốc.
2. **Ghép capture.** Khóa `${action_id}#${capture_index}`. Giữ ảnh đầu tiên mỗi khóa ở mỗi bên. Dùng hợp hai tập khóa, sort action_id theo comparator nguồn rồi index số. Đưa khóa chỉ có một bên vào cả pairs và unpaired tương ứng. Drift là hypot của chênh x/y pose, thiếu bên để null. Giữ cả hai artifact dù cùng ID. Không ghép theo execution_id, timestamp, thứ tự mảng hoặc tên file.
3. **Gom tài sản trong từng run.** Áp dụng options.classes nếu có. Theo từng class, dùng union-find nối mọi cặp có khoảng cách ngang **< 2 m**. Có bắc cầu. Đại diện bằng trung bình x/y toàn cụm, label có nội dung đầu tiên. Giữ toàn bộ detection để chọn ảnh. Không dùng z hay confidence làm trọng số.
4. **Ghép tài sản giữa hai run.** Liệt kê cặp cùng class với khoảng cách giữa hai tâm **≤ 3 m**. Sort theo khoảng cách, chỉ số baseline, chỉ số current. Duyệt tham lam, mỗi bên dùng một lần. Cặp khớp là kept dù drift ảnh lớn. distance_m chỉ có cho kept. Không đổi thành tìm láng giềng độc lập cho từng hàng.
5. **Chọn cặp chứng cứ.** Index artifact theo từng run. Từ mọi detection thuộc tài sản, tìm ảnh nguồn ở đúng bên rồi suy ra pair key. Loại trùng. Ưu tiên đủ hai ảnh, drift nhỏ hơn, capture_index nhỏ hơn, cuối cùng thứ tự pair. Chọn detection cùng pair nếu có, kế đến detection có artifact rồi detection đầu tiên. View phải kiểm tra lại ID ảnh trước khi vẽ box.
6. **Xét tài sản chưa khớp.** Nếu chỉ baseline có, xét ảnh current. Nếu chỉ current có, xét ảnh baseline. Thực hiện bảng dưới theo thứ tự, dừng ở dòng phù hợp đầu tiên. Dùng footprint của phía đối diện tại tâm tài sản. Giữ `insidePolygon`, `usableFootprint` và epsilon 1e-9 của nguồn. Thiếu polygon dùng được thì bỏ phép thử polygon.
7. **Trả kết quả.** Tọa độ và label ưu tiên tài sản baseline nếu tồn tại. Sort missing, new, not_observed, kept, tiếp theo class, x, y. Sau sort, đếm từ 1 riêng từng class tạo `asset_key = class:n`. Giữ counts đủ bốn trạng thái, options, pairs, unpaired và hai RunInfo. asset_key chỉ ổn định trong cùng kết quả. Không đánh số lại khi lọc.

| Điều kiện ở bước 6 | status | reason |
|---|---|---|
| Không có cặp hoặc thiếu ảnh current cần kiểm tra | not_observed | no_current_capture |
| Không có cặp hoặc thiếu ảnh baseline cần kiểm tra | not_observed | no_base_capture |
| Drift > 5 m | not_observed | capture_drift |
| Có footprint hợp lệ và điểm ngoài vùng chụp | not_observed | out_of_footprint |
| Chỉ baseline có, đã qua các điều kiện trên | missing | trống |
| Chỉ current có, đã qua các điều kiện trên | new | trống |

Quan trọng khi đọc kết quả. Ảnh có metadata hợp lệ nhưng JPEG lỗi tải là lỗi hiển thị. Không tính lại status theo tình trạng mạng. Missing nói về tài sản thiếu trong lần so sánh theo dữ liệu thu được. Quyết định của người kiểm tra được lưu riêng.

## 6. Giao diện và tương tác khi so tài sản

### 6.1. Bố cục đề xuất

```text
Mission Insights                                      Copy URL   Download report
[Thông tin lần bay đang làm mốc]
Overview   Flight path   Media & Files   AI Models   Timeline   Compare   …

Compare runs
Baseline   [Ma Lam patrol 1 Dec 2026]   Compare with [Ma Lam patrol 8 Dec 2026 ▾]
Missing 5       New 0       Not observed 0       Kept 25             Export list

Assets                                  Map and photos
[x] Missing  [x] New  [x] Not observed  Sơ đồ hai đường bay, điểm chụp, tài sản
[ ] Kept                                Chú giải và điểm được chọn
Status   Asset   Review                 Baseline photo    Compared run photo
…        …       Confirm / Reject       [ảnh + box]       [ảnh cùng điểm chụp]
                                        Tên file, thời điểm, drift, nguồn, lý do

World top view                         [x] Show detections     −   Reset   +
Baseline                               Compared run
[ảnh toàn cảnh và marker]              [ảnh toàn cảnh và vị trí cần kiểm tra]
```

- Desktop rộng dùng 5/12 cho Assets và 7/12 cho Map and photos sau summary, `min-width: 0`. Bảng cuộn cục bộ, header cột dễ theo dõi. Map tham khảo 270 px từ Desktop. Giữ cặp ảnh đủ lớn để đọc biển báo khi zoom. Toàn cảnh chiếm hàng riêng. Không nhân đôi PageHeader hay tạo sticky shell mới.
- Khi không đủ chỗ cho bảng và hai ảnh, xếp Assets rồi Map and photos, giới hạn chiều cao bảng và đưa bằng chứng vào tầm nhìn khi chọn bằng bàn phím. Màn hẹp cho hai ảnh xếp dọc cùng tỷ lệ, giữ nhãn mỗi bên. Chỉ tab strip hoặc vùng bảng cần cuộn ngang. Không để cả trang tràn.
- Giữ tiếng Anh như Studio. Dùng component và semantic token của skytrack-ui theo API cài trong checkout. Đối chiếu package AGENTS và skill skytrack-ui trước khi code. Các primitive đã có tại route gồm PageHeader, DataTable, Tabs, Toolbar, Button, Badge, Menu. Kiểm tra hỗ trợ controlled selection, checkbox, select và tooltip trước khi chọn API. Áp dụng quyết định từng bảng trong 07-ui-components.md.
- Giữ text trạng thái cạnh ký hiệu. Missing dùng destructive, New dùng info, Not observed dùng muted, Kept dùng success theo token thực tế. Focus nhìn thấy trong light/dark. Dùng nguồn “Simulated capture” và “Simulated detection” tại bằng chứng. Không biến null thành 0%, không gọi detection giả lập là kết quả AI.

### 6.2. Bảng và review

1. Summary dùng counts toàn kết quả. Filter đa chọn theo V/status.ts mặc định bật Missing, New, Not observed. Kept tắt. Filter có số lượng và aria-pressed, không thay đổi kết quả gốc. Khi tất cả đều Kept, đề xuất hiện Show all kèm tổng Kept thay vì trang trống.
2. Chọn dòng Missing đầu tiên, nếu không có thì dòng đầu đang hiện. Nếu filter ẩn selection, chọn dòng còn thấy đầu tiên hoặc bỏ chọn nếu rỗng. Khi chọn marker của dòng bị ẩn, bật thêm status tương ứng, rồi scrollIntoView nearest sau khi render. Giữ một selectedKey chung cho mọi panel.
3. Mỗi dòng có status, mã object_id nếu có, label hoặc class chuyển thành chữ, quyết định. Có thể mở chi tiết để xem x/y mét, khoảng cách tài sản, drift và lý do. Không lẫn distance_m với drift_m. Hiện dấu gạch khi null, giữ số 0. Cho tên dài xuống dòng hoặc có cách đọc đầy đủ.
4. Enter hoặc Space chọn dòng. Confirm đặt confirmed, Reject đặt rejected, bấm lại cùng nút trả unreviewed, bấm nút kia thay quyết định. Không để button con kích hoạt phím của dòng. Hiện Not reviewed, Confirmed, Rejected. Quyết định không thay đổi status hoặc tổng. Công bố thay đổi bằng live region ngắn khi cần.
5. Hiển thị rõ bốn lý do theo V/status.ts, phân biệt thiếu ảnh baseline, thiếu ảnh đối tác, hai điểm chụp quá xa và ngoài vùng ảnh bên kia. Không gắn Missing khi thiếu bằng chứng theo bảng §4.

### 6.3. Export list

Dùng toCsv với result gốc và decisions hiện tại. Dùng Blob UTF-8, tên `compare-<baseId>-<currentId>.csv`, thay ký tự ngoài `[A-Za-z0-9_.-]` bằng dấu gạch dưới. Xóa anchor sau click, revoke object URL sau khi trình duyệt nhận download. Xử lý lỗi bằng toast. Đề xuất khóa khi chưa ready hoặc không có hàng.

```csv
asset_key,status,class,label,x_m,y_m,distance_m,capture_drift_m,reason,detection_source,decision,base_run_id,base_image,current_run_id,current_image
```

Giữ 15 cột. Lấy URI từ pair trước rồi mới tới artifact của detection. Missing vẫn có thể có current_image. Số hữu hạn hai chữ số thập phân, chuẩn hóa -0.00, null để trống. Escape dấu phẩy, nháy kép, CR/LF như helper. Kết thúc bằng LF. Không thay asset_key bằng object_id. File Ma Lam phải parse thành 30 record dữ liệu ngay cả khi đang thấy 5 hàng.

## 7. Bản đồ và bằng chứng khi so tài sản

### 7.1. Sơ đồ tuyến

- Dùng tọa độ world theo mét. Tính bounds từ hai flight_path, pose và asset hợp lệ, thêm padding, scale đều hai trục, đảo y khi vẽ. Bảo vệ trường hợp chỉ có một điểm hoặc không có track. Không truyền x_m/y_m như kinh vĩ độ vào Cesium.
- Vẽ đường baseline, đường current với kiểu nét phân biệt khi trùng tuyến, điểm capture current từ pairs, sau đó marker đủ bốn status và vòng chọn trên cùng. Giữ chú giải, tên và số lượng. Sơ đồ dùng toàn bộ rows để xem bối cảnh như Desktop. Marker phát asset_key, không phát index của bảng đã lọc. Điểm capture không có asset không kích hoạt review.
- Tooltip hoặc focus thể hiện tên tài sản, trạng thái, x/y. Cung cấp tương tác tương đương qua bảng. Tôn trọng kích thước thật của container khi resize, dọn ResizeObserver/listener khi unmount. Không cần thêm Plotly chỉ để tái tạo biểu đồ này.

### 7.2. Hai ảnh tại điểm chụp

1. Resolve mỗi bên theo `row.pair?.[side] ?? row[side]?.artifact`. Dùng thư mục của chính bên đó. Nếu thiếu detection nhưng có ảnh đối ứng vẫn hiện ảnh. Với Missing, người kiểm tra phải nhìn thấy vị trí trống ở ảnh phải.
2. Phân biệt metadata không có ảnh, đang tải, ảnh hỏng và ảnh đã tải nhưng không có detection tương ứng. Chỉ bên lỗi hiện “Image unavailable” và Retry nếu có URL hợp lệ. Bên còn lại vẫn dùng được. Khi đổi hàng nhanh, onload/onerror chỉ áp dụng nếu khóa ảnh còn khớp.
3. Box chỉ vẽ khi `detection.source_artifact_id === displayedArtifact.artifact_id` ở đúng run, bbox có bốn số hữu hạn, kích thước ảnh dương. Clamp left, top, right, bottom vào ảnh rồi bỏ hình rỗng. Đơn vị là pixel ảnh nguồn. Không chép box baseline sang current. Giữ nhãn trong viewport theo label-placement của Desktop.
4. Dùng một wrapper chứa ảnh và SVG viewBox cùng kích thước gốc. Nếu dùng contain với khung W × H, scale = min(W/w, H/h), offset = ((W−w×scale)/2, (H−h×scale)/2). Áp dụng offset và scale một lần. Zoom/pan cả wrapper. Không đặt phần trăm trực tiếp trên khung có letterbox.
5. Chia sẻ zoom chuẩn hóa giữa hai bên. Giữ khoảng 1–8×, bước 1.5, wheel quanh con trỏ, drag bằng pointer capture, phím mũi tên pan, +/− zoom, Home hoặc 0 reset. Chỉ bắt phím khi viewport có focus. Clamp để ảnh không trôi khỏi khung. Xử lý pointercancel. Đổi asset hoặc cặp reset cả hai, đổi review giữ zoom.
6. Hiện tên file, thời gian đúng mỗi run, drift chung và nguồn. Nếu nguồn model và confidence hữu hạn mới format confidence. Với SIGN-02 box 24 × 48 px ở ảnh gốc, cần zoom đồng bộ để đối chiếu vị trí ở bên phải.

### 7.3. World top view

- Nạp `world/top_view.json` và JPG riêng từng bên. Kiểm tra số hữu hạn, resolution và kích thước dương, đối chiếu alias world của chính run theo fitsWorld. Nếu ảnh hoặc metadata sai, giữ bảng, sơ đồ và cặp ảnh, báo bên thiếu nền. Không lấy ảnh bên kia thay thế.
- Cả hai metadata ghi x0 = −920, x1 = 940, y0 = −920, y1 = 880, resolution = 0.6 m/px, kích thước 3100 × 3000. Quy đổi `px = (x_m - x0) / res_m_per_px`, `py = (y1 - y_m) / res_m_per_px`. Góc tây bắc (−920, 880) nằm tại (0, 0). Điểm (10, −20) nằm giữa ảnh (1550, 1500). Đọc từng metadata, không hardcode số Ma Lam trong renderer.
- Chia sẻ tâm world cx/cy và mpp giữa hai panel. Chiếu ra màn hình bằng `sx = W/2 + (x-cx)/mpp`, `sy = H/2 - (y-cy)/mpp`. Ảnh nền và marker dùng cùng phép biến đổi. Fit hai tập điểm với margin 90 m theo Desktop. Pan/zoom ở một bên cập nhật cả hai. Reset fit toàn tuyến. Giới hạn zoom tham khảo 14×, bước 1.6. Resize giữ tâm.
- Theo panelContent, bên trái có 30 object thật. Bên phải có 25 object thật và 5 vị trí Missing lấy từ baseline, vẽ ký hiệu rỗng kèm nhãn. Ghost không tăng tổng object hay detection. Nếu not_observed chỉ có baseline, phân biệt ghost chưa quan sát với Missing. New đánh dấu bên current. Show detections mặc định bật, tắt chỉ ẩn điểm thô 53/43. Marker object vẫn có thể chọn. Nhãn tổng dùng “detections” hoặc “Simulated detections” theo source.
- Có thể tải chậm phần toàn cảnh khi sắp vào viewport. Khi người dùng chọn tài sản từ bảng hoặc map, đồng bộ highlight ở hai panel. Khi chọn từ panel, cập nhật bảng và ảnh theo cùng selectedKey. Tránh effect gọi chọn qua lại.
