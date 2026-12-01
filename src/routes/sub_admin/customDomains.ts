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
import { checkOnlyAdmin } from "../../middlewares/checkpermission";
import {
  assignCustomDomainSchema,
  customDomainIdParamSchema,
} from "../../validators/sub_admin/customDomains";

const router = Router();

router.get("/server-info", checkOnlyAdmin(), catchAsync(getServerDnsInfoHandler));
router.get("/", checkOnlyAdmin(), catchAsync(listCustomDomainsHandler));
router.post(
  "/",
  checkOnlyAdmin(),
  validate(assignCustomDomainSchema),
  catchAsync(assignCustomDomainHandler)
);
router.delete(
  "/:id",
  checkOnlyAdmin(),
  validate(customDomainIdParamSchema),
  catchAsync(removeCustomDomainHandler)
);
router.post(
  "/:id/verify-dns",
  checkOnlyAdmin(),
  validate(customDomainIdParamSchema),
  catchAsync(verifyCustomDomainDnsHandler)
);
router.post(
  "/:id/ssl",
  checkOnlyAdmin(),
  validate(customDomainIdParamSchema),
  catchAsync(installCustomDomainSslHandler)
);

export default router;
