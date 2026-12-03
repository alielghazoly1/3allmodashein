/**
 * npm run create-owner → creates the first owner account of the admin dashboard.
 *   Interactive:  npm run create-owner
 *   One line:     npm run create-owner -- --name "Owner" --username owner --password "S3cret-pass"
 */
import { parseArgs } from 'node:util';
import { createInterface } from 'node:readline/promises';
import { stdin as input, stdout as output } from 'node:process';
import { ROLES, createAdminSchema } from '@3allmoda/shared';
import { connectDB, disconnectDB } from '../src/config/db.js';
import { Admin } from '../src/models/Admin.js';
import { hashPassword } from '../src/core/password.js';

const { values: args } = parseArgs({
  options: { name: { type: 'string' }, username: { type: 'string' }, password: { type: 'string' } },
});

// An async iterator buffers lines, so answers are never lost (typed or piped).
const rl = createInterface({ input });
const lines = rl[Symbol.asyncIterator]();
const ask = async (question, preset) => {
  if (preset !== undefined) return preset;
  output.write(question);
  const { value } = await lines.next();
  return (value ?? '').trim();
};

const name = await ask('Full name: ', args.name);
const username = await ask('Username (english letters/numbers): ', args.username);
const password = await ask('Password (8+ chars, letters and numbers): ', args.password);
rl.close();

const parsed = createAdminSchema.safeParse({ name, username, password, roles: [ROLES.OWNER] });
if (!parsed.success) {
  console.error('\n✖ Invalid data:');
  for (const issue of parsed.error.issues) console.error(`  • ${issue.path.join('.')}: ${issue.message}`);
  process.exit(1);
}

await connectDB();
try {
  if (await Admin.exists({ username: parsed.data.username })) {
    console.error(`\n✖ The username "${parsed.data.username}" already exists.`);
    process.exitCode = 1;
  } else {
    const { password: plain, ...data } = parsed.data;
    await Admin.create({ ...data, passwordHash: await hashPassword(plain) });
    console.log(`\n✔ Owner "${data.username}" created — sign in to the admin dashboard with it.`);
  }
} finally {
  await disconnectDB();
}
