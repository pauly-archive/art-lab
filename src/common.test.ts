import { describe, expect, it } from 'vitest';
import * as C from './common';

// 공통 기준본의 테스트(pauly-common.test.mjs)를 이 저장소의 Vitest 로 옮겼습니다.
const mem = (init: Record<string, string> = {}) => {
  const m = new Map(Object.entries(init));
  return {
    get length() { return m.size; },
    key: (i: number) => [...m.keys()][i] ?? null,
    getItem: (k: string) => (m.has(k) ? m.get(k)! : null),
    setItem: (k: string, v: string) => { m.set(k, String(v)); },
    removeItem: (k: string) => { m.delete(k); },
  };
};

describe('공통 모듈', () => {
  it('백업 파일 왕복과 거절', () => {
    const f = C.makeBackup('art-lab', { saved: [1], ':x': 1, __proto__x: 2 }, 'export', new Date('2026-12-25T00:00:00Z'));
    expect(C.backupFileName('art-lab', 'export', new Date('2026-12-25T00:00:00Z'))).toBe('art-lab-backup-2026-12-25.json');
    expect(C.backupFileName('art-lab', 'conflict-backup', new Date('2026-12-25T00:00:00Z'))).toBe('art-lab-conflict-backup-2026-12-25.json');
    const r = C.parseBackup(C.backupText(f), 'art-lab');
    expect(r.ok && !r.legacy && 'saved' in r.data && !(':x' in r.data)).toBe(true);
    expect(C.parseBackup(C.backupText(f), 'cooking-lab').ok).toBe(false);
    expect(C.parseBackup('{', 'art-lab').ok).toBe(false);
    expect(C.parseBackup(JSON.stringify({ ...f, version: 2 }), 'art-lab').ok).toBe(false);
    const old = C.parseBackup(JSON.stringify({ app: 'art-lab', data: { a: 1 } }), 'art-lab', (raw) => (raw.app === 'art-lab' ? (raw.data as Record<string, unknown>) : null));
    expect(old.ok && old.legacy && old.data.a === 1).toBe(true);
    expect(C.parseBackup(JSON.stringify({ hello: 1 }), 'art-lab').ok).toBe(false);
    const proto = C.parseBackup('{"format":"pauly-archive-backup","version":1,"app":"a","data":{"__proto__":{"x":1},"ok":1}}', 'a');
    expect(proto.ok && Object.keys(proto.data).join()).toBe('ok');
    expect(({} as Record<string, unknown>).x).toBeUndefined();
  });

  it('저장 공간 계산', () => {
    const s = mem({ 'art-lab:theme': 'light', 'great-scott-theme': 'dark', 'music-lab-progress': 'x', other: 'yy', 'certdeck:aice:v1': '{}' });
    const rows = C.storageUsage(s);
    const by = Object.fromEntries(rows.map((r) => [r.app, r]));
    expect(by['art-lab'].bytes).toBe(('art-lab:theme'.length + 5) * 2);
    expect(by['great-scott-map'].keys).toBe(1);
    expect(by['music-lab'].keys).toBe(1);
    expect(by['기타'].keys).toBe(1);
    expect(C.totalBytes(rows)).toBe(rows.reduce((a, r) => a + r.bytes, 0));
    expect(C.formatBytes(1536)).toBe('1.5 KB');
    expect(C.formatBytes(1048576)).toBe('1.0 MB');
  });

  it('최근 문제 기록', () => {
    const s = mem();
    const log = C.createStatusLog('art-lab:status-log', s);
    log.add('sync', '실패', 1000); log.add('sync', '실패', 2000); log.add('storage', '가득 참', 3000);
    expect(log.list().length).toBe(2);
    expect(log.list()[0].kind).toBe('storage');
    for (let i = 0; i < 30; i++) log.add('sync', 'e' + i, 10_000 + i * 70_000);
    expect(log.list().length).toBe(C.MAX_STATUS_EVENTS);
    const full = { getItem: () => null, setItem: () => { throw new Error('QuotaExceededError'); }, removeItem: () => {} };
    const l2 = C.createStatusLog('k', full); l2.add('storage', 'x'); expect(l2.list().length).toBe(1);
    log.clear(); expect(log.list().length).toBe(0);
    expect(C.minutesLeft(Date.now() / 1000 + 600)).toBe(10);
    expect(C.minutesLeft(1)).toBeNull();
  });
});
