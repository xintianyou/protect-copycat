const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const os = require('node:os');
const pack = require('../tools/wx-package.cjs');

test('WX-03 generates a working game.js and rejects missing entries in check mode', (t) => {
    const out = fs.mkdtempSync(os.tmpdir() + '/wx-package-') + '/';
    t.after(() => fs.rmSync(out, { recursive: true, force: true }));
    fs.mkdirSync(out + 'src');
    fs.mkdirSync(out + 'assets/resources', { recursive: true });
    fs.writeFileSync(out + 'game.json', '{}');
    fs.writeFileSync(
        out + 'src/settings.json',
        JSON.stringify({ assets: { subpackages: [], preloadBundles: [{ bundle: 'resources' }] } }),
    );
    fs.writeFileSync(
        out + 'assets/resources/index.js',
        "require('node:fs').writeFileSync(__dirname + '/loaded', 'ok');",
    );
    fs.cpSync(out + 'assets/resources', out + 'assets/battlefields', { recursive: true });
    fs.cpSync(out + 'assets/resources', out + 'assets/battlefields2', { recursive: true });
    fs.cpSync(out + 'assets/resources', out + 'assets/battlefields3', { recursive: true });
    pack(out, false);
    const packages = JSON.parse(fs.readFileSync(out + 'game.json')).subpackages;
    assert.deepEqual(
        packages.map((p) => p.name),
        ['resources', 'battlefields', 'battlefields2', 'battlefields3'],
    );
    for (const { root } of packages) {
        const entry = out + root + '/game.js';
        require(entry);
        assert.ok(fs.existsSync(out + root + '/loaded'));
        fs.unlinkSync(entry);
        assert.throws(() => pack(out, true), /game\.js/);
        assert.ok(!fs.existsSync(entry));
        pack(out, false);
        pack(out, true);
    }
    for (const name of ['main', 'resources', 'battlefields', 'battlefields2', 'battlefields3']) {
        const file = out + (name === 'main' ? '' : 'subpackages/' + name + '/') + 'oversize';
        fs.writeFileSync(file, Buffer.alloc(4 * 1024 ** 2));
        assert.throws(() => pack(out, true), new RegExp('4 MiB: ' + name));
        fs.unlinkSync(file);
    }
});
