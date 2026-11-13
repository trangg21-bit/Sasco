import {
  createContext,
  useContext,
  useEffect,
  useState,
  type FormEvent,
  type ReactNode,
} from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import {
  AlertCircle,
  ArrowRight,
  ArrowLeftRight,
  Boxes,
  Eye,
  EyeOff,
  LoaderCircle,
  LockKeyhole,
  Mail,
  ShieldCheck,
  UsersRound,
} from "lucide-react";
import logo from "@/assets/sasco-logo.png";
import {
  api,
  ApiRoute,
  AppEvent,
  getErrorMessage,
  HttpMethod,
  QueryKey,
  type AuthStatus,
  type SessionUser,
} from "@/lib/admin-api";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";

interface AuthContextValue {
  user: SessionUser | null;
  refresh: () => Promise<unknown>;
  logout: () => Promise<void>;
  can: (...permissions: string[]) => boolean;
}
const AuthContext = createContext<AuthContextValue | null>(null);
const LoginField = {
  Name: "login-name",
  Email: "login-email",
  Password: "login-password",
  Confirm: "login-confirm",
  Error: "login-error",
} as const;
const loginAreas = [
  {
    icon: Boxes,
    title: "Hàng hóa & tồn kho",
    description: "Theo dõi hàng hóa tại từng kho và cửa hàng.",
  },
  {
    icon: ArrowLeftRight,
    title: "Vận hành kho",
    description: "Quản lý nhập, xuất, điều chuyển và kiểm kê.",
  },
  {
    icon: UsersRound,
    title: "Quản trị tập trung",
    description: "Người dùng, nhóm quyền và ca làm việc.",
  },
] as const;

export function AuthProvider({ children }: { children: ReactNode }) {
  const client = useQueryClient();
  const status = useQuery({
    queryKey: [QueryKey.Auth],
    queryFn: () => api<AuthStatus>(ApiRoute.AuthStatus),
    retry: false,
    refetchInterval: 60_000,
  });
  const user = status.data?.user ?? null;
  useEffect(() => {
    const expire = () => {
      client.removeQueries({ queryKey: [QueryKey.Admin] });
      client.setQueryData<AuthStatus>([QueryKey.Auth], { needsSetup: false, user: null });
    };
    window.addEventListener(AppEvent.SessionExpired, expire);
    return () => window.removeEventListener(AppEvent.SessionExpired, expire);
  }, [client]);
  const logout = async () => {
    await api(ApiRoute.Logout, HttpMethod.Post);
    client.removeQueries({ queryKey: [QueryKey.Admin] });
    client.setQueryData<AuthStatus>([QueryKey.Auth], { needsSetup: false, user: null });
  };
  const value: AuthContextValue = {
    user,
    refresh: status.refetch,
    logout,
    can: (...permissions) =>
      permissions.some((permission) => user?.permissions.includes(permission)),
  };
  return (
    <AuthContext.Provider value={value}>
      {status.isPending ? (
        <div className="grid min-h-screen place-items-center text-sm text-muted-foreground">
          Đang kiểm tra phiên đăng nhập…
        </div>
      ) : status.isError ? (
        <div className="grid min-h-screen place-items-center">
          <div className="space-y-4 text-center">
            <p role="alert">Không thể kết nối backend: {getErrorMessage(status.error)}</p>
            <Button onClick={() => void status.refetch()}>Thử lại</Button>
          </div>
        </div>
      ) : user ? (
        children
      ) : (
        <LoginScreen needsSetup={status.data.needsSetup} onSuccess={() => status.refetch()} />
      )}
    </AuthContext.Provider>
  );
}

