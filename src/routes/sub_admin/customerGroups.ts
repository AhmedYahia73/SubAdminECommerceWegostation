import { Router } from "express";
import {
  createCustomerGroup,
  deleteCustomerGroup,
  getCustomerGroupById,
  listCustomerGroups,
  selectCustomerGroups,
  updateCustomerGroup,
} from "../../controllers/sub_admin/customerGroups";
import { catchAsync } from "../../utils/catchAsync";
import { checkPermission } from "../../middlewares/checkpermission";
import { validate } from "../../middlewares/validation";
import {
  createCustomerGroupSchema,
  updateCustomerGroupSchema,
} from "../../validators/sub_admin/customerGroups";

const router = Router();
router.get("/select", checkPermission("customer_groups", ["view", "add", "edit"]), catchAsync(selectCustomerGroups));
router.get("/", checkPermission("customer_groups", "view"), catchAsync(listCustomerGroups));
router.get("/:id", checkPermission("customer_groups", "view"), catchAsync(getCustomerGroupById));
router.post(
  "/",
  checkPermission("customer_groups", "add"),
  validate(createCustomerGroupSchema),
  catchAsync(createCustomerGroup)
);
router.put(
  "/:id",
  checkPermission("customer_groups", "edit"),
  validate(updateCustomerGroupSchema),
  catchAsync(updateCustomerGroup)
);
router.delete("/:id", checkPermission("customer_groups", "delete"), catchAsync(deleteCustomerGroup));
export default router;
