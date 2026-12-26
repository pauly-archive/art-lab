import { act, useEffect } from 'react';
import { createRoot } from 'react-dom/client';
import { MemoryRouter, Route, Routes, useLocation } from 'react-router-dom';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { ComparePage } from './ComparePage';
import { clearCatalogueCache } from './catalogueFiles';
import { clearFactsCache } from './compare';
import type { MuseumItem } from './catalogue';

const met: MuseumItem = { id: 'met-1', museum: '메트로폴리탄 미술관', title: 'Wheat Field', artist: 'Vincent van Gogh', date: '1889', image: 'https://images.metmuseum.org/CRDImages/ep/web-large/1.jpg', url: 'https://www.metmuseum.org/art/collection/search/1', type: '작품' };
const nmk: MuseumItem = { id: 'nmk-2', museum: '국립중앙박물관', title: '백자 항아리', artist: '', date: '조선 18세기', image: 'https://www.museum.go.kr/relic_image/P/700/2.jpg', url: 'https://www.museum.go.kr/', type: '소장품', imageLicense: 'KOGL-1' };
const seen = { search: '' };
function Where() {
  const search = useLocation().search;
  useEffect(() => {
    seen.search = search;
  }, [search]);
  return null;
}
let host: HTMLDivElement;
let root: ReturnType<typeof createRoot>;
let metFails = false;
beforeEach(() => {
  Object.assign(globalThis, { IS_REACT_ACT_ENVIRONMENT: true });
  localStorage.clear();
  clearCatalogueCache();
  clearFactsCache();
  metFails = false;
  host = document.createElement('div');
  document.body.appendChild(host);
  root = createRoot(host);
  vi.stubGlobal('fetch', vi.fn(async (url: string) => {
    const ok = (body: unknown) => ({ ok: true, status: 200, json: async () => body });
    if (url.endsWith('/met.json')) return ok({ items: [met] });
    if (url.endsWith('/nmk-collection.json')) return ok({ items: [nmk] });
    if (url.endsWith('/aic.json')) return ok({ items: [] });
    if (url.endsWith('/aic-images.json')) return ok({ copies: {} });
    if (url.includes('collectionapi.metmuseum.org')) return metFails ? { ok: false, status: 500, json: async () => ({}) } : ok({ medium: 'Oil on canvas', dimensions: '73 × 93 cm' });
    // 시카고 작품: 공개 도메인이 아니면 이미지 번호가 있어도 쓰지 않습니다
    if (url.includes('api.artic.edu')) return ok({ data: { id: 7, title: 'Nighthawks', artist_display: 'Edward Hopper', date_display: '1942', medium_display: 'Oil on canvas', dimensions: null, is_public_domain: false, image_id: 'secret' } });
    return { ok: false, status: 404, json: async () => ({}) };
  }));
});
afterEach(async () => {
  await act(async () => root.unmount());
  host.remove();
  vi.unstubAllGlobals();
  localStorage.clear();
});
async function show(path: string) {
  await act(async () => root.render(<MemoryRouter key={path} initialEntries={[path]}><Routes><Route path="/compare" element={<><ComparePage favs={[]} /><Where /></>} /></Routes></MemoryRouter>));
  for (let i = 0; i < 4; i++) await act(async () => {});
}
const row = (label: string) => [...host.querySelectorAll('tbody tr')].find((tr) => tr.querySelector('th')?.textContent === label)!;
const cells = (label: string) => [...row(label).querySelectorAll('td')].map((td) => td.textContent);

describe('비교 보기', () => {
  it('고른 작품을 같은 줄에 맞춰 보여 주고 없는 값은 자료 없음으로 씁니다', async () => {
    await show('/compare?ids=met-1,nmk-2,aic-7');
    expect([...host.querySelectorAll('thead th')].map((th) => th.querySelector('span')?.textContent ?? th.textContent)).toEqual(['항목', 'Wheat Field', '백자 항아리', 'Nighthawks']);
    expect([...host.querySelectorAll('tbody th')].map((th) => th.textContent)).toEqual(['이미지', '작가', '제작 연도', '재료와 기법', '크기', '소장처', '라이선스와 출처']);
    expect(cells('작가')).toEqual(['Vincent van Gogh', '자료 없음', 'Edward Hopper']);
    expect(cells('제작 연도')).toEqual(['1889', '조선 18세기', '1942']);
    expect(cells('재료와 기법')).toEqual(['Oil on canvas', '자료 없음', 'Oil on canvas']);
    expect(cells('크기')).toEqual(['73 × 93 cm', '자료 없음', '자료 없음']);
    expect(cells('소장처')).toEqual(['메트로폴리탄 미술관', '국립중앙박물관', '시카고 미술관']);
    // 이미지는 지금 공개 자료에서 이용 조건이 확인된 것만 씁니다
    expect([...host.querySelectorAll('img')].map((i) => i.getAttribute('src'))).toEqual([met.image, nmk.image]);
    const license = cells('라이선스와 출처');
    expect(license[0]).toContain('이미지: 메트로폴리탄 미술관, 공개 도메인 CC0');
    expect(license[0]).toContain('작품 정보: 메트로폴리탄 미술관, CC0');
    expect(license[1]).toContain('이미지: 국립중앙박물관, 공공누리 제1유형');
    expect(license[1]).toContain('작품 정보: 국립중앙박물관 공개 자료');
    expect(license[2]).toContain('이미지: 보여 줄 수 있는 공개 이미지 없음');
    expect(row('라이선스와 출처').querySelectorAll('a[href^="https://"]')).toHaveLength(3);
    // 좁은 화면에서는 옆으로 밀어 보는 영역이고 키보드로도 닿습니다
    const region = host.querySelector('[role=region]')!;
    expect(region.getAttribute('tabindex')).toBe('0');
    expect(region.className).toContain('overflow-x-auto');
  });

  it('작품을 빼면 주소가 바뀌고 2개보다 적으면 안내합니다', async () => {
    await show('/compare?ids=met-1,nmk-2');
    const remove = host.querySelector<HTMLButtonElement>('button[aria-label="비교에서 빼기: 백자 항아리"]')!;
    await act(async () => remove.click());
    for (let i = 0; i < 3; i++) await act(async () => {});
    expect(decodeURIComponent(seen.search)).toBe('?ids=met-1');
    expect(host.textContent).toContain('비교할 작품을 2개에서 4개까지 골라 주세요.');
  });

  it('주소의 앞 4개만 보여 주고 서버에서 받지 못한 값은 자료 없음으로 알립니다', async () => {
    metFails = true;
    await show('/compare?ids=met-1,nmk-2,met-3,met-4,met-5,bad');
    expect(host.textContent).toContain('알 수 없는 작품 주소 1개는 뺐습니다.');
    expect(host.textContent).toContain('비교는 4개까지 합니다.');
    expect(host.querySelectorAll('thead th')).toHaveLength(5);
    expect(cells('재료와 기법')[0]).toBe('자료 없음');
    expect(host.textContent).toContain('기관 서버에서 정보를 받지 못한 작품이 있어');
  });
});
