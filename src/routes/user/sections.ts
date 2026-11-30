import { Router } from "express";
import { getUserSections } from "../../controllers/user/sections";
import { catchAsync } from "../../utils/catchAsync";
import { validate } from "../../middlewares/validation";
import { userPaginationQuerySchema } from "../../validators/user/products";

const router = Router();

router.get("/", validate(userPaginationQuerySchema), catchAsync(getUserSections));

export default router;
