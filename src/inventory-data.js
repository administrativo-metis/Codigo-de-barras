import { companyIdFor, invoiceSequence } from './companies.js';
import { barcodeKey } from './products.js';
import { stockQuantity } from './order-origin.js';

const codeHeaders = ['codigo de barras', 'codigo', 'ean', 'upc'];
const nameHeaders = ['producto', 'nombre', 'nombre producto', 'nombre del producto'];
const stockHeaders = ['stock', 'stock inicial', 'stock disponible', 'stock actual', 'existencias', 'existencia', 'cantidad', 'cantidad disponible', 'unidades'];

export const inventoryColumns = [
  { title: 'Grupo', width: 22 },
  { title: 'Nombre', width: 32 },
  { title: 'Cantidad', width: 13 },
  { title: 'Descripción', width: 37 },
  { title: 'Fecha de vencimiento', width: 24 },
  { title: 'Empresa', width: 32 },
  { title: 'Código de barras', width: 24 },
  { title: 'Precio de compra', width: 22 },
  { title: 'Origen', width: 24 },
];

export function stockName(value) {
  return String(value ?? '').normalize('NFD').replace(/\p{Diacritic}/gu, '').toLocaleLowerCase('es-CO')
    .trim().replace(/\s+/g, ' ');
}

export function groupInventoryProducts(products) {
  const groups = new Map();
  for (const item of products) {
    const key = `group:${stockName(item.group)}`;
    if (!groups.has(key)) groups.set(key, { key, label: item.group || 'Sin grupo', items: [] });
    groups.get(key).items.push(item);
  }
  return [...groups.values()].sort((a, b) => a.label.localeCompare(b.label, 'es-CO', { sensitivity: 'base', numeric: true }));
}

export function readStockEntry(form) {
  const data = new FormData(form);
  return {
    name: data.get('name').trim(),
    quantity: Number(data.get('quantity')),
    group: data.get('group').trim(),
    description: data.get('description').trim(),
    expiration: data.get('expiration'),
    purchasePrice: data.get('purchasePrice'),
    origin: data.get('origin').trim(),
  };
}

export async function readInventoryWorkbook(file, companyName) {
  const { default: readXlsxFile } = await import('read-excel-file/browser');
  let sheets;
  try {
    sheets = await readXlsxFile(file);
  } catch {
    throw new Error('No se pudo leer el archivo. Selecciona un Excel en formato .xlsx.');
  }

  for (const { sheet, data } of sheets) {
    for (const [index, row] of data.entries()) {
      const headers = row.map(stockName);
      let name = headers.findIndex((column) => nameHeaders.includes(column));
      const description = headers.indexOf('descripcion');
      const group = headers.findIndex((column) => ['grupo', 'categoria'].includes(column));
      const expiration = headers.findIndex((column) => ['fecha de vencimiento', 'fecha vencimiento', 'vencimiento'].includes(column));
      const company = headers.indexOf('empresa');
      if (name === -1 && group === -1 && expiration === -1 && company === -1) name = description;
      const stock = headers.findIndex((column) => stockHeaders.includes(column));
      if (name === -1 || stock === -1) continue;

      const code = headers.findIndex((column) => codeHeaders.includes(column));
      const price = headers.findIndex((column) => ['precio de compra', 'precio compra', 'costo unitario'].includes(column));
      const origin = headers.indexOf('origen');
      const products = stockRows(data, index + 1, { name, stock, code, group, description, expiration, company, price, origin }, companyName);
      return { sheet, products };
    }
  }
  throw new Error('No encontramos las columnas Nombre y Cantidad. Puedes usar la plantilla.');
}

export function inventoryExpiration(value) {
  if (value instanceof Date) {
    if (Number.isNaN(value.valueOf())) return null;
    value = value.toISOString().slice(0, 10);
  }
  const text = String(value ?? '').trim();
  if (!text) return '';
  const parts = /^(\d{1,2})\/(\d{1,2})\/(\d{4})$/.exec(text);
  const iso = parts ? `${parts[3]}-${parts[2].padStart(2, '0')}-${parts[1].padStart(2, '0')}` : text;
  if (!/^\d{4}-\d{2}-\d{2}$/.test(iso) || iso.startsWith('0000')) return null;
  const date = new Date(`${iso}T00:00:00Z`);
  return Number.isNaN(date.valueOf()) || date.toISOString().slice(0, 10) !== iso ? null : iso;
}

export function inventoryPurchasePrice(value) {
  const text = String(value ?? '').trim();
  if (!text) return null;
  const price = Number(text);
  return /^\d+$/.test(text) && Number.isSafeInteger(price) ? price : NaN;
}

