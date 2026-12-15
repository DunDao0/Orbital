// Local preview only. Validate maps, named flights, replacement and fallback in a real WebGL context.
import assert from "node:assert/strict";
import { createRequire } from "node:module";
import { mkdir } from "node:fs/promises";
import sharp from "sharp";

const require = createRequire(import.meta.url);
const { chromium } = require(process.env.ORBIS_PLAYWRIGHT_MODULE || "playwright");
const browser = await chromium.launch(process.env.ORBIS_EDGE ? {channel:"msedge", args:["--enable-gpu","--use-angle=d3d11"]} : {});
const page = await browser.newPage({ viewport:{width:1440,height:900}, reducedMotion:"reduce" });
const output = "docs/atlas-visuals/mission-maps";
const base = "http://127.0.0.1:3000";
const errors = [];
const requests = new Set();
page.on("response", response => {
  if (response.ok()) requests.add(new URL(response.url()).pathname);
});
page.on("pageerror", e => errors.push(e.message));
page.on("console", m => {
  if (m.type() === "error" || (m.type() === "warning" && /WebGL|shader|INVALID_/.test(m.text()))) errors.push(m.text());
});
const canvas = page.locator("canvas.atlas-webgl");
const button = name => page.getByRole("button",{name,exact:true});
const planet = name => page.locator(".planet-chip").filter({hasText:name}).click();
const ready = name => page.waitForFunction(text => document.querySelector(".atlas-status [role=status]")?.textContent.includes(text), name);
async function capture(name) {
  await canvas.evaluate(el => el.scrollIntoView({block:"center",behavior:"instant"}));
  await page.waitForTimeout(1200);
  assert.equal(await page.locator("canvas").count(),1);
  assert.ok(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth+1));
  assert.deepEqual(errors,[]);
  console.log(name, await canvas.getAttribute("data-atlas-stats"), await canvas.getAttribute("data-atlas-camera"));
  await sharp(await page.screenshot()).webp({quality:88}).toFile(output+"/"+name+".webp");
}

try {
  await mkdir(output,{recursive:true});
  await page.goto(base + "/atlas?planet=mars");
  await canvas.waitFor();
  for (const [id,name,source,region] of [
    ["mars","Marte","Viking","Olympus Mons"],["mercury","Mercúrio","MESSENGER","Bacia Caloris"],
    ["venus","Vênus","Magellan","Maxwell Montes"],["jupiter","Júpiter","Cassini"],
  ]) {
    await planet(name);
    await ready(source);
    await capture("after-"+id);
    assert.ok(requests.has("/atlas/"+id+"/color-2048.webp"));
    if (!region) {
      assert.ok(!requests.has("/atlas/"+id+"/relief.webp"));
      continue;
    }
    assert.ok(requests.has("/atlas/"+id+"/relief.webp"));
    await button("Aproximar solo").click();
    const select = page.getByLabel("Explorar região de "+name);
    await select.selectOption({label:region});
    await page.waitForFunction(() => {
      const xyz = document.querySelector("canvas").dataset.atlasCamera?.split("/").map(Number);
      return xyz && Math.abs(Math.hypot(...xyz)-1.28)<.002;
    });
    await capture("region-"+id);
  }
  await page.setViewportSize({width:390,height:844});
  await planet("Mercúrio");
  await planet("Marte");
  await ready("Viking");
  await button("Aproximar solo").click();
  await page.getByLabel("Explorar região de Marte").selectOption({label:"Valles Marineris"});
  await capture("mobile-mars");
  await page.setViewportSize({width:1440,height:900});
  await page.goto(base);
  await page.waitForSelector(".solar-system-webgl");
  await button("Focar").click();
  for (const [id,name] of [["mars","Mars"],["venus","Venus"],["mercury","Mercury"],["jupiter","Jupiter"]]) {
    requests.clear();
    await button(name).click();
    await page.waitForTimeout(3000);
    assert.ok(requests.has("/atlas/"+id+"/color-2048.webp"), "focus: "+id);
  }
  assert.deepEqual(errors,[]);
  await page.route("**/atlas/mars/relief.webp", route=>route.fulfill({contentType:"image/webp",body:"invalid"}));
  await page.goto(base+"/atlas?planet=mars");
  await ready("indisponíveis");
  assert.equal(await canvas.count(),1);
  assert.deepEqual(errors,[]);
  console.log("OK: missions, mobile, orbital focus and fallback");
} finally {
  await browser.close();
}
