const {
  PrismaClient,
  IdentityVerificationStatus,
} = require("@prisma/client")
const { createHmac } = require("crypto")

const prisma = new PrismaClient()

function secret() {
  return (
    process.env.PATIENT_IDENTITY_VERIFY_SECRET ||
    process.env.IDENTITY_VERIFY_SECRET ||
    process.env.JWT_SECRET ||
    process.env.JWT_SECRET_TOKEN ||
    "daryeel-patient-identity-verify"
  )
}

function hashIdentityCode(code) {
  return createHmac("sha256", secret())
    .update(String(code || "").trim())
    .digest("hex")
}

async function main() {
  const user = await prisma.user.findFirst({
    where: {
      OR: [
        { email: "solomitob@mailinator.com" },
        { email: { contains: "solomitob" } },
      ],
    },
    select: {
      userid: true,
      email: true,
      fullName: true,
      healthId: true,
    },
  })

  if (!user) {
    console.log("USER_NOT_FOUND")
    const sample = await prisma.user.findMany({
      take: 5,
      select: { email: true, fullName: true, healthId: true },
    })
    console.log(JSON.stringify(sample, null, 2))
    process.exit(1)
  }

  console.log("USER", JSON.stringify(user))

  await prisma.patientIdentityVerification.updateMany({
    where: {
      userId: user.userid,
      status: IdentityVerificationStatus.PENDING,
    },
    data: { status: IdentityVerificationStatus.EXPIRED },
  })

  const plainCode = "1234"
  const expiresAt = new Date(Date.now() + 60 * 60 * 1000)

  const row = await prisma.patientIdentityVerification.create({
    data: {
      userId: user.userid,
      healthId: user.healthId || "DYL-000000",
      codeHash: hashIdentityCode(plainCode),
      expiresAt,
      purpose: "HOSPITAL_CONNECTION",
      requestedByTenantId: "SAMPLE_DEMO",
    },
  })

  await prisma.notification.create({
    data: {
      userId: user.userid,
      title: "Your 4-digit verification code",
      body: [
        "🏥 DARYEEL HEALTH",
        "",
        "Your identity verification code is: 1234",
        "",
        "Sample demo code (60 min).",
        "Share only with hospital staff.",
        "",
        "You can also find this code on your Dashboard.",
      ].join("\n"),
      type: "SYSTEM",
      channel: "IN_APP",
      idempotencyKey: `identity_verify_${row.id}`,
      data: {
        kind: "IDENTITY_CODE",
        code: "1234",
        verificationId: row.id,
        healthId: user.healthId,
        purpose: "HOSPITAL_CONNECTION",
        codeDigits: 4,
        expiresAt: expiresAt.toISOString(),
        expiresInMinutes: 60,
        brand: "DARYEEL",
        section: "dashboard",
        sample: true,
      },
    },
  })

  console.log(
    JSON.stringify(
      {
        ok: true,
        code: "1234",
        verificationId: row.id,
        expiresAt: expiresAt.toISOString(),
        healthId: user.healthId,
        email: user.email,
      },
      null,
      2
    )
  )
}

main()
  .catch((e) => {
    console.error(e)
    process.exit(1)
  })
  .finally(async () => {
    await prisma.$disconnect()
  })
