import { companyOptions, readCompanies } from './companies.js';
import { groupInventoryProducts, inventoryKey, inventorySales, readStockEntry, stockName } from './inventory-data.js';
import { addInventoryStock, loadRecords, recordsKey, updateInventoryDetails } from './records.js';
import { exportReport, formatMoney, invoiceDay, reportDate } from './reporting.js';
import { createCameraCapture } from './camera-capture.js';

const units = new Intl.NumberFormat('es-CO');
const expiryDate = new Intl.DateTimeFormat('es-CO', { dateStyle: 'medium', timeZone: 'UTC' });
const alphabetical = new Intl.Collator('es-CO', { sensitivity: 'base', numeric: true });

function inventoryCard(item, companyName, editDetails) {
  const card = document.createElement('li');
  card.className = 'stock-card';
  const name = document.createElement('strong');
  name.textContent = item.name;
  const company = document.createElement('p');
  company.className = 'stock-card-meta';
  company.textContent = [companyName, item.code].filter(Boolean).join(' · ');
  card.append(name, company);
  if (item.description) {
    const description = document.createElement('p');
    description.textContent = item.description;
    card.append(description);
  }
  if (item.expiration) {
    const expiry = document.createElement('p');
    expiry.className = 'stock-card-meta';
    expiry.textContent = 'Vence el ';
    const date = document.createElement('time');
    date.dateTime = item.expiration;
    date.textContent = expiryDate.format(new Date(`${item.expiration}T00:00:00Z`));
    expiry.append(date);
    card.append(expiry);
  }
  const quantities = document.createElement('dl');
  quantities.className = 'stock-card-quantities';
  for (const [label, count] of [['Ingresadas', item.stock], ['Vendidas', item.sold], ['Disponibles', item.stock - item.sold]]) {
    const stat = document.createElement('div');
    const term = document.createElement('dt');
    const value = document.createElement('dd');
    term.textContent = label;
    value.textContent = units.format(count);
    if (count < 0) value.className = 'inventory-deficit';
    stat.append(term, value);
    quantities.append(stat);
  }
  card.append(quantities);
  for (const text of [
    item.purchasePrice == null ? '' : `Precio de compra · ${formatMoney(item.purchasePrice)}`,
    item.origin ? `Origen · ${item.origin}` : '',
  ].filter(Boolean)) {
    const detail = document.createElement('p');
    detail.className = 'stock-card-meta';
    detail.textContent = text;
    card.append(detail);
  }
  const edit = document.createElement('button');
  edit.className = 'button button-outline stock-card-edit';
  edit.type = 'button';
  edit.textContent = 'Editar datos internos';
  edit.setAttribute('aria-label', `Editar datos internos de ${item.name}`);
  edit.addEventListener('click', () => editDetails(item));
  card.append(edit);
  return card;
}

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
    cell.textContent = typeof value === 'number' ? units.format(value) : value;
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
  const groupFilter = get('inventory-group');
  const exportButton = get('export-inventory');
  const exportFeedback = get('inventory-export-feedback');
  const feedback = get('inventory-feedback');
  const closeButton = dialog.querySelector('[data-close]');
  let companies = [];
  let reportData;
  let groups = [];
  let visibleProducts = [];
  let exporting = false;
  let saving = false;
  const detailsDialog = get('inventory-details-dialog');
  const detailsForm = get('inventory-details-form');
  const detailsFeedback = get('inventory-details-feedback');
  let detailsReference;
  let savingDetails = false;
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
    if (detailsDialog.open) detailsDialog.close();
  });

  function editDetails(item) {
    const values = { purchasePrice: String(item.purchasePrice ?? ''), origin: item.origin ?? '' };
    detailsReference = { companyId: company.value, key: inventoryKey(item), values };
    get('inventory-details-product').textContent = item.name;
    for (const [field, value] of Object.entries(values)) detailsForm.elements[field].value = value;
    detailsFeedback.textContent = '';
    detailsDialog.showModal();
  }

  detailsDialog.addEventListener('cancel', (event) => {
    if (savingDetails) event.preventDefault();
  });

  detailsForm.addEventListener('submit', async (event) => {
    event.preventDefault();
    if (savingDetails) return;
    const { companyId, key, values } = detailsReference;
    const changes = {};
    for (const [field, previous] of Object.entries(values)) {
      const value = detailsForm.elements[field].value.trim();
      if (value !== previous) changes[field] = value;
    }
    if (!Object.keys(changes).length) {
      detailsDialog.close();
      return;
    }
    savingDetails = true;
    for (const control of detailsForm.elements) control.disabled = true;
    try {
      await updateInventoryDetails(companyId, key, changes);
      detailsDialog.close();
      refresh();
    } catch (error) {
      detailsFeedback.textContent = error.name === 'InvalidStockEntry' ? error.message : 'No se pudieron guardar los datos.';
    } finally {
      for (const control of detailsForm.elements) control.disabled = false;
      savingDetails = false;
    }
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

  function renderInventory() {
    if (!reportData) return;
    const query = stockName(search.value);
    const matches = ({ name, code, group, description, origin }) => [name, code, group, description, origin]
      .some((field) => stockName(field).includes(query));
    const companyName = company.selectedOptions[0]?.textContent;
    const stockRows = document.createDocumentFragment();
    visibleProducts = [];
    for (const { key, label, items } of groups) {
      if (groupFilter.value && groupFilter.value !== key) continue;
      const visible = items.filter(matches).sort((a, b) => alphabetical.compare(a.name, b.name));
      if (!visible.length) continue;
      visibleProducts.push(...visible.map((item) => ({ ...item, company: companyName })));
      const section = document.createElement('section');
      section.className = 'stock-group';
      const heading = document.createElement('h4');
      heading.textContent = label;
      const list = document.createElement('ul');
      list.className = 'stock-list';
      for (const item of visible) list.append(inventoryCard(item, companyName, editDetails));
      section.append(heading, list);
      stockRows.append(section);
    }
    if (!stockRows.childNodes.length) {
      const text = document.createElement('p');
      text.className = 'dialog-feedback';
      text.textContent = reportData.products.length ? 'Ningún producto del inventario coincide con la búsqueda.'
        : 'Esta empresa aún no tiene productos en stock.';
      stockRows.append(text);
    }
    get('inventory-products').replaceChildren(stockRows);
    exportButton.disabled = exporting || !visibleProducts.length;

    const outside = reportData.outside.map((item) => ({
      ...item,
      origin: [
        item.ordered > 0 && 'Pedido para este cliente',
        item.sold > item.ordered && 'Venta sin coincidencia en stock',
      ].filter(Boolean).join(' · '),
    })).filter(matches);
    const outsideRows = document.createDocumentFragment();
    for (const item of outside) outsideRows.append(tableRow(item, [item.sold, item.ordered, item.origin]));
    get('inventory-outside').replaceChildren(outsideRows);
    get('inventory-outside-table').hidden = !outside.length;
    const total = outside.reduce((sum, item) => sum + item.sold, 0);
    get('inventory-outside-status').textContent = outside.length
      ? `${units.format(total)} ${total === 1 ? 'unidad vendida' : 'unidades vendidas'} fuera del inventario.`
      : query ? 'No hay ventas fuera del inventario que coincidan con la búsqueda.' : 'No hay ventas fuera del inventario registradas.';
  }

  function refresh() {
    report.hidden = true;
    reportData = null;
    visibleProducts = [];
    exportButton.disabled = true;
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
      reportData = inventorySales(inventory ?? { products: [], fromNumber: 1 }, records.invoices, company.value);
      groups = groupInventoryProducts(reportData.products);
      const previousGroup = groupFilter.value;
      groupFilter.replaceChildren(new Option('Todos los grupos', ''), ...groups.map(({ key, label }) => new Option(label, key)));
      groupFilter.value = groups.some(({ key }) => key === previousGroup) ? previousGroup : '';
      const loaded = reportData.products.reduce((sum, item) => sum + item.stock, 0);
      const sold = reportData.products.reduce((sum, item) => sum + item.sold, 0);
      get('inventory-date').textContent = inventory ? `Movimientos de stock desde el ${reportDate(inventory.uploadedAt)}.` : '';
      get('inventory-loaded').textContent = units.format(loaded);
      get('inventory-sold').textContent = units.format(sold);
      get('inventory-available').textContent = units.format(loaded - sold);
      renderInventory();
      report.hidden = false;
    } catch {
      feedback.textContent = 'No se pudo leer el inventario guardado en este navegador.';
    }
  }

  get('open-inventory').addEventListener('click', () => {
    exportFeedback.textContent = '';
    resetEntry();
    search.value = '';
    groupFilter.value = '';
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
    exportFeedback.textContent = '';
    resetEntry();
    search.value = '';
    groupFilter.value = '';
    refresh();
  });
  for (const [filter, event] of [[search, 'input'], [groupFilter, 'change']]) {
    filter.addEventListener(event, () => {
      exportFeedback.textContent = '';
      renderInventory();
    });
  }

  exportButton.addEventListener('click', async () => {
    if (exporting || !visibleProducts.length) return;
    const products = visibleProducts;
    exporting = true;
    await exportReport(exportButton, exportFeedback, async () => {
      const { downloadInventoryReport } = await import('./reports-xlsx.js');
      await downloadInventoryReport(products, `stock-actual-${invoiceDay(new Date())}.xlsx`);
    });
    exporting = false;
    exportButton.disabled = !visibleProducts.length;
  });

  entryForm.addEventListener('submit', async (event) => {
    event.preventDefault();
    if (saving || !company.value) return;
    const product = { ...readStockEntry(entryForm), code: entryForm.elements.code.value.trim() };
    setSaving(true);
    entryFeedback.textContent = 'Guardando la entrada…';
    try {
      await addInventoryStock(company.value, product);
      entryForm.reset();
      search.value = '';
      groupFilter.value = '';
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
