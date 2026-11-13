// Centralized sample data. Replace these exports with API calls later.

export type Warehouse = { code: string; name: string; short: string };
export const warehouses: Warehouse[] = [
  { code: "KT-TSN", name: "Kho tổng Tân Sơn Nhất", short: "Kho tổng TSN" },
  { code: "MT-T2", name: "Kho miễn thuế Ga quốc tế T2", short: "Miễn thuế T2" },
  { code: "QN-T1", name: "Kho Ga quốc nội T1", short: "Quốc nội T1" },
  { code: "CR", name: "Kho sân bay Cam Ranh", short: "Cam Ranh" },
  { code: "PQ", name: "Kho sân bay Phú Quốc", short: "Phú Quốc" },
];
export const whName = (code: string) => warehouses.find((w) => w.code === code)?.short ?? code;

export const categories = [
  "Hàng miễn thuế",
  "Đặc sản địa phương",
  "Đồ uống",
  "Thực phẩm đóng gói",
  "Vật tư vận hành",
] as const;
export type Category = (typeof categories)[number];

export type Product = {
  sku: string;
  name: string;
  category: Category;
  unit: string;
  barcode: string;
  minStock: number;
  price: number;
  supplier: string;
  active: "Đang kinh doanh" | "Ngừng kinh doanh" | "Tạm ngưng";
};

const P = (
  sku: string,
  name: string,
  category: Category,
  unit: string,
  barcode: string,
  minStock: number,
  price: number,
  supplier: string,
  active: Product["active"] = "Đang kinh doanh",
): Product => ({ sku, name, category, unit, barcode, minStock, price, supplier, active });

