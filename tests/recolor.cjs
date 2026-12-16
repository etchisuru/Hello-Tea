// Run with node tests/recolor.cjs. Exercise the dialog loop on a synthetic label.
const assert=require("node:assert/strict"),fs=require("node:fs"),path=require("node:path"),vm=require("node:vm");
const code=fs.readFileSync(path.join(__dirname,"..","LabelPlates.jsx"),"utf8")
  .replace(/^\uFEFF#target illustrator\r?\n/,"");
const [wrong,right,blue,guide]=["PANTONE Black C (макет)","PANTONE Black C","Blue","Линия реза"]
  .map(name=>({name,colorType:2}));
const spot=(sp=wrong,tint=100)=>({typename:"SpotColor",spot:sp,tint});
const mix=k=>({typename:"CMYKColor",cyan:0,magenta:0,yellow:0,black:k});
const layer=name=>({name,typename:"Layer",visible:true,layers:[],pageItems:[]});
const art=layer("Этикетка"),header=layer("Шапка");
const doc={name:"sample.ai",typename:"Document",artboards:[{name:"Этикетка",artboardRect:[0,500,500,0]}],
  layers:[header,art],spots:[wrong,right,blue,guide],selection:[]};
doc.artboards.getActiveArtboardIndex=()=>0;
const shape=(props={})=>({parent:art,typename:"PathItem",geometricBounds:[50,280,120,270],filled:true,fillColor:spot(),...props});
const shapes=Array.from({length:50},()=>shape());
shapes[0].fillColor=spot(wrong,37);
Object.assign(shapes[1],{stroked:true,strokeColor:spot(blue)});
Object.assign(shapes[2],{stroked:true,strokeColor:spot(wrong,75)});
Object.assign(shapes[3],{stroked:true,strokeColor:spot(),filled:false,locked:true});
const compound=shape({typename:"CompoundPathItem",pathItems:[shape(),shape()]});
for(const p of compound.pathItems)p.parent=compound;
const tf=shape({typename:"TextFrame",contents:"ABCD",textRange:{},characters:
  [spot(),spot(),spot(blue),spot(wrong,55)].map((fillColor,i)=>({contents:"ABCD"[i],characterAttributes:{fillColor}}))});
tf.characters[2].characterAttributes.strokeColor=spot();
const black=shape({fillColor:mix(100)}),dark=shape({fillColor:mix(90)});
const hidden=shape({hidden:true}),outside=shape({geometricBounds:[600,280,630,260]});
const chip=shape({parent:header,geometricBounds:[30,470,40,460]});
header.pageItems.push(chip,{typename:"TextFrame",parent:header,contents:right.name,geometricBounds:[45,471,170,459]});
art.pageItems.push(...shapes,compound,tf,hidden,outside,black,dark,shape({typename:"RasterItem"}),
  shape({fillColor:spot(right)}),shape({fillColor:spot(guide)}));
art.locked=true;
let main=0,modals=0;
class Control {
  constructor(type,text){Object.assign(this,{type,text,children:[],preferredSize:{}});}
  add(type,b,text){const c=new Control(type,text);this.children.push(c);return c;}
  set selection(index){this.sel={index,text:this.text[index]};}
  get selection(){return this.sel;}
  center(){}
  close(){}
  show(){
    if(this.type!=="dialog")return;
    if(this.text.startsWith("Замена")){
      const [from,to]=this.children.filter(c=>c.type==="dropdownlist");
      assert(from.selection.text.startsWith(wrong.name));
      assert(to.selection.text.startsWith(right.name+" "));
      assert(!to.text.some(t=>t.startsWith(guide.name)));
      const all=this.children.flatMap(c=>c.children).find(c=>c.text.startsWith("Заменить все"));
      assert(all.enabled);assert.match(all.text,/52$/);
      if(++modals===1)return; // cancel
      all.onClick();return;
    }
    const panel=this.children.find(c=>c.type==="panel");
    const find=name=>panel.children.find(c=>c.children[0].text===name);
    if(++main===1){
      const row=find(wrong.name);
      const replace=row.children.find(c=>c.text==="Заменить…");
      assert(replace.visible);replace.onClick();
      assert.equal(shapes[0].fillColor.spot,wrong);
      replace.onClick();
    }else{
      assert(this.children.some(c=>typeof c.text==="string" && /Заменено объектов +52/.test(c.text)));
      assert(!find(wrong.name));assert(find(right.name).children[0].value);
    }
  }
}
const ctx={doc,Window:Control,app:{documents:[doc],activeDocument:doc},CoordinateSystem:{},DocumentColorSpace:{},
  alert:msg=>assert.fail(msg),ColorModel:{SPOT:2,PROCESS:1,REGISTRATION:0},SpotColor:function(){this.typename="SpotColor";}};
vm.runInNewContext(code.replace("try{run();}","try{this.api={scan:scan,repaint:repaint,replacements:replacements};run();}"),ctx);
assert.equal(main,2);assert.equal(modals,2);
assert.equal(shapes[0].fillColor.tint,37);
assert.equal(shapes[1].strokeColor.spot,blue);
assert.equal(shapes[2].strokeColor.tint,75);
assert.equal(shapes[3].strokeColor.spot,right);
assert(art.locked && shapes[3].locked);
for(const p of shapes.concat(compound.pathItems))if(p.filled)assert.equal(p.fillColor.spot,right);
assert.deepEqual(tf.characters.map(c=>c.characterAttributes.fillColor.spot),[right,right,blue,right]);
assert.equal(tf.characters[2].characterAttributes.strokeColor.spot,right);
assert.equal(tf.characters[3].characterAttributes.fillColor.tint,55);
for(const p of [chip,hidden,outside])assert.equal(p.fillColor.spot,wrong);
const {scan,repaint,replacements}=ctx.api;
let s=scan(0);
assert.equal(s.used["S:"+right.name],53);
assert.equal(s.used["@CMYK"],3);
assert.equal(replacements(s,"@CMYK","").total,2);
const q={id:"@CMYK",raw:"P:CMYKColor:0/0/0/10000",total:1,target:"S:Blue",keep:true};
assert.throws(()=>repaint(s,{...q,target:"S:"+guide.name}));
repaint(s,q);
assert.equal(black.fillColor.spot,blue);assert.equal(dark.fillColor.black,90);
const gradient=shape({fillColor:{typename:"GradientColor",gradient:{gradientStops:[{color:spot(blue)}]}}});
art.pageItems.push(gradient);
s=scan(0);
const b={id:"S:Blue",raw:"S:Blue",total:3,target:"S:"+right.name,keep:false};
assert.equal(s.used[b.id],4);
const original=black.fillColor;
Object.defineProperty(black,"fillColor",{configurable:true,get(){return original;},set(c){if(c.spot===right)throw Error("write denied");}});
assert.throws(()=>repaint(s,b),/write denied/);
assert(art.locked);assert.equal(shapes[1].strokeColor.spot,blue);
assert.equal(tf.characters[2].characterAttributes.fillColor.spot,blue);
Object.defineProperty(black,"fillColor",{value:spot(blue,25),writable:true});
repaint(scan(0),b);
assert.equal(black.fillColor.tint,100);
assert.equal(gradient.fillColor.gradient.gradientStops[0].color.spot,blue);
console.log("Bulk replacement dialog, 52 objects, rescan, tints, CMYK, exclusions and rollback OK");
