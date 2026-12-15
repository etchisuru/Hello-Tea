// Run with node tests/compound.cjs. No files are opened in Illustrator.
const assert=require("node:assert/strict"), fs=require("node:fs"), vm=require("node:vm");
const path=require("node:path");
const jsx=fs.readFileSync(path.join(__dirname,"..","LabelPlates.jsx"),"utf8")
  .replace(/^\uFEFF#target illustrator\r?\n/,"");
const black={name:"Black 7 C",colorType:2},blue={name:"645 C",colorType:2};
const color=spot=>({typename:"SpotColor",spot,tint:100});
const b=[40,80,54,65];
function shape(name,spot){
  return {name,typename:"PathItem",geometricBounds:b,filled:!!spot,fillColor:spot?color(spot):null};
}
function ring(name,spot){
  return {name,typename:"CompoundPathItem",geometricBounds:b,
    pathItems:[shape("hole"),shape("outer",spot)],
    duplicate(layer){
      assert.equal(layer.parent.isScratch,true);
      const copy={...this,parent:layer};
      Object.defineProperty(copy,"selected",{set(){layer.parent.selection=[copy];}});
      layer.pageItems.push(copy);
      return copy;
    }};
}
function group(...pageItems){
  return {name:"",typename:"GroupItem",geometricBounds:b,pageItems};
}
function simulate(mode){
  const A=ring("A",black),jar=ring("jar"),six=ring("6");
  const eac=group(shape("E",black),A,shape("C",black));
  const period=group(jar,six,shape("M",black));
  const mixed=group(shape("ink",black),ring("unknown"),shape("ink2",blue));
  const layer={typename:"Layer",visible:true,name:"Layer 1",layers:[],pageItems:[eac,period,mixed]};
  for(const x of layer.pageItems)x.parent=layer;
  const doc={layers:[layer],spots:[black,blue],name:"sample.ai",selection:[],
    artboards:[{name:"Этикетка",artboardRect:[0,120,100,0]}],
    activate(){app.activeDocument=this;}};
  let calls=0,closed=false;
  const app={activeDocument:doc,documents:{add(){
    const tmp=app.activeDocument={isScratch:true,layers:{
      add(){return {typename:"Layer",parent:tmp,pageItems:[],remove(){}};}},
      close(option){assert.equal(option,"discard");closed=true;}};
    return tmp;
  }},executeMenuCommand(cmd){
    assert.equal(cmd,"expandStyle");
    assert.equal(app.activeDocument.isScratch,true);
    const copy=app.activeDocument.selection[0];
    calls++;
    if(mode==="fail")throw Error("unavailable");
    const result=copy.name==="unknown"?group(shape("1",black),shape("2",blue)):
      group(group(ring("expanded",black)));
    copy.parent.pageItems=[result];
  }};
  const ctx={doc,app,ColorModel:{SPOT:2,PROCESS:1,REGISTRATION:0},
    SaveOptions:{DONOTSAVECHANGES:"discard"},ElementPlacement:{PLACEATEND:1}};
  vm.runInNewContext(jsx.replace("try{run();}",
    "try{doc=this.doc;this.api={scan:scan,plan:plan,separate:separateItem};}"),ctx);
  const api=ctx.api,s=api.scan(0);
  const blackJob=s.jobs.find(j=>j.id==="S:Black 7 C"),blueJob=s.jobs.find(j=>j.id==="S:645 C");
  for(let i=0;i<2;i++){
    const m=api.plan(s.roots[i],s,blackJob);
    assert.deepEqual(Array.from(m.kids,x=>x.take),[true,true,true]);
    assert(!api.plan(s.roots[i],s,blueJob).take);
    const copy=JSON.parse(JSON.stringify(layer.pageItems[i],(k,v)=>k==="parent"?undefined:v));
    const before=JSON.stringify(copy);
    api.separate(copy,m,blackJob);
    assert.equal(JSON.stringify(copy),before,"Keep appearance and all counters intact");
  }
  assert.equal(app.activeDocument,doc);
  assert.equal(calls,3);
  assert(closed);
  assert(!api.plan(s.roots[2],s,blackJob).kids[1].take);
  assert(!api.plan(s.roots[2],s,blueJob).kids[1].take);
  assert(s.warnings.some(w=>w.includes("пропущены (1)")));
  assert.equal(s.warnings.some(w=>w.includes("одноцветной")),mode==="fail");
  assert(!jar.pathItems[1].filled && !six.pathItems[1].filled);
  assert(!A.pathItems[0].filled && A.pathItems[1].filled);
}
simulate("ok");
simulate("fail");
console.log("Compound holes, EAC, 6M, appearance isolation, fallback and mixed-group safeguards OK");
