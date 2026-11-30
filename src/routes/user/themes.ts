import { Router } from "express";
import { getUserTheme } from "../../controllers/user/themes";
import { catchAsync } from "../../utils/catchAsync";

const router = Router();

router.get("/", catchAsync(getUserTheme));

export default router;
