import { useEffect, useId, useMemo, useRef, useState, type Dispatch, type FormEvent, type SetStateAction } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import { AicArtworkImage } from './AicArtworkImage';
import { ArtImage } from './ArtImage';
import { artworkImage, imageCredit, isSaved, type MuseumItem, type Saved } from './catalogue';
import { useCurrentItems } from './catalogueFiles';
import {
  addCollection, checkName, deleteCollection, filterOptions, filterWorks, isCollectionList, removeEverywhere, renameCollection, sortWorks,
  toggleInCollection, buildWorks, NAME_MAX, SORTS, type Collection, type Work, type WorkSort,
} from './favorites';
import type { Fav } from './records';
import { canCompare, compareLink, MAX_COMPARE, MIN_COMPARE } from './compare';
import { isArrayOf, newId, useStored } from './store';
import { Field, Note, PageHeader, Section } from './ui';

export const useMuseumList = () => useStored<Saved[]>('public-museum-records', [], isArrayOf(isSaved));
export const useCollections = () => useStored<Collection[]>('collections', [], isCollectionList);

/** 담을 때 저장한 이미지 주소는 쓰지 않고 지금 자료에서 이용 조건이 확인된 이미지만 씁니다 */
export function currentItemOf(saved: Saved, items: Map<string, MuseumItem>): MuseumItem {
  return items.get(saved.id) ?? { ...saved.item, image: '', imageLarge: '', imageLicense: '', commons: undefined };
}

function WorkImage({ work, fav, items, loading }: { work: Work; fav: Fav | undefined; items: Map<string, MuseumItem>; loading: boolean }) {
  if (work.saved) {
    if (loading) return <div className="flex aspect-[4/3] items-center justify-center bg-[var(--bg-subtle)]"><p className="muted p-2 text-xs">이미지를 불러오는 중입니다.</p></div>;
    const item = currentItemOf(work.saved, items);
    return <ArtImage key={item.id + artworkImage(item)} item={item} />;
  }
  if (fav?.image_id) return <AicArtworkImage id={fav.id} imageId={fav.image_id} alt={fav.title} sourceLink={false} className="aspect-[4/3] w-full object-contain" />;
  return <div className="flex aspect-[4/3] items-center justify-center bg-[var(--bg-subtle)]"><p className="muted p-2 text-xs">공개 이미지가 확인되지 않았습니다.</p></div>;
}

/** 작품 카드의 모음 넣고 빼기. 펼친 칸은 Esc 로 닫고 버튼으로 돌아갑니다 */
function CollectionPicker({ work, collections, onToggle }: { work: Work; collections: Collection[]; onToggle: (id: string) => void }) {
  const [open, setOpen] = useState(false);
  const button = useRef<HTMLButtonElement>(null);
  const panel = useId();
  const count = collections.filter((c) => c.items.includes(work.key)).length;
  return (
    <div
      onKeyDown={(e) => {
        if (e.key === 'Escape' && open) {
          e.stopPropagation();
          setOpen(false);
          button.current?.focus();
        }
      }}
    >
      <button ref={button} type="button" className="btn btn-sm" aria-expanded={open} aria-controls={panel} onClick={() => setOpen((v) => !v)}>
        {count ? `모음 ${count}곳` : '모음에 넣기'}
      </button>
      <div id={panel} hidden={!open} className="mt-2 rounded-md border border-[var(--border)] p-2 text-sm">
        {collections.length === 0 ? (
          <p className="muted text-xs">먼저 위에서 모음을 만들어 주세요.</p>
        ) : (
          <fieldset>
            <legend className="sr-only">넣을 모음: {work.title}</legend>
            <ul className="space-y-1">
              {collections.map((c) => (
                <li key={c.id}>
                  <label className="flex cursor-pointer items-center gap-2">
                    <input type="checkbox" checked={c.items.includes(work.key)} onChange={() => onToggle(c.id)} />
                    <span className="min-w-0 break-words">{c.name}</span>
                  </label>
                </li>
              ))}
            </ul>
          </fieldset>
        )}
      </div>
    </div>
  );
}

