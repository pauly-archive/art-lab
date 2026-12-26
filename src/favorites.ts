/**
 * 즐겨찾기 화면 도구: 두 곳의 즐겨찾기를 한 목록으로 모으고, 거르고, 정렬하고, 이름 붙인 모음을 다룹니다.
 * 저장 모양은 그대로 둡니다. 시카고 작품 검색 즐겨찾기(favorites)와 박물관 둘러보기 내 목록(public-museum-records)을 읽기만 하고
 * 새로 담는 항목에만 담은 시각 addedAt 을 더합니다. 모음은 계정 공간의 collections 키에 따로 둡니다.
 */
import { isArrayOf, isNum, isObj, isStr } from './store';
import { museumPath, type Saved } from './catalogue';
import { aicPath } from './aic';
import type { Fav } from './records';

/** 즐겨찾기 목록의 한 작품. 시카고 작품 검색 즐겨찾기는 둘러보기와 같은 키 aic-<번호> 를 씁니다 */
export interface Work {
  key: string;
  title: string;
  artist: string;
  date: string;
  museum: string;
  type: string;
  link: string;
  note: string;
  /** 시카고 작품 검색 즐겨찾기 번호. 없으면 둘러보기 내 목록에만 있습니다 */
  favId: number | null;
  /** 둘러보기 내 목록 항목 */
  saved: Saved | null;
  /** 담은 시각. 예전에 담은 항목은 없습니다 */
  addedAt: number | null;
  /** 담은 시각이 없는 예전 항목의 같은 목록 안 순서. 0 이 가장 최근입니다 */
  age: number;
  year: number | null;
}

const AIC_MUSEUM = '시카고 미술관';
const addedAtOf = (x: unknown) => (isObj(x) && isNum(x.addedAt) ? x.addedAt : null);

/** 두 곳의 즐겨찾기를 합칩니다. 같은 시카고 작품이 양쪽에 있으면 한 줄로 보여 줍니다 */
export function buildWorks(favs: Fav[], saved: Saved[]): Work[] {
  const works = new Map<string, Work>();
  saved.forEach((r, i) => {
    works.set(r.id, {
      key: r.id, title: r.title, artist: r.item.artist, date: r.item.date, museum: r.item.museum, type: r.item.type,
      // 전시 자료의 날짜는 전시 기간이라 제작 연도로 쓰지 않습니다
      link: museumPath(r.id), note: r.note, favId: null, saved: r, addedAt: addedAtOf(r), age: saved.length - 1 - i, year: r.item.type === '전시' ? null : parseYear(r.item.date),
    });
  });
  favs.forEach((f, i) => {
    const key = `aic-${f.id}`;
    const same = works.get(key);
    if (same) {
      same.favId = f.id;
      const at = addedAtOf(f);
      if (at !== null && (same.addedAt === null || at > same.addedAt)) same.addedAt = at;
      return;
    }
    works.set(key, {
      key, title: f.title, artist: f.artist, date: f.date, museum: AIC_MUSEUM, type: '작품',
      link: aicPath(f.id), note: '', favId: f.id, saved: null, addedAt: addedAtOf(f), age: i, year: parseYear(f.date),
    });
  });
  return [...works.values()];
}

/**
 * 제작 시기 글에서 처음 나오는 연도나 세기를 읽습니다. 세기와 "1800s" 같은 글은 그 기간의 가운데 해로 셉니다.
 * 예: "c. 1765" 1765, "1860–65" 1860, "1800s" 1850, "1860s" 1865, "9th century" 850, "500–300 BCE" -500, "18세기" 1750
 */
export function parseYear(date: string): number | null {
  const m = /(\d{1,4})(?:(s)(?![A-Za-z])|\s*(st|nd|rd|th)(?![A-Za-z])|\s*(세기))?/i.exec(date);
  if (!m) return null;
  const n = Number(m[1]);
  const decade = m[2] !== undefined;
  const century = m[3] !== undefined || m[4] !== undefined;
  if (n === 0 && !century) return null;
  const before = date.slice(0, m.index);
  const after = date.slice(m.index + m[0].length);
  // 숫자 뒤에서 처음 만나는 연대 표시(BCE, BC, CE, AD)가 기원전이면 음수입니다. "c." 처럼 E 가 없는 것은 연대 표시가 아닙니다.
  // 한국어는 숫자 바로 앞의 "기원전" 을 봅니다
  const marker = /(?:^|[^A-Za-z])(B\.?\s?C\.?(?:\s?E\.?)?|C\.?\s?E\.?|A\.?\s?D\.?)(?![A-Za-z])/i.exec(after)?.[1] ?? '';
  const bce = /^B/i.test(marker) || /기원전\s*$/.test(before);
  const year = century ? (n - 1) * 100 + 50 : decade ? n + (n % 100 === 0 ? 50 : n % 10 === 0 ? 5 : 0) : n;
  return bce ? -year : year;
}

export const NO_YEAR = '연도 정보 없음';
export const BCE = '기원전';

/** 시대 거르기에 쓰는 이름: "19세기", "기원전", "연도 정보 없음" */
export function eraOf(year: number | null): string {
  if (year === null) return NO_YEAR;
  if (year <= 0) return BCE;
  return `${Math.floor((year - 1) / 100) + 1}세기`;
}

