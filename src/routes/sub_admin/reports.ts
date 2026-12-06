import { Router } from "express";
import {
  getPaymentMethodSalesReport,
  getReportCategoriesSelection,
  getSalesProductReport,
  getSalesProductVariantsReport,
  getSalesReport,
} from "../../controllers/sub_admin/reports";
import { catchAsync } from "../../utils/catchAsync";
import { validate } from "../../middlewares/validation";
import { checkPermission } from "../../middlewares/checkpermission";
import {
  getPaymentMethodSalesReportQuerySchema,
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

export default router;
