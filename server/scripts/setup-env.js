/**
 * npm run setup → creates server/.env from .env.example with fresh random secrets.
 */
import { existsSync, readFileSync, writeFileSync } from 'node:fs';
import { randomBytes } from 'node:crypto';

const example = new URL('../.env.example', import.meta.url);
const target = new URL('../.env', import.meta.url);

if (existsSync(target)) {
  console.log('✔ server/.env already exists — nothing to do.');
  process.exit(0);
}

const secret = () => randomBytes(48).toString('base64url');
const content = readFileSync(example, 'utf8')
  .replace(/^JWT_CUSTOMER_SECRET=.*$/m, `JWT_CUSTOMER_SECRET=${secret()}`)
  .replace(/^JWT_ADMIN_SECRET=.*$/m, `JWT_ADMIN_SECRET=${secret()}`);

writeFileSync(target, content);
console.log('✔ Created server/.env with new random secrets.');
console.log('  Next: set MONGODB_URI and the CLOUDINARY_* keys inside it.');
