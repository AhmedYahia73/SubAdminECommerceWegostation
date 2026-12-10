import { Router } from "express";
import { getUserOAuthSettings, getUserTrackingPixels } from "../../controllers/user/lookups";
import { catchAsync } from "../../utils/catchAsync";

const router = Router();

router.get("/oauth", catchAsync(getUserOAuthSettings));
router.get("/tracking", catchAsync(getUserTrackingPixels));

export default router;
