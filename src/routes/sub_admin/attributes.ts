import { Router } from "express";
import {
  getAllAttributes,
  getAttributesSelection,
  getAttributeById,
  createAttribute,
  updateAttribute,
  deleteAttribute,
  bulkDeleteAttributes,
  addValueToAttribute,
  updateValue,
  deleteValue,
  bulkDeleteValues,
  getColorAttribute,
  addColorValue,
  updateColorValue,
  deleteColorValue,
  bulkDeleteColorValues,
} from "../../controllers/sub_admin/attributes";
import { catchAsync } from "../../utils/catchAsync";
import { validate } from "../../middlewares/validation";
import { checkPermission } from "../../middlewares/checkpermission";
import {
  createAttributeSchema,
  updateAttributeSchema,
  attributeIdParamSchema,
  createValueSchema,
  updateValueSchema,
  valueIdParamSchema,
  createColorValueSchema,
  updateColorValueSchema,
} from "../../validators/sub_admin/attributes";
import { bulkDeleteSchema } from "../../validators/sub_admin/common";

const router = Router();

// Bulk operations (MUST precede /:id)
router.post("/bulk-delete", checkPermission("attributes", "delete"), validate(bulkDeleteSchema), catchAsync(bulkDeleteAttributes));
router.delete("/bulk", checkPermission("attributes", "delete"), validate(bulkDeleteSchema), catchAsync(bulkDeleteAttributes));

// Value Bulk operations
router.post("/values/bulk-delete", checkPermission("attributes", "delete"), validate(bulkDeleteSchema), catchAsync(bulkDeleteValues));
router.delete("/values/bulk", checkPermission("attributes", "delete"), validate(bulkDeleteSchema), catchAsync(bulkDeleteValues));

// Individual Value operations
router.put("/values/:valueId", checkPermission("attributes", "edit"), validate(updateValueSchema), catchAsync(updateValue));
router.delete("/values/:valueId", checkPermission("attributes", "delete"), validate(valueIdParamSchema), catchAsync(deleteValue));

// Color attribute & its values (MUST precede /:id)
router.get("/color", checkPermission("attributes", "view"), catchAsync(getColorAttribute));
router.post("/color/values/bulk-delete", checkPermission("attributes", "delete"), validate(bulkDeleteSchema), catchAsync(bulkDeleteColorValues));
router.delete("/color/values/bulk", checkPermission("attributes", "delete"), validate(bulkDeleteSchema), catchAsync(bulkDeleteColorValues));
router.post("/color/values", checkPermission("attributes", "edit"), validate(createColorValueSchema), catchAsync(addColorValue));
router.put("/color/values/:valueId", checkPermission("attributes", "edit"), validate(updateColorValueSchema), catchAsync(updateColorValue));
router.delete("/color/values/:valueId", checkPermission("attributes", "delete"), validate(valueIdParamSchema), catchAsync(deleteColorValue));

// Attribute list & selection
router.get("/", checkPermission("attributes", "view"), catchAsync(getAllAttributes));
router.get("/select", checkPermission("attributes", ["view", "add", "edit"]), catchAsync(getAttributesSelection));
router.get("/lists", checkPermission("attributes", ["view", "add", "edit"]), catchAsync(getAttributesSelection));

// Attribute CRUD
router.get("/:id", checkPermission("attributes", "view"), validate(attributeIdParamSchema), catchAsync(getAttributeById));
router.post("/", checkPermission("attributes", "add"), validate(createAttributeSchema), catchAsync(createAttribute));
router.put("/:id", checkPermission("attributes", "edit"), validate(updateAttributeSchema), catchAsync(updateAttribute));
router.delete("/:id", checkPermission("attributes", "delete"), validate(attributeIdParamSchema), catchAsync(deleteAttribute));

// Add value to specific attribute
router.post("/:id/values", checkPermission("attributes", "edit"), validate(createValueSchema), catchAsync(addValueToAttribute));

export default router;
