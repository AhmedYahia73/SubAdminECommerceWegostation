"use strict";
var __importDefault = (this && this.__importDefault) || function (mod) {
    return (mod && mod.__esModule) ? mod : { "default": mod };
};
Object.defineProperty(exports, "__esModule", { value: true });
exports.upload = void 0;
exports.parseFormDataJson = parseFormDataJson;
exports.getFileUrl = getFileUrl;
exports.uploadSingleImage = uploadSingleImage;
exports.uploadMultipleImages = uploadMultipleImages;
exports.uploadFieldsImages = uploadFieldsImages;
exports.uploadAnyImages = uploadAnyImages;
exports.uploadExcelFile = uploadExcelFile;
const multer_1 = __importDefault(require("multer"));
const path_1 = __importDefault(require("path"));
const fs_1 = __importDefault(require("fs"));
const uuid_1 = require("uuid");
const BadRequest_1 = require("../Errors/BadRequest");
const uploadsDir = path_1.default.join(__dirname, "../..", "uploads");
if (!fs_1.default.existsSync(uploadsDir)) {
    fs_1.default.mkdirSync(uploadsDir, { recursive: true });
}
function resolveTenantFolder(req) {
    const headerSub = Array.isArray(req.headers["x-subdomain"])
        ? req.headers["x-subdomain"][0]
        : req.headers["x-subdomain"];
    let raw = req.subdomain || headerSub || "";
    if (!raw) {
        const host = (req.hostname || req.get("host") || "").split(":")[0].trim().toLowerCase();
        const parts = host.split(".");
        if (parts.length > 2) {
            raw = parts[0];
        }
    }
    const normalized = String(raw).trim().toLowerCase().replace(/^api-/, "");
    const safe = normalized.replace(/[^a-z0-9_-]/g, "");
    return safe;
}
const storage = multer_1.default.diskStorage({
    destination: (req, _file, cb) => {
        const tenantFolder = resolveTenantFolder(req);
        const targetDir = tenantFolder ? path_1.default.join(uploadsDir, tenantFolder) : uploadsDir;
        if (!fs_1.default.existsSync(targetDir)) {
            fs_1.default.mkdirSync(targetDir, { recursive: true });
        }
        cb(null, targetDir);
    },
    filename: (_req, file, cb) => {
        const ext = path_1.default.extname(file.originalname).toLowerCase() || ".png";
        cb(null, `${(0, uuid_1.v4)()}${ext}`);
    },
});
const fileFilter = (_req, file, cb) => {
    if (file.mimetype.startsWith("image/")) {
        cb(null, true);
    }
    else {
        cb(new BadRequest_1.BadRequest("Only image files are allowed"));
    }
};
exports.upload = (0, multer_1.default)({
    storage,
    fileFilter,
    limits: {
        fileSize: 15 * 1024 * 1024, // 15MB limit per file
    },
});
function parseNestedJsonStrings(val) {
    if (Array.isArray(val)) {
        return val.map(parseNestedJsonStrings);
    }
    if (val && typeof val === "object") {
        const obj = val;
        for (const k of Object.keys(obj)) {
            obj[k] = parseNestedJsonStrings(obj[k]);
        }
        return obj;
    }
    if (typeof val === "string") {
        const trimmed = val.trim();
        if ((trimmed.startsWith("{") && trimmed.endsWith("}")) ||
            (trimmed.startsWith("[") && trimmed.endsWith("]"))) {
            try {
                return JSON.parse(trimmed);
            }
            catch {
                return val;
            }
        }
    }
    return val;
}
/**
 * Middleware to parse stringified JSON objects/arrays sent in multipart/form-data text fields.
 * Example: FormData sending name='{"ar":"سيارة","en":"Car"}' or gallery='["http://..."]'
 */
function parseFormDataJson(req, _res, next) {
    if (!req.body || typeof req.body !== "object") {
        req.body = {};
    }
    for (const key of Object.keys(req.body)) {
        const val = req.body[key];
        if (typeof val === "string") {
            const trimmed = val.trim();
            if ((trimmed.startsWith("{") && trimmed.endsWith("}")) ||
                (trimmed.startsWith("[") && trimmed.endsWith("]"))) {
                try {
                    req.body[key] = JSON.parse(trimmed);
                }
                catch {
                    // Keep original string if not valid JSON
                }
            }
            else if (trimmed === "true") {
                req.body[key] = true;
            }
            else if (trimmed === "false") {
                req.body[key] = false;
            }
            else if (trimmed === "null") {
                req.body[key] = null;
            }
        }
        else if (val && typeof val === "object") {
            req.body[key] = parseNestedJsonStrings(val);
        }
    }
    next();
}
/**
 * Build absolute public URL for an uploaded file
 */
