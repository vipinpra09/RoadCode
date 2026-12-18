import crypto from 'node:crypto';
import path from 'node:path';
import readline from 'node:readline/promises';
import { fileURLToPath } from 'node:url';
import { passwordSchema, usernameSchema } from '@roadcode/shared';
import { PrismaClient } from '@prisma/client';
import dotenv from 'dotenv';
import { hashSecretArgon2id } from '../src/utils/crypto.js';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
dotenv.config({ path: path.resolve(__dirname, '../../.env') });
dotenv.config({ path: path.resolve(__dirname, '../.env') });

const prisma = new PrismaClient();

async function promptInput(question: string): Promise<string> {
  if (!process.stdin.isTTY) {
    throw new Error(
      'Non-interactive environment: set ADMIN_USERNAME & ADMIN_PASSWORD (or PROMOTE_USERNAME) env vars.',
    );
  }
  const rl = readline.createInterface({ input: process.stdin, output: process.stdout });
  try {
    return (await rl.question(question)).trim();
  } finally {
    rl.close();
  }
}

async function main() {
  const allowAdditional =
    process.env.ALLOW_ADDITIONAL_ADMIN === 'true' || process.argv.includes('--force');

  const existingAdminCount = await prisma.user.count({
    where: { role: 'ADMIN' },
  });

  if (existingAdminCount > 0 && !allowAdditional) {
    console.error(
      `Aborted: ${existingAdminCount} administrator account(s) already exist. Pass --force or set ALLOW_ADDITIONAL_ADMIN=true to create or promote another administrator.`,
    );
    process.exit(1);
  }

  const promoteUsername = process.env.PROMOTE_USERNAME?.trim();
  if (promoteUsername) {
    const parsedUsername = usernameSchema.parse(promoteUsername);
    const target = await prisma.user.findUnique({
      where: { usernameLower: parsedUsername.toLowerCase() },
      select: { id: true, username: true, role: true },
    });
    if (!target) {
      console.error(`User "${parsedUsername}" not found.`);
      process.exit(1);
    }
    if (target.role === 'ADMIN') {
      console.log(`User "${target.username}" is already an ADMIN.`);
      return;
    }

    await prisma.$transaction(async (tx) => {
      await tx.user.update({
        where: { id: target.id },
        data: { role: 'ADMIN', status: 'ACTIVE' },
      });
      await tx.adminAuditLog.create({
        data: {
          id: crypto.randomUUID(),
          actorId: target.id,
          action: 'ADMIN_BOOTSTRAPPED_PROMOTION',
          targetType: 'User',
          targetId: target.id,
          metadata: { username: target.username, method: 'cli_promote' },
        },
      });
    });

    console.log(`Successfully promoted "${target.username}" (${target.id}) to ADMIN.`);
    return;
  }

  const rawUsername =
    process.env.ADMIN_USERNAME?.trim() || (await promptInput('Admin username (3-20 chars): '));
  const rawPassword =
    process.env.ADMIN_PASSWORD || (await promptInput('Admin password (strong, 8+ chars): '));
  const rawName = process.env.ADMIN_NAME?.trim() || 'Platform Administrator';

  const username = usernameSchema.parse(rawUsername);
  const password = passwordSchema.parse(rawPassword);
  const usernameLower = username.toLowerCase();

  const existingUser = await prisma.user.findUnique({
    where: { usernameLower },
    select: { id: true, username: true },
  });

  if (existingUser) {
    console.error(
      `User "${existingUser.username}" already exists. Use PROMOTE_USERNAME="${existingUser.username}" to promote an existing account instead.`,
    );
    process.exit(1);
  }

  const passwordHash = await hashSecretArgon2id(password);

  const created = await prisma.$transaction(async (tx) => {
    const user = await tx.user.create({
      data: {
        name: rawName.slice(0, 80),
        username,
        usernameLower,
        passwordHash,
        role: 'ADMIN',
        status: 'ACTIVE',
      },
      select: { id: true, username: true, role: true },
    });

    await tx.userPreferences.create({
      data: { userId: user.id },
    });

    await tx.consentRecord.create({
      data: {
        userId: user.id,
        noticeVersion: '1.0',
        purpose: 'CORE_ACCOUNT',
        granted: true,
        mechanism: 'cli_admin_bootstrap',
      },
    });

    await tx.adminAuditLog.create({
      data: {
        id: crypto.randomUUID(),
        actorId: user.id,
        action: 'ADMIN_BOOTSTRAPPED_CREATE',
        targetType: 'User',
        targetId: user.id,
        metadata: { username: user.username, method: 'cli_create' },
      },
    });

    return user;
  });

  console.log(`Successfully created initial ADMIN account: "${created.username}" (${created.id}).`);
}

main()
  .catch((err) => {
    console.error('Admin bootstrap failed:', err instanceof Error ? err.message : err);
    process.exit(1);
  })
  .finally(async () => {
    await prisma.$disconnect();
  });
