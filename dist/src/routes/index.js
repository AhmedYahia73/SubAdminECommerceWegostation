"use strict";
var __importDefault = (this && this.__importDefault) || function (mod) {
    return (mod && mod.__esModule) ? mod : { "default": mod };
};
Object.defineProperty(exports, "__esModule", { value: true });
const express_1 = require("express");
const sub_admin_1 = __importDefault(require("./sub_admin"));
const pos_1 = __importDefault(require("./pos"));
const user_1 = __importDefault(require("./user"));
const upload_1 = __importDefault(require("./upload"));
const callbacks_1 = __importDefault(require("./callbacks"));
const public_1 = __importDefault(require("./public"));
const webhooks_1 = __importDefault(require("./webhooks"));
const internal_1 = __importDefault(require("./internal"));
const route = (0, express_1.Router)();
// Public routes (no auth or api_key required)
route.use("/public", public_1.default);
// External webhook order callbacks (authenticated via settings.api_key)
route.use("/webhooks", webhooks_1.default);
// Internal service-to-service endpoints (authenticated via INTERNAL_API_SECRET)
route.use("/internal", internal_1.default);
// Payment gateway callbacks (e.g. /api/gedia_callback, /api/paymob_callback, etc.)
route.use("/", callbacks_1.default);
// Dedicated form-data upload routes
route.use("/upload", upload_1.default);
// Mount Public Storefront User routes (no token required)
route.use("/user", user_1.default);
// Mount SubAdmin multi-tenancy routes
route.use("/sub_admin", sub_admin_1.default);
// Mount POS multi-tenancy routes
route.use("/pos", pos_1.default);
exports.default = route;
