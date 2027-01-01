import { startBattle } from './Network';
import { OnlineConfig } from './OnlineConfig';
import { Cloud } from './Cloud';
import {
    requestRank,
    Rankings,
    requestProfile,
    Network,
    Account,
    playerStore,
    endpoints,
    environment,
    login,
} from './Network';
import { director, _decorator, Component, Node, view, AudioSource } from 'cc';
import { Battle, Rules, endlessLevel } from './Battle';
import type { Point } from './BattleMap';
import { loadCatalog, loadMap, loadSceneAssets } from './SceneAssets';
import { BattleFlow } from './BattleFlow';
import { canPlayEndless, Progress, read, save, initialProgress } from './Progress';
import { Building } from './Growth';
import { TrainingOffer } from './Training';
import { ownsHero } from './Training';
import { phase, Quest } from './Quests';
import { storage, insets, lifecycle } from './Platform';
import { Paint, ink, gold, red, teal, ivory } from './Paint';
import { button } from './SceneUI';
import { menu } from './MenuView';
import { board } from './BattleView';
import { SceneInput, Hit } from './SceneInput';

type KeyboardCallback = (event: { value: string }) => void;
declare const wx:
    | {
          setClipboardData(options: { data: string; success: () => void; fail: () => void }): void;
          showKeyboard(options: {
              defaultValue: string;
              maxLength: number;
              multiple: boolean;
              confirmHold: boolean;
              confirmType: string;
              fail: () => void;
          }): void;
          onKeyboardInput(callback: KeyboardCallback): void;
          offKeyboardInput(callback: KeyboardCallback): void;
          onKeyboardComplete(callback: KeyboardCallback): void;
          offKeyboardComplete(callback: KeyboardCallback): void;
      }
    | undefined;

const localProfileKey = 'ls.offline.profile.1';
function localNickname(previous = '') {
    const pick = (list: string[]) => list[Math.floor(Math.random() * list.length)];
    const name =
        pick(['水泊', '梁山', '景阳冈', '浔阳江']) +
        pick(['踏浪客', '追风侠', '行云龙', '镇山虎']) +
        (10 + Math.floor(Math.random() * 90));
    return name === previous ? name.slice(0, -1) + ((Number(name.slice(-1)) + 1) % 10) : name;
}

type Destination = 'home' | 'levels' | 'battle';
// Only transfer navigation and permanent settings, never a battle or its callbacks.
type Navigation = {
    configs?: OnlineConfig;
    cloud?: Cloud;
    account?: Account;
    eventId?: string;
    endless: boolean;
    page: Destination;
    stage: number;
    adviser: number;
    endlessAdviser: number;
    profile: Progress;
    unsaved: boolean;
};
let transfer: Navigation | undefined;

@_decorator.ccclass('Entry')
export class Entry extends Component {
    p!: Paint;
    private music = '';
    private interrupted = false;
    private clips: Record<string, AudioSource> = {};
    private lastPlayed: Record<string, number> = {};
    c!: Rules;
    profile: Progress = initialProgress([]);
    page:
        | 'load'
        | 'error'
        | 'reset'
        | 'event'
        | 'quests'
        | 'village'
        | 'heroes'
        | 'home'
        | 'endlessPrep'
        | 'levels'
        | 'battle' = 'load';
    stage = 0;
    browsingChapter?: number;
    eventId?: string;
    eventPhase = '';
    endless = false;
    adviser = 0;
    endlessAdviser = 0;
    get battleAdviser() {
        return this.endless ? this.endlessAdviser : this.adviser;
    }
    trialPrompt = false;
    prepareEndless() {
        if (!canPlayEndless(this.profile)) {
            this.trialPrompt = true;
            this.ttl = 0;
            return;
        }
        let saved = 'wu-yong';
        try {
            saved = this.store.getItem('ls.endless.adviser') || saved;
        } catch {
            // Storage can be disabled.
        }
        this.endlessAdviser = Math.max(
            0,
            this.c.advisers.findIndex((a) => a.id === saved),
        );
        this.page = 'endlessPrep';
    }
    startEndless() {
        try {
            this.store.setItem('ls.endless.adviser', this.c.advisers[this.endlessAdviser].id);
        } catch {
            // A preference write failure must not block play.
        }
        this.navigate('battle', true);
    }
    private generation = 0;
    readonly flow = new BattleFlow(this);
    get session() {
        return this.flow.session;
    }
    get b() {
        return this.session!.battle;
    }
    get trial() {
        return this.session!.trial;
    }
    hits: Hit[] = [];

