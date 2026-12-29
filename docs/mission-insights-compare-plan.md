# Mission Insights · Compare reports · R4

**Điểm vào bắt buộc cho Brain, Coordinator, Reviewer và Worker.** Đọc file này trước khi nhận việc. Mọi file con nằm trong [mission-insights-compare](mission-insights-compare/). Không dùng bản R1, R2, R3, đoạn chat hay một file con làm brief độc lập. T-801 là task viết plan. Khi thực thi, dùng Record ID của lần triển khai.

## Bắt đầu ở đây

1. Xác định WI theo §8. Khi khởi động dự án, bắt đầu với P0. Dùng bảng route bên dưới và lệnh `route` để lấy tài liệu bắt buộc. Không có WI hoặc thông tin mâu thuẫn thì trả Coordinator chỉnh hợp đồng.
2. Đọc tài liệu được định tuyến. Với UI, đọc cả pipeline và skill gốc ở [08 §1](mission-insights-compare/08-ui-review.md). Phần 06 chốt trải nghiệm, 07 chốt component, 08 chốt bằng chứng. Worker không tự thay bố cục, API hoặc ngữ nghĩa đã khóa. Nếu nguồn cài đặt khác, theo §13.3.
3. Áp dụng [khóa hai chiều giữa bốn vai trò](mission-insights-compare/05-governance.md#handoffs) cho **mọi WI**. Không có xác nhận riêng của bên nhận thì bàn giao chưa đạt. Mỗi vai trò ghi căn cứ áp dụng trong hợp đồng. Worker nêu vùng, symbol, thay đổi và tiêu chí. Reviewer lập danh sách kiểm riêng từ cùng revision, không nhận lập luận Worker. Coordinator so cả hai với bảng route. Brain xác nhận kết quả từng WI và giữ quyền chốt G0, G6.
4. Coordinator chỉ cho ghi khi `open` đạt và scope đã khóa. Chỉ đóng WI khi `close`, phán quyết độc lập và toàn bộ tiêu chí ở 05, 08 đều đạt. Mọi lần sửa cần kiểm lại revision và bằng chứng liên quan. Không có ngoại lệ vì Worker cấp cao, tác vụ nhỏ hoặc đang chạy song song.

### Tài liệu và phạm vi

| ID | Đọc để làm gì |
|---|---|
| [01 · Tích hợp](mission-insights-compare/01-integration.md) | §2–3, §5. Nguồn Desktop, file Studio, catalog, selection, history |
| [02 · Tài sản](mission-insights-compare/02-assets.md) | §4, §6–7. Matching, review, map, ảnh, CSV |
| [03 · Fleet](mission-insights-compare/03-fleet.md) | §10–11. Dispatcher, chỉ số, fixture Survey, M01–15 |
| [04 · Nghiệm thu](mission-insights-compare/04-acceptance.md) | §9. Ma Lam, D01–12, U01–13, kiểm chung |
| [05 · Quản trị](mission-insights-compare/05-governance.md) | §12–13. Phân quyền, AR1–8, gate và cách thu hồi |
| [06 · UX/UI](mission-insights-compare/06-ui-design.md) | V01–09. Bố cục, copy, interaction, responsive, states |
| [07 · skytrack-ui](mission-insights-compare/07-ui-components.md) | N01–30. Component, prop, cấu trúc và fallback |
| [08 · Pipeline và review](mission-insights-compare/08-ui-review.md) | Stage 0–11, UI-A/B/C, R01–08 và audit |

### Route tối thiểu theo WI

File chính, [route-gate.mjs](mission-insights-compare/route-gate.mjs) và 05 áp dụng cho mọi WI. Mỗi dòng dưới đây đã bao gồm 05. Đọc thêm tài liệu theo nguồn khi dependency thay đổi. Nếu có UI ngoài các WI đã phân loại, cập nhật route và hợp đồng trước khi thực hiện.

| WI | Tài liệu bắt buộc | Kiểm UI của Reviewer |
|---|---|---|
| P0 | 01–08 | Chốt IA và quy tắc, chưa có kết luận render |
| C1 | 01, 02, 03, 04, 05 | Dữ liệu và types |
| A2 | 01, 02, 04, 05 | Logic tài sản |
| F2 | 01, 03, 05 | Logic drone |
| C3 | 01–08 | R02, R07 ở cấp context và toolbar |
| C4 | 01–08 | R01, R02, R08 ở cấp khung |
| A5 | 01, 02, 04, 05, 06, 07, 08 | R03, R04, R05, R07, R08 ở cấp panel |
| F5 | 01, 03, 04, 05, 06, 07, 08 | R06, R07, R08 ở cấp panel |
| I6 | 01–08 | R01–08 qua route thật và final audit |

### Lệnh kiểm tra hồ sơ

Chạy từ root Studio. Ví dụ A5 dưới đây dùng đường dẫn minh họa. Thay bằng Record ID và attempt thực. Lệnh route chỉ đọc, không cấp PASS.

```sh
node docs/mission-insights-compare/route-gate.mjs route A5
node docs/mission-insights-compare/route-gate.mjs open A5 agents/task-work/T-XXX/A5/01/open.json
node docs/mission-insights-compare/route-gate.mjs close A5 agents/task-work/T-XXX/A5/01/close.json
```

- **Nguồn tin cậy.** Brain giữ bản chuẩn R4 và digest của router ngoài quyền ghi Worker. Coordinator chạy checker từ bản đó, lưu exit code và digest receipt vào task gốc. Đối chiếu digest với task gốc trước khi dùng lại. Chỉ nhận receipt từ Coordinator và kết luận từ Reviewer đã xác minh. Worker không có quyền sửa hồ sơ mở/đóng gate, plan, checker hoặc expected. Khi runtime hỗ trợ, tách quyền bằng worktree hoặc ACL riêng cho file điều phối. Trên workspace chung, kiểm cả diff ngoài allowlist và từ chối mọi sửa đổi trái phép.
- **Mọi trường chứng cứ** có dạng `{"path":"đường dẫn từ root Studio","sha256":"64 ký tự hex thường"}`. Dùng file thật không rỗng, cố định theo attempt. Dùng `shasum -a 256 <file>` để lấy digest. Không đưa secret vào hồ sơ. Route receipt ghi quyết định và tiêu chí đã hiểu, không phải nhật ký đọc file DEBUG.
- **open.json** lấy wi, revision và hashes từ route. Thêm các chuỗi task, attempt, contractRev, configRev, maker, reviewer, coordinator, brain, readiness bằng PASS. Gắn chứng cứ contract, scope, makerRoute, reviewerRoute. dependencies là object keyed theo WI tiền nhiệm, mỗi giá trị là chứng cứ trỏ tới receipt COMPLETE đã được Coordinator chấp nhận. P0 dùng object rỗng. Bốn vai trò phải có bốn định danh độc lập. Ở P0, Brain giao ràng buộc, Worker lập bản đối chiếu kiến trúc. Gắn handoffs H01–H04 theo 05 §12.4.
- **WI có UI** thêm uiA bằng PASS, chứng cứ ia, coverage, uiBrief, themeEvidence. Nếu stage7 bằng PASS thêm chứng cứ preflight. Nếu NOT_REQUIRED thêm stage7Reason. Không khai PASS chưa có kết quả.
- **close.json** sao chép nguyên các trường open, thêm chứng cứ openedReceipt trỏ open.json đã duyệt, diff, validation, review và dispositions. Với P0 dùng diff tài liệu và danh sách quyết định. Thêm snapshot, checkedSnapshot, reviewedSnapshot cùng định danh nội dung, verdict PASS, scopeVerified và criteriaPassed là true, unresolved bằng 0 chỉ khi đã kiểm thật. Mọi WI thêm chứng cứ brainAcceptance và khóa riêng returns cho H05–H09 theo 05 §12.4. UI thêm uiB PASS, chứng cứ reconciliation và results theo mã R, mỗi mục có path, sha256 và verdict. I6 thêm uiC PASS, auditExit bằng 0 và chứng cứ audit.
- **Sau close** Coordinator lưu bản sao đầy đủ của close.json, thêm status COMPLETE và closed true làm receipt cho bước sau. Ghi digest bản sao vào task gốc. Không ghi đè attempt cũ. Nếu thu hồi gate, ghi vào task gốc và ngừng cấp receipt đó cho bước sau.
- **Giới hạn kỹ thuật.** Checker kiểm tài liệu, trường bắt buộc, digest, chuỗi dependency đến P0 và mã kiểm UI. Mã thoát khác 0 chặn bước. Mã 0 chỉ xác nhận cấu trúc và tính nhất quán của hồ sơ. Không chứng minh ai đã đọc, xác thực danh tính, tự tra sổ thu hồi hay đánh giá nội dung ảnh. Coordinator kiểm các phần này đối với task gốc, Reviewer kiểm sản phẩm thật. Không tích hợp CI hay thay cấu hình repo trong lần lập plan.

### Thứ tự ưu tiên khi có xung đột

Yêu cầu Owner và quy tắc workspace áp dụng trước. Pipeline quyết định stage cần chạy. Package cài thực tế quyết định API. §10 kiểm chế độ trước guard ảnh của §3. §6–7 mô tả hành vi assets, §10–11 mô tả fleet. 06–07 quyết định chi tiết trình bày và composition cho cả hai. 08 bổ sung điều kiện bắt buộc cho 05. Nếu xung đột chưa được giải quyết, giữ đóng phần liên quan và dùng §13.3.

## 1. Kết quả cần giao

Người kiểm tra tuyến Ma Lam chọn hai lần bay, tìm tài sản thay đổi, xem bằng chứng hai phía tại cùng điểm chụp, xác nhận hoặc bác bỏ nhận định và xuất danh sách. Từ đường dẫn được chia sẻ, người khác mở lại đúng cặp, đúng chiều so sánh.

**Luồng nghiệm thu chính**. Mở Mission Reports, chọn Compare reports, tick ngày 8/12 trước ngày 1/12, Confirm. Mission Insights mở tab Compare với 1/12 bên trái. Bảng mặc định có 5 dòng Missing. Chọn SIGN-02, hai khung đều hiện ảnh 0008 từ hai thư mục khác nhau. Chỉ ảnh trái có box của SIGN-02. Chọn Confirm, bật Kept để thấy đủ 30 tài sản, tắt Kept rồi Export list. CSV vẫn có 30 dòng dữ liệu, trong đó SIGN-02 đã được xác nhận. Copy URL rồi mở cửa sổ mới khôi phục hai run, không mang theo quyết định.

**Phạm vi bắt buộc của revision 4**. Hỗ trợ đồng thời một drone, nhiều drone và cặp hỗn hợp. Hai lối vào dùng chung route. Chọn chế độ từ dữ liệu hai report theo §10. Áp dụng §4, §6–7 và bộ Ma Lam cho nhánh tài sản. Áp dụng §10–11 cho nhánh chỉ số drone. §8 và §12–13 quy định quyền ghi, điều kiện giao việc và nghiệm thu của cả hai nhánh. Các lựa chọn riêng cho web là đề xuất triển khai.

**Luồng nghiệm thu fleet**. Chọn hai lần chạy Survey từ §11. Drone 1 có cùng model và tăng 2,0 giây. Drone 2 đổi model nên vẫn thấy số liệu hai bên nhưng cột Change là dấu gạch. Drone 3 có tên trong đội hình gốc nhưng chưa gửi kết quả. Đổi sang run đơn để kiểm tra chỉ Drone 1 có đối tác. Dùng Back để phục hồi cặp và bộ lọc drone.

### Nguồn và độ ưu tiên

| Nguồn | Dùng để quyết định |
|---|---|
| Checkout standalone `designs/prototypes/skytrack-mission-studio`, HEAD lúc khảo sát `504837a`, có chỉnh sửa cục bộ | Cấu trúc, đường dẫn, component, history, lệnh kiểm tra. Mọi đường dẫn đích dưới đây tính từ thư mục này |
| `~/Downloads/skytrack-desktop-source-1.2.69-20261229.zip`, tiền tố `skytrack-desktop-source-1.2.69/renderer/modules/` | Ngữ nghĩa so sánh và hành vi UI. Gọi `mission-report-v2/helper/compare/` là H, `mission-report-v2/view/mission-insight/compare/` là V trong bảng đối chiếu |
| `~/Downloads/compare-demo-data-malam/` | `README.md` mô tả kịch bản. Hai `report.json`, ảnh và metadata là đầu vào. `compare-expected.json` chỉ làm đáp án kiểm tra độc lập |
| [Hợp đồng Studio](../specs/README.md), [features](../specs/features.json), [ontology](../specs/ontology.json) | F045 điều hướng và Copy URL, F061 replay, F063 Media & Files, F064 tải JSON. Truy vết cả phụ thuộc ngược trước khi sửa |

Đây là phân tích tĩnh. Số mong đợi bên dưới lấy từ dữ liệu và logic đã đọc. Agent cần ghi riêng kết quả chạy thực tế.


## 8. Trình tự giao việc

Dùng bảng này để chia work item (WI). Mỗi dòng là một đầu ra có thể review riêng. Điều kiện tiên quyết là tất cả WI ở cột phụ thuộc đã COMPLETE trên revision còn hiệu lực. Chỉ Coordinator mở việc sau kiểm tra §12. Cổng G0–G6 và bằng chứng ở §13. Không được dùng thứ tự dòng thay cho đồ thị phụ thuộc.

| WI | Phụ thuộc | Phạm vi của Worker | Điều kiện bàn giao |
|---|---|---|---|
| P0 | — | Brain chốt phạm vi, Coordinator lập danh mục file, snapshot, hợp đồng và tiêu chí, Reviewer kiểm tính nhất quán | G0 khóa hai nhánh, API, fixture, quyền ghi và route UI R4 |
| C1 | P0 | Domain types chung, identity và DTO của catalog, giao diện đầu ra hai chế độ, fixture Ma Lam và Survey trong §11 | G1 có dữ liệu có thể đọc độc lập và kỳ vọng cố định |
| A2 | C1 | Domain extract, captures, assets, evidence, compare-runs, csv và kiểm tra riêng | G2A đạt D01–D12, §9.1 cả hai chiều |
| F2 | C1 | Domain đọc báo cáo từng drone, stats, mismatch, delta và kiểm tra riêng | G2F đạt M01–M09, không cần ảnh |
| C3 | A2, F2 | Dispatcher, catalog, loader, report context, adapter và toolbar, đăng ký cả hai bộ dữ liệu | G3 chạy đủ bốn hướng, đúng report, không fallback qua dữ liệu khác |
| C4 | C3 | Selection, report-table, URL, history, tabs, surface, khung Compare và selector | G4 chọn được từ hai lối vào, đổi nhánh, reload và Back đúng state |
| A5 | C4 | Summary tài sản, review, bộ lọc, CSV, route-map, photo-pair, world-comparison | G5A đủ §6–7, đối chứng từng ảnh |
| F5 | C4 | Drone filter, bảng chỉ số, warning, responsive và keyboard | G5F đạt phần panel của M10–M15 trên fixture Survey. G6 kiểm toàn luồng |
| I6 | A5, F5 | Worker tích hợp nối hai panel vào khung, đối chiếu spec, tài liệu, regression trên một snapshot | G6 nghiệm thu toàn luồng cả hai nhánh, Reviewer độc lập kiểm lại, Brain kết luận |

Cho phép A2 và F2 làm song song sau C1, A5 và F5 sau C4 nếu đường dẫn ghi, quyết định và bằng chứng tách biệt. C4 tạo điểm ghép có kiểu cho hai panel. G5 kiểm từng panel với dữ liệu thật qua harness cục bộ nếu chưa nối. G6 phải chạy lại qua route thật. Không để placeholder vào bàn giao cuối.

### Cách giới hạn phạm vi thay đổi

- Đưa Compare vào subtree C. Giữ page lo điều hướng và context. Đẩy tính toán sang domain, URL sang shared, định dạng và sự kiện sang feature. Tránh nối thêm hàng trăm dòng vào report-table hoặc report-data-adapter.
- Không chỉnh seed mission, storage, service terrain, playback chung, Prototype Hub, package UI hay release workflow để làm Ma Lam hiện được. Nếu cần sửa code dùng chung, ghi rõ consumer và kiểm tra hồi quy.
- Khi cần cô lập lỗi, có thể rút entry point Compare và registration Ma Lam và Survey cùng nhau, giữ các helper độc lập. Dọn compareRunId khi quay về tab mặc định. Dùng diff theo file của lần triển khai, không reset checkout dùng chung.


## 14. Ranh giới và đường mở rộng

| Khả năng Desktop | Cách xử lý trong kế hoạch này | Khi mở rộng |
|---|---|---|
| Capture pack theo world | Ma Lam có ảnh riêng cho cả hai run. Không tự gán pack khi report khác thiếu ảnh | Port resolveSide trong V/use-compare-data.ts. Tách danh tính run, thư mục ảnh, nguồn evidence, kiểm world và nhãn xuất xứ |
| LocalRunService và MissionReportService | Catalog tĩnh và đường dẫn tương đối phục vụ web | Thay loader bằng provider của Studio khi có nguồn report thực. Giữ ID trong URL, xử lý quyền truy cập và link hết hạn tại provider |
| Review lâu dài | Trong phiên report, CSV để mang kết quả ra ngoài | Cần Owner quyết định nơi lưu, người sửa, khóa id bền và quy tắc khi tính lại |



Giữ từng file tối đa 500 dòng. Khi tách thêm hoặc thay đổi route, cập nhật link, danh sách tài liệu trong checker và revision cùng lúc.
