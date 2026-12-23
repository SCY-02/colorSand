import { AudioClip, AudioSource, Node, resources } from 'cc';
import { Preferences } from '../core/Save';

const SOUNDS = ['click', 'select', 'swap', 'invalid', 'crumble', 'sand', 'infection', 'chain', 'release', 'region', 'win', 'music'] as const;
type Sound = typeof SOUNDS[number];

export class AudioManager {
    private readonly clips = new Map<Sound, AudioClip>();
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

    play(sound: Exclude<Sound, 'music'>): void {
        const clip = this.clips.get(sound);
        if (this.started && this.preferences.sound && !this.suspended && clip) {
            this.effects.playOneShot(clip, this.preferences.volume * .74);
        }
    }

    settings(preferences: Preferences): void { this.preferences = preferences; this.refresh(); }
    suspend(value: boolean): void { this.suspended = value; this.refresh(); }
    destroy(): void { this.destroyed = true; this.music.stop(); }

    private refresh(): void {
        this.music.volume = this.preferences.volume * .26;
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
