const sharp = require('sharp');
const fs = require('fs');
const path = require('path');

const dir = process.env.TEXTURE_DIR || path.join(__dirname, '..', 'public', 'textures');
const jobs = [
  ['wood-nav.png', 384, 768],
  ['linen-wall.png', 512, 512],
  ['walnut-shelf.png', 768, 192],
  ['leather.png', 512, 512],
  ['leather-dark.png', 512, 512],
  ['linen-spine.png', 384, 768],
  ['paper.png', 512, 512],
];

(async () => {
  for (const [name, w, h] of jobs) {
    const src = path.join(dir, name);
    const dest = path.join(dir, name.replace(/\.png$/, '.webp'));
    await sharp(src).resize(w, h, { fit: 'cover' }).webp({ quality: 68, effort: 5 }).toFile(dest);
    const before = fs.statSync(src).size;
    const after = fs.statSync(dest).size;
    console.log(`${name} ${Math.round(before / 1024)}k -> ${path.basename(dest)} ${Math.round(after / 1024)}k`);
  }
})().catch((e) => {
  console.error(e);
  process.exit(1);
});
