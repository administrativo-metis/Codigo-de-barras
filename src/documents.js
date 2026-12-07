import { loadRecords } from './records.js';

const dateFormat = new Intl.DateTimeFormat('es-CO', {
  dateStyle: 'medium', timeStyle: 'short', timeZone: 'America/Bogota',
});

export function setupDocuments({ stopCamera, openDraft, downloadInvoice }) {
  const dialog = document.getElementById('documents-dialog');
  const list = document.getElementById('document-list');
  const feedback = document.getElementById('document-list-feedback');
  const views = dialog.querySelectorAll('[data-document-view]');
  let view = 'invoices';
  let openingDraft = false;

  function render(nextView = view) {
    view = nextView;
    list.replaceChildren();
    feedback.textContent = '';
    for (const button of views) button.setAttribute('aria-pressed', String(button.dataset.documentView === view));

    let records;
    try {
      records = loadRecords();
    } catch {
      feedback.textContent = 'No se pudo leer el historial de documentos en este navegador.';
      return;
    }
    const documents = records[view];
    if (!documents.length) {
      feedback.textContent = view === 'drafts' ? 'Aún no hay borradores guardados.' : 'Aún no hay facturas generadas.';
      return;
    }

    for (const entry of documents) {
      const draft = view === 'drafts';
      const customer = entry.customer?.customerName;
      const title = draft ? customer || 'Borrador sin cliente' : entry.number;
      const date = dateFormat.format(new Date(draft ? entry.updatedAt : entry.issuedAt));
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
      row.append(details, action);
      list.append(row);
    }
  }

  for (const button of views) button.addEventListener('click', () => render(button.dataset.documentView));
  document.getElementById('open-documents').addEventListener('click', () => {
    stopCamera();
    render();
    dialog.showModal();
  });
}
