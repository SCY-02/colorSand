import { Game, game, sys, view } from 'cc';
import { Insets, NO_INSETS } from '../core/Layout';
import { StoragePort } from '../core/Save';

export type ServiceResult<T = undefined> = { status: 'success'; value?: T } | { status: 'unavailable' | 'failed' };
type Rect = { left: number; right: number; top: number; bottom: number };
interface MiniGame {
    getWindowInfo?: () => { windowWidth: number; windowHeight: number; safeArea?: Rect };
    getMenuButtonBoundingClientRect?: () => Rect;
    vibrateShort?: (options: { type: 'light' }) => void;
    shareAppMessage?: (options: { title: string }) => void;
}

export interface Platform {
    storage: StoragePort;
    safeInsets(width: number, height: number): Insets;
    lifecycle(background: () => void, foreground: () => void): () => void;
    vibrate(): void;
    login(): Promise<ServiceResult<string>>;
    share(title: string): ServiceResult;
    rewardedAd(): Promise<ServiceResult>;
    loadCloud(): Promise<ServiceResult<string>>;
    saveCloud(serialized: string): Promise<ServiceResult>;
}

export function createPlatform(): Platform {
    const wx = (globalThis as typeof globalThis & { wx?: MiniGame }).wx;
    const unavailable = async () => ({ status: 'unavailable' as const });
    return {
        storage: {
            getItem: key => sys.localStorage.getItem(key),
            setItem: (key, value) => sys.localStorage.setItem(key, value),
        },
        safeInsets(width, height) {
            try {
                const info = wx?.getWindowInfo?.();
                if (!info || !info.windowWidth || !info.windowHeight) {
                    const safe = sys.getSafeAreaRect(false);
                    const visible = view.getVisibleOrigin();
                    const x = safe.x - visible.x, y = safe.y - visible.y;
                    return { left: Math.max(0, x), bottom: Math.max(0, y),
                        right: Math.max(0, width - x - safe.width), top: Math.max(0, height - y - safe.height) };
                }
                const area = info.safeArea;
                const capsule = wx?.getMenuButtonBoundingClientRect?.();
                const sx = width / info.windowWidth, sy = height / info.windowHeight;
                return {
                    top: Math.max(0, area?.top ?? 0, capsule?.bottom ?? 0) * sy,
                    bottom: Math.max(0, info.windowHeight - (area?.bottom ?? info.windowHeight)) * sy,
                    left: Math.max(0, area?.left ?? 0) * sx,
                    right: Math.max(0, info.windowWidth - (area?.right ?? info.windowWidth)) * sx,
                };
            } catch { return NO_INSETS; }
        },
        lifecycle(background, foreground) {
            game.on(Game.EVENT_HIDE, background);
            game.on(Game.EVENT_SHOW, foreground);
            return () => {
                game.off(Game.EVENT_HIDE, background);
                game.off(Game.EVENT_SHOW, foreground);
            };
        },
        vibrate() {
            try { wx?.vibrateShort?.({ type: 'light' }); } catch { /* Unsupported by this device. */ }
        },
        login: unavailable,
        share(title) {
            if (!wx?.shareAppMessage) return { status: 'unavailable' };
            try {
                wx.shareAppMessage({ title });
                // The API provides no share-completion callback.
                return { status: 'success' };
            } catch { return { status: 'failed' }; }
        },
        rewardedAd: unavailable,
        loadCloud: unavailable,
        saveCloud: unavailable,
    };
}
