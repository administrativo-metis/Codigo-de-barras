import { companyIdFor, invoiceSequence, legacyCompanyId, readCompanies } from './companies.js';
import { invoiceBalance, paymentMethods } from './payments.js';
import { stockCompanies, stockQuantity } from './order-origin.js';
import { hasStockImport, inventoryExpiration, inventoryKey, inventoryMatcher, inventoryPurchasePrice, reserveStock, stockName } from './inventory-data.js';

export const recordsKey = 'codigo-de-barras.registro.v1';
const legacyProductsKey = 'codigo-de-barras.productos.v1';

export function loadRecords() {
  const saved = localStorage.getItem(recordsKey);
  if (saved !== null) return JSON.parse(saved);

  const products = JSON.parse(localStorage.getItem(legacyProductsKey) ?? '[]');
  return {
    products: Array.isArray(products) ? products : [],
    activeDraftId: null,
    drafts: [],
    invoices: [],
    logos: [],
    nextNumber: 1,
  };
}

function store(records) {
  localStorage.setItem(recordsKey, JSON.stringify(records));
}

export function saveProducts(products, previous) {
  return changeRecords((records) => {
    checkProducts(records, previous);
    store({ ...records, products, activeDraftId: products.length ? records.activeDraftId : null });
  });
}

function changeRecords(update) {
  const change = () => update(loadRecords());
  return navigator.locks ? navigator.locks.request(recordsKey, change) : Promise.resolve().then(change);
}

function checkProducts(records, products, draftId = records.activeDraftId) {
  if (records.activeDraftId !== draftId || JSON.stringify(records.products) !== JSON.stringify(products)) {
    const error = new Error('El listado cambió. Cierra la factura y ábrela de nuevo.');
    error.name = 'ProductsChanged';
    throw error;
  }
}

function writeDraft(records, form) {
  const draft = {
    ...form,
    id: records.activeDraftId ?? crypto.randomUUID(),
    products: records.products,
    updatedAt: new Date().toISOString(),
  };
  records.activeDraftId = draft.id;
  records.drafts = [draft, ...records.drafts.filter(({ id }) => id !== draft.id)];
  return draft;
}

export function saveDraft(products, draftId, form) {
  return changeRecords((records) => {
    checkProducts(records, products, draftId);
    const draft = writeDraft(records, form);
    store(records);
    return draft;
  });
}

export function resumeDraft(id) {
  return changeRecords((records) => {
    const draft = records.drafts.find((entry) => entry.id === id);
    if (!draft) throw new Error('Este borrador ya no está disponible.');
    if (records.activeDraftId !== id) {
      if (records.products.length) {
        const current = records.drafts.find((entry) => entry.id === records.activeDraftId);
        writeDraft(records, current ?? { companyId: '', customer: null, prices: [], discountPercent: '', notes: '' });
      }
      records.products = draft.products;
      records.activeDraftId = id;
      store(records);
    }
    return records.products;
  });
}

function nextInvoiceNumber(records, companyId) {
  const saved = records.nextNumbers?.[companyId];
  if (saved) return saved;

  let last = companyId === legacyCompanyId ? (records.nextNumber ?? 1) - 1 : 0;
  for (const invoice of records.invoices) {
    if (companyIdFor(invoice) !== companyId) continue;
    last = Math.max(last, invoiceSequence(invoice));
  }
  return last + 1;
}

function invoicePurchaseCost(lines, inventory) {
  if (!inventory || !lines.length) return undefined;
  const match = inventoryMatcher(inventory.products);
  let total = 0n;
  for (const line of lines) {
    const price = match(line)?.purchasePrice;
    if (!Number.isSafeInteger(price) || price < 0) return undefined;
    total += BigInt(price) * BigInt(line.quantity);
  }
  return total.toString();
}

