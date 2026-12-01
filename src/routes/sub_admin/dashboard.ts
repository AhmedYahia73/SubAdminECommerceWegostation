import { Router } from "express";
import { getDashboardStats } from "../../controllers/sub_admin/dashboard";
import { catchAsync } from "../../utils/catchAsync";
import { validate } from "../../middlewares/validation";
import { checkOnlyAdmin } from "../../middlewares/checkpermission";
import { getDashboardStatsQuerySchema } from "../../validators/sub_admin/dashboard";

const router = Router();

router.get(
  "/",
  checkOnlyAdmin(),
  validate(getDashboardStatsQuerySchema),
  catchAsync(getDashboardStats)
);

export default router;
