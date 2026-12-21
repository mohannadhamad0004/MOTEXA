import type { Fitment, ProductInput } from "./partsService";

export type DraftFields = Partial<Pick<ProductInput, "name" | "brand" | "partNumber" | "description" | "category" | "price" | "stock" | "condition" | "partType">> & { fitment?: Fitment };
export type ListingDraft = { source: "local-ai" | "rules"; fields: DraftFields };
export type ProtectedFields = { price?: boolean; stock?: boolean; condition?: boolean; partType?: boolean };

// The preview and Apply use the same subset. Explicit zeroes and manual selections are edits.
export function openFields(fields: DraftFields, product: ProductInput, protectedFields: ProtectedFields) {
  const next = { ...fields };
  for (const key of ["name", "brand", "description", "partNumber", "category"] as const) {
    if (product[key]?.trim()) delete next[key];
  }
  for (const key of ["price", "stock", "condition", "partType"] as const) {
    if (protectedFields[key]) delete next[key];
  }
  if (product.isUniversal || product.fitments.length) delete next.fitment;
  return next;
}

export function applyListingDraft(product: ProductInput, fields: DraftFields, confirmFit: boolean) {
  const { fitment, price, stock, name, brand, category, description, partNumber, condition, partType } = fields;
  return {
    price, stock,
    product: {
      ...product, name: name ?? product.name, brand: brand ?? product.brand, category: category ?? product.category,
      description: description ?? product.description, partNumber: partNumber ?? product.partNumber,
      condition: condition ?? product.condition, partType: partType ?? product.partType,
      fitments: confirmFit && fitment && !product.isUniversal && !product.fitments.length ? [fitment] : product.fitments,
    },
  };
}
