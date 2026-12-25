import { useEffect, useMemo, useRef, useState } from 'react';
import { Link, Navigate, Route, Routes, useParams, useSearchParams } from 'react-router-dom';
import { Layout } from './Layout';
import { LoginPage, ReconnectLink } from './LoginPage';
import { PublicCatalogue } from './PublicCatalogue';
import { AicArtworkImage } from './AicArtworkImage';
import { startAutoSync } from './sync';
import { isArrayOf, isNum, isObj, isStr, newId, useStored } from './store';
import { Field, KV, Note, PageHeader, Planned, Section, Segmented, TextLink } from './ui';
import { artworkPage, buildQuestion, seeded, detail, quizPool, search, type ArtDetail, type ArtSummary, type Question, type SearchResult } from './aic';
import { isSaved, museumNotes, museumPath, type Saved } from './catalogue';

const NAV = [
  { to: '/', label: '박물관 둘러보기' },
  { to: '/aic', label: '시카고 작품 검색' },
  { to: '/favorites', label: '즐겨찾기' },
  { to: '/journal', label: '감상 기록' },
  { to: '/quiz', label: '작가 퀴즈' },
  { to: '/login', label: '로그인' },
  { to: '/about', label: '안내와 출처' },
];

interface Fav {
  id: number;
  title: string;
  artist: string;
  date: string;
  image_id: string;
}
interface Entry {
  id: string;
  artId: number;
  artTitle: string;
  date: string;
  text: string;
}
const isFav = (x: unknown): x is Fav => isObj(x) && isNum(x.id) && isStr(x.title) && isStr(x.artist) && isStr(x.date) && isStr(x.image_id);
const isEntry = (x: unknown): x is Entry => isObj(x) && isStr(x.id) && isNum(x.artId) && isStr(x.artTitle) && isStr(x.date) && isStr(x.text);
const today = () => new Date().toISOString().slice(0, 10);

const SOURCE = (
  <p>
    공개 소장품과 전시 자료의 출처는 각 항목에서 확인합니다. 시카고 작품 검색은 Art Institute of Chicago 공개 API를 사용합니다.{' '}
    <a className="link" href="https://api.artic.edu/docs/">API 문서</a>
  </p>
);

export function App() {
  useEffect(() => startAutoSync(), []);
  const [favs, setFavs] = useStored<Fav[]>('favorites', [], isArrayOf(isFav));
  const [entries, setEntries] = useStored<Entry[]>('journal', [], isArrayOf(isEntry));
  const toggleFav = (a: ArtSummary) =>
    setFavs((list) =>
      list.some((f) => f.id === a.id)
        ? list.filter((f) => f.id !== a.id)
        : [{ id: a.id, title: a.title, artist: a.artist_title ?? '작가 미상', date: a.date_display ?? '', image_id: a.image_id ?? '' }, ...list],
    );
  const isFaved = (id: number) => favs.some((f) => f.id === id);

  return (
    <Layout title="Art Lab" nav={NAV} footer={SOURCE} actions={<ReconnectLink />}>
      <Routes>
        <Route path="/" element={<PublicCatalogue />} />
        <Route path="/museum/:museumItemId" element={<PublicCatalogue />} />
        <Route path="/aic" element={<Browse isFaved={isFaved} toggleFav={toggleFav} />} />
        <Route path="/a/:id" element={<Detail isFaved={isFaved} toggleFav={toggleFav} entries={entries} addEntry={(e) => setEntries((l) => [e, ...l])} />} />
        <Route path="/favorites" element={<Favorites favs={favs} remove={(id) => setFavs((l) => l.filter((f) => f.id !== id))} />} />
        <Route path="/journal" element={<JournalPage entries={entries} remove={(id) => setEntries((l) => l.filter((e) => e.id !== id))} />} />
        <Route path="/quiz" element={<Quiz />} />
        <Route path="/login" element={<LoginPage />} />
        <Route path="/sync" element={<Navigate to="/login" replace />} />
        <Route path="/about" element={<About />} />
        <Route path="*" element={<p className="muted">없는 화면입니다. <TextLink to="/">둘러보기로</TextLink></p>} />
      </Routes>
    </Layout>
  );
}

