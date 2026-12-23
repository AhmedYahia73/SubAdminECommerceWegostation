import { Request, Response } from "express";
import { eq } from "drizzle-orm";
import { randomBytes, randomUUID } from "crypto";
import { posSettings, settings } from "../../models/schema";
import { ForbiddenError } from "../../Errors";
import { SuccessResponse } from "../../utils/response";
import { uploadImage, updateImage, deleteImage } from "../../services/imageService";
import {
  extractLang,
  getGoogleMapsUrl,
  getLocalizedText,
  parseJsonIfNeeded,
} from "../../utils/localization";

function normalizeNullableString(value: unknown): string | null {
  if (value === null || value === undefined) return null;
  const trimmed = String(value).trim();
  return trimmed.length > 0 ? trimmed : null;
}

function normalizeNullableJson(value: unknown): { [key: string]: string } | null {
  if (value === null || value === undefined || value === "") return null;
  const parsed = parseJsonIfNeeded(value);
  if (parsed && typeof parsed === "object" && !Array.isArray(parsed)) {
    return Object.keys(parsed).length > 0 ? parsed : null;
  }
  return null;
}

function generateSettingsApiKey(): string {
  return `ws_${randomUUID()}_${randomBytes(16).toString("hex")}`;
}

function normalizeCurrency(value: unknown): string {
  if (value === null || value === undefined) return "EGP";
  const trimmed = String(value).trim();
  return trimmed.length > 0 ? trimmed : "EGP";
}

function formatSettings(
  row: typeof settings.$inferSelect,
  lang?: string,
  includeApiKey = false,
  posEnabled = false
) {
  const brandNameObj = row.brand_name ? parseJsonIfNeeded(row.brand_name) : null;
  const {
    api_key,
    stock_purchase,
    online_with_pos,
    installment_interest_rate,
    installment_min_down_payment_percent,
    installment_max_months,
    ...rest
  } = row;
  return {
    ...rest,
    stockPurchase: Boolean(stock_purchase),
    onlineWithPos: Boolean(online_with_pos),
    installmentInterestRate: Number(installment_interest_rate ?? 0),
    installmentMinDownPaymentPercent: Number(installment_min_down_payment_percent ?? 0),
    installmentMaxMonths: Number(installment_max_months ?? 12),
    posEnabled: Boolean(posEnabled),
    currency: normalizeCurrency(row.currency),
    ...(includeApiKey ? { api_key: api_key || null } : {}),
    brand_name: brandNameObj,
    localized_brand_name: brandNameObj ? getLocalizedText(brandNameObj, lang) : null,
    map_url: getGoogleMapsUrl(row.lat, row.lng),
  };
}

async function getPosEnabled(db: Request["db"]): Promise<boolean> {
  const [row] = await db.select({ enabled: posSettings.enabled }).from(posSettings).limit(1);
  return Boolean(row?.enabled);
}

// 1. Fetch Tenant Settings
export async function getSettings(req: Request, res: Response) {
  const db = req.db;
  const lang = extractLang(req);
  const rows = await db.select().from(settings).limit(1);

  let current = rows[0] ?? null;
  if (current && !current.api_key) {
    const generatedKey = generateSettingsApiKey();
    await db
      .update(settings)
      .set({ api_key: generatedKey })
      .where(eq(settings.id, current.id));
    current = { ...current, api_key: generatedKey };
  }

  const posEnabled = await getPosEnabled(db);

  return SuccessResponse(
    res,
    { settings: current ? formatSettings(current, lang, true, posEnabled) : null },
    200
  );
}

