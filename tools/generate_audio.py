"""Generate the original ColorSand prototype's local mono PCM audio."""
from pathlib import Path
from math import exp, pi, sin
from random import Random
from struct import pack
import wave

ROOT = Path(__file__).resolve().parents[1] / "assets/resources/audio"
RATE = 22050
ROOT.mkdir(parents=True, exist_ok=True)


def write(name, seconds, notes, grit=0.0):
    rng = Random(128 + len(name))
    out = bytearray()
    for i in range(int(seconds * RATE)):
        t = i / RATE
        value = 0
        for onset, hz, gain, decay in notes:
            d = t - onset
            if 0 <= d < decay * 7:
                env = min(1, d * 170) * exp(-d / decay)
                value += gain * env * (sin(2*pi*hz*d) + .14*sin(2*pi*hz*2.01*d))
        value += rng.uniform(-1, 1) * grit * min(1, t*140) * exp(-t / (seconds*.22))
        value *= min(1, (seconds - t)*24)
        out.extend(pack("<h", int(max(-1, min(1, value)) * 32000)))
    with wave.open(str(ROOT / (name + ".wav")), "wb") as file:
        file.setparams((1, 2, RATE, 0, "NONE", "not compressed"))
        file.writeframes(out)


def phrase(name, seconds, hz, grit=0):
    write(name, seconds, [(i*.074, pitch, .24, seconds*.16) for i, pitch in enumerate(hz)], grit)


phrase("click", .13, [680], .035)
phrase("select", .16, [784], .025)
phrase("swap", .25, [494, 659], .035)
phrase("invalid", .30, [330, 262], .03)
phrase("crumble", .30, [220, 165], .23)
phrase("sand", .39, [294], .18)
phrase("infection", .36, [523, 622, 698], .07)
phrase("chain", .32, [659, 880, 988])
phrase("release", .55, [440, 523, 659], .13)
phrase("region", .56, [523, 659, 784, 1047])
phrase("win", 1.15, [392, 523, 659, 784, 1047])

music = []
for bar, chord in enumerate(((262, 330, 392, 494), (220, 262, 330, 392), (175, 220, 262, 330), (196, 247, 294, 392))):
    for beat, idx in enumerate((0, 2, 1, 3, 2, 1)):
        music.append((bar * 3 + beat * .43, chord[idx], .22 if beat == 0 else .12, .31))
    music.append((bar * 3, chord[0] / 2, .10, .56))
write("music", 12, music)
