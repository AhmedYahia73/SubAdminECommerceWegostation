import { Request, Response } from "express";
import { eq } from "drizzle-orm";
import { boosta } from "../../models/schema";
import { SuccessResponse } from "../../utils/response";

// 1. View Boosta Configuration (Fetches first record)
export async function getBoosta(req: Request, res: Response) {
  const db = req.db;
  const rows = await db.select().from(boosta).limit(1);

  return SuccessResponse(res, { boosta: rows[0] || null }, 200);
}

// 2. Create or Update Boosta Configuration (Update if exists, Create if not)
export async function createOrUpdateBoosta(req: Request, res: Response) {
  const db = req.db;
  const { api_key, business_location_id, webhook_secret, environment, status } = req.body as {
    api_key: string;
    business_location_id?: string | null;
    webhook_secret?: string | null;
    environment?: "Staging" | "Live";
    status?: boolean;
  };

  const existing = await db.select().from(boosta).limit(1);

  if (existing[0]) {
    const updateData: Partial<typeof boosta.$inferInsert> = {};

    if (api_key !== undefined) updateData.api_key = api_key.trim();
    if (business_location_id !== undefined) {
      updateData.business_location_id = business_location_id ? business_location_id.trim() : null;
    }
    if (webhook_secret !== undefined) {
      updateData.webhook_secret = webhook_secret ? webhook_secret.trim() : null;
    }
    if (environment !== undefined) updateData.environment = environment;
    if (status !== undefined) updateData.status = Boolean(status);

    if (Object.keys(updateData).length > 0) {
      await db.update(boosta).set(updateData).where(eq(boosta.id, existing[0].id));
    }

    const [updated] = await db
      .select()
      .from(boosta)
      .where(eq(boosta.id, existing[0].id))
      .limit(1);

    return SuccessResponse(
      res,
      {
        message: "Boosta settings updated successfully",
        boosta: updated,
      },
      200
    );
  }

  await db.insert(boosta).values({
    api_key: api_key.trim(),
    business_location_id: business_location_id ? business_location_id.trim() : null,
    webhook_secret: webhook_secret ? webhook_secret.trim() : null,
    environment: environment || "Live",
    status: status !== undefined ? Boolean(status) : true,
  });

  const [created] = await db.select().from(boosta).limit(1);

  return SuccessResponse(
    res,
    {
      message: "Boosta settings created successfully",
      boosta: created,
    },
    201
  );
}
