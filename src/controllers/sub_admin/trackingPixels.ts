import { Request, Response } from "express";
import { randomUUID } from "crypto";
import { eq } from "drizzle-orm";
import { facebookPixels, tiktokPixels, googleAnalytics } from "../../models/schema";
import { SuccessResponse } from "../../utils/response";

export async function getFacebookPixel(req: Request, res: Response) {
  const db = req.db;
  const [pixel] = await db.select().from(facebookPixels).limit(1);

  return SuccessResponse(
    res,
    {
      facebook_pixel: pixel || null,
    },
    200
  );
}

export async function upsertFacebookPixel(req: Request, res: Response) {
  const db = req.db;
  const { pixel_id, status } = req.body as {
    pixel_id: string;
    status?: boolean;
  };

  const [existing] = await db.select().from(facebookPixels).limit(1);

  if (existing) {
    await db
      .update(facebookPixels)
      .set({
        pixel_id: pixel_id.trim(),
        ...(status !== undefined ? { status } : {}),
      })
      .where(eq(facebookPixels.id, existing.id));

    const [updated] = await db
      .select()
      .from(facebookPixels)
      .where(eq(facebookPixels.id, existing.id))
      .limit(1);

    return SuccessResponse(
      res,
      {
        message: "Facebook pixel updated successfully",
        facebook_pixel: updated,
      },
      200
    );
  }

  const id = randomUUID();
  await db.insert(facebookPixels).values({
    id,
    pixel_id: pixel_id.trim(),
    status: status ?? true,
  });

  const [created] = await db
    .select()
    .from(facebookPixels)
    .where(eq(facebookPixels.id, id))
    .limit(1);

  return SuccessResponse(
    res,
    {
      message: "Facebook pixel created successfully",
      facebook_pixel: created,
    },
    201
  );
}

export async function getTiktokPixel(req: Request, res: Response) {
  const db = req.db;
  const [pixel] = await db.select().from(tiktokPixels).limit(1);

  return SuccessResponse(
    res,
    {
      tiktok_pixel: pixel || null,
    },
    200
  );
}

export async function upsertTiktokPixel(req: Request, res: Response) {
  const db = req.db;
  const { pixel_id, access_token, status } = req.body as {
    pixel_id: string;
    access_token?: string | null;
    status?: boolean;
  };

  const [existing] = await db.select().from(tiktokPixels).limit(1);

  if (existing) {
    await db
      .update(tiktokPixels)
      .set({
        pixel_id: pixel_id.trim(),
        ...(access_token !== undefined
          ? { access_token: access_token ? access_token.trim() : null }
          : {}),
        ...(status !== undefined ? { status } : {}),
      })
      .where(eq(tiktokPixels.id, existing.id));

    const [updated] = await db
      .select()
      .from(tiktokPixels)
      .where(eq(tiktokPixels.id, existing.id))
      .limit(1);

    return SuccessResponse(
      res,
      {
        message: "TikTok pixel updated successfully",
        tiktok_pixel: updated,
      },
      200
    );
  }

  const id = randomUUID();
  await db.insert(tiktokPixels).values({
    id,
    pixel_id: pixel_id.trim(),
    access_token: access_token ? access_token.trim() : null,
    status: status ?? true,
  });

  const [created] = await db
    .select()
    .from(tiktokPixels)
    .where(eq(tiktokPixels.id, id))
    .limit(1);

  return SuccessResponse(
    res,
    {
      message: "TikTok pixel created successfully",
      tiktok_pixel: created,
    },
    201
  );
}

export async function getGoogleAnalytics(req: Request, res: Response) {
  const db = req.db;
  const [analytics] = await db.select().from(googleAnalytics).limit(1);

  return SuccessResponse(
    res,
    {
      google_analytics: analytics || null,
    },
    200
  );
}

export async function upsertGoogleAnalytics(req: Request, res: Response) {
  const db = req.db;
  const { tracking_id, analytics_property_id, status } = req.body as {
    tracking_id: string;
    analytics_property_id: string;
    status?: boolean;
  };

  const [existing] = await db.select().from(googleAnalytics).limit(1);

  if (existing) {
    await db
      .update(googleAnalytics)
      .set({
        tracking_id: tracking_id.trim(),
        analytics_property_id: analytics_property_id.trim(),
        ...(status !== undefined ? { status } : {}),
      })
      .where(eq(googleAnalytics.id, existing.id));

    const [updated] = await db
      .select()
      .from(googleAnalytics)
      .where(eq(googleAnalytics.id, existing.id))
      .limit(1);

    return SuccessResponse(
      res,
      {
        message: "Google Analytics settings updated successfully",
        google_analytics: updated,
      },
      200
    );
  }

  const id = randomUUID();
  await db.insert(googleAnalytics).values({
    id,
    tracking_id: tracking_id.trim(),
    analytics_property_id: analytics_property_id.trim(),
    status: status ?? false,
  });

  const [created] = await db
    .select()
    .from(googleAnalytics)
    .where(eq(googleAnalytics.id, id))
    .limit(1);

  return SuccessResponse(
    res,
    {
      message: "Google Analytics settings created successfully",
      google_analytics: created,
    },
    201
  );
}
