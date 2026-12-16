// Run with node tests/outlines.cjs. Mock native createOutline, including a failed conversion.
const assert=require("node:assert/strict"),fs=require("node:fs"),path=require("node:path"),vm=require("node:vm");
const code=fs.readFileSync(path.join(__dirname,"..","LabelPlates.jsx"),"utf8")
  .replace(/^\uFEFF#target illustrator\r?\n/,"");
const [ink,other]=["Purple","Black"].map(name=>({name,colorType:2}));
const spot=(sp,tint=100)=>({typename:"SpotColor",spot:sp,tint});
const no={typename:"NoColor"},paper={typename:"CMYKColor",cyan:0,magenta:0,yellow:0,black:0};
const board={name:"Этикетка",artboardRect:[0,300,300,0]};
const doc={typename:"Document",artboards:[board],layers:[],spots:[ink,other],selection:[]};
const layer={parent:doc,typename:"Layer",name:"Этикетка",layers:[],visible:true,pageItems:[]};
doc.layers.push(layer);
let closed=0,probes=0;
const ctx={doc,app:{activeDocument:doc,documents:{add(){
  const tmp={layers:{add(){return {pageItems:[],remove(){}};}},close(opt){assert.equal(opt,0);closed++;}};
  ctx.app.activeDocument=tmp;return tmp;
}}},ElementPlacement:{PLACEATEND:1},SaveOptions:{DONOTSAVECHANGES:0},ColorModel:{SPOT:2,PROCESS:1,REGISTRATION:0},
  CMYKColor:function(){this.typename="CMYKColor";},NoColor:function(){this.typename="NoColor";}};
doc.activate=()=>{ctx.app.activeDocument=doc;};
vm.runInNewContext(code.replace("try{run();}",
  "try{doc=this.doc;this.api={scan:scan,plan:plan,separate:separateItem,diagnose:diagnoseText};}"),ctx);
const api=ctx.api;
function frame(){
  const x={typename:"TextFrame",parent:layer,layer,contents:"8185",geometricBounds:[5,55,50,45],lines:[{contents:"8185"}],
    characters:[spot(ink,60),spot(other),paper,spot(other)].map((fillColor,i)=>({
      contents:"8185"[i],characterAttributes:{fillColor,strokeColor:i===3?spot(ink):no}}))};
  return x;
}
function group(kids){
  const g={typename:"GroupItem",pageItems:kids};
  for(const p of kids)p.remove=()=>kids.splice(kids.indexOf(p),1);
  return g;
}
function glyphs(){
  const p=(fillColor,strokeColor=no)=>({typename:"PathItem",filled:fillColor!==no,fillColor,stroked:strokeColor!==no,strokeColor});
  return group([{typename:"CompoundPathItem",pathItems:[p(no),p(spot(ink,60))]},group([p(spot(other)),p(paper),p(spot(other),spot(ink))])]);
}
const original=frame();
original.createOutline=()=>assert.fail("source must never be outlined");
layer.pageItems=[original];doc.textFrames=[original];doc.selection=[original];
const s=api.scan(0),j=s.jobs.find(job=>job.id==="S:Purple"),m=api.plan(s.roots[0],s,j);
s.outline=true;
let g;
const copy=frame();
copy.createOutline=function(){
  assert.equal(this.characters[1].characterAttributes.fillColor.spot,other);
  return g=glyphs();
};
api.separate(copy,m,j,s);
assert.equal(s.outlined,1);
assert.equal(g.pageItems[0].pathItems.length,2);
assert.equal(g.pageItems[0].pathItems[1].fillColor.tint,60);
assert.equal(g.pageItems[1].pageItems.length,1);
assert.equal(g.pageItems[1].pageItems[0].filled,false);
assert.equal(g.pageItems[1].pageItems[0].stroked,true);
api.separate(copy,{...m,white:true},j,s);
assert.equal(g.pageItems[1].pageItems.length,2);
api.separate(copy,{...m,paint:true},{...j,paint:spot(other)},s);
assert.equal(g.pageItems[0].pathItems[1].fillColor.spot,other);
assert.equal(g.pageItems[1].pageItems.length,3);
assert.throws(()=>api.separate(original,m,j,s),/исходный/);
assert.throws(()=>api.separate({...frame(),createOutline(){throw Error("native error");}},m,j,s),/8185[\s\S]*native error/);
assert.throws(()=>api.separate({...frame(),createOutline(){return group([]);}},m,j,s),/8185/);
assert.throws(()=>api.separate({...frame(),createOutline(){return group([{typename:"TextFrame"}]);}},m,j,s),/8185/);
let removed=false;
api.separate({...frame(),remove(){removed=true;}},{...m,take:false},j,s);
assert(removed);
const editable=frame();
api.separate(editable,m,j,{outline:false});
assert.equal(editable.characters[1].characterAttributes.fillColor.typename,"NoColor");
assert.equal(original.characters[1].characterAttributes.fillColor.spot,other);
const second=frame();
second.duplicate=()=>assert.fail("out of selection");
doc.textFrames.push(second);
original.duplicate=parent=>{
  const dup=frame();dup.parent=parent;dup.characters[1].characterAttributes.fillColor=no;
  dup.createOutline=function(){
    probes++;
    assert.notEqual(ctx.app.activeDocument,doc);
    if(this.characters[1].characterAttributes.fillColor.typename==="NoColor")throw Error("outline error");
    return glyphs();
  };
  parent.pageItems.push(dup);
  return {typename:"TextRange"};
};
const result=api.diagnose(s);
assert.match(result,/8185/);assert.match(result,/outline error/);assert.match(result,/пробной заливкой/);
assert.equal(probes,2);assert.equal(closed,1);assert.equal(ctx.app.activeDocument,doc);
assert.equal(original.characters[1].characterAttributes.fillColor.spot,other);
console.log("Full-text outlines, holes, tint, strokes, knockout, masks, failed frame and diagnostic retry OK");
