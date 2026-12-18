import {test} from 'node:test';
import assert from 'node:assert/strict';
import {localApp} from './local.mjs';
test('two guests share one list; retries and put-backs preserve ownership', async () => {
  const fetch = localApp();
  const [a,b] = [crypto.randomUUID(),crypto.randomUUID()];
  const call = (key,method='GET',id='') => fetch(new Request('https://shower.test/api/gifts'+(id?'/'+id:''),{method,headers:{'X-Guest-Key':key}}));
  const list = async key => (await call(key)).json();
  const [first,...rest] = await list(a);
  assert.equal(rest.length,23);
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
  assert.equal((await call(a,'lock','POST',[first,second])).status,409);
  assert.equal((await list(a)).find(g => g.id === first).locked,false);
  await call(b,'gifts/'+second,'DELETE');
  await call(a,'gifts/'+second,'POST');
  for (let i=0;i<2;i++) assert.equal((await call(a,'lock','POST',[first,second])).status,200);
  await call(a,'gifts/'+first,'POST');
  assert.equal((await call(a,'gifts/'+first,'DELETE')).status,409);
  assert.deepEqual((await list(a)).filter(g => g.locked).map(g => g.id),[first,second]);
  assert.ok((await list(b)).every(g => g.id !== first && g.id !== second));
});
