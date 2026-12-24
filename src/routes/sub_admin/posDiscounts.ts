import { Router } from "express";
import {
  createPosDiscount,
  deletePosDiscount,
  getAllPosDiscounts,
  getPosDiscountById,
  getPosDiscountLists,
  getPosDiscountsSelection,
  updatePosDiscount,
} from "../../controllers/sub_admin/posDiscounts";
import { catchAsync } from "../../utils/catchAsync";
import { validate } from "../../middlewares/validation";
import { checkPermission } from "../../middlewares/checkpermission";
import { requirePosEnabled } from "../../middlewares/posGate";
import {
  createPosDiscountSchema,
  posDiscountIdParamSchema,
  updatePosDiscountSchema,
} from "../../validators/sub_admin/posDiscounts";

const router = Router();
router.use(requirePosEnabled);

router.get("/lists", checkPermission("discounts", ["view", "add", "edit"]), catchAsync(getPosDiscountLists));
router.get("/select", checkPermission("discounts", ["view", "add", "edit"]), catchAsync(getPosDiscountsSelection));
router.get("/", checkPermission("discounts", "view"), catchAsync(getAllPosDiscounts));
router.get("/:id", checkPermission("discounts", "view"), validate(posDiscountIdParamSchema), catchAsync(getPosDiscountById));
router.post("/", checkPermission("discounts", "add"), validate(createPosDiscountSchema), catchAsync(createPosDiscount));
router.put("/:id", checkPermission("discounts", "edit"), validate(updatePosDiscountSchema), catchAsync(updatePosDiscount));
router.delete("/:id", checkPermission("discounts", "delete"), validate(posDiscountIdParamSchema), catchAsync(deletePosDiscount));

export default router;
