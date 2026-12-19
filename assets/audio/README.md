# Âm thanh Diary Island

Đây là thư viện dùng chung cho đảo online, đảo cá nhân và đảo mẫu. Trong dự án phát triển, thư mục nằm ở `phase12-production/web/assets/audio/`. Trong repo phát hành **Island1000-Publish**, mở thẳng `assets/audio/`.

## Bộ âm thanh mặc định 16I

Có sẵn 17 MP3 gồm nhạc chào của chủ dự án, 10 hiệu ứng và 6 bản môi trường. Để thay âm, chép đè đúng đường dẫn, giữ nguyên tên, cập nhật [LICENSES.md](LICENSES.md) và push nhánh main. Ví dụ, để đổi tiếng sóng, ghi đè `ambient/ocean/ocean.mp3`. Để đổi tiếng xoay nhà, ghi đè `sfx/house-rotate.mp3`. GitHub Actions sẽ tạo lại danh sách và đổi mã phiên bản nội dung.

Bốn thư mục nhạc nền vẫn dành cho nhạc tự chọn. Khi chưa có bài nền, sau nhạc chào bạn vẫn nghe được âm thanh môi trường phù hợp với vị trí camera. Để nghe rõ từng lớp, thử đưa camera gần bờ, gần cảng, vào làng hoặc chọn Ban đêm.

## Thêm nhạc bằng GitHub Desktop

Sau khi thiết lập phát hành lần đầu, mỗi lần thêm nhạc chỉ cần thao tác với tệp.

