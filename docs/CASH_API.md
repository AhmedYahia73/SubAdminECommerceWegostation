# SubAdmin - Cash Settings API

## Overview
إدارة إعدادات الـ Cash Payment Method للمتجر
- الـ SubAdmin يقدر يـ create/update إعدادات الـ cash
- كل متجر له إعدادات cash منفصلة
- الـ logo يتم upload أو pass كـ URL

---

## Endpoints

### 1️⃣ Get Cash Settings
```
GET /api/sub_admin/cash
```

**Headers:**
- `Authorization: Bearer <sub_admin_token>`
- `Subdomain: <tenant_subdomain>` (or via URL subdomain)

**Response - If Cash Settings Exist:**
```json
{
  "success": true,
  "data": {
    "cash": {
      "id": "550e8400-e29b-41d4-a716-446655440000",
      "name": "Cash on Delivery",
      "status": true,
      "logo": "https://example.com/uploads/cash/logo.jpg",
      "createdAt": "2024-01-15T10:30:00Z",
      "updatedAt": "2024-01-15T10:30:00Z"
    }
  },
  "statusCode": 200
}
```

**Response - If No Cash Settings Exist:**
```json
{
  "success": true,
  "data": {
    "cash": null,
    "message": "No cash settings found"
  },
  "statusCode": 200
}
```

---

### 2️⃣ Create Cash Settings
```
POST /api/sub_admin/cash
```

**Headers:**
- `Authorization: Bearer <sub_admin_token>`
- `Content-Type: multipart/form-data`

**Body (Form Data):**
- `name` (required) - اسم طريقة الـ cash
- `status` (optional) - حالة التفعيل (default: true)
- `logo` (optional) - صورة اللوجو

**Example Request:**
```bash
curl -X POST http://localhost:3000/api/sub_admin/cash \
  -H "Authorization: Bearer <token>" \
  -F "name=Cash on Delivery" \
  -F "status=true" \
  -F "logo=@/path/to/logo.jpg"
```

**Response:**
```json
{
  "success": true,
  "data": {
    "message": "Cash settings created successfully"
  },
  "statusCode": 201
}
```

**Error - If Cash Settings Already Exist:**
```json
{
  "success": false,
  "error": "Cash settings already exist. Use update endpoint instead.",
  "statusCode": 400
}
```

---

### 3️⃣ Update Cash Settings (Create if Not Exist)
```
PUT /api/sub_admin/cash
```

**Headers:**
- `Authorization: Bearer <sub_admin_token>`
- `Content-Type: multipart/form-data`

**Body (Form Data):**
- `name` (optional) - تحديث اسم الـ cash
- `status` (optional) - تحديث الحالة
- `logo` (optional) - تحديث اللوجو

**Example Request (Update):**
```bash
curl -X PUT http://localhost:3000/api/sub_admin/cash \
  -H "Authorization: Bearer <token>" \
  -F "name=Updated Cash Name" \
  -F "status=false"
```

**Example Request (Create if Not Exist):**
```bash
curl -X PUT http://localhost:3000/api/sub_admin/cash \
  -H "Authorization: Bearer <token>" \
  -F "name=My Cash Payment" \
  -F "status=true" \
  -F "logo=@/path/to/logo.jpg"
```

**Response - Update:**
```json
{
  "success": true,
  "data": {
    "message": "Cash settings updated successfully"
  },
  "statusCode": 200
}
```

**Response - Create (If Not Exist):**
```json
{
  "success": true,
  "data": {
    "message": "Cash settings created successfully"
  },
  "statusCode": 201
}
```

---

## Features

✅ **Logo Handling:**
- Accept file upload (multipart/form-data)
- Accept URL string
- Automatic deletion of old logo when updating
- Stored in `uploads/cash/` folder

✅ **Create or Update Logic:**
- `POST /` - Create only (error if exists)
- `PUT /` - Update existing or create if not exist

✅ **Status Management:**
- `status: true` - يظهر في الـ user payment methods
- `status: false` - لا يظهر في الـ user payment methods

---

## Validation

**Name:**
- Required (for POST)
- Must not be empty
- Trimmed automatically

**Status:**
- Must be boolean
- Default: `true`

**Logo:**
- Optional
- Accept: file or URL
- Automatically optimized

---

## Example Flow

**Step 1: Check if Cash Settings Exist**
```bash
GET /api/sub_admin/cash
```

**Step 2a: If Not Exist → Create**
```bash
POST /api/sub_admin/cash
{
  "name": "Cash on Delivery",
  "status": true,
  "logo": <file>
}
```

**Step 2b: If Exist → Update**
```bash
PUT /api/sub_admin/cash
{
  "name": "Updated Name",
  "logo": <new_file>
}
```

---

## Multi-Tenancy

- كل tenant/متجر له إعدادات cash مستقلة
- تم الفصل التلقائي بـ `tenantMiddleware` بناءً على الـ subdomain
- عند `npm run db:migrate:tenants` → يتم إنشاء الـ cash table في كل tenant database

---

## Notes

- الـ cash settings هي Singleton (record واحد فقط لكل متجر)
- الـ logo القديم يتم حذفه تلقائياً عند upload واحد جديد
- الـ cash settings مستقل عن payment_methods table (يمكن يكون متزامن)
