import {
  ArrowUpRight, Barcode, Camera, CircleAlert, ClipboardList, Database, Download, HardDrive,
  Layers, ListChecks, Package, PackageOpen, Pencil, Plus, ScanBarcode, ScanLine, Search, Trash2,
  X, createIcons,
} from 'lucide';
import { exportProducts, findProduct, loadProducts, maxQuantity, sameCode, saveProducts } from './products.js';
import './style.css';

const icons = {
  ArrowUpRight, Barcode, Camera, CircleAlert, ClipboardList, Database, Download, HardDrive,
  Layers, ListChecks, Package, PackageOpen, Pencil, Plus, ScanBarcode, ScanLine, Search, Trash2, X,
};
const get = (id) => document.getElementById(id);
const preview = get('preview-dialog');
const editor = get('editor-dialog');
const deleteDialog = get('delete-dialog');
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
let editing = null;
let deleting = null;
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
  products = loadProducts();
  if (!Array.isArray(products)) throw new Error('Invalid product list');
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

function fillProductList(container, reviewing) {
  if (!products.length) {
    const empty = element('div', 'empty');
    empty.append(
      element('span', 'empty-icon', icon('package-open')),
      element('h3', '', 'Aún no hay productos'),
      element('p', '', reviewing ? 'Usa Agregar producto para continuar.' : 'Escanea un código o agrega tu primer producto.'),
    );
    container.replaceChildren(empty);
    return;
  }

  const list = element('ul', 'product-list');
  for (const product of products) {
    const name = product.name || 'Producto sin nombre';
    const info = element('div');
    const details = element('p', 'product-details', element('span', 'product-code', product.code));
    const extra = [product.brand, product.size].filter(Boolean).join(' · ');
    if (extra) details.append(` · ${extra}`);
    info.append(element('strong', 'product-name', name), details);
    if (reviewing && product.notes) info.append(element('p', 'product-notes', product.notes));

    const actions = element('div', 'product-actions', element('span', 'quantity', `× ${formatNumber.format(product.quantity)}`));
    const editLabel = product.name ? `Editar ${name}` : `Completar datos de ${product.code}`;
    actions.append(actionIcon('pencil', editLabel, () => openEditor(product)));
    if (reviewing) {
      actions.append(actionIcon('trash-2', `Eliminar ${product.name || product.code}`, () => {
        deleting = product;
        get('delete-description').textContent = `¿Eliminar «${product.name || product.code}» y todas sus unidades del registro?`;
        deleteDialog.showModal();
      }, 'remove-button'));
    }

    const row = element('li', 'product-row');
    row.append(info, actions);
    list.append(row);
  }
  container.replaceChildren(list);
}

function render() {
  const count = formatNumber.format(products.length);
  get('preview-count').textContent = count;
  get('product-count').textContent = count;
  get('unit-count').textContent = formatNumber.format(products.reduce((total, item) => total + item.quantity, 0));
  get('pending-count').textContent = formatNumber.format(products.filter((item) => !item.name).length);
  exportButton.disabled = exporting || !products.length;
  fillProductList(get('session-content'), false);
  fillProductList(get('preview-content'), true);
  createIcons({ icons });
}

function persist() {
  try {
    saveProducts(products);
    updateStorageStatus(true);
  } catch {
    updateStorageStatus(false);
  }
  render();
}