const SUGGEST = ['impressionism', 'landscape', 'portrait', 'still life', 'Monet', 'Hokusai', 'van Gogh'];

/** key 가 바뀔 때마다 한 번 불러옵니다. 결과는 key 와 함께 두어 이전 결과가 섞이지 않게 합니다 */
function useLoad<T>(key: string | null, fn: (signal: AbortSignal) => Promise<T>) {
  const [state, setState] = useState<{ key: string | null; data?: T; error?: string }>({ key: null });
  const fnRef = useRef(fn);
  useEffect(() => {
    fnRef.current = fn;
  });
  useEffect(() => {
    if (key === null) return;
    const ctl = new AbortController();
    fnRef.current(ctl.signal).then(
      (data) => setState({ key, data }),
      (e: unknown) => {
        if (!ctl.signal.aborted) setState({ key, error: e instanceof Error ? e.message : '알 수 없는 오류' });
      },
    );
    return () => ctl.abort();
  }, [key]);
  const current = key !== null && state.key === key;
  return { loading: key !== null && !current, data: current ? state.data : undefined, error: current ? state.error : undefined };
}

function LoadError({ msg }: { msg: string }) {
  return (
    <Note tone="warn">
      미술관 자료를 불러오지 못했습니다. 잠시 뒤 다시 시도해 주세요. 즐겨찾기와 감상 기록은 이 브라우저에 있어서 그대로 볼 수 있습니다. ({msg})
    </Note>
  );
}

function Card({ a, faved, toggle }: { a: ArtSummary; faved: boolean; toggle: () => void }) {
  return (
    <li className="panel flex flex-col overflow-hidden">
      <Link to={`/a/${a.id}`} className="block bg-[var(--bg-subtle)]">
        {a.image_id ? <AicArtworkImage id={a.id} imageId={a.image_id} alt={a.thumbnail?.alt_text ?? a.title} sourceLink={false} className="aspect-[4/3] w-full object-contain" /> : null}
      </Link>
      <div className="flex flex-1 flex-col gap-1 p-3">
        <Link to={`/a/${a.id}`} className="line-clamp-2 text-sm font-medium hover:underline">
          {a.title}
        </Link>
        <p className="faint truncate text-xs">
          {a.artist_title ?? '작가 미상'}
          {a.date_display ? `, ${a.date_display}` : ''}
        </p>
        <span className="flex-1" />
        <button type="button" className="btn btn-sm self-start" aria-pressed={faved} onClick={toggle}>
          {faved ? '즐겨찾기 해제' : '즐겨찾기'}
        </button>
      </div>
    </li>
  );
}

function Browse({ isFaved, toggleFav }: { isFaved: (id: number) => boolean; toggleFav: (a: ArtSummary) => void }) {
  const [params, setParams] = useSearchParams();
  const q = params.get('q') ?? 'impressionism';
  const page = Math.max(1, Number(params.get('page')) || 1);
  const [input, setInput] = useState(q);
  const res = useLoad<SearchResult>(`${q}|${page}`, (s) => search(q, page, s));
  const go = (nq: string, np = 1) => setParams({ q: nq, page: String(np) });

  return (
    <>
      <PageHeader title="둘러보기" desc="시카고 미술관의 공개 도메인 작품을 검색합니다. 검색어는 영어가 잘 맞습니다." />
      <form
        className="flex flex-wrap gap-2"
        onSubmit={(e) => {
          e.preventDefault();
          if (input.trim()) go(input.trim());
        }}
      >
        <input className="input min-w-0 flex-1 basis-56" value={input} onChange={(e) => setInput(e.target.value)} aria-label="검색어" />
        <button type="submit" className="btn btn-primary">
          검색
        </button>
      </form>
      <div className="mt-2">
        <Segmented
          size="sm"
          label="추천 검색어"
          value={SUGGEST.includes(q) ? q : ''}
          onChange={(v) => {
            setInput(v);
            go(v);
          }}
          options={SUGGEST.map((s) => ({ value: s, label: s }))}
        />
      </div>
      {res.loading ? <p className="muted mt-4 text-sm">불러오는 중입니다.</p> : null}
      {res.error ? <LoadError msg={res.error} /> : null}
      {res.data ? (
        <>
          <p className="faint mt-4 text-xs">
            검색 결과 {res.data.total.toLocaleString('ko-KR')}건 중 {page}쪽. 이미지가 없는 작품은 뺐습니다.
          </p>
          {res.data.items.length === 0 ? <p className="muted mt-2 text-sm">보여 줄 작품이 없습니다. 다른 검색어를 써 보세요.</p> : null}
          <ul className="mt-2 grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-4">
            {res.data.items.map((a) => (
              <Card key={a.id} a={a} faved={isFaved(a.id)} toggle={() => toggleFav(a)} />
            ))}
          </ul>
          <div className="mt-4 flex gap-2">
            <button type="button" className="btn" disabled={page <= 1} onClick={() => go(q, page - 1)}>
              이전 쪽
            </button>
            <button type="button" className="btn" disabled={page >= res.data.totalPages} onClick={() => go(q, page + 1)}>
              다음 쪽
            </button>
          </div>
        </>
      ) : null}
    </>
  );
}

