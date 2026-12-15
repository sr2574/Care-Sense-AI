import { jsPDF } from "jspdf";
import autoTable, { type Styles, type UserOptions } from "jspdf-autotable";

export const PLATFORM_BRAND = {
  name: "CARE-SENSE AI",
  tagline: "Hospital Operating System & Continuous Patient Care Ecosystem",
  facilityName: "CARE-SENSE Demonstration Medical Centre",
  facilityCode: "CS-BLR-01",
  facilityLocation: "Kolkata / Bengaluru Clinical Network",
  disclaimer:
    "Research & Demonstration Notice: CARE-SENSE AI is a research and software demonstration platform. It is not a clinically validated medical device and must not be used for autonomous clinical diagnosis or treatment.",
} as const;

export type ReportCategory =
  | "EMR"
  | "MRI"
  | "REC"
  | "CPN"
  | "INV"
  | "BIL"
  | "PAT"
  | "APT"
  | "QUE"
  | "BED"
  | "STF"
  | "GOV"
  | "AUD"
  | "OPS";

const PAGE_MARGIN_X = 14;
const HEADER_HEIGHT = 33;
const FOOTER_HEIGHT = 16;

let cachedLogoDataUrl: string | null | undefined;

/**
 * Generate a collision-resistant unique report registration number.
 * Format: CS-<CATEGORY>-<YYYYMMDD>-<6-HEX>
 */
export function generateUniqueRegNo(category: ReportCategory): string {
  const now = new Date();
  const y = now.getFullYear();
  const m = String(now.getMonth() + 1).padStart(2, "0");
  const d = String(now.getDate()).padStart(2, "0");
  const bytes = new Uint8Array(3);
  if (typeof globalThis.crypto?.getRandomValues === "function") {
    globalThis.crypto.getRandomValues(bytes);
  } else {
    for (let i = 0; i < bytes.length; i += 1) {
      bytes[i] = Math.floor(Math.random() * 256);
    }
  }
  const suffix = Array.from(bytes)
    .map((b) => b.toString(16).padStart(2, "0").toUpperCase())
    .join("");
  return `CS-${category}-${y}${m}${d}-${suffix}`;
}

/**
 * Sanitize text for standard WinAnsi PDF fonts (jsPDF built-in Helvetica).
 * Replaces unsupported Unicode currency/symbols with clean ASCII equivalents.
 */
export function pdfText(value: unknown): string {
  if (value === null || value === undefined) return "—";
  const str = String(value)
    .replace(/\u20B9/g, "INR ")
    .replace(/\u2264/g, "<=")
    .replace(/\u2265/g, ">=")
    .replace(/\u2192/g, "->")
    .replace(/\u00B3/g, "3")
    .replace(/[\r\n]+/g, " ")
    .trim();
  if (!str) return "—";
  // Strip characters outside WinAnsi printable range if any non-Latin script slips in
  return str.replace(/[^\x20-\xFF]/g, "").trim() || "—";
}

export function formatPdfDateTime(value?: string | Date | null): string {
  if (!value) return "—";
  const dt = value instanceof Date ? value : new Date(value);
  if (Number.isNaN(dt.getTime())) return pdfText(value);
  return dt.toLocaleString("en-IN", {
    year: "numeric",
    month: "short",
    day: "2-digit",
    hour: "2-digit",
    minute: "2-digit",
    hour12: true,
  });
}

export function formatPdfDate(value?: string | Date | null): string {
  if (!value) return "—";
  const dt = value instanceof Date ? value : new Date(value);
  if (Number.isNaN(dt.getTime())) return pdfText(value);
  return dt.toLocaleDateString("en-IN", {
    year: "numeric",
    month: "short",
    day: "2-digit",
  });
}

export function computeAgeLabel(dob?: string | null): string {
  if (!dob) return "—";
  const parsed = new Date(dob);
  if (Number.isNaN(parsed.getTime())) return pdfText(dob);
  const now = new Date();
  let age = now.getFullYear() - parsed.getFullYear();
  const m = now.getMonth() - parsed.getMonth();
  if (m < 0 || (m === 0 && now.getDate() < parsed.getDate())) {
    age -= 1;
  }
  return age >= 0 ? `${age} yrs (${dob})` : dob;
}

