const assert = require('node:assert/strict');
const { rules } = require('../tests/fixtures.cjs');
const restartChapter = require('./restart-chapter.cjs');

async function verifyNext(data) {
    let target;
    const { app, labels, tap } = await restartChapter(data, 'MainMenu', (name) => {
        target = name;
        return true;
    });
    assert.equal(app.page, 'home');
    assert.equal(app.stage, 12);
    assert.equal(app.profile.cleared, 12);
    assert.equal(app.profile.silver, 3150);
    assert.deepEqual(app.profile.unlocked, rules.campaign.slice(0, 13));
    app.navigate('levels');
    app.render();
    console.log('restart', app.profile.silver, labels());
    assert.match(labels(), /第13关.*青竹径/);
    tap([360, 970]);
    assert.equal(target, 'Battle');
    const { app: battleScene } = await restartChapter(data, target);
    assert.equal(battleScene.b.stage, 12);
    assert.equal(battleScene.b.level.name, '青竹径');
    if (!battleScene.b.recruits) assert.ok(battleScene.b.recruit());
    assert.notEqual(battleScene.b.move(battleScene.b.field, 0), 'cancel');
    assert.ok(battleScene.b.start());
    assert.equal(battleScene.b.mode, 'fight');
    console.log('restart fight', battleScene.b.stage + 1, battleScene.b.level.name);
}

require('./check-chapter.cjs')({ first: 7, seed: 17, retryStage: 12, fillFrom: 12, verifyNext });
