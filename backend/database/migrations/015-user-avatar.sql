-- Ảnh đại diện của người dùng, lưu dạng data URL đã thu nhỏ ở trình duyệt (khoảng vài chục KB); null = chưa có ảnh.
ALTER TABLE sasco.users ADD COLUMN IF NOT EXISTS avatar text
  CHECK (avatar IS NULL OR (avatar ~ '^data:image/(png|jpeg|webp);base64,[A-Za-z0-9+/]+={0,2}$' AND length(avatar) <= 90000));
