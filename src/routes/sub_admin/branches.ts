import { Router } from "express";
import {
  createBranch,
  deleteBranch,
  getBranchById,
  listBranches,
  selectBranches,
  updateBranch,
} from "../../controllers/sub_admin/branches";
import { getBranchStock } from "../../controllers/sub_admin/stock";
import { catchAsync } from "../../utils/catchAsync";
import { checkPermission } from "../../middlewares/checkpermission";
import { validate } from "../../middlewares/validation";
import { createBranchSchema, updateBranchSchema } from "../../validators/sub_admin/branches";

const router = Router();
router.get("/select", checkPermission(), catchAsync(selectBranches));
router.get("/", checkPermission(), catchAsync(listBranches));
router.get("/:id/stock", checkPermission(), catchAsync(getBranchStock));
router.get("/:id", checkPermission(), catchAsync(getBranchById));
router.post("/", checkPermission(), validate(createBranchSchema), catchAsync(createBranch));
router.put("/:id", checkPermission(), validate(updateBranchSchema), catchAsync(updateBranch));
router.delete("/:id", checkPermission(), catchAsync(deleteBranch));
export default router;
