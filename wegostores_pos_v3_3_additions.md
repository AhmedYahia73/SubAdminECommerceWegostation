# WEGOSTORES API CONTRACT — V2.2 ADDITIONS & UPDATES

This document specifies all new endpoints, fields, business rules, accounting protections, and real-time Socket.IO events added on top of the base v2.2 contract.

| App | Base path |
| :--- | :--- |
| Store admin dashboard | `/api/sub_admin` |
| POS | `/api/pos` |

### Headers

| Header | Required | Meaning |
| :--- | :--- | :--- |
| `Authorization` | yes, except `POST /api/pos/login` | `Bearer <token>` |
| `x-subdomain` | yes, unless the host already names the store | Store subdomain, for example `ahmed` |
| `Content-Type` | on POST, PUT, and PATCH | `application/json` |

### Envelope & Status Codes

**Success:**
```json
{
  "success": true,
  "data": {}
}
```

**Failure:**
```json
{
  "success": false,
  "message": "Error message"
}
```

| Status | When |
| :--- | :--- |
| `400` | Missing or invalid field, or a business rule fails |
| `401` | Missing/invalid token, or wrong password on shift close / profile password change |
| `403` | POS is disabled, customer lacks `allowDue`/`allowInstallment`, cashier lacks `isManager: true`, or online order is claimed by another cashier |
| `404` | Resource does not exist in this store |
| `409` | Open sub-shifts block main-shift close, online order already claimed by another cashier, or stock/balance conflict |

---

## 1. Store Settings — Installment Policy

Base path: `/api/sub_admin`  
Endpoints: `GET /settings`, `POST /settings`, `PUT /settings`

Changing any of these keys requires `posSettings.enabled === true` (`403` with `POS is not enabled` otherwise). The POS cannot modify them.

| Key | Type | Default | Meaning |
| :--- | :--- | :--- | :--- |
| `installmentInterestRate` | number (`0` to `100`) | `0` | Flat percentage increase applied to the total order `final_price` on installment sales |
| `installmentMinDownPaymentPercent` | number (`0` to `100`) | `0` | Minimum required down payment percentage of `final_price` enforced at preview and checkout |
| `installmentMaxMonths` | integer (`>= 1`) | `12` | Maximum allowed installment duration in months; no installment due date may exceed this limit |

**Example response fragment:**
```json
{
  "stockPurchase": false,
  "onlineWithPos": true,
  "installmentInterestRate": 10,
  "installmentMinDownPaymentPercent": 20,
  "installmentMaxMonths": 12,
  "posEnabled": true
}
```

---

## 2. Customer Permissions (`allowDue` & `allowInstallment`)

Base path: `/api/sub_admin`  
Endpoints: `POST /customers`, `PUT /customers/{id}`, `GET /customers`, `GET /customers/{id}`

| Key | Type | Default | Meaning |
| :--- | :--- | :--- | :--- |
| `allowDue` | boolean | `false` | Must be `true` for the customer to use `paymentType: "due"` in POS checkout |
| `allowInstallment` | boolean | `false` | Must be `true` for the customer to use installment preview and `paymentType: "installment"` in POS checkout |

Customers created from the POS (`POST /api/pos/customers`) default to `allowDue: false` and `allowInstallment: false` and can only be enabled from the admin dashboard.

---

## 3. Admin Order Stats Clarification

Base path: `/api/sub_admin`  
Endpoint: `GET /orders/stats` (requires POS enabled)

| Key | Formula / Meaning |
| :--- | :--- |
| `totalSales` | Sum of `final_price + interestAmount` across matching POS orders (includes unpaid `due` amounts and installment interest) |
| `totalPaid` | Sum of `paidAmount` actually collected from customers (includes cash/card sales, installment down payments, and later due/installment payments) |
| `totalOrders` | Count of matching POS orders |
| `totalDiscount` | Sum of `discount` |
| `totalTax` | Sum of `tax` |

---

## 4. POS Financial Accounts Select (No Balances Exposed)

Base path: `/api/pos`  
Requires open sub-shift.

### `GET /financial-accounts/select`
Returns active financial accounts linked to the cashier's current point of sale. Account balances (`balance`, `startCash`) are never returned to the POS.

