const test = require('node:test');
const assert = require('node:assert/strict');
const { readFileSync } = require('node:fs');

test('CFG-01 Nginx forwards game config paths and excludes private routes', () => {
    const conf = readFileSync(require.resolve('../protect-copycat.lfc.pub.conf'), 'utf8');
    const [, pattern] = conf.match(/location ~ (\S+) \{\s*proxy_pass http:\/\/127\.0\.0\.1:8787;/);
    const route = new RegExp(pattern);
    // Nginx matches locations against the URI without query arguments.
    const matches = (path) => route.test(new URL(path, 'https://protect-copycat.lfc.pub').pathname);
    for (const path of [
        '/v1/config/current?schema=1',
        '/v1/config/69?schema=1',
        '/v1/config/start',
        '/v1/login',
    ])
        assert.ok(matches(path), path);
    for (const path of ['/current', '/v1/config/admin', '/v1/config/start/foo', '/v1/admin'])
        assert.ok(!matches(path), path);
});
