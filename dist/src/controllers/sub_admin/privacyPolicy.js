"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.getPrivacyPolicy = getPrivacyPolicy;
exports.createOrUpdatePrivacyPolicy = createOrUpdatePrivacyPolicy;
const schema_1 = require("../../models/schema");
const singleton_1 = require("../../utils/singleton");
// 1. Fetch Privacy Policy
async function getPrivacyPolicy(req, res) {
    return (0, singleton_1.fetchSingleton)(req, res, schema_1.privacy, "privacy_policy");
}
// 2. Create (if empty) or Update (if exists) Privacy Policy
async function createOrUpdatePrivacyPolicy(req, res) {
    const { privacy: privacyText, policy } = req.body;
    return (0, singleton_1.upsertSingleton)(req, res, schema_1.privacy, { privacy: privacyText, policy }, "privacy_policy", "Privacy policy");
}
