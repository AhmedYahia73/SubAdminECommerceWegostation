"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.TENANT_TABLE_DEFINITIONS = void 0;
exports.createTenantSchema = createTenantSchema;
exports.migrateTenantSchema = migrateTenantSchema;
exports.migrateAllTenants = migrateAllTenants;
exports.renameTenantSchema = renameTenantSchema;
exports.deleteTenantSchema = deleteTenantSchema;
const db_1 = require("../models/db");
const defaultColorSeedService_1 = require("./defaultColorSeedService");
const tenantSchema_1 = require("./tenantSchema");
const defaultFinancialAccountSeed_1 = require("./tenantSchema/defaultFinancialAccountSeed");
/**
 * Canonical Table Definitions for All 21 Tenant Tables.
 * This is the SINGLE SOURCE OF TRUTH for both:
 * 1. createTenantSchema (for new tenants)
 * 2. migrateTenantSchema / db:migrate:tenants (for existing tenants)
 */
exports.TENANT_TABLE_DEFINITIONS = [
    // 1. Languages (lang)
    {
        name: "lang",
        columns: [
            { name: "id", definition: "CHAR(36) PRIMARY KEY DEFAULT (UUID())" },
            { name: "name", definition: "VARCHAR(100) NOT NULL" },
            { name: "status", definition: "BOOLEAN NOT NULL DEFAULT 1" },
            { name: "created_at", definition: "TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP" },
            { name: "updated_at", definition: "TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP" },
        ],
        createSql: (db) => `
      CREATE TABLE IF NOT EXISTS \`${db}\`.\`lang\` (
        \`id\` CHAR(36) PRIMARY KEY DEFAULT (UUID()),
        \`name\` VARCHAR(100) NOT NULL,
        \`status\` BOOLEAN NOT NULL DEFAULT 1,
        \`created_at\` TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
        \`updated_at\` TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP
      ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;
    `,
    },
    // 2. Roles (role)
    {
        name: "role",
        columns: [
            { name: "id", definition: "CHAR(36) PRIMARY KEY DEFAULT (UUID())" },
            { name: "name", definition: "VARCHAR(255) NOT NULL" },
            { name: "created_at", definition: "TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP" },
            { name: "updated_at", definition: "TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP" },
        ],
        createSql: (db) => `
      CREATE TABLE IF NOT EXISTS \`${db}\`.\`role\` (
        \`id\` CHAR(36) PRIMARY KEY DEFAULT (UUID()),
        \`name\` VARCHAR(255) NOT NULL,
        \`created_at\` TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
        \`updated_at\` TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP
      ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;
    `,
    },
    // 3. Permissions (perimission)
    {
        name: "perimission",
        columns: [
            { name: "id", definition: "CHAR(36) PRIMARY KEY DEFAULT (UUID())" },
            { name: "role_id", definition: "CHAR(36) NOT NULL" },
            { name: "permission", definition: "VARCHAR(255) NOT NULL" },
            { name: "actions", definition: "JSON NOT NULL" },
            { name: "created_at", definition: "TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP" },
            { name: "updated_at", definition: "TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP" },
        ],
        createSql: (db) => `
      CREATE TABLE IF NOT EXISTS \`${db}\`.\`perimission\` (
        \`id\` CHAR(36) PRIMARY KEY DEFAULT (UUID()),
        \`role_id\` CHAR(36) NOT NULL,
        \`permission\` VARCHAR(255) NOT NULL,
        \`actions\` JSON NOT NULL,
        \`created_at\` TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
        \`updated_at\` TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
        CONSTRAINT \`fk_permission_role_${db}\` FOREIGN KEY (\`role_id\`) REFERENCES \`${db}\`.\`role\` (\`id\`) ON DELETE CASCADE
      ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;
    `,
    },
    // 4. Admins (admin)
    {
        name: "admin",
        columns: [
            { name: "id", definition: "CHAR(36) PRIMARY KEY DEFAULT (UUID())" },
            { name: "name", definition: "VARCHAR(255) NOT NULL" },
            { name: "email", definition: "VARCHAR(255) NOT NULL UNIQUE" },
            { name: "phone", definition: "VARCHAR(50) NOT NULL UNIQUE" },
            { name: "password", definition: "VARCHAR(255) NOT NULL" },
            { name: "code", definition: "VARCHAR(20) NULL" },
            { name: "role_id", definition: "CHAR(36) NOT NULL" },
            { name: "status", definition: "BOOLEAN NOT NULL DEFAULT 1" },
            { name: "created_at", definition: "TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP" },
            { name: "updated_at", definition: "TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP" },
        ],
        createSql: (db) => `
      CREATE TABLE IF NOT EXISTS \`${db}\`.\`admin\` (
        \`id\` CHAR(36) PRIMARY KEY DEFAULT (UUID()),
        \`name\` VARCHAR(255) NOT NULL,
        \`email\` VARCHAR(255) NOT NULL UNIQUE,
        \`phone\` VARCHAR(50) NOT NULL UNIQUE,
        \`password\` VARCHAR(255) NOT NULL,
        \`code\` VARCHAR(20) NULL,
        \`role_id\` CHAR(36) NOT NULL,
        \`status\` BOOLEAN NOT NULL DEFAULT 1,
        \`created_at\` TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
        \`updated_at\` TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
        CONSTRAINT \`fk_admin_role_${db}\` FOREIGN KEY (\`role_id\`) REFERENCES \`${db}\`.\`role\` (\`id\`) ON DELETE RESTRICT
      ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;
    `,
    },
    // 5. Staff (staff)
    {
        name: "staff",
        columns: [
            { name: "id", definition: "CHAR(36) PRIMARY KEY DEFAULT (UUID())" },
            { name: "name", definition: "VARCHAR(255) NOT NULL" },
            { name: "email", definition: "VARCHAR(255) NOT NULL UNIQUE" },
            { name: "phone", definition: "VARCHAR(50) NOT NULL UNIQUE" },
            { name: "password", definition: "VARCHAR(255) NOT NULL" },
            { name: "role_id", definition: "CHAR(36) NOT NULL" },
            { name: "created_at", definition: "TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP" },
            { name: "updated_at", definition: "TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP" },
        ],
        createSql: (db) => `
      CREATE TABLE IF NOT EXISTS \`${db}\`.\`staff\` (
        \`id\` CHAR(36) PRIMARY KEY DEFAULT (UUID()),
        \`name\` VARCHAR(255) NOT NULL,
        \`email\` VARCHAR(255) NOT NULL UNIQUE,
        \`phone\` VARCHAR(50) NOT NULL UNIQUE,
        \`password\` VARCHAR(255) NOT NULL,
        \`role_id\` CHAR(36) NOT NULL,
        \`created_at\` TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
        \`updated_at\` TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
        CONSTRAINT \`fk_staff_role_${db}\` FOREIGN KEY (\`role_id\`) REFERENCES \`${db}\`.\`role\` (\`id\`) ON DELETE RESTRICT
      ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;
    `,
    },
    // 5. Customers (customer)
    {
        name: "customer",
        columns: [
            { name: "id", definition: "CHAR(36) PRIMARY KEY DEFAULT (UUID())" },
            { name: "name", definition: "VARCHAR(255) NOT NULL" },
            { name: "phone", definition: "VARCHAR(50) NOT NULL UNIQUE" },
            { name: "whats_app", definition: "VARCHAR(50) NULL" },
            { name: "email", definition: "VARCHAR(255) NULL UNIQUE" },
            { name: "address", definition: "VARCHAR(255) NULL" },
            { name: "city_id", definition: "CHAR(36) NULL" },
            { name: "note", definition: "TEXT NULL" },
            { name: "group_id", definition: "CHAR(36) NULL" },
            { name: "order_num", definition: "INT NOT NULL DEFAULT 0" },
            { name: "order_sum", definition: "INT NOT NULL DEFAULT 0" },
            { name: "allow_due", definition: "BOOLEAN NOT NULL DEFAULT FALSE" },
            { name: "allow_installment", definition: "BOOLEAN NOT NULL DEFAULT FALSE" },
            { name: "image", definition: "VARCHAR(500) NULL" },
            { name: "password", definition: "VARCHAR(255) NULL" },
            { name: "code", definition: "VARCHAR(20) NULL" },
            { name: "created_at", definition: "TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP" },
            { name: "updated_at", definition: "TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP" },
        ],
        createSql: (db) => `
      CREATE TABLE IF NOT EXISTS \`${db}\`.\`customer\` (
        \`id\` CHAR(36) PRIMARY KEY DEFAULT (UUID()),
        \`name\` VARCHAR(255) NOT NULL,
        \`phone\` VARCHAR(50) NOT NULL UNIQUE,
        \`whats_app\` VARCHAR(50) NULL,
        \`email\` VARCHAR(255) NULL UNIQUE,
        \`address\` VARCHAR(255) NULL,
        \`city_id\` CHAR(36) NULL,
        \`note\` TEXT NULL,
        \`group_id\` CHAR(36) NULL,
        \`order_num\` INT NOT NULL DEFAULT 0,
        \`order_sum\` INT NOT NULL DEFAULT 0,
        \`allow_due\` BOOLEAN NOT NULL DEFAULT FALSE,
        \`allow_installment\` BOOLEAN NOT NULL DEFAULT FALSE,
        \`image\` VARCHAR(500) NULL,
        \`password\` VARCHAR(255) NULL,
        \`code\` VARCHAR(20) NULL,
        \`created_at\` TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
        \`updated_at\` TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP
      ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;
    `,
    },
    // 6. Cities (city)
    {
        name: "city",
        columns: [
            { name: "id", definition: "CHAR(36) PRIMARY KEY DEFAULT (UUID())" },
            { name: "name", definition: "JSON NOT NULL" },
            { name: "status", definition: "BOOLEAN NOT NULL DEFAULT 1" },
            { name: "created_at", definition: "TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP" },
            { name: "updated_at", definition: "TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP" },
        ],
        createSql: (db) => `
      CREATE TABLE IF NOT EXISTS \`${db}\`.\`city\` (
        \`id\` CHAR(36) PRIMARY KEY DEFAULT (UUID()),
        \`name\` JSON NOT NULL,
        \`status\` BOOLEAN NOT NULL DEFAULT 1,
        \`created_at\` TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
        \`updated_at\` TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP
      ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;
    `,
    },
    // 7. Zones (zone)
    {
        name: "zone",
        columns: [
            { name: "id", definition: "CHAR(36) PRIMARY KEY DEFAULT (UUID())" },
            { name: "name", definition: "JSON NOT NULL" },
            { name: "city_id", definition: "CHAR(36) NOT NULL" },
            { name: "price", definition: "DECIMAL(10, 2) NOT NULL DEFAULT '0.00'" },
            { name: "status", definition: "BOOLEAN NOT NULL DEFAULT 1" },
            { name: "created_at", definition: "TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP" },
            { name: "updated_at", definition: "TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP" },
        ],
        createSql: (db) => `
      CREATE TABLE IF NOT EXISTS \`${db}\`.\`zone\` (
        \`id\` CHAR(36) PRIMARY KEY DEFAULT (UUID()),
        \`name\` JSON NOT NULL,
        \`city_id\` CHAR(36) NOT NULL,
        \`price\` DECIMAL(10, 2) NOT NULL DEFAULT '0.00',
        \`status\` BOOLEAN NOT NULL DEFAULT 1,
        \`created_at\` TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
        \`updated_at\` TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
        CONSTRAINT \`fk_zone_city_${db}\` FOREIGN KEY (\`city_id\`) REFERENCES \`${db}\`.\`city\` (\`id\`) ON DELETE CASCADE
      ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;
    `,
    },
    // 8. Addresses (address)
    {
        name: "address",
        columns: [
            { name: "id", definition: "CHAR(36) PRIMARY KEY DEFAULT (UUID())" },
            { name: "customer_id", definition: "CHAR(36) NULL" },
            { name: "city_id", definition: "CHAR(36) NOT NULL" },
            { name: "zone_id", definition: "CHAR(36) NOT NULL" },
            { name: "building_num", definition: "VARCHAR(50) NULL" },
            { name: "floor", definition: "VARCHAR(50) NULL" },
            { name: "address", definition: "TEXT NOT NULL" },
            { name: "street", definition: "VARCHAR(255) NULL" },
            { name: "additional_data", definition: "TEXT NULL" },
            { name: "lat", definition: "DECIMAL(10, 8) NULL" },
            { name: "lng", definition: "DECIMAL(11, 8) NULL" },
            { name: "created_at", definition: "TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP" },
            { name: "updated_at", definition: "TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP" },
        ],
        createSql: (db) => `
      CREATE TABLE IF NOT EXISTS \`${db}\`.\`address\` (
        \`id\` CHAR(36) PRIMARY KEY DEFAULT (UUID()),
        \`customer_id\` CHAR(36) NULL,
        \`city_id\` CHAR(36) NOT NULL,
        \`zone_id\` CHAR(36) NOT NULL,
        \`building_num\` VARCHAR(50) NULL,
        \`floor\` VARCHAR(50) NULL,
        \`address\` TEXT NOT NULL,
        \`street\` VARCHAR(255) NULL,
        \`additional_data\` TEXT NULL,
        \`lat\` DECIMAL(10, 8) NULL,
        \`lng\` DECIMAL(11, 8) NULL,
        \`created_at\` TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
        \`updated_at\` TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
        CONSTRAINT \`fk_address_customer_${db}\` FOREIGN KEY (\`customer_id\`) REFERENCES \`${db}\`.\`customer\` (\`id\`) ON DELETE CASCADE,
        CONSTRAINT \`fk_address_city_${db}\` FOREIGN KEY (\`city_id\`) REFERENCES \`${db}\`.\`city\` (\`id\`) ON DELETE RESTRICT,
        CONSTRAINT \`fk_address_zone_${db}\` FOREIGN KEY (\`zone_id\`) REFERENCES \`${db}\`.\`zone\` (\`id\`) ON DELETE RESTRICT
      ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;
    `,
    },
    // Measurement Points (measurement_points)
    {
        name: "measurement_points",
        columns: [
            { name: "id", definition: "CHAR(36) PRIMARY KEY DEFAULT (UUID())" },
            { name: "name", definition: "JSON NOT NULL" },
            { name: "created_at", definition: "TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP" },
            { name: "updated_at", definition: "TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP" },
        ],
        createSql: (db) => `
      CREATE TABLE IF NOT EXISTS \`${db}\`.\`measurement_points\` (
        \`id\` CHAR(36) PRIMARY KEY DEFAULT (UUID()),
        \`name\` JSON NOT NULL,
        \`created_at\` TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
        \`updated_at\` TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP
      ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;
    `,
    },
    // Size Charts (size_charts)
    {
        name: "size_charts",
        columns: [
            { name: "id", definition: "CHAR(36) PRIMARY KEY DEFAULT (UUID())" },
            { name: "name", definition: "JSON NOT NULL" },
            { name: "description", definition: "JSON NULL" },
            { name: "images", definition: "JSON NULL" },
            { name: "fit_type", definition: "ENUM('slim', 'regular', 'relaxed', 'oversized') NULL" },
            { name: "stretch_type", definition: "ENUM('no_stretch', 'slight_stretch', 'medium_stretch', 'high_stretch') NULL" },
            { name: "has_inches", definition: "BOOLEAN NOT NULL DEFAULT FALSE" },
            { name: "has_cm", definition: "BOOLEAN NOT NULL DEFAULT TRUE" },
            { name: "created_at", definition: "TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP" },
            { name: "updated_at", definition: "TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP" },
        ],
        createSql: (db) => `
      CREATE TABLE IF NOT EXISTS \`${db}\`.\`size_charts\` (
        \`id\` CHAR(36) PRIMARY KEY DEFAULT (UUID()),
        \`name\` JSON NOT NULL,
        \`description\` JSON NULL,
        \`images\` JSON NULL,
        \`fit_type\` ENUM('slim', 'regular', 'relaxed', 'oversized') NULL,
        \`stretch_type\` ENUM('no_stretch', 'slight_stretch', 'medium_stretch', 'high_stretch') NULL,
        \`has_inches\` BOOLEAN NOT NULL DEFAULT FALSE,
        \`has_cm\` BOOLEAN NOT NULL DEFAULT TRUE,
        \`created_at\` TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
        \`updated_at\` TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP
      ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;
    `,
    },
    // 9. Categories (category)
    {
        name: "category",
        columns: [
            { name: "id", definition: "CHAR(36) PRIMARY KEY DEFAULT (UUID())" },
            { name: "name", definition: "JSON NOT NULL" },
            { name: "category_id", definition: "CHAR(36) NULL" },
            { name: "order_number", definition: "INT NOT NULL DEFAULT 0" },
            { name: "featured", definition: "BOOLEAN NOT NULL DEFAULT FALSE" },
            { name: "banner", definition: "VARCHAR(500) NULL" },
            { name: "cover_image", definition: "VARCHAR(500) NULL" },
            { name: "size_chart_id", definition: "CHAR(36) NULL" },
            { name: "created_at", definition: "TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP" },
            { name: "updated_at", definition: "TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP" },
        ],
        createSql: (db) => `
      CREATE TABLE IF NOT EXISTS \`${db}\`.\`category\` (
        \`id\` CHAR(36) PRIMARY KEY DEFAULT (UUID()),
        \`name\` JSON NOT NULL,
        \`category_id\` CHAR(36) NULL,
        \`order_number\` INT NOT NULL DEFAULT 0,
        \`featured\` BOOLEAN NOT NULL DEFAULT FALSE,
        \`banner\` VARCHAR(500) NULL,
        \`cover_image\` VARCHAR(500) NULL,
        \`size_chart_id\` CHAR(36) NULL,
        \`created_at\` TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
        \`updated_at\` TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
        CONSTRAINT \`fk_category_parent_${db}\` FOREIGN KEY (\`category_id\`) REFERENCES \`${db}\`.\`category\` (\`id\`) ON DELETE SET NULL,
        CONSTRAINT \`fk_category_size_chart_${db}\` FOREIGN KEY (\`size_chart_id\`) REFERENCES \`${db}\`.\`size_charts\` (\`id\`) ON DELETE SET NULL
      ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;
    `,
    },
    // 10. Brands (brand)
    {
        name: "brand",
        columns: [
            { name: "id", definition: "CHAR(36) PRIMARY KEY DEFAULT (UUID())" },
            { name: "name", definition: "VARCHAR(255) NOT NULL" },
            { name: "logo", definition: "VARCHAR(500) NOT NULL" },
            { name: "featured", definition: "BOOLEAN NOT NULL DEFAULT FALSE" },
            { name: "created_at", definition: "TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP" },
            { name: "updated_at", definition: "TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP" },
        ],
        createSql: (db) => `
      CREATE TABLE IF NOT EXISTS \`${db}\`.\`brand\` (
        \`id\` CHAR(36) PRIMARY KEY DEFAULT (UUID()),
        \`name\` VARCHAR(255) NOT NULL,
        \`logo\` VARCHAR(500) NOT NULL,
        \`featured\` BOOLEAN NOT NULL DEFAULT FALSE,
        \`created_at\` TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
        \`updated_at\` TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP
      ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;
    `,
    },
    // 11. Discounts (discount)
    {
        name: "discount",
        columns: [
            { name: "id", definition: "CHAR(36) PRIMARY KEY DEFAULT (UUID())" },
            { name: "name", definition: "JSON NOT NULL" },
            { name: "type", definition: "ENUM('percentage', 'value') NOT NULL" },
            { name: "amount", definition: "DECIMAL(10, 2) NOT NULL" },
            { name: "status", definition: "BOOLEAN NOT NULL DEFAULT 1" },
            { name: "created_at", definition: "TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP" },
            { name: "updated_at", definition: "TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP" },
        ],
        createSql: (db) => `
      CREATE TABLE IF NOT EXISTS \`${db}\`.\`discount\` (
        \`id\` CHAR(36) PRIMARY KEY DEFAULT (UUID()),
        \`name\` JSON NOT NULL,
        \`type\` ENUM('percentage', 'value') NOT NULL,
        \`amount\` DECIMAL(10, 2) NOT NULL,
        \`status\` BOOLEAN NOT NULL DEFAULT 1,
        \`created_at\` TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
        \`updated_at\` TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP
      ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;
    `,
    },
    // 12. Flash Discounts (flash_discount)
    {
        name: "flash_discount",
        columns: [
            { name: "id", definition: "CHAR(36) PRIMARY KEY DEFAULT (UUID())" },
            { name: "name", definition: "JSON NOT NULL" },
            { name: "type", definition: "ENUM('percentage', 'value') NOT NULL" },
            { name: "amount", definition: "DECIMAL(10, 2) NOT NULL" },
            { name: "status", definition: "BOOLEAN NOT NULL DEFAULT 1" },
            { name: "start_date", definition: "TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP" },
            { name: "end_date", definition: "TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP" },
            { name: "created_at", definition: "TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP" },
            { name: "updated_at", definition: "TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP" },
        ],
        createSql: (db) => `
      CREATE TABLE IF NOT EXISTS \`${db}\`.\`flash_discount\` (
        \`id\` CHAR(36) PRIMARY KEY DEFAULT (UUID()),
        \`name\` JSON NOT NULL,
        \`type\` ENUM('percentage', 'value') NOT NULL,
        \`amount\` DECIMAL(10, 2) NOT NULL,
        \`status\` BOOLEAN NOT NULL DEFAULT 1,
        \`start_date\` TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
        \`end_date\` TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
        \`created_at\` TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
        \`updated_at\` TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP
      ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;
    `,
    },
    // 14. Warranties (warranty)
    {
        name: "warranty",
        columns: [
            { name: "id", definition: "CHAR(36) PRIMARY KEY DEFAULT (UUID())" },
            { name: "text", definition: "JSON NOT NULL" },
            { name: "logo", definition: "VARCHAR(500) NULL" },
            { name: "period", definition: "VARCHAR(100) NULL" },
            { name: "created_at", definition: "TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP" },
            { name: "updated_at", definition: "TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP" },
        ],
        createSql: (db) => `
      CREATE TABLE IF NOT EXISTS \`${db}\`.\`warranty\` (
        \`id\` CHAR(36) PRIMARY KEY DEFAULT (UUID()),
        \`text\` JSON NOT NULL,
        \`logo\` VARCHAR(500) NULL,
        \`period\` VARCHAR(100) NULL,
        \`created_at\` TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
        \`updated_at\` TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP
      ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;
    `,
    },
    // 15. Taxes (tax)
    {
        name: "tax",
        columns: [
            { name: "id", definition: "CHAR(36) PRIMARY KEY DEFAULT (UUID())" },
            { name: "name", definition: "JSON NOT NULL" },
            { name: "amount", definition: "DECIMAL(10, 2) NOT NULL" },
            { name: "type", definition: "ENUM('percentage', 'value') NOT NULL" },
            { name: "status", definition: "BOOLEAN NOT NULL DEFAULT 1" },
            { name: "created_at", definition: "TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP" },
            { name: "updated_at", definition: "TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP" },
        ],
        createSql: (db) => `
      CREATE TABLE IF NOT EXISTS \`${db}\`.\`tax\` (
        \`id\` CHAR(36) PRIMARY KEY DEFAULT (UUID()),
        \`name\` JSON NOT NULL,
        \`amount\` DECIMAL(10, 2) NOT NULL,
        \`type\` ENUM('percentage', 'value') NOT NULL,
        \`status\` BOOLEAN NOT NULL DEFAULT 1,
        \`created_at\` TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
        \`updated_at\` TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP
      ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;
    `,
    },
    // 16. Payment Methods (payment_method)
    {
        name: "payment_method",
        columns: [
            { name: "id", definition: "CHAR(36) PRIMARY KEY DEFAULT (UUID())" },
            { name: "name", definition: "JSON NOT NULL" },
            { name: "description", definition: "TEXT NULL" },
            { name: "icon", definition: "VARCHAR(500) NOT NULL" },
            { name: "status", definition: "BOOLEAN NOT NULL DEFAULT 1" },
            { name: "created_at", definition: "TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP" },
            { name: "updated_at", definition: "TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP" },
        ],
        createSql: (db) => `
      CREATE TABLE IF NOT EXISTS \`${db}\`.\`payment_method\` (
        \`id\` CHAR(36) PRIMARY KEY DEFAULT (UUID()),
        \`name\` JSON NOT NULL,
        \`description\` TEXT NULL,
        \`icon\` VARCHAR(500) NOT NULL,
        \`status\` BOOLEAN NOT NULL DEFAULT 1,
        \`created_at\` TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
        \`updated_at\` TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP
      ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;
    `,
    },
    // 17. Attributes (attribute)
    {
        name: "attribute",
        columns: [
            { name: "id", definition: "CHAR(36) PRIMARY KEY DEFAULT (UUID())" },
            { name: "name", definition: "JSON NOT NULL" },
            { name: "created_at", definition: "TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP" },
            { name: "updated_at", definition: "TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP" },
        ],
        createSql: (db) => `
      CREATE TABLE IF NOT EXISTS \`${db}\`.\`attribute\` (
        \`id\` CHAR(36) PRIMARY KEY DEFAULT (UUID()),
        \`name\` JSON NOT NULL,
        \`created_at\` TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
        \`updated_at\` TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP
      ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;
    `,
    },
    // 18. Values (value)
    {
        name: "value",
        columns: [
            { name: "id", definition: "CHAR(36) PRIMARY KEY DEFAULT (UUID())" },
            { name: "name", definition: "JSON NOT NULL" },
            { name: "value", definition: "VARCHAR(255) NULL" },
            { name: "attribute_id", definition: "CHAR(36) NOT NULL" },
            { name: "created_at", definition: "TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP" },
            { name: "updated_at", definition: "TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP" },
        ],
        createSql: (db) => `
      CREATE TABLE IF NOT EXISTS \`${db}\`.\`value\` (
        \`id\` CHAR(36) PRIMARY KEY DEFAULT (UUID()),
        \`name\` JSON NOT NULL,
        \`value\` VARCHAR(255) NULL,
        \`attribute_id\` CHAR(36) NOT NULL,
        \`created_at\` TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
        \`updated_at\` TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
        CONSTRAINT \`fk_value_attribute_${db}\` FOREIGN KEY (\`attribute_id\`) REFERENCES \`${db}\`.\`attribute\` (\`id\`) ON DELETE CASCADE
      ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;
    `,
    },
    // Custom Labels (custom_label)
    {
        name: "custom_label",
        columns: [
            { name: "id", definition: "CHAR(36) PRIMARY KEY DEFAULT (UUID())" },
            { name: "name", definition: "JSON NOT NULL" },
            { name: "status", definition: "BOOLEAN NOT NULL DEFAULT 1" },
            { name: "created_at", definition: "TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP" },
            { name: "updated_at", definition: "TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP" },
        ],
        createSql: (db) => `
      CREATE TABLE IF NOT EXISTS \`${db}\`.\`custom_label\` (
        \`id\` CHAR(36) PRIMARY KEY DEFAULT (UUID()),
        \`name\` JSON NOT NULL,
        \`status\` BOOLEAN NOT NULL DEFAULT 1,
        \`created_at\` TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
        \`updated_at\` TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP
      ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;
    `,
    },
    // 19. Products (products)
    {
        name: "products",
        columns: [
            { name: "id", definition: "CHAR(36) PRIMARY KEY DEFAULT (UUID())" },
            { name: "name", definition: "JSON NOT NULL" },
            { name: "description", definition: "JSON NULL" },
            { name: "category_id", definition: "CHAR(36) NOT NULL" },
            { name: "sub_category_id", definition: "CHAR(36) NULL" },
            { name: "brand_id", definition: "CHAR(36) NULL" },
            { name: "discount_id", definition: "CHAR(36) NULL" },
            { name: "flash_discount_id", definition: "CHAR(36) NULL" },
            { name: "tax_id", definition: "CHAR(36) NULL" },
            { name: "custom_label_id", definition: "CHAR(36) NULL" },
            { name: "image", definition: "VARCHAR(500) NOT NULL" },
            { name: "warrantly_id", definition: "CHAR(36) NULL" },
            { name: "warrantly_note", definition: "TEXT NULL" },
            { name: "size_chart_id", definition: "CHAR(36) NULL" },
            { name: "today_deal", definition: "BOOLEAN NOT NULL DEFAULT 0" },
            { name: "free_shipping", definition: "BOOLEAN NOT NULL DEFAULT 0" },
            { name: "shipping_days", definition: "INT NOT NULL DEFAULT 0" },
            { name: "stock", definition: "INT NOT NULL DEFAULT 0" },
            { name: "price", definition: "DECIMAL(10, 2) NOT NULL DEFAULT '0.00'" },
            { name: "gallery", definition: "JSON NULL" },
            { name: "published", definition: "BOOLEAN NOT NULL DEFAULT 1" },
            { name: "seller_count", definition: "INT NOT NULL DEFAULT 0" },
            { name: "is_featured", definition: "BOOLEAN NOT NULL DEFAULT 0" },
            { name: "recomm_products_ids", definition: "JSON NULL" },
            { name: "related_stock", definition: "BOOLEAN NOT NULL DEFAULT 1" },
            { name: "stock_status", definition: "ENUM('show', 'hide', 'specific') NOT NULL DEFAULT 'show'" },
            { name: "specific_stock", definition: "INT NULL" },
            { name: "code", definition: "VARCHAR(100) NULL UNIQUE" },
            { name: "scan_code", definition: "VARCHAR(100) NULL UNIQUE" },
            { name: "unit_id", definition: "CHAR(36) NULL" },
            { name: "has_serial", definition: "BOOLEAN NOT NULL DEFAULT 0" },
            { name: "alert_stock", definition: "DECIMAL(14,3) NOT NULL DEFAULT 0.000" },
            { name: "alert_expiry_date_by_days", definition: "INT NULL" },
            { name: "visibility", definition: "ENUM('all', 'pos', 'online') NOT NULL DEFAULT 'all'" },
            { name: "created_at", definition: "TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP" },
            { name: "updated_at", definition: "TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP" },
        ],
        createSql: (db) => `
      CREATE TABLE IF NOT EXISTS \`${db}\`.\`products\` (
        \`id\` CHAR(36) PRIMARY KEY DEFAULT (UUID()),
        \`name\` JSON NOT NULL,
        \`description\` JSON NULL,
        \`category_id\` CHAR(36) NOT NULL,
        \`sub_category_id\` CHAR(36) NULL,
        \`brand_id\` CHAR(36) NULL,
        \`discount_id\` CHAR(36) NULL,
        \`flash_discount_id\` CHAR(36) NULL,
        \`tax_id\` CHAR(36) NULL,
        \`custom_label_id\` CHAR(36) NULL,
        \`image\` VARCHAR(500) NOT NULL,
        \`warrantly_id\` CHAR(36) NULL,
        \`warrantly_note\` TEXT NULL,
        \`size_chart_id\` CHAR(36) NULL,
        \`today_deal\` BOOLEAN NOT NULL DEFAULT 0,
        \`free_shipping\` BOOLEAN NOT NULL DEFAULT 0,
        \`shipping_days\` INT NOT NULL DEFAULT 0,
        \`stock\` INT NOT NULL DEFAULT 0,
        \`price\` DECIMAL(10, 2) NOT NULL DEFAULT '0.00',
        \`gallery\` JSON NULL,
        \`published\` BOOLEAN NOT NULL DEFAULT 1,
        \`seller_count\` INT NOT NULL DEFAULT 0,
        \`is_featured\` BOOLEAN NOT NULL DEFAULT 0,
        \`recomm_products_ids\` JSON NULL,
        \`related_stock\` BOOLEAN NOT NULL DEFAULT 1,
        \`stock_status\` ENUM('show', 'hide', 'specific') NOT NULL DEFAULT 'show',
        \`specific_stock\` INT NULL,
        \`code\` VARCHAR(100) NULL UNIQUE,
        \`scan_code\` VARCHAR(100) NULL UNIQUE,
        \`unit_id\` CHAR(36) NULL,
        \`has_serial\` BOOLEAN NOT NULL DEFAULT 0,
        \`alert_stock\` DECIMAL(14,3) NOT NULL DEFAULT 0.000,
        \`alert_expiry_date_by_days\` INT NULL,
        \`visibility\` ENUM('all', 'pos', 'online') NOT NULL DEFAULT 'all',
        \`created_at\` TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
        \`updated_at\` TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
        CONSTRAINT \`fk_product_category_${db}\` FOREIGN KEY (\`category_id\`) REFERENCES \`${db}\`.\`category\` (\`id\`) ON DELETE RESTRICT,
        CONSTRAINT \`fk_product_subcategory_${db}\` FOREIGN KEY (\`sub_category_id\`) REFERENCES \`${db}\`.\`category\` (\`id\`) ON DELETE SET NULL,
        CONSTRAINT \`fk_product_brand_${db}\` FOREIGN KEY (\`brand_id\`) REFERENCES \`${db}\`.\`brand\` (\`id\`) ON DELETE SET NULL,
        CONSTRAINT \`fk_product_discount_${db}\` FOREIGN KEY (\`discount_id\`) REFERENCES \`${db}\`.\`discount\` (\`id\`) ON DELETE SET NULL,
        CONSTRAINT \`fk_product_flash_discount_${db}\` FOREIGN KEY (\`flash_discount_id\`) REFERENCES \`${db}\`.\`flash_discount\` (\`id\`) ON DELETE SET NULL,
        CONSTRAINT \`fk_product_tax_${db}\` FOREIGN KEY (\`tax_id\`) REFERENCES \`${db}\`.\`tax\` (\`id\`) ON DELETE SET NULL,
        CONSTRAINT \`fk_product_custom_label_${db}\` FOREIGN KEY (\`custom_label_id\`) REFERENCES \`${db}\`.\`custom_label\` (\`id\`) ON DELETE SET NULL,
        CONSTRAINT \`fk_product_warranty_${db}\` FOREIGN KEY (\`warrantly_id\`) REFERENCES \`${db}\`.\`warranty\` (\`id\`) ON DELETE SET NULL,
        CONSTRAINT \`fk_product_size_chart_${db}\` FOREIGN KEY (\`size_chart_id\`) REFERENCES \`${db}\`.\`size_charts\` (\`id\`) ON DELETE SET NULL
      ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;
    `,
    },
    // Popups (popup) — placed after products, category, and discount for FK references
    {
        name: "popup",
        columns: [
            { name: "id", definition: "CHAR(36) PRIMARY KEY DEFAULT (UUID())" },
            { name: "image", definition: "JSON NOT NULL" },
            { name: "type", definition: "ENUM('link', 'product', 'category', 'discount', 'without') NOT NULL DEFAULT 'link'" },
            { name: "link", definition: "VARCHAR(500) NULL" },
            { name: "product_id", definition: "CHAR(36) NULL" },
            { name: "category_id", definition: "CHAR(36) NULL" },
            { name: "discount_id", definition: "CHAR(36) NULL" },
            { name: "name", definition: "JSON NOT NULL" },
            { name: "description", definition: "JSON NULL" },
            { name: "start_date", definition: "DATE NULL" },
            { name: "end_date", definition: "DATE NULL" },
            { name: "status", definition: "BOOLEAN NOT NULL DEFAULT TRUE" },
            { name: "created_at", definition: "TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP" },
            { name: "updated_at", definition: "TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP" },
        ],
        createSql: (db) => `
      CREATE TABLE IF NOT EXISTS \`${db}\`.\`popup\` (
        \`id\` CHAR(36) PRIMARY KEY DEFAULT (UUID()),
        \`image\` JSON NOT NULL,
        \`type\` ENUM('link', 'product', 'category', 'discount', 'without') NOT NULL DEFAULT 'link',
        \`link\` VARCHAR(500) NULL,
        \`product_id\` CHAR(36) NULL,
        \`category_id\` CHAR(36) NULL,
        \`discount_id\` CHAR(36) NULL,
        \`name\` JSON NOT NULL,
        \`description\` JSON NULL,
        \`start_date\` DATE NULL,
        \`end_date\` DATE NULL,
        \`status\` BOOLEAN NOT NULL DEFAULT TRUE,
        \`created_at\` TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
        \`updated_at\` TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
        CONSTRAINT \`fk_popup_product_${db}\` FOREIGN KEY (\`product_id\`) REFERENCES \`${db}\`.\`products\` (\`id\`) ON DELETE CASCADE,
        CONSTRAINT \`fk_popup_category_${db}\` FOREIGN KEY (\`category_id\`) REFERENCES \`${db}\`.\`category\` (\`id\`) ON DELETE CASCADE,
        CONSTRAINT \`fk_popup_discount_${db}\` FOREIGN KEY (\`discount_id\`) REFERENCES \`${db}\`.\`discount\` (\`id\`) ON DELETE CASCADE
      ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;
    `,
    },
    // 20. Product Attributes (product_attribute)
    {
        name: "product_attribute",
        columns: [
            { name: "id", definition: "CHAR(36) PRIMARY KEY DEFAULT (UUID())" },
            { name: "product_id", definition: "CHAR(36) NOT NULL" },
            { name: "attribute_id", definition: "CHAR(36) NOT NULL" },
            { name: "created_at", definition: "TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP" },
            { name: "updated_at", definition: "TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP" },
        ],
        createSql: (db) => `
      CREATE TABLE IF NOT EXISTS \`${db}\`.\`product_attribute\` (
        \`id\` CHAR(36) PRIMARY KEY DEFAULT (UUID()),
        \`product_id\` CHAR(36) NOT NULL,
        \`attribute_id\` CHAR(36) NOT NULL,
        \`created_at\` TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
        \`updated_at\` TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
        CONSTRAINT \`fk_pa_product_${db}\` FOREIGN KEY (\`product_id\`) REFERENCES \`${db}\`.\`products\` (\`id\`) ON DELETE CASCADE,
        CONSTRAINT \`fk_pa_attribute_${db}\` FOREIGN KEY (\`attribute_id\`) REFERENCES \`${db}\`.\`attribute\` (\`id\`) ON DELETE CASCADE
      ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;
    `,
    },
    // 21. Product Values / Variants (product_values)
    {
        name: "product_values",
        columns: [
            { name: "id", definition: "CHAR(36) PRIMARY KEY DEFAULT (UUID())" },
            { name: "product_id", definition: "CHAR(36) NOT NULL" },
            { name: "value_ids", definition: "JSON NOT NULL" },
            { name: "sku", definition: "VARCHAR(100) NULL" },
            { name: "scan_code", definition: "VARCHAR(100) NULL" },
            { name: "quantity", definition: "INT NOT NULL DEFAULT 1" },
            { name: "image", definition: "VARCHAR(500) NULL" },
            { name: "price", definition: "DECIMAL(10, 2) NOT NULL DEFAULT '0.00'" },
            { name: "created_at", definition: "TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP" },
            { name: "updated_at", definition: "TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP" },
        ],
        createSql: (db) => `
      CREATE TABLE IF NOT EXISTS \`${db}\`.\`product_values\` (
        \`id\` CHAR(36) PRIMARY KEY DEFAULT (UUID()),
        \`product_id\` CHAR(36) NOT NULL,
        \`value_ids\` JSON NOT NULL,
        \`sku\` VARCHAR(100) NULL,
        \`scan_code\` VARCHAR(100) NULL,
        \`quantity\` INT NOT NULL DEFAULT 1,
        \`image\` VARCHAR(500) NULL,
        \`price\` DECIMAL(10, 2) NOT NULL DEFAULT '0.00',
        \`created_at\` TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
        \`updated_at\` TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
        CONSTRAINT \`fk_pv_product_${db}\` FOREIGN KEY (\`product_id\`) REFERENCES \`${db}\`.\`products\` (\`id\`) ON DELETE CASCADE
      ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;
    `,
    },
    // 21b. Product Price Tiers (product_price_tiers)
    {
        name: "product_price_tiers",
        columns: [
            { name: "id", definition: "CHAR(36) PRIMARY KEY DEFAULT (UUID())" },
            { name: "product_id", definition: "CHAR(36) NOT NULL" },
            { name: "product_value_id", definition: "CHAR(36) NULL" },
            { name: "quantity", definition: "INT NOT NULL" },
            { name: "price", definition: "DECIMAL(10, 2) NOT NULL DEFAULT '0.00'" },
            { name: "created_at", definition: "TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP" },
            { name: "updated_at", definition: "TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP" },
        ],
        createSql: (db) => `
      CREATE TABLE IF NOT EXISTS \`${db}\`.\`product_price_tiers\` (
        \`id\` CHAR(36) PRIMARY KEY DEFAULT (UUID()),
        \`product_id\` CHAR(36) NOT NULL,
        \`product_value_id\` CHAR(36) NULL,
        \`quantity\` INT NOT NULL,
        \`price\` DECIMAL(10, 2) NOT NULL DEFAULT '0.00',
        \`created_at\` TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
        \`updated_at\` TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
        CONSTRAINT \`fk_ppt_product_${db}\` FOREIGN KEY (\`product_id\`) REFERENCES \`${db}\`.\`products\` (\`id\`) ON DELETE CASCADE,
        CONSTRAINT \`fk_ppt_pv_${db}\` FOREIGN KEY (\`product_value_id\`) REFERENCES \`${db}\`.\`product_values\` (\`id\`) ON DELETE CASCADE
      ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;
    `,
    },
    // 22. Gedia (gedia)
    {
        name: "gedia",
        columns: [
            { name: "id", definition: "CHAR(36) PRIMARY KEY DEFAULT (UUID())" },
            { name: "name", definition: "JSON NOT NULL" },
            { name: "logo", definition: "VARCHAR(500) NOT NULL" },
            { name: "public_key", definition: "TEXT NOT NULL" },
            { name: "api_password", definition: "TEXT NOT NULL" },
            { name: "environment", definition: "ENUM('egypt', 'saudi_arabia', 'uae') NOT NULL DEFAULT 'egypt'" },
            { name: "status", definition: "BOOLEAN NOT NULL DEFAULT 1" },
            { name: "callback_url", definition: "VARCHAR(500) DEFAULT '{subdomain}/api/gedia_callback'" },
            { name: "created_at", definition: "TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP" },
            { name: "updated_at", definition: "TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP" },
        ],
        createSql: (db) => `
      CREATE TABLE IF NOT EXISTS \`${db}\`.\`gedia\` (
        \`id\` CHAR(36) PRIMARY KEY DEFAULT (UUID()),
        \`name\` JSON NOT NULL,
        \`logo\` VARCHAR(500) NOT NULL,
        \`public_key\` TEXT NOT NULL,
        \`api_password\` TEXT NOT NULL,
        \`environment\` ENUM('egypt', 'saudi_arabia', 'uae') NOT NULL DEFAULT 'egypt',
        \`status\` BOOLEAN NOT NULL DEFAULT 1,
        \`callback_url\` VARCHAR(500) DEFAULT '{subdomain}/api/gedia_callback',
        \`created_at\` TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
        \`updated_at\` TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP
      ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;
    `,
    },
    // 23. Paymob (paymob)
    {
        name: "paymob",
        columns: [
            { name: "id", definition: "CHAR(36) PRIMARY KEY DEFAULT (UUID())" },
            { name: "name", definition: "JSON NOT NULL" },
            { name: "logo", definition: "VARCHAR(500) NOT NULL" },
            { name: "api_key", definition: "TEXT NOT NULL" },
            { name: "iframe_id", definition: "VARCHAR(255) NULL" },
            { name: "integration_id", definition: "VARCHAR(255) NULL" },
            { name: "wallet_integration_id", definition: "VARCHAR(255) NULL" },
            { name: "wallet_name", definition: "JSON NULL" },
            { name: "wallet_logo", definition: "VARCHAR(500) NULL" },
            { name: "wallet_status", definition: "BOOLEAN NOT NULL DEFAULT 1" },
            { name: "hmac", definition: "TEXT NOT NULL" },
            { name: "type", definition: "ENUM('test', 'live') NOT NULL DEFAULT 'test'" },
            { name: "status", definition: "BOOLEAN NOT NULL DEFAULT 1" },
            { name: "callback_url", definition: "VARCHAR(500) DEFAULT '{subdomain}/api/paymob_callback'" },
            { name: "created_at", definition: "TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP" },
            { name: "updated_at", definition: "TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP" },
        ],
        createSql: (db) => `
      CREATE TABLE IF NOT EXISTS \`${db}\`.\`paymob\` (
        \`id\` CHAR(36) PRIMARY KEY DEFAULT (UUID()),
        \`name\` JSON NOT NULL,
        \`logo\` VARCHAR(500) NOT NULL,
        \`api_key\` TEXT NOT NULL,
        \`iframe_id\` VARCHAR(255) NULL,
        \`integration_id\` VARCHAR(255) NULL,
        \`wallet_integration_id\` VARCHAR(255) NULL,
        \`wallet_name\` JSON NULL,
        \`wallet_logo\` VARCHAR(500) NULL,
        \`wallet_status\` BOOLEAN NOT NULL DEFAULT 1,
        \`hmac\` TEXT NOT NULL,
        \`type\` ENUM('test', 'live') NOT NULL DEFAULT 'test',
        \`status\` BOOLEAN NOT NULL DEFAULT 1,
        \`callback_url\` VARCHAR(500) DEFAULT '{subdomain}/api/paymob_callback',
        \`created_at\` TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
        \`updated_at\` TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP
      ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;
    `,
    },
    // 24. Kashier (kashier)
    {
        name: "kashier",
        columns: [
            { name: "id", definition: "CHAR(36) PRIMARY KEY DEFAULT (UUID())" },
            { name: "name", definition: "JSON NOT NULL" },
            { name: "logo", definition: "VARCHAR(500) NOT NULL" },
            { name: "api_key", definition: "TEXT NOT NULL" },
            { name: "secret_key", definition: "TEXT NOT NULL" },
            { name: "merchant_id", definition: "TEXT NOT NULL" },
            { name: "status", definition: "BOOLEAN NOT NULL DEFAULT 1" },
            { name: "callback_url", definition: "VARCHAR(500) DEFAULT '{subdomain}/api/kashier_callback'" },
            { name: "created_at", definition: "TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP" },
            { name: "updated_at", definition: "TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP" },
        ],
        createSql: (db) => `
      CREATE TABLE IF NOT EXISTS \`${db}\`.\`kashier\` (
        \`id\` CHAR(36) PRIMARY KEY DEFAULT (UUID()),
        \`name\` JSON NOT NULL,
        \`logo\` VARCHAR(500) NOT NULL,
        \`api_key\` TEXT NOT NULL,
        \`secret_key\` TEXT NOT NULL,
        \`merchant_id\` TEXT NOT NULL,
        \`status\` BOOLEAN NOT NULL DEFAULT 1,
        \`callback_url\` VARCHAR(500) DEFAULT '{subdomain}/api/kashier_callback',
        \`created_at\` TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
        \`updated_at\` TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP
      ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;
    `,
    },
    // 25. Fawry (fawry)
    {
        name: "fawry",
        columns: [
            { name: "id", definition: "CHAR(36) PRIMARY KEY DEFAULT (UUID())" },
            { name: "name", definition: "JSON NOT NULL" },
            { name: "logo", definition: "VARCHAR(500) NOT NULL" },
            { name: "merchant_code", definition: "TEXT NULL" },
            { name: "merchant_secret_key", definition: "TEXT NOT NULL" },
            { name: "fawry_base_url", definition: "ENUM('Staging', 'Live') NOT NULL DEFAULT 'Staging'" },
            { name: "status", definition: "BOOLEAN NOT NULL DEFAULT 1" },
            { name: "callback_url", definition: "VARCHAR(500) DEFAULT '{subdomain}/api/fawry_callback'" },
            { name: "created_at", definition: "TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP" },
            { name: "updated_at", definition: "TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP" },
        ],
        createSql: (db) => `
      CREATE TABLE IF NOT EXISTS \`${db}\`.\`fawry\` (
        \`id\` CHAR(36) PRIMARY KEY DEFAULT (UUID()),
        \`name\` JSON NOT NULL,
        \`logo\` VARCHAR(500) NOT NULL,
        \`merchant_code\` TEXT NULL,
        \`merchant_secret_key\` TEXT NOT NULL,
        \`fawry_base_url\` ENUM('Staging', 'Live') NOT NULL DEFAULT 'Staging',
        \`status\` BOOLEAN NOT NULL DEFAULT 1,
        \`callback_url\` VARCHAR(500) DEFAULT '{subdomain}/api/fawry_callback',
        \`created_at\` TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
        \`updated_at\` TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP
      ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;
    `,
    },
    // 27. Theme (theme)
    {
        name: "theme",
        columns: [
            { name: "id", definition: "CHAR(36) PRIMARY KEY DEFAULT (UUID())" },
            { name: "name", definition: "VARCHAR(255) NOT NULL" },
            { name: "created_at", definition: "TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP" },
            { name: "updated_at", definition: "TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP" },
        ],
        createSql: (db) => `
      CREATE TABLE IF NOT EXISTS \`${db}\`.\`theme\` (
        \`id\` CHAR(36) PRIMARY KEY DEFAULT (UUID()),
        \`name\` VARCHAR(255) NOT NULL,
        \`created_at\` TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
        \`updated_at\` TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP
      ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;
    `,
    },
    // 28. Sections (sections)
    {
        name: "sections",
        columns: [
            { name: "id", definition: "CHAR(36) PRIMARY KEY DEFAULT (UUID())" },
            { name: "name", definition: "VARCHAR(255) NOT NULL UNIQUE" },
            { name: "theme_name", definition: "VARCHAR(255) NOT NULL" },
            { name: "type", definition: "VARCHAR(100) NULL" },
            { name: "order", definition: "INT NOT NULL DEFAULT 1" },
            { name: "settings", definition: "LONGTEXT NULL" },
            { name: "data", definition: "LONGTEXT NULL" },
            { name: "status", definition: "BOOLEAN NOT NULL DEFAULT 1" },
            { name: "created_at", definition: "TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP" },
            { name: "updated_at", definition: "TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP" },
        ],
        createSql: (db) => `
      CREATE TABLE IF NOT EXISTS \`${db}\`.\`sections\` (
        \`id\` CHAR(36) PRIMARY KEY DEFAULT (UUID()),
        \`name\` VARCHAR(255) NOT NULL UNIQUE,
        \`theme_name\` VARCHAR(255) NOT NULL,
        \`type\` VARCHAR(100) NULL,
        \`order\` INT NOT NULL DEFAULT 1,
        \`settings\` LONGTEXT NULL,
        \`data\` LONGTEXT NULL,
        \`status\` BOOLEAN NOT NULL DEFAULT 1,
        \`created_at\` TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
        \`updated_at\` TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP
      ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;
    `,
    },
    // 29. Order Cart (order_cart)
    {
        name: "order_cart",
        columns: [
            { name: "id", definition: "CHAR(36) PRIMARY KEY DEFAULT (UUID())" },
            { name: "price", definition: "DECIMAL(10, 2) NOT NULL DEFAULT '0.00'" },
            { name: "discount", definition: "DECIMAL(10, 2) NOT NULL DEFAULT '0.00'" },
            { name: "tax", definition: "DECIMAL(10, 2) NOT NULL DEFAULT '0.00'" },
            { name: "final_price", definition: "DECIMAL(10, 2) NOT NULL DEFAULT '0.00'" },
            { name: "customer_id", definition: "CHAR(36) NULL" },
            { name: "unique_key", definition: "VARCHAR(255) NULL" },
            { name: "created_at", definition: "TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP" },
            { name: "updated_at", definition: "TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP" },
        ],
        createSql: (db) => `
      CREATE TABLE IF NOT EXISTS \`${db}\`.\`order_cart\` (
        \`id\` CHAR(36) PRIMARY KEY DEFAULT (UUID()),
        \`price\` DECIMAL(10, 2) NOT NULL DEFAULT '0.00',
        \`discount\` DECIMAL(10, 2) NOT NULL DEFAULT '0.00',
        \`tax\` DECIMAL(10, 2) NOT NULL DEFAULT '0.00',
        \`final_price\` DECIMAL(10, 2) NOT NULL DEFAULT '0.00',
        \`customer_id\` CHAR(36) NULL,
        \`unique_key\` VARCHAR(255) NULL,
        \`created_at\` TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
        \`updated_at\` TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
        CONSTRAINT \`fk_order_cart_customer_${db}\` FOREIGN KEY (\`customer_id\`) REFERENCES \`${db}\`.\`customer\` (\`id\`) ON DELETE CASCADE
      ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;
    `,
    },
    // 30. Order Product (order_product)
    {
        name: "order_product",
        columns: [
            { name: "id", definition: "CHAR(36) PRIMARY KEY DEFAULT (UUID())" },
            { name: "order_cart_id", definition: "CHAR(36) NOT NULL" },
            { name: "product_id", definition: "CHAR(36) NULL" },
            { name: "product_value_id", definition: "CHAR(36) NULL" },
            { name: "bundle_id", definition: "CHAR(36) NULL" },
            { name: "value_ids", definition: "JSON NOT NULL" },
            { name: "quantity", definition: "INT NOT NULL DEFAULT 1" },
            { name: "price", definition: "DECIMAL(10, 2) NOT NULL DEFAULT '0.00'" },
            { name: "discount", definition: "DECIMAL(10, 2) NOT NULL DEFAULT '0.00'" },
            { name: "tax", definition: "DECIMAL(10, 2) NOT NULL DEFAULT '0.00'" },
            { name: "final_price", definition: "DECIMAL(10, 2) NOT NULL DEFAULT '0.00'" },
            { name: "created_at", definition: "TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP" },
            { name: "updated_at", definition: "TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP" },
        ],
        createSql: (db) => `
      CREATE TABLE IF NOT EXISTS \`${db}\`.\`order_product\` (
        \`id\` CHAR(36) PRIMARY KEY DEFAULT (UUID()),
        \`order_cart_id\` CHAR(36) NOT NULL,
        \`product_id\` CHAR(36) NULL,
        \`product_value_id\` CHAR(36) NULL,
        \`bundle_id\` CHAR(36) NULL,
        \`value_ids\` JSON NOT NULL,
        \`quantity\` INT NOT NULL DEFAULT 1,
        \`price\` DECIMAL(10, 2) NOT NULL DEFAULT '0.00',
        \`discount\` DECIMAL(10, 2) NOT NULL DEFAULT '0.00',
        \`tax\` DECIMAL(10, 2) NOT NULL DEFAULT '0.00',
        \`final_price\` DECIMAL(10, 2) NOT NULL DEFAULT '0.00',
        \`created_at\` TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
        \`updated_at\` TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
        CONSTRAINT \`fk_op_cart_${db}\` FOREIGN KEY (\`order_cart_id\`) REFERENCES \`${db}\`.\`order_cart\` (\`id\`) ON DELETE CASCADE,
        CONSTRAINT \`fk_op_product_${db}\` FOREIGN KEY (\`product_id\`) REFERENCES \`${db}\`.\`products\` (\`id\`) ON DELETE CASCADE,
        CONSTRAINT \`fk_op_bundle_${db}\` FOREIGN KEY (\`bundle_id\`) REFERENCES \`${db}\`.\`bundles\` (\`id\`) ON DELETE CASCADE
      ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;
    `,
    },
    // 31. Orders (orders)
    {
        name: "orders",
        columns: [
            { name: "id", definition: "CHAR(36) PRIMARY KEY DEFAULT (UUID())" },
            { name: "order_number", definition: "VARCHAR(50) NOT NULL UNIQUE" },
            { name: "price", definition: "DECIMAL(10, 2) NOT NULL DEFAULT '0.00'" },
            { name: "discount", definition: "DECIMAL(10, 2) NOT NULL DEFAULT '0.00'" },
            { name: "tax", definition: "DECIMAL(10, 2) NOT NULL DEFAULT '0.00'" },
            { name: "final_price", definition: "DECIMAL(10, 2) NOT NULL DEFAULT '0.00'" },
            { name: "shiping_price", definition: "DECIMAL(10, 2) NOT NULL DEFAULT '0.00'" },
            { name: "payment_method_id", definition: "CHAR(36) NULL" },
            { name: "payment_method", definition: "VARCHAR(100) NOT NULL DEFAULT 'manuel'" },
            { name: "transaction_id", definition: "VARCHAR(255) NULL" },
            { name: "customer_name", definition: "VARCHAR(255) NULL" },
            { name: "customer_phone", definition: "VARCHAR(50) NULL" },
            { name: "customer_id", definition: "CHAR(36) NULL" },
            { name: "address_id", definition: "CHAR(36) NULL" },
            { name: "type", definition: "ENUM('online', 'pos') NOT NULL DEFAULT 'online'" },
            { name: "branch_id", definition: "CHAR(36) NULL" },
            { name: "branch_name", definition: "VARCHAR(255) NULL" },
            { name: "point_of_sale_id", definition: "CHAR(36) NULL" },
            { name: "point_of_sale_name", definition: "VARCHAR(255) NULL" },
            { name: "cashier_id", definition: "CHAR(36) NULL" },
            { name: "cashier_name", definition: "VARCHAR(255) NULL" },
            { name: "cashier_shift_id", definition: "CHAR(36) NULL" },
            { name: "shift_id", definition: "CHAR(36) NULL" },
            { name: "shift_name", definition: "VARCHAR(255) NULL" },
            { name: "handled_by_cashier_id", definition: "CHAR(36) NULL" },
            { name: "payment_status", definition: "ENUM('paid', 'partial', 'due') NOT NULL DEFAULT 'paid'" },
            { name: "paid_amount", definition: "DECIMAL(14, 2) NOT NULL DEFAULT '0.00'" },
            { name: "due_amount", definition: "DECIMAL(14, 2) NOT NULL DEFAULT '0.00'" },
            { name: "interest_amount", definition: "DECIMAL(14, 2) NOT NULL DEFAULT '0.00'" },
            { name: "installment_months", definition: "INT NULL" },
            { name: "installment_down_payment", definition: "DECIMAL(14, 2) NULL" },
            { name: "installment_interest_rate", definition: "DECIMAL(5, 2) NULL" },
            { name: "receipt", definition: "VARCHAR(500) NULL" },
            { name: "status", definition: "ENUM('pending', 'approve', 'reject', 'faild', 'canceled', 'returned', 'out_for_deliver', 'delivered') NOT NULL DEFAULT 'pending'" },
            { name: "reject_reason", definition: "TEXT NULL" },
            { name: "is_guest", definition: "BOOLEAN NOT NULL DEFAULT 1" },
            { name: "shiping", definition: "VARCHAR(255) NULL" },
            { name: "shiping_status", definition: "ENUM('pickup_requested', 'picked_up', 'in_transit', 'out_for_delivery', 'delivered', 'awaiting_action', 'unsuccessful', 'returned', 'cancelled', 'exception') NULL" },
            { name: "shipping_tracking_number", definition: "VARCHAR(255) NULL" },
            { name: "rate", definition: "DECIMAL(3, 2) NULL" },
            { name: "comment", definition: "TEXT NULL" },
            { name: "created_at", definition: "TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP" },
            { name: "updated_at", definition: "TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP" },
        ],
        createSql: (db) => `
      CREATE TABLE IF NOT EXISTS \`${db}\`.\`orders\` (
        \`id\` CHAR(36) PRIMARY KEY DEFAULT (UUID()),
        \`order_number\` VARCHAR(50) NOT NULL UNIQUE,
        \`price\` DECIMAL(10, 2) NOT NULL DEFAULT '0.00',
        \`discount\` DECIMAL(10, 2) NOT NULL DEFAULT '0.00',
        \`tax\` DECIMAL(10, 2) NOT NULL DEFAULT '0.00',
        \`final_price\` DECIMAL(10, 2) NOT NULL DEFAULT '0.00',
        \`shiping_price\` DECIMAL(10, 2) NOT NULL DEFAULT '0.00',
        \`payment_method_id\` CHAR(36) NULL,
        \`payment_method\` VARCHAR(100) NOT NULL DEFAULT 'manuel',
        \`transaction_id\` VARCHAR(255) NULL,
        \`customer_name\` VARCHAR(255) NULL,
        \`customer_phone\` VARCHAR(50) NULL,
        \`customer_id\` CHAR(36) NULL,
        \`address_id\` CHAR(36) NULL,
        \`type\` ENUM('online', 'pos') NOT NULL DEFAULT 'online',
        \`branch_id\` CHAR(36) NULL,
        \`branch_name\` VARCHAR(255) NULL,
        \`point_of_sale_id\` CHAR(36) NULL,
        \`point_of_sale_name\` VARCHAR(255) NULL,
        \`cashier_id\` CHAR(36) NULL,
        \`cashier_name\` VARCHAR(255) NULL,
        \`cashier_shift_id\` CHAR(36) NULL,
        \`shift_id\` CHAR(36) NULL,
        \`shift_name\` VARCHAR(255) NULL,
        \`handled_by_cashier_id\` CHAR(36) NULL,
        \`payment_status\` ENUM('paid', 'partial', 'due') NOT NULL DEFAULT 'paid',
        \`paid_amount\` DECIMAL(14, 2) NOT NULL DEFAULT '0.00',
        \`due_amount\` DECIMAL(14, 2) NOT NULL DEFAULT '0.00',
        \`interest_amount\` DECIMAL(14, 2) NOT NULL DEFAULT '0.00',
        \`installment_months\` INT NULL,
        \`installment_down_payment\` DECIMAL(14, 2) NULL,
        \`installment_interest_rate\` DECIMAL(5, 2) NULL,
        \`receipt\` VARCHAR(500) NULL,
        \`status\` ENUM('pending', 'confirmed', 'approve', 'reject', 'faild', 'canceled', 'returned', 'out_for_deliver', 'delivered') NOT NULL DEFAULT 'pending',
        \`reject_reason\` TEXT NULL,
        \`is_guest\` BOOLEAN NOT NULL DEFAULT 1,
        \`shiping\` VARCHAR(255) NULL,
        \`shiping_status\` ENUM('pickup_requested', 'picked_up', 'in_transit', 'out_for_delivery', 'delivered', 'awaiting_action', 'unsuccessful', 'returned', 'cancelled', 'exception') NULL,
        \`shipping_tracking_number\` VARCHAR(255) NULL,
        \`rate\` DECIMAL(3, 2) NULL,
        \`comment\` TEXT NULL,
        \`created_at\` TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
        \`updated_at\` TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
        CONSTRAINT \`fk_orders_pm_${db}\` FOREIGN KEY (\`payment_method_id\`) REFERENCES \`${db}\`.\`payment_method\` (\`id\`) ON DELETE SET NULL,
        CONSTRAINT \`fk_orders_customer_${db}\` FOREIGN KEY (\`customer_id\`) REFERENCES \`${db}\`.\`customer\` (\`id\`) ON DELETE SET NULL,
        CONSTRAINT \`fk_orders_address_${db}\` FOREIGN KEY (\`address_id\`) REFERENCES \`${db}\`.\`address\` (\`id\`) ON DELETE RESTRICT
      ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;
    `,
    },
    // 32. Order Items (order_items)
    {
        name: "order_items",
        columns: [
            { name: "id", definition: "CHAR(36) PRIMARY KEY DEFAULT (UUID())" },
            { name: "order_id", definition: "CHAR(36) NOT NULL" },
            { name: "product_id", definition: "CHAR(36) NULL" },
            { name: "product_value_id", definition: "CHAR(36) NULL" },
            { name: "bundle_id", definition: "CHAR(36) NULL" },
            { name: "value_ids", definition: "JSON NOT NULL" },
            { name: "quantity", definition: "INT NOT NULL DEFAULT 1" },
            { name: "price", definition: "DECIMAL(10, 2) NOT NULL DEFAULT '0.00'" },
            { name: "discount", definition: "DECIMAL(10, 2) NOT NULL DEFAULT '0.00'" },
            { name: "tax", definition: "DECIMAL(10, 2) NOT NULL DEFAULT '0.00'" },
            { name: "final_price", definition: "DECIMAL(10, 2) NOT NULL DEFAULT '0.00'" },
            { name: "created_at", definition: "TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP" },
            { name: "updated_at", definition: "TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP" },
        ],
        createSql: (db) => `
      CREATE TABLE IF NOT EXISTS \`${db}\`.\`order_items\` (
        \`id\` CHAR(36) PRIMARY KEY DEFAULT (UUID()),
        \`order_id\` CHAR(36) NOT NULL,
        \`product_id\` CHAR(36) NULL,
        \`product_value_id\` CHAR(36) NULL,
        \`bundle_id\` CHAR(36) NULL,
        \`value_ids\` JSON NOT NULL,
        \`quantity\` INT NOT NULL DEFAULT 1,
        \`price\` DECIMAL(10, 2) NOT NULL DEFAULT '0.00',
        \`discount\` DECIMAL(10, 2) NOT NULL DEFAULT '0.00',
        \`tax\` DECIMAL(10, 2) NOT NULL DEFAULT '0.00',
        \`final_price\` DECIMAL(10, 2) NOT NULL DEFAULT '0.00',
        \`created_at\` TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
        \`updated_at\` TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
        CONSTRAINT \`fk_oi_order_${db}\` FOREIGN KEY (\`order_id\`) REFERENCES \`${db}\`.\`orders\` (\`id\`) ON DELETE CASCADE,
        CONSTRAINT \`fk_oi_product_${db}\` FOREIGN KEY (\`product_id\`) REFERENCES \`${db}\`.\`products\` (\`id\`) ON DELETE CASCADE,
        CONSTRAINT \`fk_oi_bundle_${db}\` FOREIGN KEY (\`bundle_id\`) REFERENCES \`${db}\`.\`bundles\` (\`id\`) ON DELETE SET NULL
      ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;
    `,
    },
    // 33. Notifications (notifications)
    {
        name: "notifications",
        columns: [
            { name: "id", definition: "CHAR(36) PRIMARY KEY DEFAULT (UUID())" },
            { name: "body", definition: "TEXT NOT NULL" },
            { name: "is_read", definition: "BOOLEAN NOT NULL DEFAULT 0" },
            { name: "created_at", definition: "TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP" },
            { name: "updated_at", definition: "TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP" },
        ],
        createSql: (db) => `
      CREATE TABLE IF NOT EXISTS \`${db}\`.\`notifications\` (
        \`id\` CHAR(36) PRIMARY KEY DEFAULT (UUID()),
        \`body\` TEXT NOT NULL,
        \`is_read\` BOOLEAN NOT NULL DEFAULT 0,
        \`created_at\` TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
        \`updated_at\` TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP
      ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;
    `,
    },
    // 34. Boosta Shipping Config (boosta)
    {
        name: "boosta",
        columns: [
            { name: "id", definition: "CHAR(36) PRIMARY KEY DEFAULT (UUID())" },
            { name: "api_key", definition: "TEXT NOT NULL" },
            { name: "business_location_id", definition: "VARCHAR(255) NULL" },
            { name: "webhook_secret", definition: "TEXT NULL" },
            { name: "environment", definition: "ENUM('Staging', 'Live') NOT NULL DEFAULT 'Live'" },
            { name: "status", definition: "BOOLEAN NOT NULL DEFAULT 1" },
            { name: "created_at", definition: "TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP" },
            { name: "updated_at", definition: "TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP" },
        ],
        createSql: (db) => `
      CREATE TABLE IF NOT EXISTS \`${db}\`.\`boosta\` (
        \`id\` CHAR(36) PRIMARY KEY DEFAULT (UUID()),
        \`api_key\` TEXT NOT NULL,
        \`business_location_id\` VARCHAR(255) NULL,
        \`webhook_secret\` TEXT NULL,
        \`environment\` ENUM('Staging', 'Live') NOT NULL DEFAULT 'Live',
        \`status\` BOOLEAN NOT NULL DEFAULT 1,
        \`created_at\` TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
        \`updated_at\` TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP
      ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;
    `,
    },
    // 35. Contacts (contacts)
    {
        name: "contacts",
        columns: [
            { name: "id", definition: "CHAR(36) PRIMARY KEY DEFAULT (UUID())" },
            { name: "f_name", definition: "VARCHAR(255) NOT NULL" },
            { name: "l_name", definition: "VARCHAR(255) NOT NULL" },
            { name: "phone", definition: "VARCHAR(50) NOT NULL" },
            { name: "email", definition: "VARCHAR(255) NOT NULL" },
            { name: "title", definition: "VARCHAR(255) NOT NULL" },
            { name: "message", definition: "TEXT NOT NULL" },
            { name: "created_at", definition: "TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP" },
            { name: "updated_at", definition: "TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP" },
        ],
        createSql: (db) => `
      CREATE TABLE IF NOT EXISTS \`${db}\`.\`contacts\` (
        \`id\` CHAR(36) PRIMARY KEY DEFAULT (UUID()),
        \`f_name\` VARCHAR(255) NOT NULL,
        \`l_name\` VARCHAR(255) NOT NULL,
        \`phone\` VARCHAR(50) NOT NULL,
        \`email\` VARCHAR(255) NOT NULL,
        \`title\` VARCHAR(255) NOT NULL,
        \`message\` TEXT NOT NULL,
        \`created_at\` TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
        \`updated_at\` TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP
      ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;
    `,
    },
    // 36. Settings (settings)
    {
        name: "settings",
        columns: [
            { name: "id", definition: "CHAR(36) PRIMARY KEY DEFAULT (UUID())" },
            { name: "whatsapp", definition: "VARCHAR(255) NULL" },
            { name: "instagram", definition: "VARCHAR(500) NULL" },
            { name: "tiktok", definition: "VARCHAR(500) NULL" },
            { name: "facebook", definition: "VARCHAR(500) NULL" },
            { name: "brand_name", definition: "JSON NULL" },
            { name: "logo", definition: "VARCHAR(500) NULL" },
            { name: "lat", definition: "DECIMAL(10, 8) NULL" },
            { name: "lng", definition: "DECIMAL(11, 8) NULL" },
            { name: "address", definition: "TEXT NULL" },
            { name: "review_active", definition: "BOOLEAN NOT NULL DEFAULT FALSE" },
            { name: "stock_purchase", definition: "BOOLEAN NOT NULL DEFAULT FALSE" },
            { name: "online_with_pos", definition: "BOOLEAN NOT NULL DEFAULT FALSE" },
            { name: "installment_interest_rate", definition: "DECIMAL(5, 2) NOT NULL DEFAULT '0.00'" },
            { name: "installment_min_down_payment_percent", definition: "DECIMAL(5, 2) NOT NULL DEFAULT '0.00'" },
            { name: "installment_max_months", definition: "INT NOT NULL DEFAULT 12" },
            { name: "api_key", definition: "VARCHAR(128) NULL" },
            { name: "currency", definition: "VARCHAR(20) NOT NULL DEFAULT 'EGP'" },
            { name: "primary_color", definition: "VARCHAR(50) NOT NULL DEFAULT ''" },
            { name: "secondary_color", definition: "VARCHAR(50) NULL" },
            { name: "created_at", definition: "TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP" },
            { name: "updated_at", definition: "TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP" },
        ],
        createSql: (db) => `
      CREATE TABLE IF NOT EXISTS \`${db}\`.\`settings\` (
        \`id\` CHAR(36) PRIMARY KEY DEFAULT (UUID()),
        \`whatsapp\` VARCHAR(255) NULL,
        \`instagram\` VARCHAR(500) NULL,
        \`tiktok\` VARCHAR(500) NULL,
        \`facebook\` VARCHAR(500) NULL,
        \`brand_name\` JSON NULL,
        \`logo\` VARCHAR(500) NULL,
        \`lat\` DECIMAL(10, 8) NULL,
        \`lng\` DECIMAL(11, 8) NULL,
        \`address\` TEXT NULL,
        \`review_active\` BOOLEAN NOT NULL DEFAULT FALSE,
        \`stock_purchase\` BOOLEAN NOT NULL DEFAULT FALSE,
        \`online_with_pos\` BOOLEAN NOT NULL DEFAULT FALSE,
        \`installment_interest_rate\` DECIMAL(5, 2) NOT NULL DEFAULT '0.00',
        \`installment_min_down_payment_percent\` DECIMAL(5, 2) NOT NULL DEFAULT '0.00',
        \`installment_max_months\` INT NOT NULL DEFAULT 12,
        \`api_key\` VARCHAR(128) NULL,
        \`currency\` VARCHAR(20) NOT NULL DEFAULT 'EGP',
        \`primary_color\` VARCHAR(50) NOT NULL DEFAULT '',
        \`secondary_color\` VARCHAR(50) NULL,
        \`created_at\` TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
        \`updated_at\` TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP
      ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;
    `,
    },
    // 37. Privacy Policy (privacy)
    {
        name: "privacy",
        columns: [
            { name: "id", definition: "CHAR(36) PRIMARY KEY DEFAULT (UUID())" },
            { name: "privacy", definition: "LONGTEXT NULL" },
            { name: "policy", definition: "LONGTEXT NULL" },
            { name: "created_at", definition: "TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP" },
            { name: "updated_at", definition: "TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP" },
        ],
        createSql: (db) => `
      CREATE TABLE IF NOT EXISTS \`${db}\`.\`privacy\` (
        \`id\` CHAR(36) PRIMARY KEY DEFAULT (UUID()),
        \`privacy\` LONGTEXT NULL,
        \`policy\` LONGTEXT NULL,
        \`created_at\` TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
        \`updated_at\` TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP
      ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;
    `,
    },
    // 38. Terms & Conditions (terms)
    {
        name: "terms",
        columns: [
            { name: "id", definition: "CHAR(36) PRIMARY KEY DEFAULT (UUID())" },
            { name: "terms", definition: "LONGTEXT NULL" },
            { name: "conditions", definition: "LONGTEXT NULL" },
            { name: "created_at", definition: "TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP" },
            { name: "updated_at", definition: "TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP" },
        ],
        createSql: (db) => `
      CREATE TABLE IF NOT EXISTS \`${db}\`.\`terms\` (
        \`id\` CHAR(36) PRIMARY KEY DEFAULT (UUID()),
        \`terms\` LONGTEXT NULL,
        \`conditions\` LONGTEXT NULL,
        \`created_at\` TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
        \`updated_at\` TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP
      ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;
    `,
    },
    // 39. Customer Reviews (customer_review)
    {
        name: "customer_review",
        columns: [
            { name: "id", definition: "CHAR(36) PRIMARY KEY DEFAULT (UUID())" },
            { name: "product_id", definition: "CHAR(36) NOT NULL" },
            { name: "customer_id", definition: "CHAR(36) NOT NULL" },
            { name: "rate", definition: "DECIMAL(3, 2) NOT NULL" },
            { name: "created_at", definition: "TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP" },
            { name: "updated_at", definition: "TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP" },
        ],
        createSql: (db) => `
      CREATE TABLE IF NOT EXISTS \`${db}\`.\`customer_review\` (
        \`id\` CHAR(36) PRIMARY KEY DEFAULT (UUID()),
        \`product_id\` CHAR(36) NOT NULL,
        \`customer_id\` CHAR(36) NOT NULL,
        \`rate\` DECIMAL(3, 2) NOT NULL,
        \`created_at\` TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
        \`updated_at\` TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
        CONSTRAINT \`fk_customer_review_product_${db}\` FOREIGN KEY (\`product_id\`) REFERENCES \`${db}\`.\`products\`(\`id\`) ON DELETE CASCADE,
        CONSTRAINT \`fk_customer_review_customer_${db}\` FOREIGN KEY (\`customer_id\`) REFERENCES \`${db}\`.\`customer\`(\`id\`) ON DELETE CASCADE
      ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;
    `,
    },
    // 40. Bundles (bundles)
    {
        name: "bundles",
        columns: [
            { name: "id", definition: "CHAR(36) PRIMARY KEY DEFAULT (UUID())" },
            { name: "name", definition: "JSON NOT NULL" },
            { name: "description", definition: "JSON NULL" },
            { name: "image", definition: "VARCHAR(500) NOT NULL" },
            { name: "gallery", definition: "JSON NULL" },
            { name: "price", definition: "DECIMAL(10, 2) NOT NULL DEFAULT 0.00" },
            { name: "status", definition: "BOOLEAN NOT NULL DEFAULT 1" },
            { name: "tax_id", definition: "CHAR(36) NULL" },
            { name: "custom_label_id", definition: "CHAR(36) NULL" },
            { name: "created_at", definition: "TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP" },
            { name: "updated_at", definition: "TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP" },
        ],
        createSql: (db) => `
      CREATE TABLE IF NOT EXISTS \`${db}\`.\`bundles\` (
        \`id\` CHAR(36) PRIMARY KEY DEFAULT (UUID()),
        \`name\` JSON NOT NULL,
        \`description\` JSON NULL,
        \`image\` VARCHAR(500) NOT NULL,
        \`gallery\` JSON NULL,
        \`price\` DECIMAL(10, 2) NOT NULL DEFAULT 0.00,
        \`status\` BOOLEAN NOT NULL DEFAULT 1,
        \`tax_id\` CHAR(36) NULL,
        \`custom_label_id\` CHAR(36) NULL,
        \`created_at\` TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
        \`updated_at\` TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
        CONSTRAINT \`fk_bundle_tax_${db}\` FOREIGN KEY (\`tax_id\`) REFERENCES \`${db}\`.\`tax\`(\`id\`) ON DELETE SET NULL
      ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;
    `,
    },
    // 41. Bundle Items (bundle_items)
    {
        name: "bundle_items",
        columns: [
            { name: "id", definition: "CHAR(36) PRIMARY KEY DEFAULT (UUID())" },
            { name: "bundle_id", definition: "CHAR(36) NOT NULL" },
            { name: "product_id", definition: "CHAR(36) NOT NULL" },
            { name: "values_ids", definition: "JSON NOT NULL" },
            { name: "created_at", definition: "TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP" },
            { name: "updated_at", definition: "TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP" },
        ],
        createSql: (db) => `
      CREATE TABLE IF NOT EXISTS \`${db}\`.\`bundle_items\` (
        \`id\` CHAR(36) PRIMARY KEY DEFAULT (UUID()),
        \`bundle_id\` CHAR(36) NOT NULL,
        \`product_id\` CHAR(36) NOT NULL,
        \`values_ids\` JSON NOT NULL,
        \`created_at\` TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
        \`updated_at\` TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
        CONSTRAINT \`fk_bi_bundle_${db}\` FOREIGN KEY (\`bundle_id\`) REFERENCES \`${db}\`.\`bundles\`(\`id\`) ON DELETE CASCADE,
        CONSTRAINT \`fk_bi_product_${db}\` FOREIGN KEY (\`product_id\`) REFERENCES \`${db}\`.\`products\`(\`id\`) ON DELETE CASCADE
      ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;
    `,
    },
    // 42. Google Auth Settings (google_auth_settings)
    {
        name: "google_auth_settings",
        columns: [
            { name: "id", definition: "CHAR(36) PRIMARY KEY DEFAULT (UUID())" },
            { name: "client_id", definition: "VARCHAR(500) NOT NULL" },
            { name: "client_secret", definition: "VARCHAR(500) NOT NULL" },
            { name: "status", definition: "BOOLEAN NOT NULL DEFAULT 0" },
            { name: "created_at", definition: "TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP" },
            { name: "updated_at", definition: "TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP" },
        ],
        createSql: (db) => `
      CREATE TABLE IF NOT EXISTS \`${db}\`.\`google_auth_settings\` (
        \`id\` CHAR(36) PRIMARY KEY DEFAULT (UUID()),
        \`client_id\` VARCHAR(500) NOT NULL,
        \`client_secret\` VARCHAR(500) NOT NULL,
        \`status\` BOOLEAN NOT NULL DEFAULT 0,
        \`created_at\` TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
        \`updated_at\` TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP
      ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;
    `,
    },
    // 43. Apple Auth Settings (apple_auth_settings)
    {
        name: "apple_auth_settings",
        columns: [
            { name: "id", definition: "CHAR(36) PRIMARY KEY DEFAULT (UUID())" },
            { name: "client_id", definition: "VARCHAR(500) NOT NULL" },
            { name: "team_id", definition: "VARCHAR(255) NOT NULL" },
            { name: "key_id", definition: "VARCHAR(255) NOT NULL" },
            { name: "private_key", definition: "TEXT NOT NULL" },
            { name: "status", definition: "BOOLEAN NOT NULL DEFAULT 0" },
            { name: "created_at", definition: "TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP" },
            { name: "updated_at", definition: "TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP" },
        ],
        createSql: (db) => `
      CREATE TABLE IF NOT EXISTS \`${db}\`.\`apple_auth_settings\` (
        \`id\` CHAR(36) PRIMARY KEY DEFAULT (UUID()),
        \`client_id\` VARCHAR(500) NOT NULL,
        \`team_id\` VARCHAR(255) NOT NULL,
        \`key_id\` VARCHAR(255) NOT NULL,
        \`private_key\` TEXT NOT NULL,
        \`status\` BOOLEAN NOT NULL DEFAULT 0,
        \`created_at\` TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
        \`updated_at\` TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP
      ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;
    `,
    },
    // 44. Section Themes (section_themes)
    {
        name: "section_themes",
        columns: [
            { name: "id", definition: "CHAR(36) PRIMARY KEY DEFAULT (UUID())" },
            { name: "name", definition: "VARCHAR(255) NOT NULL" },
            { name: "section_id", definition: "CHAR(36) NOT NULL" },
            { name: "data", definition: "JSON NULL" },
            { name: "created_at", definition: "TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP" },
            { name: "updated_at", definition: "TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP" },
        ],
        createSql: (db) => `
      CREATE TABLE IF NOT EXISTS \`${db}\`.\`section_themes\` (
        \`id\` CHAR(36) PRIMARY KEY DEFAULT (UUID()),
        \`name\` VARCHAR(255) NOT NULL,
        \`section_id\` CHAR(36) NOT NULL,
        \`data\` JSON NULL,
        \`created_at\` TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
        \`updated_at\` TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
        CONSTRAINT \`fk_st_section_${db}\` FOREIGN KEY (\`section_id\`) REFERENCES \`${db}\`.\`sections\`(\`id\`) ON DELETE CASCADE
      ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;
    `,
    },
    // 45. Cash (cash)
    {
        name: "cash",
        columns: [
            { name: "id", definition: "CHAR(36) PRIMARY KEY DEFAULT (UUID())" },
            { name: "name", definition: "JSON NOT NULL" },
            { name: "status", definition: "BOOLEAN NOT NULL DEFAULT 1" },
            { name: "logo", definition: "VARCHAR(500) NULL" },
            { name: "created_at", definition: "TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP" },
            { name: "updated_at", definition: "TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP" },
        ],
        createSql: (db) => `
      CREATE TABLE IF NOT EXISTS \`${db}\`.\`cash\` (
        \`id\` CHAR(36) PRIMARY KEY DEFAULT (UUID()),
        \`name\` JSON NOT NULL,
        \`status\` BOOLEAN NOT NULL DEFAULT 1,
        \`logo\` VARCHAR(500) NULL,
        \`created_at\` TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
        \`updated_at\` TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP
      ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;
    `,
    },
    // 46. Refunds (refunds)
    {
        name: "refunds",
        columns: [
            { name: "id", definition: "CHAR(36) PRIMARY KEY DEFAULT (UUID())" },
            { name: "order_id", definition: "CHAR(36) NOT NULL" },
            { name: "customer_id", definition: "CHAR(36) NULL" },
            { name: "is_guest", definition: "BOOLEAN NOT NULL DEFAULT 0" },
            { name: "final_price", definition: "DECIMAL(10, 2) NOT NULL DEFAULT 0.00" },
            { name: "reject_reason", definition: "TEXT NULL" },
            { name: "reasons", definition: "TEXT NULL" },
            { name: "status", definition: "ENUM('pending', 'approve', 'reject') NOT NULL DEFAULT 'pending'" },
            { name: "created_at", definition: "TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP" },
            { name: "updated_at", definition: "TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP" },
        ],
        createSql: (db) => `
      CREATE TABLE IF NOT EXISTS \`${db}\`.\`refunds\` (
        \`id\` CHAR(36) PRIMARY KEY DEFAULT (UUID()),
        \`order_id\` CHAR(36) NOT NULL,
        \`customer_id\` CHAR(36) NULL,
        \`is_guest\` BOOLEAN NOT NULL DEFAULT 0,
        \`final_price\` DECIMAL(10, 2) NOT NULL DEFAULT 0.00,
        \`reject_reason\` TEXT NULL,
        \`reasons\` TEXT NULL,
        \`status\` ENUM('pending', 'approve', 'reject') NOT NULL DEFAULT 'pending',
        \`created_at\` TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
        \`updated_at\` TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
        CONSTRAINT \`fk_refunds_order_${db}\` FOREIGN KEY (\`order_id\`) REFERENCES \`${db}\`.\`orders\` (\`id\`) ON DELETE CASCADE,
        CONSTRAINT \`fk_refunds_customer_${db}\` FOREIGN KEY (\`customer_id\`) REFERENCES \`${db}\`.\`customer\` (\`id\`) ON DELETE SET NULL
      ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;
    `,
    },
    // 47. Refund Products (refund_products)
    {
        name: "refund_products",
        columns: [
            { name: "id", definition: "CHAR(36) PRIMARY KEY DEFAULT (UUID())" },
            { name: "refund_id", definition: "CHAR(36) NOT NULL" },
            { name: "product_id", definition: "CHAR(36) NULL" },
            { name: "product_value_id", definition: "CHAR(36) NULL" },
            { name: "bundle_id", definition: "CHAR(36) NULL" },
            { name: "values_ids", definition: "JSON NOT NULL" },
            { name: "quantity", definition: "INT NOT NULL DEFAULT 1" },
            { name: "created_at", definition: "TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP" },
            { name: "updated_at", definition: "TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP" },
        ],
        createSql: (db) => `
      CREATE TABLE IF NOT EXISTS \`${db}\`.\`refund_products\` (
        \`id\` CHAR(36) PRIMARY KEY DEFAULT (UUID()),
        \`refund_id\` CHAR(36) NOT NULL,
        \`product_id\` CHAR(36) NULL,
        \`product_value_id\` CHAR(36) NULL,
        \`bundle_id\` CHAR(36) NULL,
        \`values_ids\` JSON NOT NULL,
        \`quantity\` INT NOT NULL DEFAULT 1,
        \`created_at\` TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
        \`updated_at\` TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
        CONSTRAINT \`fk_rp_refund_${db}\` FOREIGN KEY (\`refund_id\`) REFERENCES \`${db}\`.\`refunds\` (\`id\`) ON DELETE CASCADE,
        CONSTRAINT \`fk_rp_product_${db}\` FOREIGN KEY (\`product_id\`) REFERENCES \`${db}\`.\`products\` (\`id\`) ON DELETE CASCADE,
        CONSTRAINT \`fk_rp_bundle_${db}\` FOREIGN KEY (\`bundle_id\`) REFERENCES \`${db}\`.\`bundles\` (\`id\`) ON DELETE SET NULL
      ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;
    `,
    },
    // 48. Facebook Pixels (facebook_pixels)
    {
        name: "facebook_pixels",
        columns: [
            { name: "id", definition: "CHAR(36) PRIMARY KEY DEFAULT (UUID())" },
            { name: "pixel_id", definition: "VARCHAR(255) NOT NULL" },
            { name: "status", definition: "BOOLEAN NOT NULL DEFAULT 1" },
            { name: "created_at", definition: "TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP" },
            { name: "updated_at", definition: "TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP" },
        ],
        createSql: (db) => `
      CREATE TABLE IF NOT EXISTS \`${db}\`.\`facebook_pixels\` (
        \`id\` CHAR(36) PRIMARY KEY DEFAULT (UUID()),
        \`pixel_id\` VARCHAR(255) NOT NULL,
        \`status\` BOOLEAN NOT NULL DEFAULT 1,
        \`created_at\` TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
        \`updated_at\` TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP
      ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;
    `,
    },
    // 49. TikTok Pixels (tiktok_pixels)
    {
        name: "tiktok_pixels",
        columns: [
            { name: "id", definition: "CHAR(36) PRIMARY KEY DEFAULT (UUID())" },
            { name: "pixel_id", definition: "VARCHAR(255) NOT NULL" },
            { name: "access_token", definition: "VARCHAR(500) NULL" },
            { name: "status", definition: "BOOLEAN NOT NULL DEFAULT 1" },
            { name: "created_at", definition: "TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP" },
            { name: "updated_at", definition: "TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP" },
        ],
        createSql: (db) => `
      CREATE TABLE IF NOT EXISTS \`${db}\`.\`tiktok_pixels\` (
        \`id\` CHAR(36) PRIMARY KEY DEFAULT (UUID()),
        \`pixel_id\` VARCHAR(255) NOT NULL,
        \`access_token\` VARCHAR(500) NULL,
        \`status\` BOOLEAN NOT NULL DEFAULT 1,
        \`created_at\` TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
        \`updated_at\` TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP
      ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;
    `,
    },
    // 50. Google Analytics (google_analytics)
    {
        name: "google_analytics",
        columns: [
            { name: "id", definition: "CHAR(36) PRIMARY KEY DEFAULT (UUID())" },
            { name: "tracking_id", definition: "VARCHAR(255) NOT NULL" },
            { name: "analytics_property_id", definition: "VARCHAR(255) NOT NULL" },
            { name: "status", definition: "BOOLEAN NOT NULL DEFAULT 0" },
            { name: "created_at", definition: "TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP" },
            { name: "updated_at", definition: "TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP" },
        ],
        createSql: (db) => `
      CREATE TABLE IF NOT EXISTS \`${db}\`.\`google_analytics\` (
        \`id\` CHAR(36) PRIMARY KEY DEFAULT (UUID()),
        \`tracking_id\` VARCHAR(255) NOT NULL,
        \`analytics_property_id\` VARCHAR(255) NOT NULL,
        \`status\` BOOLEAN NOT NULL DEFAULT 0,
        \`created_at\` TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
        \`updated_at\` TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP
      ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;
    `,
    },
    // 51. SMTP Settings (smtp)
    {
        name: "smtp",
        columns: [
            { name: "id", definition: "CHAR(36) PRIMARY KEY DEFAULT (UUID())" },
            { name: "mail_host", definition: "VARCHAR(255) NOT NULL" },
            { name: "mail_port", definition: "INT NOT NULL" },
            { name: "mail_username", definition: "VARCHAR(255) NOT NULL" },
            { name: "mail_password", definition: "VARCHAR(255) NOT NULL" },
            { name: "mail_encryption", definition: "VARCHAR(50) NOT NULL DEFAULT 'ssl'" },
            { name: "mail_from_address", definition: "VARCHAR(255) NOT NULL" },
            { name: "mail_from_name", definition: "VARCHAR(255) NOT NULL" },
            { name: "created_at", definition: "TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP" },
            { name: "updated_at", definition: "TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP" },
        ],
        createSql: (db) => `
      CREATE TABLE IF NOT EXISTS \`${db}\`.\`smtp\` (
        \`id\` CHAR(36) PRIMARY KEY DEFAULT (UUID()),
        \`mail_host\` VARCHAR(255) NOT NULL,
        \`mail_port\` INT NOT NULL,
        \`mail_username\` VARCHAR(255) NOT NULL,
        \`mail_password\` VARCHAR(255) NOT NULL,
        \`mail_encryption\` VARCHAR(50) NOT NULL DEFAULT 'ssl',
        \`mail_from_address\` VARCHAR(255) NOT NULL,
        \`mail_from_name\` VARCHAR(255) NOT NULL,
        \`created_at\` TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
        \`updated_at\` TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP
      ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;
    `,
    },
    // 52. Size Chart Combinations (size_chart_combinations)
    {
        name: "size_chart_combinations",
        columns: [
            { name: "id", definition: "CHAR(36) PRIMARY KEY DEFAULT (UUID())" },
            { name: "size_chart_id", definition: "CHAR(36) NOT NULL" },
            { name: "size_value_id", definition: "CHAR(36) NOT NULL" },
            { name: "measurement_point_id", definition: "CHAR(36) NOT NULL" },
            { name: "cm_value", definition: "VARCHAR(50) NULL" },
            { name: "inch_value", definition: "VARCHAR(50) NULL" },
            { name: "created_at", definition: "TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP" },
            { name: "updated_at", definition: "TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP" },
        ],
        createSql: (db) => `
      CREATE TABLE IF NOT EXISTS \`${db}\`.\`size_chart_combinations\` (
        \`id\` CHAR(36) PRIMARY KEY DEFAULT (UUID()),
        \`size_chart_id\` CHAR(36) NOT NULL,
        \`size_value_id\` CHAR(36) NOT NULL,
        \`measurement_point_id\` CHAR(36) NOT NULL,
        \`cm_value\` VARCHAR(50) NULL,
        \`inch_value\` VARCHAR(50) NULL,
        \`created_at\` TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
        \`updated_at\` TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
        UNIQUE KEY \`uq_size_chart_cell\` (\`size_chart_id\`, \`size_value_id\`, \`measurement_point_id\`),
        CONSTRAINT \`fk_scc_size_chart_${db}\` FOREIGN KEY (\`size_chart_id\`) REFERENCES \`${db}\`.\`size_charts\` (\`id\`) ON DELETE CASCADE,
        CONSTRAINT \`fk_scc_size_value_${db}\` FOREIGN KEY (\`size_value_id\`) REFERENCES \`${db}\`.\`value\` (\`id\`) ON DELETE CASCADE,
        CONSTRAINT \`fk_scc_measurement_point_${db}\` FOREIGN KEY (\`measurement_point_id\`) REFERENCES \`${db}\`.\`measurement_points\` (\`id\`) ON DELETE CASCADE
      ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;
    `,
    },
    // 53. Meta Ads Integration Settings (meta_ads)
    {
        name: "meta_ads",
        columns: [
            { name: "id", definition: "CHAR(36) PRIMARY KEY DEFAULT (UUID())" },
            { name: "ad_account_id", definition: "VARCHAR(255) NOT NULL" },
            { name: "access_token", definition: "TEXT NOT NULL" },
            { name: "app_id", definition: "VARCHAR(255) NULL" },
            { name: "app_secret", definition: "TEXT NULL" },
            { name: "pixel_id", definition: "VARCHAR(255) NULL" },
            { name: "api_version", definition: "VARCHAR(20) NOT NULL DEFAULT 'v21.0'" },
            { name: "status", definition: "BOOLEAN NOT NULL DEFAULT TRUE" },
            { name: "created_at", definition: "TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP" },
            { name: "updated_at", definition: "TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP" },
        ],
        createSql: (db) => `
      CREATE TABLE IF NOT EXISTS \`${db}\`.\`meta_ads\` (
        \`id\` CHAR(36) PRIMARY KEY DEFAULT (UUID()),
        \`ad_account_id\` VARCHAR(255) NOT NULL,
        \`access_token\` TEXT NOT NULL,
        \`app_id\` VARCHAR(255) NULL,
        \`app_secret\` TEXT NULL,
        \`pixel_id\` VARCHAR(255) NULL,
        \`api_version\` VARCHAR(20) NOT NULL DEFAULT 'v21.0',
        \`status\` BOOLEAN NOT NULL DEFAULT TRUE,
        \`created_at\` TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
        \`updated_at\` TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP
      ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;
    `,
    },
    ...tenantSchema_1.V1_1_TABLE_DEFINITIONS,
];
/**
 * 1. Create a new MySQL tenant database/schema and generate all 21 tables inside it.
 */
