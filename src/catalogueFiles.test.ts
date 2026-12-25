import { afterEach, describe, expect, it, vi } from 'vitest';
import { clearCatalogueCache, filesFor, imageFileOf, loadFiles } from './catalogueFiles';

afterEach(() => {
  vi.unstubAllGlobals();
  clearCatalogueCache();
});

describe('지금 공개 자료 받기', () => {
  it('작품 ID 로 필요한 기관 파일만 고릅니다', () => {
    expect(imageFileOf('nmk-329')).toBe('nmk-collection');
    expect(imageFileOf('met-436535')).toBe('met');
    expect(imageFileOf('aic-27992')).toBe('aic');
    expect(imageFileOf('cma-1')).toBe('cma');
    expect(imageFileOf('nmk-exhi-1')).toBeNull();
    expect(imageFileOf('cma-exhi-2')).toBeNull();
    expect(imageFileOf('x-1')).toBeNull();
    expect(filesFor(['met-2', 'met-1', 'nmk-3', 'cma-exhi-2'])).toEqual(['met', 'nmk-collection']);
  });

  it('받지 못한 파일은 알려 주고 다음에 다시 받습니다', async () => {
    const item = { id: 'met-1', museum: '메트로폴리탄 미술관', title: 't', artist: '', date: '', image: '', url: 'https://www.metmuseum.org/', type: '작품' };
    const fetcher = vi.fn(async (url: string) => (url.endsWith('/met.json') ? { ok: true, json: async () => ({ items: [item, { id: 1 }] }) } : { ok: false, json: async () => ({}) }));
    vi.stubGlobal('fetch', fetcher);
    const first = await loadFiles(['met', 'nmk-collection']);
    expect([...first.items.keys()]).toEqual(['met-1']);
    expect(first.failed).toEqual(['nmk-collection']);
    await loadFiles(['met', 'nmk-collection']);
    // 받은 met 은 다시 받지 않고, 받지 못한 nmk-collection 만 다시 받습니다
    expect(fetcher.mock.calls.map((c) => String(c[0]).split('/').pop())).toEqual(['met.json', 'nmk-collection.json', 'nmk-collection.json']);
  });
});
