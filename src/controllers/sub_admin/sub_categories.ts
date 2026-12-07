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

export async function getAllSubCategories(req: Request, res: Response) {
  const db = req.db;
  const lang = req.query.lang as string | undefined;
  const { page, limit, offset } = getPaginationParams(req);

  const [countResult] = await db
    .select({ total: sql<number>`count(*)` })
    .from(categories)
    .where(sql`${categories.category_id} IS NOT NULL`);
  const total = Number(countResult?.total || 0);

  const list = await db
    .select()
    .from(categories)
    .where(sql`${categories.category_id} IS NOT NULL`)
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
      sub_categories: formatted,
      pagination: buildPaginationMeta(total, page, limit),
    },
    200
  );
}

export async function getSubCategoriesSelection(req: Request, res: Response) {
  const db = req.db;
  const lang = extractLang(req);
  const categoryId = req.query.category_id as string | undefined;

  let query: any = db
    .select({
      id: categories.id,
      name: categories.name,
    })
    .from(categories)
    .where(sql`${categories.category_id} IS NOT NULL`);

  if (categoryId) {
    query = query.where(eq(categories.category_id, categoryId));
  }

  const list = await query;

  const formatted = list.map((item: any) => ({
    id: item.id,
    name: getLocalizedText(item.name, lang),
  }));

  return SuccessResponse(res, { sub_categories: formatted }, 200);
}

export async function getSubCategoryById(req: Request, res: Response) {
  const db = req.db;
  const { id } = req.params;
  const lang = req.query.lang as string | undefined;

  const row = await db.select().from(categories).where(eq(categories.id, id)).limit(1);
  if (!row[0]) throw new NotFound("Sub-category not found");
  if (!row[0].category_id) throw new NotFound("Sub-category not found");

  const sub_category = {
    ...row[0],
    featured: Boolean(row[0].featured),
    name: parseJsonIfNeeded(row[0].name),
    localized_name: getLocalizedText(row[0].name, lang),
  };

  return SuccessResponse(res, { sub_category }, 200);
}

export async function createSubCategory(req: Request, res: Response) {
  const db = req.db;
  const { name, category_id, order_number, featured, banner, cover_image } = req.body;

  let bannerUrl: string | null = null;
  let coverImageUrl: string | null = null;

  if (banner) bannerUrl = await uploadImage(req, banner, "uploads");
  if (cover_image) coverImageUrl = await uploadImage(req, cover_image, "uploads");

  await db.insert(categories).values({
    name,
    category_id,
    order_number: order_number ?? 0,
    featured,
    banner: bannerUrl,
    cover_image: coverImageUrl,
  });

  return SuccessResponse(res, { message: "Sub-category created successfully" }, 201);
}

export async function updateSubCategory(req: Request, res: Response) {
  const db = req.db;
  const { id } = req.params;
  const { name, category_id, order_number, featured, banner, cover_image } = req.body;

  const existing = await db.select().from(categories).where(eq(categories.id, id)).limit(1);
  if (!existing[0]) throw new NotFound("Sub-category not found");
  if (!existing[0].category_id) throw new NotFound("Sub-category not found");

  const updateData: Partial<typeof categories.$inferInsert> = {};
  if (name !== undefined) updateData.name = name;
  if (category_id !== undefined) updateData.category_id = category_id;
  if (order_number !== undefined) updateData.order_number = order_number;
  if (featured !== undefined) updateData.featured = featured;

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

  return SuccessResponse(res, { message: "Sub-category updated successfully" }, 200);
}

export async function deleteSubCategory(req: Request, res: Response) {
  const db = req.db;
  const { id } = req.params;

  const existing = await db.select().from(categories).where(eq(categories.id, id)).limit(1);
  if (!existing[0]) throw new NotFound("Sub-category not found");
  if (!existing[0].category_id) throw new NotFound("Sub-category not found");

  if (existing[0].banner) {
    await deleteImage(existing[0].banner);
  }
  if (existing[0].cover_image) {
    await deleteImage(existing[0].cover_image);
  }

  await db.delete(categories).where(eq(categories.id, id));

  return SuccessResponse(res, { message: "Sub-category deleted successfully" }, 200);
}

export async function bulkDeleteSubCategories(req: Request, res: Response) {
  const db = req.db;
  const { ids } = req.body as { ids: string[] };

  const existing = await db.select().from(categories).where(inArray(categories.id, ids));
  
  // Filter to only sub-categories (category_id IS NOT NULL)
  const subCatIds = existing.filter((item) => item.category_id).map((item) => item.id);
  
  if (subCatIds.length === 0) {
    return SuccessResponse(res, { message: "No matching sub-categories found", deletedCount: 0 }, 200);
  }

  for (const item of existing.filter((item) => item.category_id)) {
    if (item.banner) {
      await deleteImage(item.banner);
    }
    if (item.cover_image) {
      await deleteImage(item.cover_image);
    }
  }

  await db.delete(categories).where(inArray(categories.id, subCatIds));

  return SuccessResponse(
    res,
    {
      message: `${subCatIds.length} sub-category(ies) deleted successfully`,
      deletedCount: subCatIds.length,
    },
    200
  );
}
