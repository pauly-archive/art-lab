/**
 * 시카고 미술관 Art Institute of Chicago 공개 API 도구
 *
 * 문서: https://api.artic.edu/docs/
 * 자료 이용 조건: 작품 자료 중 description 필드만 CC BY 4.0 이고 나머지는 CC0 입니다.
 * 이 앱은 description 을 받지 않습니다. 이미지는 공개 도메인 작품만 보여 줍니다.
 * 익명 요청은 1분에 60번으로 제한되므로 검색 결과를 잠깐 기억해 다시 묻지 않습니다.
 */

export const API = 'https://api.artic.edu/api/v1';
export const IIIF = 'https://www.artic.edu/iiif/2';
/** 문서가 요청하는 예의용 머리글. 연락처로 개인 이메일 대신 저장소 주소를 씁니다 */
const HEADERS = { 'AIC-User-Agent': 'art-lab (https://github.com/pauly-archive/art-lab)' };

export const LIST_FIELDS = 'id,title,artist_title,date_display,image_id,is_public_domain,thumbnail';
export const DETAIL_FIELDS =
  'id,title,artist_title,artist_display,date_display,image_id,is_public_domain,style_title,classification_title,medium_display,place_of_origin,dimensions,credit_line,thumbnail';

export interface ArtSummary {
  id: number;
  title: string;
  artist_title: string | null;
  date_display: string | null;
  image_id: string | null;
  is_public_domain: boolean;
  thumbnail?: { alt_text?: string | null } | null;
}

export interface ArtDetail extends ArtSummary {
  artist_display: string | null;
  style_title: string | null;
  classification_title: string | null;
  medium_display: string | null;
  place_of_origin: string | null;
  dimensions: string | null;
  credit_line: string | null;
}

export function searchUrl(q: string, page = 1, limit = 24, fields = LIST_FIELDS): string {
  const p = new URLSearchParams({ q, page: String(page), limit: String(limit), fields });
  p.set('query[term][is_public_domain]', 'true');
  return `${API}/artworks/search?${p.toString()}`;
}

export const detailUrl = (id: number) => `${API}/artworks/${id}?fields=${DETAIL_FIELDS}`;

/** 문서가 권하는 843 너비. 목록에서는 허용된 작은 크기 400 을 씁니다 */
export const imageUrl = (imageId: string, width: 843 | 400 = 843) => `${IIIF}/${imageId}/full/${width},/0/default.jpg`;

export const artworkPage = (id: number) => `https://www.artic.edu/artworks/${id}`;

/**
 * 앱 안의 시카고 작품 상세 주소. 번호는 검색할 때마다 달라 미리 html 을 만들 수 없으므로 /a/<번호> 가 아니라 a.html 이 받는 /a?id=<번호> 를 씁니다.
 * GitHub Pages 는 미리 만들지 않은 /a/<번호> 에 404 상태로 404.html 을 주어 링크 점검이 실패로 봅니다. 예전 주소는 앱이 새 주소로 옮깁니다.
 */
export const aicPath = (id: number) => `/a?id=${id}`;

/** 주소의 작품 번호를 읽습니다. 양의 정수가 아니면 null 입니다 */
export function parseAicId(raw: string | null | undefined): number | null {
  if (!raw || !/^\d{1,9}$/.test(raw)) return null;
  const n = Number(raw);
  return n > 0 ? n : null;
}

/** 보여 줄 수 있는 작품만 남깁니다: 공개 도메인이고 이미지가 있는 것 */
export function showable<T extends ArtSummary>(list: T[]): T[] {
  return list.filter((a) => a.is_public_domain && !!a.image_id);
}

const cache = new Map<string, unknown>();

async function getJson<T>(url: string, signal?: AbortSignal): Promise<T> {
  if (cache.has(url)) return cache.get(url) as T;
  const res = await fetch(url, { headers: HEADERS, signal });
  if (!res.ok) throw new Error(`미술관 서버가 ${res.status} 로 응답했습니다.`);
  const json = (await res.json()) as T;
  cache.set(url, json);
  return json;
}

export interface SearchResult {
  items: ArtSummary[];
  total: number;
  totalPages: number;
}

export async function search(q: string, page = 1, signal?: AbortSignal): Promise<SearchResult> {
  const json = await getJson<{ data: ArtSummary[]; pagination: { total: number; total_pages: number } }>(searchUrl(q, page), signal);
  // 검색은 1,000건까지만 넘겨 볼 수 있습니다 (문서의 Pagination 항목)
  return { items: showable(json.data), total: json.pagination.total, totalPages: Math.min(json.pagination.total_pages, Math.floor(1000 / 24)) };
}

export async function detail(id: number, signal?: AbortSignal): Promise<ArtDetail> {
  const json = await getJson<{ data: ArtDetail }>(detailUrl(id), signal);
  return json.data;
}

export async function quizPool(theme: string, page: number, signal?: AbortSignal): Promise<ArtSummary[]> {
  const json = await getJson<{ data: ArtSummary[] }>(searchUrl(theme, page, 40), signal);
  return showable(json.data).filter((a) => !!a.artist_title);
}

export interface Question {
  art: ArtSummary;
  options: string[];
  answer: string;
}

/** 작품 하나와 서로 다른 작가 네 명으로 문제를 만듭니다. 작가가 넷보다 적으면 null */
export function buildQuestion(pool: ArtSummary[], rand: () => number = Math.random): Question | null {
  const withArtist = pool.filter((a): a is ArtSummary & { artist_title: string } => !!a.artist_title && !!a.image_id);
  const artists = [...new Set(withArtist.map((a) => a.artist_title))];
  if (artists.length < 4) return null;
  const art = withArtist[Math.floor(rand() * withArtist.length)];
  const others = artists.filter((n) => n !== art.artist_title);
  const picks: string[] = [];
  while (picks.length < 3) {
    const n = others.splice(Math.floor(rand() * others.length), 1)[0];
    picks.push(n);
  }
  const options = [...picks];
  options.splice(Math.floor(rand() * 4), 0, art.artist_title);
  return { art, options, answer: art.artist_title };
}

/** 같은 씨앗이면 같은 수열을 내는 작은 난수기 (mulberry32). 문제를 다시 그려도 바뀌지 않게 씁니다 */
export function seeded(seed: number): () => number {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}
