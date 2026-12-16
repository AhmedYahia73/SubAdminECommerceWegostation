import { Request, Response } from "express";
import { categories } from "../../models/schema";
import { eq, inArray, sql, isNull } from "drizzle-orm";
import { NotFound } from "../../Errors";
import { SuccessResponse } from "../../utils/response";
import { extractLang, getLocalizedText, parseJsonIfNeeded } from "../../utils/localization";
import { uploadImage, updateImage, deleteImage } from "../../services/imageService";
import { getPaginationParams, buildPaginationMeta } from "../../utils/pagination";
import {
  deleteCategoriesWithDependencies,
  shouldDeleteChildren,
} from "../../services/cascadeDeleteService";

export async function getAllCategories(req: Request, res: Response) {
  const db = req.db;
  const lang = req.query.lang as string | undefined;
  const { page, limit, offset } = getPaginationParams(req);
  const search = typeof req.query.search === "string" ? req.query.search.trim() : "";

  const pattern = search ? `%${search.toLowerCase()}%` : null;
  const whereCondition = pattern
    ? sql`LOWER(COALESCE(CAST(JSON_EXTRACT(${categories.name}, '$.*') AS CHAR), CAST(${categories.name} AS CHAR))) LIKE ${pattern}`
    : undefined;

  const [countResult] = await db
    .select({ total: sql<number>`count(*)` })
    .from(categories)
    .where(whereCondition);
  const total = Number(countResult?.total || 0);

  const list = await db
    .select()
    .from(categories)
    .where(whereCondition)
    .limit(limit)
    .offset(offset);
  
  const formatted = list.map((item) => ({
    ...item,
    name: getLocalizedText(item.name, lang),
    names: parseJsonIfNeeded(item.name),
  }));

  return SuccessResponse(
    res,
    {
      categories: formatted,
      pagination: buildPaginationMeta(total, page, limit),
    },
    200
  );
}

export async function getCategoriesSelection(req: Request, res: Response) {
  const db = req.db;
  const lang = extractLang(req);

  const list = await db
    .select({
      id: categories.id,
      name: categories.name,
    })
    .from(categories);

  const formatted = list.map((item) => ({
    id: item.id,
    name: getLocalizedText(item.name, lang),
  }));

  return SuccessResponse(res, { categories: formatted }, 200);
}

export async function getCategoryById(req: Request, res: Response) {
  const db = req.db;
  const { id } = req.params;
  const lang = req.query.lang as string | undefined;

  const row = await db.select().from(categories).where(eq(categories.id, id)).limit(1);
  if (!row[0]) throw new NotFound("Category not found");

  const category = {
    ...row[0],
    featured: Boolean(row[0].featured),
    name: parseJsonIfNeeded(row[0].name),
    localized_name: getLocalizedText(row[0].name, lang),
  };

  return SuccessResponse(res, { category }, 200);
}

export async function createCategory(req: Request, res: Response) {
  const db = req.db;
  const { name, category_id, order_number, featured, banner, cover_image, size_chart_id } = req.body;

  let bannerUrl: string | null = null;
  let coverImageUrl: string | null = null;

  if (banner) bannerUrl = await uploadImage(req, banner, "uploads");
  if (cover_image) coverImageUrl = await uploadImage(req, cover_image, "uploads");

  await db.insert(categories).values({
    name,
    category_id: category_id ?? null,
    order_number: order_number ?? 0,
    featured,
    banner: bannerUrl,
    cover_image: coverImageUrl,
    size_chart_id: size_chart_id ?? null,
  });

  return SuccessResponse(res, { message: "Category created successfully" }, 201);
}

export async function updateCategory(req: Request, res: Response) {
  const db = req.db;
  const { id } = req.params;
  const { name, category_id, order_number, featured, banner, cover_image, size_chart_id } = req.body;

  const existing = await db.select().from(categories).where(eq(categories.id, id)).limit(1);
  if (!existing[0]) throw new NotFound("Category not found");

  const updateData: Partial<typeof categories.$inferInsert> = {};
  if (name !== undefined) updateData.name = name;
  if (category_id !== undefined) updateData.category_id = category_id;
  if (order_number !== undefined) updateData.order_number = order_number;
  if (featured !== undefined) updateData.featured = featured;
  if (size_chart_id !== undefined) updateData.size_chart_id = size_chart_id;

  if (banner !== undefined && banner !== existing[0].banner) {
    if (banner) {
      updateData.banner = await updateImage(req, banner, "uploads", existing[0].banner);
    } else {
      await deleteImage(existing[0].banner);
      updateData.banner = null;
    }
  }

  if (cover_image !== undefined && cover_image !== existing[0].cover_image) {
    if (cover_image) {
      updateData.cover_image = await updateImage(req, cover_image, "uploads", existing[0].cover_image);
    } else {
      await deleteImage(existing[0].cover_image);
      updateData.cover_image = null;
    }
  }

  if (Object.keys(updateData).length > 0) {
    await db.update(categories).set(updateData).where(eq(categories.id, id));
  }

  return SuccessResponse(res, { message: "Category updated successfully" }, 200);
}

export async function deleteCategory(req: Request, res: Response) {
  const db = req.db;
  const { id } = req.params;
  const deleteChildren = shouldDeleteChildren(req);

  const deletedCount = await deleteCategoriesWithDependencies(db, [id], deleteChildren);
  if (deletedCount === 0) throw new NotFound("Category not found");

  return SuccessResponse(res, { message: "Category deleted successfully" }, 200);
}

export async function bulkDeleteCategories(req: Request, res: Response) {
  const db = req.db;
  const { ids } = req.body as { ids: string[] };
  const deleteChildren = shouldDeleteChildren(req);

  const deletedCount = await deleteCategoriesWithDependencies(db, ids, deleteChildren);
  if (deletedCount === 0) {
    return SuccessResponse(res, { message: "No matching categories found", deletedCount: 0 }, 200);
  }

  return SuccessResponse(
    res,
    {
      message: `${deletedCount} category(ies) deleted successfully`,
      deletedCount,
    },
    200
  );
}
