import { Router } from "express";
import {
  getAllSizeCharts,
  getSizeChartLists,
  getSizeChartsSelection,
  getSizeChartById,
  createSizeChart,
  updateSizeChart,
  deleteSizeChart,
  bulkDeleteSizeCharts,
} from "../../controllers/sub_admin/sizeCharts";
import { catchAsync } from "../../utils/catchAsync";
import { validate } from "../../middlewares/validation";
import { checkPermission } from "../../middlewares/checkpermission";
import {
  createSizeChartSchema,
  updateSizeChartSchema,
  sizeChartIdParamSchema,
} from "../../validators/sub_admin/sizeCharts";
import { bulkDeleteSchema } from "../../validators/sub_admin/common";
import { uploadMultipleImages } from "../../middlewares/upload";

const router = Router();

router.post(
  "/bulk-delete",
  checkPermission("size_charts", "delete"),
  validate(bulkDeleteSchema),
  catchAsync(bulkDeleteSizeCharts)
);
router.delete(
  "/bulk",
  checkPermission("size_charts", "delete"),
  validate(bulkDeleteSchema),
  catchAsync(bulkDeleteSizeCharts)
);

router.get("/", checkPermission("size_charts", "view"), catchAsync(getAllSizeCharts));
router.get(
  "/lists",
  checkPermission("size_charts", ["view", "add", "edit"]),
  catchAsync(getSizeChartLists)
);
router.get(
  "/select",
  checkPermission("size_charts", ["view", "add", "edit"]),
  catchAsync(getSizeChartsSelection)
);
router.get(
  "/:id",
  checkPermission("size_charts", "view"),
  validate(sizeChartIdParamSchema),
  catchAsync(getSizeChartById)
);
router.post(
  "/",
  checkPermission("size_charts", "add"),
  uploadMultipleImages("images", 10),
  validate(createSizeChartSchema),
  catchAsync(createSizeChart)
);
router.put(
  "/:id",
  checkPermission("size_charts", "edit"),
  uploadMultipleImages("images", 10),
  validate(updateSizeChartSchema),
  catchAsync(updateSizeChart)
);
router.delete(
  "/:id",
  checkPermission("size_charts", "delete"),
  validate(sizeChartIdParamSchema),
  catchAsync(deleteSizeChart)
);

export default router;
