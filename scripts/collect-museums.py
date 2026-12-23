"""Public catalog snapshot. Never copies copyrighted exhibition images or descriptions."""
import datetime as dt
import html
import json
import re
import subprocess
import time
from html.parser import HTMLParser
from urllib.parse import urlsplit
from pathlib import Path
from urllib.parse import urljoin, urlencode

OUT = Path(__file__).resolve().parents[1] / 'public' / 'data'
OUT.mkdir(parents=True, exist_ok=True)
NMK_EXHI = 'https://www.museum.go.kr/MUSEUM/contents/M0202010000.do?menuId=current'
NMK_ART = 'https://www.museum.go.kr/MUSEUM/contents/M0502000000.do'
MET_API = 'https://collectionapi.metmuseum.org/public/collection/v1/objects/'
# A fixed selection of object identifiers; metadata and rights are checked from the official API.
MET_IDS = [436535, 437127, 436532, 437133, 437135, 437329, 436524, 437984, 436105, 436121, 436529, 437112, 437891, 436946, 437261, 438002]
AIC_API = 'https://api.artic.edu/api/v1'
AIC_IDS = [27992, 80607, 14586, 16568, 111442, 20684, 81539, 111628, 16571, 14620, 14655, 111448]
def get(url, retries=1):
    return subprocess.check_output(['curl','-fsSL','--retry',str(retries),'--max-time','20','-A','Art Lab public catalogue (https://github.com/pauly-archive/art-lab)',url], text=True)
def clean(s):
    return ' '.join(html.unescape(re.sub(r'<[^>]+>', '', s)).split())
def output(name, items):
    if not items:
        raise ValueError('empty source')
    target = OUT / (name + '.json')
    if target.exists() and not name.endswith('-exhibitions'):
        old = json.loads(target.read_text()).get('items', [])
        merged = {v['id']:v for v in old}
        for v in items:
            previous = merged.get(v['id'], {})
            if name == 'nmk-collection':
                v = {**v, **{k:previous[k] for k in ('image','imageLarge','imageLicense','imageCheckedAt','imageAttemptedAt') if k in previous}}
            merged[v['id']] = v
        items = list(merged.values())
    target.write_text(json.dumps({'updatedAt':dt.datetime.now(dt.timezone.utc).isoformat(),'items':items}, ensure_ascii=False, indent=2)+'\n')
    print(f'{name}: {len(items)}')
class NoNewItems(Exception):
    """Collected successfully but every eligible record is already in the snapshot."""
def old_count(name):
    path = OUT / (name + '.json')
    return len(json.loads(path.read_text()).get('items', [])) if path.exists() else 0

