import { act } from 'react';
import { createRoot } from 'react-dom/client';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { BackupControls } from './BackupControls';
import { conflictBackupFile } from './backup';
import { APP, records, save, selectOwner } from './store';

const fav = (id: number) => ({ id, title: `작품 ${id}`, artist: '작가', date: '1900', image_id: '' });
let host: HTMLDivElement;
let root: ReturnType<typeof createRoot>;

beforeEach(async () => {
  Object.assign(globalThis, { IS_REACT_ACT_ENVIRONMENT: true });
  selectOwner(null);
  localStorage.clear();
  host = document.createElement('div');
  document.body.appendChild(host);
  root = createRoot(host);
  await act(async () => root.render(<BackupControls />));
});
afterEach(async () => {
  await act(async () => root.unmount());
  host.remove();
  vi.restoreAllMocks();
  localStorage.clear();
});

async function choose(text: string, name = 'old.json') {
  const input = host.querySelector<HTMLInputElement>('input[type=file]')!;
  Object.defineProperty(input, 'files', { configurable: true, value: [new File([text], name, { type: 'application/json' })] });
  await act(async () => { input.dispatchEvent(new Event('change', { bubbles: true })); });
  await act(async () => {});
}

describe('기록 가져오기 화면', () => {
  it('확인 창에서 바뀌는 내용과 충돌 사본을 알리고 가져옵니다', async () => {
    save('favorites', [fav(1)]);
    const confirm = vi.spyOn(window, 'confirm').mockReturnValue(true);
    await choose(JSON.stringify({ app: APP, exportedAt: '2026-12-20T00:00:00.000Z', data: { favorites: [fav(2), { bad: 1 }] } }));
    const asked = confirm.mock.calls[0]?.[0] ?? '';
    expect(asked).toContain('시카고 작품 즐겨찾기 1개');
    expect(asked).toContain('같은 항목은 파일 내용으로 바뀌고');
    expect(asked).toContain('충돌 사본');
    expect(asked).toContain('모양이 맞지 않는 1개');
    expect(records()).toEqual({ favorites: [fav(2)] });
    expect(conflictBackupFile()?.data).toEqual({ favorites: [fav(1)] });
    expect(host.querySelector('[role=status]')?.textContent).toContain('가져왔습니다');
    expect(host.textContent).toContain('충돌 사본 내려받기');
  });

  it('취소하면 기록을 바꾸지 않고, 다른 앱 파일은 이유를 보여 줍니다', async () => {
    save('favorites', [fav(1)]);
    vi.spyOn(window, 'confirm').mockReturnValue(false);
    await choose(JSON.stringify({ format: 'pauly-archive-backup', version: 1, app: APP, kind: 'export', exportedAt: '2026-12-25T00:00:00.000Z', data: { favorites: [fav(3)] } }));
    expect(records()).toEqual({ favorites: [fav(1)] });
    expect(conflictBackupFile()).toBeNull();
    expect(host.querySelector('[role=status]')?.textContent).toBe('가져오기를 취소했습니다.');
    await choose(JSON.stringify({ format: 'pauly-archive-backup', version: 1, app: 'travel-lab', kind: 'export', exportedAt: '', data: {} }));
    expect(host.querySelector('[role=status]')?.textContent).toBe('가져오지 못했습니다. 다른 앱의 백업 파일입니다. (travel-lab)');
  });
});
