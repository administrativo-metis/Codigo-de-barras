import { companyIdFor, companyOptions, readCompanies } from './companies.js';
import { withPurchases } from './customer-directory.js';
import { readCustomers } from './customers.js';
import { groupInventoryProducts, inventoryKey, inventorySales } from './inventory-data.js';
import { loadRecords, recordsKey } from './records.js';
import { dateRange, exportReport, filterInvoices, reportFile } from './reporting.js';

const reportTypes = {
  customers: { filename: 'clientes', note: 'Las fechas filtran las compras por fecha de factura.' },
  documents: { filename: 'facturas', note: 'Las fechas filtran las facturas emitidas.' },
  accounts: { filename: 'cuentas-por-cobrar', note: 'Las fechas filtran la emisión de las facturas. Sus saldos incluyen todos los pagos registrados.' },
  inventory: { filename: 'inventario', note: 'El Excel muestra el stock actual. Al indicar fechas, agrega una hoja con las unidades vendidas de stock durante ese periodo.' },
};

export function setupReports() {
  const get = (id) => document.getElementById(id);
  const dialog = get('reports-dialog');
  const form = get('reports-form');
  const { report, company, group } = form.elements;
  const feedback = get('reports-feedback');
  const download = get('download-report');
  let companies = [];
  let exporting = false;

  function updateGroups(records) {
    const inventory = report.value === 'inventory';
    get('reports-group-field').hidden = !inventory;
    group.disabled = !inventory;
    get('reports-period').textContent = reportTypes[report.value].note;
    if (!inventory) return;
    const previous = group.value;
    const products = companies.filter(({ id }) => !company.value || id === company.value)
      .flatMap(({ id }) => records.inventories?.[id]?.products ?? []);
    const groups = groupInventoryProducts(products);
    group.replaceChildren(new Option('Todos los grupos', ''), ...groups.map(({ key, label }) => new Option(label, key)));
    group.value = groups.some(({ key }) => key === previous) ? previous : '';
  }

  function refreshFilters() {
    try {
      const records = loadRecords();
      const names = new Map(readCompanies(records).map(({ id, name }) => [id, name]));
      for (const invoice of records.invoices) {
        const id = companyIdFor(invoice);
        if (!names.has(id)) names.set(id, invoice.business?.name ?? 'Empresa');
      }
      companies = Array.from(names, ([id, name]) => ({ id, name }));
      const previous = company.value;
      companyOptions(company, companies, 'Todas las empresas');
      company.value = names.has(previous) ? previous : '';
      updateGroups(records);
    } catch {
      feedback.textContent = 'No se pudieron consultar los datos de los reportes.';
    }
  }

  get('open-reports').addEventListener('click', () => {
    feedback.textContent = '';
    refreshFilters();
    dialog.showModal();
  });
  form.addEventListener('input', (event) => {
    feedback.textContent = '';
    if (event.target === report || event.target === company) refreshFilters();
  });
  window.addEventListener('storage', (event) => {
    if (dialog.open && event.key === recordsKey) refreshFilters();
  });

  form.addEventListener('submit', async (event) => {
    event.preventDefault();
    if (exporting) return;
    const range = dateRange(form);
    const { from, to, valid } = range;
    if (!valid) {
      feedback.textContent = 'La fecha Desde debe ser anterior o igual a la fecha Hasta.';
      return;
    }
    const type = report.value;
    const filename = reportFile(reportTypes[type].filename, from, to);
    let data;
    try {
      const records = loadRecords();
      const selected = company.value;
      const invoices = filterInvoices(records.invoices.filter((invoice) => !selected || companyIdFor(invoice) === selected), from, to);
      if (type === 'inventory') {
        data = companies.filter(({ id }) => !selected || id === selected).flatMap(({ id, name }) => {
          const inventory = records.inventories?.[id];
          if (!inventory) return [];
          const { products } = inventorySales(inventory, records.invoices, id);
          const sales = from || to ? new Map(inventorySales(inventory, invoices, id).products.map((item) => [
            inventoryKey(item), item.sold,
          ])) : null;
          return groupInventoryProducts(products).filter(({ key }) => !group.value || key === group.value)
            .flatMap(({ items }) => items.map((item) => ({ ...item, company: name, periodSold: sales?.get(inventoryKey(item)) ?? 0 })));
        });
      } else if (type === 'customers') {
        data = withPurchases(readCustomers(), invoices);
        if (selected || from || to) data = data.filter(({ invoices }) => invoices.length);
      } else {
        data = invoices;
      }
    } catch {
      feedback.textContent = 'No se pudieron leer los datos del reporte.';
      return;
    }
    if (!data.length) {
      feedback.textContent = 'No hay datos para los filtros elegidos.';
      return;
    }

    exporting = true;
    try {
      await exportReport(download, feedback, async () => {
        const reports = await import('./reports-xlsx.js');
        if (type === 'inventory') await reports.downloadInventoryReport(data, filename, from || to ? { from, to } : null);
        else if (type === 'customers') await reports.downloadCustomerReport(data, filename);
        else if (type === 'documents') await reports.downloadInvoiceReport(data, filename);
        else await reports.downloadAccountReport(data, filename);
      });
    } finally {
      exporting = false;
    }
  });
}
