import { Request, Response } from "express";
import { settings } from "../../models/schema";
import { SuccessResponse } from "../../utils/response";
import { extractLang, getGoogleMapsUrl, getLocalizedText } from "../../utils/localization";

export async function getUserSettings(req: Request, res: Response) {
  const db = req.db;
  const lang = extractLang(req);

  const rows = await db
    .select({
      id: settings.id,
      whatsapp: settings.whatsapp,
      instagram: settings.instagram,
      tiktok: settings.tiktok,
      facebook: settings.facebook,
      brand_name: settings.brand_name,
      logo: settings.logo,
      lat: settings.lat,
      lng: settings.lng,
      address: settings.address,
      review_active: settings.review_active,
      currency: settings.currency,
      primaryColor: settings.primaryColor,
      secondaryColor: settings.secondaryColor,
    })
    .from(settings)
    .limit(1);

  const row = rows[0];
  if (!row) {
    return SuccessResponse(res, { settings: null }, 200);
  }

  return SuccessResponse(
    res,
    {
      settings: {
        ...row,
        currency: row.currency && row.currency.trim() ? row.currency.trim() : "EGP",
        brand_name: row.brand_name ? getLocalizedText(row.brand_name, lang) : null,
        map_url: getGoogleMapsUrl(row.lat, row.lng),
      },
    },
    200
  );
}
