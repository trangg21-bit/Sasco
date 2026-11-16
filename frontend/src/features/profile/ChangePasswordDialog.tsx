import { useState, type FormEvent } from "react";
import { Check, Circle, Eye, EyeOff, KeyRound, Loader2 } from "lucide-react";
import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { PASSWORD_MIN_LENGTH } from "@/constants/profile.constants";
import { useChangePassword } from "@/hooks/profile.hooks";
import { cn } from "@/lib/utils";

function PasswordField({
  id,
  label,
  value,
  onChange,
  autoComplete,
  disabled,
}: {
  id: string;
  label: string;
  value: string;
  onChange: (value: string) => void;
  autoComplete: "current-password" | "new-password";
  disabled: boolean;
}) {
  const [visible, setVisible] = useState(false);
  return (
    <div className="space-y-1.5">
      <Label htmlFor={id}>{label}</Label>
      <div className="relative">
        <Input
          id={id}
          type={visible ? "text" : "password"}
          value={value}
          onChange={(e) => onChange(e.target.value)}
          autoComplete={autoComplete}
          disabled={disabled}
          className="pr-11"
        />
        <button
          type="button"
          onClick={() => setVisible((v) => !v)}
          disabled={disabled}
          aria-label={visible ? "Ẩn mật khẩu" : "Hiện mật khẩu"}
          aria-pressed={visible}
          className="absolute inset-y-0 right-0 grid w-11 place-items-center rounded-r-xl text-muted-foreground hover:text-foreground focus-visible:outline-none disabled:opacity-50"
        >
          {visible ? <EyeOff className="size-4" /> : <Eye className="size-4" />}
        </button>
      </div>
    </div>
  );
}

function Rule({ ok, children }: { ok: boolean; children: string }) {
  const Icon = ok ? Check : Circle;
  return (
    <li
      className={cn(
        "flex items-center gap-2 text-xs",
        ok ? "text-success" : "text-muted-foreground",
      )}
    >
      <Icon className={ok ? "size-3.5" : "size-2.5"} />
      {children}
    </li>
  );
}

/** Tự đổi mật khẩu: nhập mật khẩu hiện tại, mật khẩu mới và xác nhận. Mở từ menu tài khoản. */
export function ChangePasswordDialog({
  open,
  onOpenChange,
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
}) {
  const [current, setCurrent] = useState("");
  const [next, setNext] = useState("");
  const [confirm, setConfirm] = useState("");
  const change = useChangePassword(() => close(false));

  function close(value: boolean) {
    onOpenChange(value);
    if (!value) {
      setCurrent("");
      setNext("");
      setConfirm("");
      change.reset();
    }
  }

  const longEnough = next.length >= PASSWORD_MIN_LENGTH;
  const different = next.length > 0 && next !== current;
  const matches = confirm.length > 0 && confirm === next;
  const valid = current.length > 0 && longEnough && different && matches;

  const submit = (e: FormEvent) => {
    e.preventDefault();
    if (valid && !change.isPending) change.mutate({ currentPassword: current, newPassword: next });
  };

  return (
    <Dialog open={open} onOpenChange={close}>
      <DialogContent className="max-w-md">
        <DialogHeader className="flex-row items-center gap-3 space-y-0 text-left">
          <div className="grid size-11 shrink-0 place-items-center rounded-xl bg-primary-soft text-primary">
            <KeyRound className="size-5" />
          </div>
          <div className="space-y-1">
            <DialogTitle>Đổi mật khẩu</DialogTitle>
            <DialogDescription>Mật khẩu mới có hiệu lực ngay.</DialogDescription>
          </div>
        </DialogHeader>

        <form onSubmit={submit} className="space-y-4">
          <PasswordField
            id="current-password"
            label="Mật khẩu hiện tại"
            value={current}
            onChange={setCurrent}
            autoComplete="current-password"
            disabled={change.isPending}
          />
          <PasswordField
            id="new-password"
            label="Mật khẩu mới"
            value={next}
            onChange={setNext}
            autoComplete="new-password"
            disabled={change.isPending}
          />
          <PasswordField
            id="confirm-password"
            label="Nhập lại mật khẩu mới"
            value={confirm}
            onChange={setConfirm}
            autoComplete="new-password"
            disabled={change.isPending}
          />

          <ul className="space-y-1.5 rounded-xl bg-muted/50 p-3">
            <Rule ok={longEnough}>{`Ít nhất ${PASSWORD_MIN_LENGTH} ký tự`}</Rule>
            <Rule ok={different}>Khác mật khẩu hiện tại</Rule>
            <Rule ok={matches}>Hai lần nhập mật khẩu mới khớp nhau</Rule>
          </ul>

          <DialogFooter className="gap-2 sm:gap-0">
            <Button
              type="button"
              variant="outline"
              onClick={() => close(false)}
              disabled={change.isPending}
            >
              Hủy
            </Button>
            <Button type="submit" disabled={!valid || change.isPending}>
              {change.isPending && <Loader2 className="size-4 animate-spin" />}
              Đổi mật khẩu
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}
