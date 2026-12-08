import {
  ArrowUpRight, Barcode, Boxes, Camera, CircleAlert, ClipboardList, Database, Download, FolderOpen, HardDrive,
  Layers, Menu, Package, PackageOpen, Pencil, Plus, ReceiptText, ScanBarcode, ScanLine, Search, Settings, Trash2, Users,
  Wallet, X, createIcons,
} from 'lucide';
import { exportProducts, findProduct, maxQuantity, sameCode } from './products.js';
import { setupInvoice } from './invoice.js';
import { setupCustomerDirectory } from './customer-directory.js';
import { setupAccounts } from './accounts.js';
import { setupInventory } from './inventory.js';
import { inventoryKey, stockName } from './inventory-data.js';
import { stockQuantity } from './order-origin.js';
import { setupStockPicker } from './stock-picker.js';
import { loadRecords, recordsKey, saveProducts } from './records.js';
import './style.css';

const icons = {
  ArrowUpRight, Barcode, Boxes, Camera, CircleAlert, ClipboardList, Database, Download, FolderOpen, HardDrive,
  Layers, Menu, Package, PackageOpen, Pencil, Plus, ReceiptText, ScanBarcode, ScanLine, Search, Settings, Trash2, Users, Wallet, X,
};
const get = (id) => document.getElementById(id);
const editor = get('editor-dialog');
const deleteDialog = get('delete-dialog');
const deleteProducts = get('delete-products');
const cancelProductSelection = get('cancel-product-selection');
const scanDialog = get('scan-dialog');
const scanForm = get('scan-form');
const scanQuantity = scanForm.elements.quantity;
const editorForm = get('editor-form');
const lookupCode = get('lookup-code');
const lookupFeedback = get('lookup-feedback');
const exportButton = get('export-button');
const exportFeedback = get('export-feedback');
const camera = get('camera');
const video = get('video');
const cameraButton = get('camera-button');
const formatNumber = new Intl.NumberFormat('es-CO');

let products = [];
let savedProducts = [];
let savingProducts = false;
let editing = null;
let selectingProducts = false;
const selectedProducts = new Set();
let scannedProduct = null;
let lookupBusy = false;
let exporting = false;
let capture = null;

function updateStorageStatus(available) {
  const status = get('storage-status');
  status.classList.toggle('unavailable', !available);
  status.replaceChildren(
    icon(available ? 'hard-drive' : 'circle-alert'),
    available ? 'Guardado en este dispositivo' : 'Guardado local no disponible',
  );
}

try {
  products = loadRecords().products;
  if (!Array.isArray(products)) throw new Error('Invalid product list');
  savedProducts = products.map((product) => ({ ...product }));
} catch {
  products = [];
  updateStorageStatus(false);
}

function element(tag, className, content) {
  const node = document.createElement(tag);
  if (className) node.className = className;
  if (content !== undefined) node.append(content);
  return node;
}

function icon(name) {
  const node = document.createElement('i');
  node.dataset.lucide = name;
  node.setAttribute('aria-hidden', 'true');
  return node;
}

function actionIcon(name, label, handler, className = '') {
  const button = element('button', `icon-button ${className}`, icon(name));
  button.type = 'button';
  button.title = label;
  button.setAttribute('aria-label', label);
  button.addEventListener('click', handler);
  return button;
}

function renderSelection() {
  deleteProducts.disabled = selectingProducts ? !selectedProducts.size : !products.length;
  deleteProducts.querySelector('span').textContent = selectingProducts
    ? `Eliminar seleccionados (${formatNumber.format(selectedProducts.size)})` : 'Eliminar productos';
  cancelProductSelection.hidden = !selectingProducts;
  get('selection-hint').hidden = !selectingProducts;
}