/** 시대 이름을 시간 순서로 정렬합니다. 기원전이 먼저, 연도 정보 없음이 마지막입니다 */
export function eraRank(era: string): number {
  if (era === BCE) return 0;
  if (era === NO_YEAR) return 1000;
  return Number.parseInt(era, 10) || 999;
}

export const NO_ARTIST = '작가 정보 없음';
export const artistOf = (w: Work) => w.artist.trim() || NO_ARTIST;

export interface WorkFilter {
  museum: string;
  artist: string;
  era: string;
}

/** 빈 값은 거르지 않습니다 */
export function filterWorks(works: Work[], f: WorkFilter): Work[] {
  return works.filter((w) => (!f.museum || w.museum === f.museum) && (!f.artist || artistOf(w) === f.artist) && (!f.era || eraOf(w.year) === f.era));
}

export type WorkSort = 'added' | 'title' | 'year';
export const SORTS: { value: WorkSort; label: string }[] = [
  { value: 'added', label: '추가한 순서' },
  { value: 'title', label: '제목' },
  { value: 'year', label: '제작 연도' },
];

const byTitle = (a: Work, b: Work) => a.title.localeCompare(b.title, 'ko');

/**
 * added: 최근에 담은 것부터. 담은 시각이 없는 예전 항목은 그 뒤에 각 목록의 순서대로 둡니다.
 * 모음을 볼 때는 order(모음의 작품 키 순서)를 주면 그 모음에 최근에 넣은 것부터 둡니다.
 * title: 제목 가나다와 알파벳 순서. year: 오래된 것부터, 연도를 모르는 것은 마지막.
 */
export function sortWorks(works: Work[], sort: WorkSort, order?: string[]): Work[] {
  const list = [...works];
  if (sort === 'title') return list.sort(byTitle);
  if (sort === 'year') return list.sort((a, b) => (a.year ?? Infinity) - (b.year ?? Infinity) || byTitle(a, b));
  if (order) {
    const at = new Map(order.map((key, i) => [key, i]));
    return list.sort((a, b) => (at.get(b.key) ?? -1) - (at.get(a.key) ?? -1));
  }
  return list.sort((a, b) => {
    if (a.addedAt !== null || b.addedAt !== null) return (b.addedAt ?? -Infinity) - (a.addedAt ?? -Infinity);
    return a.age - b.age || Number(a.saved === null) - Number(b.saved === null);
  });
}

/** 거르기 칸의 선택지. 지금 즐겨찾기에 있는 값만 보여 줍니다 */
export function filterOptions(works: Work[]) {
  const uniq = (xs: string[]) => [...new Set(xs)];
  return {
    museums: uniq(works.map((w) => w.museum)).sort((a, b) => a.localeCompare(b, 'ko')),
    artists: uniq(works.map(artistOf)).sort((a, b) => Number(a === NO_ARTIST) - Number(b === NO_ARTIST) || a.localeCompare(b, 'ko')),
    eras: uniq(works.map((w) => eraOf(w.year))).sort((a, b) => eraRank(a) - eraRank(b)),
  };
}

/* ---------- 이름 붙인 모음 ---------- */

export interface Collection {
  id: string;
  name: string;
  /** 작품 키. 즐겨찾기 화면의 Work.key 와 같습니다 */
  items: string[];
  createdAt: number;
}

export const isCollection = (x: unknown): x is Collection =>
  isObj(x) && isStr(x.id) && isStr(x.name) && isArrayOf(isStr)(x.items) && isNum(x.createdAt);
export const isCollectionList = isArrayOf(isCollection);

export const NAME_MAX = 40;

/** 모음 이름을 확인합니다. 틀리면 이유를, 맞으면 null 을 돌려줍니다 */
export function checkName(list: Collection[], name: string, exceptId?: string): string | null {
  const n = name.trim();
  if (!n) return '모음 이름을 적어 주세요.';
  if (n.length > NAME_MAX) return `모음 이름은 ${NAME_MAX}자까지 적을 수 있습니다.`;
  if (list.some((c) => c.id !== exceptId && c.name.trim().toLowerCase() === n.toLowerCase())) return '같은 이름의 모음이 이미 있습니다.';
  return null;
}

export const addCollection = (list: Collection[], name: string, id: string, now = Date.now()): Collection[] => [
  ...list,
  { id, name: name.trim(), items: [], createdAt: now },
];
export const renameCollection = (list: Collection[], id: string, name: string) => list.map((c) => (c.id === id ? { ...c, name: name.trim() } : c));
export const deleteCollection = (list: Collection[], id: string) => list.filter((c) => c.id !== id);

/** 모음에 작품을 넣거나 뺍니다. 넣은 작품은 모음의 끝에 붙습니다 */
export function toggleInCollection(list: Collection[], id: string, key: string): Collection[] {
  return list.map((c) => (c.id !== id ? c : c.items.includes(key) ? { ...c, items: c.items.filter((k) => k !== key) } : { ...c, items: [...c.items, key] }));
}

/** 즐겨찾기에서 뺀 작품은 모든 모음에서도 뺍니다 */
export function removeEverywhere(list: Collection[], key: string): Collection[] {
  return list.some((c) => c.items.includes(key)) ? list.map((c) => ({ ...c, items: c.items.filter((k) => k !== key) })) : list;
}
