import { companyOptions, readCompanies } from './companies.js';
import { inventoryKey, reserveStock, stockName } from './inventory-data.js';
import { stockCompanies } from './order-origin.js';
import { loadRecords } from './records.js';
import { maxQuantity } from './products.js';

const units = new Intl.NumberFormat('es-CO');

export function setupStockPicker({ getProducts, addStockProduct, editor }) {
  const get = (id) => document.getElementById(id);
  const dialog = get('stock-picker-dialog');
  const form = get('stock-picker-form');
  const { company, query, quantity } = form.elements;
  const results = get('stock-picker-results');
  const selection = get('stock-picker-selection');
  const quantityField = get('stock-picker-quantity');
  const feedback = get('stock-picker-feedback');
  const add = get('add-from-stock');
  let selectedKey;
  let adding = false;

  function availableItems() {
    const records = loadRecords();
    const source = records.inventories?.[company.value];
    if (!source) return null;

    const { items } = reserveStock(source, records.invoices, company.value, getProducts());
    return items.filter((item) => item.stock > item.sold);
  }

  function clearSelection() {
    selectedKey = '';
    selection.hidden = quantityField.hidden = quantity.disabled = add.disabled = true;
  }

  function choose(item) {
    selectedKey = inventoryKey(item);
    selection.textContent = `${item.name} · ${units.format(item.stock - item.sold)} disponibles`;
    quantity.max = String(Math.min(maxQuantity, item.stock - item.sold));
    quantity.value = '1';
    selection.hidden = quantityField.hidden = quantity.disabled = add.disabled = false;
    quantity.focus();
  }

  function render() {
    results.replaceChildren();
    clearSelection();
    if (!company.value) {
      feedback.textContent = company.options.length > 1 ? 'Selecciona la empresa para consultar sus existencias.'
        : 'Carga stock desde el menú Inventario para agregar productos desde aquí.';
      return;
    }

    let items;
    try {
      items = availableItems();
    } catch {
      feedback.textContent = 'No se pudo consultar el inventario guardado.';
      return;
    }
    if (!items) {
      feedback.textContent = 'Esta empresa aún no tiene stock cargado.';
      return;
    }

    const term = stockName(query.value);
    const matches = items.filter(({ name, code }) => stockName(name).includes(term) || stockName(code).includes(term));
    feedback.textContent = !matches.length ? 'No hay productos disponibles para esta búsqueda.'
      : matches.length > 30 ? 'Acota la búsqueda para ver más coincidencias.' : '';
    for (const item of matches.slice(0, 30)) {
      const row = document.createElement('li');
      const button = document.createElement('button');
      button.type = 'button';
      button.className = 'button button-outline customer-choice';
      button.textContent = item.name;
      const info = document.createElement('span');
      info.textContent = [item.code, `${units.format(item.stock - item.sold)} disponibles`].filter(Boolean).join(' · ');
      button.append(info);
      button.addEventListener('click', () => choose(item));
      row.append(button);
      results.append(row);
    }
  }

  get('open-stock-picker').addEventListener('click', () => {
    form.reset();
    const pinned = stockCompanies(getProducts());
    try {
      const records = loadRecords();
      const draft = records.drafts.find(({ id }) => id === records.activeDraftId);
      const companies = readCompanies(records).filter(({ id }) => !pinned.size || pinned.has(id));
      companyOptions(company, companies);
      company.value = companies.length === 1 ? companies[0].id : draft?.companyId ?? '';
      company.disabled = companies.length < 2;
      render();
    } catch {
      companyOptions(company, []);
      clearSelection();
      results.replaceChildren();
      feedback.textContent = 'No se pudo consultar el inventario guardado.';
    }
    dialog.showModal();
  });

  company.addEventListener('change', render);
  query.addEventListener('input', render);
  query.addEventListener('keydown', (event) => {
    if (event.key === 'Enter') event.preventDefault();
  });

  form.addEventListener('submit', async (event) => {
    event.preventDefault();
    if (!selectedKey || adding) return;
    adding = true;
    add.disabled = true;
    try {
      const item = availableItems()?.find((product) => inventoryKey(product) === selectedKey);
      const count = quantity.valueAsNumber;
      if (!item || !Number.isInteger(count) || count < 1 || count > item.stock - item.sold) {
        render();
        feedback.textContent = 'La disponibilidad cambió. Selecciona el producto y la cantidad de nuevo.';
        return;
      }
      const saved = await addStockProduct(item, count, company.value);
      if (saved) {
        dialog.close();
        editor.close();
      }
      else feedback.textContent = 'No se pudo agregar el producto. Revisa la cantidad y el registro.';
    } catch {
      feedback.textContent = 'No se pudo agregar el producto desde el inventario.';
    } finally {
      adding = false;
      add.disabled = !selectedKey;
    }
  });
}
