import { Router } from "express";
import { createContact } from "../../controllers/user/contacts";
import { catchAsync } from "../../utils/catchAsync";
import { validate } from "../../middlewares/validation";
import { contactRateLimiter } from "../../middlewares/contactRateLimiter";
import { createContactSchema } from "../../validators/user/contacts";

const router = Router();

router.post(
  "/",
  contactRateLimiter,
  validate(createContactSchema),
  catchAsync(createContact)
);

export default router;
