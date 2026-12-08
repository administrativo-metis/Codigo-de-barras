import { companyIdFor, invoiceSequence } from './companies.js';
import { barcodeKey } from './products.js';
import { stockQuantity } from './order-origin.js';

const codeHeaders = ['codigo de barras', 'codigo', 'ean', 'upc'];
const nameHeaders = ['producto', 'nombre', 'nombre producto', 'nombre del producto', 'descripcion'];
const stockHeaders = ['stock', 'stock inicial', 'stock disponible', 'stock actual', 'existencias', 'existencia', 'cantidad', 'cantidad disponible', 'unidades'];

export function stockName(value) {
  return String(value ?? '').normalize('NFD').replace(/\p{Diacritic}/gu, '').toLocaleLowerCase('es-CO')
    .trim().replace(/\s+/g, ' ');
}

export async function readInventoryWorkbook(file) {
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
      const name = headers.findIndex((column) => nameHeaders.includes(column));
      const stock = headers.findIndex((column) => stockHeaders.includes(column));
      if (name === -1 || stock === -1) continue;

      const code = headers.findIndex((column) => codeHeaders.includes(column));
      const products = stockRows(data, index + 1, { name, stock, code });
      return { sheet, products };
    }
  }
  throw new Error('No encontramos las columnas Producto y Stock. Puedes usar la plantilla.');
}

function stockRows(data, start, columns) {
  const products = [];
  const codes = new Set();
  const withoutCode = new Set();
  for (let index = start; index < data.length; index++) {
    const row = data[index];
    const [rawName, rawStock, rawCode] = [row[columns.name], row[columns.stock], row[columns.code]];
    const [name, quantity, code] = [rawName, rawStock, rawCode].map((value) => String(value ?? '').trim());
    if (!name && !quantity && !code) continue;

    const rowLabel = `Fila ${index + 1}`;
    if (typeof rawName !== 'string' || !name) throw new Error(`${rowLabel}: escribe el nombre del producto.`);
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
    products.push({ code, name, stock });
  }
  if (!products.length) throw new Error('El archivo tiene encabezados, pero no contiene productos.');
  return products;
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
    if (sequence < inventory.fromNumber) continue;
    for (const line of invoice.lines) {
      const item = match(line, sequence);
      const fromStock = stockQuantity(line);
      const ordered = line.catalogOrderQuantity ?? 0;
      if (item) item.sold += fromStock;
      const untracked = item ? ordered : line.quantity;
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
