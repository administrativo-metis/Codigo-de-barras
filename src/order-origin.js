export function stockQuantity(product) {
  return product.quantity - (product.catalogOrderQuantity ?? 0);
}

export function stockCompanies(products) {
  return new Set(products.filter((product) => product.stockCompanyId && stockQuantity(product) > 0)
    .map((product) => product.stockCompanyId));
}
