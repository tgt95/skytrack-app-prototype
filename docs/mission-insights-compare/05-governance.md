# Phân quyền và điều kiện nghiệm thu

R4 · [Bắt đầu từ file chính](../mission-insights-compare-plan.md). File này chỉ có hiệu lực trong route của WI đã giao. Đọc kèm [quy trình UI](08-ui-review.md) khi có giao diện.

## 12. Cơ chế Brain, Coordinator, Reviewer và Worker

### 12.1. Quyền và trách nhiệm

Brain giữ mục tiêu, kiến trúc và quyết định tích hợp. Coordinator và Reviewer báo cáo riêng cho Brain. Coordinator điều phối Worker. Reviewer kiểm độc lập trên artifact do Coordinator xác định. Cả Worker lẫn Coordinator không tự duyệt sản phẩm do mình tạo. Brain giữ các quyết định sản phẩm thuộc Owner để Owner xử lý nếu thực sự phát sinh.

| Vai trò | Được làm | Không được làm | Đầu ra cần có |
|---|---|---|---|
| Brain | Khóa revision plan, bất biến kiến trúc, tiêu chí, quyết định kỹ thuật vượt phạm vi WI. Chấp nhận từng WI, chốt G0 và G6, xử lý xung đột | Không biến thiếu bằng chứng thành PASS, không thay Reviewer khi chính mình làm artifact | Baseline, quyết định thay đổi có lý do, chấp nhận hoặc trả lại tích hợp |
| Coordinator | Chia WI, kiểm dependency và API, cấp quyền ghi đường dẫn, lập hợp đồng, kiểm diff và bằng chứng, ghi task state, mở bước tiếp theo | Không sửa code thay Worker, không quyết định thay đổi phạm vi hoặc tự tạo kết luận review | Hợp đồng, Dispatch readiness, biên nhận, bảng gate, danh sách lỗi và trạng thái phụ thuộc |
| Reviewer | Chỉ đọc snapshot, kiểm kiến trúc và hành vi, đối chiếu expected độc lập, kiểm lại sau sửa | Không sửa artifact, không nhận lập luận hoặc kết luận mong muốn của người làm, không duyệt WI mình triển khai | Verdict gắn snapshot, bằng chứng cho từng tiêu chí, finding có vị trí và cách tái hiện |
| Worker | Ghi đúng file được cấp, thực hiện WI, tự kiểm, báo sai lệch và giao bằng chứng | Không sửa plan, gate, expected đã khóa, file dùng chung ngoài hợp đồng, không tự mở WI sau hay tự tuyên bố COMPLETE | Diff giới hạn, artifact, lệnh và đầu ra thực, hạng mục chưa chạy, rủi ro còn lại |

Nếu thiếu Reviewer độc lập, giữ cổng liên quan đóng và báo Brain. Có thể tiếp tục WI khác đủ điều kiện. Một người có thể triển khai nhiều WI nối tiếp nhưng không review chính phần mình đã làm. Coordinator chỉ ghi kết quả Reviewer có nguồn truy vết. Người duyệt G0 hoặc G1 phải độc lập với người soạn artifact đang duyệt.

### 12.2. Khóa kiến trúc từ G0