function fillProductList(container) {
  if (!products.length) {
    const empty = element('div', 'empty');
    empty.append(
      element('span', 'empty-icon', icon('package-open')),
      element('h3', '', 'Aún no hay productos'),
      element('p', '', 'Escanea un código o agrega tu primer producto.'),
    );
    container.replaceChildren(empty);
    return;
  }

  const list = element('ul', 'product-list');
  for (const product of products) {
    const name = product.name || 'Producto sin nombre';
    const info = element('div');
    const code = product.code ? element('span', 'product-code', product.code) : 'Sin código de barras';
    const details = element('p', 'product-details', code);
    const extra = [product.brand, product.size].filter(Boolean).join(' · ');
    if (extra) details.append(` · ${extra}`);
    info.append(element('strong', 'product-name', name), details);
    if (product.catalogOrderQuantity || product.stockCompanyId || product.requireStock) {
      const origins = [];
      const fromStock = stockQuantity(product);
      if (fromStock && (product.stockCompanyId || product.requireStock)) origins.push(`${formatNumber.format(fromStock)} de stock`);
      if (product.catalogOrderQuantity) origins.push(`${formatNumber.format(product.catalogOrderQuantity)} por encargo`);
      info.append(element('p', 'product-details', origins.join(' · ')));
    }
    if (product.notes) info.append(element('p', 'product-notes', product.notes));

    const actions = element('div', 'product-actions', element('span', 'quantity', `× ${formatNumber.format(product.quantity)}`));
    const editLabel = product.name ? `Editar ${name}` : `Completar datos de ${product.code}`;
    actions.append(actionIcon('pencil', editLabel, () => openEditor(product)));
    const row = element('li', 'product-row');
    if (selectingProducts) {
      row.classList.add('selectable-product');
      const checkbox = document.createElement('input');
      checkbox.type = 'checkbox';
      checkbox.checked = selectedProducts.has(product);
      checkbox.setAttribute('aria-label', `Seleccionar ${product.name || product.code}`);
      checkbox.addEventListener('change', () => {
        if (checkbox.checked) selectedProducts.add(product);
        else selectedProducts.delete(product);
        renderSelection();
      });
      row.append(checkbox);
    }
    row.append(info, actions);
    list.append(row);
  }
  container.replaceChildren(list);
}

function render() {
  const count = formatNumber.format(products.length);
  get('product-count').textContent = count;
  get('unit-count').textContent = formatNumber.format(products.reduce((total, item) => total + item.quantity, 0));
  get('pending-count').textContent = formatNumber.format(products.filter((item) => !item.name).length);
  exportButton.disabled = exporting || !products.length;
  get('open-invoice').disabled = !products.length;
  fillProductList(get('session-content'));
  renderSelection();
  createIcons({ icons });
}

async function persist() {
  savingProducts = true;
  const nextProducts = products.map((product) => ({ ...product }));
  try {
    await saveProducts(nextProducts, savedProducts);
    savedProducts = nextProducts;
    updateStorageStatus(true);
  } catch (error) {
    if (error.name === 'ProductsChanged') {
      replaceProducts(loadRecords().products);
      exportFeedback.textContent = 'El listado cambió en otra pestaña. Revisa el registro y repite el cambio.';
      return false;
    } else {
      updateStorageStatus(false);
    }
  } finally {
    savingProducts = false;
    render();
  }
  return true;
}

function registeredProduct(code) {
  return products.find((product) => sameCode(product.code, code));
}

function reviewScan(product) {
  scannedProduct = product;
  const existing = registeredProduct(product.code);
  const remaining = maxQuantity - (existing?.quantity ?? 0);
  get('scan-name').textContent = product.name || 'Producto sin nombre';
  get('scan-code').textContent = product.code;
  for (const field of ['brand', 'size']) {
    get(`scan-${field}`).textContent = product[field];
    get(`scan-${field}-row`).hidden = !product[field];
  }
  get('scan-details').textContent = product.name ? '' : product.source === 'unavailable'
    ? 'El catálogo no respondió. Si agregas el código, podrás completar los datos en Productos registrados.'
    : 'Puedes agregar el código y completar los datos en Productos registrados.';
  get('scan-limit').textContent = remaining <= 0 ? 'Este producto alcanzó la cantidad máxima permitida.' : '';
  scanQuantity.value = '1';
  scanForm.elements.origin.value = 'stock';
  scanQuantity.max = remaining;
  scanQuantity.disabled = remaining <= 0;
  get('scan-add').disabled = remaining <= 0;
  scanDialog.showModal();
}

