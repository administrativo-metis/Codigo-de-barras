import { companyOptions, readCompanies } from './companies.js';
import { inventorySales, readInventoryWorkbook, stockName } from './inventory-data.js';
import { addInventoryStock, loadRecords, recordsKey, saveInventory } from './records.js';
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
  const importer = get('inventory-import');
  const file = get('inventory-file');
  const preview = get('inventory-preview');
  const importActions = get('inventory-import-actions');
  const report = get('inventory-report');
  const search = get('inventory-search');
  const feedback = get('inventory-feedback');
  const save = get('inventory-save');
  const template = get('inventory-template');
  const closeButton = dialog.querySelector('[data-close]');
  let companies = [];
  let reportData;
  let pending;
  let reading = 0;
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
    company.disabled = importer.disabled = closeButton.disabled = value;
    for (const control of entryForm.elements) control.disabled = value;
  }

  function resetEntry() {
    entryForm.reset();
    entryFeedback.textContent = '';
    entry.open = false;
  }

  function clearImport() {
    reading++;
    pending = null;
    file.value = '';
    preview.hidden = importActions.hidden = true;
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
    entry.hidden = importer.hidden = !company.value;
    feedback.textContent = '';
    if (!company.value) {
      feedback.textContent = companies.length ? 'Selecciona la empresa para consultar o cargar su stock.'
        : 'Crea una empresa desde el menú Empresas para cargar inventario.';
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
    clearImport();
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
    clearImport();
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

  file.addEventListener('change', async () => {
    const selected = file.files[0];
    clearImport();
    if (!selected || !company.value) return;
    const request = reading;
    feedback.textContent = 'Leyendo el archivo…';
    try {
      const previousId = loadRecords().inventories?.[company.value]?.id ?? null;
      const { sheet, products } = await readInventoryWorkbook(selected);
      if (request !== reading || !dialog.open) return;
      pending = { companyId: company.value, products, previousId };
      preview.textContent = `${units.format(products.length)} productos en «${sheet}». ${previousId
        ? 'Al guardar, este archivo reemplazará la base de stock de la empresa. Carga las existencias actuales. Las ventas anteriores quedan registradas.'
        : 'Las ventas facturadas después de guardar se descontarán de este stock.'}`;
      save.textContent = previousId ? 'Reemplazar stock' : 'Guardar stock';
      preview.hidden = importActions.hidden = false;
      feedback.textContent = '';
    } catch (error) {
      if (request === reading && dialog.open) feedback.textContent = error.message;
    }
  });

  get('inventory-cancel-import').addEventListener('click', () => {
    clearImport();
    refresh();
    file.focus();
  });
  dialog.addEventListener('cancel', (event) => {
    if (saving) event.preventDefault();
  });
  save.addEventListener('click', async () => {
    if (!pending || saving) return;
    setSaving(true);
    feedback.textContent = 'Guardando el stock…';
    try {
      await saveInventory(pending.companyId, pending.products, pending.previousId);
      clearImport();
      search.value = '';
      refresh();
      feedback.textContent = 'Stock guardado. El informe parte de esta carga.';
    } catch (error) {
      if (error.name === 'InventoryChanged') clearImport();
      feedback.textContent = error.name === 'InventoryChanged' ? error.message
        : 'No se pudo guardar el inventario. Las existencias anteriores siguen disponibles.';
    } finally {
      setSaving(false);
    }
  });

  template.addEventListener('click', async () => {
    template.disabled = true;
    try {
      const { default: writeXlsxFile } = await import('write-excel-file/browser');
      await writeXlsxFile([['Código de barras', 'Producto', 'Stock']], {
        sheet: 'Inventario', columns: [{ width: 23 }, { width: 38 }, { width: 14 }], stickyRowsCount: 1,
      }).toFile('plantilla-inventario.xlsx');
    } catch {
      feedback.textContent = 'No se pudo descargar la plantilla. Inténtalo de nuevo.';
    } finally {
      template.disabled = false;
    }
  });

  window.addEventListener('storage', (event) => {
    if (dialog.open && event.key === recordsKey) refresh();
  });
}