```json
[
  {
    "id": "fa1",
    "name": "Cash",
    "nameAr": "نقدي",
    "isDefault": true
  },
  {
    "id": "fa2",
    "name": "Visa - CIB",
    "nameAr": "فيزا CIB",
    "isDefault": false
  }
]
```

---

## 5. Main Shift vs Sub-Shift Lifecycle & Closing Reports

Base path: `/api/pos`

### Lifecycle Rules
1. A **main shift** (`cashier_shift`) belongs to a point of sale. Multiple cashiers may open and close their individual **sub-shifts** (`cashier_shift_cashier`) inside the same main shift.
2. **Auto-open main shift:** When the first cashier calls `POST /shifts/start` on a POS with no open main shift, the main shift opens automatically.
3. **Auto-rollover on `maxStartTime`:** If an open main shift exists, but the next active shift window's `maxStartTime` has already passed, `POST /shifts/start` automatically opens a new main shift for that next window.
4. **Handover notification at `endTime`:** When the active main shift reaches its shift window's `endTime`, the server emits a one-time Socket.IO `shift:handover_prompt` event to the POS room asking whether to continue in the current main shift or close it and open the next one.
5. **Main shift persistence:** Closing a sub-shift (`POST /shifts/end`) does **not** automatically close the main shift. The main shift stays open until explicitly closed via `POST /shifts/main/close` or rolled over after the next shift's `maxStartTime`.
6. **Admin logout (`POST /api/sub_admin/cashiers/{id}/logout`):** Invalidates the cashier's token and clears `pointOfSaleId`/`cashierShiftId` without marking `endedAt`, so on next POS login the cashier receives `continueShift: true` and can properly close their drawer.

### `POST /shifts/end` (Close Sub-Shift)
Requires open sub-shift.

**Request:**
```json
{
  "password": "123456",
  "cashCollected": 540
}
```

| Key | Type | Rule |
| :--- | :--- | :--- |
| `password` | string | Required. Must match the logged-in cashier's password (`401` otherwise) |
| `cashCollected` | number | Required, `>= 0` |

**Response (strictly gated by `cashier.reportAccess`):**  
`reportAccess` applies **only** to this closing response.

* **`reportAccess: "none"`**
```json
{
  "cashGap": -10,
  "openCashiersCount": 0,
  "canCloseMainShift": true
}
```

* **`reportAccess: "partial"`**
```json
{
  "cashGap": -10,
  "totalAmount": 1200,
  "financialAccounts": [
    { "financialName": "Cash", "amount": 550 },
    { "financialName": "Visa - CIB", "amount": 650 }
  ],
  "openCashiersCount": 0,
  "canCloseMainShift": true
}
```

* **`reportAccess: "full"`**
```json
{
  "cashGap": -10,
  "totalAmount": 1200,
  "totalInstallments": 300,
  "totalDue": 150,
  "financialAccounts": [
    { "financialName": "Cash", "amount": 550 },
    { "financialName": "Visa - CIB", "amount": 650 }
  ],
  "openCashiersCount": 0,
  "canCloseMainShift": true
}
```

### Login & Shift Start UX Metadata
* `POST /api/pos/login` also returns `store: { brandName, logo, currency }` and `installmentPolicy: { interestRate, minDownPaymentPercent, maxMonths }`.
* Both `POST /api/pos/login` (when `continueShift: true`) and `POST /api/pos/shifts/start` include `printer: { printType, printerHost, printerName, printerIp }` inside the `shift` object.

### `POST /shifts/main/close` (Close Main Shift)
Does **not** require `isManager: true`.

**Request:**
```json
{
  "pointOfSaleId": "pos1"
}
```
`pointOfSaleId` is optional if the cashier has a current POS context.

**Rules:**
* Returns `409 Conflict` if any cashier still has an open sub-shift (`left_at IS NULL`) inside that main shift.
* When all sub-shifts are closed, sets `endTime`, writes the summed totals (`startingBalance`, `returnsBalance`, `expensesBalance`, `balance`, `cashCollected`, `cashGap`), and sets `closedBy: "cashier"`.

**Response:**
```json
{
  "id": "cs1",
  "pointOfSaleId": "pos1",
  "pointOfSaleName": "Counter 1",
  "startTime": "2026-12-23T08:00:00.000Z",
  "endTime": "2026-12-23T16:05:00.000Z",
  "startingBalance": 350,
  "returnsBalance": 30,
  "expensesBalance": 20,
  "balance": 900,
  "cashCollected": 910,
  "cashGap": -10,
  "closedBy": "cashier"
}
```

