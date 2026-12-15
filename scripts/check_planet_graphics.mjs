// Local production preview only. Run separately from the scientific API gate.
import assert from "node:assert/strict";
import { createRequire } from "node:module";
import { mkdir, writeFile } from "node:fs/promises";

const require = createRequire(import.meta.url);
const { chromium } = require(process.env.ORBIS_PLAYWRIGHT_MODULE || "playwright");
const browser = await chromium.launch(process.env.ORBIS_EDGE ? { channel: "msedge", args: ["--enable-gpu","--use-angle=d3d11"] } : {});
const page = await browser.newPage({ viewport: { width: 1440, height: 900 } });
// Count real draw calls and released textures in the isolated browser only.
await page.addInitScript(() => {
  const proto = WebGL2RenderingContext.prototype;
  const probe = window.graphicsProbe = { textures: 0, released: 0, frames: 0, lastFrame: -1, loops: 0 };
  const request = window.requestAnimationFrame.bind(window);
  const renderers = new Set();
  window.requestAnimationFrame = callback => request(timestamp => {
    if (callback !== probe.active) probe.active = callback;
    try { callback(timestamp); } finally { probe.active = undefined; }
  });
  for (const method of ["createTexture","deleteTexture","drawElements"]) {
    const original = proto[method];
    proto[method] = function(...args) {
      const result = original.apply(this,args);
      if (method === "createTexture" && result) probe.textures++;
      if (method === "deleteTexture" && args[0]) probe.released++;
      if (method === "drawElements" && probe.active) {
        renderers.add(probe.active);
        probe.loops = renderers.size;
      }
      if (method === "drawElements" && probe.lastFrame !== document.timeline.currentTime) {
        probe.lastFrame = document.timeline.currentTime;
        probe.frames++;
      }
      return result;
    };
  }
});
const output = process.env.ORBIS_EDGE ? "outputs/oge-edge" : "outputs/oge-graphics";
await mkdir(output, { recursive: true });
page.setDefaultTimeout(90_000);
const results = [], errors = [], warnings = [];
page.on("pageerror", e => errors.push(e.message));
page.on("console", m => {
  if (m.type() === "warning") warnings.push(m.text());
  if (m.type() === "error") errors.push(m.text() + " " + m.location().url);
});
const base = "http://127.0.0.1:3000";
const canvas = page.locator("canvas.atlas-webgl");
const button = name => page.getByRole("button", { name, exact: true });
async function capture(name, delay = 2300) {
  await page.waitForTimeout(delay);
  const state = await page.evaluate(() => {
    const canvas = document.querySelector("canvas");
    return {
      dimensions: [innerWidth,innerHeight], overflow: document.documentElement.scrollWidth - innerWidth,
      canvases: document.querySelectorAll("canvas").length, renderer: canvas?.dataset.engine,
      metrics: canvas?.dataset.atlasStats, camera: canvas?.dataset.atlasCamera,
      status: document.querySelector(".atlas-status")?.innerText,
      resources: window.graphicsProbe,
    };
  });
  results.push({ name, ...state });
  await page.screenshot({ path: output + "/" + name + ".png" });
  console.log(name, state.metrics, state.camera);
  assert.equal(state.canvases, 1);
  assert.ok(state.overflow <= 1, "Horizontal overflow on " + name);
  assert.equal(errors.length, 0, errors.join("\n").slice(0, 1600));
}
async function center() {
  await page.evaluate(() => document.querySelector("canvas").scrollIntoView({block:"center",behavior:"instant"}));
}
try {
  await page.goto(base + "/atlas?planet=earth");
  await canvas.waitFor();
  await page.waitForFunction(() => document.querySelector(".atlas-status")?.innerText.includes("NASA"));
  await center();
  console.log("GPU", await page.evaluate(() => {
    const gl = document.querySelector("canvas").getContext("webgl2");
    return gl.getParameter(gl.getExtension("WEBGL_debug_renderer_info").UNMASKED_RENDERER_WEBGL);
  }));
  const quality = page.getByRole("button", { name: /^Qualidade:/ });
  for (const level of ["low", "medium", "high", "ultra"]) {
    await quality.click();
    await capture("earth-" + level);
    results.at(-1).timing = await page.evaluate(async () => {
      const intervals = [];
      let t = performance.now();
      while (intervals.length < 30) {
        await new Promise(requestAnimationFrame);
        const now = performance.now();
        intervals.push(now-t);
        t = now;
      }
      intervals.sort((a,b)=>a-b);
      return { n: intervals.length, median: intervals[15], p95: intervals[28] };
    });
    assert.ok(results.at(-1).status.toLowerCase().includes(level));
  }
  await quality.click();
  await quality.click();
  await quality.click();
  await button("Aproximar solo").click();
  await page.waitForFunction(() => {
    const pose = document.querySelector("canvas")?.dataset.atlasCamera;
    return pose && Math.abs(Math.hypot(...pose.split("/").map(Number))-1.62) < .001;
  });
  await capture("surface");
  await page.getByLabel("Explorar região da Terra").selectOption({label:"Andes"});
  await capture("andes",2800);
  const layers = page.locator("summary").filter({hasText:"Camadas e atribuição"});
  if (!(await layers.evaluate(element => element.parentElement.open))) await layers.click();
  const clouds = page.getByRole("checkbox",{name:"Nuvens procedurais",exact:true});
  await clouds.uncheck();
  await center();
  await capture("andes-clear");
  await page.getByLabel("Exposição",{exact:true}).press("ArrowUp");
  assert.equal(await page.getByLabel("Exposição",{exact:true}).inputValue(),"1.04");
  await page.getByLabel("Exposição",{exact:true}).press("ArrowDown");
  await clouds.check();
  await center();
  await button("Órbita").click();
  await page.waitForTimeout(2100);
  await button("Aproximar solo").click();
  await page.waitForTimeout(2100);
  await canvas.focus();
  for (let i=0;i<17;i++) await page.keyboard.press("=");
  await capture("near");
  assert.ok(Math.hypot(...results.at(-1).camera.split("/").map(Number)) < 1.08);
  await button("Aproximar solo").click();
  await page.waitForTimeout(2200);
  await button("Sobrevoar").click();
  await page.waitForFunction(() => {
    const pose = document.querySelector("canvas")?.dataset.atlasCamera;
    return pose && Math.hypot(...pose.split("/").map(Number)) < 1.06;
  });
  await capture("fly");
  await button("Parar sobrevoo").click();
  await capture("stop");
  await button("Órbita").click();
  await page.waitForFunction(() => document.querySelector("canvas")?.dataset.atlasCamera?.endsWith("/5.5000"));
  await capture("return");
  assert.ok(results.at(-1).resources.released > 0, "quality switch must release textures");
  await canvas.focus();
  for (let i=0;i<9;i++) await page.keyboard.press("ArrowRight");
  await capture("terminator");
  await button("Órbita").click();
  await page.waitForTimeout(2100);
  await button("Tela cheia").click();
  await page.waitForFunction(() => !!document.fullscreenElement);
  await capture("fullscreen");
  await button("Tela cheia").click();
  await page.waitForFunction(() => !document.fullscreenElement);
  for (let i=0;i<4;i++) await quality.click();
  for (const planet of ["Mercúrio","Vênus","Terra","Marte","Júpiter","Saturno","Urano","Netuno","Plutão"]) {
    await page.locator(".planet-chip").filter({hasText:planet}).click();
    await center();
    await capture(planet);
  }
  await page.locator(".planet-chip").filter({hasText:"Terra"}).click();
  for (const [width,height] of [[1920,1080],[390,844]]) {
    await page.setViewportSize({width,height});
    await center();
    await capture("earth-" + width);
  }
  await page.setViewportSize({width:1440,height:900});
  await page.goto(base + "/atlas/earth");
  await canvas.waitFor();
  await center();
  await capture("earth-window");
  await page.goto(base);
  await page.waitForSelector(".solar-system-webgl");
  await center();
  await button("Focar").click();
  await capture("orbital-focus", 4300);
  for (const name of ["Sun","Moon","Saturn"]) {
    await button(name).click();
    await center();
    await capture("orbital-" + name, 3300);
  }
  await page.goto(base + "/missions");
  assert.equal(await page.locator("canvas").count(),0);
  await page.goto(base + "/atlas?planet=earth");
  await canvas.waitFor();
  await center();
  await capture("remount");
  assert.ok(results.at(-1).resources.frames > 0);
  assert.equal(results.at(-1).resources.loops,1,"expected one WebGL frame callback after returning");
  await page.evaluate(() => {
    const gl = document.querySelector("canvas").getContext("webgl2");
    window.lossExtension = gl.getExtension("WEBGL_lose_context");
    window.lossExtension?.loseContext();
  });
  if (await page.evaluate(() => Boolean(window.lossExtension))) {
    await page.locator(".context-warning").waitFor();
    await page.evaluate(() => window.lossExtension.restoreContext());
    await page.locator(".context-warning").waitFor({state:"hidden"});
    await capture("restored");
    const initial = await page.evaluate(() => window.graphicsProbe.frames);
    await page.waitForFunction(count => window.graphicsProbe.frames > count + 2, initial);
  }
  assert.deepEqual(errors, []);
  assert.deepEqual(warnings.filter(w => /WebGLProgram|shader error|INVALID_/i.test(w)), []);
} finally {
  await writeFile(output + "/results.json", JSON.stringify({results,errors,warnings}, null, 2));
  await browser.close();
}
