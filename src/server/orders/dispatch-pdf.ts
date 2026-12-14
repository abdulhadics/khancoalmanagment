import { formatDocumentDate } from "@/domain/document-format";
import { formatDecimal } from "@/domain/number-display";
import { dispatchPrint as copy } from "@/i18n/messages/dispatch-print-en";
import {
  documentInk,
  documentInset,
  documentMutedInk,
  documentRule,
  documentWidth,
  drawDocumentField,
  printableText,
  renderPdf,
} from "@/server/documents/pdf";
import {
  renderTablePdf,
  type PdfTableColumn,
} from "@/server/documents/pdf-table";
import type {
  DailyPrintData,
  DispatchSummaryRow,
  SlipPrintData,
} from "./print";

function statusLabel(row: DispatchSummaryRow) {
  return row.status === "POSTED" ? copy.posted : copy.pending;
}

export function renderDispatchSlip(
  data: SlipPrintData,
  title: string = copy.slip,
) {
  const { profile, row } = data;
  return renderPdf(
    { ...data, layout: "portrait", title: `${title} - ${row.orderNo}` },
    (doc) => {
      const width = documentWidth(doc);
      doc
        .font("Inter Semibold")
        .fillColor(documentInk)
        .fontSize(24)
        .text(title, documentInset, doc.y, { width });
      doc
        .font("Inter")
        .fillColor(documentMutedInk)
        .fontSize(11)
        .text(
          `${row.orderNo}  |  ${statusLabel(row)}`,
          documentInset,
          doc.y + 5,
          { width },
        );

      const fields = [
        [copy.date, formatDocumentDate(data.date, profile.dateFormat)],
        [copy.vehicle, row.vehicle],
        [copy.customer, row.customer],
        [copy.supplier, row.supplier],
        [copy.mine, row.mine],
        [
          copy.weight,
          `${formatDecimal(row.weight, 3, profile.numberFormat)} ${copy.units[profile.weightUnit]}`,
        ],
        [copy.bilty, data.bilty],
      ] as const;

      const gap = 28;
      const column = (width - gap) / 2;
      let y = doc.y + 28;
      for (let index = 0; index < fields.length; index += 2) {
        const [first, second] = fields.slice(index, index + 2);
        const bottom = drawDocumentField(
          doc,
          first[0],
          first[1],
          documentInset,
          y,
          column,
        );
        const otherBottom = second
          ? drawDocumentField(
              doc,
              second[0],
              second[1],
              documentInset + column + gap,
              y,
              column,
            )
          : bottom;
        y = Math.max(bottom, otherBottom) + 15;
      }

      if (data.notes) {
        doc
          .lineWidth(0.5)
          .strokeColor(documentRule)
          .moveTo(documentInset, y + 1)
          .lineTo(documentInset + width, y + 1)
          .stroke();
        drawDocumentField(
          doc,
          copy.notes,
          data.notes,
          documentInset,
          y + 13,
          width,
        );
      }
    },
  );
}

function dailyColumns(data: DailyPrintData): PdfTableColumn[] {
  const { currencySymbol, weightUnit } = data.profile;
  const operational: PdfTableColumn[] = [
    { label: copy.order, weight: 1.16, singleLine: true },
    { label: copy.customer, weight: 1.55 },
    { label: copy.supplier, weight: 1.55 },
    { label: copy.mine, weight: 1.15 },
    { label: copy.vehicle, weight: 1.0 },
    {
      label: `${copy.weight} (${copy.units[weightUnit]})`,
      weight: 0.95,
      number: true,
    },
    { label: copy.status, weight: 1.0 },
  ];
  return data.financial
    ? [
        ...operational,
        ...[copy.buy, copy.sell, copy.profit].map((label) => ({
          label: `${label} (${currencySymbol})`,
          weight: 1.05,
          number: true,
        })),
      ]
    : operational;
}

function dailyCells(row: DispatchSummaryRow, data: DailyPrintData): string[] {
  const { numberFormat } = data.profile;
  const cells = [
    row.orderNo,
    row.customer,
    row.supplier,
    row.mine,
    row.vehicle,
    formatDecimal(row.weight, 3, numberFormat),
    statusLabel(row),
  ];
  if (data.financial) {
    const financial = row.financial;
    for (const value of [financial?.buy, financial?.sell, financial?.profit]) {
      cells.push(value ? formatDecimal(value, 2, numberFormat) : copy.missing);
    }
  }
  return cells.map(printableText);
}

function dailyTotals(data: DailyPrintData): string[] {
  const { numberFormat } = data.profile;
  const cells = [
    copy.total,
    "",
    "",
    "",
    "",
    formatDecimal(data.totals.weight, 3, numberFormat),
    "",
  ];
  if (data.financial) {
    cells.push(
      formatDecimal(data.totals.buy, 2, numberFormat),
      formatDecimal(data.totals.sell, 2, numberFormat),
      formatDecimal(data.totals.profit, 2, numberFormat),
    );
  }
  return cells;
}

export function renderDailyDispatch(data: DailyPrintData) {
  const date = formatDocumentDate(data.date, data.profile.dateFormat);
  const count = copy.entryCount(
    formatDecimal(BigInt(data.rows.length), 0, data.profile.numberFormat),
  );
  return renderTablePdf({
    ...data,
    title: copy.day,
    subtitle: `${date}  |  ${count}`,
    columns: dailyColumns(data),
    rows: data.rows.map((row) => dailyCells(row, data)),
    totalRows: data.rows.length ? [dailyTotals(data)] : [],
    emptyMessage: copy.empty,
  });
}
