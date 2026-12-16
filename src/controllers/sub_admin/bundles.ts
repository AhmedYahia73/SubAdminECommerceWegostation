import { Request, Response } from "express";
import { bundles, bundleItems, products, values, taxes } from "../../models/schema";
import { eq, inArray, sql } from "drizzle-orm";
import { MySql2Database } from "drizzle-orm/mysql2";
import * as tenantSchema from "../../models/schema";
import { NotFound } from "../../Errors";
import { SuccessResponse } from "../../utils/response";
import { extractLang, getLocalizedText, parseJsonIfNeeded } from "../../utils/localization";
import { uploadImage, updateImage, deleteImage } from "../../services/imageService";
import { getPaginationParams, buildPaginationMeta } from "../../utils/pagination";
import { buildJsonSearchCondition, extractSearchTerm } from "../../utils/search";
import { randomUUID } from "crypto";

interface BundleItemInput {
  product_id: string;
  values_ids?: string[];
}

async function validateBundleRelations(
  db: MySql2Database<typeof tenantSchema>,
  taxId?: string | null,
  items?: BundleItemInput[]
): Promise<void> {
  if (taxId) {
    const [taxExists] = await db
      .select({ id: taxes.id })
      .from(taxes)
      .where(eq(taxes.id, taxId))
      .limit(1);
    if (!taxExists) throw new NotFound("Tax not found");
  }

  if (!Array.isArray(items) || items.length === 0) return;

  const uniqueProductIds = Array.from(new Set(items.map((item) => item.product_id)));
  const existingProducts = await db
    .select({ id: products.id })
    .from(products)
    .where(inArray(products.id, uniqueProductIds));

  if (existingProducts.length !== uniqueProductIds.length) {
    throw new NotFound("One or more products not found");
  }

  const uniqueValueIds = Array.from(
    new Set(items.flatMap((item) => (Array.isArray(item.values_ids) ? item.values_ids : [])))
  );
  if (uniqueValueIds.length > 0) {
    const existingValues = await db
      .select({ id: values.id })
      .from(values)
      .where(inArray(values.id, uniqueValueIds));

    if (existingValues.length !== uniqueValueIds.length) {
      throw new NotFound("One or more values not found");
    }
  }
}

async function resolveGalleryUrls(req: Request, gallery: unknown): Promise<string[]> {
  if (!Array.isArray(gallery) || gallery.length === 0) return [];
  return Promise.all(
    gallery.map(async (img: string) => {
      if (img.startsWith("http")) return img;
      return uploadImage(req, img, "uploads");
    })
  );
}

async function deleteBundleFiles(bundle: { image: string | null; gallery: unknown }): Promise<void> {
  if (bundle.image) {
    await deleteImage(bundle.image);
  }
  const parsedGallery = parseJsonIfNeeded(bundle.gallery);
  const galleryUrls = Array.isArray(parsedGallery) ? (parsedGallery as string[]) : [];
  for (const url of galleryUrls) {
    await deleteImage(url);
  }
}

// 1. Get All Bundles (Paginated)
export async function getAllBundles(req: Request, res: Response) {
  const db = req.db;
  const lang = extractLang(req);
  const { page, limit, offset } = getPaginationParams(req);
  const search = extractSearchTerm(req);
  const whereCondition = buildJsonSearchCondition([bundles.name, bundles.description], search);

  const [countResult] = await db
    .select({ total: sql<number>`count(*)` })
    .from(bundles)
    .where(whereCondition);
  const total = Number(countResult?.total || 0);

  const rows = await db
    .select({
      id: bundles.id,
      name: bundles.name,
      description: bundles.description,
      image: bundles.image,
      price: bundles.price,
      status: bundles.status,
      tax_id: bundles.tax_id,
    })
    .from(bundles)
    .where(whereCondition)
    .limit(limit)
    .offset(offset);

  const formatted = rows.map((b) => ({
    id: b.id,
    name: getLocalizedText(b.name, lang),
    description: getLocalizedText(b.description, lang),
    image: b.image,
    price: b.price,
    status: b.status,
    tax_id: b.tax_id,
  }));

  return SuccessResponse(
    res,
    {
      bundles: formatted,
      pagination: buildPaginationMeta(total, page, limit),
    },
    200
  );
}

