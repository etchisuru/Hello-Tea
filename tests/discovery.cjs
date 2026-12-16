// Run with node tests/discovery.cjs. Synthetic 177 x 135 mm art, no client files.
const assert=require("node:assert/strict"),fs=require("node:fs"),vm=require("node:vm");
const path=require("node:path");
const jsx=fs.readFileSync(path.join(__dirname,"..","LabelPlates.jsx"),"utf8")
  .replace(/^\uFEFF#target illustrator\r?\n/,"");
const frame=[155,435,155+177*72/25.4,435-135*72/25.4];
function fixture(name,opts={}){
  const spot=name=>({name,colorType:2});
  const plum=spot("PANTONE 5115 C"),light=spot("PANTONE 521 C"),black=spot("PANTONE Black C");
  const extra=spot("PANTONE Black C (макет)"),white=spot("Белила флекса"),cut=spot("Линия реза");
  const tint=s=>({typename:"SpotColor",spot:s,tint:100});
  const mark=(b,c)=>({typename:"PathItem",geometricBounds:b,filled:true,fillColor:tint(c)});
  const line={typename:"PathItem",geometricBounds:frame,stroked:true,strokeColor:tint(cut)};
  const text=(b,contents)=>({typename:"TextFrame",geometricBounds:b,contents});
  const group=(b,...pageItems)=>({typename:"GroupItem",geometricBounds:b,pageItems});
  const layer=(name,...pageItems)=>{
    const l={name,typename:"Layer",visible:true,layers:[],pageItems};
    for(const item of pageItems)item.parent=l;
    return l;
  };
  const top=layer("Шапка макета",text([300,610,440,590],"PANTONE 5115 C"),text([300,570,440,550],"PANTONE 521 C"),
    text([300,530,350,512],"CMYK"),text([535,610,644,590],"PANTONE Black C"),mark([500,615,525,590],extra),
    text([535,570,655,550],"Белила флекса"),mark([500,575,525,550],white));
  const mask={typename:"PathItem",clipping:true,geometricBounds:frame};
  const image={typename:"RasterItem",geometricBounds:[-2200,800,754,-60]};
  const photo=group(image.geometricBounds,mask,image);photo.clipped=true;
  const design=group(opts.oversize?image.geometricBounds:frame,
    mark([202,368,318,322],plum),mark([430,350,570,316],light),
    mark([428,270,580,105],black),photo);
  if(opts.both)design.pageItems.push(mark([250,115,300,90],extra));
  const body=layer(name,design);
  if(opts.product)design.name="Продукт и этикетка";
  if(opts.duplicate)top.pageItems.push(Object.assign(mark([600,655,625,630],spot("Белила флекса ")),{parent:top}));
  if(opts.hidden)body.visible=false;
  const layers=[top,layer("Размеры этикетки",text([375,458,420,445],"177 мм")),body,layer("Линия реза",line)];
  if(opts.shared){layers.pop();design.pageItems.unshift(line);}
  if(opts.nested){
    const wrapper=layer("Шапка макета");wrapper.layers.push(body);body.parent=wrapper;layers[2]=wrapper;
  }
  if(opts.symbol)design.pageItems=[{typename:"SymbolItem",geometricBounds:frame}];
  const doc={name:"sample.ai",spots:[plum,light,black,extra,white,cut],selection:[],layers,
    artboards:[{name:"Этикетка",artboardRect:[0,700,842,0]}]};
  const ctx={doc,ColorModel:{SPOT:2,PROCESS:1,REGISTRATION:0}};
  vm.runInNewContext(jsx.replace("try{run();}",
    "try{doc=this.doc;this.api={scan:scan,plan:plan,picked:picked};}"),ctx);
  const api=ctx.api,s=api.scan(0);
  return {api,s,design,top,body};
}
for(const [name,opts] of [
  ["Шапка макета",{}],["Размеры этикетки",{}],["Линия реза",{shared:true}],
  ["Этикетка",{nested:true}],["Общий слой",{oversize:true}],["Продукт и этикетка",{}],
  ["Оформление",{product:true}],["Общий слой",{duplicate:true}],["Оформление",{}]
]){
  const {s,api,design}=fixture(name,opts);
  assert.deepEqual(Array.from(s.cut),frame);
  assert.equal(s.images,1,name+" should include the clipped photo");
  assert.equal(s.die.length,1);assert.equal(s.dim.length,1);
  assert.equal(s.head.length,opts.duplicate?8:7);
  const jobs=api.picked(s);
  assert.equal(jobs.length,4);
  assert.equal(s.jobs.filter(j=>j.kind==="white").length,1);
  assert.equal(s.jobs.filter(j=>j.title.includes("Black")).length,1);
  const root=s.roots.find(n=>n.x===design);
  for(const job of jobs){
    const m=api.plan(root,s,job);
    assert(m.take && !root.fixed);
    assert.equal(m.kids.filter(k=>!k.n.fixed && k.take).length,1);
    assert.equal(m.kids[m.kids.length-1].take,job.id==="@CMYK");
    if(opts.shared)assert(m.kids[0].n.fixed);
  }
}
const both=fixture("Общий слой",{both:true});
assert.equal(both.api.picked(both.s).filter(j=>j.title.includes("Black")).length,2);
for(const [name,opts] of [["Оформление",{hidden:true}],["Оформление",{symbol:true}],["Разбор этикетки • Этикетка • 2–5",{}]]){
  const {s,api}=fixture(name,opts);
  assert.equal(api.picked(s).length,0);
  assert(s.warnings.some(w=>w.includes("Контур найден")));
  if(opts.hidden)assert(s.warnings[0].includes("Оформление"));
}
console.log("Shared layers, masks, oversized bounds, hidden art, independent spots and diagnostics OK");
