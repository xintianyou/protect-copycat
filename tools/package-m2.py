"""Package local M2 or M3 builds without Creator caches, private IDE state or project AppIDs."""
import argparse
import hashlib
import json
from pathlib import Path
import re
import subprocess
from tempfile import TemporaryDirectory
from zipfile import ZipFile, ZIP_DEFLATED, ZipInfo

SOURCE = [
    '.creator/default-meta.json', '.gitignore', '.prettierrc', 'AGENTS.md',
    'README.md', 'TODO.md', 'package.json', 'package-lock.json', 'tsconfig.json',
    *('settings/v2/packages/' + name + '.json' for name in ('builder', 'device', 'engine', 'program', 'project')),
]
TREES = {
    'assets': 'scene prefab meta json ts jpg png mp3',
    'tools': 'cjs py',
    'tests': 'cjs json',
    'docs': 'md json png jpg txt csv log',
}
WX = ['application.js', 'engine-adapter.js', 'first-screen.js', 'game.js', 'game.json',
      'logo.png', 'project.config.json', 'slogan.png', 'web-adapter.js']
WX_TREES = {'assets': 'js json jpg png mp3', 'cocos-js': 'js', 'src': 'js json bin'}
PRIVATE = re.compile(rb'wx[a-z0-9]{16}\b|-----BEGIN [^-]*PRIVATE KEY-----|/Users/[a-zA-Z0-9][^/\s]*/')


def check_path(name, files, trees):
    p = Path(name)
    if name in files:
        return
    if (not p.parts or p.is_absolute() or '\\' in name or ':' in name
            or any(part.startswith('.') for part in p.parts)
            or p.name in ('project.private.config.json', 'wechat.json', 'information.json')
            or p.suffix[1:] not in trees.get(p.parts[0], '').split()):
        raise ValueError(f'检查未识别文件 {name}')


def collect(root, files, trees):
    for name in files:
        if (root / name).is_symlink():
            raise ValueError(f'不归档符号链接 {name}')
        yield name, (root / name).read_bytes()
    for folder in trees:
        if (root / folder).is_symlink() or not (root / folder).is_dir():
            raise ValueError(f'需要完整目录 {folder}')
        for file in sorted((root / folder).rglob('*')):
            name = file.relative_to(root)
            if file.is_symlink():
                raise ValueError(f'不归档符号链接 {name}')
            if any(part.startswith('.') for part in name.parts) or file.is_dir():
                continue
            check_path(name.as_posix(), files, trees)
            yield name.as_posix(), file.read_bytes()


def archive(path, entries):
    # Fixed timestamps and permissions keep repeated exports of the same inputs identical.
    with ZipFile(path, 'w') as out:
        for name, data in entries:
            if name == 'project.config.json':
                project = json.loads(data)
                project['appid'] = ''
                data = json.dumps(project, ensure_ascii=False, separators=(',', ':')).encode()
            if PRIVATE.search(data):
                raise ValueError(f'检查私有信息 {name}')
            out.writestr(ZipInfo(name), data, compress_type=ZIP_DEFLATED)
    with ZipFile(path) as check:
        if check.testzip() is not None:
            raise ValueError(f'ZIP 校验失败 {path}')
        print(path.name, len(check.namelist()), 'files', sum(i.file_size for i in check.infolist()), 'bytes')


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    mode = parser.add_mutually_exclusive_group()
    mode.add_argument('--m3', action='store_true', help='仅归档 M3 候选版及独立微信目录')
    mode.add_argument('--rollback', action='store_true', help='同时归档本地历史 0.1.3 源码和微信 ZIP')
    args = parser.parse_args()
    version = json.loads(Path('package.json').read_text())['version']
    lock = json.loads(Path('package-lock.json').read_text())
    if (not re.fullmatch(r'\d+\.\d+\.\d+', version)
            or version != lock['version'] or version != lock['packages']['']['version']):
        raise ValueError('版本号不一致')
    milestone, expected, folder, guide_dir = (
        ('M3', '0.2.3', 'wechatgame-m3', 'm3-04') if args.m3 else
        ('M2', '0.1.4', 'wechatgame', 'm2-07')
    )
    if version != expected:
        raise ValueError(f'请在 {milestone} 候选源码 {expected} 中执行，避免混包')
    for platform in ('web-mobile', 'wechatgame'):
        subprocess.run(['node', 'tools/build.cjs', platform, '--check'], check=True)
    dest = Path('build') / (milestone + '-' + version + ('-with-rollback' if args.rollback else ''))
    with TemporaryDirectory(dir='build') as scratch:
        tmp = Path(scratch)
        archive(tmp / f'source-{version}.zip', collect(Path('.'), SOURCE, TREES))
        archive(tmp / f'wechatgame-{version}.zip', collect(Path('build') / folder, WX, WX_TREES))
        if args.rollback:
            for label, kind in [('源码', 'source'), ('微信小游戏', 'wechatgame')]:
                with ZipFile(f'build/梁山守寨-{label}-0.1.3.zip') as old:
                    allowed = set(SOURCE if kind == 'source' else WX)
                    trees = TREES if kind == 'source' else WX_TREES
                    for name in old.namelist():
                        check_path(name, allowed, trees)
                    archive(tmp / f'rollback-{kind}-0.1.3.zip', ((n, old.read(n)) for n in old.namelist()))
        guide = Path(f'docs/v13/{guide_dir}/IMPORT.md').read_bytes()
        if PRIVATE.search(guide):
            raise ValueError('检查导入说明中的私有信息')
        (tmp / 'IMPORT.md').write_bytes(guide)
        hashes = ''.join(f'{hashlib.sha256(p.read_bytes()).hexdigest()}  {p.name}\n'
                         for p in sorted(tmp.iterdir()))
        (tmp / 'SHA256SUMS').write_text(hashes)
        dest.mkdir(exist_ok=True)
        for file in tmp.iterdir():
            file.replace(dest / file.name)
    print(dest)


if __name__ == '__main__':
    main()
