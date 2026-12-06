import { Router } from "express";
import { getBoosta, createOrUpdateBoosta } from "../../controllers/sub_admin/boosta";
import { catchAsync } from "../../utils/catchAsync";
import { validate } from "../../middlewares/validation";
import { checkPermission } from "../../middlewares/checkpermission";
import { createUpdateBoostaSchema } from "../../validators/sub_admin/boosta";

const router = Router();

// 1. View Boosta Configuration
router.get("/", checkPermission("boosta", "view"), catchAsync(getBoosta));

// 2. Create or Update Boosta Configuration (Supports POST and PUT)
router.post(
  "/",
  checkPermission("boosta", "edit"),
  validate(createUpdateBoostaSchema),
  catchAsync(createOrUpdateBoosta)
);

router.put(
  "/",
  checkPermission("boosta", "edit"),
  validate(createUpdateBoostaSchema),
  catchAsync(createOrUpdateBoosta)
);

export default router;
