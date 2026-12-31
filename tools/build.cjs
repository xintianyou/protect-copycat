const fieldFile = require('./field-file.cjs');
const fs = require('node:fs');
const { execFileSync, spawnSync } = require('node:child_process');
const platform = process.argv[2];
// Validate the entire campaign before starting Creator, even on a clean checkout.
execFileSync(process.execPath, [require.resolve('typescript/bin/tsc'), '-p', 'tests/tsconfig.json'], {
    stdio: 'inherit',
});
const { validate } = require('../temp/test/Battle.js');
const rules = require('../assets/resources/levels.json');
const maps = fs
    .readdirSync('assets/resources/maps')
    .filter((name) => name.endsWith('.json'))
    .map((file) => 'maps/' + file);
const data = maps.map((file) => require('../assets/resources/' + file));
validate({ ...rules, maps: data });
const backgrounds = new Map(data.map((map) => [fieldFile(map), map.backgroundBundle ?? 'battlefields']));
const bundleFor = (file) => backgrounds.get(file) ?? 'resources';
for (const [index, map] of data.entries()) {
    const levels = rules.stages.filter((stage) => stage.mapId === map.mapId).map((stage) => stage.levelId);
    const where = '关卡 ' + levels.join(', ') + ' 地图 ' + map.mapId + ' · ';
    if (maps[index] !== 'maps/' + map.mapId + '.json')
        throw Error(where + 'mapId 与文件名不符 ' + maps[index]);
    for (const [field, file] of [
        ['backgroundRef', fieldFile(map)],
        ['artRefs.gate', map.artRefs.gate + '.png'],
        ['artRefs.slot', map.artRefs.slot + '.png'],
    ])
        if (!fs.existsSync('assets/' + bundleFor(file) + '/' + file))
            throw Error(where + field + ' 缺失 ' + file);
}
const creator =
    process.env.COCOS_CREATOR ||
    '/Applications/Cocos/Creator/3.8.8/CocosCreator.app/Contents/MacOS/CocosCreator';
const scenes = ['Boot', 'MainMenu', 'Battle'].map((name) => ({
    url: 'db://assets/' + name + '.scene',
    uuid: JSON.parse(fs.readFileSync('assets/' + name + '.scene.meta')).uuid,
}));
const appid =
    process.env.WECHAT_APPID ||
    (fs.existsSync('local/wechat.json') ? require('../local/wechat.json').appid : '');
if (platform === 'wechatgame' && !/^wx[a-z0-9]{16}$/.test(appid))
    throw Error('请在 local/wechat.json 或 WECHAT_APPID 中配置小游戏 AppID');
