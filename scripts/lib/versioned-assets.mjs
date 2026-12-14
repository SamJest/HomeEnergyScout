import fs from 'node:fs';
import path from 'node:path';
import { createHash } from 'node:crypto';

export const sharedAssets = ['/assets/js/site.js', '/assets/css/styles.css'];
export const heaterAssets = ['/assets/js/energy.js', '/assets/js/heating.js', '/assets/css/heating.css'];
const assets = [...sharedAssets, ...heaterAssets];
export function fingerprint(content) {
  // Git may check authored files out as CRLF on Windows; emitted bytes are canonical.
  const bytes = content.replace(/\r\n?/g, '\n');
  return { bytes, hash: createHash('sha256').update(bytes).digest('hex').slice(0,16) };
}
export function assetContent(root, url, manifest) {
  let text = fs.readFileSync(path.join(root,url.slice(1)), 'utf8');
  if (url === '/assets/js/heating.js') {
    // The browser must load the exact same engine as the build, even with cached HTML.
    text = text.replace("'./energy.js'", `'${manifest['/assets/js/energy.js']}'`);
  }
  return fingerprint(text);
}
export function assetManifest(root = process.cwd()) {
  const manifest = {};
  for (const url of assets) {
    const { hash } = assetContent(root, url, manifest);
    manifest[url] = url.replace(/(\.[^.]+)$/, `.${hash}$1`);
  }
  return manifest;
}
export function emitVersionedAssets(root = process.cwd()) {
  const manifest = assetManifest(root);
  for (const [url, versioned] of Object.entries(manifest)) {
    fs.writeFileSync(path.join(root,versioned.slice(1)), assetContent(root,url,manifest).bytes);
    // Keep previous immutable copies so cached HTML from an earlier release still works.
  }
  return manifest;
}
export function emittedAssetFiles(root = process.cwd()) {
  return assets.flatMap(url => {
    const directory = path.dirname(url.slice(1));
    const stem = path.basename(url,path.extname(url));
    const extension = path.extname(url).slice(1);
    const pattern = new RegExp(`^${stem}\\.[a-f0-9]{16}\\.${extension}$`);
    return fs.readdirSync(path.join(root,directory)).filter(name=>pattern.test(name)).map(name=>path.join(directory,name));
  });
}
export function rewriteAssetReferences(html, manifest) {
  for (const [url, versioned] of Object.entries(manifest)) {
    const pattern = url.replaceAll('.', '\\.').replace(/\\\.(js|css)$/, '(?:\\.[a-f0-9]{16})?\\.$1');
    html = html.replace(new RegExp(`${pattern}(?:\\?[^"'\\s>]*)?`, 'g'),versioned);
  }
  return html;
}
