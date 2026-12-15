// Run with node tests/layout.cjs. Geometry is in Illustrator document points.
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const vm = require("node:vm");
const script = fs.readFileSync(path.join(__dirname, "..", "LabelPlates.jsx"), "utf8")
  .replace(/^\uFEFF#target illustrator\r?\n/, "");
const ctx = {};
vm.runInNewContext(script.replace("try{run();}", "try{this.layout=layout;}"), ctx);
const jobs = [{}, {}, {}];
const rect = [20, 600, 520, 20], focus = [60, 350, 480, 60];
const dims = [230, 375, 260, 360], header = [60, 550, 485, 445];
const item = b => ({ b });
function model() {
  return { rect, focus, box:{ head:header, art:focus }, art:[item(focus)],
    head:[item(header)], dim:[], die:[], useHead:true, useDim:true, useDie:true };
}
// 1.0.1 line 694: dimensions requested but no separate dimension bounds.
const missing = model();
const safe = ctx.layout(missing,jobs);
assert.equal(safe.ty,365.5);
assert.equal(safe.extra,0);
assert.equal(missing.useDim,false);
assert.equal(missing.useDie,false);
// Real dimension objects must still reserve space without a cached rectangle.
const uncached = model();
uncached.dim = [item([80, 320, 95, 250]),item(dims)];
delete uncached.box;
assert.equal(ctx.layout(uncached,jobs).ty,390.5);
const close = model();
close.dim = [item([240,438,261,405])];
assert.equal(ctx.layout(close,jobs).extra,30);
for(let flags=0;flags<8;flags++) for(let toggles=0;toggles<8;toggles++){
  const s=model();
  s.head=flags&1?[item(header)]:[];
  s.dim=flags&2?[item(dims)]:[];
  s.die=flags&4?[item(focus)]:[];
  s.useHead=!!(toggles&1);s.useDim=!!(toggles&2);s.useDie=!!(toggles&4);
  const a=ctx.layout(s,jobs);
  assert.equal(a.head,!!(flags&toggles&1));
  assert.equal(s.useDim,!!(flags&toggles&2));
  assert.equal(s.useDie,!!(flags&toggles&4));
  assert.equal(a.ty, a.head ? (s.useDim?390.5:365.5):640);
  assert.equal(a.width,500);
  assert.equal(a.height,580+a.extra);
}
const onlyArt=model();
onlyArt.focus=undefined;onlyArt.head=[];onlyArt.dim=[item([100,NaN,125,32])];
assert.equal(ctx.layout(onlyArt,jobs).ty,640);
assert.equal(onlyArt.useDim,false);
assert.deepEqual(onlyArt.focus,focus);
console.log("Missing bounds, title clearance and 64 service-layer combinations OK");
