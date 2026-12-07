const storageKey = 'codigo-de-barras.clientes.v1';
const fields = ['customerName', 'customerPhone', 'customerAddress', 'customerNotes'];

export function customerKey(customer) {
  return customer.customerId ? `id:${customer.customerId}` : JSON.stringify([
    customer.customerName, customer.customerPhone || '', customer.customerAddress || '', customer.customerNotes || '',
  ]);
}

export function readCustomers() {
  try {
    const customers = JSON.parse(localStorage.getItem(storageKey) ?? '[]');
    return Array.isArray(customers) ? customers.filter((customer) => customer?.customerName) : [];
  } catch {
    return [];
  }
}

function normalize(value) {
  return value.normalize('NFD').replace(/\p{Diacritic}/gu, '').toLocaleLowerCase('es-CO');
}

function matches(customer, query) {
  const text = [customer.customerName, customer.customerPhone, customer.customerAddress].filter(Boolean).join(' ');
  if (normalize(text).includes(normalize(query))) return true;
  const phone = query.replace(/\D/g, '');
  return phone && /^[+\d\s()-]+$/.test(query) && customer.customerPhone?.replace(/\D/g, '').includes(phone);
}

function textElement(tag, text) {
  const element = document.createElement(tag);
  element.textContent = text;
  return element;
}

export function setupCustomers(onSelection) {
  const get = (id) => document.getElementById(id);
  const dialog = get('customer-dialog');
  const form = get('customer-form');
  const feedback = get('customer-feedback');
  const search = get('customer-search');
  const results = get('customer-results');
  const status = get('customer-search-status');
  const summary = get('invoice-selected-client');
  let selected = null;

  function renderResults() {
    const query = search.value.trim();
    const customers = readCustomers();
    const found = customers.filter((customer) => matches(customer, query));
    if (selected && !query) {
      results.replaceChildren();
      status.textContent = '';
      return;
    }

    const rows = found.slice(0, 8).map((customer) => {
      const details = [customer.customerPhone, customer.customerAddress].filter(Boolean).join(' · ');
      const button = textElement('button', customer.customerName);
      button.type = 'button';
      button.className = 'button button-outline customer-choice';
      if (details) button.append(textElement('span', details));
      button.addEventListener('click', () => select(customer));
      const row = document.createElement('li');
      row.append(button);
      return row;
    });
    results.replaceChildren(...rows);
    status.textContent = rows.length ? '' : customers.length
      ? 'No hay clientes que coincidan con la búsqueda.'
      : 'Aún no hay clientes guardados.';
  }

  function select(customer) {
    selected = customer;
    search.value = '';
    summary.replaceChildren(textElement('strong', customer.customerName));
    const details = [customer.customerPhone, customer.customerAddress].filter(Boolean).join(' · ');
    if (details) summary.append(textElement('p', details));
    if (customer.customerNotes) summary.append(textElement('p', customer.customerNotes));
    summary.hidden = false;
    renderResults();
    onSelection(customer);
    search.focus();
  }

  search.addEventListener('input', renderResults);
  search.addEventListener('keydown', (event) => {
    if (event.key === 'Enter') event.preventDefault();
  });

  get('create-customer').addEventListener('click', () => {
    form.reset();
    feedback.textContent = '';
    dialog.showModal();
    form.elements.customerName.focus();
  });

  form.addEventListener('submit', (event) => {
    event.preventDefault();
    const data = new FormData(form);
    const customer = Object.fromEntries(fields.map((field) => [field, data.get(field).trim()]));
    if (!customer.customerName) {
      feedback.textContent = 'Escribe el nombre del cliente.';
      form.elements.customerName.focus();
      return;
    }
    try {
      customer.customerId = crypto.randomUUID();
      localStorage.setItem(storageKey, JSON.stringify([customer, ...readCustomers()]));
    } catch {
      feedback.textContent = 'El navegador no pudo guardar el cliente. Revisa el almacenamiento local.';
      return;
    }
    dialog.close();
    select(customer);
  });

  return (customer = null) => {
    selected = null;
    search.value = '';
    summary.replaceChildren();
    summary.hidden = true;
    if (customer) select(customer);
    else renderResults();
  };
}
