import { V1_1_CORE_TABLES } from "./definitions/v1_1Core";
import { V1_1_POS_TABLES } from "./definitions/v1_1Pos";
import { V1_1_INVENTORY_TABLES } from "./definitions/v1_1Inventory";
import { TableDef } from "./types";

export const V1_1_TABLE_DEFINITIONS: TableDef[] = [
  ...V1_1_CORE_TABLES,
  ...V1_1_POS_TABLES,
  ...V1_1_INVENTORY_TABLES,
];