function getFileUrl(req, file) {
    if (file.path) {
        const rel = path_1.default.relative(uploadsDir, file.path).replace(/\\/g, "/");
        if (rel && !rel.startsWith("..")) {
            return `${req.protocol}://${req.get("host")}/uploads/${rel}`;
        }
    }
    const tenantFolder = resolveTenantFolder(req);
    const subPath = tenantFolder ? `${tenantFolder}/${file.filename}` : file.filename;
    return `${req.protocol}://${req.get("host")}/uploads/${subPath}`;
}
/**
 * Middleware for single image upload via multipart/form-data.
 * Sets req.body[fieldName] to the uploaded file's URL.
 */
function uploadSingleImage(fieldName = "image") {
    const multerMiddleware = exports.upload.single(fieldName);
    return (req, res, next) => {
        multerMiddleware(req, res, (err) => {
            if (err)
                return next(err);
            parseFormDataJson(req, res, () => {
                if (req.file) {
                    req.body[fieldName] = getFileUrl(req, req.file);
                }
                next();
            });
        });
    };
}
/**
 * Middleware for multiple images upload under the same fieldName (e.g. "image" or "gallery").
 * Appends uploaded file URLs to req.body[fieldName].
 */
function uploadMultipleImages(fieldName = "image", maxCount = 10) {
    const multerMiddleware = exports.upload.array(fieldName, maxCount);
    return (req, res, next) => {
        multerMiddleware(req, res, (err) => {
            if (err)
                return next(err);
            parseFormDataJson(req, res, () => {
                const files = req.files;
                if (files && files.length > 0) {
                    const uploadedUrls = files.map((f) => getFileUrl(req, f));
                    if (Array.isArray(req.body[fieldName])) {
                        req.body[fieldName] = [...req.body[fieldName], ...uploadedUrls];
                    }
                    else {
                        req.body[fieldName] = uploadedUrls;
                    }
                }
                next();
            });
        });
    };
}
/**
 * Middleware for handling multiple distinct image fields (e.g. banner, icon, cover_image).
 */
function uploadFieldsImages(fields) {
    const multerMiddleware = exports.upload.fields(fields);
    return (req, res, next) => {
        multerMiddleware(req, res, (err) => {
            if (err)
                return next(err);
            parseFormDataJson(req, res, () => {
                const filesMap = req.files;
                if (filesMap) {
                    for (const field of fields) {
                        const fileList = filesMap[field.name];
                        if (fileList && fileList.length > 0) {
                            if (field.maxCount === 1 || !field.maxCount) {
                                req.body[field.name] = getFileUrl(req, fileList[0]);
                            }
                            else {
                                req.body[field.name] = fileList.map((f) => getFileUrl(req, f));
                            }
                        }
                    }
                }
                next();
            });
        });
    };
}
/**
 * Middleware for dynamic image fields (e.g. image_0, image_1) in multipart/form-data.
 * Also parses stringified JSON fields in req.body.
 */
function uploadAnyImages(req, res, next) {
    const multerMiddleware = exports.upload.any();
    multerMiddleware(req, res, (err) => {
        if (err)
            return next(err);
        parseFormDataJson(req, res, next);
    });
}
const excelUpload = (0, multer_1.default)({
    storage: multer_1.default.memoryStorage(),
    limits: {
        fileSize: 5 * 1024 * 1024, // 5MB limit for Excel imports
    },
    fileFilter: (_req, file, cb) => {
        const ext = path_1.default.extname(file.originalname).toLowerCase();
        if (ext === ".xlsx") {
            cb(null, true);
        }
        else {
            cb(new BadRequest_1.BadRequest("Only .xlsx Excel files are allowed"));
        }
    },
});
/**
 * Middleware for single .xlsx Excel file upload in memory (req.file.buffer).
 */
function uploadExcelFile(fieldName = "file") {
    const multerMiddleware = excelUpload.single(fieldName);
    return (req, res, next) => {
        multerMiddleware(req, res, (err) => {
            if (err)
                return next(err);
            next();
        });
    };
}
