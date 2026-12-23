import { Router } from "express";
import subAdminRoute from "./sub_admin";
import posRoute from "./pos";
import userRoute from "./user";
import uploadRoute from "./upload";
import callbacksRoute from "./callbacks";
import publicRoute from "./public";
import webhooksRoute from "./webhooks";
import internalRoute from "./internal";

const route = Router();

// Public routes (no auth or api_key required)
route.use("/public", publicRoute);

// External webhook order callbacks (authenticated via settings.api_key)
route.use("/webhooks", webhooksRoute);

// Internal service-to-service endpoints (authenticated via INTERNAL_API_SECRET)
route.use("/internal", internalRoute);

// Payment gateway callbacks (e.g. /api/gedia_callback, /api/paymob_callback, etc.)
route.use("/", callbacksRoute);

// Dedicated form-data upload routes
route.use("/upload", uploadRoute);

// Mount Public Storefront User routes (no token required)
route.use("/user", userRoute);

// Mount SubAdmin multi-tenancy routes
route.use("/sub_admin", subAdminRoute);

// Mount POS multi-tenancy routes
route.use("/pos", posRoute);

export default route;