"""Build exact, visible polygon subsets for Mix / Mail. Run from repository root."""
import json
from math import floor, cos, pi
from pathlib import Path

base = Path('dist/assets/geoquest/editorial/globe')
dest = base / 'capital-regions'
dest.mkdir(parents=True, exist_ok=True)
countries = json.loads((base / 'geographic.json').read_bytes())['countries']


def region(name, west, east, north, south):
    visible = []
    for code, _, _, _, _, areas, *_ in countries:
        hits = []
        for bounds, path, *_ in areas:
            x1, y1, x2, y2 = bounds
            shift = 360 * floor((west + east - x1 - x2) / 720 + .5)
            if x1 + shift < east and x2 + shift > west and y1 < north and y2 > south:
                hits.append([bounds, path])
        if hits:
            visible.append([code, None, None, None, None, hits])
    contents = json.dumps({'countries': visible}, separators=(',', ':'))
    (dest / (name + '.json')).write_text(contents + '\n')


# Keep in sync with cityPanel and contextMap in mix-mail-v12.js.
for city in json.loads((base / 'countries.json').read_bytes()):
    lat, lon, radius = city['lat'], city['lon'], 6.3
    if city['id'] == 'mne':
        lat, lon, radius = 42.58, 19.27, 3.12
    width = radius * (720 / 390) / max(.38, cos(city['lat'] * pi / 180))
    region(city['id'], lon - width, lon + width, min(90, lat + radius), max(-90, lat - radius))
region('inset-irl', -14.5, 3.65, 56.7, 50.65)
region('inset-lca', -89, -56.22, 25.5, 10.26)
