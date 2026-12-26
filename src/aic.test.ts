import { describe, expect, it } from 'vitest';
import { aicPath, buildQuestion, imageUrl, parseAicId, searchUrl, showable, type ArtSummary } from './aic';

const a = (id: number, artist: string | null, pd = true, img: string | null = 'img'): ArtSummary => ({
  id,
  title: `t${id}`,
  artist_title: artist,
  date_display: null,
  image_id: img,
  is_public_domain: pd,
});

describe('주소 만들기', () => {
  it('검색은 공개 도메인만 묻고 description 은 받지 않습니다', () => {
    const u = decodeURIComponent(searchUrl('monet'));
    expect(u).toContain('query[term][is_public_domain]=true');
    expect(u).not.toContain('description');
  });
  it('이미지는 문서가 권하는 IIIF 주소 모양입니다', () => {
    expect(imageUrl('abc')).toBe('https://www.artic.edu/iiif/2/abc/full/843,/0/default.jpg');
  });
});

describe('보여 줄 작품 고르기', () => {
  it('공개 도메인이 아니거나 이미지가 없으면 뺍니다', () => {
    expect(showable([a(1, 'x'), a(2, 'x', false), a(3, 'x', true, null)]).map((x) => x.id)).toEqual([1]);
  });
});

describe('작가 맞히기 문제', () => {
  it('정답을 포함한 서로 다른 작가 네 명을 냅니다', () => {
    const pool = [a(1, 'A'), a(2, 'B'), a(3, 'C'), a(4, 'D'), a(5, 'E')];
    let s = 0.3;
    const rand = () => (s = (s * 7.13 + 0.17) % 1);
    for (let i = 0; i < 20; i++) {
      const q = buildQuestion(pool, rand)!;
      expect(q.options).toHaveLength(4);
      expect(new Set(q.options).size).toBe(4);
      expect(q.options).toContain(q.answer);
      expect(q.answer).toBe(q.art.artist_title);
    }
  });
  it('작가가 넷보다 적으면 문제를 만들지 않습니다', () => {
    expect(buildQuestion([a(1, 'A'), a(2, 'B'), a(3, 'C'), a(4, 'A')])).toBeNull();
  });
});

describe('씨앗 난수', () => {
  it('같은 씨앗은 같은 수열을 내고 0 이상 1 미만입니다', async () => {
    const { seeded } = await import('./aic');
    const a = seeded(42);
    const b = seeded(42);
    const xs = [a(), a(), a()];
    expect([b(), b(), b()]).toEqual(xs);
    expect(xs.every((x) => x >= 0 && x < 1)).toBe(true);
  });
});

describe('앱 안의 시카고 작품 주소', () => {
  it('미리 만든 a.html 이 받는 /a?id=<번호> 를 씁니다', () => {
    expect(aicPath(27992)).toBe('/a?id=27992');
    expect(parseAicId('27992')).toBe(27992);
    for (const bad of [null, undefined, '', '0', '-1', '1.5', 'abc', '1e3', '12345678901']) expect(parseAicId(bad)).toBeNull();
  });
  it('앱 코드는 미리 만들지 않는 /a/<번호> 주소로 링크하지 않습니다', () => {
    const sources = import.meta.glob(['./*.ts', './*.tsx', '!./*.test.ts', '!./*.test.tsx'], { query: '?raw', import: 'default', eager: true }) as Record<string, string>;
    const found = Object.entries(sources).filter(([, src]) => /[`'"]\/a\/\$\{|to=["']\/a\//.test(src)).map(([file]) => file);
    expect(found).toEqual([]);
  });
});
