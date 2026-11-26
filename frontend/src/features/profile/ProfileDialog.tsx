import { useRef, useState, type ComponentType, type ReactNode } from "react";
import { format } from "date-fns";
import {
  CalendarDays,
  Camera,
  Clock3,
  Loader2,
  LogIn,
  ShieldCheck,
  Store,
  Trash2,
  Warehouse,
} from "lucide-react";
import { toast } from "sonner";
import { useAuth } from "@/components/app/AuthProvider";
import { StatusBadge } from "@/components/app/StatusBadge";
import { UserAvatar } from "@/components/app/UserAvatar";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogDescription, DialogTitle } from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { AVATAR_ACCEPT, WAREHOUSE_TYPE_LABEL } from "@/constants/profile.constants";
import { useProfile, useUpdateAvatar, useUpdateProfileName } from "@/hooks/profile.hooks";
import { getErrorMessage } from "@/lib/admin-api";
import { fileToAvatarDataUrl } from "@/lib/avatar-image";
import type { UserProfile } from "@/types/profile.types";

const fmtDateTime = (iso: string) => format(new Date(iso), "HH:mm dd/MM/yyyy");
const fmtDate = (iso: string) => format(new Date(iso), "dd/MM/yyyy");

function InfoTile({
  icon: Icon,
  label,
  children,
}: {
  icon: ComponentType<{ className?: string }>;
  label: string;
  children: ReactNode;
}) {
  return (
    <div className="rounded-xl bg-muted/50 p-3.5">
      <div className="flex items-center gap-2 text-xs text-muted-foreground">
        <Icon className="size-3.5" />
        {label}
      </div>
      <div className="num mt-1.5 text-sm font-semibold text-foreground">{children}</div>
    </div>
  );
}

function SectionTitle({
  icon: Icon,
  children,
}: {
  icon: ComponentType<{ className?: string }>;
  children: ReactNode;
}) {
  return (
    <h3 className="mb-2.5 flex items-center gap-2 text-sm font-semibold text-foreground">
      <Icon className="size-4 text-primary" />
      {children}
    </h3>
  );
}

const Dash = <span className="font-normal text-muted-foreground">—</span>;

function Details({ profile }: { profile: UserProfile }) {
  return (
    <>
      <div className="mt-6 grid gap-3 sm:grid-cols-3">
        <InfoTile icon={Clock3} label="Ca làm việc">
          {profile.shift ? (
            <>
              {profile.shift.name}
              <span className="block text-xs font-normal text-muted-foreground">
                {profile.shift.startTime} – {profile.shift.endTime}
              </span>
            </>
          ) : (
            Dash
          )}
        </InfoTile>
        <InfoTile icon={LogIn} label="Đăng nhập gần nhất">
          {profile.lastLogin ? fmtDateTime(profile.lastLogin) : Dash}
        </InfoTile>
        <InfoTile icon={CalendarDays} label="Ngày tạo tài khoản">
          {fmtDate(profile.createdAt)}
        </InfoTile>
      </div>

      <div className="mt-6">
        <SectionTitle icon={ShieldCheck}>Nhóm người dùng</SectionTitle>
        {profile.groups.length === 0 ? (
          Dash
        ) : (
          <div className="flex flex-wrap gap-1.5">
            {profile.groups.map((g) => (
              <StatusBadge key={g.name} status={g.name} tone="brand" />
            ))}
          </div>
        )}
      </div>

      <div className="mt-6">
        <SectionTitle icon={Warehouse}>Kho / cửa hàng được gán</SectionTitle>
        {profile.warehouses.length === 0 ? (
          Dash
        ) : (
          <ul className="grid gap-2.5 sm:grid-cols-2">
            {profile.warehouses.map((w) => {
              const Icon = w.type === "store" ? Store : Warehouse;
              return (
                <li
                  key={w.code}
                  className="flex items-center gap-3 rounded-xl border border-border/70 p-3"
                >
                  <div className="grid size-10 shrink-0 place-items-center rounded-lg bg-primary-soft text-primary">
                    <Icon className="size-5" />
                  </div>
                  <div className="min-w-0">
                    <p className="truncate text-sm font-medium">{w.name}</p>
                    <p className="num text-xs text-muted-foreground">
                      {WAREHOUSE_TYPE_LABEL[w.type]} · {w.code}
                    </p>
                  </div>
                </li>
              );
            })}
          </ul>
        )}
      </div>
    </>
  );
}

