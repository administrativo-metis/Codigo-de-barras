import { loadRecords } from './records.js';
import { dateRange, exportReport, filterInvoices, reportDate, reportFile } from './reporting.js';

export function setupDocuments({ stopCamera, openDraft, downloadInvoice }) {
  const dialog = document.getElementById('documents-dialog');
  const list = document.getElementById('document-list');
  const feedback = document.getElementById('document-list-feedback');
  const views = dialog.querySelectorAll('[data-document-view]');
  const controls = document.getElementById('document-report');
  const exportAll = document.getElementById('export-documents');
  let view = 'invoices';
  let openingDraft = false;
  let visibleInvoices = [];
  let exporting = false;

  function exportInvoices(button, invoices, filename) {
    return exportReport(button, feedback, async () => {
      const { downloadInvoiceReport } = await import('./reports-xlsx.js');
      await downloadInvoiceReport(invoices, filename);
    });
  }

  function render(nextView = view) {
    view = nextView;
    list.replaceChildren();
    feedback.textContent = '';
    for (const button of views) button.setAttribute('aria-pressed', String(button.dataset.documentView === view));
    const draft = view === 'drafts';
    controls.hidden = draft;
    exportAll.disabled = true;
    visibleInvoices = [];
    const range = dateRange(controls);
    if (!draft && !range.valid) {
      feedback.textContent = 'La fecha Desde debe ser anterior o igual a la fecha Hasta.';
      return;
    }

    let records;
    try {
      records = loadRecords();
    } catch {
      feedback.textContent = 'No se pudo leer el historial de documentos en este navegador.';
      return;
    }
    if (!draft) visibleInvoices = filterInvoices(records.invoices, range.from, range.to);
    const documents = draft ? records.drafts : visibleInvoices;
    exportAll.disabled = exporting || !visibleInvoices.length;
    if (!documents.length) {
      feedback.textContent = draft ? 'Aún no hay borradores guardados.' : range.from || range.to
        ? 'No hay facturas emitidas en este rango.' : 'Aún no hay facturas generadas.';
      return;
    }

    for (const entry of documents) {
      const customer = entry.customer?.customerName;
      const title = draft ? customer || 'Borrador sin cliente' : entry.number;
      const date = reportDate(draft ? entry.updatedAt : entry.issuedAt);
      const row = document.createElement('li');
      const details = document.createElement('div');
      const heading = document.createElement('strong');
      heading.textContent = title;
      const meta = document.createElement('span');
      if (draft) {
        const products = entry.products.length === 1 ? '1 producto' : `${entry.products.length} productos`;
        const firstProduct = entry.products[0];
        meta.textContent = [products, firstProduct?.name || firstProduct?.code, date,
          entry.id === records.activeDraftId ? 'En edición' : ''].filter(Boolean).join(' · ');
      } else {
        meta.textContent = `${entry.customerName} · ${entry.total} · ${date}`;
      }
      details.append(heading, meta);

      const action = document.createElement('button');
      action.type = 'button';
      action.className = 'button button-outline';
      action.textContent = draft ? 'Abrir' : 'Descargar PDF';
      action.setAttribute('aria-label', draft ? customer ? `Abrir borrador de ${customer}` : 'Abrir borrador sin cliente'
        : `Descargar PDF de ${title}`);
      action.addEventListener('click', async () => {
        if (draft && openingDraft) return;
        action.disabled = true;
        feedback.textContent = '';
        try {
          if (draft) {
            openingDraft = true;
            await openDraft(entry.id, dialog);
          } else {
            const logo = records.logos?.[entry.logoIndex];
            await downloadInvoice({ ...entry, business: { ...entry.business, logo } });
          }
        } catch (error) {
          feedback.textContent = draft && error.message === 'Este borrador ya no está disponible.'
            ? error.message : draft ? 'No se pudo abrir el borrador. Revisa el almacenamiento del navegador.'
              : 'No se pudo descargar la factura. Inténtalo de nuevo.';
        } finally {
          if (draft) openingDraft = false;
          action.disabled = false;
        }
      });
      const actions = document.createElement('div');
      actions.className = 'report-row-actions';
      actions.append(action);
      if (!draft) {
        const excel = document.createElement('button');
        excel.type = 'button';
        excel.className = 'button button-outline';
        excel.textContent = 'Excel';
        excel.setAttribute('aria-label', `Descargar Excel de ${title}`);
        excel.addEventListener('click', () => void exportInvoices(excel, [entry], `factura-${title}.xlsx`));
        actions.append(excel);
      }
      row.append(details, actions);
      list.append(row);
    }
  }

  for (const button of views) button.addEventListener('click', () => render(button.dataset.documentView));
  controls.addEventListener('input', () => render());
  exportAll.addEventListener('click', async () => {
    if (exporting || !visibleInvoices.length) return;
    const { from, to } = dateRange(controls);
    exporting = true;
    await exportInvoices(exportAll, visibleInvoices, reportFile('facturas', from, to));
    exporting = false;
    exportAll.disabled = !visibleInvoices.length;
  });
  document.getElementById('open-documents').addEventListener('click', () => {
    stopCamera();
    render();
    dialog.showModal();
  });
}
