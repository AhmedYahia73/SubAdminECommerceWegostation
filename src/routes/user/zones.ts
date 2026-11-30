import { Router } from "express";
import { getUserZones } from "../../controllers/user/lookups";
import { catchAsync } from "../../utils/catchAsync";
import { validate } from "../../middlewares/validation";
import { userZonesQuerySchema } from "../../validators/user/lookups";

const router = Router();

router.get("/", validate(userZonesQuerySchema), catchAsync(getUserZones));

export default router;