function stockRows(data, start, columns, companyName) {
  const products = [];
  const codes = new Set();
  const withoutCode = new Set();
  for (let index = start; index < data.length; index++) {
    const row = data[index];
    const [rawName, rawStock, rawCode] = [row[columns.name], row[columns.stock], row[columns.code]];
    const [name, quantity, code, group, description, company, origin] = [
      rawName, rawStock, rawCode, row[columns.group],
      columns.description === columns.name ? '' : row[columns.description], row[columns.company], row[columns.origin],
    ].map((value) => String(value ?? '').trim());
    const rawExpiration = row[columns.expiration];
    const purchasePrice = inventoryPurchasePrice(row[columns.price]);
    if (!name && !quantity && !code && !group && !description && !company && !origin && rawExpiration == null && purchasePrice === null) continue;

    const rowLabel = `Fila ${index + 1}`;
    if (typeof rawName !== 'string' || !name) throw new Error(`${rowLabel}: escribe el nombre del producto.`);
    if (company && stockName(company) !== stockName(companyName)) {
      throw new Error(`${rowLabel}: la empresa debe coincidir con «${companyName}».`);
    }
    const expiration = inventoryExpiration(rawExpiration);
    if (expiration === null) throw new Error(`${rowLabel}: ingresa una fecha de vencimiento válida (DD/MM/AAAA).`);
    if (Number.isNaN(purchasePrice)) throw new Error(`${rowLabel}: el precio de compra debe ser un número entero mayor o igual a cero.`);
    if (origin.length > 160) throw new Error(`${rowLabel}: el origen debe tener como máximo 160 caracteres.`);
    const stock = Number(quantity);
    if (!/^\d+$/.test(quantity) || !Number.isSafeInteger(stock)) {
      throw new Error(`${rowLabel}: el stock debe ser un número entero mayor o igual a cero.`);
    }
    if (code && typeof rawCode !== 'string'
      && (typeof rawCode !== 'number' || !Number.isSafeInteger(rawCode) || rawCode < 0 || code.length > 15)) {
      throw new Error(`${rowLabel}: guarda el código de barras como texto en Excel.`);
    }

    const keys = code ? codes : withoutCode;
    const key = code ? barcodeKey(code) : stockName(name);
    if (keys.has(key)) {
      throw new Error(`${rowLabel}: el ${code ? 'código de barras' : 'nombre del producto sin código'} está repetido.`);
    }
    keys.add(key);
    products.push({ code, name, stock, group, description, expiration,
      ...(purchasePrice !== null && { purchasePrice }), ...(origin && { origin }) });
  }
  if (!products.length) throw new Error('El archivo tiene encabezados, pero no contiene productos.');
  return products;
}

export function hasStockImport(inventory) {
  // Earlier Excel imports had a start number for the inventory, while manual entries had one per product.
  return Boolean(inventory?.initialImportAt || inventory?.products.some((item) => item.fromNumber == null));
}

export function inventoryKey({ code, name }) {
  return code ? `code:${barcodeKey(code)}` : `name:${stockName(name)}`;
}

export function inventoryMatcher(products) {
  const keys = new Map();
  const names = new Map();
  for (const item of products) {
    keys.set(inventoryKey(item), item);
    const key = stockName(item.name);
    if (!names.has(key)) names.set(key, []);
    names.get(key).push(item);
  }
  return (line, sequence = Infinity) => {
    const exact = keys.get(line.stockItemKey) ?? (line.code ? keys.get(inventoryKey(line)) : undefined);
    if (exact && (exact.fromNumber ?? 0) <= sequence) return exact;
    const matches = names.get(stockName(line.name))?.filter((item) => (item.fromNumber ?? 0) <= sequence);
    const sameName = matches?.length === 1 ? matches[0] : null;
    return sameName && (!line.code || !sameName.code) ? sameName : null;
  };
}

export function inventorySales(inventory, invoices, companyId) {
  const products = inventory.products.map((item) => ({ ...item, sold: 0 }));
  const match = inventoryMatcher(products);

  const outside = new Map();
  for (const invoice of invoices) {
    if (companyIdFor(invoice) !== companyId) continue;
    const sequence = invoiceSequence(invoice);
    const withinStockPeriod = sequence >= inventory.fromNumber;
    for (const line of invoice.lines) {
      const item = withinStockPeriod ? match(line, sequence) : null;
      const fromStock = stockQuantity(line);
      const ordered = line.catalogOrderQuantity ?? 0;
      if (item) item.sold += fromStock;
      const untracked = !withinStockPeriod || item ? ordered : line.quantity;
      if (!untracked) continue;

      const key = inventoryKey(line);
      if (!outside.has(key)) outside.set(key, { code: line.code, name: line.name, sold: 0, ordered: 0 });
      const entry = outside.get(key);
      entry.sold += untracked;
      entry.ordered += ordered;
    }
  }

  return { products, outside: Array.from(outside.values()) };
}

export function reserveStock(inventory, invoices, companyId, products) {
  const { products: items } = inventorySales(inventory, invoices, companyId);
  const match = inventoryMatcher(items);
  for (const product of products) {
    const item = match(product);
    if (item) item.sold += stockQuantity(product);
  }
  return { items, match };
}
