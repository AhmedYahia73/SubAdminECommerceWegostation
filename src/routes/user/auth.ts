import { Router } from "express";
import { customerLogin, customerSignup } from "../../controllers/user/auth";
import { catchAsync } from "../../utils/catchAsync";
import { validate } from "../../middlewares/validation";
import { uploadSingleImage } from "../../middlewares/upload";
import { customerLoginSchema, customerSignupSchema } from "../../validators/user/auth";

const router = Router();

router.post(
  "/signup",
  uploadSingleImage("image"),
  validate(customerSignupSchema),
  catchAsync(customerSignup)
);
router.post("/login", validate(customerLoginSchema), catchAsync(customerLogin));

export default router;
