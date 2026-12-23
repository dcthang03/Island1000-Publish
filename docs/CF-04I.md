# CF-04I · Đổi nhân vật trên Diary Island

Trên máy tính, Island Owner bấm nút hai mũi tên cạnh ảnh đại diện ở góc trên trái rồi chọn nhân vật. Dấu chọn đánh dấu nhân vật hiện tại. Bấm Escape hoặc bấm ra ngoài để đóng danh sách. Bấm trực tiếp vào ảnh đại diện vẫn dùng để tìm nhân vật.

Game nhận danh sách từ CAR và cập nhật khi danh mục đổi. Nhân vật cần được phát hành cho thành viên, có avatar và đủ ba động tác Idle, Walk, Run tương thích. Owner có thể loại một hồ sơ bằng cách đặt `metadata.ownerSelectable=false`. Cư dân và quản lý không có nút chuyển đổi này.

Khi chọn, game ngừng theo dõi camera và yêu cầu dừng di chuyển. Game kiểm tra SHA-256 và giải mã avatar cùng từng atlas trước khi gửi lệnh đến máy chủ. Nếu tải thiếu một gói, game giữ nguyên nhân vật và báo lỗi. Sau khi máy chủ lưu lựa chọn, mọi máy đang kết nối chuyển hình và tên tại chỗ, với 125 mili giây mờ đi và 125 mili giây hiện lại. Vị trí, hướng nhìn và độ thu phóng giữ nguyên. Máy khách tải chậm giữ bộ ảnh trước trong lúc thử lại.

Bản phát hành dùng GitHub Pages của kho hiện tại. Mã nguồn được gắn phiên bản với `node .github/scripts/cache-busting.cjs --source`. Kiểm tra riêng bộ tải bằng `node --test .github/scripts/car.test.mjs`.
