// Run with node tests/text-frames.cjs. No AI files or external dependencies.
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const vm = require("node:vm");
const script = fs.readFileSync(path.join(__dirname, "..", "LabelPlates.jsx"), "utf8")
  .replace(/^\uFEFF#target illustrator\r?\n/, "");
const inks = ["Black", "Blue"].map(name => ({ name, colorType: 2 }));
const colors = inks.map(spot => ({ typename: "SpotColor", spot, tint: 100 }));
colors.push({ typename: "CMYKColor", cyan: 20, magenta: 30, yellow: 10, black: 0 });
const layer = { typename: "Layer", name: "Этикетка", visible: true, layers: [] };
const doc = {
  layers: [layer], selection: [], spots: inks, name: "sample.ai",
  artboards: [{ name: "Этикетка", artboardRect: [0, 100, 100, 0] }]
};
function frame() {
  const x = {
    typename: "TextFrame", parent: layer, geometricBounds: [20, 45, 70, 30],
    contents: "ABC", lines: [{ contents: "ABC" }],
    characters: colors.map((fillColor, i) => ({
      contents: "ABC"[i], characterAttributes: { fillColor }
    }))
  };
  x.story = { textFrames: [x] };
  return x;
}
let button;
class Control {
  constructor(type, text) {
    this.type = type;
    this.text = text;
    this.preferredSize = {};
    if (type === "button" && text === "Собрать") button = this;
  }
  add(type, bounds, text) { return new Control(type, text); }
  show() {}
  center() {}
}
const ctx = { doc, Window: Control, ColorModel: { SPOT: 2, PROCESS: 1, REGISTRATION: 0 },
  NoColor: function () { this.typename = "NoColor"; } };
vm.runInNewContext(script.replace("try{run();}",
  "try{doc=this.doc;this.api={scan:scan,dialog:dialog,plan:plan,separateText:separateText};}"), ctx);
function check(x) {
  layer.pageItems = [x];
  const s = ctx.api.scan(0);
  ctx.api.dialog(s);
  assert.match(button.text, /3$/);
  assert.equal(button.enabled, true, "Three selected inks should enable assembly");
  return s;
}
const single = frame();
single.nextFrame = single;
single.previousFrame = {};
assert.equal(check(single).warnings.length, 0);
const unknown = frame();
Object.defineProperty(unknown, "story", {get() { throw Error("unavailable"); }});
assert.equal(check(unknown).warnings.length, 0);
const source = frame();
source.story.textFrames.push(frame());
const s = check(source);
const job = s.jobs[0];
const plan = ctx.api.plan(s.roots[0], s, job);
const independent = frame();
ctx.api.separateText(independent, plan, job);
assert.equal(independent.contents, "ABC");
assert.equal(independent.characters[1].characterAttributes.fillColor.typename, "NoColor");
const linked = frame();
linked.story.textFrames.push(source);
assert.throws(() => ctx.api.separateText(linked, plan, job), /ABC/);
const reflowed = frame();
reflowed.lines = [{contents:"A"}, {contents:"BC"}];
assert.throws(() => ctx.api.separateText(reflowed, plan, job), /ABC/);
for (const x of [source, linked, reflowed]) {
  assert.deepEqual(x.characters.map(c => c.characterAttributes.fillColor), colors);
}
console.log("Three-ink dialog and text frame safeguards OK");