export const products: Product[] = [
  P(
    "MT-WHK-0012",
    "Rượu Johnnie Walker Black Label 1L",
    "Hàng miễn thuế",
    "Chai",
    "5000267024011",
    40,
    890000,
    "DKSH Việt Nam",
  ),
  P(
    "MT-PRF-0207",
    "Nước hoa Dior Sauvage EDT 100ml",
    "Hàng miễn thuế",
    "Hộp",
    "3348901250146",
    15,
    2950000,
    "Luxasia Việt Nam",
  ),
  P(
    "MT-CHO-0331",
    "Socola Toblerone Swiss 360g",
    "Hàng miễn thuế",
    "Hộp",
    "7614500010013",
    60,
    245000,
    "DKSH Việt Nam",
  ),
  P(
    "MT-CIG-0105",
    "Thuốc lá Marlboro Gold (cây 10 gói)",
    "Hàng miễn thuế",
    "Cây",
    "8935053200015",
    30,
    420000,
    "Vinataba",
  ),
  P(
    "MT-COS-0418",
    "Kem dưỡng Sulwhasoo First Care 60ml",
    "Hàng miễn thuế",
    "Hộp",
    "8809685791234",
    12,
    1980000,
    "Luxasia Việt Nam",
    "Tạm ngưng",
  ),
  P(
    "DS-CAF-1021",
    "Cà phê chồn Trung Nguyên Weasel 250g",
    "Đặc sản địa phương",
    "Hộp",
    "8935024121010",
    25,
    1250000,
    "Trung Nguyên Legend",
  ),
  P(
    "DS-YEN-1103",
    "Yến sào Khánh Hòa hộp quà 6 lọ",
    "Đặc sản địa phương",
    "Hộp",
    "8936036020512",
    20,
    690000,
    "Công ty Yến sào Khánh Hòa",
  ),
  P(
    "DS-NMA-1150",
    "Nước mắm Phú Quốc 40 độ đạm 500ml",
    "Đặc sản địa phương",
    "Chai",
    "8936012340057",
    50,
    135000,
    "Nước mắm Khải Hoàn",
  ),
  P(
    "DS-TIE-1188",
    "Hạt tiêu đen Phú Quốc túi 200g",
    "Đặc sản địa phương",
    "Túi",
    "8936012345120",
    40,
    98000,
    "Nước mắm Khải Hoàn",
  ),
  P(
    "DS-MAR-1210",
    "Socola Marou Bà Rịa 70% 80g",
    "Đặc sản địa phương",
    "Thanh",
    "8936095680011",
    80,
    115000,
    "Marou Faiseurs de Chocolat",
  ),
  P(
    "DS-HDC-1244",
    "Hạt điều rang muối Bình Phước 500g",
    "Đặc sản địa phương",
    "Hũ",
    "8936037800213",
    45,
    245000,
    "Lafooco",
  ),
  P(
    "DU-NUO-2001",
    "Nước suối Lavie 500ml (thùng 24)",
    "Đồ uống",
    "Thùng",
    "8935049500018",
    120,
    96000,
    "La Vie",
  ),
  P(
    "DU-CFS-2034",
    "Cà phê sữa đá lon Highlands 235ml",
    "Đồ uống",
    "Thùng",
    "8936075960024",
    60,
    288000,
    "Highlands Coffee",
  ),
  P(
    "DU-TRA-2056",
    "Trà Ô long Tea+ 455ml (thùng 24)",
    "Đồ uống",
    "Thùng",
    "8934588012112",
    60,
    216000,
    "Suntory PepsiCo",
  ),
  P(
    "DU-BIA-2078",
    "Bia Saigon Special lon 330ml (thùng 24)",
    "Đồ uống",
    "Thùng",
    "8934822101036",
    50,
    395000,
    "Sabeco",
  ),
  P(
    "DU-NCA-2090",
    "Nước cam ép Vfresh 1L",
    "Đồ uống",
    "Hộp",
    "8934673570015",
    80,
    42000,
    "Vinamilk",
    "Ngừng kinh doanh",
  ),
  P(
    "TP-BMI-3012",
    "Bánh mì sandwich SASCO Lounge",
    "Thực phẩm đóng gói",
    "Cái",
    "2000301200012",
    150,
    35000,
    "Bếp trung tâm SASCO",
  ),
  P(
    "TP-BPI-3027",
    "Bánh pía Sóc Trăng Tân Huê Viên 400g",
    "Thực phẩm đóng gói",
    "Hộp",
    "8936013250416",
    40,
    85000,
    "Tân Huê Viên",
  ),
  P(
    "TP-KHO-3045",
    "Khô bò Đà Lạt túi 250g",
    "Thực phẩm đóng gói",
    "Túi",
    "8936051430250",
    35,
    165000,
    "Langfarm",
  ),
  P(
    "TP-MIX-3068",
    "Mì ly Hảo Hảo tôm chua cay (thùng 24)",
    "Thực phẩm đóng gói",
    "Thùng",
    "8934563138165",
    30,
    168000,
    "Acecook Việt Nam",
  ),
  P(
    "VT-KHN-4005",
    "Khăn lạnh in logo SASCO (gói 100)",
    "Vật tư vận hành",
    "Gói",
    "2000400500015",
    100,
    65000,
    "In ấn Bao bì Phương Nam",
  ),
  P(
    "VT-LYG-4019",
    "Ly giấy 12oz Business Lounge (cây 50)",
    "Vật tư vận hành",
    "Cây",
    "2000401900037",
    200,
    48000,
    "In ấn Bao bì Phương Nam",
  ),
  P(
    "VT-TUI-4032",
    "Túi niêm phong STEB hàng miễn thuế",
    "Vật tư vận hành",
    "Cuộn",
    "2000403200021",
    25,
    320000,
    "Bao bì Tân Tiến",
  ),
  P(
    "VT-GTN-4050",
    "Găng tay nitrile phục vụ (hộp 100)",
    "Vật tư vận hành",
    "Hộp",
    "8936082110043",
    60,
    120000,
    "Vật tư Y tế Hải Đăng",
  ),
];
export const productBySku = (sku: string) => products.find((p) => p.sku === sku)!;

export type StockStatus = "Đủ hàng" | "Sắp hết" | "Hết hàng";
export type StockRow = {
  id: string;
  sku: string;
  name: string;
  category: Category;
  warehouse: string;
  unit: string;
  qty: number;
  minStock: number;
  value: number;
  status: StockStatus;
  location: string;
  lastMovement: string;
};

export function stockStatus(qty: number, min: number): StockStatus {
  if (qty <= 0) return "Hết hàng";
  if (qty < min) return "Sắp hết";
  return "Đủ hàng";
}

