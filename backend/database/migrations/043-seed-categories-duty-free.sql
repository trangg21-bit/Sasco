-- Bổ sung dữ liệu mẫu chuẩn cho Loại hàng hóa, Nhóm hàng hóa, Đơn vị tính và liên kết Nhóm - Đơn vị tính (mô hình Duty Free / Bán lẻ sân bay SASCO).
DO $$
DECLARE
  v_actor uuid;
BEGIN
  SELECT id INTO v_actor FROM sasco.users ORDER BY created_at ASC LIMIT 1;
  IF v_actor IS NULL THEN
    RETURN;
  END IF;

  -- 1. Loại hàng hóa (Product Types)
  INSERT INTO sasco.product_types (id, code, name, description, sort_order, active, created_by, updated_by)
  SELECT gen_random_uuid(), v.code, v.name, v.description, v.sort_order, true, v_actor, v_actor
  FROM (VALUES
    ('TP', 'Thực phẩm', 'Bánh kẹo, đặc sản vùng miền, cà phê, trà và thực phẩm đóng gói', 10),
    ('RUOU', 'Rượu vang & Rượu mạnh', 'Các dòng Whisky, Cognac, Champagne và rượu vang miễn thuế', 20),
    ('THUOC', 'Thuốc lá & Xì gà', 'Thuốc lá điếu, xì gà cao cấp và phụ kiện hút thuốc', 30),
    ('MYPHAM', 'Mỹ phẩm & Chăm sóc da', 'Sản phẩm dưỡng da, chống nắng, trang điểm chính hãng', 40),
    ('NUOCHOA', 'Nước hoa', 'Nước hoa nam, nữ, unisex và bộ quà tặng du lịch', 50),
    ('THOITRANG', 'Thời trang & Phụ kiện', 'Túi xách, ví da, kính mát, đồng hồ và phụ kiện thời trang', 60),
    ('LUUNIEM', 'Quà lưu niệm & Thủ công', 'Đồ gốm sứ, sơn mài và quà tặng lưu niệm Việt Nam', 70),
    ('DIENTU', 'Phụ kiện công nghệ & Du lịch', 'Tai nghe, loa di động, sạc dự phòng, ổ cắm chuyển đổi quốc tế', 80)
  ) AS v(code, name, description, sort_order)
  WHERE NOT EXISTS (
    SELECT 1 FROM sasco.product_types pt WHERE pt.code = v.code AND pt.deleted_at IS NULL
  );

  -- 2. Nhóm hàng hóa (Product Groups)
  INSERT INTO sasco.product_groups (id, product_type_id, code, name, description, sort_order, active, created_by, updated_by)
  SELECT gen_random_uuid(), pt.id, v.code, v.name, v.description, v.sort_order, true, v_actor, v_actor
  FROM (VALUES
    ('TP', 'BK', 'Bánh kẹo & Socola', 'Socola nhập khẩu, bánh quy bơ, kẹo đặc sản', 10),
    ('TP', 'DS', 'Đặc sản Việt Nam', 'Đặc sản truyền thống làm quà biếu tặng', 20),
    ('TP', 'CAFE', 'Cà phê & Trà cao cấp', 'Cà phê rang xay, cà phê hòa tan và trà thượng hạng Việt Nam', 30),
    ('TP', 'HAT', 'Hạt dinh dưỡng & Trái cây sấy', 'Hạt điều, mắc ca, xoài sấy dẻo, mít sấy', 40),
    ('RUOU', 'WHISKY', 'Whisky & Cognac', 'Single Malt Whisky, Blended Whisky, Cognac XO/VSOP', 50),
    ('RUOU', 'VANG', 'Rượu vang nhập khẩu', 'Vang đỏ, vang trắng Pháp, Ý, Chile, Úc', 60),
    ('RUOU', 'SAMBANH', 'Champagne & Vang nổ', 'Champagne và Sparkling Wine cao cấp', 70),
    ('THUOC', 'THUOCLA', 'Thuốc lá điếu', 'Thuốc lá cây và bao tiêu chuẩn miễn thuế', 80),
    ('THUOC', 'XIGA', 'Xì gà cao cấp', 'Xì gà Cuba và các dòng xì gà hộp quà', 90),
    ('MYPHAM', 'SKINCARE', 'Dưỡng da & Chống nắng', 'Serum, kem dưỡng ẩm, kem chống nắng, mặt nạ', 100),
    ('MYPHAM', 'MAKEUP', 'Trang điểm & Son môi', 'Son môi, phấn nền, bảng mắt, mascara', 110),
    ('NUOCHOA', 'NUOCHOA_NAM', 'Nước hoa Nam', 'Nước hoa nam EDP, EDT các thương hiệu quốc tế', 120),
    ('NUOCHOA', 'NUOCHOA_NU', 'Nước hoa Nữ', 'Nước hoa nữ EDP, EDT hương hoa cỏ và phương Đông', 130),
    ('NUOCHOA', 'NUOCHOA_MINI', 'Bộ quà tặng nước hoa', 'Set nước hoa mini du lịch tiện lợi', 140),
    ('THOITRANG', 'TUIXACH', 'Túi xách & Ví da', 'Túi du lịch, ví da cầm tay, balo hàng hiệu', 150),
    ('THOITRANG', 'KINHMAT', 'Kính mát & Đồng hồ', 'Kính râm thời trang, đồng hồ đeo tay chính hãng', 160),
    ('LUUNIEM', 'GOMSU', 'Gốm sứ & Sơn mài', 'Tranh sơn mài, bình gốm thủ công mỹ nghệ', 170),
    ('LUUNIEM', 'LINHVAT', 'Quà tặng biểu tượng Việt Nam', 'Móc khóa, nón lá, áo dài và quà lưu niệm văn hóa', 180),
    ('DIENTU', 'PHUKIEN_DL', 'Sạc dự phòng & Ổ cắm du lịch', 'Pin sạc dự phòng chuẩn hàng không, adapter đa năng', 190),
    ('DIENTU', 'TAINGHE', 'Tai nghe & Loa di động', 'Tai nghe chống ồn, loa Bluetooth du lịch', 200)
  ) AS v(type_code, code, name, description, sort_order)
  JOIN sasco.product_types pt ON pt.code = v.type_code AND pt.deleted_at IS NULL
  WHERE NOT EXISTS (
    SELECT 1 FROM sasco.product_groups pg WHERE pg.code = v.code AND pg.deleted_at IS NULL
  );

  -- 3. Đơn vị tính (Units)
  INSERT INTO sasco.units (id, code, name, symbol, description, active, created_by, updated_by)
  SELECT gen_random_uuid(), v.code, v.name, v.symbol, v.description, true, v_actor, v_actor
  FROM (VALUES
    ('HOP', 'Hộp', 'Hộp', 'Đơn vị đóng gói dạng hộp giấy hoặc hộp thiếc'),
    ('HU', 'Hũ', 'Hũ', 'Đơn vị đóng gói dạng hũ thủy tinh hoặc hũ nhựa'),
    ('CHAI', 'Chai', 'Chai', 'Đơn vị chai rượu, nước hoa, đồ uống'),
    ('LO', 'Lọ', 'Lọ', 'Đơn vị lọ mỹ phẩm, tinh dầu, serum'),
    ('GOI', 'Gói', 'Gói', 'Đơn vị gói thực phẩm, cà phê, bánh kẹo'),
    ('TUI', 'Túi', 'Túi', 'Đơn vị túi đựng sản phẩm'),
    ('LON', 'Lon', 'Lon', 'Đơn vị lon nước giải khát, hạt dinh dưỡng'),
    ('BAO', 'Bao', 'Bao', 'Đơn vị bao thuốc lá lẻ'),
    ('CAY', 'Cây', 'Cây', 'Đơn vị cây thuốc lá (10 bao)'),
    ('THOI', 'Thỏi', 'Thỏi', 'Đơn vị thỏi son môi, sáp'),
    ('CHIEC', 'Chiếc', 'Chiếc', 'Đơn vị chiếc kính mát, đồng hồ, túi xách'),
    ('CAI', 'Cái', 'Cái', 'Đơn vị cái cho phụ kiện, quà lưu niệm'),
    ('BO', 'Bộ', 'Bộ', 'Đơn vị bộ quà tặng (Gift Set)'),
    ('TUYP', 'Tuýp', 'Tuýp', 'Đơn vị tuýp kem dưỡng, kem chống nắng'),
    ('THUNG', 'Thùng', 'Thùng', 'Đơn vị thùng carton quy cách lớn'),
    ('KG', 'Kilôgam', 'kg', 'Đơn vị khối lượng kilôgam'),
    ('GRAM', 'Gam', 'g', 'Đơn vị khối lượng gam'),
    ('ML', 'Mililít', 'ml', 'Đơn vị dung tích mililít')
  ) AS v(code, name, symbol, description)
  WHERE NOT EXISTS (
    SELECT 1 FROM sasco.units u WHERE u.code = v.code AND u.deleted_at IS NULL
  );

  -- 4. Liên kết Nhóm hàng hóa - Đơn vị tính (Product Group Units)
  INSERT INTO sasco.product_group_units (product_group_id, unit_id)
  SELECT pg.id, u.id
  FROM (VALUES
    ('BK', 'HOP'), ('BK', 'GOI'), ('BK', 'TUI'), ('BK', 'HU'),
    ('DS', 'HOP'), ('DS', 'GOI'), ('DS', 'TUI'), ('DS', 'HU'),
    ('CAFE', 'HOP'), ('CAFE', 'GOI'), ('CAFE', 'LON'), ('CAFE', 'TUI'),
    ('HAT', 'HOP'), ('HAT', 'HU'), ('HAT', 'LON'), ('HAT', 'GOI'),
    ('WHISKY', 'CHAI'), ('WHISKY', 'HOP'), ('WHISKY', 'THUNG'),
    ('VANG', 'CHAI'), ('VANG', 'HOP'), ('VANG', 'THUNG'),
    ('SAMBANH', 'CHAI'), ('SAMBANH', 'HOP'),
    ('THUOCLA', 'CAY'), ('THUOCLA', 'BAO'),
    ('XIGA', 'HOP'), ('XIGA', 'CAI'),
    ('SKINCARE', 'LO'), ('SKINCARE', 'TUYP'), ('SKINCARE', 'HU'), ('SKINCARE', 'BO'),
    ('MAKEUP', 'THOI'), ('MAKEUP', 'HOP'), ('MAKEUP', 'LO'), ('MAKEUP', 'BO'),
    ('NUOCHOA_NAM', 'CHAI'), ('NUOCHOA_NAM', 'LO'), ('NUOCHOA_NAM', 'HOP'),
    ('NUOCHOA_NU', 'CHAI'), ('NUOCHOA_NU', 'LO'), ('NUOCHOA_NU', 'HOP'),
    ('NUOCHOA_MINI', 'BO'), ('NUOCHOA_MINI', 'HOP'),
    ('TUIXACH', 'CHIEC'), ('TUIXACH', 'CAI'), ('TUIXACH', 'HOP'),
    ('KINHMAT', 'CHIEC'), ('KINHMAT', 'CAI'), ('KINHMAT', 'HOP'),
    ('GOMSU', 'CAI'), ('GOMSU', 'BO'), ('GOMSU', 'HOP'),
    ('LINHVAT', 'CAI'), ('LINHVAT', 'CHIEC'), ('LINHVAT', 'BO'),
    ('PHUKIEN_DL', 'CAI'), ('PHUKIEN_DL', 'BO'), ('PHUKIEN_DL', 'HOP'),
    ('TAINGHE', 'CAI'), ('TAINGHE', 'BO'), ('TAINGHE', 'HOP')
  ) AS m(group_code, unit_code)
  JOIN sasco.product_groups pg ON pg.code = m.group_code AND pg.deleted_at IS NULL
  JOIN sasco.units u ON u.code = m.unit_code AND u.deleted_at IS NULL
  ON CONFLICT DO NOTHING;
END $$;

