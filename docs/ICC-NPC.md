# ICC-NPC-04 · Diary Island trên Desktop PC

Giao diện production chỉ hiển thị avatar cá nhân đã gán. Owner dùng cùng Resident Controller với cư dân. Bổ sung Talk trên vòng hành động NPC và cửa sổ hội thoại riêng, nhận từng phần câu trả lời qua kết nối hiện có.

Tên hiển thị lấy từ tài khoản. Máy chủ cấp ID cá thể và mẫu CAR. Hai cá thể có thể dùng chung một mẫu. NPC chỉ hiện theo NPC Registry. Quản trị NPC qua [ICC](https://control.rivebase.com/). Quyền quản trị vẫn tách biệt với điều khiển trong game, kể cả ở HYBRID.

## Cách trò chuyện

1. Chọn NPC trên đảo và chọn **Talk · Nói chuyện**. Trong đợt đầu chỉ tài khoản Island Owner được mở Talk. Khi NPC bận hoặc thiếu kết nối, giao diện báo trạng thái.
2. Nhân vật tự tới gần theo đường đi hợp lệ. Máy chủ xác nhận khoảng cách, dừng NPC và cho hai người quay mặt về nhau. Cửa sổ ở góc phải dưới nhận lời chào theo hồ sơ. Khi CAR chưa có Talk, nhân vật dùng Idle.
3. Gõ tối đa 1.200 ký tự. Enter gửi, Shift + Enter xuống dòng. Có thể hủy trả lời, thử lại một lần khi gặp lỗi phù hợp hoặc thu nhỏ cửa sổ.
4. Bấm × hoặc di chuyển để kết thúc. Khi đổi phiên hoặc ngắt kết nối, game đóng cửa sổ và xóa nội dung khỏi giao diện. Tin nhắn không được đưa vào khung chung.

Xem [cách bật OpenAI và bảo vệ hội thoại](https://github.com/dcthang03/island-control-center/blob/main/docs/ICC-NPC-04.md).
