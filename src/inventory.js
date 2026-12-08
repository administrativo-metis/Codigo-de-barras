import { companyOptions, readCompanies } from './companies.js';
import { inventorySales, stockName } from './inventory-data.js';
import { addInventoryStock, loadRecords, recordsKey } from './records.js';
import { reportDate } from './reporting.js';
import { createCameraCapture } from './camera-capture.js';

const units = new Intl.NumberFormat('es-CO');

function tableRow(product, values) {
  const row = document.createElement('tr');
  const title = document.createElement('th');
  title.scope = 'row';
  title.textContent = product.name;
  if (product.code) {
    const code = document.createElement('small');
    code.textContent = product.code;
    title.append(code);
  }
  row.append(title);
  for (const value of values) {
    const cell = document.createElement('td');
    cell.textContent = units.format(value);
    if (value < 0) cell.className = 'inventory-deficit';
    row.append(cell);
  }
  return row;
}

export function setupInventory() {
  const get = (id) => document.getElementById(id);
  const dialog = get('inventory-dialog');
  const company = get('inventory-company');
  const entry = get('inventory-entry');
  const entryForm = get('inventory-entry-form');
  const entryFeedback = get('inventory-entry-feedback');
  const report = get('inventory-report');
  const search = get('inventory-search');
  const feedback = get('inventory-feedback');
  const closeButton = dialog.querySelector('[data-close]');
  let companies = [];
  let reportData;
  let saving = false;
  const scanDialog = get('inventory-scan-dialog');
  const scanner = createCameraCapture({
    preview: get('inventory-camera'),
    feedback: get('inventory-scan-feedback'),
    canStart: () => scanDialog.open,
    onCode(code) {
      if (!scanDialog.open || !dialog.open) return;
      entryForm.elements.code.value = code;
      entryFeedback.textContent = 'Código leído. Completa la entrada y guarda.';
      scanDialog.close();
    },
  });

  get('inventory-scan-button').addEventListener('click', () => {
    scanDialog.showModal();
    void scanner.start();
  });
  scanDialog.addEventListener('close', () => {
    if (!scanDialog.open) scanner.stop();
  });
  dialog.addEventListener('close', () => {
    if (scanDialog.open) scanDialog.close();
  });

  function setSaving(value) {
    saving = value;
    company.disabled = closeButton.disabled = value;
    for (const control of entryForm.elements) control.disabled = value;
  }

  function resetEntry() {
    entryForm.reset();
    entryFeedback.textContent = '';
    entry.open = false;
  }

  function renderTables() {
    if (!reportData) return;
    const query = stockName(search.value);
    const matches = ({ name, code }) => !query || stockName(name).includes(query) || stockName(code).includes(query);

    const stockRows = document.createDocumentFragment();
    for (const item of reportData.products.filter(matches)) {
      stockRows.append(tableRow(item, [item.stock, item.sold, item.stock - item.sold]));
    }
    if (!stockRows.childNodes.length) {
      const row = document.createElement('tr');
      const text = document.createElement('td');
      text.colSpan = 4;
      text.textContent = 'Ningún producto del inventario coincide con la búsqueda.';
      row.append(text);
      stockRows.append(row);
    }
    get('inventory-products').replaceChildren(stockRows);

    const outside = reportData.outside.filter(matches);
    const outsideRows = document.createDocumentFragment();
    for (const item of outside) outsideRows.append(tableRow(item, [item.sold, item.ordered]));
    get('inventory-outside').replaceChildren(outsideRows);
    get('inventory-outside-table').hidden = !outside.length;
    const total = outside.reduce((sum, item) => sum + item.sold, 0);
    get('inventory-outside-status').textContent = outside.length
      ? `${units.format(total)} ${total === 1 ? 'unidad vendida' : 'unidades vendidas'} fuera del inventario.`
      : query ? 'No hay ventas fuera del inventario que coincidan con la búsqueda.' : 'No hay ventas fuera del inventario en este periodo.';
  }

  function refresh() {
    report.hidden = true;
    reportData = null;
    entry.hidden = !company.value;
    feedback.textContent = '';
    if (!company.value) {
      feedback.textContent = companies.length ? 'Selecciona la empresa para consultar o agregar existencias.'
        : 'Crea una empresa desde el menú Empresas para registrar existencias.';
      return;
    }

    try {
      const records = loadRecords();
      const inventory = records.inventories?.[company.value];
      if (!inventory) {
        feedback.textContent = 'Esta empresa aún no tiene stock registrado.';
        return;
      }
      reportData = inventorySales(inventory, records.invoices, company.value);
      const loaded = reportData.products.reduce((sum, item) => sum + item.stock, 0);
      const sold = reportData.products.reduce((sum, item) => sum + item.sold, 0);
      get('inventory-date').textContent = `Movimientos desde el ${reportDate(inventory.uploadedAt)}.`;
      get('inventory-loaded').textContent = units.format(loaded);
      get('inventory-sold').textContent = units.format(sold);
      get('inventory-available').textContent = units.format(loaded - sold);
      renderTables();
      report.hidden = false;
    } catch {
      feedback.textContent = 'No se pudo leer el inventario guardado en este navegador.';
    }
  }

  get('open-inventory').addEventListener('click', () => {
    resetEntry();
    search.value = '';
    const previous = company.value;
    try {
      companies = readCompanies(loadRecords());
    } catch {
      companies = [];
    }
    companyOptions(company, companies);
    company.value = companies.some(({ id }) => id === previous) ? previous : companies.length === 1 ? companies[0].id : '';
    company.disabled = !companies.length;
    refresh();
    dialog.showModal();
  });

  company.addEventListener('change', () => {
    resetEntry();
    search.value = '';
    refresh();
  });
  search.addEventListener('input', renderTables);

  entryForm.addEventListener('submit', async (event) => {
    event.preventDefault();
    if (saving || !company.value) return;
    const data = new FormData(entryForm);
    setSaving(true);
    entryFeedback.textContent = 'Guardando la entrada…';
    try {
      await addInventoryStock(company.value, {
        name: data.get('name').trim(),
        code: data.get('code').trim(),
        quantity: Number(data.get('quantity')),
      });
      entryForm.reset();
      search.value = '';
      refresh();
      entryFeedback.textContent = 'Unidades agregadas al stock.';
    } catch (error) {
      entryFeedback.textContent = error.name === 'InvalidStockEntry' ? error.message : 'No se pudo guardar la entrada.';
    } finally {
      setSaving(false);
    }
  });

  dialog.addEventListener('cancel', (event) => {
    if (saving) event.preventDefault();
  });

  window.addEventListener('storage', (event) => {
    if (dialog.open && event.key === recordsKey) refresh();
  });
}
