import assert from 'node:assert/strict';
import { test } from 'node:test';
import { matchingFiles, approvedCopies } from './collect-aic-images.mjs';
const files=[{id:'1',title:'File:Art.jpg'}];
const page={title:'File:Art.jpg',imageinfo:[{mime:'image/jpeg',thumburl:'https://thumb.wikimedia.org/wikipedia/commons/thumb/art.jpg',descriptionurl:'https://commons.wikimedia.org/wiki/File:Art.jpg',extmetadata:{LicenseShortName:{value:'Public domain'},Copyrighted:{value:'False'}}}]};
test('exact official ID matches only',()=>{
 assert.deepEqual(matchingFiles([{id:{value:'1'},image:{value:'http://commons.wikimedia.org/wiki/Special:FilePath/Art.jpg'}},{id:{value:'2'},image:{value:'http://commons.wikimedia.org/wiki/Special:FilePath/Art.jpg'}}],[{id:'aic-1'}]),files);
});
test('only public-domain or CC0 image records',()=>{
 assert.equal(approvedCopies(files,[page])['aic-1'].license,'Public domain');
 const copy=structuredClone(page);
 copy.imageinfo[0].extmetadata.LicenseShortName.value='CC BY-SA 4.0';
 assert.deepEqual(approvedCopies(files,[copy]),{});
 copy.imageinfo[0].extmetadata.LicenseShortName.value='CC0';
 copy.imageinfo[0].thumburl='https://example.org/a.jpg';
 assert.deepEqual(approvedCopies(files,[copy]),{});
});