export function issueInvoice(products, draftId, data, preparePdf) {
  return changeRecords((records) => {
    checkProducts(records, products, draftId);
    const companies = stockCompanies(products);
    if (companies.size && (companies.size !== 1 || !companies.has(data.companyId))) {
      const error = new Error('Factura con la empresa del inventario que usaste, o revisa el origen de los productos registrados.');
      error.name = 'StockCompanyMismatch';
      throw error;
    }
    const inventory = records.inventories?.[data.companyId];
    const stockLines = products.filter((product) => (product.stockCompanyId || product.requireStock) && stockQuantity(product) > 0);
    if (stockLines.length) {
      const { match } = reserveStock(inventory ?? { products: [] }, records.invoices, data.companyId, products);
      for (const product of stockLines) {
        const item = match(product);
        if (item && item.sold <= item.stock) continue;
        const name = product.name || product.code;
        const error = new Error(item
          ? `La cantidad de «${name}» supera el stock disponible. Revisa la cantidad o registra una entrada en Inventario.`
          : `«${name}» no está en el inventario de esta empresa. Agrégalo en Inventario o revisa su origen.`);
        error.name = 'StockUnavailable';
        throw error;
      }
    }
    const nextNumber = nextInvoiceNumber(records, data.companyId);
    const number = `FAC-${String(nextNumber).padStart(6, '0')}`;
    const document = { ...data, number, issuedAt: new Date().toISOString() };
    const purchaseCost = invoicePurchaseCost(document.lines, inventory);
    const download = preparePdf(document);
    const { logo, ...business } = document.business;
    const logos = records.logos ?? [];
    if (logo && !logos.includes(logo)) logos.push(logo);
    store({
      ...records,
      products: [],
      activeDraftId: null,
      drafts: records.drafts.filter(({ id }) => id !== draftId),
      invoices: [{ ...document, business, logoIndex: logo ? logos.indexOf(logo) : -1, purchaseCost }, ...records.invoices],
      logos,
      nextNumber: data.companyId === legacyCompanyId ? nextNumber + 1 : records.nextNumber,
      nextNumbers: { ...records.nextNumbers, [data.companyId]: nextNumber + 1 },
    });
    return { number, download };
  });
}

export function saveCompany(settings, initialStock) {
  return changeRecords((records) => {
    const companies = readCompanies(records);
    const name = settings.name.toLocaleLowerCase('es-CO');
    if (companies.some((company) => company.id !== settings.id && company.name.toLocaleLowerCase('es-CO') === name)) {
      throw Object.assign(new Error('Ya hay una empresa con esa razón social.'), { name: 'DuplicateCompany' });
    }
    if (settings.id && !companies.some(({ id }) => id === settings.id)) {
      throw new Error('La empresa ya no está disponible.');
    }

    const company = { ...settings, id: settings.id || crypto.randomUUID() };
    const updated = { ...records, companies: settings.id
      ? companies.map((entry) => entry.id === company.id ? company : entry) : [...companies, company] };
    if (initialStock?.length) {
      const current = records.inventories?.[company.id];
      if (hasStockImport(current)) {
        throw Object.assign(new Error('Esta empresa ya tiene una carga de stock por Excel.'), { name: 'StockImportExists' });
      }
      const fromNumber = nextInvoiceNumber(records, company.id);
      const now = new Date().toISOString();
      const products = new Map((current?.products ?? []).map((item) => [inventoryKey(item), item]));
      for (const item of initialStock) {
        const key = inventoryKey(item);
        const existing = products.get(key);
        const stock = (existing?.stock ?? 0) + item.stock;
        if (!Number.isSafeInteger(stock)) {
          const error = new Error(`La cantidad de «${item.name}» supera el máximo de unidades que se puede registrar.`);
          throw Object.assign(error, { name: 'InvalidStockEntry' });
        }
        products.set(key, existing ? updateStockItem(existing, item, stock) : { ...item, fromNumber });
      }
      updated.inventories = {
        ...records.inventories,
        [company.id]: {
          uploadedAt: now, fromNumber, ...current,
          id: crypto.randomUUID(), initialImportAt: now, products: [...products.values()],
        },
      };
    }
    store(updated);
  });
}

function updateStockItem(existing, { group, description, expiration, purchasePrice, origin }, stock) {
  return {
    ...existing, stock,
    group: group || existing.group || '',
    description: description || existing.description || '',
    expiration: expiration || existing.expiration || '',
    ...(purchasePrice != null && { purchasePrice }),
    ...(origin && { origin }),
  };
}

function invalidStock(message) {
  return Object.assign(new Error(message), { name: 'InvalidStockEntry' });
}

function readPurchasePrice(value) {
  const price = inventoryPurchasePrice(value);
  if (Number.isNaN(price)) throw invalidStock('Ingresa un precio de compra entero mayor o igual a cero.');
  return price;
}

