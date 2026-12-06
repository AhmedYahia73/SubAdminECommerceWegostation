import { Router } from "express";
import {
  getAllCategories,
  getCategoriesSelection,
  getCategoryById,
  createCategory,
  updateCategory,
  deleteCategory,
  bulkDeleteCategories,
} from "../../controllers/sub_admin/categories";
import { catchAsync } from "../../utils/catchAsync";
import { validate } from "../../middlewares/validation";
import { checkPermission } from "../../middlewares/checkpermission";
import {
  createCategorySchema,
  updateCategorySchema,
  categoryIdParamSchema,
} from "../../validators/sub_admin/categories";
import { bulkDeleteSchema } from "../../validators/sub_admin/common";
import { uploadFieldsImages } from "../../middlewares/upload";

const router = Router();

const categoryUpload = uploadFieldsImages([
  { name: "banner", maxCount: 1 },
  { name: "cover_image", maxCount: 1 },
]);

router.post("/bulk-delete", checkPermission("categories", "delete"), validate(bulkDeleteSchema), catchAsync(bulkDeleteCategories));
router.delete("/bulk", checkPermission("categories", "delete"), validate(bulkDeleteSchema), catchAsync(bulkDeleteCategories));

router.get("/", checkPermission("categories", "view"), catchAsync(getAllCategories));
router.get("/select", checkPermission("categories", ["view", "add", "edit"]), catchAsync(getCategoriesSelection));
router.get("/:id", checkPermission("categories", "view"), validate(categoryIdParamSchema), catchAsync(getCategoryById));
router.post("/", checkPermission("categories", "add"), categoryUpload, validate(createCategorySchema), catchAsync(createCategory));
router.put("/:id", checkPermission("categories", "edit"), categoryUpload, validate(updateCategorySchema), catchAsync(updateCategory));
router.delete("/:id", checkPermission("categories", "delete"), validate(categoryIdParamSchema), catchAsync(deleteCategory));

export default router;
