import { act, useEffect } from 'react';
import { createRoot } from 'react-dom/client';
import { MemoryRouter, useLocation } from 'react-router-dom';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { App } from './App';

const seen = { path: '' };
function Where() {
  const loc = useLocation();
  useEffect(() => {
    seen.path = loc.pathname + loc.search;
  }, [loc]);
  return null;
}
const art = { id: 27992, title: 'A Sunday on La Grande Jatte', artist_title: 'Georges Seurat', artist_display: 'Georges Seurat', date_display: '1884', image_id: '', is_public_domain: true, style_title: null, classification_title: null, medium_display: 'Oil on canvas', place_of_origin: null, dimensions: null, credit_line: null };
let host: HTMLDivElement;
let root: ReturnType<typeof createRoot>;
beforeEach(() => {
  Object.assign(globalThis, { IS_REACT_ACT_ENVIRONMENT: true });
  localStorage.clear();
  host = document.createElement('div');
  document.body.appendChild(host);
  root = createRoot(host);
  vi.spyOn(window, 'scrollTo').mockImplementation(() => {});
  vi.stubGlobal('fetch', vi.fn(async () => ({ ok: true, json: async () => ({ data: art, copies: {} }) })));
});
afterEach(async () => {
  await act(async () => root.unmount());
  host.remove();
  vi.restoreAllMocks();
  vi.unstubAllGlobals();
  localStorage.clear();
});
async function show(path: string) {
  await act(async () => root.render(<MemoryRouter key={path} initialEntries={[path]}><App /><Where /></MemoryRouter>));
  await act(async () => {});
  await act(async () => {});
}

describe('시카고 작품 상세 주소', () => {
  it('예전 주소 /a/<번호> 는 /a?id=<번호> 로 옮겨 같은 작품을 엽니다', async () => {
    await show('/a/27992');
    expect(seen.path).toBe('/a?id=27992');
    expect(host.querySelector('h1')?.textContent).toBe('A Sunday on La Grande Jatte');
  });
  it('번호가 맞지 않으면 요청하지 않고 안내합니다', async () => {
    await show('/a?id=abc');
    expect(host.textContent).toContain('작품 번호가 맞지 않습니다.');
    expect(vi.mocked(fetch).mock.calls.some((c) => String(c[0]).includes('/artworks/'))).toBe(false);
    await show('/a/abc');
    expect(seen.path).toBe('/aic');
  });
});
