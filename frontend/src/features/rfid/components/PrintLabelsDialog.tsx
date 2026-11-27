import { useLayoutEffect, useRef, useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { Printer, Plus } from "lucide-react";
import { toast } from "sonner";
import { FormDialog, ViewDialog } from "@/components/common";
import { DataTable, Th } from "@/components/app/table-kit";
import { Button } from "@/components/ui/button";
import { useApiMutation } from "@/hooks/use-api-mutation";
import { skuOptionsLoader } from "@/hooks/sku.hooks";
import { SkuOptionsRoute } from "@/constants/sku.constants";
import { labelPrintService } from "@/services/label-print.service";
import { getErrorMessage } from "@/lib/admin-api";
import {
  LabelPrintAction as Action,
  LabelPrintField as Field,
  LabelPrintKey,
  type LabelPrintInput,
  type LabelPrintJob,
} from "@/types/label-print.types";
import type { LabelTemplate } from "@/types/label-template.types";
import { RfidStatus } from "@/types/rfid.types";
import { PrintLabelFace } from "./PrintLabelFace";

const loadSkus = skuOptionsLoader(SkuOptionsRoute.Rfid);

/** 1mm = 96/25.4 px theo chuẩn CSS (96 dpi). */
const MM_TO_PX = 96 / 25.4;

/** Xem trước tem co giãn đầy chiều ngang thùng chứa, giữ đúng tỉ lệ mm của mẫu. */
function ScaledLabelFace({ job, epc }: { job: LabelPrintJob; epc: string }) {
  const ref = useRef<HTMLDivElement>(null);
  const [scale, setScale] = useState(1);
  const widthPx = job.template.widthMm * MM_TO_PX;
  const heightPx = job.template.heightMm * MM_TO_PX;
  useLayoutEffect(() => {
    const el = ref.current;
    if (!el || !widthPx) return;
    const update = () => setScale(el.clientWidth / widthPx);
    update();
    window.addEventListener("resize", update);
    return () => window.removeEventListener("resize", update);
  }, [widthPx]);
  return (
    <div ref={ref} className="w-full" style={{ height: heightPx * scale }}>
      <div
        style={{
          transform: `scale(${scale})`,
          transformOrigin: "top left",
          width: widthPx,
          height: heightPx,
        }}
      >
        <PrintLabelFace job={job} epc={epc} />
      </div>
    </div>
  );
}

export interface PrintSkuTarget {
  id: string;
  code: string;
  name: string;
  templateId?: string | null;
}

export function PrintLabelsDialog({
  open,
  onOpenChange,
  templates,
  onDone,
  targetSku,
}: {
  open: boolean;
  onOpenChange: (v: boolean) => void;
  templates: LabelTemplate[];
  onDone: () => void;
  targetSku?: PrintSkuTarget | null;
}) {
  if (!open) return null;
  return (
    <PrintLabelsWorkspace
      onClose={() => onOpenChange(false)}
      templates={templates}
      onDone={onDone}
      targetSku={targetSku}
    />
  );
}

function PrintLabelsWorkspace({
  onClose,
  templates,
  onDone,
  targetSku,
}: {
  onClose: () => void;
  templates: LabelTemplate[];
  onDone: () => void;
  targetSku?: PrintSkuTarget | null;
}) {
  const [creating, setCreating] = useState(Boolean(targetSku));
  const [job, setJob] = useState<LabelPrintJob | null>(null);
  const [loading, setLoading] = useState(false);
  const jobs = useQuery({ queryKey: [LabelPrintKey.Jobs], queryFn: labelPrintService.list });
  const create = useApiMutation({
    mutationFn: (input: LabelPrintInput) => labelPrintService.create(input),
    success: "Đã tạo đợt tem thành công",
    onSuccess: (saved) => {
      setJob(saved);
      setCreating(false);
      void jobs.refetch();
      onDone();
    },
  });
  const load = async (id: string) => {
    setLoading(true);
    try {
      setJob(await labelPrintService.get(id));
    } catch (e) {
      toast.error(getErrorMessage(e));
    } finally {
      setLoading(false);
    }
  };
  if (creating) {
    const fields = targetSku
      ? [
          {
            key: Field.Quantity,
            type: "number" as const,
            label: "Số lượng tem",
            required: true,
            defaultValue: 1,
            validation: { min: 1, max: 500 },
          },
          {
            key: Field.Template,
            type: "select" as const,
            label: "Mẫu tem",
            required: true,
            defaultValue: targetSku.templateId || templates.find((t) => t.isDefault)?.id,
            options: templates.map((t) => ({
              value: t.id,
              label: `${t.name} · ${t.widthMm} × ${t.heightMm} mm`,
            })),
            layout: { columns: 12 },
          },
        ]
      : [
          {
            key: Field.Sku,
            type: "select" as const,
            label: "Sản phẩm / SKU",
            required: true,
            loadOptions: loadSkus,
            layout: { columns: 12 },
          },
          {
            key: Field.Quantity,
            type: "number" as const,
            label: "Số lượng tem",
            required: true,
            defaultValue: 1,
            validation: { min: 1, max: 500 },
          },
          {
            key: Field.Template,
            type: "select" as const,
            label: "Mẫu tem",
            required: true,
            defaultValue: templates.find((t) => t.isDefault)?.id,
            options: templates.map((t) => ({
              value: t.id,
              label: `${t.name} · ${t.widthMm} × ${t.heightMm} mm`,
            })),
            layout: { columns: 12 },
          },
        ];

    return (
      <FormDialog
        open
        onOpenChange={(v) => {
          if (!v) {
            setCreating(false);
            if (targetSku) onClose();
          }
        }}
        saving={create.isPending}
        config={{
          title: targetSku
            ? `In tem RFID · ${targetSku.name || targetSku.code}`
            : "Chuẩn bị in tem RFID",
          description: targetSku
            ? `Mã SKU: ${targetSku.code}. Giá bán trên tem tự động lấy theo cấu hình giá của SKU.`
            : "Chọn sản phẩm, số lượng và mẫu tem. Giá bán trên tem tự động lấy theo cấu hình giá của SKU.",
          submitLabel: "In tem",
          defaultColumns: 6,
          fields,
        }}
        onSubmit={(v) => {
          create.mutate({
            skuId: targetSku ? targetSku.id : String(v[Field.Sku]),
            quantity: Number(v[Field.Quantity]),
            labelTemplateId: String(v[Field.Template]),
          });
        }}
      />
    );
  }
  if (job)
    return (
      <PrintJobDetail
        key={job.id}
        job={job}
        onChange={(v) => {
          setJob(v);
          onDone();
          void jobs.refetch();
        }}
        onClose={onClose}
        onBack={() => setJob(null)}
      />
    );
  return (
    <ViewDialog
      open
      onOpenChange={(v) => !v && onClose()}
      config={{
        title: "In tem RFID",
        subtitle: "Chuẩn bị tem → in nội dung và gắn thẻ RFID",
        data: {},
        actions: [
          {
            key: Action.New,
            label: "Tạo đợt tem",
            icon: <Plus />,
            onClick: () => setCreating(true),
          },
        ],
        content: (
          <div className="space-y-4">
            <div className="rounded-xl border border-primary/15 bg-primary/5 p-4 text-sm">
              Chọn SKU, số lượng và mẫu tem. Máy in USB sẽ được chọn trong hộp thoại in của hệ điều
              hành. Mã RFID (EPC) được cấp sẵn tự động cho từng tem.
            </div>
            {jobs.isPending ? (
              <p>Đang tải đợt tem…</p>
            ) : jobs.error ? (
              <p className="text-destructive">{getErrorMessage(jobs.error)}</p>
            ) : (
              <DataTable minWidth={0}>
                <thead>
                  <tr>
                    <Th>SKU / Tên hàng</Th>
                    <Th>Số tem</Th>
                    <Th />
                  </tr>
                </thead>
                <tbody>
                  {jobs.data?.length === 0 && (
                    <tr>
                      <td colSpan={3} className="text-center text-muted-foreground">
                        Chưa có đợt tem. Tạo đợt đầu tiên để bắt đầu.
                      </td>
                    </tr>
                  )}
                  {jobs.data?.map((j) => (
                    <tr key={j.id}>
                      <td>
                        <p className="font-semibold">{j.skuCode}</p>
                        <p className="text-xs text-muted-foreground">{j.productName}</p>
                      </td>
                      <td>{j.quantity}</td>
                      <td>
                        <Button
                          size="sm"
                          variant="outline"
                          disabled={loading}
                          onClick={() => void load(j.id)}
                        >
                          Mở đợt tem
                        </Button>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </DataTable>
            )}
          </div>
        ),
      }}
    />
  );
}

function PrintJobDetail({
  job,
  onChange,
  onClose,
}: {
  job: LabelPrintJob;
  onChange: (v: LabelPrintJob) => void;
  onClose: () => void;
  onBack?: () => void;
}) {
  const sheets = useRef<HTMLDivElement>(null);
  const [printing, setPrinting] = useState(false);
  const [selected, setSelected] = useState<string[]>(() =>
    job.items.filter((i) => i.status !== RfidStatus.Void).map((i) => i.id),
  );
  const active = job.items.filter((i) => i.status !== RfidStatus.Void);
  const printable = active.filter((i) => selected.includes(i.id));
  const print = async () => {
    if (!sheets.current || !printable.length) return;
    setPrinting(true);
    let frame: HTMLIFrameElement | undefined;
    try {
      const saved = await labelPrintService.print(job.id);
      onChange(saved);
      frame = document.createElement("iframe");
      frame.title = "In tem RFID";
      frame.style.position = "fixed";
      frame.style.width = "0";
      frame.style.height = "0";
      frame.style.border = "0";
      document.body.append(frame);
      const doc = frame.contentDocument;
      if (!doc || !frame.contentWindow) throw new Error("Không mở được hộp thoại in.");
      const style = doc.createElement("style");
      style.textContent = `@page{size:${job.template.widthMm}mm ${job.template.heightMm}mm;margin:0}body{margin:0;font-family:Arial,sans-serif}.print-label{break-after:page;page-break-after:always}.print-label:last-child{break-after:auto;page-break-after:auto}*{box-sizing:border-box}`;
      doc.head.append(style);
      Array.from(sheets.current.children).forEach((node) => doc.body.append(node.cloneNode(true)));
      await doc.fonts.ready;
      const target = frame;
      frame.contentWindow.onafterprint = () => target.remove();
      frame.contentWindow.focus();
      frame.contentWindow.print();
      toast.info("Đã mở hộp thoại in tem.");
    } catch (e) {
      frame?.remove();
      toast.error(getErrorMessage(e));
    } finally {
      setPrinting(false);
    }
  };
  return (
    <ViewDialog
      open
      onOpenChange={(v) => !v && onClose()}
      className="max-w-4xl"
      config={{
        title: `Tem RFID · ${job.skuCode}`,
        subtitle: `${job.productName} · ${job.template.name}`,
        data: {},
        actions: [
          {
            key: "cancel",
            label: "Hủy",
            variant: "outline",
            onClick: () => onClose(),
          },
          {
            key: Action.Print,
            label: printing ? "Đang chuẩn bị…" : `In ${printable.length} tem đã chọn`,
            icon: <Printer />,
            disabled: () => printing || !printable.length,
            onClick: () => void print(),
          },
        ],
        content: (
          <div className="space-y-4">
            <div className="space-y-4">
              <div className="space-y-2">
                <p className="text-sm font-semibold">{active.length} tem RFID</p>
                <p className="text-xs text-muted-foreground">
                  Barcode: {job.barcode} · Giá bán: {job.retailPrice.toLocaleString("vi-VN")} ₫
                </p>
              </div>
              {active[0] && (
                <div className="rounded-lg border border-border bg-slate-100 p-3">
                  <ScaledLabelFace job={job} epc={active[0].epc} />
                </div>
              )}
            </div>
            <div className="max-h-64 overflow-auto rounded-xl border border-border">
              <DataTable minWidth={0}>
                <thead>
                  <tr>
                    <Th>In</Th>
                    <Th>EPC từng tem</Th>
                    <Th>Trạng thái</Th>
                  </tr>
                </thead>
                <tbody>
                  {job.items.map((i) => (
                    <tr key={i.id} className={i.status === RfidStatus.Void ? "opacity-50" : ""}>
                      <td>
                        <input
                          type="checkbox"
                          aria-label={`Chọn tem ${i.epc}`}
                          disabled={i.status === RfidStatus.Void}
                          checked={selected.includes(i.id) && i.status !== RfidStatus.Void}
                          onChange={(e) =>
                            setSelected((v) =>
                              e.target.checked ? [...v, i.id] : v.filter((id) => id !== i.id),
                            )
                          }
                        />
                      </td>
                      <td className="font-mono text-xs">
                        {i.epc}
                        {i.replacesId && (
                          <span className="ml-2 font-sans text-muted-foreground">Tem thay thế</span>
                        )}
                      </td>
                      <td>{i.status === RfidStatus.Void ? "Đã hủy" : "Sẵn sàng in"}</td>
                    </tr>
                  ))}
                </tbody>
              </DataTable>
            </div>
            <div ref={sheets} style={{ display: "none" }}>
              {printable.map((i) => (
                <PrintLabelFace key={i.id} job={job} epc={i.epc} />
              ))}
            </div>
          </div>
        ),
      }}
    />
  );
}
