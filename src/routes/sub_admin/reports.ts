import { Router } from "express";
import {
  getPaymentMethodSalesReport,
  getProductStockLists,
  getProductStockReport,
  getReportCategoriesSelection,
  getSalesProductReport,
  getSalesProductVariantsReport,
  getSalesReport,
} from "../../controllers/sub_admin/reports";
import {
  getPosFinancialReport,
  getPosProductsReport,
  getPosReturnsReport,
} from "../../controllers/sub_admin/posReports";
import { requirePosEnabled } from "../../middlewares/posGate";
import { catchAsync } from "../../utils/catchAsync";
import { validate } from "../../middlewares/validation";
import { checkPermission } from "../../middlewares/checkpermission";
import {
  getPaymentMethodSalesReportQuerySchema,
  getProductStockListsQuerySchema,
  getProductStockReportQuerySchema,
  getReportCategoriesSelectionQuerySchema,
  getSalesProductReportQuerySchema,
  getSalesProductVariantsReportQuerySchema,
  getSalesReportQuerySchema,
} from "../../validators/sub_admin/reports";

const router = Router();

router.get(
  "/sales_product",
  checkPermission("reports", "view"),
  validate(getSalesProductReportQuerySchema),
  catchAsync(getSalesProductReport)
);

router.get(
  "/categories",
  checkPermission("reports", "view"),
  validate(getReportCategoriesSelectionQuerySchema),
  catchAsync(getReportCategoriesSelection)
);

router.get(
  "/sales_product/variants",
  checkPermission("reports", "view"),
  validate(getSalesProductVariantsReportQuerySchema),
  catchAsync(getSalesProductVariantsReport)
);

router.get(
  "/payment_method_sales",
  checkPermission("reports", "view"),
  validate(getPaymentMethodSalesReportQuerySchema),
  catchAsync(getPaymentMethodSalesReport)
);

router.get(
  "/sales",
  checkPermission("reports", "view"),
  validate(getSalesReportQuerySchema),
  catchAsync(getSalesReport)
);

router.get(
  "/product_stock",
  checkPermission("reports", "view"),
  validate(getProductStockReportQuerySchema),
  catchAsync(getProductStockReport)
);

router.get(
  "/product_stock/lists",
  checkPermission("reports", "view"),
  validate(getProductStockListsQuerySchema),
  catchAsync(getProductStockLists)
);

// POS-gated v2.2 reports (Sections 20, 21, 22)
router.get(
  "/products",
  requirePosEnabled,
  checkPermission("reports", "view"),
  catchAsync(getPosProductsReport)
);
router.get(
  "/financial",
  requirePosEnabled,
  checkPermission("reports", "view"),
  catchAsync(getPosFinancialReport)
);
router.get(
  "/returns",
  requirePosEnabled,
  checkPermission("reports", "view"),
  catchAsync(getPosReturnsReport)
);

export default router;
