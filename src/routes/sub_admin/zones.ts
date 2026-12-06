import { Router } from "express";
import {
  getAllZones,
  getZoneLists,
  getZonesSelection,
  getZoneById,
  createZone,
  updateZone,
  deleteZone,
  bulkDeleteZones,
} from "../../controllers/sub_admin/zones";
import { catchAsync } from "../../utils/catchAsync";
import { validate } from "../../middlewares/validation";
import { checkPermission } from "../../middlewares/checkpermission";
import {
  createZoneSchema,
  updateZoneSchema,
  zoneIdParamSchema,
} from "../../validators/sub_admin/zones";
import { bulkDeleteSchema } from "../../validators/sub_admin/common";

const router = Router();

router.post("/bulk-delete", checkPermission("zones", "delete"), validate(bulkDeleteSchema), catchAsync(bulkDeleteZones));
router.delete("/bulk", checkPermission("zones", "delete"), validate(bulkDeleteSchema), catchAsync(bulkDeleteZones));

router.get("/", checkPermission("zones", "view"), catchAsync(getAllZones));
router.get("/lists", checkPermission("zones", ["view", "add", "edit"]), catchAsync(getZoneLists));
router.get("/select", checkPermission("zones", ["view", "add", "edit"]), catchAsync(getZonesSelection));
router.get("/:id", checkPermission("zones", "view"), validate(zoneIdParamSchema), catchAsync(getZoneById));
router.post("/", checkPermission("zones", "add"), validate(createZoneSchema), catchAsync(createZone));
router.put("/:id", checkPermission("zones", "edit"), validate(updateZoneSchema), catchAsync(updateZone));
router.delete("/:id", checkPermission("zones", "delete"), validate(zoneIdParamSchema), catchAsync(deleteZone));

export default router;
