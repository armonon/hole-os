import { readFile, writeFile, mkdir, copyFile, readdir, cp, rm } from 'node:fs/promises';
import { fileURLToPath, pathToFileURL } from 'node:url';
import path from 'node:path';
import { buildOffline } from './offline-build.mjs';

export const projectRoot = fileURLToPath(new URL('../', import.meta.url));
export const publicRoot = path.join(projectRoot, 'public');
const sourceRoot = path.join(projectRoot, 'src');
const placeholder = '<!--__HOLE_FRAGMENT__-->';

export async function build() {
  const [shell, fragment] = await Promise.all([
    readFile(path.join(sourceRoot, 'shell.html'), 'utf8'),
    readFile(path.join(sourceRoot, 'hole-fluid-os.html'), 'utf8')
  ]);
  if (shell.split(placeholder).length !== 2) throw new Error('Shell needs exactly one fragment placeholder.');
  if (/<!doctype\s|<\s*(html|head|body)(?:\s|>)/i.test(fragment)) throw new Error('Expected an HTML fragment in src/hole-fluid-os.html.');
  if (/<iframe\b/i.test(shell + fragment)) throw new Error('Standalone output must not contain an iframe.');
  await mkdir(path.join(publicRoot, 'assets'), { recursive: true });
  for (const name of ['bridge-client.js', 'luma-adapter.js', 'glyph-adapter.js', 'form-adapter.js', 'scenepilot-adapter.js', 'stemdeck-adapter.js', 'animate-adapter.js', 'ghost-adapter.js']) await copyFile(path.join(projectRoot, 'sdk', name), path.join(publicRoot, 'assets', name));
  // Mirror the source vendor tree so removed engines cannot linger in offline builds.
  await rm(path.join(publicRoot, 'assets', 'vendor'), { recursive: true, force: true });
  await cp(path.join(sourceRoot, 'vendor'), path.join(publicRoot, 'assets', 'vendor'), { recursive: true });
  await Promise.all((await readdir(sourceRoot)).filter(name => /\.(js|css)$/.test(name) && name !== 'service-worker.js' && !name.startsWith('aperture-')).map(name => copyFile(path.join(sourceRoot, name), path.join(publicRoot, 'assets', name))));
  await Promise.all([
    copyFile(path.join(sourceRoot, 'standalone.css'), path.join(publicRoot, 'assets', 'standalone.css')),
    copyFile(path.join(sourceRoot, 'persistence.js'), path.join(publicRoot, 'assets', 'persistence.js')),
    // Vendored files are committed under public/assets and never fetched by builds.
    readFile(path.join(publicRoot, 'assets', 'lucide-1.17.0.js')),
    readFile(path.join(publicRoot, 'assets', 'LUCIDE-LICENSE.txt'))
  ]);
  await writeFile(path.join(publicRoot, 'index.html'), shell.replace(placeholder, () => fragment), 'utf8');
  await mkdir(path.join(publicRoot, 'aperture', 'assets'), { recursive: true });
  for (const name of ['aperture-files.js', 'aperture-model.js', 'aperture-ui.js', 'aperture-os.css', 'aperture-uco-bridge.js']) {
    const output = name === 'aperture-uco-bridge.js' ? 'uco-bridge.js' : name;
    await copyFile(path.join(sourceRoot, name), path.join(publicRoot, 'aperture', 'assets', output));
    await rm(path.join(publicRoot, 'assets', name), { force: true });
  }
  await copyFile(path.join(sourceRoot, 'aperture-os.html'), path.join(publicRoot, 'aperture', 'index.html'));
  // Universal Operator has its own public product page and verified app imagery.
  await rm(path.join(publicRoot, 'operator'), { recursive: true, force: true });
  await cp(path.join(sourceRoot, 'operator'), path.join(publicRoot, 'operator'), { recursive: true });
  await buildOffline(publicRoot, sourceRoot);
  return path.join(publicRoot, 'index.html');
}

if (process.argv[1] && import.meta.url === pathToFileURL(path.resolve(process.argv[1])).href) {
  console.log('Built ' + path.relative(projectRoot, await build()));
}
