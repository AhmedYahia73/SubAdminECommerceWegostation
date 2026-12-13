import { Router } from "express";
import {
  getAllMeasurementPoints,
  getMeasurementPointsSelection,
  getMeasurementPointById,
  createMeasurementPoint,
  updateMeasurementPoint,
  deleteMeasurementPoint,
  bulkDeleteMeasurementPoints,
} from "../../controllers/sub_admin/measurementPoints";
import { catchAsync } from "../../utils/catchAsync";
import { validate } from "../../middlewares/validation";
import { checkPermission } from "../../middlewares/checkpermission";
import {
  createMeasurementPointSchema,
  updateMeasurementPointSchema,
  measurementPointIdParamSchema,
} from "../../validators/sub_admin/measurementPoints";
import { bulkDeleteSchema } from "../../validators/sub_admin/common";

const router = Router();

router.post(
  "/bulk-delete",
  checkPermission("measurement_points", "delete"),
  validate(bulkDeleteSchema),
  catchAsync(bulkDeleteMeasurementPoints)
);
router.delete(
  "/bulk",
  checkPermission("measurement_points", "delete"),
  validate(bulkDeleteSchema),
  catchAsync(bulkDeleteMeasurementPoints)
);

router.get("/", checkPermission("measurement_points", "view"), catchAsync(getAllMeasurementPoints));
router.get(
  "/select",
  checkPermission("measurement_points", ["view", "add", "edit"]),
  catchAsync(getMeasurementPointsSelection)
);
router.get(
  "/:id",
  checkPermission("measurement_points", "view"),
  validate(measurementPointIdParamSchema),
  catchAsync(getMeasurementPointById)
);
router.post(
  "/",
  checkPermission("measurement_points", "add"),
  validate(createMeasurementPointSchema),
  catchAsync(createMeasurementPoint)
);
router.put(
  "/:id",
  checkPermission("measurement_points", "edit"),
  validate(updateMeasurementPointSchema),
  catchAsync(updateMeasurementPoint)
);
router.delete(
  "/:id",
  checkPermission("measurement_points", "delete"),
  validate(measurementPointIdParamSchema),
  catchAsync(deleteMeasurementPoint)
);

export default router;
