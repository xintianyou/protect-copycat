const { scene } = require('../tests/scene.cjs');
const { rules } = require('../tests/fixtures.cjs');

module.exports = async function restartChapter(data, sceneName = 'MainMenu', loadScene) {
    const { maps, ...catalog } = structuredClone(rules);
    const cache = new Map();
    const loader = {
        scene: sceneName,
        loadScene,
        assetManager: {
            loadBundle(name, done) {
                done(null, loader.resources);
            },
        },
        resources: {
            get: (path) => cache.get(path),
            load(path, type, done) {
                const asset = {
                    path,
                    json: path === 'levels' ? catalog : maps.find((m) => path === 'maps/' + m.mapId),
                };
                cache.set(path, asset);
                queueMicrotask(() => done(null, asset));
            },
        },
    };
    const fresh = scene({}, rules, undefined, undefined, loader);
    for (const [key, value] of data) fresh.data.set(key, value);
    await new Promise((resolve) => setImmediate(resolve));
    return fresh;
};
