import { Router } from "express";
import { tenantMiddleware } from "../models/tenantDb";
import { catchAsync } from "../utils/catchAsync";
import { getPublicProducts } from "../controllers/user/products";

const router = Router();

router.use(tenantMiddleware);
router.get("/products", catchAsync(getPublicProducts));

export default router;
