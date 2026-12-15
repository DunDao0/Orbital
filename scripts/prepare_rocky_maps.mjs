// Asset preparation only. Fixed public mission products, not a general TIFF decoder.
// USGS TIFFs: little-endian, uncompressed, one row per strip, planar RGB.
// MOLA MEGDR: signed 16-bit big-endian, planetocentric east, north first.
import assert from "node:assert/strict";
import { createHash } from "node:crypto";
import { mkdir } from "node:fs/promises";
import sharp from "sharp";

const products = [
  ["mars", "https://pds-geosciences.wustl.edu/mgs/mgs-m-mola-5-megdr-l3-v1/mgsl_300x/meg016/megt90n000eb.img", 5760, 2880, 0, 1, true],
  ["venus", "https://planetarymaps.usgs.gov/mosaic/Venus_Magellan_Topography_Global_4641m_v02.tif", 8192, 4096, 33415, 1, false],
  ["mercury", "https://planetarymaps.usgs.gov/mosaic/Mercury_Messenger_USGS_DEM_Global_665m_v2.tif", 23040, 11520, 92981, .5, true],
  ["mars", "https://planetarymaps.usgs.gov/mosaic/Mars_Viking_ClrMosaic_global_925m.tif", 23059, 11530, 277367],
  ["mercury", "https://planetarymaps.usgs.gov/mosaic/Mercury_MESSENGER_ClrMosaic_global_665m_v3.tif", 23054, 11527, 277317],
  ["venus", "https://planetarymaps.usgs.gov/mosaic/Venus_Magellan_C3-MDIR_Global_Mosaic_2025m.tif", 18775, 9388, 75753],
];

async function readProduct(url, size) {
  const bytes = Buffer.allocUnsafe(size);
  let next = 0;
  async function worker() {
    const block = 8 * 1024 * 1024;
    while (next < size) {
      let start = next;
      next += block;
      const limit = Math.min(next, size);
      let chunk = block;
      for (let attempt = 1; start < limit; attempt++) {
        const end = Math.min(start + chunk, limit) - 1;
        try {
          const response = await fetch(url, {
            headers: { Range: "bytes=" + start + "-" + end },
            signal: AbortSignal.timeout(90000),
          });
          assert.equal(response.status, 206);
          assert.equal(response.headers.get("content-range"), "bytes " + start + "-" + end + "/" + size);
          const part = Buffer.from(await response.arrayBuffer());
          assert.equal(part.length, end - start + 1);
          part.copy(bytes, start);
          start = end + 1;
          attempt = 0;
        } catch (error) {
          console.warn(start, error.message);
          if (attempt === 10) throw error;
          chunk = Math.max(chunk / 2, 512 * 1024);
          await new Promise(resolve => setTimeout(resolve, attempt * 1200));
        }
      }
      if (!(limit % (block * 8))) console.log(limit, "/", size);
    }
  }
  await Promise.all(Array.from({ length: 5 }, worker));
  return bytes;
}

const width = 2048, height = 1024;
const raw = { width, height, channels: 3 };
// Preserve the coverage flag. Extend only a narrow fringe into missing cells;
// do not turn the instrument's missing-data sentinel into a canyon.
async function fadeGaps(data) {
  const smooth = await sharp(data, {raw}).blur(3).raw().toBuffer();
  for (let p = 0; p < data.length; p += 3) {
    if (data[p] === 0) data[p+1] = Math.max(0, Math.min(255, 64 + 2*(smooth[p+1]-64)));
  }
}

