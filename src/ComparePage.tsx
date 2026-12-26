import type { ReactNode } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import { ArtImage } from './ArtImage';
import { aicPath, imageUrl } from './aic';
import { artworkImage, imageCredit, museumPath, type MuseumItem } from './catalogue';
import { useCurrentItems } from './catalogueFiles';
import { museumOfId, parseIds, useFacts, MAX_COMPARE, MIN_COMPARE, type FactState } from './compare';
import { useMuseumList } from './FavoritesPage';
import type { Fav } from './records';
import { Note, PageHeader, TextLink } from './ui';

export const NO_DATA = '자료 없음';
const LOADING = '불러오는 중';

interface Column {
  id: string;
  title: string;
  /** 앱 안의 상세 화면. 없으면 제목만 보여 줍니다 */
  link: string;
  artist: string;
  date: string;
  medium: string;
  dimensions: string;
  museum: string;
  /** 소장처의 작품 페이지 */
  url: string;
  /** 이미지 허용 규칙을 거친 자료. null 이면 이미지를 아직 모릅니다(불러오는 중) */
  image: MuseumItem | null;
  /** 작품 정보가 CC0 인 기관 */
  cc0: boolean;
}

const pick = (...xs: (string | undefined)[]) => xs.find((x) => x && x.trim()) ?? '';

function columnOf(
  id: string,
  current: { items: Map<string, MuseumItem>; copies: Record<string, MuseumItem['commons']>; loading: boolean },
  stored: { title: string; artist: string; date: string; url: string } | undefined,
  fact: FactState | undefined,
  factsLoading: boolean,
): Column {
  const [kind, n = ''] = id.split('-');
  const item = current.items.get(id);
  const facts = fact?.status === 'done' ? fact.facts : null;
  const later = (value: string | undefined) => value || (factsLoading ? LOADING : NO_DATA);
  // 시카고 작품은 상세 화면과 같이 공개 도메인이고 이미지 번호가 있을 때만 이미지를 씁니다. 다른 기관은 지금 공개 자료 파일의 이미지만 씁니다
  let image: MuseumItem | null = null;
  const base: MuseumItem = { id, museum: museumOfId(id), title: pick(item?.title, stored?.title, facts?.title), artist: '', date: '', image: '', url: '', type: '작품' };
  if (item) image = item;
  else if (kind === 'aic' && facts?.publicDomain && facts.imageId) image = { ...base, image: imageUrl(facts.imageId, 400), commons: current.copies[id] };
  else if (!current.loading && (kind !== 'aic' || !factsLoading)) image = base;
  const title = pick(item?.title, stored?.title, facts?.title);
  return {
    id,
    title: title || `${museumOfId(id)} ${n}`,
    link: item ? museumPath(id) : kind === 'aic' ? aicPath(Number(n)) : '',
    artist: later(pick(item?.artist, stored?.artist, facts?.artist)),
    date: later(pick(item?.date, stored?.date, facts?.date)),
    medium: kind === 'nmk' ? NO_DATA : later(facts?.medium),
    dimensions: kind === 'nmk' ? NO_DATA : later(facts?.dimensions),
    museum: museumOfId(id),
    url: pick(item?.url, stored?.url, facts?.url),
    image,
    cc0: kind !== 'nmk',
  };
}