// Keep both the M2 and M3 candidates available for independent device tests.
const outputName = platform === 'wechatgame' ? 'wechatgame-m5' : platform;
const options = {
    platform,
    name: platform,
    buildPath: 'project://build',
    outputName,
    scenes,
    startScene: scenes[0].uuid,
    debug: false,
    md5Cache: false,
    sourceMaps: false,
    packages: {
        wechatgame: { appid, orientation: 'portrait', separateEngine: false },
        'web-mobile': { orientation: 'portrait' },
    },
};
if (!process.argv.includes('--check')) {
    fs.mkdirSync('temp', { recursive: true });
    const configPath = process.cwd() + '/temp/' + platform + '.json';
    fs.writeFileSync(configPath, JSON.stringify(options, null, 2));
    const privateFile = 'build/' + outputName + '/project.private.config.json';
    const previous =
        platform === 'wechatgame' && fs.existsSync(privateFile) ? fs.readFileSync(privateFile) : null;
    const run = spawnSync(
        creator,
        ['--project', process.cwd(), '--build', 'platform=' + platform + ';configPath=' + configPath],
        { stdio: 'inherit' },
    );
    if (previous && !fs.existsSync(privateFile)) {
        fs.mkdirSync('build/' + outputName, { recursive: true });
        fs.writeFileSync(privateFile, previous);
    }
    if (run.error) throw run.error;
    if (![0, 36].includes(run.status)) throw Error('Creator build status: ' + (run.signal || run.status));
}
const out = 'build/' + outputName + '/';
const json = (file) => JSON.parse(fs.readFileSync(out + file));
if (platform === 'wechatgame') {
    if (!process.argv.includes('--check')) {
        const file = out + 'project.private.config.json';
        const config = fs.existsSync(file) ? json('project.private.config.json') : { setting: {} };
        config.setting.urlCheck = false;
        config.projectname ||= 'wechatgame';
        fs.writeFileSync(file, JSON.stringify(config, null, 2));
    }
    // WeChat draws its own loading screen before the engine starts.
    const screenPath = out + 'first-screen.js';
    let screen = fs.readFileSync(screenPath, 'utf8');
    if (!process.argv.includes('--check') && screen.includes('let useLogo = true;')) {
        screen = screen.replace('let useLogo = true;', 'let useLogo = false;');
        fs.writeFileSync(screenPath, screen);
    }
    if (!screen.includes('let useLogo = false;') || json('src/settings.json').splashScreen.totalTime !== 0)
        throw Error('请检查微信首屏 Logo 和引擎启动图配置');
    console.log('WeChat first screen: logo off, engine splash 0 ms');
    const project = json('project.config.json');
    if (project.appid !== appid) throw Error('Wrong AppID');
    if (project.compileType !== 'game') throw Error('Expected compileType game');
    if (json('game.json').deviceOrientation !== 'portrait') throw Error('Expected portrait orientation');
}
fs.accessSync(out + (platform === 'wechatgame' ? 'game.js' : 'index.html'));
const main = fs.readFileSync(out + 'assets/main/index.js', 'utf8');
const packedScenes = json('assets/main/config.json').scenes;
for (const { url } of scenes) {
    if (!(url in packedScenes)) throw Error('Missing scene: ' + url);
    const scene = JSON.parse(fs.readFileSync(url.slice(5), 'utf8'));
    for (const c of scene.filter((c) => !c.__type__.startsWith('cc.'))) {
        if (!main.includes(c.__type__)) throw Error('Unregistered component: ' + c.__type__);
    }
}
const settings = json('src/settings.json');
if (settings.engine.platform !== platform || settings.launch.launchScene !== options.scenes[0].url)
    throw Error('Wrong platform or launch scene');
for (const file of [
    'Entry',
    'SceneAssets',
    'Paint',
    'Battle',
    'Platform',
    'Progress',
    'Growth',
    'Training',
    'Quests',
    'Trial',
    'BondSystem',
    'BattleMap',
    'Targeting',
])
    if (!main.includes(file + '.ts')) throw Error('Missing script: ' + file);
