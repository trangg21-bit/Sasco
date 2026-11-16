import { ProfileApi } from "@/constants/profile.constants";
import { api, HttpMethod } from "@/lib/admin-api";
import type { UserProfile } from "@/types/profile.types";

export const profileService = {
  get: () => api<UserProfile>(ProfileApi.Profile),
  /** Đặt ảnh đại diện (data URL) hoặc xóa ảnh (null). */
  setAvatar: (avatar: string | null) =>
    api<{ avatar: string | null }>(ProfileApi.Avatar, HttpMethod.Put, { avatar }),
};
