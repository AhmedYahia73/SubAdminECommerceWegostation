import { Router } from "express";
import { tenantMiddleware } from "../../models/tenantDb";
import brandsRouter from "./brands";
import categoriesRouter from "./categories";
import productsRouter from "./products";
import themesRouter from "./themes";
import sectionsRouter from "./sections";
import cartRouter from "./cart";
import checkoutRouter from "./checkout";
import authRouter from "./auth";
import citiesRouter from "./cities";
import zonesRouter from "./zones";
import paymentMethodsRouter from "./paymentMethods";
import addressesRouter from "./addresses";
import ordersRouter from "./orders";
import refundsRouter from "./refunds";
import contactsRouter from "./contacts";
import settingsRouter from "./settings";
import profileRouter from "./profile";
import popupsRouter from "./popups";
import lookupsRouter from "./lookups";

const router = Router();

// Resolve tenant wildcard schema based on subdomain (no auth token required)
router.use(tenantMiddleware);

router.use("/auth", authRouter);
router.use("/brands", brandsRouter);
router.use("/categories", categoriesRouter);
router.use("/products", productsRouter);
router.use("/theme", themesRouter);
router.use("/sections", sectionsRouter);
router.use("/cities", citiesRouter);
router.use("/zones", zonesRouter);
router.use("/payment_methods", paymentMethodsRouter);
router.use("/addresses", addressesRouter);
router.use("/cart", cartRouter);
router.use("/checkout", checkoutRouter);
router.use("/orders", ordersRouter);
router.use("/refunds", refundsRouter);
router.use("/contacts", contactsRouter);
router.use("/settings", settingsRouter);
router.use("/profile", profileRouter);
router.use("/popups", popupsRouter);
router.use("/lookups", lookupsRouter);

export default router;