const base = platform === 'wechatgame' ? 'subpackages/' : 'assets/';
if (platform === 'wechatgame') require('./wx-package.cjs')(out, process.argv.includes('--check'));
const bundles = new Map();
for (const name of ['resources', 'battlefields', 'battlefields2', 'battlefields3']) {
    const dir = base + name + '/';
    const config = json(dir + 'config.json');
    if (config.name !== name || !settings.assets.projectBundles.includes(name))
        throw Error('Missing bundle: ' + name);
    for (const pack of Object.keys(config.packs))
        fs.accessSync(out + dir + 'import/' + pack.slice(0, 2) + '/' + pack + '.json');
    bundles.set(name, new Set(Object.values(config.paths).map(([path]) => path)));
}
const units = [
    ...new Set([
        'lu-skill',
        'qin-legs',
        'qin-body',
        'qin-fist',
        'qin-shaft',
        'qin-mace',
        'qin-rock',
        'qin-skill',
        'shi-legs',
        'shi-body',
        'shi-fist',
        'shi-staff',
        'shi-skill',
        'hua-legs',
        'hua-body',
        'hua-hand',
        'hua-bow',
        'hua-arrow',
        'hua-skill',
        'li-legs',
        'li-body',
        'li-back',
        'li-axe',
        'li-skill',
        'wu-legs',
        'wu-body',
        'wu-blade',
        'wu-skill',
        'lin-legs',
        'lin-body',
        'lin-pike',
        'lin-skill',
        'lu-legs',
        'lu-body',
        'lu-staff',
        'lu-fist',
        ...rules.heroes.flatMap((h) => [h.sprite, h.portrait]),
        ...rules.enemies.map((e) => e.sprite),
    ]),
].map((id) => id + '.png');
const files = [
    ...maps,
    'levels.json',
    'Actor.prefab',
    ...require('./menu-art.cjs').map((name) => name + '.png'),
    ...new Set(data.flatMap((m) => [fieldFile(m), m.artRefs.gate + '.png', m.artRefs.slot + '.png'])),
    ...[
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
    ].map((name) => name + '.png'),
    'pass-leaf.png',
    'pass-turn.png',
    'chief-body.png',
    'chief-boot.png',
    'chief-cape.png',
    'chief-axe.png',
    'dash-body.png',
    'dash-boot.png',
    'dash-scarf.png',
    'dash-saber.png',
    'bow-body.png',
    'bow-boot.png',
    'bow-arc.png',
    'bow-shaft.png',
    'ram-cart.png',
    'ram-wheel.png',
    'ram-beam.png',
    'elite-boot.png',
    'elite-body.png',
    'elite-cape.png',
    'elite-blade.png',
    'horse-mount.png',
    'horse-rider.png',
    'horse-leg.png',
    'horse-lance.png',
    'armor-boot.png',
    'armor-body.png',
    'armor-hammer.png',
    'armor-shield.png',
    'foot-boot.png',
    'foot-shield.png',
    'foot-spear.png',
    'foot-body.png',
    'lake.jpg',
    ...units,
    'pick.mp3',
    'musicHome.mp3',
    'musicBattle.mp3',
    'musicBoss.mp3',
    'lakeWind.mp3',
    'skill.mp3',
    'recruit.mp3',
    'deploy.mp3',
    'drum.mp3',
    'strike.mp3',
    'merge.mp3',
    'hit.mp3',
    'loss.mp3',
    'win.mp3',
];
for (const file of files) {
    const bundle = bundleFor(file);
    const paths = bundles.get(bundle);
    const resourceDir = base + bundle + '/';
    const [name, ext] = file.split('.');
    const image = ['jpg', 'png'].includes(ext);
    if (!paths.has(image ? name + '/spriteFrame' : name)) throw Error('Missing resource: ' + file);
    const meta = JSON.parse(fs.readFileSync('assets/' + bundle + '/' + file + '.meta'));
    const id = meta.uuid;
    const path = id.slice(0, 2) + '/' + id;
    const imported = resourceDir + 'import/' + path + '.json';
    fs.accessSync(out + imported);
    if (image || ext === 'mp3') fs.accessSync(out + resourceDir + 'native/' + path + '.' + ext);
    if (
        file === 'title.png' &&
        !fs
            .readFileSync(out + resourceDir + 'native/' + path + '.png')
            .equals(fs.readFileSync('assets/resources/title.png'))
    )
        throw Error('Stale title.png');
    if (image) {
        const frame = Object.values(meta.subMetas).find((m) => m.importer === 'sprite-frame');
        if (!frame) throw Error('Missing sprite frame: ' + file);
        fs.accessSync(out + resourceDir + 'import/' + id.slice(0, 2) + '/' + frame.uuid + '.json');
    }
    // Creator 3.8.8 serializes this standalone JsonAsset into the first object of the instance table.
    if (ext === 'json')
        require('node:assert/strict').deepEqual(
            json(imported)[5][0][2],
            require('../assets/resources/' + file),
            'Stale ' + file,
        );
}
console.log(
    platform,
    require('../package.json').version,
    'rules',
    rules.version,
    files.length,
    'resources checked',
);