function CollectionBar({
  works, collections, setCollections, active, pick, say,
}: {
  works: Work[];
  collections: Collection[];
  setCollections: Dispatch<SetStateAction<Collection[]>>;
  active: Collection | null;
  pick: (id: string) => void;
  say: (msg: string) => void;
}) {
  const [name, setName] = useState('');
  const [error, setError] = useState('');
  const [renaming, setRenaming] = useState(false);
  const [newName, setNewName] = useState('');
  const [renameError, setRenameError] = useState('');
  const renameInput = useRef<HTMLInputElement>(null);
  const renameButton = useRef<HTMLButtonElement>(null);
  useEffect(() => {
    if (renaming) renameInput.current?.focus();
  }, [renaming]);
  const closeRename = () => {
    setRenaming(false);
    renameButton.current?.focus();
  };
  const keys = new Set(works.map((w) => w.key));
  const sizeOf = (c: Collection) => c.items.filter((k) => keys.has(k)).length;

  const create = (e: FormEvent) => {
    e.preventDefault();
    const problem = checkName(collections, name);
    setError(problem ?? '');
    if (problem) return;
    setCollections((list) => addCollection(list, name, newId()));
    say(`모음을 만들었습니다: ${name.trim()}. 작품 카드의 모음에 넣기로 작품을 넣습니다.`);
    setName('');
  };
  const rename = (e: FormEvent) => {
    e.preventDefault();
    if (!active) return;
    const problem = checkName(collections, newName, active.id);
    setRenameError(problem ?? '');
    if (problem) return;
    setCollections((list) => renameCollection(list, active.id, newName));
    say(`모음 이름을 바꿨습니다: ${newName.trim()}`);
    closeRename();
  };
  const remove = () => {
    if (!active) return;
    if (!window.confirm(`${active.name} 모음을 지울까요? 모음만 지우고 작품은 즐겨찾기에 그대로 둡니다.`)) return;
    setCollections((list) => deleteCollection(list, active.id));
    pick('');
    say(`모음을 지웠습니다: ${active.name}. 작품은 즐겨찾기에 그대로 있습니다.`);
  };

  return (
    <Section title="모음">
      <ul className="flex flex-wrap gap-2" aria-label="볼 모음">
        <li>
          <button type="button" className="chip" aria-pressed={!active} onClick={() => pick('')}>
            전체 {works.length}
          </button>
        </li>
        {collections.map((c) => (
          <li key={c.id} className="min-w-0">
            <button type="button" className="chip max-w-full break-all" aria-pressed={active?.id === c.id} onClick={() => { setRenaming(false); pick(c.id); }}>
              {c.name} {sizeOf(c)}
            </button>
          </li>
        ))}
      </ul>
      {active ? (
        <div className="mt-3 flex flex-wrap items-center gap-2">
          <h3 className="h3 min-w-0 break-words">{active.name}</h3>
          <button ref={renameButton} type="button" className="btn btn-sm" aria-expanded={renaming} onClick={() => { setNewName(active.name); setRenameError(''); setRenaming((v) => !v); }}>
            이름 바꾸기
          </button>
          <button type="button" className="btn btn-sm" onClick={remove}>
            모음 지우기
          </button>
        </div>
      ) : null}
      {active && renaming ? (
        <form className="mt-2 flex flex-wrap items-end gap-2" onSubmit={rename}>
          <Field label="새 이름" className="min-w-0 flex-1 basis-56">
            <input
              ref={renameInput} className="input w-full" value={newName} maxLength={NAME_MAX} aria-invalid={!!renameError} aria-describedby={renameError ? 'rename-error' : undefined}
              onChange={(e) => setNewName(e.target.value)} onKeyDown={(e) => { if (e.key === 'Escape') closeRename(); }}
            />
          </Field>
          <button type="submit" className="btn">저장</button>
          <button type="button" className="btn" onClick={closeRename}>취소</button>
          {renameError ? <p id="rename-error" className="w-full text-xs" role="alert">{renameError}</p> : null}
        </form>
      ) : null}
      <form className="mt-3 flex flex-wrap items-end gap-2" onSubmit={create}>
        <Field label="새 모음 이름" className="min-w-0 flex-1 basis-56">
          <input className="input w-full" value={name} maxLength={NAME_MAX} aria-invalid={!!error} aria-describedby={error ? 'create-error' : undefined} onChange={(e) => setName(e.target.value)} />
        </Field>
        <button type="submit" className="btn">만들기</button>
        {error ? <p id="create-error" className="w-full text-xs" role="alert">{error}</p> : null}
      </form>
    </Section>
  );
}

