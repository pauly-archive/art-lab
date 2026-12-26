import { act, useState } from 'react';
import { createRoot } from 'react-dom/client';
import { MemoryRouter } from 'react-router-dom';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { Layout } from './Layout';
import { Segmented } from './ui';

let host: HTMLDivElement;
let root: ReturnType<typeof createRoot>;
beforeEach(() => {
  Object.assign(globalThis, { IS_REACT_ACT_ENVIRONMENT: true });
  localStorage.clear();
  host = document.createElement('div');
  document.body.appendChild(host);
  root = createRoot(host);
});
afterEach(async () => {
  await act(async () => root.unmount());
  host.remove();
  localStorage.clear();
});
const key = (el: Element, k: string) => act(async () => { el.dispatchEvent(new KeyboardEvent('keydown', { key: k, bubbles: true })); });

describe('키보드와 화면 낭독기', () => {
  it('본문으로 건너뛰기 링크가 맨 앞에 있고 누르면 본문으로 초점을 옮깁니다', async () => {
    await act(async () => root.render(<MemoryRouter><Layout title="Art Lab" nav={[{ to: '/', label: '둘러보기' }]}><p>본문</p></Layout></MemoryRouter>));
    const skip = host.querySelector('a')!;
    expect(skip.textContent).toBe('본문으로 건너뛰기');
    expect(skip.getAttribute('href')).toBe('#main');
    await act(async () => skip.click());
    expect(document.activeElement?.id).toBe('main');
    expect(host.querySelectorAll('nav[aria-label="주 메뉴"]').length).toBeGreaterThan(0);
    // 저장된 테마 값이 틀려도 시스템 설정으로 둡니다
    expect(host.querySelector<HTMLSelectElement>('select[aria-label="테마"]')!.value).toBe('system');
  });

  it('펼친 메뉴는 Esc 로 닫고 메뉴 버튼으로 돌아갑니다', async () => {
    await act(async () => root.render(<MemoryRouter><Layout title="Art Lab" nav={[{ to: '/', label: '둘러보기' }]}><p>본문</p></Layout></MemoryRouter>));
    const menu = [...host.querySelectorAll('button')].find((b) => b.textContent?.trim() === '메뉴')!;
    await act(async () => menu.click());
    expect(menu.getAttribute('aria-expanded')).toBe('true');
    expect(menu.getAttribute('aria-controls')).toBe('mobile-menu');
    expect(host.querySelector('#mobile-menu')).not.toBeNull();
    await key(host.querySelector('#mobile-menu a')!, 'Escape');
    expect(menu.getAttribute('aria-expanded')).toBe('false');
    expect(document.activeElement).toBe(menu);
  });

  it('라디오 묶음은 고른 항목에만 Tab 으로 닿고 화살표 키로 옮겨 고릅니다', async () => {
    function Pick() {
      const [v, setV] = useState('a');
      return <Segmented label="보기" value={v} onChange={setV} options={[{ value: 'a', label: '가' }, { value: 'b', label: '나', disabled: true }, { value: 'c', label: '다' }]} />;
    }
    await act(async () => root.render(<Pick />));
    const radios = () => [...host.querySelectorAll('[role=radio]')];
    expect(radios().map((r) => [r.getAttribute('aria-checked'), r.getAttribute('tabindex')])).toEqual([['true', '0'], ['false', '-1'], ['false', '-1']]);
    expect(radios().some((r) => r.hasAttribute('aria-pressed'))).toBe(false);
    await key(radios()[0]!, 'ArrowRight');
    // 쓸 수 없는 항목은 건너뜁니다
    expect(radios()[2]!.getAttribute('aria-checked')).toBe('true');
    expect(document.activeElement).toBe(radios()[2]);
    await key(radios()[2]!, 'ArrowRight');
    expect(radios()[0]!.getAttribute('aria-checked')).toBe('true');
  });
});
