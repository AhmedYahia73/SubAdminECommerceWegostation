# توثيق نقاط نهاية إعدادات الدفع عند الاستلام (`Cash API`)

هذا التوثيق يوضح طريقة استخدام نقاط نهاية `Cash` للوحة تحكم الـ Sub-Admin بعد تحديث حقل `name` ليصبح متعدد اللغات (`Multilingual JSON`).

---

## 1. جلب إعدادات الكاش (`Get Cash Settings`)

- **Method & Endpoint**: `GET /api/sub_admin/cash`
- **Query Params**:
  - `lang` *(اختياري)*: رمز اللغة المطلوبة مثل `ar` أو `en` (في حال عدم الإرسال أو عدم توفر اللغة، يتم الرجوع إلى اللغة الافتراضية `ar` أو أول لغة متاحة).

### الشرح
- تُرجع إعدادات الكاش الخاصة بالمتجر (Tenant).
- حقل `name` يرجع كنص معرّب حسب قيمة `lang` المرسلة.
- حقل `names` يرجع كـ Object يحتوي على جميع اللغات المخزنة.

### Response (`200 OK` - في حال وجود بيانات)
```json
{
  "success": true,
  "data": {
    "cash": {
      "id": "uuid",
      "name": "Cash on Delivery (COD)",
      "names": {
        "ar": "الدفع نقدياً عند الاستلام (كاش)",
        "en": "Cash on Delivery (COD)"
      },
      "status": true,
      "logo": "https://.../uploads/cash/logo.png",
      "createdAt": "2026-12-12T10:00:00.000Z",
      "updatedAt": "2026-12-12T10:00:00.000Z"
    }
  }
}
```

### Response (`200 OK` - في حال عدم وجود إعدادات بعد)
```json
{
  "success": true,
  "data": {
    "cash": null,
    "message": "No cash settings found"
  }
}
```

---

## 2. إنشاء إعدادات الكاش (`Create Cash Settings`)

- **Method & Endpoint**: `POST /api/sub_admin/cash`
- **Content-Type**: `multipart/form-data` (أو `application/json` في حال إرسال `logo` كرابط URL)

### Body
| الحقل | النوع | مطلوب؟ | الوصف |
| :--- | :--- | :--- | :--- |
| `name` | `Object` أو `JSON string` | نعم | كائن اللغات مثل `{ "ar": "الدفع عند الاستلام", "en": "Cash on Delivery" }`. في `form-data` يُرسل كـ JSON string مثل `'{"ar":"كاش","en":"Cash"}'`. يجب توفير لغة واحدة على الأقل. |
| `status` | `boolean` | لا | حالة التفعيل (الافتراضي `true`). يقبل `true`/`false` أو `"true"`/`"false"` أو `"1"`/`"0"`. |
| `logo` | `File` أو `string (URL)` | لا | ملف صورة عبر `form-data` أو رابط URL مباشر. |

### الشرح
- يُستخدم لإنشاء إعدادات الكاش لأول مرة فقط.
- إذا كانت الإعدادات موجودة مسبقاً يرجع خطأ `400 Bad Request` بالرسالة:
  `"Cash settings already exist. Use update endpoint instead."`

### Response (`201 Created`)
```json
{
  "success": true,
  "data": {
    "message": "Cash settings created successfully"
  }
}
```

---

## 3. تعديل إعدادات الكاش (`Update Cash Settings`)

- **Method & Endpoint**: `PUT /api/sub_admin/cash`
- **Content-Type**: `multipart/form-data` (أو `application/json` في حال إرسال `logo` كرابط URL)

### Body *(جميع الحقول اختيارية)*
| الحقل | النوع | الوصف |
| :--- | :--- | :--- |
| `name` | `Object` أو `JSON string` | كائن اللغات مثل `{ "ar": "الدفع عند الاستلام", "en": "Cash on Delivery" }` (أو JSON string في `form-data`). |
| `status` | `boolean` | حالة التفعيل (`true`/`false` أو `"true"`/`"false"` أو `"1"`/`"0"`). |
| `logo` | `File` أو `string (URL)` | ملف صورة جديد عبر `form-data` أو رابط URL مباشر. |

### الشرح
- يقوم بتحديث إعدادات الكاش الحالية.
- إذا لم يكن هناك سجل موجود مسبقاً، يقوم بإنشائه تلقائياً وإرجاع `201 Created`.

### Response (`200 OK`)
```json
{
  "success": true,
  "data": {
    "message": "Cash settings updated successfully"
  }
}
```

---

## ملاحظة إضافية لواجهة المستخدم (`User App`)

- في نقاط النهاية:
  - `GET /api/user/lookups/payment-methods?lang=en`
  - `GET /api/user/payment_methods?lang=en`
- داخل مصفوفة `auto_payment_methods`، العنصر الذي يحمل `"default_name": "cash"` يرجع حقل `name` معرّباً تلقائياً حسب قيمة `lang` المرسلة.
