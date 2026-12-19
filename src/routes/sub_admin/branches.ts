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
router.get("/select", checkPermission("branches", ["view", "add", "edit"]), catchAsync(selectBranches));
router.get("/", checkPermission("branches", "view"), catchAsync(listBranches));
router.get("/:id/stock", checkPermission("branches", "view"), catchAsync(getBranchStock));
router.get("/:id", checkPermission("branches", "view"), catchAsync(getBranchById));
router.post("/", checkPermission("branches", "add"), validate(createBranchSchema), catchAsync(createBranch));
router.put("/:id", checkPermission("branches", "edit"), validate(updateBranchSchema), catchAsync(updateBranch));
router.delete("/:id", checkPermission("branches", "delete"), catchAsync(deleteBranch));
export default router;
