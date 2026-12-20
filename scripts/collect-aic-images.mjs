/** Independently licensed Wikimedia Commons copies matched by the official ARTIC artwork ID. */
import { readFile, writeFile } from 'node:fs/promises';
import { pathToFileURL } from 'node:url';

const dataFile = new URL('../public/data/aic.json', import.meta.url);
const mapFile = new URL('../public/data/aic-images.json', import.meta.url);
const userAgent = 'ArtLab/1.0 (https://github.com/pauly-archive/art-lab)';
const pause = () => new Promise(r => setTimeout(r,1000));

async function getJson(url) {
  const response = await fetch(url, { headers:{'User-Agent':userAgent, Accept:'application/json'},signal:AbortSignal.timeout(45000) });
  if (!response.ok) throw Error('HTTP '+response.status);
  const data = await response.json();
  if (data.error) throw Error(data.error.info || 'API error');
  return data;
}

export function matchingFiles(bindings, items) {
  const ids = new Set(items.map(x=>x.id.slice(4)));
  return bindings.flatMap(x=>{
    if (!ids.has(x.id?.value) || !x.image?.value?.startsWith('http://commons.wikimedia.org/wiki/Special:FilePath/')) return [];
    try { return [{ id:x.id.value, title:'File:'+decodeURIComponent(x.image.value.split('/Special:FilePath/')[1]).replaceAll('_',' ') }]; } catch { return []; }
  });
}

const sameHost = (value, hosts, path) => {
  try { const u = new URL(value); return u.protocol === 'https:' && hosts.includes(u.hostname) && !u.port && !u.username && !u.password && u.pathname.startsWith(path); } catch { return false; }
};

export function approvedCopies(files, pages) {
  const approved = new Map();
  for (const page of pages) {
    const info = page.imageinfo?.[0], meta = info?.extmetadata;
    if (!info || !meta || !['image/jpeg','image/png'].includes(info.mime)) continue;
    const license = meta.LicenseShortName?.value;
    if (!((license==='Public domain' && meta.Copyrighted?.value==='False') || license==='CC0')) continue;
    if (!sameHost(info.thumburl,['thumb.wikimedia.org','upload.wikimedia.org'],'/wikipedia/commons/') ||
      !sameHost(info.descriptionurl,['commons.wikimedia.org'],'/wiki/File:')) continue;
    approved.set(page.title,{image:info.thumburl,source:info.descriptionurl,license});
  }
  const result = {};
  // Prefer the museum's identified reproduction over other public-domain photographs of the same artwork.
  const sorted = [...files].sort((a,b)=>Number(/Art Institute of Chicago/i.test(b.title))-Number(/Art Institute of Chicago/i.test(a.title)));
  for (const f of sorted) {
    if (approved.has(f.title) && !Object.hasOwn(result,'aic-'+f.id)) result['aic-'+f.id] = approved.get(f.title);
  }
  return result;
}

async function main() {
  const items = JSON.parse(await readFile(dataFile,'utf8')).items;
  const query = 'SELECT DISTINCT ?id ?image WHERE { ?item wdt:P4610 ?id; wdt:P195 wd:Q239303; wdt:P18 ?image. }';
  const wd = await getJson('https://query.wikidata.org/sparql?'+new URLSearchParams({query,format:'json'}));
  const files = matchingFiles(wd.results.bindings,items);
  if (!files.length) throw new Error('No verified artwork matches');
  const titles = [...new Set(files.map(x=>x.title))];
  const pages=[];
  for (let i=0;i<titles.length;i+=20) {
    const params = new URLSearchParams({action:'query',format:'json',formatversion:'2',prop:'imageinfo',titles:titles.slice(i,i+20).join('|'),iiprop:'url|extmetadata|mime',iiurlwidth:'960',iiextmetadatafilter:'LicenseShortName|UsageTerms|Copyrighted|LicenseUrl'});
    const data = await getJson('https://commons.wikimedia.org/w/api.php?'+params);
    if (!Array.isArray(data.query?.pages)) throw Error('Incomplete response');
    pages.push(...data.query.pages);
    await pause();
  }
  const copies=approvedCopies(files,pages);
  if (!Object.keys(copies).length) throw Error('No confirmed public-domain images');
  await writeFile(mapFile,JSON.stringify({updatedAt:new Date().toISOString(),copies})+'\n');
  console.log('AIC Commons images:',Object.keys(copies).length);
}
if (process.argv[1] && pathToFileURL(process.argv[1]).href===import.meta.url) {
  main().catch(e=>console.warn('::warning::Commons image refresh failed; previous snapshot retained:',e.message));
}
