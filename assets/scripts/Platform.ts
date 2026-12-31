import { game, Game, sys } from 'cc';
import type { Store } from './Progress';
interface Wx {
    onAudioInterruptionBegin?(fn: () => void): void;
    offAudioInterruptionBegin?(fn: () => void): void;
    onAudioInterruptionEnd?(fn: () => void): void;
    offAudioInterruptionEnd?(fn: () => void): void;
    getWindowInfo(): {
        windowWidth: number;
        windowHeight: number;
        safeArea?: { top: number; bottom: number };
    };
    getMenuButtonBoundingClientRect(): { bottom: number };
    getStorageSync(k: string): string;
    setStorageSync(k: string, v: string): void;
}
declare const wx: Wx | undefined;
export const storage: Store =
    typeof wx === 'undefined'
        ? sys.localStorage
        : {
              getItem: (k) => wx!.getStorageSync(k),
              setItem: (k, v) => wx!.setStorageSync(k, v),
          };
export function insets(height: number) {
    let top = 0,
        bottom = 0;
    if (typeof wx !== 'undefined') {
        const info = wx.getWindowInfo?.(),
            cap = wx.getMenuButtonBoundingClientRect?.();
        if (info?.windowHeight) {
            const factor = height / info.windowHeight;
            top = Math.max(info.safeArea?.top || 0, cap?.bottom || 0) * factor + 8;
            bottom = Math.max(32, info.windowHeight - (info.safeArea?.bottom || info.windowHeight)) * factor;
        }
    }
    return { top, bottom };
}
export function lifecycle(hide: () => void, show: () => void, interrupt: (active: boolean) => void) {
    const api = typeof wx === 'undefined' ? undefined : wx;
    const begin = () => interrupt(true),
        end = () => interrupt(false);
    api?.onAudioInterruptionBegin?.(begin);
    api?.onAudioInterruptionEnd?.(end);
    game.on(Game.EVENT_HIDE, hide);
    game.on(Game.EVENT_SHOW, show);
    return () => {
        api?.offAudioInterruptionBegin?.(begin);
        api?.offAudioInterruptionEnd?.(end);
        game.off(Game.EVENT_HIDE, hide);
        game.off(Game.EVENT_SHOW, show);
    };
}
