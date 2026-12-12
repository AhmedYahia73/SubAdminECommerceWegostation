import { Router } from "express";
import {
  getUserCities,
  getUserOAuthSettings,
  getUserPaymentMethods,
  getUserTrackingPixels,
  getUserZones,
} from "../../controllers/user/lookups";
import { catchAsync } from "../../utils/catchAsync";
import { validate } from "../../middlewares/validation";
import { userLangQuerySchema, userZonesQuerySchema } from "../../validators/user/lookups";

const router = Router();

router.get("/cities", validate(userLangQuerySchema), catchAsync(getUserCities));
router.get("/zones", validate(userZonesQuerySchema), catchAsync(getUserZones));
router.get("/payment-methods", validate(userLangQuerySchema), catchAsync(getUserPaymentMethods));
router.get("/oauth", catchAsync(getUserOAuthSettings));
router.get("/tracking", catchAsync(getUserTrackingPixels));

export default router;
