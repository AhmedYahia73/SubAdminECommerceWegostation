import { Router } from "express";
import {
  getAllContacts,
  getContactById,
  deleteContact,
  deleteContacts,
} from "../../controllers/sub_admin/contacts";
import { catchAsync } from "../../utils/catchAsync";
import { validate } from "../../middlewares/validation";
import { checkPermission } from "../../middlewares/checkpermission";
import {
  getContactsQuerySchema,
  contactIdParamSchema,
  deleteContactsSchema,
} from "../../validators/sub_admin/contacts";

const router = Router();

router.get(
  "/",
  checkPermission("contacts", "view"),
  validate(getContactsQuerySchema),
  catchAsync(getAllContacts)
);
router.get(
  "/:id",
  checkPermission("contacts", "view"),
  validate(contactIdParamSchema),
  catchAsync(getContactById)
);
router.delete(
  "/:id",
  checkPermission("contacts", "delete"),
  validate(contactIdParamSchema),
  catchAsync(deleteContact)
);
router.delete(
  "/",
  checkPermission("contacts", "delete"),
  validate(deleteContactsSchema),
  catchAsync(deleteContacts)
);

export default router;
