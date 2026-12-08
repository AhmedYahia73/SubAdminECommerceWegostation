import { Router } from "express";
import {
  getSectionThemesByCentralSection,
  activateSectionTheme,
  updateSectionThemeData,
  deleteSectionTheme,
} from "../../controllers/sub_admin/sectionThemes";
import { catchAsync } from "../../utils/catchAsync";
import { validate } from "../../middlewares/validation";
import { checkPermission } from "../../middlewares/checkpermission";
import {
  activateSectionThemeSchema,
  getSectionThemesBySectionSchema,
  updateSectionThemeDataSchema,
  sectionThemeIdParamSchema,
} from "../../validators/sub_admin/sectionThemes";

const router = Router();

// 1. Fetch active central section_themes by central section_id with tenant activation `status`
router.get(
  "/",
  checkPermission("sections", "view"),
  validate(getSectionThemesBySectionSchema),
  catchAsync(getSectionThemesByCentralSection)
);

// 2. Activate (create or update) tenant section_theme from central section_theme_id
router.post(
  "/activate",
  checkPermission("sections", "edit"),
  validate(activateSectionThemeSchema),
  catchAsync(activateSectionTheme)
);

// 3. Edit tenant section_theme `data` JSON array by section_name & section_theme_name
router.put(
  "/data",
  checkPermission("sections", "edit"),
  validate(updateSectionThemeDataSchema),
  catchAsync(updateSectionThemeData)
);

// 4. Delete tenant section_theme by ID
router.delete(
  "/:id",
  checkPermission("sections", "delete"),
  validate(sectionThemeIdParamSchema),
  catchAsync(deleteSectionTheme)
);

export default router;
