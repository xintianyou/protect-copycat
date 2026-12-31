const test = require('node:test');
const assert = require('node:assert/strict');
test('NET-01 only WeChat DevTools uses the simulator account', async () => {
    const path = require.resolve('../temp/test/Network.js');
    try {
        for (const platform of ['ios', 'android', 'devtools']) {
            delete require.cache[path];
            const calls = [];
            global.wx = {
                getDeviceInfo: () => ({ platform }),
                request(o) {
                    calls.push([o.url, o.data.code]);
                    o.success({ statusCode: 401, data: {} });
                },
            };
            await require(path).login();
            assert.deepEqual(
                calls,
                platform === 'devtools' ? [['http://127.0.0.1:8787/v1/login', 'local-simulator']] : [],
            );
        }
    } finally {
        delete global.wx;
        delete require.cache[path];
    }
});
