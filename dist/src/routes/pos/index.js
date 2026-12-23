"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
const express_1 = require("express");
const tenantDb_1 = require("../../models/tenantDb");
const posGate_1 = require("../../middlewares/posGate");
const posAuth_1 = require("../../middlewares/posAuth");
const validation_1 = require("../../middlewares/validation");
const catchAsync_1 = require("../../utils/catchAsync");
const auth_1 = require("../../controllers/pos/auth");
const shifts_1 = require("../../controllers/pos/shifts");
const catalog_1 = require("../../controllers/pos/catalog");
const cart_1 = require("../../controllers/pos/cart");
const checkout_1 = require("../../controllers/pos/checkout");
const returns_1 = require("../../controllers/pos/returns");
const customers_1 = require("../../controllers/pos/customers");
const expensesAndWaste_1 = require("../../controllers/pos/expensesAndWaste");
const orders_1 = require("../../controllers/pos/orders");
const onlineOrders_1 = require("../../controllers/pos/onlineOrders");
const auth_2 = require("../../validators/pos/auth");
const cart_2 = require("../../validators/pos/cart");
const checkout_2 = require("../../validators/pos/checkout");
const operations_1 = require("../../validators/pos/operations");
const router = (0, express_1.Router)();
// Every /api/pos path requires tenant resolution and POS enabled
router.use(tenantDb_1.tenantMiddleware);
router.use(posGate_1.requirePosEnabled);
// Public POS Auth
router.post("/login", (0, validation_1.validate)(auth_2.posLoginSchema), (0, catchAsync_1.catchAsync)(auth_1.posLogin));
// Authenticated POS routes
router.use(posAuth_1.posAuthenticate);
router.post("/logout", (0, catchAsync_1.catchAsync)(auth_1.posLogout));
router.get("/profile", (0, catchAsync_1.catchAsync)(auth_1.getPosProfile));
router.put("/profile", (0, validation_1.validate)(auth_2.updatePosProfileSchema), (0, catchAsync_1.catchAsync)(auth_1.updatePosProfile));
router.get("/points-of-sale/select", (0, catchAsync_1.catchAsync)(auth_1.selectPosPointsOfSale));
router.post("/shifts/start", (0, validation_1.validate)(auth_2.startPosShiftSchema), (0, catchAsync_1.catchAsync)(shifts_1.startPosShift));
router.post("/shifts/end", posAuth_1.requireOpenPosShift, (0, validation_1.validate)(auth_2.endPosShiftSchema), (0, catchAsync_1.catchAsync)(shifts_1.endPosShift));
router.post("/shifts/main/close", (0, validation_1.validate)(auth_2.closeMainShiftSchema), (0, catchAsync_1.catchAsync)(shifts_1.closeMainShift));
// Open-shift scoped routes
router.get("/financial-accounts/select", posAuth_1.requireOpenPosShift, (0, catchAsync_1.catchAsync)(auth_1.selectPosFinancialAccounts));
// Section 24: POS home catalog
router.get("/categories", posAuth_1.requireOpenPosShift, (0, catchAsync_1.catchAsync)(catalog_1.getPosCategories));
router.get("/brands", posAuth_1.requireOpenPosShift, (0, catchAsync_1.catchAsync)(catalog_1.getPosBrands));
router.get("/bundles", posAuth_1.requireOpenPosShift, (0, catchAsync_1.catchAsync)(catalog_1.getPosBundles));
router.get("/products/featured", posAuth_1.requireOpenPosShift, (0, catchAsync_1.catchAsync)(catalog_1.getPosFeaturedProducts));
router.get("/products", posAuth_1.requireOpenPosShift, (0, catchAsync_1.catchAsync)(catalog_1.getPosProducts));
router.get("/products/:id", posAuth_1.requireOpenPosShift, (0, catchAsync_1.catchAsync)(catalog_1.getPosProductById));
// Section 25: POS cart
router.post("/cart", posAuth_1.requireOpenPosShift, (0, validation_1.validate)(cart_2.posAddCartSchema), (0, catchAsync_1.catchAsync)(cart_1.addToPosCart));
router.get("/cart", posAuth_1.requireOpenPosShift, (0, catchAsync_1.catchAsync)(cart_1.getPosCart));
router.put("/cart/customer", posAuth_1.requireOpenPosShift, (0, validation_1.validate)(cart_2.posSetCartCustomerSchema), (0, catchAsync_1.catchAsync)(cart_1.setPosCartCustomer));
router.put("/cart/:orderProductId", posAuth_1.requireOpenPosShift, (0, validation_1.validate)(cart_2.posUpdateCartSchema), (0, catchAsync_1.catchAsync)(cart_1.updatePosCartItem));
router.delete("/cart/:orderProductId", posAuth_1.requireOpenPosShift, (0, catchAsync_1.catchAsync)(cart_1.deletePosCartItem));
// Section 26: POS checkout & due payments
router.post("/checkout/installment-preview", posAuth_1.requireOpenPosShift, (0, validation_1.validate)(checkout_2.posInstallmentPreviewSchema), (0, catchAsync_1.catchAsync)(checkout_1.installmentPreview));
router.post("/checkout", posAuth_1.requireOpenPosShift, (0, validation_1.validate)(checkout_2.posCheckoutSchema), (0, catchAsync_1.catchAsync)(checkout_1.posCheckout));
router.get("/due-customers", posAuth_1.requireOpenPosShift, (0, catchAsync_1.catchAsync)(checkout_1.listDueCustomers));
router.post("/orders/:id/pay", posAuth_1.requireOpenPosShift, (0, validation_1.validate)(checkout_2.posPayDueOrderSchema), (0, catchAsync_1.catchAsync)(checkout_1.payDueOrder));
// Section 29.2: POS orders (default today)
router.get("/orders", posAuth_1.requireOpenPosShift, (0, catchAsync_1.catchAsync)(orders_1.listPosMyOrders));
router.get("/orders/:id", posAuth_1.requireOpenPosShift, (0, catchAsync_1.catchAsync)(orders_1.getPosMyOrderById));
// Section 29.3: POS online orders (branch + real-time)
router.get("/online-orders", posAuth_1.requireOpenPosShift, (0, catchAsync_1.catchAsync)(onlineOrders_1.listAllPosOnlineOrders));
router.get("/online-orders/pending", posAuth_1.requireOpenPosShift, (0, catchAsync_1.catchAsync)((0, onlineOrders_1.makePosOnlineOrdersByStatusHandler)("pending")));
router.get("/online-orders/confirmed", posAuth_1.requireOpenPosShift, (0, catchAsync_1.catchAsync)((0, onlineOrders_1.makePosOnlineOrdersByStatusHandler)("confirmed")));
router.get("/online-orders/approve", posAuth_1.requireOpenPosShift, (0, catchAsync_1.catchAsync)((0, onlineOrders_1.makePosOnlineOrdersByStatusHandler)("approve")));
router.get("/online-orders/reject", posAuth_1.requireOpenPosShift, (0, catchAsync_1.catchAsync)((0, onlineOrders_1.makePosOnlineOrdersByStatusHandler)("reject")));
router.get("/online-orders/faild", posAuth_1.requireOpenPosShift, (0, catchAsync_1.catchAsync)((0, onlineOrders_1.makePosOnlineOrdersByStatusHandler)("faild")));
router.get("/online-orders/canceled", posAuth_1.requireOpenPosShift, (0, catchAsync_1.catchAsync)((0, onlineOrders_1.makePosOnlineOrdersByStatusHandler)("canceled")));
router.get("/online-orders/returned", posAuth_1.requireOpenPosShift, (0, catchAsync_1.catchAsync)((0, onlineOrders_1.makePosOnlineOrdersByStatusHandler)("returned")));
router.get("/online-orders/out_for_deliver", posAuth_1.requireOpenPosShift, (0, catchAsync_1.catchAsync)((0, onlineOrders_1.makePosOnlineOrdersByStatusHandler)("out_for_deliver")));
router.get("/online-orders/delivered", posAuth_1.requireOpenPosShift, (0, catchAsync_1.catchAsync)((0, onlineOrders_1.makePosOnlineOrdersByStatusHandler)("delivered")));
router.get("/online-orders/:id", posAuth_1.requireOpenPosShift, (0, catchAsync_1.catchAsync)(onlineOrders_1.getPosOnlineOrderById));
router.patch("/online-orders/:id/status", posAuth_1.requireOpenPosShift, (0, validation_1.validate)(operations_1.posUpdateOnlineOrderStatusSchema), (0, catchAsync_1.catchAsync)(onlineOrders_1.updatePosOnlineOrderStatus));
// Section 27: POS returns (Manager only)
router.get("/returns/orders/:order_number", posAuth_1.requireOpenPosShift, posAuth_1.requirePosManager, (0, catchAsync_1.catchAsync)(returns_1.getReturnableOrder));
router.post("/returns", posAuth_1.requireOpenPosShift, posAuth_1.requirePosManager, (0, validation_1.validate)(operations_1.posCreateReturnSchema), (0, catchAsync_1.catchAsync)(returns_1.createPosReturn));
// Section 28: POS customers
router.get("/customer-groups/select", (0, catchAsync_1.catchAsync)(customers_1.selectPosCustomerGroups));
router.get("/customers/lists", (0, catchAsync_1.catchAsync)(customers_1.getPosCustomerLists));
router.post("/customers", (0, validation_1.validate)(operations_1.posCreateCustomerSchema), (0, catchAsync_1.catchAsync)(customers_1.createPosCustomer));
router.get("/customers", (0, catchAsync_1.catchAsync)(customers_1.listPosCustomers));
router.get("/customers/:id/orders", (0, catchAsync_1.catchAsync)(customers_1.getPosCustomerOrders));
// Section 29: POS expenses & waste (waste is Manager only)
router.get("/expense-categories/select", posAuth_1.requireOpenPosShift, (0, catchAsync_1.catchAsync)(expensesAndWaste_1.selectPosExpenseCategories));
router.post("/expenses", posAuth_1.requireOpenPosShift, (0, validation_1.validate)(operations_1.posCreateExpenseSchema), (0, catchAsync_1.catchAsync)(expensesAndWaste_1.createPosExpense));
router.post("/wasted-products", posAuth_1.requireOpenPosShift, posAuth_1.requirePosManager, (0, validation_1.validate)(operations_1.posCreateWasteSchema), (0, catchAsync_1.catchAsync)(expensesAndWaste_1.createPosWaste));
exports.default = router;
