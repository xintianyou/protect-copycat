const fs = require('node:fs');
const assert = require('node:assert/strict');

const names = ['resources', 'battlefields', 'battlefields2', 'battlefields3'];
const packages = names.map((name) => ({ name, root: 'subpackages/' + name }));
const budget = 4 * 1024 ** 2;

module.exports = function wxPackage(out, checkOnly) {
    const game = JSON.parse(fs.readFileSync(out + 'game.json'));
    const settings = JSON.parse(fs.readFileSync(out + 'src/settings.json'));
    if (!checkOnly && fs.existsSync(out + 'assets/resources')) {
        assert.ok(!game.subpackages?.length && !settings.assets.subpackages.length);
        for (const name of names) fs.accessSync(out + 'assets/' + name + '/index.js');
        fs.mkdirSync(out + 'subpackages', { recursive: true });
        for (const { name, root } of packages) {
            if (fs.existsSync(out + root)) fs.renameSync(out + root, 'temp/wx-' + name + '-' + Date.now());
            fs.renameSync(out + 'assets/' + name, out + root);
        }
        game.subpackages = packages;
        settings.assets.subpackages = names;
        fs.writeFileSync(out + 'game.json', JSON.stringify(game, null, 2));
        fs.writeFileSync(out + 'src/settings.json', JSON.stringify(settings));
    }
    assert.deepEqual(game.subpackages, packages);
    assert.deepEqual(settings.assets.subpackages, names);
    const preload = settings.assets.preloadBundles.map(({ bundle }) => bundle);
    assert.ok(
        preload.includes('resources') && names.slice(1).every((name) => !preload.includes(name)),
        'Invalid preload bundles',
    );
    const sizes = { main: 0 };
    for (const { name, root } of packages) {
        sizes[name] = 0;
        assert.ok(!fs.existsSync(out + 'assets/' + name));
        fs.accessSync(out + root + '/index.js');
        // WeChat executes game.js when loading the subpackage. Register the Cocos bundle there.
        const entry = out + root + '/game.js';
        const bootstrap = "require('./index.js');\n";
        if (!checkOnly) fs.writeFileSync(entry, bootstrap);
        assert.equal(fs.readFileSync(entry, 'utf8'), bootstrap, 'Invalid ' + name + '/game.js');
    }
    for (const file of fs.readdirSync(out, { recursive: true })) {
        const stat = fs.statSync(out + file);
        if (!stat.isFile()) continue;
        const path = file.replaceAll('\\', '/');
        const pkg = packages.find(({ root }) => path.startsWith(root + '/'));
        sizes[pkg?.name ?? 'main'] += stat.size;
    }
    console.log('WX bytes', sizes);
    for (const [name, size] of Object.entries(sizes))
        assert.ok(size <= budget, 'WX package exceeds 4 MiB: ' + name);
};
