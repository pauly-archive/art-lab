import { describe, expect, it } from 'vitest';
import {
  addCollection, buildWorks, checkName, deleteCollection, eraOf, filterOptions, filterWorks, isCollectionList, parseYear,
  removeEverywhere, renameCollection, sortWorks, toggleInCollection, NO_ARTIST, NO_YEAR, type Collection,
} from './favorites';
import { checkRecords } from './records';
import type { MuseumItem, Saved } from './catalogue';
import type { Fav } from './records';

const item = (id: string, over: Partial<MuseumItem> = {}): MuseumItem => ({ id, museum: '메트로폴리탄 미술관', title: id, artist: 'Vincent van Gogh', date: '1889', image: '', url: 'https://example.test/' + id, type: '작품', ...over });
const saved = (id: string, over: Partial<MuseumItem> = {}, extra: Record<string, unknown> = {}): Saved => ({ id, title: over.title ?? id, note: '', item: item(id, over), ...extra });
const fav = (id: number, title: string, date = '1900', extra: Record<string, unknown> = {}): Fav => ({ id, title, artist: 'Claude Monet', date, image_id: 'img', ...extra });

describe('제작 시기 읽기', () => {
  it('자료에 실제로 나오는 모양을 읽습니다', () => {
    const cases: [string, number | null][] = [
      ['c. 1765', 1765], ['1889', 1889], ['1860–65', 1860], ['1300s', 1350], ['1860s', 1865], ['early 1800s', 1850], ['c. 1860s', 1865],
      ['9th century', 850], ['18th–19th century', 1750], ['late 18th century', 1750], ['1st century', 50],
      ['500–300 BCE', -500], ['c. 1000 BCE', -1000], ['100 BCE–100 CE', -100], ['1–100 CE', 1], ['500–c. 400 BCE', -500], ['300s BCE', -350],
      ['18세기', 1750], ['조선 18세기', 1750], ['기원전 3세기', -250], ['Joseon dynasty (1392–1910)', 1392],
      ['', null], ['n.d.', null], ['2026-12-18~2027-03-31', 2026],
    ];
    for (const [text, year] of cases) expect([text, parseYear(text)]).toEqual([text, year]);
  });
  it('세기와 기원전으로 시대를 나눕니다', () => {
    expect(eraOf(1765)).toBe('18세기');
    expect(eraOf(1850)).toBe('19세기');
    expect(eraOf(1800)).toBe('18세기');
    expect(eraOf(1801)).toBe('19세기');
    expect(eraOf(50)).toBe('1세기');
    expect(eraOf(-500)).toBe('기원전');
    expect(eraOf(null)).toBe(NO_YEAR);
  });
});

describe('즐겨찾기 목록', () => {
  const museum = [saved('met-1', { title: 'B 작품', date: '1889' }), saved('nmk-2', { museum: '국립중앙박물관', title: '가 항아리', artist: '', date: '' }, { addedAt: 2000 }), saved('aic-7', { museum: '시카고 미술관', title: 'Same', date: '1870s' })];
  const favs = [fav(9, 'A 작품', '1905', { addedAt: 1000 }), fav(7, 'Same', '1875'), fav(8, 'Old fav', 'c. 1600')];
  const works = buildWorks(favs, museum);

  it('두 곳을 합치고 같은 시카고 작품은 한 줄로 둡니다', () => {
    expect(works.map((w) => w.key).sort()).toEqual(['aic-7', 'aic-8', 'aic-9', 'met-1', 'nmk-2']);
    const same = works.find((w) => w.key === 'aic-7')!;
    expect(same.favId).toBe(7);
    expect(same.saved?.id).toBe('aic-7');
    expect(same.link).toBe('/museum/aic-7');
    expect(works.find((w) => w.key === 'aic-9')?.link).toBe('/a?id=9');
    expect(works.find((w) => w.key === 'aic-9')?.museum).toBe('시카고 미술관');
  });

  it('소장처와 작가와 시대로 거릅니다', () => {
    expect(filterWorks(works, { museum: '국립중앙박물관', artist: '', era: '' }).map((w) => w.key)).toEqual(['nmk-2']);
    expect(filterWorks(works, { museum: '', artist: NO_ARTIST, era: '' }).map((w) => w.key)).toEqual(['nmk-2']);
    expect(filterWorks(works, { museum: '', artist: 'Claude Monet', era: '' }).map((w) => w.key).sort()).toEqual(['aic-8', 'aic-9']);
    expect(filterWorks(works, { museum: '', artist: '', era: '19세기' }).map((w) => w.key).sort()).toEqual(['aic-7', 'met-1']);
    expect(filterWorks(works, { museum: '', artist: '', era: NO_YEAR }).map((w) => w.key)).toEqual(['nmk-2']);
    const options = filterOptions(works);
    expect(options.museums).toEqual(['국립중앙박물관', '메트로폴리탄 미술관', '시카고 미술관']);
    expect(options.artists.at(-1)).toBe(NO_ARTIST);
    expect(options.eras).toEqual(['16세기', '19세기', '20세기', NO_YEAR]);
  });

  it('추가한 순서와 제목과 제작 연도로 정렬합니다', () => {
    // 담은 시각이 있는 항목이 먼저 오고, 예전 항목은 각 목록의 최근 것부터 둡니다
    expect(sortWorks(works, 'added').map((w) => w.key)).toEqual(['nmk-2', 'aic-9', 'aic-7', 'met-1', 'aic-8']);
    // 한국어 정렬 규칙(ko)은 한글 제목을 먼저 둡니다
    expect(sortWorks(works, 'title').map((w) => w.title)).toEqual(['가 항아리', 'A 작품', 'B 작품', 'Old fav', 'Same']);
    expect(sortWorks(works, 'year').map((w) => w.key)).toEqual(['aic-8', 'aic-7', 'met-1', 'aic-9', 'nmk-2']);
    // 모음은 그 모음에 최근에 넣은 작품부터 둡니다
    expect(sortWorks(works.filter((w) => ['met-1', 'aic-8'].includes(w.key)), 'added', ['met-1', 'aic-8']).map((w) => w.key)).toEqual(['aic-8', 'met-1']);
  });
});

