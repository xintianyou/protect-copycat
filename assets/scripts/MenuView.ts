import { describe, skillText } from './Battle';
import { effectiveReach } from './Targeting';
import { canPlayEndless, chapterSize, nextMilestone } from './Progress';
import { buildings, unlockedBuilding, upgrade, rewardFor, maxLevel, maxSilver } from './Growth';
import { ownsHero, train, shockCap, trainingInfo, trainingCap } from './Training';
import { phase, claimChallenge, goals, claimQuest, ready, updateQuests } from './Quests';
import { ink, ivory, gold, red, teal } from './Paint';
import type { Entry } from './Entry';
import { bondEffect, bondMembers, button, panel, pendingCount, silverAmount } from './SceneUI';

function board(scene: Entry, name: string, y: number, h: number) {
    scene.hits = [];
    scene.p.box(360, 640, 3000, 3200, '#081626a8', 0);
    scene.p.art('ui-' + name, 360, y, 714, h);
}
function plaque(
    skin: string,
    scene: Entry,
    x: number,
    y: number,
    w: number,
    h: number,
    label: string,
    run: () => void,
    bg = red,
    size = 29,
    light = ivory,
) {
    const p = scene.p;
    if (skin === 'card' && w < 160 && bg !== red) {
        p.box(x, y, w, h, '#15413e', 12, '#be955b', 3);
        p.box(x, y, w - 10, h - 10, '#ffffff00', 8, '#7c855e', 1);
    } else if (skin === 'card' && bg === red) {
        p.box(x, y, w, h, '#a63d21', 14, '#ffbd67', 4);
        p.box(x, y, w - 13, h - 13, '#ffffff00', 10, gold, 2);
    } else p.art('ui-' + skin, x, y, skin === 'dragon' ? w * 1.16 : w, skin === 'dragon' ? h * 1.18 : h);
    if (label) {
        const cx = x + (skin === 'ice' ? 25 : 0);
        // 龙纹原图高 118，红色牌面中心比图心低 6，绘制高度为 1.18h。
        const cy = y + (skin === 'dragon' ? Math.round(h * 0.06) : 0);
        if (skin !== 'paper') p.text(label, cx, cy + 2, size, '#36190e');
        p.text(label, cx, cy - 1, size, skin === 'paper' ? '#492715' : light);
    }
    scene.hits.push({ x, y, w, h, run });
}
function village(scene: Entry) {
    const p = scene.p,
        profile = scene.profile,
        village = scene.c.village;
    const names = { hall: '忠义堂', treasury: '聚宝阁', armory: '盾坊' };
    const describeBuilding = (id: (typeof buildings)[number]) => {
        const level = profile[id] ?? 0,
            spec = village[id];
        const effect = { hall: '寨门耐久', treasury: '重玩获胜额外银两', armory: '开局护盾' }[id];
        const value = (n: number) => (id === 'hall' ? scene.c.gate : 0) + spec.perLevel * n;
        return effect + '   ' + value(level) + (spec.costs[level] ? ' → ' + value(level + 1) : '');
    };
    board(scene, 'village', 598, 1190);
    p.art('ui-wood', 360, 262, 340, 57);
    p.art('ui-silver', 239, 262, 48, 34);
    p.text('梁山建设', 360, 203, 45, gold);
    p.text('现有 ' + silverAmount(profile.silver), 380, 262, 25);
    buildings.forEach((id, index) => {
        const spec = village[id],
            level = profile[id] ?? 0,
            cost = spec.costs[level];
        const y = 398 + index * 230;
        p.art('ui-card', 360, y, 564, 218);
        p.art(
            'ui-' + (id === 'armory' && unlockedBuilding(id, profile.cleared) ? 'shield' : id),
            165,
            y - 34,
            121,
            99,
        );
        p.text(names[id] + '    ' + level + ' / ' + maxLevel + ' 级', 421, y - 58, 29, gold);
        p.text(describeBuilding(id), 422, y - 10, 23);
        if (!unlockedBuilding(id, profile.cleared)) {
            p.box(360, y + 46, 303, 45, '#632e1e', 12, '#aa7545', 2);
            p.text('通关第 2 关后解锁', 360, y + 46, 25, gold);
        } else if (!cost || profile.silver < cost) {
            p.text(
                cost
                    ? '升级需 ' + silverAmount(cost) + '，还差 ' + (cost - profile.silver) + ' 两'
                    : '已满级',
                360,
                y + 48,
                23,
                '#bbe4cf',
            );
        } else {
            plaque('wood', scene, 360, y + 44, 326, 70, '升级   ·   ' + silverAmount(cost), () => {
                scene.pendingBuild = id;
            });
        }
    });
    p.art('ui-paper', 360, 998, 500, 63);
    p.text('通关可得银两，建筑升级后永久生效', 360, 998, 24, '#492715');
    plaque('jade', scene, 360, 1080, 314, 81, '返回主页', () => scene.home(), teal);
    const id = scene.pendingBuild;
    if (id) {
        panel(scene, 621, 568, 388);
        const cost = village[id].costs[profile[id] ?? 0];
        p.text(names[id] + '升至 ' + ((profile[id] ?? 0) + 1) + ' 级？', 360, 505, 34);
        p.text(describeBuilding(id), 360, 565, 26);
        p.text(
            '花费 ' + silverAmount(cost) + '，余下 ' + (profile.silver - cost) + ' 两',
            360,
            624,
            28,
            gold,
        );
        button(
            scene,
            235,
            715,
            204,
            80,
            '取消',
            () => {
                scene.pendingBuild = undefined;
            },
            teal,
        );
        button(scene, 485, 715, 204, 80, '确认升级', () => {
            if (scene.pendingBuild !== id) return;
            scene.pendingBuild = undefined;
            if (upgrade(profile, village, id)) {
                updateQuests(profile, scene.c.quests);
                scene.saveProgress();
                scene.sound();
            }
        });
    }
}
function campaignBoard(scene: Entry, title: string, y: number, h: number, size: number) {
    board(scene, 'campaign', y, h);
    // ui-campaign 原图高 618，顶部红色牌匾中心距图顶 35 像素。
    const titleY = Math.round(y - h / 2 + (35 * h) / 618);
    scene.p.text(title, 360, titleY, size, gold);
}
function ledger(scene: Entry, title: string) {
    campaignBoard(scene, title, 603, 1154, 43);
}
function heroes(scene: Entry) {
    const p = scene.p,
        profile = scene.profile,
        costs = scene.c.trainingCosts;
    const hero = scene.c.heroes.find((h) => h.heroId === scene.heroDetail);
    if (scene.bondBook) {
        ledger(scene, '羁绊图鉴');
        p.text('两人同时上阵生效   ·   储备不计入', 360, 185, 24, gold);
        scene.c.bonds.forEach((bond, i) => {
            const y = 286 + i * 136;
            const pair = bond.members.map((id) => scene.c.heroes.find((h) => h.heroId === id)!);
            const missing = pair.filter((h) => !ownsHero(h, profile.training));
            p.box(
                360,
                y,
                556,
                122,
                missing.length ? '#442b21' : '#153f39',
                16,
                missing.length ? '#88674a' : '#b7955f',
                2,
            );
            pair.forEach((h, j) => p.art(h.portrait, 137 + j * 83, y, 91, 83));
            p.text(bond.name, 346, y - 34, 26, gold);
            p.text(
                missing.length ? '未招募' : '已集齐',
                560,
                y - 34,
                21,
                missing.length ? '#ffad88' : '#97efd0',
            );
            p.text(bondMembers(scene, bond), 441, y, 24, ivory);
            p.text(
                (bond.scope === 'members' ? '仅两人 · ' : '全队 · ') + bondEffect(bond),
                441,
                y + 34,
                22,
                '#bbe4cf',
            );
        });
        plaque(
            'dragon',
            scene,
            360,
            1102,
            318,
            76,
            '返回聚义堂',
            () => {
                scene.bondBook = false;
            },
            teal,
            28,
        );
        return;
    }
    ledger(scene, hero?.name ?? '聚义堂');
    if (!hero) {
        p.art('ui-paper', 268, 184, 367, 65);
        const count = scene.c.heroes.filter((h) => ownsHero(h, profile.training)).length;
        p.text(
            '已拥有 ' + count + ' / ' + scene.c.heroes.length + '  ·  ' + silverAmount(profile.silver),
            268,
            184,
            profile.silver >= 10000 ? 19 : 22,
            '#492715',
        );
        plaque(
            'card',
            scene,
            548,
            184,
            154,
            63,
            '羁绊图鉴',
            () => {
                scene.bondBook = true;
                scene.sound();
            },
            teal,
            25,
        );
        scene.c.heroes.forEach((h, i) => {
            const y = 287 + i * 116;
            const { level, damage, cost } = trainingInfo(h, profile.training, costs);
            const owned = ownsHero(h, profile.training);
            plaque(
                owned ? 'wood' : 'card',
                scene,
                360,
                y,
                574,
                114,
                '',
                () => {
                    scene.heroDetail = h.heroId;
                    scene.sound();
                },
                teal,
            );
            p.box(
                owned ? 554 : 548,
                y - 27,
                owned ? 141 : 153,
                32,
                owned ? '#175844' : '#922f18',
                14,
                '#cfaa73',
                2,
            );
            p.art(h.portrait, 137, y, 102, 90);
            p.text(h.name + '  ·  ' + h.skill, 321, y - 27, 26, gold);
            p.text(
                level === trainingCap
                    ? '培养满级'
                    : owned
                      ? '培养 ' + level + ' 级'
                      : '招募需' + cost + '两银子',
                owned ? 554 : 548,
                y - 27,
                owned ? 22 : 19,
                owned ? '#b2ffdb' : ivory,
            );
            p.text(h.description, 404, y, 20);
            p.text(
                '攻击 ' + damage + '    间隔 ' + h.interval + ' 秒    射程 ' + effectiveReach(h),
                413,
                y + 27,
                21,
                '#bbe4cf',
            );
            p.text('›', 613, y + 23, 28, gold);
        });
        plaque('dragon', scene, 360, 1102, 318, 76, '返回主页', () => scene.home(), red, 28);
        return;
    }
    const owned = ownsHero(hero, profile.training);
    const info = trainingInfo(hero, profile.training, costs);
    const { level, damage, nextDamage } = info;
    const shock = hero.heroId === 'lu' && hero.shape === 'area' && level === trainingCap;
    const rank = shock ? (profile.shockLevel ?? 0) : level;
    const spec = scene.c.shockMastery;
    const cost = shock ? spec.costs[rank] : info.cost;
    const radius = hero.shape === 'area' ? hero.radius + rank * spec.radiusPerLevel : 0;
    const effect = shock ? '震击半径' : '基础攻击';
    const change =
        effect +
        '  ' +
        (shock ? radius : damage) +
        (cost ? '  →  ' + (shock ? radius + spec.radiusPerLevel : nextDamage) : '    ·    已满级');
    const { title, story, attack } = hero.training;
    const action = owned ? (shock ? '专精' : '培养') + '升至 ' + (rank + 1) + ' 级' : '永久招募';
    p.text(owned ? title + '  ·  已拥有' : '未招募  ·  招募后加入召唤池', 360, 177, 25, gold);
    p.ring(197, 301, 110, '#85603a', '#ffc35622');
    p.ring(197, 301, 98, gold, '#522818');
    p.art(hero.portrait, 197, 301, 211, 188);
    const pairs = scene.c.bonds.filter((g) => g.members.includes(hero.heroId));
    p.box(473, 306, 308, 183, '#163e37', 16, '#ba955b', 2);
    p.text('上阵羁绊', 473, 241, 24, gold);
    pairs.forEach((g, i) => {
        const ally = scene.c.heroes.find((h) => h.heroId !== hero.heroId && g.members.includes(h.heroId))!;
        p.text(ally.name + ' · ' + bondEffect(g), 473, 329 + (i - (pairs.length - 1) / 2) * 41, 22, ivory);
    });
    if (hero.heroId === 'lin') p.art('lin-skill', 134, 438, 77, 68);
    if (hero.heroId === 'wu-song') p.art('wu-skill', 134, 438, 77, 68);
    if (hero.heroId === 'li') p.art('li-skill', 134, 438, 77, 68);
    if (hero.heroId === 'hua') p.art('hua-skill', 134, 438, 77, 68);
    if (hero.heroId === 'shi-jin') p.art('shi-skill', 134, 438, 77, 68);
    if (hero.heroId === 'qin-ming') p.art('qin-skill', 134, 438, 77, 68);
    if (hero.heroId === 'lu') p.art('lu-skill', 134, 438, 77, 68);
    p.text(skillText(hero), 390, 438, 25, gold);
    p.text(hero.description, 360, 483, 24);
    p.text(
        '攻击 ' + damage + '     间隔 ' + hero.interval + ' 秒     射程 ' + effectiveReach(hero),
        360,
        531,
        24,
        '#bbe4cf',
    );
    p.art('ui-paper', 360, 711, 604, 350);
    p.box(360, 735, 458, 46, '#74421c', 10);
    p.text(
        owned ? '好汉传    ·    培养 ' + level + ' / ' + trainingCap + ' 级' : '好汉传    ·    ' + title,
        360,
        647,
        30,
        '#772f18',
    );
    p.text(owned ? story : '招募后解锁小传，直接获得培养 1 级', 360, 688, 23, '#492715');
    p.text(change, 360, 735, 28, '#93efbc');
    p.text(
        shock
            ? '震击专精 ' + rank + ' / ' + shockCap + ' 级    ·    每级半径 +' + spec.radiusPerLevel
            : hero.heroId === 'lu'
              ? '每级攻击 +' + attack + '，满级开放震击专精'
              : owned
                ? '每级攻击 +' + attack + '，普通召唤从 1 级开始'
                : '永久拥有，后续培养另付银两',
        360,
        781,
        22,
        '#492715',
    );
    p.art('ui-wood', 360, 895, 340, 58);
    p.art('ui-silver', 248, 895, 42, 30);
    p.text('现有 ' + silverAmount(profile.silver), 380, 895, 25, gold);
    if (cost && profile.silver >= cost) {
        plaque('dragon', scene, 360, 975, 425, 86, action + ' · ' + silverAmount(cost), () => {
            scene.pendingTraining = { heroId: hero.heroId, level: rank, cost, shock };
        });
    } else {
        p.art('ui-wood', 360, 973, 568, 78);
        p.text(
            cost
                ? action + '需 ' + silverAmount(cost) + '，还差 ' + (cost - profile.silver) + ' 两'
                : shock
                  ? '专精完成    ·    震击半径共 +' + rank * spec.radiusPerLevel
                  : '培养完成    ·    基础攻击共 +' + level * attack,
            360,
            973,
            25,
            ivory,
        );
    }
    plaque(
        'dragon',
        scene,
        360,
        1096,
        318,
        77,
        '返回聚义堂',
        () => {
            scene.heroDetail = undefined;
        },
        teal,
        27,
    );
    const offer = scene.pendingTraining;
    if (!offer) return;
    panel(scene, 630, 566, 420);
    p.text(hero.name + '    ·    ' + action, 360, 486, 32, gold);
    const benefit = shock
        ? '震击专精 ' + rank + ' → ' + (rank + 1) + ' 级'
        : !owned
          ? '永久加入召唤池，直接获得培养 1 级'
          : hero.heroId === 'lu' && level + 1 === trainingCap
            ? '满级后开放震击专精'
            : '普通召唤从 1 级开始';
    p.text(benefit, 360, 536, 24, '#bbe4cf');
    p.text(change, 360, 580, 29);
    p.text('花费 ' + silverAmount(cost) + '，余下 ' + (profile.silver - cost) + ' 两', 360, 645, 25);
    button(
        scene,
        235,
        745,
        204,
        80,
        '取消',
        () => {
            scene.pendingTraining = undefined;
        },
        teal,
    );
    button(scene, 485, 745, 204, 80, shock ? '确认专精' : owned ? '确认培养' : '确认招募', () => {
        if (offer !== scene.pendingTraining) return;
        scene.pendingTraining = undefined;
        if (train(profile, scene.c, offer)) {
            updateQuests(profile, scene.c.quests);
            scene.saveProgress();
            scene.sound();
        }
    });
}
function quests(scene: Entry) {
    const p = scene.p,
        profile = scene.profile;
    ledger(scene, '任务与成就');
    p.art('ui-wood', 360, 190, scene.questMessage ? 570 : 340, 60);
    p.text(
        (scene.questMessage ? scene.questMessage + ' · ' : '') + '现有 ' + silverAmount(profile.silver),
        360,
        190,
        scene.questMessage ? 22 : 25,
        '#bbe4cf',
    );
    for (const group of ['task', 'achievement'] as const) {
        const count = pendingCount(scene, group);
        const name = group === 'task' ? '守寨任务' : '梁山成就';
        plaque(
            'card',
            scene,
            group === 'task' ? 217 : 503,
            279,
            266,
            76,
            name + (count ? '  (' + count + ')' : ''),
            () => {
                scene.questTab = group;
                scene.questMessage = '';
            },
            scene.questTab === group ? red : teal,
            28,
        );
    }
    const rows = scene.c.quests.filter((q) => q.group === scene.questTab);
    rows.forEach((q, i) => {
        const y = 408 + i * 162;
        const state = profile.quests[q.questId];
        const progress = state?.progress ?? 0;
        const available = ready(profile, q);
        p.art('ui-card', 360, y, 584, 152);
        p.art('ui-silver', 278, y - 34, 36, 26);
        p.box(455, y, 2, 98, '#d2b68155', 0);
        p.text(q.name, 175, y - 34, 29, gold);
        p.text('+' + silverAmount(q.silver), 370, y - 34, 22, ivory);
        p.text(goals[q.metric], 262, y + 2, 22, ivory);
        p.box(222, y + 34, 202, 17, '#462b1a', 7, '#bb915e', 2);
        const width = (198 * progress) / q.target;
        if (width)
            p.box(123 + width / 2, y + 34, width, 13, available ? gold : '#74c5a5', Math.min(6, width / 2));
        p.text(progress + ' / ' + q.target, 390, y + 34, 23);
        if (available && profile.silver + q.silver <= maxSilver) {
            plaque(
                'card',
                scene,
                547,
                y,
                154,
                78,
                '领取',
                () => {
                    if (!claimQuest(profile, scene.c.quests, q.questId)) return;
                    scene.saveProgress();
                    scene.sound();
                    scene.questMessage = q.name + ' 已领取 ' + silverAmount(q.silver);
                },
                red,
                29,
            );
        } else {
            p.text(
                state?.claimed ? '已领取' : available ? '余额将超限' : '进行中',
                547,
                y,
                25,
                state?.claimed ? '#93efbc' : available ? gold : '#adbfba',
            );
        }
    });
    const capped = rows.some((q) => ready(profile, q) && profile.silver + q.silver > maxSilver);
    const tip =
        scene.questTab === 'task' ? '胜负结算时累计，退出或中断不计' : '达成后可领取一次，重玩不会重置';
    p.art('ui-wood', 360, 1017, 556, 60);
    p.text(capped ? '银两上限为 ' + maxSilver + ' 两，请先使用部分银两' : tip, 360, 1017, 23, '#bbe4cf');
    plaque('dragon', scene, 360, 1094, 318, 78, '返回主页', () => scene.home(), teal, 28);
}
function eventPanel(scene: Entry) {
    const c = scene.c.challenge!,
        p = scene.p,
        state = scene.profile.challenges?.[c.id];
    const time = (value: string) => value.slice(0, 16).replace('T', ' ');
    board(scene, 'snow', 653, 940);
    const brown = '#452516';
    p.box(360, 505, 490, 133, '#f8e4bf', 9, '#ac7947', 4);
    p.box(360, 535, 420, 43, '#92381e', 15, gold, 2);
    p.box(360, 665, 490, 169, '#f8e4bf', 12, '#ac7947', 4);
    p.text('限时挑战   ·   ' + scene.eventPhase, 360, 285, 25, ivory);
    p.text(c.name, 360, 385, Math.min(65, Math.floor(460 / c.name.length)), gold);
    const goal = '无限试炼单局守住 ' + c.waves + ' 波';
    p.text((state ? '已达成 · ' : '报名后') + goal, 360, 475, 26, brown);
    p.text('活动奖励 ' + silverAmount(c.silver) + ' · 限领一次', 360, 535, c.silver >= 10000 ? 23 : 26, gold);
    p.text('开始   ' + time(c.start), 360, 617, 24, brown);
    p.text('截止   ' + time(c.end), 360, 662, 24, brown);
    p.text('按北京时间，须在截止前达成并领取', 360, 718, 23, brown);
    const excess = scene.profile.silver + c.silver - maxSilver;
    if (state === 'claimed')
        p.text('已领取   ·   现有 ' + silverAmount(scene.profile.silver), 360, 825, 30, gold);
    else if (scene.eventPhase !== '进行中')
        p.text(
            state === 'ready' && scene.eventPhase === '已结束' ? '奖励已过期' : scene.eventPhase,
            360,
            825,
            30,
        );
    else if (!state && !canPlayEndless(scene.profile)) p.text('通关第一章后可参加挑战', 360, 825, 30, gold);
    else if (state === 'ready' && excess > 0) {
        p.text('领取后将超过银两上限', 360, 800, 26, ivory);
        p.text('请先花费至少 ' + silverAmount(excess), 360, 848, 28, gold);
    } else
        plaque(
            'dragon',
            scene,
            360,
            825,
            420,
            88,
            state ? '领取 ' + silverAmount(c.silver) : '参加挑战',
            () => {
                if (state) {
                    if (claimChallenge(scene.profile, c)) scene.saveProgress();
                } else if (phase(c) === '进行中') scene.navigate('battle', true, c.id);
            },
            red,
            32,
        );
    plaque('jade', scene, 360, 954, 300, 76, '返回主页', () => scene.home(), teal, 28);
}
export function menu(scene: Entry) {
    const p = scene.p;
    p.box(360, -325, 720, 750, '#f4afa2', 0);
    const dy = scene.page === 'home' ? scene.homeShift : 0;
    p.art('lake', 360, scene.page === 'home' ? 679 + dy : 640, 720, 1680);
    const event = scene.c.challenge;
    if (event) {
        scene.eventPhase = phase(event);
        if (scene.page === 'event') return eventPanel(scene);
    }
    if (scene.page === 'endlessPrep') {
        const shift = scene.homeShift - 70;
        campaignBoard(scene, '无尽模式', 710 + shift, 930, 42);
        p.text('无限试炼', 360, 445 + shift, 38, gold);
        p.text('最高纪录 · ' + (scene.profile.endlessBest ?? 0) + ' 波', 360, 514 + shift, 30);
        p.text('守住寨门，挑战更多波次', 360, 598 + shift, 26, '#bbe4cf');
        return preparation(scene, true, shift);
    }
    if (scene.page === 'quests') return quests(scene);
    if (scene.page === 'village') return village(scene);
    if (scene.page === 'heroes') return heroes(scene);
    if (scene.page === 'home') {
        const count = pendingCount(scene);

        // Reference content bounds x=7..661, centred on (334,720). Exclude phone chrome.
        const k = 720 / 654;
        const X = (x: number) => (x - 7) * k;
        const Y = (y: number) => 640 + (y - 720) * k + dy;
        function sprite(name: string, x: number, y: number, w: number, h: number) {
            p.art('ui-home-' + name, X(x), Y(y), w * k, h * k);
        }
        function hit(x: number, y: number, w: number, h: number, run: () => void) {
            scene.hits.push({ x: X(x), y: Y(y), w: w * k, h: h * k, run });
        }
        p.art('title', X(334), Y(336), 596 * k, 164 * k);
        sprite('quests', 213.5, 1188, 227, 62);
        sprite('heroes', 457.5, 1188, 227, 62);
        // The supplied button has a baked-in caption. Keep the frame and portrait, typeset the name in Cocos.
        p.box(X(475), Y(1188), 110 * k, 35 * k, '#663b24', 8);
        p.text('聚义堂', X(475), Y(1189), 29, '#36190e');
        p.text('聚义堂', X(475), Y(1187), 29, '#ffe4b2');
        if (count) {
            p.box(X(297), Y(1159), 96, 34, red, 17, gold);
            p.text(count + ' 可领', X(297), Y(1158), 21, ivory);
        }
        hit(213, 1188, 230, 81, () => {
            scene.questTab = !pendingCount(scene, 'task') && count ? 'achievement' : 'task';
            scene.questMessage = '';
            scene.page = 'quests';
            scene.sound();
        });
        hit(457, 1188, 230, 81, () => {
            scene.page = 'heroes';
            scene.sound();
        });
        const best = scene.profile.endlessBest ?? 0;
        const next = nextMilestone(best);
        const available = Math.min(next.amount, maxSilver - scene.profile.silver);
        sprite('build', 110, 968, 140, 190);
        sprite('trial', 560, 968, 140, 190);
        p.text(
            silverAmount(scene.profile.silver),
            X(110),
            Y(1021),
            scene.profile.silver >= 10000 ? 16 : 19,
            '#ffe4b2',
        );
        const unlocked = canPlayEndless(scene.profile);
        p.text(unlocked ? '最高 ' + best + ' 波' : '未解锁', X(560), Y(1021), 19, '#ffe4b2');
        hit(110, 968, 140, 190, () => {
            scene.sound();
            scene.page = 'village';
        });
        hit(560, 968, 140, 190, () => {
            scene.sound();
            scene.prepareEndless();
        });
        if (unlocked && available) {
            sprite('reward', 533, 920.5, 92, 93);
            const reward = (best >= 5 ? next.wave + '波奖' : '首通奖') + available + '两银子';
            p.text(reward, X(524), Y(909), Math.min(16, 100 / reward.length), ivory, 45);
        }
        if (event) {
            const state = scene.profile.challenges?.[event.id];
            const status =
                scene.eventPhase !== '进行中'
                    ? scene.eventPhase
                    : state === 'ready'
                      ? '可领取'
                      : state === 'claimed'
                        ? '已领取'
                        : '进行中';
            sprite('beam', 54.5, 461, 95, 60);
            p.floating(() => {
                sprite('sign', 64, 589.5, 82, 287);
                if (event.name !== '雪夜守寨') {
                    p.box(X(64), Y(620), 45, 116, '#784628', 2);
                    const chars = Array.from(event.name);
                    const step = Math.min(28, 112 / chars.length);
                    chars.forEach((ch, i) =>
                        p.text(ch, X(64), Y(620) + (i - (chars.length - 1) / 2) * step, step - 2, ivory),
                    );
                }
                p.text(status, X(64), Y(713), 19, ivory);
            });
            hit(64, 590, 100, 290, () => {
                scene.page = 'event';
            });
        }
        plaque(
            'dragon',
            scene,
            X(335),
            Y(1071),
            360 * k,
            108 * k,
            '开始闯关',
            () => {
                scene.sound();
                scene.navigate('levels');
            },
            red,
            45,
        );
        p.text('召唤好汉   ·   同将合成   ·   力守寨门', 360, Y(1257), 24, ivory);
        const face = scene.c.heroes.find((h) => h.heroId === scene.playerInfo?.avatar) ?? scene.c.heroes[0];
        p.box(X(65), Y(206), 85, 82, '#38271e', 18, gold, 3);
        p.art(face.portrait, X(65), Y(206), 82, 73);
        hit(65, 206, 78, 78, () => {
            scene.profileOpen = true;
            if (scene.signedIn) void scene.changeProfile({});
        });
        sprite('sound', 148.5, 206.5, 55, 55);
        p.speaker(X(148), Y(206), scene.profile.sound);
        scene.hits.push({
            x: X(148),
            y: Y(206),
            w: 84,
            h: 84,
            run: () => {
                scene.profile.sound = !scene.profile.sound;
                scene.saveProgress();
                if (scene.profile.sound) scene.sound();
                else scene.stopSounds();
            },
        });
        const info = scene.playerInfo;
        if (info && scene.signedIn)
            plaque('card', scene, X(568), Y(206), 154, 62, '排行榜', () => void scene.refreshRank(false));
        if (info && (info.confirmed === 0 || scene.profileOpen)) {
            if (scene.identity?.id !== info.id) {
                const index = scene.c.heroes.findIndex((h) => h.heroId === info.avatar);
                const offset = Math.max(0, Math.min(index * 120 - 210, scene.c.heroes.length * 120 - 540));
                scene.identity = { ...info, offset: index < 4 ? 0 : offset };
                if (info.confirmed === 0) {
                    scene.profileOpen = false;
                    scene.profileError = '';
                    scene.rememberHome();
                }
            }
            playerPanel(scene, scene.identity);
        } else if (scene.rank) rankPanel(scene);
        else if (scene.profileOpen) playerPanel(scene);
        else if (scene.trialPrompt) {
            panel(scene, 640, 600, 388);
            p.text('无限试炼尚未解锁', 360, 523, 39, gold);
            p.text('通关第一章后即可开启无限试炼', 360, 604, 30, ivory);
            p.text('第一章进度  ' + scene.profile.cleared + ' / ' + chapterSize + ' 关', 360, 661, 26, gold);
            button(
                scene,
                206,
                751,
                192,
                78,
                '返回',
                () => {
                    scene.trialPrompt = false;
                },
                teal,
            );
            button(scene, 472, 751, 280, 78, '前往闯关', () => {
                scene.trialPrompt = false;
                scene.stage = scene.profile.cleared;
                scene.navigate('levels');
            });
        }
        return;
    }
    const size = chapterSize;
    const stages = scene.c.stages;
    const count = Math.ceil(stages.length / size);
    const chapter = scene.browsingChapter ?? Math.floor(scene.stage / size);
    campaignBoard(scene, count === 1 ? '选择关卡' : '第 ' + (chapter + 1) + ' 章', 633, 1088, 46);
    const offset = chapter * size;
    const locked = !scene.profile.unlocked.includes(stages[offset].levelId);
    function turn(target: number) {
        scene.browsingChapter = target;
        const first = target * size;
        if (scene.profile.unlocked.includes(stages[first].levelId))
            scene.stage = Math.min(scene.profile.cleared, first + size - 1, stages.length - 1);
        scene.sound();
    }
    if (chapter > 0) plaque('jade', scene, 172, 157, 146, 70, '上一章', () => turn(chapter - 1), teal, 25);
    if (chapter + 1 < count)
        plaque('jade', scene, 548, 157, 146, 70, '下一章', () => turn(chapter + 1), teal, 25);
    stages.slice(offset, offset + size).forEach((s, index) => {
        const i = offset + index;
        const lock = !scene.profile.unlocked.includes(s.levelId);
        const single = i % 2 === 0 && i === scene.c.stages.length - 1;
        const x = single ? 360 : 226 + (i % 2) * 268;
        const y = 318 + Math.floor(index / 2) * 134;
        const muted = '#aec4bb';
        plaque(
            'card',
            scene,
            x,
            y,
            single ? 518 : 250,
            116,
            '',
            () => {
                if (!lock) {
                    scene.stage = i;
                    scene.sound();
                }
            },
            scene.stage === i ? red : lock ? '#19383e' : teal,
        );
        if (lock) {
            p.box(x - 95, y - 28, 18, 20, '#19383e', 9, muted, 3);
            p.box(x - 95, y - 19, 26, 16, muted, 3);
        } else if (scene.stage === i) {
            p.box(x, y + 56, 86, 6, gold, 3);
        }
        const status = lock
            ? '未解锁'
            : (s.waves?.length ?? 0) + '波' + (i < scene.profile.cleared ? ' · 已通关' : '');
        p.text('第' + (i + 1) + '关 · ' + status, x, y - 24, 22, lock ? muted : gold);
        p.text(s.name, x, y + 19, 32, lock ? muted : ivory);
    });
    if (locked) {
        p.text('通关第' + offset + '关后开启本章', 360, 690, 28, gold);
        plaque(
            'dragon',
            scene,
            360,
            970,
            455,
            98,
            '返回当前关卡',
            () => turn(Math.floor(Math.min(scene.profile.cleared, stages.length - 1) / size)),
            red,
            34,
        );
        plaque('jade', scene, 360, 1081, 200, 63, '返回', () => scene.home(), teal, 24);
        return;
    }
    const reward = rewardFor(scene.c, scene.profile, scene.stage);
    p.text(
        (reward.first ? '首胜' : '重玩获胜') +
            '可得 ' +
            silverAmount(reward.amount) +
            (reward.amount < reward.base + reward.bonus
                ? '（银两上限）'
                : reward.bonus
                  ? '（含聚宝阁加成）'
                  : ''),
        360,
        690,
        24,
        gold,
    );
    preparation(scene, false);
}

