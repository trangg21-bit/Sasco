import { BadRequestException, ConflictException, Injectable, NotFoundException } from "@nestjs/common";
import { randomBytes } from "node:crypto";
import type { PoolClient } from "pg";
import { z } from "zod";
import { SessionUser } from "../../admin/contracts";
import { newEntityId, notDeleted, updateAudit } from "../../common/entities";
import { DatabaseService } from "../../database.service";
import { LabelTemplatesService } from "../label-templates/label-templates.service";
import { RfidStatus } from "./entities/rfid-tag.entity";
import { printJobSchema, replaceLabelSchema } from "./label-print.dto";

@Injectable()
export class LabelPrintService {
  constructor(private readonly db: DatabaseService, private readonly labels: LabelTemplatesService) {}

  async list(actor: SessionUser) {
    return (await this.db.pool.query(`SELECT j.id, j.created_at AS "createdAt", j.sku_code AS "skuCode", j.product_name AS "productName",
      j.print_requested_at AS "printRequestedAt", count(*) FILTER (WHERE t.status <> $2)::int AS quantity,
      count(*) FILTER (WHERE i.verified_at IS NOT NULL AND t.status <> $2)::int AS verified
      FROM sasco.label_print_jobs j JOIN sasco.label_print_items i ON i.job_id=j.id JOIN sasco.rfid_tags t ON t.id=i.tag_id
      WHERE j.created_by=$1 GROUP BY j.id ORDER BY j.created_at DESC LIMIT 50`, [actor.id, RfidStatus.Void])).rows;
  }

  async get(actor: SessionUser, id: string, db: Pick<PoolClient, "query"> = this.db.pool) {
    const job = (await db.query(`SELECT id, created_at AS "createdAt", template, sku_id AS "skuId", sku_code AS "skuCode",
      product_name AS "productName", barcode, retail_price::float8 AS "retailPrice", print_requested_at AS "printRequestedAt"
      FROM sasco.label_print_jobs WHERE id=$1 AND created_by=$2`, [id, actor.id])).rows[0];
    if (!job) throw new NotFoundException("Không tìm thấy đợt tem.");
    const items = (await db.query(`SELECT i.id, t.epc, t.status, i.verified_at AS "verifiedAt", i.replaces_id AS "replacesId"
      FROM sasco.label_print_items i JOIN sasco.rfid_tags t ON t.id=i.tag_id WHERE i.job_id=$1 ORDER BY t.created_at, i.id`, [id])).rows;
    return { ...job, items };
  }

  async create(actor: SessionUser, input: z.infer<typeof printJobSchema>) {
    return this.db.transaction(async client => {
      const sku = (await client.query(`SELECT s.code, s.name, s.barcode, s.price FROM sasco.skus s JOIN sasco.products p ON p.id=s.product_id
        WHERE s.id=$1 AND s.active AND p.active AND ${notDeleted("s")} AND ${notDeleted("p")}`, [input.skuId])).rows[0];
      if (!sku) throw new BadRequestException("SKU không tồn tại hoặc đã ngừng hoạt động.");
      await this.labels.usableId(client, input.labelTemplateId);
      const template = (await client.query(`SELECT id, name, width_mm::float8 AS "widthMm", height_mm::float8 AS "heightMm", layout
        FROM sasco.label_templates WHERE id=$1`, [input.labelTemplateId])).rows[0];

      const elements = (template?.layout?.elements ?? []) as Array<{ type: string; visible?: boolean }>;
      const hasBarcode = elements.some(e => e.type === "barcode" && e.visible !== false);
      if (hasBarcode) {
        if (!sku.barcode) throw new BadRequestException("Cần khai báo mã vạch (barcode) cho SKU trước khi in mẫu tem có mã vạch.");
        if (!/^[\x20-\x7E]+$/.test(sku.barcode)) throw new BadRequestException("Barcode in bằng CODE128 cần ký tự ASCII. Vui lòng kiểm tra mã vạch của SKU.");
      } else if (sku.barcode && !/^[\x20-\x7E]+$/.test(sku.barcode)) {
        throw new BadRequestException("Barcode in bằng CODE128 cần ký tự ASCII. Vui lòng kiểm tra mã vạch của SKU.");
      }

      const id = newEntityId();
      let retailPrice = 0;
      if (input.retailPrice != null) {
        retailPrice = input.retailPrice;
      } else if (sku.price != null) {
        retailPrice = Number(sku.price);
      }
      await client.query(`INSERT INTO sasco.label_print_jobs(id,created_by,template,sku_id,sku_code,product_name,barcode,retail_price)
        VALUES($1,$2,$3,$4,$5,$6,$7,$8)`, [id,actor.id,template,input.skuId,sku.code,sku.name,sku.barcode ?? null,retailPrice]);
      for (let i=0; i<input.quantity; i++) await this.addItem(client, actor, id, input.skuId, input.labelTemplateId, input.epcs?.[i]);
      return this.get(actor,id,client);
    });
  }

