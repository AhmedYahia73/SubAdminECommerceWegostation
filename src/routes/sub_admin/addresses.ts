import { Router } from "express";
import {
  getAllAddresses,
  getAddressLists,
  getAddressById,
  createAddress,
  updateAddress,
  deleteAddress,
  bulkDeleteAddresses,
} from "../../controllers/sub_admin/addresses";
import { catchAsync } from "../../utils/catchAsync";
import { validate } from "../../middlewares/validation";
import { checkPermission } from "../../middlewares/checkpermission";
import {
  getAllAddressesSchema,
  createAddressSchema,
  updateAddressSchema,
  addressIdParamSchema,
} from "../../validators/sub_admin/addresses";
import { bulkDeleteSchema } from "../../validators/sub_admin/common";

const router = Router();

router.post("/bulk-delete", checkPermission("addresses", "delete"), validate(bulkDeleteSchema), catchAsync(bulkDeleteAddresses));
router.delete("/bulk", checkPermission("addresses", "delete"), validate(bulkDeleteSchema), catchAsync(bulkDeleteAddresses));

router.get("/", checkPermission("addresses", "view"), validate(getAllAddressesSchema), catchAsync(getAllAddresses));
router.get("/lists", checkPermission("addresses", ["view", "add", "edit"]), catchAsync(getAddressLists));
router.get("/:id", checkPermission("addresses", "view"), validate(addressIdParamSchema), catchAsync(getAddressById));
router.post("/", checkPermission("addresses", "add"), validate(createAddressSchema), catchAsync(createAddress));
router.put("/:id", checkPermission("addresses", "edit"), validate(updateAddressSchema), catchAsync(updateAddress));
router.delete("/:id", checkPermission("addresses", "delete"), validate(addressIdParamSchema), catchAsync(deleteAddress));

export default router;
