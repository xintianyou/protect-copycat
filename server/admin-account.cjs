const { randomBytes, scryptSync } = require('node:crypto');
const name = process.argv[2];
if (!/^[a-z0-9_-]{1,48}$/.test(name || '')) throw Error('请提供账号名（小写字母、数字、短横线或下划线）');
const custom = process.argv[3] === '--custom';
if (process.argv.length !== (custom ? 4 : 3)) throw Error('用法：node admin-account.cjs 账号 [--custom]');
function promptPassword() {
    if (!process.stdin.isTTY) throw Error('请在交互终端设置密码');
    const result = require('node:child_process').spawnSync(
        'bash',
        [
            '-c',
            `
        IFS= read -rs -p '新密码（15～256 位）：' first || exit 1
        echo >&2
        IFS= read -rs -p '再次输入新密码：' second || exit 1
        echo >&2
        [[ "$first" == "$second" ]] || exit 2
        printf '%s' "$first"
    `,
        ],
        { stdio: ['inherit', 'pipe', 'inherit'], encoding: 'utf8' },
    );
    if (result.status !== 0)
        throw Error(result.status === 2 ? '两次输入不一致' : '读取密码失败，请使用 Bash 终端');
    const value = result.stdout;
    if ([...value.trim()].length < 15 || value.length > 256) throw Error('密码长度需为 15～256 位');
    return value;
}
const password = custom ? promptPassword() : randomBytes(18).toString('base64url');
const salt = randomBytes(16).toString('hex');
const hash = scryptSync(password, salt, 64, { N: 131072, maxmem: 192 * 1024 * 1024 }).toString('hex');
if (!custom) console.log('账号', name, '一次生成的登录密码', password);
console.log("ADMIN_ACCOUNTS='" + JSON.stringify([{ name, salt, hash, permissions: ['view'] }]) + "'");
