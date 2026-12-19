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
router.get("/select", checkPermission(), catchAsync(selectCustomerGroups));
router.get("/", checkPermission(), catchAsync(listCustomerGroups));
router.get("/:id", checkPermission(), catchAsync(getCustomerGroupById));
router.post(
  "/",
  checkPermission(),
  validate(createCustomerGroupSchema),
  catchAsync(createCustomerGroup)
);
router.put(
  "/:id",
  checkPermission(),
  validate(updateCustomerGroupSchema),
  catchAsync(updateCustomerGroup)
);
router.delete("/:id", checkPermission(), catchAsync(deleteCustomerGroup));
export default router;
