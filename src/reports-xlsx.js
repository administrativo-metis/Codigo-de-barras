import writeXlsxFile from 'write-excel-file/browser';
import { copAmount, invoiceDay } from './reporting.js';
import { companyIdFor } from './companies.js';
import { customerKey } from './customers.js';
import { invoiceBalance, paymentMethodLabel } from './payments.js';

function sheet(name, headers, rows) {
  return {
    sheet: name,
    data: [
      headers.map((value) => ({ value, fontWeight: 'bold', backgroundColor: '#e8f2cf', color: '#22291d' })),
      ...rows,
    ],
    columns: headers.map((header) => ({ width: Math.max(17, header.length + 5) })),
    stickyRowsCount: 1,
  };
}

function invoiceSheets(invoices) {
  return [
    sheet('Facturas', [
      'Consecutivo', 'Fecha (Colombia)', 'Empresa', 'Medio de pago', 'Cliente', 'Teléfono', 'Dirección',
      'Observaciones del cliente', 'Subtotal (COP)', 'Descuento (%)', 'Descuento (COP)', 'Total (COP)', 'Observaciones del pedido',
    ], invoices.map((invoice) => [
      invoice.number, invoiceDay(invoice.issuedAt), invoice.business?.name ?? '', invoice.business?.payment ?? '',
      invoice.customerName, invoice.customerPhone ?? '', invoice.customerAddress ?? '', invoice.customerNotes ?? '',
      copAmount(invoice.subtotalAmount, invoice.subtotal), invoice.discountPercent ?? '',
      copAmount(invoice.discountAmount, invoice.discount), copAmount(invoice.totalAmount, invoice.total), invoice.notes ?? '',
    ])),
    sheet('Productos', [
      'Consecutivo', 'Fecha (Colombia)', 'Empresa', 'Cliente', 'Producto', 'Cantidad', 'Precio unitario (COP)', 'Precio total (COP)',
    ], invoices.flatMap((invoice) => invoice.lines.map((line) => {
      const total = copAmount(line.totalAmount, line.total);
      return [
        invoice.number, invoiceDay(invoice.issuedAt), invoice.business?.name ?? '', invoice.customerName, line.name, line.quantity,
        line.unitPrice ?? (line.quantity ? total / line.quantity : 0), total,
      ];
    }))),
  ];
}

export function downloadInvoiceReport(invoices, filename) {
  return writeXlsxFile(invoiceSheets(invoices)).toFile(filename);
}

export function downloadCustomerReport(groups, filename) {
  const directory = sheet('Clientes', [
    'Cliente', 'Teléfono', 'Dirección', 'Observaciones', 'Facturas', 'Total de compras (COP)',
  ], groups.map(({ customer, invoices, total }) => [
    customer.customerName, customer.customerPhone ?? '', customer.customerAddress ?? '', customer.customerNotes ?? '',
    invoices.length, total,
  ]));
  return writeXlsxFile([directory, ...invoiceSheets(groups.flatMap(({ invoices }) => invoices))]).toFile(filename);
}

export function downloadAccountReport(invoices, filename) {
  const groups = new Map();
  const balances = invoices.map((invoice) => {
    const { billed, paid, due, status } = invoiceBalance(invoice);
    const company = invoice.business?.name ?? '';
    const key = JSON.stringify([companyIdFor(invoice), customerKey(invoice)]);
    if (!groups.has(key)) groups.set(key, { company, customer: invoice.customerName, count: 0, billed: 0, paid: 0, due: 0 });
    const group = groups.get(key);
    group.count += 1;
    group.billed += billed;
    group.paid += paid;
    group.due += due;
    return [invoice.number, invoiceDay(invoice.issuedAt), company, invoice.customerName, billed, paid, due, status];
  });
  const summary = sheet('Resumen', ['Empresa', 'Cliente', 'Facturas', 'Facturado (COP)', 'Cobrado (COP)', 'Pendiente (COP)'],
    Array.from(groups.values(), ({ company, customer, count, billed, paid, due }) => [company, customer, count, billed, paid, due]));
  const accounts = sheet('Facturas', [
    'Consecutivo', 'Fecha de emisión', 'Empresa', 'Cliente', 'Facturado (COP)', 'Cobrado (COP)', 'Pendiente (COP)', 'Estado',
  ], balances);
  const payments = sheet('Pagos', ['Consecutivo', 'Empresa', 'Cliente', 'Fecha de pago', 'Pago (COP)', 'Medio de pago', 'Referencia u observación'],
    invoices.flatMap((invoice) => (invoice.payments ?? []).map(({ amount, paidOn, method, note }) => [
      invoice.number, invoice.business?.name ?? '', invoice.customerName, paidOn, amount, paymentMethodLabel(method), note,
    ])));
  return writeXlsxFile([summary, accounts, payments]).toFile(filename);
}

export function downloadInventoryReport(products, filename, period) {
  const stock = sheet('Stock actual', [
    'Empresa', 'Grupo', 'Código de barras', 'Producto', 'Descripción', 'Fecha de vencimiento',
    'Unidades ingresadas', 'Vendidas de stock', 'Stock disponible',
  ], products.map(({ company, group, code, name, description, expiration, stock, sold }) => [
    company, group || 'Sin grupo', code || '', name, description || '', expiration || '', stock, sold, stock - sold,
  ]));
  const sheets = [stock];
  if (period) {
    sheets.push(sheet('Ventas de stock del periodo', [
      'Empresa', 'Grupo', 'Código de barras', 'Producto', 'Unidades vendidas de stock', 'Desde', 'Hasta',
    ], products.filter(({ periodSold }) => periodSold > 0).map(({ company, group, code, name, periodSold }) => [
      company, group || 'Sin grupo', code || '', name, periodSold, period.from, period.to,
    ])));
  }
  return writeXlsxFile(sheets).toFile(filename);
}
