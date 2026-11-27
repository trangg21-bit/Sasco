import type { ReactNode } from "react";

export type OptionValue = string | number;
export type Option = { value: OptionValue; label: string; disabled?: boolean | undefined; hidden?: boolean | undefined };

/** Bố cục lưới 12 cột dùng chung cho form / view sidebar. */
export type FieldLayout = {
  /** Số cột (1-12), mặc định 12 */
  columns?: number | undefined;
  /** Chỉ số hàng; các field cùng row nằm cùng một hàng */
  row?: number | undefined;
  order?: number | undefined;
  responsive?: { sm?: number; md?: number; lg?: number; xl?: number } | undefined;
};

export type RowAction<T> = {
  key?: string;
  label: string;
  icon?: ReactNode;
  variant?: "default" | "destructive" | "outline";
  hide?: (row: T) => boolean;
  disabled?: (row: T) => boolean;
  onClick: (row: T) => void;
};
