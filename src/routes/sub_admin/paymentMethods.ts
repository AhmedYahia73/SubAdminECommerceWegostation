import { Router } from "express";
import {
  getAllPaymentMethods,
  getPaymentMethodsSelection,
  getPaymentMethodById,
  createPaymentMethod,
  updatePaymentMethod,
  deletePaymentMethod,
  bulkDeletePaymentMethods,
} from "../../controllers/sub_admin/paymentMethods";
import { catchAsync } from "../../utils/catchAsync";
import { validate } from "../../middlewares/validation";
import { checkPermission } from "../../middlewares/checkpermission";
import {
  createPaymentMethodSchema,
  updatePaymentMethodSchema,
  paymentMethodIdParamSchema,
} from "../../validators/sub_admin/paymentMethods";
import { bulkDeleteSchema } from "../../validators/sub_admin/common";
import { uploadSingleImage } from "../../middlewares/upload";

const router = Router();

router.post("/bulk-delete", checkPermission("payment_methods", "delete"), validate(bulkDeleteSchema), catchAsync(bulkDeletePaymentMethods));
router.delete("/bulk", checkPermission("payment_methods", "delete"), validate(bulkDeleteSchema), catchAsync(bulkDeletePaymentMethods));

router.get("/", checkPermission("payment_methods", "view"), catchAsync(getAllPaymentMethods));
router.get("/select", checkPermission("payment_methods", ["view", "add", "edit"]), catchAsync(getPaymentMethodsSelection));
router.get("/:id", checkPermission("payment_methods", "view"), validate(paymentMethodIdParamSchema), catchAsync(getPaymentMethodById));
router.post("/", checkPermission("payment_methods", "add"), uploadSingleImage("icon"), validate(createPaymentMethodSchema), catchAsync(createPaymentMethod));
router.put("/:id", checkPermission("payment_methods", "edit"), uploadSingleImage("icon"), validate(updatePaymentMethodSchema), catchAsync(updatePaymentMethod));
router.delete("/:id", checkPermission("payment_methods", "delete"), validate(paymentMethodIdParamSchema), catchAsync(deletePaymentMethod));

export default router;
