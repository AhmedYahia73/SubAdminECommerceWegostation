"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
const express_1 = require("express");
const products_1 = require("../../controllers/sub_admin/products");
const branchPrices_1 = require("../../controllers/sub_admin/branchPrices");
const productMovements_1 = require("../../controllers/sub_admin/productMovements");
const branchPrices_2 = require("../../validators/sub_admin/branchPrices");
const catchAsync_1 = require("../../utils/catchAsync");
const validation_1 = require("../../middlewares/validation");
const checkpermission_1 = require("../../middlewares/checkpermission");
const products_2 = require("../../validators/sub_admin/products");
const common_1 = require("../../validators/sub_admin/common");
const upload_1 = require("../../middlewares/upload");
const router = (0, express_1.Router)();
const productUpload = (0, upload_1.uploadFieldsImages)([
    { name: "image", maxCount: 1 },
    { name: "gallery", maxCount: 10 },
]);
router.post("/bulk-delete", (0, checkpermission_1.checkPermission)("products", "delete"), (0, validation_1.validate)(common_1.bulkDeleteSchema), (0, catchAsync_1.catchAsync)(products_1.bulkDeleteProducts));
router.delete("/bulk", (0, checkpermission_1.checkPermission)("products", "delete"), (0, validation_1.validate)(common_1.bulkDeleteSchema), (0, catchAsync_1.catchAsync)(products_1.bulkDeleteProducts));
router.get("/", (0, checkpermission_1.checkPermission)("products", "view"), (0, catchAsync_1.catchAsync)(products_1.getAllProducts));
router.get("/lists", (0, checkpermission_1.checkPermission)("products", ["view", "add", "edit"]), (0, catchAsync_1.catchAsync)(products_1.getProductLists));
router.get("/lists/categories/:category_id", (0, checkpermission_1.checkPermission)("products", ["view", "add", "edit"]), (0, validation_1.validate)(products_2.productCategoryIdParamSchema), (0, catchAsync_1.catchAsync)(products_1.getProductCategoryChildren));
router.get("/category", (0, checkpermission_1.checkPermission)("products", ["view", "add", "edit"]), (0, catchAsync_1.catchAsync)(products_1.allCategories));
router.get("/select", (0, checkpermission_1.checkPermission)("products", ["view", "add", "edit"]), (0, catchAsync_1.catchAsync)(products_1.getProductsSelection));
router.get("/generate-sku", (0, checkpermission_1.checkPermission)("products", ["view", "add", "edit"]), (0, catchAsync_1.catchAsync)(products_1.generateProductSku));
router.get("/import/template", (0, checkpermission_1.checkPermission)("products", ["view", "add"]), (0, catchAsync_1.catchAsync)(products_1.downloadProductImportTemplate));
router.post("/import", (0, checkpermission_1.checkPermission)("products", "add"), (0, upload_1.uploadExcelFile)("file"), (0, validation_1.validate)(products_2.importProductsSchema), (0, catchAsync_1.catchAsync)(products_1.importProductsExcel));
router.get("/:id/branch-prices", (0, checkpermission_1.checkPermission)("products", "view"), (0, catchAsync_1.catchAsync)(branchPrices_1.getProductBranchPrices));
router.put("/:id/branch-prices", (0, checkpermission_1.checkPermission)("products", "edit"), (0, validation_1.validate)(branchPrices_2.upsertBranchPriceSchema), (0, catchAsync_1.catchAsync)(branchPrices_1.upsertProductBranchPrice));
router.get("/:id/movements", (0, checkpermission_1.checkPermission)("products", "view"), (0, catchAsync_1.catchAsync)(productMovements_1.getProductMovements));
router.get("/:id", (0, checkpermission_1.checkPermission)("products", "view"), (0, validation_1.validate)(products_2.productIdParamSchema), (0, catchAsync_1.catchAsync)(products_1.getProductById));
router.post("/", (0, checkpermission_1.checkPermission)("products", "add"), productUpload, (0, validation_1.validate)(products_2.createProductSchema), (0, catchAsync_1.catchAsync)(products_1.createProduct));
router.put("/:id", (0, checkpermission_1.checkPermission)("products", "edit"), productUpload, (0, validation_1.validate)(products_2.updateProductSchema), (0, catchAsync_1.catchAsync)(products_1.updateProduct));
router.delete("/:id", (0, checkpermission_1.checkPermission)("products", "delete"), (0, validation_1.validate)(products_2.productIdParamSchema), (0, catchAsync_1.catchAsync)(products_1.deleteProduct));
exports.default = router;
