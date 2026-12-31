const { campaign } = require('../assets/resources/levels.json');
async function leaderboard(db, player) {
    const [rows] = await db.execute(
        `WITH scores AS (
        SELECT r.player, COUNT(DISTINCT c.stage) AS score
        FROM player_receipts r
        JOIN JSON_TABLE(?, '$[*]' COLUMNS(stage FOR ORDINALITY, lvl VARCHAR(80) PATH '$')) c
          ON BINARY JSON_UNQUOTE(JSON_EXTRACT(r.body,'$.level')) = BINARY c.lvl
        WHERE JSON_UNQUOTE(JSON_EXTRACT(r.body,'$.result')) = 'win'
          AND JSON_EXTRACT(r.body,'$.cleared') BETWEEN c.stage AND ?
        GROUP BY r.player
    ), ordered AS (
        SELECT ROW_NUMBER() OVER (ORDER BY score DESC, p.id) AS place,
            nickname, avatar, score, p.player = ? AS mine
        FROM scores JOIN player_profiles p USING(player) WHERE p.confirmed = 1
    ) SELECT place,nickname,avatar,score,mine FROM ordered WHERE place <= 8 OR mine = 1 ORDER BY place`,
        [JSON.stringify(campaign), campaign.length, player],
    );
    return { top: rows.slice(0, 8), self: rows.find((r) => r.mine) ?? null };
}
function validWin(level, cleared) {
    const stage = campaign.indexOf(level);
    return stage >= 0 && cleared > stage && cleared <= campaign.length;
}
module.exports = { leaderboard, validWin };