function Detail({
  isFaved,
  toggleFav,
  entries,
  addEntry,
}: {
  isFaved: (id: number) => boolean;
  toggleFav: (a: ArtSummary) => void;
  entries: Entry[];
  addEntry: (e: Entry) => void;
}) {
  const id = Number(useParams().id);
  const res = useLoad<ArtDetail>(Number.isFinite(id) ? String(id) : null, (s) => detail(id, s));
  const [text, setText] = useState('');
  const mine = entries.filter((e) => e.artId === id);
  const a = res.data;

  return (
    <>
      {res.loading ? <p className="muted text-sm">불러오는 중입니다.</p> : null}
      {res.error ? <LoadError msg={res.error} /> : null}
      {a ? (
        <>
          <PageHeader
            title={a.title}
            desc={a.artist_display ?? a.artist_title ?? '작가 미상'}
            actions={
              <button type="button" className="btn" aria-pressed={isFaved(a.id)} onClick={() => toggleFav(a)}>
                {isFaved(a.id) ? '즐겨찾기 해제' : '즐겨찾기'}
              </button>
            }
          />
          <div className="grid gap-6 md:grid-cols-[minmax(0,1.3fr)_minmax(0,1fr)]">
            <div className="panel bg-[var(--bg-subtle)] p-2">
              {a.is_public_domain && a.image_id ? (
                <AicArtworkImage id={a.id} imageId={a.image_id} alt={a.thumbnail?.alt_text ?? a.title} large className="mx-auto max-h-[70vh] w-auto" />
              ) : (
                <p className="muted p-4 text-sm">공개 도메인 이미지가 아니어서 이미지를 보여 주지 않습니다.</p>
              )}
            </div>
            <div className="min-w-0">
              <KV
                rows={[
                  ['제작 시기', a.date_display ?? '정보 없음'],
                  ['분류', a.classification_title ?? '정보 없음'],
                  ['사조', a.style_title ?? '정보 없음'],
                  ['재료', a.medium_display ?? '정보 없음'],
                  ['제작지', a.place_of_origin ?? '정보 없음'],
                  ['크기', a.dimensions ?? '정보 없음'],
                  ['소장 경위', a.credit_line ?? '정보 없음'],
                ]}
              />
              <p className="faint mt-3 text-xs">
                자료는 미술관 원문 그대로입니다. 출처: <TextLink to={artworkPage(a.id)}>시카고 미술관 작품 페이지</TextLink>
              </p>
            </div>
          </div>
          <Section title="감상 기록">
            <textarea className="input min-h-24" value={text} onChange={(e) => setText(e.target.value)} placeholder="처음 눈에 들어온 것, 색, 느낌, 궁금한 점" />
            <button
              type="button"
              className="btn btn-primary mt-2"
              onClick={() => {
                if (!text.trim()) return;
                addEntry({ id: newId(), artId: a.id, artTitle: a.title, date: today(), text: text.trim() });
                setText('');
              }}
            >
              기록
            </button>
            {mine.map((e) => (
              <div key={e.id} className="mt-2 border-b border-[var(--border)] py-2 text-sm">
                <p className="faint text-xs">{e.date}</p>
                <p className="leading-6 whitespace-pre-wrap">{e.text}</p>
              </div>
            ))}
          </Section>
        </>
      ) : null}
    </>
  );
}

