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
router.get("/select", checkPermission("points_of_sale", ["view", "add", "edit"]), catchAsync(selectPointsOfSale));
router.get("/", checkPermission("points_of_sale", "view"), catchAsync(listPointsOfSale));
router.get("/:id", checkPermission("points_of_sale", "view"), catchAsync(getPointOfSaleById));
router.post(
  "/",
  checkPermission("points_of_sale", "add"),
  validate(createPointOfSaleSchema),
  catchAsync(createPointOfSale)
);
router.put(
  "/:id",
  checkPermission("points_of_sale", "edit"),
  validate(updatePointOfSaleSchema),
  catchAsync(updatePointOfSale)
);
router.delete("/:id", checkPermission("points_of_sale", "delete"), catchAsync(deletePointOfSale));
export default router;
