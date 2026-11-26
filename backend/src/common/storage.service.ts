import { BadRequestException, Injectable } from "@nestjs/common";
import { randomUUID } from "node:crypto";
import * as fs from "node:fs";
import * as path from "node:path";

export interface UploadedFileDto {
  buffer: Buffer;
  originalname: string;
  mimetype: string;
}

const ALLOWED_MIME_TYPES = new Set(["image/png", "image/jpeg", "image/webp"]);
const PRODUCT_IMAGE_FOLDER = "products";
const MIME_TO_EXT: Record<string, string> = {
  "image/png": ".png",
  "image/jpeg": ".jpg",
  "image/webp": ".webp",
};

/**
 * Service lưu trữ tệp (tạm thời lưu trên local disk backend).
 * Thiết kế trừu tượng để sau này dễ dàng hoán đổi sang MinIO / SFTP / S3 mà không ảnh hưởng DB và UI.
 */
@Injectable()
export class StorageService {
  private readonly uploadRootDir = path.resolve(process.cwd(), "uploads");

  constructor() {
    if (!fs.existsSync(this.uploadRootDir)) {
      fs.mkdirSync(this.uploadRootDir, { recursive: true });
    }
  }

  async uploadProductImage(file: UploadedFileDto): Promise<string> {
    const mime = file.mimetype.toLowerCase();
    if (!ALLOWED_MIME_TYPES.has(mime)) {
      throw new BadRequestException("Chỉ chấp nhận tệp hình ảnh định dạng PNG, JPG, WebP.");
    }

    const folder = PRODUCT_IMAGE_FOLDER;
    const targetDir = path.join(this.uploadRootDir, folder);
    if (!fs.existsSync(targetDir)) {
      fs.mkdirSync(targetDir, { recursive: true });
    }

    const ext = MIME_TO_EXT[mime] || path.extname(file.originalname).toLowerCase() || ".webp";
    const filename = `${Date.now()}-${randomUUID()}${ext}`;
    const filePath = path.join(targetDir, filename);

    await fs.promises.writeFile(filePath, file.buffer);
    return `/api/uploads/${folder}/${filename}`;
  }

  async removeProductImage(uploadUrl: string): Promise<void> {
    await fs.promises.rm(path.join(this.uploadRootDir, PRODUCT_IMAGE_FOLDER, path.posix.basename(uploadUrl)), { force: true });
  }
}

