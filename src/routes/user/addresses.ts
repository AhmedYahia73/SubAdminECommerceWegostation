import { Router } from "express";
import {
  getCustomerAddresses,
  getCustomerAddressById,
  createCustomerAddress,
  updateCustomerAddress,
  deleteCustomerAddress,
} from "../../controllers/user/addresses";
import { catchAsync } from "../../utils/catchAsync";
import { validate } from "../../middlewares/validation";
import { customerAuth } from "../../middlewares/customerAuth";
import {
  userAddressesQuerySchema,
  userAddressIdParamSchema,
  userCreateAddressSchema,
  userUpdateAddressSchema,
} from "../../validators/user/addresses";

const router = Router();

router.use(customerAuth);

router.get("/", validate(userAddressesQuerySchema), catchAsync(getCustomerAddresses));
router.get("/:id", validate(userAddressIdParamSchema), catchAsync(getCustomerAddressById));
router.post("/", validate(userCreateAddressSchema), catchAsync(createCustomerAddress));
router.put("/:id", validate(userUpdateAddressSchema), catchAsync(updateCustomerAddress));
router.delete("/:id", validate(userAddressIdParamSchema), catchAsync(deleteCustomerAddress));

export default router;
