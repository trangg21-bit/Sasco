import { useQuery, useQueryClient } from "@tanstack/react-query";
import { useAuth } from "@/components/app/AuthProvider";
import { ProfileQueryKey } from "@/constants/profile.constants";
import { useApiMutation } from "@/hooks/use-api-mutation";
import { profileService } from "@/services/profile.service";
import type { UserProfile } from "@/types/profile.types";

/** Khóa theo người dùng để đổi tài khoản trong cùng phiên không hiện nhầm dữ liệu của người trước. */
const useProfileKey = () => [ProfileQueryKey.Profile, useAuth().user?.id];

/** Thông tin cá nhân của người đang đăng nhập (kèm ảnh đại diện). */
export function useProfile(enabled: boolean) {
  return useQuery({
    queryKey: useProfileKey(),
    queryFn: () => profileService.get(),
    enabled,
    staleTime: 5 * 60_000,
  });
}

export function useUpdateProfileName() {
  const client = useQueryClient();
  const key = useProfileKey();
  const { refresh } = useAuth();
  return useApiMutation<string, { name: string }>({
    mutationFn: profileService.updateName,
    success: "Đã cập nhật họ tên hiển thị",
    onSuccess: ({ name }) => {
      client.setQueryData<UserProfile>(key, old => old ? { ...old, name } : old);
      void refresh();
    },
  });
}

/** Đổi mật khẩu của chính người dùng. */
export function useChangePassword(onDone: () => void) {
  return useApiMutation<{ currentPassword: string; newPassword: string }, { success: boolean }>({
    mutationFn: (input) => profileService.changePassword(input),
    success: { title: "Đã đổi mật khẩu", description: "Các thiết bị khác đã được đăng xuất." },
    onSuccess: onDone,
  });
}

/** Đặt (data URL) hoặc xóa (null) ảnh đại diện; cập nhật ngay ảnh ở mọi nơi đang hiển thị. */
export function useUpdateAvatar() {
  const queryClient = useQueryClient();
  const key = useProfileKey();
  return useApiMutation<string | null, { avatar: string | null }>({
    mutationFn: (avatar) => profileService.setAvatar(avatar),
    success: (_, avatar) => (avatar ? "Đã cập nhật ảnh đại diện" : "Đã xóa ảnh đại diện"),
    onSuccess: ({ avatar }) =>
      queryClient.setQueryData<UserProfile>(key, (old) => (old ? { ...old, avatar } : old)),
  });
}
