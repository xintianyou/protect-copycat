const { chromium } = require('playwright-core');
const fs = require('node:fs');
const { server_port } = require('../profiles/v2/packages/server.json');
(async () => {
    const browser = await chromium.launch({ channel: 'chrome', args: ['--enable-unsafe-swiftshader'] });
    try {
        const page = await browser.newPage({ viewport: { width: 740, height: 930 } });
        const errors = [];
        page.on('pageerror', (e) => errors.push(e));
        page.on('console', (m) => {
            if (['log', 'error', 'warning'].includes(m.type())) console.log(m.text().slice(0, 180));
        });
        for (const scene of ['Boot', 'Battle']) {
            const id = JSON.parse(fs.readFileSync('assets/' + scene + '.scene.meta')).uuid;
            await page.goto('http://localhost:' + server_port + '/?scene=' + id);
            await page.waitForTimeout(3500);
            await page.screenshot({ path: 'logs/editor-' + scene + '.png' });
            const current = await page.evaluate(() => window.cc?.director?.getScene()?.name);
            console.log(scene, '->', current);
            if (current !== (scene === 'Boot' ? 'MainMenu' : 'Battle'))
                throw Error('Unexpected scene ' + current);
        }
        if (errors.length) throw errors[0];
    } finally {
        await browser.close();
    }
})().catch((e) => {
    console.error(e);
    process.exitCode = 1;
});