function preparation(scene: Entry, endless: boolean, shift = 0) {
    const p = scene.p;
    const key = endless ? 'endlessAdviser' : 'adviser';
    const escort = scene.c.advisers[scene[key]];
    // Centre the adviser block between the goal and the dragon button with room for effect notes.
    const adviserShift = shift - (endless ? 40 : 0);
    p.text('随行军师 · ' + escort.name, 360, 740 + adviserShift, 27, gold);
    const compact = scene.c.advisers.length >= 4;
    // Match the 518-unit span of the stage cards, including the gaps between advisers.
    const gap = 10;
    const spacing = (518 + gap) / scene.c.advisers.length;
    scene.c.advisers.forEach((a, i) => {
        const x = 360 + (i - (scene.c.advisers.length - 1) / 2) * spacing;
        plaque(
            'card',
            scene,
            x,
            826 + adviserShift,
            spacing - gap,
            102,
            '',
            () => {
                scene[key] = i;
                scene.sound();
            },
            scene[key] === i ? red : teal,
        );
        p.text(a.name, x, compact ? 797 + adviserShift : 805 + adviserShift, 28);
        if (compact) {
            const [stat, value] = describe(a).split(/ (?=\+)/);
            p.text(stat, x, 827 + adviserShift, 22, gold);
            if (value) p.text(value, x, 854 + adviserShift, 23, gold);
        } else p.text(describe(a), x, 849 + adviserShift, 22, gold);
    });
    const effect = escort.effect;
    if (effect === 'damage')
        p.text('普通攻击和合成爆发的伤害都会提高', 360, 899 + adviserShift, 22, '#bbe4cf');
    if (effect === 'pierce')
        p.text('攻击和合成爆发忽略部分护甲，最低降至 0', 360, 899 + adviserShift, 22, '#bbe4cf');
    if (effect === 'shield')
        p.text('护盾优先抵扣伤害，首领抵门仍会失守', 360, 899 + adviserShift, 22, '#ffb994');
    if (effect === 'attackSpeed')
        p.text('全体好汉出手更快，可叠加枪林如雨', 360, 899 + adviserShift, 22, '#bbe4cf');
    plaque(
        'dragon',
        scene,
        360,
        970 + shift,
        455,
        98,
        '上山布阵',
        () => {
            scene.sound();
            if (endless) scene.startEndless();
            else scene.navigate('battle');
        },
        red,
        36,
    );
    plaque('jade', scene, 360, 1081 + shift, 200, 63, '返回', () => scene.home(), teal, 24);
}