| ID | Bất biến | Cách Reviewer phát hiện sai lệch |
|---|---|---|
| AR1 | Domain thuần, shared URL thuần, feature sở hữu fetch và React, studio dùng public API của mission-insights | Xem import trực tiếp, re-export và phụ thuộc bắc cầu, chạy architecture guard. Chặn React, DOM, Electron, storage hoặc fetch trong domain |
| AR2 | Một dispatcher theo §10.1. Selection, tab và deep link cùng đi qua dispatcher | Theo call path từ hai entry đến dispatcher, kiểm hỗn hợp thiếu geo, kiểm đổi run trong lúc tải. Chặn guard ảnh toàn cục |
| AR3 | Identity theo snapshot run. Asset join thuộc từng run, drone join theo slot, kiểm mapping trước khi so | Đảo thứ tự execution, trùng tên ảnh, đổi primary trong editor, cùng tên model khác slot, kiểm M02/M06/M08 |
| AR4 | Expected độc lập, runtime chỉ đọc input, giữ nguyên thuật toán và ngưỡng | Xem dependency graph và diff fixture. Đổi object_id, thử D03–D09, thay một số đo trên bản sao. Chặn hardcode counts, delta hoặc ID kết quả |
| AR5 | Hai panel loại trừ nhau. Không gắn review tài sản cho fleet và không lọc drone cho assets | Kiểm DOM, network, handler tải file và lịch sử sau đổi nhánh. Ẩn bằng CSS trong khi vẫn fetch là lỗi |
| AR6 | Một nguồn URL và một lần push cho mỗi hành động. Mở report không thay mission | Kiểm depth, popstate, query cleanup, dữ liệu trước và sau, U02–U04, U11, M11–M12 |
| AR7 | Thành phần và token theo package cài đặt. Không đổi editor, package hoặc build config ngoài phạm vi | Đọc diff, đối chiếu package API, cả theme và viewport. Kiểm không thêm dependency chỉ để thay thành phần sẵn có |
| AR8 | Quyền ghi và bằng chứng gắn đúng revision | So file trước/sau gồm untracked, file sinh, rename và thay đổi đồng thời. Kiểm artifact được review khớp artifact tích hợp |

Các thay đổi ngưỡng, thuật toán, semantics của model thiếu, mapping drone, hợp đồng public, URL, dependency, nguồn dữ liệu và quyền sở hữu file đều phải đi qua §13.3 trước khi áp dụng. Worker tự quyết được cách đặt tên biến, tách helper nội bộ và chi tiết layout trong danh sách file và tiêu chí đã giao.

### 12.3. Chuẩn bị dispatch

Dùng [hợp đồng Worker](../../../../../_templates/worker-contract.md), [quy tắc delegation](../../../../../skills/agent-workspace/delegation.md), [orchestration](../../../../../skills/agent-workspace/orchestration.md) và [validation](../../../../../skills/agent-workspace/validation-review.md) của workspace. Với công việc UI dùng thêm [brief Stage 8](../../../../../.agents/skills/skytrack-product-ui-pipeline/references/stage-8-execution-brief.md) cho mọi WI giao triển khai UI. Đặt hợp đồng đã điền trong task gốc của lần triển khai hoặc một brief liên kết duy nhất. T-801 chỉ ghi việc lập plan.

1. Brain xác nhận phiên bản plan và giới hạn sản phẩm. Coordinator ghi HEAD repo con, diff có sẵn, file chưa track trong phạm vi, snapshot đầu vào và phiên bản fixture. Ghi dấu nhận dạng nội dung thực tế của file liên quan bằng digest hoặc bản sao có kiểm soát. HEAD đơn lẻ không đủ nếu checkout đang dirty.
2. Từ §8 lập allowlist file cụ thể cho từng WI, kể cả file mới và kiểm tra. Một writer cho mỗi đường dẫn tại một thời điểm. Không cấp quyền chung cho toàn `src/`. C1 sở hữu types chung và fixture, C3 sở hữu dispatcher, C4 sở hữu route và khung, I6 chỉ tiếp quản file chung sau khi các writer trước đã trả quyền. Chốt người chịu trách nhiệm cho từng file kiểm tra và bằng chứng.
3. Ghi task ID, WI, contract rev, config rev, snapshot, prerequisite receipts, role, mục tiêu, bước làm, expected, file bảo vệ, quyền tự quyết, điều kiện dừng và cách báo lỗi. Mặc định STANDARD, DEVELOPMENT, UI-QC-LIGHT với UI, NOT_APPLICABLE có lý do cho phần thuần domain. Không build trong giai đoạn này. Ghi đúng runtime, giới hạn retry và quyền công cụ thực tế. Không tự kích hoạt OVERNIGHT.
4. Coordinator chỉ ghi Dispatch readiness PASS khi đủ dependency COMPLETE, còn đúng revision, API đã đối chiếu, không xung đột writer, mỗi tiêu chí có cách kiểm và người duyệt riêng. Thiếu điều kiện ghi FAIL cùng nguyên nhân, sửa brief rồi kiểm lại. PASS ở đây chỉ cho phép bắt đầu làm việc.
5. Lúc giao việc, giữ prompt cuối, mã Run/Task/Dispatch và biên nhận từ runtime khi có. Với Orca xác minh caller, route, owning run và dùng end-turn/wake theo hướng dẫn workspace. Không tạo ID giả hoặc chạy lại một dispatch chưa biết còn sống hay không.
6. Worker kiểm lại snapshot trước khi ghi. Nếu lệch, dừng phần bị ảnh hưởng và trả WI, file, dữ kiện cũ/mới cho Coordinator. Khi giao lại, báo diff, evidence từng tiêu chí và phần chưa chạy. Coordinator đối chiếu thật rồi gửi Reviewer bản sạch gồm artifact, yêu cầu và bằng chứng quan sát, không kèm lập luận của Worker.

