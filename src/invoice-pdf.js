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
  y += 3;
  ensureSpace(15);
  text('Medios de pago', { size: 12, bold: true });
  text(business.payment || '—');

  const socials = business.socials ?? [];
  const leftWidth = (contentWidth - 12) / 2;
  const sloganSize = 12;
  pdf.setFont('helvetica', 'bold');
  pdf.setFontSize(sloganSize);
  const sloganHeight = pdf.splitTextToSize(business.slogan, leftWidth).length * sloganSize * 0.46;
  ensureSpace(7 + sloganHeight + (socials.length ? 13 : 0) + 41);
  rule();
  const footerTop = y;

  text(business.slogan, { size: sloganSize, bold: true, maxWidth: leftWidth });
  for (const [index, { label, url }] of socials.entries()) {
    const x = margin + index * 22;
    const logo = socialLogo(label);
    if (logo) {
      pdf.addImage(logo, 'PNG', x + 1, y + 4, 8, 8);
      pdf.link(x, y + 3, 10, 10, { url });
    } else {
      pdf.setFontSize(9);
      pdf.textWithLink(label, x, y + 8, { url });
    }
  }
  if (socials.length) y += 13;
  y += 3;
  pdf.addImage(invoice.qr, 'PNG', margin, y, 31, 31);
  pdf.link(margin, y, 31, 31, { url: business.survey });
  y += 32;
  text('Califica nuestro servicio', { bold: true, color: [54, 85, 37], url: business.survey, maxWidth: leftWidth });

  const right = width - margin;
  pdf.setTextColor(...dark);
  pdf.setFont('helvetica', 'bold');
  pdf.setFontSize(17);
  pdf.text('Cuenta Exprés', right, footerTop + 8, { align: 'right' });
  pdf.setTextColor(...muted);
  pdf.setFont('helvetica', 'normal');
  pdf.setFontSize(10);
  pdf.text('Cuenta Lista · Cobro fácil', right, footerTop + 14, { align: 'right' });

  return () => pdf.save(`factura-${invoice.number}-${companyFilePart(invoice.business.name)}-${fileDate}.pdf`);
}
