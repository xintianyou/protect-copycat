const assert = require('node:assert/strict');

const { rules: r } = require('../tests/fixtures.cjs');

const { play } = require('./compare-balance.cjs');
const seed = 3668340004;
const seven = { ...r, recruitPool: r.recruitPool.concat(r.reservePool) };
for (const c of [{ ...seven, bonds: r.bonds.filter((g) => !['shi-lu', 'qin-lin'].includes(g.id)) }, seven]) {
    let boss;
    const x = play(c, 17, 2, 'merge-entry', seed, {
        observe(b) {
            b.onBoss = () => (boss = b.mobs.at(-1));
        },
    });
    assert.equal(x.recruits, 53);
    assert.equal(x.bossReached, c === seven);
    console.log('untrained', c.bonds.length, x.result, x.recruits, x.bossReached, boss.hp);
}
require('./check-chapter.cjs')({ first: 13, seed, retryStage: 18 });