<a id="handoffs"></a>

### 12.4. Khóa hai chiều tại mọi lần bàn giao

Áp dụng cho P0, C1, A2, F2, C3, C4, A5, F5 và I6. Bốn vai trò do bốn định danh runtime riêng đảm nhiệm. Brain giao mục tiêu và giữ quyền quyết định kiến trúc. Coordinator điều phối. Reviewer độc lập. Worker là maker trong hồ sơ. Với P0, Worker lập bản đối chiếu kiến trúc và ranh giới theo yêu cầu Brain. Các xác nhận này do agent thực hiện trong phạm vi đã giao, không yêu cầu Owner bấm duyệt từng bước.

**Quy tắc chung**. Bên giao chịu trách nhiệm về đầu ra. Bên nhận kiểm tra và có quyền từ chối trước khi nhận trách nhiệm. Chỉ SUBMITTED chưa cho phép chuyển bước. ACCEPTED chỉ xác nhận nội dung tại đúng điểm bàn giao. Không ai được xác nhận thay đối tác, dùng im lặng làm đồng ý hay bỏ qua một điểm vì đã có kết luận của cấp trên.

| Mã | Bên giao | Bên nhận | Bằng chứng bên nhận phải kiểm trước khi xác nhận | Nếu không đạt |
|---|---|---|---|---|
| H01 | Brain | Coordinator | Đọc scope, đối chiếu mục tiêu, phụ thuộc, giới hạn quyền và khả năng chia file. Mỗi tiêu chí có nơi kiểm | Trả Brain sửa phạm vi, chưa giao Worker |
| H02 | Brain | Reviewer | Từ cùng scope, lập chuẩn kiểm độc lập. Nêu ít nhất một phản ví dụ có thể khiến WI thất bại và nguồn đối chứng | Trả Brain nếu yêu cầu mơ hồ, thiếu căn cứ hoặc không thể quan sát |
| H03 | Coordinator | Reviewer | So contract với H02, kiểm thứ tự, allowlist, artifact, mức kiểm và phần UI-A áp dụng. Chặn tiêu chí bị lược hoặc hạ mức | Trả Coordinator sửa brief, chưa cấp quyền ghi |
| H04 | Coordinator | Worker | Worker đọc lại nguồn, xác nhận scope, version, đường dẫn, đầu ra, tiêu chí và điều kiện dừng. Có thể từ chối khi API hoặc input khác brief | Đóng quyền ghi cho đến khi open hợp lệ |
| H05 | Worker | Coordinator | Nhận diff và snapshot, xác minh file ngoài phạm vi, bằng chứng tự kiểm, lỗi chưa xử lý. Thu hồi quyền ghi khi bàn giao | Trả Worker nếu thiếu file hoặc sai phạm vi. Không gửi snapshot chưa ổn định đi review |
| H06 | Worker qua Coordinator | Reviewer | Đối chiếu đúng diff H05 và snapshot đã khóa với H02. Chỉ nhận artifact, tiêu chí và bằng chứng kiểm chứng được. Không nhận lập luận của Worker | Từ chối snapshot sai. Nhận đúng snapshot chỉ cho phép bắt đầu review |
| H07 | Reviewer | Coordinator | Kiểm verdict, vị trí, cách tái hiện, bằng chứng từng tiêu chí và disposition. Reviewer đồng thời cho Brain đọc bản gốc, không qua bản tóm tắt thay thế | Nếu lỗi sản phẩm thì trả Worker. Nếu kết luận thiếu căn cứ thì trả Reviewer. Coordinator không sửa verdict |
| H08 | Coordinator | Brain | So gói validation với verdict gốc H07, đối chiếu scope H01 và chuẩn H02, kiểm snapshot, dependency, thu hồi và xung đột giữa các nhánh | Trả đúng bên thiếu bằng chứng. Brain không được tự ghi PASS thay Reviewer |
| H09 | Brain | Coordinator | Kiểm quyết định Brain trên đúng WI, attempt và snapshot. Đối chiếu lại Reviewer PASS, phạm vi đã khóa và không có thay đổi mới | Từ chối chốt sai phiên bản, giữ đóng mọi WI phụ thuộc |

