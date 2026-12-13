"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.getSmtpSettings = getSmtpSettings;
exports.upsertSmtpSettings = upsertSmtpSettings;
exports.testSmtpSettings = testSmtpSettings;
const crypto_1 = require("crypto");
const drizzle_orm_1 = require("drizzle-orm");
const schema_1 = require("../../models/schema");
const Errors_1 = require("../../Errors");
const response_1 = require("../../utils/response");
const sendEmails_1 = require("../../utils/sendEmails");
async function getSmtpSettings(req, res) {
    const db = req.db;
    const [settings] = await db.select().from(schema_1.smtp).limit(1);
    return (0, response_1.SuccessResponse)(res, {
        smtp: settings || null,
    }, 200);
}
async function upsertSmtpSettings(req, res) {
    const db = req.db;
    const { mail_host, mail_port, mail_username, mail_password, mail_encryption, mail_from_address, mail_from_name, } = req.body;
    const payload = {
        mail_host: mail_host.trim(),
        mail_port: Number(mail_port),
        mail_username: mail_username.trim(),
        mail_password: mail_password.trim(),
        mail_encryption: mail_encryption.trim().toLowerCase(),
        mail_from_address: mail_from_address.trim(),
        mail_from_name: mail_from_name.trim(),
    };
    const [existing] = await db.select().from(schema_1.smtp).limit(1);
    if (existing) {
        await db.update(schema_1.smtp).set(payload).where((0, drizzle_orm_1.eq)(schema_1.smtp.id, existing.id));
        const [updated] = await db
            .select()
            .from(schema_1.smtp)
            .where((0, drizzle_orm_1.eq)(schema_1.smtp.id, existing.id))
            .limit(1);
        return (0, response_1.SuccessResponse)(res, {
            message: "SMTP settings updated successfully",
            smtp: updated,
        }, 200);
    }
    const id = (0, crypto_1.randomUUID)();
    await db.insert(schema_1.smtp).values({
        id,
        ...payload,
    });
    const [created] = await db.select().from(schema_1.smtp).where((0, drizzle_orm_1.eq)(schema_1.smtp.id, id)).limit(1);
    return (0, response_1.SuccessResponse)(res, {
        message: "SMTP settings created successfully",
        smtp: created,
    }, 201);
}
async function testSmtpSettings(req, res) {
    const db = req.db;
    const { email } = req.body;
    const [settings] = await db.select().from(schema_1.smtp).limit(1);
    if (!settings) {
        throw new Errors_1.NotFound("SMTP settings are not configured yet");
    }
    try {
        const info = await (0, sendEmails_1.sendTestSmtpEmail)(settings, email.trim());
        return (0, response_1.SuccessResponse)(res, {
            message: "Test email sent successfully",
            email: email.trim(),
            messageId: info.messageId,
        }, 200);
    }
    catch (err) {
        throw new Errors_1.BadRequest(`SMTP test failed: ${err?.message || "Unable to send test email"}`);
    }
}
