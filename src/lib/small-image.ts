// Small WebP copies of pictures in public/, made while the site builds (src/pages/img/[name].webp.ts).
import { createHash } from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import sharp from 'sharp';

const PUBLIC_DIR = path.resolve('public');

// Folder in public/ -> the widths the site shows its pictures at. Other folders are left alone.
// The film's frame is 1104px wide at most, so 1920 is still sharp on a high-density screen.
const SMALL_WIDTHS: Record<string, readonly number[]> = {
  videos: [1920],
};
const RASTER = /\.(png|jpe?g|webp|avif)$/i;

// A copy is named after its picture's content: any file name is safe, and a replaced picture
// gets a new address (browsers keep /img/ for a year).
const hashes = new Map<string, string>();
function nameFor(file: string, width: number): string {
  let hash = hashes.get(file);
  if (!hash) {
    hash = createHash('sha256').update(fs.readFileSync(file)).digest('hex').slice(0, 12);
    hashes.set(file, hash);
  }
  return `${hash}-${width}`;
}

/** Every copy to make. */
export function allSmallImages(dir = PUBLIC_DIR): { name: string; file: string; width: number }[] {
  const copies = new Map<string, { name: string; file: string; width: number }>();
  for (const [folder, widths] of Object.entries(SMALL_WIDTHS)) {
    const from = path.join(dir, folder);
    if (!fs.existsSync(from)) continue;
    for (const f of fs.readdirSync(from).filter((f) => RASTER.test(f))) {
      const file = path.join(from, f);
      // The same picture under two names is one copy.
      for (const width of widths) copies.set(nameFor(file, width), { name: nameFor(file, width), file, width });
    }
  }
  return [...copies.values()];
}

/**
 * The address of a small copy of a picture in public/, or the picture's own address when there
 * is none: an SVG, an outside address, a missing file, a folder not listed above, `npm run dev`.
 */
export function smallImage(src: string, width: number, { dev = import.meta.env.DEV, dir = PUBLIC_DIR } = {}): string {
  if (!Object.values(SMALL_WIDTHS).some((widths) => widths.includes(width))) {
    throw new Error(`smallImage: no folder has ${width}px in SMALL_WIDTHS (src/lib/small-image.ts), asked for ${src}`);
  }
  const rel = src.split('?')[0].slice(1);
  if (dev || !src.startsWith('/') || !RASTER.test(rel) || !SMALL_WIDTHS[path.posix.dirname(rel)]?.includes(width)) return src;
  const file = path.join(dir, rel);
  return fs.existsSync(file) ? `/img/${nameFor(file, width)}.webp` : src;
}

/**
 * The copy itself. A file sharp can't read (a web page saved as .png, half a download) comes back
 * as it is, so it can't stop a deploy. It is then labelled image/webp all the same, by its ending:
 * browsers go by a picture's content, and what isn't a picture shows as a broken one, as before.
 */
export async function smallWebp(file: string, width: number): Promise<Uint8Array<ArrayBuffer>> {
  try {
    return new Uint8Array(await sharp(file).rotate().resize({ width, withoutEnlargement: true }).webp({ quality: 80 }).toBuffer());
  } catch (err) {
    console.warn(`\n[small-image] ${file} is not a readable picture, serving it as it is: ${(err as Error).message}`);
    return new Uint8Array(fs.readFileSync(file));
  }
}
