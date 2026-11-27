import { useQuery } from "@tanstack/react-query";
import { FormDialog } from "@/components/common";
import { RFID_STATUS_OPTIONS } from "@/constants/rfid.constants";
import { SkuOptionsRoute, SkuQueryKey } from "@/constants/sku.constants";
import { useUpdateRfid } from "@/hooks/rfid.hooks";
import { skuService } from "@/services/sku.service";
import type { LabelTemplate } from "@/types/label-template.types";
import { RfidStatus, type RfidTag } from "@/types/rfid.types";
import type { AssignedWarehouse } from "@/types/warehouse.types";

const EPC_REGEX = /^[0-9A-Za-z]{1,64}$/;

export function EditRfidDialog({
  tag,
  onClose,
  templates,
  warehouses,
  onDone,
}: {
  tag: RfidTag | null;
  onClose: () => void;
  templates: LabelTemplate[];
  warehouses: AssignedWarehouse[];
  onDone: () => void;
}) {
  const update = useUpdateRfid(() => {
    onClose();
    onDone();
  });

  const skuQuery = useQuery({
    queryKey: [SkuQueryKey.Options, SkuOptionsRoute.Rfid],
    queryFn: () => skuService.options(SkuOptionsRoute.Rfid),
    staleTime: 60_000,
  });

  if (!tag) return null;

  const currentSkuLabel = tag.skuName || tag.productName || tag.skuCode || "— Chưa gán SKU —";
  const loadedSkus = skuQuery.data ? skuQuery.data.map((s) => ({ value: s.id, label: s.name })) : [];
  const skuOptions = [{ value: "", label: "— Chưa gán SKU —" }, ...loadedSkus];
  if (tag.skuId && !skuOptions.some((o) => o.value === tag.skuId)) {
    skuOptions.push({ value: tag.skuId, label: currentSkuLabel });
  }

  const templateOptions = [
    { value: "", label: "— Không chọn mẫu tem —" },
    ...templates.map((t) => ({ value: t.id, label: t.name })),
  ];

  const warehouseOptions = [
    { value: "", label: "— Chọn kho —" },
    ...warehouses.map((w) => ({ value: w.id, label: w.name })),
  ];

  return (
    <FormDialog
      open
      onOpenChange={(open) => !open && onClose()}
      saving={update.isPending}
      onSubmit={(v) => {
        const epc = String(v["epc"] ?? "").trim().toUpperCase();
        const skuIdRaw = String(v["skuId"] ?? "").trim();
        const skuId = skuIdRaw || undefined;
        const tplRaw = String(v["labelTemplateId"] ?? "");
        const labelTemplateId = tplRaw === "" ? null : tplRaw;
        const status = v["status"] as RfidStatus;
        const warehouseId =
          status === RfidStatus.InStock || status === RfidStatus.OnShelf
            ? (String(v["warehouseId"] ?? "") || null)
            : null;
        const voidReason = status === RfidStatus.Void ? (String(v["voidReason"] ?? "").trim() || null) : null;

        update.mutate({
          id: tag.id,
          epc,
          skuId,
          labelTemplateId,
          status,
          warehouseId,
          voidReason,
        });
      }}
      config={{
        title: "Sửa thẻ RFID",
        description: `Cập nhật thông tin mã RFID ${tag.epc}`,
        submitLabel: "Lưu thay đổi",
        defaultColumns: 12,
        data: {
          epc: tag.epc,
          skuId: tag.skuId ?? "",
          labelTemplateId: tag.labelTemplateId ?? "",
          status: tag.status,
          warehouseId: tag.warehouseId || (warehouses[0]?.id ?? ""),
          voidReason: tag.voidReason ?? "",
        },
        fields: [
          {
            key: "epc",
            type: "text",
            label: "Mã RFID (EPC)",
            required: true,
            placeholder: "Nhập mã EPC",
            layout: { columns: 12 },
            validation: {
              errorMessage: "Nhập mã RFID hợp lệ (chữ và số, tối đa 64 ký tự)",
              custom: (v) => {
                const s = String(v ?? "").trim();
                if (!s || s.length > 64 || !EPC_REGEX.test(s)) {
                  return "Nhập mã RFID hợp lệ (chữ và số, tối đa 64 ký tự)";
                }
                return null;
              },
            },
          },
          {
            key: "skuId",
            type: "select",
            label: "Sản phẩm / SKU (Tùy chọn)",
            required: false,
            placeholder: "Chọn SKU",
            options: skuOptions,
            searchable: true,
            layout: { columns: 12 },
          },
          {
            key: "labelTemplateId",
            type: "select",
            label: "Mẫu tem",
            placeholder: "Chọn mẫu tem in",
            options: templateOptions,
            layout: { columns: 12 },
          },
          {
            key: "status",
            type: "select",
            label: "Trạng thái thẻ",
            required: true,
            options: RFID_STATUS_OPTIONS,
            layout: { columns: 12 },
            validation: { errorMessage: "Vui lòng chọn trạng thái thẻ" },
          },
          {
            key: "warehouseId",
            type: "select",
            label: "Kho hiện tại",
            required: (v) => v["status"] === RfidStatus.InStock || v["status"] === RfidStatus.OnShelf,
            hidden: (v) => v["status"] !== RfidStatus.InStock && v["status"] !== RfidStatus.OnShelf,
            options: warehouseOptions,
            layout: { columns: 12 },
            validation: {
              custom: (v, all) => {
                if ((all["status"] === RfidStatus.InStock || all["status"] === RfidStatus.OnShelf) && (!v || String(v).trim() === "")) {
                  return "Vui lòng chọn kho khi trạng thái là Trong kho hoặc Trên kệ/Chưa bán";
                }
                return null;
              },
            },
          },
          {
            key: "voidReason",
            type: "text",
            label: "Lý do ngưng sử dụng",
            required: (v) => v["status"] === RfidStatus.Void,
            hidden: (v) => v["status"] !== RfidStatus.Void,
            placeholder: "Nhập lý do ngưng sử dụng thẻ",
            layout: { columns: 12 },
            validation: {
              custom: (v, all) => {
                if (all["status"] === RfidStatus.Void && (!v || String(v).trim() === "")) {
                  return "Nhập lý do ngưng sử dụng thẻ";
                }
                return null;
              },
            },
          },
        ],
      }}
    />
  );
}
