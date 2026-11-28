// Focused visual review of proportions and ear/hair placement, without packing.
import { resolve } from 'node:path';
import { renderQaLook } from './qa-pairwise.mjs';
import { Image, writeGrid } from './lib/render.mjs';

const output = resolve(process.argv[2] || 'artifacts/avatar-fit-v2');
const rows = [], heads = [];
for (const collection of ['girl', 'boy']) for (const style of ['big', 'chibi']) {
  const cases = style === 'big'
    ? [[0, 'idle', 0], [1, 'idle', 0], [2, 'idle', 0], [0, 'walk', 2], [0, 'walk', 6], [1, 'idle', 5]]
    : [[0, 'idle', 0], [1, 'idle', 0], [2, 'idle', 0], [0, 'greet', 2], [0, 'speak', 2], [0, 'celebrate', 2]];
  const images = cases.map(([hair, action, frame]) => renderQaLook(style, collection, { hair }, action, frame));
  rows.push(images);
  heads.push(images.map(image => {
    const tile = new Image(256, 240);
    if (style === 'big') tile.drawImage(image.crop(74, 14, 110, 112), 18, 8, 2);
    else tile.drawImage(image.crop(18, 14, 220, 184), 18, 24);
    return tile;
  }));
}
writeGrid(resolve(output, 'figures.png'), rows, { bg: '#ffffff', gap: 12 });
writeGrid(resolve(output, 'heads.png'), heads, { bg: '#ffffff', gap: 12 });
