-- Hoàn tác trường mã hải quan; giữ nguyên lịch sử migration đã áp dụng.
ALTER TABLE sasco.products DROP COLUMN customs_code;