---

## 6. POS Checkout, Installment Rules, Serials & Due Customers

Base path: `/api/pos`  
Requires open sub-shift.

### Product, Cart & Bundle UX Fields
* `GET /products`, `GET /products/featured`, and `GET /products/{id}` include `"code"`, `"scanCode"`, `"hasSerial"`, `"stock"`, and `"outOfStock"` (plus `"sku"` and `"outOfStock"` on each variant). `GET /products/{id}` also returns `"availableSerials": [...]` when `hasSerial: true`.
* `GET /bundles` returns all active bundles (including out-of-stock bundles) with `"stock"` (minimum available branch stock across `bundle_items`) and `"outOfStock"`.
* `GET /cart` (and cart write responses) include `"customer": { id, name, phone, allowDue, allowInstallment } | null` on `order_cart`, and `"availableStock"` on each item in `order_products`.
* Both `POST /cart` and `PUT /cart/{orderProductId}` validate branch stock for both products and bundle items (`409 Conflict` if insufficient stock).

### Structured Serials on `POST /checkout`
```json
{
  "unique_key": "guest-13e4a67f-01e4-4f1f-8e43-a83bb8abde70",
  "paymentType": "full",
  "payments": [
    { "method": "cash", "financialAccountId": "fa1", "amount": 100 }
  ],
  "serials": [
    { "orderProductId": "line1", "serials": ["SN-001", "SN-002"] }
  ]
}
```
Each entry maps a specific cart line (`orderProductId`) to its sold serial numbers. Cash payments (`method: "cash"`) must reference the default Cash account (`isDefault: true`).

### Installment Formula (Flat Rate on Total `final_price`)
Enforced in both `POST /checkout/installment-preview` and `POST /checkout` (`paymentType: "installment"`):
* Customer is required and must have `allowInstallment: true` (`403` otherwise).
* `months` must be an integer between `1` and `settings.installmentMaxMonths` (`400` otherwise).
* `minDownPayment = round2(final_price * settings.installmentMinDownPaymentPercent / 100)`. `downPayment` must be `>= minDownPayment` and `< totalWithInterest` (`400` otherwise).
* `interestAmount = round2(final_price * settings.installmentInterestRate / 100)`.
* `totalWithInterest = round2(final_price + interestAmount)`.
* `financedAmount = round2(totalWithInterest - downPayment)`.
* Schedule rows sum exactly to `financedAmount` (last month absorbs rounding difference).

**Preview response:**
```json
{
  "final_price": 1000,
  "interestRate": 10,
  "interestAmount": 100,
  "totalWithInterest": 1100,
  "downPayment": 200,
  "minDownPayment": 200,
  "months": 3,
  "maxMonths": 12,
  "financedAmount": 900,
  "monthlyAmount": 300,
  "schedule": [
    { "month": 1, "amount": 300, "dueDate": "2027-01-23" },
    { "month": 2, "amount": 300, "dueDate": "2027-02-23" },
    { "month": 3, "amount": 300, "dueDate": "2027-03-23" }
  ]
}
```

### Due Checkout Permission
* `POST /checkout` with `paymentType: "due"` requires a customer with `allowDue: true` (`403` otherwise).

### Paginated Due Customers (`GET /due-customers`)
Query: `page` (default `1`), `limit` (default `10`), `search` (customer `name` or `phone`).
```json
{
  "items": [
    {
      "customerId": "cust1",
      "name": "Mohamed Ali",
      "phone": "01012345678",
      "ordersCount": 1,
      "dueAmount": 900,
      "nextDueDate": "2027-01-23",
      "overdueAmount": 0,
      "isOverdue": false,
      "orders": [
        {
          "id": "ord1",
          "order_number": "594652275818",
          "dueAmount": 900,
          "paymentStatus": "partial"
        }
      ]
    }
  ],
  "page": 1,
  "limit": 10,
  "total": 1
}
```

### FIFO Installment Allocation on `POST /orders/{id}/pay`
When paying an installment order via `POST /orders/{id}/pay`, the paid amount is automatically allocated FIFO across unpaid/partial `order_installment` rows ordered by `month_number`, updating each row's `paidAmount`, `status` (`partial` / `paid`), and `paidAt`.

