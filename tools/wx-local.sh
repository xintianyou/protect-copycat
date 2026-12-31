#!/bin/bash
set -eu
cd "$(dirname "$0")/.."
umask 077
dir="$PWD/local/wx-simulator"
mkdir -p "$dir"
export MYSQL_SOCKET="$dir/mysql.sock" MYSQL_USER=root MYSQL_DATABASE=simulator
unset MYSQL_PASSWORD
if [[ ! -d "$dir/data/mysql" ]]; then
    mysqld --no-defaults --initialize-insecure --datadir="$dir/data"
fi
mysqld --no-defaults --skip-networking --mysqlx=OFF --socket="$MYSQL_SOCKET" --datadir="$dir/data" --pid-file="$dir/mysql.pid" --log-error="$dir/mysql.log" &
pid=$!
trap 'kill "$pid" 2>/dev/null || true' EXIT
for i in {1..60}; do
    kill -0 "$pid"
    mysql --no-defaults -uroot -S "$MYSQL_SOCKET" -e 'CREATE DATABASE IF NOT EXISTS simulator' 2>/dev/null && break
    sleep .5
done
npm --prefix server run build
node server/dist/database/migrate.js
node -e "
const sessions = require('./server/dist/auth/sessions').sessions(async code => code === 'local-simulator' ? 'simulator/player' : undefined);
(async () => {
const app = await require('./server/dist/main').createApp(undefined, sessions);
app.getHttpServer().on('request', (req,res) => res.on('finish', () => console.log(req.method,req.url.split('?')[0],res.statusCode)));
app.listen(8787,'127.0.0.1',()=>console.log('模拟账号 http://127.0.0.1:8787'));
})();
"
