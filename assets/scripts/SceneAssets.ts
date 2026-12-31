import { Asset, assetManager, AssetManager, AudioClip, JsonAsset, Prefab, resources, SpriteFrame } from 'cc';
import { Battle, Rules, validateCatalog } from './Battle';
import type { MapConfig } from './BattleMap';

// Reuse Creator's cache without retaining a second, process-wide collection of map assets.
async function asset<T extends Asset>(
    path: string,
    type: new () => T,
    field: string,
    backgroundBundle?: string,
): Promise<T> {
    try {
        const bundle = backgroundBundle
            ? await new Promise<AssetManager.Bundle>((resolve, reject) =>
                  assetManager.loadBundle(backgroundBundle, (err, value) => {
                      if (err || !value) reject(err ?? Error('战场资源包为空'));
                      else resolve(value);
                  }),
              )
            : resources;
        const cached = bundle.get(path, type);
        if (cached) return cached;
        return await new Promise<T>((ok, no) =>
            bundle.load(path, type, (err, value) => {
                if (err || !value) no(err ?? Error('资源为空'));
                else ok(value);
            }),
        );
    } catch (error) {
        throw Error(field + ' · ' + path + ' · ' + (error instanceof Error ? error.message : String(error)));
    }
}

export async function loadCatalog() {
    const json = await asset('levels', JsonAsset, 'levels');
    return validateCatalog(json.json as Rules);
}

const context = (stage: Rules['stages'][number]) => '关卡 ' + stage.levelId + ' 地图 ' + stage.mapId + ' · ';

export async function loadMap(stage: Rules['stages'][number]) {
    const field = context(stage) + 'mapId';
    if (!stage.mapId) throw Error(field + ' 缺失');
    const data = await asset('maps/' + stage.mapId, JsonAsset, field);
    const map = data.json as MapConfig;
    if (map?.mapId !== stage.mapId) throw Error(field + ' 引用不匹配 ' + map?.mapId);
    return map;
}

