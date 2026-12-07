"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.getTermsConditions = getTermsConditions;
exports.createOrUpdateTermsConditions = createOrUpdateTermsConditions;
const schema_1 = require("../../models/schema");
const singleton_1 = require("../../utils/singleton");
// 1. Fetch Terms & Conditions
async function getTermsConditions(req, res) {
    return (0, singleton_1.fetchSingleton)(req, res, schema_1.terms, "terms_conditions");
}
// 2. Create (if empty) or Update (if exists) Terms & Conditions
async function createOrUpdateTermsConditions(req, res) {
    const { terms: termsText, conditions } = req.body;
    return (0, singleton_1.upsertSingleton)(req, res, schema_1.terms, { terms: termsText, conditions }, "terms_conditions", "Terms and conditions");
}
