import type { jsPDF } from "jspdf";
import logo from "@/assets/logo.png";
import { drawPdfText } from "@/utils/pdfText";
import invoicesService from "@/services/invoices.service";

/**
 * Whiteline's legal and contact details printed on invoices. They come from environment
 * variables so they can be set per deployment; a line that is not set is simply left out.
 */
export const COMPANY = {
  nameEn: process.env.NEXT_PUBLIC_COMPANY_NAME_EN || "Whiteline Chauffeur Services",
  nameAr: process.env.NEXT_PUBLIC_COMPANY_NAME_AR || "",
  vatNumber: process.env.NEXT_PUBLIC_COMPANY_VAT_NUMBER || "",
  crNumber: process.env.NEXT_PUBLIC_COMPANY_CR_NUMBER || "",
  address: process.env.NEXT_PUBLIC_COMPANY_ADDRESS || "",
  phone: process.env.NEXT_PUBLIC_COMPANY_PHONE || "",
  email: process.env.NEXT_PUBLIC_COMPANY_EMAIL || "",
  website: process.env.NEXT_PUBLIC_COMPANY_WEBSITE || "",
};

export interface CompanyDetails {
  vatNumber: string;
  crNumber: string;
  address: string;
  phone: string;
  email: string;
  website: string;
}

/** The company details saved under Settings; the environment values fill in anything not saved there. */
export async function loadCompanyDetails(): Promise<CompanyDetails> {
  try {
    const p = await invoicesService.getCompanyProfile();
    return {
      vatNumber: p.vat_number || COMPANY.vatNumber,
      crNumber: p.cr_number || COMPANY.crNumber,
      address: p.address || COMPANY.address,
      phone: p.phone || COMPANY.phone,
      email: p.email || COMPANY.email,
      website: p.website || COMPANY.website,
    };
  } catch {
    return COMPANY;
  }
}

export interface PdfLogo { data: string; width: number; height: number }

/** The white Whiteline logo as a PNG data URL (it is drawn on the teal header band). Null if it cannot load. */
export async function loadPdfLogo(): Promise<PdfLogo | null> {
  if (typeof window === "undefined") return null;
  try {
    const src = (logo as { src?: string }).src ?? String(logo);
    const img = new window.Image();
    img.src = src;
    await img.decode();
    const canvas = window.document.createElement("canvas");
    canvas.width = img.naturalWidth;
    canvas.height = img.naturalHeight;
    canvas.getContext("2d")?.drawImage(img, 0, 0);
    return { data: canvas.toDataURL("image/png"), width: img.naturalWidth, height: img.naturalHeight };
  } catch {
    return null;
  }
}

/** Draws the logo (or the company name as text when the logo is unavailable) at the header's left edge. */
export function drawHeaderLogo(pdf: jsPDF, logoImage: PdfLogo | null, x: number, y: number, heightMm = 14): void {
  if (logoImage) {
    pdf.addImage(logoImage.data, "PNG", x, y, heightMm * (logoImage.width / logoImage.height), heightMm);
    return;
  }
  pdf.setTextColor(255, 255, 255);
  pdf.setFont("helvetica", "bold");
  pdf.setFontSize(19);
  pdf.text("WHITELINE", x, y + 9);
}

type LabelOptions = { size?: number; bold?: boolean; color?: [number, number, number]; align?: "left" | "right" };

/** An English label with its Arabic equivalent beside it ("INVOICE DATE   تاريخ الفاتورة"). */
export function drawBilingual(pdf: jsPDF, en: string, ar: string, x: number, y: number, options: LabelOptions = {}): void {
  const { size = 10, bold = true, color = [31, 41, 55], align = "left" } = options;
  pdf.setFont("helvetica", bold ? "bold" : "normal");
  pdf.setFontSize(size);
  pdf.setTextColor(color[0], color[1], color[2]);
  pdf.text(en, x, y, { align });
  const width = pdf.getTextWidth(en);
  if (!ar) return;
  if (align === "right") drawPdfText(pdf, ar, x - width - 2, y, { size: size - 1, bold, color, align: "right", maxWidth: 60 });
  else drawPdfText(pdf, ar, x + width + 2, y, { size: size - 1, bold, color, maxWidth: 60 });
}

/** Company legal details and contact line(s) at the bottom of the page. Lines that are not configured are skipped. */
export function drawCompanyFooter(pdf: jsPDF, company: CompanyDetails, left: number, right: number, lineY = 255): void {
  const legal = [
    company.vatNumber && `VAT No. ${company.vatNumber}`,
    company.crNumber && `CR No. ${company.crNumber}`,
  ].filter(Boolean).join("   |   ");
  const contact = [company.address, company.phone, company.email, company.website].filter(Boolean).join("   |   ");
  if (!legal && !contact) return;

  pdf.setDrawColor(226, 232, 240);
  pdf.line(left, lineY, right, lineY);
  let y = lineY + 6;
  if (legal) y += drawPdfText(pdf, legal, left, y, { size: 8, bold: true, color: [90, 100, 110], maxWidth: right - left });
  if (contact) drawPdfText(pdf, contact, left, y, { size: 8, color: [120, 128, 138], maxWidth: right - left });
}
