import { Request, Response } from "express";
import { attributes, values } from "../../models/schema";
import { and, eq, inArray, sql } from "drizzle-orm";
import { NotFound } from "../../Errors";
import { SuccessResponse } from "../../utils/response";
import { getLocalizedText, parseJsonIfNeeded } from "../../utils/localization";
import { getPaginationParams, buildPaginationMeta } from "../../utils/pagination";
import { buildJsonSearchCondition, extractSearchTerm } from "../../utils/search";

// 1. Get All Attributes with their Values (Paginated)
export async function getAllAttributes(req: Request, res: Response) {
  const db = req.db;
  const lang = req.query.lang as string | undefined;
  const { page, limit, offset } = getPaginationParams(req);
  const search = extractSearchTerm(req);
  const whereCondition = buildJsonSearchCondition([attributes.name], search);

  const [countResult] = await db
    .select({ total: sql<number>`count(*)` })
    .from(attributes)
    .where(whereCondition);
  const total = Number(countResult?.total || 0);

  const pagedAttributes = await db
    .select()
    .from(attributes)
    .where(whereCondition)
    .limit(limit)
    .offset(offset);

  const attrIds = pagedAttributes.map((a) => a.id);
  const allValues =
    attrIds.length > 0
      ? await db.select().from(values).where(inArray(values.attribute_id, attrIds))
      : [];

  // Group values by attribute_id
  const valuesByAttr = new Map<string, typeof allValues>();
  for (const val of allValues) {
    if (!valuesByAttr.has(val.attribute_id)) {
      valuesByAttr.set(val.attribute_id, []);
    }
    valuesByAttr.get(val.attribute_id)!.push(val);
  }

  const formatted = pagedAttributes.map((attr) => {
    const attrValues = valuesByAttr.get(attr.id) || [];
    return {
      id: attr.id,
      name: getLocalizedText(attr.name, lang),
      names: parseJsonIfNeeded(attr.name),
      createdAt: attr.createdAt,
      updatedAt: attr.updatedAt,
      values: attrValues.map((v) => ({
        id: v.id,
        name: getLocalizedText(v.name, lang),
        names: parseJsonIfNeeded(v.name),
        value: v.value ?? null,
        createdAt: v.createdAt,
        updatedAt: v.updatedAt,
      })),
    };
  });

  return SuccessResponse(
    res,
    {
      attributes: formatted,
      pagination: buildPaginationMeta(total, page, limit),
    },
    200
  );
}

// 2. Get Attributes Selection for Product Dropdowns / Variants
export async function getAttributesSelection(req: Request, res: Response) {
  const db = req.db;
  const lang = req.query.lang as string | undefined;

  const allAttributes = await db
    .select({
      id: attributes.id,
      name: attributes.name,
    })
    .from(attributes);

  const allValues = await db
    .select({
      id: values.id,
      name: values.name,
      value: values.value,
      attribute_id: values.attribute_id,
    })
    .from(values);

  const valuesByAttr = new Map<string, Array<{ id: string; name: string; value: string | null }>>();
  for (const val of allValues) {
    if (!valuesByAttr.has(val.attribute_id)) {
      valuesByAttr.set(val.attribute_id, []);
    }
    valuesByAttr.get(val.attribute_id)!.push({
      id: val.id,
      name: getLocalizedText(val.name, lang),
      value: val.value ?? null,
    });
  }

  const formatted = allAttributes.map((attr) => ({
    id: attr.id,
    name: getLocalizedText(attr.name, lang),
    values: valuesByAttr.get(attr.id) || [],
  }));

  return SuccessResponse(res, { attributes: formatted }, 200);
}

// 3. Get Attribute By ID with its Values
export async function getAttributeById(req: Request, res: Response) {
  const db = req.db;
  const { id } = req.params;
  const lang = req.query.lang as string | undefined;

  const row = await db.select().from(attributes).where(eq(attributes.id, id)).limit(1);
  if (!row[0]) throw new NotFound("Attribute not found");

  const attrValues = await db.select().from(values).where(eq(values.attribute_id, id));

  const formatted = {
    id: row[0].id,
    name: getLocalizedText(row[0].name, lang),
    names: parseJsonIfNeeded(row[0].name),
    createdAt: row[0].createdAt,
    updatedAt: row[0].updatedAt,
    values: attrValues.map((v) => ({
      id: v.id,
      name: getLocalizedText(v.name, lang),
      names: parseJsonIfNeeded(v.name),
      value: v.value ?? null,
      createdAt: v.createdAt,
      updatedAt: v.updatedAt,
    })),
  };

  return SuccessResponse(res, { attribute: formatted }, 200);
}