async function reviewCode(code) {
  stopCamera();
  const existing = registeredProduct(code);
  if (existing) {
    lookupFeedback.textContent = '';
    reviewScan(existing);
    return;
  }
  let stockItems = [];
  try {
    stockItems = Object.values(loadRecords().inventories ?? {}).flatMap((inventory) => (
      inventory.products.filter((item) => sameCode(item.code, code))
    ));
  } catch {
    updateStorageStatus(false);
  }
  const localItem = stockItems[0];
  if (localItem && stockItems.every((item) => stockName(item.name) === stockName(localItem.name))) {
    lookupFeedback.textContent = '';
    reviewScan({ code, name: localItem.name, brand: '', size: '', notes: '' });
    return;
  }
  lookupBusy = true;
  get('lookup-button').disabled = true;
  cameraButton.disabled = true;
  lookupFeedback.textContent = `Buscando ${code}…`;
  try {
    const result = await findProduct(code);
    lookupFeedback.textContent = '';
    if (document.querySelector('dialog[open]')) return;
    reviewScan(registeredProduct(code) ?? { code, name: '', brand: '', size: '', notes: '', ...result });
  } finally {
    lookupBusy = false;
    get('lookup-button').disabled = false;
    cameraButton.disabled = false;
  }
}

get('lookup-form').addEventListener('submit', (event) => {
  event.preventDefault();
  const code = lookupCode.value.trim();
  if (lookupBusy) return;
  if (!code) {
    lookupFeedback.textContent = 'Escribe un código de barras.';
    return;
  }
  lookupCode.value = '';
  void reviewCode(code);
});

scanForm.addEventListener('submit', async (event) => {
  event.preventDefault();
  if (!scannedProduct || savingProducts) return;

  const quantity = scanQuantity.valueAsNumber;
  const existing = registeredProduct(scannedProduct.code);
  const total = (existing?.quantity ?? 0) + quantity;
  if (!Number.isInteger(quantity) || quantity < 1 || total > maxQuantity) return;

  const ordered = scanForm.elements.origin.value === 'catalog-order' ? quantity : 0;
  const requireStock = ordered === 0;
  if (existing) {
    existing.quantity = total;
    existing.catalogOrderQuantity = (existing.catalogOrderQuantity ?? 0) + ordered;
    if (requireStock) existing.requireStock = true;
  } else {
    products.unshift({ ...scannedProduct, quantity, catalogOrderQuantity: ordered, requireStock });
  }
  const name = scannedProduct.name || scannedProduct.code;
  scannedProduct = null;
  const saved = await persist();
  scanDialog.close();
  if (!saved) return;
  const units = quantity === 1 ? '1 unidad agregada' : `${formatNumber.format(quantity)} unidades agregadas`;
  lookupFeedback.textContent = `${name} · ${units}.`;
});

scanDialog.addEventListener('cancel', () => {
  scannedProduct = null;
});

get('scan-next').addEventListener('click', () => {
  const ignoredCode = scannedProduct?.code;
  scannedProduct = null;
  scanDialog.close();
  void startCamera(ignoredCode);
});

function renderCamera() {
  const active = Boolean(capture?.stream);
  const scanning = Boolean(capture?.controls);
  camera.classList.toggle('active', active);
  camera.classList.toggle('scanning', scanning);
  video.hidden = !active;
  cameraButton.setAttribute('aria-pressed', String(active));
  cameraButton.querySelector('span').textContent = capture ? 'Detener cámara' : 'Activar cámara';
  const label = get('camera-label');
  if (scanning) label.textContent = 'Buscando código de barras…';
  else if (capture) label.textContent = 'Abriendo cámara…';
  else label.textContent = 'Cámara desactivada';
}

function stopCamera() {
  const previous = capture;
  capture = null;
  previous?.controls?.stop();
  previous?.stream?.getTracks().forEach((track) => track.stop());
  video.srcObject = null;
  renderCamera();
}

