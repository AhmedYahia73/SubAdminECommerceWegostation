import { Router } from "express";
import subAdminRoute from "./sub_admin";
import userRoute from "./user";
import uploadRoute from "./upload";
import callbacksRoute from "./callbacks";
import publicRoute from "./public";
import webhooksRoute from "./webhooks";

const route = Router();

// Public routes (no auth or api_key required)
route.use("/public", publicRoute);

// External webhook order callbacks (authenticated via settings.api_key)
route.use("/webhooks", webhooksRoute);

// Payment gateway callbacks (e.g. /api/gedia_callback, /api/paymob_callback, etc.)
route.use("/", callbacksRoute);

// Dedicated form-data upload routes
route.use("/upload", uploadRoute);

// Mount Public Storefront User routes (no token required)
route.use("/user", userRoute);

// Mount SubAdmin multi-tenancy routes
route.use("/sub_admin", subAdminRoute);

export default route;