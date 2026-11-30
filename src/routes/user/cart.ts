import { Router } from "express";
import {
  getCart,
  addToCart,
  updateCartItem,
  removeCartItem,
  clearCart,
} from "../../controllers/user/cart";
import { catchAsync } from "../../utils/catchAsync";
import { validate } from "../../middlewares/validation";
import { optionalAuth } from "../../middlewares/optionalAuth";
import {
  getCartSchema,
  addToCartSchema,
  updateCartItemSchema,
  cartItemIdParamSchema,
} from "../../validators/user/cart";

const router = Router();

router.use(optionalAuth);

router.get("/", validate(getCartSchema), catchAsync(getCart));
router.post("/items", validate(addToCartSchema), catchAsync(addToCart));
router.put("/items/:id", validate(updateCartItemSchema), catchAsync(updateCartItem));
router.delete("/items/:id", validate(cartItemIdParamSchema), catchAsync(removeCartItem));
router.delete("/", validate(getCartSchema), catchAsync(clearCart));

export default router;
