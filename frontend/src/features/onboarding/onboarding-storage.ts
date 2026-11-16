import { TOUR_STORAGE_PREFIX } from "@/constants/onboarding.constants";

const key = (userId: string) => `${TOUR_STORAGE_PREFIX}${userId}`;

/**
 * Người dùng này đã xem hướng dẫn chưa. Lưu theo tài khoản trên trình duyệt hiện tại.
 * Không đọc được localStorage (chế độ riêng tư, bị chặn): coi như đã xem để không tự bật lại mỗi lần tải trang.
 */
export function hasSeenTour(userId: string): boolean {
  try {
    return window.localStorage.getItem(key(userId)) !== null;
  } catch {
    return true;
  }
}

export function markTourSeen(userId: string) {
  try {
    window.localStorage.setItem(key(userId), new Date().toISOString());
  } catch {
    /* bỏ qua: chỉ mất ghi nhớ "đã xem" */
  }
}
