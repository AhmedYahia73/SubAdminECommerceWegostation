import { Router } from "express";
import {
  getAllSections,
  getSectionByIdentifier,
  upsertSection,
} from "../../controllers/sub_admin/sections";
import { catchAsync } from "../../utils/catchAsync";
import { validate } from "../../middlewares/validation";
import { checkOnlyAdmin } from "../../middlewares/checkpermission";
import { uploadAnyImages } from "../../middlewares/upload";
import {
  upsertSectionSchema,
  sectionIdentifierParamSchema,
} from "../../validators/sub_admin/sections";

const router = Router();

// 1. Fetch sections (Paginated)
router.get("/", checkOnlyAdmin(), catchAsync(getAllSections));
router.get("/:identifier", checkOnlyAdmin(), validate(sectionIdentifierParamSchema), catchAsync(getSectionByIdentifier));

// 2. Create or Update section by name (Supports POST and PUT, JSON or multipart/form-data with image_<index>)
router.post("/", checkOnlyAdmin(), uploadAnyImages, validate(upsertSectionSchema), catchAsync(upsertSection));
router.put("/", checkOnlyAdmin(), uploadAnyImages, validate(upsertSectionSchema), catchAsync(upsertSection));

export default router;
