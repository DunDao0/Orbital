// Offline NASA SVS CGI Moon Kit. See public/atlas/CREDITS.md for provenance.
import assert from "node:assert/strict";
import { createHash } from "node:crypto";
import { mkdir, readFile } from "node:fs/promises";
import sharp from "sharp";

const input = process.argv[2] ?? "outputs/oge-sources";
const output = process.argv[3] ?? "public/atlas/moon";
async function source(file, digest) {
  const bytes = await readFile(input + "/" + file);
  assert.equal(createHash("sha256").update(bytes).digest("hex"), digest, file);
  return sharp(bytes);
}
const color = await source("lroc_color_2k.jpg", "f7130a1822681fa7512d7dcfd40db8c10b9ba4f06777910348698260ed7a2170");
const dem = await source("ldem_4_uint.tif", "e6668bec27fc9b8fbb02d198c7ddfb08eedeeb790167b494f95e6b34201da05e");
const raw = await dem.toColourspace("grey16").raw({depth:"ushort"}).toBuffer();
const pixels = new Uint16Array(raw.buffer, raw.byteOffset, raw.length / 2);
assert.equal(pixels.length, 1440*720);
assert.equal(pixels[0], 20000);
await mkdir(output, {recursive:true});
const elevation = Uint8Array.from(pixels, value => Math.min(255, Math.round(value/164)));
const height = await sharp(elevation,{raw:{width:1440,height:720,channels:1}}).webp({lossless:true}).toFile(output + "/relief.webp");
const albedo = await color.webp({quality:90}).toFile(output + "/color.webp");
assert.equal(albedo.width,2048);
assert.equal(height.width,1440);
console.log("Moon WebP bytes",albedo.size,height.size);