---

## 7. Manager-Only Operations & Due-First Refund Protection

Base path: `/api/pos`

### Manager Permission (`isManager: true`)
These endpoints require `cashier.isManager === true` (`403 Forbidden` otherwise) in addition to an open sub-shift:
* `GET /returns/orders/{order_number}`
* `POST /returns`
* `POST /wasted-products`

### Due-First Refund Protection (`POST /returns`)
When returning items from a POS order (especially `due` or `installment` orders):
1. `totalReturnAmount = sum(line.final_price / line.quantity * returnQty)`.
2. `dueDeductedAmount = min(totalReturnAmount, order.dueAmount)` — reduces the unpaid `dueAmount` (and unpaid installment rows) first.
3. `refundedAmount = min(totalReturnAmount - dueDeductedAmount, order.paidAmount)` — only this amount is deducted from `financialAccountId` and added to `returnsBalance` on the cashier and shift.

**Response:**
```json
{
  "id": "ret1",
  "orderId": "ord1",
  "order_number": "594652275818",
  "totalAmount": 500,
  "dueDeductedAmount": 500,
  "refundedAmount": 0,
  "financialAccountId": "fa1"
}
```

---

## 8. POS Profile

Base path: `/api/pos`  
Requires cashier authentication (open shift not required).

### `GET /profile`
```json
{
  "id": "c1",
  "name": "Omar",
  "phone": "01000000000",
  "docImage": [],
  "shiftId": "sh1",
  "isManager": true,
  "reportAccess": "full",
  "status": "active",
  "pointOfSaleId": "pos1",
  "pointOfSaleName": "Counter 1",
  "branchId": "b1",
  "cashierShiftId": "cs1"
}
```

### `PUT /profile`
**Request:**
```json
{
  "name": "Omar Hassan",
  "phone": "01000000001",
  "currentPassword": "oldPassword",
  "password": "newPassword123"
}
```

| Key | Type | Rule |
| :--- | :--- | :--- |
| `name` | string | Optional |
| `phone` | string | Optional. Must be unique (`409` if taken) |
| `password` | string | Optional, min 6 chars. Requires `currentPassword` (`400` if missing, `401` if incorrect) |
| `currentPassword` | string | Required when `password` is sent |

`isManager`, `reportAccess`, `shiftId`, and `status` cannot be modified here.

---

## 9. POS Orders (Default Today)

Base path: `/api/pos`  
Requires open sub-shift.

### `GET /orders`
Lists POS orders (`type = "pos"`) for the cashier's branch.

| Query | Default / Meaning |
| :--- | :--- |
| `dateFrom`, `dateTo` | `YYYY-MM-DD`. **When both are omitted, defaults to today only** |
| `paymentStatus` | `paid`, `partial`, or `due` |
| `search` | Matches `order_number` |
| `page`, `limit` | Pagination (default `1`, `10`) |

**Response:**
```json
{
  "orders": [
    {
      "id": "ord1",
      "order_number": "594652275818",
      "customerId": "cust1",
      "customerName": "Mohamed Ali",
      "customerPhone": "01012345678",
      "itemsCount": 2,
      "isInstallment": false,
      "price": 222,
      "discount": 61.75,
      "tax": 25,
      "final_price": 185.25,
      "interestAmount": 0,
      "paidAmount": 185.25,
      "dueAmount": 0,
      "paymentStatus": "paid",
      "payment_method": "cash",
      "status": "delivered",
      "branchId": "b1",
      "branchName": "Nasr City",
      "pointOfSaleId": "pos1",
      "pointOfSaleName": "Counter 1",
      "cashierId": "c1",
      "cashierName": "Omar",
      "createdAt": "2026-12-23T10:15:00.000Z"
    }
  ],
  "page": 1,
  "limit": 10,
  "total": 1
}
```

### `GET /orders/{id}`
Returns the full POS order detail (including `products`, `payments`, and `installment` schedule if any) for the cashier's branch.

---

## 10. POS Branch Online Orders & Real-Time Socket.IO

Base path: `/api/pos`  
Requires open sub-shift.

