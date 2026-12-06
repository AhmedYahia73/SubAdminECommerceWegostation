import { Router } from "express";
import {
  getAllCities,
  getCitiesSelection,
  getCityById,
  createCity,
  updateCity,
  deleteCity,
  bulkDeleteCities,
} from "../../controllers/sub_admin/cities";
import { catchAsync } from "../../utils/catchAsync";
import { validate } from "../../middlewares/validation";
import { checkPermission } from "../../middlewares/checkpermission";
import {
  createCitySchema,
  updateCitySchema,
  cityIdParamSchema,
} from "../../validators/sub_admin/cities";
import { bulkDeleteSchema } from "../../validators/sub_admin/common";

const router = Router();

router.post("/bulk-delete", checkPermission("cities", "delete"), validate(bulkDeleteSchema), catchAsync(bulkDeleteCities));
router.delete("/bulk", checkPermission("cities", "delete"), validate(bulkDeleteSchema), catchAsync(bulkDeleteCities));

router.get("/", checkPermission("cities", "view"), catchAsync(getAllCities));
router.get("/select", checkPermission("cities", ["view", "add", "edit"]), catchAsync(getCitiesSelection));
router.get("/:id", checkPermission("cities", "view"), validate(cityIdParamSchema), catchAsync(getCityById));
router.post("/", checkPermission("cities", "add"), validate(createCitySchema), catchAsync(createCity));
router.put("/:id", checkPermission("cities", "edit"), validate(updateCitySchema), catchAsync(updateCity));
router.delete("/:id", checkPermission("cities", "delete"), validate(cityIdParamSchema), catchAsync(deleteCity));

export default router;
