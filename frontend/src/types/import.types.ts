/** Lỗi của một dòng trong file Excel import (`row` là số dòng trong file). */
export interface ImportError {
  row: number;
  message: string;
}

/** Phần chung của mọi kết quả kiểm tra file import. */
export interface ImportCheck {
  errors: ImportError[];
  totalRows: number;
}
