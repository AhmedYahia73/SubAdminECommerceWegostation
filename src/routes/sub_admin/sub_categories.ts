import { Router } from "express";
import {
  getAllSubCategories,
  getSubCategoriesSelection,
  getSubCategoryById,
  createSubCategory,
  updateSubCategory,
  deleteSubCategory,
  bulkDeleteSubCategories,
} from "../../controllers/sub_admin/sub_categories";
import { catchAsync } from "../../utils/catchAsync";
import { validate } from "../../middlewares/validation";
import { checkPermission } from "../../middlewares/checkpermission";
import {
  createSubCategorySchema,
  updateSubCategorySchema,
  subCategoryIdParamSchema,
} from "../../validators/sub_admin/sub_categories";
import { bulkDeleteSchema } from "../../validators/sub_admin/common";
import { uploadFieldsImages } from "../../middlewares/upload";

const router = Router();

// Bulk delete operations (MUST precede /:id)
router.post("/bulk-delete", checkPermission("categories", "delete"), validate(bulkDeleteSchema), catchAsync(bulkDeleteSubCategories));
router.delete("/bulk", checkPermission("categories", "delete"), validate(bulkDeleteSchema), catchAsync(bulkDeleteSubCategories));

// Query operations
router.get("/", checkPermission("categories", "view"), catchAsync(getAllSubCategories));
router.get("/select", checkPermission("categories", ["view", "add", "edit"]), catchAsync(getSubCategoriesSelection));

// CRUD operations
router.get("/:id", checkPermission("categories", "view"), validate(subCategoryIdParamSchema), catchAsync(getSubCategoryById));
router.post("/", checkPermission("categories", "add"), uploadFieldsImages([{ name: "banner", maxCount: 1 }, { name: "cover_image", maxCount: 1 }]), validate(createSubCategorySchema), catchAsync(createSubCategory));
router.put("/:id", checkPermission("categories", "edit"), uploadFieldsImages([{ name: "banner", maxCount: 1 }, { name: "cover_image", maxCount: 1 }]), validate(updateSubCategorySchema), catchAsync(updateSubCategory));
router.delete("/:id", checkPermission("categories", "delete"), validate(subCategoryIdParamSchema), catchAsync(deleteSubCategory));

export default router;