describe('이름 붙인 모음', () => {
  it('만들고 이름을 바꾸고 작품을 넣고 빼고 지웁니다', () => {
    let list: Collection[] = [];
    expect(checkName(list, '  ')).toBe('모음 이름을 적어 주세요.');
    expect(checkName(list, 'x'.repeat(41))).toContain('40자');
    list = addCollection(list, ' 인상주의 ', 'c1', 10);
    expect(list).toEqual([{ id: 'c1', name: '인상주의', items: [], createdAt: 10 }]);
    expect(checkName(list, '인상주의')).toBe('같은 이름의 모음이 이미 있습니다.');
    expect(checkName(list, '인상주의', 'c1')).toBeNull();
    list = addCollection(list, '풍경', 'c2', 20);
    list = renameCollection(list, 'c2', '풍경화');
    list = toggleInCollection(list, 'c1', 'met-1');
    list = toggleInCollection(list, 'c1', 'aic-7');
    list = toggleInCollection(list, 'c2', 'met-1');
    expect(list.map((c) => [c.name, c.items])).toEqual([['인상주의', ['met-1', 'aic-7']], ['풍경화', ['met-1']]]);
    list = toggleInCollection(list, 'c1', 'met-1');
    expect(list[0]?.items).toEqual(['aic-7']);
    list = removeEverywhere(list, 'met-1');
    expect(list[1]?.items).toEqual([]);
    list = deleteCollection(list, 'c1');
    expect(list.map((c) => c.id)).toEqual(['c2']);
  });

  it('모음은 동기화 기록으로 검사하고 틀린 항목은 버립니다', () => {
    const good = { id: 'c1', name: '모음', items: ['met-1'], createdAt: 1 };
    expect(isCollectionList([good])).toBe(true);
    expect(isCollectionList([{ ...good, items: [1] }])).toBe(false);
    expect(checkRecords({ collections: [good, { id: 'c2' }] })).toEqual({ data: { collections: [good] }, dropped: 1 });
  });

  it('예전 기록은 그대로 읽습니다', () => {
    // 담은 시각이 없는 예전 즐겨찾기와 내 목록도 목록에 나옵니다
    const old = buildWorks([fav(1, 'x')], [saved('met-5')]);
    expect(old.map((w) => [w.key, w.addedAt])).toEqual([['met-5', null], ['aic-1', null]]);
  });

  it('전시 자료의 날짜는 제작 연도로 보지 않습니다', () => {
    const [exhibition] = buildWorks([], [saved('cma-exhi-1', { type: '전시', date: '2027-10-24~2028-02-06' })]);
    expect(exhibition?.year).toBeNull();
    expect(eraOf(exhibition!.year)).toBe(NO_YEAR);
  });
});
