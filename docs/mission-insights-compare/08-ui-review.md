# Quy trình UI từ brief đến nghiệm thu độc lập

R4 · [Điểm vào](../mission-insights-compare-plan.md) · [Phân quyền](05-governance.md) · [Thiết kế](06-ui-design.md) · [API](07-ui-components.md)

## 1. Nguồn có thẩm quyền

- [Pipeline](../../../../../.agents/skills/skytrack-product-ui-pipeline/SKILL.md), [stage contract](../../../../../.agents/skills/skytrack-product-ui-pipeline/references/pipeline-stages.agent.md), [Stage 8 extension](../../../../../.agents/skills/skytrack-product-ui-pipeline/references/stage-8-execution-brief.md). Workspace quyết định thứ tự và phạm vi kiểm.
- [Package AGENTS](../../../../components/skytrack-ui/AGENTS.md), [skill skytrack-ui](../../../../components/skytrack-ui/skills/skytrack-ui/SKILL.md), [router](../../../../components/skytrack-ui/skills/skytrack-ui/references/README.md), [implementation gates](../../../../components/skytrack-ui/skills/skytrack-ui/references/implementation-gates.md), [UI rules](../../../../components/skytrack-ui/skills/skytrack-ui/references/UI_RULES.md). Package quyết định API, token và căn cứ fallback. Bản cài thực tế quyết định khả năng dùng.
- Dưới references của package, dùng implementation.md theo mục cần, knowledge/PATTERN_ROUTING.md, knowledge/patterns/filtering.md và empty-states, knowledge/research/REPORT_UX_GUIDELINES.md, knowledge/page-compositions.md, knowledge/COMPONENT_ROUTING.md và guide của component liên quan. Đọc AGENT_GUIDE theo heading cần thiết. Không tự tạo read log khi DEBUG không đúng chuỗi true.

## 2. Liên kết stage với gate

| Stage | Người chịu trách nhiệm | Điều kiện ra và vị trí khóa |
|---|---|---|
| 0 | Brain | G0 ghi phân loại new UI trong route có sẵn, phạm vi single, fleet và mixed, độ phức tạp nhiều tương tác, căn cứ chọn route theo pipeline, người giữ quyết định |
| 1–2 | Coordinator | G0 ghi nguồn route, local instructions, phiên bản app/package, ownership và thay đổi đang có. Xác định API và evidence nào còn dùng được |
| 3 | Brain | Trước ghi UI, chuyển V01–09 thành IA-OUTLINE.md có main, Heading inventory, navigation, state, data, responsive và đường quay lại |
| 4–5 | Coordinator, Reviewer đối chiếu | Mở rộng N01–30 thành COMPONENT-COVERAGE-MAP.md cho phạm vi đang giao. Mỗi need có manifest, version, subpath, declaration, runtime, demo và quyết định. Kiểm nhu cầu lồng |
| 6 | Worker xác minh, Reviewer kiểm lại | styles.css resolve đúng một lần, font assets, token, hierarchy và ngoại lệ được ghi nhận |
| 7 | Coordinator | Chỉ chạy preflight nếu còn vấn đề nhất quán cụ thể mà checker kiểm được. Nếu bằng chứng đủ và còn đúng, ghi NOT_REQUIRED cùng lý do trong task. Không giả PASS. Quy tắc này theo pipeline workspace và implementation-gates.md |
| 8 | Worker | Chỉ ghi sau khi UI-A mở. Mỗi WI dùng chung hợp đồng gốc và phần UI §3, kiểm đúng allowlist. Trả diff và bằng chứng từng tiêu chí |
| 9 | Worker, Reviewer kiểm độc lập | UI-B kiểm source và render cùng revision. Đối chiếu N với code, DOM, ảnh và thao tác thực tại đúng cấp panel hoặc route |
| 10 | Coordinator, Reviewer kiểm báo cáo | UI-C tại G6. Chạy final audit cho thay đổi UI nhiều phần này. Kết quả checker, regression và review đều phải đạt |
| 11 | Brain | G6 ghi bản cuối, gate receipts, giới hạn và trạng thái. Không tự thực hiện release |

UI-A, UI-B và UI-C là các điều kiện con trong gate WI, không tạo task status riêng. P0 chốt thiết kế và mapping dự kiến. Các bước domain chưa viết UI không cần chờ kiểm render. Hoàn thành UI-A trước thao tác ghi UI đầu tiên của C3, C4, A5, F5 và I6. Khi WI sau tái dùng bằng chứng cùng phiên bản, kiểm lại phần thay đổi và ghi liên kết đến bản còn hiệu lực.

