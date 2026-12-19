import PDFDocument from 'pdfkit';
import type { CertificateSnapshot } from './types.ts';
import { formatDonationCategory } from './types.ts';

// A4 Landscape in PDF points (297mm × 210mm)
const PAGE_WIDTH = 841.89;
const PAGE_HEIGHT = 595.28;

// Navy blue, crisp ivory-white, and subtle antique gold palette
const COLORS = {
  navyDeep: '#0F1D3A',
  navyMid: '#1C315E',
  ivory: '#FCFBF8',
  gold: '#B8923E',
  goldSoft: '#D4B76A',
  goldPale: '#EFE6CE',
  textDark: '#0F172A',
  textBody: '#334155',
  textMuted: '#64748B',
};

function sanitizePdfText(value: string, fallback = ''): string {
  const cleaned = String(value || '')
    .replace(/[\r\n\t]+/g, ' ')
    .replace(/\s{2,}/g, ' ')
    .trim();
  return cleaned || fallback;
}

/**
 * Draw a clean vector appreciation ribbon emblem using PDFKit paths.
 * Avoids any external image dependency or AI-generated artwork.
 */
function drawRibbonEmblem(
  doc: PDFKit.PDFDocument,
  cx: number,
  cy: number,
  scale = 1,
  color = COLORS.gold
): void {
  doc.save();
  doc.lineWidth(1.8 * scale).strokeColor(color).lineCap('round').lineJoin('round');

  // Outer medallion circle
  doc.circle(cx, cy - 3 * scale, 10.5 * scale).stroke();
  // Inner subtle ring
  doc.lineWidth(0.9 * scale).circle(cx, cy - 3 * scale, 6.8 * scale).stroke();

  // Left & right ribbon tails
  doc.lineWidth(1.7 * scale);
  doc
    .moveTo(cx - 5.2 * scale, cy + 5.8 * scale)
    .lineTo(cx - 8.5 * scale, cy + 18.5 * scale)
    .lineTo(cx - 2.2 * scale, cy + 14.8 * scale)
    .lineTo(cx, cy + 10 * scale)
    .stroke();
  doc
    .moveTo(cx + 5.2 * scale, cy + 5.8 * scale)
    .lineTo(cx + 8.5 * scale, cy + 18.5 * scale)
    .lineTo(cx + 2.2 * scale, cy + 14.8 * scale)
    .lineTo(cx, cy + 10 * scale)
    .stroke();

  doc.restore();
}

/**
 * Draw subtle ornamental gold corner brackets.
 */
function drawCornerOrnament(
  doc: PDFKit.PDFDocument,
  x: number,
  y: number,
  dx: number,
  dy: number
): void {
  const len = 22;
  doc.save();
  doc.strokeColor(COLORS.gold).lineWidth(1.8);
  doc
    .moveTo(x, y + dy * len)
    .lineTo(x, y)
    .lineTo(x + dx * len, y)
    .stroke();
  doc.restore();
}

/**
 * Pure programmatic PDF renderer.
 * Produces an A4 Landscape PDF with selectable text and zero DB/storage coupling.
 */
