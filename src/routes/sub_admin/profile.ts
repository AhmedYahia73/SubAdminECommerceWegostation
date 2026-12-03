import { Router } from "express";
import { getAdminProfile, updateAdminProfile } from "../../controllers/sub_admin/profile";
import { checkOnlyAdmin } from "../../middlewares/checkpermission";
import { validate } from "../../middlewares/validation";
import { catchAsync } from "../../utils/catchAsync";
import { updateAdminProfileSchema } from "../../validators/sub_admin/profile";

const router = Router();

router.get("/", checkOnlyAdmin(), catchAsync(getAdminProfile));
router.put("/", checkOnlyAdmin(), validate(updateAdminProfileSchema), catchAsync(updateAdminProfile));

export default router;
