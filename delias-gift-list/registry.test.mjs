import {test} from 'node:test';
import assert from 'node:assert/strict';
import {localApp} from './local.mjs';
test('two guests share one list; retries and put-backs preserve ownership', async () => {
  const fetch = localApp();
  const [a,b] = [crypto.randomUUID(),crypto.randomUUID()];
  const call = (key,method='GET',id='') => fetch(new Request('https://shower.test/api/gifts'+(id?'/'+id:''),{method,headers:{'X-Guest-Key':key}}));
  const list = async key => (await call(key)).json();
  const [first,...rest] = await list(a);
  assert.ok(rest.some(gift => gift.id === 'playmat' && gift.group === 'Playtime'));
  const id = first.id;
  const pair = await Promise.all([call(a,'POST',id),call(b,'POST',id)]);
  assert.deepEqual(pair.map(r=>r.status).sort(),[200,409]);
  const [winner,other] = pair[0].status === 200 ? [a,b] : [b,a];
  assert.equal((await call(winner,'POST',id)).status,200);
  assert.equal((await list(winner)).find(g=>g.id===id).mine,true);
  await call(other,'DELETE',id);
  assert.equal((await list(other)).some(g=>g.id===id),false);
  await call(winner,'DELETE',id);
  assert.equal((await list(other)).find(g=>g.id===id).mine,false);
});

test('locking is atomic, private to the guest and safe to retry', async () => {
  const fetch = localApp();
  const a = crypto.randomUUID(), b = crypto.randomUUID();
  const call = (key,path,method='GET',body) => fetch(new Request('https://shower.test/api/'+path,{
    method, headers:{'X-Guest-Key':key}, body:body && JSON.stringify(body)
  }));
  const list = async guest => (await call(guest,'gifts')).json();
  const [first,second] = (await list(a)).map(g => g.id);
  await call(a,'gifts/'+first,'POST');
  await call(b,'gifts/'+second,'POST');
  assert.equal((await call(a,'lock','POST',{gifts:[first,second],name:'Flor'})).status,409);
  assert.equal((await list(a)).find(g => g.id === first).locked,false);
  await call(b,'gifts/'+second,'DELETE');
  await call(a,'gifts/'+second,'POST');
  for (let i=0;i<2;i++) assert.equal((await call(a,'lock','POST',{gifts:[first,second],name:'Flor'})).status,200);
  await call(a,'gifts/'+first,'POST');
  assert.equal((await call(a,'gifts/'+first,'DELETE')).status,409);
  assert.deepEqual((await list(a)).filter(g => g.locked).map(g => g.id),[first,second]);
  assert.ok((await list(b)).every(g => g.id !== first && g.id !== second));
});

test('buyer names appear in the private report only after confirmation', async () => {
  const {mkdtempSync,rmSync} = await import('node:fs');
  const {tmpdir} = await import('node:os');
  const {join} = await import('node:path');
  const {DatabaseSync} = await import('node:sqlite');
  const dir = mkdtempSync(join(tmpdir(),'delia-registry-'));
  const filename = join(dir,'test.sqlite');
  const fetch = localApp(filename), db = new DatabaseSync(filename);
  const guest = crypto.randomUUID();
  const call = (path,method='GET',body,key=guest) => fetch(new Request('https://test.invalid/api/'+path,{
    method,headers:{'X-Guest-Key':key},body:body && JSON.stringify(body)
  }));
  try {
    const [gift] = await (await call('gifts')).json();
    await call('gifts/'+gift.id,'POST');
    for (const name of ['  ', 'x'.repeat(81)]) assert.equal((await call('lock','POST',{gifts:[gift.id],name})).status,400);
    assert.equal(db.prepare('SELECT COUNT(*) AS n FROM organiser_gifts').get().n,0);
    for (const name of ['  Sofía  ','Changed on retry']) {
      assert.equal((await call('lock','POST',{gifts:[gift.id],name})).status,200);
    }
    const row = db.prepare('SELECT buyer,gift FROM organiser_gifts').get();
    assert.deepEqual([row.buyer,row.gift],['Sofía',gift.name]);
    for (const key of [guest,crypto.randomUUID()]) {
      const payload = await (await call('gifts','GET',undefined,key)).text();
      assert.ok(!payload.includes('Sofía') && !payload.includes('buyer_name'));
    }
    assert.equal((await call('organiser_gifts')).status,404);
  } finally {db.close();rmSync(dir,{recursive:true,force:true});}
});