function LoginScreen({
  needsSetup,
  onSuccess,
}: {
  needsSetup: boolean;
  onSuccess: () => Promise<unknown>;
}) {
  const [name, setName] = useState("");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [confirm, setConfirm] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const submit = async (event: FormEvent) => {
    event.preventDefault();
    if (needsSetup && password !== confirm) {
      setError("Mật khẩu xác nhận không khớp.");
      return;
    }
    setBusy(true);
    setError("");
    try {
      await api(
        needsSetup ? ApiRoute.Setup : ApiRoute.Login,
        HttpMethod.Post,
        needsSetup ? { name, email, password } : { email, password },
      );
      setPassword("");
      setConfirm("");
      await onSuccess();
    } catch (caught) {
      setError(getErrorMessage(caught));
    } finally {
      setBusy(false);
    }
  };
  return (
    <main className="relative isolate flex min-h-svh flex-col items-center justify-center overflow-hidden bg-background px-4 py-8 sm:px-8 lg:p-12">
      <div aria-hidden="true" className="pointer-events-none absolute inset-0 -z-10 overflow-hidden">
        <svg className="absolute inset-0 size-full text-primary/[0.035]" xmlns="http://www.w3.org/2000/svg">
          <defs>
            <pattern id="login-grid" width="64" height="64" patternUnits="userSpaceOnUse">
              <path d="M 64 0 H 0 V 64" fill="none" stroke="currentColor" strokeWidth="1" />
            </pattern>
          </defs>
          <rect width="100%" height="100%" fill="url(#login-grid)" />
        </svg>
        <div className="absolute -left-60 -top-72 size-[680px] rounded-full border border-primary/10 bg-primary/[0.025]" />
        <div className="absolute -left-36 -top-48 size-[680px] rounded-full border border-primary/[0.06]" />
        <div className="absolute -bottom-80 -right-52 size-[720px] rounded-full border border-accent/15 bg-accent/[0.025]" />
        <div className="absolute -bottom-56 -right-28 size-[720px] rounded-full border border-accent/10" />
      </div>
      <section data-busy={busy} className="login-panel grid w-full max-w-md overflow-hidden rounded-3xl border border-border/70 bg-card shadow-pop lg:max-w-[1440px] lg:grid-cols-[1.2fr_1fr]">
        <aside className="hidden flex-col bg-primary p-10 text-primary-foreground lg:flex xl:p-12">
          <div className="w-fit rounded-xl bg-white px-4 py-3">
            <img src={logo} alt="SASCO" className="h-9 w-auto" />
          </div>
          <div className="mb-5 mt-8">
            <p className="mb-4 text-[11px] font-semibold uppercase tracking-[0.18em] text-primary-foreground/65">
              Nền tảng vận hành nội bộ
            </p>
            <h2 className="text-[36px] font-semibold leading-tight tracking-tight xl:text-[44px]">
              Quản lý kho
              <br />& cửa hàng
            </h2>
            <p className="mt-4 max-w-md text-sm leading-6 text-primary-foreground/75">
              Không gian làm việc tập trung cho đội ngũ vận hành SASCO.
            </p>
          </div>
          <svg aria-hidden="true" viewBox="0 0 600 230" className="login-warehouse h-48 w-full text-primary-foreground" fill="none">
            <path d="M12 148H588M34 142V49L300 12L566 49V142" stroke="currentColor" strokeOpacity=".25" strokeWidth="2" />
            <path d="M61 139V64H539V139M61 103H539M220 64V139M380 64V139" stroke="currentColor" strokeOpacity=".45" strokeWidth="2" />
            {[80, 140, 240, 300, 400, 460].map((x, index) => (
              <g key={x} className="login-shelf" style={{ animationDelay: `${index * 0.7}s` }}>
                <rect x={x} y="73" width="42" height="28" rx="3" fill="currentColor" fillOpacity=".09" stroke="currentColor" strokeOpacity=".4" />
                <path d={`M${x + 17} 74v9h8v-9`} stroke="currentColor" strokeOpacity=".5" />
                <rect x={x} y="111" width="42" height="27" rx="3" fill="currentColor" fillOpacity=".14" stroke="currentColor" strokeOpacity=".4" />
              </g>
            ))}
            <path className="login-scan" d="M44 58V142" stroke="currentColor" strokeWidth="3" strokeOpacity=".8" />
            <circle className="login-beacon" cx="300" cy="38" r="4" fill="currentColor" fillOpacity=".7" />
            <rect x="40" y="204" width="305" height="8" rx="4" stroke="currentColor" strokeOpacity=".5" />
            {[55, 80, 105, 130, 155, 180, 205, 230, 255, 280, 305, 330].map((x) => (
              <circle key={x} cx={x} cy="208" r="2" fill="currentColor" fillOpacity=".45" />
            ))}
            <path d="M60 213v10M325 213v10M365 208h26m-5-5 5 5-5 5" stroke="currentColor" strokeOpacity=".4" strokeWidth="2" />
            {[0, -2, -4].map((delay) => (
              <g key={delay} className="login-parcel" style={{ animationDelay: `${delay}s` }}>
                <rect x="48" y="174" width="33" height="29" rx="3" fill="currentColor" fillOpacity=".2" stroke="currentColor" strokeOpacity=".7" />
                <path d="M60 175v9h9v-9M53 196h7" stroke="currentColor" strokeOpacity=".7" />
              </g>
            ))}
            <g className="login-forklift" stroke="currentColor" strokeWidth="2" strokeLinejoin="round">
              <path d="M435 202v-23h30v23h-30ZM440 179v-20h20l8 20M478 156v47h25M473 161v42" fill="currentColor" fillOpacity=".12" />
              <path d="M448 179v-12M449 171h9M465 193h8" />
              <circle cx="441" cy="207" r="5" fill="var(--primary)" />
              <circle cx="465" cy="207" r="5" fill="var(--primary)" />
              <g className="login-forklift-load">
                <rect x="482" y="173" width="26" height="27" rx="2" fill="currentColor" fillOpacity=".2" />
                <path d="M492 174v8h7v-8" strokeOpacity=".7" />
              </g>
            </g>
            <path d="M408 220h152" stroke="currentColor" strokeOpacity=".2" />
          </svg>
          <p className="mb-6 text-[10px] text-primary-foreground/60">
            Nhập kho · Lưu trữ · Xuất kho
          </p>
          <div className="grid gap-5 xl:grid-cols-3 xl:gap-4">
            {loginAreas.map((area) => (
              <div key={area.title} className="flex items-start gap-3.5 xl:flex-col xl:gap-2.5">
                <span className="grid size-10 shrink-0 place-items-center rounded-xl border border-primary-foreground/15 bg-primary-foreground/10">
                  <area.icon className="size-[18px]" strokeWidth={1.7} />
                </span>
                <div className="pt-0.5">
                  <p className="text-sm font-medium">{area.title}</p>
                  <p className="mt-1 text-xs leading-5 text-primary-foreground/65">
                    {area.description}
                  </p>
                </div>
              </div>
            ))}
          </div>
          <div className="mt-8 flex items-center gap-2 border-t border-primary-foreground/15 pt-5 text-xs text-primary-foreground/65">
            <ShieldCheck className="size-4 shrink-0" />
            Dành cho nhân sự được cấp quyền truy cập
          </div>
        </aside>

        <div className="flex flex-col justify-center px-6 py-9 sm:px-10 lg:px-14 lg:py-12">
          <img src={logo} alt="SASCO" className="mb-9 h-9 w-auto self-start lg:hidden" />
          <div className="mb-8">
            <div className="mb-5 flex size-11 items-center justify-center rounded-xl border border-primary/10 bg-primary-soft text-primary">
              <LockKeyhole className="size-5" strokeWidth={1.8} />
            </div>
            <p className="mb-2 text-[11px] font-semibold uppercase tracking-[0.13em] text-muted-foreground">
              {needsSetup ? "Bắt đầu thiết lập" : "Chào mừng bạn trở lại"}
            </p>
            <h1 className="text-[26px] font-semibold leading-tight tracking-tight text-foreground">
              {needsSetup ? "Khởi tạo quản trị viên" : "Đăng nhập hệ thống kho"}
            </h1>
            <p className="mt-3 text-sm leading-6 text-muted-foreground">
              {needsSetup
                ? "Tạo tài khoản quản trị đầu tiên để thiết lập và quản lý hệ thống."
                : "Sử dụng tài khoản được quản trị viên cấp."}
            </p>
          </div>

          <form onSubmit={submit} className="login-form space-y-5" aria-busy={busy}>
            <fieldset disabled={busy} className="space-y-5">
              {needsSetup && (
                <div className="space-y-2">
                  <Label htmlFor={LoginField.Name}>Họ tên</Label>
                  <Input
                    id={LoginField.Name}
                    className="h-12 shadow-none"
                    autoComplete="name"
                    required
                    maxLength={150}
                    placeholder="Nhập họ và tên"
                    value={name}
                    onChange={(e) => setName(e.target.value)}
                  />
                </div>
              )}
              <div className="space-y-2">
                <Label htmlFor={LoginField.Email}>{needsSetup ? "Email" : "Tên đăng nhập"}</Label>
                <div className="relative">
                  <Mail
                    className="pointer-events-none absolute left-3.5 top-1/2 size-[18px] -translate-y-1/2 text-muted-foreground/70"
                    strokeWidth={1.7}
                  />
                  <Input
                    id={LoginField.Email}
                    className="h-12 pl-11 shadow-none"
                    type={needsSetup ? "email" : "text"}
                    autoComplete="username"
                    autoCapitalize="none"
                    spellCheck={false}
                    required={needsSetup}
                    maxLength={needsSetup ? 254 : undefined}
                    placeholder={needsSetup ? "Nhập email của bạn" : "Nhập tên đăng nhập"}
                    value={email}
                    aria-describedby={error ? LoginField.Error : undefined}
                    onChange={(e) => setEmail(e.target.value)}
                  />
                </div>
              </div>
              <div className="space-y-2">
                <Label htmlFor={LoginField.Password}>Mật khẩu</Label>
                <LoginPasswordInput
                  id={LoginField.Password}
                  value={password}
                  onChange={setPassword}
                  autoComplete={needsSetup ? "new-password" : "current-password"}
                  minLength={needsSetup ? 10 : undefined}
                  disabled={busy}
                  describedBy={error ? LoginField.Error : undefined}
                />
                {needsSetup && <p className="text-xs text-muted-foreground">Tối thiểu 10 ký tự.</p>}
              </div>
              {needsSetup && (
                <div className="space-y-2">
                  <Label htmlFor={LoginField.Confirm}>Xác nhận mật khẩu</Label>
                  <LoginPasswordInput
                    id={LoginField.Confirm}
                    value={confirm}
                    onChange={setConfirm}
                    autoComplete="new-password"
                    minLength={10}
                    disabled={busy}
                  />
                </div>
              )}
            </fieldset>
            {error && (
              <div
                id={LoginField.Error}
                role="alert"
                className="login-error flex items-start gap-2.5 rounded-xl border border-destructive/15 bg-danger-soft px-3.5 py-3 text-sm text-destructive"
              >
                <AlertCircle className="mt-0.5 size-4 shrink-0" />
                <p>{error}</p>
              </div>
            )}
            <Button
              className="login-submit relative h-12 w-full justify-between overflow-hidden rounded-xl px-4 text-sm font-semibold"
              disabled={busy}
              type="submit"
            >
              <span>
                {busy ? "Đang xử lý…" : needsSetup ? "Tạo tài khoản quản trị" : "Đăng nhập"}
              </span>
              {busy ? (
                <LoaderCircle className="size-[18px] animate-spin" />
              ) : (
                <ArrowRight className="size-[18px]" />
              )}
            </Button>
          </form>

          <div className="mt-7 border-t border-border/70 pt-5 text-xs leading-5 text-muted-foreground">
            {needsSetup
              ? "Tài khoản này sẽ quản lý người dùng, nhóm quyền và cấu hình vận hành."
              : "Chưa có tài khoản hoặc quên mật khẩu? Liên hệ quản trị viên hệ thống để được hỗ trợ."}
          </div>
        </div>
      </section>
      <p className="mt-6 text-center text-[11px] text-muted-foreground/70">
        SASCO · Hệ thống quản lý kho nội bộ
      </p>
    </main>
  );
}

