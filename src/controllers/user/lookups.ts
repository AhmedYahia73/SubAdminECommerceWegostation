import { Request, Response } from "express";
import { and, eq, SQL } from "drizzle-orm";
import { cities, paymentMethods, zones } from "../../models/schema";
import { SuccessResponse } from "../../utils/response";
import { extractLang, getLocalizedText } from "../../utils/localization";

// 1. Active Cities (not paginated, localized name)
export async function getUserCities(req: Request, res: Response) {
  const db = req.db;
  const lang = extractLang(req);

  const list = await db
    .select({
      id: cities.id,
      name: cities.name,
    })
    .from(cities)
    .where(eq(cities.status, true));

  const formatted = list.map((c) => ({
    id: c.id,
    name: getLocalizedText(c.name, lang),
  }));

  return SuccessResponse(res, { cities: formatted }, 200);
}

// 2. Active Zones (optionally filtered by city_id, not paginated, localized name)
export async function getUserZones(req: Request, res: Response) {
  const db = req.db;
  const lang = extractLang(req);
  const cityId = req.query.city_id as string | undefined;

  const conditions: SQL[] = [eq(zones.status, true)];
  if (cityId) {
    conditions.push(eq(zones.city_id, cityId));
  }

  const list = await db
    .select({
      id: zones.id,
      name: zones.name,
    })
    .from(zones)
    .where(and(...conditions));

  const formatted = list.map((z) => ({
    id: z.id,
    name: getLocalizedText(z.name, lang),
  }));

  return SuccessResponse(res, { zones: formatted }, 200);
}

// 3. Active Payment Methods (not paginated, localized name & description, icon)
export async function getUserPaymentMethods(req: Request, res: Response) {
  const db = req.db;
  const lang = extractLang(req);

  const list = await db
    .select({
      id: paymentMethods.id,
      name: paymentMethods.name,
      description: paymentMethods.description,
      icon: paymentMethods.icon,
    })
    .from(paymentMethods)
    .where(eq(paymentMethods.status, true));

  const formatted = list.map((pm) => ({
    id: pm.id,
    name: getLocalizedText(pm.name, lang),
    description: pm.description ? getLocalizedText(pm.description, lang) : null,
    icon: pm.icon,
  }));

  return SuccessResponse(res, { payment_methods: formatted }, 200);
}
