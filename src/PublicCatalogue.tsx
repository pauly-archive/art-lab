import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { isArrayOf, isObj, isStr, useStored } from './store';
import { Note, PageHeader, Section } from './ui';

export interface MuseumItem {
  id: string; museum: string; title: string; artist: string; date: string; image: string; url: string; type: string;
}
const isItem = (v: unknown): v is MuseumItem => isObj(v) && ['id','museum','title','artist','date','image','url','type'].every(k => isStr(v[k]));
const FILES = ['nmk-exhibitions','nmk-collection','met','aic','cma','cma-exhibitions'];
const sources = [
  ['국립중앙박물관','https://www.museum.go.kr/MUSEUM/contents/M0202010000.do'],
  ['메트로폴리탄 미술관','https://metmuseum.github.io/'],
  ['시카고 미술관','https://api.artic.edu/docs/'],
  ['클리블랜드 미술관','https://www.clevelandart.org/open-access-api'],
];
type Saved = { id: string; title: string; note: string; item: MuseumItem };
const isSaved = (v: unknown): v is Saved => isObj(v) && isStr(v.id) && isStr(v.title) && isStr(v.note) && isItem(v.item);

export function PublicCatalogue() {
  const [items,setItems] = useState<MuseumItem[]>([]);
  const [updated,setUpdated] = useState<string[]>([]);
  const [loading,setLoading] = useState(true);
  const [museum,setMuseum] = useState('전체');
  const [kind,setKind] = useState('전체');
  const [query,setQuery] = useState('');
  const [page,setPage] = useState(1);
  const [saved,setSaved] = useStored<Saved[]>('public-museum-records',[],isArrayOf(isSaved));
  useEffect(() => {
    const ctl = new AbortController();
    Promise.allSettled(FILES.map(async f => {
      const r = await fetch(import.meta.env.BASE_URL + 'data/' + f + '.json',{signal:ctl.signal});
      if (!r.ok) throw new Error(f);
      const data = await r.json() as { items: unknown[]; updatedAt: string };
      return { items: data.items.filter(isItem), updatedAt: data.updatedAt };
    })).then(results => {
      if (ctl.signal.aborted) return;
      const success = results.flatMap(r=>r.status==='fulfilled'?[r.value]:[]);
      setItems(success.flatMap(r=>r.items));
      setUpdated(success.map(r=>r.updatedAt).filter(Boolean));
      setLoading(false);
    });
    return () => ctl.abort();
  },[]);
  const available = kind==='내 목록' ? saved.map(x=>x.item) : items;
  const filtered = available.filter(x => (museum==='전체'||x.museum===museum)&&(kind==='전체'||kind==='내 목록'||x.type===kind)&&
      (x.title+' '+x.artist+' '+x.museum).toLowerCase().includes(query.toLowerCase()));
  const lastPage = Math.max(1,Math.ceil(filtered.length/30));
  const currentPage = Math.min(page,lastPage);
  const visible = filtered.slice((currentPage-1)*30,currentPage*30);
  const toggle = (x: MuseumItem) => setSaved(prev=>prev.some(r=>r.id===x.id)?prev.filter(r=>r.id!==x.id):[...prev,{id:x.id,title:x.title,note:'',item:x}]);
  return <>
    <PageHeader title="박물관과 미술관" desc="국내외 박물관의 전시와 공개 소장품을 한곳에서 둘러봅니다." actions={<Link className="btn" to="/aic">시카고 작품 검색</Link>}/>
    <div className="grid gap-2 sm:grid-cols-3">
      <label><span className="label">기관</span><select className="input" value={museum} onChange={e=>{setMuseum(e.target.value);setPage(1);}}><option>전체</option>{sources.map(s=><option key={s[0]}>{s[0]}</option>)}</select></label>
      <label><span className="label">분류</span><select className="input" value={kind} onChange={e=>{setKind(e.target.value);setPage(1);}}>{['전체',...new Set(items.map(x=>x.type)),'내 목록'].map(k=><option key={k}>{k}</option>)}</select></label>
      <label><span className="label">작품 또는 전시 검색</span><input className="input" value={query} onChange={e=>{setQuery(e.target.value);setPage(1);}} /></label>
    </div>
    <p className="faint text-xs">공개 수집 자료 {items.length}건, 표시 {filtered.length}건{updated.length ? ' / 마지막 수집 '+new Date(updated.sort().at(-1)!).toLocaleDateString('ko-KR') : ''}</p>
    {loading ? <p className="muted">자료를 불러오는 중입니다.</p> : null}
    {!loading && !filtered.length ? <Note>해당하는 자료가 없습니다. 기관 또는 검색 조건을 바꿔 주세요.</Note> : null}
    <div className="divide-y divide-[var(--border)] border-y border-[var(--border)]">
      {visible.map(x=> {
        const record=saved.find(r=>r.id===x.id);
        const dates=x.date.match(/\d{4}-\d{2}-\d{2}/g);
        const ended=x.type==='전시'&&dates?.length===2&&dates[1]<new Date().toISOString().slice(0,10);
        return <article key={x.id} className="flex flex-wrap items-start gap-3 py-3">
          {x.image ? <img src={x.image} alt={x.title} loading="lazy" className="h-28 w-28 object-contain bg-[var(--bg-subtle)]" /> : null}
          <div className="min-w-0 flex-1">
            <p className="faint text-xs">{x.museum} / {x.type}{ended?' (종료)':x.type==='전시'&&dates?.length===2&&dates[0]>new Date().toISOString().slice(0,10)?' (예정)':''}</p>
            <a href={x.url} className="font-medium hover:underline" target="_blank" rel="noreferrer">{x.title}</a>
            <p className="muted text-sm">{x.artist}{x.artist&&x.date?' / ':''}{x.date}</p>
            {record ? <label className="block mt-2"><span className="label">내 감상 기록</span><textarea className="input" rows={2} value={record.note} onChange={e=>setSaved(prev=>prev.map(r=>r.id===x.id?{...r,note:e.target.value}:r))}/></label> : null}
            <div className="mt-2 flex gap-2"><button className="btn btn-sm" type="button" aria-pressed={!!record} onClick={()=>toggle(x)}>{record?'내 목록에서 빼기':'내 목록에 추가'}</button><a href={x.url} className="link text-sm" target="_blank" rel="noreferrer">원본 자료</a></div>
          </div>
        </article>;
      })}
    </div>
    {lastPage > 1 ? <div className="flex items-center justify-center gap-3"><button className="btn" disabled={currentPage===1} onClick={()=>setPage(currentPage-1)}>이전</button><span className="muted text-sm">{currentPage} / {lastPage} 페이지</span><button className="btn" disabled={currentPage===lastPage} onClick={()=>setPage(currentPage+1)}>다음</button></div> : null}
    <Section title="자료 출처">
      <p className="muted text-sm">국립중앙박물관은 제목과 기간 등 공개 정보와 원본 링크만 수집하며, 이용 조건 확인 전 이미지를 복제하지 않습니다. 해외 작품은 공개 도메인으로 확인된 이미지를 원 제공처에서 표시합니다. 저장한 감상 기록은 로그인 시 내 계정으로 동기화됩니다.</p>
      <ul className="text-sm">{sources.map(([name,url])=><li key={name}><a className="link" href={url} target="_blank" rel="noreferrer">{name}</a></li>)}</ul>
    </Section>
  </>;
}
