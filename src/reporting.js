const bogota = 'America/Bogota';
const dayFormat = new Intl.DateTimeFormat('sv-SE', { timeZone: bogota });
const dateFormat = new Intl.DateTimeFormat('es-CO', { dateStyle: 'medium', timeStyle: 'short', timeZone: bogota });
const money = new Intl.NumberFormat('es-CO', { style: 'currency', currency: 'COP', maximumFractionDigits: 0 });

export function invoiceDay(date) {
  return dayFormat.format(new Date(date));
}

export function reportDate(date) {
  return dateFormat.format(new Date(date));
}

export function formatMoney(amount) {
  return money.format(amount);
}

export function copAmount(amount, formatted) {
  return amount ?? Number(String(formatted ?? '').replace(/[^\d-]/g, ''));
}

export function filterInvoices(invoices, from, to) {
  if (!from && !to) return invoices;
  return invoices.filter(({ issuedAt }) => {
    const day = invoiceDay(issuedAt);
    return (!from || day >= from) && (!to || day <= to);
  });
}

export function dateRange(controls) {
  const from = controls.querySelector('[name=from]').value;
  const to = controls.querySelector('[name=to]').value;
  return { from, to, valid: !from || !to || from <= to };
}

export function reportFile(prefix, from, to) {
  if (!from && !to) return `${prefix}-todo.xlsx`;
  return `${prefix}-${from || 'inicio'}-a-${to || 'hoy'}.xlsx`;
}

export async function exportReport(button, feedback, download) {
  button.disabled = true;
  feedback.textContent = 'Preparando el archivo Excel…';
  try {
    await download();
    feedback.textContent = 'Archivo Excel generado.';
  } catch {
    feedback.textContent = 'No se pudo descargar el Excel. Inténtalo de nuevo.';
  } finally {
    button.disabled = false;
  }
}
