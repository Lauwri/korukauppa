// Hakee tori.fi-ilmoitusten valokuvat ja tallentaa ne kansioon src/assets/uploads/tori.
// Käyttö: npm run import:photos
// Jo haetut kuvat ohitetaan, joten komennon voi ajaa uudelleen.
import fs from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import sharp from 'sharp';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const uploads = path.join(root, 'src/assets/uploads');
const photos = JSON.parse(await fs.readFile(path.join(root, 'scripts/tori-photos.json'), 'utf8'));

let fetched = 0;
let skipped = 0;
const failed = [];

for (const { file, url } of photos) {
  const target = path.join(uploads, file);
  try {
    await fs.access(target);
    skipped += 1;
    continue;
  } catch {
    /* ei vielä haettu */
  }
  try {
    const res = await fetch(url, { headers: { Accept: 'image/jpeg,image/*;q=0.8' } });
    if (!res.ok) throw new Error(`HTTP ${res.status}`);
    const input = Buffer.from(await res.arrayBuffer());
    // Tallennetaan aina oikein päin käännettynä JPEG-kuvana, pisin sivu enintään 2000 px.
    const output = await sharp(input).rotate().resize({ width: 2000, height: 2000, fit: 'inside', withoutEnlargement: true }).jpeg({ quality: 88, mozjpeg: true }).toBuffer();
    await fs.mkdir(path.dirname(target), { recursive: true });
    await fs.writeFile(target, output);
    fetched += 1;
    console.log(`✓ ${file} (${Math.round(output.length / 1024)} kt)`);
  } catch (error) {
    failed.push(file);
    console.error(`✗ ${file}: ${error.message}`);
  }
  await new Promise((resolve) => setTimeout(resolve, 300));
}

console.log(`\nHaettu ${fetched}, ohitettu ${skipped}, epäonnistui ${failed.length} / ${photos.length}`);
if (failed.length) process.exitCode = 1;
