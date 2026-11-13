export const fmtNum = (n: number) => n.toLocaleString("vi-VN");
export const fmtVnd = (n: number) => `${n.toLocaleString("vi-VN")} ₫`;
export const fmtVndShort = (n: number) =>
  n >= 1e9
    ? `${(n / 1e9).toLocaleString("vi-VN", { maximumFractionDigits: 2 })} tỷ ₫`
    : n >= 1e6
      ? `${(n / 1e6).toLocaleString("vi-VN", { maximumFractionDigits: 1 })} triệu ₫`
      : fmtVnd(n);
/** Parse dd/mm/yyyy into a sortable number */
export const dateKey = (d: string) => {
  const [dd = "", mm = "", yy = ""] = (d.split(" ")[0] ?? "").split("/");
  return Number(`${yy}${mm}${dd}`);
};
export const todayVN = () => {
  const d = new Date();
  return `${String(d.getDate()).padStart(2, "0")}/${String(d.getMonth() + 1).padStart(2, "0")}/${d.getFullYear()}`;
};
