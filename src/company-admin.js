import { companyOptions, httpsLink, readCompanies, saveCompany } from './companies.js';
import { loadRecords } from './records.js';

const companyFields = ['name', 'phone', 'payment', 'instagram', 'facebook', 'whatsapp', 'survey', 'slogan'];
async function readLogo(file) {
  const mimeTypes = ['image/jpeg', 'image/png', 'image/webp'];
  if (!mimeTypes.includes(file.type) || file.size > 8 * 1024 * 1024) {
    throw new Error('Usa una imagen PNG, JPG o WebP de hasta 8 MB.');
  }
  const url = URL.createObjectURL(file);
  try {
    const image = new Image();
    image.src = url;
    await image.decode();
    const scale = Math.min(1, 720 / Math.max(image.naturalWidth, image.naturalHeight));
    const canvas = document.createElement('canvas');
    canvas.width = Math.max(1, Math.round(image.naturalWidth * scale));
    canvas.height = Math.max(1, Math.round(image.naturalHeight * scale));
    const context = canvas.getContext('2d');
    context.fillStyle = '#fff';
    context.fillRect(0, 0, canvas.width, canvas.height);
    context.drawImage(image, 0, 0, canvas.width, canvas.height);
    return canvas.toDataURL('image/jpeg', 0.9);
  } finally {
    URL.revokeObjectURL(url);
  }
}

export function setupCompanyAdmin(stopCamera) {
  const get = (id) => document.getElementById(id);
  const dialog = get('company-dialog');
  const form = get('company-form');
  const picker = get('company-picker');
  const feedback = get('company-feedback');
  const fileInput = form.elements.logo;
  const logoPreview = get('company-logo-preview');
  const removeLogo = get('remove-company-logo');
  const saveButton = get('save-company');
  const newButton = get('new-company');
  const fields = get('company-settings');
  let companies = [];
  let draft = null;

  function showLogo(logo) {
    if (logo) logoPreview.src = logo;
    else logoPreview.removeAttribute('src');
    logoPreview.hidden = removeLogo.hidden = !logo;
  }

  function editCompany(company) {
    form.reset();
    draft = { id: company?.id ?? '', logo: company?.logo ?? '' };
    for (const field of companyFields) form.elements[field].value = company?.[field] ?? '';
    picker.value = draft.id;
    fileInput.disabled = removeLogo.disabled = saveButton.disabled = false;
    fields.hidden = saveButton.hidden = false;
    feedback.textContent = '';
    showLogo(draft.logo);
  }

  get('open-company').addEventListener('click', () => {
    stopCamera();
    try {
      companies = readCompanies(loadRecords());
      companyOptions(picker, companies, 'Selecciona para editar');
      picker.disabled = !companies.length;
      newButton.disabled = false;
      editCompany(companies[0]);
    } catch {
      companies = [];
      fields.hidden = saveButton.hidden = true;
      picker.disabled = newButton.disabled = true;
      feedback.textContent = 'El navegador no pudo leer las empresas guardadas.';
    }
    dialog.showModal();
  });

  picker.addEventListener('change', () => {
    const company = companies.find(({ id }) => id === picker.value);
    if (company) editCompany(company);
    else fields.hidden = saveButton.hidden = true;
  });
  newButton.addEventListener('click', () => {
    editCompany();
    form.elements.name.focus();
  });

  fileInput.addEventListener('change', async () => {
    const file = fileInput.files[0];
    if (!file) return;
    const editing = draft;
    fileInput.disabled = removeLogo.disabled = saveButton.disabled = true;
    feedback.textContent = '';
    try {
      const logo = await readLogo(file);
      if (editing !== draft) return;
      editing.logo = logo;
      showLogo(logo);
    } catch {
      if (editing === draft) feedback.textContent = 'No se pudo cargar el logo. Usa una imagen PNG, JPG o WebP de hasta 8 MB.';
    } finally {
      if (editing === draft) {
        fileInput.value = '';
        fileInput.disabled = removeLogo.disabled = saveButton.disabled = false;
      }
    }
  });

  removeLogo.addEventListener('click', () => {
    draft.logo = '';
    showLogo('');
  });

  form.addEventListener('submit', async (event) => {
    event.preventDefault();
    if (saveButton.disabled || saveButton.hidden) return;
    const values = Object.fromEntries(companyFields.map((field) => [field, form.elements[field].value.trim()]));
    if (!values.name || !values.phone || !values.payment || !values.slogan) {
      feedback.textContent = 'Completa el nombre, el teléfono, el medio de pago y el eslogan.';
      return;
    }
    for (const field of ['instagram', 'facebook', 'whatsapp', 'survey']) {
      if (values[field] && !httpsLink(values[field])) {
        feedback.textContent = 'Usa enlaces seguros que comiencen por https://.';
        form.elements[field].focus();
        return;
      }
    }
    picker.disabled = newButton.disabled = saveButton.disabled = true;
    try {
      await saveCompany({ ...values, ...draft }, loadRecords);
      dialog.close();
    } catch (error) {
      feedback.textContent = error.name === 'DuplicateCompany' ? error.message
        : 'El navegador no pudo guardar la empresa. Revisa el almacenamiento local.';
    } finally {
      newButton.disabled = saveButton.disabled = false;
      picker.disabled = !companies.length;
    }
  });
}
