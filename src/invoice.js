import './invoice.css';
import { setupCustomers } from './customers.js';
import { setupDocuments } from './documents.js';
import { issueInvoice, loadRecords, resumeDraft, saveDraft } from './records.js';
import { companyOptions, httpsLink, legacyCompanyId, readCompanies } from './companies.js';
import { setupCompanyAdmin } from './company-admin.js';
import { socialLogo } from './social-logos.js';
import { stockCompanies } from './order-origin.js';

const money = new Intl.NumberFormat('es-CO', {
  style: 'currency', currency: 'COP', minimumFractionDigits: 0, maximumFractionDigits: 0,
});
const socialFields = { instagram: 'Instagram', facebook: 'Facebook', whatsapp: 'WhatsApp' };
const maximumUnitPrice = 999999999;

function node(tag, text) {
  const element = document.createElement(tag);
  if (text !== undefined) element.textContent = text;
  return element;
}

function externalLink(label, url) {
  const link = node('a', label);
  link.href = url;
  link.target = '_blank';
  link.rel = 'noopener noreferrer';
  return link;
}

function logoImage(logo) {
  const image = node('img');
  image.alt = 'Logo de la empresa';
  image.className = 'invoice-logo';
  if (logo) image.src = logo;
  return image;
}

function priceRow(product) {
  const name = product.name || product.code;
  const row = node('tr');
  const price = node('input');
  price.type = 'number';
  price.min = '0';
  price.max = String(maximumUnitPrice);
  price.step = '1';
  price.inputMode = 'numeric';
  price.required = true;
  price.setAttribute('aria-label', `Precio unitario de ${name}`);
  const productCell = node('th', name);
  productCell.scope = 'row';
  const priceCell = node('td');
  priceCell.append(price);
  const totalCell = node('td', '—');
  row.append(productCell, node('td', String(product.quantity)), priceCell, totalCell);
  const { code, id, quantity, catalogOrderQuantity, stockItemKey } = product;
  return { code, id, name, quantity, catalogOrderQuantity, stockItemKey, row, price, totalCell };
}

function priceKey(code, id) {
  return id ? `id:${id}` : `code:${code}`;
}

async function surveyQr(url) {
  const { default: QRCode } = await import('qrcode');
  return QRCode.toDataURL(url, { width: 360, margin: 4, errorCorrectionLevel: 'M' });
}

