import { apiUrl, ApiError, AppEvent, HttpMethod } from "@/lib/admin-api";

enum FileField {
  File = "file",
}

async function check(response: Response): Promise<Response> {
  if (response.ok) return response;
  if (response.status === 401) window.dispatchEvent(new Event(AppEvent.SessionExpired));
  const body = (await response.json()) as { message: string };
  throw new ApiError(body.message, response.status);
}

/** Tải file từ API xuống máy (vd. xuất Excel). `filename` là tên file người dùng nhận được. */
export async function downloadFile(route: string, filename: string): Promise<void> {
  const response = await check(await fetch(apiUrl(route), { credentials: "include" }));
  const url = URL.createObjectURL(await response.blob());
  const link = document.createElement("a");
  link.href = url;
  link.download = filename;
  link.click();
  URL.revokeObjectURL(url);
}

/** Tải một file lên API (multipart, trường `file`) và đọc kết quả JSON. */
export async function uploadFile<T>(route: string, file: File): Promise<T> {
  const body = new FormData();
  body.append(FileField.File, file);
  const response = await check(await fetch(apiUrl(route), { method: HttpMethod.Post, credentials: "include", body }));
  return (await response.json()) as T;
}