Lists online orders (`type = "online"`) assigned to the cashier's current branch (`branch_id = shift.branchId`) where either:
* No cashier has handled the order yet (`handledByCashierId === null`), **OR**
* The logged-in cashier is the one who handled it (`handledByCashierId === cashier.id`).

### List Endpoints
All support query params: `dateFrom`, `dateTo`, `search` (`order_number`), `page`, `limit`.

| Method | Path | Filter |
| :--- | :--- | :--- |
| `GET` | `/online-orders/counts` | Per-status counts (`all`, `pending`, `confirmed`, `approve`, `reject`, `faild`, `canceled`, `returned`, `out_for_deliver`, `delivered`) for this branch & cashier |
| `GET` | `/online-orders` | All statuses |
| `GET` | `/online-orders/pending` | `status = "pending"` |
| `GET` | `/online-orders/confirmed` | `status = "confirmed"` |
| `GET` | `/online-orders/approve` | `status = "approve"` |
| `GET` | `/online-orders/reject` | `status = "reject"` |
| `GET` | `/online-orders/faild` | `status = "faild"` |
| `GET` | `/online-orders/canceled` | `status = "canceled"` |
| `GET` | `/online-orders/returned` | `status = "returned"` |
| `GET` | `/online-orders/out_for_deliver` | `status = "out_for_deliver"` |
| `GET` | `/online-orders/delivered` | `status = "delivered"` |

**List response:**
```json
{
  "orders": [
    {
      "id": "ord2",
      "order_number": "994652275819",
      "itemsCount": 2,
      "isMine": false,
      "cityName": "الإسكندرية",
      "zoneName": "سموحة",
      "price": 300,
      "discount": 0,
      "tax": 42,
      "final_price": 342,
      "shiping_price": 30,
      "payment_method": "cash",
      "customer_name": "Ahmed Ali",
      "customer_phone": "01012345678",
      "status": "pending",
      "reject_reason": null,
      "branchId": "b1",
      "branchName": "Nasr City",
      "handledByCashierId": null,
      "createdAt": "2026-12-23T11:00:00.000Z",
      "updatedAt": "2026-12-23T11:00:00.000Z"
    }
  ],
  "page": 1,
  "limit": 10,
  "total": 1
}
```

### `GET /online-orders/{id}`
Returns full order details if unclaimed or claimed by this cashier. Returns `403` if claimed by another cashier.

### `PATCH /online-orders/{id}/status`
Atomically claims the order for this cashier (if unclaimed) and updates its status.

**Request:**
```json
{
  "status": "confirmed",
  "reject_reason": null
}
```

**Rules:**
* Allowed `status` values: `pending`, `confirmed`, `approve`, `reject`, `faild`, `canceled`, `returned`, `out_for_deliver`, `delivered`.
* Returns `409 Conflict` if another cashier has already claimed the order (race-condition protected via atomic conditional update).
* On success, broadcasts real-time Socket.IO events so other cashiers in the branch immediately remove the order from their UI.

---

## 11. Socket.IO Rooms & Real-Time Events

### Joining Rooms
Connect with `subdomain`, `branchId`, and `pointOfSaleId` in handshake `query` or `auth`, OR emit after connecting:
* `socket.emit("join_pos_branch", { subdomain: "ahmed", branchId: "b1" })` → joins `tenant:ahmed:branch:b1`
* `socket.emit("join_pos", { subdomain: "ahmed", pointOfSaleId: "pos1" })` → joins `tenant:ahmed:pos:pos1`

### Server-Emitted Events

| Event | Room | Payload | Meaning |
| :--- | :--- | :--- | :--- |
| `online_order:created` | `tenant:{subdomain}:branch:{branchId}` | Order summary object | A new online order was assigned to this branch |
| `online_order:claimed` | `tenant:{subdomain}:branch:{branchId}` | `{ "orderId", "handledByCashierId", "status" }` | A cashier handled/claimed the order; all other cashiers in this branch remove it from their list immediately |
| `online_order:updated` | `tenant:{subdomain}:branch:{branchId}` | Full order object | Status or details of a branch online order changed |
| `shift:handover_prompt` | `tenant:{subdomain}:pos:{pointOfSaleId}` | `{ "cashierShiftId", "pointOfSaleId", "shiftId", "shiftName", "endTime", "message" }` | The active main shift reached `endTime`; prompt cashier to continue or call `POST /api/pos/shifts/main/close` |
| `new_notification` | `tenant:{subdomain}:admin` | `{ "id", "type", "body", "meta", "is_read", "createdAt" }` | Real-time admin notification for orders, low stock (`low_stock`), expiry warnings (`expiry_warning`), and expired batches (`expired`) |

