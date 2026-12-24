# WEGOSTORES API CONTRACT

This is the unified contract for the store admin dashboard and the POS. It keeps every rule, field, example, and calculation from the last dashboard contract, and it adds the POS device, the POS reports, and the field changes for branches, suppliers, points of sale, and customers.

The store already sells online. Every id belongs to the logged-in store. An id from another store is `404`.

| App | Base path |
| :--- | :--- |
| Store admin dashboard | `/api/sub_admin` |
| POS | `/api/pos` |
| Online store | `/api/user` |

The dashboard paths in this document are relative to `/api/sub_admin`. The POS paths are relative to `/api/pos`.

### Headers

| Header | Required | Meaning |
| :--- | :--- | :--- |
| `Authorization` | yes, except POS login | `Bearer <token>` |
| `x-subdomain` | yes, unless the host already names the store | Store subdomain, for example `ahmed` |
| `Content-Type` | on POST and PUT | `application/json`, or `multipart/form-data` when a file is sent |

`?lang=ar` or `?lang=en` selects the language of a translated name, such as a city. If that language is missing, the first available language is returned.

---

## 0. Conventions

### Envelope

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
  "message": "Branch is required"
}
```

Create returns HTTP `201`. Other successes return HTTP `200`. The JSON examples in this contract are the `data` value unless the example includes `success`.

| Status | When |
| :--- | :--- |
| `400` | A missing field, a bad enum, a read-only field sent on write, or a rule in the section fails |
| `401` | No token or a bad token |
| `403` | POS is not enabled and the path is a POS-setup path |
| `404` | The id is not in this store |
| `409` | The row is still used, or the stock, the serial, or the balance cannot accept the change |

Sending a key that this contract marks as read-only returns `400`.

### Lists

Query on every list: `page` (default `1`), `limit` (default `10`, maximum `100`), `search`.

```json
{
  "items": [],
  "page": 1,
  "limit": 10,
  "total": 0
}
```

`search` matches `name` and `nameAr` when those keys exist, and `phone` when that key exists. Branch search matches `name` and `nameAr`. `GET /branches/select` returns `id`, `name`, and `nameAr`. A dropdown uses `GET` on the collection plus `/select`. The select list is not paginated. It returns active rows only, as `{ "id", "name" }`. If the resource has `nameAr`, the select item includes `nameAr`.

### Shared write rules

| Method | Path | Result |
| :--- | :--- | :--- |
| `GET` | `/{collection}` | The list above |
| `GET` | `/{collection}/{id}` | One row |
| `POST` | `/{collection}` | Create. HTTP `201` |
| `PUT` | `/{collection}/{id}` | Update. Keys omitted on PUT stay as they are |
| `DELETE` | `/{collection}/{id}` | Delete, or `409` when a section says the row is still used |

`status` is `active` or `inactive` wherever this contract gives a status. An inactive row remains readable. It cannot be chosen on a new expense, purchase payment, transfer, cashier, or point of sale.

### Money and quantity

A money field is a number with up to 2 decimal places. A quantity is a number with up to 3 decimal places and greater than `0`, unless a section says `0` is allowed. `startCash`, a discount, a tax amount, and a cost are greater than or equal to `0`.

### Files

`icon` and `receiptImage` are single files on write (multipart), returning a URL or `null`. `docImage` is an array of files on write (multipart), returning an array of URLs (`[]` when none). The other keys are the same fields as the JSON body.

### Attributes and Product Variations (`productValues`)

An attribute is a variation of a product, such as size. A value is one option of that attribute, such as M. Product variations are stored in and fetched from the `productValues` (`product_values`) model. Each row in `product_values` represents a purchasable/sellable variation (combination of `value_ids`, e.g. Size M + Color Red) with its own `id` (`productValueId`), `sku`, `price`, `quantity`, and `image`. Each `value_id` is resolved against `value` and `attribute` to return the attribute name and selected value name.

* On stock lists and product details: Variations are returned under `productValues` (one item per `product_values` row), each carrying its own `productValueId`, `sku`, `price`, `stock`, `averageCost`, `lastCost`, `serials`, and resolved `attributes` array.
* On document lines (orders, purchases, transfers, waste, stocking, and product movement):
  * When a product has variations, the line specifies `productValueId` (from `product_values`) on write, and the response returns `productValueId` alongside the resolved `attributes` array.
  * When a product has no variations, `productValueId` is `null` (or omitted on write) and `attributes` is `[]`.
  * Sending `productValueId: null` for a product that has variations, or sending a `productValueId` that does not belong to that product, returns `400`.

**Product attribute definition:**
```json
{
  "id": "attr1",
  "name": "Size",
  "nameAr": "المقاس",
  "values": [
    {
      "id": "val1",
      "name": "M",
      "nameAr": "وسط"
    }
  ]
}
```

**Unified chosen attribute-value shape (resolved from `product_values.value_ids`):**
```json
{
  "id": "attr1",
  "name": "Size",
  "nameAr": "المقاس",
  "value": {
    "id": "val1",
    "name": "M",
    "nameAr": "وسط"
  }
}
```

### Serial numbers

A product has `hasSerial`. When it is `true`, every unit has its own serial. A serial is a non-empty string. It is unique for that product in the store. The same serial cannot be in stock twice, and it cannot be purchased again while it is still in the store. When a line moves a serial product, the line sends `serials`. The length of `serials` must equal `quantity`, and `quantity` must be a whole number. `400` if the list is missing, the count does not match, a serial is empty, or the same serial is sent twice. `409` if a serial is not where the document says it is, or if a purchase serial already exists. A product with `hasSerial: false` sends `serials: []` or omits the key. Sending `serials` for that product returns `400`.

### POS gate

`GET /pos` returns `{ "enabled": false }`. `enabled` is read-only in this contract. The price and the payment for buying the POS are not specified here. These admin paths require `enabled: true`. Otherwise `403` with message `POS is not enabled`:

* `/shifts`
* `/points-of-sale`
* `/cashiers`
* `/cashier-shifts`
* `/orders/pos`
* `/orders/stats`
* `/reports/products`
* `/reports/financial`
* `/reports/returns`

Every `/api/pos` path also requires `enabled`. The other dashboard modules do not check it. Financial accounts, expenses, stock, purchases, and the ledger work for a store with no POS.

### POS-gated settings switches

On the existing store settings resource (`GET /settings`, `POST /settings`, `PUT /settings`), two boolean switches are added (both default to `false` / off). Changing either switch requires `posSettings.enabled === true`; otherwise the API returns `403` with message `POS is not enabled`:

| Key | Default | Meaning |
| :--- | :--- | :--- |
| `stockPurchase` | `false` | Controls stocking adjustment rules (Section 14). When `false` (off), direct edit adjustments are not allowed — excess must use purchase and shortage must use waste. When `true` (on), direct edit adjustments are allowed without creating a purchase or waste record. |
| `onlineWithPos` | `false` | Links online checkout fulfillment to branch stock. When `true` (on), online orders deduct stock from the nearest active branch (based on the customer's `lat`/`lng` vs branch `lat`/`lng`) that has sufficient quantity available for all order items. Shipping policy: shipping price remains calculated as-is via zones price or Boosta (using the selected branch/warehouse `lat`/`lng` as origin and the customer's `lat`/`lng` as destination). |
| `installmentInterestRate` | `0` | A number from `0` to `100`. Flat percentage increase applied to the total order `final_price` on installment sales. The POS cannot change it. |
| `installmentMinDownPaymentPercent` | `0` | A number from `0` to `100`. Minimum down payment percentage required at POS installment preview and checkout. |
| `installmentMaxMonths` | `12` | Whole number greater than `0`. Maximum allowed installment duration in months; no installment due date may exceed this period. |

---

## 1. Branches

A branch is a place that sells. Stock, a point of sale, and branch prices hang off it. The link to financial accounts is written here, and only here. The branch sends the account ids. The financial account does not send branch ids.

### Writable

| Key | Type | Required on create |
| :--- | :--- | :--- |
| `name` | string | yes |
| `nameAr` | string | yes |
| `financialAccountIds` | array of ids | yes. `[]` is allowed |
| `status` | `active` or `inactive` | yes |
| `lat` | number | both `lat` and `lng`, or neither |
| `lng` | number | both, or neither |

Each financial account id must belong to this store. `400` if one does not. One account may appear on many branches. Saving `financialAccountIds` replaces this branch's list. It does not change the other branches of those accounts. The default Cash account is linked to the branch even when it is not in the list. The response includes `financialAccountIds` and `financialAccounts` as `{ "id", "name", "nameAr", "isDefault", "status" }`. The default Cash account cannot be removed from a branch.

### Read-only

| Key | Meaning |
| :--- | :--- |
| `stock` | Total quantity at this branch |
| `showedStock` | Quantity last marked as on display |
| `hideStock` | Quantity last marked as not on display |

On create, all three are `0`. Create and update do not accept them. `stock` then changes when a purchase, a sale, a return, a transfer, a waste, or a stocking edit changes a product quantity at this branch. `showedStock` and `hideStock` change only when a full stocking of this branch is confirmed. Until the next full count they are the last count, so they can differ from `stock`. Section 14 has the check that they sum to the counted stock. A warehouse does not have `showedStock` or `hideStock`. Removing a financial account that a point of sale on this branch still uses returns `409`. Delete returns `409` if the branch has a point of sale, a stock row with quantity above `0`, a transfer, or a worked shift.

---

## 2. Financial accounts

One financial account can be used by many branches. The branch chooses the accounts. This resource does not take `branchIds`. Sending `branchIds` returns `400`.

### Default Cash account

Every store is seeded with a default Cash financial account (`name`: `"Cash"`, `nameAr`: `"نقدي"`, `startCash`: `0`, `balance`: `0`, `status`: `"active"`, read-only `isDefault`: `true`).

* The default Cash account is automatically linked to every branch and every point of sale (including future branches and points of sale created later).
* The default Cash account cannot be deleted (`409 Conflict`). Only its status may be toggled between `active` and `inactive` (disabling it prevents using it on new transactions without removing it from history or records).

### Writable

| Key | Type | Required on create |
| :--- | :--- | :--- |
| `name` | string | yes |
| `nameAr` | string | yes |
| `startCash` | number, `0` or more | yes |
| `icon` | file | no |
| `status` | `active` or `inactive` | yes |

### Read-only

`balance`. On create it equals `startCash`. `branches`: The branches that currently list this account, as `{ "id", "name" }`. It is `[]` when no branch has linked it. It changes only when a branch saves `financialAccountIds`. `startCash` can be changed only while this account has no expense, no purchase payment, no POS payment, and no return. The balance is set to the new `startCash`. After the first expense or purchase payment, sending `startCash` returns `400`.

| Event | Balance |
| :--- | :--- |
| Expense saved | Decreases by amount |
| Expense updated | The old amount is put back, then the new amount is taken. This includes a change of account |
| Expense deleted | The amount is put back |
| Purchase payment saved | Decreases by that payment line |
| Purchase updated or deleted | The old payment lines are put back, then the new ones are taken |
| POS payment saved | Increases by that payment line |
| POS return saved | Decreases by the refund |
| Due payment saved | Increases by the amount paid |

An expense or a payment that would make `balance` negative returns `409`. Nothing is saved. Delete returns `409` if the account is on a branch, a point of sale, an expense, or a purchase payment. A point of sale may use only an account that is linked to that POS's branch. Section 4 enforces it.

---

## 3. Suppliers

### Lists
`GET /suppliers/lists`  
Query: `lang`.
```json
{
  "cities": [
    { "id": "city-uuid", "name": "القاهرة" }
  ]
}
```

### Writable
`country` and `city` are removed. Sending either returns `400`. The city is `city_id`.

| Key | Type | Required on create |
| :--- | :--- | :--- |
| `name` | string | yes |
| `phone` | string | yes |
| `companyName` | string or null | no |
| `email` | string or null | no. `400` if it is not an email |
| `address` | string or null | no |
| `city_id` | id or null | no. `404` if the city does not exist |
| `debit` | number, `0` or more | no. Default `0`. Opening only |
| `credit` | number, `0` or more | no. Default `0`. Opening only |

`balance` is read-only. It is `credit - debit`. A positive balance is what the store still owes the supplier. `debit` and `credit` are accepted only on create. Sending either on PUT returns `400`. Sending `city_id: null` on PUT clears the city. Purchases move them after that:

| Purchase payment | Supplier |
| :--- | :--- |
| Any saved purchase | `credit` increases by `grandTotal` |
| The amount paid on that purchase | `debit` increases by the sum of the payment lines |
| Update or delete | The old totals are reversed, then the new purchase is applied |

Delete returns `409` if the supplier has a purchase.

---

## 4. Points of sale

Requires POS enabled.

### Writable

| Key | Type | Required on create |
| :--- | :--- | :--- |
| `name` | string | yes |
| `nameAr` | string | yes |
| `branchId` | id | yes |
| `printType` | `usb` or `network` | yes |
| `printerHost` | string | yes when `printType` is `network`. Must be omitted or `null` when `printType` is `usb` |
| `printerName` | string | yes |
| `printerIp` | string | yes |
| `status` | `active` or `inactive` | yes |
| `financialAccountIds` | array of ids | yes. At least one |

`printerHost` is the printer address on the network. This is the field for the print type named `printype` in the module notes. Every financial account must already be linked to `branchId`. `400` otherwise. The branch must be active. The default Cash account is linked even when it is not sent. The response includes `branchName`, `financialAccounts`, `printerName`, and `printerIp`.

### Read-only

| Key | Meaning |
| :--- | :--- |
| `openShiftId` | The open worked shift on this point of sale, or `null` |
| `openCashiers` | The cashiers currently in that shift, as `{ "id", "name" }`. `[]` when there is no open shift |

A point of sale has at most one open worked shift. Many cashiers can be in that shift. Delete returns `409` if any worked-shift history exists for it.

---

## 5. Shifts

A shift is the named working window, not the worked session. Requires POS enabled.

### Writable

| Key | Type | Required on create |
| :--- | :--- | :--- |
| `name` | string | yes |
| `startTime` | `HH:mm` | yes |
| `maxStartTime` | `HH:mm` | yes |
| `endTime` | `HH:mm` | yes |
| `status` | `active` or `inactive` | yes |

`endTime` may be earlier than `startTime`. That shift ends the next day. A shift window governs main-shift assignment and handover:
* A **main shift** (`cashier_shift`) belongs to a point of sale. Multiple cashiers may open and close their individual **sub-shifts** (`cashier_shift_cashier`) inside the same main shift while within that window.
* When the first cashier opens a sub-shift on a POS with no open main shift, the main shift opens automatically.
* If an open main shift already exists, but the next shift window's `maxStartTime` has already passed, opening a new sub-shift automatically opens a new main shift for that next window.
* At the `endTime` of the active shift window, connected cashiers receive a real-time Socket.IO `shift:handover_prompt` notification asking whether to continue in the current main shift or close it and open the next one.
* A main shift stays open until closed via `POST /api/pos/shifts/main/close` (which returns `409` if any cashier still has an open sub-shift in it) or until a new main shift is automatically opened after the next shift's `maxStartTime`.

Delete returns `409` if a cashier still has this `shiftId`.

---

## 6. Cashiers

Requires POS enabled.

### Writable

| Key | Type | Required on create |
| :--- | :--- | :--- |
| `name` | string | yes |
| `phone` | string | yes. Unique in the store. `409` if it is taken |
| `password` | string | yes on create, optional on update |
| `docImage` | array of files (multipart) | no |
| `shiftId` | id or null | no |
| `isManager` | boolean | yes |
| `reportAccess` | `full`, `partial`, or `none` | yes |

`docImage` accepts an array of image files on write via `multipart/form-data`. On fetch (`GET`), `docImage` is returned as an array of image URLs (e.g. `["https://example.com/uploads/doc1.png"]`, or `[]` when none). `password` is never returned. `shiftId` is the assigned window from section 5. `null` means no window is assigned. An inactive shift returns `400`. The assigned window does not limit when the cashier may start work. `reportAccess` controls the POS reports in section 23.

| Value | What the cashier sees **only** in the `POST /api/pos/shifts/end` response |
| :--- | :--- |
| `full` | `cashGap`, `totalAmount`, per-account expected amounts (`financialAccounts: [{ financialName, amount }]`), `totalInstallments`, and `totalDue` |
| `partial` | `cashGap`, `totalAmount`, and per-account expected amounts (`financialAccounts: [{ financialName, amount }]`) |
| `none` | `cashGap` only |

### Read-only session

| Key | Meaning |
| :--- | :--- |
| `pointOfSaleId` | `null` unless this cashier is currently in an open worked shift |
| `pointOfSaleName` | The name of that point of sale, or `null` |
| `cashierShiftId` | The open worked-shift id, or `null` |

Sending `pointOfSaleId`, `pointOfSaleName`, or `cashierShiftId` returns `400`. The POS start call in section 23 is the only way a cashier enters a worked shift. It sets `pointOfSaleId` and `cashierShiftId`. Leaving that shift, or the shift ending, sets both back to `null`. A cashier is in at most one open worked shift. Several cashiers may be in the same open worked shift. Delete returns `409` if the cashier has any worked-shift history or any expense.

### Logout

`POST /cashiers/{id}/logout` No body. The cashier's token stops working. If `pointOfSaleId` is already `null`, the response is the cashier and nothing else changes. If the cashier is in an open worked shift, the admin removes that cashier from the shift:
* the cashier is kept on the shift history, because that cashier worked it
* that cashier's `balance`, `cashCollected`, and `cashGap` stay `null` until the shift is closed and the drawer is counted
* `pointOfSaleId` and `cashierShiftId` on the cashier return to `null`
* the cashier is removed from `openCashiers` on that point of sale
* the worked shift stays open. The other cashiers stay in it

Admin logout does not close the worked shift and does not write the cash totals.

### Worked-shift history

`GET /cashiers/{id}/shifts` Paginated, newest first. Each item is a worked shift this cashier was in. The same rows are listed for the whole store at `GET /cashier-shifts`. Query there: `cashierId`, `pointOfSaleId`, `shiftId`, `dateFrom`, `dateTo`, `open` (`true` or `false`).

```json
{
  "id": "cs1",
  "pointOfSaleId": "pos1",
  "pointOfSaleName": "Counter 1",
  "shiftId": "sh1",
  "shiftName": "Morning",
  "startTime": "2026-12-16T09:05:00.000Z",
  "endTime": null,
  "cashiers": [
    {
      "cashierId": "c1",
      "cashierName": "Omar",
      "startedAt": "2026-12-16T09:05:00.000Z",
      "endedAt": null,
      "startingBalance": 200,
      "returnsBalance": 30,
      "expensesBalance": 20,
      "balance": null,
      "cashCollected": null,
      "cashGap": null
    },
    {
      "cashierId": "c2",
      "cashierName": "Nour",
      "startedAt": "2026-12-16T09:20:00.000Z",
      "endedAt": null,
      "startingBalance": 150,
      "returnsBalance": 0,
      "expensesBalance": 0,
      "balance": null,
      "cashCollected": null,
      "cashGap": null
    }
  ],
  "startingBalance": 350,
  "returnsBalance": 30,
  "expensesBalance": 20,
  "balance": null,
  "cashCollected": null,
  "cashGap": null,
  "closedBy": null
}
```

`startTime` is when the worked shift started. `endTime` is when it ended. `cashiers` is everyone who worked it, including a cashier who left before the end. `pointOfSaleName` and `shiftName` are copied when the worked shift opens. Renaming the point of sale or the shift later does not change old rows. `cashierName` is copied when that cashier joins. For each cashier, `startedAt` is when this cashier started in this shift, and `endedAt` is when this cashier ended. `endedAt` is `null` while the cashier is still in the shift. `startingBalance` is the cash this cashier entered when starting. `returnsBalance` is the cash paid back on returns made by this cashier in this shift. `expensesBalance` is the expenses paid by this cashier in this shift. The shift totals `startingBalance`, `returnsBalance`, and `expensesBalance` are the sums of the cashier rows. Those three are filled while the shift is open. A return or an expense updates the return balance or the expense balance at once. While the cashier is still in the shift, `balance`, `cashCollected`, and `cashGap` are `null`. `closedBy` is `null` while the shift is open. When the cashier ends the shift, the POS sends `cashCollected`. The server stores, for each cashier and for the shift:

| Key | Meaning |
| :--- | :--- |
| `balance` | The cash that should be there |
| `cashCollected` | The cash actually counted |
| `cashGap` | `balance - cashCollected` |

`balance` is the cash that should be in the drawer. For one cashier:  
`balance = startingBalance + cashSales - returnsBalance - expensesBalance`  
`cashSales` is the cash this cashier collected from customers in this shift, including installment down payments and later due payments paid in cash. Card payments are not part of the drawer. `cashGap` is `balance - cashCollected`. It is negative when `cashCollected` is greater than `balance`. It is positive when the counted cash is less than the `balance`. It is `0` when they are equal. The shift `balance` is the sum of the cashier balances. The shift `cashCollected` is the sum of the cashier amounts. The shift `cashGap` is the shift `balance` minus the shift `cashCollected`. The shift also returns the summed `startingBalance`, `returnsBalance`, and `expensesBalance`. `closedBy` is `cashier` when the last cashier ends the shift. The POS end-shift call writes these numbers. No dashboard call writes them.

---

## 7. Customers

> **Note:** The customer table and its controllers already exist in the codebase. Both the table schema and the existing controllers will be modified to support the fields and customer-group relation defined in this section.

### Lists
`GET /customers/lists`  
Query: `lang`.
```json
{
  "cities": [{ "id": "city-uuid", "name": "القاهرة" }],
  "customer_groups": [{ "id": "group-uuid", "name": "VIP" }]
}
```

### Customer
`country` and `city` are removed. Sending either returns `400`.

| Key | Type | Required on create |
| :--- | :--- | :--- |
| `name` | string | yes |
| `phone` | string | yes. Unique in the store. `409` if taken |
| `whats_app` | string or null | no |
| `email` | string or null | no. Unique when sent |
| `password` | string or null | no. Minimum 6 when sent |
| `address` | string or null | no |
| `city_id` | id or null | no. `404` if the city does not exist |
| `note` | string or null | no |
| `groupId` | id or null | no |
| `image` | file or null | no |
| `allowDue` | boolean | no. Default `false`. Required to be `true` for POS `due` checkout |
| `allowInstallment` | boolean | no. Default `false`. Required to be `true` for POS `installment` checkout |

`email` and `password` are nullable so dashboard/POS users can create a customer with `name` and `phone` only. If `password` is `null`, the customer cannot log in to the online store (storefront login must reject accounts with `password: null`). `password` is never returned. The response returns `city` as `{ "id", "name" }` or `null`, plus `order_num` and `order_sum`. `search` on the customer list matches `name`, `phone`, `whats_app`, and `email`. A customer is in at most one group. `groupId` must be a group in this store, or `null`.

### Customer groups

The group is a name, a status, and the customers in it. It has no price and no discount.

| Key | Type | Required on create |
| :--- | :--- | :--- |
| `name` | string | yes |
| `status` | `active` or `inactive` | yes |
| `customerIds` | array of ids | no. Default `[]` |

`GET /customer-groups/{id}` returns `customers` as `{ "id", "name", "phone" }`. Saving `customerIds` replaces the members. A customer who was in another group moves to this one. A customer removed from the list has `groupId: null`. Sending `customerIds` on the group, or `groupId` on the customer, writes the same link. Delete of a group sets `groupId` to `null` on its customers. The customers are not deleted.

---

## 8. Units

| Key | Type | Base unit | Derived unit |
| :--- | :--- | :--- | :--- |
| `name` | string | required | required |
| `nameAr` | string | required | required |
| `abbreviation` | string | required | required |
| `baseUnitId` | id or null | `null` | required |
| `value` | number greater than `0` | `null` | required |
| `operator` | `multiply` or `divide` | `null` | required |
| `note` | string | optional | optional |

If the user does not select `baseUnitId`, the unit is a base unit. `value` and `operator` must be `null`. Sending either returns `400`. A derived unit's `baseUnitId` must be a base unit. It cannot be another derived unit, and it cannot be itself. `400` otherwise. `multiply` means one of this unit equals `value` of the base unit. `divide` means one of this unit equals the base unit divided by `value`. This version stores that rule and returns it. It does not convert a quantity from one unit to another. Stock, purchases, transfers, and waste use the quantity the client sends. Delete returns `409` if a product uses the unit, or if a derived unit still points at it.

---

## 9. Warehouses

| Key | Type | Required on create |
| :--- | :--- | :--- |
| `name` | string | yes |
| `nameAr` | string | yes |
| `branchIds` | array of ids | yes |
| `status` | `active` or `inactive` | yes |

`branchIds: []` means the warehouse is connected to every branch, including a branch created later. The response then has `allBranches: true` and `branchIds: []`. A non-empty list is only those branches. A branch created later is not added. The response has `allBranches: false`. The warehouse has `stock`, the total quantity in it. It does not have `showedStock` or `hideStock`. `stock` is read-only. On create it is `0`. Delete returns `409` if any product quantity in the warehouse is above `0`, or a transfer uses it.

---

## 10. Warehouse stock and branch stock

`GET /warehouses/{id}/stock`  
`GET /branches/{id}/stock`  
Query: `page`, `limit`, `search`. `search` matches the product name, the product code, and the scan code.

**Branch item example:**
```json
{
  "productId": "p1",
  "name": "Shirt",
  "code": "SKU-1",
  "scanCode": "6220001",
  "hasSerial": false,
  "stock": 10,
  "showedStock": 6,
  "hideStock": 4,
  "averageCost": 80,
  "lastCost": 92,
  "serials": [],
  "productValues": [
    {
      "productValueId": "pv1",
      "sku": "SKU-1-M",
      "price": 200,
      "stock": 4,
      "showedStock": 2,
      "hideStock": 2,
      "averageCost": 80,
      "lastCost": 92,
      "serials": [],
      "attributes": [
        {
          "id": "attr1",
          "name": "Size",
          "nameAr": "المقاس",
          "value": {
            "id": "val1",
            "name": "M",
            "nameAr": "وسط"
          }
        }
      ]
    }
  ]
}
```

A warehouse item has the same keys except `showedStock` and `hideStock`. Those two keys are absent on the warehouse product and on each item in `productValues`. A warehouse has `stock` only. `stock`, `showedStock`, `hideStock`, `averageCost`, `lastCost`, and `serials` are on the product, and on each variation in `productValues`. When a product has no variations, `productValues` is `[]`. When fetching a product with its variations, each item in `productValues` corresponds to a row in the `productValues` (`product_values`) model, where `value_ids` are resolved against `value` and `attribute` into the `attributes` array. When the product has variations, the product `stock` equals the sum of `stock` across `productValues`. The same sum rule applies to `showedStock` and `hideStock` on a branch. `averageCost` and `lastCost` are tracked per product when `productValues` is `[]`, and per `productValues` row when the product has variations. On the product row, `averageCost` and `lastCost` are the stock-weighted average across `productValues` rows that have stock. If every variation has stock `0`, they are `null` (or the last stored `lastCost`). `lastCost` is the unit `netCost` of the latest purchase line for that product, or for that `productValueId`, at this location. It is `null` until the first purchase there. A later purchase with a higher cost replaces `lastCost`, even when `averageCost` moves by less. The selling price can be set from `lastCost` so the store does not price below the latest cost.

### How `averageCost` is calculated

`averageCost` is calculated dynamically using a FIFO-style latest-purchases window over the combined stock of the location and its linked counterpart(s), walking backwards from the most recent purchase until the total stock quantity is covered. For each purchase line, the unit cost is `lineSubtotal / quantity` (which equals the per-unit `netCost`). If `totalStock` exceeds the total quantity of recorded purchases in that scope (for example, due to a positive stocking edit without a purchase), only the purchased quantity (`coveredQty = min(totalStock, totalPurchasedQty)`) is averaged:  
`averageCost = sum(takenQty * unitCost) / coveredQty`  
If `totalStock` is `0` or `coveredQty` is `0` (no purchases exist), `averageCost` is `null`.

* **For a Warehouse:**
  1. Compute `totalStock` = stock of this warehouse + sum of stock of all branches connected to this warehouse.
  2. Fetch the latest purchase lines for this product (or `productValueId`) targeting this warehouse or any of its connected branches, ordered from newest to oldest.
  3. Walk backwards through those purchases, taking units up to `totalStock` (`coveredQty = min(totalStock, totalPurchasedQty)`), and compute: `averageCost = sum(takenQty * unitCost) / coveredQty`.
     * **Example (Warehouse):** Suppose a warehouse and its connected branches have a combined `totalStock` of 15 units for a product, and the two most recent purchases across this warehouse and its connected branches are:
       * Latest purchase: 10 units for a total of 200 EGP (`unitCost` = 200 / 10 = 20 per unit)
       * Previous purchase: 20 units for a total of 200 EGP (`unitCost` = 200 / 20 = 10 per unit)
       * Covering the 15 units in stock from newest to oldest:
         * 10 units from the latest purchase at 20 EGP/unit = 10 * 20 = 200
         * Remaining 5 units (15 - 10) from the previous purchase at 10 EGP/unit = 5 * 10 = 50
         * Total cost of the 15 units = 200 + 50 = 250
         * `averageCost` = 250 / 15 = 16.67

* **For a Branch:**
  1. Compute `totalStock` = stock of this branch + sum of stock of its connected warehouse(s) (excluding other branches).
  2. Fetch the latest purchase lines for this product (or `productValueId`) targeting this branch or its connected warehouse(s), ordered from newest to oldest.
  3. Walk backwards through those purchases, taking units up to `totalStock` (`coveredQty = min(totalStock, totalPurchasedQty)`), and compute: `averageCost = sum(takenQty * unitCost) / coveredQty`.

`serials` is the serials currently at this location for that product or value. It is `[]` when `hasSerial` is `false`.

---

## 11. Product fields, stock keys, and branch price

The existing product API stays as it is, except for the keys in this section.

### Keys added on the product

| Key | Write | Meaning |
| :--- | :--- | :--- |
| `hasSerial` | yes | boolean. `true` means every unit needs a serial |
| `alertStock` | yes | number, `0` or more. The stock level that raises a low-stock alert |
| `alertExpiryDateByDays` | yes | whole number, `0` or more, or `null`. Days before expiry to raise an alert. `null` means no expiry alert |
| `visibility` | yes | `all`, `pos`, or `online` |
| `branchQuantity` | no | stock per branch |
| `warehouseStock` | no | stock per warehouse |

`visibility`: `all` means the product is sold on the POS and on the online store. `pos` means the POS only. `online` means the online store only. `hasSerial` cannot change from `true` to `false` while any serial of that product is in stock (`409`).

```json
{
  "hasSerial": true,
  "alertStock": 5,
  "alertExpiryDateByDays": 14,
  "visibility": "all",
  "branchQuantity": [
    {
      "branchId": "b1",
      "branchName": "Nasr City",
      "stock": 10,
      "showedStock": 6,
      "hideStock": 4,
      "averageCost": 80,
      "lastCost": 92,
      "productValues": [
        {
          "productValueId": "pv1",
          "sku": "SKU-1-M",
          "stock": 4,
          "showedStock": 2,
          "hideStock": 2,
          "attributes": [
            {
              "id": "attr1",
              "name": "Size",
              "nameAr": "المقاس",
              "value": {
                "id": "val1",
                "name": "M",
                "nameAr": "وسط"
              }
            }
          ]
        }
      ]
    }
  ],
  "warehouseStock": [
    {
      "warehouseId": "w1",
      "warehouseName": "Main",
      "stock": 40,
      "averageCost": 80,
      "lastCost": 92,
      "productValues": [
        {
          "productValueId": "pv1",
          "sku": "SKU-1-M",
          "stock": 16,
          "attributes": [
            {
              "id": "attr1",
              "name": "Size",
              "nameAr": "المقاس",
              "value": {
                "id": "val1",
                "name": "M",
                "nameAr": "وسط"
              }
            }
          ]
        }
      ]
    }
  ]
}
```

A warehouse entry does not include `showedStock` or `hideStock`. Both arrays include every location that has a stock row, including stock `0`. A location with no row is omitted. The product's existing price is the main price. A branch can override it.

### `GET /products/{id}/branch-prices`
One item per branch that has an override. A branch with no override uses the main price and is active.

```json
{
  "branchId": "b1",
  "branchName": "Nasr City",
  "mainPrice": 200,
  "price": 180,
  "active": true,
  "values": [
    {
      "productValueId": "pv1",
      "name": "M",
      "price": 180
    }
  ]
}
```

### `PUT /products/{id}/branch-prices`
```json
{
  "branchId": "b1",
  "price": 180,
  "active": true,
  "values": [
    {
      "productValueId": "pv1",
      "price": 190
    }
  ]
}
```

| Key | Rule |
| :--- | :--- |
| `branchId` | Required. The branch must exist |
| `price` | Required. `0` or more. This becomes the product price in that branch |
| `active` | Required boolean |
| `values` | Optional. Each item is a `productValues` row of this product |

`price` is applied to the product and to every variation in that branch. A variation listed in `values` uses that price instead. An unknown `productValueId` is `400`. `active: false` means the product cannot be sold at that branch. The quantity stays. The online store is unchanged. Stocking, transfer, and purchase can still move it. There is no delete. A later call with the same `branchId` replaces the override.

### `GET /bundles/{id}/branch-prices`
One item per branch that has an override for this bundle. A branch with no override uses the bundle's main price and is active.

```json
{
  "branchId": "b1",
  "branchName": "Nasr City",
  "mainPrice": 100,
  "price": 85,
  "active": true
}
```

### `PUT /bundles/{id}/branch-prices`
```json
{
  "branchId": "b1",
  "price": 85,
  "active": true
}
```

| Key | Rule |
| :--- | :--- |
| `branchId` | Required. The branch must exist |
| `price` | Required. `0` or more. Overrides the bundle price in that branch |
| `active` | Required boolean. `false` hides the bundle from `GET /api/pos/bundles` and blocks it (`400`) in POS `cart` and `checkout` |

Bundle availability and pricing on the POS (`GET /bundles`, `POST/PUT /cart`, `POST /checkout`) are controlled solely by `bundle_branch_price` (independent of `product_branch_price.active` on individual items inside the bundle). There is no delete. A later call with the same `branchId` replaces the override.

### POS Branch Discounts (`/pos-discounts`) & POS Branch Taxes (`/pos-taxes`)
Requires POS enabled.
* **POS Discounts (`/pos-discounts`):** CRUD + `GET /pos-discounts/lists` (`{ products, branches }`) + `GET /pos-discounts/select`. Fields: `name` (JSON), `type` (`percentage` | `value`), `amount`, `branch_ids` (`[]` = all branches), `product_ids` (min 1), `start_date` / `end_date` (nullable; both `null` = lifetime), `status`. Returns `409` if an active POS discount already covers any `(branch, product)` pair.
* **POS Taxes (`/pos-taxes`):** CRUD + `GET /pos-taxes/lists` (`{ products, bundles, branches }`) + `GET /pos-taxes/select`. Fields: `name` (JSON), `type` (`percentage` | `value`), `amount`, `branch_ids` (`[]` = all branches), `product_ids`, `bundle_ids` (at least 1 product or bundle required), `status`. Returns `409` if an active POS tax already covers any `(branch, product/bundle)` pair.
* **POS Pricing Priority:** On POS catalog & cart, active branch `pos_discount` / `pos_tax` overrides legacy `product.discount_id` / `product.tax_id` / `bundle.tax_id` (falling back to legacy rules when no POS rule matches). Bundles never take discounts.

---

## 12. Transfers

The admin picks a source and a destination, a reason, and the products. Saving the request moves the stock. There is no second approval. Status is `completed`.

### `POST /transfers`
```json
{
  "fromType": "warehouse",
  "fromId": "w1",
  "toType": "branch",
  "toId": "b1",
  "reason": "Restock the counter",
  "lines": [
    {
      "productId": "p1",
      "productValueId": "pv1",
      "quantity": 5,
      "attributes": [
        {
          "id": "attr1",
          "name": "Size",
          "nameAr": "المقاس",
          "value": {
            "id": "val1",
            "name": "M",
            "nameAr": "وسط"
          }
        }
      ],
      "serials": []
    }
  ]
}
```

| `fromType` → `toType` | Extra rule |
| :--- | :--- |
| `warehouse` → `warehouse` | Both active. They must be different ids |
| `warehouse` → `branch` | The branch is connected to that warehouse |
| `branch` → `warehouse` | The branch is connected to that warehouse |
| `branch` → `branch` | Both active. They must be different ids |

A branch is connected to a warehouse when the warehouse has `allBranches: true`, or the branch id is in that warehouse's `branchIds`. `400` when the pair is not allowed. `400` when the source and the destination are the same row. `400` when `lines` is empty. `400` when `reason` is empty. The source must have the quantity for that product and those values. `409` if it does not. The destination quantity increases by the same amount. The source decreases. `branchQuantity` and `warehouseStock` on the product follow. For a serial product, `serials` must be the serials currently at the source. They move to the destination with the quantity. `averageCost` and `lastCost` move with the stock only when the destination has no cost yet for that product or value. Otherwise the destination keeps its own costs. The source costs stay until that source stock reaches `0`. At `0`, both costs become `null`. No PUT and no DELETE. A wrong transfer is corrected by another transfer in the other direction.

`GET /transfers` query: `page`, `limit`, `fromType`, `fromId`, `toType`, `toId`, `productId`, `dateFrom`, `dateTo`.  
`GET /transfers/{id}` returns the request with `createdAt`, `status = completed`, and the lines, including product name, the attribute names, and the serials.

---

## 13. Wasted products

A waste decreases stock. It is created from this CRUD or from a stocking shortage.

### Writable

| Key | Type | Required on create |
| :--- | :--- | :--- |
| `productId` | id | yes |
| `productValueId` | id or null | required when the product has variations (`product_values`), `null` otherwise |
| `quantity` | number greater than `0` | yes |
| `serials` | array of strings | yes when the product has serials |
| `branchId` | id or null | exactly one of `branchId` and `warehouseId` |
| `warehouseId` | id or null | exactly one |
| `note` | string | no |

Exactly one location. `400` if both are set or both are `null`. The location must contain that quantity, and those serials when the product has serials. `409` if it does not. Create decreases the stock and removes the serials from that location. Update applies the difference. Delete puts the quantity and the serials back. A waste created by stocking has read-only `stockingId`. A manual waste has `stockingId: null`. PUT and DELETE are allowed on both. Changing the product or the location on a stocking waste returns `400`. The quantity, the serials, and the note can change. The stocking line's recorded difference does not change.

`GET /wasted-products` query adds `branchId`, `warehouseId`, `productId`, `dateFrom`, `dateTo`.

---

## 14. Stocking

Stocking is not a CRUD. The client asks for the current quantities, the user counts, and the client sends the count back with one adjustment per line.

### Preview
`POST /stocking/preview`
```json
{
  "type": "partial",
  "branchId": "b1",
  "warehouseId": null,
  "productIds": [
    "p1",
    "p2"
  ]
}
```

`type` is `full` or `partial`. Exactly one of `branchId` and `warehouseId`.

| `type` | `productIds` |
| :--- | :--- |
| `full` | Must be omitted or `[]`. The server lists every product that already has a stock row at that location, including quantity `0` |
| `partial` | Required, at least one id. `400` if a product does not exist. A product with no row at that location is returned with `systemQty: 0` |

**Response:**
```json
{
  "location": {
    "type": "branch",
    "id": "b1",
    "name": "Nasr City",
    "stock": 100,
    "showedStock": 60,
    "hideStock": 40
  },
  "lines": [
    {
      "productId": "p1",
      "productValueId": "pv1",
      "name": "Shirt",
      "hasSerial": false,
      "attributes": [
        {
          "id": "attr1",
          "name": "Size",
          "nameAr": "المقاس",
          "value": {
            "id": "val1",
            "name": "M",
            "nameAr": "وسط"
          }
        }
      ],
      "systemQty": 10,
      "serials": []
    }
  ]
}
```

For a warehouse, `location` has `stock` and does not have `showedStock` or `hideStock`. A line for a product with attributes is one line per value combination, and `attributes` is that combination. `systemQty` is that combination's quantity. `serials` is the serials the system currently has at that location for that line.

### Confirm
`POST /stocking`  
The client sends every preview line back. Omitting a preview line returns `400`. Adding a line that was not in the preview returns `400`.

```json
{
  "type": "full",
  "branchId": "b1",
  "warehouseId": null,
  "showedStock": 70,
  "hideStock": 36,
  "supplierId": "sup1",
  "lines": [
    {
      "productId": "p1",
      "attributes": [],
      "systemQty": 10,
      "countedQty": 12,
      "serials": [],
      "adjustment": "purchase",
      "note": "Two pieces found unrecorded",
      "cost": 80
    }
  ]
}
```

`countedQty` is `0` or more. `systemQty` must still equal the quantity stored at confirm time. If the stock changed after the preview, `409` with message `Stock changed, preview again`. Nothing is saved. For a serial product, `serials` is the serials counted. `countedQty` must equal the length of that list. The difference is taken from the serials, and `countedQty` must match that difference. `difference` is `countedQty - systemQty`. The server computes it.

| Difference | `adjustment` |
| :--- | :--- |
| `0` | `none`. `note` and `cost` are `null` |
| Greater than `0` (excess) | `purchase` or `edit` |
| Less than `0` (shortage) | `waste` or `edit` |

Any other pairing is `400`.

| `adjustment` | What is saved |
| :--- | :--- |
| `none` | No stock change |
| `edit` | Allowed only when store setting `stockPurchase` is `true` (otherwise `400`). The location quantity becomes `countedQty`. For a serial product, the location serials become the counted serials. `note` is required. The movement stores that note |
| `waste` | A wasted-product row is created for the missing quantity (`systemQty - countedQty`) at this location, with this note. `note` is required. A serial product also sends the serials that are missing |
| `purchase` | A purchase is created for the excess quantity. `note` and `cost` are required. `cost` is the unit cost, `0` or more. A serial product also sends the new serials |

All lines marked `purchase` use the one `supplierId` on the body. If no line is `purchase`, `supplierId` must be `null`. If any line is `purchase`, `supplierId` is required and must be an active supplier. That purchase uses the rules in section 16 with these fixed values: `paymentType: later`, no general discount, no general tax, shipping `0`, no expiry date, no payment lines, and no receipt image. `source` is `stocking`. The location of the count is the location that receives the quantity. A branch count writes branch stock. A warehouse count writes warehouse stock. Both update `averageCost` and `lastCost` at that location. `showedStock` and `hideStock` are sent only when `type` is `full` and the location is a branch. They are required then. Each is `0` or more, and their sum must equal the sum of `countedQty` on the lines. `400` otherwise. The branch stores those two numbers, and `stock` becomes that sum. On a partial count, or on a warehouse, `showedStock` and `hideStock` must be omitted. The branch display numbers stay as they were. The response is the stocking record: `id`, `type`, `branchId`, `warehouseId`, `createdAt`, and the lines with `difference`, `adjustment`, `note`, `purchaseId`, and `wastedProductId`. The unused id is `null`.

`GET /stocking` is paginated. Query: `branchId`, `warehouseId`, `type`, `dateFrom`, `dateTo`.  
`GET /stocking/{id}` returns one record. No PUT and no DELETE.

---

## 15. Expenses

### Categories (`/expense-categories`)

| Key | Type | Required on create |
| :--- | :--- | :--- |
| `name` | string | yes |
| `nameAr` | string | yes |
| `status` | `active` or `inactive` | yes |

Delete returns `409` if an expense still uses the category.

### Expenses

An expense is usually entered on the POS. The admin can enter the same expense from the dashboard. Both use this resource.

| Key | Type | Required on create |
| :--- | :--- | :--- |
| `name` | string | yes |
| `nameAr` | string | yes |
| `expenseCategoryId` | id | yes. The category must be active |
| `amount` | number greater than `0` | yes |
| `pointOfSaleId` | id | yes |
| `cashierShiftId` | id | yes |
| `cashierId` | id | yes |
| `financialAccountId` | id | yes |
| `note` | string | no |

`cashierShiftId` is the worked shift. That cashier must be one of the cashiers on that worked shift, and the worked shift must belong to `pointOfSaleId`. `400` otherwise. The worked shift may be open or already closed. The financial account must be one of that point of sale's accounts, and it must be active. `400` otherwise. Create decreases that account's balance by `amount`. `409` if the balance would become negative. The same save increases `expensesBalance` on that cashier and on the worked shift. The POS creates the same expense and fills the point of sale, the shift, and the cashier from the open session. PUT may change any writable key. The balance follows section 2. DELETE puts the amount back.

`GET /expenses` query adds `pointOfSaleId`, `cashierId`, `cashierShiftId`, `expenseCategoryId`, `financialAccountId`, `dateFrom`, `dateTo`. The expense response includes `nameAr` and the category `nameAr`.

---

## 16. Purchases

This is the purchase screen: a warehouse or a branch, a supplier, the product lines, a general tax, a shipping cost, a general discount, split payment, and the receipt image. Each line has its own discount and tax. Each payment has its own date. `POST /purchases` is Confirm & Save. The request is multipart when `receiptImage` is sent.

### Header

| Key | Type | Required |
| :--- | :--- | :--- |
| `warehouseId` | id or null | exactly one of `warehouseId` and `branchId` |
| `branchId` | id or null | exactly one of `warehouseId` and `branchId` |
| `supplierId` | id | yes |
| `paymentType` | `full`, `partial`, or `later` | yes |
| `generalTaxRate` | number from `0` to `100`, or `null` | no. `null` is "No General Tax" |
| `generalDiscount` | number, `0` or more | no. Default `0` |
| `shippingCost` | number, `0` or more | no. Default `0` |
| `payments` | array | required as below |
| `lines` | array | yes. At least one |
| `receiptImage` | file | no |
| `note` | string | no |

The purchase is for a warehouse or for a branch. `400` if both ids are set or both are `null`. The chosen location must be active. A payment line is `{ "financialAccountId", "amount", "date" }`. `amount` is greater than `0`. `date` is required, `YYYY-MM-DD`. The same account twice in one purchase is `400`. The account must be active.

| `paymentType` | Payments |
| :--- | :--- |
| `full` | The sum equals `grandTotal`. At least one line |
| `partial` | The sum is greater than `0` and less than `grandTotal` |
| `later` | `payments` is `[]` |

### Line

| Key | Write | Meaning |
| :--- | :--- | :--- |
| `productId` | yes | The product |
| `productValueId` | yes, or null | The variation from `product_values`, or `null` when the product has none |
| `attributes` | no (read-only) | Resolved attribute-value pairs from `productValues`, or `[]` |
| `expiryDate` | yes, or null | `YYYY-MM-DD` |
| `quantity` | yes | Greater than `0`. A whole number when the product has serials |
| `serials` | yes when the product has serials | One serial per unit |
| `cost` | yes | Unit cost, `0` or more |
| `discount` | yes | Discount per unit, `0` or more. `400` if it is greater than `cost` |
| `tax` | yes | Tax per unit, `0` or more |
| `netCost` | no | `cost - discount + tax` |
| `subtotal` | no | `netCost * quantity` |

### Totals

| Key | Formula |
| :--- | :--- |
| `itemsTotal` | Sum of line `subtotal` |
| `generalTaxAmount` | `0` when `generalTaxRate` is `null`. Otherwise `(itemsTotal - generalDiscount) * generalTaxRate / 100` |
| `grandTotal` | `itemsTotal - generalDiscount + generalTaxAmount + shippingCost` |

`generalDiscount` cannot be greater than `itemsTotal`. `400` if it is. `grandTotal` is the payable amount on the screen. Both labels show this number. Shipping is not taxed. The general tax is applied after the general discount and before shipping. The response rounds every money field to 2 decimal places. The payment check uses the rounded `grandTotal`.

### What save does

In one transaction:
1. The stock of the chosen warehouse or branch increases by each line's quantity. Serials are added to that location.
2. At that location, `lastCost` for that product (or value combination) becomes this line's `netCost`. `averageCost` on stock is updated/recalculated according to Section 10 using the latest purchases covering the stock of the warehouse and its branches (or the branch and its warehouse).
3. The supplier `credit` increases by `grandTotal`. The supplier `debit` increases by the amount paid.
4. Each payment decreases that financial account. `409` if any balance would go negative, and nothing is saved.
5. One ledger row is written per line. Section 17.
6. One stock movement is written per line. Section 18.

The purchase response adds `id`, `reference`, `source`, `stockingId`, `receiptImage`, `createdAt`, and `updatedAt`. Each payment is returned with its `date`. `reference` is a numeric string generated by the server. It is the ledger reference. `source` is `dashboard` or `stocking`. `stockingId` is set only when `source` is `stocking`. A stocking purchase is still returned by `GET /purchases`. PUT and DELETE on a stocking purchase return `400`. The stocking record is the owner.

### Update and delete

PUT and DELETE exist for `source: dashboard`. The server reverses stock, serials, supplier debit and credit, account balances, ledger rows, and movements, then applies the new body. If reversing a line would make that location's stock negative, or a serial from that purchase is no longer at that location, `409`. Nothing changes. After the reverse, `lastCost` at that location is the `netCost` of the latest remaining purchase line for that product or value (or `null` if none remains), and `averageCost` on stock reflects the remaining purchases per Section 10.

`GET /purchases` query: `page`, `limit`, `search` (supplier name, product name, reference), `warehouseId`, `branchId`, `supplierId`, `paymentType`, `dateFrom`, `dateTo`.

### Product search on the screen
`GET /purchases/products?search=`  
Not paginated, at most 20 rows. `search` matches name, code, and scan code.

```json
{
  "productId": "p1",
  "name": "Shirt",
  "code": "SKU-1",
  "hasSerial": false,
  "productValues": [
    {
      "productValueId": "pv1",
      "sku": "SKU-1-M",
      "price": 200,
      "attributes": [
        {
          "id": "attr1",
          "name": "Size",
          "nameAr": "المقاس",
          "value": {
            "id": "val1",
            "name": "M",
            "nameAr": "وسط"
          }
        }
      ]
    }
  ]
}
```
Returns `productValues: []` when the product has no variations.

---

## 17. Ledger

The ledger screen. Read only. `GET /ledger`

**Query:**

| Query | Meaning |
| :--- | :--- |
| `search` | Product name, product code, or scan code |
| `dateFrom`, `dateTo` | Inclusive dates `YYYY-MM-DD`. Omit both for all dates |
| `transactionType` | `purchase`, `sale`, `expense`, `waste`, `adjustment`, or `return`. Omit for all |
| `actionType` | `debit` or `credit`. Omit for all |
| `reference` | Exact document reference |
| `page`, `limit` | Default `10` |

```json
{
  "id": "lg1",
  "date": "2026-11-25",
  "transactionType": "purchase",
  "actionType": "debit",
  "amount": 3200,
  "reference": "11258205",
  "productId": "p1",
  "name": "Shirt",
  "code": "SKU-1",
  "scanCode": "6220001"
}
```

`date` is the calendar date of the document `createdAt`, UTC. `amount` is `0` or more. Rows are written by the documents in this contract and by the existing orders. The dashboard does not post a ledger row by itself.

| Document | `transactionType` | `actionType` | One row per | `amount` |
| :--- | :--- | :--- | :--- | :--- |
| Purchase line | `purchase` | `debit` | line | line `subtotal` |
| Existing order line | `sale` | `credit` | product line | that line's `final_price` |
| Expense | `expense` | `credit` | expense | `amount` |
| Waste | `waste` | `credit` | waste | `quantity * averageCost` at that location, or `0` when that average is `null` |
| Stocking edit that increases quantity | `adjustment` | `debit` | line | `0` |
| Stocking edit that decreases quantity | `adjustment` | `credit` | line | `0` |
| Return | `return` | `debit` | return | refund amount |

A sale row uses the order `order_number` as `reference`. An expense row uses the expense `id` as `reference`. An adjustment from stocking stores the product name on `name`. The note is on the stocking line, not on the ledger. Updating or deleting a purchase, an expense, or a waste removes or replaces its ledger rows in the same transaction. A transfer does not write a ledger row. It is a stock movement only.

---

## 18. Product movement

The product movement report represents the full lifecycle of a product: sales, purchases, waste, stocking adjustments, and transfers (branch ↔ warehouse, branch ↔ branch, and warehouse ↔ warehouse).

`GET /products/{id}/movements`  
Query: `dateFrom`, `dateTo`, `branchId`, `warehouseId`, `type`, `page`, `limit`. `type` is `sale`, `purchase`, `transfer`, `waste`, `adjustment`, or `return`. Omit it for all. The summary is computed over the whole filter, not just the current page.

```json
{
  "product": {
    "id": "p1",
    "name": "A2 model"
  },
  "sales": {
    "quantity": 54,
    "amount": 327352000
  },
  "purchases": {
    "quantity": 76,
    "amount": 152950000
  },
  "movements": {
    "items": [],
    "page": 1,
    "limit": 10,
    "total": 0
  }
}
```

`sales.quantity` is the sum of sale quantities. `sales.amount` is the sum of sale totals. Purchases use the same two keys for received quantity and purchase totals. Both stay in the response when a `type` filter hides one of them from the table.

### Movement item (sale, purchase, waste, or adjustment)
```json
{
  "id": "mv1",
  "date": "2026-09-25",
  "createdAt": "2026-09-25T14:22:10.000Z",
  "type": "sale",
  "direction": "out",
  "quantity": 7,
  "unitPrice": 2000,
  "total": 14000,
  "reference": "594652275818",
  "branchId": "b1",
  "branchName": "Nasr City",
  "warehouseId": null,
  "warehouseName": null,
  "note": null,
  "party": {
    "type": "customer",
    "id": "cust1",
    "name": "Ahmed Ali"
  },
  "productValueId": "pv1",
  "attributes": [
    {
      "id": "attr1",
      "name": "Size",
      "nameAr": "المقاس",
      "value": {
        "id": "val1",
        "name": "M",
        "nameAr": "وسط"
      }
    }
  ],
  "serials": [],
  "transfer": null
}
```

`quantity * unitPrice` equals `total` after rounding to 2 decimal places. Items are ordered newest first (`createdAt` descending).

| `type` | `direction` | `unitPrice` | `party` | Stock change |
| :--- | :--- | :--- | :--- | :--- |
| `sale` | `out` | Line `final_price` / line `quantity` | `{ "type": "customer", "id", "name" }` or `null` | Leaves the branch or warehouse that sold it |
| `purchase` | `in` | Line `netCost` | `{ "type": "supplier", "id", "name" }` | Enters the warehouse or branch of that purchase |
| `waste` | `out` | Average cost at that location at that moment, or `0` | `null` | Leaves that location (`note` holds the waste reason) |
| `adjustment` | `in` or `out` | `0` (`total` is `0`) | `null` | `quantity` is the absolute change; `note` holds the stocking edit note |
| `return` | `in` | Returned line amount divided by returned quantity | `{ "type": "customer", "id", "name" }` or `null` | Comes back to the branch |
| `transfer` | `null` | Average cost of the source at that moment, or `0` | `null` | One row showing `from` and `to`. Moves stock between locations without changing total store stock |

### Movement item (transfer)
A transfer item fills `transfer` (supporting all four directions: warehouse -> branch, branch -> warehouse, branch -> branch, and warehouse -> warehouse) and leaves `branchId`, `branchName`, `warehouseId`, `warehouseName`, `direction`, and `party` as `null`:

```json
{
  "id": "mv2",
  "date": "2026-09-26",
  "createdAt": "2026-09-26T10:15:00.000Z",
  "type": "transfer",
  "direction": null,
  "quantity": 5,
  "unitPrice": 1500,
  "total": 7500,
  "reference": "tr1",
  "branchId": null,
  "branchName": null,
  "warehouseId": null,
  "warehouseName": null,
  "note": "Restock the counter",
  "party": null,
  "productValueId": "pv1",
  "attributes": [
    {
      "id": "attr1",
      "name": "Size",
      "nameAr": "المقاس",
      "value": {
        "id": "val1",
        "name": "M",
        "nameAr": "وسط"
      }
    }
  ],
  "serials": [],
  "transfer": {
    "id": "tr1",
    "reason": "Restock the counter",
    "from": {
      "type": "warehouse",
      "id": "w1",
      "name": "Main"
    },
    "to": {
      "type": "branch",
      "id": "b1",
      "name": "Nasr City"
    }
  }
}
```

A `branchId` or `warehouseId` filter includes a transfer whenever that location is either `transfer.from` or `transfer.to`. `GET /transfers` is the full transfer list. This report shows the same transfers alongside sales, purchases, waste, and stocking adjustments for one product.

---

## 19. Orders

Orders already exist. This version does not change how an order is created. It adds the list filters and the POS keys.

### `GET /orders/{id}`
```json
{
  "success": true,
  "data": {
    "order": {
      "id": "a38872a3-13f0-4137-88cb-12e8cc539434",
      "order_number": "594652275818",
      "price": 222,
      "discount": 61.75,
      "tax": 25,
      "final_price": 185.25,
      "payment_method": "الدفع نقدياً عند الاستلام (كاش)",
      "payment_method_details": {
        "id": "341df91c-cb97-11f1-87dc-c3c8a2d02c6c",
        "name": "الدفع نقدياً عند الاستلام (كاش)"
      },
      "products": [
        {
          "id": "1377675a-0824-448e-9f4c-69d7fc363118",
          "name": "sad",
          "price": 222,
          "discount": 61.75,
          "tax": 25,
          "final_price": 185.25,
          "quantity": 1,
          "productValueId": "pv1",
          "attributes": [
            {
              "id": "attr1",
              "name": "Size",
              "nameAr": "المقاس",
              "value": {
                "id": "val1",
                "name": "M",
                "nameAr": "وسط"
              }
            }
          ]
        }
      ],
      "reject_reason": null,
      "shiping": null,
      "shiping_price": 0,
      "shiping_status": null,
      "shipping_tracking_number": null,
      "status": "pending",
      "createdAt": "2026-12-14T15:06:48.000Z",
      "updatedAt": "2026-12-14T15:06:48.000Z",
      "branchId": null,
      "type": "online",
      "branchName": null,
      "pointOfSaleId": null,
      "pointOfSaleName": null,
      "cashierId": null,
      "cashierName": null,
      "cashierShiftId": null,
      "shiftId": null,
      "shiftName": null
    }
  }
}
```

The keys from `id` through `updatedAt` stay as they are, including the `shiping` spelling. `status` stays the existing order status. This contract does not add a new status enum. `type` is a new enum column (`online` or `pos`, default `online`). Existing/old order APIs filter `WHERE type = 'online'`, while POS order views filter `WHERE type = 'pos'`. Existing/old storefront product APIs filter `WHERE visibility IN ('online', 'all')`. The last eight POS keys are new. They are `null` on an online order. The POS sale fills them. `shiftId` is the shift window. `cashierShiftId` is the worked shift. `cashierId` is the cashier who made that sale. Several cashiers can share one worked shift, and each sale still names the cashier who made it.

`GET /orders` data is `{ "orders", "page", "limit", "total" }`. Each element of `orders` is the object above, not wrapped in another `order` key.

| Query | History |
| :--- | :--- |
| `dateFrom`, `dateTo` | By date, compared to `createdAt` |
| `cashierShiftId` | By worked shift |
| `shiftId` | By shift window |
| `cashierId` | By cashier |
| `pointOfSaleId` | By point of sale |
| `branchId` | By branch |
| `status` | The existing status string |
| `search` | `order_number` |

These filters combine. A missing filter does not limit that field.

The order response also returns these keys:

| Key | Meaning |
| :--- | :--- |
| `customerId` | The selected customer, or `null` |
| `paymentStatus` | `paid`, `partial`, or `due` |
| `paidAmount` | Amount collected so far |
| `dueAmount` | Amount still unpaid |
| `installment` | The installment plan, or `null` |

### 19.1 POS orders, filters, and stats

#### POS orders
`GET /orders/pos`  
Returns POS orders only. The row is a summary. Products, `cashierId`, `cashierShiftId`, and `shiftId` are not in this list. The screen opens `GET /orders/{id}` for those details.

```json
{
  "orders": [
    {
      "id": "a38872a3-13f0-4137-88cb-12e8cc539434",
      "order_number": "594652275818",
      "price": 222,
      "discount": 61.75,
      "tax": 25,
      "final_price": 185.25,
      "paidAmount": 185.25,
      "dueAmount": 0,
      "paymentStatus": "paid",
      "payment_method": "Cash",
      "payment_method_details": { "id": "pm1", "name": "Cash" },
      "status": "pending",
      "branchId": "b1",
      "branchName": "Nasr City",
      "pointOfSaleId": "pos1",
      "pointOfSaleName": "Counter 1",
      "cashierName": "Omar",
      "createdAt": "2026-12-14T15:06:48.000Z"
    }
  ],
  "page": 1,
  "limit": 10,
  "total": 1
}
```

| Query | Meaning |
| :--- | :--- |
| `pointOfSaleId` | POS id |
| `cashierId` | Cashier id |
| `shiftId` | Worked-shift id |
| `startTime` | Orders created at or after this time |
| `endTime` | Orders created at or before this time |
| `branchId` | Branch id |
| `paymentMethodId` | Payment method id |
| `search` | `order_number` |
| `page`, `limit` | Pagination |

The filters combine. A missing filter does not limit that field.

#### Select lists for those filters
Each list is not paginated. The screen sends the chosen id in the query above.

| Filter | Select |
| :--- | :--- |
| POS | `GET /points-of-sale/select` returns `id`, `name`, `nameAr` |
| Cashier | `GET /cashiers/select` returns `id`, `name` |
| Shift | `GET /cashier-shifts/select` returns `id`, `name`, `startTime`, `pointOfSaleName`. `name` is the shift name plus the start time |
| Branch | `GET /branches/select` returns `id`, `name`, `nameAr` |
| Payment method | `GET /payment-methods/select` returns `id`, `name` |

#### Order stats
`GET /orders/stats`  
Same filters as `GET /orders/pos`. The totals cover every matching POS order, not one page.

```json
{
  "totalSales": 1200,
  "totalPaid": 900,
  "totalOrders": 14,
  "totalDiscount": 80,
  "totalTax": 150
}
```

| Key | Meaning |
| :--- | :--- |
| `totalSales` | Sum of order totals including unpaid `due` amounts and installment interest (`final_price + interestAmount`) |
| `totalPaid` | Sum of money actually collected from customers (including cash/card sales, installment down payments, and later due/installment payments) |
| `totalOrders` | Count of orders |
| `totalDiscount` | Sum of `discount` |
| `totalTax` | Sum of `tax` |

---

## 20. Product report

`GET /reports/products`

| Query | Meaning |
| :--- | :--- |
| `from` | Start date, `YYYY-MM-DD` |
| `to` | End date, `YYYY-MM-DD` |
| `categoryId` | Category id |
| `search` | Product name or category name |
| `page`, `limit` | Pagination |

```json
{
  "items": [
    {
      "productId": "p1",
      "name": "Shirt",
      "category": { "id": "cat1", "name": "Clothes" },
      "soldCount": 12,
      "totalPrice": 2400,
      "averagePrice": 200
    }
  ],
  "page": 1,
  "limit": 10,
  "total": 1
}
```

`soldCount` is the quantity sold on POS orders in the date range, minus quantities returned in that range. `totalPrice` is the sold line totals after discount, minus returned amounts. `averagePrice` is `totalPrice / soldCount`. A product with no sale in the range is omitted.

`GET /categories/select` returns the category ids for the filter.

---

## 21. Financial report

`GET /reports/financial`  
Query: `startDate`, `endDate`. Both `YYYY-MM-DD`. Omit both for all dates.

```json
{
  "transactionCount": 40,
  "totalBalance": 15000,
  "accounts": [
    {
      "id": "fa1",
      "name": "Cash",
      "nameAr": "نقدي",
      "balance": 5000,
      "revenue": 3200,
      "expenses": 200,
      "returns": 150
    }
  ]
}
```

`balance` is the current account balance. `totalBalance` is the sum of those balances.  
`revenue`, `expenses`, and `returns` are the amounts in the date range. Revenue is money received on that account from POS payments and due payments. Expenses are expenses paid from that account. Returns are refunds paid from that account.  
`transactionCount` is the count of those revenue payments, expenses, and returns in the date range.

---

## 22. Returns report

`GET /reports/returns`  
Query: `startDate`, `endDate`, `branchId`, `page`, `limit`.

```json
{
  "items": [
    {
      "id": "ret1",
      "branch": { "id": "b1", "name": "Nasr City" },
      "amount": 185.25,
      "financialAccount": { "id": "fa1", "name": "Cash", "nameAr": "نقدي" },
      "date": "2026-12-20",
      "orderReference": "594652275818",
      "products": [
        {
          "productId": "p1",
          "name": "sad",
          "quantity": 1,
          "amount": 185.25,
          "productValueId": "pv1",
          "attributes": []
        }
      ]
    }
  ],
  "page": 1,
  "limit": 10,
  "total": 1
}
```

`orderReference` is the order number. `amount` is the refund. `products` are the returned lines, with their attributes.

---

## 23. POS login and shift

Base path: `/api/pos`. The cashier token is required on every path except login.

### `POST /login`
```json
{ "phone": "01000000000", "password": "123456" }
```
`401` if the phone or the password is wrong. `403` if the cashier is inactive.

```json
{
  "token": "jwt",
  "cashier": {
    "id": "c1",
    "name": "Omar",
    "isManager": false,
    "reportAccess": "partial"
  },
  "continueShift": true,
  "shift": {
    "cashierShiftId": "cs1",
    "pointOfSaleId": "pos1",
    "pointOfSaleName": "Counter 1",
    "branchId": "b1",
    "startingBalance": 200,
    "startedAt": "2026-12-16T09:05:00.000Z"
  }
}
```

If this cashier logged out, or the admin logged the cashier out, without ending the shift, `continueShift` is `true` and `shift` is the open shift. The cashier enters that shift again. `pointOfSaleId` is set again. The cashier does not send a new starting balance.  
If the cashier has no open shift, `continueShift` is `false` and `shift` is `null`. The cashier must start a shift before selling.

### `GET /points-of-sale/select`
Active points of sale the cashier may open. Returns `id`, `name`, `nameAr`, `branchId`.

### `GET /financial-accounts/select`
Active financial accounts linked to the cashier's current point of sale. Returns `{ "id", "name", "nameAr", "isDefault" }` only — account balances (`balance`, `startCash`) are never exposed to the POS.

### `POST /shifts/start`
```json
{
  "pointOfSaleId": "pos1",
  "startingBalance": 200
}
```
`startingBalance` is `0` or more. The point of sale must be active. `409` if this cashier already has an open sub-shift.
If that point of sale has no open main shift — or if the next shift window's `maxStartTime` has already passed — this call automatically opens a new main shift. Otherwise this cashier joins the existing open main shift. Each cashier has a separate `startingBalance`.
The response is the `shift` object from login. `continueShift` is not used here.

### `POST /shifts/end`
```json
{ "password": "123456", "cashCollected": 540 }
```
`password` is required and must match the logged-in cashier's password (`401` otherwise). `cashCollected` is `0` or more. This ends the current cashier's **sub-shift** and writes `endedAt`, `balance`, `cashCollected`, and `cashGap` for that cashier.
The main shift stays open until explicitly closed via `POST /shifts/main/close` (or until a new main shift opens after the next shift's `maxStartTime`).
After this call, `pointOfSaleId` and `cashierShiftId` on the cashier are `null`.

The response returns the closing report strictly filtered by the cashier's `reportAccess`:
* `none`: `{ "cashGap": -10 }`
* `partial`: `{ "cashGap": -10, "totalAmount": 1200, "financialAccounts": [{ "financialName": "Cash", "amount": 550 }, { "financialName": "Visa", "amount": 650 }] }`
* `full`: `{ "cashGap": -10, "totalAmount": 1200, "totalInstallments": 300, "totalDue": 150, "financialAccounts": [{ "financialName": "Cash", "amount": 550 }, { "financialName": "Visa", "amount": 650 }] }`

### `POST /shifts/main/close`
```json
{ "pointOfSaleId": "pos1" }
```
Closes the open main shift on the specified point of sale (defaults to the cashier's current POS if omitted). Any cashier may call this; it does not require `isManager`.
Returns `409` if any cashier still has an open sub-shift inside that main shift. When all sub-shifts are closed, sets `endTime`, writes the summed main-shift totals (`balance`, `cashCollected`, `cashGap`), and sets `closedBy: "cashier"`.

### `POST /logout`
No body. The token stops working. The sub-shift stays open. The next login continues it (`continueShift: true`).

---

## 24. POS home

The home page loads these lists. Every product list is limited to the branch of the open shift, uses that branch's price, and returns only products with visibility `pos` or `all` that are active in that branch.

Query `lang` is accepted. `search` is accepted on each list.

| Method | Path | Search matches |
| :--- | :--- | :--- |
| `GET` | `/categories` | Category name |
| `GET` | `/brands` | Brand name |
| `GET` | `/bundles` | Bundle name and description |
| `GET` | `/products/featured` | Product name |
| `GET` | `/products` | Product name, description, code, and scan code |

`GET /products` is paginated. Query also accepts `category_id` and `brand_id`.

### Category
```json
{
  "id": "49572fae-f472-11f1-87dc-c3c8a2d02c6c",
  "name": "ahmed",
  "category_id": null,
  "order_number": 1,
  "banner": "https://api-ahmed.wegostores.com/uploads/ahmed/ff91c605-94c6-4384-b943-168964d66c62.jpeg",
  "cover_image": "https://api-ahmed.wegostores.com/uploads/ahmed/229a2461-5ddb-4a57-be57-6e479e70f053.jpeg"
}
```

### Brand
```json
{ "id": "br1", "name": "Nike", "logo": "https://wegostores.com/uploads/nike.png" }
```

### Bundle
```json
{
  "id": "1a6c03cf-ac49-4513-953e-58d23d4b61f4",
  "name": "dffd",
  "description": "fewf",
  "image": "https://api-ahmed.wegostores.com/uploads/ahmed/c342f08a-a723-4a5f-a016-e71973619c83.jpg",
  "price": 3,
  "tax_val": 25,
  "final_price": 28,
  "bundle_items": [
    {
      "product": { "id": "1377675a-0824-448e-9f4c-69d7fc363118", "name": "sad" },
      "attributes": []
    }
  ]
}
```
A bundle is returned only when every item has enough stock in the POS branch.

### Product
`GET /products/{id}` returns the same product object as the list. The single page uses the same `price`, `tax`, `discount`, and `final_price`.

```json
{
  "id": "1377675a-0824-448e-9f4c-69d7fc363118",
  "name": "sad",
  "hasSerial": false,
  "image": "https://api-ahmed.wegostores.com/uploads/ahmed/fb067024-304d-48fa-94e7-02b0fe6559a3.jpeg",
  "has_size_chart": false,
  "size_chart_id": null,
  "custom_label": null,
  "gallery": [],
  "rate": 0,
  "can_review": false,
  "warrantly_note": "sdfda",
  "warranty": {
    "id": "84000000-0000-0000-0000-000000000001",
    "text": "ضمان محلي معتمد لمدة عام ضد عيوب الصناعة",
    "period": "سنة واحدة (1 Year)",
    "logo": "https://wegostores.com/uploads/warranty_1yr.png"
  },
  "price": 22,
  "tax": 25,
  "discount": 11.75,
  "final_price": 35.25,
  "price_tiers": [
    {
      "id": "72094d2f-f7f3-11f1-87dc-c3c8a2d02c6c",
      "quantity": 3,
      "price": 3,
      "tax": 25,
      "discount": 7,
      "final_price": 21
    }
  ],
  "variants": [
    {
      "id": "128f2a44-931e-43f8-8edc-5cb577038851",
      "value_ids": [
        { "id": "827ac15c-f240-11f1-87dc-c3c8a2d02c6c", "name": "fdgfd" }
      ],
      "quantity": 222,
      "image": "https://api-ahmed.wegostores.com/uploads/ahmed/aa2592e1-8dcb-444c-981c-03ac2abfe037.png",
      "price": 222,
      "tax": 25,
      "discount": 61.75,
      "final_price": 185.25,
      "price_tiers": []
    }
  ],
  "attributes": [
    {
      "id": "8278d6eb-f240-11f1-87dc-c3c8a2d02c6c",
      "name": "dfgdf",
      "values": [
        { "id": "827ac15c-f240-11f1-87dc-c3c8a2d02c6c", "name": "fdgfd", "value": null }
      ]
    }
  ]
}
```
The keys stay as in the storefront product, including `warrantly_note`. `variants[].quantity` is the stock of that variation in the POS branch. `variants[].id` is the `productValueId`.  
When a branch price override exists, `price`, `discount`, `tax`, and `final_price` are the branch prices.

---

## 25. POS cart

The cart belongs to the open shift. `unique_key` identifies the cart of this POS session.

### `POST /cart`
```json
{
  "product_id": "1377675a-0824-448e-9f4c-69d7fc363118",
  "value_ids": [
    "827ac15c-f240-11f1-87dc-c3c8a2d02c6c",
    "87000000-0000-0000-0000-000000000010"
  ],
  "quantity": 1,
  "unique_key": "guest-13e4a67f-01e4-4f1f-8e43-a83bb8abde70"
}
```

| Key | Rule |
| :--- | :--- |
| `product_id` | Required for a product. `null` when adding a bundle |
| `bundle_id` | Required when `product_id` is `null` |
| `value_ids` | One value id for each attribute of the product. `[]` when the product has no attributes |
| `quantity` | Greater than `0` |
| `unique_key` | Required |

`_productMeta` and `_valuesMeta` may be sent by the screen. The server ignores their prices and reads the price, tax, discount, and stock from the catalog and the POS branch.  
`400` if `value_ids` does not match one variation. `409` if the branch stock is less than the quantity.  
Adding the same product and the same values again increases the quantity.

### `GET /cart`
Query: `unique_key`.
```json
{
  "success": true,
  "data": {
    "order_cart": {
      "id": "ca006daa-9c31-497b-b58e-3bf84ba9f464",
      "price": 25,
      "discount": 11.75,
      "tax": 50,
      "final_price": 63.25,
      "customer_id": null,
      "unique_key": "guest-13e4a67f-01e4-4f1f-8e43-a83bb8abde70",
      "order_products": [
        {
          "id": "6ed9a467-f92e-11f1-87dc-c3c8a2d02c6c",
          "product_id": "1377675a-0824-448e-9f4c-69d7fc363118",
          "bundle_id": null,
          "name": "sad",
          "image": "https://api-ahmed.wegostores.com/uploads/ahmed/fb067024-304d-48fa-94e7-02b0fe6559a3.jpeg",
          "quantity": 1,
          "price": 22,
          "discount": 11.75,
          "tax": 25,
          "final_price": 35.25,
          "value_ids": [],
          "values": [],
          "bundle": null
        }
      ]
    }
  }
}
```

### `PUT /cart/{orderProductId}`
```json
{ "unique_key": "guest-13e4a67f-01e4-4f1f-8e43-a83bb8abde70", "quantity": 2 }
```

### `DELETE /cart/{orderProductId}`
Query: `unique_key`. Removes the line.

### `PUT /cart/customer`
```json
{
  "unique_key": "guest-13e4a67f-01e4-4f1f-8e43-a83bb8abde70",
  "customer_id": "cust1"
}
```
`customer_id` may be `null` on a normal sale. It is required before an installment checkout or a due checkout.

---

## 26. POS checkout

The cashier must be in an open shift. Checkout uses the cart of `unique_key`. An empty cart returns `400`.

### Split payment
A payment line is:
```json
{ "method": "cash", "financialAccountId": "fa1", "amount": 40 }
```
`method` is `cash` or `visa`. `amount` is greater than `0`. The account must be linked to this point of sale and active. The cashier may send one line or several, including cash and visa on the same order.  
The sum of the lines is the amount paid now.

### Normal checkout
`POST /checkout`
```json
{
  "unique_key": "guest-13e4a67f-01e4-4f1f-8e43-a83bb8abde70",
  "paymentType": "full",
  "payments": [
    { "method": "cash", "financialAccountId": "fa1", "amount": 40 },
    { "method": "visa", "financialAccountId": "fa2", "amount": 23.25 }
  ],
  "serials": [
    { "orderProductId": "line1", "serials": ["SN-001"] }
  ]
}
```
`paymentType: full` requires the payment sum to equal the cart `final_price`. A customer is optional.  
For serial products, `serials` maps each cart line (`orderProductId`) to its sold serial numbers (one per unit). `409` if a serial is not in this branch.  
Save creates a POS order, decreases branch stock, increases each paid account, and clears the cart. Cash lines (accounts with `isDefault: true` or `method: "cash"`) increase the cashier `cashSales` used by the shift balance. The response is `GET /orders/{id}` on the admin order shape, with `type: pos`.

### Installment preview
`POST /checkout/installment-preview`
```json
{
  "unique_key": "guest-13e4a67f-01e4-4f1f-8e43-a83bb8abde70",
  "customer_id": "cust1",
  "downPayment": 20,
  "months": 3
}
```
The customer is required and must have `allowInstallment: true` (`403` otherwise). `downPayment` must be at least `final_price * installmentMinDownPaymentPercent / 100` and less than `final_price + interestAmount`. `months` is a whole number from `1` up to `installmentMaxMonths` (`400` otherwise).

```json
{
  "final_price": 63.25,
  "interestRate": 10,
  "interestAmount": 6.33,
  "totalWithInterest": 69.58,
  "downPayment": 20,
  "minDownPayment": 6.33,
  "months": 3,
  "maxMonths": 12,
  "financedAmount": 49.58,
  "monthlyAmount": 16.53,
  "schedule": [
    { "month": 1, "amount": 16.53, "dueDate": "2027-01-23" },
    { "month": 2, "amount": 16.53, "dueDate": "2027-02-23" },
    { "month": 3, "amount": 16.52, "dueDate": "2027-03-23" }
  ]
}
```
`interestRate` is the store `installmentInterestRate` (flat percentage on total `final_price`). `interestAmount` is `round2(final_price * interestRate / 100)`. `totalWithInterest` is `final_price + interestAmount`. `financedAmount` is `totalWithInterest - downPayment`. `monthlyAmount` is `financedAmount / months`, rounded to 2 decimals. The last month takes the rounding difference so the schedule sums to `financedAmount`.
The preview does not create an order.

### Installment confirm
`POST /checkout`
```json
{
  "unique_key": "guest-13e4a67f-01e4-4f1f-8e43-a83bb8abde70",
  "paymentType": "installment",
  "customer_id": "cust1",
  "downPayment": 20,
  "months": 3,
  "payments": [
    { "method": "cash", "financialAccountId": "fa1", "amount": 20 }
  ]
}
```
The customer is required and must have `allowInstallment: true` (`403` otherwise). Enforces `installmentMinDownPaymentPercent`, `installmentMaxMonths`, and `installmentInterestRate` from store settings. The payment sum must equal `downPayment`. The order is saved with `paymentStatus: partial` (or `due` if `downPayment === 0`), `interestAmount`, `paidAmount = downPayment`, and `dueAmount = financedAmount`. The installment schedule is stored in `order_installments`.

### Due checkout
`POST /checkout`
```json
{
  "unique_key": "guest-13e4a67f-01e4-4f1f-8e43-a83bb8abde70",
  "paymentType": "due",
  "customer_id": "cust1",
  "payments": []
}
```
The customer is required and must have `allowDue: true` (`403` otherwise). `payments` may be empty, or may pay part of the cart. The sum must be less than the cart `final_price`. The unpaid rest stays due.  
`paymentStatus` is `due` when nothing was paid, and `partial` when part was paid. `dueAmount` is `final_price - paidAmount`.

### Due customers
`GET /due-customers`  
Paginated (`page`, `limit`, `search`). Customers who have at least one POS order with `dueAmount` greater than `0`.

```json
{
  "items": [
    {
      "customerId": "cust1",
      "name": "Mohamed Ali",
      "phone": "01012345678",
      "dueAmount": 49.58,
      "orders": [
        {
          "id": "ord1",
          "order_number": "594652275818",
          "dueAmount": 49.58,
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

### Pay a due order
`POST /orders/{id}/pay`
```json
{
  "payments": [
    { "method": "cash", "financialAccountId": "fa1", "amount": 20 }
  ]
}
```
The order must belong to this store and have `dueAmount` greater than `0`. The payment sum must be greater than `0` and not more than `dueAmount`. `400` otherwise.  
The paid amount increases and `dueAmount` decreases. If the order has an installment schedule, the payment is allocated FIFO across pending/partial installments by `dueDate`. When `dueAmount` becomes `0`, `paymentStatus` becomes `paid`.  
Cash paid here increases the current cashier's `cashSales` for the open shift.

---

## 27. POS returns

Requires `isManager: true` (`403` otherwise) and an open sub-shift.

### `GET /returns/orders/{order_number}`
The order appears with its products and attributes, and with the quantity still returnable on each line.

```json
{
  "id": "ord1",
  "order_number": "594652275818",
  "final_price": 185.25,
  "products": [
    {
      "id": "line1",
      "productId": "p1",
      "name": "sad",
      "quantity": 1,
      "returnedQuantity": 0,
      "returnableQuantity": 1,
      "final_price": 185.25,
      "productValueId": "pv1",
      "attributes": [],
      "serials": []
    }
  ]
}
```
`404` if the order number is not a POS order of this store.

### `POST /returns`
```json
{
  "order_number": "594652275818",
  "financialAccountId": "fa1",
  "lines": [
    {
      "orderProductId": "line1",
      "quantity": 1,
      "serials": []
    }
  ]
}
```
The account must belong to this point of sale. Each quantity must be greater than `0` and not more than `returnableQuantity`. `409` otherwise.  
The return value of a line is the line `final_price` divided by the sold quantity, times the returned quantity. The total return amount is the sum of the lines.  
**Due-first refund protection:** On orders with unpaid `dueAmount`, the return amount is deducted from `dueAmount` first (`dueDeducted = min(returnAmount, order.dueAmount)`). Only the remaining excess (`refundAmount = min(returnAmount - dueDeducted, order.paidAmount)`) is refunded out of `financialAccountId`.  
Save puts the quantity back into the branch stock, decreases the financial account by `refundAmount` (if `> 0`), updates the order's `dueAmount`/`paidAmount`/`paymentStatus`, increases `returnsBalance` on the cashier and the shift by `refundAmount`, writes the ledger and stock movement rows, and writes the returns report row.

---

## 28. POS customers

* `GET /customer-groups/select` — Active groups, as `{ "id", "name" }`.
* `GET /customers/lists` — Same cities list as the admin. Query: `lang`.

### `POST /customers`
The cashier selects a group and sends the customer data.
```json
{
  "name": "Mohamed Ali",
  "phone": "01012345678",
  "whats_app": "01012345678",
  "email": null,
  "address": "15 Tahrir St",
  "city_id": "city-uuid",
  "groupId": "group-uuid",
  "note": null
}
```
`name` and `phone` are required. `groupId` may be `null`. The same uniqueness rules as the admin customer apply. Password is not required. The created customer is returned with `id`.

### `GET /customers`
Query: `search`, `page`, `limit`. Search matches name, phone, and WhatsApp. Used to pick a customer for the cart.

### `GET /customers/{id}/orders`
The order history of that customer. Paginated, newest first. Each row is the POS order summary from section 19, plus online orders of that customer when the customer has them.

---

## 29. POS expenses and waste

The cashier must be in an open shift.

* `GET /expense-categories/select` — Active categories, as `{ "id", "name", "nameAr" }`.

### `POST /expenses`
```json
{
  "name": "Bags",
  "nameAr": "أكياس",
  "expenseCategoryId": "ec1",
  "amount": 20,
  "financialAccountId": "fa1",
  "note": null
}
```
The server sets `pointOfSaleId`, `cashierShiftId`, and `cashierId` from the open session. The account must belong to this point of sale. The account balance decreases, and `expensesBalance` increases for this cashier and for the shift.

### `POST /wasted-products`
Requires `isManager: true` (`403` otherwise).
```json
{
  "productId": "p1",
  "productValueId": "pv1",
  "quantity": 1,
  "serials": [],
  "note": "Damaged"
}
```
The location is the branch of the open point of sale. The same stock and serial rules as section 13 apply.

---

## 29.1 POS profile

* `GET /profile` — Returns the logged-in cashier's profile (`id`, `name`, `phone`, `docImage`, `shiftId`, `isManager`, `reportAccess`, `status`, `pointOfSaleId`, `cashierShiftId`).
* `PUT /profile` — Updates the logged-in cashier's `name`, `phone`, and/or `password` (requires `currentPassword` when changing `password`). Cannot modify `isManager`, `reportAccess`, `shiftId`, or `status`.

---

## 29.2 POS orders

* `GET /orders` — Paginated list of POS orders for the current branch/POS. Query: `dateFrom`, `dateTo`, `search`, `paymentStatus`, `page`, `limit`. **Default date range:** when both `dateFrom` and `dateTo` are omitted, defaults to **today only** (00:00:00 to 23:59:59 UTC).
* `GET /orders/{id}` — Full details of a single POS order (including products, payments, and installment schedule if any).

---

## 29.3 POS online orders (branch & real-time)

Lists online orders (`type = "online"`) assigned to the cashier's current branch (`branch_id = shift.branchId`) that are either unclaimed (`handledByCashierId IS NULL`) or already claimed by the logged-in cashier (`handledByCashierId = cashier.id`).

* `GET /online-orders` — All statuses (paginated, query: `dateFrom`, `dateTo`, `search`, `page`, `limit`).
* Status-specific lists (paginated, same query params):
  * `GET /online-orders/pending`
  * `GET /online-orders/confirmed`
  * `GET /online-orders/approve`
  * `GET /online-orders/reject`
  * `GET /online-orders/faild`
  * `GET /online-orders/canceled`
  * `GET /online-orders/returned`
  * `GET /online-orders/out_for_deliver`
  * `GET /online-orders/delivered`
* `GET /online-orders/{id}` — Details of a single branch online order (if unclaimed or claimed by this cashier; `403` if claimed by another cashier).
* `PATCH /online-orders/{id}/status` — Body: `{ "status": "...", "reject_reason": "..." }`.
  * Atomically claims the order for this cashier if `handledByCashierId IS NULL`, or updates it if already claimed by this cashier. Returns `409` if another cashier already claimed it.
  * Emits real-time Socket.IO events on room `tenant:{subdomain}:branch:{branchId}`:
    * `online_order:created` — When a new online order is assigned to this branch.
    * `online_order:claimed` — When a cashier claims an order (`{ orderId, handledByCashierId, status }`), so all other cashiers in the branch immediately remove it from their list.
    * `online_order:updated` — When status changes on an online order.

---

## 30. Decisions

1. **One contract.** Dashboard base `/api/sub_admin`. POS base `/api/pos`. Both send the bearer token and `x-subdomain`.
2. **Dashboard rules stay.** Every dashboard rule in sections 0 to 19 remains in force, including `productValues`, the default Cash account, `stockPurchase`, `onlineWithPos`, serials, last cost, and the average-cost calculation.
3. **Updated fields.** A branch has `nameAr`. A supplier and a customer use `city_id` and have no `country`. A point of sale has `printerName` and `printerIp`. A customer has `whats_app`, `image`, and `city`.
4. **Account link.** Branches choose the financial accounts. Creating or editing a financial account does not select branches. A point of sale can use only accounts linked to its branch.
5. **Shift history.** Each cashier row has `startedAt`, `endedAt`, `startingBalance`, `returnsBalance`, and `expensesBalance`. The shift has the same return, expense, and starting totals.
6. **Shift balance.** `balance = startingBalance + cashSales - returnsBalance - expensesBalance`. `cashGap = balance - cashCollected`. The gap is negative when the counted cash is higher.
7. **Continue shift.** Login after a logout returns the open shift. A new shift starts only when the cashier has no open shift. Start sends the POS id and the starting balance.
8. **POS orders.** The admin list is a summary. Details come from `GET /orders/{id}`. Each filter has a select list.
9. **Stats and reports.** Order stats, the product report, the financial report, and the returns report are admin reads.
10. **POS catalog.** Home returns categories, brands, bundles, featured products, and paginated products. Search uses the same fields as the online store. Only `pos` and `all` products of the shift branch are returned.
11. **Cart.** The POS cart uses `product_id`, `value_ids`, `quantity`, and `unique_key`. Prices come from the server.
12. **Checkout.** Cash and visa can be split. A normal sale does not require a customer. Installment and due sales do.
13. **Installment.** The preview returns the interest rate, the monthly amount, and the schedule. Confirm saves the plan.
14. **Due.** A due order can be paid later, in part. The rest stays due. Due customers are listed on the POS.
15. **Return.** The cashier enters the order number, chooses the products, and refunds from a POS financial account.
16. **POS writes.** The POS can add a customer, record an expense, and record waste for its branch.
17. **Catalog search.** Online lists keep search on categories, brands, products, and bundles. POS lists use the same search and the POS visibility rule.