export function FavoritesPage({ favs, setFavs }: { favs: Fav[]; setFavs: Dispatch<SetStateAction<Fav[]>> }) {
  const [museum, setMuseum] = useMuseumList();
  const [collections, setCollections] = useCollections();
  const [params, setParams] = useSearchParams();
  const [msg, setMsg] = useState('');
  const works = useMemo(() => buildWorks(favs, museum), [favs, museum]);
  const savedIds = useMemo(() => museum.map((r) => r.id), [museum]);
  const current = useCurrentItems(savedIds);
  const favById = new Map(favs.map((f) => [f.id, f]));

  const active = collections.find((c) => c.id === params.get('c')) ?? null;
  const filter = { museum: params.get('museum') ?? '', artist: params.get('artist') ?? '', era: params.get('era') ?? '' };
  const sort: WorkSort = SORTS.find((s) => s.value === params.get('sort'))?.value ?? 'added';
  const base = active ? works.filter((w) => active.items.includes(w.key)) : works;
  const options = filterOptions(base);
  const shown = sortWorks(filterWorks(base, filter), sort, active?.items);
  const filtered = !!(filter.museum || filter.artist || filter.era);
  // 비교할 작품은 주소(?pick=)에 남겨 비교 화면에서 돌아와도 그대로 둡니다
  const keys = new Set(works.map((w) => w.key));
  const picked = [...new Set((params.get('pick') ?? '').split(','))].filter((k) => canCompare(k) && keys.has(k)).slice(0, MAX_COMPARE);
  const togglePick = (key: string) => change('pick', (picked.includes(key) ? picked.filter((k) => k !== key) : [...picked, key]).join(','));
  const comparable = works.filter((w) => canCompare(w.key));
  const inCollection = active ? base.filter((w) => canCompare(w.key)) : [];

  const change = (key: string, value: string) => {
    const next = new URLSearchParams(params);
    if (value) next.set(key, value);
    else next.delete(key);
    setParams(next, { replace: true });
  };
  const clearFilters = () => {
    const next = new URLSearchParams(params);
    for (const k of ['museum', 'artist', 'era']) next.delete(k);
    setParams(next, { replace: true });
  };
  const removeWork = (w: Work) => {
    if (w.favId !== null) setFavs((list) => list.filter((f) => f.id !== w.favId));
    if (w.saved) setMuseum((list) => list.filter((r) => r.id !== w.key));
    setCollections((list) => removeEverywhere(list, w.key));
    setMsg(`즐겨찾기에서 뺐습니다: ${w.title}`);
  };
  // 지금 값이 선택지에 없으면(다른 모음으로 옮겼을 때) 그 값도 보여 줘서 무엇으로 거르는지 알 수 있게 합니다
  const withValue = (list: string[], value: string) => (value && !list.includes(value) ? [...list, value] : list);

  return (
    <>
      <PageHeader
        title="즐겨찾기"
        desc="시카고 작품 검색에서 즐겨찾기한 작품과 박물관 둘러보기에서 내 목록에 담은 자료를 함께 봅니다. 미술관 서버가 멈춰도 목록은 이 브라우저에 남아 있고, 로그인하면 모음도 함께 동기화합니다."
      />
      <CollectionBar works={works} collections={collections} setCollections={setCollections} active={active} pick={(id) => change('c', id)} say={setMsg} />
      <p className="muted mt-2 min-h-5 text-xs" role="status">{msg}</p>
      <Section title={active ? `${active.name} 작품` : '작품'}>
        {base.length > 0 ? (
          <>
            <div className="grid grid-cols-2 gap-2 sm:grid-cols-4">
              <Field label="소장처">
                <select className="input w-full" value={filter.museum} onChange={(e) => change('museum', e.target.value)}>
                  <option value="">전체</option>
                  {withValue(options.museums, filter.museum).map((m) => <option key={m} value={m}>{m}</option>)}
                </select>
              </Field>
              <Field label="작가">
                <select className="input w-full" value={filter.artist} onChange={(e) => change('artist', e.target.value)}>
                  <option value="">전체</option>
                  {withValue(options.artists, filter.artist).map((a) => <option key={a} value={a}>{a}</option>)}
                </select>
              </Field>
              <Field label="시대">
                <select className="input w-full" value={filter.era} onChange={(e) => change('era', e.target.value)}>
                  <option value="">전체</option>
                  {withValue(options.eras, filter.era).map((x) => <option key={x} value={x}>{x}</option>)}
                </select>
              </Field>
              <Field label="정렬">
                <select className="input w-full" value={sort} onChange={(e) => change('sort', e.target.value === 'added' ? '' : e.target.value)}>
                  {SORTS.map((s) => <option key={s.value} value={s.value}>{s.label}</option>)}
                </select>
              </Field>
            </div>
            <div className="mt-2 flex min-h-8 flex-wrap items-center justify-between gap-2">
              <p className="muted text-xs" aria-live="polite">
                {filtered ? `${base.length}개 중 ${shown.length}개를 보여 줍니다.` : `${base.length}개를 보여 줍니다.`}
              </p>
              {filtered ? <button type="button" className="btn btn-sm" onClick={clearFilters}>거르기 풀기</button> : null}
            </div>
            {comparable.length >= MIN_COMPARE ? (
              <div className="mt-2 flex flex-wrap items-center gap-2 rounded-md border border-[var(--border)] px-3 py-2 text-sm">
                <p className="mr-auto" aria-live="polite">
                  비교할 작품 {picked.length}개를 골랐습니다. 작품 카드의 비교에 넣기로 {MIN_COMPARE}개에서 {MAX_COMPARE}개까지 고릅니다.
                </p>
                {active && inCollection.length >= MIN_COMPARE && inCollection.length <= MAX_COMPARE ? (
                  <Link className="btn btn-sm" to={compareLink(inCollection.map((w) => w.key))}>이 모음 비교</Link>
                ) : null}
                {picked.length ? <button type="button" className="btn btn-sm" onClick={() => change('pick', '')}>고르기 풀기</button> : null}
                {picked.length >= MIN_COMPARE ? <Link className="btn btn-primary btn-sm" to={compareLink(picked)}>비교 보기</Link> : null}
              </div>
            ) : null}
          </>
        ) : null}
        {current.failed.length ? <Note>일부 기관 자료를 불러오지 못해 그 기관 작품은 이미지 없이 보여 줍니다.</Note> : null}
        {works.length === 0 ? (
          <p className="muted text-sm">아직 즐겨찾기한 작품이 없습니다. 박물관 둘러보기의 내 목록에 추가나 시카고 작품 검색의 즐겨찾기를 눌러 주세요.</p>
        ) : base.length === 0 ? (
          <p className="muted text-sm">이 모음에 아직 작품이 없습니다. 전체에서 작품 카드의 모음에 넣기를 눌러 넣어 주세요.</p>
        ) : shown.length === 0 ? (
          <p className="muted text-sm">조건에 맞는 작품이 없습니다. 거르기를 풀어 주세요.</p>
        ) : (
          <ul className="mt-2 grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-4">
            {shown.map((w) => {
              const item = w.saved && !current.loading ? currentItemOf(w.saved, current.items) : null;
              return (
                <li key={w.key} className="panel flex min-w-0 flex-col overflow-hidden">
                  <Link to={w.link} className="block bg-[var(--bg-subtle)]" tabIndex={-1} aria-hidden="true">
                    <WorkImage work={w} fav={w.favId !== null ? favById.get(w.favId) : undefined} items={current.items} loading={current.loading} />
                  </Link>
                  <div className="flex flex-1 flex-col gap-1 p-3">
                    <h3 className="text-sm font-medium">
                      <Link to={w.link} className="line-clamp-2 hover:underline">{w.title}</Link>
                    </h3>
                    <p className="faint text-xs">{[w.museum, w.artist, w.date].filter(Boolean).join(' / ')}</p>
                    {item && artworkImage(item) ? <p className="faint text-xs">{imageCredit(item)}</p> : null}
                    {w.note.trim() ? <p className="muted line-clamp-2 text-xs">{w.note}</p> : null}
                    <span className="flex-1" />
                    {canCompare(w.key) ? (
                      <label className="mt-1 flex cursor-pointer items-center gap-1.5 text-xs">
                        <input
                          type="checkbox" checked={picked.includes(w.key)} disabled={!picked.includes(w.key) && picked.length >= MAX_COMPARE}
                          onChange={() => togglePick(w.key)}
                        />
                        비교에 넣기<span className="sr-only">: {w.title}</span>
                      </label>
                    ) : null}
                    <div className="mt-1 flex flex-wrap gap-2">
                      <CollectionPicker work={w} collections={collections} onToggle={(id) => setCollections((list) => toggleInCollection(list, id, w.key))} />
                      {active ? (
                        <button type="button" className="btn btn-sm" onClick={() => { setCollections((list) => toggleInCollection(list, active.id, w.key)); setMsg(`${active.name} 모음에서 뺐습니다: ${w.title}`); }}>
                          모음에서 빼기
                        </button>
                      ) : null}
                      <button type="button" className="btn btn-sm" onClick={() => removeWork(w)}>
                        즐겨찾기에서 빼기
                      </button>
                    </div>
                  </div>
                </li>
              );
            })}
          </ul>
        )}
      </Section>
    </>
  );
}