async function createTenantSchema(subdomain) {
    const connection = await db_1.pool.getConnection();
    try {
        await connection.query("SET FOREIGN_KEY_CHECKS = 0;");
        // 1. Create the tenant database / schema
        await connection.query(`CREATE DATABASE IF NOT EXISTS \`${subdomain}\` CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;`);
        // 2. Switch context to the new tenant schema
        await connection.query(`USE \`${subdomain}\`;`);
        // 3. Create all tables from canonical definitions
        for (const tableDef of exports.TENANT_TABLE_DEFINITIONS) {
            await connection.query(tableDef.createSql(subdomain));
        }
        // 4. Insert Default Initial Data
        await connection.query(`
      INSERT INTO \`${subdomain}\`.\`lang\` (\`id\`, \`name\`, \`status\`)
      VALUES 
        (UUID(), 'ar', 1),
        (UUID(), 'en', 1);
    `);
        await connection.query(`
      INSERT INTO \`${subdomain}\`.\`role\` (\`id\`, \`name\`)
      VALUES (UUID(), 'admin');
    `);
        // Default "Color" attribute and its color values
        await (0, defaultColorSeedService_1.ensureDefaultColorAttribute)(connection, subdomain);
        await connection.query("SET FOREIGN_KEY_CHECKS = 1;");
    }
    catch (error) {
        console.error(`Error creating schema for subdomain "${subdomain}":`, error);
        throw error;
    }
    finally {
        connection.release();
    }
}
/**
 * 2. Migrate a single tenant schema by comparing canonical model definitions with MySQL INFORMATION_SCHEMA.
 */
