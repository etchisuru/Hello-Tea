// Run with node tests/template.cjs. Synthetic one-layer and grouped templates.
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const vm = require("node:vm");
const script = fs.readFileSync(path.join(__dirname, "..", "LabelPlates.jsx"), "utf8")
  .replace(/^\uFEFF#target illustrator\r?\n/, "");
const black = {name:"Black 7 C",colorType:2}, blue = {name:"645 C",colorType:2};
const cut = {name:"Линия реза",colorType:2};
const ink = spot => ({typename:"SpotColor",spot,tint:100});
const green = {typename:"CMYKColor",cyan:50,magenta:0,yellow:100,black:0};
const line = (geometricBounds,strokeColor) => ({
  typename:"PathItem",geometricBounds,stroked:true,strokeColor,filled:false
});
const group = (geometricBounds,pageItems) => ({typename:"GroupItem",geometricBounds,pageItems});
const label = (geometricBounds,contents) => ({typename:"TextFrame",contents,geometricBounds});
const lab={typename:"LabColor",l:80,a:-42,b:50};
for(const grouped of [true,false]) for(const stroke of [ink(cut),green,lab,null]){
  const layer={typename:"Layer",name:"Layer 1",visible:true,layers:[]};
  const items=[
    group([40,570,430,440],[
      line([40,540,170,440],ink(blue)),label([50,570,85,553],"1234"),
      label([190,530,320,510],"Pantone Black 7 C"),
      label([190,500,320,480],"Pantone 645 C")
    ]),
    label([200,395,240,383],"106 мм"),
    label([390,270,400,220],"107 мм"),
    line([90,320,170,290],ink(black)),line([190,320,260,290],ink(blue))
  ];
  if(stroke)items.push(line([70,375,370,60],stroke));
  layer.pageItems=grouped?[group([40,570,430,60],items)]:items;
  for(const x of layer.pageItems)x.parent=layer;
  const doc={name:"sample.ai",spots:[black,blue,cut],selection:[],layers:[layer],
    artboards:[{name:"Этикетка",artboardRect:[0,600,500,0]}]};
  const ctx={doc,ColorModel:{SPOT:2,PROCESS:1,REGISTRATION:0}};
  vm.runInNewContext(script.replace("try{run();}",
    "try{doc=this.doc;this.api={scan:scan,plan:plan,picked:picked,recall:recall,pack:pack,layout:layout};}"),ctx);
  const t=ctx.api,s=t.scan(0);
  assert(t.recall(s,t.pack(s).replace("01111|","01000|")));
  assert.equal(s.head.length,4);
  assert.equal(s.dim.length,2);
  assert.equal(s.die.length,stroke?1:0);
  assert.equal(s.choices.length,2);
  assert.equal(t.layout(s).ty,410.5);
  if(stroke)assert.equal(t.layout(s).cx,220);
  const jobs=t.picked(s);
  assert.equal(jobs.length,2);
  for(const j of jobs){
    const roots=Array.from(s.roots,x=>t.plan(x,s,j));
    const nodes=grouped?roots[0].kids:roots;
    assert(nodes[0].kids.every(node=>node.take&&node.n.fixed));
    assert(nodes[1].n.fixed&&nodes[2].n.fixed);
    if(stroke)assert(nodes[5].take&&nodes[5].n.fixed);
    assert.equal(nodes[3].take,j.id==="S:Black 7 C");
    assert.equal(nodes[4].take,j.id==="S:645 C");
  }
}
console.log("Grouped and ungrouped masters, process and spot outlines, legacy settings OK");
