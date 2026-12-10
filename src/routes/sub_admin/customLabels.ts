import { Router } from "express";
import {
  getAllCustomLabels,
  getCustomLabelsSelection,
  getCustomLabelById,
  createCustomLabel,
  updateCustomLabel,
  deleteCustomLabel,
  bulkDeleteCustomLabels,
} from "../../controllers/sub_admin/customLabels";
import { catchAsync } from "../../utils/catchAsync";
import { validate } from "../../middlewares/validation";
import { checkPermission } from "../../middlewares/checkpermission";
import {
  createCustomLabelSchema,
  updateCustomLabelSchema,
  customLabelIdParamSchema,
} from "../../validators/sub_admin/customLabels";
import { bulkDeleteSchema } from "../../validators/sub_admin/common";

const router = Router();

router.post(
  "/bulk-delete",
  checkPermission("custom_labels", "delete"),
  validate(bulkDeleteSchema),
  catchAsync(bulkDeleteCustomLabels)
);
router.delete(
  "/bulk",
  checkPermission("custom_labels", "delete"),
  validate(bulkDeleteSchema),
  catchAsync(bulkDeleteCustomLabels)
);

router.get("/", checkPermission("custom_labels", "view"), catchAsync(getAllCustomLabels));
router.get(
  "/select",
  checkPermission("custom_labels", ["view", "add", "edit"]),
  catchAsync(getCustomLabelsSelection)
);
router.get(
  "/lists",
  checkPermission("custom_labels", ["view", "add", "edit"]),
  catchAsync(getCustomLabelsSelection)
);
router.get(
  "/:id",
  checkPermission("custom_labels", "view"),
  validate(customLabelIdParamSchema),
  catchAsync(getCustomLabelById)
);
router.post(
  "/",
  checkPermission("custom_labels", "add"),
  validate(createCustomLabelSchema),
  catchAsync(createCustomLabel)
);
router.put(
  "/:id",
  checkPermission("custom_labels", "edit"),
  validate(updateCustomLabelSchema),
  catchAsync(updateCustomLabel)
);
router.delete(
  "/:id",
  checkPermission("custom_labels", "delete"),
  validate(customLabelIdParamSchema),
  catchAsync(deleteCustomLabel)
);

export default router;
