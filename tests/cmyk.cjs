// Run with node tests/cmyk.cjs. Process content and technical artwork are separate.
const assert=require("node:assert/strict"),fs=require("node:fs"),path=require("node:path"),vm=require("node:vm");
const code=fs.readFileSync(path.join(__dirname,"..","LabelPlates.jsx"),"utf8")
  .replace(/^\uFEFF#target illustrator\r?\n/,"");
const guide={name:"Границы ЧЗ",colorType:2};
const layer={name:"Этикетка",typename:"Layer",visible:true,layers:[],pageItems:[]};
const doc={name:"sample.ai",artboards:[{name:"Этикетка",artboardRect:[0,400,500,0]}],
  layers:[layer],spots:[guide],selection:[]};
const ctx={doc,ColorModel:{SPOT:2,PROCESS:1,REGISTRATION:0},NoColor:function(){},CMYKColor:function(){}};
vm.runInNewContext(code.replace("try{run();}",
  "try{doc=this.doc;this.api={scan:scan,plan:plan,picked:picked,build:buildJobs,pack:pack,recall:recall,caption:addCaption,layout:layout};}"),ctx);
const api=ctx.api;
function item(typename,n,props){
  return Object.assign({parent:layer,typename,geometricBounds:[50,280-n*14,120,270-n*14]},props);
}
for(let i=0;i<3;i++)layer.pageItems.push(item("RasterItem",i));
for(let i=0;i<8;i++)layer.pageItems.push(item("PathItem",i+3,
  {filled:true,fillColor:{typename:"CMYKColor",cyan:70,magenta:0,yellow:60,black:i*5}}));
layer.pageItems.push(item("PathItem",11,{stroked:true,strokeColor:{typename:"SpotColor",spot:guide,tint:100}}));
for(const label of ["CMYK","СМYК","СМИК",""]){
  const header={name:"Шапка",typename:"Layer",visible:true,layers:[],pageItems:[]};
  if(label)header.pageItems.push({parent:header,typename:"TextFrame",contents:label,geometricBounds:[20,390,110,370]});
  doc.layers=[header,layer];
  const s=api.scan(0);
  assert.equal(!!s.declared["@CMYK"],!!label);
  // A stale or conflicting title must never rename the process plate or create a guide job.
  s.jobs=[];s.declared["@CMYK"]="Тех. метка";s.used["@tech"]=1;
  api.build(s);
  assert(!s.jobs.some(j=>j.id==="@tech"));
  const jobs=api.picked(s);
  assert.equal(jobs.length,1);
  const j=jobs[0];
  assert.equal(j.title,"CMYK");assert.equal(j.id,"@CMYK");assert.equal(j.kind,"");
  assert(api.recall(s,api.pack(s).replace("~CMYK~","~"+encodeURIComponent("Тех. метка")+"~")));
  assert.equal(j.title,"CMYK");
  const dest={textFrames:{add:()=>({textRange:{characterAttributes:{}},height:12,width:38})}};
  const title=api.caption(s,j,dest,560,0,api.layout(s));
  assert.equal(title.contents,"CMYK");
  assert.equal(title.name,"Название • CMYK");
  const visible=()=>s.roots.filter(n=>!n.fixed && api.plan(n,s,j).take);
  assert.equal(visible().length,11);
  assert(!visible().some(n=>n.z==="@tech"));
  s.onlyImages=true;
  assert.equal(visible().length,3);
  assert(visible().every(n=>n.raster));
}
console.log("CMYK caption, legacy settings, 3 images, 8 process shapes and technical exclusions OK");