---

## 12. Real-Time Inventory Alerts (Low Stock & Expiry)

Base path: `/api/sub_admin`

### Notification Types & Filtering
`GET /notifications` accepts an optional `?type=` filter (`order`, `low_stock`, `expiry_warning`, `expired`, `general`). Each notification includes `type` and structured `meta` JSON.

### Low-Stock Alert Rules (`type: "low_stock"`)
* Triggered in real time whenever branch or warehouse stock changes (POS sale, online `onlineWithPos` sale, waste, transfer, stocking) and `currentStock <= products.alert_stock` (when `alert_stock > 0`).
* Applies to both base products and product variations (`productValues`), scoped per branch or warehouse.
* Deduplicated per `(locationType, locationId, productId, productValueId)` while unread. Automatically resets when stock rises above `alert_stock`.

### Expiry Alert Rules (`type: "expiry_warning"` | `"expired"`)
* Evaluates every branch and warehouse `product_stock` row with `quantity > 0` where `products.alert_expiry_date_by_days !== null`.
* Walks backwards from the newest `purchase_line` rows across the location and its connected warehouse/branches (matching the `costService` scope) until `currentStock` is covered.
* For each covered batch with `expiry_date`:
  * `daysRemaining <= 0` → `expired`
  * `0 < daysRemaining <= alert_expiry_date_by_days` → `expiry_warning`
* Runs in real time on `POST /purchases` and `PUT /purchases/{id}`, and automatically every **6 hours** (`0 */6 * * *`) across all tenants via background cron, emitting `new_notification` over Socket.IO to `tenant:{subdomain}:admin`.
* Deduplicated per `(status, locationType, locationId, productId, productValueId, purchaseLineId)` so each batch notifies once when entering the warning window and once when expired.

### `GET /alerts/inventory`
Returns a live snapshot of all currently low-stock items and near-expiry/expired batches across all branches and warehouses.

```json
{
  "lowStockCount": 1,
  "expiryAlertsCount": 1,
  "lowStock": [
    {
      "productId": "p1",
      "productName": "Milk",
      "productValueId": null,
      "attributes": [],
      "locationType": "branch",
      "locationId": "b1",
      "locationName": "Smouha",
      "currentStock": 3,
      "alertStock": 5
    }
  ],
  "expiryAlerts": [
    {
      "status": "expiry_warning",
      "productId": "p1",
      "productName": "Milk",
      "productValueId": null,
      "attributes": [],
      "locationType": "branch",
      "locationId": "b1",
      "locationName": "Smouha",
      "currentStock": 10,
      "affectedQty": 10,
      "expiryDate": "2026-12-28",
      "daysRemaining": 5,
      "alertExpiryDays": 7,
      "purchaseLineId": "pl1",
      "purchaseReference": "11258205"
    }
  ]
}
```

---

## 13. Bundle Branch Prices

Base path: `/api/sub_admin`  
Mirrors `product_branch_price` (`GET/PUT /products/{id}/branch-prices`) for bundles. A branch with no override uses the bundle's main `price` and is active.

### `GET /bundles/{id}/branch-prices`
Returns one item per branch that has an override.
```json
[
  {
    "branchId": "b1",
    "branchName": "Smouha",
    "mainPrice": 100,
    "price": 85,
    "active": true
  }
]
```

### `PUT /bundles/{id}/branch-prices`
Creates or replaces the branch override for this bundle.
```json
{
  "branchId": "b1",
  "price": 85,
  "active": true
}
```

| Key | Type | Rule |
| :--- | :--- | :--- |
| `branchId` | uuid | Required. Must exist in store |
| `price` | number (`>= 0`) | Required. Overrides the bundle base price at this branch |
| `active` | boolean | Required. When `false`, the bundle is hidden from `GET /api/pos/bundles` and blocked (`400`) in POS `cart` and `checkout` |

### POS Behavior (`/api/pos`)
* `GET /bundles`, `POST /cart`, `PUT /cart/{orderProductId}`, and `POST /checkout` evaluate **only** `bundle_branch_price` for bundle availability and pricing (independent of `product_branch_price.active` on individual items inside the bundle).

