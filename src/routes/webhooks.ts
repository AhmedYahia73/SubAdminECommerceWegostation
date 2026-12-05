import { Router } from "express";
import { tenantMiddleware } from "../models/tenantDb";
import { catchAsync } from "../../utils/catchAsync";
import { verifyTenantApiKey } from "../../middlewares/apiKeyAuth";
import {
  webhookConfirmOrder,
  webhookEditOrder,
  webhookRejectOrder,
} from "../../controllers/webhooks/orders";

const router = Router();

router.use(tenantMiddleware);
router.post("/orders/confirm", catchAsync(verifyTenantApiKey), catchAsync(webhookConfirmOrder));
router.post("/orders/reject", catchAsync(verifyTenantApiKey), catchAsync(webhookRejectOrder));
router.post("/orders/edit", catchAsync(verifyTenantApiKey), catchAsync(webhookEditOrder));

export default router;