## 3. UI-A · Khóa trước khi viết

1. Coordinator điền một brief theo Stage 8 cho từng WI. Dùng bảng dưới và gắn chính xác symbol, file, version, callback, state owner, copy, hành vi disabled/error, vai trò DOM và quan sát bắt buộc. Vị trí chưa biết phải xác minh từ checkout. Không giao yêu cầu mơ hồ như “làm giống Overview”.
2. Worker phản hồi bằng kế hoạch thay đổi theo vùng, ví dụ “V01, N04–05, buildColumns của report-table, cột checkbox không có select all, giới hạn do selection helper, U01”. Reviewer kiểm đối chiếu độc lập route và component map với API, không nhận lập luận của Worker. Coordinator xác nhận đủ điều kiện trước khi cấp quyền ghi.
3. Nếu thiếu hàng map, sai export, thiếu demo tương thích, chưa rõ fallback hoặc lệch design revision, giữ WI đó đóng. Một gap có fallback đúng quy tắc và căn cứ rõ được xử lý theo CONCERN, không cần dừng cả dự án.

| WI | Vùng và nhu cầu tối thiểu | Owner của state và đầu ra |
|---|---|---|
| C3 | V02, V09. N01, N03, N24–27 | report context và toolbar. Baseline đúng nguồn, lỗi fetch, tải JSON, không rơi sang sample khác |
| C4 | V01–03, V09. N01–10, N24–28, N30 | SimulationReportTable giữ draft, Page giữ route, CompareTab nhận outcome. Phần khung có hai slot typed. Đổi cặp không sót state |
| A5 | V03–07, V09. N07, N09–20, N24–29 | Panel nhận result, callback review, state selectedKey và filter. Viewport giữ zoom. Tách file với C4, truyền action Export qua slot |
| F5 | V08, V09. N07, N21–26, N28, N30 | Filter nhận giá trị và callback URL từ khung. Metrics thuần. Không tự fetch hay tạo header thứ hai |
| I6 | V01–09. N01–30 và mọi dòng bổ sung | Nối slot, kiểm lại import, render đúng một nhánh. Hợp nhất evidence theo ID, không sửa panel đã khóa ngoài quyền ghi |

Cấu trúc bảng checker. Dùng header này trong file map riêng. Điền đủ đường dẫn cụ thể từ thư mục chạy checker. Không điền tên viết tắt hoặc placeholder vào bản giao.

```md
| # | Distinct UI need | Candidate component | Installed package | Declaration path | Runtime implementation path | Compatible demo path | Read log entries | Decision |
|---|---|---|---|---|---|---|---|---|
```

## 4. UI-B · Kiểm sau khi viết

Worker giao mỗi tiêu chí với mã V, mã N, file:line, điều kiện ban đầu, event, kết quả mong đợi, kết quả quan sát, ảnh/log và snapshot. Reviewer tự mở đúng snapshot, kiểm đường dẫn import, code và thao tác có thể tái hiện. Không chỉ đọc ảnh Worker gửi. Bằng chứng UI ghi browser/tool, viewport CSS px, theme, zoom và cặp run. Áp dụng quy tắc chọn browser, giới hạn khôi phục của workspace trước khi thao tác.

| Kiểm | Cách Reviewer tái hiện | Trả lại khi |
|---|---|---|
| R01 · V01 | Lọc, tick 02, đổi trang, tick 01, bỏ một lựa chọn ẩn rồi Cancel, chọn lại Confirm | Selection mất khi filter, có select all, Confirm cho ba dòng, mở sai baseline hoặc mất trang |
| R02 · V02–03 | Đi từ list và deep link, xem DOM main/h1, đổi tab, popstate, Copy URL, Clear | Trùng shell, tab bị che, dư query hoặc action sai cấp |
| R03 · V04 | So 5 hàng với 30 tổng, lọc hết, Show all, dùng bàn phím Confirm và Reject, xuất CSV | Filter chỉ đổi màu, số 0 biến mất, review đổi status, CSV chỉ có dòng đang thấy |
| R04 · V05–06 | Chọn SIGN-02, zoom cả hai ảnh, đổi sang POLE-05, gây lỗi một phía, chọn marker Kept | Sai nguồn, box lệch, zoom không reset, focus mất, marker và dòng khác nhau |
| R05 · V07 | Pan một world, tắt raw, chọn ghost phía phải, xem cả theme | Hai tâm không khớp, ghost bị tính thành detection, overlay che nội dung |
| R06 · V08 | A/B, B/A và S/A, chọn Drone 2 rồi reload, kiểm bảng bằng keyboard | Dấu delta sai, đổi model vẫn có delta, No result thành số 0, header thiếu slot hoặc còn Export list |
| R07 · V09 | JSON 404, file ảnh lỗi, dữ liệu rỗng, filter rỗng, đổi run lúc pending | Trạng thái nhầm nhau, Retry làm mất cặp, response cũ ghi đè |
| R08 · toàn route | Kiểm 1440, 1024, 390, theme sáng/tối, zoom 200%, keyboard, popup, focus return, computed style | Tràn trang, popup cắt, chữ đè, cột Change không tới được, sai font/token/radius hoặc icon thiếu tên |