export function renderCertificatePdf(cert: CertificateSnapshot): Promise<Buffer> {
  return new Promise((resolve, reject) => {
    const doc = new PDFDocument({
      size: [PAGE_WIDTH, PAGE_HEIGHT],
      margin: 0,
      info: {
        Title: `Blanket Run Certificate of Appreciation - ${sanitizePdfText(cert.donorName)}`,
        Author: sanitizePdfText(cert.organizationName, 'Blanket Run Foundation'),
        Subject: 'Certificate of Appreciation',
        Keywords: `Blanket Run, Certificate, ${cert.certificateId}`,
        Creator: 'Blanket Run Platform',
      },
    });

    const chunks: Buffer[] = [];
    doc.on('data', (chunk: Buffer) => chunks.push(chunk));
    doc.on('end', () => resolve(Buffer.concat(chunks)));
    doc.on('error', reject);

    // 1. Deep navy outer backdrop framing an ivory-white printable certificate sheet
    doc.rect(0, 0, PAGE_WIDTH, PAGE_HEIGHT).fill(COLORS.navyDeep);

    // Inner ivory printable card
    const pad = 22;
    doc.rect(pad, pad, PAGE_WIDTH - pad * 2, PAGE_HEIGHT - pad * 2).fill(COLORS.ivory);

    // Subtle navy top & bottom accent bands inside the ivory border
    doc.rect(pad, pad, PAGE_WIDTH - pad * 2, 6).fill(COLORS.navyMid);
    doc.rect(pad, PAGE_HEIGHT - pad - 6, PAGE_WIDTH - pad * 2, 6).fill(COLORS.navyMid);

    // Double subtle gold decorative borders
    doc
      .save()
      .strokeColor(COLORS.gold)
      .lineWidth(1.6)
      .rect(36, 36, PAGE_WIDTH - 72, PAGE_HEIGHT - 72)
      .stroke()
      .restore();

    doc
      .save()
      .strokeColor(COLORS.goldSoft)
      .lineWidth(0.75)
      .rect(44, 44, PAGE_WIDTH - 88, PAGE_HEIGHT - 88)
      .stroke()
      .restore();

    // Subtle corner brackets
    drawCornerOrnament(doc, 52, 52, 1, 1);
    drawCornerOrnament(doc, PAGE_WIDTH - 52, 52, -1, 1);
    drawCornerOrnament(doc, 52, PAGE_HEIGHT - 52, 1, -1);
    drawCornerOrnament(doc, PAGE_WIDTH - 52, PAGE_HEIGHT - 52, -1, -1);

    const centerWidth = PAGE_WIDTH - 160;
    const centerX = 80;

    // 2. Top Ribbon Emblem + Brand Identity
    drawRibbonEmblem(doc, PAGE_WIDTH / 2, 86, 1.1, COLORS.gold);

    doc
      .fillColor(COLORS.navyDeep)
      .font('Helvetica-Bold')
      .fontSize(20)
      .text('BLANKET RUN', centerX, 118, {
        width: centerWidth,
        align: 'center',
        characterSpacing: 2.8,
      });

    doc
      .fillColor(COLORS.gold)
      .font('Helvetica-Oblique')
      .fontSize(11)
      .text('Share Warmth. Deliver Hope.', centerX, 144, {
        width: centerWidth,
        align: 'center',
      });

    // 3. Heading
    doc
      .fillColor(COLORS.navyDeep)
      .font('Helvetica-Bold')
      .fontSize(29)
      .text('CERTIFICATE OF APPRECIATION', centerX, 184, {
        width: centerWidth,
        align: 'center',
        characterSpacing: 1.6,
      });

    // Subtle thin accent line under heading
    doc
      .save()
      .strokeColor(COLORS.goldPale)
      .lineWidth(1.5)
      .moveTo(PAGE_WIDTH / 2 - 120, 224)
      .lineTo(PAGE_WIDTH / 2 + 120, 224)
      .stroke()
      .restore();

    // 4. Presented To + Donor Full Name (dynamic font sizing for long names)
    doc
      .fillColor(COLORS.textMuted)
      .font('Helvetica')
      .fontSize(12.5)
      .text('Proudly presented to', centerX, 240, {
        width: centerWidth,
        align: 'center',
      });

    const donorName = sanitizePdfText(cert.donorName, 'Valued Donor');
    let nameFontSize = 32;
    if (donorName.length > 42) nameFontSize = 20;
    else if (donorName.length > 30) nameFontSize = 24;
    else if (donorName.length > 22) nameFontSize = 28;

    doc
      .fillColor(COLORS.navyDeep)
      .font('Times-BoldItalic')
      .fontSize(nameFontSize)
      .text(donorName, centerX, 266 + (32 - nameFontSize) * 0.25, {
        width: centerWidth,
        align: 'center',
        ellipsis: true,
        height: 46,
      });

    // Gold underline beneath donor name
    doc
      .save()
      .strokeColor(COLORS.gold)
      .lineWidth(1.1)
      .moveTo(150, 316)
      .lineTo(PAGE_WIDTH - 150, 316)
      .stroke()
      .restore();

    // 5. Exact 2 clean appreciation lines (no donation ID on the face, proper singular/plural)
    const categoryWord =
      cert.donationCategory || formatDonationCategory(cert.itemType, cert.actualQuantity);
    const orgName = sanitizePdfText(cert.organizationName, 'Blanket Run Foundation');
    const line1 = `In recognition of your generous contribution of ${cert.actualQuantity} ${categoryWord} to ${orgName} through the Blanket Run initiative.`;
    const line2 = 'Your kindness brings warmth, comfort and hope to those in need.';

    doc
      .fillColor(COLORS.textBody)
      .font('Helvetica')
      .fontSize(13)
      .text(line1, 118, 338, {
        width: PAGE_WIDTH - 236,
        align: 'center',
        lineGap: 4,
      });

    doc
      .fillColor(COLORS.textBody)
      .font('Helvetica')
      .fontSize(12.5)
      .text(line2, 118, 382, {
        width: PAGE_WIDTH - 236,
        align: 'center',
      });

    // 6. Bottom 3-Column Footer: Issued On | Center Emblem & Signatory Label | Issued By
    const footerY = 434;

    // Left: Issued on
    doc
      .fillColor(COLORS.textMuted)
      .font('Helvetica')
      .fontSize(9.5)
      .text('Issued on', 92, footerY, { width: 200, align: 'left' });
    doc
      .fillColor(COLORS.navyDeep)
      .font('Helvetica-Bold')
      .fontSize(12.5)
      .text(sanitizePdfText(cert.issuedDate), 92, footerY + 17, {
        width: 210,
        align: 'left',
      });

    // Center: Ribbon emblem + clean authorized representative line (no forged signature or seal)
    drawRibbonEmblem(doc, PAGE_WIDTH / 2, footerY + 8, 0.85, COLORS.gold);
    doc
      .save()
      .strokeColor(COLORS.goldSoft)
      .lineWidth(0.8)
      .moveTo(PAGE_WIDTH / 2 - 80, footerY + 36)
      .lineTo(PAGE_WIDTH / 2 + 80, footerY + 36)
      .stroke()
      .restore();
    doc
      .fillColor(COLORS.textMuted)
      .font('Helvetica')
      .fontSize(8.5)
      .text('Authorized Issuer', PAGE_WIDTH / 2 - 90, footerY + 41, {
        width: 180,
        align: 'center',
      });

    // Right: Issued by
    doc
      .fillColor(COLORS.textMuted)
      .font('Helvetica')
      .fontSize(9.5)
      .text('Issued by', PAGE_WIDTH - 292, footerY, { width: 200, align: 'right' });
    doc
      .fillColor(COLORS.navyDeep)
      .font('Helvetica-Bold')
      .fontSize(12.5)
      .text(orgName, PAGE_WIDTH - 312, footerY + 17, {
        width: 220,
        align: 'right',
        ellipsis: true,
        height: 20,
      });

    // 7. Divider + Unique Certificate UUID footer
    doc
      .save()
      .strokeColor(COLORS.goldSoft)
      .lineWidth(0.8)
      .moveTo(92, 498)
      .lineTo(PAGE_WIDTH - 92, 498)
      .stroke()
      .restore();

    doc
      .fillColor(COLORS.textMuted)
      .font('Helvetica')
      .fontSize(9.5)
      .text(`Certificate ID: ${cert.certificateId}`, centerX, 512, {
        width: centerWidth,
        align: 'center',
        characterSpacing: 0.4,
      });

    doc.end();
  });
}
