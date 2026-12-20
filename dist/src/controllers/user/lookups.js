"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.getUserCities = getUserCities;
exports.getUserZones = getUserZones;
exports.getUserPaymentMethods = getUserPaymentMethods;
exports.getUserOAuthSettings = getUserOAuthSettings;
exports.getUserTrackingPixels = getUserTrackingPixels;
const drizzle_orm_1 = require("drizzle-orm");
const schema_1 = require("../../models/schema");
const response_1 = require("../../utils/response");
const localization_1 = require("../../utils/localization");
// 1. Active Cities (not paginated, localized name)
async function getUserCities(req, res) {
    const db = req.db;
    const lang = (0, localization_1.extractLang)(req);
    const list = await db
        .select({
        id: schema_1.cities.id,
        name: schema_1.cities.name,
    })
        .from(schema_1.cities)
        .where((0, drizzle_orm_1.eq)(schema_1.cities.status, true));
    const formatted = list.map((c) => ({
        id: c.id,
        name: (0, localization_1.getLocalizedText)(c.name, lang),
    }));
    return (0, response_1.SuccessResponse)(res, { cities: formatted }, 200);
}
// 2. Active Zones (optionally filtered by city_id, not paginated, localized name)
async function getUserZones(req, res) {
    const db = req.db;
    const lang = (0, localization_1.extractLang)(req);
    const cityId = req.query.city_id;
    const conditions = [(0, drizzle_orm_1.eq)(schema_1.zones.status, true)];
    if (cityId) {
        conditions.push((0, drizzle_orm_1.eq)(schema_1.zones.city_id, cityId));
    }
    const list = await db
        .select({
        id: schema_1.zones.id,
        name: schema_1.zones.name,
        city_id: schema_1.zones.city_id,
        price: schema_1.zones.price,
    })
        .from(schema_1.zones)
        .where((0, drizzle_orm_1.and)(...conditions));
    const formatted = list.map((z) => ({
        id: z.id,
        name: (0, localization_1.getLocalizedText)(z.name, lang),
        city_id: z.city_id,
        price: Number(z.price),
    }));
    return (0, response_1.SuccessResponse)(res, { zones: formatted }, 200);
}
// 3. Active Payment Methods (not paginated, localized name & description, icon) + active auto gateways
async function getUserPaymentMethods(req, res) {
    const db = req.db;
    const lang = (0, localization_1.extractLang)(req);
    const [list, [paymobRow], [fawryRow], [gediaRow], [kashierRow], [cashRow]] = await Promise.all([
        db
            .select({
            id: schema_1.paymentMethods.id,
            name: schema_1.paymentMethods.name,
            description: schema_1.paymentMethods.description,
            icon: schema_1.paymentMethods.icon,
        })
            .from(schema_1.paymentMethods)
            .where((0, drizzle_orm_1.eq)(schema_1.paymentMethods.status, true)),
        db
            .select({
            name: schema_1.paymob.name,
            logo: schema_1.paymob.logo,
            status: schema_1.paymob.status,
            wallet_name: schema_1.paymob.wallet_name,
            wallet_logo: schema_1.paymob.wallet_logo,
            wallet_status: schema_1.paymob.wallet_status,
        })
            .from(schema_1.paymob)
            .limit(1),
        db
            .select({ name: schema_1.fawry.name, logo: schema_1.fawry.logo })
            .from(schema_1.fawry)
            .where((0, drizzle_orm_1.eq)(schema_1.fawry.status, true))
            .limit(1),
        db
            .select({ name: schema_1.gedia.name, logo: schema_1.gedia.logo })
            .from(schema_1.gedia)
            .where((0, drizzle_orm_1.eq)(schema_1.gedia.status, true))
            .limit(1),
        db
            .select({ name: schema_1.kashier.name, logo: schema_1.kashier.logo })
            .from(schema_1.kashier)
            .where((0, drizzle_orm_1.eq)(schema_1.kashier.status, true))
            .limit(1),
        db
            .select({ name: schema_1.cash.name, logo: schema_1.cash.logo, status: schema_1.cash.status })
            .from(schema_1.cash)
            .limit(1),
    ]);
    const formatted = list.map((pm) => ({
        id: pm.id,
        name: (0, localization_1.getLocalizedText)(pm.name, lang),
        description: pm.description ? (0, localization_1.getLocalizedText)(pm.description, lang) : null,
        icon: pm.icon,
    }));
    const autoPaymentMethods = [];
    if (paymobRow?.status) {
        autoPaymentMethods.push({
            name: (0, localization_1.getLocalizedText)(paymobRow.name, lang),
            logo: paymobRow.logo ?? null,
            default_name: "paymob",
        });
    }
    if (paymobRow?.wallet_status) {
        autoPaymentMethods.push({
            name: (0, localization_1.getLocalizedText)(paymobRow.wallet_name, lang),
            logo: paymobRow.wallet_logo ?? null,
            default_name: "paymob_wallet",
        });
    }
    const singleGateways = [
        { row: fawryRow, default_name: "fawry" },
        { row: gediaRow, default_name: "gedia" },
        { row: kashierRow, default_name: "kashier" },
    ];
    for (const gw of singleGateways) {
        if (gw.row) {
            autoPaymentMethods.push({
                name: (0, localization_1.getLocalizedText)(gw.row.name, lang),
                logo: gw.row.logo ?? null,
                default_name: gw.default_name,
            });
        }
    }
    // Add cash if it exists and is active, or add default cash if no record exists
    if (cashRow) {
        if (cashRow.status) {
            autoPaymentMethods.push({
                name: (0, localization_1.getLocalizedText)(cashRow.name, lang),
                logo: cashRow.logo ?? null,
                default_name: "cash",
            });
        }
    }
    else {
        // If no cash record exists, add default cash entry
        autoPaymentMethods.push({
            name: "cash",
            logo: null,
            default_name: "cash",
        });
    }
    return (0, response_1.SuccessResponse)(res, {
        payment_methods: formatted,
        auto_payment_methods: autoPaymentMethods,
    }, 200);
}
// 4. OAuth Settings (Google & Apple)
async function getUserOAuthSettings(req, res) {
    const db = req.db;
    const [[googleRow], [appleRow]] = await Promise.all([
        db
            .select({
            client_id: schema_1.googleAuthSettings.client_id,
            status: schema_1.googleAuthSettings.status,
        })
            .from(schema_1.googleAuthSettings)
            .limit(1),
        db
            .select({
            client_id: schema_1.appleAuthSettings.client_id,
            status: schema_1.appleAuthSettings.status,
        })
            .from(schema_1.appleAuthSettings)
            .limit(1),
    ]);
    // Determine google_status: false if empty, else return status
    const google_status = googleRow ? googleRow.status : false;
    const google_client_id = googleRow?.client_id || null;
    // Determine apple_status: false if empty, else return status
    const apple_status = appleRow ? appleRow.status : false;
    const apple_client_id = appleRow?.client_id || null;
    return (0, response_1.SuccessResponse)(res, {
        google_status,
        google_client_id,
        apple_status,
        apple_client_id,
    }, 200);
}
// 5. Tracking & Analytics Pixels (Facebook, TikTok, Google Analytics) - Public without auth
async function getUserTrackingPixels(req, res) {
    const db = req.db;
    const [[facebookRow], [tiktokRow], [googleRow]] = await Promise.all([
        db
            .select({
            pixel_id: schema_1.facebookPixels.pixel_id,
            status: schema_1.facebookPixels.status,
        })
            .from(schema_1.facebookPixels)
            .limit(1),
        db
            .select({
            pixel_id: schema_1.tiktokPixels.pixel_id,
            status: schema_1.tiktokPixels.status,
        })
            .from(schema_1.tiktokPixels)
            .limit(1),
        db
            .select({
            tracking_id: schema_1.googleAnalytics.tracking_id,
            analytics_property_id: schema_1.googleAnalytics.analytics_property_id,
            status: schema_1.googleAnalytics.status,
        })
            .from(schema_1.googleAnalytics)
            .limit(1),
    ]);
    return (0, response_1.SuccessResponse)(res, {
        facebook_pixel: {
            pixel_id: facebookRow?.pixel_id || null,
            status: facebookRow ? facebookRow.status : false,
        },
        tiktok_pixel: {
            pixel_id: tiktokRow?.pixel_id || null,
            status: tiktokRow ? tiktokRow.status : false,
        },
        google_analytics: {
            tracking_id: googleRow?.tracking_id || null,
            analytics_property_id: googleRow?.analytics_property_id || null,
            status: googleRow ? googleRow.status : false,
        },
    }, 200);
}