async function startCamera(ignoredCode) {
  if (capture || lookupBusy) return;
  if (!navigator.mediaDevices?.getUserMedia) {
    lookupFeedback.textContent = 'La cámara requiere un navegador compatible y una conexión HTTPS. Puedes escribir el código.';
    return;
  }

  const current = {};
  capture = current;
  lookupFeedback.textContent = '';
  renderCamera();
  try {
    const { scanStream } = await import('./scanner.js');
    if (capture !== current) return;
    const stream = await navigator.mediaDevices.getUserMedia({
      audio: false,
      video: { facingMode: { ideal: 'environment' }, width: { ideal: 1280 }, height: { ideal: 720 } },
    });
    if (capture !== current) {
      stream.getTracks().forEach((track) => track.stop());
      return;
    }
    current.stream = stream;
    for (const track of stream.getVideoTracks()) {
      track.addEventListener('ended', () => {
        if (capture !== current) return;
        stopCamera();
        lookupFeedback.textContent = 'La cámara se desconectó. Puedes activarla de nuevo o escribir el código.';
      }, { once: true });
    }
    renderCamera();
    current.controls = await scanStream(stream, video, (code) => {
      if (capture !== current || code.length > 80) return;
      void reviewCode(code);
    }, ignoredCode);
    if (capture === current) renderCamera();
    else current.controls.stop();
  } catch (error) {
    if (capture !== current) return;
    stopCamera();
    lookupFeedback.textContent = error.name === 'NotAllowedError'
      ? 'Permite el acceso a la cámara desde el navegador o escribe el código.'
      : 'No se pudo iniciar la cámara. Revisa si está disponible o escribe el código.';
  }
}

cameraButton.addEventListener('click', () => {
  if (capture) {
    stopCamera();
  } else {
    void startCamera();
  }
});

window.addEventListener('pagehide', stopCamera);

function openEditor(product = null) {
  stopCamera();
  editing = product;
  get('editor-title').textContent = product ? 'Editar producto' : 'Agregar producto';
  for (const key of ['code', 'name', 'brand', 'size', 'notes']) {
    editorForm.elements[key].value = product?.[key] ?? '';
    editorForm.elements[key].setCustomValidity('');
  }
  editorForm.elements.quantity.value = product?.quantity ?? 1;
  editorForm.elements.catalogOrderQuantity.value = product?.catalogOrderQuantity || '';
  editorForm.elements.catalogOrderQuantity.max = editorForm.elements.quantity.value;
  get('open-stock-picker').hidden = Boolean(product);
  editor.showModal();
  editorForm.elements.name.focus();
}

for (const input of [editorForm.elements.code, editorForm.elements.name]) {
  input.addEventListener('input', () => input.setCustomValidity(''));
}
editorForm.elements.quantity.addEventListener('input', () => {
  editorForm.elements.catalogOrderQuantity.max = editorForm.elements.quantity.value || '0';
});
for (const button of document.querySelectorAll('[data-close]')) {
  button.addEventListener('click', () => button.closest('dialog').close());
}
get('session-add').addEventListener('click', () => openEditor());
deleteProducts.addEventListener('click', () => {
  if (!selectingProducts) {
    stopCamera();
    selectingProducts = true;
    render();
    get('session-content').querySelector('input[type=checkbox]')?.focus();
    return;
  }
  if (!selectedProducts.size) return;
  const [first] = selectedProducts;
  get('delete-description').textContent = selectedProducts.size === 1
    ? `¿Eliminar «${first.name || first.code}» y todas sus unidades del registro?`
    : `¿Eliminar ${formatNumber.format(selectedProducts.size)} productos y todas sus unidades del registro?`;
  deleteDialog.showModal();
});
cancelProductSelection.addEventListener('click', () => {
  selectingProducts = false;
  selectedProducts.clear();
  render();
  deleteProducts.focus();
});

