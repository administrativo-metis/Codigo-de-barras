import { copAmount } from './reporting.js';

export function invoiceBalance(invoice) {
  const billed = copAmount(invoice.totalAmount, invoice.total);
  const paid = (invoice.payments ?? []).reduce((sum, payment) => sum + payment.amount, 0);
  const due = billed - paid;
  const status = due === 0 ? 'Pagada' : paid > 0 ? 'Pago parcial' : 'Pendiente';
  return { billed, paid, due, status };
}