async function migrateTenantSchema(subdomain) {
    const connection = await db_1.pool.getConnection();
    const summary = {
        subdomain,
        createdTables: [],
        addedColumns: [],
        errors: [],
    };
    try {
        await connection.query("SET FOREIGN_KEY_CHECKS = 0;");
        await connection.query(`CREATE DATABASE IF NOT EXISTS \`${subdomain}\` CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;`);
        const [tableRows] = (await connection.query("SELECT TABLE_NAME FROM INFORMATION_SCHEMA.TABLES WHERE TABLE_SCHEMA = ?;", [subdomain]));
        const existingTables = new Set(Array.isArray(tableRows) ? tableRows.map((r) => r.TABLE_NAME || r.table_name) : []);
        const [columnRows] = (await connection.query("SELECT TABLE_NAME, COLUMN_NAME FROM INFORMATION_SCHEMA.COLUMNS WHERE TABLE_SCHEMA = ?;", [subdomain]));
        const existingColumnsByTable = new Map();
        if (Array.isArray(columnRows)) {
            for (const col of columnRows) {
                const tbl = col.TABLE_NAME || col.table_name;
                const colName = col.COLUMN_NAME || col.column_name;
                if (!existingColumnsByTable.has(tbl)) {
                    existingColumnsByTable.set(tbl, new Set());
                }
                existingColumnsByTable.get(tbl).add(colName);
            }
        }
        for (const tableDef of exports.TENANT_TABLE_DEFINITIONS) {
            if (!existingTables.has(tableDef.name)) {
                try {
                    await connection.query(tableDef.createSql(subdomain));
                    summary.createdTables.push(tableDef.name);
                }
                catch (err) {
                    summary.errors.push(`Error creating table ${tableDef.name}: ${err.message}`);
                }
            }
            else {
                const tableCols = existingColumnsByTable.get(tableDef.name) || new Set();
                for (const colDef of tableDef.columns) {
                    if (!tableCols.has(colDef.name)) {
                        try {
                            await connection.query(`ALTER TABLE \`${subdomain}\`.\`${tableDef.name}\` ADD COLUMN \`${colDef.name}\` ${colDef.definition};`);
                            summary.addedColumns.push({ table: tableDef.name, column: colDef.name });
                        }
                        catch (err) {
                            summary.errors.push(`Error adding column ${tableDef.name}.${colDef.name}: ${err.message}`);
                        }
                    }
                }
            }
        }
        // Ensure address.customer_id allows NULL for guest checkout orders
        if (existingTables.has("address")) {
            const [addrCustCol] = (await connection.query("SELECT IS_NULLABLE FROM INFORMATION_SCHEMA.COLUMNS WHERE TABLE_SCHEMA = ? AND TABLE_NAME = 'address' AND COLUMN_NAME = 'customer_id';", [subdomain]));
            if (Array.isArray(addrCustCol) && addrCustCol[0]?.IS_NULLABLE === "NO") {
                await connection.query(`ALTER TABLE \`${subdomain}\`.\`address\` MODIFY COLUMN \`customer_id\` CHAR(36) NULL;`);
            }
        }
        // Ensure address.customer_id, order_cart.customer_id, and order_items.product_id use ON DELETE CASCADE
        const cascadeFkSpecs = [
            { table: "address", column: "customer_id", refTable: "customer", refCol: "id", fkName: `fk_address_customer_${subdomain}` },
            { table: "order_cart", column: "customer_id", refTable: "customer", refCol: "id", fkName: `fk_order_cart_customer_${subdomain}` },
            { table: "order_items", column: "product_id", refTable: "products", refCol: "id", fkName: `fk_oi_product_${subdomain}` },
        ];
        for (const fk of cascadeFkSpecs) {
            if (!existingTables.has(fk.table))
                continue;
            const [fkRows] = (await connection.query(`SELECT rc.CONSTRAINT_NAME, rc.DELETE_RULE
         FROM INFORMATION_SCHEMA.KEY_COLUMN_USAGE kcu
         JOIN INFORMATION_SCHEMA.REFERENTIAL_CONSTRAINTS rc
           ON rc.CONSTRAINT_SCHEMA = kcu.TABLE_SCHEMA
           AND rc.CONSTRAINT_NAME = kcu.CONSTRAINT_NAME
         WHERE kcu.TABLE_SCHEMA = ? AND kcu.TABLE_NAME = ? AND kcu.COLUMN_NAME = ? AND kcu.REFERENCED_TABLE_NAME = ?;`, [subdomain, fk.table, fk.column, fk.refTable]));
            if (Array.isArray(fkRows) && fkRows[0] && fkRows[0].DELETE_RULE !== "CASCADE") {
                const currentFkName = fkRows[0].CONSTRAINT_NAME;
                await connection.query(`ALTER TABLE \`${subdomain}\`.\`${fk.table}\` DROP FOREIGN KEY \`${currentFkName}\`;`);
                await connection.query(`ALTER TABLE \`${subdomain}\`.\`${fk.table}\` ADD CONSTRAINT \`${fk.fkName}\` FOREIGN KEY (\`${fk.column}\`) REFERENCES \`${subdomain}\`.\`${fk.refTable}\` (\`${fk.refCol}\`) ON DELETE CASCADE;`);
            }
        }
        // Ensure popup.product_id, popup.category_id, and popup.discount_id have ON DELETE CASCADE FKs
        if (existingTables.has("popup")) {
            const popupFkSpecs = [
                { column: "product_id", refTable: "products", fkName: `fk_popup_product_${subdomain}` },
                { column: "category_id", refTable: "category", fkName: `fk_popup_category_${subdomain}` },
                { column: "discount_id", refTable: "discount", fkName: `fk_popup_discount_${subdomain}` },
            ];
            for (const fk of popupFkSpecs) {
                if (!existingTables.has(fk.refTable))
                    continue;
                const [fkRows] = (await connection.query(`SELECT rc.CONSTRAINT_NAME, rc.DELETE_RULE
           FROM INFORMATION_SCHEMA.KEY_COLUMN_USAGE kcu
           JOIN INFORMATION_SCHEMA.REFERENTIAL_CONSTRAINTS rc
             ON rc.CONSTRAINT_SCHEMA = kcu.TABLE_SCHEMA
             AND rc.CONSTRAINT_NAME = kcu.CONSTRAINT_NAME
           WHERE kcu.TABLE_SCHEMA = ? AND kcu.TABLE_NAME = 'popup' AND kcu.COLUMN_NAME = ? AND kcu.REFERENCED_TABLE_NAME = ?;`, [subdomain, fk.column, fk.refTable]));
                if (Array.isArray(fkRows) && fkRows.length === 0) {
                    await connection.query(`ALTER TABLE \`${subdomain}\`.\`popup\` ADD CONSTRAINT \`${fk.fkName}\` FOREIGN KEY (\`${fk.column}\`) REFERENCES \`${subdomain}\`.\`${fk.refTable}\` (\`id\`) ON DELETE CASCADE;`);
                }
                else if (Array.isArray(fkRows) && fkRows[0] && fkRows[0].DELETE_RULE !== "CASCADE") {
                    await connection.query(`ALTER TABLE \`${subdomain}\`.\`popup\` DROP FOREIGN KEY \`${fkRows[0].CONSTRAINT_NAME}\`;`);
                    await connection.query(`ALTER TABLE \`${subdomain}\`.\`popup\` ADD CONSTRAINT \`${fk.fkName}\` FOREIGN KEY (\`${fk.column}\`) REFERENCES \`${subdomain}\`.\`${fk.refTable}\` (\`id\`) ON DELETE CASCADE;`);
                }
            }
        }
        // Ensure order_product.product_id and order_items.product_id allow NULL for bundle items
        for (const tblName of ["order_product", "order_items"]) {
            if (existingTables.has(tblName)) {
                const [prodCol] = (await connection.query("SELECT IS_NULLABLE FROM INFORMATION_SCHEMA.COLUMNS WHERE TABLE_SCHEMA = ? AND TABLE_NAME = ? AND COLUMN_NAME = 'product_id';", [subdomain, tblName]));
                if (Array.isArray(prodCol) && prodCol[0]?.IS_NULLABLE === "NO") {
                    await connection.query(`ALTER TABLE \`${subdomain}\`.\`${tblName}\` MODIFY COLUMN \`product_id\` CHAR(36) NULL;`);
                }
            }
        }
        // Ensure orders.order_number is VARCHAR(50) NOT NULL (non-incrementing, unique)
        if (existingTables.has("orders")) {
            const [orderNumCol] = (await connection.query("SELECT DATA_TYPE, EXTRA FROM INFORMATION_SCHEMA.COLUMNS WHERE TABLE_SCHEMA = ? AND TABLE_NAME = 'orders' AND COLUMN_NAME = 'order_number';", [subdomain]));
            if (Array.isArray(orderNumCol) &&
                orderNumCol[0] &&
                (String(orderNumCol[0].DATA_TYPE).toLowerCase() !== "varchar" ||
                    String(orderNumCol[0].EXTRA).toLowerCase().includes("auto_increment"))) {
                await connection.query(`ALTER TABLE \`${subdomain}\`.\`orders\` MODIFY COLUMN \`order_number\` VARCHAR(50) NOT NULL;`);
            }
        }
        // Ensure paymob.iframe_id and paymob.integration_id allow NULL for wallet-only configs
        if (existingTables.has("paymob")) {
            for (const colName of ["iframe_id", "integration_id"]) {
                const [paymobCol] = (await connection.query("SELECT IS_NULLABLE FROM INFORMATION_SCHEMA.COLUMNS WHERE TABLE_SCHEMA = ? AND TABLE_NAME = 'paymob' AND COLUMN_NAME = ?;", [subdomain, colName]));
                if (Array.isArray(paymobCol) && paymobCol[0]?.IS_NULLABLE === "NO") {
                    await connection.query(`ALTER TABLE \`${subdomain}\`.\`paymob\` MODIFY COLUMN \`${colName}\` VARCHAR(255) NULL;`);
                }
            }
        }
        // Ensure v1.1 nullable columns: customer.email, customer.password, orders.address_id
        const nullableMigrations = [
            { table: "customer", column: "email", modifySql: "VARCHAR(255) NULL" },
            { table: "customer", column: "password", modifySql: "VARCHAR(255) NULL" },
            { table: "orders", column: "address_id", modifySql: "CHAR(36) NULL" },
        ];
        for (const m of nullableMigrations) {
            if (existingTables.has(m.table)) {
                const [colInfo] = (await connection.query("SELECT IS_NULLABLE FROM INFORMATION_SCHEMA.COLUMNS WHERE TABLE_SCHEMA = ? AND TABLE_NAME = ? AND COLUMN_NAME = ?;", [subdomain, m.table, m.column]));
                if (Array.isArray(colInfo) && colInfo[0]?.IS_NULLABLE === "NO") {
                    await connection.query(`ALTER TABLE \`${subdomain}\`.\`${m.table}\` MODIFY COLUMN \`${m.column}\` ${m.modifySql};`);
                }
            }
        }
        // Ensure orders.status ENUM includes 'out_for_deliver' and 'delivered'
        if (existingTables.has("orders")) {
            const [ordersStatusCol] = (await connection.query("SELECT COLUMN_TYPE FROM INFORMATION_SCHEMA.COLUMNS WHERE TABLE_SCHEMA = ? AND TABLE_NAME = 'orders' AND COLUMN_NAME = 'status';", [subdomain]));
            const columnType = String(ordersStatusCol?.[0]?.COLUMN_TYPE || "");
            if (columnType && (!columnType.includes("'delivered'") || !columnType.includes("'confirmed'"))) {
                await connection.query(`ALTER TABLE \`${subdomain}\`.\`orders\` MODIFY COLUMN \`status\` ENUM('pending', 'confirmed', 'approve', 'reject', 'faild', 'canceled', 'returned', 'out_for_deliver', 'delivered') NOT NULL DEFAULT 'pending';`);
            }
        }
        // Ensure existing settings rows have a generated api_key and default currency
        if (existingTables.has("settings")) {
            await connection.query(`UPDATE \`${subdomain}\`.\`settings\` SET \`api_key\` = CONCAT('ws_', UUID(), '_', REPLACE(UUID(), '-', '')) WHERE \`api_key\` IS NULL OR \`api_key\` = '';`);
            await connection.query(`UPDATE \`${subdomain}\`.\`settings\` SET \`currency\` = 'EGP' WHERE \`currency\` IS NULL OR \`currency\` = '';`);
        }
        // Ensure customer_review.product_id FK references `products` (not `product`)
        if (existingTables.has("customer_review")) {
            const [brokenFkRows] = (await connection.query("SELECT CONSTRAINT_NAME FROM INFORMATION_SCHEMA.KEY_COLUMN_USAGE WHERE TABLE_SCHEMA = ? AND TABLE_NAME = 'customer_review' AND REFERENCED_TABLE_NAME = 'product';", [subdomain]));
            if (Array.isArray(brokenFkRows) && brokenFkRows.length > 0) {
                for (const fk of brokenFkRows) {
                    await connection.query(`ALTER TABLE \`${subdomain}\`.\`customer_review\` DROP FOREIGN KEY \`${fk.CONSTRAINT_NAME}\`;`);
                }
                await connection.query(`ALTER TABLE \`${subdomain}\`.\`customer_review\` ADD CONSTRAINT \`fk_customer_review_product_${subdomain}\` FOREIGN KEY (\`product_id\`) REFERENCES \`${subdomain}\`.\`products\`(\`id\`) ON DELETE CASCADE;`);
            }
        }
        const [langCountRows] = (await connection.query(`SELECT COUNT(*) as count FROM \`${subdomain}\`.\`lang\`;`));
        if (Array.isArray(langCountRows) && Number(langCountRows[0]?.count) === 0) {
            await connection.query(`
        INSERT INTO \`${subdomain}\`.\`lang\` (\`id\`, \`name\`, \`status\`)
        VALUES (UUID(), 'ar', 1), (UUID(), 'en', 1);
      `);
        }
        const [roleCountRows] = (await connection.query(`SELECT COUNT(*) as count FROM \`${subdomain}\`.\`role\`;`));
        if (Array.isArray(roleCountRows) && Number(roleCountRows[0]?.count) === 0) {
            await connection.query(`
        INSERT INTO \`${subdomain}\`.\`role\` (\`id\`, \`name\`)
        VALUES (UUID(), 'admin');
      `);
        }
        // Ensure default "Color" attribute and its values exist for existing tenants
        await (0, defaultColorSeedService_1.ensureDefaultColorAttribute)(connection, subdomain);
        // Ensure default protected "Cash" financial account exists
        await (0, defaultFinancialAccountSeed_1.ensureDefaultCashAccount)(connection, subdomain);
        await connection.query("SET FOREIGN_KEY_CHECKS = 1;");
    }
    catch (error) {
        summary.errors.push(error.message);
    }
    finally {
        connection.release();
    }
    return summary;
}
/**
 * 3. Migrate ALL tenants registered in the central `users` table.
 */
