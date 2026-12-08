import { Router } from "express";
import { getUserOAuthSettings } from "../../controllers/user/lookups";
import { catchAsync } from "../../utils/catchAsync";

const router = Router();

router.get("/oauth", catchAsync(getUserOAuthSettings));

export default router;
