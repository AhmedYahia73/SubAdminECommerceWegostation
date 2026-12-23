import { Router } from "express";
import { tenantMiddleware } from "../../models/tenantDb";
import { requirePosEnabled } from "../../middlewares/posGate";
import { posAuthenticate, requireOpenPosShift, requirePosManager } from "../../middlewares/posAuth";
import { validate } from "../../middlewares/validation";
import { catchAsync } from "../../utils/catchAsync";

import {
  getPosProfile,
  posLogin,
  posLogout,
  selectPosFinancialAccounts,
  selectPosPointsOfSale,
  updatePosProfile,
} from "../../controllers/pos/auth";
import { closeMainShift, endPosShift, startPosShift } from "../../controllers/pos/shifts";
import {
  getPosBrands,
  getPosBundles,
  getPosCategories,
  getPosFeaturedProducts,
  getPosProductById,
  getPosProducts,
} from "../../controllers/pos/catalog";
import {
  addToPosCart,
  deletePosCartItem,
  getPosCart,
  setPosCartCustomer,
  updatePosCartItem,
} from "../../controllers/pos/cart";
import {
  installmentPreview,
  listDueCustomers,
  payDueOrder,
  posCheckout,
} from "../../controllers/pos/checkout";
import { createPosReturn, getReturnableOrder } from "../../controllers/pos/returns";
import {
  createPosCustomer,
  getPosCustomerLists,
  getPosCustomerOrders,
  listPosCustomers,
  selectPosCustomerGroups,
} from "../../controllers/pos/customers";
import {
  createPosExpense,
  createPosWaste,
  selectPosExpenseCategories,
} from "../../controllers/pos/expensesAndWaste";
import { getPosMyOrderById, listPosMyOrders } from "../../controllers/pos/orders";
import {
  getPosOnlineOrderById,
  getPosOnlineOrderCounts,
  listAllPosOnlineOrders,
  makePosOnlineOrdersByStatusHandler,
  updatePosOnlineOrderStatus,
} from "../../controllers/pos/onlineOrders";

import {
  closeMainShiftSchema,
  endPosShiftSchema,
  posLoginSchema,
  startPosShiftSchema,
  updatePosProfileSchema,
} from "../../validators/pos/auth";
import {
  posAddCartSchema,
  posSetCartCustomerSchema,
  posUpdateCartSchema,
} from "../../validators/pos/cart";
import {
  posCheckoutSchema,
  posInstallmentPreviewSchema,
  posPayDueOrderSchema,
} from "../../validators/pos/checkout";
import {
  posCreateCustomerSchema,
  posCreateExpenseSchema,
  posCreateReturnSchema,
  posCreateWasteSchema,
  posUpdateOnlineOrderStatusSchema,
} from "../../validators/pos/operations";

const router = Router();

// Every /api/pos path requires tenant resolution and POS enabled
router.use(tenantMiddleware);
router.use(requirePosEnabled);

// Public POS Auth
router.post("/login", validate(posLoginSchema), catchAsync(posLogin));

// Authenticated POS routes
router.use(posAuthenticate);

router.post("/logout", catchAsync(posLogout));
router.get("/profile", catchAsync(getPosProfile));
router.put("/profile", validate(updatePosProfileSchema), catchAsync(updatePosProfile));

router.get("/points-of-sale/select", catchAsync(selectPosPointsOfSale));
router.post("/shifts/start", validate(startPosShiftSchema), catchAsync(startPosShift));
router.post("/shifts/end", requireOpenPosShift, validate(endPosShiftSchema), catchAsync(endPosShift));
router.post("/shifts/main/close", validate(closeMainShiftSchema), catchAsync(closeMainShift));

// Open-shift scoped routes
router.get("/financial-accounts/select", requireOpenPosShift, catchAsync(selectPosFinancialAccounts));

// Section 24: POS home catalog
router.get("/categories", requireOpenPosShift, catchAsync(getPosCategories));
router.get("/brands", requireOpenPosShift, catchAsync(getPosBrands));
router.get("/bundles", requireOpenPosShift, catchAsync(getPosBundles));
router.get("/products/featured", requireOpenPosShift, catchAsync(getPosFeaturedProducts));
router.get("/products", requireOpenPosShift, catchAsync(getPosProducts));
router.get("/products/:id", requireOpenPosShift, catchAsync(getPosProductById));

