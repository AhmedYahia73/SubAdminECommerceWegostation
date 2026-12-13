"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.getCash = getCash;
exports.createCash = createCash;
exports.updateCash = updateCash;
const schema_1 = require("../models/schema");
const drizzle_orm_1 = require("drizzle-orm");
const response_1 = require("../utils/response");
const Errors_1 = require("../Errors");
const imageService_1 = require("../services/imageService");
const localization_1 = require("../utils/localization");
/**
 * 1. Get Cash Settings
 * Fetch existing cash settings, or return empty if not exists
 */
async function getCash(req, res) {
    const db = req.db;
    const lang = (0, localization_1.extractLang)(req);
    const [cashRecord] = await db
        .select()
        .from(schema_1.cash)
        .limit(1);
    if (!cashRecord) {
        // Return empty response if no cash settings exist
        return (0, response_1.SuccessResponse)(res, {
            cash: null,
            message: "No cash settings found",
        }, 200);
    }
    return (0, response_1.SuccessResponse)(res, {
        cash: {
            ...cashRecord,
            name: (0, localization_1.getLocalizedText)(cashRecord.name, lang),
            names: (0, localization_1.parseJsonIfNeeded)(cashRecord.name),
        },
    }, 200);
}
/**
 * 2. Create Cash Settings (if not exists)
 */
async function createCash(req, res) {
    const db = req.db;
    const { name, status } = req.body;
    const logoInput = req.file || req.body.logo;
    // Check if cash settings already exist
    const [existing] = await db
        .select()
        .from(schema_1.cash)
        .limit(1);
    if (existing) {
        throw new Errors_1.BadRequest("Cash settings already exist. Use update endpoint instead.");
    }
    // Handle logo upload (file or URL)
    let logoUrl = "";
    if (logoInput) {
        logoUrl = await (0, imageService_1.updateImage)(req, logoInput, "uploads/cash");
    }
    // Create new cash record
    await db.insert(schema_1.cash).values({
        name,
        status: status !== undefined ? status : true,
        logo: logoUrl || null,
    });
    return (0, response_1.SuccessResponse)(res, {
        message: "Cash settings created successfully",
    }, 201);
}
/**
 * 3. Update Cash Settings (fetch if exists, otherwise create)
 */
async function updateCash(req, res) {
    const db = req.db;
    const { name, status } = req.body;
    const logoInput = req.file || req.body.logo;
    // Try to get existing cash settings
    const [existing] = await db
        .select()
        .from(schema_1.cash)
        .limit(1);
    // Prepare update data
    const updateData = {};
    if (name !== undefined && name !== null) {
        updateData.name = name;
    }
    if (status !== undefined && status !== null) {
        updateData.status = status;
    }
    // Handle logo update (file or URL)
    if (logoInput) {
        updateData.logo = await (0, imageService_1.updateImage)(req, logoInput, "uploads/cash", existing?.logo);
    }
    // If no existing record, create it
    if (!existing) {
        if (Object.keys(updateData).length === 0) {
            throw new Errors_1.BadRequest("No data provided to create cash settings");
        }
        await db.insert(schema_1.cash).values({
            name: updateData.name || { ar: "الدفع نقدياً عند الاستلام (كاش)", en: "Cash on Delivery (COD)" },
            status: updateData.status !== undefined ? updateData.status : true,
            logo: updateData.logo || null,
        });
        return (0, response_1.SuccessResponse)(res, {
            message: "Cash settings created successfully",
        }, 201);
    }
    // Update existing record
    if (Object.keys(updateData).length > 0) {
        await db.update(schema_1.cash).set(updateData).where((0, drizzle_orm_1.eq)(schema_1.cash.id, existing.id));
    }
    return (0, response_1.SuccessResponse)(res, {
        message: "Cash settings updated successfully",
    }, 200);
}
