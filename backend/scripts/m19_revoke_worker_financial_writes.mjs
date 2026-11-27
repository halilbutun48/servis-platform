import { PrismaClient } from "../node_modules/@prisma/client/index.js";

const databaseUrl = String(process.env.M19_MIGRATION_DB_URL || "").trim();
if (!databaseUrl) throw new Error("M19_MIGRATION_DB_URL gerekli");

const client = new PrismaClient({ datasources: { db: { url: databaseUrl } } });
const financialTables = [
  "CompanyBudgetPlan",
  "RoomQuoteFloorDraft",
  "HakedisRecord",
  "InvoiceRecord",
  "InvoiceCollection",
  "RoomCostEntry",
];

try {
  for (const table of financialTables) {
    await client.$executeRawUnsafe(`REVOKE INSERT, UPDATE, DELETE, TRUNCATE ON TABLE public."${table}" FROM m19_worker`);
  }
} finally {
  await client.$disconnect();
}
