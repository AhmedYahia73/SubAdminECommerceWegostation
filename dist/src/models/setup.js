"use strict";
var __importDefault = (this && this.__importDefault) || function (mod) {
    return (mod && mod.__esModule) ? mod : { "default": mod };
};
Object.defineProperty(exports, "__esModule", { value: true });
const promise_1 = __importDefault(require("mysql2/promise"));
require("dotenv/config");
const syncCentralSchema_1 = require("../utils/syncCentralSchema");
async function createDatabaseAndTables() {
    const host = process.env.DB_HOST || "127.0.0.1";
    const port = Number(process.env.DB_PORT) || 3306;
    const user = process.env.DB_USER || "root";
    const password = process.env.DB_PASSWORD || "";
    const dbName = process.env.DB_CENTRAL_NAME || process.env.DB_NAME || "wegostore";
    console.log(`Connecting to MySQL on ${host}:${port} as ${user}...`);
    const connection = await promise_1.default.createConnection({
        host,
        port,
        user,
        password,
    });
    // 1. Create central database if it does not exist
    await connection.query(`CREATE DATABASE IF NOT EXISTS \`${dbName}\` CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;`);
    console.log(`✓ Database "${dbName}" checked/created successfully.`);
    // 2. Select the database
    await connection.query(`USE \`${dbName}\`;`);
    // 3. Create / sync central tables
    await connection.query("SET FOREIGN_KEY_CHECKS = 0;");
    await (0, syncCentralSchema_1.syncCentralSchema)(connection, dbName);
    // Table 1: admins
    await connection.query(`
    CREATE TABLE IF NOT EXISTS \`admins\` (
      \`id\` CHAR(36) PRIMARY KEY DEFAULT (UUID()),
      \`name\` VARCHAR(255) NOT NULL,
      \`email\` VARCHAR(255) NOT NULL UNIQUE,
      \`password\` VARCHAR(255) NOT NULL,
      \`created_at\` TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
      \`updated_at\` TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP
    ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;
  `);
    // Table 2: packages
    await connection.query(`
    CREATE TABLE IF NOT EXISTS \`packages\` (
      \`id\` CHAR(36) PRIMARY KEY DEFAULT (UUID()),
      \`name\` JSON NOT NULL,
      \`price\` DECIMAL(10, 2) NOT NULL,
      \`orders_from\` INT NOT NULL DEFAULT 0,
      \`orders_to\` INT NULL,
      \`sort\` INT NOT NULL DEFAULT 0,
      \`created_at\` TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
      \`updated_at\` TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP
    ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;
  `);
    // Table 3: payment_methods
    await connection.query(`
    CREATE TABLE IF NOT EXISTS \`payment_methods\` (
      \`id\` CHAR(36) PRIMARY KEY DEFAULT (UUID()),
      \`name\` VARCHAR(255) NOT NULL,
      \`icon\` VARCHAR(500) NOT NULL,
      \`description\` TEXT,
      \`status\` BOOLEAN NOT NULL DEFAULT 1,
      \`created_at\` TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
      \`updated_at\` TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP
    ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;
  `);
    // Table 4: users (Tenants)
    await connection.query(`
    CREATE TABLE IF NOT EXISTS \`users\` (
      \`id\` CHAR(36) PRIMARY KEY DEFAULT (UUID()),
      \`name\` VARCHAR(255) NOT NULL,
      \`email\` VARCHAR(255) NOT NULL UNIQUE,
      \`subdomain\` VARCHAR(255) NOT NULL UNIQUE,
      \`phone\` VARCHAR(50) NOT NULL UNIQUE,
      \`password\` VARCHAR(255) NOT NULL,
      \`package_id\` CHAR(36),
      \`orders_from\` INT NOT NULL DEFAULT 0,
      \`orders_to\` INT DEFAULT 0,
      \`orders\` INT NOT NULL DEFAULT 0,
      \`upgrade_notified\` BOOLEAN NOT NULL DEFAULT 0,
      \`wallet\` DECIMAL(10, 2) NOT NULL DEFAULT 0.00,
      \`start_date\` DATE,
      \`end_date\` DATE,
      \`date_blocked\` DATE NULL,
      \`custom_domain\` VARCHAR(255) NULL UNIQUE,
      \`custom_domain_status\` ENUM('pending_dns', 'active', 'failed', 'disabled') NULL,
      \`custom_domain_ssl\` BOOLEAN NOT NULL DEFAULT 0,
      \`custom_domain_created_at\` TIMESTAMP NULL,
      \`custom_domain_verified_at\` TIMESTAMP NULL,
      \`created_at\` TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
      \`updated_at\` TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
      CONSTRAINT \`fk_users_package\` FOREIGN KEY (\`package_id\`) REFERENCES \`packages\` (\`id\`) ON DELETE SET NULL
    ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;
  `);
    // Table 5: orders
    await connection.query(`
    CREATE TABLE IF NOT EXISTS \`orders\` (
      \`id\` CHAR(36) PRIMARY KEY DEFAULT (UUID()),
      \`user_id\` CHAR(36) NOT NULL,
      \`total\` DECIMAL(10, 2) NOT NULL,
      \`created_at\` TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
      \`updated_at\` TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
      CONSTRAINT \`fk_orders_user\` FOREIGN KEY (\`user_id\`) REFERENCES \`users\` (\`id\`) ON DELETE CASCADE
    ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;
  `);
    // Table 6: user_orders
    await connection.query(`
    CREATE TABLE IF NOT EXISTS \`user_orders\` (
      \`id\` CHAR(36) PRIMARY KEY DEFAULT (UUID()),
      \`package_id\` CHAR(36) NOT NULL,
      \`price\` DECIMAL(10, 2) NOT NULL,
      \`user_id\` CHAR(36) NOT NULL,
      \`payment_method_id\` CHAR(36),
      \`payment_method\` VARCHAR(255) NOT NULL DEFAULT 'manuel',
      \`status\` ENUM('pending', 'approve', 'reject', 'faild') NOT NULL DEFAULT 'pending',
      \`reject_reason\` TEXT,
      \`receipt\` VARCHAR(500),
      \`transaction_id\` VARCHAR(255),
      \`created_at\` TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
      \`updated_at\` TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
      CONSTRAINT \`fk_user_orders_package\` FOREIGN KEY (\`package_id\`) REFERENCES \`packages\` (\`id\`) ON DELETE RESTRICT,
      CONSTRAINT \`fk_user_orders_user\` FOREIGN KEY (\`user_id\`) REFERENCES \`users\` (\`id\`) ON DELETE CASCADE,
      CONSTRAINT \`fk_user_orders_payment_method\` FOREIGN KEY (\`payment_method_id\`) REFERENCES \`payment_methods\` (\`id\`) ON DELETE SET NULL
    ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;
  `);
    // Table 7: wallet_orders
    await connection.query(`
    CREATE TABLE IF NOT EXISTS \`wallet_orders\` (
      \`id\` CHAR(36) PRIMARY KEY DEFAULT (UUID()),
      \`wallet\` DECIMAL(10, 2) NOT NULL,
      \`user_id\` CHAR(36) NOT NULL,
      \`status\` ENUM('pending', 'approve', 'reject', 'faild') NOT NULL DEFAULT 'pending',
      \`reject_reason\` TEXT,
      \`receipt\` VARCHAR(500),
      \`transaction_id\` VARCHAR(255),
      \`created_at\` TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
      \`updated_at\` TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
      CONSTRAINT \`fk_wallet_orders_user\` FOREIGN KEY (\`user_id\`) REFERENCES \`users\` (\`id\`) ON DELETE CASCADE
    ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;
  `);
    // Table 8: themes
    await connection.query(`
    CREATE TABLE IF NOT EXISTS \`themes\` (
      \`id\` CHAR(36) PRIMARY KEY DEFAULT (UUID()),
      \`name\` VARCHAR(255) NOT NULL UNIQUE,
      \`status\` BOOLEAN NOT NULL DEFAULT true,
      \`created_at\` TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
      \`updated_at\` TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP
    ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;
  `);
    await connection.query("SET FOREIGN_KEY_CHECKS = 1;");
    console.log(`✓ All 8 central tables verified/created successfully in "${dbName}":`);
    console.log(`  - admins`);
    console.log(`  - packages`);
    console.log(`  - payment_methods`);
    console.log(`  - users`);
    console.log(`  - orders`);
    console.log(`  - user_orders`);
    console.log(`  - wallet_orders`);
    console.log(`  - themes`);
    await connection.end();
}
createDatabaseAndTables().catch((err) => {
    console.error("❌ Fatal error setting up central database:", err);
    process.exit(1);
});
