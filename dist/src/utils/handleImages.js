"use strict";
var __importDefault = (this && this.__importDefault) || function (mod) {
    return (mod && mod.__esModule) ? mod : { "default": mod };
};
Object.defineProperty(exports, "__esModule", { value: true });
exports.uploadImage = uploadImage;
exports.deleteImage = deleteImage;
exports.updateImage = updateImage;
const path_1 = __importDefault(require("path"));
const promises_1 = __importDefault(require("fs/promises"));
const upload_1 = require("../middlewares/upload");
/**
 * 1. Process and resolve image URL to store in DB.
 * Accepts:
 * - A Multer file object
 * - An existing HTTP(S) URL
 * - A relative path (e.g. "uploads/xxx.png")
 */
async function uploadImage(req, fileOrUrl, _folder = "uploads") {
    if (!fileOrUrl)
        return "";
    // If a Multer file was passed
    if (typeof fileOrUrl === "object" && "filename" in fileOrUrl) {
        return (0, upload_1.getFileUrl)(req, fileOrUrl);
    }
    if (typeof fileOrUrl === "string") {
        // If it's already an absolute URL
        if (fileOrUrl.startsWith("http://") || fileOrUrl.startsWith("https://")) {
            return fileOrUrl;
        }
        // If it's a relative path starting with uploads
        const clean = fileOrUrl.startsWith("/") ? fileOrUrl.slice(1) : fileOrUrl;
        if (clean.startsWith("uploads/")) {
            return `${req.protocol}://${req.get("host")}/${clean}`;
        }
        // Default to uploads folder
        return `${req.protocol}://${req.get("host")}/uploads/${clean}`;
    }
    return "";
}
/**
 * 2. Delete an existing image physically from `uploads` folder.
 * Accepts full URL or relative path.
 */
async function deleteImage(imageUrlOrPath) {
    if (!imageUrlOrPath)
        return false;
    try {
        let relativePath = imageUrlOrPath;
        if (imageUrlOrPath.startsWith("http://") || imageUrlOrPath.startsWith("https://")) {
            const url = new URL(imageUrlOrPath);
            relativePath = url.pathname.startsWith("/")
                ? url.pathname.slice(1)
                : url.pathname;
        }
        const filePath = path_1.default.join(__dirname, "../..", relativePath);
        await promises_1.default.access(filePath);
        await promises_1.default.unlink(filePath);
        return true;
    }
    catch (err) {
        return false;
    }
}
/**
 * 3. Update an image: deletes old image (if it changed) and returns new URL.
 */
async function updateImage(req, newFileOrUrl, folder = "uploads", oldImageUrlOrPath) {
    const newUrl = await uploadImage(req, newFileOrUrl, folder);
    if (oldImageUrlOrPath && newUrl && oldImageUrlOrPath !== newUrl) {
        await deleteImage(oldImageUrlOrPath);
    }
    return newUrl;
}
