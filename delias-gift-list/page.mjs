import {readFileSync} from 'node:fs';

export function loadPage() {
  const read = name => readFileSync(new URL(name, import.meta.url));
  const html = read('index.html').toString('utf8');
  return html.replace(/src="(photos\/[a-z-]+\.(?:jpg|svg))"/g, (_, path) =>
     'src="data:image/' + (path.endsWith('.svg') ? 'svg+xml' : 'jpeg') + ';base64,'  + read(path).toString('base64') + '"'
  );
}