function LoginPasswordInput({
  id,
  value,
  onChange,
  autoComplete,
  minLength,
  disabled,
  describedBy,
}: {
  id: string;
  value: string;
  onChange: (value: string) => void;
  autoComplete: "current-password" | "new-password";
  minLength?: number | undefined;
  disabled: boolean;
  describedBy?: string | undefined;
}) {
  const [visible, setVisible] = useState(false);
  return (
    <div className="relative">
      <LockKeyhole
        className="pointer-events-none absolute left-3.5 top-1/2 size-[18px] -translate-y-1/2 text-muted-foreground/70"
        strokeWidth={1.7}
      />
      <Input
        id={id}
        type={visible ? "text" : "password"}
        className="h-12 pl-11 pr-12 shadow-none"
        autoComplete={autoComplete}
        required={minLength !== undefined}
        minLength={minLength}
        maxLength={minLength !== undefined ? 128 : undefined}
        placeholder="Nhập mật khẩu"
        value={value}
        onChange={(e) => onChange(e.target.value)}
        disabled={disabled}
        aria-describedby={describedBy}
      />
      <button
        type="button"
        className="absolute inset-y-0 right-0 grid w-12 place-items-center rounded-r-xl text-muted-foreground hover:text-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring disabled:cursor-not-allowed disabled:opacity-50"
        aria-label={visible ? "Ẩn mật khẩu" : "Hiện mật khẩu"}
        aria-pressed={visible}
        onClick={() => setVisible((previous) => !previous)}
        disabled={disabled}
      >
        {visible ? <EyeOff className="size-[18px]" /> : <Eye className="size-[18px]" />}
      </button>
    </div>
  );
}

export function useAuth() {
  const context = useContext(AuthContext);
  if (!context) throw new Error("useAuth must be used inside AuthProvider");
  return context;
}
export const userInitials = (name: string) =>
  name
    .trim()
    .split(/\s+/)
    .slice(-2)
    .map((part) => part[0])
    .join("")
    .toUpperCase();
