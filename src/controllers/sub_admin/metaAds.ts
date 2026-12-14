import { Request, Response } from "express";
import { randomUUID } from "crypto";
import { eq } from "drizzle-orm";
import { metaAds } from "../../models/schema";
import { SuccessResponse } from "../../utils/response";
import {
  fetchMetaAdsInsights,
  MetaDatePreset,
  MetaInsightLevel,
  normalizeAdAccountId,
} from "../../services/metaAdsService";

// 1. Fetch Meta Ads Configuration
export async function getMetaAds(req: Request, res: Response) {
  const db = req.db;
  const [config] = await db.select().from(metaAds).limit(1);

  return SuccessResponse(res, { meta_ads: config || null }, 200);
}

// 2. Upsert Meta Ads Configuration (Create if not exists, Update if exists)
export async function upsertMetaAds(req: Request, res: Response) {
  const db = req.db;
  const {
    ad_account_id,
    access_token,
    app_id,
    app_secret,
    pixel_id,
    api_version,
    status,
  } = req.body as {
    ad_account_id: string;
    access_token: string;
    app_id?: string | null;
    app_secret?: string | null;
    pixel_id?: string | null;
    api_version?: string;
    status?: boolean;
  };

  const normalizedAccountId = normalizeAdAccountId(ad_account_id);
  const normalizedVersion = api_version
    ? api_version.trim().startsWith("v")
      ? api_version.trim()
      : `v${api_version.trim()}`
    : undefined;

  const [existing] = await db.select().from(metaAds).limit(1);

  if (existing) {
    const updateData: Partial<typeof metaAds.$inferInsert> = {
      ad_account_id: normalizedAccountId,
      access_token: access_token.trim(),
    };

    if (app_id !== undefined) {
      updateData.app_id = app_id ? app_id.trim() : null;
    }
    if (app_secret !== undefined) {
      updateData.app_secret = app_secret ? app_secret.trim() : null;
    }
    if (pixel_id !== undefined) {
      updateData.pixel_id = pixel_id ? pixel_id.trim() : null;
    }
    if (normalizedVersion !== undefined) {
      updateData.api_version = normalizedVersion;
    }
    if (status !== undefined) {
      updateData.status = Boolean(status);
    }

    await db.update(metaAds).set(updateData).where(eq(metaAds.id, existing.id));

    const [updated] = await db
      .select()
      .from(metaAds)
      .where(eq(metaAds.id, existing.id))
      .limit(1);

    return SuccessResponse(
      res,
      {
        message: "Meta Ads settings updated successfully",
        meta_ads: updated,
      },
      200
    );
  }

  const id = randomUUID();
  await db.insert(metaAds).values({
    id,
    ad_account_id: normalizedAccountId,
    access_token: access_token.trim(),
    app_id: app_id ? app_id.trim() : null,
    app_secret: app_secret ? app_secret.trim() : null,
    pixel_id: pixel_id ? pixel_id.trim() : null,
    api_version: normalizedVersion || "v21.0",
    status: status !== undefined ? Boolean(status) : true,
  });

  const [created] = await db
    .select()
    .from(metaAds)
    .where(eq(metaAds.id, id))
    .limit(1);

  return SuccessResponse(
    res,
    {
      message: "Meta Ads settings created successfully",
      meta_ads: created,
    },
    201
  );
}

// 3. Fetch Live Meta Ads Insights (Conversion Rate, ROAS, CPA, Spend, Funnel, etc.)
export async function getMetaAdsInsights(req: Request, res: Response) {
  const db = req.db;
  const {
    date_preset,
    since,
    until,
    level,
    time_increment,
    conversion_action,
  } = req.query as {
    date_preset?: MetaDatePreset;
    since?: string;
    until?: string;
    level?: MetaInsightLevel;
    time_increment?: string;
    conversion_action?: string;
  };

  const insights = await fetchMetaAdsInsights(db, {
    date_preset,
    since,
    until,
    level,
    time_increment,
    conversion_action,
  });

  return SuccessResponse(res, insights, 200);
}
