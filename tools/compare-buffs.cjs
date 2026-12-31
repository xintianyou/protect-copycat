const assert = require('node:assert/strict');
const { play, seeds, strategies, summarize } = require('./compare-balance.cjs');
const { inspectBoss } = require('./compare-growth.cjs');

function trial(c, stage, adviser, strategy, seed, options) {
    const offers = [];
    const onChoice = (b) => {
        assert.equal(b.wave + 1, c.choiceAfter[offers.length]);
        assert.equal(new Set(b.options).size, 3);
        assert.ok(b.options.every((i) => !b.buffs.includes(i)));
        offers.push(b.options.map((i) => c.buffs[i].id));
    };
    const row = play(c, stage, adviser, strategy, seed, { ...options, onChoice });
    return { offers, row };
}

function outcomes(runs, rules, buff) {
    const rows = runs.map(({ row }) => row);
    return {
        ...summarize(rows),
        ...(buff === 'rally' && {
            freeRecruits: rows.reduce((n, r) => n + r.freeRecruits, 0),
            reinforcements: rows.reduce((n, r) => n + r.recruits - 5, 0),
            spent: rows.reduce((n, r) => n + (r.recruits - r.freeRecruits) * rules.price, 0),
        }),
        bossKills: rows.filter((r) => r.bossKill != null).length,
        bossReached: rows.filter((r) => r.bossReached).length,
        waves: rules.choiceAfter.map((wave, i) => {
            const cards = runs.map((r) => r.offers[i]).filter(Boolean);
            return {
                wave,
                draws: cards.length,
                [buff + 'Offered']: cards.filter((a) => a.includes(buff)).length,
                [buff + 'Picked']: cards.filter((a) => a[0] === buff).length,
            };
        }),
    };
}

function compareBuff(buff, previous, rules, batch = seeds) {
    // Disable only the new effect in a simulation copy, retaining its position in both draws.
    const placebo = structuredClone(rules);
    placebo.buffs.find((v) => v.id === buff).value = 0;
    const base = Object.keys(previous)[0];
    const variants = { ...previous, placebo, live: rules };
    const modes = { opening: { openingOnly: true }, choices: { afterChoices: [5, 3] } };
    // Spend the entire available budget only after the last pick so both groups see identical cards.
    if (buff === 'rally') modes.budget = { afterChoices: [0, Infinity] };
    const result = { version: rules.version, seeds: batch, strategies, runs: 0, stages: {}, traces: {} };
    for (const [stage, id] of rules.campaign.entries()) {
        const group = (result.stages[id] = {});
        for (const [mode, options] of Object.entries(modes)) {
            const rows = { [base]: [], placebo: [], live: [] };
            let changedOffers = 0,
                changedPicks = 0;
            const changes = { [base]: { gained: 0, lost: 0 }, placebo: { gained: 0, lost: 0 } };
            const losses = [];
            const extra = { more: 0, same: 0, fewer: 0 };
            for (const adviser of rules.advisers.keys())
                for (const strategy of strategies)
                    for (const seed of batch) {
                        for (const [name, c] of Object.entries(variants)) {
                            rows[name].push(trial(c, stage, adviser, strategy, seed, options));
                            result.runs++;
                        }
                        const a = rows[base].at(-1),
                            b = rows.placebo.at(-1),
                            d = rows.live.at(-1);
                        assert.equal(a.row.opening, d.row.opening);
                        assert.equal(b.row.opening, d.row.opening);
                        assert.deepEqual(b.offers, d.offers);
                        // Opening and fixed reinforcements only merge during setup or breaks.
                        if (buff === 'burst' || !d.offers.some((cards) => cards[0] === buff))
                            assert.deepEqual(b, d);
                        else if (buff === 'rally') {
                            const delta = d.row.recruits - b.row.recruits;
                            extra[delta > 0 ? 'more' : delta < 0 ? 'fewer' : 'same']++;
                            assert.equal(b.row.freeRecruits, 0);
                            assert.ok([0, 1].includes(d.row.freeRecruits));
                            if (mode !== 'budget') {
                                assert.equal(d.row.freeRecruits, Number(mode === 'choices'));
                                assert.deepEqual(d.row, {
                                    ...b.row,
                                    freeRecruits: d.row.freeRecruits,
                                    coins: b.row.coins + d.row.freeRecruits * rules.price,
                                });
                            }
                        }
                        if (JSON.stringify(a.offers) !== JSON.stringify(d.offers)) changedOffers++;
                        if (a.row.buffs !== d.row.buffs) changedPicks++;
                        for (const [name, before] of [
                            [base, a],
                            ['placebo', b],
                        ]) {
                            if (before.row.result === d.row.result) continue;
                            const change = d.row.result === 'win' ? 'gained' : 'lost';
                            changes[name][change]++;
                            if (change === 'lost')
                                losses.push({
                                    name,
                                    seed,
                                    strategy,
                                    adviser: d.row.adviser,
                                    picks: [before.row.buffs, d.row.buffs],
                                    bossReached: d.row.bossReached,
                                });
                            const key = mode + '/' + name + '/' + change;
                            if (result.traces[key] || !(before.row.bossReached || d.row.bossReached))
                                continue;
                            const trace = (c, t) => ({
                                offers: t.offers,
                                ...inspectBoss(c, stage, t.row, options),
                            });
                            result.traces[key] = {
                                before: trace(variants[name], before),
                                after: trace(rules, d),
                            };
                        }
                    }
            group[mode] = {
                [base]: outcomes(rows[base], rules, buff),
                placebo: outcomes(rows.placebo, rules, buff),
                live: outcomes(rows.live, rules, buff),
                ...(buff === 'rally' && { recruitsVsPlaceboWhenPicked: extra }),
                changedOffers,
                changedPicks,
                changes,
                losses,
            };
        }
    }
    return result;
}
module.exports = { compareBuff };
