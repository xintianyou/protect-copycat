const assert = require('node:assert/strict');
const { readFileSync } = require('node:fs');
const { performance } = require('node:perf_hooks');
const { validate } = require('../temp/test/Battle.js');
const { initialProgress, complete, read, save } = require('../temp/test/Progress.js');
const { rules } = require('../tests/fixtures.cjs');
const { play, seeds, strategies, summarize } = require('./compare-balance.cjs');

const template = rules.stages.at(-1);
const sample = [
    { mapId: 's-pass' },
    { mapId: 'yellow-ridge' },
    { mapId: 'yellow-ridge', slotOverrides: { 'east-ledge': false } },
    { mapId: 'yellow-ridge', slotOverrides: { 'east-ledge': false }, reinforced: true },
];
const stages = [...rules.stages];
for (let i = stages.length; i < 60; i++) {
    const { mapId, slotOverrides = {}, reinforced } = sample[(i - rules.stages.length) % sample.length];
    const waves = template.waves.map((wave, index) => {
        const counts = [...wave];
        if (reinforced && index > 3 && index < 12) counts[0] += 3;
        return counts;
    });
    stages.push({
        ...template,
        mapId,
        slotOverrides,
        name: '扩容样章 ' + (i + 1),
        levelId: 'eval-' + (i + 1),
        chapter: 7 + Math.floor((i - rules.stages.length) / 10),
        requires: stages.at(-1).levelId,
        waves,
    });
}

const campaign = stages.map((stage) => stage.levelId);
const expanded = validate({ ...rules, stages, campaign });
const values = new Map();
const store = { getItem: (key) => values.get(key), setItem: (key, value) => values.set(key, value) };
const profile = initialProgress(rules.campaign);
for (const index of rules.stages.keys())
    assert.equal(complete(profile, rules.campaign, index), index < rules.stages.length - 1);
profile.silver = 123;
assert.ok(save(store, profile, rules));
const migrated = read(store, campaign, expanded);
assert.equal(migrated.cleared, 6);
assert.equal(migrated.silver, 123);
assert.deepEqual(migrated.unlocked, campaign.slice(0, 7));
const oldSaveUnlocked = migrated.unlocked.length;
assert.equal(complete(migrated, campaign, 7), false);
for (let index = 6; index < stages.length; index++)
    assert.equal(complete(migrated, campaign, index), index < stages.length - 1);
assert.ok(save(store, migrated, expanded));
assert.deepEqual(read(store, campaign, expanded), migrated);
assert.deepEqual(migrated.unlocked, campaign);

const started = performance.now();
const cases = [];
const sampleSeeds = seeds.slice(0, 25);
for (let stage = 5; stage < 10; stage++) {
    const level = stages[stage];
    for (const [mode, options] of [
        ['openingOnly', { openingOnly: true }],
        ['afterChoices', { afterChoices: [5, 3] }],
    ]) {
        const rows = [];
        for (const adviser of rules.advisers.keys())
            for (const strategy of strategies)
                for (const seed of sampleSeeds)
                    rows.push(play(expanded, stage, adviser, strategy, seed, options));
        cases.push({
            stage: stage + 1,
            mapId: level.mapId,
            slotOverrides: level.slotOverrides ?? {},
            waves: level.waves.length,
            enemies: level.waves.flat().reduce((sum, n) => sum + n, 0),
            mode,
            ...summarize(rows),
            byAdviser: rules.advisers.map(({ id }) => ({
                id,
                ...summarize(rows.filter((row) => row.adviser === id)),
            })),
            byStrategy: strategies.map((strategy) => ({
                strategy,
                ...summarize(rows.filter((row) => row.strategy === strategy)),
            })),
        });
    }
}

const levels = JSON.parse(readFileSync('assets/resources/levels.json', 'utf8'));
const catalogBytes = (c) => Buffer.byteLength(JSON.stringify(c));
console.log(
    JSON.stringify(
        {
            version: rules.version,
            saveVersion: migrated.version,
            validatedStages: stages.length,
            oldSaveUnlocked,
            reloadedCleared: migrated.cleared,
            catalogBytes: {
                current: catalogBytes(levels),
                sample: catalogBytes({ ...levels, stages, campaign }),
            },
            sampleSeeds,
            runs: cases.length * rules.advisers.length * strategies.length * sampleSeeds.length,
            simulationSeconds: Math.round((performance.now() - started) / 1000),
            cases,
        },
        null,
        2,
    ),
);
