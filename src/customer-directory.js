import { customerKey, readCustomers } from './customers.js';
import { invoiceBalance } from './payments.js';
import { loadRecords } from './records.js';
import { dateRange, exportReport, filterInvoices, formatMoney, reportDate, reportFile } from './reporting.js';

export function withPurchases(customers, invoices) {
  const groups = customers.map((customer) => ({ customer, invoices: [], total: 0, paid: 0 }));
  const byCustomer = new Map();
  for (const group of groups) {
    const key = customerKey(group.customer);
    if (!byCustomer.has(key)) byCustomer.set(key, group);
  }
  for (const invoice of invoices) {
    const group = byCustomer.get(customerKey(invoice));
    if (group) {
      const { billed, paid } = invoiceBalance(invoice);
      group.invoices.push(invoice);
      group.total += billed;
      group.paid += paid;
    }
  }
  return groups;
}

function element(tag, textValue, className) {
  const element = document.createElement(tag);
  if (textValue) element.textContent = textValue;
  if (className) element.className = className;
  return element;
}

function action(label, accessibleName, callback) {
  const button = element('button', label, 'button button-outline');
  button.type = 'button';
  button.setAttribute('aria-label', accessibleName);
  button.addEventListener('click', callback);
  return button;
}

function clientFilename(name) {
  const slug = name.normalize('NFD').replace(/\p{Diacritic}/gu, '').toLowerCase()
    .replace(/[^a-z0-9]+/g, '-').replace(/^-+|-+$/g, '').slice(0, 70);
  return slug ? `cliente-${slug}.xlsx` : 'cliente.xlsx';
}

export function setupCustomerDirectory() {
  const get = (id) => document.getElementById(id);
  const dialog = get('clients-dialog');
  const historyDialog = get('customer-history-dialog');
  const controls = get('customer-report');
  const list = get('client-list');
  const feedback = get('client-list-feedback');
  const historyFeedback = get('customer-history-feedback');
  const exportAll = get('export-customers');
  const exportHistory = get('export-customer-history');
  let visible = [];
  let current;
  let exporting = false;

  function exportGroups(button, output, groups, filename) {
    return exportReport(button, output, async () => {
      const { downloadCustomerReport } = await import('./reports-xlsx.js');
      await downloadCustomerReport(groups, filename);
    });
  }

  function openHistory(group) {
    current = group;
    const { customer, invoices, total, paid } = group;
    const { from, to } = dateRange(controls);
    const details = get('customer-history-details');
    details.replaceChildren(element('strong', customer.customerName));
    const contact = [customer.customerPhone, customer.customerAddress].filter(Boolean).join(' · ');
    if (contact) details.append(element('p', contact));
    if (customer.customerNotes) details.append(element('p', customer.customerNotes));
    if (from || to) details.append(element('p', `Periodo: ${from || 'inicio'} a ${to || 'hoy'}`));
    get('customer-history-billed').textContent = formatMoney(total);
    get('customer-history-paid').textContent = formatMoney(paid);
    get('customer-history-due').textContent = formatMoney(total - paid);

    get('customer-history-list').replaceChildren(...invoices.map((invoice) => {
      const row = element('li');
      const body = element('div');
      const transaction = element('details');
      const products = element('ul', '', 'history-products');
      for (const line of invoice.lines) {
        products.append(element('li', `${line.name} × ${line.quantity} · ${line.total || formatMoney(line.totalAmount)}`));
      }
      transaction.append(element('summary', 'Ver productos'), products);
      const meta = [invoice.business?.name, reportDate(invoice.issuedAt), invoice.total || formatMoney(invoice.totalAmount)];
      body.append(element('strong', invoice.number), element('span', meta.filter(Boolean).join(' · ')), transaction);
      row.append(body);
      return row;
    }));
    historyFeedback.textContent = invoices.length ? '' : 'Este cliente aún no tiene compras registradas.';
    historyDialog.showModal();
  }

  function render() {
    const { from, to, valid } = dateRange(controls);
    list.replaceChildren();
    visible = [];
    exportAll.disabled = true;
    if (!valid) {
      feedback.textContent = 'La fecha Desde debe ser anterior o igual a la fecha Hasta.';
      return;
    }
    try {
      const invoices = filterInvoices(loadRecords().invoices, from, to);
      visible = withPurchases(readCustomers(), invoices);
    } catch {
      feedback.textContent = 'No se pudo leer el historial de compras.';
      return;
    }
    if (from || to) visible = visible.filter((group) => group.invoices.length);
    exportAll.disabled = exporting || !visible.length;
    feedback.textContent = visible.length ? '' : from || to
      ? 'No hay clientes con compras en este rango.' : 'Aún no hay clientes guardados.';

    for (const group of visible) {
      const { customer, invoices, total } = group;
      const name = customer.customerName;
      const contact = [customer.customerPhone, customer.customerAddress].filter(Boolean).join(' · ');
      const row = element('li');
      const details = element('div');
      details.append(element('strong', name));
      if (contact) details.append(element('span', contact));
      details.append(element('span', `${invoices.length} ${invoices.length === 1 ? 'compra' : 'compras'} · ${formatMoney(total)}`));
      const actions = element('div', '', 'report-row-actions');
      actions.append(
        action('Ver historial', `Ver historial de ${name}`, () => openHistory(group)),
        action('Excel', `Descargar Excel de ${name}`, (event) => {
          void exportGroups(event.currentTarget, feedback, [group], clientFilename(name));
        }),
      );
      row.append(details, actions);
      list.append(row);
    }
  }

  get('open-customers').addEventListener('click', () => {
    render();
    dialog.showModal();
  });
  controls.addEventListener('input', render);
  exportAll.addEventListener('click', async () => {
    if (exporting || !visible.length) return;
    const { from, to } = dateRange(controls);
    exporting = true;
    await exportGroups(exportAll, feedback, visible, reportFile('clientes', from, to));
    exporting = false;
    exportAll.disabled = !visible.length;
  });
  exportHistory.addEventListener('click', () => {
    void exportGroups(exportHistory, historyFeedback, [current], clientFilename(current.customer.customerName));
  });
}
