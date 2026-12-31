"""Measure decoded loop seams and an intentionally crowded combat mix."""
from array import array
from math import log10
from subprocess import check_output


def samples(name):
    return array('f', check_output(['ffmpeg', '-v', 'error', '-i',
        f'assets/resources/{name}.mp3', '-ar', '22050', '-ac', '1', '-f', 'f32le', '-']))


tracks = {k: samples(k) for k in ('musicHome', 'musicBattle', 'musicBoss', 'lakeWind')}
for name, data in tracks.items():
    jump = abs(data[0] - data[-1])
    print(name, len(data)/22050, 'seconds, boundary delta', round(jump, 5))
    assert jump < .08

mix = [x * .24 + tracks['lakeWind'][i % len(tracks['lakeWind'])] * .16
       for i, x in enumerate(tracks['musicBoss'])]
for name, interval, gain in [('strike', .15, .27), ('hit', .2, .45), ('skill', .8, .45),
                             ('merge', .6, .45), ('recruit', .4, .45), ('deploy', .3, .45)]:
    data = samples(name)
    for start in range(0, len(mix) - len(data), round(interval*22050)):
        for i, value in enumerate(data):
            mix[start+i] += value * gain
peak = max(map(abs, mix))
print('16s combat mix peak', round(20*log10(peak), 2), 'dBFS')
assert peak < 1
