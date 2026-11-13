import {
  createContext,
  useContext,
  useEffect,
  useState,
  type FormEvent,
  type ReactNode,
} from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { LogIn, ShieldCheck } from "lucide-react";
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
    <main className="grid min-h-screen place-items-center bg-background px-4 py-10">
      <section className="w-full max-w-md rounded-2xl bg-card p-8 shadow-card">
        <img src={logo} alt="SASCO" className="mb-8 h-10 w-auto" />
        <div className="mb-6 flex items-start gap-3">
          <ShieldCheck className="mt-1 size-6 text-primary" />
          <div>
            <h1 className="text-xl font-semibold">
              {needsSetup ? "Khởi tạo quản trị viên" : "Đăng nhập hệ thống kho"}
            </h1>
            <p className="mt-2 text-sm text-muted-foreground">
              {needsSetup
                ? "Tạo tài khoản quản trị đầu tiên để bắt đầu cấu hình người dùng, nhóm, ca làm việc và kho/cửa hàng."
                : "Sử dụng tài khoản được quản trị viên cấp."}
            </p>
          </div>
        </div>
        <form onSubmit={submit} className="space-y-4">
          {needsSetup && (
            <div className="space-y-2">
              <Label htmlFor="login-name">Họ tên</Label>
              <Input
                id="login-name"
                autoComplete="name"
                required
                maxLength={150}
                value={name}
                onChange={(e) => setName(e.target.value)}
              />
            </div>
          )}
          <div className="space-y-2">
            <Label htmlFor="login-email">Email</Label>
            <Input
              id="login-email"
              type="email"
              autoComplete="username"
              required
              maxLength={254}
              value={email}
              onChange={(e) => setEmail(e.target.value)}
            />
          </div>
          <div className="space-y-2">
            <Label htmlFor="login-password">Mật khẩu</Label>
            <Input
              id="login-password"
              type="password"
              autoComplete={needsSetup ? "new-password" : "current-password"}
              required
              minLength={needsSetup ? 10 : 1}
              maxLength={128}
              value={password}
              onChange={(e) => setPassword(e.target.value)}
            />
            {needsSetup && <p className="text-xs text-muted-foreground">Tối thiểu 10 ký tự.</p>}
          </div>
          {needsSetup && (
            <div className="space-y-2">
              <Label htmlFor="login-confirm">Xác nhận mật khẩu</Label>
              <Input
                id="login-confirm"
                type="password"
                autoComplete="new-password"
                required
                value={confirm}
                onChange={(e) => setConfirm(e.target.value)}
              />
            </div>
          )}
          {error && (
            <p role="alert" className="text-sm text-destructive">
              {error}
            </p>
          )}
          <Button className="w-full" disabled={busy} type="submit">
            <LogIn className="size-4" />
            {busy ? "Đang xử lý…" : needsSetup ? "Tạo tài khoản quản trị" : "Đăng nhập"}
          </Button>
        </form>
      </section>
    </main>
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