const rawStock: [string, string, number, string, string][] = [
  ["MT-WHK-0012", "MT-T2", 186, "A1-02", "11/11/2026"],
  ["MT-WHK-0012", "KT-TSN", 32, "D3-11", "08/11/2026"],
  ["MT-PRF-0207", "MT-T2", 9, "A2-05", "12/11/2026"],
  ["MT-CHO-0331", "MT-T2", 244, "A3-01", "10/11/2026"],
  ["MT-CHO-0331", "CR", 0, "B1-04", "03/11/2026"],
  ["MT-CIG-0105", "MT-T2", 72, "A4-08", "09/11/2026"],
  ["MT-COS-0418", "MT-T2", 14, "A2-09", "28/10/2026"],
  ["DS-CAF-1021", "QN-T1", 38, "C1-03", "11/11/2026"],
  ["DS-CAF-1021", "KT-TSN", 120, "D1-07", "06/11/2026"],
  ["DS-YEN-1103", "CR", 11, "B2-02", "10/11/2026"],
  ["DS-YEN-1103", "QN-T1", 46, "C2-04", "07/11/2026"],
  ["DS-NMA-1150", "PQ", 310, "E1-01", "09/11/2026"],
  ["DS-TIE-1188", "PQ", 0, "E1-06", "01/11/2026"],
  ["DS-MAR-1210", "QN-T1", 64, "C1-09", "12/11/2026"],
  ["DS-HDC-1244", "QN-T1", 152, "C3-02", "05/11/2026"],
  ["DU-NUO-2001", "KT-TSN", 840, "D4-01", "12/11/2026"],
  ["DU-NUO-2001", "PQ", 96, "E2-03", "11/11/2026"],
  ["DU-CFS-2034", "QN-T1", 22, "C4-05", "11/11/2026"],
  ["DU-TRA-2056", "KT-TSN", 185, "D4-06", "04/11/2026"],
  ["DU-BIA-2078", "CR", 58, "B3-01", "08/11/2026"],
  ["DU-NCA-2090", "QN-T1", 0, "C4-11", "15/10/2026"],
  ["TP-BMI-3012", "QN-T1", 118, "C5-01", "12/11/2026"],
  ["TP-BPI-3027", "KT-TSN", 76, "D2-04", "02/11/2026"],
  ["TP-KHO-3045", "CR", 29, "B2-07", "09/11/2026"],
  ["TP-MIX-3068", "KT-TSN", 64, "D2-10", "30/10/2026"],
  ["VT-KHN-4005", "KT-TSN", 420, "D5-02", "07/11/2026"],
  ["VT-LYG-4019", "QN-T1", 140, "C6-03", "11/11/2026"],
  ["VT-TUI-4032", "MT-T2", 0, "A5-01", "06/11/2026"],
  ["VT-GTN-4050", "KT-TSN", 210, "D5-08", "03/11/2026"],
  ["VT-GTN-4050", "PQ", 18, "E3-02", "10/11/2026"],
];

export const stock: StockRow[] = rawStock.map(
  ([sku, warehouse, qty, location, lastMovement], i) => {
    const p = productBySku(sku);
    return {
      id: `${sku}-${warehouse}-${i}`,
      sku,
      name: p.name,
      category: p.category,
      warehouse,
      unit: p.unit,
      qty,
      minStock: p.minStock,
      value: qty * p.price,
      status: stockStatus(qty, p.minStock),
      location,
      lastMovement,
    };
  },
);

export type VoucherStatus =
  "Nháp" | "Chờ duyệt" | "Đã duyệt" | "Đang vận chuyển" | "Hoàn tất" | "Đã hủy" | "Đang kiểm";

export type VoucherLine = { sku: string; qty: number };

