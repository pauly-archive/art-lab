import { afterEach, describe, expect, it, vi } from 'vitest';
import { clearFactsCache, cmaUrl, compareLink, fetchFacts, loadFacts, metUrl, parseIds } from './compare';

afterEach(() => {
  vi.unstubAllGlobals();
  clearFactsCache();
});
const reply = (body: unknown, ok = true) => ({ ok, status: ok ? 200 : 404, json: async () => body });

describe('비교할 작품 주소', () => {
  it('2개에서 4개까지 읽고 알 수 없는 주소와 넘친 수를 알려 줍니다', () => {
    expect(parseIds('met-1,aic-2')).toEqual({ ids: ['met-1', 'aic-2'], invalid: 0, extra: 0 });
    expect(parseIds('met-1,met-1, cma-3 ,nmk-exhi-1,../x,')).toEqual({ ids: ['met-1', 'cma-3'], invalid: 2, extra: 0 });
    expect(parseIds('met-1,met-2,met-3,met-4,met-5,met-6')).toEqual({ ids: ['met-1', 'met-2', 'met-3', 'met-4'], invalid: 0, extra: 2 });
    expect(parseIds(null)).toEqual({ ids: [], invalid: 0, extra: 0 });
    expect(compareLink(['met-1', 'aic-2'])).toBe('/compare?ids=met-1,aic-2');
  });
});

describe('기관 공개 API 에서 재료와 크기 받기', () => {
  it('세 기관의 응답을 같은 모양으로 바꿉니다', async () => {
    const fetcher = vi.fn(async (url: string, _init?: RequestInit) => {
      if (url.includes('metmuseum')) return reply({ title: 'Wheat Field', artistDisplayName: 'Vincent van Gogh', objectDate: '1889', medium: 'Oil on canvas', dimensions: '73.2 × 93.4 cm', objectURL: 'https://www.metmuseum.org/art/collection/search/436535' });
      if (url.includes('clevelandart')) return reply({ data: { title: 'Portrait', creators: [{ description: 'John Singleton Copley' }, { description: 7 }], creation_date: 'c. 1765', technique: 'oil on canvas', measurements: '76.2 x 64.8 cm', url: 'javascript:alert(1)' } });
      return reply({ data: { id: 27992, title: 'La Grande Jatte', artist_display: 'Georges Seurat', date_display: '1884', medium_display: 'Oil on canvas', dimensions: '207.5 × 308.1 cm', is_public_domain: true, image_id: 'img' } });
    });
    vi.stubGlobal('fetch', fetcher);
    expect(await fetchFacts('met-436535')).toEqual({ title: 'Wheat Field', artist: 'Vincent van Gogh', date: '1889', medium: 'Oil on canvas', dimensions: '73.2 × 93.4 cm', url: 'https://www.metmuseum.org/art/collection/search/436535' });
    // 주소가 https 가 아니면 쓰지 않습니다
    expect(await fetchFacts('cma-94979')).toEqual({ title: 'Portrait', artist: 'John Singleton Copley', date: 'c. 1765', medium: 'oil on canvas', dimensions: '76.2 x 64.8 cm', url: undefined });
    expect(await fetchFacts('aic-27992')).toMatchObject({ medium: 'Oil on canvas', dimensions: '207.5 × 308.1 cm', publicDomain: true, imageId: 'img', url: 'https://www.artic.edu/artworks/27992' });
    expect(await fetchFacts('nmk-329')).toBeNull();
    const urls = fetcher.mock.calls.map((c) => String(c[0]));
    expect(urls).toContain(metUrl('436535'));
    expect(urls).toContain(cmaUrl('94979'));
    // 리퍼러와 쿠키를 보내지 않습니다
    const init = (fetcher.mock.calls[0] as unknown[])[1] as RequestInit;
    expect(init).toMatchObject({ referrerPolicy: 'no-referrer', credentials: 'omit' });
  });

  it('받지 못하면 다음에 다시 받고 받은 것은 다시 받지 않습니다', async () => {
    const fetcher = vi.fn().mockResolvedValueOnce(reply({}, false)).mockResolvedValue(reply({ medium: 'Ink' }));
    vi.stubGlobal('fetch', fetcher);
    await expect(loadFacts('met-1')).rejects.toThrow();
    await Promise.resolve();
    expect(await loadFacts('met-1')).toMatchObject({ medium: 'Ink' });
    expect(await loadFacts('met-1')).toMatchObject({ medium: 'Ink' });
    expect(fetcher).toHaveBeenCalledTimes(2);
  });
});
