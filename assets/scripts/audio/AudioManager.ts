import { AudioClip, AudioSource, Node, resources } from 'cc';
import { Preferences } from '../core/Save';

const SOUNDS = ['click', 'select', 'swap', 'invalid', 'crumble', 'sand', 'infection', 'chain', 'release', 'land', 'region', 'win', 'music'] as const;
type Sound = typeof SOUNDS[number];
type Effect = Exclude<Sound, 'music'>;

const MIX: Record<Effect, { gain: number; gap: number }> = {
    click: { gain: .44, gap: 80 }, select: { gain: .32, gap: 95 },
    swap: { gain: .42, gap: 120 }, invalid: { gain: .39, gap: 180 },
    crumble: { gain: .48, gap: 205 }, chain: { gain: .34, gap: 240 },
    sand: { gain: .51, gap: 460 }, release: { gain: .40, gap: 420 },
    land: { gain: .32, gap: 320 }, infection: { gain: .38, gap: 250 },
    region: { gain: .46, gap: 570 }, win: { gain: .57, gap: 950 },
};

export class AudioManager {
    private readonly clips = new Map<Sound, AudioClip>();
    private readonly lastPlayed = new Map<Effect, number>();
    private readonly music: AudioSource;
    private readonly effects: AudioSource;
    private preferences: Preferences;
    private started = false;
    private suspended = false;
    private destroyed = false;

    constructor(parent: Node, preferences: Preferences) {
        this.preferences = preferences;
        const fx = new Node('音效');
        const music = new Node('音乐');
        parent.addChild(fx);
        parent.addChild(music);
        this.effects = fx.addComponent(AudioSource);
        this.music = music.addComponent(AudioSource);
        this.effects.playOnAwake = this.music.playOnAwake = false;
        this.music.loop = true;
        for (const sound of SOUNDS) resources.load('audio/' + sound, AudioClip, (err, clip) => {
            if (!err && !this.destroyed) this.clips.set(sound, clip);
        });
    }

    unlock(): void {
        this.started = true;
        this.refresh();
    }

    play(sound: Effect): void {
        const clip = this.clips.get(sound);
        if (this.destroyed || !this.started || !this.preferences.sound || this.suspended || !clip) return;
        const { gain, gap } = MIX[sound];
        const now = Date.now();
        if (now - (this.lastPlayed.get(sound) ?? -Infinity) < gap) return;
        this.lastPlayed.set(sound, now);
        this.effects.playOneShot(clip, this.preferences.volume * gain);
    }

    settings(preferences: Preferences): void { this.preferences = preferences; this.refresh(); }
    suspend(value: boolean): void { this.suspended = value; this.refresh(); }
    destroy(): void { this.destroyed = true; this.music.stop(); }

    private refresh(): void {
        this.music.volume = this.preferences.volume * .09;
        if (this.suspended || !this.preferences.music) {
            if (this.music.playing) this.music.pause();
            return;
        }
        const clip = this.clips.get('music');
        if (this.started && clip && !this.music.playing) {
            if (this.music.clip !== clip) this.music.clip = clip;
            this.music.play();
        }
    }
}
