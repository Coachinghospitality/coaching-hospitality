import {DatabaseSync} from 'node:sqlite';
import {readFileSync} from 'node:fs';
import {createServer} from 'node:http';
import {loadPage} from './page.mjs';
import {registry} from './registry.mjs';
const dir = name => new URL(name, import.meta.url);
export function localApp(filename = ':memory:') {
  const db = new DatabaseSync(filename);
  if (!db.prepare("SELECT 1 FROM sqlite_master WHERE type='table' AND name='reservations'").get()) db.exec(readFileSync(dir('drizzle/0000_reservations.sql'),'utf8'));
  if (!db.prepare("PRAGMA table_info(reservations)").all().some(col => col.name === 'locked')) {
    db.exec(readFileSync(dir('drizzle/0001_lock_gifts.sql'),'utf8'));
  }
  if (!db.prepare("PRAGMA table_info(reservations)").all().some(col => col.name === 'buyer_name')) {
    db.exec('BEGIN');
    try {
      db.exec(readFileSync(dir('drizzle/0002_buyer_names.sql'),'utf8'));
      db.exec('COMMIT');
    } catch (error) { db.exec('ROLLBACK'); throw error; }
  }
  const DB = {prepare(sql) {
    const stmt = db.prepare(sql);
    return {bind(...args) {return {
      all: async () => ({results:stmt.all(...args)}),
      run: async () => ({meta:stmt.run(...args)})
    };}};
  }};
  const app = registry({page:loadPage(),gifts:JSON.parse(readFileSync(dir('gifts.json'),'utf8'))});
  return request => app.fetch(request,{DB});
}
if (import.meta.main) {
  const fetch = localApp(process.env.GIFT_DB || 'gifts.sqlite');
  const port = Number(process.env.PORT || 4173);
  createServer(async (req,res) => {
    try {
      const result = await fetch(new Request(new URL(req.url,'http://localhost:'+port),{method:req.method,headers:req.headers,body:['GET','HEAD'].includes(req.method) ? undefined : req,duplex:'half'}));
      res.writeHead(result.status,Object.fromEntries(result.headers)); res.end(await result.text());
    } catch {res.writeHead(500); res.end();}
  }).listen(port,'127.0.0.1',() => console.log('http://localhost:'+port));
}