function profileHeading(scene: Entry, label: string, y: number) {
    const p = scene.p;
    for (const side of [-1, 1]) {
        p.box(360 + side * 130, y, 64, 2, '#ad9d70aa', 1);
        p.text('◇◇', 360 + side * 87, y, 15, '#c2ae78');
    }
    p.text(label, 360, y, 30, ivory);
}

function playerId(scene: Entry, id: number, y: number) {
    const p = scene.p;
    profileHeading(scene, '玩家 ID', y - 59);
    p.box(360, y, 350, 46, '#274644', 22, '#72846b', 2);
    p.box(360, y, 338, 38, '#ffffff00', 19, '#516855', 1);
    p.text('玩家ID：' + id, 314, y, String(id).length > 8 ? 20 : 23, ivory);
    for (const [x, cy] of [
        [435, y - 4],
        [428, y + 3],
    ]) {
        p.box(x, cy, 19, 24, ivory, 4);
        p.box(x, cy, 13, 18, '#274644', 2);
    }
    p.text('复制', 480, y, 23, ivory);
    scene.hits.push({ x: 360, y, w: 350, h: 62, run: () => void scene.copyPlayerId(id) });
}

function playerPanel(scene: Entry, draft?: Entry['identity']) {
    const p = scene.p,
        info = draft ?? scene.playerInfo;
    board(scene, 'village', 598, 1190);
    const enabled = !!info && !scene.profileBusy;
    if (draft) {
        p.text(scene.profileOpen ? '寨主资料' : '初入梁山', 360, 205, 42, gold);
        if (scene.profileOpen && enabled) {
            p.ring(667, 205, 27, '#8f4c24', '#822919');
            p.ring(667, 205, 23, gold, '#a33e23');
            p.text('×', 667, 203, 42, ivory);
            scene.hits.push({ x: 667, y: 205, w: 78, h: 78, run: () => scene.closeProfile() });
        }
        profileHeading(scene, '选择头像', 303);
        for (const y of [347, 540]) p.box(360, y, 528, 2, '#86b8a24d', 1);
        const heroes = scene.c.heroes;
        const start = draft.offset;
        const move = p.avatarStrip(start, (row) => {
            heroes.forEach((h, i) => {
                const x = 60 + i * 120,
                    owned = ownsHero(h, scene.profile.training),
                    selected = h.heroId === draft.avatar;
                if (selected) {
                    row.ring(x, -22, 56, '#ecaa4255', '#ffbd4744');
                    row.ring(x, -22, 53, gold, '#ac6426');
                }
                row.ring(x, -22, 49, selected ? '#fff3a8' : '#cdb083', ink);
                row.ring(x, -22, 43, '#38605a', '#09292c');
                row.art(h.portrait, x, -22, 89, 84);
                if (!owned) row.ring(x, -22, 46, '#08162655', '#081626ad');
                if (selected) {
                    row.ring(x + 35, 13, 15, gold, '#89501f');
                    row.text('✓', x + 35, 12, 22, ivory);
                }
                row.text(owned ? h.name : '未招募', x, 57, 23, selected ? gold : ivory);
            });
        });
        if (enabled)
            heroes.forEach((h, i) => {
                const left = Math.max(90, 90 + i * 120 - start),
                    right = Math.min(630, 210 + i * 120 - start);
                if (right <= left) return;
                scene.hits.push({
                    x: (left + right) / 2,
                    y: 445,
                    w: right - left,
                    h: 180,
                    horizontal: (dx) => {
                        draft.offset = Math.max(0, Math.min(heroes.length * 120 - 540, start - dx));
                        move(draft.offset);
                    },
                    run: () => {
                        if (ownsHero(h, scene.profile.training)) draft.avatar = h.heroId;
                    },
                });
            });
        const maxOffset = heroes.length * 120 - 540;
        for (const side of [-1, 1]) {
            if (side < 0 ? start <= 0 : start >= maxOffset) continue;
            const x = 360 + side * 286;
            p.text(side < 0 ? '‹' : '›', x, 421, 54, gold);
            if (enabled)
                scene.hits.push({
                    x,
                    y: 423,
                    w: 32,
                    h: 104,
                    run: () => {
                        draft.offset = Math.max(0, Math.min(maxOffset, start + side * 480));
                    },
                });
        }
        profileHeading(scene, '设置昵称', 676);
        p.box(310, 760, 352, 74, '#061f22', 13, '#74522e', 4);
        p.box(310, 758, 348, 70, '#e4c387', 12);
        p.box(310, 758, 342, 64, '#547064', 10);
        p.box(310, 758, 336, 58, '#102c30', 8);
        p.text(draft.nickname || '点击输入昵称', 292, 758, draft.nickname.length > 8 ? 25 : 29, ivory);
        p.profileIcons();
        p.box(541, 784, 53, 24, '#694224', 7, '#cc9556', 2);
        p.text('随机', 541, 784, 17, ivory);
        if (enabled) {
            scene.hits.push({ x: 310, y: 758, w: 350, h: 72, run: () => scene.editNickname() });
            scene.hits.push({
                x: 541,
                y: 758,
                w: 80,
                h: 80,
                run: () => void scene.changeProfile({ preview: true }),
            });
            plaque(
                'dragon',
                scene,
                360,
                1044,
                240,
                68,
                '确定',
                () =>
                    void scene.changeProfile({
                        confirm: draft.nickname,
                        avatar: draft.avatar,
                        ...(scene.profileOpen ? { edit: true } : {}),
                    }),
                teal,
                28,
            );
        }
        if (scene.signedIn) playerId(scene, draft.id, 899);
        else p.text('仅保存在本机', 360, 899, 22, gold);
        p.text(scene.profileBusy ? '同步中…' : scene.profileError, 360, 955, 23, gold);
        return;
    } else {
        p.text('寨主资料', 360, 205, 42, gold);
        p.text(info?.nickname ?? (scene.signedIn ? '正在读取' : '离线试玩'), 360, 305, 35, ivory);
        p.text('联网登录后可查看和修改资料', 360, 363, 24, gold);
        plaque('card', scene, 360, 1044, 176, 64, '返回', () => scene.closeProfile());
    }
}