async function loadBrandLogoDataUrl(): Promise<string | null> {
  if (cachedLogoDataUrl !== undefined) return cachedLogoDataUrl;
  if (typeof window === "undefined" || typeof fetch !== "function") {
    cachedLogoDataUrl = null;
    return null;
  }
  try {
    const res = await fetch("/brand/caresense-mark.png");
    if (!res.ok) {
      cachedLogoDataUrl = null;
      return null;
    }
    const blob = await res.blob();
    const dataUrl = await blobToDataUrl(blob);
    cachedLogoDataUrl = dataUrl;
    return dataUrl;
  } catch {
    cachedLogoDataUrl = null;
    return null;
  }
}

export async function blobToDataUrl(blob: Blob): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onloadend = () => {
      if (typeof reader.result === "string") resolve(reader.result);
      else reject(new Error("Failed to convert blob to Data URL"));
    };
    reader.onerror = () => reject(reader.error ?? new Error("FileReader error"));
    reader.readAsDataURL(blob);
  });
}

export async function blobUrlToDataUrl(blobUrl: string): Promise<string | null> {
  try {
    const res = await fetch(blobUrl);
    if (!res.ok) return null;
    const blob = await res.blob();
    return await blobToDataUrl(blob);
  } catch {
    return null;
  }
}

export interface PdfReportContext {
  doc: jsPDF;
  regNo: string;
  title: string;
  subtitle: string;
  portalLabel: string;
  generatedAt: string;
  pageWidth: number;
  pageHeight: number;
  contentWidth: number;
  y: number;
  logoDataUrl: string | null;
}

export interface CreateReportOptions {
  category: ReportCategory;
  title: string;
  subtitle: string;
  portalLabel: string;
  orientation?: "portrait" | "landscape";
}

function drawLogoMark(ctx: PdfReportContext, x: number, y: number, size: number) {
  const { doc, logoDataUrl } = ctx;
  if (logoDataUrl) {
    try {
      doc.addImage(logoDataUrl, "PNG", x, y, size, size);
      return;
    } catch {
      // Fall through to vector mark if image decode fails
    }
  }
  doc.setFillColor(234, 88, 12);
  doc.roundedRect(x, y, size, size, 2, 2, "F");
  doc.setFillColor(255, 255, 255);
  const armW = size * 0.28;
  const armL = size * 0.68;
  doc.rect(x + (size - armW) / 2, y + (size - armL) / 2, armW, armL, "F");
  doc.rect(x + (size - armL) / 2, y + (size - armW) / 2, armL, armW, "F");
}

export async function createPdfReport(
  options: CreateReportOptions
): Promise<PdfReportContext> {
  const doc = new jsPDF({
    orientation: options.orientation ?? "portrait",
    unit: "mm",
    format: "a4",
  });
  const pageWidth = doc.internal.pageSize.getWidth();
  const pageHeight = doc.internal.pageSize.getHeight();
  const contentWidth = pageWidth - PAGE_MARGIN_X * 2;
  const regNo = generateUniqueRegNo(options.category);
  const generatedAt = formatPdfDateTime(new Date());
  const logoDataUrl = await loadBrandLogoDataUrl();

  const ctx: PdfReportContext = {
    doc,
    regNo,
    title: pdfText(options.title),
    subtitle: pdfText(options.subtitle),
    portalLabel: pdfText(options.portalLabel),
    generatedAt,
    pageWidth,
    pageHeight,
    contentWidth,
    y: HEADER_HEIGHT + 8,
    logoDataUrl,
  };

  drawFirstPageHeader(ctx);
  return ctx;
}