// Section 25: POS cart
router.post("/cart", requireOpenPosShift, validate(posAddCartSchema), catchAsync(addToPosCart));
router.get("/cart", requireOpenPosShift, catchAsync(getPosCart));
router.put(
  "/cart/customer",
  requireOpenPosShift,
  validate(posSetCartCustomerSchema),
  catchAsync(setPosCartCustomer)
);
router.put(
  "/cart/:orderProductId",
  requireOpenPosShift,
  validate(posUpdateCartSchema),
  catchAsync(updatePosCartItem)
);
router.delete("/cart/:orderProductId", requireOpenPosShift, catchAsync(deletePosCartItem));

// Section 26: POS checkout & due payments
router.post(
  "/checkout/installment-preview",
  requireOpenPosShift,
  validate(posInstallmentPreviewSchema),
  catchAsync(installmentPreview)
);
router.post(
  "/checkout",
  requireOpenPosShift,
  validate(posCheckoutSchema),
  catchAsync(posCheckout)
);
router.get("/due-customers", requireOpenPosShift, catchAsync(listDueCustomers));
router.post(
  "/orders/:id/pay",
  requireOpenPosShift,
  validate(posPayDueOrderSchema),
  catchAsync(payDueOrder)
);

// Section 29.2: POS orders (default today)
router.get("/orders", requireOpenPosShift, catchAsync(listPosMyOrders));
router.get("/orders/:id", requireOpenPosShift, catchAsync(getPosMyOrderById));

// Section 29.3: POS online orders (branch + real-time)
router.get("/online-orders/counts", requireOpenPosShift, catchAsync(getPosOnlineOrderCounts));
router.get("/online-orders", requireOpenPosShift, catchAsync(listAllPosOnlineOrders));
router.get(
  "/online-orders/pending",
  requireOpenPosShift,
  catchAsync(makePosOnlineOrdersByStatusHandler("pending"))
);
router.get(
  "/online-orders/confirmed",
  requireOpenPosShift,
  catchAsync(makePosOnlineOrdersByStatusHandler("confirmed"))
);
router.get(
  "/online-orders/approve",
  requireOpenPosShift,
  catchAsync(makePosOnlineOrdersByStatusHandler("approve"))
);
router.get(
  "/online-orders/reject",
  requireOpenPosShift,
  catchAsync(makePosOnlineOrdersByStatusHandler("reject"))
);
router.get(
  "/online-orders/faild",
  requireOpenPosShift,
  catchAsync(makePosOnlineOrdersByStatusHandler("faild"))
);
router.get(
  "/online-orders/canceled",
  requireOpenPosShift,
  catchAsync(makePosOnlineOrdersByStatusHandler("canceled"))
);
router.get(
  "/online-orders/returned",
  requireOpenPosShift,
  catchAsync(makePosOnlineOrdersByStatusHandler("returned"))
);
router.get(
  "/online-orders/out_for_deliver",
  requireOpenPosShift,
  catchAsync(makePosOnlineOrdersByStatusHandler("out_for_deliver"))
);
router.get(
  "/online-orders/delivered",
  requireOpenPosShift,
  catchAsync(makePosOnlineOrdersByStatusHandler("delivered"))
);
router.get("/online-orders/:id", requireOpenPosShift, catchAsync(getPosOnlineOrderById));
router.patch(
  "/online-orders/:id/status",
  requireOpenPosShift,
  validate(posUpdateOnlineOrderStatusSchema),
  catchAsync(updatePosOnlineOrderStatus)
);

// Section 27: POS returns (Manager only)
router.get(
  "/returns/orders/:order_number",
  requireOpenPosShift,
  requirePosManager,
  catchAsync(getReturnableOrder)
);
router.post(
  "/returns",
  requireOpenPosShift,
  requirePosManager,
  validate(posCreateReturnSchema),
  catchAsync(createPosReturn)
);

// Section 28: POS customers
router.get("/customer-groups/select", catchAsync(selectPosCustomerGroups));
router.get("/customers/lists", catchAsync(getPosCustomerLists));
router.post("/customers", validate(posCreateCustomerSchema), catchAsync(createPosCustomer));
router.get("/customers", catchAsync(listPosCustomers));
router.get("/customers/:id/orders", catchAsync(getPosCustomerOrders));

// Section 29: POS expenses & waste (waste is Manager only)
router.get("/expense-categories/select", requireOpenPosShift, catchAsync(selectPosExpenseCategories));
router.post(
  "/expenses",
  requireOpenPosShift,
  validate(posCreateExpenseSchema),
  catchAsync(createPosExpense)
);
router.post(
  "/wasted-products",
  requireOpenPosShift,
  requirePosManager,
  validate(posCreateWasteSchema),
  catchAsync(createPosWaste)
);

export default router;