export type Receipt = {
  code: string;
  supplier: string;
  warehouse: string;
  createdAt: string;
  createdBy: string;
  totalQty: number;
  totalValue: number;
  status: VoucherStatus;
  lines: VoucherLine[];
  note?: string | undefined;
};
export const receipts: Receipt[] = [
  {
    code: "PN-2611-0148",
    supplier: "DKSH Việt Nam",
    warehouse: "MT-T2",
    createdAt: "12/11/2026",
    createdBy: "Trần Minh Khoa",
    totalQty: 180,
    totalValue: 89100000,
    status: "Chờ duyệt",
    lines: [
      { sku: "MT-WHK-0012", qty: 60 },
      { sku: "MT-CHO-0331", qty: 120 },
    ],
  },
  {
    code: "PN-2611-0147",
    supplier: "Bếp trung tâm SASCO",
    warehouse: "QN-T1",
    createdAt: "12/11/2026",
    createdBy: "Lê Thu Hà",
    totalQty: 240,
    totalValue: 8400000,
    status: "Hoàn tất",
    lines: [{ sku: "TP-BMI-3012", qty: 240 }],
  },
  {
    code: "PN-2611-0146",
    supplier: "Luxasia Việt Nam",
    warehouse: "MT-T2",
    createdAt: "11/11/2026",
    createdBy: "Trần Minh Khoa",
    totalQty: 36,
    totalValue: 106200000,
    status: "Đã duyệt",
    lines: [{ sku: "MT-PRF-0207", qty: 36 }],
  },
  {
    code: "PN-2611-0145",
    supplier: "La Vie",
    warehouse: "KT-TSN",
    createdAt: "11/11/2026",
    createdBy: "Phạm Quốc Bảo",
    totalQty: 300,
    totalValue: 28800000,
    status: "Hoàn tất",
    lines: [{ sku: "DU-NUO-2001", qty: 300 }],
  },
  {
    code: "PN-2611-0144",
    supplier: "Trung Nguyên Legend",
    warehouse: "QN-T1",
    createdAt: "10/11/2026",
    createdBy: "Lê Thu Hà",
    totalQty: 40,
    totalValue: 50000000,
    status: "Nháp",
    lines: [{ sku: "DS-CAF-1021", qty: 40 }],
  },
  {
    code: "PN-2611-0143",
    supplier: "Công ty Yến sào Khánh Hòa",
    warehouse: "CR",
    createdAt: "10/11/2026",
    createdBy: "Nguyễn Hải Yến",
    totalQty: 50,
    totalValue: 34500000,
    status: "Chờ duyệt",
    lines: [{ sku: "DS-YEN-1103", qty: 50 }],
  },
  {
    code: "PN-2611-0142",
    supplier: "Nước mắm Khải Hoàn",
    warehouse: "PQ",
    createdAt: "09/11/2026",
    createdBy: "Đỗ Văn Tâm",
    totalQty: 200,
    totalValue: 22900000,
    status: "Hoàn tất",
    lines: [
      { sku: "DS-NMA-1150", qty: 120 },
      { sku: "DS-TIE-1188", qty: 80 },
    ],
  },
  {
    code: "PN-2611-0141",
    supplier: "Highlands Coffee",
    warehouse: "QN-T1",
    createdAt: "08/11/2026",
    createdBy: "Lê Thu Hà",
    totalQty: 40,
    totalValue: 11520000,
    status: "Đã duyệt",
    lines: [{ sku: "DU-CFS-2034", qty: 40 }],
  },
  {
    code: "PN-2611-0140",
    supplier: "Sabeco",
    warehouse: "CR",
    createdAt: "07/11/2026",
    createdBy: "Nguyễn Hải Yến",
    totalQty: 60,
    totalValue: 23700000,
    status: "Hoàn tất",
    lines: [{ sku: "DU-BIA-2078", qty: 60 }],
  },
  {
    code: "PN-2611-0139",
    supplier: "Vinamilk",
    warehouse: "QN-T1",
    createdAt: "06/11/2026",
    createdBy: "Lê Thu Hà",
    totalQty: 120,
    totalValue: 5040000,
    status: "Đã hủy",
    lines: [{ sku: "DU-NCA-2090", qty: 120 }],
    note: "Nhà cung cấp ngừng mã hàng",
  },
  {
    code: "PN-2611-0138",
    supplier: "Bao bì Tân Tiến",
    warehouse: "MT-T2",
    createdAt: "05/11/2026",
    createdBy: "Trần Minh Khoa",
    totalQty: 20,
    totalValue: 6400000,
    status: "Chờ duyệt",
    lines: [{ sku: "VT-TUI-4032", qty: 20 }],
  },
  {
    code: "PN-2611-0137",
    supplier: "Lafooco",
    warehouse: "QN-T1",
    createdAt: "04/11/2026",
    createdBy: "Lê Thu Hà",
    totalQty: 100,
    totalValue: 24500000,
    status: "Hoàn tất",
    lines: [{ sku: "DS-HDC-1244", qty: 100 }],
  },
];

