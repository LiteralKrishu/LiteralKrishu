// Build one thumbnail sheet for the 3D shelf from the existing local scans.
import { execFileSync } from 'node:child_process';
import { readdirSync, writeFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import path from 'node:path';

const root = fileURLToPath(new URL('../', import.meta.url));
const source = path.join(root, 'public/images/credentials');
const output = path.join(root, 'public/images/desk/credential-shelf');
const files = readdirSync(source).filter(file => file.endsWith('.webp')).sort();
const columns = 8, width = 240, height = 170;
execFileSync('magick', [
  'montage', ...files.map(file => path.join(source, file)),
  '-thumbnail', `${width - 14}x${height - 14}`, '-tile', `${columns}x`, '-geometry', `${width}x${height}+0+0`,
  '-gravity', 'center', '-background', '#ece5d6', '-quality', '81', output + '.webp',
]);
writeFileSync(output + '.json', JSON.stringify({ columns, width, height, files }, null, 2) + '\n');
