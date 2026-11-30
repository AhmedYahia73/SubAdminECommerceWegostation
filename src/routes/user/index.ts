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

const router = Router();

// Resolve tenant wildcard schema based on subdomain (no auth token required)
router.use(tenantMiddleware);

router.use("/auth", authRouter);
router.use("/brands", brandsRouter);
router.use("/categories", categoriesRouter);
router.use("/products", productsRouter);
router.use("/theme", themesRouter);
router.use("/sections", sectionsRouter);
router.use("/cart", cartRouter);
router.use("/checkout", checkoutRouter);

export default router;
