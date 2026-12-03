import { cp, rm, writeFile } from 'node:fs/promises';
import { dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const projectRoot = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const distPath = resolve(projectRoot, 'dist');
const pagesPath = resolve(projectRoot, 'docs');

await rm(pagesPath, { recursive: true, force: true });
await cp(distPath, pagesPath, { recursive: true });
await writeFile(resolve(pagesPath, '.nojekyll'), '');

console.info(`GitHub Pages build copied to ${pagesPath}`);