function useMuseumList() {
  return useStored<Saved[]>('public-museum-records', [], isArrayOf(isSaved));
}

function Favorites({ favs, remove }: { favs: Fav[]; remove: (id: number) => void }) {
  const [museum, setMuseum] = useMuseumList();
  return (
    <>
      <PageHeader title="즐겨찾기" desc="시카고 작품 검색에서 즐겨찾기한 작품과 박물관 둘러보기에서 내 목록에 담은 자료입니다. 미술관 서버가 멈춰도 목록은 이 브라우저에 남아 있습니다." />
      <Section title={`시카고 작품 검색 ${favs.length}개`}>
      {favs.length === 0 ? (
        <p className="muted text-sm">아직 즐겨찾기한 작품이 없습니다. 시카고 작품 검색에서 즐겨찾기를 눌러 주세요.</p>
      ) : (
        <ul className="grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-4">
          {favs.map((f) => (
            <li key={f.id} className="panel flex flex-col overflow-hidden">
              <Link to={`/a/${f.id}`} className="block bg-[var(--bg-subtle)]">
                {f.image_id ? <AicArtworkImage id={f.id} imageId={f.image_id} alt={f.title} sourceLink={false} className="aspect-[4/3] w-full object-contain" /> : null}
              </Link>
              <div className="flex flex-1 flex-col gap-1 p-3">
                <Link to={`/a/${f.id}`} className="line-clamp-2 text-sm font-medium hover:underline">
                  {f.title}
                </Link>
                <p className="faint truncate text-xs">
                  {f.artist}
                  {f.date ? `, ${f.date}` : ''}
                </p>
                <span className="flex-1" />
                <button type="button" className="btn btn-sm self-start" onClick={() => remove(f.id)}>
                  즐겨찾기 해제
                </button>
              </div>
            </li>
          ))}
        </ul>
      )}
      </Section>
      <Section title={`박물관 둘러보기 내 목록 ${museum.length}개`}>
        {museum.length === 0 ? (
          <p className="muted text-sm">아직 담은 자료가 없습니다. 박물관 둘러보기에서 내 목록에 추가를 눌러 주세요.</p>
        ) : (
          <ul className="divide-y divide-[var(--border)] border-y border-[var(--border)]">
            {[...museum].reverse().map((r) => (
              <li key={r.id} className="flex items-start gap-3 py-2.5 text-sm">
                <div className="min-w-0 flex-1">
                  <Link to={museumPath(r.id)} className="font-medium hover:underline">
                    {r.title}
                  </Link>
                  <p className="faint text-xs">{[r.item.museum, r.item.type, r.item.artist, r.item.date].filter(Boolean).join(' / ')}</p>
                  <p className="muted mt-1 line-clamp-2 text-xs">{r.note.trim() ? r.note : '감상 기록 없음'}</p>
                </div>
                <button type="button" className="btn btn-sm" onClick={() => setMuseum((l) => l.filter((x) => x.id !== r.id))}>
                  빼기
                </button>
              </li>
            ))}
          </ul>
        )}
      </Section>
    </>
  );
}

