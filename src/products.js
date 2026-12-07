const storageKey = 'codigo-de-barras.productos.v1';
export const maxQuantity = 999999999;

export function loadProducts() {
  return JSON.parse(localStorage.getItem(storageKey) ?? '[]');
}

export function saveProducts(products) {
  localStorage.setItem(storageKey, JSON.stringify(products));
}

export function sameCode(first, second) {
  function normalize(code) {
    // ZXing y los catálogos pueden representar un UPC-A como EAN-13 con cero inicial.
    return /^(\d{12}|0\d{12})$/.test(code) ? code.padStart(13, '0') : code;
  }
  return normalize(first) === normalize(second);
}

export async function findProduct(code) {
  if (!/^\d{8,14}$/.test(code)) return { source: 'manual' };

  const controller = new AbortController();
  const timeout = setTimeout(() => controller.abort(), 6500);
  const query = new URLSearchParams({
    fields: 'product_name_es,product_name,brands,quantity',
    app_name: 'Codigo de barras Metis',
    app_version: '1.0',
  });

  try {
    const response = await fetch(
      `https://world.openfoodfacts.org/api/v2/product/${encodeURIComponent(code)}.json?${query}`,
      { credentials: 'omit', signal: controller.signal },
    );
    if (response.status === 404) return { source: 'missing' };
    if (!response.ok) return { source: 'unavailable' };

    const { status, product } = await response.json();
    if (status !== 1 || !product) return { source: 'missing' };
    return {
      source: 'catalog',
      name: product.product_name_es?.trim() || product.product_name?.trim() || '',
      brand: product.brands?.trim() || '',
      size: product.quantity?.trim() || '',
    };
  } catch {
    return { source: 'unavailable' };
  } finally {
    clearTimeout(timeout);
  }
}

export async function exportProducts(products) {
  const { default: writeXlsxFile } = await import('write-excel-file/browser');
  const headers = ['Código de barras', 'Producto', 'Marca', 'Presentación', 'Cantidad', 'Notas', 'Fuente'];
  const rows = products.map(({ code, name, brand, size, quantity, notes, source }) => [
    code,
    name,
    brand,
    size,
    quantity,
    notes,
    source === 'catalog' ? 'Open Food Facts' : source === 'manual' ? 'Registro manual' : 'Sin datos de catálogo',
  ]);
  const headings = headers.map((value) => ({
    value,
    fontWeight: 'bold',
    backgroundColor: '#e8f2cf',
    color: '#22291d',
  }));
  const columns = [23, 35, 27, 19, 13, 45, 24].map((width) => ({ width }));
  const date = new Intl.DateTimeFormat('sv-SE', { timeZone: 'America/Bogota' }).format(new Date());
  await writeXlsxFile([headings, ...rows], { sheet: 'Productos', columns, stickyRowsCount: 1 })
    .toFile(`productos-${date}.xlsx`);
}
