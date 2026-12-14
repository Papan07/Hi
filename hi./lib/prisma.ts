import { PrismaPg } from "@prisma/adapter-pg";
import { Prisma, PrismaClient } from "@/generated/prisma/client";

const SCHEMA_SIGNATURE = Object.keys(Prisma.MessageScalarFieldEnum).join(",");

const globalForPrisma = globalThis as unknown as {
  prisma: PrismaClient | undefined;
  prismaSignature: string | undefined;
};

function createPrismaClient() {
  const connectionString = process.env.DATABASE_URL;

  if (!connectionString) {
    throw new Error("Missing DATABASE_URL environment variable");
  }

  const adapter = new PrismaPg({ connectionString });
  return new PrismaClient({ adapter });
}

/**
 * Shared Prisma Client singleton configured with the PostgreSQL driver adapter.
 * Automatically refreshes in dev if `prisma generate` changes schema fields.
 */
export const prisma =
  globalForPrisma.prisma && globalForPrisma.prismaSignature === SCHEMA_SIGNATURE
    ? globalForPrisma.prisma
    : createPrismaClient();

if (process.env.NODE_ENV !== "production") {
  if (
    globalForPrisma.prisma &&
    globalForPrisma.prisma !== prisma
  ) {
    void globalForPrisma.prisma.$disconnect().catch(() => {});
  }
  globalForPrisma.prisma = prisma;
  globalForPrisma.prismaSignature = SCHEMA_SIGNATURE;
}
