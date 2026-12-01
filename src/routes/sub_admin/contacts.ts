import { Router } from "express";
import {
  getAllContacts,
  getContactById,
  deleteContact,
  deleteContacts,
} from "../../controllers/sub_admin/contacts";
import { catchAsync } from "../../utils/catchAsync";
import { validate } from "../../middlewares/validation";
import { checkOnlyAdmin } from "../../middlewares/checkpermission";
import {
  getContactsQuerySchema,
  contactIdParamSchema,
  deleteContactsSchema,
} from "../../validators/sub_admin/contacts";

const router = Router();

router.get(
  "/",
  checkOnlyAdmin(),
  validate(getContactsQuerySchema),
  catchAsync(getAllContacts)
);
router.get(
  "/:id",
  checkOnlyAdmin(),
  validate(contactIdParamSchema),
  catchAsync(getContactById)
);
router.delete(
  "/:id",
  checkOnlyAdmin(),
  validate(contactIdParamSchema),
  catchAsync(deleteContact)
);
router.delete(
  "/",
  checkOnlyAdmin(),
  validate(deleteContactsSchema),
  catchAsync(deleteContacts)
);

export default router;
