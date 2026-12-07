import z from "zod";

export const booleanSchema = z.preprocess((val) => {
  if (typeof val === "string") {
    const lower = val.trim().toLowerCase();
    if (lower === "true" || lower === "1") return true;
    if (lower === "false" || lower === "0") return false;
  }
  return val;
}, z.boolean({ required_error: "Boolean value is required", invalid_type_error: "Value must be a boolean" }));

export const optionalIntSchema = z.preprocess(
  (val) => (val === "" || val === null || val === undefined ? undefined : val),
  z.coerce.number().int().optional()
);

export const bulkDeleteSchema = z.object({
  body: z.object({
    ids: z
      .array(
        z.string({ required_error: "ID must be a string" }).min(1, "ID cannot be empty"),
        { required_error: "Array of IDs is required" }
      )
      .min(1, "At least one ID must be provided"),
    delete_children: booleanSchema.optional(),
    delete_childreen: booleanSchema.optional(),
  }),
  query: z
    .object({
      delete_children: booleanSchema.optional(),
      delete_childreen: booleanSchema.optional(),
    })
    .optional(),
});

export function createApplyToProductsSchema(idField: string, label: string) {
  return z.object({
    body: z.object({
      [idField]: z
        .string({ required_error: `${label} ID is required` })
        .uuid(`Invalid ${label.toLowerCase()} ID`),
      product_ids: z
        .array(
          z.string({ required_error: "Product ID must be a string" }).uuid("Invalid product ID"),
          { required_error: "product_ids array is required" }
        )
        .min(1, "At least one product ID must be provided"),
    }),
  });
}

export function createApplyToCategoriesSchema(idField: string, label: string) {
  return z.object({
    body: z.object({
      [idField]: z
        .string({ required_error: `${label} ID is required` })
        .uuid(`Invalid ${label.toLowerCase()} ID`),
      category_ids: z
        .array(
          z.string({ required_error: "Category ID must be a string" }).uuid("Invalid category ID"),
          { required_error: "category_ids array is required" }
        )
        .min(1, "At least one category ID must be provided"),
    }),
  });
}