export type Issue = {
  code: string;
  reason: string;
  receiver: string;
  warehouse: string;
  createdAt: string;
  createdBy: string;
  totalQty: number;
  status: VoucherStatus;
  lines: VoucherLine[];
};
export const issueReasons = [
  "Xuất bán quầy",
  "Phục vụ phòng chờ thương gia",
  "Cấp suất ăn chuyến bay",
  "Xuất hủy hàng hỏng",
  "Trả nhà cung cấp",
  "Sử dụng nội bộ",
];
export const departments = [
  "Cửa hàng miễn thuế T2 - Quầy 05",
  "Phòng chờ thương gia Rose",
  "Phòng chờ Lotus Lounge T2",
  "Cửa hàng đặc sản T1 - Gate 14",
  "Bộ phận Suất ăn hàng không",
  "Phòng QA - Kiểm soát chất lượng",
  "Cửa hàng SASCO Cam Ranh",
];
export const issues: Issue[] = [
  {
    code: "PX-2611-0312",
    reason: "Xuất bán quầy",
    receiver: "Cửa hàng miễn thuế T2 - Quầy 05",
    warehouse: "MT-T2",
    createdAt: "12/11/2026",
    createdBy: "Võ Thanh Tùng",
    totalQty: 48,
    status: "Chờ duyệt",
    lines: [
      { sku: "MT-WHK-0012", qty: 24 },
      { sku: "MT-CHO-0331", qty: 24 },
    ],
  },
  {
    code: "PX-2611-0311",
    reason: "Phục vụ phòng chờ thương gia",
    receiver: "Phòng chờ thương gia Rose",
    warehouse: "KT-TSN",
    createdAt: "12/11/2026",
    createdBy: "Phạm Quốc Bảo",
    totalQty: 60,
    status: "Hoàn tất",
    lines: [
      { sku: "DU-NUO-2001", qty: 40 },
      { sku: "VT-KHN-4005", qty: 20 },
    ],
  },
  {
    code: "PX-2611-0310",
    reason: "Xuất bán quầy",
    receiver: "Cửa hàng đặc sản T1 - Gate 14",
    warehouse: "QN-T1",
    createdAt: "11/11/2026",
    createdBy: "Lê Thu Hà",
    totalQty: 30,
    status: "Đã duyệt",
    lines: [{ sku: "DS-MAR-1210", qty: 30 }],
  },
  {
    code: "PX-2611-0309",
    reason: "Cấp suất ăn chuyến bay",
    receiver: "Bộ phận Suất ăn hàng không",
    warehouse: "QN-T1",
    createdAt: "11/11/2026",
    createdBy: "Lê Thu Hà",
    totalQty: 180,
    status: "Hoàn tất",
    lines: [{ sku: "TP-BMI-3012", qty: 180 }],
  },
  {
    code: "PX-2611-0308",
    reason: "Xuất hủy hàng hỏng",
    receiver: "Phòng QA - Kiểm soát chất lượng",
    warehouse: "CR",
    createdAt: "10/11/2026",
    createdBy: "Nguyễn Hải Yến",
    totalQty: 6,
    status: "Chờ duyệt",
    lines: [{ sku: "TP-KHO-3045", qty: 6 }],
  },
  {
    code: "PX-2611-0307",
    reason: "Xuất bán quầy",
    receiver: "Cửa hàng SASCO Cam Ranh",
    warehouse: "CR",
    createdAt: "09/11/2026",
    createdBy: "Nguyễn Hải Yến",
    totalQty: 24,
    status: "Nháp",
    lines: [{ sku: "DS-YEN-1103", qty: 24 }],
  },
  {
    code: "PX-2611-0306",
    reason: "Phục vụ phòng chờ thương gia",
    receiver: "Phòng chờ Lotus Lounge T2",
    warehouse: "KT-TSN",
    createdAt: "08/11/2026",
    createdBy: "Phạm Quốc Bảo",
    totalQty: 90,
    status: "Hoàn tất",
    lines: [
      { sku: "DU-TRA-2056", qty: 50 },
      { sku: "VT-LYG-4019", qty: 40 },
    ],
  },
  {
    code: "PX-2611-0305",
    reason: "Trả nhà cung cấp",
    receiver: "Vinamilk",
    warehouse: "QN-T1",
    createdAt: "06/11/2026",
    createdBy: "Lê Thu Hà",
    totalQty: 36,
    status: "Đã hủy",
    lines: [{ sku: "DU-NCA-2090", qty: 36 }],
  },
  {
    code: "PX-2611-0304",
    reason: "Sử dụng nội bộ",
    receiver: "Phòng QA - Kiểm soát chất lượng",
    warehouse: "KT-TSN",
    createdAt: "05/11/2026",
    createdBy: "Phạm Quốc Bảo",
    totalQty: 10,
    status: "Hoàn tất",
    lines: [{ sku: "VT-GTN-4050", qty: 10 }],
  },
];

