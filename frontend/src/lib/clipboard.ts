/**
 * Sao chép văn bản vào clipboard, hỗ trợ cả môi trường HTTPS (navigator.clipboard)
 * và môi trường HTTP qua địa chỉ IP máy chủ nội bộ (document.execCommand fallback).
 */
export async function copyToClipboard(text: string): Promise<boolean> {
  if (typeof window === "undefined" || !text) return false;

  // 1. Thử dùng Clipboard API chuẩn nếu môi trường an toàn (HTTPS hoặc localhost)
  if (window.isSecureContext && navigator.clipboard && typeof navigator.clipboard.writeText === "function") {
    try {
      await navigator.clipboard.writeText(text);
      return true;
    } catch {
      // Nếu trình duyệt từ chối quyền, tiếp tục thử fallback textarea bên dưới
    }
  }

  // 2. Fallback cho môi trường HTTP (ví dụ truy cập IP: http://10.0.229.55:32247)
  try {
    const textArea = document.createElement("textarea");
    textArea.value = text;
    textArea.style.position = "fixed";
    textArea.style.top = "0";
    textArea.style.left = "0";
    textArea.style.width = "2em";
    textArea.style.height = "2em";
    textArea.style.padding = "0";
    textArea.style.border = "none";
    textArea.style.outline = "none";
    textArea.style.boxShadow = "none";
    textArea.style.background = "transparent";
    textArea.style.opacity = "0";
    textArea.setAttribute("readonly", "");
    document.body.appendChild(textArea);
    textArea.focus();
    textArea.select();
    textArea.setSelectionRange(0, text.length);
    const successful = document.execCommand("copy");
    document.body.removeChild(textArea);
    return successful;
  } catch {
    return false;
  }
}
