import {
  Bell,
  ClipboardCheck,
  LayoutDashboard,
  PanelLeftClose,
  ScanBarcode,
  ShieldCheck,
  ShoppingCart,
  Sparkles,
  UserRound,
  type LucideIcon,
} from "lucide-react";
import { NavSection } from "@/components/app/nav-groups";

/** Giá trị thuộc tính `data-tour` gắn trên các phần tử được hướng dẫn làm nổi bật. */
export enum TourTarget {
  Overview = "overview",
  Sales = "sales",
  Stocktake = "stocktake",
  ProductsRfid = "products_rfid",
  Admin = "admin",
  SidebarToggle = "sidebar-toggle",
  Notifications = "notifications",
  UserMenu = "user-menu",
}

export const TOUR_ATTRIBUTE = "data-tour";

/** Mỗi nhóm nghiệp vụ của menu trái ứng với một bước hướng dẫn. */
export const SECTION_TOUR_TARGET: Partial<Record<NavSection, TourTarget>> = {
  [NavSection.Sales]: TourTarget.Sales,
  [NavSection.Stocktake]: TourTarget.Stocktake,
  [NavSection.ProductsRfid]: TourTarget.ProductsRfid,
  [NavSection.Admin]: TourTarget.Admin,
};

/** Vị trí ưu tiên của hộp chú thích so với phần tử được làm nổi bật. */
export enum TourPlacement {
  Center = "center",
  Right = "right",
  Bottom = "bottom",
}

export interface TourStep {
  id: string;
  /** Bỏ trống: hộp chú thích đặt giữa màn hình, không làm nổi bật phần tử nào. */
  target?: TourTarget;
  placement: TourPlacement;
  icon: LucideIcon;
  title: string;
  description: string;
}

/** Các bước có `target` không tồn tại trên màn hình (ví dụ không đủ quyền thấy mục menu) sẽ tự bị bỏ qua. */
export const TOUR_STEPS: TourStep[] = [
  {
    id: "welcome",
    placement: TourPlacement.Center,
    icon: Sparkles,
    title: "Chào mừng đến với SASCO",
    description:
      "Hãy dành ít phút làm quen với các khu vực chính của hệ thống quản lý kho. Bạn có thể bỏ qua bất cứ lúc nào.",
  },
  {
    id: "overview",
    target: TourTarget.Overview,
    placement: TourPlacement.Right,
    icon: LayoutDashboard,
    title: "Tổng quan",
    description:
      "Xem nhanh tình hình kho: số liệu nhập – xuất theo thời gian và các mặt hàng hết hoặc sắp hết cần chú ý.",
  },
  {
    id: "sales",
    target: TourTarget.Sales,
    placement: TourPlacement.Right,
    icon: ShoppingCart,
    title: "Bán hàng miễn thuế",
    description:
      "Quản lý giao dịch bán hàng POS, tiếp nhận thông tin khách và chuyến bay, thanh toán và đối soát hóa đơn.",
  },
  {
    id: "stocktake",
    target: TourTarget.Stocktake,
    placement: TourPlacement.Right,
    icon: ClipboardCheck,
    title: "Kiểm kê & chốt ca",
    description:
      "Theo dõi từng phiên giao ca: tồn đầu ca, hàng bán, tồn dự kiến, quét tồn thực tế, xử lý sai lệch rồi chốt tồn và giao ca.",
  },
  {
    id: "products-rfid",
    target: TourTarget.ProductsRfid,
    placement: TourPlacement.Right,
    icon: ScanBarcode,
    title: "Sản phẩm & RFID",
    description: "Quản lý sản phẩm, thẻ RFID, cấu hình tem, lập phiếu nhập và theo dõi tồn kho.",
  },
  {
    id: "admin",
    target: TourTarget.Admin,
    placement: TourPlacement.Right,
    icon: ShieldCheck,
    title: "Quản trị & cấu hình",
    description:
      "Quản lý người dùng, nhóm quyền, ca làm việc, danh sách kho / cửa hàng và danh mục.",
  },
  {
    id: "sidebar-toggle",
    target: TourTarget.SidebarToggle,
    placement: TourPlacement.Right,
    icon: PanelLeftClose,
    title: "Thu gọn menu",
    description:
      "Bấm vào nút này để thu gọn hoặc mở rộng thanh điều hướng khi cần thêm không gian làm việc.",
  },
  {
    id: "notifications",
    target: TourTarget.Notifications,
    placement: TourPlacement.Bottom,
    icon: Bell,
    title: "Thông báo",
    description:
      "Cảnh báo hàng hết hoặc sắp hết hiển thị tại đây. Con số màu đỏ là số thông báo bạn chưa đọc.",
  },
  {
    id: "user-menu",
    target: TourTarget.UserMenu,
    placement: TourPlacement.Bottom,
    icon: UserRound,
    title: "Tài khoản của bạn",
    description:
      "Xem thông tin cá nhân, đổi mật khẩu hoặc đăng xuất. Muốn xem lại hướng dẫn này, chọn “Hướng dẫn sử dụng” trong menu.",
  },
];

/** Khoảng đệm quanh phần tử được làm nổi bật (px). */
export const TOUR_SPOTLIGHT_PADDING = 8;
/** Khoảng cách giữa phần tử được làm nổi bật và hộp chú thích (px). */
export const TOUR_CARD_GAP = 16;
/** Khoảng cách tối thiểu từ hộp chú thích tới mép màn hình (px). */
export const TOUR_VIEWPORT_MARGIN = 16;
export const TOUR_CLOSE_DELAY_MS = 220;
/** Chờ giao diện (menu, số liệu) ổn định rồi mới tự bật hướng dẫn cho người dùng mới. */
export const TOUR_AUTO_START_DELAY_MS = 800;
export const TOUR_STORAGE_PREFIX = "sasco:onboarding:v1:";