export type Transfer = {
  code: string;
  from: string;
  to: string;
  date: string;
  owner: string;
  totalQty: number;
  status: VoucherStatus;
  lines: VoucherLine[];
};
export const transfers: Transfer[] = [
  {
    code: "DC-2611-0057",
    from: "KT-TSN",
    to: "CR",
    date: "12/11/2026",
    owner: "Phạm Quốc Bảo",
    totalQty: 120,
    status: "Đang vận chuyển",
    lines: [{ sku: "DU-NUO-2001", qty: 120 }],
  },
  {
    code: "DC-2611-0056",
    from: "KT-TSN",
    to: "QN-T1",
    date: "11/11/2026",
    owner: "Lê Thu Hà",
    totalQty: 40,
    status: "Hoàn tất",
    lines: [{ sku: "DS-CAF-1021", qty: 40 }],
  },
  {
    code: "DC-2611-0055",
    from: "KT-TSN",
    to: "MT-T2",
    date: "11/11/2026",
    owner: "Trần Minh Khoa",
    totalQty: 30,
    status: "Chờ duyệt",
    lines: [{ sku: "MT-WHK-0012", qty: 30 }],
  },
  {
    code: "DC-2611-0054",
    from: "QN-T1",
    to: "PQ",
    date: "10/11/2026",
    owner: "Đỗ Văn Tâm",
    totalQty: 50,
    status: "Đã duyệt",
    lines: [{ sku: "DS-HDC-1244", qty: 50 }],
  },
  {
    code: "DC-2611-0053",
    from: "KT-TSN",
    to: "PQ",
    date: "08/11/2026",
    owner: "Đỗ Văn Tâm",
    totalQty: 60,
    status: "Hoàn tất",
    lines: [{ sku: "VT-GTN-4050", qty: 60 }],
  },
  {
    code: "DC-2611-0052",
    from: "MT-T2",
    to: "CR",
    date: "07/11/2026",
    owner: "Nguyễn Hải Yến",
    totalQty: 48,
    status: "Nháp",
    lines: [{ sku: "MT-CHO-0331", qty: 48 }],
  },
];
for (const t of transfers) t.totalQty = t.lines.reduce((s, l) => s + l.qty, 0);

export type StockCount = {
  code: string;
  period: string;
  warehouse: string;
  itemCount: number;
  counted: number;
  diffQty: number;
  diffValue: number;
  owner: string;
  status: VoucherStatus;
  dueDate: string;
};
export const stockCounts: StockCount[] = [
  {
    code: "KK-2611-T2",
    period: "Tháng 11/2026",
    warehouse: "MT-T2",
    itemCount: 7,
    counted: 4,
    diffQty: -3,
    diffValue: -2670000,
    owner: "Trần Minh Khoa",
    status: "Đang kiểm",
    dueDate: "15/11/2026",
  },
  {
    code: "KK-2611-T1",
    period: "Tháng 11/2026",
    warehouse: "QN-T1",
    itemCount: 9,
    counted: 9,
    diffQty: -5,
    diffValue: -575000,
    owner: "Lê Thu Hà",
    status: "Chờ duyệt",
    dueDate: "14/11/2026",
  },
  {
    code: "KK-2611-TSN",
    period: "Tháng 11/2026",
    warehouse: "KT-TSN",
    itemCount: 8,
    counted: 0,
    diffQty: 0,
    diffValue: 0,
    owner: "Phạm Quốc Bảo",
    status: "Nháp",
    dueDate: "20/11/2026",
  },
  {
    code: "KK-2610-CR",
    period: "Tháng 10/2026",
    warehouse: "CR",
    itemCount: 5,
    counted: 5,
    diffQty: 2,
    diffValue: 1380000,
    owner: "Nguyễn Hải Yến",
    status: "Hoàn tất",
    dueDate: "31/10/2026",
  },
  {
    code: "KK-2610-PQ",
    period: "Tháng 10/2026",
    warehouse: "PQ",
    itemCount: 4,
    counted: 4,
    diffQty: 0,
    diffValue: 0,
    owner: "Đỗ Văn Tâm",
    status: "Hoàn tất",
    dueDate: "31/10/2026",
  },
  {
    code: "KK-2610-T2",
    period: "Tháng 10/2026",
    warehouse: "MT-T2",
    itemCount: 7,
    counted: 7,
    diffQty: -1,
    diffValue: -245000,
    owner: "Trần Minh Khoa",
    status: "Hoàn tất",
    dueDate: "31/10/2026",
  },
];

