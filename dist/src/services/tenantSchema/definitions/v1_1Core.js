"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.V1_1_CORE_TABLES = void 0;
exports.V1_1_CORE_TABLES = [
    {
        name: "customer_group",
        columns: [
            { name: "id", definition: "CHAR(36) PRIMARY KEY DEFAULT (UUID())" },
            { name: "name", definition: "VARCHAR(255) NOT NULL" },
            { name: "status", definition: "ENUM('active','inactive') NOT NULL DEFAULT 'active'" },
            { name: "created_at", definition: "TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP" },
            { name: "updated_at", definition: "TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP" },
        ],
        createSql: (db) => `
      CREATE TABLE IF NOT EXISTS \`${db}\`.\`customer_group\` (
        \`id\` CHAR(36) PRIMARY KEY DEFAULT (UUID()),
        \`name\` VARCHAR(255) NOT NULL,
        \`status\` ENUM('active','inactive') NOT NULL DEFAULT 'active',
        \`created_at\` TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
        \`updated_at\` TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP
      ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;
    `,
    },
    {
        name: "unit",
        columns: [
            { name: "id", definition: "CHAR(36) PRIMARY KEY DEFAULT (UUID())" },
            { name: "name", definition: "VARCHAR(255) NOT NULL" },
            { name: "name_ar", definition: "VARCHAR(255) NOT NULL" },
            { name: "abbreviation", definition: "VARCHAR(50) NOT NULL" },
            { name: "base_unit_id", definition: "CHAR(36) NULL" },
            { name: "value", definition: "DECIMAL(14,4) NULL" },
            { name: "operator", definition: "ENUM('multiply','divide') NULL" },
            { name: "note", definition: "TEXT NULL" },
            { name: "created_at", definition: "TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP" },
            { name: "updated_at", definition: "TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP" },
        ],
        createSql: (db) => `
      CREATE TABLE IF NOT EXISTS \`${db}\`.\`unit\` (
        \`id\` CHAR(36) PRIMARY KEY DEFAULT (UUID()),
        \`name\` VARCHAR(255) NOT NULL,
        \`name_ar\` VARCHAR(255) NOT NULL,
        \`abbreviation\` VARCHAR(50) NOT NULL,
        \`base_unit_id\` CHAR(36) NULL,
        \`value\` DECIMAL(14,4) NULL,
        \`operator\` ENUM('multiply','divide') NULL,
        \`note\` TEXT NULL,
        \`created_at\` TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
        \`updated_at\` TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
        FOREIGN KEY (\`base_unit_id\`) REFERENCES \`${db}\`.\`unit\`(\`id\`) ON DELETE RESTRICT
      ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;
    `,
    },
    {
        name: "branch",
        columns: [
            { name: "id", definition: "CHAR(36) PRIMARY KEY DEFAULT (UUID())" },
            { name: "name", definition: "VARCHAR(255) NOT NULL" },
            { name: "name_ar", definition: "VARCHAR(255) NOT NULL" },
            { name: "status", definition: "ENUM('active','inactive') NOT NULL DEFAULT 'active'" },
            { name: "lat", definition: "DECIMAL(10,7) NULL" },
            { name: "lng", definition: "DECIMAL(10,7) NULL" },
            { name: "stock", definition: "DECIMAL(14,3) NOT NULL DEFAULT 0.000" },
            { name: "showed_stock", definition: "DECIMAL(14,3) NOT NULL DEFAULT 0.000" },
            { name: "hide_stock", definition: "DECIMAL(14,3) NOT NULL DEFAULT 0.000" },
            { name: "created_at", definition: "TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP" },
            { name: "updated_at", definition: "TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP" },
        ],
        createSql: (db) => `
      CREATE TABLE IF NOT EXISTS \`${db}\`.\`branch\` (
        \`id\` CHAR(36) PRIMARY KEY DEFAULT (UUID()),
        \`name\` VARCHAR(255) NOT NULL,
        \`name_ar\` VARCHAR(255) NOT NULL,
        \`status\` ENUM('active','inactive') NOT NULL DEFAULT 'active',
        \`lat\` DECIMAL(10,7) NULL,
        \`lng\` DECIMAL(10,7) NULL,
        \`stock\` DECIMAL(14,3) NOT NULL DEFAULT 0.000,
        \`showed_stock\` DECIMAL(14,3) NOT NULL DEFAULT 0.000,
        \`hide_stock\` DECIMAL(14,3) NOT NULL DEFAULT 0.000,
        \`created_at\` TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
        \`updated_at\` TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP
      ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;
    `,
    },
    {
        name: "financial_account",
        columns: [
            { name: "id", definition: "CHAR(36) PRIMARY KEY DEFAULT (UUID())" },
            { name: "name", definition: "VARCHAR(255) NOT NULL" },
            { name: "name_ar", definition: "VARCHAR(255) NOT NULL" },
            { name: "start_cash", definition: "DECIMAL(14,2) NOT NULL DEFAULT 0.00" },
            { name: "balance", definition: "DECIMAL(14,2) NOT NULL DEFAULT 0.00" },
            { name: "icon", definition: "VARCHAR(500) NULL" },
            { name: "is_default", definition: "BOOLEAN NOT NULL DEFAULT FALSE" },
            { name: "status", definition: "ENUM('active','inactive') NOT NULL DEFAULT 'active'" },
            { name: "created_at", definition: "TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP" },
            { name: "updated_at", definition: "TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP" },
        ],
        createSql: (db) => `
      CREATE TABLE IF NOT EXISTS \`${db}\`.\`financial_account\` (
        \`id\` CHAR(36) PRIMARY KEY DEFAULT (UUID()),
        \`name\` VARCHAR(255) NOT NULL,
        \`name_ar\` VARCHAR(255) NOT NULL,
        \`start_cash\` DECIMAL(14,2) NOT NULL DEFAULT 0.00,
        \`balance\` DECIMAL(14,2) NOT NULL DEFAULT 0.00,
        \`icon\` VARCHAR(500) NULL,
        \`is_default\` BOOLEAN NOT NULL DEFAULT FALSE,
        \`status\` ENUM('active','inactive') NOT NULL DEFAULT 'active',
        \`created_at\` TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
        \`updated_at\` TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP
      ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;
    `,
    },
    {
        name: "branch_financial_account",
        columns: [
            { name: "id", definition: "CHAR(36) PRIMARY KEY DEFAULT (UUID())" },
            { name: "branch_id", definition: "CHAR(36) NOT NULL" },
            { name: "financial_account_id", definition: "CHAR(36) NOT NULL" },
            { name: "created_at", definition: "TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP" },
        ],
        createSql: (db) => `
      CREATE TABLE IF NOT EXISTS \`${db}\`.\`branch_financial_account\` (
        \`id\` CHAR(36) PRIMARY KEY DEFAULT (UUID()),
        \`branch_id\` CHAR(36) NOT NULL,
        \`financial_account_id\` CHAR(36) NOT NULL,
        \`created_at\` TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
        UNIQUE KEY \`uq_branch_financial_account\` (\`branch_id\`, \`financial_account_id\`),
        FOREIGN KEY (\`branch_id\`) REFERENCES \`${db}\`.\`branch\`(\`id\`) ON DELETE CASCADE,
        FOREIGN KEY (\`financial_account_id\`) REFERENCES \`${db}\`.\`financial_account\`(\`id\`) ON DELETE RESTRICT
      ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;
    `,
    },
    {
        name: "supplier",
        columns: [
            { name: "id", definition: "CHAR(36) PRIMARY KEY DEFAULT (UUID())" },
            { name: "name", definition: "VARCHAR(255) NOT NULL" },
            { name: "phone", definition: "VARCHAR(50) NOT NULL" },
            { name: "company_name", definition: "VARCHAR(255) NULL" },
            { name: "email", definition: "VARCHAR(255) NULL" },
            { name: "address", definition: "VARCHAR(255) NULL" },
            { name: "city_id", definition: "CHAR(36) NULL" },
            { name: "debit", definition: "DECIMAL(14,2) NOT NULL DEFAULT 0.00" },
            { name: "credit", definition: "DECIMAL(14,2) NOT NULL DEFAULT 0.00" },
            { name: "created_at", definition: "TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP" },
            { name: "updated_at", definition: "TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP" },
        ],
        createSql: (db) => `
      CREATE TABLE IF NOT EXISTS \`${db}\`.\`supplier\` (
        \`id\` CHAR(36) PRIMARY KEY DEFAULT (UUID()),
        \`name\` VARCHAR(255) NOT NULL,
        \`phone\` VARCHAR(50) NOT NULL,
        \`company_name\` VARCHAR(255) NULL,
        \`email\` VARCHAR(255) NULL,
        \`address\` VARCHAR(255) NULL,
        \`city_id\` CHAR(36) NULL,
        \`debit\` DECIMAL(14,2) NOT NULL DEFAULT 0.00,
        \`credit\` DECIMAL(14,2) NOT NULL DEFAULT 0.00,
        \`created_at\` TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
        \`updated_at\` TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
        FOREIGN KEY (\`city_id\`) REFERENCES \`${db}\`.\`city\`(\`id\`) ON DELETE SET NULL
      ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;
    `,
    },
    {
        name: "pos_setting",
        columns: [
            { name: "id", definition: "CHAR(36) PRIMARY KEY DEFAULT (UUID())" },
            { name: "enabled", definition: "BOOLEAN NOT NULL DEFAULT FALSE" },
            { name: "created_at", definition: "TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP" },
            { name: "updated_at", definition: "TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP" },
        ],
        createSql: (db) => `
      CREATE TABLE IF NOT EXISTS \`${db}\`.\`pos_setting\` (
        \`id\` CHAR(36) PRIMARY KEY DEFAULT (UUID()),
        \`enabled\` BOOLEAN NOT NULL DEFAULT FALSE,
        \`created_at\` TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
        \`updated_at\` TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP
      ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;
    `,
    },
    {
        name: "warehouse",
        columns: [
            { name: "id", definition: "CHAR(36) PRIMARY KEY DEFAULT (UUID())" },
            { name: "name", definition: "VARCHAR(255) NOT NULL" },
            { name: "name_ar", definition: "VARCHAR(255) NOT NULL" },
            { name: "all_branches", definition: "BOOLEAN NOT NULL DEFAULT FALSE" },
            { name: "status", definition: "ENUM('active','inactive') NOT NULL DEFAULT 'active'" },
            { name: "stock", definition: "DECIMAL(14,3) NOT NULL DEFAULT 0.000" },
            { name: "created_at", definition: "TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP" },
            { name: "updated_at", definition: "TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP" },
        ],
        createSql: (db) => `
      CREATE TABLE IF NOT EXISTS \`${db}\`.\`warehouse\` (
        \`id\` CHAR(36) PRIMARY KEY DEFAULT (UUID()),
        \`name\` VARCHAR(255) NOT NULL,
        \`name_ar\` VARCHAR(255) NOT NULL,
        \`all_branches\` BOOLEAN NOT NULL DEFAULT FALSE,
        \`status\` ENUM('active','inactive') NOT NULL DEFAULT 'active',
        \`stock\` DECIMAL(14,3) NOT NULL DEFAULT 0.000,
        \`created_at\` TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
        \`updated_at\` TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP
      ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;
    `,
    },
    {
        name: "warehouse_branch",
        columns: [
            { name: "id", definition: "CHAR(36) PRIMARY KEY DEFAULT (UUID())" },
            { name: "warehouse_id", definition: "CHAR(36) NOT NULL" },
            { name: "branch_id", definition: "CHAR(36) NOT NULL" },
            { name: "created_at", definition: "TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP" },
        ],
        createSql: (db) => `
      CREATE TABLE IF NOT EXISTS \`${db}\`.\`warehouse_branch\` (
        \`id\` CHAR(36) PRIMARY KEY DEFAULT (UUID()),
        \`warehouse_id\` CHAR(36) NOT NULL,
        \`branch_id\` CHAR(36) NOT NULL,
        \`created_at\` TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
        UNIQUE KEY \`uq_warehouse_branch\` (\`warehouse_id\`, \`branch_id\`),
        FOREIGN KEY (\`warehouse_id\`) REFERENCES \`${db}\`.\`warehouse\`(\`id\`) ON DELETE CASCADE,
        FOREIGN KEY (\`branch_id\`) REFERENCES \`${db}\`.\`branch\`(\`id\`) ON DELETE CASCADE
      ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;
    `,
    },
];
