/** Tên thuộc tính của kiểu `T` dưới dạng chuỗi, có kiểm tra chính tả: `const key = keyOf<Receipt>(); key("code")`. */
export const keyOf = <T>() => (field: keyof T & string): string => field;