**Trình tự**. Thực hiện H01–H04 khi chuẩn bị công việc. Worker chỉ tiếp nhận brief ở chế độ đọc trước open. Coordinator kiểm readiness và UI-A nếu áp dụng rồi chạy open trước khi cấp quyền ghi. Sau H05, mọi sửa đổi phải tạo attempt mới. Reviewer kiểm độc lập giữa H06 và H07. Chỉ sau H09 mới chạy close. Coordinator ghi COMPLETE khi close và toàn bộ §13 đạt. Các WI độc lập có thể thực hiện song song bằng chuỗi riêng.

**Khi một bên từ chối**. Ghi REJECTED với mã H, lý do, tiêu chí, bằng chứng và bên phải sửa vào task. Giữ cả phản hồi âm. Không biến việc nhận thông báo lỗi thành ACCEPTED cho gate. Nếu chỉ thiếu thông tin trước khi khóa hồ sơ, bổ sung và giao lại từ điểm lỗi. Nếu đã thay artifact, contract, người phụ trách hoặc receipt đã khóa, tạo attempt mới, phát hành lại chuỗi xác nhận và áp dụng §13.3. Cho phép trích dẫn bằng chứng còn hiệu lực, không sao chép xác nhận cũ. Nếu bất đồng kéo dài, Brain xử lý phạm vi theo thẩm quyền, Reviewer vẫn phải kiểm lại. Thiếu một vai trò thì dừng riêng chuỗi bị ảnh hưởng.

### 12.5. Cách ghi hồ sơ cho checker

Mỗi mã H có hai file JSON riêng. Bên giao ghi offer, bên nhận ghi accept sau khi kiểm. Nếu vai trò chỉ đọc, dùng bản trả lời gốc qua runtime. Coordinator lưu nguyên văn JSON và định danh nguồn, không tự viết thay. Mỗi bên đối chiếu danh tính thực và đường dẫn bằng chứng trong task gốc. Worker không được sửa file của bên nhận. Đặt các file trong thư mục bằng chứng riêng, ngoài snapshot sản phẩm.