export type Supplier = {
  code: string;
  name: string;
  taxCode: string;
  contact: string;
  phone: string;
  categories: string;
  openOrders: number;
  lastReceipt: string;
  status: "Đang hợp tác" | "Tạm dừng";
};
export const suppliers: Supplier[] = [
  {
    code: "NCC-001",
    name: "DKSH Việt Nam",
    taxCode: "0302064809",
    contact: "Nguyễn Văn Lâm",
    phone: "028 3812 5888",
    categories: "Hàng miễn thuế",
    openOrders: 1,
    lastReceipt: "12/11/2026",
    status: "Đang hợp tác",
  },
  {
    code: "NCC-002",
    name: "Luxasia Việt Nam",
    taxCode: "0313245678",
    contact: "Trần Bảo Ngọc",
    phone: "028 3910 2266",
    categories: "Hàng miễn thuế",
    openOrders: 1,
    lastReceipt: "11/11/2026",
    status: "Đang hợp tác",
  },
  {
    code: "NCC-003",
    name: "Trung Nguyên Legend",
    taxCode: "6000376710",
    contact: "Lê Hoàng Phúc",
    phone: "0262 3851 999",
    categories: "Đặc sản địa phương",
    openOrders: 1,
    lastReceipt: "10/11/2026",
    status: "Đang hợp tác",
  },
  {
    code: "NCC-004",
    name: "Công ty Yến sào Khánh Hòa",
    taxCode: "4200241232",
    contact: "Phan Thị Mai",
    phone: "0258 3822 472",
    categories: "Đặc sản địa phương",
    openOrders: 1,
    lastReceipt: "10/11/2026",
    status: "Đang hợp tác",
  },
  {
    code: "NCC-005",
    name: "Nước mắm Khải Hoàn",
    taxCode: "1700235814",
    contact: "Đặng Minh Trí",
    phone: "0297 3846 168",
    categories: "Đặc sản địa phương",
    openOrders: 0,
    lastReceipt: "09/11/2026",
    status: "Đang hợp tác",
  },
  {
    code: "NCC-006",
    name: "La Vie",
    taxCode: "1100101467",
    contact: "Võ Thị Hạnh",
    phone: "028 3827 1234",
    categories: "Đồ uống",
    openOrders: 0,
    lastReceipt: "11/11/2026",
    status: "Đang hợp tác",
  },
  {
    code: "NCC-007",
    name: "Sabeco",
    taxCode: "0300583659",
    contact: "Hồ Anh Dũng",
    phone: "028 3829 4083",
    categories: "Đồ uống",
    openOrders: 0,
    lastReceipt: "07/11/2026",
    status: "Đang hợp tác",
  },
  {
    code: "NCC-008",
    name: "Vinamilk",
    taxCode: "0300588569",
    contact: "Bùi Thanh Thảo",
    phone: "028 5415 5555",
    categories: "Đồ uống",
    openOrders: 0,
    lastReceipt: "18/09/2026",
    status: "Tạm dừng",
  },
  {
    code: "NCC-009",
    name: "Bếp trung tâm SASCO",
    taxCode: "0301123125-001",
    contact: "Ngô Đức Huy",
    phone: "028 3848 6211",
    categories: "Thực phẩm đóng gói",
    openOrders: 0,
    lastReceipt: "12/11/2026",
    status: "Đang hợp tác",
  },
  {
    code: "NCC-010",
    name: "Bao bì Tân Tiến",
    taxCode: "0300632070",
    contact: "Lý Kim Ngân",
    phone: "028 3816 0777",
    categories: "Vật tư vận hành",
    openOrders: 1,
    lastReceipt: "05/11/2026",
    status: "Đang hợp tác",
  },
];

