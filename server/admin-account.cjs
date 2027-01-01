const { randomBytes, scryptSync } = require('node:crypto');
const name = process.argv[2];
if (!/^[a-z0-9_-]{1,48}$/.test(name || '')) throw Error('请提供账号名（小写字母、数字、短横线或下划线）');
const password = randomBytes(18).toString('base64url');
const salt = randomBytes(16).toString('hex');
const hash = scryptSync(password, salt, 64, { N: 131072, maxmem: 192 * 1024 * 1024 }).toString('hex');
console.log('账号', name, '一次生成的登录密码', password);
console.log("ADMIN_ACCOUNTS='" + JSON.stringify([{ name, salt, hash, permissions: ['view'] }]) + "'");
