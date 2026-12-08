import { Router } from "express";
import { customerLogin, customerSignup } from "../../controllers/user/auth";
import {
  customerForgotPassword,
  customerVerifyResetCode,
  customerResetPassword,
} from "../../controllers/auth/login";
import { catchAsync } from "../../utils/catchAsync";
import { validate } from "../../middlewares/validation";
import { uploadSingleImage } from "../../middlewares/upload";
import {
  forgotPasswordRateLimiter,
  verifyCodeRateLimiter,
} from "../../middlewares/passwordResetRateLimiter";
import {
  forgotPasswordSchema,
  verifyResetCodeSchema,
  resetPasswordSchema,
} from "../../validators/auth";
import { customerLoginSchema, customerSignupSchema } from "../../validators/user/auth";

const router = Router();

router.post(
  "/signup",
  uploadSingleImage("image"),
  validate(customerSignupSchema),
  catchAsync(customerSignup)
);
router.post("/login", validate(customerLoginSchema), catchAsync(customerLogin));
router.post(
  "/forgot-password",
  forgotPasswordRateLimiter,
  validate(forgotPasswordSchema),
  catchAsync(customerForgotPassword)
);
router.post(
  "/verify-code",
  verifyCodeRateLimiter,
  validate(verifyResetCodeSchema),
  catchAsync(customerVerifyResetCode)
);
router.post(
  "/reset-password",
  validate(resetPasswordSchema),
  catchAsync(customerResetPassword)
);

export default router;
