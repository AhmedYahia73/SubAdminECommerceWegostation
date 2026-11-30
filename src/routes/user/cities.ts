import { Router } from "express";
import { getUserCities } from "../../controllers/user/lookups";
import { catchAsync } from "../../utils/catchAsync";
import { validate } from "../../middlewares/validation";
import { userLangQuerySchema } from "../../validators/user/lookups";

const router = Router();

router.get("/", validate(userLangQuerySchema), catchAsync(getUserCities));

export default router;
