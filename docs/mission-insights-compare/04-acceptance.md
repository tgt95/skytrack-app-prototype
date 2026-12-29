# Đối chứng Ma Lam và kiểm tra chung

R4 · [Bắt đầu từ file chính](../mission-insights-compare-plan.md). File này chỉ có hiệu lực trong route của WI đã giao. Đọc kèm [quy trình UI](08-ui-review.md) khi có giao diện.

## 9. Ma trận nghiệm thu cho lần triển khai

### 9.1. Dữ liệu đối chứng Ma Lam

Theo `compare-expected.json` và quy tắc ưu tiên index nhỏ hơn khi drift bằng nhau. Các số ảnh viết tắt cho `artifacts/images/cap_NNNN.jpg`. Cột thứ hai là ảnh dự kiến hiển thị **ở cả hai bên**. Cột thứ ba là một ảnh khác có detection baseline, không phải ảnh current.

| object_id | Ảnh mặc định | Ảnh khác | bbox_px baseline của ảnh mặc định | class |
|---|---|---|---|---|
| SIGN-02 | 0008 | 0009 | [869, 97, 24, 48] | traffic_sign |
| SIGN-08 | 0047 | 0048 | [843, 104, 22, 52] | traffic_sign |
| SIGN-13 | 0081 | 0082 | [852, 93, 22, 48] | traffic_sign |
| POLE-05 | 0024 | 0025 | [427, 0, 180, 267] | utility_pole |
| POLE-11 | 0059 | 0060 | [418, 0, 176, 227] | utility_pole |

- Baseline 01 so với 02 phải có 90 pair đủ hai bên, không unpaired, drift 0, 30 rows gồm 5 Missing, 0 New, 0 Not observed, 25 Kept. Dòng đầu theo sort là traffic_sign:1, tương ứng SIGN-02. Kiểm cả tập mã và status, vì cùng tổng vẫn có thể ghép nhầm.
- Đảo chiều từ tab phải cho 0 Missing, 5 New, 0 Not observed, 25 Kept. Cùng năm mã chuyển phía có box. Chọn POLE-01 thuộc Kept để đối chứng hai ảnh 0003 cùng có box [307, 59, 203, 270].
- Với từng dòng trên, tra source_artifact_id vào đúng report, kiểm đường dẫn tài nguyên trong trình duyệt có thư mục khác nhau. `compared_photos: []` trong expected chỉ nói không có detection của object đó. JPEG cùng điểm chụp vẫn tồn tại.
- Kiểm độc lập bằng cách bỏ object_id khỏi bản sao trong bộ nhớ. Kết quả số lượng, vị trí, cặp ảnh và thứ tự vẫn như cũ. Không sửa file gốc hay dùng expected làm fallback.

### 9.2. Kiểm tra logic bằng dữ liệu nhỏ tách riêng

| Mã | Dàn dựng | Kỳ vọng |
|---|---|---|
| D01 | Thiếu run_id, thiếu artifacts, pose không hữu hạn hoặc chỉ video | extract trả null, không throw |
| D02 | Trùng key trong một run, khác action cùng index, đảo mảng | Cùng key lấy ảnh đầu, khác action tách pair, thứ tự ổn định theo action/index |
| D03 | Cùng class tại x = 0, 1.5, 3 và cùng y, sau đó thử riêng 0 và 2 | Bộ đầu thành một cụm tâm 1.5, bộ sau hai cụm |
| D04 | Hai tâm khác run cách đúng 3 m rồi 3.001 m, cùng class, ảnh đủ vùng | Đúng 3 là kept, vượt ngưỡng cho missing và new. Khác class không ghép |
| D05 | Hai baseline cách đều một current, không gom nội bộ | Chỉ một kept, ưu tiên index nhỏ hơn, không dùng current hai lần |
| D06 | Xóa capture đối diện của một asset chỉ có một ảnh, để lại ảnh hợp lệ khác trong mỗi run | not_observed, đúng no_current_capture hoặc no_base_capture |
| D07 | Asset chưa khớp, nằm trong footprint, drift 5 rồi 5.001 m | Đúng 5 còn kết luận được, vượt 5 là capture_drift |
| D08 | Điểm nằm trên cạnh polygon, ngoài polygon, rồi bỏ polygon | Trên cạnh tính trong, ngoài là out_of_footprint, thiếu polygon bỏ qua điều kiện vùng |
| D09 | Cùng tài sản có một pair thiếu bên và một pair đủ bên, đổi drift và index | Ưu tiên đủ bên, drift nhỏ, index nhỏ. Không vẽ box của artifact khác |
| D10 | Đổi label chứa dấu phẩy, nháy kép, xuống dòng. Có số âm gần 0 và null | CSV đọc lại đủ 15 cột, không có -0.00, null rỗng, LF cuối |
| D11 | Nguồn có mảng detection rỗng ở hai bên, một bên, trường bị thiếu | Phân biệt 0 tài sản, so theo evidence và lỗi nguồn như §3.2 |
| D12 | Một cặp đã match có drift > 5, z khác xa nhưng xy giống nhau | Vẫn kept, distance_m bằng 0, drift độc lập |

