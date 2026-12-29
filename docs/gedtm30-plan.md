# T-794 · Kế hoạch tích hợp GEDTM30 vào Mission Studio

## Codex Goal
Tích hợp vùng địa hình GEDTM30 vào Create Mission, World 2D trong worktree skytrack-mission-studio-gedtm30, nhánh codex/gedtm30-coverage từ e452e3a. Giữ nguyên main, World 3D và import hiện có. Hoàn thành khi Coordinator/Reviewer độc lập xác nhận toàn bộ tiêu chí trên cùng phiên bản. Không build, merge, push hoặc deploy.

## Phân quyền v3 · 29/12/2026
Owner yêu cầu Brain chỉ lập kế hoạch và nhận handback. Coordinator/Reviewer Luna High phân công, kiểm tra độc lập, chốt verdict và chịu trách nhiệm bằng chứng. Worker Luna High thực hiện mọi sửa đổi sản phẩm, kiểm thử và khắc phục. Không tự duyệt. Dùng lại worktree hiện tại, kiểm kê diff trước khi nhận phần đang làm dở. Hai lượt sửa không tiến triển thì chia nhỏ hoặc báo blocker. Không đổi model.

1. G0 · Coordinator đối chiếu baseline, hợp đồng API v2 và phạm vi ghi. Chỉ chạy các nhánh độc lập song song khi G0 COMPLETE.
2. W1 · scripts/terrain/ và tài liệu dịch vụ. Rasterio đọc window giới hạn từ nguồn cố định, kiểm tra CRS, decimetre, NoData, biên, timeout và cache theo phiên bản + vùng. Viết hướng dẫn cài đặt tái lập được. Test fixture và truy vấn thật.
3. W2 · src/features/library/create-wizard.tsx, create-wizard/ và worlds/world-origin-map-picker.tsx. Dùng skytrack-ui đã cài, skill và component map. Chọn tâm qua bản đồ, tìm kiếm hoặc tọa độ. Vòng tròn theo zoom, bán kính 500–5000 m, mặc định 2000 m. Chọn rõ nguồn. Khi lỗi cho thử lại hoặc chủ động bỏ terrain. Chặn Next nếu đang tải hoặc lựa chọn không còn hợp lệ. Back, đổi nguồn và hủy phải loại bỏ response cũ. Giữ credit và liên kết giấy phép.
4. W3 · Sau khi trống slot, Coordinator giao Luna tiếp nhận phần tích hợp đã có ngoài W1/W2, gồm vite.config.ts, database, workspace/use-library-projects, domain, scene, studio và tests/terrain-coverage.test.cjs. Kiểm tra proxy, IndexedDB, lưu ID trong library, khôi phục đúng origin, hiển thị ranh giới và cảnh báo vượt vùng. Đối chiếu ảnh hưởng tới import cũ. Không ghi đè phần W1/W2.
5. Khi W1–W3 COMPLETE, Reviewer kiểm tra diff, chạy xác minh độc lập, trả lỗi về đúng worker và kiểm lại phiên bản cuối.

## Hợp đồng v2
POST /api/terrain/prepare qua Vite tới 127.0.0.1:8794, JSON {lat,lng,radiusMeters}. Trả MissionTerrainLayer với center {lat,lon}, bbox [west,south,east,north], widthM bằng đường kính, gridSize tối đa 512, sourceFileName riêng cho vùng, sourceName GEDTM30 v20250611. elevationsM là độ chênh so với baseElevationM, hàng bắc trước. Lỗi trả HTTP non-2xx và {error}. Lưu lưới trước khi xác nhận sẵn sàng. Thiếu cache phải báo rõ.

## Quality gate bắt buộc
- STATIC · Kiểm tra typecheck, lint, diff, tính tương thích package, bằng chứng API và demo cho từng component theo skytrack-ui. Không chỉnh package.
- RUNTIME · Fixture, vùng thật và cache hit, đơn vị và hướng lưới, biên, NoData, lỗi nguồn. Kiểm thử hồi quy luồng cũ.
- SYSTEM · UI-QC-LIGHT trên Chromium qua Playwright. Kiểm tra map tiles, vòng tròn, radius, cancel/retry, chuyển nguồn, Back, Next, tạo mission, reload đúng tâm và dữ liệu, cảnh báo vượt vùng, import và 3D. Ghi bằng chứng theo từng tiêu chí. Không suy ra kết quả từ code.
- Reviewer chỉ chốt PASS khi đủ bằng chứng. FAIL hoặc NOT_RUN giữ mở. Handback gồm T-794, revision, worker, baseline, danh sách file, lệnh và kết quả, bằng chứng, lỗi tồn, bước tiếp theo. Lưu tại agents/task-work/T-794/ trong worktree. Không dùng phản hồi worker làm bằng chứng duy nhất.

