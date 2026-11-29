import { Router } from "express";
import {
  getAllSections,
  getSectionByIdentifier,
  upsertSection,
} from "../../controllers/sub_admin/sections";
import { catchAsync } from "../../utils/catchAsync";
import { validate } from "../../middlewares/validation";
import { checkOnlyAdmin } from "../../middlewares/checkpermission";
import {
  upsertSectionSchema,
  sectionIdentifierParamSchema,
} from "../../validators/sub_admin/sections";

const router = Router();

// 1. Fetch sections (Paginated)
router.get("/", checkOnlyAdmin(), catchAsync(getAllSections));
router.get("/:identifier", checkOnlyAdmin(), validate(sectionIdentifierParamSchema), catchAsync(getSectionByIdentifier));

// 2. Create or Update section by name (Supports POST and PUT)
router.post("/", checkOnlyAdmin(), validate(upsertSectionSchema), catchAsync(upsertSection));
router.put("/", checkOnlyAdmin(), validate(upsertSectionSchema), catchAsync(upsertSection));

export default router;