const digests = [
  "d18d9b9ab8c5516d02e157dd2cde0f1d0d160c21940e953ba22391269a545e7b",
  "92dd2c8850b128f9dcceb400f1367e3df96229f5309840fee4275b74f192ea11",
  "defce776241dcaf44cb0f081ee508c17dbea28aa5a22880bf7a5e8c25f96cbea",
  "5b3c6bea36cec0ec65b9ce5927db6b1c555c5fae60a227c774f9fcaecdf5bb33",
  "dfd0af2895bc91b028576359b2a0da6c86b5381619fd8e6d58d7d62876362032",
  "833d5368564b626a787b6d0a2b2432a0afaa89f72d4b46e5221a19b3a01ec380",
];
for (const [index, [body, url, w, h, offset, scale, shift]] of products.entries()) {
  if (process.argv.length > 2 && !process.argv.slice(2).includes(String(index))) continue;
  const folder = "public/atlas/" + body;
  const radar = body === "venus" && !scale;
  const bytes = await readProduct(url, offset + w*h*(scale ? 2 : radar ? 1 : 3));
  assert.equal(createHash("sha256").update(bytes).digest("hex"), digests[index], url);
  await mkdir(folder, { recursive: true });
  if (!scale) {
    if (radar) {
      // Missing radar pixels are not optical black. Map them to neutral return.
      for (let i = offset; i < bytes.length; i++) if (!bytes[i]) bytes[i] = 128;
      for (const size of [2048, 4096]) {
        await sharp(bytes.subarray(offset), {raw:{width:w,height:h,channels:1}})
          .resize(size,size/2,{fit:"fill"}).webp({ quality:87 }).toFile(folder + "/color-" + size + ".webp");
      }
      continue;
    }
    const rgb = Buffer.alloc(4096*2048*3);
    for (let c = 0; c < 3; c++) {
      const channel = bytes.subarray(offset+c*w*h, offset+(c+1)*w*h);
      const pixels = await sharp(channel, { raw: { width:w, height:h, channels:1 } })
        .resize(4096, 2048, { fit:"fill" }).greyscale().raw().toBuffer();
      for (let i = 0; i < pixels.length; i++) rgb[i*3+c] = pixels[i];
    }
    for (const size of [2048, 4096]) {
      await sharp(rgb, { raw:{width:4096,height:2048,channels:3} }).resize(size)
        .webp({ quality:90 }).toFile(folder + "/color-" + size + ".webp");
    }
    continue;
  }

  const data = Buffer.alloc(width*height*3);
  let min = Infinity, max = -Infinity, gaps = 0;
  for (let y = 0; y < height; y++) {
    for (let x = 0; x < width; x++) {
      const col = shift ? (x + width/2) % width : x;
      let sum = 0, count = 0;
      const endY = Math.round((y+1)*h/height), endX = Math.round((col+1)*w/width);
      for (let j = Math.round(y*h/height); j < endY; j++) {
        for (let i = Math.round(col*w/width); i < endX; i++) {
          const p = offset + 2*(j*w+i);
          const sample = offset ? bytes.readInt16LE(p) : bytes.readInt16BE(p);
          if (sample === -32768) continue;
          sum += sample * scale;
          count++;
        }
      }
      if (!count) gaps++;
      const meters = count ? sum/count : 0;
      min = Math.min(min, meters);
      max = Math.max(max, meters);
      const p = (y*width+x)*3;
      data[p] = count ? 255 : 0;
      data[p+1] = Math.max(0, Math.min(255, Math.round((meters + 8192)/128)));
    }
  }
  console.log(body, { min, max, gaps });
  if (gaps) await fadeGaps(data);
  await sharp(data,{raw}).webp({lossless:true}).toFile(folder + "/relief.webp");
}

// Cloud-top imagery only. No DEM or surface is inferred for a gas giant.
if (process.argv.length === 2 || process.argv.slice(2).includes("jupiter")) {
  const image = await fetch("https://assets.science.nasa.gov/content/dam/science/psd/photojournal/pia/pia07/pia07782/PIA07782.jpg");
  assert.ok(image.ok);
  const data = Buffer.from(await image.arrayBuffer());
  assert.equal(createHash("sha256").update(data).digest("hex"), "6b835ddd8036ea9efd25def04f75aa60b69b096025a37eeae5e9b6978e0a2281");
  await mkdir("public/atlas/jupiter", {recursive:true});
  await sharp(data).resize(2048,1024,{fit:"fill"}).webp({quality:90}).toFile("public/atlas/jupiter/color-2048.webp");
}