- Trong open.json, thêm `handoffs` chứa H01 tới H04. Mỗi khóa H có `offer` và `accept` là hai tham chiếu dạng path, sha256 theo file chính. Khi tạo close.json giữ nguyên handoffs. Thêm object `returns` cho H05 tới H09 theo cùng cấu trúc. Không đưa returns vào open.
- Lệnh route trả về links theo thứ tự. Mỗi dòng gồm vai trò giao, vai trò nhận và tên trường chứng cứ. H01–02 dùng scope, H03–04 dùng contract, H05–06 dùng diff, H07 dùng review, H08 dùng validation, H09 dùng brainAcceptance. Chứng cứ này phải tồn tại trước khi bên giao gửi. Không cho chứng cứ chứa digest của chính biên nhận đang được tạo.
- Trong từng file JSON ghi các trường `id, task, wi, revision, attempt, contractRev, configRev` khớp hồ sơ, id là mã H. `subject` là sha256 của chứng cứ tương ứng. `snapshot` là scope.sha256 ở H01–04 và định danh nội dung sản phẩm đã khóa ở H05–09.
- `actor` là định danh thực của bên ghi, `peer` là bên kia. Hai trường đổi vai giữa offer và accept. `decision` lần lượt là SUBMITTED và ACCEPTED. `origin` dẫn đến nguồn runtime độc lập, `observation` ghi kết quả kiểm có thể đối chiếu, chỉ rõ file hoặc tiêu chí. Không dùng câu chung chung như “đã đọc”.
- `previous` dùng JSON null cho H01.offer. Mọi accept trỏ tới sha256 của offer cùng mã. Mọi offer sau H01 trỏ tới sha256 của accept ngay trước, kể cả H05 nối H04. Như vậy thay một bản ghi sẽ làm chuỗi sau không còn hợp lệ. Dùng digest để liên kết, không chuyển nội dung lập luận nội bộ của maker sang Reviewer.
- Checker từ chối thiếu cặp, sai vai, trùng định danh, sai thứ tự, khác snapshot, file đổi nội dung hoặc dùng lại một bản ghi. Việc đối chiếu nguồn runtime, quyền ghi thực tế và tính đúng của nhận xét thuộc bên nhận và Coordinator. Chuỗi digest không xác thực người ký. Khi runtime không hỗ trợ phân quyền, ghi rõ giới hạn này tại G0.

Ví dụ với F2, nếu Coordinator bỏ ca mixed S/A để rút ngắn thời gian, Reviewer trả H03 vì thiếu M05. Nếu đủ brief nhưng dispatcher loại S do thiếu ảnh, Reviewer trả finding tại H07 của C3. Nếu code đã đúng mà Brain nhận snapshot cũ, Coordinator từ chối H09. Trong cả ba trường hợp, C4 chưa được bắt đầu.

## 13. Quality gate và cơ chế trả lại việc

### 13.1. Điều kiện mở từng cổng

Mọi gate bắt đầu đóng. Coordinator ghi trạng thái tiến độ tách biệt với verdict. Mỗi gate cần kết quả kiểm tra trực tiếp, xác nhận phạm vi của Coordinator và review độc lập trên cùng snapshot. Mọi WI cần Brain xác nhận cả kết quả kiểm tra lẫn kết luận độc lập ở H08–H09. WI có UI phải đạt thêm điều kiện theo 08-ui-review.md. Điểm kiểm trước khi viết code nằm trước thao tác ghi đầu tiên, kể cả khi giao lại. Review một lần có thể bao phủ nhiều tiêu chí trong cùng gate nếu ghi rõ kết quả từng tiêu chí.

