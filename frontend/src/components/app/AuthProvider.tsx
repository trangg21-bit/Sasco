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
  Headphones,
  LoaderCircle,
  LockKeyhole,
  Mail,
  Phone,
  RotateCw,
  ServerOff,
  ShieldCheck,
  User,
  UsersRound,
} from "lucide-react";
import { toast } from "sonner";
import logo from "@/assets/sasco-logo.png";
import loginBg from "@/assets/login-bg.jpg";
import loginHero from "@/assets/login-hero.svg";
// ?no-inline: giữ SVG thành tệp riêng, không để Vite nhúng thành data URI
import loginPetal from "@/assets/login-petal.svg?no-inline";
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
import { clearSessionWorkspace } from "./workspace";
import { DeveloperLogos } from "./DeveloperLogos";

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
  const [retrying, setRetrying] = useState(false);
  const user = status.data?.user ?? null;

  const handleRetry = async () => {
    setRetrying(true);
    try {
      client.resetQueries({ queryKey: [QueryKey.Auth] });
      await status.refetch();
    } catch {
      // ignore
    } finally {
      setRetrying(false);
    }
  };

  useEffect(() => {
    const expire = () => {
      clearSessionWorkspace();
      client.removeQueries({ queryKey: [QueryKey.Admin] });
      client.setQueryData<AuthStatus>([QueryKey.Auth], { needsSetup: false, user: null });
    };
    window.addEventListener(AppEvent.SessionExpired, expire);
    return () => window.removeEventListener(AppEvent.SessionExpired, expire);
  }, [client]);
  const logout = async () => {
    await api(ApiRoute.Logout, HttpMethod.Post);
    clearSessionWorkspace();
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
        <div className="grid min-h-screen place-items-center p-4 bg-slate-50/50">
          <div className="w-full max-w-md rounded-2xl border border-slate-200 bg-white p-6 shadow-card text-center space-y-4">
            <div className="mx-auto grid size-12 place-items-center rounded-2xl bg-destructive/10 text-destructive">
              <ServerOff className="size-6" />
            </div>
            <div className="space-y-1">
              <h2 className="text-base font-bold text-slate-900">
                Không thể kết nối máy chủ backend
              </h2>
              <p role="alert" className="text-xs text-muted-foreground break-words">
                {getErrorMessage(status.error)}
              </p>
            </div>
            <div className="flex items-center justify-center pt-2">
              <Button
                onClick={handleRetry}
                disabled={retrying || status.isFetching}
                className="w-full sm:w-auto gap-2"
              >
                {retrying || status.isFetching ? (
                  <>
                    <LoaderCircle className="size-4 animate-spin" />
                    Đang thử lại…
                  </>
                ) : (
                  <>
                    <RotateCw className="size-4" />
                    Thử lại
                  </>
                )}
              </Button>
            </div>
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
  const [remember, setRemember] = useState(true);
  const [forgotPasswordOpen, setForgotPasswordOpen] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const submit = async (event: FormEvent) => {
    event.preventDefault();
    if (needsSetup && password !== confirm) {
      setError("Mật khẩu xác nhận không khớp.");
      return;
    }
    setBusy(true);
    try {
      await api(
        needsSetup ? ApiRoute.Setup : ApiRoute.Login,
        HttpMethod.Post,
        needsSetup ? { name, email, password } : { email, password },
      );
      setError("");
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
    <main
      className="relative flex min-h-screen flex-col items-center justify-center bg-cover bg-center bg-no-repeat p-4 sm:p-6 lg:p-8 xl:p-10"
      style={{ backgroundImage: `url(${loginBg})` }}
    >
      <section
        data-busy={busy}
        className="login-panel relative w-full max-w-[1240px] overflow-hidden rounded-[32px] sm:rounded-[36px] bg-[#042856] shadow-2xl shadow-blue-950/20 lg:h-[680px]"
      >
        <div className="grid h-full min-h-[620px] lg:min-h-0 lg:h-full grid-cols-1 lg:grid-cols-2">
          {/* Cột trái: Ảnh giới thiệu kho vận SASCO hoàn chỉnh theo thiết kế */}
          <aside className="relative hidden select-none overflow-hidden rounded-l-[32px] sm:rounded-l-[36px] bg-[#042856] lg:block lg:h-full">
            <img
              src={loginHero}
              alt="Hệ thống quản lý kho & cửa hàng SASCO"
              className="h-full w-full object-cover object-center"
            />
          </aside>

          {/* Cột phải: Form đăng nhập / khởi tạo */}
          <div className="relative flex h-full flex-col justify-between overflow-hidden rounded-r-[32px] sm:rounded-r-[36px] bg-white p-7 sm:p-9 lg:p-10 xl:p-11 lg:h-full">
            {/* Biểu tượng SASCO (vector, một màu) làm họa tiết ở góc trên bên phải */}
            <img
              src={loginPetal}
              alt=""
              aria-hidden="true"
              className="pointer-events-none absolute -right-14 -top-14 size-64 select-none opacity-70 sm:size-80"
            />

            <div className="relative z-10">
              <img src={logo} alt="SASCO" className="mb-6 h-8 w-auto lg:hidden" />

              <div className="mb-5 sm:mb-6">
                <div className="mb-3 inline-flex size-11 items-center justify-center rounded-2xl border border-sky-100 bg-sky-50 text-[#0B448C]">
                  <LockKeyhole className="size-5.5" strokeWidth={2} />
                </div>
                <p className="text-[11px] font-bold uppercase tracking-wider text-[#0B448C]">
                  {needsSetup ? "BẮT ĐẦU THIẾT LẬP" : "CHÀO MỪNG BẠN TRỞ LẠI"}
                </p>
                <h2 className="mt-1 text-2xl sm:text-[26px] font-bold tracking-tight text-slate-800">
                  {needsSetup ? "Khởi tạo quản trị viên" : "Đăng nhập hệ thống kho"}
                </h2>
                <p className="mt-1 text-xs sm:text-sm text-slate-500">
                  {needsSetup
                    ? "Tạo tài khoản quản trị đầu tiên để thiết lập và quản lý hệ thống."
                    : "Sử dụng tài khoản được quản trị viên cấp."}
                </p>
              </div>

              <form onSubmit={submit} className="login-form space-y-4 sm:space-y-4.5" aria-busy={busy}>
                <div className="space-y-3.5 sm:space-y-4">
                  {needsSetup && (
                    <div className="space-y-1.5">
                      <Label htmlFor={LoginField.Name} className="text-sm font-semibold text-slate-700">
                        Họ tên <span className="text-destructive font-bold">*</span>
                      </Label>
                      <Input
                        id={LoginField.Name}
                        className="h-12 rounded-xl border border-slate-200 text-sm shadow-none focus-visible:border-[#0B448C] focus-visible:ring-[#0B448C]/15"
                        autoComplete="name"
                        required
                        maxLength={150}
                        placeholder="Nhập họ và tên"
                        value={name}
                        onChange={(e) => setName(e.target.value)}
                      />
                    </div>
                  )}

                  <div className="space-y-1.5">
                    <Label htmlFor={LoginField.Email} className="text-sm font-semibold text-slate-700">
                      {needsSetup ? (
                        <>
                          Email <span className="text-destructive font-bold">*</span>
                        </>
                      ) : (
                        "Tên đăng nhập"
                      )}
                    </Label>
                    <div className="relative">
                      {needsSetup ? (
                        <Mail
                          className="pointer-events-none absolute left-4 top-1/2 size-5 -translate-y-1/2 text-slate-400"
                          strokeWidth={1.7}
                        />
                      ) : (
                        <User
                          className="pointer-events-none absolute left-4 top-1/2 size-5 -translate-y-1/2 text-slate-400"
                          strokeWidth={1.7}
                        />
                      )}
                      <Input
                        id={LoginField.Email}
                        className="h-12 rounded-xl border border-slate-200 pl-12 pr-4 text-sm shadow-none placeholder:text-slate-400 focus-visible:border-[#0B448C] focus-visible:ring-[#0B448C]/15"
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

                  <div className="space-y-1.5">
                    <Label htmlFor={LoginField.Password} className="text-sm font-semibold text-slate-700">
                      Mật khẩu{needsSetup && <span className="text-destructive font-bold"> *</span>}
                    </Label>
                    <LoginPasswordInput
                      id={LoginField.Password}
                      value={password}
                      onChange={setPassword}
                      autoComplete={needsSetup ? "new-password" : "current-password"}
                      minLength={needsSetup ? 10 : undefined}
                      disabled={false}
                      describedBy={error ? LoginField.Error : undefined}
                    />
                    {needsSetup && <p className="text-[11px] text-muted-foreground">Tối thiểu 10 ký tự.</p>}
                  </div>

                  {needsSetup && (
                    <div className="space-y-1.5">
                      <Label htmlFor={LoginField.Confirm} className="text-sm font-semibold text-slate-700">
                        Xác nhận mật khẩu <span className="text-destructive font-bold">*</span>
                      </Label>
                      <LoginPasswordInput
                        id={LoginField.Confirm}
                        value={confirm}
                        onChange={setConfirm}
                        autoComplete="new-password"
                        minLength={10}
                        disabled={false}
                      />
                    </div>
                  )}

                  {!needsSetup && (
                    <div className="flex items-center justify-between pt-0.5 text-sm">
                      <label className="flex cursor-pointer select-none items-center gap-2 text-slate-600">
                        <input
                          type="checkbox"
                          checked={remember}
                          onChange={(e) => setRemember(e.target.checked)}
                          className="size-4.5 rounded border-slate-300 text-[#0B448C] focus:ring-[#0B448C]/20"
                        />
                        <span>Ghi nhớ đăng nhập</span>
                      </label>
                      <button
                        type="button"
                        onClick={() => setForgotPasswordOpen(true)}
                        className="font-medium text-[#0B448C] hover:underline"
                      >
                        Quên mật khẩu?
                      </button>
                    </div>
                  )}
                </div>

                {error && (
                  <div
                    id={LoginField.Error}
                    role="alert"
                    className="login-error flex items-start gap-2.5 rounded-xl border border-destructive/20 bg-destructive/10 px-3.5 py-2.5 text-xs text-destructive"
                  >
                    <AlertCircle className="mt-0.5 size-4 shrink-0" />
                    <p>{error}</p>
                  </div>
                )}

                <Button
                  className="login-submit relative flex h-12 w-full items-center justify-center gap-2 rounded-xl bg-gradient-to-r from-[#0C58A9] to-[#083E7D] text-base font-semibold text-white shadow-sm transition-all hover:from-[#0B4B90] hover:to-[#07346A] hover:shadow-md"
                  disabled={busy}
                  type="submit"
                >
                  <span>
                    {busy ? "Đang xử lý…" : needsSetup ? "Tạo tài khoản quản trị" : "Đăng nhập"}
                  </span>
                  {busy ? (
                    <LoaderCircle className="size-4.5 animate-spin" />
                  ) : (
                    <ArrowRight className="size-4.5" />
                  )}
                </Button>
              </form>
            </div>

            {/* Thông tin hỗ trợ và đơn vị phát triển ở đáy cột đăng nhập */}
            <div className="relative z-10 mt-6 shrink-0">
              <div className="flex items-center gap-3.5 rounded-2xl border border-slate-100 bg-slate-50/90 p-3.5">
                <div className="grid size-11 shrink-0 place-items-center rounded-xl border border-slate-200/60 bg-white text-[#0B448C] shadow-xs">
                  <Headphones className="size-5" />
                </div>
                <div className="text-left leading-tight">
                  <p className="text-xs text-slate-500">Chưa có tài khoản hoặc quên mật khẩu?</p>
                  <p className="mt-1 text-sm font-semibold text-slate-700">
                    Liên hệ quản trị viên:{" "}
                    <a href="tel:19001819" className="font-bold text-[#0B448C] hover:underline">
                      19001819
                    </a>
                  </p>
                </div>
              </div>
              <footer className="mt-4 border-t border-slate-100 pt-3 text-center">
                <p className="text-[11px] text-slate-500">Đơn vị phát triển</p>
                <div className="mt-2">
                  <DeveloperLogos />
                </div>
              </footer>
            </div>
          </div>
        </div>
      </section>

      {/* Popup thông báo khi bấm Quên mật khẩu */}
      <Dialog open={forgotPasswordOpen} onOpenChange={setForgotPasswordOpen}>
        <DialogContent className="max-w-md rounded-2xl p-6">
          <DialogHeader className="space-y-2">
            <div className="mx-auto flex size-12 items-center justify-center rounded-2xl bg-sky-50 text-[#0B448C]">
              <Headphones className="size-6" strokeWidth={2} />
            </div>
            <DialogTitle className="text-center text-lg font-bold text-slate-800">
              Quên mật khẩu đăng nhập?
            </DialogTitle>
            <DialogDescription className="text-center text-sm text-slate-500">
              Để bảo đảm an toàn dữ liệu kho vận SASCO, mật khẩu người dùng được quản trị viên cấp và quản lý tập trung.
            </DialogDescription>
          </DialogHeader>

          <div className="mt-2 space-y-3 rounded-xl border border-sky-100 bg-sky-50/60 p-4 text-sm">
            <p className="font-medium text-slate-700">
              Vui lòng liên hệ Quản trị viên hệ thống để được hỗ trợ cấp lại mật khẩu:
            </p>
            <div className="space-y-2.5 text-slate-600">
              <div className="flex items-center gap-2.5">
                <Phone className="size-4 shrink-0 text-[#0B448C]" />
                <span>Số điện thoại hỗ trợ:</span>
                <a
                  href="tel:02838488777"
                  className="font-bold text-[#0B448C] hover:underline"
                >
                  19001819
                </a>
              </div>
              <div className="flex items-center gap-2.5">
                <Mail className="size-4 shrink-0 text-[#0B448C]" />
                <span>Email hỗ trợ:</span>
                <a
                  href="mailto:admin@sasco.com.vn"
                  className="font-bold text-[#0B448C] hover:underline"
                >
                  admin@sasco.com.vn
                </a>
              </div>
            </div>
          </div>

          <DialogFooter className="mt-4 sm:justify-center">
            <Button
              type="button"
              className="w-full rounded-xl bg-[#0B448C] text-white hover:bg-[#083E7D]"
              onClick={() => setForgotPasswordOpen(false)}
            >
              Đã hiểu
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>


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
        className="pointer-events-none absolute left-4 top-1/2 size-5 -translate-y-1/2 text-slate-400"
        strokeWidth={1.7}
      />
      <Input
        id={id}
        type={visible ? "text" : "password"}
        className="h-12 rounded-xl border border-slate-200 pl-12 pr-11 text-sm shadow-none placeholder:text-slate-400 focus-visible:border-[#0B448C] focus-visible:ring-[#0B448C]/15"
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
        className="absolute inset-y-0 right-0 grid w-11 place-items-center rounded-r-xl text-slate-400 hover:text-slate-600 focus-visible:outline-none disabled:cursor-not-allowed disabled:opacity-50"
        aria-label={visible ? "Ẩn mật khẩu" : "Hiện mật khẩu"}
        aria-pressed={visible}
        onClick={() => setVisible((previous) => !previous)}
        disabled={disabled}
      >
        {visible ? <EyeOff className="size-4.5" /> : <Eye className="size-4.5" />}
      </button>
    </div>
  );
}

const fallbackAuthContext: AuthContextValue = {
  user: null,
  refresh: async () => { },
  logout: async () => { },
  can: () => false,
};

export function useAuth() {
  const context = useContext(AuthContext);
  if (!context) {
    return fallbackAuthContext;
  }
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
