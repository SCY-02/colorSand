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


def dust(name, source, factor, duration, peak, attack, tail):
    write(name, stretch(source,factor,duration),peak,attack,tail)


for name, tones, factor, duration, peak in (
    ('click',(680,),1.52,.13,.17), ('select',(784,),1.55,.12,.14),
    ('swap',(494,659),1.37,.20,.17), ('invalid',(330,262),1.38,.20,.16),
):
    original = read(name)
    for tone in tones:
        original = notch(notch(original,tone,.82),tone*2.01,.88)
    write(name,stretch(band(original,160,1350),factor,duration),peak,.019,.087)

crumb = lowpass(grit('crumble',(220,165)),1650)
sand = lowpass(grit('sand',(294,)),1900)
release = lowpass(grit('release',(440,523,659)),1650)
dust('crumble',crumb,1.40,.28,.24,.036,.148)
dust('chain',crumb,1.54,.28,.21,.045,.17)
dust('sand',sand,2.02,.56,.25,.095,.22)
dust('release',release,1.61,.50,.20,.080,.22)
impact = stretch(band(crumb,410,1050),1.21,.20)
write('land',impact,.16,.038,.13)

for name, factor, duration, cutoff, peak in (
    ('infection',1.53,.20,1080,.17), ('region',1.47,.51,1260,.22), ('win',1.44,.92,1420,.27),
):
    write(name,stretch(lowpass(read(name),cutoff),factor,duration),peak,.045,.20)