## Nguồn và giới hạn
[Ho & Hengl (2025), GEDTM30](https://doi.org/10.5281/zenodo.15689805), [CC BY 4.0](https://creativecommons.org/licenses/by/4.0/). Cắt vùng, lấy mẫu lại và đổi sang mét. Chưa xác minh EPSG:3855 với datum nhiệm vụ. Chỉ dùng hỗ trợ thiết kế, không xác nhận an toàn bay. Chưa có cam kết quota hoặc SLA OpenGeoHub. Tách mở rộng vùng sau khi tạo, tile cache dùng chung và self-host khỏi đợt này.

## Khóa kiến trúc v3.1 · quyền quyết định của Brain
Bản này là hợp đồng bắt buộc cho mọi Worker và Reviewer. Brain sở hữu plan, kiến trúc, tiêu chí và xử lý sai lệch. Chỉ Owner được đổi phạm vi sản phẩm. Coordinator/Reviewer sở hữu quyết định PASS hoặc FAIL theo đúng tiêu chí. Không chuyển việc lập trình, kiểm thử hoặc sửa lỗi cho Brain.

| ID | Ranh giới phải giữ | Bằng chứng Reviewer phải đối chiếu |
| --- | --- | --- |
| A1 | Browser chỉ gọi API cùng origin. Service chỉ đọc nguồn GEDTM30 đã ghim. Không nhận URL từ user. | Request thực, kiểm tra đầu vào sai, lỗi upstream, timeout và cache hit |
| A2 | API v2 dùng tọa độ WGS84, mét, lưới bắc trước, cao độ cộng nền đúng một lần. Vùng tròn độc lập với bbox lưu trữ. | Fixture biết trước cao độ và vị trí, đối chiếu mẫu Cesium, kiểm tra đúng tâm và radius |
| A3 | Một nguồn terrain hoạt động. Chỉ phản hồi khớp lựa chọn hiện tại mới được ghi nhận. Không tự chuyển sang flat khi lỗi. | Chuyển nguồn, request đến muộn, cancel, retry, Back, bỏ terrain chủ động |
| A4 | IndexedDB giữ lưới, thư viện giữ ID. Mở lại không tải lại nguồn, không dịch origin hoặc geometry. | Kiểm tra payload lưu, reload, thiếu cache, vùng biên và ngoài vùng |
| A5 | World 2D dùng skytrack-ui đúng package đã cài. Giữ luồng import và 3D. | Component map, screenshot và hành vi thực tế, typecheck, lint, regression |

Mỗi handback ghi revision, ID áp dụng, bằng chứng thực tế và verdict từng dòng. G0 xác nhận hợp đồng trước khi viết. G1 kiểm tra từng phần độc lập. G2 kiểm tra tích hợp sau G1. G3 Reviewer chốt trên cùng diff đã kiểm tra. Sửa sau kiểm tra làm mất hiệu lực kết quả liên quan, phải kiểm tra lại. Không cho PASS có điều kiện. Không chuyển gate khi còn FAIL, BLOCKED hoặc NOT_RUN bắt buộc.

Nếu cần lệch hợp đồng, dừng phần phụ thuộc, ghi ID, lý do, tác động, phương án và bằng chứng rồi chuyển Brain. Chỉ triển khai thay đổi khi có revision mới được Brain chốt trong plan. Không tự đổi API, phạm vi, mô hình lưu trữ, package, công cụ kiểm tra hoặc bỏ tiêu chí để kịp tiến độ.

### A5 v3.2 · Thông báo lỗi bản đồ
Giữ nguyên hợp đồng thông báo của Library và kiểm thử library-announce-contract. W2 dùng cơ chế thông báo hiện có, kèm lỗi nội tuyến nhìn thấy được khi tile không tải. Tránh thêm vùng thông báo trùng. Reviewer xác minh lại trên diff cuối. Không hạ tiêu chí để vượt kiểm thử.
