const assert = require('node:assert/strict');

global.wx = {
    getStorageSync: (key) => key === 'liangshan.localApi',
    getDeviceInfo: () => ({ platform: 'devtools' }),
    async request({ url, method, data, header, success, fail }) {
        try {
            const res = await fetch(url, { method, headers: header, body: JSON.stringify(data) });
            console.log(method, url, res.status);
            success({ statusCode: res.status, data: await res.json() });
        } catch (error) {
            fail(error);
        }
    },
};
const net = require('../temp/test/Network.js');
(async () => {
    assert.equal(net.environment, 'local');
    const account = await net.login();
    assert.ok(account);
    const res = await fetch(net.endpoints.local + '/v1/save', {
        method: 'POST',
        headers: { Authorization: 'Bearer ' + account.token },
        body: '{}',
    });
    console.log('POST /v1/save', res.status);
    assert.equal(res.status, 200);
    await net.requestRank(account);
})();
