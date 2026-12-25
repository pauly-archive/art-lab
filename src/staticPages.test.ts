import { describe, expect, it } from 'vitest';
import { isItem } from './catalogue';
import { MUSEUM_FILES, routePages, routesManifest, staticPages } from './staticPages';

// 라우터 경로와 둘러보기 화면이 읽는 파일 목록은 원문에서 읽습니다
const raw = import.meta.glob<string>(['./App.tsx', './PublicCatalogue.tsx'], { query: '?raw', import: 'default', eager: true });
const source = (path: string) => raw[path] ?? '';

describe('미리 만드는 주소', () => {
  it('App.tsx 의 경로를 빠짐없이 다룹니다', () => {
    const paths = [...source('./App.tsx').matchAll(/<Route path="([^"]+)"/g)].map((m) => m[1]).filter((p) => p !== '/' && p !== '*');
    expect(Object.keys(routePages()).sort()).toEqual([...new Set(paths)].sort());
  });
  it('둘러보기 화면과 같은 자료 파일을 읽습니다', () => {
    const files = source('./PublicCatalogue.tsx').match(/const FILES = \[([^\]]+)\]/)?.[1].match(/'[^']+'/g)?.map((s) => s.slice(1, -1));
    expect(Object.keys(MUSEUM_FILES)).toEqual(files);
  });
  it('매개변수가 없는 경로는 그 주소를 만들고 공개 작품은 작품마다 주소를 만듭니다', () => {
    for (const [path, pages] of Object.entries(routePages())) if (!path.includes(':')) expect(pages).toEqual([path.slice(1)]);
    const pages = staticPages();
    expect(pages).toContain('aic');
    expect(pages).toContain('museum/met-436535');
    const items = Object.values(MUSEUM_FILES).flatMap((f) => f.items.filter(isItem));
    expect(pages.filter((p) => p.startsWith('museum/'))).toHaveLength(items.length);
    expect(new Set(pages).size).toBe(pages.length);
  });
  it('주간 링크 점검용 경로 목록은 첫 화면과 경로별 html 주소를 빠짐없이 담습니다', () => {
    const manifest = routesManifest();
    expect(manifest.app).toBe('art-lab');
    expect(manifest.routes[0]).toBe('');
    expect(manifest.routes).toEqual(['', ...staticPages()]);
    expect(manifest.routes).toContain('storage');
    expect(manifest.routes).toContain('museum/met-436535');
    expect(new Set(manifest.routes).size).toBe(manifest.routes.length);
    expect(manifest.routes.filter((r) => r.endsWith('/') || r.startsWith('/'))).toEqual([]);
    // 같은 자료로 다시 만들면 같은 내용입니다(생성 시각 같은 값이 없음)
    expect(JSON.stringify(routesManifest())).toBe(JSON.stringify(manifest));
    expect(Object.keys(manifest)).toEqual(['app', 'routes']);
  });
});
