import { AudioClip, AudioSource, Node, resources } from 'cc';
import { Preferences } from '../core/Save';
import type { Special } from '../core/Board';
import type { Round } from '../core/Game';

const CLEAR_ORDER: readonly Special[] = ['rainbow', 'cross', 'burst', 'row', 'column'];
const CLEAR_SOUND = {
    row: 'clear-row', column: 'clear-column', cross: 'clear-cross',
    burst: 'clear-burst', rainbow: 'clear-rainbow',
} as const;

const SOUNDS = ['click', 'select', 'swap', 'invalid', 'crumble', 'sand', 'infection',
    'chain', 'chain2', 'chain3', 'special', ...Object.values(CLEAR_SOUND), 'release', 'land', 'region', 'win', 'music'] as const;
type Sound = typeof SOUNDS[number];
type Effect = Exclude<Sound, 'music'>;

const MIX: Record<Effect, { gain: number; gap: number }> = {
    click: { gain: .44, gap: 80 }, select: { gain: .32, gap: 95 },
    swap: { gain: .42, gap: 120 }, invalid: { gain: .39, gap: 180 },
    crumble: { gain: .51, gap: 205 }, chain: { gain: .51, gap: 240 },
    chain2: { gain: .54, gap: 240 }, chain3: { gain: .55, gap: 240 },
    special: { gain: .48, gap: 290 },
    'clear-row': { gain: .50, gap: 280 }, 'clear-column': { gain: .50, gap: 280 },
    'clear-cross': { gain: .49, gap: 320 }, 'clear-burst': { gain: .50, gap: 280 },
    'clear-rainbow': { gain: .48, gap: 350 },
    sand: { gain: .42, gap: 460 }, release: { gain: .44, gap: 420 },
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
            if (err || this.destroyed) return;
            this.clips.set(sound, clip);
            if (sound === 'music') this.refresh();
        });
    }

    unlock(): void {
        this.started = true;
        this.refresh();
    }

    match(wave: number, round?: Round): void {
        // One cue per wave. A triggered tile takes priority over a new creation.
        const hits = new Set(round?.resolution.removed.map(at => round.before[at].special));
        const kind = hits.has('row') && hits.has('column') && !hits.has('rainbow')
            ? 'cross' : CLEAR_ORDER.find(key => hits.has(key));
        if (kind) this.play(CLEAR_SOUND[kind]);
        else if (round?.resolution.creations.length) this.play('special');
        else if (!wave) this.play('crumble');
        else if (wave === 1) this.play('chain');
        else this.play(wave % 2 === 0 ? 'chain2' : 'chain3');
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