// 2. Relational Lists Endpoint for Creating / Editing Bundles
export async function getBundleLists(req: Request, res: Response) {
  const db = req.db;
  const lang = extractLang(req);

  const [taxesRaw, productsRaw, valuesRaw] = await Promise.all([
    db.select({ id: taxes.id, name: taxes.name }).from(taxes).where(eq(taxes.status, true)),
    db.select({ id: products.id, name: products.name }).from(products).where(eq(products.published, true)),
    db.select({ id: values.id, name: values.name }).from(values),
  ]);

  return SuccessResponse(
    res,
    {
      taxes: taxesRaw.map((t) => ({ id: t.id, name: getLocalizedText(t.name, lang) })),
      products: productsRaw.map((p) => ({ id: p.id, name: getLocalizedText(p.name, lang) })),
      values: valuesRaw.map((v) => ({ id: v.id, name: getLocalizedText(v.name, lang) })),
    },
    200
  );
}

// 2.1 Selection List Endpoint for Bundles
export async function getBundlesSelection(req: Request, res: Response) {
  const db = req.db;
  const lang = extractLang(req);

  const list = await db
    .select({ id: bundles.id, name: bundles.name })
    .from(bundles)
    .where(eq(bundles.status, true));

  const formatted = list.map((b) => ({
    id: b.id,
    name: getLocalizedText(b.name, lang),
  }));

  return SuccessResponse(res, { bundles: formatted }, 200);
}

// 3. Get Bundle By ID
export async function getBundleById(req: Request, res: Response) {
  const db = req.db;
  const { id } = req.params;
  const lang = extractLang(req);

  const [b] = await db.select().from(bundles).where(eq(bundles.id, id)).limit(1);
  if (!b) throw new NotFound("Bundle not found");

  const items = await db.select().from(bundleItems).where(eq(bundleItems.bundle_id, id));

  const productIds = Array.from(new Set(items.map((item) => item.product_id)));
  const allValueIds = Array.from(
    new Set(
      items.flatMap((item) => {
        const parsed = parseJsonIfNeeded(item.values_ids);
        return Array.isArray(parsed) ? (parsed as string[]) : [];
      })
    )
  );

  const [productRows, valueRows] = await Promise.all([
    productIds.length > 0
      ? db.select({ id: products.id, name: products.name }).from(products).where(inArray(products.id, productIds))
      : Promise.resolve([]),
    allValueIds.length > 0
      ? db.select({ id: values.id, name: values.name }).from(values).where(inArray(values.id, allValueIds))
      : Promise.resolve([]),
  ]);

  const productMap = new Map(
    productRows.map((p) => [p.id, { id: p.id, name: getLocalizedText(p.name, lang) }])
  );
  const valueMap = new Map(
    valueRows.map((v) => [v.id, { id: v.id, name: getLocalizedText(v.name, lang) }])
  );

  const formattedItems = items.map((item) => {
    const parsedValueIds = parseJsonIfNeeded(item.values_ids);
    const valueIds = Array.isArray(parsedValueIds) ? (parsedValueIds as string[]) : [];
    return {
      id: item.id,
      product: productMap.get(item.product_id) ?? null,
      values: valueIds
        .map((vid) => valueMap.get(vid))
        .filter((v): v is { id: string; name: string } => Boolean(v)),
    };
  });

  const bundle = {
    id: b.id,
    name: parseJsonIfNeeded(b.name),
    description: parseJsonIfNeeded(b.description),
    image: b.image,
    gallery: parseJsonIfNeeded(b.gallery) || [],
    price: b.price,
    status: b.status,
    tax_id: b.tax_id,
    bundle_items: formattedItems,
  };

  return SuccessResponse(res, { bundle }, 200);
}

