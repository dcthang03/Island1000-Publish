# DEVICE-01 · Desktop Exclusive Access

## Chính sách sản phẩm

Diary Island và Island Engine áp dụng **Desktop Only / PC First**. Người chơi dùng Windows, macOS hoặc Linux trên máy tính. Điện thoại và tablet chỉ nhận lời mời quay lại bằng máy tính. Không có nút bỏ qua, tùy chọn ICC, điều khiển cảm ứng mới hoặc giao diện gameplay di động mới. Chính sách chỉ áp dụng cho vùng game của [Diary Island](https://diary.rivebase.com/).

## Luồng khởi động

1. Các tài liệu HTML chỉ nạp hai script thường theo thứ tự `js/device-access.js`, `js/device-entry.js`. Trình duyệt giữ các tham chiếu CSS và script game, cả canvas, bảng điều khiển, login và HUD trong `template#gameplay` chưa kích hoạt. Trình dựng Pages đặt cả manifest và release checker vào bên trong template.
2. `IslandDeviceAccess.signals` thu thập User Agent, platform, Client Hints mobile và platform nếu có, maxTouchPoints, pointer, hover, any-pointer và any-hover. Hàm thuần `classify` và `allows` có thể thử bằng dữ liệu cố định. `admit` kiểm tra thêm formFactors khi thiết bị cảm ứng có thể được phép và trình duyệt hỗ trợ, chờ tối đa 180 ms. Khi trình duyệt từ chối thông tin bổ sung, dùng dấu hiệu sẵn có. Xem [tài liệu Client Hints của MDN](https://developer.mozilla.org/en-US/docs/Web/API/NavigatorUAData/getHighEntropyValues).
3. Dấu hiệu điện thoại, Android, iOS hoặc tablet được ưu tiên. MacIntel hoặc Macintosh hỗ trợ nhiều điểm chạm giúp nhận diện iPadOS báo mình là Mac, kể cả có bàn phím. Trường hợp Linux chỉ có cảm ứng đa điểm, con trỏ thô, không hover và không thấy thiết bị trỏ chính xác được coi là có thể đang dùng Android Desktop Mode. Máy Windows cảm ứng và laptop Linux có chuột hoặc bàn di không bị chặn vì số điểm chạm. Không xét kích thước cửa sổ. Nền tảng không xác định mặc định nhận lời mời.
4. Trên điện thoại và tablet, chỉ kích hoạt CSS trang mời cùng hai WebP và phông chữ cục bộ. Bộ câu chữ nhỏ độc lập trong `device-entry.js` chọn tiếng Việt khi ngôn ngữ chính của trình duyệt là vi hoặc vi-*, còn lại là tiếng Anh. Không đọc hoặc ghi tùy chọn ngôn ngữ của game. Có safe area, hỗ trợ chiều dọc và ngang, tắt hiệu ứng khi yêu cầu giảm chuyển động.
5. Trên PC, game nạp trước script song song sau khi được phép, chờ CSS và thực thi script theo thứ tự cũ. Giữ các thuộc tính, kể cả phiên bản audio. Sau khi tải xong phát sự kiện `island:ready` cho localization và release checker vì DOMContentLoaded có thể đã chạy. PC không tải ảnh của trang mời.

## Đường dẫn và phiên đăng nhập

| Đường dẫn | Hành vi sau kiểm tra trên máy tính |
|---|---|
| `/`, `/index.html` và mọi query/hash | Mở game chính, kể cả mode=local, mode=supabase, build, liên kết lưu và callback tại gốc. |
| `/demo.html` | Đảo mẫu. |
| `/catalog.html` | Mở thư viện qua build=library. Với mode=local tiếp tục dùng trình xem cục bộ. |
| `/login/`, `/register/` | Về trang chính, đặt entry tương ứng. Chỉ mở form hiện có khi danh tính vừa khôi phục là khách hoặc phiên đã hết hạn. |
| `/game/`, `/play/`, `/auth/callback/` | Đưa về gốc cùng query và fragment bằng một lần replace. Không tự đổi code lấy token. |

Năm đường dẫn thư mục là các lối vào tĩnh bổ sung. Máy chủ Pages có thể chuẩn hóa dấu gạch chéo cuối. Trình duyệt di động hiển thị lời mời ngay trên từng đường dẫn, kể cả khi tải lại, có bookmark hoặc session cũ. Không truy cập storage, đăng xuất, xóa dữ liệu, tạo trạng thái online, đổi token hoặc chuyển sang một trang bắt đầu game. Cấu hình Supabase Auth gốc vẫn giữ nguyên, kể cả `detectSessionInUrl:false`. Liên kết ra rivebase.com không gửi referrer.

Gate là chính sách trải nghiệm ở trình duyệt. Không xác minh được phần cứng thật khi WebView, giả lập hoặc Desktop Mode che mọi dấu hiệu di động. Máy Linux thuần cảm ứng có thể bị nhận nhầm. Thiết bị thay đổi phụ kiện sau khi vào trang được đánh giá lại khi tải lại. Chính sách không ngăn việc lấy URL công khai của tệp tĩnh. Xác thực, phân quyền và kiểm tra phía server tiếp tục độc lập. Không thay đổi landing page, ICC, Character Controller, Render, Supabase, API, NPC, CLOCK, CAR hay R2.

## Nguồn hình ảnh

Dùng bản gốc [Diary-Island-16x9.mp4 trên rivebase.com](https://rivebase.com/Diary-Island-16x9.mp4), 1920 × 1080, 45 giây. Trích xuất từ tệp trong repository landing page. Video gốc giữ nguyên. Không tải video hay âm thanh trên trang mời.

| Tệp | Nguồn | Kích thước |
|---|---|---:|
| `assets/exclusive/arrival.webp` | Khung hình tàu cập bến ở 00:08.750, 1920 × 1080 | 129.940 byte |
| `assets/exclusive/compass.webp` | Biểu trưng la bàn và sách ở 00:42, tách nền và hiển thị bằng CSS mask màu vàng nhạt | 13.976 byte |

Bố cục dùng Lora và Be Vietnam Pro có sẵn trong `assets/fonts` qua `css/fonts.css`. Các file ảnh phục vụ trực tiếp từ cùng origin với game để trang mời không phụ thuộc R2 hoặc engine.

## Tệp thay đổi và tái sử dụng

- Logic và giao diện nằm trong `js/device-access.js`, `js/device-entry.js`, `css/desktop-exclusive.css` và hai WebP nêu trên.
- Tám lối vào gồm `index.html`, `demo.html`, `catalog.html`, `login/index.html`, `register/index.html`, `game/index.html`, `play/index.html`, `auth/callback/index.html`.
- Luồng PC sử dụng `js/locale.js`, `js/release.js` và `js/office.js`. Đóng gói và đánh phiên bản qua `.github/scripts/audio.cjs`, `.github/scripts/cache-busting.cjs`, `version.json`.
- Kiểm thử trong `tests/device-access.test.mjs` và `.github/scripts/device01.test.cjs`. Tài liệu tại `docs/DEVICE-01.md`.

Để dùng cho đảo khác, lấy module nhận diện riêng và gọi `await IslandDeviceAccess.admit(navigator, q => matchMedia(q).matches)` trước mọi import gameplay, đăng nhập hoặc khởi tạo dịch vụ. Giữ tất cả tài nguyên game trong template chưa kích hoạt như index hiện tại. Thay hình ảnh, câu chữ, các đường dẫn và danh sách entry trong trình dựng. Thêm ngôn ngữ bằng khóa ngôn ngữ chính trong `copy`. Không thêm query hoặc cờ lưu trữ để bỏ qua gate. Kiểm tra cả bản nguồn lẫn bản artifact vì pipeline có thể tự chèn manifest hoặc script khác.

## Kiểm thử và phát hành

- **TESTED** · 24/24 bài Node, gồm nhận diện thiết bị và kiểm tra script tải sớm. Chạy `node --test tests/*.test.mjs .github/scripts/car.test.mjs`.
- **TESTED** · Chrome ẩn với Playwright và mạng chặn cục bộ cho cả bản nguồn và bản Pages. Đã kiểm tra 7 cấu hình di động và 3 cấu hình PC. iPhone chạy 15 tình huống URL, gồm session cũ, refresh, callback, thư viện và mọi lối vào tĩnh. Bao gồm Android phone, Android tablet, iPadOS Desktop Mode, Android Desktop Mode, Windows cảm ứng cửa sổ nhỏ, macOS và Linux. Kiểm tra EN, VI, ngôn ngữ dự phòng, dọc và ngang. Không có yêu cầu ngoài danh sách cho phép, không có WebSocket hoặc module gameplay khởi động trên thiết bị bị chặn. Chỉ dùng session giả, không thử gameplay trên mobile hoặc tuyên bố đã thử thiết bị vật lý.
- **TESTED** · Trên PC đã mở form login và register qua dịch vụ giả, kiểm tra callback, demo, thư viện, CLOCK-03, CLOCK-04 (Honolulu và Tokyo), camera, HUD-03, ngôn ngữ và hai phiên Chrome độc lập. Đặt PLAYWRIGHT_CORE trỏ tới playwright-core, chạy `node .github/scripts/device01.test.cjs`, thêm `--pages` để kiểm tra _site. Các bài hồi quy là `node .github/scripts/clock03.test.cjs`, `node .github/scripts/clock04.test.cjs` và `node .github/scripts/hud03.test.cjs`.
- **BUILD** · Chạy `node .github/scripts/cache-busting.cjs --source`, sau đó `node .github/scripts/audio.cjs --pages` trong bản làm việc chưa có _site và `node .github/scripts/cache-busting.cjs`. Đã kiểm tra 5.081 tài nguyên, gồm 3.206 mục HD từ xa. Push main của dcthang03/Island1000-Publish kích hoạt workflow Diary Island Pages.
