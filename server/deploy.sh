#!/usr/bin/env bash
set -euo pipefail
cd "$(dirname "$0")"

command -v pm2 >/dev/null || { echo '请先安装 PM2（npm install -g pm2）' >&2; exit 1; }
port=$(node --env-file-if-exists=.env -e '
    const port = Number(process.env.PORT || 8787);
    if (!Number.isInteger(port) || port < 1 || port > 65535) throw Error("PORT 无效");
    if (!process.env.MYSQL_DATABASE || !process.env.MYSQL_USER)
        throw Error("请在 server/.env 或环境变量中配置 MYSQL_DATABASE 和 MYSQL_USER");
    console.log(port);
')
npm ci --include=dev --no-audit --no-fund
npm run build
npm run migrate
pm2 startOrRestart ecosystem.config.js --only protect-copycat --update-env

# Save the process list only after Nest and MySQL respond.
url="http://127.0.0.1:$port/health"
node - "$url" <<'JS'
const { setTimeout: sleep } = require('node:timers/promises');
(async () => {
    const url = process.argv[2];
    const deadline = Date.now() + 30000;
    do {
        try {
            const response = await fetch(url, { signal: AbortSignal.timeout(3000), redirect: 'error' });
            if (response.ok && (await response.json()).ok === true) {
                console.log('健康检查通过', url);
                return;
            }
        } catch {
            // Nest may still be binding the port.
        }
        await sleep(1000);
    } while (Date.now() < deadline);
    console.error('健康检查失败，请查看 pm2 logs protect-copycat');
    process.exitCode = 1;
})();
JS
pm2 save