editorForm.addEventListener('submit', async (event) => {
  event.preventDefault();
  if (savingProducts) return;
  const data = new FormData(editorForm);
  const values = Object.fromEntries([...data].map(([key, value]) => [key, value.trim()]));
  const { code, name } = values;
  if (code && products.some((product) => product !== editing && sameCode(product.code, code))) {
    editorForm.elements.code.setCustomValidity('Este código ya está registrado. Edita ese producto para cambiar su cantidad.');
    editorForm.elements.code.reportValidity();
    return;
  }
  if (!name) {
    editorForm.elements.name.setCustomValidity('Escribe el nombre del producto.');
    editorForm.elements.name.reportValidity();
    return;
  }

  const record = {
    ...values,
    quantity: Number(values.quantity),
    catalogOrderQuantity: Number(values.catalogOrderQuantity),
  };
  if (!code && !editing?.id) record.id = crypto.randomUUID();
  if (editing) {
    if (editing.stockItemKey && inventoryKey(editing) !== inventoryKey(record)) {
      delete editing.stockCompanyId;
      delete editing.stockItemKey;
    }
    const source = sameCode(editing.code, code) && editing.source === 'catalog' ? 'catalog' : 'manual';
    Object.assign(editing, record, { source });
  } else {
    products.unshift({ ...record, source: 'manual' });
  }
  await persist();
  editor.close();
});

async function addStockProduct(item, count, companyId) {
  if (savingProducts) return false;
  const key = inventoryKey(item);
  const existing = item.code ? registeredProduct(item.code) : products.find((product) => (
    product.stockItemKey === key || (!product.code && stockName(product.name) === stockName(item.name))
  ));
  const quantity = (existing?.quantity ?? 0) + count;
  if (quantity > maxQuantity) return false;
  if (existing?.stockItemKey && stockQuantity(existing) > 0
    && (existing.stockItemKey !== key || existing.stockCompanyId !== companyId)) return false;

  const stock = { stockItemKey: key, stockCompanyId: companyId };
  if (existing) Object.assign(existing, stock, { quantity, name: existing.name || item.name });
  else products.unshift({
    code: item.code,
    name: item.name,
    quantity,
    source: 'manual',
    ...(!item.code && { id: crypto.randomUUID() }),
    ...stock,
  });
  return persist();
}

get('confirm-delete').addEventListener('click', async () => {
  if (savingProducts) return;
  products = products.filter((product) => !selectedProducts.has(product));
  selectingProducts = false;
  selectedProducts.clear();
  await persist();
  deleteDialog.close();
  (products.length ? deleteProducts : get('session-add')).focus();
});

exportButton.addEventListener('click', async () => {
  if (exporting || !products.length) return;
  exporting = true;
  exportButton.disabled = true;
  exportFeedback.textContent = 'Preparando el archivo…';
  try {
    await exportProducts(products.map((product) => ({ ...product })));
    exportFeedback.textContent = 'Archivo Excel generado.';
  } catch {
    exportFeedback.textContent = 'No se pudo generar el archivo. Inténtalo de nuevo.';
  } finally {
    exporting = false;
    exportButton.disabled = !products.length;
  }
});

function replaceProducts(nextProducts) {
  products = nextProducts;
  savedProducts = nextProducts.map((product) => ({ ...product }));
  selectingProducts = false;
  selectedProducts.clear();
  render();
}

window.addEventListener('storage', (event) => {
  if (event.key !== recordsKey) return;
  try {
    const saved = loadRecords().products;
    if (JSON.stringify(products) !== JSON.stringify(saved)) replaceProducts(saved);
  } catch {
    updateStorageStatus(false);
  }
});

setupInvoice({ getProducts: () => products, replaceProducts, stopCamera });
setupCustomerDirectory();
setupAccounts();
setupInventory();
setupStockPicker({ getProducts: () => products, addStockProduct, editor });

const menu = get('main-menu');
const menuButton = get('open-menu');
menuButton.addEventListener('click', () => {
  stopCamera();
  menu.showModal();
  menuButton.setAttribute('aria-expanded', 'true');
});
menu.addEventListener('close', () => menuButton.setAttribute('aria-expanded', 'false'));
menu.querySelector('nav').addEventListener('click', (event) => {
  if (event.target.closest('button')) menu.close();
}, { capture: true });
menu.addEventListener('click', (event) => {
  if (event.target === menu && event.clientX < menu.getBoundingClientRect().left) menu.close();
});

render();
renderCamera();
