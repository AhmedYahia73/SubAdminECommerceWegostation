import { Router } from "express";
import { catchAsync } from "../utils/catchAsync";
import { getPublicProducts } from "../controllers/user/products";

const router = Router();

router.get("/products", catchAsync(getPublicProducts));

export default router;