| Gate / WI | Bằng chứng tối thiểu | Reviewer kiểm lại độc lập | Phần bị khóa khi chưa đạt |
|---|---|---|---|
| G0 / P0 | Revision 4, AR1–8, scope, sơ đồ phụ thuộc, nguồn ZIP và repo, ownership, lệnh và tiêu chí | Có cả hai hướng mixed, đủ quyền và công cụ, không mâu thuẫn giữa brief với plan | Toàn bộ triển khai |
| G1 / C1 | Types dùng chung, descriptor của 5 run, fixture, bảng expected, diff file và phiên bản | Đọc JSON gốc, tính tay một cặp ảnh Ma Lam, sáu delta Survey, kiểm model mismatch và nguồn của từng số | A2, F2 và phần phụ thuộc |
| G2A / A2 | Kết quả D01–D12, 90 pair, 5 mã Missing, đảo chiều 5 New, 25 Kept, CSV mẫu | Chạy lại biên 2/3/5 m, chọn SIGN-02 và POLE-01, đổi object_id, kiểm AR1/3/4 | C3. F2 độc lập vẫn được làm |
| G2F / F2 | Kết quả M01–M09, snapshot hàng theo slot và bảng delta | Đảo execution, thiếu slot, khác model, run đơn không có ảnh, phân biệt 0 và null. Kiểm AR1/3/4 | C3. A2 độc lập vẫn được làm |
| G3 / C3 | Trace loader và dispatcher cho 4 hướng §10.1, lỗi HTTP, sai ID, ảnh trùng tên, event tới muộn | Gọi cùng API bằng raw chưa qua UI. S với A phải ready fleet. A với B không cần geo. Profile editor không ảnh hưởng kết quả | C4 |
| G4 / C4 | Phần route của U01–U04, URL có filter, hình hoặc log history khi chọn run, Back/Forward và reload | Mở link trực tiếp, so depth, kiểm UI selector, switch kind, cleanup và lỗi. Chỉ kiểm khung và route ở đây, kết quả panel đầy đủ kiểm ở G6 | A5 và F5 |
| G5A / A5 | U05–U09, ảnh năm tài sản, trạng thái thiếu chứng cứ, CSV parse được, kiểm keyboard và viewport | Chọn marker ẩn, zoom ảnh 0008 và 0024, kiểm ghost, toggle review, export khi lọc | I6. F5 độc lập vẫn được làm |
| G5F / F5 | M10–M15, ảnh và nội dung bảng, model warning, null, filter và tải JSON | Kiểm từng slot với A/B/S và số thay đổi khi đảo chiều. Nếu harness chưa có route, giữ ca qua route ở G6 và ghi rõ phần đã kiểm ở mức panel | I6. A5 độc lập vẫn được làm |
| G6 / I6 | Diff tích hợp và snapshot cuối, AR1–8, §9.1, D01–12, U01–13, M01–15, lệnh §9.4, danh sách finding và xử lý | Chạy lại luồng thật list đến review và CSV, list đến fleet, cặp hỗn hợp hai chiều, reload, đổi mode qua history, regression Leeville, kiểm bản cuối đúng artifact | Brain chưa thể kết luận COMPLETE |

G4 kiểm state điều hướng và dữ liệu của khung qua điểm ghép. G5 kiểm phần panel của các ca liên quan. Trong ma trận bằng chứng tách rõ từng quan sát cấp panel và cấp route. Không đánh dấu toàn bộ U hoặc M là PASS nhờ harness cô lập. G6 phải có đủ kết quả cho 40 ca đánh số và đối chứng §9.1. Không yêu cầu build production để mở các gate phát triển.

### 13.2. Chốt bằng chứng trước khi chuyển bước

Dùng task gốc làm nơi ghi trạng thái và DASHBOARD làm chỉ mục. Đặt bằng chứng dưới `agents/task-work/<Record-ID>/<WI>/<attempt>/`. Mỗi lần sửa dùng attempt mới. Coordinator giữ receipt liên kết từ task, ghi riêng nơi lưu diff, danh sách file và mã nhận dạng nội dung, log kiểm, capture khi cần, kết luận review và quyết định Brain. Không ghi token hay dữ liệu nhạy cảm. Bảng dưới là mẫu trống, không phải kết quả thực thi.