function drawFirstPageHeader(ctx: PdfReportContext) {
  const { doc, pageWidth, regNo, title, subtitle, portalLabel, generatedAt } = ctx;

  // Midnight Navy header banner
  doc.setFillColor(11, 21, 38);
  doc.rect(0, 0, pageWidth, HEADER_HEIGHT, "F");

  // Medical Teal accent strip
  doc.setFillColor(15, 118, 110);
  doc.rect(0, HEADER_HEIGHT - 2, pageWidth, 2, "F");

  // Platform logo
  drawLogoMark(ctx, PAGE_MARGIN_X, 6.5, 13);

  // Platform name & facility info
  const textStartX = PAGE_MARGIN_X + 16.5;
  doc.setTextColor(255, 255, 255);
  doc.setFont("helvetica", "bold");
  doc.setFontSize(14);
  doc.text(PLATFORM_BRAND.name, textStartX, 11.5);

  doc.setFont("helvetica", "normal");
  doc.setFontSize(7.5);
  doc.setTextColor(186, 230, 224);
  doc.text(PLATFORM_BRAND.tagline, textStartX, 16);

  doc.setTextColor(203, 213, 225);
  doc.setFontSize(7);
  doc.text(
    `${PLATFORM_BRAND.facilityName} (${PLATFORM_BRAND.facilityCode}) · ${portalLabel}`,
    textStartX,
    20.2
  );

  // Right-side Unique Registration Box
  const regBoxW = 68;
  const regBoxX = pageWidth - PAGE_MARGIN_X - regBoxW;
  doc.setFillColor(19, 34, 56);
  doc.setDrawColor(45, 212, 191);
  doc.setLineWidth(0.35);
  doc.roundedRect(regBoxX, 4.5, regBoxW, 22.5, 1.5, 1.5, "FD");

  doc.setTextColor(148, 163, 184);
  doc.setFont("helvetica", "bold");
  doc.setFontSize(6.5);
  doc.text("UNIQUE REPORT REG. NO.", regBoxX + 3, 9);

  doc.setTextColor(45, 212, 191);
  doc.setFont("courier", "bold");
  doc.setFontSize(9.5);
  doc.text(regNo, regBoxX + 3, 14);

  doc.setTextColor(226, 232, 240);
  doc.setFont("helvetica", "normal");
  doc.setFontSize(6.8);
  doc.text(`Issued: ${generatedAt}`, regBoxX + 3, 19.2);
  doc.text(`Facility: ${PLATFORM_BRAND.facilityCode}`, regBoxX + 3, 23.6);

  // Report Document Title Strip below banner
  doc.setTextColor(11, 21, 38);
  doc.setFont("helvetica", "bold");
  doc.setFontSize(13.5);
  doc.text(title, PAGE_MARGIN_X, HEADER_HEIGHT + 7.5);

  doc.setTextColor(71, 85, 105);
  doc.setFont("helvetica", "normal");
  doc.setFontSize(8.5);
  const wrappedSub = doc.splitTextToSize(subtitle, ctx.contentWidth);
  doc.text(wrappedSub, PAGE_MARGIN_X, HEADER_HEIGHT + 12.5);

  ctx.y = HEADER_HEIGHT + 13 + wrappedSub.length * 4;
  doc.setDrawColor(221, 230, 239);
  doc.setLineWidth(0.3);
  doc.line(PAGE_MARGIN_X, ctx.y, pageWidth - PAGE_MARGIN_X, ctx.y);
  ctx.y += 5;
}

export function ensureSpace(ctx: PdfReportContext, neededHeight: number): void {
  const maxY = ctx.pageHeight - FOOTER_HEIGHT - 4;
  if (ctx.y + neededHeight > maxY) {
    ctx.doc.addPage();
    ctx.y = 14;
  }
}

export function drawSectionTitle(ctx: PdfReportContext, title: string): void {
  ensureSpace(ctx, 14);
  const { doc, y, contentWidth } = ctx;
  doc.setFillColor(241, 248, 247);
  doc.rect(PAGE_MARGIN_X, y, contentWidth, 6.8, "F");
  doc.setFillColor(15, 118, 110);
  doc.rect(PAGE_MARGIN_X, y, 2, 6.8, "F");

  doc.setTextColor(11, 21, 38);
  doc.setFont("helvetica", "bold");
  doc.setFontSize(9.5);
  doc.text(pdfText(title).toUpperCase(), PAGE_MARGIN_X + 4.5, y + 4.7);
  ctx.y += 9.5;
}

export interface PatientIdentityInput {
  mrn?: string | null;
  full_name?: string | null;
  date_of_birth?: string | null;
  sex?: string | null;
  blood_group?: string | null;
  phone?: string | null;
  status?: string | null;
}

export interface AllergyInput {
  allergen: string;
  severity?: string | null;
  reaction?: string | null;
}

export interface DoctorIdentityInput {
  full_name?: string | null;
  registration_no?: string | null;
  department_name?: string | null;
  specialization?: string | null;
}

