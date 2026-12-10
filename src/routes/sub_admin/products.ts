import { Router } from "express";
import {
  getAllProducts,
  getProductLists,
  getProductCategoryChildren,
  getProductsSelection,
  getProductById,
  createProduct,
  updateProduct,
  deleteProduct,
  bulkDeleteProducts,
  generateProductSku,
} from "../../controllers/sub_admin/products";
import { catchAsync } from "../../utils/catchAsync";
import { validate } from "../../middlewares/validation";
import { checkPermission } from "../../middlewares/checkpermission";
import {
  createProductSchema,
  updateProductSchema,
  productIdParamSchema,
  productCategoryIdParamSchema,
} from "../../validators/sub_admin/products";
import { bulkDeleteSchema } from "../../validators/sub_admin/common";
import { uploadFieldsImages } from "../../middlewares/upload";

const router = Router();

const productUpload = uploadFieldsImages([
  { name: "image", maxCount: 1 },
  { name: "gallery", maxCount: 10 },
]);

router.post("/bulk-delete", checkPermission("products", "delete"), validate(bulkDeleteSchema), catchAsync(bulkDeleteProducts));
router.delete("/bulk", checkPermission("products", "delete"), validate(bulkDeleteSchema), catchAsync(bulkDeleteProducts));

router.get("/", checkPermission("products", "view"), catchAsync(getAllProducts));
router.get("/lists", checkPermission("products", ["view", "add", "edit"]), catchAsync(getProductLists));
router.get(
  "/lists/categories/:category_id",
  checkPermission("products", ["view", "add", "edit"]),
  validate(productCategoryIdParamSchema),
  catchAsync(getProductCategoryChildren)
);
router.get("/select", checkPermission("products", ["view", "add", "edit"]), catchAsync(getProductsSelection));
router.get("/generate-sku", checkPermission("products", ["view", "add", "edit"]), catchAsync(generateProductSku));
router.get("/:id", checkPermission("products", "view"), validate(productIdParamSchema), catchAsync(getProductById));
router.post("/", checkPermission("products", "add"), productUpload, validate(createProductSchema), catchAsync(createProduct));
router.put("/:id", checkPermission("products", "edit"), productUpload, validate(updateProductSchema), catchAsync(updateProduct));
router.delete("/:id", checkPermission("products", "delete"), validate(productIdParamSchema), catchAsync(deleteProduct));

export default router;
