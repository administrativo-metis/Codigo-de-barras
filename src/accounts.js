import { companyIdFor, companyOptions, readCompanies } from './companies.js';
import { customerKey, readCustomers } from './customers.js';
import { invoiceBalance, paymentMethodLabel, paymentMethods } from './payments.js';
import { loadRecords, recordPayment, recordsKey } from './records.js';
import { exportReport, formatMoney, invoiceDay, reportDate } from './reporting.js';

function element(tag, value, className) {
  const item = document.createElement(tag);
  if (value !== undefined) item.textContent = value;
  if (className) item.className = className;
  return item;
}

function paymentDate(date) {
  return date.split('-').reverse().join('/');
}

export function setupAccounts() {
  const get = (id) => document.getElementById(id);
  const dialog = get('accounts-dialog');
  const paymentDialog = get('invoice-payments-dialog');
  const customerSelect = get('account-customer');
  const companySelect = get('account-company');
  const list = get('account-invoice-list');
  const feedback = get('account-feedback');
  const exportButton = get('export-accounts');
  const paymentForm = get('record-payment-form');
  const amount = paymentForm.elements.amount;
  const method = paymentForm.elements.method;
  method.replaceChildren(new Option('Selecciona un medio de pago', '', true),
    ...Array.from(paymentMethods, ([value, label]) => new Option(label, value)));
  const paymentFeedback = get('payment-feedback');
  const savePayment = get('save-payment');
  const fillBalance = get('fill-payment-balance');
  const closePayment = paymentDialog.querySelector('[data-close]');
  let visible = [];
  let reference;
  let exporting = false;
  let saving = false;

  function populateFilters(records) {
    let companies = [];
    try {
      companies = readCompanies(records);
    } catch {
      // Las facturas emitidas conservan el nombre y el identificador de su empresa.
    }
    const businessNames = new Map(companies.map(({ id, name }) => [id, name]));
    const customers = new Map(readCustomers().map((customer) => [customerKey(customer), customer.customerName]));
    for (const invoice of records.invoices) {
      const id = companyIdFor(invoice);
      const key = customerKey(invoice);
      if (!businessNames.has(id)) businessNames.set(id, invoice.business?.name ?? 'Empresa');
      if (!customers.has(key)) customers.set(key, invoice.customerName);
    }
    const formerCompany = companySelect.value;
    const formerCustomer = customerSelect.value;
    companyOptions(companySelect, Array.from(businessNames, ([id, name]) => ({ id, name })), 'Todas las empresas');
    customerSelect.replaceChildren(new Option('Todos los clientes', ''), ...Array.from(customers, ([key, name]) => new Option(name, key)));
    companySelect.value = businessNames.has(formerCompany) ? formerCompany : '';
    customerSelect.value = customers.has(formerCustomer) ? formerCustomer : '';
  }

  function renderAccounts(records) {
    feedback.textContent = '';
    const company = companySelect.value;
    const customer = customerSelect.value;
    visible = records.invoices.filter((invoice) =>
      (!company || companyIdFor(invoice) === company) && (!customer || customerKey(invoice) === customer));

    const totals = { billed: 0, paid: 0, due: 0 };
    let profit = 0n;
    let withoutCost = 0;
    const rows = visible.map((invoice) => {
      const { billed, paid, due, status } = invoiceBalance(invoice);
      totals.billed += billed;
      totals.paid += paid;
      totals.due += due;
      const row = element('li');
      const details = element('div');
      const badge = element('span', status, 'payment-status');
      badge.dataset.status = status;
      details.append(
        element('strong', invoice.number),
        element('span', [invoice.business?.name, invoice.customerName, reportDate(invoice.issuedAt)].filter(Boolean).join(' · ')),
        element('span', `Factura: ${formatMoney(billed)} · Pagado: ${formatMoney(paid)} · Pendiente: ${formatMoney(due)}`),
        badge,
      );
      if (typeof invoice.purchaseCost === 'string' && /^\d+$/.test(invoice.purchaseCost) && Number.isSafeInteger(billed)) {
        const cost = BigInt(invoice.purchaseCost);
        const gain = BigInt(billed) - cost;
        profit += gain;
        details.append(element('span', `Costo de compra: ${formatMoney(cost)} · Ganancia: ${formatMoney(gain)}`));
      } else {
        withoutCost++;
        details.append(element('span', 'Ganancia sin calcular por falta de precio de compra.'));
      }
      const open = element('button', due > 0 ? 'Registrar pago' : 'Ver pagos', 'button button-outline');
      open.type = 'button';
      open.setAttribute('aria-label', `${open.textContent} de ${invoice.number}, ${invoice.business?.name ?? 'empresa'}`);
      open.addEventListener('click', () => openPayments(invoice));
      row.append(details, open);
      return row;
    });
    list.replaceChildren(...rows);
    for (const [name, value] of Object.entries(totals)) get(`account-${name}`).textContent = formatMoney(value);
    get('account-profit').textContent = withoutCost && withoutCost === visible.length ? '—' : formatMoney(profit);
    get('account-profit-note').textContent = withoutCost
      ? withoutCost === 1 ? 'Una factura de esta selección tiene costos sin registrar.'
        : `${withoutCost} facturas de esta selección tienen costos sin registrar.`
      : '';
    exportButton.disabled = exporting || !visible.length;
    if (!visible.length) feedback.textContent = 'No hay facturas para la selección actual.';
  }

  function renderPayments(records) {
    const invoice = records.invoices.find((entry) => entry.number === reference.number && companyIdFor(entry) === reference.companyId);
    if (!invoice) {
      paymentForm.hidden = true;
      paymentFeedback.textContent = 'La factura ya no está disponible.';
      return;
    }
    const { billed, paid, due } = invoiceBalance(invoice);
    get('payment-invoice-summary').replaceChildren(
      element('strong', `${invoice.number} · ${invoice.customerName}`),
      element('p', invoice.business?.name),
      element('p', `Factura: ${formatMoney(billed)} · Pagado: ${formatMoney(paid)} · Pendiente: ${formatMoney(due)}`),
    );
    const payments = invoice.payments ?? [];
    get('invoice-payment-list').replaceChildren(...payments.slice().reverse().map((payment) => {
      const row = element('li');
      const detail = element('div');
      detail.append(
        element('strong', formatMoney(payment.amount)),
        element('span', `${paymentDate(payment.paidOn)} · ${paymentMethodLabel(payment.method)}`),
      );
      if (payment.note) detail.append(element('span', payment.note));
      row.append(detail);
      return row;
    }));
    get('payment-empty').hidden = Boolean(payments.length);
    paymentForm.hidden = due <= 0;
    amount.max = String(due);
  }

  function openPayments(invoice) {
    reference = { companyId: companyIdFor(invoice), number: invoice.number };
    paymentForm.reset();
    paymentForm.elements.paidOn.value = invoiceDay(new Date());
    paymentFeedback.textContent = '';
    renderPayments(loadRecords());
    paymentDialog.showModal();
  }

  function refreshAccounts() {
    try {
      const records = loadRecords();
      populateFilters(records);
      renderAccounts(records);
      if (paymentDialog.open) renderPayments(records);
    } catch {
      list.replaceChildren();
      visible = [];
      get('account-profit').textContent = '—';
      get('account-profit-note').textContent = '';
      exportButton.disabled = true;
      feedback.textContent = 'No se pudieron leer las cuentas guardadas en este navegador.';
    }
  }

  get('open-accounts').addEventListener('click', () => {
    refreshAccounts();
    dialog.showModal();
  });
  customerSelect.addEventListener('change', refreshAccounts);
  companySelect.addEventListener('change', refreshAccounts);
  window.addEventListener('storage', (event) => {
    if (dialog.open && event.key === recordsKey) refreshAccounts();
  });
  fillBalance.addEventListener('click', () => {
    amount.value = amount.max;
    amount.focus();
  });
  paymentDialog.addEventListener('cancel', (event) => {
    if (saving) event.preventDefault();
  });

  paymentForm.addEventListener('submit', async (event) => {
    event.preventDefault();
    if (saving) return;
    const payment = {
      amount: amount.valueAsNumber,
      paidOn: paymentForm.elements.paidOn.value,
      method: method.value,
      note: paymentForm.elements.note.value.trim(),
    };
    saving = true;
    savePayment.disabled = closePayment.disabled = true;
    paymentFeedback.textContent = '';
    try {
      await recordPayment(reference, payment);
      paymentForm.reset();
      paymentForm.elements.paidOn.value = invoiceDay(new Date());
      refreshAccounts();
      paymentFeedback.textContent = 'Pago registrado.';
    } catch (error) {
      refreshAccounts();
      paymentFeedback.textContent = error.name === 'QuotaExceededError' ? 'No hay espacio para guardar el pago en este navegador.'
        : error.message;
    } finally {
      saving = false;
      savePayment.disabled = closePayment.disabled = false;
    }
  });

  exportButton.addEventListener('click', async () => {
    if (exporting || !visible.length) return;
    exporting = true;
    const invoices = visible;
    await exportReport(exportButton, feedback, async () => {
      const { downloadAccountReport } = await import('./reports-xlsx.js');
      await downloadAccountReport(invoices, `estado-de-cuenta-${invoiceDay(new Date())}.xlsx`);
    });
    exporting = false;
    exportButton.disabled = !visible.length;
  });
}
