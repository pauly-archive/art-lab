import { act } from 'react';
import { createRoot } from 'react-dom/client';
import { MemoryRouter } from 'react-router-dom';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { StoragePage } from './StoragePage';
import { statusLog, STATUS_LOG_KEY } from './status';
import { records, save, selectOwner } from './store';
import { connect, disconnect, LOCAL_ONLY, readClaims } from './sync';

let host: HTMLDivElement;
let root: ReturnType<typeof createRoot>;
const b64 = (o: unknown) => btoa(JSON.stringify(o)).replace(/=+$/, '').replace(/\+/g, '-').replace(/\//g, '_');
const jwt = (id: string, exp: number) => `h.${b64({ exp, email: id + '@example.com', name: id, sub: id })}.s`;

beforeEach(() => {
  Object.assign(globalThis, { IS_REACT_ACT_ENVIRONMENT: true });
  disconnect();
  selectOwner(null);
  localStorage.clear();
  sessionStorage.clear();
  statusLog.clear();
  host = document.createElement('div');
  document.body.appendChild(host);
  root = createRoot(host);
});
afterEach(async () => {
  await act(async () => root.unmount());
  host.remove();
  vi.restoreAllMocks();
  vi.unstubAllGlobals();
  localStorage.clear();
});
const show = () => act(async () => root.render(<MemoryRouter><StoragePage /></MemoryRouter>));
const rowOf = (name: string) => [...host.querySelectorAll('tbody tr')].find((tr) => tr.querySelector('th')?.textContent?.startsWith(name));

describe('저장 상태 화면', () => {
  it('같은 주소의 앱별 사용량과 합계와 5 MiB 대비 비율을 보여 줍니다', async () => {
    localStorage.setItem('art-lab:favorites', '[]');
    localStorage.setItem('music-lab:progress', 'x'.repeat(100));
    localStorage.setItem('great-scott-theme', 'dark');
    localStorage.setItem('other', 'yy');
    await show();
    expect(host.querySelector('h1')?.textContent).toBe('저장 상태');
    expect(rowOf('art-lab')?.textContent).toContain('(이 앱)');
    expect(rowOf('art-lab')?.textContent).toContain(`${('art-lab:favorites'.length + 2) * 2} B`);
    expect(rowOf('music-lab')?.textContent).toContain(`${('music-lab:progress'.length + 100) * 2} B`);
    expect(rowOf('great-scott-map')?.querySelectorAll('td')[0]?.textContent).toBe('1');
    expect(rowOf('기타')?.querySelectorAll('td')[0]?.textContent).toBe('1');
    expect(host.querySelector('tfoot')?.textContent).toContain('4');
    expect(host.textContent).toContain('약 5 MiB 의 0.1% 미만');
    expect(host.textContent).toContain('같은 주소의 앱들이 브라우저 저장 공간을 함께 씁니다. 보통 주소마다 약 5 MiB 입니다.');
  });

  it('최근 문제를 보여 주고 비우기로 지웁니다', async () => {
    statusLog.add('sync', '서버에 연결하지 못했습니다.');
    statusLog.add('import', 'a.json: 다른 앱의 백업 파일입니다. (travel-lab)');
    await show();
    const items = [...host.querySelectorAll('li')].map((li) => li.textContent);
    expect(items[0]).toContain('가져오기');
    expect(items[1]).toContain('동기화');
    expect(localStorage.getItem(STATUS_LOG_KEY)).not.toBeNull();
    const clear = [...host.querySelectorAll('button')].find((b) => b.textContent === '비우기')!;
    await act(async () => clear.click());
    expect(host.textContent).toContain('최근에 기록된 문제가 없습니다.');
    expect(localStorage.getItem(STATUS_LOG_KEY)).toBeNull();
  });

  it('최근 문제 기록은 동기화와 백업에 넣지 않습니다', () => {
    save('favorites', []);
    statusLog.add('storage', '가득 참');
    expect(LOCAL_ONLY.has('status-log')).toBe(true);
    expect(Object.keys(records())).toEqual(['favorites']);
  });

  it('저장 공간이 가득 차거나 읽지 못해도 화면이 깨지지 않습니다', async () => {
    vi.spyOn(Storage.prototype, 'setItem').mockImplementation(() => { throw new DOMException('가득 참', 'QuotaExceededError'); });
    expect(() => statusLog.add('storage', '브라우저 저장 공간이 부족합니다.')).not.toThrow();
    await show();
    expect(host.textContent).toContain('브라우저 저장 공간이 부족합니다.');
    expect(host.querySelector('table')).not.toBeNull();
    await act(async () => root.unmount());
    root = createRoot(host);
    // 사이트 저장을 막은 브라우저처럼 저장 공간에 손대면 오류가 납니다
    const blocked = () => { throw new DOMException('막힘', 'SecurityError'); };
    vi.stubGlobal('localStorage', { get length() { return blocked(); }, key: blocked, getItem: blocked, setItem: blocked, removeItem: blocked, clear: blocked });
    await show();
    expect(host.querySelector('h1')?.textContent).toBe('저장 상태');
    expect(host.textContent).toContain('저장 공간을 읽지 못했습니다');
  });

  it('로그인하면 남은 시간과 지금 동기화 버튼을 보여 주고 아니면 로그인 링크를 보여 줍니다', async () => {
    await show();
    expect(host.textContent).toContain('로그인하지 않음');
    expect([...host.querySelectorAll('a')].some((a) => a.textContent === '로그인')).toBe(true);
    expect([...host.querySelectorAll('button')].some((b) => b.textContent === '지금 동기화')).toBe(false);
    const token = jwt('a', Math.floor(Date.now() / 1000) + 30 * 60);
    expect(readClaims(token).email).toBe('a@example.com');
    const fake = (async (url: RequestInfo | URL) => (String(url).endsWith('/me') ? Response.json({ data: { userId: 'a' } }) : new Response('{}', { status: 404 }))) as unknown as typeof fetch;
    const fetcher = (async (url: RequestInfo | URL, init?: RequestInit) => (init?.method === 'PUT' ? Response.json({ data: { version: 1 } }) : fake(url, init))) as typeof fetch;
    await act(async () => { await connect(token, fetcher); });
    expect(host.textContent).toContain('a@example.com');
    expect(host.textContent).toMatch(/로그인 남은 시간\s*(29|30)분/);
    expect([...host.querySelectorAll('button')].some((b) => b.textContent === '지금 동기화')).toBe(true);
  });
});
