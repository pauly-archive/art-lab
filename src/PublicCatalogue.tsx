import { useEffect, useMemo, useState } from 'react';
import { Link, useParams, useSearchParams } from 'react-router-dom';
import { isArrayOf, useStored } from './store';
import { loadCommonsCopies } from './commons';
import { Note, PageHeader } from './ui';
import { artworkImage, currentSavedItems, filterCatalogue, imageCredit, isItem, isSaved, type MuseumItem, type Saved } from './catalogue';

const FILES = ['nmk-collection','nmk-exhibitions','met','aic','cma','cma-exhibitions'];
const sources = [
  ['국립중앙박물관','https://www.museum.go.kr/MUSEUM/contents/M3304000000.do'],
  ['메트로폴리탄 미술관','https://www.metmuseum.org/hubs/open-access'],
  ['시카고 미술관','https://api.artic.edu/docs/'],
  ['클리블랜드 미술관','https://www.clevelandart.org/open-access-api'],
];
const PAGE_SIZE = 24;

function ArtImage({ item, large = false }: { item: MuseumItem; large?: boolean }) {
  const thumb = artworkImage(item);
  const full = artworkImage(item, true);
  const primary = large ? full : thumb;
  const alternate = large ? thumb : full;
  const [failed, setFailed] = useState<string[]>([]);
  const src = [primary,alternate].find(url => url && !failed.includes(url)) ?? '';
  return <div className={large ? 'flex min-h-48 items-center justify-center rounded-md bg-[var(--bg-subtle)]' : 'flex aspect-[4/3] items-center justify-center overflow-hidden bg-[var(--bg-subtle)]'}>
    {src ? <img key={src} src={src} alt={item.title} referrerPolicy="no-referrer" loading={large ? 'eager' : 'lazy'} decoding="async"
      className={large ? 'mx-auto max-h-[76vh] w-full object-contain' : 'size-full object-contain p-1'}
      onError={() => setFailed(prev => [...prev, src])} />
      : <p className="muted p-4 text-center text-xs">{primary ? '이미지를 불러오지 못했습니다.' : '공개 이미지가 확인되지 않았습니다.'}</p>}
  </div>;
}

function ItemRecord({ item, record, toggle, onNote }: { item: MuseumItem; record?: Saved; toggle: () => void; onNote: (note: string) => void }) {
  return <>
    <div className="mt-3 flex flex-wrap items-center gap-2">
      <button className="btn" type="button" aria-pressed={!!record} onClick={toggle}>{record ? '내 목록에서 빼기' : '내 목록에 추가'}</button>
      <a href={item.url} className="link text-sm" target="_blank" rel="noreferrer">원본 자료 보기</a>
    </div>
    {record ? <label className="mt-3 block"><span className="label">내 감상 기록</span><textarea className="input" rows={5} value={record.note} onChange={e => onNote(e.target.value)} /></label> : null}
  </>;
}

function typeLabel(item: MuseumItem) {
  const dates = item.date.match(/\d{4}-\d{2}-\d{2}/g);
  if (item.type !== '전시' || dates?.length !== 2) return item.type;
  const today = new Date().toISOString().slice(0,10);
  return dates[1]! < today ? '전시 / 종료' : dates[0]! > today ? '전시 / 예정' : '전시 / 진행 중';
}

