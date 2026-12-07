import { PrismaClient, Role } from "@prisma/client";
import bcrypt from "bcryptjs";

const prisma = new PrismaClient();

// ============================================================
// SEPARATE PASSWORDS
// ============================================================

const SUPER_ADMIN_PASSWORD = "superadmin@daryeel.so123";
const ADMIN_PASSWORD = "admin@daryeel.so123";

async function main() {
  console.log("🌱 Starting clean Daryeel Health seed...\n");

  // ============================================================
  // 1. CLEAN DATABASE
  // ============================================================

  console.log("🧹 Cleaning database...");

  await prisma.$executeRawUnsafe(`
    DO $$
    DECLARE
      r RECORD;
    BEGIN
      FOR r IN
        SELECT tablename
        FROM pg_tables
        WHERE schemaname = 'public'
          AND tablename <> '_prisma_migrations'
      LOOP
        EXECUTE format(
          'TRUNCATE TABLE %I.%I CASCADE',
          'public',
          r.tablename
        );
      END LOOP;
    END $$;
  `);

  console.log("✅ Database cleaned.\n");

  // ============================================================
  // 2. HASH PASSWORDS
  // ============================================================

  const superAdminPasswordHash = await bcrypt.hash(
    SUPER_ADMIN_PASSWORD,
    12
  );

  const adminPasswordHash = await bcrypt.hash(
    ADMIN_PASSWORD,
    12
  );

  // ============================================================
  // 3. PLATFORM ROLES
  // ============================================================

  console.log("🔐 Creating platform roles...");

  const superAdminRole = await prisma.platformRole.create({
    data: {
      name: "SUPER_ADMIN",
      description: "Full platform access",
      isSystem: true,
      permissions: ["*"],
    },
  });

  const adminRole = await prisma.platformRole.create({
    data: {
      name: "ADMIN",
      description: "Platform administrator",
      isSystem: true,
      permissions: [
        "user:read",
        "user:update",
        "user:suspend",
        "user:password_reset",

        "doctor:read",
        "doctor:verify",
        "doctor:suspend",

        "appointment:read",
        "appointment:update",

        "payment:read",
        "payment:refund",

        "audit:read",

        "settings:read",
        "settings:update",
      ],
    },
  });

  // ============================================================
  // 4. SUPER ADMIN
  // ============================================================

  console.log("👑 Creating SUPER_ADMIN...");

  const superAdmin = await prisma.user.create({
    data: {
      email: "superadmin@daryeel.so",
      phone: "+252634000001",

      passwordHash: superAdminPasswordHash,

      fullName: "Daryeel Super Admin",

      role: Role.SUPER_ADMIN,

      isActive: true,
      isSuspended: false,

      emailVerified: true,
      phoneVerified: true,

      language: "so",
      timezone: "Africa/Mogadishu",

      country: "Somaliland",
      city: "Hargeisa",
    },
  });

  await prisma.userRole.create({
    data: {
      userId: superAdmin.userid,
      roleId: superAdminRole.id,
      assignedBy: superAdmin.userid,
    },
  });

  // ============================================================
  // 5. ADMIN
  // ============================================================

  console.log("👤 Creating ADMIN...");

  const admin = await prisma.user.create({
    data: {
      email: "admin@daryeel.so",
      phone: "+252634000002",

      passwordHash: adminPasswordHash,

      fullName: "Daryeel Administrator",

      role: Role.ADMIN,

      isActive: true,
      isSuspended: false,

      emailVerified: true,
      phoneVerified: true,

      language: "so",
      timezone: "Africa/Mogadishu",

      country: "Somaliland",
      city: "Hargeisa",
    },
  });

  await prisma.userRole.create({
    data: {
      userId: admin.userid,
      roleId: adminRole.id,
      assignedBy: superAdmin.userid,
    },
  });

  // ============================================================
  // 6. RESULT
  // ============================================================

  console.log("\n========================================");
  console.log("✅ Daryeel Health seed completed");
  console.log("========================================\n");

  console.log("👑 SUPER ADMIN");
  console.log("Email:    superadmin@daryeel.so");
  console.log("Password: superadmin@daryeel.so123");

  console.log("\n👤 ADMIN");
  console.log("Email:    admin@daryeel.so");
  console.log("Password: admin@daryeel.so123");

  console.log("\n📊 Total Users: 2");
  console.log("========================================\n");
}

main()
  .catch((error) => {
    console.error("❌ Seed failed:");
    console.error(error);
    process.exit(1);
  })
  .finally(async () => {
    await prisma.$disconnect();
  });
 