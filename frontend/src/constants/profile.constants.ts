export enum ProfileApi {
  Profile = "/auth/profile",
  Avatar = "/auth/profile/avatar",
  Password = "/auth/password",
}

export enum ProfileQueryKey {
  Profile = "user-profile",
}

/** Độ dài tối thiểu của mật khẩu (khớp backend). */
export const PASSWORD_MIN_LENGTH = 10;

export const WAREHOUSE_TYPE_LABEL = { warehouse: "Kho", store: "Cửa hàng" } as const;

/** Ảnh đại diện: cạnh ảnh sau khi thu nhỏ (px), kích thước tệp tối đa được chọn và số ký tự tối đa của data URL gửi lên. */
export const AVATAR_SIZE = 256;
export const AVATAR_MAX_FILE_BYTES = 5 * 1024 * 1024;
export const AVATAR_MAX_DATA_URL_LENGTH = 80_000;
export const AVATAR_ACCEPT = ["image/png", "image/jpeg", "image/webp"];