def nmk_collection():
    raw = get(NMK_ART)
    # Continue through the official collection listing on each successful daily batch.
    start = max(12, (old_count('nmk-collection') // 12) * 12)
    for offset in range(start, start + 60, 12):
        try:
            time.sleep(1)
            raw += get(NMK_ART + "?" + urlencode({"searchId":"search", "startCount":offset,"pageSize":12,"collectionViewCount":12}))
        except Exception as e: print("NMK page",offset,str(e)[:100])
    seen = set(); items=[]
    for url, text in re.findall(r'<a\s+href="([^"]*relicId=\d+[^"]*)"[^>]*>(.*?)</a>',raw,re.S):
        title = clean(text)
        id = re.search(r'relicId=(\d+)',url).group(1)
        if not title or id in seen or len(title)>250: continue
        seen.add(id)
        items.append({'id':'nmk-'+id,'museum':'국립중앙박물관','title':title,'artist':'','date':'','image':'','url':urljoin(NMK_ART,html.unescape(url)), 'type':'소장품'})
    return items
# Only the actual collection gallery and item-level KOGL 1 notice may authorize an image.
def nmk_image_url(value):
    u = urlsplit(urljoin(NMK_ART, value or ''))
    if u.scheme != 'https' or u.netloc != 'www.museum.go.kr' or not u.path.startswith('/relic_image/'):
        return ''
    if u.query or u.fragment or not re.fullmatch(r'/relic_image/[\w./-]+\.(?:jpg|jpeg|png)', u.path, re.I):
        return ''
    if '..' in u.path.split('/'):
        return ''
    return 'https://www.museum.go.kr' + re.sub(r'/+', '/', u.path)

class CollectionImages(HTMLParser):
    def __init__(self):
        super().__init__(convert_charrefs=True)
        self.divs = []
        self.full = []
        self.thumbs = []
        self.kogl1 = False
        self.kogl_link = False

    def handle_starttag(self, tag, attrs):
        a = dict(attrs)
        if tag == 'div':
            self.divs.append(set((a.get('class') or '').split()))
        in_class = lambda c: any(c in d for d in self.divs)
        if tag == 'img':
            image = nmk_image_url(a.get('src'))
            if image and in_class('gallery-top'): self.full.append(image)
            if image and in_class('gallery-thumbs'): self.thumbs.append(image)
            if in_class('codeCopyright') and '공공누리 1유형' in (a.get('alt') or '') and 'new-img-opentype01' in (a.get('class') or '').split():
                self.kogl1 = True
        if tag == 'a' and in_class('codeCopyright') and a.get('href') == 'https://www.kogl.or.kr/info/licenseType1.do':
            self.kogl_link = True

    def handle_endtag(self, tag):
        if tag == 'div' and self.divs: self.divs.pop()

def approved_nmk_images(raw):
    parser = CollectionImages()
    parser.feed(raw)
    if not (parser.kogl1 and parser.kogl_link and parser.full):
        return {}
    return {'image': parser.thumbs[0] if parser.thumbs else parser.full[0], 'imageLarge': parser.full[0], 'imageLicense': 'KOGL-1'}

def verified_nmk_detail(item, raw):
    # Confirm the returned page identifies this exact relic, not a listing or error page.
    if not re.fullmatch(r'nmk-\d+', item['id']):
        raise ValueError('invalid relic identifier')
    if 'outveiw-tit' not in raw or not re.search(r'(?m)^\s*var\s+relSrcId\s*=\s*'+item['id'][4:]+r'\s*;', raw):
        raise ValueError('collection detail identifier not confirmed')
    return approved_nmk_images(raw)

def nmk_images(limit=72):
    # Refresh a bounded number of old and new collection records per daily run.
    # Requests are paced; a temporary network failure cannot erase an approved image.
    target = OUT / 'nmk-collection.json'
    data = json.loads(target.read_text())
    items = data['items']
    checked = 0
    changed = False
    failures = 0
    for item in sorted(items, key=lambda x: x.get('imageAttemptedAt', x.get('imageCheckedAt', ''))):
        if checked >= limit: break
        try:
            u = urlsplit(item['url'])
            if u.scheme != 'https' or u.netloc != 'www.museum.go.kr' or u.path != urlsplit(NMK_ART).path:
                continue
            if not re.fullmatch(r'nmk-\d+', item['id']): continue
            # Only the official detail page for the same collection identifier.
            url = NMK_ART + '?' + urlencode({'schM':'view', 'searchId':'search', 'relicId':item['id'][4:]})
            raw = get(url, retries=0)
            approved = verified_nmk_detail(item, raw)
            failures = 0
            # A response with a changed or absent license does not authorize display.
            item.update({'image':'', 'imageLarge':'', 'imageLicense':'', **approved,
                         'imageCheckedAt':dt.datetime.now(dt.timezone.utc).isoformat()})
        except Exception as e:
            print('NMK image', item['id'], str(e)[:120])
            failures += 1
        item['imageAttemptedAt'] = dt.datetime.now(dt.timezone.utc).isoformat()
        changed = True
        checked += 1
        if failures >= 2:
            print('::warning::NMK image collection paused after two consecutive errors')
            break
        time.sleep(1)
    if changed:
        data['updatedAt'] = dt.datetime.now(dt.timezone.utc).isoformat()
        target.write_text(json.dumps(data, ensure_ascii=False, indent=2)+'\n')
    print(f'NMK image checks: {checked}; approved: {sum(bool(x.get("image")) for x in items)}')

def nmk_exhibitions():
    raw=get(NMK_EXHI); items=[]
    p=r'<a\s+href="([^"]*exhiSpThemId=\d+[^"]*)"[^>]*>\s*<strong>(.*?)</strong>\s*</a>\s*<ul[^>]*>\s*<li>\s*<strong>기간</strong>\s*<p>(.*?)</p>\s*</li>\s*<li>\s*<strong>장소</strong>\s*<p>(.*?)</p>'
    for url,title,date,place in re.findall(p,raw,re.S):
        id=re.search(r'exhiSpThemId=(\d+)',url).group(1)
        items.append({'id':'nmk-exhi-'+id,'museum':'국립중앙박물관','title':clean(title),'artist':clean(place),'date':clean(date),'image':'','url':urljoin(NMK_EXHI,html.unescape(url)), 'type':'전시'})
    return items
MET_SEARCH = 'https://collectionapi.metmuseum.org/public/collection/v1.1/search?'
# v1 search was retired on 2026-10-01; v1.1 is paginated with offset and limit.
MET_QUERIES = [
    {'q': 'Korea', 'departmentId': 6, 'hasImages': 'true'},
    {'q': '*', 'isHighlight': 'true', 'hasImages': 'true'},
]
def met_ids(params, limit):
    ids = []
    for offset in range(0, limit, 100):
        batch = json.loads(get(MET_SEARCH + urlencode({**params, 'offset': offset, 'limit': 100}))).get('objectIDs') or []
        ids.extend(batch)
        if len(batch) < 100: break
        time.sleep(1)
    return ids[:limit]
def met():
    items = []
    found = [i for q in MET_QUERIES for i in met_ids(q, 200)]
    if not found:
        raise ValueError('MET search returned no objects')
    ids = list(dict.fromkeys(MET_IDS + found))
    done = {x['id'] for x in json.loads((OUT / 'met.json').read_text()).get('items', [])} if (OUT / 'met.json').exists() else set()
    for id in ids:
        if 'met-' + str(id) in done: continue
        try:
            obj = json.loads(get(MET_API + str(id)))
            if obj.get('isPublicDomain') and obj.get('primaryImageSmall') and obj.get('objectURL'):
                kind = '한국 작품' if obj.get('culture') == 'Korea' or 'Korea' in (obj.get('country') or '') else '작품'
                items.append({'id': 'met-' + str(id), 'museum': '메트로폴리탄 미술관', 'title': obj['title'], 'artist': obj.get('artistDisplayName', ''), 'date': obj.get('objectDate', ''), 'image': obj['primaryImageSmall'], 'url': obj['objectURL'], 'type': kind})
        except Exception as e: print('Met', id, str(e)[:100])
        time.sleep(0.3)
    if not items and done:
        # Only new records are fetched, so an empty batch with a snapshot means nothing new.
        raise NoNewItems(f'새 항목 없음, 기존 {len(done)}개 유지')
    return items
def aic():
    items = []
    # Only public-domain records; images stay on the museum's IIIF server.
    for page in range(1, 4):
        params = urlencode({'q': 'painting', 'page': page, 'limit': 100, 'fields': 'id,title,artist_title,date_display,image_id,is_public_domain', 'query[term][is_public_domain]': 'true'})
        objs = json.loads(get(AIC_API + '/artworks/search?' + params)).get('data', [])
        for obj in objs:
            if obj.get('is_public_domain') and obj.get('image_id'):
                items.append({'id': 'aic-' + str(obj['id']), 'museum': '시카고 미술관', 'title': obj['title'], 'artist': obj.get('artist_title') or '', 'date': obj.get('date_display') or '', 'image': 'https://www.artic.edu/iiif/2/' + obj['image_id'] + '/full/400,/0/default.jpg', 'url': 'https://www.artic.edu/artworks/' + str(obj['id']), 'type': '작품'})
        time.sleep(1)
    return items
def cma():
    base = 'https://openaccess-api.clevelandart.org/api/artworks/?'
    objs = []
    start = old_count('cma')
    for skip in range(start, start + 500, 100):
        try:
            batch = json.loads(get(base + urlencode({'limit': 100, 'skip': skip, 'cc0': 1, 'has_image': 1}))).get('data', [])
        except Exception as e:
            print('CMA page', skip, str(e)[:100])
            break
        objs.extend(batch)
        if len(batch) < 100: break
        time.sleep(1)
    items=[]
    for obj in objs:
        image=(obj.get('images') or {}).get('web') or {}
        if obj.get('share_license_status') != 'CC0' or not image.get('url'): continue
        creators=', '.join(c.get('description','') for c in (obj.get('creators') or []) if c.get('description'))
        items.append({'id':'cma-'+str(obj['id']),'museum':'클리블랜드 미술관','title':obj['title'],'artist':creators,'date':obj.get('creation_date') or '', 'image':image['url'],'url':obj.get('url') or 'https://www.clevelandart.org/art/'+str(obj['accession_number']), 'type':'작품'})
    return items
def cma_exhibitions():
    objs=json.loads(get('https://openaccess-api.clevelandart.org/api/exhibitions/?limit=30&orderby=-opening_date&is_cma=1')).get('data',[])
    today=dt.datetime.now(dt.timezone.utc).date().isoformat()
    items=[]
    for obj in objs:
        start=(obj.get('opening_date') or '')[:10]
        end=(obj.get('closing_date') or '')[:10]
        if not start or not end or end < today: continue
        items.append({'id':'cma-exhi-'+str(obj['id']),'museum':'클리블랜드 미술관','title':obj['title'],'artist':obj.get('organizer') or '','date':start+'~'+end,'image':'','url':'https://openaccess-api.clevelandart.org/api/exhibitions/'+str(obj['id']),'type':'전시'})
    return items
if __name__ == '__main__':
    import sys
    sources={'nmk-collection':nmk_collection,'nmk-exhibitions':nmk_exhibitions,'met':met,'aic':aic,'cma':cma,'cma-exhibitions':cma_exhibitions}
    for name, fn in sources.items():
        if len(sys.argv)>1 and name not in sys.argv[1:]: continue
        try: output(name,fn())
        except NoNewItems as e: print(f'{name}: {e}')
        except Exception as e: print(f'::warning::{name} 수집 실패: 기존 스냅샷 유지 ({str(e)[:180]})')

    if len(sys.argv) == 1 or 'nmk-collection' in sys.argv[1:] or 'nmk-images' in sys.argv[1:]:
        try: nmk_images(72)
        except Exception as e: print(f'::warning::NMK image refresh failed: {str(e)[:150]}')