export function setupInvoice({ getProducts, replaceProducts, stopCamera }) {
  const get = (id) => document.getElementById(id);
  const invoiceDialog = get('invoice-dialog');
  const invoiceForm = get('invoice-form');
  const invoiceFeedback = get('invoice-feedback');
  const companyPicker = get('invoice-company-picker');
  const discountField = invoiceForm.elements.discount;
  const download = get('download-invoice');
  const saveDraftButton = get('save-invoice-draft');
  const closeInvoice = invoiceDialog.querySelectorAll('[data-close]');
  const invoiceFields = invoiceForm.querySelectorAll('fieldset, textarea[name=notes]');

  let invoice;
  let invoiceCompanies = [];
  let busy = false;
  const resetCustomer = setupCustomers((customer) => {
    invoice.customer = customer;
    updateDownloadButton();
  });

  function updateTotals() {
    let subtotal = 0;
    for (const { price, quantity, totalCell } of invoice.lines) {
      const valid = price.validity.valid;
      const amount = valid ? price.valueAsNumber * quantity : 0;
      subtotal += amount;
      totalCell.textContent = valid ? money.format(amount) : '—';
    }
    const percent = discountField.valueAsNumber || 0;
    const inRange = Number.isSafeInteger(subtotal);
    const validPercent = discountField.validity.valid;
    const discount = invoice.legacyDiscount ?? (inRange && validPercent
      ? Number((BigInt(subtotal) * BigInt(Math.round(percent * 100)) + 5000n) / 10000n) : 0);
    const valid = inRange && validPercent && discount <= subtotal;
    get('invoice-subtotal').textContent = inRange ? money.format(subtotal) : '—';
    get('invoice-discount').textContent = valid ? `${discount ? '− ' : ''}${money.format(discount)}` : '—';
    get('invoice-total').textContent = valid ? money.format(subtotal - discount) : '—';
    get('invoice-legacy-discount').textContent = invoice.legacyDiscount
      ? `Este borrador tiene un descuento guardado de ${money.format(invoice.legacyDiscount)}. Escribe un porcentaje para cambiarlo.` : '';
    if (!inRange) invoiceFeedback.textContent = 'El subtotal supera el importe máximo.';
    else if (!validPercent) invoiceFeedback.textContent = 'Ingresa un descuento entre 0 y 100, con hasta dos decimales.';
    else if (discount > subtotal) invoiceFeedback.textContent = 'El descuento guardado supera el subtotal.';
    else invoiceFeedback.textContent = '';
    return { subtotal, discount, percent, total: subtotal - discount, valid };
  }

  function invoiceCompany(company) {
    const companySummary = get('invoice-company');
    const footer = get('invoice-footer');
    companySummary.hidden = footer.hidden = !company;
    get('invoice-company-missing').hidden = Boolean(invoiceCompanies.length);
    if (!company) {
      companySummary.replaceChildren();
      footer.replaceChildren();
      return { business: null, qr: null };
    }

    const socials = Object.entries(socialFields).flatMap(([key, label]) => {
      const url = httpsLink(company[key]);
      return url ? [{ label, url }] : [];
    });
    const business = { ...company, socials, survey: httpsLink(company.survey) };
    const headline = node('div');
    headline.append(node('strong', business.name), node('p', `Tel. ${business.phone}`), node('p', `Medio de pago: ${business.payment}`));
    companySummary.replaceChildren(headline);
    if (business.logo) companySummary.prepend(logoImage(business.logo));

    const message = node('div');
    message.append(node('strong', business.slogan));
    const links = node('div');
    links.className = 'invoice-socials';
    for (const { label, url } of socials) {
      const link = externalLink(label, url);
      link.className = 'invoice-social-link';
      link.title = label;
      const logo = socialLogo(label);
      if (logo) {
        const image = node('img');
        image.src = logo;
        image.alt = label;
        link.replaceChildren(image);
      }
      links.append(link);
    }
    if (socials.length) message.append(links);
    const survey = externalLink('Califica nuestro servicio', business.survey);
    survey.className = 'invoice-survey';
    footer.replaceChildren(message, survey);
    const qr = surveyQr(business.survey).then((imageData) => {
      const image = node('img');
      image.src = imageData;
      image.alt = '';
      survey.prepend(image);
      return imageData;
    }).catch(() => null);
    return { business, qr };
  }

  function updateDownloadButton() {
    download.disabled = busy || !invoice.business || !invoice.customer;
  }

  function setBusy(value) {
    busy = value;
    saveDraftButton.disabled = value;
    for (const button of closeInvoice) button.disabled = value;
    for (const field of invoiceFields) field.disabled = value;
    companyPicker.disabled = value || !invoiceCompanies.length || invoice.stockCompanyPinned;
    updateDownloadButton();
  }

  function selectInvoiceCompany() {
    const company = invoiceCompanies.find(({ id }) => id === companyPicker.value);
    Object.assign(invoice, invoiceCompany(company), { companyId: company?.id ?? '' });
    updateDownloadButton();
  }

  function openInvoice() {
    const products = getProducts().map((product) => ({ ...product }));
    if (!products.length) return;
    stopCamera();
    invoiceForm.reset();
    let draftId = null;
    let draft;
    const pinned = stockCompanies(products);
    invoiceCompanies = [];
    try {
      const records = loadRecords();
      draftId = records.activeDraftId;
      draft = records.drafts.find(({ id }) => id === draftId);
      invoiceCompanies = readCompanies(records).filter(({ id }) => !pinned.size || (pinned.size === 1 && pinned.has(id)));
    } catch {
      get('export-feedback').textContent = 'No se pudieron leer los documentos guardados en este navegador.';
    }
    const lines = products.map(priceRow);
    const prices = new Map(draft?.prices?.map(([code, value, id]) => [priceKey(code, id), value]));
    for (const { code, id, price } of lines) price.value = prices.get(priceKey(code, id)) ?? '';
    discountField.value = draft?.discountPercent ?? '';
    invoiceForm.elements.notes.value = draft?.notes ?? '';
    const previousAmount = Number(draft?.discount);
    const legacyDiscount = Number.isSafeInteger(previousAmount) && previousAmount > 0 ? previousAmount : null;
    invoice = { products, draftId, lines, customer: null, legacyDiscount, stockCompanyPinned: pinned.size > 0 };
    companyOptions(companyPicker, invoiceCompanies);
    const companyId = draft ? draft.companyId ?? legacyCompanyId : '';
    companyPicker.value = invoiceCompanies.some(({ id }) => id === companyId) ? companyId
      : invoiceCompanies.length === 1 ? invoiceCompanies[0].id : '';
    const stockHint = get('invoice-stock-company');
    stockHint.hidden = !pinned.size;
    stockHint.textContent = invoiceCompanies.length === 1 && pinned.size
      ? `El inventario seleccionado corresponde a ${invoiceCompanies[0].name}.`
      : 'Revisa la empresa de los productos seleccionados del inventario.';
    selectInvoiceCompany();
    get('invoice-lines').replaceChildren(...lines.map(({ row }) => row));
    resetCustomer(draft?.customer);
    setBusy(false);
    updateTotals();
    invoiceDialog.showModal();
  }

  get('open-invoice').addEventListener('click', openInvoice);
  companyPicker.addEventListener('change', selectInvoiceCompany);
  invoiceDialog.addEventListener('cancel', (event) => {
    if (busy) event.preventDefault();
  });
  saveDraftButton.addEventListener('click', async () => {
    if (busy) return;
    setBusy(true);
    try {
      const draft = await saveDraft(invoice.products, invoice.draftId, {
        companyId: invoice.companyId,
        customer: invoice.customer,
        prices: invoice.lines.map(({ code, id, price }) => id ? [code, price.value, id] : [code, price.value]),
        ...(invoice.legacyDiscount === null ? { discountPercent: discountField.value } : { discount: invoice.legacyDiscount }),
        notes: invoiceForm.elements.notes.value,
      });
      invoice.draftId = draft.id;
      invoiceFeedback.textContent = 'Borrador guardado. Puedes retomarlo desde Documentos.';
    } catch (error) {
      invoiceFeedback.textContent = error.name === 'ProductsChanged' ? error.message
        : 'El navegador no pudo guardar el borrador. El listado sigue disponible.';
    } finally {
      setBusy(false);
    }
  });
  invoiceForm.addEventListener('input', (event) => {
    if (event.target === discountField) invoice.legacyDiscount = null;
    if (event.target === discountField || event.target.closest('#invoice-lines')) updateTotals();
  });

  invoiceForm.addEventListener('submit', async (event) => {
    event.preventDefault();
    if (busy || !invoice.business || !invoice.customer) return;
    const totals = updateTotals();
    const data = new FormData(invoiceForm);
    if (!totals.valid) return;
    const current = invoice;
    const documentData = {
      companyId: current.companyId,
      business: current.business,
      ...current.customer,
      notes: data.get('notes').trim(),
      lines: current.lines.map(({ code, name, quantity, price, catalogOrderQuantity, stockItemKey }) => ({
        code, name, quantity, unitPrice: price.valueAsNumber, totalAmount: quantity * price.valueAsNumber,
        total: money.format(quantity * price.valueAsNumber),
        ...(catalogOrderQuantity && { catalogOrderQuantity }),
        ...(stockItemKey && { stockItemKey }),
      })),
      subtotalAmount: totals.subtotal,
      discountAmount: totals.discount,
      totalAmount: totals.total,
      subtotal: money.format(totals.subtotal),
      discount: totals.discount || totals.percent ? money.format(totals.discount) : '',
      discountPercent: totals.percent || undefined,
      total: money.format(totals.total),
    };
    setBusy(true);
    invoiceFeedback.textContent = 'Preparando la factura…';
    let issued;
    try {
      const [{ prepareInvoicePdf }, qr] = await Promise.all([import('./invoice-pdf.js'), current.qr]);
      if (!qr) throw new Error('No se pudo generar el código QR. Inténtalo de nuevo.');
      issued = await issueInvoice(current.products, current.draftId, documentData, (document) => (
        prepareInvoicePdf({ ...document, qr })
      ));
      invoiceDialog.close();
      replaceProducts([]);
      issued.download();
      get('export-feedback').textContent = `Factura ${issued.number} generada y guardada en Documentos.`;
    } catch (error) {
      if (issued) get('export-feedback').textContent = `Factura ${issued.number} guardada. Puedes descargar el PDF desde Documentos.`;
      else invoiceFeedback.textContent = ['ProductsChanged', 'StockCompanyMismatch', 'StockUnavailable'].includes(error.name) ? error.message
        : 'No se pudo generar y guardar la factura. Conservamos el registro para que puedas reintentar.';
    } finally {
      setBusy(false);
    }
  });

  setupDocuments({
    stopCamera,
    async openDraft(id, documentsDialog) {
      const products = await resumeDraft(id);
      documentsDialog.close();
      replaceProducts(products);
      openInvoice();
    },
    async downloadInvoice(document) {
      const [{ prepareInvoicePdf }, qr] = await Promise.all([import('./invoice-pdf.js'), surveyQr(document.business.survey)]);
      prepareInvoicePdf({ ...document, qr })();
    },
  });
  setupCompanyAdmin(stopCamera);
}
