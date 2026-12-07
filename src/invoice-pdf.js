import { jsPDF } from 'jspdf';
import { autoTable } from 'jspdf-autotable';
import { companyFilePart } from './companies.js';
import { socialLogo } from './social-logos.js';

const margin = 17;
const dark = [34, 41, 29];
const muted = [86, 98, 77];
const accent = [229, 242, 201];

export function prepareInvoicePdf(invoice) {
  const pdf = new jsPDF({ format: 'a4', unit: 'mm' });
  const width = pdf.internal.pageSize.getWidth();
  const bottom = pdf.internal.pageSize.getHeight() - margin;
  const contentWidth = width - margin * 2;
  const date = new Date(invoice.issuedAt);
  const localDate = new Intl.DateTimeFormat('es-CO', { dateStyle: 'long', timeZone: 'America/Bogota' }).format(date);
  const fileDate = new Intl.DateTimeFormat('sv-SE', { timeZone: 'America/Bogota' }).format(date);
  let y = margin;

  pdf.setProperties({ title: `Factura ${invoice.number} – ${invoice.business.name}`, creationDate: date });

  function ensureSpace(height) {
    if (y + height > bottom) {
      pdf.addPage();
      y = margin;
    }
  }

  function text(value, options = {}) {
    const { size = 10, bold = false, x = margin, maxWidth = contentWidth, color = dark, url } = options;
    pdf.setFont('helvetica', bold ? 'bold' : 'normal');
    pdf.setFontSize(size);
    pdf.setTextColor(...color);
    const lineHeight = size * 0.46;
    for (const line of pdf.splitTextToSize(value, maxWidth)) {
      ensureSpace(lineHeight);
      y += lineHeight;
      if (url) pdf.textWithLink(line, x, y, { url });
      else pdf.text(line, x, y);
    }
  }

  function rule() {
    ensureSpace(10);
    y += 4;
    pdf.setDrawColor(219, 225, 211);
    pdf.line(margin, y, width - margin, y);
    y += 3;
  }

  const { business } = invoice;
  const hasLogo = Boolean(business.logo);
  const information = hasLogo ? { x: margin + 41, maxWidth: contentWidth - 41 } : {};
  if (hasLogo) {
    const { width: imageWidth, height: imageHeight } = pdf.getImageProperties(business.logo);
    const scale = Math.min(35 / imageWidth, 24 / imageHeight);
    pdf.addImage(business.logo, 'JPEG', margin, y, imageWidth * scale, imageHeight * scale);
  }
  text(business.name, { ...information, size: 17, bold: true });
  text(`Teléfono: ${business.phone}`, { ...information, color: muted });
  text(`Medio de pago: ${business.payment}`, { ...information, color: muted });
  if (hasLogo) y = Math.max(y, margin + 24);
  rule();
  text(`Factura ${invoice.number}`, { size: 23, bold: true });
  text(localDate, { color: muted });
  y += 4;
  text('Información del cliente', { size: 12, bold: true });
  text(`Nombre: ${invoice.customerName}`);
  text(`Teléfono: ${invoice.customerPhone || '—'}`);
  text(`Dirección: ${invoice.customerAddress || '—'}`);
  text(`Observaciones del cliente: ${invoice.customerNotes || '—'}`);
  y += 5;
  ensureSpace(21);
  text('Información del pedido', { size: 12, bold: true });

  autoTable(pdf, {
    startY: y + 3,
    margin: { top: margin, left: margin, right: margin, bottom: margin },
    head: [['Producto', 'Cantidad', 'Precio total (COP)']],
    body: invoice.lines.map(({ name, quantity, total }) => [name, String(quantity), total]),
    styles: { font: 'helvetica', fontSize: 10, textColor: dark, cellPadding: 3 },
    headStyles: { fillColor: accent, textColor: dark },
    columnStyles: {
      1: { cellWidth: 25, halign: 'right' },
      2: { cellWidth: 49, halign: 'right' },
    },
    rowPageBreak: 'avoid',
  });

  y = pdf.lastAutoTable.finalY + 4;
  ensureSpace(24);
  const totalsX = width - margin - 79;
  text(`Subtotal: ${invoice.subtotal}`, { x: totalsX, maxWidth: 79 });
  if (invoice.discount) {
    const label = invoice.discountPercent ? `Descuento (${invoice.discountPercent.toLocaleString('es-CO')} %)` : 'Descuento';
    text(`${label}: ${invoice.discount}`, { x: totalsX, maxWidth: 79 });
  }
  text(`Total final: ${invoice.total}`, { x: totalsX, maxWidth: 79, size: 13, bold: true });
  rule();
  text('Observaciones o recomendaciones', { size: 12, bold: true });
  text(invoice.notes || '—');
  ensureSpace(52);
  rule();

  text(business.slogan, { size: 12, bold: true });
  let socialX = margin;
  for (const { label, url } of business.socials ?? []) {
    const logo = socialLogo(label);
    if (!logo) {
      if (socialX !== margin) y += 12;
      text(label, { url, color: [54, 85, 37] });
      socialX = margin;
      continue;
    }
    ensureSpace(55);
    pdf.addImage(logo, 'PNG', socialX + 1, y + 4, 8, 8);
    pdf.link(socialX, y + 3, 10, 10, { url });
    socialX += 14;
  }
  if (socialX !== margin) y += 13;
  ensureSpace(41);
  y += 3;
  pdf.addImage(invoice.qr, 'PNG', margin, y, 31, 31);
  pdf.link(margin, y, 31, 31, { url: business.survey });
  y += 32;
  text('Califica nuestro servicio', { bold: true, color: [54, 85, 37], url: business.survey });

  return () => pdf.save(`factura-${invoice.number}-${companyFilePart(invoice.business.name)}-${fileDate}.pdf`);
}