async function migrateAllTenants() {
    const connection = await db_1.pool.getConnection();
    const summaries = [];
    try {
        const centralDbName = process.env.DB_CENTRAL_NAME || process.env.DB_NAME || "systigo";
        let users = [];
        try {
            const [rows] = (await connection.query(`SELECT subdomain FROM \`${centralDbName}\`.\`users\` WHERE subdomain IS NOT NULL;`));
            users = rows;
        }
        catch (err) {
            if (err.code === "ER_NO_SUCH_TABLE" || err.errno === 1146) {
                console.error(`\n❌ Error: Table '${centralDbName}.users' does not exist.`);
                console.error(`   👉 Reasons & Fixes:`);
                console.error(`   1. Central database tables have not been created yet.`);
                console.error(`      Run "npm run migrate-db" in the Central project (ECommerce) to create the central tables.`);
                console.error(`   2. The database name in .env is incorrect.`);
                console.error(`      Check DB_NAME or DB_CENTRAL_NAME in your .env file (e.g. should it be "wegostores" instead of "wegostore"?).\n`);
                return [];
            }
            throw err;
        }
        if (!Array.isArray(users) || users.length === 0) {
            console.log("No tenant users found in central database.");
            return [];
        }
        console.log(`Found ${users.length} tenant(s) to inspect & migrate...\n`);
        for (const u of users) {
            const subdomain = u.subdomain;
            console.log(`-> Migrating tenant: "${subdomain}"...`);
            const summary = await migrateTenantSchema(subdomain);
            summaries.push(summary);
            if (summary.createdTables.length > 0) {
                console.log(`   + Created tables: ${summary.createdTables.join(", ")}`);
            }
            if (summary.addedColumns.length > 0) {
                console.log(`   + Added columns: ${summary.addedColumns
                    .map((c) => `${c.table}.${c.column}`)
                    .join(", ")}`);
            }
            if (summary.createdTables.length === 0 && summary.addedColumns.length === 0) {
                console.log(`   ✓ Schema is fully up to date.`);
            }
            if (summary.errors.length > 0) {
                console.error(`   ✗ Errors: ${summary.errors.join("; ")}`);
            }
        }
    }
    finally {
        connection.release();
    }
    return summaries;
}
/**
 * 4. Rename tenant schema in MySQL by creating new database, moving tables, and dropping old database.
 */