export type AppUser = {
  name: string;
  email: string;
  role: string;
  warehouses: string;
  lastLogin: string;
  active: boolean;
};
export const roles = [
  "Quản trị hệ thống",
  "Trưởng kho",
  "Thủ kho",
  "Kế toán kho",
  "Nhân viên xem báo cáo",
];
export const users: AppUser[] = [
  {
    name: "Nguyễn Thị Lan Anh",
    email: "lananh.nt@sasco.com.vn",
    role: "Trưởng kho",
    warehouses: "Tất cả kho",
    lastLogin: "12/11/2026 20:48",
    active: true,
  },
  {
    name: "Trần Minh Khoa",
    email: "khoa.tm@sasco.com.vn",
    role: "Thủ kho",
    warehouses: "Miễn thuế T2",
    lastLogin: "12/11/2026 18:02",
    active: true,
  },
  {
    name: "Lê Thu Hà",
    email: "ha.lt@sasco.com.vn",
    role: "Thủ kho",
    warehouses: "Quốc nội T1",
    lastLogin: "12/11/2026 17:35",
    active: true,
  },
  {
    name: "Phạm Quốc Bảo",
    email: "bao.pq@sasco.com.vn",
    role: "Thủ kho",
    warehouses: "Kho tổng TSN",
    lastLogin: "12/11/2026 16:10",
    active: true,
  },
  {
    name: "Nguyễn Hải Yến",
    email: "yen.nh@sasco.com.vn",
    role: "Thủ kho",
    warehouses: "Cam Ranh",
    lastLogin: "11/11/2026 21:15",
    active: true,
  },
  {
    name: "Đỗ Văn Tâm",
    email: "tam.dv@sasco.com.vn",
    role: "Thủ kho",
    warehouses: "Phú Quốc",
    lastLogin: "11/11/2026 09:40",
    active: true,
  },
  {
    name: "Hoàng Mỹ Linh",
    email: "linh.hm@sasco.com.vn",
    role: "Kế toán kho",
    warehouses: "Tất cả kho",
    lastLogin: "12/11/2026 11:22",
    active: true,
  },
  {
    name: "Võ Thanh Tùng",
    email: "tung.vt@sasco.com.vn",
    role: "Nhân viên xem báo cáo",
    warehouses: "Miễn thuế T2",
    lastLogin: "02/10/2026 14:05",
    active: false,
  },
];

export const currentUser = { name: "Nguyễn Thị Lan Anh", role: "Trưởng kho", initials: "LA" };
export const dataUpdatedAt = "12/11/2026 21:00";

// Daily movement (quantity) for the last 14 days
export const movement = [
  ["30/10", 420, 380],
  ["31/10", 310, 455],
  ["01/11", 520, 410],
  ["02/11", 260, 390],
  ["03/11", 480, 430],
  ["04/11", 610, 470],
  ["05/11", 350, 520],
  ["06/11", 400, 495],
  ["07/11", 560, 540],
  ["08/11", 300, 610],
  ["09/11", 690, 505],
  ["10/11", 445, 480],
  ["11/11", 720, 560],
  ["12/11", 540, 498],
].map(([day, inQty, outQty]) => ({
  day: day as string,
  nhap: inQty as number,
  xuat: outQty as number,
}));

export type Activity = {
  kind: "nhap" | "xuat" | "dieu-chuyen" | "kiem-ke";
  code: string;
  text: string;
  who: string;
  time: string;
  status: VoucherStatus;
};
export const activities: Activity[] = [
  {
    kind: "xuat",
    code: "PX-2611-0312",
    text: "Phiếu xuất bán quầy Miễn thuế T2 đang chờ duyệt",
    who: "Võ Thanh Tùng",
    time: "20:42 · 12/11/2026",
    status: "Chờ duyệt",
  },
  {
    kind: "nhap",
    code: "PN-2611-0147",
    text: "Nhập 240 bánh mì sandwich vào Quốc nội T1",
    who: "Lê Thu Hà",
    time: "19:15 · 12/11/2026",
    status: "Hoàn tất",
  },
  {
    kind: "dieu-chuyen",
    code: "DC-2611-0057",
    text: "Điều chuyển Kho tổng TSN → Cam Ranh đang vận chuyển",
    who: "Phạm Quốc Bảo",
    time: "16:30 · 12/11/2026",
    status: "Đang vận chuyển",
  },
  {
    kind: "nhap",
    code: "PN-2611-0146",
    text: "Phiếu nhập Luxasia Việt Nam đã được duyệt",
    who: "Nguyễn Thị Lan Anh",
    time: "10:05 · 12/11/2026",
    status: "Đã duyệt",
  },
  {
    kind: "dieu-chuyen",
    code: "DC-2611-0056",
    text: "Điều chuyển Kho tổng TSN → Quốc nội T1 hoàn tất",
    who: "Lê Thu Hà",
    time: "17:48 · 11/11/2026",
    status: "Hoàn tất",
  },
  {
    kind: "kiem-ke",
    code: "KK-2611-T1",
    text: "Kiểm kê Quốc nội T1 chênh lệch −5, chờ duyệt",
    who: "Lê Thu Hà",
    time: "15:20 · 11/11/2026",
    status: "Chờ duyệt",
  },
];
