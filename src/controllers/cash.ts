import { Request, Response } from "express";
import { cash } from "../models/schema";
import { eq } from "drizzle-orm";
import { SuccessResponse } from "../utils/response";
import { BadRequest } from "../Errors";
import { updateImage } from "../services/imageService";
import { extractLang, getLocalizedText, parseJsonIfNeeded } from "../utils/localization";

/**
 * 1. Get Cash Settings
 * Fetch existing cash settings, or return empty if not exists
 */
export async function getCash(req: Request, res: Response) {
  const db = req.db;
  const lang = extractLang(req);
  const [cashRecord] = await db
    .select()
    .from(cash)
    .limit(1);

  if (!cashRecord) {
    // Return empty response if no cash settings exist
    return SuccessResponse(
      res,
      {
        cash: null,
        message: "No cash settings found",
      },
      200
    );
  }

  return SuccessResponse(
    res,
    {
      cash: {
        ...cashRecord,
        name: getLocalizedText(cashRecord.name, lang),
        names: parseJsonIfNeeded(cashRecord.name),
      },
    },
    200
  );
}

/**
 * 2. Create Cash Settings (if not exists)
 */
export async function createCash(req: Request, res: Response) {
  const db = req.db;
  const { name, status } = req.body;
  const logoInput = req.file || req.body.logo;

  // Check if cash settings already exist
  const [existing] = await db
    .select()
    .from(cash)
    .limit(1);

  if (existing) {
    throw new BadRequest("Cash settings already exist. Use update endpoint instead.");
  }

  // Handle logo upload (file or URL)
  let logoUrl = "";
  if (logoInput) {
    logoUrl = await updateImage(req, logoInput, "uploads/cash");
  }

  // Create new cash record
  await db.insert(cash).values({
    name,
    status: status !== undefined ? status : true,
    logo: logoUrl || null,
  });

  return SuccessResponse(
    res,
    {
      message: "Cash settings created successfully",
    },
    201
  );
}

/**
 * 3. Update Cash Settings (fetch if exists, otherwise create)
 */
export async function updateCash(req: Request, res: Response) {
  const db = req.db;
  const { name, status } = req.body;
  const logoInput = req.file || req.body.logo;

  // Try to get existing cash settings
  const [existing] = await db
    .select()
    .from(cash)
    .limit(1);

  // Prepare update data
  const updateData: any = {};

  if (name !== undefined && name !== null) {
    updateData.name = name;
  }

  if (status !== undefined && status !== null) {
    updateData.status = status;
  }

  // Handle logo update (file or URL)
  if (logoInput) {
    updateData.logo = await updateImage(
      req,
      logoInput,
      "uploads/cash",
      existing?.logo
    );
  }

  // If no existing record, create it
  if (!existing) {
    if (Object.keys(updateData).length === 0) {
      throw new BadRequest("No data provided to create cash settings");
    }

    await db.insert(cash).values({
      name: updateData.name || { ar: "الدفع نقدياً عند الاستلام (كاش)", en: "Cash on Delivery (COD)" },
      status: updateData.status !== undefined ? updateData.status : true,
      logo: updateData.logo || null,
    });

    return SuccessResponse(
      res,
      {
        message: "Cash settings created successfully",
      },
      201
    );
  }

  // Update existing record
  if (Object.keys(updateData).length > 0) {
    await db.update(cash).set(updateData).where(eq(cash.id, existing.id));
  }

  return SuccessResponse(
    res,
    {
      message: "Cash settings updated successfully",
    },
    200
  );
}