export function drawPatientIdentityBlock(
  ctx: PdfReportContext,
  patient: PatientIdentityInput,
  allergies: AllergyInput[] = [],
  attendingDoctor?: DoctorIdentityInput | null
): void {
  const rowCount = attendingDoctor ? 4 : 3;
  const boxHeight = 10 + rowCount * 6 + 9;
  ensureSpace(ctx, boxHeight + 4);

  const { doc, contentWidth } = ctx;
  const startY = ctx.y;

  doc.setFillColor(248, 250, 252);
  doc.setDrawColor(203, 213, 225);
  doc.setLineWidth(0.3);
  doc.roundedRect(PAGE_MARGIN_X, startY, contentWidth, boxHeight, 1.5, 1.5, "FD");

  // Card header
  doc.setFillColor(226, 241, 240);
  doc.rect(PAGE_MARGIN_X, startY, contentWidth, 7, "F");
  doc.setFont("helvetica", "bold");
  doc.setFontSize(8.5);
  doc.setTextColor(13, 92, 85);
  doc.text("PATIENT IDENTIFICATION & CLINICAL PROFILE", PAGE_MARGIN_X + 3.5, startY + 4.8);

  const col1X = PAGE_MARGIN_X + 3.5;
  const col2X = PAGE_MARGIN_X + contentWidth * 0.52;
  let lineY = startY + 12;

  const drawPair = (x: number, label: string, val: string, boldVal = false) => {
    doc.setFont("helvetica", "bold");
    doc.setFontSize(7.8);
    doc.setTextColor(71, 85, 105);
    doc.text(`${label}:`, x, lineY);
    const labelW = doc.getTextWidth(`${label}: `);
    doc.setFont("helvetica", boldVal ? "bold" : "normal");
    doc.setTextColor(11, 21, 38);
    doc.text(pdfText(val), x + labelW + 1, lineY);
  };

  drawPair(col1X, "Patient Name", patient.full_name ?? "—", true);
  drawPair(col2X, "MRN", patient.mrn ?? "—", true);
  lineY += 5.5;

  drawPair(col1X, "Age / DOB", computeAgeLabel(patient.date_of_birth));
  drawPair(col2X, "Sex / Blood Group", `${patient.sex ?? "—"} · ${patient.blood_group ?? "Pending"}`);
  lineY += 5.5;

  drawPair(col1X, "Contact Phone", patient.phone ?? "—");
  drawPair(col2X, "Record Status", (patient.status ?? "active").toUpperCase());
  lineY += 5.5;

  if (attendingDoctor) {
    drawPair(
      col1X,
      "Attending Doctor",
      `${attendingDoctor.full_name ?? "—"} (${attendingDoctor.specialization ?? "Clinician"})`
    );
    drawPair(
      col2X,
      "Doctor Reg. No",
      attendingDoctor.registration_no ?? "—"
    );
    lineY += 5.5;
  }

  // Allergies alert strip
  const allergyText =
    allergies.length === 0
      ? "ALLERGIES: None recorded in chart (verify prior to prescribing)"
      : `ALLERGIES: ${allergies
          .map(
            (a) =>
              `${a.allergen}${a.severity ? ` [${a.severity}]` : ""}${
                a.reaction ? ` - ${a.reaction}` : ""
              }`
          )
          .join("; ")}`;

  const hasAllergy = allergies.length > 0;
  doc.setFillColor(hasAllergy ? 254 : 255, hasAllergy ? 242 : 251, hasAllergy ? 242 : 235);
  doc.setDrawColor(hasAllergy ? 252 : 252, hasAllergy ? 165 : 211, hasAllergy ? 165 : 77);
  doc.roundedRect(PAGE_MARGIN_X + 3, lineY - 3, contentWidth - 6, 7.2, 1, 1, "FD");
  doc.setFont("helvetica", "bold");
  doc.setFontSize(7.5);
  doc.setTextColor(hasAllergy ? 153 : 146, hasAllergy ? 27 : 64, hasAllergy ? 27 : 14);
  const clippedAllergy = doc.splitTextToSize(pdfText(allergyText), contentWidth - 10)[0] ?? "";
  doc.text(clippedAllergy, PAGE_MARGIN_X + 5, lineY + 1.5);

  ctx.y = startY + boxHeight + 5;
}