function JournalPage({ entries, remove }: { entries: Entry[]; remove: (id: string) => void }) {
  const sorted = [...entries].sort((a, b) => b.date.localeCompare(a.date));
  const [museum] = useMuseumList();
  const notes = museumNotes(museum);
  return (
    <>
      <PageHeader title="감상 기록" desc="작품 화면에서 남긴 감상을 모았습니다." />
      <Section title={`시카고 작품 검색 ${sorted.length}개`}>
      {sorted.length === 0 ? (
        <p className="muted text-sm">아직 기록이 없습니다. 시카고 작품 화면 아래에서 감상을 남겨 주세요.</p>
      ) : (
        <ul className="divide-y divide-[var(--border)] border-y border-[var(--border)]">
          {sorted.map((e) => (
            <li key={e.id} className="flex items-start gap-3 py-2 text-sm">
              <div className="min-w-0 flex-1">
                <p className="faint text-xs">
                  {e.date} <Link to={`/a/${e.artId}`} className="link">{e.artTitle}</Link>
                </p>
                <p className="leading-6 whitespace-pre-wrap">{e.text}</p>
              </div>
              <button type="button" className="btn btn-sm" onClick={() => remove(e.id)}>
                지우기
              </button>
            </li>
          ))}
        </ul>
      )}
      </Section>
      <Section title={`박물관 둘러보기 ${notes.length}개`}>
        {notes.length === 0 ? (
          <p className="muted text-sm">아직 기록이 없습니다. 박물관 둘러보기에서 자료를 내 목록에 담으면 상세 화면에서 감상을 적을 수 있습니다.</p>
        ) : (
          <ul className="divide-y divide-[var(--border)] border-y border-[var(--border)]">
            {notes.map((r) => (
              <li key={r.id} className="py-2 text-sm">
                <p className="faint text-xs">
                  {r.item.museum} <Link to={museumPath(r.id)} className="link">{r.title}</Link>
                </p>
                <p className="leading-6 whitespace-pre-wrap">{r.note}</p>
              </li>
            ))}
          </ul>
        )}
      </Section>
    </>
  );
}

const THEMES = [
  { value: 'impressionism', label: '인상주의' },
  { value: 'landscape', label: '풍경' },
  { value: 'portrait', label: '초상' },
  { value: 'Japanese print', label: '일본 판화' },
];

function Quiz() {
  const [theme, setTheme] = useState(THEMES[0].value);
  const [round, setRound] = useState(0);
  const [pickedState, setPickedState] = useState<{ key: string; value: string } | null>(null);
  const [score, setScore] = useStored('quiz-score', { right: 0, total: 0 }, (x): x is { right: number; total: number } => isObj(x) && isNum(x.right) && isNum(x.total));
  // 같은 주제는 1~5쪽 중 하나를 골라 한 번만 받아 두고 문제를 여러 번 만듭니다
  const [page] = useState(() => 1 + Math.floor(Math.random() * 5));
  const pool = useLoad<ArtSummary[]>(`${theme}|${page}`, (s) => quizPool(theme, page, s));
  const roundKey = `${theme}|${round}`;
  // 다음 문제를 누르거나 주제를 바꿀 때만 새 문제를 만듭니다. 씨앗을 써서 다시 그려도 같은 문제가 남습니다
  const [seed] = useState(() => Math.floor(Math.random() * 1e9));
  const q = useMemo<Question | null>(() => (pool.data ? buildQuestion(pool.data, seeded(seed + round * 7919)) : null), [pool.data, seed, round]);
  const picked = pickedState?.key === roundKey ? pickedState.value : null;
  const setPicked = (value: string) => setPickedState({ key: roundKey, value });

  return (
    <>
      <PageHeader title="작가 퀴즈" desc="작품을 보고 작가를 맞힙니다. 문제와 보기는 미술관 자료에서 그대로 만듭니다." />
      <div className="flex flex-wrap items-center gap-3">
        <Field label="주제" group>
          <Segmented size="sm" value={theme} onChange={setTheme} options={THEMES} />
        </Field>
        <span className="muted text-sm">
          맞힌 수 {score.right} / {score.total}
        </span>
        <button type="button" className="btn btn-sm" onClick={() => setScore({ right: 0, total: 0 })}>
          점수 지우기
        </button>
      </div>
      {pool.loading ? <p className="muted mt-4 text-sm">불러오는 중입니다.</p> : null}
      {pool.error ? <LoadError msg={pool.error} /> : null}
      {pool.data && !q ? <p className="muted mt-4 text-sm">이 주제로는 문제를 만들 작가가 모자랍니다. 다른 주제를 골라 주세요.</p> : null}
      {q ? (
        <div className="mt-4 grid gap-4 md:grid-cols-[minmax(0,1.2fr)_minmax(0,1fr)]">
          <div className="panel bg-[var(--bg-subtle)] p-2">
            <AicArtworkImage key={q.art.id} id={q.art.id} imageId={q.art.image_id!} alt="퀴즈 작품" sourceLink={false} large className="mx-auto max-h-[60vh] w-auto" />
          </div>
          <div>
            <p className="text-sm font-medium">이 작품의 작가는 누구일까요?</p>
            <div className="mt-2 grid gap-2">
              {q.options.map((o) => (
                <button
                  key={o}
                  type="button"
                  disabled={picked !== null}
                  className={picked !== null && o === q.answer ? 'btn btn-primary justify-start' : 'btn justify-start'}
                  onClick={() => {
                    setPicked(o);
                    setScore((s) => ({ right: s.right + (o === q.answer ? 1 : 0), total: s.total + 1 }));
                  }}
                >
                  {o}
                </button>
              ))}
            </div>
            {picked !== null ? (
              <div className="mt-3 text-sm">
                <p>{picked === q.answer ? '맞았습니다.' : `아닙니다. 정답은 ${q.answer} 입니다.`}</p>
                <p className="muted mt-1">
                  작품: <Link className="link" to={`/a/${q.art.id}`}>{q.art.title}</Link>
                  {q.art.date_display ? `, ${q.art.date_display}` : ''}
                </p>
                <button type="button" className="btn mt-2" onClick={() => setRound((r) => r + 1)}>
                  다음 문제
                </button>
              </div>
            ) : null}
          </div>
        </div>
      ) : null}
    </>
  );
}

