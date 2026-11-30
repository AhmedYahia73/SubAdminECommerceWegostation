import { Router } from "express";
import { getBoosta, createOrUpdateBoosta } from "../../controllers/sub_admin/boosta";
import { catchAsync } from "../../utils/catchAsync";
import { validate } from "../../middlewares/validation";
import { checkOnlyAdmin } from "../../middlewares/checkpermission";
import { createUpdateBoostaSchema } from "../../validators/sub_admin/boosta";

const router = Router();

// 1. View Boosta Configuration
router.get("/", checkOnlyAdmin(), catchAsync(getBoosta));

// 2. Create or Update Boosta Configuration (Supports POST and PUT)
router.post(
  "/",
  checkOnlyAdmin(),
  validate(createUpdateBoostaSchema),
  catchAsync(createOrUpdateBoosta)
);

router.put(
  "/",
  checkOnlyAdmin(),
  validate(createUpdateBoostaSchema),
  catchAsync(createOrUpdateBoosta)
);

export default router;
