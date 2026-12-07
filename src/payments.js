import { copAmount } from './reporting.js';

export const paymentMethods = new Map([
  ['cash', 'Efectivo'],
  ['bank-transfer', 'Transferencia bancaria'],
  ['debit-card', 'Tarjeta débito'],
  ['credit-card', 'Tarjeta crédito'],
  ['nequi', 'Nequi'],
  ['daviplata', 'DaviPlata'],
  ['pse', 'PSE'],
  ['other', 'Otro'],
]);

export function paymentMethodLabel(method) {
  return paymentMethods.get(method) ?? 'Sin registrar';
}

export function invoiceBalance(invoice) {
  const billed = copAmount(invoice.totalAmount, invoice.total);
  const paid = (invoice.payments ?? []).reduce((sum, payment) => sum + payment.amount, 0);
  const due = billed - paid;
  const status = due === 0 ? 'Pagada' : paid > 0 ? 'Pago parcial' : 'Pendiente';
  return { billed, paid, due, status };
}
