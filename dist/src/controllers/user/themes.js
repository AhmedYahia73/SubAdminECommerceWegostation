"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.getUserTheme = getUserTheme;
const schema_1 = require("../../models/schema");
const response_1 = require("../../utils/response");
async function getUserTheme(req, res) {
    const db = req.db;
    const rows = await db
        .select({
        id: schema_1.theme.id,
        name: schema_1.theme.name,
    })
        .from(schema_1.theme)
        .limit(1);
    return (0, response_1.SuccessResponse)(res, { theme: rows[0] || null }, 200);
}
