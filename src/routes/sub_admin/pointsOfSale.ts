import { Router } from "express";
import {
  createPointOfSale,
  deletePointOfSale,
  getPointOfSaleById,
  listPointsOfSale,
  selectPointsOfSale,
  updatePointOfSale,
} from "../../controllers/sub_admin/pointsOfSale";
import { catchAsync } from "../../utils/catchAsync";
import { checkPermission } from "../../middlewares/checkpermission";
import { requirePosEnabled } from "../../middlewares/posGate";
import { validate } from "../../middlewares/validation";
import {
  createPointOfSaleSchema,
  updatePointOfSaleSchema,
} from "../../validators/sub_admin/pointsOfSale";

const router = Router();
router.use(requirePosEnabled);
router.get("/select", checkPermission(), catchAsync(selectPointsOfSale));
router.get("/", checkPermission(), catchAsync(listPointsOfSale));
router.get("/:id", checkPermission(), catchAsync(getPointOfSaleById));
router.post(
  "/",
  checkPermission(),
  validate(createPointOfSaleSchema),
  catchAsync(createPointOfSale)
);
router.put(
  "/:id",
  checkPermission(),
  validate(updatePointOfSaleSchema),
  catchAsync(updatePointOfSale)
);
router.delete("/:id", checkPermission(), catchAsync(deletePointOfSale));
export default router;
