import { Router } from "express";
import {
  getAllLanguages,
  getLanguagesSelection,
  getLanguageById,
  createLanguage,
  updateLanguage,
  deleteLanguage,
  bulkDeleteLanguages,
} from "../../controllers/sub_admin/languages";
import { catchAsync } from "../../utils/catchAsync";
import { validate } from "../../middlewares/validation";
import { checkPermission } from "../../middlewares/checkpermission";
import {
  createLanguageSchema,
  updateLanguageSchema,
  languageIdParamSchema,
} from "../../validators/sub_admin/languages";
import { bulkDeleteSchema } from "../../validators/sub_admin/common";

const router = Router();

router.post("/bulk-delete", checkPermission("languages", "delete"), validate(bulkDeleteSchema), catchAsync(bulkDeleteLanguages));
router.delete("/bulk", checkPermission("languages", "delete"), validate(bulkDeleteSchema), catchAsync(bulkDeleteLanguages));

router.get("/", checkPermission("languages", "view"), catchAsync(getAllLanguages));
router.get("/select", checkPermission("languages", ["view", "add", "edit"]), catchAsync(getLanguagesSelection));
router.get("/:id", checkPermission("languages", "view"), validate(languageIdParamSchema), catchAsync(getLanguageById));
router.post("/", checkPermission("languages", "add"), validate(createLanguageSchema), catchAsync(createLanguage));
router.put("/:id", checkPermission("languages", "edit"), validate(updateLanguageSchema), catchAsync(updateLanguage));
router.delete("/:id", checkPermission("languages", "delete"), validate(languageIdParamSchema), catchAsync(deleteLanguage));

export default router;