    readonly touch = new SceneInput(this);
    get selected() {
        return this.touch.selected;
    }
    get drag() {
        return this.touch.drag;
    }
    confirm?: { slot: number; id: number };
    get guiding() {
        return this.flow.guiding;
    }
    scale = 1;
    mapScale = 1;
    mapOffset: Point = { x: 0, y: 0 };
    safeMargin = 0;
    homeShift = 0;
    get actionY() {
        return 1214 + this.safeMargin + Math.min(12, this.safeMargin);
    }
    offset: Point = { x: 0, y: 0 };
    private bounds = '';
    hidden = false;
    skip = false;
    unsaved = false;
    questTab: Quest['group'] = 'task';
    questMessage = '';
    pendingBuild?: Building;
    bondBook = false;
    bondOffset = 0;
    heroDetail?: string;
    pendingTraining?: TrainingOffer;
    get fx() {
        return this.flow.fx;
    }
    get rewards() {
        return this.flow.rewards;
    }
    message = '';
    ttl = 0;

    private dispose?: () => void;
    private sceneName = '';
    private retry?: () => void;

    get store() {
        return playerStore(storage, this.network.account);
    }
    private cloud?: Cloud;
    private cloudFailed = false;
    private loginFailed = false;
    checking = false;
    private checkId = 0;
    private checkDue = 0;
    private async verifyPlayer() {
        const id = ++this.checkId;
        this.checking = true;
        this.checkDue = 0;
        this.render();
        const fresh = await login();
        if (!this.isValid || id !== this.checkId) return;
        if (!fresh) {
            this.checkDue = Date.now() + 5000;
            this.render();
            return;
        }
        this.checking = false;
        if (fresh.player !== this.network.account?.player) {
            this.switchPlayer();
            return;
        }
        this.rank = undefined;
        this.profileBusy = false;
        this.profileError = '';
        this.stopEditing?.();
        this.network.account = fresh;
        this.render();
    }
    identity?: { id: number; nickname: string; avatar: string; offset: number };
    get visitedHome() {
        const info = this.playerInfo;
        if (!info) return false;
        if (!this.signedIn && info.confirmed) return true;
        try {
            return this.store.getItem('profile.home') === String(info.id);
        } catch {
            return false;
        }
    }
    rememberHome() {
        try {
            this.store.setItem('profile.home', String(this.playerInfo!.id));
        } catch {
            this.profileError = '本机记录失败，请确认资料';
        }
    }
    private stopEditing?: () => void;
    async copyPlayerId(id: number) {
        const data = String(id);
        let copied = false;
        try {
            if (typeof wx !== 'undefined') {
                await new Promise<void>((success, fail) => wx!.setClipboardData({ data, success, fail }));
            } else await navigator.clipboard.writeText(data);
            copied = true;
        } catch (error) {
            const e = error as { errno?: number; errMsg?: string; message?: string } | undefined;
            console.warn('[PROFILE] copyPlayerId', e?.errno, e?.errMsg ?? e?.message);
        }
        if (this.isValid && this.playerInfo?.id === id) {
            this.notify(copied ? '玩家ID已复制' : '复制失败，请重试');
            this.render();
        }
    }
    editNickname() {
        const draft = this.identity;
        if (!draft || this.stopEditing || this.profileBusy) return;
        const apply = (value: string) => {
            if (this.identity !== draft || this.profileBusy) return;
            draft.nickname = value.trim();
            this.profileError = '';
            this.render();
        };
        const keyboard = typeof wx === 'undefined' ? undefined : wx;
        if (!keyboard?.showKeyboard) {
            const value = globalThis.prompt?.('输入昵称', draft.nickname);
            if (value != null) apply(value);
            return;
        }
        const input = ({ value }: { value: string }) => apply(value);
        const finish = (event?: { value: string }) => {
            if (this.stopEditing !== stop) return;
            stop();
            if (event) input(event);
        };
        const stop = () => {
            keyboard.offKeyboardInput(input);
            keyboard.offKeyboardComplete(finish);
            this.stopEditing = undefined;
        };
        this.stopEditing = stop;
        keyboard.onKeyboardInput(input);
        keyboard.onKeyboardComplete(finish);
        keyboard.showKeyboard({
            defaultValue: draft.nickname,
            maxLength: 10,
            multiple: false,
            confirmHold: false,
            confirmType: 'done',
            fail: () => {
                finish();
                this.profileError = '键盘打开失败，请重试';
                this.render();
            },
        });
    }
    private rankRequest = 0;
    rank?: Rankings | 'loading' | 'failed';
    rankWeekly = false;
    rankEndless = false;
    rankOffset = 0;
    async refreshRank(endless = this.rankEndless, weekly = this.rankWeekly) {
        const account = this.network.account;
        if (
            !account ||
            (this.rank === 'loading' && endless === this.rankEndless && weekly === this.rankWeekly)
        )
            return;
        this.rankWeekly = weekly;
        this.rankEndless = endless;
        this.rankOffset = 0;
        const request = ++this.rankRequest;
        this.rank = 'loading';
        try {
            const result = await requestRank(account, endless, weekly);
            if (this.network.account === account && this.rank && request === this.rankRequest)
                this.rank = result;
        } catch (status) {
            if (this.network.account === account && this.rank && request === this.rankRequest) {
                this.rank = 'failed';
                if (status === 401) void this.verifyPlayer();
            }
        } finally {
            if (this.isValid) this.render();
        }
    }
    profileOpen = false;
    profileBusy = false;
    profileError = '';
    private localProfile?: NonNullable<Account['profile']>;
    private loadLocalProfile(config: Rules) {
        try {
            const saved = JSON.parse(this.store.getItem(localProfileKey) || 'null');
            if (
                saved?.id === 0 &&
                saved.confirmed === 1 &&
                typeof saved.nickname === 'string' &&
                /^[一-龥A-Za-z0-9]{1,10}$/.test(saved.nickname)
            ) {
                const hero = config.heroes.find((h) => h.heroId === saved.avatar);
                this.localProfile = {
                    id: 0,
                    confirmed: 1,
                    nickname: saved.nickname,
                    avatar: hero && ownsHero(hero, this.profile.training) ? hero.heroId : 'lu',
                };
                return;
            }
        } catch {}
        this.localProfile = { id: 0, confirmed: 0, nickname: localNickname(), avatar: 'lu' };
    }
    get playerInfo() {
        return this.network.account ? this.network.account.profile : this.localProfile;
    }
    get signedIn() {
        return !!this.network.account;
    }
    closeProfile() {
        this.stopEditing?.();
        this.identity = undefined;
        this.profileOpen = false;
        this.profileError = '';
    }
    async changeProfile(data: { preview?: boolean; confirm?: string; avatar?: string; edit?: boolean }) {
        const account = this.network.account;
        if ((!account && !this.localProfile) || this.profileBusy) return;
        this.stopEditing?.();
        if (data.confirm !== undefined && !/^[一-龥A-Za-z0-9]{1,10}$/.test(data.confirm)) {
            this.profileError = '请输入 1 至 10 个汉字、字母或数字';
            return;
        }
        if (!account) {
            const draft = this.identity;
            if (!draft) return;
            this.profileError = '';
            if (data.preview) draft.nickname = localNickname(draft.nickname);
            if (data.confirm !== undefined) {
                const hero = this.c.heroes.find((h) => h.heroId === draft.avatar);
                if (!hero || !ownsHero(hero, this.profile.training)) return;
                const saved = { id: 0, confirmed: 1, nickname: data.confirm, avatar: draft.avatar };
                try {
                    this.store.setItem(localProfileKey, JSON.stringify(saved));
                    this.localProfile = saved;
                    this.closeProfile();
                } catch {
                    this.profileError = '本机保存失败，请重试';
                }
            }
            return;
        }
        this.profileBusy = true;
        this.profileError = '';
        try {
            const info = await requestProfile(account, data);
            if (this.network.account !== account) return;
            if (data.preview && this.identity) this.identity.nickname = info.nickname;
            else {
                account.profile = info;
                if (data.confirm !== undefined) this.closeProfile();
                else this.identity = undefined;
            }
        } catch (status) {
            if (this.network.account === account) {
                if (status === 401) void this.verifyPlayer();
                else
                    this.profileError =
                        status === 409
                            ? '昵称已被占用，请修改或掷骰'
                            : status === 400
                              ? '请等待招募进度同步后重试'
                              : this.identity
                                ? '连接失败，请联网后重试'
                                : '连接失败，请联网后刷新';
            }
        } finally {
            if (this.network.account === account) {
                this.profileBusy = false;
                if (this.isValid) this.render();
            }
        }
    }
    private configs = new OnlineConfig();
    private configFailed = false;
    private network = new Network();
    private unwatch?: () => void;
    private networkLabel = '';
    start() {
        this.network.changed = () => this.switchPlayer();
        this.unwatch = this.network.watch();
        const root = new Node('山寨');
        root.layer = this.node.layer;
        root.parent = this.node;
        this.p = new Paint(root, {});
        this.resize();
        this.touch.attach();
        this.dispose = lifecycle(
            () => {
                this.checkId++;
                this.hidden = true;
                this.cancel();
                this.confirm = undefined;
                this.pendingBuild = undefined;
                this.pendingTraining = undefined;
                this.session?.battle.hide();
                this.stopSounds(true);
            },
            () => {
                this.hidden = false;
                if (this.network.account) void this.verifyPlayer();
                this.session?.battle.show();
                this.skip = true;
                this.bounds = '';
                this.render();
            },
            (active) => {
                this.interrupted = active;
                if (active) this.stopSounds(true);
            },
        );
        this.sceneName = director.getScene()!.name;
        if (this.sceneName === 'Boot') {
            transfer = undefined;
            this.navigate('home');
        } else {
            const next = transfer;
            transfer = undefined;
            this.loadAll(next);
        }
    }
    private clearScene() {
        this.generation++;
        this.cancel();
        this.confirm = undefined;
        this.retry = undefined;
        this.hits = [];
        this.flow.dispose();
        if (this.c) this.c = { ...this.c, maps: [] };
        this.p?.clearAssets();
        this.stopSounds();
        for (const source of Object.values(this.clips)) source.destroy();
        this.clips = {};
    }
    navigate(page: Destination, endless = false, eventId?: string) {
        if (page === 'battle' && endless && !canPlayEndless(this.profile)) return;
        this.eventId = eventId;
        this.browsingChapter = undefined;
        this.endless = endless;
        this.cancel();
        const target = page === 'battle' ? 'Battle' : 'MainMenu';
        if (
            target === 'MainMenu' &&
            ['home', 'endlessPrep', 'levels', 'heroes', 'village', 'quests', 'event'].includes(this.page)
        ) {
            this.page = page;
            return;
        }
        const next = {
            configs: this.configs,
            account: this.network.account,
            cloud: this.cloud,
            endless,
            eventId,
            page,
            stage: this.stage,
            adviser: this.adviser,
            endlessAdviser: this.endlessAdviser,
            profile: this.profile,
            unsaved: this.unsaved,
        };
        if (this.sceneName === target || this.sceneName === 'Liangshan') {
            this.loadAll(next);
            return;
        }
        this.clearScene();
        const generation = this.generation;
        this.page = 'load';
        this.render();
        if (this.sceneName !== 'Boot') transfer = next;
        const failed = () => {
            if (!this.isValid || generation !== this.generation) return;
            transfer = undefined;
            this.page = 'error';
            this.retry = () => this.navigate(page, endless, eventId);
            this.render();
        };
        if (
            !director.loadScene(target, (err) => {
                if (err) failed();
            })
        )
            failed();
    }
    onDestroy() {
        this.unwatch?.();
        this.clearScene();
        this.stopEditing?.();
        this.touch.detach();
        this.dispose?.();
    }
    private switchPlayer() {
        this.checkId++;
        this.checking = false;
        this.cloud?.stop();
        this.cloud = undefined;
        this.stopEditing?.();
        this.identity = undefined;
        this.rank = undefined;
        this.profileOpen = this.profileBusy = false;
        this.profileError = '';
        this.configs = new OnlineConfig();
        this.network.account = undefined;
        this.profile = initialProgress([]);
        this.unsaved = false;
        this.stage = this.adviser = 0;
        this.eventId = undefined;
        this.endless = false;
        transfer = undefined;
        this.loadAll();
    }
    private async loadAll(next?: Navigation) {
        this.browsingChapter = undefined;
        this.clearScene();
        const generation = this.generation;
        const current = () => this.isValid && generation === this.generation;
        // Returning to level selection must work even if reading levels itself fails.
        if (next) {
            this.configs = next.configs ?? new OnlineConfig();
            this.cloud = next.cloud;
            this.network.account = next.account;
            this.profile = next.profile;
            this.unsaved = next.unsaved;
            this.stage = next.stage;
            this.endless = next.endless;
            this.eventId = next.eventId;
            this.adviser = next.adviser;
            this.endlessAdviser = next.endlessAdviser;
        }
        this.page = 'load';
        this.render();
        try {
            this.cloudFailed = false;
            this.loginFailed = false;
            this.configFailed = false;
            if (!next && endpoints[environment]) {
                const account = await login();
                if (!current()) return;
                if (!account) {
                    this.loginFailed = true;
                    this.page = 'error';
                    this.retry = () => this.loadAll();
                    this.render();
                    return;
                }
                this.network.account = account;
                this.network.connect(true);
            }
            let config = await loadCatalog();
            if (!current()) return;
            if (endpoints[environment] && this.network.account) {
                const online = await this.configs.load(
                    config,
                    this.store,
                    !next || next.page === 'battle',
                    current,
                );
                if (!current()) return;
                if (!online) {
                    this.configFailed = true;
                    this.page = 'error';
                    this.retry = () => this.loadAll(next);
                    this.render();
                    return;
                }
                config = online;
            }
            if (!next) {
                let profile;
                if (this.network.account) {
                    this.cloudFailed = true;
                    this.cloud = new Cloud(this.store);
                    profile = await this.cloud.open(this.network.account, storage, config);
                    if (!current()) return;
                    this.cloudFailed = false;
                } else profile = read(this.store, config.campaign, config, config.quests);
                this.profile = profile ?? initialProgress(config.campaign);
                this.stage = Math.min(this.profile.cleared, config.stages.length - 1);
                if (!profile) {
                    this.page = 'reset';
                    this.render();
                    return;
                }
            }
            if (!this.network.account && environment === 'offline' && typeof wx !== 'undefined')
                this.loadLocalProfile(config);
            // Tutorial and sound settings can be saved before the first battle ends.
            const p = this.profile;
            if (
                !next &&
                !this.visitedHome &&
                !p.cleared &&
                !p.silver &&
                !p.hall &&
                !p.treasury &&
                !p.armory &&
                !p.shockLevel &&
                !Object.keys(p.training).length &&
                !Object.keys(p.quests).length &&
                !p.endlessBest &&
                !p.swap &&
                !p.lineup &&
                !Object.keys(p.challenges ?? {}).length
            ) {
                this.navigate('battle');
                return;
            }
            const page = next?.page ?? 'home';
            let battle: Battle | undefined;
            const seed = Date.now() >>> 0;
            if (page === 'battle') {
                const stage = this.endless ? endlessLevel : config.stages[this.stage];
                if (!this.endless && !this.profile.unlocked.includes(stage.levelId))
                    throw Error('关卡 ' + stage.levelId + ' 地图 ' + stage.mapId + ' · unlocked 未解锁');
                const map = await loadMap(stage);
                if (!current()) return;
                config.maps = [map];
                battle = this.flow.createBattle(config, seed);
                if (endpoints[environment] && this.network.account) {
                    try {
                        battle.battleId = await startBattle(
                            this.network.account.token,
                            stage.levelId,
                            config.version,
                        );
                    } catch {
                        if (!current()) return;
                        this.configFailed = true;
                        this.page = 'error';
                        this.retry = () => this.loadAll(next);
                        this.render();
                        return;
                    }
                    if (!current()) return;
                }
            }
            const assets = await loadSceneAssets(config, battle);
            if (!current()) return;
            this.c = config;
            this.p.frames = assets.frames;
            this.p.actor = assets.actor;
            // One stoppable voice per cue. One-shots would survive mute and hide.
            for (const name of Object.keys(assets.clips)) {
                const source = this.node.addComponent(AudioSource);
                source.playOnAwake = false;
                source.clip = assets.clips[name];
                source.loop = name.startsWith('music') || name === 'lakeWind';
                source.volume = source.loop
                    ? name === 'lakeWind'
                        ? 0.16
                        : 0.24
                    : name === 'strike'
                      ? 0.27
                      : 0.45;
                this.clips[name] = source;
            }
            if (battle) {
                this.newGame(seed, battle);
            } else this.page = page;
        } catch (error) {
            if (!current()) return;
            console.error(error);
            this.page = 'error';
            this.retry = () => this.loadAll(next);
        }
        this.render();
    }
    private resize() {
        const { width: w, height: h } = view.getVisibleSize();
        if (this.bounds === w + ',' + h) return;
        this.bounds = w + ',' + h;
        const { top, bottom } = insets(h);
        this.scale = Math.min(w / 720, (h - top - bottom) / 1280);
        // Use only the space inside the safe area, excluding the capsule and home indicator.
        this.safeMargin = ((h - top - bottom) / this.scale - 1280) / 2;
        this.homeShift = Math.max(-this.safeMargin, Math.min(0, (bottom - top) / (2 * this.scale)));
        this.offset = {
            x: (w - 720 * this.scale) / 2,
            y: bottom + (h - top - bottom + 1280 * this.scale) / 2,
        };
        this.p.root.setPosition(this.offset.x - w / 2, this.offset.y - h / 2);
        this.p.root.setScale(this.scale, this.scale, 1);
        this.cancel();
        this.render();
    }
    saveProgress() {
        this.network.wake();
        this.unsaved = !save(this.store, this.profile, this.c, this.c?.quests);
        if (!this.unsaved && this.cloud && this.network.account) {
            try {
                this.cloud.queue(this.profile);
                void this.cloud.tick(this.network.account);
            } catch {
                this.unsaved = true;
            }
        }
    }
    private syncMusic() {
        if (this.hidden || this.interrupted || !this.profile.sound) return;
        const b = this.page === 'battle' ? this.b : undefined;
        if (b && (b.mode === 'loss' || b.mode === 'win')) return;
        const next = !b ? 'musicHome' : b.mobs.some((e) => e.kind === 4) ? 'musicBoss' : 'musicBattle';
        if (this.music === next || !this.clips[next]) return;
        // Keep each track's position across boss waves.
        if (this.music) this.clips[this.music].pause();
        else this.clips.lakeWind.play();
        this.music = next;
        this.clips[next].play();
    }
    sound(name = 'pick') {
        if (!this.profile.sound) return;
        if (this.hidden || this.interrupted || !this.clips[name]) return;
        if (name === 'win' || name === 'loss') this.stopSounds();
        const now = Date.now();
        const last = this.lastPlayed[name];
        const gap = name === 'strike' ? 150 : name === 'hit' ? 200 : 65;
        if (now >= last && now - last < gap) return;
        this.lastPlayed[name] = now;
        this.clips[name].play();
    }
    stopSounds(temporary = false) {
        for (const source of Object.values(this.clips)) {
            if (temporary && source.loop) source.pause();
            else source.stop();
        }
        this.music = '';
        this.lastPlayed = {};
    }
    newGame(seed?: number, battle?: Battle) {
        this.stopSounds();
        if (!battle && endpoints[environment] && this.network.account) {
            this.navigate('battle', this.endless, this.eventId);
            return;
        }
        this.flow.newGame(seed, battle);
    }
    home() {
        this.cancel();
        this.confirm = undefined;
        this.navigate('home');
        this.ttl = 0;
        this.flow.clearBattleEffects();
    }
    notify(s: string) {
        this.message = s;
        this.ttl = 1.6;
    }
    update(dt: number) {
        if (!this.p || this.hidden) return;
        if (this.checking) {
            if (this.checkDue && Date.now() >= this.checkDue) void this.verifyPlayer();
            return;
        }
        if (this.cloud?.conflict) {
            if (this.networkLabel !== this.cloud.label) {
                this.networkLabel = this.cloud.label;
                this.cancel();
                this.render();
            }
            return;
        }
        if (
            this.profile &&
            !this.unsaved &&
            this.page !== 'load' &&
            this.page !== 'reset' &&
            this.page !== 'error'
        )
            void this.network.tick(this.profile, () => this.saveProgress());
        if (this.cloud && this.network.account) {
            if (this.cloud.expired) {
                this.cloud.expired = false;
                void this.verifyPlayer();
                return;
            }
            void this.cloud.tick(this.network.account);
        }
        const label = this.cloud?.label || this.network.label;
        if (this.networkLabel !== label) {
            this.networkLabel = label;
            this.render();
        }
        this.resize();
        if (this.skip) {
            this.skip = false;
            return;
        }
        if (
            (this.page === 'home' || this.page === 'event') &&
            this.c.challenge &&
            this.eventPhase !== phase(this.c.challenge)
        )
            this.render();
        if (this.page === 'home') this.p.floatPendant(dt);
        if (this.page === 'battle') this.trial.tick(dt);
        if (this.ttl > 0 && (this.page !== 'battle' || (!this.b.paused && !this.confirm))) {
            this.ttl -= dt;
            if (this.ttl <= 0) this.render();
        }
        if (this.page === 'battle') this.flow.tick(dt);
        this.syncMusic();
    }
    screen(p: Point) {
        return { x: this.mapOffset.x + p.x * this.mapScale, y: this.mapOffset.y + p.y * this.mapScale };
    }
    slot(i: number) {
        if (i >= this.b.field) return { x: 92 + (i - this.b.field) * 134, y: 1033 + this.safeMargin * 0.46 };
        return this.screen(this.b.stand(i));
    }

