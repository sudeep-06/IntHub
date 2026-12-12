/**
 * Creates (or enables) the opt-in demo candidate. Requires
 * ENABLE_DEMO_ACCOUNT=true and DEMO_PASSWORD (>= 12 chars) in the
 * environment. No credentials exist in source code.
 */
import { loadEnv, requireDatabaseUrl } from '../src/config/env';
import { createDb } from '../src/infra/db/client';
import { hashPassword } from '../src/modules/auth/password';
import { SkillsRepository } from '../src/modules/skills/repository';
import { UsersRepository } from '../src/modules/users/repository';

const env = loadEnv();
if (!env.enableDemo || !env.demoPassword || env.demoPassword.length < 12) {
  throw new Error('Set ENABLE_DEMO_ACCOUNT=true and DEMO_PASSWORD (12+ chars) to seed the demo account.');
}

const { db, pool } = createDb(requireDatabaseUrl(env));
try {
  const users = new UsersRepository(db);
  const skills = new SkillsRepository(db);
  const email = 'demo@inthub.app';
  let user = await users.findByEmail(email);
  if (!user) {
    user = await users.create({
      email,
      name: 'Demo Candidate',
      passwordHash: hashPassword(env.demoPassword),
      role: 'candidate',
    });
  } else if (user.status !== 'active') {
    await users.setRoleAndStatus(user.id, { status: 'active' });
  }
  for (const name of ['TypeScript', 'React', 'Node.js', 'CSS', 'SQL', 'Testing']) {
    const skill = await skills.ensureSkill(name);
    await skills.add(user.id, skill.id);
  }
  process.stdout.write(`Demo account ready: ${email}\n`);
} finally {
  await pool.end();
}
