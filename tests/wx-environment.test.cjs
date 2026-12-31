const test = require('node:test');
const assert = require('node:assert/strict');
test('NET-01 WeChat defaults to production and only DevTools can opt into local login', async () => {
    const path = require.resolve('../temp/test/Network.js');
    try {
        assert.equal(require(path).environment, 'offline');
        for (const [platform, local] of [
            ['ios', true],
            ['android', false],
            ['devtools', false],
            ['devtools', true],
        ]) {
            delete require.cache[path];
            const calls = [];
            global.wx = {
                getDeviceInfo: () => ({ platform }),
                getStorageSync: (key) => key === 'liangshan.localApi' && local,
                login: ({ success }) => success({ code: 'wx-code' }),
                request(o) {
                    calls.push([o.url, o.data.code]);
                    o.success({ statusCode: 401, data: {} });
                },
            };
            await require(path).login();
            assert.deepEqual(
                calls,
                platform === 'devtools' && local
                    ? [['http://127.0.0.1:8787/v1/login', 'local-simulator']]
                    : [['https://protect-copycat.lfc.pub/v1/login', 'wx-code']],
            );
        }
    } finally {
        delete global.wx;
        delete require.cache[path];
    }
});
