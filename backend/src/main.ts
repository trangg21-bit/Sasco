import "reflect-metadata";
import { NestFactory } from "@nestjs/core";
import * as express from "express";
import * as fs from "node:fs";
import * as path from "node:path";
import { AppModule } from "./app.module";
import { ApiErrorFilter } from "./admin/api-error.filter";
import { PassportReaderSupervisor } from "./features/devices/passport-reader-supervisor";
import { InventoryAuditRealtimeService } from "./features/inventory-audits/inventory-audit-realtime";
import { RealtimeService } from "./realtime.service";
import type { IncomingMessage, ServerResponse } from "node:http";

async function bootstrap() {
  const app = await NestFactory.create(AppModule);
  app.setGlobalPrefix("api");

  // Phục vụ các tệp upload tĩnh dưới /api/uploads
  const uploadDir = path.resolve(process.cwd(), "uploads");
  if (!fs.existsSync(uploadDir)) {
    fs.mkdirSync(uploadDir, { recursive: true });
  }
  app.use("/api/uploads", express.static(uploadDir, { maxAge: "7d" }));

  app.enableCors({
    origin: true,
    credentials: true,
    methods: "GET,HEAD,PUT,PATCH,POST,DELETE,OPTIONS",
    allowedHeaders: [
      "Content-Type",
      "Authorization",
      "X-Requested-With",
      "Accept",
      "Origin",
    ],
  });
  app.use((request: IncomingMessage, response: ServerResponse, next: () => void) => {
    if (!request.url?.startsWith("/api/uploads")) {
      response.setHeader("Cache-Control", "no-store");
    }
    next();
  });
  app.useGlobalFilters(new ApiErrorFilter());
  app.enableShutdownHooks();
  await app.listen(process.env.PORT ?? 3001, process.env.HOST ?? "0.0.0.0");
  app.get(InventoryAuditRealtimeService).start(app.getHttpServer());
  app.get(RealtimeService).start(app.getHttpServer());
  app.get(PassportReaderSupervisor).start();
}

void bootstrap();
