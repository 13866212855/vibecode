import fs from 'node:fs';
import path from 'node:path';
import crypto from 'node:crypto';

const file = process.argv[2];
const authMode = process.argv[3] === 'local' ? 'local' : 'platform';
const ssoEnabled = process.argv[4] === 'no-sso' ? 'false' : authMode === 'platform' ? 'true' : 'false';
if (!file) {
  console.error('Usage: node create-env.mjs <env-file>');
  process.exit(1);
}
if (fs.existsSync(file)) process.exit(0);

const token = (bytes) =>
  crypto
    .randomBytes(bytes)
    .toString('base64')
    .replace(/\+/g, '-')
    .replace(/\//g, '_')
    .replace(/=+$/, '');

const jwtSecret = token(48);
const password = token(18);
const salt = crypto.randomBytes(16).toString('hex');
const derived = crypto.scryptSync(password, salt, 64).toString('hex');

const lines = [
  `AUTH_MODE=${authMode}`,
  'PLATFORM_BASE_URL=http://adaptive-learning-backend:3000',
  'PLATFORM_WEB_URL=http://192.168.123.3:7669',
  `PLATFORM_SSO_ENABLED=${ssoEnabled}`,
  'PLATFORM_STUDENT_DIRECT_LOGIN=warn',
  'PLATFORM_TIMEOUT_MS=6000',
  `JWT_SECRET=${jwtSecret}`,
  'SUPERADMIN_USERNAME=admin',
  `SUPERADMIN_PASSWORD_HASH=scrypt$${salt}$${derived}`,
];

fs.mkdirSync(path.dirname(file), { recursive: true });
fs.writeFileSync(file, `${lines.join('\r\n')}\r\n`, 'ascii');
console.log(password);
