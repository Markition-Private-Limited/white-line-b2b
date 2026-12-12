// Same layout as whiteline-admin/src/utils/exportCorporateInvoicePdf.ts so the client and the admin
// download the same invoice. Change both together.
import { tClient } from "@/i18n/clientTranslate";
import { jsPDF } from "jspdf";
import type { CorporateInvoice } from "@/utils/corporateInvoice.types";
import { serviceTypeLabel } from "@/utils/serviceType";
import { drawPdfText } from "@/utils/pdfText";
import { drawBilingual, drawCompanyFooter, drawHeaderLogo, loadCompanyDetails, loadPdfLogo } from "@/utils/pdfBrand";

function text(value: unknown): string {
  if (value == null || value === "") return "—";
  return String(value);
}

function formatDate(value?: string | null): string {
  if (!value) return "—";
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return "—";
  return date.toLocaleDateString("en-US", { month: "short", day: "2-digit", year: "numeric" });
}

function formatAmount(value: unknown): string {
  const amount = Number(value);
  return `SAR ${Number.isFinite(amount) ? amount.toLocaleString("en-US", { minimumFractionDigits: 2, maximumFractionDigits: 2 }) : "0.00"}`;
}

function safeFileName(value: string): string {
  return value.replace(/[<>:"/\\|?*\x00-\x1F]/g, "-").replace(/\s+/g, "-");
}

export async function downloadCorporateInvoicePdf(invoice: CorporateInvoice): Promise<void> {
  if (typeof window === "undefined") return;

  // Open the tab during the click event so popup blockers do not treat the PDF preview as asynchronous.
  const previewWindow = window.open("", "_blank");
  const logo = await loadPdfLogo();
  const company = await loadCompanyDetails();
  const document = new jsPDF({ unit: "mm", format: "a4" });
  const client = invoice.b2bClient;
  const refunded = invoice.refundedAmount ?? invoice.refunded_amount ?? invoice.refundAmount ?? invoice.refund_amount;
  const left = 18;
  const right = 192;

  document.setFillColor(6, 90, 90);
  document.rect(0, 0, 210, 35, "F");
  document.setTextColor(255, 255, 255);
  drawHeaderLogo(document, logo, left, 8, 14);
  document.setFontSize(8);
  document.setFont("helvetica", "normal");
  document.text("CHAUFFEUR SERVICES", left, 29);
  drawBilingual(document, "CORPORATE INVOICE", "فاتورة شركات", right, 15, { size: 15, color: [255, 255, 255], align: "right" });
  document.setFont("helvetica", "bold");
  document.setFontSize(10);
  document.setTextColor(255, 255, 255);
  document.text(text(invoice.invoiceNumber), right, 24, { align: "right" });

  document.setTextColor(31, 41, 55);
  document.setFontSize(10);
  drawBilingual(document, "BILLED TO", "فاتورة إلى", left, 49);
  drawPdfText(document, client?.companyName, left, 57, { size: 13, bold: true, maxWidth: 85 });
  const addressHeight = drawPdfText(document, client?.companyAddress, left, 64, { size: 9, color: [90, 100, 110], maxWidth: 85 });
  const extra = Math.max(addressHeight - 4.5, 0);
  drawPdfText(document, client?.companyEmail, left, 72 + extra, { size: 9, color: [90, 100, 110], maxWidth: 85 });
  drawPdfText(document, client?.phone, left, 77 + extra, { size: 9, color: [90, 100, 110], maxWidth: 85 });

  document.setTextColor(31, 41, 55);
  drawBilingual(document, "INVOICE DATE", "تاريخ الفاتورة", 120, 49, { size: 9 });
  drawBilingual(document, "DUE DATE", "تاريخ الاستحقاق", 120, 61, { size: 9 });
  drawBilingual(document, "STATUS", "الحالة", 120, 73, { size: 9 });
  document.setTextColor(31, 41, 55);
  document.setFont("helvetica", "normal");
  document.setFontSize(9);
  document.text(formatDate(invoice.invoiceDate), right, 49, { align: "right" });
  document.text(formatDate(invoice.dueDate), right, 61, { align: "right" });
  document.text(text(invoice.display_status || invoice.status).toUpperCase(), right, 73, { align: "right" });

  const tableTop = 94;
  document.setFillColor(230, 246, 248);
  document.roundedRect(left, tableTop, right - left, 11, 2, 2, "F");
  drawBilingual(document, "DESCRIPTION", "الوصف", left + 4, tableTop + 7, { size: 9, color: [6, 90, 90] });
  drawBilingual(document, "AMOUNT", "المبلغ", right - 4, tableTop + 7, { size: 9, color: [6, 90, 90], align: "right" });

  document.setTextColor(31, 41, 55);
  const descriptionHeight = drawPdfText(document, invoice.invoiceDescription || invoice.invoiceType, left + 4, tableTop + 20, { size: 10, maxWidth: 118 });
  document.setFont("helvetica", "bold");
  document.setFontSize(10);
  // With priced lines below, the amounts are theirs and the subtotal follows them.
  if (!(invoice.linkedItems ?? []).some((item) => item.amount != null)) {
    document.text(formatAmount(invoice.subtotal), right - 4, tableTop + 20, { align: "right" });
  }

  // What the line covers: category, period and headcount, then each linked request / booking with its own service type and dates.
  const linked = invoice.linkedItems ?? [];
  const requests = linked.filter((item) => item.kind === "service_request");
  const categories = [...new Set(requests.map((item) => item.vehicle_class).filter(Boolean))] as string[];
  const starts = requests.map((item) => item.from).filter(Boolean).map(String).sort();
  const ends = requests.map((item) => item.to ?? item.from).filter(Boolean).map(String).sort();
  const detailLines: string[] = [];
  if (categories.length) detailLines.push(`Vehicle category: ${categories.join(", ")}`);
  if (starts.length) detailLines.push(`Service period: ${formatDate(starts[0])} - ${formatDate(ends[ends.length - 1])}`);
  // Linked service requests are the source of the headcount; the typed-in figures apply only without them.
  const vehicles = requests.length ? requests.reduce((sum, item) => sum + Number(item.num_vehicles ?? 0), 0) : invoice.number_of_vehicles;
  const drivers = requests.length ? requests.reduce((sum, item) => sum + Number(item.num_drivers ?? 0), 0) : invoice.number_of_drivers;
  const counts = [
    vehicles != null && `Vehicles: ${vehicles}`,
    drivers != null && `Drivers: ${drivers}`,
  ].filter(Boolean).join("   ");
  if (counts) detailLines.push(counts);
  // Invoices billed line by line list each request / booking as its own priced row instead.
  const priced = linked.some((item) => item.amount != null);
  if (priced) detailLines.length = 0;
  if (linked.length && !priced) {
    for (const item of linked) {
      const dates = item.from ? (item.to && item.to !== item.from ? `${formatDate(item.from)} - ${formatDate(item.to)}` : formatDate(item.from)) : "";
      detailLines.push([
        `${item.number} (${item.kind === "service_request" ? "Service Request" : "B2B Booking"})`,
        serviceTypeLabel(item.service_type),
        dates,
      ].filter(Boolean).join(" | "));
    }
  } else if (!priced && invoice.serviceRequest?.requestNumber) {
    detailLines.push(`${invoice.serviceRequest.requestNumber} (Service Request)`);
  }
  document.setFont("helvetica", "normal");
  document.setFontSize(8.5);
  document.setTextColor(90, 100, 110);
  const wrapped: string[] = detailLines.flatMap((line) => document.splitTextToSize(line, 118) as string[]).slice(0, 14);
  let lineY = tableTop + 20 + Math.max(descriptionHeight, 5) + 1;
  for (const line of wrapped) {
    document.text(line, left + 4, lineY);
    lineY += 4.3;
  }
  if (priced) {
    lineY += 2;
    for (const item of linked) {
      const dates = item.from ? (item.to && item.to !== item.from ? `${formatDate(item.from)} - ${formatDate(item.to)}` : formatDate(item.from)) : "";
      const rows = [
        `${item.number} (${item.kind === "service_request" ? "Service Request" : "B2B Booking"})`,
        [item.vehicle_class, serviceTypeLabel(item.service_type), dates].filter(Boolean).join(" | "),
        [item.num_vehicles != null && `Vehicles: ${item.num_vehicles}`, item.num_drivers != null && `Drivers: ${item.num_drivers}`].filter(Boolean).join("   "),
      ].filter(Boolean).flatMap((line) => document.splitTextToSize(line as string, 118) as string[]);
      if (lineY + rows.length * 4.3 > 262) { document.addPage(); lineY = 20; }
      document.setFont("helvetica", "normal"); document.setFontSize(8.5); document.setTextColor(90, 100, 110);
      rows.forEach((row, index) => document.text(row, left + 4, lineY + index * 4.3));
      document.setFontSize(9.5); document.setTextColor(31, 41, 55);
      if (item.amount != null) document.text(formatAmount(item.amount), right - 4, lineY, { align: "right" });
      lineY += rows.length * 4.3 + 2.5;
    }
  }
  document.setTextColor(31, 41, 55);
  let rowBottom = Math.max(tableTop + 25 + Math.max(descriptionHeight - 5, 0), lineY + 1);
  // The totals and details below need about 110 units; long invoices continue on a new page.
  if (priced && rowBottom > 165) { document.addPage(); rowBottom = 12; }
  document.setDrawColor(226, 232, 240);
  document.line(left, rowBottom, right, rowBottom);

  const totalsTop = rowBottom + 12;
  drawBilingual(document, "Subtotal", "المجموع الفرعي", 92, totalsTop, { size: 9, bold: false });
  document.setFont("helvetica", "normal"); document.setFontSize(10); document.setTextColor(31, 41, 55);
  document.text(formatAmount(invoice.subtotal), right, totalsTop, { align: "right" });
  // The rate comes from the invoice's own figures.
  const subtotalValue = Number(invoice.subtotal);
  const vatRate = subtotalValue > 0 ? Math.round((Number(invoice.vatAmount) / subtotalValue) * 1000) / 10 : 15;
  const vatLabel = Number.isFinite(vatRate) ? vatRate : 15;
  drawBilingual(document, `VAT (${vatLabel}%)`, "ضريبة القيمة المضافة", 92, totalsTop + 9, { size: 9, bold: false });
  document.setFont("helvetica", "normal"); document.setFontSize(10); document.setTextColor(31, 41, 55);
  document.text(formatAmount(invoice.vatAmount), right, totalsTop + 9, { align: "right" });
  if (refunded != null && Number(refunded) > 0) {
    drawBilingual(document, "Refunded", "المبلغ المسترد", 92, totalsTop + 18, { size: 9, bold: false, color: [190, 45, 45] });
    document.setFont("helvetica", "normal"); document.setFontSize(10); document.setTextColor(190, 45, 45);
    document.text(formatAmount(refunded), right, totalsTop + 18, { align: "right" });
    document.setTextColor(31, 41, 55);
  }
  const totalY = totalsTop + (refunded != null && Number(refunded) > 0 ? 30 : 21);
  document.setDrawColor(6, 90, 90);
  document.line(90, totalY - 7, right, totalY - 7);
  drawBilingual(document, "TOTAL", "الإجمالي", 92, totalY, { size: 11 });
  document.setFont("helvetica", "bold");
  document.setFontSize(13);
  document.setTextColor(31, 41, 55);
  document.text(formatAmount(invoice.totalAmount), right, totalY, { align: "right" });

  const paid = Number(invoice.amount_paid ?? 0);
  let totalsBottom = totalY;
  if (paid > 0 && invoice.status !== "cancelled") {
    const balance = invoice.balance_due != null ? Number(invoice.balance_due) : Math.max(0, Number(invoice.totalAmount) - paid);
    drawBilingual(document, "Amount Paid", "المبلغ المدفوع", 92, totalY + 9, { size: 9, bold: false });
    document.setFont("helvetica", "normal"); document.setFontSize(10); document.setTextColor(31, 41, 55);
    document.text(formatAmount(paid), right, totalY + 9, { align: "right" });
    drawBilingual(document, "Balance Due", "الرصيد المستحق", 92, totalY + 17, { size: 9 });
    document.setFont("helvetica", "bold"); document.setFontSize(10); document.setTextColor(31, 41, 55);
    document.text(formatAmount(balance), right, totalY + 17, { align: "right" });
    totalsBottom = totalY + 17;
  }

  const detailsTop = totalsBottom + 24;
  drawBilingual(document, "INVOICE DETAILS", "تفاصيل الفاتورة", left, detailsTop, { color: [6, 90, 90] });
  document.setFontSize(9);
  document.setTextColor(90, 100, 110);
  document.setFont("helvetica", "normal");
  document.text(`Client reference: ${text(client?.clientReferenceId || invoice.b2bClientId)}`, left, detailsTop + 9);
  // Linked requests / bookings are listed with the line item above; a line with nothing to show is left out.
  let nextY = detailsTop + 15;
  if (invoice.bookingId && !linked.some((item) => item.kind === "booking")) {
    document.text(`Booking ID: ${invoice.bookingId}`, left, nextY);
    nextY += 6;
  }
  if (invoice.paymentReference) { document.text(`Payment reference: ${invoice.paymentReference}`, left, nextY); nextY += 6; }
  if (invoice.status === "cancelled" && invoice.cancellationReason) {
    document.text((document.splitTextToSize(`Cancelled: ${invoice.cancellationReason}`, right - left) as string[]).slice(0, 3), left, nextY);
  }

  drawCompanyFooter(document, company, left, right);
  document.setDrawColor(226, 232, 240);
  document.line(left, 276, right, 276);
  document.setFontSize(8);
  document.setTextColor(120, 128, 138);
  document.text("Thank you for choosing Whiteline Chauffeur Services.", 105, 283, { align: "center" });

  const blobUrl = URL.createObjectURL(document.output("blob"));
  const fileName = `${safeFileName(invoice.invoiceNumber || "corporate-invoice")}.pdf`;
  const downloadLink = window.document.createElement("a");
  downloadLink.href = blobUrl;
  downloadLink.download = fileName;
  window.document.body.appendChild(downloadLink);
  downloadLink.click();
  downloadLink.remove();

  if (previewWindow) {
    previewWindow.location.href = blobUrl;
  } else {
    window.alert(tClient("The invoice was downloaded. Please allow popups to open its preview in a new tab."));
  }

  window.setTimeout(() => URL.revokeObjectURL(blobUrl), 60_000);
}
