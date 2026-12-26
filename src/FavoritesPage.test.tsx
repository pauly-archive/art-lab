import { act, useEffect, useState } from 'react';
import { createRoot } from 'react-dom/client';
import { MemoryRouter, Route, Routes, useLocation } from 'react-router-dom';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { FavoritesPage } from './FavoritesPage';
import { clearCatalogueCache } from './catalogueFiles';
import type { MuseumItem, Saved } from './catalogue';
import type { Fav } from './records';
import { records } from './store';

const met: MuseumItem = { id: 'met-1', museum: '메트로폴리탄 미술관', title: 'Wheat Field', artist: 'Vincent van Gogh', date: '1889', image: 'https://images.metmuseum.org/CRDImages/ep/web-large/1.jpg', url: 'https://www.metmuseum.org/art/collection/search/1', type: '작품' };
const nmk: MuseumItem = { id: 'nmk-2', museum: '국립중앙박물관', title: '백자 항아리', artist: '', date: '조선 18세기', image: '', url: 'https://www.museum.go.kr/', type: '소장품' };
// 담을 때 저장한 이미지 주소는 지금 자료에 없으면 쓰지 않습니다
const stale: Saved = { id: 'met-9', title: '지금 자료에 없는 작품', note: '예전 메모', item: { ...met, id: 'met-9', title: '지금 자료에 없는 작품', image: 'https://images.metmuseum.org/CRDImages/ep/web-large/9.jpg' } };
const saved: Saved[] = [{ id: 'met-1', title: met.title, note: '', item: met }, { id: 'nmk-2', title: nmk.title, note: '', item: nmk, addedAt: 2000 }, stale];
const favs: Fav[] = [{ id: 5, title: 'Water Lilies', artist: 'Claude Monet', date: '1906', image_id: '', addedAt: 1000 }];

let host: HTMLDivElement;
let root: ReturnType<typeof createRoot>;
const seen = { search: '' };
function Where() {
  const search = useLocation().search;
  useEffect(() => {
    seen.search = search;
  }, [search]);
  return null;
}
function Page() {
  const [list, setList] = useState(favs);
  return <FavoritesPage favs={list} setFavs={setList} />;
}

beforeEach(() => {
  Object.assign(globalThis, { IS_REACT_ACT_ENVIRONMENT: true });
  localStorage.clear();
  clearCatalogueCache();
  localStorage.setItem('art-lab:public-museum-records', JSON.stringify(saved));
  host = document.createElement('div');
  document.body.appendChild(host);
  root = createRoot(host);
  vi.stubGlobal('fetch', vi.fn(async (url: string) => ({ ok: true, json: async () => ({ items: url.endsWith('/met.json') ? [met] : url.endsWith('/nmk-collection.json') ? [nmk] : [], copies: {} }) })));
});
afterEach(async () => {
  await act(async () => root.unmount());
  host.remove();
  vi.restoreAllMocks();
  vi.unstubAllGlobals();
  localStorage.clear();
});

async function show(path = '/favorites') {
  await act(async () => root.render(<MemoryRouter initialEntries={[path]}><Routes><Route path="/favorites" element={<><Page /><Where /></>} /></Routes></MemoryRouter>));
  await act(async () => {});
  await act(async () => {});
}
const titles = () => [...host.querySelectorAll('li h3')].map((h) => h.textContent);
const button = (text: string) => [...host.querySelectorAll('button')].find((b) => b.textContent?.trim() === text)!;
async function click(el: Element) {
  await act(async () => el.dispatchEvent(new MouseEvent('click', { bubbles: true, cancelable: true })));
}
async function choose(label: string, value: string) {
  const select = [...host.querySelectorAll('label')].find((l) => l.querySelector('.label')?.textContent === label)!.querySelector('select')!;
  await act(async () => {
    Object.getOwnPropertyDescriptor(HTMLSelectElement.prototype, 'value')!.set!.call(select, value);
    select.dispatchEvent(new Event('change', { bubbles: true }));
  });
}
async function type(label: string, value: string) {
  const input = [...host.querySelectorAll('label')].find((l) => l.querySelector('.label')?.textContent === label)!.querySelector('input')!;
  await act(async () => {
    Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, 'value')!.set!.call(input, value);
    input.dispatchEvent(new Event('input', { bubbles: true }));
  });
}
async function submit(label: string) {
  const form = [...host.querySelectorAll('label')].find((l) => l.querySelector('.label')?.textContent === label)!.closest('form')!;
  await act(async () => form.dispatchEvent(new Event('submit', { bubbles: true, cancelable: true })));
}

