import { Router } from "express";
import { checkout } from "../../controllers/user/checkout";
import { catchAsync } from "../../utils/catchAsync";
import { validate } from "../../middlewares/validation";
import { optionalAuth } from "../../middlewares/optionalAuth";
import { uploadSingleImage } from "../../middlewares/upload";
import { checkoutSchema } from "../../validators/user/checkout";

const router = Router();

router.post(
  "/",
  optionalAuth,
  uploadSingleImage("receipt"),
  validate(checkoutSchema),
  catchAsync(checkout)
);

export default router;
