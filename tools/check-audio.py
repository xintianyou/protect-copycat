"""Measure decoded loop seams and an intentionally crowded combat mix."""
from array import array
from math import log10
from subprocess import check_output


def samples(name):
    return array('f', check_output(['ffmpeg', '-v', 'error', '-i',
        f'assets/resources/{name}.mp3', '-ar', '22050', '-ac', '1', '-f', 'f32le', '-']))


durations = {'musicHome': 16, 'musicBattle': 96, 'musicBoss': 32, 'lakeWind': 8}
tracks = {k: samples(k) for k in durations}
for name, data in tracks.items():
    jump = abs(data[0] - data[-1])
    print(name, len(data)/22050, 'seconds, boundary delta', round(jump, 5))
    assert len(data) == durations[name] * 22050
    assert jump < .08

effects = [(samples(name), round(interval * 22050), gain)
           for name, interval, gain in [('strike', .15, .27), ('hit', .2, .45), ('skill', .8, .45),
                                       ('merge', .6, .45), ('recruit', .4, .45), ('deploy', .3, .45)]]
wind = tracks['lakeWind']
for name in ('musicBattle', 'musicBoss'):
    mix = array('f', (x * .24 + wind[i % len(wind)] * .16 for i, x in enumerate(tracks[name])))
    for data, interval, gain in effects:
        for start in range(0, len(mix), interval):
            for i, value in enumerate(data[:len(mix) - start]):
                mix[start+i] += value * gain
    peak = max(map(abs, mix))
    print(name, 'combat mix peak', round(20*log10(peak), 2), 'dBFS')
    assert peak < 1
