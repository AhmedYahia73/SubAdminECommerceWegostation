import { Request, Response } from "express";
import { paymob } from "../../models/schema";
import { eq } from "drizzle-orm";
import { BadRequest } from "../../Errors/BadRequest";
import { SuccessResponse } from "../../utils/response";
import { getLocalizedText, parseJsonIfNeeded } from "../../utils/localization";
import { uploadImage, updateImage, deleteImage } from "../../services/imageService";

// 1. View Paymob Configuration (Returns single record)
export async function getPaymob(req: Request, res: Response) {
  const db = req.db;
  const lang = req.query.lang as string | undefined;

  const rows = await db.select().from(paymob).limit(1);
  const host = req.get("host") || `${req.subdomain}.domain.com`;
  const fullCallbackUrl = `${req.protocol}://${host}/api/paymob_callback`;

  if (!rows[0]) {
    return SuccessResponse(
      res,
      {
        paymob: null,
        callback_url: `${req.subdomain}/api/paymob_callback`,
        full_callback_url: fullCallbackUrl,
      },
      200
    );
  }

  const item = rows[0];
  const callbackUrl = (item.callback_url || "{subdomain}/api/paymob_callback").replace(
    "{subdomain}",
    req.subdomain
  );

  const formatted = {
    ...item,
    name: getLocalizedText(item.name, lang),
    names: parseJsonIfNeeded(item.name),
    wallet_name: item.wallet_name ? getLocalizedText(item.wallet_name, lang) : null,
    wallet_names: item.wallet_name ? parseJsonIfNeeded(item.wallet_name) : null,
    wallet_logo: item.wallet_logo ?? null,
    wallet_status: item.wallet_status,
    callback_url: callbackUrl,
    full_callback_url: fullCallbackUrl,
  };

  return SuccessResponse(res, { paymob: formatted }, 200);
}

function normalizeNullableId(value: unknown): string | null {
  if (value === undefined || value === null) return null;
  const trimmed = String(value).trim();
  return trimmed ? trimmed : null;
}

// 2. Create or Update Paymob Configuration (Upsert)
export async function createOrUpdatePaymob(req: Request, res: Response) {
  const db = req.db;
  const {
    name,
    api_key,
    integration_id,
    wallet_integration_id,
    wallet_name,
    wallet_status,
    hmac,
    type,
    status,
  } = req.body;
  const iframeId = req.body.iframe_id !== undefined ? req.body.iframe_id : req.body.iframid;
  const filesMap = (req.files || {}) as { [fieldname: string]: Express.Multer.File[] };
  const logoInput = filesMap.logo?.[0] || req.file || req.body.logo;
  const walletLogoFile = filesMap.wallet_logo?.[0];
  const walletLogoInput = walletLogoFile || req.body.wallet_logo;

  const existing = await db.select().from(paymob).limit(1);

  if (existing[0]) {
    // Update existing record
    const updateData: Partial<typeof paymob.$inferInsert> = {};

    if (name !== undefined) updateData.name = name;
    if (api_key !== undefined) updateData.api_key = api_key;
    if (iframeId !== undefined) updateData.iframe_id = normalizeNullableId(iframeId);
    if (integration_id !== undefined) updateData.integration_id = normalizeNullableId(integration_id);
    if (wallet_integration_id !== undefined) {
      updateData.wallet_integration_id = normalizeNullableId(wallet_integration_id);
    }
    if (wallet_name !== undefined) updateData.wallet_name = wallet_name ?? null;
    if (wallet_status !== undefined) updateData.wallet_status = Boolean(wallet_status);
    if (hmac !== undefined) updateData.hmac = hmac;
    if (type !== undefined) updateData.type = type;
    if (status !== undefined) updateData.status = Boolean(status);

    if (logoInput) {
      updateData.logo = await updateImage(req, logoInput, "uploads", existing[0].logo);
    }
    if (walletLogoInput !== undefined) {
      if (!walletLogoFile && (req.body.wallet_logo === null || req.body.wallet_logo === "")) {
        if (existing[0].wallet_logo) {
          await deleteImage(existing[0].wallet_logo);
        }
        updateData.wallet_logo = null;
      } else {
        updateData.wallet_logo = await updateImage(
          req,
          walletLogoInput,
          "uploads",
          existing[0].wallet_logo
        );
      }
    }

    await db.update(paymob).set(updateData).where(eq(paymob.id, existing[0].id));

    const updated = await db.select().from(paymob).where(eq(paymob.id, existing[0].id)).limit(1);
    const callbackUrl = (updated[0].callback_url || "{subdomain}/api/paymob_callback").replace(
      "{subdomain}",
      req.subdomain
    );

    return SuccessResponse(
      res,
      {
        message: "Paymob settings updated successfully",
        paymob: {
          ...updated[0],
          name: parseJsonIfNeeded(updated[0].name),
          wallet_name: updated[0].wallet_name ? parseJsonIfNeeded(updated[0].wallet_name) : null,
          callback_url: callbackUrl,
        },
      },
      200
    );
  } else {
    // Create new record
    if (!logoInput) {
      throw new BadRequest("Logo image is required");
    }

    const logoUrl = await uploadImage(req, logoInput, "uploads");
    const walletLogoUrl = walletLogoInput ? await uploadImage(req, walletLogoInput, "uploads") : null;
    const callbackUrl = `${req.subdomain}/api/paymob_callback`;

    await db.insert(paymob).values({
      name,
      logo: logoUrl,
      api_key,
      iframe_id: normalizeNullableId(iframeId),
      integration_id: normalizeNullableId(integration_id),
      wallet_integration_id: normalizeNullableId(wallet_integration_id),
      wallet_name: wallet_name ?? null,
      wallet_logo: walletLogoUrl,
      wallet_status: wallet_status !== undefined ? Boolean(wallet_status) : true,
      hmac,
      type: type || "test",
      status: status !== undefined ? Boolean(status) : true,
      callback_url: callbackUrl,
    });

    const created = await db.select().from(paymob).limit(1);

    return SuccessResponse(
      res,
      {
        message: "Paymob settings created successfully",
        paymob: {
          ...created[0],
          name: parseJsonIfNeeded(created[0].name),
          wallet_name: created[0].wallet_name ? parseJsonIfNeeded(created[0].wallet_name) : null,
          callback_url: callbackUrl,
        },
      },
      201
    );
  }
}
