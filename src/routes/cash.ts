import { Router } from "express";
import { getCash, createCash, updateCash } from "../controllers/cash";
import { catchAsync } from "../utils/catchAsync";
import { validate } from "../middlewares/validation";
import { uploadSingleImage } from "../services/imageService";
import { createCashSchema, updateCashSchema } from "../validators/cash";

const router = Router();

// Get cash settings
router.get("/", catchAsync(getCash));

// Create cash settings (only if not exists)
router.post(
  "/",
  uploadSingleImage("logo"),
  validate(createCashSchema),
  catchAsync(createCash)
);

// Update cash settings (create if not exists)
router.put(
  "/",
  uploadSingleImage("logo"),
  validate(updateCashSchema),
  catchAsync(updateCash)
);

export default router;
