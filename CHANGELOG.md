## CLOCK-02 · 24/12/2026

Di chuột lên đồng hồ để xem thứ, ngày và giờ thực GMT+7 từ mốc máy chủ. Giờ mô phỏng và ánh sáng vẫn theo CLOCK-01. NPC nhận lịch qua Talk tại Tokyo.

## ICC-NPC-05 · 24/12/2026

Talk theo quyền từng NPC. Hiển thị giá bán, xác nhận lượt trả phí, chi phí phiên và số dư khả dụng riêng. PAID bị chặn khi thiếu FIN-01. Giữ quyền mặc định OWNER_ONLY.

# Nhật ký thay đổi

## ICC-NPC-03 · Chính sách ghi nhớ của chủ đảo · 24/12/2026

Hồ sơ NPC và Talk hiển thị thông báo chung về ghi nhớ. Bỏ nút, biểu mẫu quản lý và yêu cầu đồng ý của cư dân. NPC tự chọn lọc thông tin theo cấu hình ICC. Resident Memory Management chuyển sang giai đoạn sau.

## ICC-NPC-03 · 24/12/2026

Thêm quản lý ký ức riêng ở hồ sơ NPC và cửa sổ Talk. Cư dân có thể đồng ý, tắt ghi nhớ, đổi tên gọi, xưng hô, xem và xóa ký ức. RPC xác thực thành viên, không lưu dữ liệu riêng vào trình duyệt.

## ICC-NPC-04L · 23/12/2026

Talk hiển thị tên, nghề và avatar, báo soạn tin bằng ba chấm. Hồ sơ nhận diện NPC. Mở lại cửa sổ và nhận lại phiên từ Multiplayer mà không gửi yêu cầu chào mới.

## [ICC-NPC-04A–I · 23/12/2026](docs/ICC-NPC.md)

Giao diện production chỉ hiển thị avatar cá nhân đã gán. Owner dùng cùng Resident Controller với cư dân. Bổ sung Talk trên vòng hành động NPC và cửa sổ hội thoại riêng, nhận từng phần câu trả lời qua kết nối hiện có.

## [ICC-NPC · 23/12/2026](docs/ICC-NPC.md)

Nhận hồ sơ và mẫu NPC từ máy chủ, hiển thị avatar và thông tin nhân vật trên menu. Giữ nguyên bộ tải CAR, HUD-01B và cách điều khiển cư dân.

## [CF-04J · Kiến trúc nhân vật hợp nhất](docs/CF-04J.md)

Dùng chung bộ tải CAR cho các cá thể, giữ tên riêng và đọc phần mở rộng của khung Multiplayer.

## [CF-04I · 23/12/2026](docs/CF-04I.md)

- Bổ sung nút đổi nhân vật cho Owner, danh sách tự cập nhật từ CAR, kiểm tra gói trước khi đổi và hiệu ứng mờ tại chỗ.

## CF-04 · 23/12/2026

- Thêm đồng bộ danh mục CAR cho máy tính để bàn, nạp atlas khi cần, kiểm tra SHA-256 và giải phóng texture.
- Giữ nguyên đường vẽ hiện có khi thiếu gói và theo pha từ máy chủ. Không thêm nút gameplay.