  private async addItem(client: PoolClient, actor: SessionUser, jobId: string, skuId: string, templateId: string, epc?: string, replacesId?: string) {
    const tagId = newEntityId();
    const inserted = await client.query(`INSERT INTO sasco.rfid_tags(id,epc,sku_id,status,label_template_id,created_by,updated_by)
      VALUES($1,$2,$3,$4,$5,$6,$6) ON CONFLICT(epc) DO NOTHING RETURNING id`,
      [tagId,epc ?? randomBytes(12).toString("hex").toUpperCase(),skuId,RfidStatus.Created,templateId,actor.id]);
    if (!inserted.rowCount) throw new ConflictException("EPC đã tồn tại. Mỗi món hàng phải có EPC riêng.");
    await client.query(`INSERT INTO sasco.label_print_items(id,job_id,tag_id,replaces_id) VALUES($1,$2,$3,$4)`, [newEntityId(),jobId,tagId,replacesId ?? null]);
  }

  async verify(actor: SessionUser, id: string, epc: string) {
    return this.db.transaction(async client => {
      await this.get(actor,id,client);
      const found = await client.query(`UPDATE sasco.label_print_items i SET verified_at=COALESCE(i.verified_at,now()), verified_by=$3
        FROM sasco.rfid_tags t WHERE i.tag_id=t.id AND i.job_id=$1 AND t.epc=$2 AND t.status=$4 RETURNING i.id`, [id,epc,actor.id,RfidStatus.Created]);
      if (!found.rowCount) throw new BadRequestException("EPC không thuộc đợt tem đang chờ xác minh, hoặc tem đã hủy/nhập kho.");
      return this.get(actor,id,client);
    });
  }

  async requestPrint(actor: SessionUser, id: string) {
    await this.get(actor,id);
    await this.db.pool.query("UPDATE sasco.label_print_jobs SET print_requested_at=now() WHERE id=$1 AND created_by=$2", [id,actor.id]);
    return this.get(actor,id);
  }

  async replace(actor: SessionUser, id: string, input: z.infer<typeof replaceLabelSchema>) {
    return this.db.transaction(async client => {
      const job = await this.get(actor,id,client);
      const item = (await client.query(`SELECT t.id, t.status FROM sasco.label_print_items i JOIN sasco.rfid_tags t ON t.id=i.tag_id
        WHERE i.job_id=$1 AND i.id=$2 FOR UPDATE OF t`, [id,input.itemId])).rows[0];
      if (!item || item.status !== RfidStatus.Created) throw new ConflictException("Chỉ thay được tem chưa nhập kho và chưa hủy.");
      if ((await client.query("SELECT 1 FROM sasco.receipt_tag_reads WHERE tag_id=$1 AND reserved", [item.id])).rowCount) throw new ConflictException("Tem đang được quét nhận hàng. Gỡ tem khỏi phiếu trước khi thay.");
      await client.query(`UPDATE sasco.rfid_tags SET status=$2, void_reason=$3, ${updateAudit(4)} WHERE id=$1`, [item.id,RfidStatus.Void,input.reason,actor.id]);
      await this.addItem(client,actor,id,job.skuId,job.template.id,input.epc,input.itemId);
      return this.get(actor,id,client);
    });
  }
}
