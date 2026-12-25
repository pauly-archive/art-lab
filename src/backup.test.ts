import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { APP, PREFIX, records, save, selectOwner } from './store';
import { conflictBackupFile, exportBackup, importBackup, preserve, readBackup } from './backup';
import { backupText, makeBackup } from './common';
import { checkRecords, describeRecords, RECORDS } from './records';
import type { MuseumItem } from './catalogue';

const fav = (id: number) => ({ id, title: `작품 ${id}`, artist: '작가', date: '1900', image_id: '' });
const entry = { id: 'e1', artId: 1, artTitle: '작품 1', date: '2026-12-25', text: '좋았습니다' };
const item: MuseumItem = { id: 'met-1', museum: '메트로폴리탄 미술관', title: 'A', artist: 'B', date: '1889', image: '', url: 'https://www.metmuseum.org/art/collection/search/1', type: '작품' };
const saved = { id: 'met-1', title: 'A', note: '', item };

describe('기록 파일', () => {
  beforeEach(() => { selectOwner(null); localStorage.clear(); });
  afterEach(() => { vi.restoreAllMocks(); });

  it('내보낸 파일을 다시 읽으면 같은 기록이 됩니다', () => {
    save('favorites', [fav(1), fav(2)]); save('journal', [entry]); save('quiz-score', { right: 3, total: 5 }); save('public-museum-records', [saved]);
    localStorage.setItem(PREFIX + 'theme', '"dark"');
    const before = records();
    const file = exportBackup(new Date('2026-12-25T01:00:00Z'));
    expect(file).toEqual({ format: 'pauly-archive-backup', version: 1, app: APP, kind: 'export', exportedAt: '2026-12-25T01:00:00.000Z', data: before });
    expect(Object.keys(file.data).sort()).toEqual(['favorites', 'journal', 'public-museum-records', 'quiz-score']);
    const read = readBackup(backupText(file));
    expect(read).toMatchObject({ ok: true, dropped: 0, legacy: false, exportedAt: '2026-12-25T01:00:00.000Z' });
    localStorage.clear();
    if (read.ok) importBackup(read.data);
    expect(records()).toEqual(before);
  });

  it('다른 앱, 다른 버전, 깨진 JSON 은 이유와 함께 거절합니다', () => {
    const other = makeBackup('cooking-lab', { favorites: [fav(1)] });
    expect(readBackup(backupText(other))).toEqual({ ok: false, error: '다른 앱의 백업 파일입니다. (cooking-lab)' });
    expect(readBackup(JSON.stringify({ ...makeBackup(APP, { favorites: [] }), version: 2 }))).toEqual({ ok: false, error: '지원하지 않는 백업 버전입니다. (2)' });
    expect(readBackup('{')).toEqual({ ok: false, error: 'JSON 파일이 아닙니다.' });
    expect(readBackup('[1]')).toEqual({ ok: false, error: '백업 파일 모양이 아닙니다.' });
    expect(readBackup(JSON.stringify({ app: 'cooking-lab', data: { favorites: [fav(1)] } }))).toEqual({ ok: false, error: '이 앱의 백업 파일이 아닙니다.' });
    expect(readBackup(backupText(makeBackup(APP, {})))).toEqual({ ok: false, error: '파일에 가져올 기록이 없습니다.' });
  });

  it('예전 내보내기 파일과 예전 충돌 백업도 읽습니다', () => {
    // 예전 바닥글 내보내기(art-lab-YYYY-MM-DD.json)와 충돌 백업(sync-backup.json)의 모양입니다
    const old = { app: APP, exportedAt: '2026-12-20T00:00:00.000Z', data: { favorites: [fav(7)], theme: 'dark', cloud: { enabled: true }, 'account:x:favorites': [fav(8)] } };
    const read = readBackup(JSON.stringify(old));
    expect(read).toEqual({ ok: true, data: { favorites: [fav(7)] }, dropped: 0, legacy: true, exportedAt: '2026-12-20T00:00:00.000Z' });
    localStorage.setItem(PREFIX + 'conflict-backup', JSON.stringify({ app: APP, exportedAt: '2026-12-21T00:00:00.000Z', data: { journal: [entry] } }));
    expect(conflictBackupFile()).toEqual({ format: 'pauly-archive-backup', version: 1, app: APP, kind: 'conflict-backup', exportedAt: '2026-12-21T00:00:00.000Z', data: { journal: [entry] } });
  });

  it('객체 원형을 건드리는 키와 모양이 틀린 값을 거르고 버린 수를 셉니다', () => {
    const text = `{"format":"pauly-archive-backup","version":1,"app":"art-lab","kind":"export","exportedAt":"2026-12-25T00:00:00.000Z","data":{"__proto__":{"polluted":1},"constructor":[1],"prototype":1,"favorites":[${JSON.stringify(fav(1))},{"id":"x"}],"journal":"글","unknown":1,"quiz-score":{"right":1,"total":2}}}`;
    const read = readBackup(text);
    expect(read).toMatchObject({ ok: true, dropped: 3, data: { favorites: [fav(1)], 'quiz-score': { right: 1, total: 2 } } });
    expect(read.ok && Object.keys(read.data).sort()).toEqual(['favorites', 'quiz-score']);
    expect(({} as Record<string, unknown>).polluted).toBeUndefined();
    if (read.ok) importBackup(read.data);
    expect(localStorage.getItem(PREFIX + '__proto__')).toBeNull();
    expect(Object.keys(checkRecords({ toString: 1, hasOwnProperty: [] }).data)).toEqual([]);
    expect(checkRecords({ toString: 1 }).dropped).toBe(1);
  });

  it('가져오기 전에 지금 기록을 충돌 사본으로 남기고 키 단위로 합칩니다', () => {
    save('favorites', [fav(1)]); save('quiz-score', { right: 1, total: 1 });
    const before = records();
    importBackup({ favorites: [fav(2)], journal: [entry] });
    expect(records()).toEqual({ favorites: [fav(2)], journal: [entry], 'quiz-score': { right: 1, total: 1 } });
    expect(conflictBackupFile()).toMatchObject({ app: APP, kind: 'conflict-backup', data: before });
  });

  it('충돌 사본은 계정 공간마다 따로 둡니다', () => {
    selectOwner('a'); preserve({ favorites: [fav(1)] });
    selectOwner('b'); expect(conflictBackupFile()).toBeNull();
    selectOwner('a'); expect(conflictBackupFile()?.data).toEqual({ favorites: [fav(1)] });
    expect(localStorage.getItem(PREFIX + 'account:a:conflict-backup')).not.toBeNull();
  });

  it('저장 공간이 가득 차면 가져오지 않고 지금 기록을 그대로 둡니다', () => {
    save('favorites', [fav(1)]);
    const before = records();
    vi.spyOn(Storage.prototype, 'setItem').mockImplementation(() => { throw new DOMException('가득 참', 'QuotaExceededError'); });
    expect(() => importBackup({ favorites: [fav(2)] })).toThrow();
    vi.restoreAllMocks();
    expect(records()).toEqual(before);
  });

  it('기록 이름을 화면용으로 적습니다', () => {
    expect(describeRecords({ favorites: [fav(1), fav(2)], 'quiz-score': { right: 0, total: 0 } })).toBe('시카고 작품 즐겨찾기 2개, 퀴즈 점수');
    expect(describeRecords({})).toBe('기록 없음');
  });
});

describe('기록 키 목록', () => {
  const sources = import.meta.glob<string>(['./*.tsx', '!./*.test.tsx'], { query: '?raw', import: 'default', eager: true });
  it('화면이 저장하는 계정 기록 키를 모두 검사합니다', () => {
    const keys = Object.values(sources).flatMap((src) => [...src.matchAll(/useStored(?:<[^>]*>)?\(\s*'([^']+)'/g)].map((m) => m[1]));
    expect(keys.length).toBeGreaterThan(0);
    for (const k of new Set(keys)) expect(Object.keys(RECORDS)).toContain(k);
  });
});
