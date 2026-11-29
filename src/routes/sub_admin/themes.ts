import { Router } from "express";
import {
  getCentralThemes,
  getTheme,
  upsertTheme,
} from "../../controllers/sub_admin/themes";
import { catchAsync } from "../../utils/catchAsync";
import { validate } from "../../middlewares/validation";
import { checkOnlyAdmin } from "../../middlewares/checkpermission";
import { upsertThemeSchema } from "../../validators/sub_admin/themes";

const router = Router();

// 1. Fetch active themes from Central Schema
router.get("/central", checkOnlyAdmin(), catchAsync(getCentralThemes));

// 2. Fetch tenant's selected theme
router.get("/", checkOnlyAdmin(), catchAsync(getTheme));

// 3. Create or Update tenant's theme (Supports POST and PUT)
router.post("/", checkOnlyAdmin(), validate(upsertThemeSchema), catchAsync(upsertTheme));
router.put("/", checkOnlyAdmin(), validate(upsertThemeSchema), catchAsync(upsertTheme));

export default router;
