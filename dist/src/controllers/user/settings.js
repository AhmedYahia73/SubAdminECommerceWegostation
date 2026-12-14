"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.getUserSettings = getUserSettings;
const schema_1 = require("../../models/schema");
const response_1 = require("../../utils/response");
const localization_1 = require("../../utils/localization");
async function getUserSettings(req, res) {
    const db = req.db;
    const lang = (0, localization_1.extractLang)(req);
    const rows = await db
        .select({
        id: schema_1.settings.id,
        whatsapp: schema_1.settings.whatsapp,
        instagram: schema_1.settings.instagram,
        tiktok: schema_1.settings.tiktok,
        facebook: schema_1.settings.facebook,
        brand_name: schema_1.settings.brand_name,
        logo: schema_1.settings.logo,
        lat: schema_1.settings.lat,
        lng: schema_1.settings.lng,
        address: schema_1.settings.address,
        review_active: schema_1.settings.review_active,
        currency: schema_1.settings.currency,
        primaryColor: schema_1.settings.primaryColor,
        secondaryColor: schema_1.settings.secondaryColor,
    })
        .from(schema_1.settings)
        .limit(1);
    const row = rows[0];
    if (!row) {
        return (0, response_1.SuccessResponse)(res, { settings: null }, 200);
    }
    return (0, response_1.SuccessResponse)(res, {
        settings: {
            ...row,
            currency: row.currency && row.currency.trim() ? row.currency.trim() : "EGP",
            brand_name: row.brand_name ? (0, localization_1.getLocalizedText)(row.brand_name, lang) : null,
            map_url: (0, localization_1.getGoogleMapsUrl)(row.lat, row.lng),
        },
    }, 200);
}