async function registerCode(code) {
  const existing = products.find((product) => sameCode(product.code, code));
  if (existing) {
    if (existing.quantity >= maxQuantity) {
      lookupFeedback.textContent = 'Este producto alcanzó la cantidad máxima permitida.';
      return;
    }
    existing.quantity += 1;
    persist();
    lookupFeedback.textContent = `${existing.name || code} · ${formatNumber.format(existing.quantity)} unidades.`;
    return;
  }

  lookupBusy = true;
  get('lookup-button').disabled = true;
  lookupFeedback.textContent = `Buscando ${code}…`;
  try {
    const result = await findProduct(code);
    const addedDuringLookup = products.find((product) => sameCode(product.code, code));
    if (addedDuringLookup) {
      await registerCode(code);
      return;
    }

    const product = { code, name: '', brand: '', size: '', quantity: 1, notes: '', ...result };
    products.unshift(product);
    persist();
    if (product.name) {
      lookupFeedback.textContent = `${product.name} · 1 unidad registrada.`;
    } else if (result.source === 'unavailable') {
      lookupFeedback.textContent = 'El catálogo no respondió. Guardamos el código para que completes sus datos.';
    } else {
      lookupFeedback.textContent = 'Guardamos el código sin nombre. Puedes completar sus datos con el botón de edición.';
    }
  } finally {
    lookupBusy = false;
    get('lookup-button').disabled = false;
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
  void registerCode(code);
});

function renderCamera() {
  const active = Boolean(capture?.stream);
  const opening = Boolean(capture && !active);
  camera.classList.toggle('active', active);
  video.hidden = !active;
  cameraButton.setAttribute('aria-pressed', String(active));
  cameraButton.querySelector('span').textContent = capture ? 'Detener cámara' : 'Activar cámara';
  get('camera-label').textContent = active ? 'Centra el código en el marco' : opening ? 'Abriendo cámara…' : 'Cámara desactivada';
}

function stopCamera() {
  const previous = capture;
  capture = null;
  previous?.controls?.stop();
  previous?.stream?.getTracks().forEach((track) => track.stop());
  video.srcObject = null;
  renderCamera();
}

cameraButton.addEventListener('click', async () => {
  if (capture) {
    stopCamera();
    return;
  }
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
    renderCamera();
    current.controls = await scanStream(stream, video, (code) => {
      if (capture !== current || lookupBusy || code.length > 80) return false;
      void registerCode(code);
      return true;
    });
    if (capture !== current) current.controls.stop();
  } catch (error) {
    if (capture !== current) return;
    stopCamera();
    lookupFeedback.textContent = error.name === 'NotAllowedError'
      ? 'Permite el acceso a la cámara desde el navegador o escribe el código.'
      : 'No se pudo iniciar la cámara. Revisa si está disponible o escribe el código.';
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
  editor.showModal();
  editorForm.elements[product ? 'name' : 'code'].focus();
}

for (const input of [editorForm.elements.code, editorForm.elements.name]) {
  input.addEventListener('input', () => input.setCustomValidity(''));
}
for (const button of document.querySelectorAll('[data-close]')) {
  button.addEventListener('click', () => button.closest('dialog').close());
}
get('session-add').addEventListener('click', () => openEditor());
get('preview-add').addEventListener('click', () => openEditor());
get('open-preview').addEventListener('click', () => {
  stopCamera();
  exportFeedback.textContent = '';
  preview.showModal();
});

editorForm.addEventListener('submit', (event) => {
  event.preventDefault();
  const data = new FormData(editorForm);
  const values = Object.fromEntries([...data].map(([key, value]) => [key, value.trim()]));
  const { code, name } = values;
  if (!code || products.some((product) => product !== editing && sameCode(product.code, code))) {
    editorForm.elements.code.setCustomValidity(code ? 'Este código ya está registrado. Edita ese producto para cambiar su cantidad.' : 'Escribe un código.');
    editorForm.elements.code.reportValidity();
    return;
  }
  if (!name) {
    editorForm.elements.name.setCustomValidity('Escribe el nombre del producto.');
    editorForm.elements.name.reportValidity();
    return;
  }

  const record = { ...values, quantity: Number(values.quantity) };
  if (editing) {
    const source = sameCode(editing.code, code) && editing.source === 'catalog' ? 'catalog' : 'manual';
    Object.assign(editing, record, { source });
  } else {
    products.unshift({ ...record, source: 'manual' });
  }
  editor.close();
  persist();
});

get('confirm-delete').addEventListener('click', () => {
  products = products.filter((product) => product !== deleting);
  deleteDialog.close();
  persist();
  get('preview-add').focus();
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

render();
renderCamera();
