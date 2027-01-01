const assert = require('node:assert/strict');
const restartChapter = require('./restart-chapter.cjs');
const { rules } = require('../tests/fixtures.cjs');

async function restart(data, silver) {
    const fresh = await restartChapter(data);
    const { app, labels } = fresh;
    assert.equal(app.page, 'home');
    assert.equal(app.stage, 29);
    assert.equal(app.profile.cleared, 30);
    assert.deepEqual(app.profile.unlocked, rules.campaign);
    assert.equal(app.profile.silver, silver);
    app.page = 'levels';
    app.render();
    console.log('restart', silver, labels());
    assert.match(labels(), /第30关 · 25波 · 已通关 忠义堂前 重玩获胜可得 177/);
    assert.doesNotMatch(labels(), /第\s*31\s*关|下一关|下一章/);
}
require('./check-chapter.cjs')({ first: 25, seed: 17, restart });
