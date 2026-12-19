export interface TableColumnDef {
  name: string;
  definition: string;
}

export interface TableDef {
  name: string;
  createSql: (db: string) => string;
  columns: TableColumnDef[];
}
