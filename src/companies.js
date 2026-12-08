const companiesKey = 'codigo-de-barras.empresas.v1';
const legacyKey = 'codigo-de-barras.empresa.v1';
export const legacyCompanyId = 'empresa-original';

export function httpsLink(value) {
  try {
    const url = new URL(value);
    return url.protocol === 'https:' && !url.username && !url.password ? url.href : '';
  } catch {
    return '';
  }
}

function validCompany(company) {
  return company?.name && company.phone && company.payment && company.slogan && httpsLink(company.survey);
}

export function companyIdFor(entry) {
  return entry.companyId ?? legacyCompanyId;
}

export function invoiceSequence(invoice) {
  return Number(/^FAC-(\d+)$/.exec(invoice.number)?.[1] ?? 0);
}

export function readCompanies(records) {
  if (Array.isArray(records.companies)) return records.companies.filter(validCompany);
  const saved = localStorage.getItem(companiesKey);
  if (saved !== null) return JSON.parse(saved).filter(validCompany);

  let original;
  try {
    original = JSON.parse(localStorage.getItem(legacyKey) ?? 'null');
  } catch {
    original = null;
  }
  if (validCompany(original)) return [{ ...original, id: legacyCompanyId }];
  const invoice = records.invoices.find((entry) => companyIdFor(entry) === legacyCompanyId && validCompany(entry.business));
  if (!invoice) return [];
  return [{ ...invoice.business, logo: records.logos?.[invoice.logoIndex] ?? '', id: legacyCompanyId }];
}

export function companyOptions(select, companies, label = 'Selecciona una empresa') {
  select.replaceChildren(new Option(label, ''), ...companies.map(({ name, id }) => new Option(name, id)));
}

export function companyFilePart(name) {
  return (name ?? '').normalize('NFD').replace(/\p{Diacritic}/gu, '').toLowerCase()
    .replace(/[^a-z0-9]+/g, '-').replace(/^-+|-+$/g, '').slice(0, 50) || 'empresa';
}
