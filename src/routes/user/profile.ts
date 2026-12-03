import { Router } from "express";
import { getCustomerProfile, updateCustomerProfile } from "../../controllers/user/profile";
import { customerAuth } from "../../middlewares/customerAuth";
import { uploadSingleImage } from "../../middlewares/upload";
import { validate } from "../../middlewares/validation";
import { catchAsync } from "../../utils/catchAsync";
import { updateCustomerProfileSchema } from "../../validators/user/profile";

const router = Router();

router.get("/", customerAuth, catchAsync(getCustomerProfile));
router.put(
  "/",
  customerAuth,
  uploadSingleImage("image"),
  validate(updateCustomerProfileSchema),
  catchAsync(updateCustomerProfile)
);

export default router;
