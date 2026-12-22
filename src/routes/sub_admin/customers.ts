import { Router } from "express";
import {
  getAllCustomers,
  getCustomerLists,
  getCustomersSelection,
  getCustomerById,
  createCustomer,
  updateCustomer,
  deleteCustomer,
  bulkDeleteCustomers,
} from "../../controllers/sub_admin/customers";
import { catchAsync } from "../../utils/catchAsync";
import { validate } from "../../middlewares/validation";
import { checkPermission } from "../../middlewares/checkpermission";
import {
  createCustomerSchema,
  updateCustomerSchema,
  customerIdParamSchema,
} from "../../validators/sub_admin/customers";
import { bulkDeleteSchema } from "../../validators/sub_admin/common";
import { uploadSingleImage } from "../../middlewares/upload";

const router = Router();

router.post("/bulk-delete", checkPermission("customers", "delete"), validate(bulkDeleteSchema), catchAsync(bulkDeleteCustomers));
router.delete("/bulk", checkPermission("customers", "delete"), validate(bulkDeleteSchema), catchAsync(bulkDeleteCustomers));

router.get("/", checkPermission("customers", "view"), catchAsync(getAllCustomers));
router.get("/lists", checkPermission("customers", ["view", "add", "edit"]), catchAsync(getCustomerLists));
router.get("/select", checkPermission("customers", ["view", "add", "edit"]), catchAsync(getCustomersSelection));
router.get("/:id", checkPermission("customers", "view"), validate(customerIdParamSchema), catchAsync(getCustomerById));
router.post("/", checkPermission("customers", "add"), uploadSingleImage("image"), validate(createCustomerSchema), catchAsync(createCustomer));
router.put("/:id", checkPermission("customers", "edit"), uploadSingleImage("image"), validate(updateCustomerSchema), catchAsync(updateCustomer));
router.delete("/:id", checkPermission("customers", "delete"), validate(customerIdParamSchema), catchAsync(deleteCustomer));

export default router;
