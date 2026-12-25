import { beforeEach, describe, expect, it } from 'vitest';
import { isArrayOf, isReserved, isStr, load, records, save } from './store';

describe('저장 도구', () => {
  beforeEach(() => localStorage.clear());
  it('저장한 값을 다시 읽고, 모양이 틀리면 기본값을 돌려줍니다', () => {
    save('list', ['a', 'b']);
    expect(load('list', [], isArrayOf(isStr))).toEqual(['a', 'b']);
    save('list', [1, 2]);
    expect(load('list', ['x'], isArrayOf(isStr))).toEqual(['x']);
  });
  it('이 브라우저 전용 키는 기록으로 읽지 않습니다', () => {
    save('a', { n: 1 });
    localStorage.setItem('art-lab:theme', '"dark"');
    localStorage.setItem('art-lab:active-owner', '12345');
    localStorage.setItem('art-lab:conflict-backup', '{}');
    // 로그인한 동안 비로그인 공간을 읽어도 계정 ID 키는 섞이지 않습니다
    expect(records(null)).toEqual({ a: { n: 1 } });
    for (const k of ['theme', 'cloud', 'sync-meta', 'conflict-backup', 'active-owner', '__proto__', '', 'account:x:a']) expect(isReserved(k)).toBe(true);
    expect(isReserved('favorites')).toBe(false);
  });
});