function readStockOrigin(value) {
  const origin = String(value ?? '').trim();
  if (origin.length > 160) throw invalidStock('El origen debe tener como máximo 160 caracteres.');
  return origin;
}

export function updateInventoryDetails(companyId, productKey, details) {
  return changeRecords((records) => {
    const changes = {};
    if ('purchasePrice' in details) changes.purchasePrice = readPurchasePrice(details.purchasePrice);
    if ('origin' in details) changes.origin = readStockOrigin(details.origin);
    const inventory = records.inventories?.[companyId];
    if (!inventory?.products.some((item) => inventoryKey(item) === productKey)) {
      throw invalidStock('El producto ya no está disponible en este inventario.');
    }
    const products = inventory.products.map((item) => inventoryKey(item) === productKey ? { ...item, ...changes } : item);
    store({ ...records, inventories: { ...records.inventories, [companyId]: { ...inventory, products } } });
  });
}

export function addInventoryStock(companyId, { code, name, quantity, group, description, expiration, purchasePrice, origin }, { createOnly = false } = {}) {
  return changeRecords((records) => {
    if (!Number.isSafeInteger(quantity) || quantity < (createOnly ? 0 : 1)) {
      throw invalidStock(createOnly ? 'Ingresa una cantidad entera de cero o más.' : 'Ingresa una cantidad entera mayor que cero.');
    }
    if (createOnly && !readCompanies(records).some(({ id }) => id === companyId)) {
      throw invalidStock('Selecciona una empresa vigente.');
    }
    if (!name && !code) throw invalidStock('Escribe el nombre o el código de barras del producto.');
    const expirationDate = inventoryExpiration(expiration);
    if (expirationDate === null) throw invalidStock('Ingresa una fecha de vencimiento válida.');
    const price = readPurchasePrice(purchasePrice);
    const stockOrigin = readStockOrigin(origin);

    const current = records.inventories?.[companyId];
    const products = current?.products ?? [];
    const key = inventoryKey({ code, name });
    const matches = code ? products.filter((item) => inventoryKey(item) === key)
      : products.filter((item) => stockName(item.name) === stockName(name));
    if (matches.length > 1) throw invalidStock('Hay varios productos con ese nombre. Usa el código de barras.');
    const [existing] = matches;
    if (createOnly && existing) throw invalidStock('Este código ya existe en el inventario de la empresa.');
    if (!existing && !name) throw invalidStock('Escribe un nombre para registrar este producto nuevo.');

    const stock = (existing?.stock ?? 0) + quantity;
    if (!Number.isSafeInteger(stock)) throw invalidStock('La cantidad supera el máximo de unidades que se puede registrar.');
    const nextNumber = nextInvoiceNumber(records, companyId);
    const inventory = {
      uploadedAt: new Date().toISOString(),
      fromNumber: nextNumber,
      ...current,
      id: crypto.randomUUID(),
      products: existing ? products.map((item) => item === existing
        ? updateStockItem(item, { group, description, expiration: expirationDate, purchasePrice: price, origin: stockOrigin }, stock) : item)
        : [...products, { code, name, stock, group, description, expiration: expirationDate, fromNumber: nextNumber,
          ...(price !== null && { purchasePrice: price }), ...(stockOrigin && { origin: stockOrigin }) }],
    };
    store({ ...records, inventories: { ...records.inventories, [companyId]: inventory } });
  });
}

export function recordPayment({ companyId, number }, { amount, paidOn, method, note }) {
  return changeRecords((records) => {
    const invoice = records.invoices.find((entry) => entry.number === number && companyIdFor(entry) === companyId);
    if (!invoice) throw new Error('La factura ya no está disponible.');

    const { due } = invoiceBalance(invoice);
    if (!Number.isSafeInteger(amount) || amount < 1 || amount > due) {
      throw new Error('El pago debe ser mayor que cero y no puede superar el saldo actual.');
    }
    const date = new Date(`${paidOn}T12:00:00Z`);
    if (Number.isNaN(date.valueOf()) || date.toISOString().slice(0, 10) !== paidOn) {
      throw new Error('Escribe una fecha de pago válida.');
    }
    if (!paymentMethods.has(method)) throw new Error('Selecciona un medio de pago.');
    invoice.payments = [...(invoice.payments ?? []), { amount, paidOn, method, note }];
    store(records);
  });
}