---

## 14. POS Branch Discounts & POS Branch Taxes

Base path: `/api/sub_admin` (requires POS enabled)

### 14.1 POS Discounts (`/pos-discounts`)

| Method | Path | Meaning |
| :--- | :--- | :--- |
| `GET` | `/pos-discounts/lists?lang=` | Returns `{ "products": [{ "id", "name" }], "branches": [{ "id", "name" }] }` localized per `lang` |
| `GET` | `/pos-discounts/select?lang=` | Active POS discounts as `[{ "id", "name" }]` |
| `GET` | `/pos-discounts` | Paginated list (`page`, `limit`, `search`, `lang`) |
| `GET` | `/pos-discounts/{id}` | Single POS discount with resolved `branches` and `products` |
| `POST` | `/pos-discounts` | Create (`201`) |
| `PUT` | `/pos-discounts/{id}` | Update (`200`) |
| `DELETE` | `/pos-discounts/{id}` | Delete (`200`) |

**Writable fields:**

| Key | Type | Required on create |
| :--- | :--- | :--- |
| `name` | JSON object (`{ "ar": "...", "en": "..." }`) | yes |
| `type` | `"percentage"` or `"value"` | yes |
| `amount` | number (`> 0`; `<= 100` when `percentage`) | yes |
| `branch_ids` | array of branch UUIDs | no. Default `[]` (**all branches** when empty; `allBranches: true`) |
| `product_ids` | array of product UUIDs | yes, at least 1 product (bundles do not take discounts) |
| `start_date` | `YYYY-MM-DD` or `null` | no. Lifetime when both `start_date` and `end_date` are `null` |
| `end_date` | `YYYY-MM-DD` or `null` | no. Must be `>= start_date` when both are set |
| `status` | boolean | no. Default `true` |

* **Conflict rule (`409 Conflict`):** A product cannot have more than one active POS discount on the same branch (an all-branches discount `branch_ids: []` conflicts with any branch).

### 14.2 POS Taxes (`/pos-taxes`)

| Method | Path | Meaning |
| :--- | :--- | :--- |
| `GET` | `/pos-taxes/lists?lang=` | Returns `{ "products": [{ "id", "name" }], "bundles": [{ "id", "name" }], "branches": [{ "id", "name" }] }` localized per `lang` |
| `GET` | `/pos-taxes/select?lang=` | Active POS taxes as `[{ "id", "name" }]` |
| `GET` | `/pos-taxes` | Paginated list (`page`, `limit`, `search`, `lang`) |
| `GET` | `/pos-taxes/{id}` | Single POS tax with resolved `branches`, `products`, and `bundles` |
| `POST` | `/pos-taxes` | Create (`201`) |
| `PUT` | `/pos-taxes/{id}` | Update (`200`) |
| `DELETE` | `/pos-taxes/{id}` | Delete (`200`) |

**Writable fields:**

| Key | Type | Required on create |
| :--- | :--- | :--- |
| `name` | JSON object (`{ "ar": "...", "en": "..." }`) | yes |
| `type` | `"percentage"` or `"value"` | yes |
| `amount` | number (`> 0`; `<= 100` when `percentage`) | yes |
| `branch_ids` | array of branch UUIDs | no. Default `[]` (**all branches** when empty; `allBranches: true`) |
| `product_ids` | array of product UUIDs | optional, but `product_ids.length + bundle_ids.length >= 1` is required |
| `bundle_ids` | array of bundle UUIDs | optional, but `product_ids.length + bundle_ids.length >= 1` is required |
| `status` | boolean | no. Default `true` |

* **Conflict rule (`409 Conflict`):** A product or bundle cannot have more than one active POS tax on the same branch.

### POS Pricing Resolution (`/api/pos/products`, `/api/pos/bundles`, `/api/pos/cart`)
* **Products & variants:** Uses active `pos_discount` for the shift's branch (and valid date window) if present, otherwise falls back to `product.discount_id`. Uses active `pos_tax` for the shift's branch if present, otherwise falls back to `product.tax_id`.
* **Bundles:** Discount is always `0`. Uses active `pos_tax` for the shift's branch if present, otherwise falls back to `bundle.tax_id`.
