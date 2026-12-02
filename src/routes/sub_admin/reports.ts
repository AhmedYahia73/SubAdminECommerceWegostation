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
import { checkOnlyAdmin } from "../../middlewares/checkpermission";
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
  checkOnlyAdmin(),
  validate(getSalesProductReportQuerySchema),
  catchAsync(getSalesProductReport)
);

router.get(
  "/categories",
  checkOnlyAdmin(),
  validate(getReportCategoriesSelectionQuerySchema),
  catchAsync(getReportCategoriesSelection)
);

router.get(
  "/sales_product/variants",
  checkOnlyAdmin(),
  validate(getSalesProductVariantsReportQuerySchema),
  catchAsync(getSalesProductVariantsReport)
);

router.get(
  "/payment_method_sales",
  checkOnlyAdmin(),
  validate(getPaymentMethodSalesReportQuerySchema),
  catchAsync(getPaymentMethodSalesReport)
);

router.get(
  "/sales",
  checkOnlyAdmin(),
  validate(getSalesReportQuerySchema),
  catchAsync(getSalesReport)
);

export default router;
