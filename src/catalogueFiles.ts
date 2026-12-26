/**
 * 즐겨찾기와 비교 화면이 담은 작품의 지금 공개 자료를 받습니다.
 * 담을 때 저장한 이미지 주소는 이용 조건을 다시 확인하지 않았으므로 쓰지 않고, 지금 배포된 자료 파일에서 같은 ID 를 찾아 씁니다.
 * 필요한 기관 파일만 받고, 받은 파일은 화면을 오가는 동안 다시 받지 않습니다.
 */
import { useEffect, useState } from 'react';
import { isItem, type MuseumItem } from './catalogue';
import { loadCommonsCopies, type CommonsCopy } from './commons';

/** 작품 ID 로 그 작품이 든 자료 파일을 찾습니다. 전시 자료는 이미지가 없어 받지 않습니다 */
export function imageFileOf(id: string): string | null {
  if (/^(nmk|cma)-exhi-/.test(id)) return null;
  if (/^nmk-\d+$/.test(id)) return 'nmk-collection';
  if (/^met-\d+$/.test(id)) return 'met';
  if (/^aic-\d+$/.test(id)) return 'aic';
  if (/^cma-\d+$/.test(id)) return 'cma';
  return null;
}

const cache = new Map<string, Promise<MuseumItem[]>>();
/** 테스트에서만 씁니다 */
export const clearCatalogueCache = () => cache.clear();

function loadFile(name: string): Promise<MuseumItem[]> {
  const hit = cache.get(name);
  if (hit) return hit;
  const p = fetch(import.meta.env.BASE_URL + 'data/' + name + '.json').then(async (r) => {
    if (!r.ok) throw new Error(name);
    const data = (await r.json()) as { items?: unknown };
    return Array.isArray(data.items) ? data.items.filter(isItem) : [];
  });
  // 받지 못하면 다음에 다시 시도합니다
  p.catch(() => cache.delete(name));
  cache.set(name, p);
  return p;
}

export interface CurrentItems {
  items: Map<string, MuseumItem>;
  /** 받지 못한 파일 */
  failed: string[];
  /** 시카고 작품의 위키미디어 공용 대체 이미지. 시카고 작품이 있을 때만 받습니다 */
  copies: Record<string, CommonsCopy>;
}

/** 작품 ID 목록에 필요한 자료 파일 이름 */
export const filesFor = (ids: string[]) => [...new Set(ids.map(imageFileOf).filter((x): x is string => x !== null))].sort();

export async function loadFiles(names: string[]): Promise<CurrentItems> {
  const [copies, results] = await Promise.all([
    names.includes('aic') ? loadCommonsCopies() : Promise.resolve<Record<string, CommonsCopy>>({}),
    Promise.allSettled(names.map(loadFile)),
  ]);
  const items = new Map<string, MuseumItem>();
  const failed: string[] = [];
  results.forEach((r, i) => {
    if (r.status === 'rejected') failed.push(names[i]!);
    else for (const x of r.value) items.set(x.id, { ...x, commons: copies[x.id] });
  });
  return { items, failed, copies };
}

/** 받는 동안 loading 이 참입니다. 파일 하나를 받지 못하면 그 기관 작품만 이미지 없이 보여 줍니다 */
export function useCurrentItems(ids: string[]): CurrentItems & { loading: boolean } {
  const key = filesFor(ids).join(',');
  const [state, setState] = useState<(CurrentItems & { key: string }) | null>(null);
  useEffect(() => {
    if (!key) return;
    let active = true;
    void loadFiles(key.split(',')).then((r) => {
      if (active) setState({ ...r, key });
    });
    return () => { active = false; };
  }, [key]);
  if (!key) return { items: EMPTY, failed: [], copies: {}, loading: false };
  if (!state || state.key !== key) return { items: EMPTY, failed: [], copies: {}, loading: true };
  return { ...state, loading: false };
}

const EMPTY = new Map<string, MuseumItem>();