export function PublicCatalogue() {
  const { museumItemId } = useParams();
  const [params, setParams] = useSearchParams();
  const [items,setItems] = useState<MuseumItem[]>([]);
  const [updated,setUpdated] = useState<string[]>([]);
  const [loading,setLoading] = useState(true);
  const [failedCount,setFailedCount] = useState(0);
  const museum = params.get('museum') || '전체';
  const kind = params.get('kind') || '전체';
  const query = params.get('q') || '';
  const onlyImages = params.get('images') === '1';
  const page = Math.max(1, Math.floor(Number(params.get('page')) || 1));
  const [saved,setSaved] = useStored<Saved[]>('public-museum-records',[],isArrayOf(isSaved));
  const change = (key: string, value: string) => {
    const next = new URLSearchParams(params);
    if (value) next.set(key,value); else next.delete(key);
    if (key !== 'page') next.delete('page');
    setParams(next, { replace: true });
  };
  const search = params.toString() ? '?' + params.toString() : '';
  useEffect(() => {
    const ctl = new AbortController();
    Promise.all([loadCommonsCopies(), Promise.allSettled(FILES.map(async f => {
      const r = await fetch(import.meta.env.BASE_URL + 'data/' + f + '.json',{signal:ctl.signal});
      if (!r.ok) throw new Error(f);
      const data = await r.json() as { items: unknown[]; updatedAt: string };
      return { items: data.items.filter(isItem), updatedAt: data.updatedAt };
    }))]).then(([copies,results]) => {
      if (ctl.signal.aborted) return;
      const success = results.flatMap(r=>r.status==='fulfilled'?[r.value]:[]);
      setItems(success.flatMap(r=>r.items).map(x=>({...x,commons:copies[x.id]})));
      setUpdated(success.map(r=>r.updatedAt).filter(Boolean));
      setFailedCount(FILES.length-success.length);
      setLoading(false);
    });
    return () => ctl.abort();
  },[]);
  useEffect(() => { if (museumItemId) window.scrollTo(0,0); }, [museumItemId]);

  const savedItems = useMemo(() => currentSavedItems(items,saved), [items,saved]);
  const available = kind==='내 목록' ? savedItems : items;
  const filtered = useMemo(() => filterCatalogue(available,museum,kind,query,onlyImages), [available,museum,kind,query,onlyImages]);
  const lastPage = Math.max(1,Math.ceil(filtered.length/PAGE_SIZE));
  const currentPage = Math.min(page,lastPage);
  const visible = filtered.slice((currentPage-1)*PAGE_SIZE,currentPage*PAGE_SIZE);
  const found = items.find(x=>x.id===museumItemId) ?? savedItems.find(x=>x.id===museumItemId);
  const selectedIndex = found ? filtered.findIndex(x=>x.id===found.id) : -1;
  const previousItem = selectedIndex > 0 ? filtered[selectedIndex-1] : undefined;
  const nextItem = selectedIndex >= 0 ? filtered[selectedIndex+1] : undefined;
  const detailLink = (id: string) => '/museum/' + encodeURIComponent(id) + search;
  const toggle = (x: MuseumItem) => setSaved(prev=>prev.some(r=>r.id===x.id)?prev.filter(r=>r.id!==x.id):[...prev,{id:x.id,title:x.title,note:'',item:x}]);
  const showPage = (n: number) => { change('page',String(n)); window.scrollTo(0,0); };

  if (museumItemId) return <>
    <div className="mb-4 flex flex-wrap gap-2"><Link to={'/'+search} className="btn">목록으로</Link></div>
    {loading && !found ? <p className="muted">자료를 불러오는 중입니다.</p> : null}
    {!loading && !found ? <Note>해당 자료를 찾지 못했습니다. 목록에서 다시 선택해 주세요.</Note> : null}
    {found ? <>
      <PageHeader title={found.title} desc={found.museum + ' / ' + typeLabel(found)} />
      <div className="grid items-start gap-5 lg:grid-cols-[minmax(0,1.8fr)_minmax(0,1fr)]">
        <figure className="min-w-0">
          <ArtImage key={found.id+artworkImage(found,true)} item={found} large />
          {artworkImage(found) ? <figcaption className="muted mt-2 text-xs">{imageCredit(found)} <a href={found.url} className="link" target="_blank" rel="noreferrer">출처 확인</a>{found.commons ? <> / <a href={found.commons.source} className="link" target="_blank" rel="noreferrer">이미지 출처</a></> : null}</figcaption> : null}
        </figure>
        <section className="min-w-0">
          <dl className="divide-y divide-[var(--border)] border-y border-[var(--border)] text-sm">
            {[[found.type==='전시'?'전시 정보':'작가',found.artist],['제작 시기 또는 기간',found.date],['소장 기관',found.museum]].filter(([,v])=>v).map(([label,value])=><div className="grid grid-cols-[6rem_1fr] gap-2 py-2" key={label}><dt className="muted">{label}</dt><dd>{value}</dd></div>)}
          </dl>
          <ItemRecord item={found} record={saved.find(r=>r.id===found.id)} toggle={()=>toggle(found)} onNote={note=>setSaved(prev=>prev.map(r=>r.id===found.id?{...r,note}:r))}/>
          {selectedIndex >= 0 ? <div className="mt-5 flex flex-wrap gap-2">
            {previousItem ? <Link className="btn" to={detailLink(previousItem.id)}>이전 작품</Link> : null}
            {nextItem ? <Link className="btn" to={detailLink(nextItem.id)}>다음 작품</Link> : null}
          </div> : null}
        </section>
      </div>
    </> : null}
  </>;

  return <>
    <PageHeader title="박물관과 미술관" desc="작품을 선택하면 이 사이트에서 크게 감상하고 기록할 수 있습니다." actions={<Link className="btn" to="/aic">시카고 작품 검색</Link>}/>
    <div className="grid gap-2 sm:grid-cols-3">
      <label><span className="label">기관</span><select className="input" value={museum} onChange={e=>change('museum',e.target.value)}><option>전체</option>{sources.map(s=><option key={s[0]}>{s[0]}</option>)}</select></label>
      <label><span className="label">분류</span><select className="input" value={kind} onChange={e=>change('kind',e.target.value)}>{['전체','소장품','한국 작품','작품','전시','내 목록'].map(k=><option key={k}>{k}</option>)}</select></label>
      <label><span className="label">작품 또는 전시 검색</span><input className="input" value={query} onChange={e=>change('q',e.target.value)} /></label>
    </div>
    <div className="my-3 flex flex-wrap items-center justify-between gap-2">
      <label className="flex cursor-pointer items-center gap-2 text-sm"><input type="checkbox" checked={onlyImages} onChange={e=>change('images',e.target.checked?'1':'')} /> 이미지 있는 작품만</label>
      <p className="muted text-xs" aria-live="polite">전체 {items.length.toLocaleString()}건 / 공개 이미지 {items.filter(x=>artworkImage(x)).length.toLocaleString()}건 / 표시 {filtered.length.toLocaleString()}건</p>
    </div>
    {loading ? <p className="muted">자료를 불러오는 중입니다.</p> : null}
    {failedCount>0 ? <Note>일부 기관 자료를 불러오지 못했습니다. 불러온 자료와 내 기록은 그대로 표시합니다.</Note> : null}
    {!loading && !filtered.length ? <Note>해당하는 자료가 없습니다. 기관 또는 검색 조건을 바꿔 주세요.</Note> : null}
    <ul className="grid grid-cols-2 gap-x-3 gap-y-5 sm:grid-cols-3 lg:grid-cols-4">
      {visible.map(x=> <li key={x.id} className="min-w-0 border-b border-[var(--border)] pb-3">
        <Link to={detailLink(x.id)} className="group block rounded-sm">
          <ArtImage key={x.id+artworkImage(x)} item={x} />
          <p className="muted mt-2 text-xs">{x.museum} / {typeLabel(x)}</p>
          <h2 className="mt-1 text-sm font-medium group-hover:underline">{x.title}</h2>
          <p className="muted text-xs">{[x.artist,x.date].filter(Boolean).join(' / ')}</p>
        </Link>
        {artworkImage(x) ? <p className="faint mt-1 text-xs">{imageCredit(x)}{x.commons ? <> / <a href={x.commons.source} className="link" target="_blank" rel="noreferrer">이미지 출처</a></> : null}</p> : null}
        <button className="btn mt-2 w-full" type="button" aria-pressed={saved.some(r=>r.id===x.id)} onClick={()=>toggle(x)}>{saved.some(r=>r.id===x.id)?'내 목록에서 빼기':'내 목록에 추가'}</button>
      </li>)}
    </ul>
    {lastPage > 1 ? <div className="mt-5 flex items-center justify-center gap-3"><button className="btn" disabled={currentPage===1} onClick={()=>showPage(currentPage-1)}>이전</button><span className="muted text-sm">{currentPage} / {lastPage} 페이지</span><button className="btn" disabled={currentPage===lastPage} onClick={()=>showPage(currentPage+1)}>다음</button></div> : null}
    <details className="more mt-6 border-t border-[var(--border)] pt-3">
      <summary>자료 출처와 이미지 이용 조건</summary>
      <p className="muted mt-2 text-sm">국립중앙박물관은 작품별 공공누리 제1유형 표시를 확인한 이미지만 표시합니다. 해외 작품은 공개 도메인 이미지로 연결합니다. 시카고 작품은 공식 작품 ID와 일치하는 Wikimedia Commons 공개 도메인 이미지도 활용합니다. 이미지 이용 조건이 확인되지 않은 자료의 경우 원본에서 확인할 수 있습니다.</p>
      <ul className="mt-2 text-sm">{sources.map(([name,url])=><li key={name}><a className="link" href={url} target="_blank" rel="noreferrer">{name}</a></li>)}</ul>
      {updated.length ? <p className="muted mt-2 text-xs">마지막 수집 {new Date([...updated].sort().at(-1)!).toLocaleDateString('ko-KR')}</p> : null}
    </details>
  </>;
}
