const { beforeHunt, beforeZigzag: rules } = require('../tests/fixtures.cjs');
const { compareBuff } = require('./compare-buffs.cjs');
const { seeds } = require('./compare-balance.cjs');
console.log(JSON.stringify(compareBuff('hunt', { v33: beforeHunt }, rules, seeds.slice(0, 25)), null, 2));
