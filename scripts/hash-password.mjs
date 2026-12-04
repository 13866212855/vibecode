import crypto from 'node:crypto';

const input = process.argv[2] || crypto.randomBytes(18).toString('base64url');
const salt = crypto.randomBytes(16).toString('hex');
const derived = crypto.scryptSync(input, salt, 64).toString('hex');
console.log(`PASSWORD=${input}`);
console.log(`SUPERADMIN_PASSWORD_HASH=scrypt$${salt}$${derived}`);
