"""Rebuild original Liangshan cues from the project root with Python and ffmpeg."""
import math
import random
import struct
import subprocess
from pathlib import Path

RATE = 22050


def encode(name, samples):
    pcm = struct.pack('<%dh' % len(samples), *samples)
    subprocess.run([
        'ffmpeg', '-loglevel', 'error', '-y', '-f', 's16le', '-ar', str(RATE), '-ac', '1',
        '-i', '-', '-b:a', '48k', str(Path('assets/resources') / (name + '.mp3'))
    ], input=pcm, check=True)


def chime(tones, length):
    for f in tones:
        for i in range(length):
            p = math.pi * 2 * i * f / RATE
            yield int((math.sin(p) + math.sin(p * 2) * .27) * min(1, i / 60) * (1 - i / length)**1.4 * 9300)


def impact(seconds, pitch, drop, noise):
    # Falling pitch plus a short, seeded noise transient for the stick attack.
    rng = random.Random(3)
    for i in range(int(seconds * RATE)):
        t = i / RATE
        phase = math.tau * (pitch * t + drop * (1 - math.exp(-55 * t)) / 55)
        body = math.sin(phase) + .22 * math.sin(phase * 2.7)
        click = noise * rng.uniform(-1, 1) * math.exp(-180 * t)
        yield int(10500 * (body + click) * min(1, i / 24) * (1 - t / seconds)**2)


for name, tones in {
    'pick': [550, 800], 'merge': [523, 659, 784, 1046],
    'win': [392, 523, 659, 784, 1046, 1046], 'loss': [330, 294, 196, 165], 'hit': [150, 80]
}.items():
    encode(name, list(chime(tones, 1300 if name in ('pick', 'hit') else 2600)))

encode('recruit', list(chime([440, 660, 880], 1550)))
encode('deploy', list(impact(.11, 320, 260, .32)))
encode('strike', list(impact(.085, 175, 650, 1.1)))
encode('drum', list(impact(.15, 115, 120, .4)) + list(impact(.34, 85, 150, .5)))

# AUDIO-01. Soft lake wind, filtered noise with slow gusts.
rng = random.Random(713)
wind = []
low = high = 0
for i in range(8 * RATE):
    x = rng.uniform(-1, 1)
    low += .14 * (x - low)
    high += .035 * (x - high)
    wind.append(int((low - high) * (4200 + 1300 * math.sin(math.tau * i / (4 * RATE)))))
encode('lakeWind', wind)
encode('skill', list(impact(.09, 430, 450, .7)) + list(chime([880, 1320], 2750)))

# Rotate the loop so its file boundary lies within a continuous phrase.
for scene, length in [('home', 16), ('battle', 16), ('boss', 16)]:
    wav, = (Path('docs/audio/01') / scene).glob('*.wav')
    subprocess.run(['ffmpeg', '-loglevel', 'error', '-y', '-i', str(wav),
        '-filter_complex', f'[0:a]asplit[a][b];[a]atrim=start=2,asetpts=PTS-STARTPTS[c];'
        f'[b]atrim=end=2[d];[c][d]acrossfade=d={18-length}:c1=qsin:c2=qsin,'
        'loudnorm=I=-17:TP=-3:LRA=8', '-ac','1','-ar','22050','-b:a','48k',
        f'assets/resources/music{scene.title()}.mp3'], check=True)
