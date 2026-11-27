import { ArgumentsHost, Catch, ExceptionFilter, HttpException } from "@nestjs/common";
import type { ServerResponse } from "node:http";
import { ZodError } from "zod";
import { PostgresError } from "./keys";

@Catch()
export class ApiErrorFilter implements ExceptionFilter {
  catch(error: unknown, host: ArgumentsHost) {
    let status = 500;
    let message = "Không thể xử lý yêu cầu. Vui lòng thử lại.";
    if (error instanceof HttpException) { status = error.getStatus(); message = error.message; }
    else if (error instanceof ZodError) { status = 400; message = error.issues.map(i => i.message).join("; "); }
    else if (typeof error === "object" && error !== null && "code" in error) {
      if (error.code === PostgresError.Unique) { status = 409; message = "Mã, tên nhóm hoặc email đã tồn tại."; }
      if (error.code === PostgresError.ForeignKey || error.code === PostgresError.Restrict) { status = 409; message = "Dữ liệu đang được sử dụng hoặc mục được chọn không còn tồn tại."; }
      if (error.code === PostgresError.InvalidValue) { status = 400; message = "Mã định danh không hợp lệ."; }
      if (error.code === PostgresError.Check) {
        status = 409;
        const databaseMessage = "message" in error && typeof error.message === "string" ? error.message : "";
        message = databaseMessage.startsWith("Kho đang kiểm kê cuối ca;")
          ? databaseMessage
          : "Dữ liệu chưa đáp ứng điều kiện nghiệp vụ. Kiểm tra trạng thái phiên, số lượng EPC và nguồn tồn.";
      }
    }
    // Keep internal details in server logs for diagnosis; never expose them in the API response.
    if (status === 500) console.error("API request failed", error);
    const response = host.switchToHttp().getResponse<ServerResponse>();
    response.statusCode = status;
    response.setHeader("Content-Type", "application/json");
    response.end(JSON.stringify({ statusCode: status, message }));
  }
}