1. Trong GitHub Desktop chọn **Island1000-Publish**, nhánh **main**. Chọn **Fetch origin** và **Pull origin** nếu có bản mới.
2. Dùng **Repository → Show in Explorer**. Thả một MP3, chẳng hạn `Sáng trên đảo.mp3`, vào `assets/audio/music/day/`. Có thể thêm nhiều bài, xóa bài cũ hoặc ghi đè bản ghi cùng tên. Không phải sửa mã hoặc danh sách nhạc.
3. Cập nhật [LICENSES.md](LICENSES.md) với nguồn, tác giả, quyền sử dụng và nội dung ghi công. Không đưa hóa đơn hoặc thông tin riêng vào thư mục công khai.
4. Kiểm tra thẻ **Changes**, ghi tóm tắt, bấm **Commit to main** rồi **Push origin**. Trên GitHub, xem **Actions → Diary Island Pages**. Khi cả hai bước build và deploy đã thành công, tải lại [website](https://dcthang03.github.io/Island1000-Publish/).
5. Chọn **Buổi sáng** trên đảo, bấm hoặc chạm vào trang. Nếu nhạc chào đang phát, nhạc nền sẽ bắt đầu khi nhạc chào kết thúc. Khi có nhiều bài, trình phát chọn ngẫu nhiên. Có thể xem [danh sách đã phát hành](https://dcthang03.github.io/Island1000-Publish/assets/audio/audio-manifest.json) để kiểm tra tên bài.

Với tệp chỉ đổi chữ hoa thành chữ thường trên Windows, hãy đổi qua một tên tạm và kiểm tra mục Changes. Dùng tệp âm thanh thực. Đổi đuôi tệp không chuyển đổi định dạng.

## Thiết lập phát hành lần đầu

- Gói cập nhật Phase 16 được soạn cho bản Phase 15 hiện có trong **Island1000-Publish**. Giải nén vào gốc repo này, cùng cấp với `index.html`. Giữ cả thư mục `.github`. Kiểm tra thay đổi trước khi commit. Không đưa thư mục phát triển, bản sao lưu hoặc SQL lên Pages.
- Trong [Settings → Pages](https://github.com/dcthang03/Island1000-Publish/settings/pages), chọn **Build and deployment → Source → GitHub Actions**. Giữ Actions được phép chạy. Xem [hướng dẫn chọn nguồn của GitHub](https://docs.github.com/en/pages/getting-started-with-github-pages/configuring-a-publishing-source-for-your-github-pages-site).
- Commit và push gói lần đầu bằng GitHub Desktop. Nếu đã push trước khi chọn nguồn, có thể chạy lại **Actions → Diary Island Pages → Run workflow** trên main. Sau đó mỗi lượt push lên main tự quét và phát hành.
- Workflow `.github/workflows/island-pages.yml` chạy `.github/scripts/audio.cjs` trước khi đóng gói. Manifest mới nằm trong **bản website được triển khai**. Workflow không ghi commit ngược vào repo, vì vậy bản JSON khi xem tab Code có thể khác file trên website. Cách này tránh phát sinh lượt push thứ hai.
- Mỗi bản build gắn mã kiểm tra của manifest và cấu hình vào hai trang đảo. Trình duyệt đọc JSON bằng `no-store`. Mỗi URL nhạc cũng mang dấu kiểm tra của riêng nội dung. Thay tệp giữ nguyên tên vẫn đổi URL. Trang đang mở cần tải lại để nhận danh sách mới. Trình phát không gọi GitHub API và không duyệt thư mục trên máy chủ.

## Chọn thư mục

Tất cả đường dẫn bên dưới tính từ thư mục này. Hỗ trợ MP3, OGG, WAV và M4A tùy bộ giải mã của trình duyệt. Ưu tiên MP3 khi cần dùng chung trên nhiều thiết bị. Giữ nguyên tên các thư mục. Tên bài nhạc nền và môi trường được tùy chọn, kể cả tiếng Việt và khoảng trắng. Có thể tạo thư mục con bên trong từng nhóm.

| Đường dẫn | Cách sử dụng |
|---|---|
| `welcome/` | Ghi đè `welcome.mp3` bằng bản mới. Nếu đổi định dạng, giữ tên `welcome` và xóa phiên bản cũ. |
| `music/dawn/` | Rạng sáng |
| `music/day/` | Ban ngày, nút Buổi sáng trên bản đồ |
| `music/sunset/` | Hoàng hôn, nút Buổi chiều |
| `music/night/` | Ban đêm |
| `ambient/ocean/ocean.mp3` | Sóng ở đường bờ biển |
| `ambient/birds/birds.mp3` | Chim trên đất liền, thay đổi theo vùng cây và thời gian |
| `ambient/wind/wind.mp3` | Gió trên đảo |
| `ambient/harbor/harbor.mp3` | Khu vực thương cảng |
| `ambient/village/village.mp3` | Khu vực gần nhà đã hoàn thành |
| `ambient/night/night.mp3` | Nền đêm trên đất liền |

Nhạc chào mặc định 60%, tăng dần 0,5 giây, giảm trong 2 giây cuối, không lặp. Trang chỉ bắt đầu phát sau thao tác của người dùng. Một phiên là một tab trên cùng website, bao gồm khi tải lại hoặc chuyển trang trong tab đó. Để thử lại, mở tab mới độc lập và nhập URL. Trên thiết bị chặn phát, hãy chạm lại. Xem [cơ chế phát tự động của trình duyệt](https://developer.mozilla.org/en-US/docs/Web/Media/Guides/Autoplay).

Nhạc nền mặc định 35%, có khoảng nghỉ ngẫu nhiên 30–60 giây giữa các bài cùng buổi. Khi thư mục không có bài dùng được, các nguồn môi trường vẫn chạy. Nên chọn bản thu môi trường có điểm nối đầu và cuối tự nhiên vì trình phát lặp khi ở gần khu vực đó.

## Thay hiệu ứng

Đặt tệp ngắn vào `sfx/`, giữ nguyên tên trước đuôi mở rộng. Ví dụ có thể dùng `star.mp3` hoặc `star.wav`. Nên giữ một bản mỗi tên. MP3 được ưu tiên khi có nhiều định dạng.

| Tên tệp | Khi nào phát |
|---|---|
| `ui-click.mp3` | Bấm nút thông thường |
| `house-click.mp3` | Bấm hình ngôi nhà |
| `land-click.mp3` | Bấm đất hoặc ghim lô |
| `house-rotate.mp3` | Hướng blueprint thật sự thay đổi |
| `construction.mp3` | Lặp trong thời gian xây |
| `construction-complete.mp3` | Công trình hoàn tất |
| `wall-open.mp3` | Mở Wall |
| `star.mp3` | Tặng Star thành công |
| `shell.mp3` | Xác nhận tặng Shell thành công |
| `comment.mp3` | Gửi thành công hoặc số bình luận của bài đã tải trên Wall đang mở tăng |

Mọi âm mặc định đều đọc từ tệp. Nếu xóa tệp mà không thay thế, hiệu ứng tương ứng sẽ im lặng. Các tệp `.gitkeep` chỉ giữ cấu trúc thư mục.

## Điều chỉnh và thử cục bộ

Bấm **biểu tượng loa** ở cụm thu phóng để chỉnh âm lượng tổng, nhạc nền, môi trường, hiệu ứng, nhạc chào và tắt mọi âm thanh. Cài đặt lưu trên trình duyệt, dùng được cả khi chưa đăng nhập. Nhạc chào có công tắc riêng và chịu âm lượng tổng. Tắt nhạc nền vẫn giữ âm thanh môi trường.

Tệp `audio-config.json` chỉ cần sửa khi muốn thay mặc định. Các mức âm lượng là số từ 0 đến 1, thời gian tính bằng giây. `ambientSources` giới hạn số lớp môi trường, tối đa ba trên desktop và hai khi con trỏ chính là cảm ứng. Cài đặt đã lưu của người nghe được ưu tiên hơn mặc định.

- Từ gốc dự án phát triển, chạy `node phase12-production/tools/server.cjs`, mở [đảo cá nhân](http://127.0.0.1:12122/index.html?mode=local) hoặc [đảo mẫu](http://127.0.0.1:12122/demo.html). Máy chủ quét lại khi tải manifest. Tải lại tab sau khi thay tệp. Tránh mở bằng `file://` vì trình duyệt có thể chặn đọc JSON.
- Muốn tạo lại tệp JSON trên đĩa, chạy `node .github/scripts/audio.cjs` từ thư mục web hoặc gốc repo phát hành. GitHub Actions tự thực hiện việc này khi phát hành.
- Nếu chưa nghe thấy bài mới, kiểm tra đúng buổi, biểu tượng loa, cài đặt im lặng, khả năng giải mã và lượt deploy gần nhất. Bản không đọc được sẽ bị bỏ qua trong lượt mở trang đó.