Ghi R theo phạm vi của WI. Với C4 chỉ quan sát khung, A5/F5 kiểm panel, I6 chạy R01–08 qua route. Tại I6 lưu đủ ảnh assets và fleet ở ba chiều rộng, có ví dụ mỗi nhánh trong cả hai theme, ảnh state lỗi và tình huống cần thấy chi tiết. Kiểm scrollWidth của page so với clientWidth và tách khỏi vùng cuộn cục bộ. Với mỗi lỗi ghi ảnh vùng trước/sau sửa cùng điều kiện, không dùng ảnh cũ làm bằng chứng cho code mới.

Tạo IMPLEMENTATION-RECONCILIATION.md có main, heading và phần sau. Mọi coverage row cần ít nhất một file:line thực và DOM evidence. Với nhánh loại trừ nhau, ghi cả cách kích hoạt nhánh.

```md
## Component map reconciliation

| Coverage row | UI need | Implemented with | Source location | DOM evidence |
|---|---|---|---|---|
```

## 5. UI-C · Final audit và khóa bàn giao

Từ root Studio dùng checker ở `../../components/skytrack-ui/skills/skytrack-ui/references/scripts/audit-ui-handoff.mjs`. Đọc version hiện tại trước khi tạo evidence. Các flag sau là tham số cho cùng một invocation. Đường dẫn evidence trỏ vào attempt tích hợp do Coordinator quản lý, không dùng output của lần trước.

| Tham số | Giá trị |
|---|---|
| --stage, --source-root, --require-main | final, phạm vi source route thực có entry stylesheet, shell chứa main, code Compare và consumer, bật require-main |
| --ia, --coverage | IA-OUTLINE.md và COMPONENT-COVERAGE-MAP.md đã khóa |
| --package-tarball | vendor/skytrack-ui-0.1.9.tgz khi còn đúng bản pin |
| --gate-record | PREFLIGHT-GATE-RESULT.md nếu Stage 7 đã chạy. Nếu NOT_REQUIRED, thay bằng --preflight-not-required và --preflight-not-required-reason với lý do đã ghi |
| --reconciliation, --typography, --component-typography | IMPLEMENTATION-RECONCILIATION.md, TYPOGRAPHY-AUDIT.md, COMPONENT-TYPOGRAPHY-AUDIT.md |
| --semantic-colors, --radius-audit | SEMANTIC-COLOR-AUDIT.md và RADIUS-AUDIT.md |
| --content-audit, --interaction-audit | CONTENT-AUDIT.md và INTERACTION-AUDIT.md |
| --report | Báo cáo handoff đã điền trước khi chạy. Lưu stdout, stderr và exit code tách khỏi báo cáo |
| --read-log | Chỉ khi DEBUG=true theo đúng quy trình package |

Kiểm source-root từ G0. Checker đếm main tĩnh. Nếu quét cả SPA lẫn route ngoài phạm vi gây sai kết quả, ghi nguyên lỗi, xác định phạm vi phù hợp có thể tái tạo từ danh sách đường dẫn và snapshot gốc. Không sửa checker, cắt bỏ file liên quan, chèn main giả hoặc bỏ flag để lấy PASS. Nếu chưa có cách phản ánh đúng route, trả Brain xử lý sai khác công cụ, ghi giới hạn và giữ cổng liên quan đóng.

G6 chỉ mở khi đạt checker áp dụng, R01–08, AR1–8, ma trận §9 và §11, diff đúng quyền ghi, mọi finding có disposition và Reviewer trả PASS trên snapshot cuối. Coordinator đối chiếu tính hợp lệ của receipt. Brain kết luận sau cùng. Khi có chỉnh sửa sau review, dùng §13.3 trong [governance](05-governance.md).
