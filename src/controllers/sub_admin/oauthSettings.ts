import { Request, Response } from "express";
import { randomUUID } from "crypto";
import { eq } from "drizzle-orm";
import { googleAuthSettings, appleAuthSettings } from "../../models/schema";
import { SuccessResponse } from "../../utils/response";

export async function getGoogleAuthSettings(req: Request, res: Response) {
  const db = req.db;
  const [settings] = await db.select().from(googleAuthSettings).limit(1);

  return SuccessResponse(
    res,
    {
      google_auth: settings || null,
    },
    200
  );
}

export async function upsertGoogleAuthSettings(req: Request, res: Response) {
  const db = req.db;
  const { client_id, client_secret, status } = req.body as {
    client_id: string;
    client_secret: string;
    status?: boolean;
  };

  const [existing] = await db.select().from(googleAuthSettings).limit(1);

  if (existing) {
    await db
      .update(googleAuthSettings)
      .set({
        client_id: client_id.trim(),
        client_secret: client_secret.trim(),
        ...(status !== undefined ? { status } : {}),
      })
      .where(eq(googleAuthSettings.id, existing.id));

    const [updated] = await db
      .select()
      .from(googleAuthSettings)
      .where(eq(googleAuthSettings.id, existing.id))
      .limit(1);

    return SuccessResponse(
      res,
      {
        message: "Google auth settings updated successfully",
        google_auth: updated,
      },
      200
    );
  }

  const id = randomUUID();
  await db.insert(googleAuthSettings).values({
    id,
    client_id: client_id.trim(),
    client_secret: client_secret.trim(),
    status: status ?? false,
  });

  const [created] = await db
    .select()
    .from(googleAuthSettings)
    .where(eq(googleAuthSettings.id, id))
    .limit(1);

  return SuccessResponse(
    res,
    {
      message: "Google auth settings created successfully",
      google_auth: created,
    },
    201
  );
}

export async function getAppleAuthSettings(req: Request, res: Response) {
  const db = req.db;
  const [settings] = await db.select().from(appleAuthSettings).limit(1);

  return SuccessResponse(
    res,
    {
      apple_auth: settings || null,
    },
    200
  );
}

export async function upsertAppleAuthSettings(req: Request, res: Response) {
  const db = req.db;
  const { client_id, team_id, key_id, private_key, status } = req.body as {
    client_id: string;
    team_id: string;
    key_id: string;
    private_key: string;
    status?: boolean;
  };

  const [existing] = await db.select().from(appleAuthSettings).limit(1);

  if (existing) {
    await db
      .update(appleAuthSettings)
      .set({
        client_id: client_id.trim(),
        team_id: team_id.trim(),
        key_id: key_id.trim(),
        private_key: private_key.trim(),
        ...(status !== undefined ? { status } : {}),
      })
      .where(eq(appleAuthSettings.id, existing.id));

    const [updated] = await db
      .select()
      .from(appleAuthSettings)
      .where(eq(appleAuthSettings.id, existing.id))
      .limit(1);

    return SuccessResponse(
      res,
      {
        message: "Apple auth settings updated successfully",
        apple_auth: updated,
      },
      200
    );
  }

  const id = randomUUID();
  await db.insert(appleAuthSettings).values({
    id,
    client_id: client_id.trim(),
    team_id: team_id.trim(),
    key_id: key_id.trim(),
    private_key: private_key.trim(),
    status: status ?? false,
  });

  const [created] = await db
    .select()
    .from(appleAuthSettings)
    .where(eq(appleAuthSettings.id, id))
    .limit(1);

  return SuccessResponse(
    res,
    {
      message: "Apple auth settings created successfully",
      apple_auth: created,
    },
    201
  );
}
