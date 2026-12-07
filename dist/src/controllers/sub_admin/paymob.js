"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.getPaymob = getPaymob;
exports.createOrUpdatePaymob = createOrUpdatePaymob;
const schema_1 = require("../../models/schema");
const drizzle_orm_1 = require("drizzle-orm");
const BadRequest_1 = require("../../Errors/BadRequest");
const response_1 = require("../../utils/response");
const localization_1 = require("../../utils/localization");
const imageService_1 = require("../../services/imageService");
// 1. View Paymob Configuration (Returns single record)
async function getPaymob(req, res) {
    const db = req.db;
    const lang = req.query.lang;
    const rows = await db.select().from(schema_1.paymob).limit(1);
    const host = req.get("host") || `${req.subdomain}.domain.com`;
    const fullCallbackUrl = `${req.protocol}://${host}/api/paymob_callback`;
    if (!rows[0]) {
        return (0, response_1.SuccessResponse)(res, {
            paymob: null,
            callback_url: `${req.subdomain}/api/paymob_callback`,
            full_callback_url: fullCallbackUrl,
        }, 200);
    }
    const item = rows[0];
    const callbackUrl = (item.callback_url || "{subdomain}/api/paymob_callback").replace("{subdomain}", req.subdomain);
    const formatted = {
        ...item,
        name: (0, localization_1.getLocalizedText)(item.name, lang),
        names: (0, localization_1.parseJsonIfNeeded)(item.name),
        wallet_name: item.wallet_name ? (0, localization_1.getLocalizedText)(item.wallet_name, lang) : null,
        wallet_names: item.wallet_name ? (0, localization_1.parseJsonIfNeeded)(item.wallet_name) : null,
        wallet_logo: item.wallet_logo ?? null,
        wallet_status: item.wallet_status,
        callback_url: callbackUrl,
        full_callback_url: fullCallbackUrl,
    };
    return (0, response_1.SuccessResponse)(res, { paymob: formatted }, 200);
}
function normalizeNullableId(value) {
    if (value === undefined || value === null)
        return null;
    const trimmed = String(value).trim();
    return trimmed ? trimmed : null;
}
// 2. Create or Update Paymob Configuration (Upsert)
async function createOrUpdatePaymob(req, res) {
    const db = req.db;
    const { name, api_key, integration_id, wallet_integration_id, wallet_name, wallet_status, hmac, type, status, } = req.body;
    const iframeId = req.body.iframe_id !== undefined ? req.body.iframe_id : req.body.iframid;
    const filesMap = (req.files || {});
    const logoInput = filesMap.logo?.[0] || req.file || req.body.logo;
    const walletLogoFile = filesMap.wallet_logo?.[0];
    const walletLogoInput = walletLogoFile || req.body.wallet_logo;
    const existing = await db.select().from(schema_1.paymob).limit(1);
    if (existing[0]) {
        // Update existing record
        const updateData = {};
        if (name !== undefined)
            updateData.name = name;
        if (api_key !== undefined)
            updateData.api_key = api_key;
        if (iframeId !== undefined)
            updateData.iframe_id = normalizeNullableId(iframeId);
        if (integration_id !== undefined)
            updateData.integration_id = normalizeNullableId(integration_id);
        if (wallet_integration_id !== undefined) {
            updateData.wallet_integration_id = normalizeNullableId(wallet_integration_id);
        }
        if (wallet_name !== undefined)
            updateData.wallet_name = wallet_name ?? null;
        if (wallet_status !== undefined)
            updateData.wallet_status = Boolean(wallet_status);
        if (hmac !== undefined)
            updateData.hmac = hmac;
        if (type !== undefined)
            updateData.type = type;
        if (status !== undefined)
            updateData.status = Boolean(status);
        if (logoInput) {
            updateData.logo = await (0, imageService_1.updateImage)(req, logoInput, "uploads", existing[0].logo);
        }
        if (walletLogoInput !== undefined) {
            if (!walletLogoFile && (req.body.wallet_logo === null || req.body.wallet_logo === "")) {
                if (existing[0].wallet_logo) {
                    await (0, imageService_1.deleteImage)(existing[0].wallet_logo);
                }
                updateData.wallet_logo = null;
            }
            else {
                updateData.wallet_logo = await (0, imageService_1.updateImage)(req, walletLogoInput, "uploads", existing[0].wallet_logo);
            }
        }
        await db.update(schema_1.paymob).set(updateData).where((0, drizzle_orm_1.eq)(schema_1.paymob.id, existing[0].id));
        const updated = await db.select().from(schema_1.paymob).where((0, drizzle_orm_1.eq)(schema_1.paymob.id, existing[0].id)).limit(1);
        const callbackUrl = (updated[0].callback_url || "{subdomain}/api/paymob_callback").replace("{subdomain}", req.subdomain);
        return (0, response_1.SuccessResponse)(res, {
            message: "Paymob settings updated successfully",
            paymob: {
                ...updated[0],
                name: (0, localization_1.parseJsonIfNeeded)(updated[0].name),
                wallet_name: updated[0].wallet_name ? (0, localization_1.parseJsonIfNeeded)(updated[0].wallet_name) : null,
                callback_url: callbackUrl,
            },
        }, 200);
    }
    else {
        // Create new record
        if (!logoInput) {
            throw new BadRequest_1.BadRequest("Logo image is required");
        }
        const logoUrl = await (0, imageService_1.uploadImage)(req, logoInput, "uploads");
        const walletLogoUrl = walletLogoInput ? await (0, imageService_1.uploadImage)(req, walletLogoInput, "uploads") : null;
        const callbackUrl = `${req.subdomain}/api/paymob_callback`;
        await db.insert(schema_1.paymob).values({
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
        const created = await db.select().from(schema_1.paymob).limit(1);
        return (0, response_1.SuccessResponse)(res, {
            message: "Paymob settings created successfully",
            paymob: {
                ...created[0],
                name: (0, localization_1.parseJsonIfNeeded)(created[0].name),
                wallet_name: created[0].wallet_name ? (0, localization_1.parseJsonIfNeeded)(created[0].wallet_name) : null,
                callback_url: callbackUrl,
            },
        }, 201);
    }
}
