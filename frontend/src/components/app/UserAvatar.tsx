import { useProfile } from "@/hooks/profile.hooks";
import { cn } from "@/lib/utils";
import { useAuth, userInitials } from "./AuthProvider";

/** Ảnh đại diện của người đang đăng nhập; chưa có ảnh thì hiện chữ cái đầu của tên. `className` quyết định kích thước. */
export function UserAvatar({ className }: { className?: string }) {
  const auth = useAuth();
  const profile = useProfile(true);
  const avatar = profile.data?.avatar;
  return (
    <span
      className={cn(
        "grid shrink-0 place-items-center overflow-hidden rounded-full bg-primary text-xs font-semibold text-primary-foreground",
        className,
      )}
    >
      {avatar ? (
        <img src={avatar} alt="" className="size-full object-cover" />
      ) : (
        userInitials(auth.user?.name ?? "")
      )}
    </span>
  );
}