    at(v: Point) {
        return this.touch.at(v);
    }
    cancel() {
        this.touch.cancel();
    }
    render() {
        const p = this.p;
        p.begin();
        this.hits = [];
        p.box(360, 640, 3200, 3400, ink, 0);
        if (this.checking) {
            p.text(this.checkDue ? '验证失败，联网后自动重试' : '正在验证微信账号…', 360, 640, 32, gold);
            return;
        }
        if (this.cloud?.conflict) {
            p.text('另一台设备已更新云档', 360, 520, 34, gold);
            p.text('本机进度将单独备份，随后返回首页', 360, 590, 24);
            button(this, 360, 690, 370, 88, '备份并读取云档', () => this.switchPlayer());
            return;
        }
        if (this.page === 'load') p.text('正在集结好汉…', 360, 640, 32, gold);
        else if (this.page === 'error' || this.page === 'reset') {
            const reset = this.page === 'reset';
            p.text(
                this.configFailed
                    ? '配置读取失败，请联网重试'
                    : this.cloudFailed
                      ? '云档读取失败，请联网重试'
                      : this.loginFailed
                        ? '微信登录失败，请联网重试'
                        : reset
                          ? '本地存档无法读取'
                          : '资源未加载完成',
                360,
                540,
                34,
            );
            button(this, 360, 666, 346, 88, '重新读取', this.retry ?? (() => this.loadAll()));
            if (
                !this.configFailed &&
                !this.cloudFailed &&
                !this.loginFailed &&
                !reset &&
                this.sceneName === 'Battle' &&
                this.profile.unlocked.length
            )
                button(this, 360, 790, 346, 88, '返回选关', () => this.navigate('levels'), teal);
            if (reset) p.text('重置会清空所有进度、银两和设置', 360, 593, 23, gold);
            if (reset)
                button(
                    this,
                    360,
                    790,
                    346,
                    88,
                    '重置本地进度',
                    () => {
                        this.saveProgress();
                        this.home();
                    },
                    teal,
                );
        } else if (this.page === 'battle') board(this);
        else menu(this);
        if (this.page === 'home' && this.ttl > 0) {
            p.box(360, 594, 288, 66, '#081626ed', 16);
            p.text(this.message, 360, 594, 26, ivory);
        }
        if (this.unsaved && this.page !== 'reset')
            button(this, 360, 57, 422, 70, '保存失败 · 点击重试', () => this.saveProgress(), red, 24);
        if (this.networkLabel && !this.unsaved) {
            p.box(360, 24, 460, 40, ink, 8);
            p.text(this.networkLabel, 360, 24, 21, gold);
        }
        p.end();
    }
    get learningMerge() {
        return this.flow.learningMerge;
    }
}