// 4. Create Attribute with optional Values
export async function createAttribute(req: Request, res: Response) {
  const db = req.db;
  const { name, values: valuesList } = req.body;

  // Insert Attribute
  const [insertResult] = (await db.insert(attributes).values({ name })) as any[];
  
  // Fetch newly created attribute
  const createdAttr = await db
    .select()
    .from(attributes)
    .where(eq(attributes.name, name))
    .orderBy(attributes.createdAt)
    .limit(1);

  const attributeId = createdAttr[0]?.id;

  // Insert Values if provided
  if (attributeId && Array.isArray(valuesList) && valuesList.length > 0) {
    for (const valItem of valuesList) {
      if (valItem.name) {
        await db.insert(values).values({
          attribute_id: attributeId,
          name: valItem.name,
          value: valItem.value ?? null,
        });
      }
    }
  }

  return SuccessResponse(
    res,
    { message: "Attribute and its values created successfully", id: attributeId },
    201
  );
}

// 5. Update Attribute and Sync its Values
export async function updateAttribute(req: Request, res: Response) {
  const db = req.db;
  const { id } = req.params;
  const { name, values: valuesList } = req.body;

  const existing = await db.select().from(attributes).where(eq(attributes.id, id)).limit(1);
  if (!existing[0]) throw new NotFound("Attribute not found");

  // Update attribute name if provided
  if (name !== undefined) {
    await db.update(attributes).set({ name }).where(eq(attributes.id, id));
  }

  // Sync values if provided
  if (Array.isArray(valuesList)) {
    const existingValues = await db.select().from(values).where(eq(values.attribute_id, id));
    const existingValIds = new Set(existingValues.map((v) => v.id));
    const keepValIds = new Set<string>();

    for (const valItem of valuesList) {
      if (valItem.id && existingValIds.has(valItem.id)) {
        // Update existing value
        const updatePayload: { name: typeof valItem.name; value?: string | null } = {
          name: valItem.name,
        };
        if (valItem.value !== undefined) {
          updatePayload.value = valItem.value;
        }
        await db
          .update(values)
          .set(updatePayload)
          .where(eq(values.id, valItem.id));
        keepValIds.add(valItem.id);
      } else if (valItem.name) {
        // Insert new value
        await db.insert(values).values({
          attribute_id: id,
          name: valItem.name,
          value: valItem.value ?? null,
        });
      }
    }

    // Delete values that were omitted from valuesList
    const toDeleteIds = existingValues
      .filter((v) => !keepValIds.has(v.id))
      .map((v) => v.id);

    if (toDeleteIds.length > 0) {
      await db.delete(values).where(inArray(values.id, toDeleteIds));
    }
  }

  return SuccessResponse(res, { message: "Attribute updated successfully" }, 200);
}

// 6. Delete Single Attribute
export async function deleteAttribute(req: Request, res: Response) {
  const db = req.db;
  const { id } = req.params;

  const existing = await db.select().from(attributes).where(eq(attributes.id, id)).limit(1);
  if (!existing[0]) throw new NotFound("Attribute not found");

  // Values are deleted via ON DELETE CASCADE in database
  await db.delete(attributes).where(eq(attributes.id, id));

  return SuccessResponse(res, { message: "Attribute deleted successfully" }, 200);
}

// 7. Bulk Delete Attributes
export async function bulkDeleteAttributes(req: Request, res: Response) {
  const db = req.db;
  const { ids } = req.body as { ids: string[] };

  const existing = await db.select().from(attributes).where(inArray(attributes.id, ids));
  if (existing.length === 0) {
    return SuccessResponse(res, { message: "No matching attributes found", deletedCount: 0 }, 200);
  }

  await db.delete(attributes).where(inArray(attributes.id, ids));

  return SuccessResponse(
    res,
    {
      message: `${existing.length} attribute(s) deleted successfully`,
      deletedCount: existing.length,
    },
    200
  );
}

// 8. Add Single Value to Attribute
export async function addValueToAttribute(req: Request, res: Response) {
  const db = req.db;
  const { id } = req.params;
  const { name, value } = req.body;

  const existingAttr = await db.select().from(attributes).where(eq(attributes.id, id)).limit(1);
  if (!existingAttr[0]) throw new NotFound("Attribute not found");

  await db.insert(values).values({
    attribute_id: id,
    name,
    value: value ?? null,
  });

  return SuccessResponse(res, { message: "Value added to attribute successfully" }, 201);
}

// 9. Update Single Value
export async function updateValue(req: Request, res: Response) {
  const db = req.db;
  const { valueId } = req.params;
  const { name, value } = req.body;

  const existingVal = await db.select().from(values).where(eq(values.id, valueId)).limit(1);
  if (!existingVal[0]) throw new NotFound("Value not found");

  const updatePayload: { name: typeof name; value?: string | null } = { name };
  if (value !== undefined) {
    updatePayload.value = value;
  }

  await db.update(values).set(updatePayload).where(eq(values.id, valueId));

  return SuccessResponse(res, { message: "Value updated successfully" }, 200);
}

// 10. Delete Single Value
export async function deleteValue(req: Request, res: Response) {
  const db = req.db;
  const { valueId } = req.params;

  const existingVal = await db.select().from(values).where(eq(values.id, valueId)).limit(1);
  if (!existingVal[0]) throw new NotFound("Value not found");

  await db.delete(values).where(eq(values.id, valueId));

  return SuccessResponse(res, { message: "Value deleted successfully" }, 200);
}