async function renameTenantSchema(oldSubdomain, newSubdomain) {
    const connection = await db_1.pool.getConnection();
    try {
        await connection.query("SET FOREIGN_KEY_CHECKS = 0;");
        // 1. Create the new schema
        await connection.query(`CREATE DATABASE IF NOT EXISTS \`${newSubdomain}\` CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;`);
        // 2. Fetch all tables from the old schema
        const [rows] = (await connection.query(`SHOW TABLES FROM \`${oldSubdomain}\`;`));
        if (Array.isArray(rows) && rows.length > 0) {
            for (const row of rows) {
                const tableName = Object.values(row)[0];
                await connection.query(`RENAME TABLE \`${oldSubdomain}\`.\`${tableName}\` TO \`${newSubdomain}\`.\`${tableName}\`;`);
            }
        }
        // 3. Drop old schema
        await connection.query(`DROP DATABASE IF EXISTS \`${oldSubdomain}\`;`);
        await connection.query("SET FOREIGN_KEY_CHECKS = 1;");
    }
    catch (error) {
        console.error(`Error renaming schema from "${oldSubdomain}" to "${newSubdomain}":`, error);
        throw error;
    }
    finally {
        connection.release();
    }
}
/**
 * 5. Delete tenant database/schema when a tenant user is removed.
 */
async function deleteTenantSchema(subdomain) {
    const connection = await db_1.pool.getConnection();
    try {
        await connection.query(`DROP DATABASE IF EXISTS \`${subdomain}\`;`);
    }
    catch (error) {
        console.error(`Error deleting schema for subdomain "${subdomain}":`, error);
        throw error;
    }
    finally {
        connection.release();
    }
}
