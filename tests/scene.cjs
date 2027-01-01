const fs = require('node:fs');
const ts = require('typescript');
const { rules } = require('./fixtures.cjs');

// Exercise the actual scene handlers, hit boxes and frame transitions without a Creator installation.
const compile = (name) =>
    ts.transpileModule(fs.readFileSync('assets/scripts/' + name + '.ts', 'utf8'), {
        compilerOptions: {
            module: ts.ModuleKind.CommonJS,
            target: ts.ScriptTarget.ES2020,
            experimentalDecorators: true,
        },
    }).outputText;
const outputText = compile('Entry');
const sceneModules = ['SceneAssets', 'SceneUI', 'MenuView', 'BattleFlow', 'BattleView', 'SceneInput'].map(
    (name) => [name, compile(name)],
);
function scene(
    profile = {},
    config = rules,
    viewport = { width: 720, height: 1280 },
    insets = { top: 0, bottom: 0 },
    loader,
    initialSeed,
) {
    const events = {},
        data = new Map();
    const platform = {
        insets: () => insets,
        storage: { getItem: (k) => data.get(k), setItem: (k, v) => data.set(k, v) },
        lifecycle(hide, show, interrupt) {
            Object.assign(events, { hide, show, interrupt });
            return () => {
                delete events.hide;
                delete events.show;
                delete events.interrupt;
            };
        },
    };
    class Paint {
        root = { setPosition() {}, setScale() {} };
        labels = [];
        begin() {
            this.labels = [];
            this.textPositions = [];
        }
        text(s, x, y) {
            this.textPositions.push({ s, x, y });
            this.labels.push(s);
        }
        end() {}
        clearAssets() {
            this.frames = {};
            this.actor = undefined;
        }
        avatarStrip(offset, draw) {
            this.scroll = offset;
            draw(this);
            return (x) => {
                this.scroll = x;
            };
        }
        art() {}
        floating(draw) {
            draw();
        }
        floatPendant() {}
        speaker(x, y, on) {
            this.soundIcon = on;
        }
        beam() {}
        weaponTrail() {}
        spark() {}
        area() {}
        strip() {}
        road() {}
        profileIcons() {}
        ring() {}
        box() {}
    }
    const cc = {
        resources: loader?.resources,
        assetManager: loader?.assetManager,
        director: { loadScene: loader?.loadScene, getScene: () => ({ name: loader?.scene ?? 'Liangshan' }) },
        Component: class {
            isValid = true;
            node = { addComponent: () => ({ stop() {}, pause() {}, play() {}, destroy() {} }) };
        },
        _decorator: { ccclass: () => (type) => type },
        Node: class {},
        view: { getVisibleSize: () => viewport },
        Input: {
            EventType: { TOUCH_START: 'down', TOUCH_MOVE: 'move', TOUCH_END: 'up', TOUCH_CANCEL: 'cancel' },
        },
        input: {
            on(type, fn, self) {
                events[type] = fn.bind(self);
            },
            off(type) {
                delete events[type];
            },
        },
    };
    const modules = {
        cc,
        './Platform': platform,
        './Targeting': require('../temp/test/Targeting.js'),
        './Paint': { Paint },
        './Trial': require('../temp/test/Trial.js'),
        './Battle': require('../temp/test/Battle.js'),
        './Quests': require('../temp/test/Quests.js'),
        './Training': require('../temp/test/Training.js'),
        './Growth': require('../temp/test/Growth.js'),
        './Progress': require('../temp/test/Progress.js'),
        './Network': require('../temp/test/Network.js'),
        './OnlineConfig': require('../temp/test/OnlineConfig.js'),
        './Cloud': require('../temp/test/Cloud.js'),
    };
    const exports = {};
    const load = (name) => modules[name];
    for (const [name, source] of sceneModules) {
        const target = (modules['./' + name] = {});
        new Function('require', 'exports', source)(load, target);
    }
    new Function('require', 'exports', 'console', outputText)(load, exports, loader?.console ?? console);
    const app = new exports.Entry();
    if (loader) {
        app.start();
    } else {
        // Synchronous battle tests inject validated fixtures. M2-02 tests run the async loader above.
        app.loadAll = (next) => {
            if (next?.page === 'battle') app.newGame();
            else if (next) app.page = next.page;
        };
        app.start();
        app.c = config;
        Object.assign(app.profile, profile, {
            unlocked: config.campaign.slice(0, (profile.cleared || 0) + 1),
        });
        app.newGame(initialSeed);
        if (initialSeed === undefined) app.b.rng = () => 0;
        app.render();
    }
    const touch = (type, [x, y], id = 1) =>
        events[type]({ getID: () => id, getUILocation: () => ({ x, y: 1280 - y }) });
    const tap = (point, id) => {
        touch('down', point, id);
        touch('up', point, id);
    };
    const slot = (i) => {
        const { x, y } = app.slot(i);
        return [x, y];
    };
    const drag = (i, j) => {
        touch('down', slot(i));
        touch('move', slot(j));
        touch('up', slot(j));
    };
    const labels = () => app.p.labels.join(' ');
    return { app, b: app.session?.battle, events, data, touch, tap, slot, drag, labels };
}
module.exports = { scene };
