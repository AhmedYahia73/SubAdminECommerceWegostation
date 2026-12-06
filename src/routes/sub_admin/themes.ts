import { Router } from "express";
import {
  getCentralThemes,
  getTheme,
  upsertTheme,
} from "../../controllers/sub_admin/themes";
import { catchAsync } from "../../utils/catchAsync";
import { validate } from "../../middlewares/validation";
import { checkPermission } from "../../middlewares/checkpermission";
import { upsertThemeSchema } from "../../validators/sub_admin/themes";

const router = Router();

// 1. Fetch active themes from Central Schema
router.get("/central", checkPermission("themes", "view"), catchAsync(getCentralThemes));

// 2. Fetch tenant's selected theme
router.get("/", checkPermission("themes", "view"), catchAsync(getTheme));

// 3. Create or Update tenant's theme (Supports POST and PUT)
router.post("/", checkPermission("themes", "edit"), validate(upsertThemeSchema), catchAsync(upsertTheme));
router.put("/", checkPermission("themes", "edit"), validate(upsertThemeSchema), catchAsync(upsertTheme));

export default router;
