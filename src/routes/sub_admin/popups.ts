import { Router } from "express";
import {
  getAllPopups,
  getPopupLists,
  getPopupsSelection,
  getPopupById,
  createPopup,
  updatePopup,
  deletePopup,
  bulkDeletePopups,
} from "../../controllers/sub_admin/popups";
import { catchAsync } from "../../utils/catchAsync";
import { validate } from "../../middlewares/validation";
import { checkPermission } from "../../middlewares/checkpermission";
import {
  createPopupSchema,
  updatePopupSchema,
  popupIdParamSchema,
} from "../../validators/sub_admin/popups";
import { bulkDeleteSchema } from "../../validators/sub_admin/common";
import { uploadMultipleImages } from "../../middlewares/upload";

const router = Router();

// Bulk delete operations (MUST precede /:id)
router.post("/bulk-delete", checkPermission("popups", "delete"), validate(bulkDeleteSchema), catchAsync(bulkDeletePopups));
router.delete("/bulk", checkPermission("popups", "delete"), validate(bulkDeleteSchema), catchAsync(bulkDeletePopups));

// Query operations
router.get("/", checkPermission("popups", "view"), catchAsync(getAllPopups));
router.get("/lists", checkPermission("popups", ["view", "add", "edit"]), catchAsync(getPopupLists));
router.get("/select", checkPermission("popups", ["view", "add", "edit"]), catchAsync(getPopupsSelection));

// CRUD operations
router.get("/:id", checkPermission("popups", "view"), validate(popupIdParamSchema), catchAsync(getPopupById));
router.post("/", checkPermission("popups", "add"), uploadMultipleImages("image", 10), validate(createPopupSchema), catchAsync(createPopup));
router.put("/:id", checkPermission("popups", "edit"), uploadMultipleImages("image", 10), validate(updatePopupSchema), catchAsync(updatePopup));
router.delete("/:id", checkPermission("popups", "delete"), validate(popupIdParamSchema), catchAsync(deletePopup));

export default router;