// 11. Bulk Delete Values
export async function bulkDeleteValues(req: Request, res: Response) {
  const db = req.db;
  const { ids } = req.body as { ids: string[] };

  const existing = await db.select().from(values).where(inArray(values.id, ids));
  if (existing.length === 0) {
    return SuccessResponse(res, { message: "No matching values found", deletedCount: 0 }, 200);
  }

  await db.delete(values).where(inArray(values.id, ids));

  return SuccessResponse(
    res,
    {
      message: `${existing.length} value(s) deleted successfully`,
      deletedCount: existing.length,
    },
    200
  );
}

async function findColorAttribute(db: Request["db"]) {
  const rows = await db
    .select()
    .from(attributes)
    .where(
      sql`LOWER(JSON_UNQUOTE(JSON_EXTRACT(${attributes.name}, '$.en'))) = 'color' OR JSON_UNQUOTE(JSON_EXTRACT(${attributes.name}, '$.ar')) IN ('Color', 'اللون')`
    )
    .limit(1);

  if (!rows[0]) throw new NotFound("Color attribute not found");
  return rows[0];
}

// 12. Get Color Attribute & Its Values
export async function getColorAttribute(req: Request, res: Response) {
  const db = req.db;
  const lang = req.query.lang as string | undefined;

  const colorAttr = await findColorAttribute(db);
  const attrValues = await db
    .select()
    .from(values)
    .where(eq(values.attribute_id, colorAttr.id));

  return SuccessResponse(
    res,
    {
      attribute: {
        id: colorAttr.id,
        name: getLocalizedText(colorAttr.name, lang),
        names: parseJsonIfNeeded(colorAttr.name),
        createdAt: colorAttr.createdAt,
        updatedAt: colorAttr.updatedAt,
        values: attrValues.map((v) => ({
          id: v.id,
          name: getLocalizedText(v.name, lang),
          names: parseJsonIfNeeded(v.name),
          value: v.value ?? null,
          createdAt: v.createdAt,
          updatedAt: v.updatedAt,
        })),
      },
    },
    200
  );
}

// 13. Add Value to Color Attribute
export async function addColorValue(req: Request, res: Response) {
  const db = req.db;
  const { name, value } = req.body;

  const colorAttr = await findColorAttribute(db);

  await db.insert(values).values({
    attribute_id: colorAttr.id,
    name,
    value: value ?? null,
  });

  return SuccessResponse(res, { message: "Color value added successfully" }, 201);
}

// 14. Update Value of Color Attribute
export async function updateColorValue(req: Request, res: Response) {
  const db = req.db;
  const { valueId } = req.params;
  const { name, value } = req.body;

  const colorAttr = await findColorAttribute(db);

  const existingVal = await db
    .select()
    .from(values)
    .where(and(eq(values.id, valueId), eq(values.attribute_id, colorAttr.id)))
    .limit(1);
  if (!existingVal[0]) throw new NotFound("Color value not found");

  const updatePayload: { name?: typeof name; value?: string | null } = {};
  if (name !== undefined) {
    updatePayload.name = name;
  }
  if (value !== undefined) {
    updatePayload.value = value;
  }

  await db
    .update(values)
    .set(updatePayload)
    .where(and(eq(values.id, valueId), eq(values.attribute_id, colorAttr.id)));

  return SuccessResponse(res, { message: "Color value updated successfully" }, 200);
}

// 15. Delete Value of Color Attribute
export async function deleteColorValue(req: Request, res: Response) {
  const db = req.db;
  const { valueId } = req.params;

  const colorAttr = await findColorAttribute(db);

  const existingVal = await db
    .select()
    .from(values)
    .where(and(eq(values.id, valueId), eq(values.attribute_id, colorAttr.id)))
    .limit(1);
  if (!existingVal[0]) throw new NotFound("Color value not found");

  await db
    .delete(values)
    .where(and(eq(values.id, valueId), eq(values.attribute_id, colorAttr.id)));

  return SuccessResponse(res, { message: "Color value deleted successfully" }, 200);
}

// 16. Bulk Delete Values of Color Attribute
export async function bulkDeleteColorValues(req: Request, res: Response) {
  const db = req.db;
  const { ids } = req.body as { ids: string[] };

  const colorAttr = await findColorAttribute(db);

  const existing = await db
    .select()
    .from(values)
    .where(and(inArray(values.id, ids), eq(values.attribute_id, colorAttr.id)));

  if (existing.length === 0) {
    return SuccessResponse(res, { message: "No matching color values found", deletedCount: 0 }, 200);
  }

  await db
    .delete(values)
    .where(and(inArray(values.id, ids), eq(values.attribute_id, colorAttr.id)));

  return SuccessResponse(
    res,
    {
      message: `${existing.length} color value(s) deleted successfully`,
      deletedCount: existing.length,
    },
    200
  );
}
