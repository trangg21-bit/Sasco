/** Khớp `UserProfile` của backend (`GET /api/auth/profile`). */
export interface UserProfile {
  name: string;
  email: string;
  active: boolean;
  /** ISO, null nếu chưa từng đăng nhập */
  lastLogin: string | null;
  createdAt: string;
  /** Ảnh đại diện dạng data URL; null = chưa có ảnh */
  avatar: string | null;
  shift: { code: string; name: string; startTime: string; endTime: string } | null;
  groups: { name: string; description: string }[];
  warehouses: { code: string; name: string; type: "warehouse" | "store" }[];
}
