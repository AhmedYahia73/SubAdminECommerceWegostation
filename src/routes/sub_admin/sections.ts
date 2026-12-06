import { Router } from "express";
import {
  getAllSections,
  getSectionByIdentifier,
  upsertSection,
} from "../../controllers/sub_admin/sections";
import { catchAsync } from "../../utils/catchAsync";
import { validate } from "../../middlewares/validation";
import { checkPermission } from "../../middlewares/checkpermission";
import { uploadAnyImages } from "../../middlewares/upload";
import {
  upsertSectionSchema,
  sectionIdentifierParamSchema,
} from "../../validators/sub_admin/sections";

const router = Router();

// 1. Fetch sections (Paginated)
router.get("/", checkPermission("sections", "view"), catchAsync(getAllSections));
router.get("/:identifier", checkPermission("sections", "view"), validate(sectionIdentifierParamSchema), catchAsync(getSectionByIdentifier));

// 2. Create or Update section by name (Supports POST and PUT, JSON or multipart/form-data with image_<index>)
router.post("/", checkPermission("sections", "edit"), uploadAnyImages, validate(upsertSectionSchema), catchAsync(upsertSection));
router.put("/", checkPermission("sections", "edit"), uploadAnyImages, validate(upsertSectionSchema), catchAsync(upsertSection));

export default router;
