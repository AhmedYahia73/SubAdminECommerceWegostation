import { Request, Response } from "express";
import { asc, sql } from "drizzle-orm";
import { categories } from "../../models/schema";
import { SuccessResponse } from "../../utils/response";
import { getLocalizedText, extractLang } from "../../utils/localization";
import { getPaginationParams, buildPaginationMeta } from "../../utils/pagination";

export async function getUserCategories(req: Request, res: Response) {
  const db = req.db;
  const lang = extractLang(req);
  const { page, limit, offset } = getPaginationParams(req);

  const [countResult] = await db.select({ total: sql<number>`count(*)` }).from(categories);
  const total = Number(countResult?.total || 0);

  const list = await db
    .select({
      id: categories.id,
      name: categories.name,
      category_id: categories.category_id,
      order_number: categories.order_number,
      banner: categories.banner,
      icon: categories.icon,
      cover_image: categories.cover_image,
    })
    .from(categories)
    .orderBy(asc(categories.order_number))
    .limit(limit)
    .offset(offset);

  const formatted = list.map((item) => ({
    id: item.id,
    name: getLocalizedText(item.name, lang),
    category_id: item.category_id,
    order_number: item.order_number,
    banner: item.banner,
    icon: item.icon,
    cover_image: item.cover_image,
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
