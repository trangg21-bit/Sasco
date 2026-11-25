import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useState,
  type ReactNode,
} from "react";
import { useAuth } from "@/components/app/AuthProvider";
import {
  TOUR_ATTRIBUTE,
  TOUR_AUTO_START_DELAY_MS,
  TOUR_STEPS,
  type TourStep,
} from "@/constants/onboarding.constants";
import { hasSeenTour, markTourSeen } from "./onboarding-storage";
import { OnboardingTour } from "./OnboardingTour";

interface OnboardingContextValue {
  /** Mở lại hướng dẫn (dùng cho mục "Hướng dẫn sử dụng" trong menu tài khoản). */
  start: () => void;
}
const OnboardingContext = createContext<OnboardingContextValue | null>(null);

/** Chỉ giữ các bước có phần tử trên màn hình (người dùng không đủ quyền sẽ không có mục menu tương ứng). */
const availableSteps = () =>
  TOUR_STEPS.filter(
    (step) => !step.target || document.querySelector(`[${TOUR_ATTRIBUTE}="${step.target}"]`),
  );

/** Tự bật hướng dẫn lần đầu người dùng đăng nhập; mở lại thủ công qua `useOnboarding().start`. */
export function OnboardingProvider({ children }: { children: ReactNode }) {
  const auth = useAuth();
  const userId = auth?.user?.id;
  const [steps, setSteps] = useState<TourStep[] | null>(null);

  const start = useCallback(() => {
    const available = availableSteps();
    if (available.length > 0) setSteps(available);
  }, []);

  useEffect(() => {
    if (!userId || hasSeenTour(userId)) return;
    const timer = window.setTimeout(start, TOUR_AUTO_START_DELAY_MS);
    return () => window.clearTimeout(timer);
  }, [userId, start]);

  const handleClose = useCallback(() => {
    setSteps(null);
    if (userId) markTourSeen(userId);
  }, [userId]);

  const value = useMemo(() => ({ start }), [start]);
  return (
    <OnboardingContext.Provider value={value}>
      {children}
      {steps && <OnboardingTour steps={steps} onClose={handleClose} />}
    </OnboardingContext.Provider>
  );
}

export function useOnboarding() {
  const context = useContext(OnboardingContext);
  if (!context) throw new Error("useOnboarding must be used inside OnboardingProvider");
  return context;
}
