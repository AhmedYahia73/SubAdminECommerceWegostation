"use strict";
var __importDefault = (this && this.__importDefault) || function (mod) {
    return (mod && mod.__esModule) ? mod : { "default": mod };
};
Object.defineProperty(exports, "__esModule", { value: true });
exports.centralDb = void 0;
const mysql2_1 = require("drizzle-orm/mysql2");
const promise_1 = __importDefault(require("mysql2/promise"));
require("dotenv/config");
const centralPool = promise_1.default.createPool({
    host: process.env.DB_HOST || "localhost",
    user: process.env.DB_USER || "root",
    password: process.env.DB_PASSWORD || "",
    database: process.env.DB_CENTRAL_NAME || process.env.DB_NAME || "systigo",
    waitForConnections: true,
    connectionLimit: 10,
    queueLimit: 0,
});
exports.centralDb = (0, mysql2_1.drizzle)(centralPool);
