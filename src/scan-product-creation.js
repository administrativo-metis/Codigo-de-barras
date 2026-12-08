import { companyOptions, readCompanies } from './companies.js';
import { readStockEntry } from './inventory-data.js';
import { sameCode } from './products.js';
import { addInventoryStock, loadRecords } from './records.js';

export function setupScanProductCreation({ dialog, saleForm, onCreated }) {
  const form = dialog.querySelector('#scan-product-form');
  const toggle = dialog.querySelector('#create-scan-product');
  const back = form.querySelector('#cancel-scan-product');
  const close = dialog.querySelector('#close-scan');
  const feedback = form.querySelector('#scan-product-feedback');
  const company = form.elements.company;
  const name = form.elements.name;
  const origin = saleForm.elements.origin;
  const submit = form.querySelector('button[type=submit]');
  let saving = false;
  let canCreateProduct = false;

  function expand(open) {
    form.hidden = !open;
    saleForm.hidden = open;
    toggle.setAttribute('aria-expanded', String(open));
  }

  function updateCreationButton() {
    toggle.hidden = !canCreateProduct || origin.value === 'catalog-order';
    if (toggle.hidden) expand(false);
  }

  function prepare(product) {
    form.reset();
    const { code } = product;
    form.elements.code.value = code;
    name.value = product.name?.slice(0, name.maxLength) ?? '';
    expand(false);
    try {
      const records = loadRecords();
      const companies = readCompanies(records);
      const available = companies.filter(({ id }) => !records.inventories?.[id]?.products.some((item) => sameCode(item.code, code)));
      companyOptions(company, available);
      if (available.length === 1) company.value = available[0].id;
      canCreateProduct = companies.length === 0 || available.length > 0;
      feedback.textContent = companies.length ? '' : 'Crea una empresa en el menú Empresas para guardar este producto.';
      submit.disabled = available.length === 0;
    } catch {
      companyOptions(company, []);
      canCreateProduct = true;
      feedback.textContent = 'No se pudieron consultar las empresas guardadas.';
      submit.disabled = true;
    }
    updateCreationButton();
  }

  origin.addEventListener('change', updateCreationButton);
  toggle.addEventListener('click', () => {
    if (saving || toggle.hidden) return;
    expand(form.hidden);
    if (!form.hidden) (company.value ? name : company).focus();
  });

  back.addEventListener('click', () => {
    expand(false);
    toggle.focus();
  });

  dialog.addEventListener('cancel', (event) => {
    if (saving) event.preventDefault();
  });

  form.addEventListener('submit', async (event) => {
    event.preventDefault();
    const code = form.elements.code.value;
    if (!code || saving || submit.disabled || origin.value === 'catalog-order') return;
    const entry = { ...readStockEntry(form), code };
    const companyId = company.value;
    saving = toggle.disabled = close.disabled = true;
    for (const control of form.elements) control.disabled = true;
    feedback.textContent = 'Guardando el producto…';
    try {
      await addInventoryStock(companyId, entry, { createOnly: true });
    } catch (error) {
      feedback.textContent = error.name === 'InvalidStockEntry' ? error.message : 'No se pudo crear el producto.';
      return;
    } finally {
      for (const control of form.elements) control.disabled = false;
      saving = toggle.disabled = close.disabled = false;
    }
    onCreated(entry);
    dialog.querySelector('#scan-title').focus();
  });

  return prepare;
}