| Trường receipt | Nội dung cần ghi |
|---|---|
| Identity | Record ID, WI, gate, attempt, maker, reviewer, coordinator, runtime receipt |
| Baseline | planRev, contractRev, configRev, phiên bản nguồn, fixture, API chung và receipt của dependency |
| Scope | input snapshot, allowlist, diff thực kể cả file mới, output snapshot, thời điểm thu bằng chứng |
| Evidence | criterion ID, mức STATIC/RUNTIME/SYSTEM, lệnh hoặc thao tác, expected, actual, kết quả và đường dẫn |
| Review | reviewed snapshot, verdict, mã finding, severity, vị trí, cách tái hiện, disposition, bằng chứng kiểm lại |
| Release gate | quyết định mở bước của Coordinator, xác nhận Brain cho WI này, danh sách WI được phép bắt đầu, thời điểm |

Coordinator áp dụng phép kiểm sau khi nhận handback và ngay trước khi dispatch bước sau. Nếu có công cụ tự động hóa, đặt phép kiểm trong phần điều phối do Coordinator kiểm soát, ngoài mã sản phẩm và ngoài quyền sửa của Worker. Thiếu công cụ thì ghi từng điều kiện và dẫn chứng trong task. Tài liệu này định nghĩa quy trình, không tự cấp quyền hệ thống hay cài CI.

```text
canDispatch(wi) =
  required routes and current plan revision bound to contract
  AND readiness(wi, currentContract) == PASS
  AND every prerequisite is COMPLETE with a current open gate
  AND current inputs match the contract snapshot
  AND write ownership has no overlap with live dispatches

canOpen(gate, attempt) =
  current route receipt verified for each role AND applicable UI gates passed
  AND actualWrites within allowedWrites
  AND inputRevision and dependencyReceipts are still current
  AND submittedSnapshot == checkedSnapshot == reviewedSnapshot == currentScopedSnapshot
  AND evidence covers every required criterion at the required level
  AND every required check has passed
  AND reviewer is independent of maker
  AND reviewerVerdict == PASS
  AND no finding lacks a disposition
  AND no required criterion is blocked
  AND coordinator verified artifacts and recorded receipt
  AND H01–H09 accepted on the same attempt AND Brain accepted this snapshot
```

Nếu thiếu trường hoặc bằng chứng không mở được, điều kiện là false. Không tự dùng PASS mặc định. Chỉ các tiêu chí trong hợp đồng hiện hành mới quyết định gate. Mọi thay đổi tiêu chí cần revision mới có truy vết. Khi gate mở, Coordinator mới đánh dấu WI COMPLETE và xét readiness cho WI phụ thuộc. COMPLETE của một nhánh chưa đủ cho cổng hội tụ.

G0 ghi riêng file điểm ghép được phép thay đổi ở I6 và phần API phải giữ. Khi I6 nối hai panel theo hợp đồng, so diff với snapshot C4 và kiểm lại G4 trên bản tích hợp trước khi mở G6. Thay đổi đã dự kiến tại điểm ghép không tự làm mất hiệu lực hai panel nếu API và đầu vào không đổi. Nếu đổi hợp đồng, áp dụng §13.3. Lưu dấu nhận dạng nội dung theo phạm vi WI, không tính log hay receipt do chính gate sinh vào snapshot code.

### 13.3. Xử lý lệch plan, lỗi review và thay đổi giữa phiên

