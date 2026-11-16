import {
  AVATAR_ACCEPT,
  AVATAR_MAX_DATA_URL_LENGTH,
  AVATAR_MAX_FILE_BYTES,
  AVATAR_SIZE,
} from "@/constants/profile.constants";

const QUALITIES = [0.86, 0.74, 0.6, 0.45];

/**
 * Chuẩn bị ảnh đại diện: cắt vuông giữa ảnh, thu nhỏ còn AVATAR_SIZE px và nén JPEG
 * cho đủ nhỏ để gửi trong một yêu cầu JSON. Ném lỗi có thông báo tiếng Việt nếu ảnh không dùng được.
 */
export async function fileToAvatarDataUrl(file: File): Promise<string> {
  if (!AVATAR_ACCEPT.includes(file.type)) throw new Error("Chỉ hỗ trợ ảnh PNG, JPG hoặc WebP.");
  if (file.size > AVATAR_MAX_FILE_BYTES) throw new Error("Ảnh quá lớn, tối đa 5 MB.");

  let bitmap: ImageBitmap;
  try {
    bitmap = await createImageBitmap(file);
  } catch {
    throw new Error("Không đọc được ảnh, hãy chọn tệp khác.");
  }
  try {
    const canvas = document.createElement("canvas");
    canvas.width = AVATAR_SIZE;
    canvas.height = AVATAR_SIZE;
    const ctx = canvas.getContext("2d");
    if (!ctx) throw new Error("Trình duyệt không hỗ trợ xử lý ảnh.");
    // Nền trắng để ảnh PNG trong suốt không bị đen khi chuyển sang JPEG
    ctx.fillStyle = "#fff";
    ctx.fillRect(0, 0, AVATAR_SIZE, AVATAR_SIZE);
    const side = Math.min(bitmap.width, bitmap.height);
    ctx.drawImage(
      bitmap,
      (bitmap.width - side) / 2,
      (bitmap.height - side) / 2,
      side,
      side,
      0,
      0,
      AVATAR_SIZE,
      AVATAR_SIZE,
    );
    for (const quality of QUALITIES) {
      const url = canvas.toDataURL("image/jpeg", quality);
      if (url.length <= AVATAR_MAX_DATA_URL_LENGTH) return url;
    }
    throw new Error("Không thu nhỏ được ảnh đủ nhẹ, hãy chọn ảnh khác.");
  } finally {
    bitmap.close();
  }
}
