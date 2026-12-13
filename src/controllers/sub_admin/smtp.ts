import { Request, Response } from "express";
import { randomUUID } from "crypto";
import { eq } from "drizzle-orm";
import { smtp } from "../../models/schema";
import { BadRequest, NotFound } from "../../Errors";
import { SuccessResponse } from "../../utils/response";
import { sendTestSmtpEmail } from "../../utils/sendEmails";

export async function getSmtpSettings(req: Request, res: Response) {
  const db = req.db;
  const [settings] = await db.select().from(smtp).limit(1);

  return SuccessResponse(
    res,
    {
      smtp: settings || null,
    },
    200
  );
}

export async function upsertSmtpSettings(req: Request, res: Response) {
  const db = req.db;
  const {
    mail_host,
    mail_port,
    mail_username,
    mail_password,
    mail_encryption,
    mail_from_address,
    mail_from_name,
  } = req.body as {
    mail_host: string;
    mail_port: number;
    mail_username: string;
    mail_password: string;
    mail_encryption: "ssl" | "tls" | "none";
    mail_from_address: string;
    mail_from_name: string;
  };

  const payload = {
    mail_host: mail_host.trim(),
    mail_port: Number(mail_port),
    mail_username: mail_username.trim(),
    mail_password: mail_password.trim(),
    mail_encryption: mail_encryption.trim().toLowerCase(),
    mail_from_address: mail_from_address.trim(),
    mail_from_name: mail_from_name.trim(),
  };

  const [existing] = await db.select().from(smtp).limit(1);

  if (existing) {
    await db.update(smtp).set(payload).where(eq(smtp.id, existing.id));

    const [updated] = await db
      .select()
      .from(smtp)
      .where(eq(smtp.id, existing.id))
      .limit(1);

    return SuccessResponse(
      res,
      {
        message: "SMTP settings updated successfully",
        smtp: updated,
      },
      200
    );
  }

  const id = randomUUID();
  await db.insert(smtp).values({
    id,
    ...payload,
  });

  const [created] = await db.select().from(smtp).where(eq(smtp.id, id)).limit(1);

  return SuccessResponse(
    res,
    {
      message: "SMTP settings created successfully",
      smtp: created,
    },
    201
  );
}

export async function testSmtpSettings(req: Request, res: Response) {
  const db = req.db;
  const { email } = req.body as { email: string };

  const [settings] = await db.select().from(smtp).limit(1);
  if (!settings) {
    throw new NotFound("SMTP settings are not configured yet");
  }

  try {
    const info = await sendTestSmtpEmail(settings, email.trim());
    return SuccessResponse(
      res,
      {
        message: "Test email sent successfully",
        email: email.trim(),
        messageId: info.messageId,
      },
      200
    );
  } catch (err: any) {
    throw new BadRequest(`SMTP test failed: ${err?.message || "Unable to send test email"}`);
  }
}
