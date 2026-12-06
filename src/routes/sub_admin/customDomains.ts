import { Router } from "express";
import {
  assignCustomDomainHandler,
  getServerDnsInfoHandler,
  installCustomDomainSslHandler,
  listCustomDomainsHandler,
  removeCustomDomainHandler,
  verifyCustomDomainDnsHandler,
} from "../../controllers/sub_admin/customDomains";
import { catchAsync } from "../../utils/catchAsync";
import { validate } from "../../middlewares/validation";
import { checkPermission } from "../../middlewares/checkpermission";
import {
  assignCustomDomainSchema,
  customDomainIdParamSchema,
} from "../../validators/sub_admin/customDomains";

const router = Router();

router.get("/server-info", checkPermission("custom_domains", "view"), catchAsync(getServerDnsInfoHandler));
router.get("/", checkPermission("custom_domains", "view"), catchAsync(listCustomDomainsHandler));
router.post(
  "/",
  checkPermission("custom_domains", "add"),
  validate(assignCustomDomainSchema),
  catchAsync(assignCustomDomainHandler)
);
router.delete(
  "/:id",
  checkPermission("custom_domains", "delete"),
  validate(customDomainIdParamSchema),
  catchAsync(removeCustomDomainHandler)
);
router.post(
  "/:id/verify-dns",
  checkPermission("custom_domains", "edit"),
  validate(customDomainIdParamSchema),
  catchAsync(verifyCustomDomainDnsHandler)
);
router.post(
  "/:id/ssl",
  checkPermission("custom_domains", "edit"),
  validate(customDomainIdParamSchema),
  catchAsync(installCustomDomainSslHandler)
);

export default router;
