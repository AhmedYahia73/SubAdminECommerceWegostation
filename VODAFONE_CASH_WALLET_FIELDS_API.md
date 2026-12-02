# Vodafone Cash (Paymob Wallet) — `wallet_name`, `wallet_logo`, `wallet_status` Docs

توثيق مستقل للتعديلات الخاصة بإضافة **الاسم متعدد اللغات (`wallet_name`)** و**اللوجو (`wallet_logo`)** و**الحالة (`wallet_status`)** الخاصة بـ **Vodafone Cash (Paymob Mobile Wallet)** في إعدادات Paymob.

---

## ملخص التعديلات

1. إضافة 3 حقول جديدة في جدول `paymob`:
   - `wallet_name` (`JSON` nullable): اسم المحفظة متعدد اللغات مثل `{"ar": "فودافون كاش", "en": "Vodafone Cash"}`.
   - `wallet_logo` (`VARCHAR(500)` nullable): رابط لوجو المحفظة (يدعم الرفع عبر `multipart/form-data` أو إرسال URL مباشر).
   - `wallet_status` (`BOOLEAN` default `true`): تفعيل / تعطيل الدفع عبر Vodafone Cash بشكل مستقل عن تفعيل الكارت (`status`).
2. دعم رفع صورتين في نفس الطلب عبر `multipart/form-data` (`logo` و `wallet_logo`).
3. التحقق من `wallet_status === true` عند بدء الدفع بـ `vodafone_cash` / `paymob_wallet` في `POST /api/user/checkout`.

---

## Headers

| Header | Required | الوصف |
| :--- | :--- | :--- |
| `Authorization` | **مطلوب** | `Bearer <admin_token>` |
| `x-subdomain` | مشروط | Subdomain التاجر (أو عبر Host / `x-custom-domain`) |
| `lang` | اختياري | `ar` أو `en` في طلب `GET` |

---

## 1. عرض إعدادات Paymob & Vodafone Cash

- **Endpoint:** `GET /api/sub_admin/paymob`
- **Query Params:** `lang` *(اختياري: `ar` | `en`)*
- **Response (`200 OK`):**

```json
{
  "status": true,
  "data": {
    "paymob": {
      "id": "uuid",
      "name": "Paymob Gateway",
      "names": {
        "ar": "باي موب (Paymob)",
        "en": "Paymob Gateway"
      },
      "logo": "https://.../uploads/paymob.png",
      "api_key": "...",
      "iframe_id": "883811",
      "integration_id": "4885878",
      "wallet_integration_id": "6087814",
      "wallet_name": "فودافون كاش",
      "wallet_names": {
        "ar": "فودافون كاش",
        "en": "Vodafone Cash"
      },
      "wallet_logo": "https://.../uploads/vodafone-cash.png",
      "wallet_status": true,
      "hmac": "...",
      "type": "test",
      "status": true,
      "callback_url": "api-ahmed/api/paymob_callback",
      "full_callback_url": "https://api-ahmed.wegostores.com/api/paymob_callback"
    }
  }
}
```

---

## 2. إنشاء أو تحديث إعدادات Paymob & Vodafone Cash

- **Endpoint:** `POST /api/sub_admin/paymob` أو `PUT /api/sub_admin/paymob`
- **Content-Type:** `multipart/form-data` *(عند رفع `logo` أو `wallet_logo` كملف)* أو `application/json` *(عند إرسال روابط URL نصية)*

### الحقول الجديدة والمحدثة في الـ Body

| الحقل | النوع | الحالة | الوصف |
| :--- | :--- | :--- | :--- |
| `wallet_name` | `object \| string \| null` | اختياري | كائن متعدد اللغات مثل `{"ar":"فودافون كاش","en":"Vodafone Cash"}` (أو نص يتم تحويله تلقائياً لـ `{ en, ar }`) |
| `wallet_logo` | `File \| string \| null` | اختياري | ملف صورة في `multipart/form-data` أو رابط URL (وإرسال `null` أو `""` يحذف اللوجو القديم) |
| `wallet_status` | `boolean` | اختياري (افتراضي `true`) | تفعيل (`true`) أو تعطيل (`false`) الدفع عبر فودافون كاش |
| `wallet_integration_id` | `string \| number \| null` | اختياري* | Integration ID الخاص بالمحافظ الإلكترونية من Paymob |

> **ملاحظة `multipart/form-data`:**
> - عند إرسال `wallet_name` في `FormData`، ابعته كـ JSON string مثل: `'{"ar":"فودافون كاش","en":"Vodafone Cash"}'`.
> - يتم حفظ `wallet_logo` في مجلد `uploads/` وحذف الصورة القديمة تلقائياً عند التحديث أو الحذف.

### مثال `FormData`
- `name`: `'{"ar":"باي موب","en":"Paymob"}'`
- `logo`: `<File>`
- `wallet_name`: `'{"ar":"فودافون كاش","en":"Vodafone Cash"}'`
- `wallet_logo`: `<File>`
- `wallet_status`: `true`
- `wallet_integration_id`: `6087814`
- `api_key`: `...`
- `hmac`: `...`
- `type`: `test`
- `status`: `true`

---

## 3. تأثير `wallet_status` على الـ Checkout

- **Endpoint:** `POST /api/user/checkout` (`payment_method: "vodafone_cash"` أو `"paymob_wallet"`)
- لو `status === false` (البوابة معطلة بالكامل) أو `wallet_status === false` (المحفظة معطلة):
  - يرجع الباك إند **`400 Bad Request`**:
    - `"Paymob payment gateway is currently disabled"` أو
    - `"Paymob Mobile Wallet (Vodafone Cash) is currently disabled"`
