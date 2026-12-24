import { Router } from "express";
import {
  createPosTax,
  deletePosTax,
  getAllPosTaxes,
  getPosTaxById,
  getPosTaxesSelection,
  getPosTaxLists,
  updatePosTax,
} from "../../controllers/sub_admin/posTaxes";
import { catchAsync } from "../../utils/catchAsync";
import { validate } from "../../middlewares/validation";
import { checkPermission } from "../../middlewares/checkpermission";
import { requirePosEnabled } from "../../middlewares/posGate";
import {
  createPosTaxSchema,
  posTaxIdParamSchema,
  updatePosTaxSchema,
} from "../../validators/sub_admin/posTaxes";

const router = Router();
router.use(requirePosEnabled);

router.get("/lists", checkPermission("taxes", ["view", "add", "edit"]), catchAsync(getPosTaxLists));
router.get("/select", checkPermission("taxes", ["view", "add", "edit"]), catchAsync(getPosTaxesSelection));
router.get("/", checkPermission("taxes", "view"), catchAsync(getAllPosTaxes));
router.get("/:id", checkPermission("taxes", "view"), validate(posTaxIdParamSchema), catchAsync(getPosTaxById));
router.post("/", checkPermission("taxes", "add"), validate(createPosTaxSchema), catchAsync(createPosTax));
router.put("/:id", checkPermission("taxes", "edit"), validate(updatePosTaxSchema), catchAsync(updatePosTax));
router.delete("/:id", checkPermission("taxes", "delete"), validate(posTaxIdParamSchema), catchAsync(deletePosTax));

export default router;
