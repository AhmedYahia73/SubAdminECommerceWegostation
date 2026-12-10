# Frontend Permissions Update Guide (`SUB_ADMIN_PERMISSIONS`)

تحديثات الصلاحيات الجديدة والمعدلة في الباك إند (`src/utils/permissions.ts`) لتضمينها في شاشة إدارة الأدوار والصلاحيات (`Roles & Permissions`) وفي التحقق داخل الـ Frontend.

---

## 1. موديولات جديدة (New Modules)

| Permission Key | Description | Supported Actions |
| --- | --- | --- |
| `measurement_points` | نقاط القياس | `view`, `add`, `edit`, `delete`, `all` |
| `size_charts` | جداول المقاسات | `view`, `add`, `edit`, `delete`, `all` |
| `cash` | إعدادات الدفع كاش / عند الاستلام | `view`, `edit`, `all` |

---

## 2. تعديل على موديول موجود (Updated Module)

| Permission Key | Description | Change | Supported Actions |
| --- | --- | --- | --- |
| `sections` | أقسام/سكاشن الواجهة | إضافة صلاحية `delete` | `view`, `edit`, `delete`, `all` |

---

## 3. أمثلة الاستخدام والـ Payload

- كل موديول يدعم `"all"` كصلاحية شاملة (Wildcard) بجانب الـ `actions` المحددة له.
- مثال لشكل البيانات المتوقع عند إنشاء أو تعديل Role أو فحص الصلاحيات في الواجهة:

```json
[
  {
    "permission": "measurement_points",
    "actions": ["view", "add", "edit", "delete", "all"]
  },
  {
    "permission": "size_charts",
    "actions": ["view", "add", "edit", "delete", "all"]
  },
  {
    "permission": "cash",
    "actions": ["view", "edit", "all"]
  },
  {
    "permission": "sections",
    "actions": ["view", "edit", "delete", "all"]
  }
]
```

## 4. ملاحظات للـ Frontend
- في حالة إخفاء/إظهار الأزرار:
  - أزرار عرض البيانات: تتحقق من `view` أو `all`.
  - زر الإضافة: يتحقق من `add` أو `all`.
  - زر التعديل: يتحقق من `edit` أو `all`.
  - زر الحذف (بما في ذلك حذف السكاشن في `sections`): يتحقق من `delete` أو `all`.