/** Thông tin cá nhân của người đang đăng nhập, kèm đổi / xóa ảnh đại diện. Mở từ menu tài khoản. */
export function ProfileDialog({
  open,
  onOpenChange,
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
}) {
  const auth = useAuth();
  const profile = useProfile(open);
  const updateAvatar = useUpdateAvatar();
  const updateName = useUpdateProfileName();
  const [draftName, setDraftName] = useState<string | null>(null);
  const fileInput = useRef<HTMLInputElement>(null);
  const user = auth.user;
  const data = profile.data;
  const busy = updateAvatar.isPending;

  const onPick = async (file: File | undefined) => {
    if (!file) return;
    try {
      updateAvatar.mutate(await fileToAvatarDataUrl(file));
    } catch (error) {
      toast.error(getErrorMessage(error));
    }
  };

  if (!user) return null;
  const active = data?.active ?? user.active;
  const currentName = data?.name ?? user.name;
  const name = draftName ?? currentName;

  return (
    <Dialog open={open} onOpenChange={value => { if (!value) setDraftName(null); onOpenChange(value); }}>
      <DialogContent className="flex max-h-[90vh] max-w-xl flex-col gap-0 overflow-hidden p-0 [&>button]:z-10 [&>button]:text-primary-foreground [&>button]:opacity-90">
        <DialogTitle className="sr-only">Thông tin cá nhân</DialogTitle>
        <DialogDescription className="sr-only">
          Xem thông tin tài khoản, cập nhật họ tên hiển thị và ảnh đại diện.
        </DialogDescription>

        <div className="min-h-0 flex-1 overflow-y-auto">
        <div className="relative h-28 shrink-0 overflow-hidden bg-primary">
          <div className="absolute -right-12 -top-20 size-56 rounded-full bg-white/10" />
          <div className="absolute -bottom-16 left-1/3 size-44 rounded-full bg-white/[0.07]" />
          <div className="absolute left-6 top-5 size-16 rounded-full bg-white/[0.06]" />
        </div>

        <div className="px-7 pb-7">
          <div className="-mt-12 flex items-end gap-4">
            <div className="group relative shrink-0 rounded-full ring-4 ring-card">
              <UserAvatar className="size-24 text-3xl" />
              <button
                type="button"
                onClick={() => fileInput.current?.click()}
                disabled={busy}
                aria-label="Đổi ảnh đại diện"
                className="absolute inset-0 grid place-items-center rounded-full bg-black/45 text-white opacity-0 transition-opacity focus-visible:opacity-100 focus-visible:outline-none group-hover:opacity-100 disabled:opacity-100"
              >
                {busy ? <Loader2 className="size-6 animate-spin" /> : <Camera className="size-6" />}
              </button>
              <span
                aria-hidden
                className="pointer-events-none absolute bottom-0 right-0 grid size-8 place-items-center rounded-full bg-card text-primary shadow-pop ring-2 ring-card"
              >
                <Camera className="size-4" />
              </span>
            </div>
            <div className="min-w-0 pb-[5px]">
              <div className="flex flex-wrap items-center gap-2">
                <h2 className="truncate text-xl font-semibold leading-tight">{currentName}</h2>
                <StatusBadge
                  status={active ? "Hoạt động" : "Đã khóa"}
                  tone={active ? "success" : "neutral"}
                />
              </div>
              <p className="truncate text-sm text-muted-foreground">{user.email}</p>
            </div>
          </div>

          <form className="mt-5 grid gap-2" onSubmit={event => {
            event.preventDefault();
            if (name.trim() && name.trim() !== currentName && !updateName.isPending) {
              updateName.mutate(name.trim(), { onSuccess: () => setDraftName(null) });
            }
          }}>
            <label htmlFor="profile-display-name" className="text-sm font-medium">Họ tên hiển thị</label>
            <div className="flex gap-2">
              <Input id="profile-display-name" value={name} maxLength={150} required disabled={updateName.isPending}
                onChange={event => setDraftName(event.target.value)} />
              <Button type="submit" disabled={updateName.isPending || !name.trim() || name.trim() === currentName}>Lưu họ tên</Button>
            </div>
          </form>

          <input
            ref={fileInput}
            type="file"
            accept={AVATAR_ACCEPT.join(",")}
            className="hidden"
            onChange={(e) => {
              void onPick(e.target.files?.[0]);
              // Cho phép chọn lại đúng tệp vừa chọn
              e.target.value = "";
            }}
          />
          <div className="mt-4 flex flex-wrap items-center gap-2">
            <Button
              size="sm"
              variant="outline"
              disabled={busy}
              onClick={() => fileInput.current?.click()}
            >
              <Camera className="size-4" />
              {data?.avatar ? "Đổi ảnh" : "Tải ảnh lên"}
            </Button>
            {data?.avatar && (
              <Button
                size="sm"
                variant="ghost"
                disabled={busy}
                className="text-destructive hover:text-destructive"
                onClick={() => updateAvatar.mutate(null)}
              >
                <Trash2 className="size-4" />
                Xóa ảnh
              </Button>
            )}
            <span className="text-xs text-muted-foreground">PNG, JPG hoặc WebP · tối đa 5 MB</span>
          </div>

          {data ? (
            <Details profile={data} />
          ) : profile.isError ? (
            <p className="mt-8 text-center text-sm text-destructive">
              {getErrorMessage(profile.error)}
            </p>
          ) : (
            <div className="mt-10 grid place-items-center text-muted-foreground">
              <Loader2 className="size-5 animate-spin" />
              <span className="sr-only">Đang tải</span>
            </div>
          )}
        </div>
        </div>
      </DialogContent>
    </Dialog>
  );
}
