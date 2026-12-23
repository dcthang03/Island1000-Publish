# Diary Island · Island Engine

## [CF-04J · Kiến trúc nhân vật hợp nhất](docs/CF-04J.md)

Dùng chung bộ tải CAR cho các cá thể, giữ tên riêng và đọc phần mở rộng của khung Multiplayer.

## CF-04 · Đồng bộ tài nguyên nhân vật

[CharacterAssetLoader](js/characters/car.js) được RoomView khởi tạo khi có phiên thành viên hợp lệ. Thuộc tính engine.car cung cấp getCharacters, getCharacter, getAvailableAnimations, hasAnimation, loadAnimation, playAnimation và refreshCharacterAssets. Đọc danh mục qua RPC car_catalog của Supabase Tokyo. Thay đổi từ car_revisions được đồng bộ khi có kết nối. Ảnh chỉ nạp cho nhân vật cần vẽ hoặc khi có yêu cầu cụ thể.

Mỗi lượt phát giữ một phiên bản. Gọi release khi không dùng lượt phát nữa. Khi mất phiên, dispose hủy yêu cầu, gỡ đăng ký và giải phóng tài nguyên. Bộ tải dùng chuẩn car-atlas-v1 với texture PixiJS và Canvas. Nếu thiếu động tác, ưu tiên idle. Khi dịch vụ chưa có dữ liệu, bộ vẽ tiếp tục dùng atlas hiện hữu.

Chỉ tiêu thụ tín hiệu gameplay hợp lệ từ máy chủ. Đăng ký thêm hoạt ảnh không tự cấp lệnh điều khiển mới. Xem [nhật ký](CHANGELOG.md).
