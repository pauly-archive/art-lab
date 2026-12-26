/**
 * 빌드할 때 vite.config.ts 가 이 목록의 주소마다 index.html 과 같은 내용의 html 을 만듭니다.
 * GitHub Pages 는 /art-lab/aic 요청에 aic.html 을 200 으로 돌려주므로 깊은 주소로 바로 들어와도 404.html 대신 200 응답으로 앱이 열립니다.
 * 시카고 미술관 API 에서 그때그때 찾는 작품과 브라우저에만 있는 기록의 주소는 미리 알 수 없어 지금처럼 404.html 이 받습니다.
 */
import { isItem } from './catalogue';
import { APP } from './store';
import aic from '../public/data/aic.json';
import cma from '../public/data/cma.json';
import cmaExhibitions from '../public/data/cma-exhibitions.json';
import met from '../public/data/met.json';
import nmkCollection from '../public/data/nmk-collection.json';
import nmkExhibitions from '../public/data/nmk-exhibitions.json';

/** 둘러보기 화면이 읽는 공개 자료 파일입니다. PublicCatalogue.tsx 의 FILES 와 같아야 합니다 */
export const MUSEUM_FILES: Record<string, { items: unknown[] }> = {
  'nmk-collection': nmkCollection,
  'nmk-exhibitions': nmkExhibitions,
  met,
  aic,
  cma,
  'cma-exhibitions': cmaExhibitions,
};

/** App.tsx 의 경로마다 미리 만들 주소입니다. 빈 목록은 미리 알 수 없는 자료라 만들지 않는 경로입니다 */
export function routePages(): Record<string, string[]> {
  return {
    '/museum/:museumItemId': Object.values(MUSEUM_FILES).flatMap((f) => f.items.filter(isItem).map((x) => `museum/${x.id}`)),
    '/aic': ['aic'],
    // 시카고 미술관 API 에서 그때그때 찾는 작품은 a.html 이 받는 /a?id=<번호> 로 엽니다
    '/a': ['a'],
    // 예전 주소. 앱이 /a?id=<번호> 로 옮기며 미리 만들 수 없습니다
    '/a/:id': [],
    '/favorites': ['favorites'],
    '/compare': ['compare'],
    '/journal': ['journal'],
    '/quiz': ['quiz'],
    '/login': ['login'],
    '/storage': ['storage'],
    '/sync': ['sync'],
    '/about': ['about'],
  };
}

/** 주소 조각은 영문자, 숫자, 밑줄, 붙임표로 시작하고 점까지만 씁니다. 다른 글자가 있으면 빌드를 멈춥니다 */
const SAFE = /^[A-Za-z0-9_-][A-Za-z0-9._-]*(\/[A-Za-z0-9_-][A-Za-z0-9._-]*)*$/;

export function staticPages(): string[] {
  const pages = [...new Set(Object.values(routePages()).flat())].sort();
  const bad = pages.filter((p) => !SAFE.test(p));
  if (bad.length) throw new Error(`주소로 쓸 수 없는 이름이 있습니다: ${bad.join(', ')}`);
  return pages;
}

/**
 * 빌드할 때 dist/routes.json 으로 씁니다. pauly-api 의 주간 링크 점검이 https://pauly-archive.github.io/art-lab/routes.json 을 읽습니다.
 * 실제 서버에서 200 이어야 하는 주소만 넣습니다. 첫 화면은 "" 이고 나머지는 경로별 html 이 받는 주소입니다.
 * GitHub Pages 는 /art-lab/aic 에 aic.html 을 주고 /art-lab/aic/ 는 404 이므로 끝에 빗금을 붙이지 않습니다.
 * 생성 시각처럼 빌드마다 바뀌는 값은 넣지 않습니다.
 */
export function routesManifest(): { app: string; routes: string[] } {
  return { app: APP, routes: ['', ...staticPages()] };
}
