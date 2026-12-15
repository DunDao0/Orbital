// Offline preprocessing only. No network or sharp dependency in the viewer.
import { readFile, mkdir } from "node:fs/promises";
import { createHash } from "node:crypto";
import assert from "node:assert/strict";
import sharp from "sharp";

const directory = process.argv[2] ?? "outputs/oge-sources";
const destination = process.argv[3] ?? "public/atlas/earth";
async function verified(name, digest) {
  const source = await readFile(directory + "/" + name);
  assert.equal(createHash("sha256").update(source).digest("hex"), digest, name);
  return source;
}
const photo = await verified("earth.jpg", "2048023ccc62250c677c0f4b03d4362f997b130eb0154a6cad00aa1b27c390b9");
const relief = await verified("etopo5.dat", "471d3dd534144aa9a6551fe3e76320a06a45dade6fd8d45f7d6ad981d59f93c3");
const land = JSON.parse(await verified("land.json", "e874b27a51d146452be360cafb3cc50c86001074a67d534113e6534682f9826b"));
assert.equal(relief.length, 4320 * 2160 * 2);
assert.equal(relief.readInt16BE(0), -4290);
await mkdir(destination, { recursive: true });

// Rasterise the geographic polygons independently of elevation: inland
// depressions are not seas. Only numeric coordinates enter the SVG.
const width = 2048, height = width / 2;
const paths = land.features.flatMap(({ geometry }) => geometry.type === "Polygon" ? [geometry.coordinates] : geometry.coordinates);
const shapes = paths.map(polygon => {
  const d = polygon.map(ring => "M" + ring.map(([lon, lat]) => [(+lon + 180) * width / 360, (90 - lat) * height / 180].join(",")).join(" ") + "Z").join("");
  return '<path fill-rule="evenodd" d="' + d + '"/>';
});
const svg = '<svg xmlns="http://www.w3.org/2000/svg" width="2048" height="1024">' + shapes.join("") + '</svg>';
const coast = await sharp(Buffer.from(svg)).extractChannel("alpha").raw().toBuffer();
const packed = Buffer.alloc(width * height * 3);
for (let y = 0; y < height; y++) {
  const row = Math.min(2159, Math.round((y + 0.5) * 2160 / height));
  for (let x = 0; x < width; x++) {
    const column = (Math.round((x + 0.5) * 4320 / width) + 2160) % 4320;
    const metres = relief.readInt16BE((row * 4320 + column) * 2);
    const i = y * width + x;
    packed[3 * i] = coast[i];
    packed[3 * i + 1] = Math.min(255, Math.round(Math.max(0, metres) / 32));
    packed[3 * i + 2] = Math.min(255, Math.round(Math.max(0, -metres) / 48));
  }
}
for (const [lon, lat, isLand] of [[-46.63,-23.55,true], [85,30,true], [-30,0,false], [150,0,false]]) {
  const i = Math.floor((90-lat)*height/180)*width + Math.floor((lon+180)*width/360);
  assert.equal(coast[i] > 128, isLand);
}
const field = sharp(packed, { raw: { width, height, channels: 3 } });
await field.webp({ lossless: true }).toFile(destination + "/relief.webp");
for (const size of [2048,4096]) {
  await sharp(photo).resize(size).webp({ quality: 89 }).toFile(destination + "/color-" + size + ".webp");
}
