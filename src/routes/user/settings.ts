import { Router } from "express";
import { getUserSettings } from "../../controllers/user/settings";
import { catchAsync } from "../../utils/catchAsync";

const router = Router();

router.get("/", catchAsync(getUserSettings));

export default router;