export function drawKeyValueGrid(
  ctx: PdfReportContext,
  items: Array<{ label: string; value: string }>,
  columns = 2
): void {
  if (items.length === 0) return;
  const rows: string[][] = [];
  for (let i = 0; i < items.length; i += columns) {
    const row: string[] = [];
    for (let c = 0; c < columns; c += 1) {
      const item = items[i + c];
      if (item) {
        row.push(`${pdfText(item.label)}: ${pdfText(item.value)}`);
      } else {
        row.push("");
      }
    }
    rows.push(row);
  }
  drawTable(ctx, undefined, rows, {
    theme: "grid",
    styles: {
      fontSize: 8,
      cellPadding: 2.4,
      textColor: [15, 23, 42],
      lineColor: [203, 213, 225],
      lineWidth: 0.2,
    },
    alternateRowStyles: { fillColor: [248, 250, 252] },
  });
}

export function drawCalloutBox(
  ctx: PdfReportContext,
  title: string,
  lines: string[],
  tone: "neutral" | "info" | "warning" = "neutral"
): void {
  const { doc, contentWidth } = ctx;
  const wrappedLines = lines.flatMap((line) =>
    doc.splitTextToSize(pdfText(line), contentWidth - 8)
  );
  const boxHeight = 8 + wrappedLines.length * 4.1 + 3;
  ensureSpace(ctx, boxHeight + 3);

  const fill: [number, number, number] =
    tone === "warning"
      ? [255, 251, 235]
      : tone === "info"
        ? [240, 253, 250]
        : [248, 250, 252];
  const border: [number, number, number] =
    tone === "warning"
      ? [251, 191, 36]
      : tone === "info"
        ? [153, 246, 228]
        : [203, 213, 225];

  doc.setFillColor(...fill);
  doc.setDrawColor(...border);
  doc.setLineWidth(0.3);
  doc.roundedRect(PAGE_MARGIN_X, ctx.y, contentWidth, boxHeight, 1.2, 1.2, "FD");

  doc.setFont("helvetica", "bold");
  doc.setFontSize(8.2);
  doc.setTextColor(11, 21, 38);
  doc.text(pdfText(title), PAGE_MARGIN_X + 4, ctx.y + 5.2);

  doc.setFont("helvetica", "normal");
  doc.setFontSize(7.8);
  doc.setTextColor(51, 65, 85);
  let textY = ctx.y + 9.8;
  for (const wLine of wrappedLines) {
    doc.text(wLine, PAGE_MARGIN_X + 4, textY);
    textY += 4.1;
  }

  ctx.y += boxHeight + 3.5;
}

export function drawTable(
  ctx: PdfReportContext,
  head: string[][] | undefined,
  body: (string | number)[][],
  extraOptions: Partial<UserOptions> = {}
): void {
  ensureSpace(ctx, 16);
  const sanitizedHead = head?.map((row) => row.map((cell) => pdfText(cell)));
  const sanitizedBody = body.map((row) => row.map((cell) => pdfText(cell)));

  const baseStyles: Partial<Styles> = {
    font: "helvetica",
    fontSize: 7.8,
    cellPadding: 2.3,
    textColor: [15, 23, 42],
    lineColor: [221, 230, 239],
    lineWidth: 0.2,
    overflow: "linebreak",
  };

  autoTable(ctx.doc, {
    startY: ctx.y,
    margin: { left: PAGE_MARGIN_X, right: PAGE_MARGIN_X, bottom: FOOTER_HEIGHT + 4 },
    head: sanitizedHead,
    body: sanitizedBody,
    theme: "striped",
    styles: baseStyles,
    headStyles: {
      fillColor: [11, 21, 38],
      textColor: [255, 255, 255],
      fontStyle: "bold",
      fontSize: 7.8,
    },
    alternateRowStyles: {
      fillColor: [246, 249, 252],
    },
    ...extraOptions,
  });

  const finalY = (ctx.doc as jsPDF & { lastAutoTable?: { finalY: number } }).lastAutoTable?.finalY;
  ctx.y = (finalY ?? ctx.y + 12) + 5;
}

