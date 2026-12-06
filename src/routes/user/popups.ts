import { Router } from "express";
import { getActivePopups } from "../../controllers/user/popups";
import { catchAsync } from "../../utils/catchAsync";

const router = Router();

router.get("/", catchAsync(getActivePopups));

export default router;