// 4. Create Bundle
export async function createBundle(req: Request, res: Response) {
  const db = req.db;
  const { name, description, image, gallery, price, status, tax_id, bundle_items } = req.body;

  await validateBundleRelations(db, tax_id, bundle_items);

  const mainImageUrl = await uploadImage(req, image, "uploads");
  const galleryUrls = await resolveGalleryUrls(req, gallery);
  const bundleId = randomUUID();

  await db.insert(bundles).values({
    id: bundleId,
    name,
    description: description ?? null,
    image: mainImageUrl,
    gallery: galleryUrls,
    price: price !== undefined ? String(price) : "0.00",
    status: status ?? true,
    tax_id: tax_id ?? null,
  });

  if (Array.isArray(bundle_items) && bundle_items.length > 0) {
    await db.insert(bundleItems).values(
      bundle_items.map((item: BundleItemInput) => ({
        bundle_id: bundleId,
        product_id: item.product_id,
        values_ids: Array.isArray(item.values_ids) ? item.values_ids : [],
      }))
    );
  }

  return SuccessResponse(res, { message: "Bundle created successfully", id: bundleId }, 201);
}

// 5. Update Bundle
export async function updateBundle(req: Request, res: Response) {
  const db = req.db;
  const { id } = req.params;
  const { name, description, image, gallery, price, status, tax_id, bundle_items } = req.body;

  const [existing] = await db.select().from(bundles).where(eq(bundles.id, id)).limit(1);
  if (!existing) throw new NotFound("Bundle not found");

  await validateBundleRelations(db, tax_id, bundle_items);

  const updateData: Partial<typeof bundles.$inferInsert> = {};
  if (name !== undefined) updateData.name = name;
  if (description !== undefined) updateData.description = description;
  if (price !== undefined) updateData.price = String(price);
  if (status !== undefined) updateData.status = Boolean(status);
  if (tax_id !== undefined) updateData.tax_id = tax_id;

  if (image !== undefined && image !== existing.image) {
    updateData.image = await updateImage(req, image, "uploads", existing.image);
  }

  if (gallery !== undefined) {
    const parsedOldGallery = parseJsonIfNeeded(existing.gallery);
    const oldGallery: string[] = Array.isArray(parsedOldGallery) ? parsedOldGallery : [];
    const newGalleryList = Array.isArray(gallery) ? gallery : [];

    for (const oldUrl of oldGallery) {
      if (!newGalleryList.includes(oldUrl)) {
        await deleteImage(oldUrl);
      }
    }

    updateData.gallery = await resolveGalleryUrls(req, newGalleryList);
  }

  if (Object.keys(updateData).length > 0) {
    await db.update(bundles).set(updateData).where(eq(bundles.id, id));
  }

  if (Array.isArray(bundle_items)) {
    await db.delete(bundleItems).where(eq(bundleItems.bundle_id, id));
    if (bundle_items.length > 0) {
      await db.insert(bundleItems).values(
        bundle_items.map((item: BundleItemInput) => ({
          bundle_id: id,
          product_id: item.product_id,
          values_ids: Array.isArray(item.values_ids) ? item.values_ids : [],
        }))
      );
    }
  }

  return SuccessResponse(res, { message: "Bundle updated successfully" }, 200);
}

// 6. Delete Bundle (deletes image and gallery files from server first)
export async function deleteBundle(req: Request, res: Response) {
  const db = req.db;
  const { id } = req.params;

  const [existing] = await db.select().from(bundles).where(eq(bundles.id, id)).limit(1);
  if (!existing) throw new NotFound("Bundle not found");

  await deleteBundleFiles(existing);

  await db.delete(bundleItems).where(eq(bundleItems.bundle_id, id));
  await db.delete(bundles).where(eq(bundles.id, id));

  return SuccessResponse(res, { message: "Bundle deleted successfully" }, 200);
}

// 7. Bulk Delete Bundles
export async function bulkDeleteBundles(req: Request, res: Response) {
  const db = req.db;
  const { ids } = req.body as { ids: string[] };

  const existing = await db.select().from(bundles).where(inArray(bundles.id, ids));
  if (existing.length === 0) {
    return SuccessResponse(res, { message: "No matching bundles found", deletedCount: 0 }, 200);
  }

  for (const item of existing) {
    await deleteBundleFiles(item);
  }

  await db.delete(bundleItems).where(inArray(bundleItems.bundle_id, ids));
  await db.delete(bundles).where(inArray(bundles.id, ids));

  return SuccessResponse(
    res,
    {
      message: `${existing.length} bundle(s) deleted successfully`,
      deletedCount: existing.length,
    },
    200
  );
}
