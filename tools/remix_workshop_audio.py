"""Edit the backed-up prototype effects into softer workshop foley.

Inputs are existing recordings. Run from anywhere with Python 3; outputs
replace the runtime effects while preserving their Cocos resource names.
"""
from array import array
from math import cos, exp, pi, sin
from pathlib import Path
import wave

ROOT = Path(__file__).resolve().parents[1]
SOURCE = ROOT / 'art/source/audio'
OUTPUT = ROOT / 'assets/resources/audio'


def read(name):
    with wave.open(str(SOURCE / (name + '.wav')), 'rb') as file:
        assert file.getparams()[:3] == (1, 2, 22050)
        return [x / 32768 for x in array('h', file.readframes(file.getnframes()))]


RATE = 22050


def notch(samples, hz, strength=1):
    angle = 2 * pi * hz / RATE
    alpha = sin(angle) / 13
    middle = -2 * cos(angle)
    x1 = x2 = y1 = y2 = 0
    result = []
    for x in samples:
        y = (x + middle*x1 + x2 - middle*y1 - (1-alpha)*y2) / (1+alpha)
        result.append(x + (y-x)*strength)
        x2, x1, y2, y1 = x1, x, y1, y
    return result


def lowpass(samples, hz):
    weight = 1 - exp(-2 * pi * hz / RATE)
    running = 0
    result = []
    for x in samples:
        running += (x-running)*weight
        result.append(running)
    return result


def band(samples, lower, upper):
    remove = lowpass(samples, lower)
    return lowpass([a-b for a,b in zip(samples,remove)], upper)


def stretch(samples, factor, seconds):
    result = []
    for i in range(round(seconds*RATE)):
        at = i / factor
        base = int(at)
        if base + 1 >= len(samples):
            result.append(0.)
        else:
            blend = at-base
            result.append(samples[base]*(1-blend) + samples[base+1]*blend)
    return result


def grit(name, tones):
    samples = read(name)
    for tone in tones:
        samples = notch(notch(samples,tone),tone*2.01)
    return band(samples, 540, 4100)


def write(name, samples, peak, attack=.016, tail=.070):
    length = len(samples)
    def envelope(i):
        position = min(1, i / (attack*RATE), (length-1-i) / (tail*RATE))
        return .5 - .5*cos(pi*position)

    shaped = [sample*envelope(i) for i,sample in enumerate(samples)]
    gain = peak / max(max(abs(x) for x in shaped), 1e-6)
    with wave.open(str(OUTPUT / (name+'.wav')), 'wb') as file:
        file.setparams((1,2,RATE,0,'NONE','not compressed'))
        file.writeframes(array('h',(round(s*gain*32767) for s in shaped)).tobytes())


def layer(*parts):
    """Overlap edits of the original game clips with short click-free edges."""
    length = max(round(delay*RATE) + len(clip) for delay, clip, gain in parts)
    result = [0.] * length
    for delay, clip, gain in parts:
        start = round(delay*RATE)
        for i, sample in enumerate(clip):
            fade = min(1, i/(RATE*.006), (len(clip)-1-i)/(RATE*.032))
            result[start+i] += sample * gain * fade
    return result


for name, tones, factor, duration, peak in (
    ('click',(680,),1.52,.13,.17), ('select',(784,),1.55,.12,.14),
    ('swap',(494,659),1.37,.20,.17), ('invalid',(330,262),1.38,.20,.16),
):
    original = read(name)
    for tone in tones:
        original = notch(notch(original,tone,.82),tone*2.01,.88)
    write(name,stretch(band(original,160,1550),factor,duration),peak,.012,.073)

# Use the sustained middle of the original ceramic cue. Discard the hard
# transient and the entire percussion layer on matches and cascades.
ceramic = lowpass(lowpass(read('region'), 950), 1100)
for name, speed in [('crumble',1.52), ('chain',1.37), ('chain2',1.24),
                    ('chain3',1.14)]:
    length = .29
    write(name, stretch(ceramic[int(.036*RATE):], speed, length), .145, .068, length*.65)

# Crossfade short pieces of the quiet tail to make a continuous brush sound.
grain = lowpass(grit('sand',(294,)), 1650)[int(.108*RATE):]


# Special tiles reuse the quiet body of the ceramic and brushed sand takes.
# Normalize layers separately, so the sand detail survives on phone speakers.
def soft_part(source, speed, length, fade_in, fade_out):
    clip = stretch(source, speed, length)
    peak = max(max(map(abs,clip)), .00001)
    return [x/peak * (.5-.5*cos(pi*min(1,i/(RATE*fade_in),(len(clip)-1-i)/(RATE*fade_out))))
            for i,x in enumerate(clip)]


def ring(speed):
    return soft_part(ceramic[int(.044*RATE):],speed,.34,.048,.23)


def swish(speed):
    return soft_part(grain,speed,.32,.10,.16)


def accent(name, *parts):
    mix = lowpass(layer(*parts), 1850)
    write(name, mix, .155, .038, .105)


accent('special', (0,ring(1.48),.82), (.097,ring(1.17),.65))
accent('clear-row', (0,swish(1.24),1), (.045,ring(1.42),.57), (.088,swish(1.08),.6))
accent('clear-column', (0,ring(1.14),.74), (.055,swish(1.56),.84), (.104,ring(1.72),.73))
accent('clear-cross', (0,swish(1.35),.72), (0,ring(1.55),.86), (.08,ring(1.04),.72),
       (.134,swish(1.13),.52))
accent('clear-burst', (0,ring(2.05),1), (.028,swish(1.91),.66), (.096,ring(1.73),.4))
accent('clear-rainbow', (0,ring(1.57),.83), (.064,ring(1.32),.72), (.14,ring(1.06),.61),
       (.196,swish(1.54),.35))

for name, speed, peak in [('sand',1.51,.083), ('release',1.24,.104), ('land',1.8,.055)]:
    brush = stretch(grain,speed,.31)
    soft = layer((0,brush[::-1],1),(.24,brush,.85))
    write(name,soft,peak,.19,.23)

for name, factor, duration, cutoff, peak in (
    ('infection',1.36,.23,1170,.18), ('region',1.32,.57,1530,.26), ('win',1.31,1.13,1660,.32),
):
    main = stretch(lowpass(read(name),cutoff),factor,duration)
    if name == 'win':
        main = layer((0,main,1),(.083,lowpass(main,950),.17),(.162,lowpass(main,720),.09))
    write(name,main,peak*.82,.055,.18)
