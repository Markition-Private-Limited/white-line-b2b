import { jsPDF } from "jspdf";
import type { Invoice } from "@/services/invoices.service";
import { drawPdfText } from "@/utils/pdfText";
import { drawBilingual, drawCompanyFooter, drawHeaderLogo, loadCompanyDetails, loadPdfLogo } from "@/utils/pdfBrand";
import { getInvoiceDisplayStatus } from "@/utils/businessStatus";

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
  return value.replace(/[<>:"/\|?*\x00-\x1F]/g, "-").replace(/\s+/g, "-");
}

/** Same layout as the admin portal's corporate invoice PDF, fed from the client portal's invoice shape. */
export async function downloadInvoicePdf(invoice: Invoice, companyName: string): Promise<void> {
  if (typeof window === "undefined") return;

  // Open the tab during the click event so popup blockers do not treat the PDF preview as asynchronous.
  const previewWindow = window.open("", "_blank");
  const logo = await loadPdfLogo();
  const company = await loadCompanyDetails();
  const document = new jsPDF({ unit: "mm", format: "a4" });
  const client = invoice.b2b_client;
  const left = 18;
  const right = 192;
  const status = getInvoiceDisplayStatus(invoice);
  const total = Number(invoice.total_amount ?? 0);
  const paid = status === "paid" ? total : Number(invoice.amount_paid ?? 0);
  const balance = status === "paid" ? 0 : invoice.balance_due != null ? Number(invoice.balance_due) : Math.max(0, total - paid);
  const showPayments = paid > 0 || status === "partial";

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
  document.text(invoice.invoice_number || "—", right, 24, { align: "right" });

  document.setTextColor(31, 41, 55);
  document.setFontSize(10);
  document.setFont("helvetica", "bold");
  document.text("BILLED TO", left, 49);
  drawPdfText(document, client?.company_name || companyName, left, 57, { size: 13, bold: true, maxWidth: 85 });
  const addressHeight = drawPdfText(document, client?.company_address, left, 64, { size: 9, color: [90, 100, 110], maxWidth: 85 });
  const extra = Math.max(addressHeight - 4.5, 0);
  drawPdfText(document, client?.company_email, left, 72 + extra, { size: 9, color: [90, 100, 110], maxWidth: 85 });
  drawPdfText(document, client?.phone, left, 77 + extra, { size: 9, color: [90, 100, 110], maxWidth: 85 });

  document.setTextColor(31, 41, 55);
  document.setFont("helvetica", "bold");
  document.setFontSize(9);
  document.text("INVOICE DATE", 126, 49);
  document.text("DUE DATE", 126, 61);
  document.text("STATUS", 126, 73);
  document.setFont("helvetica", "normal");
  document.text(formatDate(invoice.invoice_date), right, 49, { align: "right" });
  document.text(formatDate(invoice.due_date), right, 61, { align: "right" });
  document.text(status.toUpperCase(), right, 73, { align: "right" });

  const tableTop = 94;
  document.setFillColor(230, 246, 248);
  document.roundedRect(left, tableTop, right - left, 11, 2, 2, "F");
  document.setTextColor(6, 90, 90);
  document.setFont("helvetica", "bold");
  document.text("DESCRIPTION", left + 4, tableTop + 7);
  document.text("AMOUNT", right - 4, tableTop + 7, { align: "right" });

  document.setTextColor(31, 41, 55);
  const descriptionHeight = drawPdfText(document, invoice.description || "Services Rendered", left + 4, tableTop + 20, { size: 10, maxWidth: 118 });
  document.setFont("helvetica", "bold");
  document.setFontSize(10);
  document.text(formatAmount(invoice.subtotal), right - 4, tableTop + 20, { align: "right" });
  const rowBottom = tableTop + 25 + Math.max(descriptionHeight - 5, 0);
  document.setDrawColor(226, 232, 240);
  document.line(left, rowBottom, right, rowBottom);

  // VAT appears once, in the totals block (not as a line item).
  const totalsTop = rowBottom + 12;
  document.setFontSize(10);
  document.setFont("helvetica", "normal");
  document.text("Subtotal", 130, totalsTop);
  document.text(formatAmount(invoice.subtotal), right, totalsTop, { align: "right" });
  document.text("VAT", 130, totalsTop + 9);
  document.text(formatAmount(invoice.vat_amount), right, totalsTop + 9, { align: "right" });
  const totalY = totalsTop + 21;
  document.setDrawColor(6, 90, 90);
  document.line(128, totalY - 7, right, totalY - 7);
  document.setFont("helvetica", "bold");
  document.setFontSize(13);
  document.text("TOTAL", 130, totalY);
  document.text(formatAmount(total), right, totalY, { align: "right" });
  let totalsBottom = totalY;
  if (showPayments) {
    document.setFontSize(10);
    document.setFont("helvetica", "normal");
    document.text("Amount Paid", 130, totalY + 9);
    document.text(formatAmount(paid), right, totalY + 9, { align: "right" });
    document.setFont("helvetica", "bold");
    document.text("Balance Due", 130, totalY + 17);
    document.text(formatAmount(balance), right, totalY + 17, { align: "right" });
    totalsBottom = totalY + 17;
  }

  const detailsTop = totalsBottom + 24;
  document.setFontSize(10);
  document.setTextColor(6, 90, 90);
  document.setFont("helvetica", "bold");
  document.text("INVOICE DETAILS", left, detailsTop);
  document.setFontSize(9);
  document.setTextColor(90, 100, 110);
  document.setFont("helvetica", "normal");
  const covered = (invoice.linked_requests ?? []).map((r) => `${r.request_number} (Service Request)`);
  const coveredLines: string[] = document.splitTextToSize(
    `Covers: ${covered.length ? covered.join(", ") : "—"}`,
    right - left,
  ).slice(0, 4);
  document.text(coveredLines, left, detailsTop + 9);

  drawCompanyFooter(document, company, left, right);
  document.setDrawColor(226, 232, 240);
  document.line(left, 276, right, 276);
  document.setFontSize(8);
  document.setTextColor(120, 128, 138);
  document.text("Thank you for choosing Whiteline Chauffeur Services.", 105, 283, { align: "center" });

  const blobUrl = URL.createObjectURL(document.output("blob"));
  const downloadLink = window.document.createElement("a");
  downloadLink.href = blobUrl;
  downloadLink.download = `${safeFileName(invoice.invoice_number || "invoice")}.pdf`;
  window.document.body.appendChild(downloadLink);
  downloadLink.click();
  downloadLink.remove();

  if (previewWindow) previewWindow.location.href = blobUrl;
  window.setTimeout(() => URL.revokeObjectURL(blobUrl), 60_000);
}
