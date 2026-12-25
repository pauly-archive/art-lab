import { isObj, isStr } from './store';
import { isCommonsCopy, type CommonsCopy } from './commons';

export interface MuseumItem {
  id: string; museum: string; title: string; artist: string; date: string; image: string; url: string; type: string;
  imageLarge?: string; imageLicense?: string; imageCheckedAt?: string; commons?: CommonsCopy;
}

export const isItem = (v: unknown): v is MuseumItem => isObj(v)
  && ['id','museum','title','artist','date','image','url','type'].every(k => isStr(v[k]))
  && ['imageLarge','imageLicense','imageCheckedAt'].every(k => v[k] === undefined || isStr(v[k]))
  && (v.commons === undefined || isCommonsCopy(v.commons));

/** 박물관 둘러보기 내 목록. addedAt 은 담은 시각이며 예전에 담은 항목에는 없습니다 */
export type Saved = { id: string; title: string; note: string; item: MuseumItem; addedAt?: number };
export const isSaved = (v: unknown): v is Saved => isObj(v) && isStr(v.id) && isStr(v.title) && isStr(v.note) && isItem(v.item);

const imagePaths: Record<string, { host: string; path: RegExp }> = {
  nmk: { host: 'www.museum.go.kr', path: /^\/relic_image\// },
  met: { host: 'images.metmuseum.org', path: /^\/CRDImages\// },
  aic: { host: 'www.artic.edu', path: /^\/iiif\/2\/[\w-]+\/full\/(?:400|843),\/0\/default\.jpg$/ },
  cma: { host: 'openaccess-cdn.clevelandart.org', path: /^\/.+\.(?:jpg|jpeg|png)$/i },
};

function sourceImage(id: string, value: string): string {
  const prefix = id.split('-')[0]!;
  const source = imagePaths[prefix];
  if (!source || !/^(nmk|met|aic|cma)-\d+$/.test(id) || !value) return '';
  try {
    const url = new URL(value);
    return url.protocol === 'https:' && url.hostname === source.host && !url.port
      && !url.username && !url.password && source.path.test(url.pathname) ? url.href : '';
  } catch { return ''; }
}

/** Current official catalogue only. NMK requires the item-level open license. */
export function artworkImage(item: MuseumItem, large = false): string {
  if (item.id.startsWith('nmk-') && item.imageLicense !== 'KOGL-1') return '';
  const thumb = sourceImage(item.id, item.image);
  if (!thumb) return '';
  if (item.id.startsWith('aic-') && isCommonsCopy(item.commons)) return item.commons.image;
  if (!large) return thumb;
  if (item.id.startsWith('aic-')) return thumb.replace('/full/400,/', '/full/843,/');
  return sourceImage(item.id, item.imageLarge ?? '') || thumb;
}

export function imageCredit(item: MuseumItem): string {
  return item.id.startsWith('nmk-') ? '출처: 국립중앙박물관, 공공누리 제1유형' : item.id.startsWith('aic-') && isCommonsCopy(item.commons) ? '소장: 시카고 미술관, Wikimedia Commons 공개 도메인' : `출처: ${item.museum}, 공개 도메인 CC0`;
}

export function currentSavedItems(items: MuseumItem[], saved: Saved[]): MuseumItem[] {
  const byId = new Map(items.map(x => [x.id, x]));
  // Preserve the local record even if the public catalogue temporarily fails, but don't use stale image permissions.
  return saved.map(x => byId.get(x.id) ?? { ...x.item, image: '', imageLarge: '', imageLicense: '', commons:undefined });
}

export function filterCatalogue(items: MuseumItem[], museum: string, kind: string, query: string, onlyImages: boolean): MuseumItem[] {
  const text = query.trim().toLowerCase();
  return items.filter(x => (museum === '전체' || x.museum === museum)
    && (kind === '전체' || kind === '내 목록' || kind === x.type)
    && (!onlyImages || !!artworkImage(x))
    && (x.title+' '+x.artist+' '+x.museum+' '+x.date).toLowerCase().includes(text))
    .sort((a,b) => Number(!!artworkImage(b)) - Number(!!artworkImage(a)));
}

/** 박물관 둘러보기 내 목록의 상세 주소 */
export const museumPath = (id: string) => '/museum/' + encodeURIComponent(id);

/** 감상을 적은 내 목록 항목만, 담은 순서의 최근 것부터 */
export function museumNotes(saved: Saved[]): Saved[] {
  return saved.filter(r => r.note.trim()).reverse();
}
