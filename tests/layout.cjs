// Run with node tests/layout.cjs. All coordinates are Illustrator document points.
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const vm = require("node:vm");
const script = fs.readFileSync(path.join(__dirname, "..", "LabelPlates.jsx"), "utf8")
  .replace(/^\uFEFF#target illustrator\r?\n/, "");
const ctx = {};
vm.runInNewContext(script.replace("try{run();}", "try{this.layout=layout;this.slot=captionSlot;}"), ctx);
const rect = [20, 600, 520, 20], focus = [60, 350, 480, 60];
const dims = [230, 375, 260, 360], header = [60, 550, 485, 445];
const item = b => ({ b });
function model() {
  return { rect, focus, art:[item(focus)], head:[item(header)], dim:[], die:[] };
}
// Missing dimension geometry in 1.0.1 used to throw at line 694.
const missing = model();
missing.useDim=true;
assert.equal(ctx.layout(missing).ty,365.5);
const uncached = model();
uncached.dim = [item([80, 320, 95, 250]),item(dims)];
assert.equal(ctx.layout(uncached).ty,390.5);
// A narrow gap must never increase the artboard height or put text over the table.
const close = model();
close.dim = [item([240,438,261,405])];
assert.equal(ctx.slot(close,ctx.layout(close),90,12),398);
const crowded = model();
crowded.head = [item([60,580,480,355])];
assert.equal(ctx.slot(crowded,ctx.layout(crowded),90,12),null);
// Old saved flags may not disable any part of the template.
for(let flags=0;flags<8;flags++) for(let toggles=0;toggles<8;toggles++){
  const s=model();
  s.head=flags&1?[item(header)]:[];
  s.dim=flags&2?[item(dims)]:[];
  s.die=flags&4?[item(focus)]:[];
  s.useHead=!!(toggles&1);s.useDim=!!(toggles&2);s.useDie=!!(toggles&4);
  const a=ctx.layout(s);
  assert.equal(ctx.slot(s,a,120,12),flags&2?390.5:365.5);
  assert.equal(a.cx,270);
  assert.equal(a.width,500);
  assert.equal(a.height,580);
}
const onlyArt=model();
onlyArt.focus=undefined;onlyArt.head=[];onlyArt.dim=[item([100,NaN,125,32])];
assert.equal(ctx.layout(onlyArt).ty,365.5);
assert.deepEqual(onlyArt.focus,focus);
console.log("Missing bounds, title clearance and 64 fixed-size template combinations OK");