function rankPanel(scene: Entry) {
    const p = scene.p,
        rank = scene.rank;
    board(scene, 'village', 598, 1190);
    const endless = scene.rankEndless,
        unit = endless ? ' 波' : ' 关';
    for (const mode of [false, true]) {
        plaque(
            'card',
            scene,
            mode ? 455 : 265,
            205,
            154,
            62,
            mode ? '无尽榜' : '闯关榜',
            () => {
                if (mode !== endless) void scene.refreshRank(mode);
            },
            mode === endless ? red : teal,
        );
    }
    const weekly = scene.rankWeekly;
    plaque(
        'card',
        scene,
        360,
        136,
        210,
        54,
        weekly ? '本周榜 ⇄ 总榜' : '历史总榜 ⇄ 周榜',
        () => void scene.refreshRank(endless, !weekly),
    );
    p.text(
        (weekly ? '本周' : '历史') +
            (endless ? '最高守住波数' : '不同胜关数 · 各关最快合计') +
            ' · 同分用时短优先，同速并列',
        360,
        266,
        18,
        ivory,
    );
    p.text(
        weekly ? '北京时间周一零点重置 · 按上传时间统计' : '重打可刷新用时 · 未计时排在同分计时者之后',
        360,
        992,
        18,
        ivory,
    );
    const time = (ms?: number | null) =>
        ms == null ? '未计时' : Math.floor(ms / 60000) + '分' + ((ms % 60000) / 1000).toFixed(3) + '秒';
    if (typeof rank === 'object') {
        const { top: rows, self } = rank;
        const start = scene.rankOffset,
            visible = 8;
        rows.slice(start, start + visible).forEach((r, i) => {
            const y = 327 + i * 69;
            p.box(360, y, 540, 62, r.mine ? teal : ink, 10);
            if (r.place <= 3) {
                p.box(132, y, 44, 44, ['#ffd364', '#dce6ef', '#e59b68'][r.place - 1], 22, ivory, 2);
                p.text(String(r.place), 132, y, 26, ink);
            } else p.text(String(r.place), 132, y, 22, ivory);
            const h = scene.c.heroes.find((h) => h.heroId === r.avatar);
            if (h) p.art(h.portrait, 193, y, 61, 54);
            p.text(r.nickname, 363, y, 24, ivory);
            p.text(r.score + unit, 553, y - 12, 22, gold);
            p.text(time(r.durationMs), 553, y + 13, 17, ivory);
        });
        scene.hits.push({
            x: 360,
            y: 570,
            w: 550,
            h: 550,
            run: () => {},
            swipe: (dy) => {
                const next = Math.max(0, Math.min(rows.length - visible, start + Math.round(dy / 69)));
                if (next !== scene.rankOffset) {
                    scene.rankOffset = next;
                    scene.render();
                }
            },
        });
        p.text(
            '全服前 100 名 · 上下滑动  ' +
                (start + 1) +
                '–' +
                Math.min(start + visible, rows.length) +
                ' / ' +
                rows.length,
            360,
            876,
            20,
            ivory,
        );
        p.text(
            self
                ? '我的排名  第 ' + self.place + ' 名   ' + self.score + unit + '   ' + time(self.durationMs)
                : '我尚未上榜',
            360,
            945,
            27,
            gold,
        );
    } else p.text(rank === 'loading' ? '正在刷新…' : '连接失败，请联网后刷新', 360, 565, 26, ivory);
    plaque('card', scene, 235, 1044, 176, 64, '刷新', () => void scene.refreshRank());
    plaque('card', scene, 477, 1044, 176, 64, '返回', () => {
        scene.rank = undefined;
    });
}