1. **Phát hiện**. Worker, Coordinator hoặc Reviewer nêu mã WI, AR hoặc tiêu chí, snapshot, vị trí, hành vi quan sát và ảnh hưởng. Reviewer dùng severity BLOCKER, HIGH, MEDIUM, LOW hoặc INFO. Không gửi chỉ một kết luận “ổn”.
2. **Khóa phần phụ thuộc**. Coordinator giữ gate đóng nếu verdict CONCERNS, BLOCKER hoặc SKIPPED-ERROR. FAIL của một kiểm tra bắt buộc hay NOT_RUN ở mức bắt buộc cũng không mở cổng. Trả BLOCKER về Worker. Với CONCERNS ghi cách xử lý từng finding, Reviewer kết luận lại. Với SKIPPED-ERROR khôi phục đúng quy trình hoặc ghi blocker nếu không thể kiểm tra.
3. **Phân loại thay đổi**. Sửa lỗi trong allowlist và hợp đồng hiện hành thì Worker sửa đúng WI. Nếu cần đổi API, tiêu chí, thuật toán, mapping, package hoặc quyền ghi, dừng thao tác đó. Coordinator gửi Brain mô tả trước/sau, lý do, phương án giữ nguyên, WI bị ảnh hưởng, cách kiểm lại và phương án hoàn tác. Chỉ chuyển Owner khi thay đổi thuộc quyền Owner. Không tự hạ tiêu chí theo code đã viết.
4. **Cập nhật revision**. Brain giữ nguyên hoặc thay đổi quyết định kỹ thuật trong thẩm quyền. Coordinator ghi revision mới, phạm vi áp dụng, giao lại hợp đồng, yêu cầu Worker xác nhận trước thao tác tiếp theo. Nếu thay bất biến kiến trúc, duyệt lại phần G0 liên quan. Không sửa lịch sử biên nhận cũ.
5. **Thu hồi theo phụ thuộc**. Khi nội dung đã duyệt thay đổi, đánh dấu receipt cũ hết hiệu lực cho phạm vi bị thay. Đóng gate đó và các gate phụ thuộc bắc cầu. Tạm dừng thao tác phụ thuộc đang chạy, giữ công việc chưa bàn giao. WI độc lập có thể tiếp tục nếu chứng minh được đầu vào và quyền ghi không đổi. Không dùng mỗi commit SHA để kết luận diff sạch.
6. **Kiểm lại**. Worker giao attempt mới, ghi thay đổi so với attempt trước. Coordinator so diff và chạy lại kiểm tra bắt buộc bị ảnh hưởng. Reviewer xem snapshot mới, kiểm finding cũ và regression liên quan. Nếu không tái hiện được finding, ghi lý do và bằng chứng. Không dùng ảnh hoặc verdict cũ để chứng minh phần vừa sửa.
7. **Kết thúc**. G6 cần Brain đọc bảng trace từ yêu cầu đến WI, gate, evidence, reviewer verdict và disposition. Bàn giao revision cuối, danh sách path, kết quả thực, giới hạn còn lại và cách mở hai cặp. Không suy ra quyền commit, deploy hay release từ việc gate phát triển đã mở.

### 13.4. Tình huống buộc phải chặn

| Tình huống | Quyết định của Coordinator |
|---|---|
| A2 thay expected để khớp số mới | Đóng G2A, đối chiếu bản G1. Không chấp nhận thay đổi ngoài quyền ghi. Nếu dữ kiện G1 thực sự sai, mở yêu cầu sửa G1 và xét lại hai nhánh |
| F2 đổi DTO chung để thêm cờ hasExecution | Dừng thay đổi file chung, chuyển Brain. Nếu API thay đổi, cập nhật C1 và khóa lại các consumer bị ảnh hưởng |
| C3 loại mọi run thiếu ảnh trước khi đọc roster | G3 không đạt AR2 dù Ma Lam đúng. Yêu cầu bằng chứng S với A ở cả hai chiều |
| Reviewer đã duyệt F5 rồi Worker sửa format delta | G5F hết hiệu lực, I6 chưa mở. Kiểm lại delta và snapshot F5, giữ G5A nếu độc lập |
| Hai nhánh riêng PASS nhưng route tích hợp còn Export list trong fleet | Giữ G6 đóng theo AR5. Truy nguyên file ghép hay panel để trả đúng WI, kiểm lại trên route |
| Worker báo xong nhưng thiếu file mới trong diff, browser không mở hoặc không có Reviewer | Ghi đúng phần NOT_RUN hoặc thiếu chứng cứ. Không dùng báo cáo miệng, snapshot lệch hoặc self-review thay bằng chứng |
| Có sửa đổi từ phiên khác trong file đang làm | Giữ nguyên sửa đổi đó, so với snapshot trước, khóa quyền ghi bị trùng và cập nhật hợp đồng. Không reset hoặc xóa thay đổi của người khác |
