import { ProfileApi } from "@/constants/profile.constants";
import { api, HttpMethod } from "@/lib/admin-api";
import type { UserProfile } from "@/types/profile.types";

export const profileService = {
  get: () => api<UserProfile>(ProfileApi.Profile),
  updateName: (name: string) => api<{ name: string }>(ProfileApi.Profile, HttpMethod.Put, { name }),
  /** Đặt ảnh đại diện (data URL) hoặc xóa ảnh (null). */
  /** Tự đổi mật khẩu; backend đăng xuất mọi phiên khác. */
  changePassword: (input: { currentPassword: string; newPassword: string }) =>
    api<{ success: boolean }>(ProfileApi.Password, HttpMethod.Put, input),
  setAvatar: (avatar: string | null) =>
    api<{ avatar: string | null }>(ProfileApi.Avatar, HttpMethod.Put, { avatar }),
};
