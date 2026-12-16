import { Request, Response } from "express";
import { and, eq, SQL } from "drizzle-orm";
import {
  cities,
  fawry,
  gedia,
  kashier,
  paymentMethods,
  paymob,
  zones,
  cash,
  googleAuthSettings,
  appleAuthSettings,
  facebookPixels,
  tiktokPixels,
  googleAnalytics,
} from "../../models/schema";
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
      city_id: zones.city_id,
      price: zones.price,
    })
    .from(zones)
    .where(and(...conditions));

  const formatted = list.map((z) => ({
    id: z.id,
    name: getLocalizedText(z.name, lang),
    city_id: z.city_id,
    price: Number(z.price),
  }));

  return SuccessResponse(res, { zones: formatted }, 200);
}

export type AutoPaymentDefaultName =
  | "paymob"
  | "paymob_wallet"
  | "fawry"
  | "gedia"
  | "cash"
  | "kashier";

export interface AutoPaymentMethodItem {
  name: string;
  logo: string | null;
  default_name: AutoPaymentDefaultName;
}

// 3. Active Payment Methods (not paginated, localized name & description, icon) + active auto gateways
export async function getUserPaymentMethods(req: Request, res: Response) {
  const db = req.db;
  const lang = extractLang(req);

  const [list, [paymobRow], [fawryRow], [gediaRow], [kashierRow], [cashRow]] = await Promise.all([
    db
      .select({
        id: paymentMethods.id,
        name: paymentMethods.name,
        description: paymentMethods.description,
        icon: paymentMethods.icon,
      })
      .from(paymentMethods)
      .where(eq(paymentMethods.status, true)),
    db
      .select({
        name: paymob.name,
        logo: paymob.logo,
        status: paymob.status,
        wallet_name: paymob.wallet_name,
        wallet_logo: paymob.wallet_logo,
        wallet_status: paymob.wallet_status,
      })
      .from(paymob)
      .limit(1),
    db
      .select({ name: fawry.name, logo: fawry.logo })
      .from(fawry)
      .where(eq(fawry.status, true))
      .limit(1),
    db
      .select({ name: gedia.name, logo: gedia.logo })
      .from(gedia)
      .where(eq(gedia.status, true))
      .limit(1),
    db
      .select({ name: kashier.name, logo: kashier.logo })
      .from(kashier)
      .where(eq(kashier.status, true))
      .limit(1),
    db
      .select({ name: cash.name, logo: cash.logo, status: cash.status })
      .from(cash)
      .limit(1),
  ]);

  const formatted = list.map((pm) => ({
    id: pm.id,
    name: getLocalizedText(pm.name, lang),
    description: pm.description ? getLocalizedText(pm.description, lang) : null,
    icon: pm.icon,
  }));

  const autoPaymentMethods: AutoPaymentMethodItem[] = [];

  if (paymobRow?.status) {
    autoPaymentMethods.push({
      name: getLocalizedText(paymobRow.name, lang),
      logo: paymobRow.logo ?? null,
      default_name: "paymob",
    });
  }

  if (paymobRow?.wallet_status) {
    autoPaymentMethods.push({
      name: getLocalizedText(paymobRow.wallet_name, lang),
      logo: paymobRow.wallet_logo ?? null,
      default_name: "paymob_wallet",
    });
  }

  const singleGateways: Array<{
    row: { name: unknown; logo: string | null } | undefined;
    default_name: AutoPaymentDefaultName;
  }> = [
    { row: fawryRow, default_name: "fawry" },
    { row: gediaRow, default_name: "gedia" },
    { row: kashierRow, default_name: "kashier" },
  ];

  for (const gw of singleGateways) {
    if (gw.row) {
      autoPaymentMethods.push({
        name: getLocalizedText(gw.row.name, lang),
        logo: gw.row.logo ?? null,
        default_name: gw.default_name,
      });
    }
  }

  // Add cash if it exists and is active, or add default cash if no record exists
  if (cashRow) {
    if (cashRow.status) {
      autoPaymentMethods.push({
        name: getLocalizedText(cashRow.name, lang),
        logo: cashRow.logo ?? null,
        default_name: "cash",
      });
    }
  } else {
    // If no cash record exists, add default cash entry
    autoPaymentMethods.push({
      name: "cash",
      logo: null,
      default_name: "cash",
    });
  }

  return SuccessResponse(
    res,
    {
      payment_methods: formatted,
      auto_payment_methods: autoPaymentMethods,
    },
    200
  );
}

// 4. OAuth Settings (Google & Apple)
export async function getUserOAuthSettings(req: Request, res: Response) {
  const db = req.db;

  const [[googleRow], [appleRow]] = await Promise.all([
    db
      .select({
        client_id: googleAuthSettings.client_id,
        status: googleAuthSettings.status,
      })
      .from(googleAuthSettings)
      .limit(1),
    db
      .select({
        client_id: appleAuthSettings.client_id,
        status: appleAuthSettings.status,
      })
      .from(appleAuthSettings)
      .limit(1),
  ]);

  // Determine google_status: false if empty, else return status
  const google_status = googleRow ? googleRow.status : false;
  const google_client_id = googleRow?.client_id || null;

  // Determine apple_status: false if empty, else return status
  const apple_status = appleRow ? appleRow.status : false;
  const apple_client_id = appleRow?.client_id || null;

  return SuccessResponse(
    res,
    {
      google_status,
      google_client_id,
      apple_status,
      apple_client_id,
    },
    200
  );
}

// 5. Tracking & Analytics Pixels (Facebook, TikTok, Google Analytics) - Public without auth
export async function getUserTrackingPixels(req: Request, res: Response) {
  const db = req.db;

  const [[facebookRow], [tiktokRow], [googleRow]] = await Promise.all([
    db
      .select({
        pixel_id: facebookPixels.pixel_id,
        status: facebookPixels.status,
      })
      .from(facebookPixels)
      .limit(1),
    db
      .select({
        pixel_id: tiktokPixels.pixel_id,
        status: tiktokPixels.status,
      })
      .from(tiktokPixels)
      .limit(1),
    db
      .select({
        tracking_id: googleAnalytics.tracking_id,
        analytics_property_id: googleAnalytics.analytics_property_id,
        status: googleAnalytics.status,
      })
      .from(googleAnalytics)
      .limit(1),
  ]);

  return SuccessResponse(
    res,
    {
      facebook_pixel: {
        pixel_id: facebookRow?.pixel_id || null,
        status: facebookRow ? facebookRow.status : false,
      },
      tiktok_pixel: {
        pixel_id: tiktokRow?.pixel_id || null,
        status: tiktokRow ? tiktokRow.status : false,
      },
      google_analytics: {
        tracking_id: googleRow?.tracking_id || null,
        analytics_property_id: googleRow?.analytics_property_id || null,
        status: googleRow ? googleRow.status : false,
      },
    },
    200
  );
}