function About() {
  return (
    <>
      <PageHeader title="안내와 출처" desc="Art Lab 이 지금 하는 일, 자료 출처, 앞으로 할 일입니다." />
      <Section title="지금 되는 것">
        <ul className="list-disc space-y-1 pl-5 text-sm">
          <li>공개 도메인 작품 검색과 작품 정보 보기</li>
          <li>즐겨찾기와 감상 기록을 저장합니다. 로그인하면 계정에 동기화합니다.</li>
          <li>박물관 둘러보기에서 담은 내 목록과 감상도 즐겨찾기와 감상 기록 화면에서 함께 봅니다</li>
          <li>작품을 보고 작가 맞히기</li>
          <li>기록 파일로 내보내기와 불러오기</li>
          <li>구글 로그인과 자동 동기화, 회원 탈퇴. 로그인하지 않아도 모든 기능이 동작합니다</li>
        </ul>
      </Section>
      <Section title="자료 출처">
        <p className="muted text-sm">박물관 카탈로그는 국립중앙박물관, 메트로폴리탄 미술관, 클리블랜드 미술관과 시카고 미술관의 공개 자료를 수집합니다. 각 항목에서 원본을 확인할 수 있습니다.</p>
        <KV
          rows={[
            ['시카고 작품 검색', <TextLink key="a" to="https://api.artic.edu/docs/">Art Institute of Chicago API</TextLink>],
            ['자료 조건', 'CC0. 작품 설명 description 필드만 CC BY 4.0 이라서 받지 않습니다'],
            ['이미지', '공개 도메인 또는 작품별 공공누리 제1유형으로 확인된 이미지를 공식 제공처에서 불러옵니다'],
            ['요청 제한', '익명 요청은 1분에 60번입니다. 같은 검색은 화면을 닫기 전까지 다시 묻지 않습니다'],
          ]}
        />
        <p className="faint mt-2 text-xs">작품 정보는 미술관이 제공한 영어 원문 그대로이며 이 사이트가 번역하거나 덧붙이지 않았습니다.</p>
      </Section>
      <Section title="앞으로">
        <Planned title="이메일 계정" phase="이메일 계정 서버 연결 뒤" items={['이메일 회원가입과 로그인', '가입 확인 메일']} />
      </Section>
    </>
  );
}
