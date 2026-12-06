import { Request, Response } from "express";
import { and, eq, gte, isNull, lte, or } from "drizzle-orm";
import { popups } from "../../models/schema";
import { SuccessResponse } from "../../utils/response";
import { extractLang, getLocalizedText } from "../../utils/localization";

function formatImageUrl(req: Request, img: string): string {
  if (!img) return "";
  if (img.startsWith("http://") || img.startsWith("https://")) return img;
  const cleanPath = img.startsWith("/") ? img.slice(1) : img;
  return `${req.protocol}://${req.get("host")}/${cleanPath}`;
}

function parseImages(raw: unknown, req: Request): string[] {
  let list: string[] = [];
  if (Array.isArray(raw)) {
    list = raw;
  } else if (typeof raw === "string") {
    try {
      const parsed = JSON.parse(raw);
      if (Array.isArray(parsed)) list = parsed;
      else if (typeof parsed === "string") list = [parsed];
    } catch {
      list = [raw];
    }
  }
  return list.map((img) => formatImageUrl(req, img));
}

export async function getActivePopups(req: Request, res: Response) {
  const db = req.db;
  const lang = extractLang(req);
  const today = new Date().toISOString().slice(0, 10);

  const list = await db
    .select()
    .from(popups)
    .where(
      and(
        eq(popups.status, true),
        or(isNull(popups.start_date), lte(popups.start_date, today)),
        or(isNull(popups.end_date), gte(popups.end_date, today))
      )
    );

  const formatted = list.map((item) => ({
    id: item.id,
    name: getLocalizedText(item.name, lang),
    image: parseImages(item.image, req),
    type: item.type,
    link: item.link,
    product_id: item.product_id ?? null,
    category_id: item.category_id ?? null,
    discount_id: item.discount_id ?? null,
    description: item.description ? getLocalizedText(item.description, lang) : null,
    start_date: item.start_date ?? null,
    end_date: item.end_date ?? null,
    status: item.status,
  }));

  return SuccessResponse(res, { popups: formatted }, 200);
}
