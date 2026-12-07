import { companyIdFor } from './companies.js';
import { barcodeKey } from './products.js';
import { invoiceSequence } from './records.js';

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

export function inventorySales(inventory, invoices, companyId) {
  const products = inventory.products.map((item) => ({ ...item, sold: 0 }));
  const codes = new Map();
  const names = new Map();
  for (const item of products) {
    if (item.code) codes.set(barcodeKey(item.code), item);
    const key = stockName(item.name);
    names.set(key, names.has(key) ? null : item);
  }

  const outside = new Map();
  for (const invoice of invoices) {
    if (companyIdFor(invoice) !== companyId || invoiceSequence(invoice) < inventory.fromNumber) continue;
    for (const { name, code = '', quantity } of invoice.lines) {
      const sameName = names.get(stockName(name));
      const item = code ? codes.get(barcodeKey(code)) ?? (sameName && !sameName.code ? sameName : null) : sameName;
      if (item) {
        item.sold += quantity;
        continue;
      }
      const key = code ? `code:${barcodeKey(code)}` : `name:${stockName(name)}`;
      if (!outside.has(key)) outside.set(key, { code, name, sold: 0 });
      outside.get(key).sold += quantity;
    }
  }

  return { products, outside: Array.from(outside.values()) };
}
