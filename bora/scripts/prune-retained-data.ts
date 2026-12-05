import "dotenv/config";

const maintenanceDatabaseUrl = process.env.BACKUP_DATABASE_URL?.trim();
if (!maintenanceDatabaseUrl) throw new Error("Set BACKUP_DATABASE_URL explicitly before running retention maintenance; the script will not guess which database to change.");
process.env.DATABASE_URL = maintenanceDatabaseUrl;

const allowedArguments = new Set(["--apply"]);
const unexpectedArguments = process.argv.slice(2).filter((argument) => !allowedArguments.has(argument));
if (unexpectedArguments.length > 0) throw new Error("Only the optional --apply argument is supported.");
const apply = process.argv.includes("--apply");

const now = new Date();
const daysAgo = (days: number) => new Date(now.getTime() - days * 24 * 60 * 60 * 1000);
const tokenCutoff = daysAgo(1);
const sessionCutoff = daysAgo(30);
const rateLimitCutoff = daysAgo(1);
const removedChatCutoff = daysAgo(30);
const activeChatCutoff = daysAgo(365);
const contactCutoff = daysAgo(180);

async function main() {
  const { prisma } = await import("../src/lib/prisma.js");
  const where = {
    tokens: { OR: [{ expiresAt: { lt: tokenCutoff } }, { usedAt: { lt: tokenCutoff } }] },
    sessions: { OR: [{ expiresAt: { lt: sessionCutoff } }, { revokedAt: { lt: sessionCutoff } }] },
    accessLimits: { expiresAt: { lt: rateLimitCutoff } },
    chatMessages: {
      OR: [
        { status: "REMOVED" as const, createdAt: { lt: removedChatCutoff } },
        { status: "ACTIVE" as const, createdAt: { lt: activeChatCutoff } },
      ],
    },
    contactMessages: { createdAt: { lt: contactCutoff } },
  };

  try {
  const counts = await Promise.all([
    prisma.emailLoginToken.count({ where: where.tokens }),
    prisma.userSession.count({ where: where.sessions }),
    prisma.accessRequestLimit.count({ where: where.accessLimits }),
    prisma.chatMensagen.count({ where: where.chatMessages }),
    prisma.mensagemContact.count({ where: where.contactMessages }),
  ]);
  const labels = ["expired/used tokens", "expired/revoked sessions", "old rate-limit counters", "old chat messages", "old contact messages"];

  if (!apply) {
    console.log("Dry run only. Add --apply to permanently remove records past the documented retention periods.");
    labels.forEach((label, index) => console.log(`${label}: ${counts[index]}`));
    console.log("Gallery images are retained until an ADMIN removes them; this job never deletes image records or objects.");
    return;
  }

  const deleted = await prisma.$transaction([
    prisma.emailLoginToken.deleteMany({ where: where.tokens }),
    prisma.userSession.deleteMany({ where: where.sessions }),
    prisma.accessRequestLimit.deleteMany({ where: where.accessLimits }),
    prisma.chatMensagen.deleteMany({ where: where.chatMessages }),
    prisma.mensagemContact.deleteMany({ where: where.contactMessages }),
  ]);
  console.log("Retention cleanup completed. Deleted record counts:");
  deleted.forEach((result, index) => console.log(`${labels[index]}: ${result.count}`));
  console.log("Gallery images were not changed.");
  } finally {
    await prisma.$disconnect();
  }
}

main()
  .catch(() => {
    console.error("Retention cleanup failed. Check database connectivity and migration status; no record details were logged.");
    process.exitCode = 1;
  });