export function ComparePage({ favs }: { favs: Fav[] }) {
  const [params, setParams] = useSearchParams();
  const { ids, invalid, extra } = parseIds(params.get('ids'));
  const [museum] = useMuseumList();
  const current = useCurrentItems(ids);
  const facts = useFacts(ids);
  const stored = new Map<string, { title: string; artist: string; date: string; url: string }>();
  for (const f of favs) stored.set(`aic-${f.id}`, { title: f.title, artist: f.artist, date: f.date, url: `https://www.artic.edu/artworks/${f.id}` });
  for (const r of museum) stored.set(r.id, { title: r.title, artist: r.item.artist, date: r.item.type === '전시' ? '' : r.item.date, url: r.item.url });
  const columns = ids.map((id) => columnOf(id, current, stored.get(id), facts?.[id], facts === null));
  const failed = columns.filter((c) => facts?.[c.id]?.status === 'failed').map((c) => c.title);
  const remove = (id: string) => {
    const next = new URLSearchParams(params);
    next.set('ids', ids.filter((x) => x !== id).join(','));
    setParams(next, { replace: true });
  };

  const rows: [string, (c: Column) => ReactNode][] = [
    ['이미지', (c) => (c.image ? <ArtImage key={c.image.id + artworkImage(c.image)} item={c.image} /> : <p className="muted text-xs">이미지를 불러오는 중입니다.</p>)],
    ['작가', (c) => c.artist],
    ['제작 연도', (c) => c.date],
    ['재료와 기법', (c) => c.medium],
    ['크기', (c) => c.dimensions],
    ['소장처', (c) => c.museum],
    [
      '라이선스와 출처',
      (c) => (
        <ul className="space-y-1">
          <li>이미지: {c.image ? (artworkImage(c.image) ? imageCredit(c.image).replace(/^(출처|소장): /, '') : '보여 줄 수 있는 공개 이미지 없음') : LOADING}</li>
          <li>작품 정보: {c.cc0 ? `${c.museum}, CC0` : `${c.museum} 공개 자료`}</li>
          {c.url ? <li><a className="link" href={c.url} target="_blank" rel="noreferrer">소장처 작품 페이지<span className="sr-only">: {c.title} (새 창)</span></a></li> : null}
          {c.image?.commons && artworkImage(c.image) === c.image.commons.image ? (
            <li><a className="link" href={c.image.commons.source} target="_blank" rel="noreferrer">이미지 원본<span className="sr-only">: {c.title}, Wikimedia Commons (새 창)</span></a></li>
          ) : null}
        </ul>
      ),
    ],
  ];

  return (
    <>
      <PageHeader title="비교 보기" desc="즐겨찾기에서 고른 작품 2개에서 4개를 나란히 봅니다. 이 주소를 저장하면 같은 비교를 다시 엽니다." actions={<TextLink to="/favorites">즐겨찾기로</TextLink>} />
      {invalid ? <Note tone="warn">알 수 없는 작품 주소 {invalid}개는 뺐습니다.</Note> : null}
      {extra ? <Note tone="warn">비교는 {MAX_COMPARE}개까지 합니다. 주소의 앞 {MAX_COMPARE}개만 보여 줍니다.</Note> : null}
      {ids.length < MIN_COMPARE ? (
        <Note>
          비교할 작품을 {MIN_COMPARE}개에서 {MAX_COMPARE}개까지 골라 주세요. <Link className="link" to="/favorites">즐겨찾기</Link>에서 작품 카드의 비교에 넣기를 누른 뒤 비교 보기를 누릅니다.
        </Note>
      ) : null}
      {ids.length > 0 ? (
        <>
          {failed.length ? <Note tone="warn">기관 서버에서 정보를 받지 못한 작품이 있어 그 값은 자료 없음으로 보여 줍니다: {failed.join(', ')}</Note> : null}
          {current.failed.length ? <Note tone="warn">일부 기관 자료 파일을 받지 못해 그 기관 작품은 이미지 없이 보여 줍니다.</Note> : null}
          <div className="relative mt-4 overflow-x-auto rounded-md border border-[var(--border)]" role="region" aria-labelledby="compare-caption" tabIndex={0}>
            <table className="table-ml table-fixed" style={{ minWidth: `${7 + columns.length * 11}rem` }}>
              <caption id="compare-caption" className="sr-only">작품 {columns.length}개 비교. 열은 작품이고 행은 항목입니다</caption>
              <colgroup>
                <col className="w-28" />
                {columns.map((c) => <col key={c.id} />)}
              </colgroup>
              <thead>
                <tr>
                  <th scope="col" className="sticky left-0 z-10 bg-[var(--bg)]">항목</th>
                  {columns.map((c) => (
                    <th key={c.id} scope="col" className="align-top">
                      <span className="block font-medium text-[var(--fg)]">{c.link ? <Link className="hover:underline" to={c.link}>{c.title}</Link> : c.title}</span>
                      <button type="button" className="btn btn-sm mt-1" onClick={() => remove(c.id)} aria-label={`비교에서 빼기: ${c.title}`}>빼기</button>
                    </th>
                  ))}
                </tr>
              </thead>
              <tbody>
                {rows.map(([label, cell]) => (
                  <tr key={label}>
                    <th scope="row" className="sticky left-0 z-10 bg-[var(--bg)] align-top">{label}</th>
                    {columns.map((c) => {
                      const value = cell(c);
                      return <td key={c.id} className={value === NO_DATA ? 'muted' : value === LOADING ? 'faint' : undefined}>{value}</td>;
                    })}
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          <p className="faint mt-2 text-xs">
            재료와 기법과 크기는 비교할 때 각 기관 공개 API 에서 받습니다. 국립중앙박물관 자료는 이 앱이 재료와 크기를 받지 않아 {NO_DATA}으로 보여 줍니다. 좁은 화면에서는 표를 옆으로 밀어 봅니다.
          </p>
        </>
      ) : null}
    </>
  );
}
