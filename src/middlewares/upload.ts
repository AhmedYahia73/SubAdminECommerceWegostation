import multer from "multer";
import path from "path";
import fs from "fs";
import { Request, Response, NextFunction } from "express";
import { v4 as uuidv4 } from "uuid";
import { BadRequest } from "../Errors/BadRequest";

const uploadsDir = path.join(__dirname, "../..", "uploads");
if (!fs.existsSync(uploadsDir)) {
  fs.mkdirSync(uploadsDir, { recursive: true });
}

function resolveTenantFolder(req: Request): string {
  const headerSub = Array.isArray(req.headers["x-subdomain"])
    ? req.headers["x-subdomain"][0]
    : req.headers["x-subdomain"];
  let raw = (req as any).subdomain || headerSub || "";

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

const storage = multer.diskStorage({
  destination: (req, _file, cb) => {
    const tenantFolder = resolveTenantFolder(req);
    const targetDir = tenantFolder ? path.join(uploadsDir, tenantFolder) : uploadsDir;
    if (!fs.existsSync(targetDir)) {
      fs.mkdirSync(targetDir, { recursive: true });
    }
    cb(null, targetDir);
  },
  filename: (_req, file, cb) => {
    const ext = path.extname(file.originalname).toLowerCase() || ".png";
    cb(null, `${uuidv4()}${ext}`);
  },
});

const fileFilter = (
  _req: any,
  file: Express.Multer.File,
  cb: multer.FileFilterCallback
) => {
  if (file.mimetype.startsWith("image/")) {
    cb(null, true);
  } else {
    cb(new BadRequest("Only image files are allowed"));
  }
};

export const upload = multer({
  storage,
  fileFilter,
  limits: {
    fileSize: 15 * 1024 * 1024, // 15MB limit per file
  },
});

function parseNestedJsonStrings(val: unknown): unknown {
  if (Array.isArray(val)) {
    return val.map(parseNestedJsonStrings);
  }
  if (val && typeof val === "object") {
    const obj = val as Record<string, unknown>;
    for (const k of Object.keys(obj)) {
      obj[k] = parseNestedJsonStrings(obj[k]);
    }
    return obj;
  }
  if (typeof val === "string") {
    const trimmed = val.trim();
    if (
      (trimmed.startsWith("{") && trimmed.endsWith("}")) ||
      (trimmed.startsWith("[") && trimmed.endsWith("]"))
    ) {
      try {
        return JSON.parse(trimmed);
      } catch {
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
export function parseFormDataJson(req: Request, _res: Response, next: NextFunction) {
  if (!req.body || typeof req.body !== "object") {
    req.body = {};
  }
  for (const key of Object.keys(req.body)) {
    const val = req.body[key];
    if (typeof val === "string") {
      const trimmed = val.trim();
      if (
        (trimmed.startsWith("{") && trimmed.endsWith("}")) ||
        (trimmed.startsWith("[") && trimmed.endsWith("]"))
      ) {
        try {
          req.body[key] = JSON.parse(trimmed);
        } catch {
          // Keep original string if not valid JSON
        }
      } else if (trimmed === "true") {
        req.body[key] = true;
      } else if (trimmed === "false") {
        req.body[key] = false;
      } else if (trimmed === "null") {
        req.body[key] = null;
      }
    } else if (val && typeof val === "object") {
      req.body[key] = parseNestedJsonStrings(val);
    }
  }
  next();
}

/**
 * Build absolute public URL for an uploaded file
 */
export function getFileUrl(req: Request, file: Express.Multer.File): string {
  if (file.path) {
    const rel = path.relative(uploadsDir, file.path).replace(/\\/g, "/");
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
export function uploadSingleImage(fieldName: string = "image") {
  const multerMiddleware = upload.single(fieldName);
  return (req: Request, res: Response, next: NextFunction) => {
    multerMiddleware(req, res, (err: any) => {
      if (err) return next(err);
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
export function uploadMultipleImages(fieldName: string = "image", maxCount: number = 10) {
  const multerMiddleware = upload.array(fieldName, maxCount);
  return (req: Request, res: Response, next: NextFunction) => {
    multerMiddleware(req, res, (err: any) => {
      if (err) return next(err);
      parseFormDataJson(req, res, () => {
        const files = req.files as Express.Multer.File[] | undefined;
        if (files && files.length > 0) {
          const uploadedUrls = files.map((f) => getFileUrl(req, f));
          if (Array.isArray(req.body[fieldName])) {
            req.body[fieldName] = [...req.body[fieldName], ...uploadedUrls];
          } else {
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
export function uploadFieldsImages(fields: { name: string; maxCount?: number }[]) {
  const multerMiddleware = upload.fields(fields);
  return (req: Request, res: Response, next: NextFunction) => {
    multerMiddleware(req, res, (err: any) => {
      if (err) return next(err);
      parseFormDataJson(req, res, () => {
        const filesMap = req.files as { [fieldname: string]: Express.Multer.File[] } | undefined;
        if (filesMap) {
          for (const field of fields) {
            const fileList = filesMap[field.name];
            if (fileList && fileList.length > 0) {
              if (field.maxCount === 1 || !field.maxCount) {
                req.body[field.name] = getFileUrl(req, fileList[0]);
              } else {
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
export function uploadAnyImages(req: Request, res: Response, next: NextFunction) {
  const multerMiddleware = upload.any();
  multerMiddleware(req, res, (err: any) => {
    if (err) return next(err);
    parseFormDataJson(req, res, next);
  });
}

const excelUpload = multer({
  storage: multer.memoryStorage(),
  limits: {
    fileSize: 5 * 1024 * 1024, // 5MB limit for Excel imports
  },
  fileFilter: (_req, file, cb) => {
    const ext = path.extname(file.originalname).toLowerCase();
    if (ext === ".xlsx") {
      cb(null, true);
    } else {
      cb(new BadRequest("Only .xlsx Excel files are allowed"));
    }
  },
});

/**
 * Middleware for single .xlsx Excel file upload in memory (req.file.buffer).
 */
export function uploadExcelFile(fieldName: string = "file") {
  const multerMiddleware = excelUpload.single(fieldName);
  return (req: Request, res: Response, next: NextFunction) => {
    multerMiddleware(req, res, (err: any) => {
      if (err) return next(err);
      next();
    });
  };
}