// Callbacks only populate this request's local records. Entry publishes them together.
export async function loadSceneAssets(c: Rules, battle?: Battle) {
    const prefix = battle ? context(battle.level) : '菜单 · ';
    const images = new Map<string, string>();
    if (battle) {
        const { map } = battle.fieldMap;
        for (const image of [
            'hud-head',
            'hud-foot',
            'hud-start',
            'hud-wood',
            'hud-scroll',
            'hud-slot',
            'hud-choice',
            'hud-pick',
            'hud-attack',
            'hud-money',
            'hud-guard',
            'hud-coin',
            'hud-jade',
            'hud-seal',
            'hud-off',
        ])
            images.set(image, 'battleHud');
        images.set(map.backgroundRef, 'backgroundRef');
        if (map.mapId === 's-pass' && map.backgroundRef === 'ancient') {
            images.set('pass-leaf', 'ambient');
            images.set('pass-turn', 'route');
        }
        images.set(map.artRefs.gate, 'artRefs.gate');
        images.set(map.artRefs.slot, 'artRefs.slot');
        battle.c.heroes.forEach((h) => images.set(h.sprite, 'heroes.' + h.heroId + '.sprite'));
        if (battle.c.heroes.some((h) => h.heroId === 'lu'))
            for (const part of ['lu-legs', 'lu-body', 'lu-staff', 'lu-fist'])
                images.set(part, 'heroes.lu.motion');
        if (battle.c.heroes.some((h) => h.heroId === 'lin'))
            for (const part of ['lin-legs', 'lin-body', 'lin-pike']) images.set(part, 'heroes.lin.motion');
        if (battle.c.heroes.some((h) => h.heroId === 'wu-song'))
            for (const part of ['wu-legs', 'wu-body', 'wu-blade']) images.set(part, 'heroes.wu-song.motion');
        if (battle.c.heroes.some((h) => h.heroId === 'li'))
            for (const part of ['li-legs', 'li-body', 'li-back', 'li-axe'])
                images.set(part, 'heroes.li.motion');
        if (battle.c.heroes.some((h) => h.heroId === 'hua'))
            for (const part of ['hua-legs', 'hua-body', 'hua-hand', 'hua-bow', 'hua-arrow'])
                images.set(part, 'heroes.hua.motion');
        if (battle.c.heroes.some((h) => h.heroId === 'shi-jin'))
            for (const part of ['shi-legs', 'shi-body', 'shi-fist', 'shi-staff'])
                images.set(part, 'heroes.shi-jin.motion');
        if (battle.c.heroes.some((h) => h.heroId === 'qin-ming'))
            for (const part of ['qin-legs', 'qin-body', 'qin-fist', 'qin-shaft', 'qin-mace', 'qin-rock'])
                images.set(part, 'heroes.qin-ming.motion');
        c.enemies.forEach((e, i) => {
            if (!battle.level.waves.some((w) => w[i] > 0)) return;
            images.set(e.sprite, 'enemies.' + e.enemyId + '.sprite');
            if (e.enemyId === 'boss')
                for (const part of ['chief-body', 'chief-boot', 'chief-cape', 'chief-axe'])
                    images.set(part, 'enemies.boss.motion');
            if (e.enemyId === 'blade')
                for (const part of ['dash-body', 'dash-boot', 'dash-scarf', 'dash-saber'])
                    images.set(part, 'enemies.blade.motion');
            if (e.enemyId === 'archer')
                for (const part of ['bow-body', 'bow-boot', 'bow-arc', 'bow-shaft'])
                    images.set(part, 'enemies.archer.motion');
            if (e.enemyId === 'siege')
                for (const part of ['ram-cart', 'ram-wheel', 'ram-beam'])
                    images.set(part, 'enemies.siege.motion');
            if (e.enemyId === 'elite')
                for (const part of ['elite-body', 'elite-boot', 'elite-cape', 'elite-blade'])
                    images.set(part, 'enemies.elite.motion');
            if (e.enemyId === 'cavalry')
                for (const part of ['horse-mount', 'horse-rider', 'horse-leg', 'horse-lance'])
                    images.set(part, 'enemies.cavalry.motion');
            if (e.enemyId === 'armor')
                for (const part of ['armor-boot', 'armor-body', 'armor-hammer', 'armor-shield'])
                    images.set(part, 'enemies.armor.motion');
            if (e.enemyId === 'soldier')
                for (const part of ['foot-boot', 'foot-body', 'foot-shield', 'foot-spear'])
                    images.set(part, 'enemies.soldier.motion');
        });
    } else {
        images.set('lake', 'lake');
        images.set('title', 'title');
        for (const n of 'sound beam sign build trial reward quests heroes'.split(' '))
            images.set('ui-home-' + n, 'menu');
        for (const name of 'snow village campaign dragon jade ice wood paper card clock shield silver hall treasury armory'.split(
            ' ',
        ))
            images.set('ui-' + name, 'menu');
        images.set('lu-skill', 'heroes.lu.skill');
        images.set('qin-skill', 'heroes.qin-ming.skill');
        images.set('shi-skill', 'heroes.shi-jin.skill');
        images.set('hua-skill', 'heroes.hua.skill');
        images.set('li-skill', 'heroes.li.skill');
        images.set('wu-skill', 'heroes.wu-song.skill');
        images.set('lin-skill', 'heroes.lin.skill');
        c.heroes.forEach((h) => images.set(h.portrait, 'heroes.' + h.heroId + '.portrait'));
    }
    const frames: Record<string, SpriteFrame> = {};
    const clips: Record<string, AudioClip> = {};
    const sounds = battle
        ? [
              'pick',
              'recruit',
              'deploy',
              'drum',
              'strike',
              'merge',
              'hit',
              'win',
              'loss',
              'skill',
              'musicBattle',
              'musicBoss',
              'lakeWind',
          ]
        : ['pick', 'musicHome', 'lakeWind'];
    const [actor] = await Promise.all([
        asset('Actor', Prefab, prefix + 'Actor'),
        Promise.all(
            Array.from(images, async ([name, field]) => {
                frames[name] = await asset(
                    name + '/spriteFrame',
                    SpriteFrame,
                    prefix + field,
                    field === 'backgroundRef'
                        ? (battle?.fieldMap.map.backgroundBundle ?? 'battlefields')
                        : undefined,
                );
            }),
        ),
        Promise.all(
            sounds.map(async (name) => {
                clips[name] = await asset(name, AudioClip, prefix + 'audio.' + name);
            }),
        ),
    ]);
    return { actor, frames, clips };
}