describe('즐겨찾기 화면', () => {
  it('두 곳의 즐겨찾기를 한 목록으로 보여 주고 거르고 정렬합니다', async () => {
    await show();
    // 담은 시각이 있는 항목이 먼저, 예전 항목은 최근에 담은 것부터
    expect(titles()).toEqual(['백자 항아리', 'Water Lilies', '지금 자료에 없는 작품', 'Wheat Field']);
    expect(host.textContent).toContain('4개를 보여 줍니다.');
    await choose('소장처', '메트로폴리탄 미술관');
    expect(titles()).toEqual(['지금 자료에 없는 작품', 'Wheat Field']);
    expect(host.textContent).toContain('4개 중 2개를 보여 줍니다.');
    expect(seen.search).toContain('museum=');
    await click(button('거르기 풀기'));
    await choose('시대', '18세기');
    expect(titles()).toEqual(['백자 항아리']);
    await choose('시대', '');
    await choose('작가', 'Claude Monet');
    expect(titles()).toEqual(['Water Lilies']);
    await choose('작가', '');
    await choose('정렬', 'year');
    // 같은 1889년은 제목 순서(한글 먼저)로 둡니다
    expect(titles()).toEqual(['백자 항아리', '지금 자료에 없는 작품', 'Wheat Field', 'Water Lilies']);
    await choose('정렬', 'title');
    expect(titles()).toEqual(['백자 항아리', '지금 자료에 없는 작품', 'Water Lilies', 'Wheat Field']);
  });

  it('이용 조건이 확인된 지금 자료의 이미지만 보여 줍니다', async () => {
    await show();
    const imgs = [...host.querySelectorAll('img')].map((i) => i.getAttribute('src'));
    expect(imgs).toEqual([met.image]);
    expect(host.textContent).toContain('출처: 메트로폴리탄 미술관, 공개 도메인 CC0');
    expect(host.textContent).not.toContain('9.jpg');
    // 박물관 자료 파일은 필요한 기관 것만 받습니다
    const urls = vi.mocked(fetch).mock.calls.map((c) => String(c[0]));
    expect(urls.some((u) => u.endsWith('/cma.json'))).toBe(false);
    expect(urls.some((u) => u.endsWith('/met.json'))).toBe(true);
  });

  it('모음을 만들고 작품을 넣고 빼고 이름을 바꾸고 지웁니다', async () => {
    vi.spyOn(window, 'confirm').mockReturnValue(true);
    await show();
    await submit('새 모음 이름');
    expect(host.textContent).toContain('모음 이름을 적어 주세요.');
    await type('새 모음 이름', '여름 전시 준비');
    await submit('새 모음 이름');
    expect(host.textContent).toContain('모음을 만들었습니다: 여름 전시 준비.');
    const stored = () => JSON.parse(localStorage.getItem('art-lab:collections') ?? '[]') as { name: string; items: string[] }[];
    expect(stored().map((c) => c.name)).toEqual(['여름 전시 준비']);

    // Wheat Field 카드의 모음에 넣기로 넣습니다
    const card = () => [...host.querySelectorAll('li.panel')].find((li) => li.querySelector('h3')?.textContent === 'Wheat Field')!;
    const picker = card().querySelector<HTMLButtonElement>('button[aria-expanded]')!;
    await click(picker);
    expect(picker.getAttribute('aria-expanded')).toBe('true');
    await click(card().querySelector('fieldset input[type=checkbox]')!);
    expect(stored()[0]?.items).toEqual(['met-1']);
    await act(async () => card().querySelector('fieldset input[type=checkbox]')!.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', bubbles: true })));
    expect(picker.getAttribute('aria-expanded')).toBe('false');
    expect(document.activeElement).toBe(picker);
    expect(picker.textContent).toBe('모음 1곳');

    await click(button('여름 전시 준비 1'));
    expect(titles()).toEqual(['Wheat Field']);
    expect(seen.search).toContain('c=');
    await click(button('이름 바꾸기'));
    await type('새 이름', '가을');
    await submit('새 이름');
    expect(stored()[0]?.name).toBe('가을');
    await click(button('모음에서 빼기'));
    expect(stored()[0]?.items).toEqual([]);
    expect(host.textContent).toContain('이 모음에 아직 작품이 없습니다.');
    await click(button('모음 지우기'));
    expect(window.confirm).toHaveBeenCalledWith('가을 모음을 지울까요? 모음만 지우고 작품은 즐겨찾기에 그대로 둡니다.');
    expect(stored()).toEqual([]);
    expect(titles()).toHaveLength(4);
    // 모음은 계정 기록이라 동기화와 백업에 들어갑니다
    expect(Object.keys(records(null))).toContain('collections');
  });

  it('즐겨찾기에서 빼면 두 목록과 모든 모음에서 뺍니다', async () => {
    localStorage.setItem('art-lab:collections', JSON.stringify([{ id: 'c1', name: '모음', items: ['met-1', 'nmk-2'], createdAt: 1 }]));
    await show();
    const card = [...host.querySelectorAll('li.panel')].find((li) => li.querySelector('h3')?.textContent === 'Wheat Field')!;
    await click([...card.querySelectorAll('button')].find((b) => b.textContent === '즐겨찾기에서 빼기')!);
    expect(titles()).not.toContain('Wheat Field');
    expect(JSON.parse(localStorage.getItem('art-lab:public-museum-records')!).map((r: Saved) => r.id)).toEqual(['nmk-2', 'met-9']);
    expect(JSON.parse(localStorage.getItem('art-lab:collections')!)[0].items).toEqual(['nmk-2']);
  });

  it('비교할 작품을 2개에서 4개까지 골라 비교 화면으로 갑니다', async () => {
    await show();
    const box = (title: string) => [...host.querySelectorAll('li.panel')].find((li) => li.querySelector('h3')?.textContent === title)!.querySelector<HTMLInputElement>('label input[type=checkbox]')!;
    expect(host.textContent).toContain('비교할 작품 0개를 골랐습니다.');
    expect(host.querySelector('a[href^="/compare"]')).toBeNull();
    await click(box('Wheat Field'));
    await click(box('백자 항아리'));
    expect(seen.search).toContain('pick=');
    const link = [...host.querySelectorAll('a')].find((a) => a.textContent === '비교 보기')!;
    expect(link.getAttribute('href')).toBe('/compare?ids=met-1,nmk-2');
    await click(box('Water Lilies'));
    await click(box('지금 자료에 없는 작품'));
    // 4개를 고르면 나머지는 고를 수 없습니다(여기서는 모두 골라 남은 것이 없습니다)
    expect([...host.querySelectorAll<HTMLInputElement>('li.panel label input')].every((i) => i.checked)).toBe(true);
    await click(button('고르기 풀기'));
    expect(host.textContent).toContain('비교할 작품 0개를 골랐습니다.');
  });
});
