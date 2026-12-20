"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.V1_1_TABLE_DEFINITIONS = void 0;
const v1_1Core_1 = require("./definitions/v1_1Core");
const v1_1Pos_1 = require("./definitions/v1_1Pos");
const v1_1Inventory_1 = require("./definitions/v1_1Inventory");
exports.V1_1_TABLE_DEFINITIONS = [
    ...v1_1Core_1.V1_1_CORE_TABLES,
    ...v1_1Pos_1.V1_1_POS_TABLES,
    ...v1_1Inventory_1.V1_1_INVENTORY_TABLES,
];
