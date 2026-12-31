const { randomInt } = require('node:crypto');
const pick = (list) => list[randomInt(list.length)];
function generate() {
    return (
        pick(['梁山', '水泊', '景阳冈', '东溪村', '浔阳江', '清风寨', '祝家庄', '野猪林']) +
        pick('踏逐追凌破飞镇行') +
        pick('风云月浪雪雷山江') +
        pick(['客', '郎', '侠', '虎', '龙', '鹰', '豹', '蛟']) +
        randomInt(10, 100)
    );
}
async function profile(db, player, input = {}, name = generate) {
    if (!input || typeof input !== 'object' || Array.isArray(input)) return;
    const keys = Object.keys(input);
    const rename = keys.length === 1 && input.rename === true;
    const preview = keys.length === 1 && input.preview === true;
    const edit = keys.length === 3 && input.edit === true;
    const confirm = (edit || keys.length === 2) && typeof input.confirm === 'string';
    if (confirm && !/^[一-龥A-Za-z0-9]{1,10}$/.test(input.confirm)) return;
    if (keys.length && !rename && !preview) {
        if ((!confirm && keys.length !== 1) || typeof input.avatar !== 'string') return;
        const hero = input.avatar;
        if (!['lu', 'lin', 'wu-song', 'hua', 'li'].includes(hero)) {
            if (!['shi-jin', 'qin-ming'].includes(hero)) return;
            const save = await require('./cloud.cjs')(db, player, {}, (status, s) => {
                if (status !== 200) throw Error('save unavailable');
                return s.body && JSON.parse(s.body);
            });
            if (![1, 2, 3].includes(save?.training?.[hero])) return;
        }
    }
    const read = async () =>
        (
            await db.execute('SELECT id,nickname,avatar,confirmed FROM player_profiles WHERE player=?', [
                player,
            ])
        )[0][0];
    for (let i = 0; i < 16; i++) {
        const row = await read();
        try {
            if (!row) {
                await db.execute('INSERT INTO player_profiles(player,nickname) VALUES(?,?)', [
                    player,
                    name(),
                ]);
                continue;
            }
            if (confirm) {
                if (edit && !row.confirmed) return;
                if (!edit && row.confirmed) return row;
                const [result] = await db.execute(
                    'UPDATE player_profiles SET nickname=?,avatar=?,confirmed=1,candidate=NULL WHERE player=? AND confirmed=?',
                    [input.confirm, input.avatar, player, edit ? 1 : 0],
                );
                const saved = await read();
                return result.affectedRows || saved.confirmed ? saved : { conflict: true };
            }
            if (preview) {
                const next = name();
                if (next === row.nickname) continue;
                const [taken] = await db.execute('SELECT id FROM player_profiles WHERE nickname=?', [next]);
                if (taken.length) continue;
                if (row.confirmed) return { ...row, nickname: next };
                const [result] = await db.execute(
                    'UPDATE player_profiles SET candidate=? WHERE player=? AND confirmed=0 AND (candidate IS NULL OR candidate<>?)',
                    [next, player, next],
                );
                if (!result.affectedRows) continue;
                return { ...row, nickname: next };
            }
            if (rename) {
                const next = name();
                if (next === row.nickname) continue;
                const [result] = await db.execute(
                    'UPDATE player_profiles SET nickname=? WHERE player=? AND nickname=?',
                    [next, player, row.nickname],
                );
                if (!result.affectedRows) continue;
            } else if (input.avatar)
                await db.execute('UPDATE player_profiles SET avatar=? WHERE player=?', [
                    input.avatar,
                    player,
                ]);
            else return row;
            return await read();
        } catch (e) {
            if (e.code !== 'ER_DUP_ENTRY') throw e;
            if (confirm) return { conflict: true };
        }
    }
    throw Error('profile retries exhausted');
}
module.exports = profile;
