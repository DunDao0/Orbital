// Export existing browser evidence, no remote images. Requires the optional offline sharp tool.
import assert from "node:assert/strict";
import sharp from "sharp";
import { mkdir, readFile } from "node:fs/promises";

const out = "docs/atlas-visuals/oge";
const source = process.env.ORBIS_EDGE ? "oge-edge" : "oge-graphics";
const report = JSON.parse(await readFile("outputs/" + source + "/results.json", "utf8"));
assert.deepEqual(report.errors, []);
assert.ok(report.results.some(r => r.name === "restored"));
await mkdir(out, {recursive:true});
async function exportCapture(from, name, file) {
  const image = sharp("outputs/" + from + "/" + name + ".png");
  const {width,height} = await image.metadata();
  assert.ok(width >= 390 && height >= 844);
  await image.webp({quality:88}).toFile(out + "/" + file + ".webp");
}
for (const name of ["earth-medium","earth-surface","mobile","Marte","Saturno"]) {
  await exportCapture("oge-before",name,"before-"+name);
}
for (const name of ["earth-medium","earth-ultra","surface","near","andes","andes-clear","fly","terminator","earth-390",
  "Marte","Saturno","orbital-focus","orbital-Moon","orbital-Sun","orbital-Saturn","earth-window"]) {
  await exportCapture(source,name,"after-"+name);
}
const sky = JSON.parse(await readFile("outputs/constellations-live-graphics/results.json","utf8"));
assert.equal(sky.status,"passed");
await exportCapture("constellations-live-graphics","scorpius-night","sky-scorpius");
await exportCapture("constellations-live-graphics","andromeda-mobile","sky-andromeda");
console.table(report.results.filter(row => row.timing).map(({name,metrics,timing}) => ({name,metrics,...timing})));
