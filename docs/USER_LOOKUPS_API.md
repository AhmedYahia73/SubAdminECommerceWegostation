# User - Lookups API

## Overview
الـ lookups endpoints توفر البيانات الثابتة للـ user (عملاء المتجر):
- المدن والمناطق
- طرق الدفع المتاحة
- Payment gateways النشطة

---

## Endpoints

### 1️⃣ Get Active Cities
```
GET /api/user/lookups/cities
```

**Headers:**
- `Accept-Language: ar` أو `en` (optional, default: ar)

**Query Parameters:** None

**Response:**
```json
{
  "success": true,
  "data": {
    "cities": [
      {
        "id": "550e8400-e29b-41d4-a716-446655440001",
        "name": "Cairo"
      },
      {
        "id": "550e8400-e29b-41d4-a716-446655440002",
        "name": "Alexandria"
      }
    ]
  },
  "statusCode": 200
}
```

**Notes:**
- جميع الـ cities بـ `status: true` فقط
- الـ name localized حسب الـ language header
- غير paginated - كل المدن النشطة

---

### 2️⃣ Get Active Zones
```
GET /api/user/lookups/zones
```

**Headers:**
- `Accept-Language: ar` أو `en` (optional, default: ar)

**Query Parameters:**
- `city_id` (optional) - فلترة المناطق حسب المدينة

**Response - Without city_id (All Active Zones):**
```json
{
  "success": true,
  "data": {
    "zones": [
      {
        "id": "550e8400-e29b-41d4-a716-446655440010",
        "name": "Downtown"
      },
      {
        "id": "550e8400-e29b-41d4-a716-446655440011",
        "name": "New Cairo"
      }
    ]
  },
  "statusCode": 200
}
```

**Response - With city_id (Filtered Zones):**
```bash
GET /api/user/lookups/zones?city_id=550e8400-e29b-41d4-a716-446655440001
```

```json
{
  "success": true,
  "data": {
    "zones": [
      {
        "id": "550e8400-e29b-41d4-a716-446655440010",
        "name": "Downtown Cairo"
      }
    ]
  },
  "statusCode": 200
}
```

**Notes:**
- يظهر فقط zones بـ `status: true`
- الـ name localized
- غير paginated

---

### 3️⃣ Get Payment Methods & Auto Payment Gateways
```
GET /api/user/lookups/payment-methods
```

**Headers:**
- `Accept-Language: ar` أو `en` (optional, default: ar)

**Query Parameters:** None

**Response:**
```json
{
  "success": true,
  "data": {
    "payment_methods": [
      {
        "id": "550e8400-e29b-41d4-a716-446655440100",
        "name": "Bank Transfer",
        "description": "Transfer to our bank account",
        "icon": "https://example.com/icons/bank.png"
      },
      {
        "id": "550e8400-e29b-41d4-a716-446655440101",
        "name": "Credit Card",
        "description": null,
        "icon": "https://example.com/icons/card.png"
      }
    ],
    "auto_payment_methods": [
      {
        "name": "Paymob",
        "logo": "https://example.com/logos/paymob.png",
        "default_name": "paymob"
      },
      {
        "name": "Paymob Wallet",
        "logo": "https://example.com/logos/wallet.png",
        "default_name": "paymob_wallet"
      },
      {
        "name": "Fawry",
        "logo": "https://example.com/logos/fawry.png",
        "default_name": "fawry"
      },
      {
        "name": "Gedia",
        "logo": null,
        "default_name": "gedia"
      },
      {
        "name": "Kashier",
        "logo": null,
        "default_name": "kashier"
      },
      {
        "name": "Cash on Delivery",
        "logo": null,
        "default_name": "cash"
      }
    ]
  },
  "statusCode": 200
}
```

---

## Changes & Updates

### 🆕 **Added: Cash Payment Method Support**

**What Changed:**
- تم إضافة الـ `cash` model في الـ tenant database
- تم دمج الـ cash في الـ `getUserPaymentMethods` endpoint
- الـ cash يظهر في الـ `auto_payment_methods` list

**Logic:**
1. **إذا كان cash record موجود و `status = true`:**
   - يظهر بـ custom name و logo
   ```json
   {
     "name": "Cash on Delivery",
     "logo": "https://example.com/cash-logo.jpg",
     "default_name": "cash"
   }
   ```

2. **إذا كان cash record موجود و `status = false`:**
   - لا يظهر نهائياً

3. **إذا كان cash record فارغ/null:**
   - يظهر بـ default values:
   ```json
   {
     "name": "cash",
     "logo": null,
     "default_name": "cash"
   }
   ```

**How to Manage Cash:**
```bash
# View current cash settings
GET /api/sub_admin/cash

# Create cash settings (once)
POST /api/sub_admin/cash
Body: { name: "Cash on Delivery", status: true, logo: <file> }

# Update cash settings anytime
PUT /api/sub_admin/cash
Body: { name: "Updated Name", status: false }
```

---

## Payment Methods Types

### Manual Payment Methods
في الـ `payment_methods` array - يتم إنشاؤها من قبل الـ SubAdmin:
- Bank Transfer
- Check
- Personal Custom Methods
- إلخ...

### Auto Payment Gateways
في الـ `auto_payment_methods` array - أنظمة دفع مدمجة:

| default_name | Description | Status Check |
|---|---|---|
| `paymob` | Paymob Gateway | `paymob.status` |
| `paymob_wallet` | Paymob Wallet | `paymob.wallet_status` |
| `fawry` | Fawry Payment | `fawry.status` |
| `gedia` | Gedia Payment | `gedia.status` |
| `kashier` | Kashier Payment | `kashier.status` |
| `cash` | **NEW** - Cash on Delivery | `cash.status` or default |

---

## Database Schema - Cash Table

```sql
CREATE TABLE `cash` (
  `id` CHAR(36) PRIMARY KEY DEFAULT (UUID()),
  `name` VARCHAR(255) NOT NULL,
  `status` BOOLEAN NOT NULL DEFAULT 1,
  `logo` VARCHAR(500) NULL,
  `created_at` TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
  `updated_at` TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;
```

---

## Migration

تم إضافة الـ cash table إلى `tenantSchemaService.ts`:

```bash
# Run migration for all tenants
npm run db:migrate:tenants

# Output:
# ✓ Cash table created in all tenant databases
```

---

## Example Usage - Frontend

**Step 1: Fetch Payment Methods**
```javascript
const response = await fetch('/api/user/lookups/payment-methods', {
  headers: { 'Accept-Language': 'ar' }
});
const data = await response.json();

// data.auto_payment_methods includes cash now
console.log(data.auto_payment_methods);
```

**Step 2: User Selects Cash**
```javascript
const selectedPayment = data.auto_payment_methods.find(
  p => p.default_name === 'cash'
);

// Use selectedPayment for checkout
```

---

## Notes

✅ الـ cash settings مستقل عن المدن والمناطق  
✅ الـ cash يظهر دائماً (default) إذا لم يكن موجود  
✅ كل tenant له إعدادات cash منفصلة  
✅ يمكن تعطيل الـ cash بـ `status: false`  
✅ اللوجو optional - يمكن يكون null  