### 9.3. Kiểm tra giao diện và hệ thống

| Mã | Thao tác | Dấu hiệu đạt |
|---|---|---|
| U01 | Tìm Ma Lam, tick 02, đổi trang, tick 01, thử tick thứ ba, bỏ tick, Cancel | Giới hạn hai, bộ đếm chính xác, hủy không điều hướng, giữ tìm kiếm |
| U02 | Confirm từ danh sách, sang Timeline, Back, Forward, Back cấp trang | Không mở Overview trung gian, khôi phục hai ID, trở về đúng list |
| U03 | Vào 02 qua View report, chọn 01, Copy URL, refresh, mở trực tiếp và quay lại list | Giữ 02 làm baseline, 5 New. URL list sạch, hash và query ngoài report còn nguyên |
| U04 | Mở ID sai, tự so, khác mission, reportTab lạ, từ chối clipboard | Có lối phục hồi, không tải đường dẫn tùy ý, toast clipboard đúng, không crash |
| U05 | Chọn SIGN-02, zoom, đổi sang POLE-05 rồi quay lại, resize | Hai ảnh đồng bộ, box sát mép trên không bị mất. Zoom reset đúng lúc |
| U06 | Chọn marker Kept khi đang ẩn, tắt hết filter, Show all, đổi dòng bằng Enter | Filter và selection thống nhất, không còn ảnh của hàng đã ẩn, focus dùng được |
| U07 | Confirm, bấm lại, Reject, lọc, tải CSV, đảo chiều | Review chuyển đúng, CSV đủ 30 record, đảo chiều không mang review cũ |
| U08 | Làm chậm fetch, đổi run hoặc rời trang, giả lập 404 JSON, JPEG và top view riêng | Response cũ không ghi đè, lỗi cục bộ, Retry phục hồi, không có lỗi unmount |
| U09 | Zoom một top view, tắt detections, chọn ghost current | Hai khung cùng tâm, 5 ghost vẫn còn, chọn khớp đúng hàng và cặp ảnh |
| U10 | Mở Leeville, report cũ thành công/thất bại, HITL, run không có sample | Các trạng thái cũ giữ nguyên. Leeville vẫn 14 ảnh, 1 video. Không thấy ảnh Ma Lam ở report khác |
| U11 | Tải JSON của hai run và legacy, so với CSV, kiểm trước/sau với mission đang mở | Đúng ID, đúng loại file, không đổi nội dung mission, không ghi undo hoặc chạy Apply |
| U12 | Kiểm 1440, 1024 và 390 px, light/dark, keyboard, zoom trình duyệt | Không che selector hoặc review, không tràn trang, trạng thái đọc được không cần màu |
| U13 | Chạy dưới base path khác root, xem network khi vào list rồi chọn dòng | URL asset đúng prefix, không phụ thuộc Downloads, không nạp toàn bộ JPEG lúc vào list |

### 9.4. Bằng chứng cần ghi khi triển khai

- **STATIC**. Đối chiếu diff, contract và dependency. Từ repo con dùng `npm run typecheck`, `npm run check:architecture`, `node scripts/check-product-contracts.cjs`, lint và format theo phạm vi. Phân biệt lỗi có sẵn trong checkout. Nếu bổ sung kiểm tra Node, theo harness `tests/register-typescript.cjs` của dự án, tách domain, selection, URL và fixture. Không thực thi file trong ZIP.
- **RUNTIME**. Ghi kết quả D01–D12 và hai chiều Ma Lam. Lưu bản tóm tắt gồm ID, counts, số pair, 5 key, ảnh và diff so với expected. Dùng `npm run dev` cho lần kiểm tra UI. Theo UI-QC-LIGHT, không chạy production build khi đang phát triển.
- **SYSTEM**. Trước khi dùng browser ghi browser, tool và quan sát cần có theo quy trình workspace. Thực hiện U01–U13 khi có môi trường. Lưu ảnh kết quả mặc định, cặp SIGN-02 khi zoom, top view và lỗi một phía, cùng kiểm tra CSV và history. Ghi rõ PASS, FAIL hoặc NOT_RUN theo bằng chứng. Đặt bằng chứng trong `agents/task-work/<ID triển khai>/`, liên kết từ task gốc của lần triển khai.
- Đóng phiên bằng danh sách file thay đổi, nguồn logic đã port, mọi điểm lệch Desktop, kết quả từng nhóm và việc còn lại. Không dùng trạng thái hoàn thành của tài liệu này để suy ra tính năng đã hoạt động.
