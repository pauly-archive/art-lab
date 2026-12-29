"""Build a separate CC0 index. Pass a cache directory with batch0 ... batch1900 for offline replay."""
import json, re, sys, time
from pathlib import Path
from urllib.request import urlopen

root = Path(__file__).resolve().parents[1]
def ids(name):
    return {x['id'] for x in json.loads((root / f'public/data/{name}.json').read_text())['items']}

works, events = ids('cma'), ids('cma-exhibitions')
guides, related = {}, {}
for skip in range(0, 2000, 100):
    if len(sys.argv) > 1:
        payload = json.loads((Path(sys.argv[1]) / f'batch{skip}').read_text())
    else:
        time.sleep(1)
        with urlopen(f'https://openaccess-api.clevelandart.org/api/artworks/?limit=100&skip={skip}&cc0=1&has_image=1', timeout=30) as response:
            payload = json.load(response)
    for x in payload['data']:
        if x.get('share_license_status') != 'CC0':
            continue
        key = 'cma-' + str(x['id'])
        if key in works:
            guides[key] = dict(material=x.get('technique') or '', culture=', '.join(x.get('culture') or []),
                               size=(x.get('measurements') or '').split(' (')[0].split(';')[0])
        for event in (x.get('exhibitions') or {}).get('current') or []:
            e = 'cma-exhi-' + str(event['id'])
            acc = x['accession_number']
            image = ((x.get('images') or {}).get('web') or {}).get('url') or ''
            if e not in events or not re.fullmatch(r'[a-zA-Z0-9.-]+', acc) or not image.startswith('https://openaccess-cdn.clevelandart.org/'):
                continue
            rows = related.setdefault(e, [])
            if len(rows) < 3 and not any(row['id']==key for row in rows):
                rows.append(dict(id=key, title=x['title'], image=image, url='https://www.clevelandart.org/art/'+acc,
                                 type='작품', museum='클리블랜드 미술관', date=x.get('creation_date') or '', artist=x.get('creators', [{}])[0].get('description') if x.get('creators') else '', imageLicense='CC0'))
if not guides or not related:
    raise ValueError('수집 결과를 확인해야 합니다.')
print(len(guides),len(related),sum(map(len,related.values())))
(root/'src/cmaGuide.json').write_text(json.dumps(dict(guides=guides,related=related), ensure_ascii=False, indent=2)+'\n')
