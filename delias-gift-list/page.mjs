import {readFileSync} from 'node:fs';

export function loadPage() {
  const read = name => readFileSync(new URL(name, import.meta.url));
  const html = read('index.html').toString('utf8');
  return html.replace(/src="(photos\/[a-z-]+\.jpg)"/g, (_, path) =>
    'src="data:image/jpeg;base64,' + read(path).toString('base64') + '"'
  );
}
