const { fourBuffs, fiveBuffs } = require('../tests/fixtures.cjs');
const { compareBuff } = require('./compare-buffs.cjs');

const compare = (batch) => compareBuff('rain', { four: fourBuffs }, fiveBuffs, batch);
if (require.main === module) console.log(JSON.stringify(compare(), null, 2));
module.exports = { compare };