export function drawImagePair(
  ctx: PdfReportContext,
  leftLabel: string,
  leftDataUrl: string | null,
  rightLabel?: string,
  rightDataUrl?: string | null
): void {
  if (!leftDataUrl && !rightDataUrl) return;
  const imgHeight = 52;
  const totalHeight = imgHeight + 12;
  ensureSpace(ctx, totalHeight);

  const { doc, contentWidth } = ctx;
  const hasTwo = Boolean(leftDataUrl && rightDataUrl);
  const boxW = hasTwo ? (contentWidth - 6) / 2 : Math.min(82, contentWidth);

  const drawPanel = (x: number, label: string, dataUrl: string) => {
    doc.setFillColor(11, 19, 32);
    doc.setDrawColor(51, 65, 85);
    doc.roundedRect(x, ctx.y, boxW, imgHeight + 8, 1.5, 1.5, "FD");
    doc.setFont("helvetica", "bold");
    doc.setFontSize(7.5);
    doc.setTextColor(186, 230, 224);
    doc.text(pdfText(label), x + 3, ctx.y + 5);
    try {
      const format = dataUrl.startsWith("data:image/png") ? "PNG" : "JPEG";
      doc.addImage(dataUrl, format, x + 3, ctx.y + 7, boxW - 6, imgHeight - 1, undefined, "FAST");
    } catch {
      doc.setTextColor(226, 232, 240);
      doc.text("Image preview unavailable in PDF", x + 6, ctx.y + 28);
    }
  };

  if (leftDataUrl) {
    drawPanel(PAGE_MARGIN_X, leftLabel, leftDataUrl);
  }
  if (rightDataUrl && rightLabel) {
    const rightX = hasTwo ? PAGE_MARGIN_X + boxW + 6 : PAGE_MARGIN_X;
    drawPanel(rightX, rightLabel, rightDataUrl);
  }

  ctx.y += totalHeight + 2;
}

export function finalizeAndSavePdf(
  ctx: PdfReportContext,
  filenameSlug: string
): { regNo: string; filename: string } {
  drawCalloutBox(ctx, "Clinical Governance & Platform Notice", [PLATFORM_BRAND.disclaimer], "warning");

  const { doc, pageWidth, pageHeight, regNo } = ctx;
  const totalPages = doc.getNumberOfPages();

  for (let i = 1; i <= totalPages; i += 1) {
    doc.setPage(i);

    // Compact continuation header on pages 2+
    if (i > 1) {
      doc.setDrawColor(221, 230, 239);
      doc.setLineWidth(0.25);
      doc.line(PAGE_MARGIN_X, 10, pageWidth - PAGE_MARGIN_X, 10);
      doc.setFont("helvetica", "bold");
      doc.setFontSize(7);
      doc.setTextColor(15, 118, 110);
      doc.text(`${PLATFORM_BRAND.name} · ${ctx.title}`, PAGE_MARGIN_X, 8);
      doc.setFont("courier", "bold");
      doc.setTextColor(71, 85, 105);
      doc.text(`Reg. No: ${regNo}`, pageWidth - PAGE_MARGIN_X, 8, { align: "right" });
    }

    // Footer bar on all pages
    const footerLineY = pageHeight - FOOTER_HEIGHT + 3;
    doc.setDrawColor(203, 213, 225);
    doc.setLineWidth(0.25);
    doc.line(PAGE_MARGIN_X, footerLineY, pageWidth - PAGE_MARGIN_X, footerLineY);

    doc.setFont("helvetica", "bold");
    doc.setFontSize(7);
    doc.setTextColor(11, 21, 38);
    doc.text(`${PLATFORM_BRAND.name} · ${PLATFORM_BRAND.facilityCode}`, PAGE_MARGIN_X, footerLineY + 4.5);

    doc.setFont("courier", "normal");
    doc.setTextColor(15, 118, 110);
    doc.text(`Reg. No: ${regNo}`, pageWidth / 2, footerLineY + 4.5, { align: "center" });

    doc.setFont("helvetica", "normal");
    doc.setTextColor(71, 85, 105);
    doc.text(`Page ${i} of ${totalPages}`, pageWidth - PAGE_MARGIN_X, footerLineY + 4.5, {
      align: "right",
    });

    doc.setFontSize(6.2);
    doc.setTextColor(100, 116, 139);
    doc.text(
      `Generated ${ctx.generatedAt} · ${ctx.portalLabel} · Research & demonstration use only.`,
      PAGE_MARGIN_X,
      footerLineY + 8.5
    );
  }

  const safeSlug = filenameSlug
    .toLowerCase()
    .replace(/[^a-z0-9-_]+/g, "-")
    .replace(/-+/g, "-")
    .replace(/^-|-$/g, "");
  const filename = `${safeSlug || "caresense-report"}-${regNo}.pdf`;
  doc.save(filename);
  return { regNo, filename };
}
