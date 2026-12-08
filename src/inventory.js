import { companyOptions, readCompanies } from './companies.js';
import { inventoryKey, inventorySales, readStockEntry, stockName } from './inventory-data.js';
import { addInventoryStock, loadRecords, recordsKey, updateInventoryPurchasePrice } from './records.js';
import { formatMoney, reportDate } from './reporting.js';
import { createCameraCapture } from './camera-capture.js';

const units = new Intl.NumberFormat('es-CO');
const expiryDate = new Intl.DateTimeFormat('es-CO', { dateStyle: 'medium', timeZone: 'UTC' });
const alphabetical = new Intl.Collator('es-CO', { sensitivity: 'base', numeric: true });

function inventoryCard(item, companyName, editPrice) {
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
  const price = document.createElement('button');
  price.className = 'button button-outline stock-card-price';
  price.type = 'button';
  price.textContent = item.purchasePrice == null ? 'Registrar precio de compra' : `Precio de compra · ${formatMoney(item.purchasePrice)}`;
  price.setAttribute('aria-label', `Editar precio de compra de ${item.name}`);
  price.addEventListener('click', () => editPrice(item));
  card.append(price);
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
  const groupFilter = get('inventory-group');
  const feedback = get('inventory-feedback');
  const closeButton = dialog.querySelector('[data-close]');
  let companies = [];
  let reportData;
  let groups = [];
  let saving = false;
  const priceDialog = get('inventory-price-dialog');
  const priceForm = get('inventory-price-form');
  const priceField = priceForm.elements.purchasePrice;
  const priceFeedback = get('inventory-price-feedback');
  let priceReference;
  let savingPrice = false;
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
    if (priceDialog.open) priceDialog.close();
  });

  function editPrice(item) {
    priceReference = { companyId: company.value, key: inventoryKey(item) };
    get('inventory-price-product').textContent = item.name;
    priceField.value = item.purchasePrice ?? '';
    priceFeedback.textContent = '';
    priceDialog.showModal();
  }

  priceDialog.addEventListener('cancel', (event) => {
    if (savingPrice) event.preventDefault();
  });

  priceForm.addEventListener('submit', async (event) => {
    event.preventDefault();
    if (savingPrice) return;
    const value = priceField.value;
    savingPrice = true;
    for (const control of priceForm.elements) control.disabled = true;
    try {
      await updateInventoryPurchasePrice(priceReference.companyId, priceReference.key, value);
      priceDialog.close();
      refresh();
    } catch (error) {
      priceFeedback.textContent = error.name === 'InvalidStockEntry' ? error.message : 'No se pudo guardar el precio.';
    } finally {
      for (const control of priceForm.elements) control.disabled = false;
      savingPrice = false;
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

  function groupProducts(products) {
    const grouped = new Map();
    for (const item of products) {
      const key = `group:${stockName(item.group)}`;
      if (!grouped.has(key)) grouped.set(key, { key, label: item.group || 'Sin grupo', items: [] });
      grouped.get(key).items.push(item);
    }
    return [...grouped.values()].sort((a, b) => alphabetical.compare(a.label, b.label));
  }

  function renderInventory() {
    if (!reportData) return;
    const query = stockName(search.value);
    const matches = ({ name, code, group, description }) => [name, code, group, description]
      .some((field) => stockName(field).includes(query));
    const companyName = company.selectedOptions[0]?.textContent;
    const stockRows = document.createDocumentFragment();
    for (const { key, label, items } of groups) {
      if (groupFilter.value && groupFilter.value !== key) continue;
      const visible = items.filter(matches).sort((a, b) => alphabetical.compare(a.name, b.name));
      if (!visible.length) continue;
      const section = document.createElement('section');
      section.className = 'stock-group';
      const heading = document.createElement('h4');
      heading.textContent = label;
      const list = document.createElement('ul');
      list.className = 'stock-list';
      for (const item of visible) list.append(inventoryCard(item, companyName, editPrice));
      section.append(heading, list);
      stockRows.append(section);
    }
    if (!stockRows.childNodes.length) {
      const text = document.createElement('p');
      text.className = 'dialog-feedback';
      text.textContent = 'Ningún producto del inventario coincide con la búsqueda.';
      stockRows.append(text);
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
      groups = groupProducts(reportData.products);
      const previousGroup = groupFilter.value;
      groupFilter.replaceChildren(new Option('Todos los grupos', ''), ...groups.map(({ key, label }) => new Option(label, key)));
      groupFilter.value = groups.some(({ key }) => key === previousGroup) ? previousGroup : '';
      const loaded = reportData.products.reduce((sum, item) => sum + item.stock, 0);
      const sold = reportData.products.reduce((sum, item) => sum + item.sold, 0);
      get('inventory-date').textContent = `Movimientos desde el ${reportDate(inventory.uploadedAt)}.`;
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
    resetEntry();
    search.value = '';
    groupFilter.value = '';
    refresh();
  });
  search.addEventListener('input', renderInventory);
  groupFilter.addEventListener('change', renderInventory);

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