// 2. Create (if empty) or Update (if exists) Tenant Settings
export async function createOrUpdateSettings(req: Request, res: Response) {
  const db = req.db;
  const lang = extractLang(req);
  const {
    whatsapp,
    instagram,
    tiktok,
    facebook,
    brand_name,
    logo,
    lat,
    lng,
    address,
    review_active,
    stockPurchase,
    onlineWithPos,
    installmentInterestRate,
    installmentMinDownPaymentPercent,
    installmentMaxMonths,
    currency,
    primaryColor,
    secondaryColor,
  } = req.body as {
    whatsapp?: string | null;
    instagram?: string | null;
    tiktok?: string | null;
    facebook?: string | null;
    brand_name?: { [key: string]: string } | string | null;
    logo?: string | null;
    lat?: number | string | null;
    lng?: number | string | null;
    address?: string | null;
    review_active?: boolean;
    stockPurchase?: boolean;
    onlineWithPos?: boolean;
    installmentInterestRate?: number;
    installmentMinDownPaymentPercent?: number;
    installmentMaxMonths?: number;
    currency?: string | null;
    primaryColor: string;
    secondaryColor?: string | null;
  };

  const [existing, posEnabled] = await Promise.all([
    db.select().from(settings).limit(1),
    getPosEnabled(db),
  ]);

  if (existing[0]) {
    if (
      !posEnabled &&
      ((stockPurchase !== undefined && Boolean(stockPurchase) !== Boolean(existing[0].stock_purchase)) ||
        (onlineWithPos !== undefined && Boolean(onlineWithPos) !== Boolean(existing[0].online_with_pos)) ||
        (installmentInterestRate !== undefined &&
          Number(installmentInterestRate) !== Number(existing[0].installment_interest_rate ?? 0)) ||
        (installmentMinDownPaymentPercent !== undefined &&
          Number(installmentMinDownPaymentPercent) !==
            Number(existing[0].installment_min_down_payment_percent ?? 0)) ||
        (installmentMaxMonths !== undefined &&
          Number(installmentMaxMonths) !== Number(existing[0].installment_max_months ?? 12)))
    ) {
      throw new ForbiddenError("POS is not enabled");
    }

    const updateData: Partial<typeof settings.$inferInsert> = {};

    if (whatsapp !== undefined) updateData.whatsapp = normalizeNullableString(whatsapp);
    if (instagram !== undefined) updateData.instagram = normalizeNullableString(instagram);
    if (tiktok !== undefined) updateData.tiktok = normalizeNullableString(tiktok);
    if (facebook !== undefined) updateData.facebook = normalizeNullableString(facebook);
    if (brand_name !== undefined) updateData.brand_name = normalizeNullableJson(brand_name);
    if (lat !== undefined) updateData.lat = normalizeNullableString(lat);
    if (lng !== undefined) updateData.lng = normalizeNullableString(lng);
    if (address !== undefined) updateData.address = normalizeNullableString(address);
    if (review_active !== undefined) updateData.review_active = Boolean(review_active);
    if (stockPurchase !== undefined) updateData.stock_purchase = Boolean(stockPurchase);
    if (onlineWithPos !== undefined) updateData.online_with_pos = Boolean(onlineWithPos);
    if (installmentInterestRate !== undefined) {
      updateData.installment_interest_rate = Number(installmentInterestRate).toFixed(2);
    }
    if (installmentMinDownPaymentPercent !== undefined) {
      updateData.installment_min_down_payment_percent =
        Number(installmentMinDownPaymentPercent).toFixed(2);
    }
    if (installmentMaxMonths !== undefined) {
      updateData.installment_max_months = Math.trunc(Number(installmentMaxMonths));
    }
    if (currency !== undefined) updateData.currency = normalizeCurrency(currency);
    if (primaryColor !== undefined) updateData.primaryColor = String(primaryColor).trim();
    if (secondaryColor !== undefined) {
      updateData.secondaryColor = normalizeNullableString(secondaryColor);
    }

    if (req.file) {
      const uploadedUrl = await updateImage(req, req.file, "uploads", existing[0].logo);
      updateData.logo = uploadedUrl || null;
    } else if (logo !== undefined && logo !== existing[0].logo) {
      if (logo === null || String(logo).trim() === "") {
        await deleteImage(existing[0].logo);
        updateData.logo = null;
      } else {
        const uploadedUrl = await updateImage(req, logo, "uploads", existing[0].logo);
        updateData.logo = uploadedUrl || null;
      }
    }

    if (Object.keys(updateData).length > 0) {
      await db.update(settings).set(updateData).where(eq(settings.id, existing[0].id));
    }

    const [updated] = await db
      .select()
      .from(settings)
      .where(eq(settings.id, existing[0].id))
      .limit(1);

    return SuccessResponse(
      res,
      {
        message: "Settings updated successfully",
        settings: formatSettings(updated, lang, false, posEnabled),
      },
      200
    );
  }

  if (
    !posEnabled &&
    (stockPurchase === true ||
      onlineWithPos === true ||
      (installmentInterestRate !== undefined && Number(installmentInterestRate) > 0) ||
      (installmentMinDownPaymentPercent !== undefined && Number(installmentMinDownPaymentPercent) > 0) ||
      (installmentMaxMonths !== undefined && Number(installmentMaxMonths) !== 12))
  ) {
    throw new ForbiddenError("POS is not enabled");
  }

  let logoUrl: string | null = null;
  if (req.file || (logo !== undefined && logo !== null && String(logo).trim() !== "")) {
    const uploadedUrl = await uploadImage(req, req.file || logo, "uploads");
    logoUrl = uploadedUrl || null;
  }

  await db.insert(settings).values({
    whatsapp: normalizeNullableString(whatsapp),
    instagram: normalizeNullableString(instagram),
    tiktok: normalizeNullableString(tiktok),
    facebook: normalizeNullableString(facebook),
    brand_name: normalizeNullableJson(brand_name),
    logo: logoUrl,
    lat: normalizeNullableString(lat),
    lng: normalizeNullableString(lng),
    address: normalizeNullableString(address),
    review_active: review_active !== undefined ? Boolean(review_active) : false,
    stock_purchase: stockPurchase !== undefined ? Boolean(stockPurchase) : false,
    online_with_pos: onlineWithPos !== undefined ? Boolean(onlineWithPos) : false,
    installment_interest_rate:
      installmentInterestRate !== undefined ? Number(installmentInterestRate).toFixed(2) : "0.00",
    installment_min_down_payment_percent:
      installmentMinDownPaymentPercent !== undefined
        ? Number(installmentMinDownPaymentPercent).toFixed(2)
        : "0.00",
    installment_max_months:
      installmentMaxMonths !== undefined ? Math.trunc(Number(installmentMaxMonths)) : 12,
    api_key: generateSettingsApiKey(),
    currency: normalizeCurrency(currency),
    primaryColor: String(primaryColor).trim(),
    secondaryColor: normalizeNullableString(secondaryColor),
  });

  const [created] = await db.select().from(settings).limit(1);

  return SuccessResponse(
    res,
    {
      message: "Settings created successfully",
      settings: formatSettings(created, lang, false, posEnabled),
    },
    201
  );
}
