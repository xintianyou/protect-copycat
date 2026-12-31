const assert = require('node:assert/strict');
const { adviserPoint, rules } = require('../tests/fixtures.cjs');
const previewTouch = require('./preview-touch.cjs');

// Restore real pre-removal trials, then append a run from the four-adviser menu.
module.exports = async function checkTang(page) {
    const { boot, checkSave, labels, tap, resize, start, waitPage, history } = await previewTouch(
        page,
        'escort',
    );
    for (const { source, trials } of require('../docs/v13/m4-16/touch.json').checks) {
        const progress = require('../docs/v13/m4-06/' + source + '.json').progress;
        const prior = trials.filter((trial) => trial.adviserId === 'tang-long');
        assert.equal(prior.length, 3);
        await page.evaluate(
            ({ progress, prior }) => {
                localStorage.clear();
                localStorage.setItem('ls.trials.1', JSON.stringify(prior));
                for (const key of ['ls.progress.5', 'ls.progress.5.backup'])
                    localStorage.setItem(key, JSON.stringify(progress));
            },
            { progress, prior },
        );
        await page.reload();
        await boot();
        await resize(320, 640);
        const expected = { ...progress, unlocked: rules.campaign.slice(0, progress.cleared + 1) };
        await checkSave(expected);
        await tap(360, 1018);
        await waitPage('levels');
        assert.match(await labels(), /随行军师 · 吴用/);
        assert.doesNotMatch(await labels(), /汤隆|破甲/);
        await tap(...adviserPoint(3));
        await start(970, 17);
        assert.match(await labels(), /宋江随行.*全军攻速 \+10%/);
        await tap(643, 32);
        await tap(360, 865);
        await waitPage('home');
        await checkSave(expected);
        const records = await history();
        assert.deepEqual(records.slice(0, -1), prior);
        assert.equal(records.at(-1).adviserId, 'song-jiang');
        console.log(source, 'both saves OK, 3 Tang trials preserved, Song trial appended');
    }
};
