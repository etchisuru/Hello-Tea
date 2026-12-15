// Run with node tests/picker.cjs. The simulated controls fire changes on programmatic
// selection too, so selecting from the image must not toggle the same object twice.
const assert=require("node:assert/strict"),fs=require("node:fs"),vm=require("node:vm");
const path=require("node:path");
const jsx=fs.readFileSync(path.join(__dirname,"..","LabelPlates.jsx"),"utf8")
  .replace(/^\uFEFF#target illustrator\r?\n/,"");
let interact;
const draws=[];
class Widget {
  constructor(type,text){
    Object.assign(this,{type,text:text||"",visible:true,items:[],children:[],events:{},size:{width:414,height:414},preferredSize:{}});
    if(type==="panel")this.graphics={
      BrushType:{SOLID_COLOR:1},PenType:{SOLID_COLOR:1},newPath(){},rectPath(){},newBrush(){},
      newPen(){},fillPath(){},strokePath(){},drawImage(img,x,y,w,h){draws.push([x,y,w,h]);}
    };
  }
  add(type,b,text){
    if(type==="item"){
      const item={text:b,index:this.items.length};this.items.push(item);return item;
    }
    const child=new Widget(type,text);this.children.push(child);return child;
  }
  removeAll(){this.items=[];this.selection=null;}
  set selection(i){this.sel=i===null?null:this.items[i];if(this.onChange)this.onChange();}
  get selection(){return this.sel;}
  addEventListener(type,fn){this.events[type]=fn;}
  all(){return [this,...this.children.flatMap(c=>c.all())];}
  center(){}
  update(){}
  notify(){if(this.onDraw)this.onDraw();}
  show(){this.onShow();return interact(this);}
}
const ctx={Window:Widget};
vm.runInNewContext(jsx.replace("try{run();}",
  "try{this.api={view:maskView,zoom:maskZoom,point:maskPoint,center:centerMask,hits:maskHits,contains:maskContains,pick:picker};}"),ctx);
const api=ctx.api;
const view={x:0,y:0,zoom:1};
let m=api.view([-3200,150,-2800,-150],414,414,view);
assert.equal(m.scale,1);
const [x,y]=api.point(m,180,200);
m=api.zoom(view,m,4,180,200);
assert.deepEqual([...api.point(m,180,200)],[x,y]);
m=api.center(view,m,[-3010,10,-2990,-10],true);
assert.equal(view.zoom,414/20*0.68);
assert.deepEqual([...api.point(m,207,207)],[-3000,0]);
api.zoom(view,m,100,207,207);assert.equal(view.zoom,16);
m=api.zoom(view,api.view(m.b,414,414,view),0.2,207,207);
assert.deepEqual(view,{x:0,y:0,zoom:1});
function ring(pts){
  return {closed:true,evenodd:true,pathPoints:pts.map(anchor=>({anchor,leftDirection:anchor,rightDirection:anchor}))};
}
const frame={type:"CompoundPathItem",b:[0,100,100,0],f:"black",x:{pathItems:[
  ring([[0,0],[100,0],[100,100],[0,100]]),ring([[25,25],[75,25],[75,75],[25,75]])]}};
assert(api.contains(frame,12,22,0));
assert(!api.contains(frame,50,50,0),"Click through a hole");
const triangle={type:"PathItem",clipPath:true,b:[0,100,100,0],x:ring([[0,0],[0,100],[100,0]])};
assert(!api.contains(triangle,90,90,0));
const background={num:0,token:"n0",type:"TextFrame",b:[0,100,100,0],name:"Background",layer:"Art",ids:{}};
const detail={...background,num:1,token:"n1",b:[45,55,55,45],name:"Detail"};
const state={inks:{},img:{},tried:true,focus:[0,100,100,0],choices:[background,detail]};
const job={marks:{n0:1},auto:{n0:1},title:"Varnish"};
const choices=Array.from({length:107},(_,i)=>({...detail,num:i+2,token:"n"+(i+2),name:"Extra"+i,b:[0,99,1,98]}));
state.choices.push(...choices);
const metrics=api.view(state.focus,414,414,view);
assert.equal(api.hits(state,metrics,207,207)[0],detail);
assert.equal(api.hits(state,metrics,4,4).length,0);
assert.equal(api.hits({choices:[{...background,owner:{clip:true,children:[triangle]}}]},metrics,370,40).length,0);
function controls(u){
  const find=(type,text)=>u.all().find(c=>c.type===type&&(text===undefined||c.text===text));
  const list=find("listbox"),screen=find("panel").events;
  const point=(clientX,clientY)=>({clientX,clientY});
  const click=(x,y)=>{screen.mousedown(point(x,y));screen.mouseup(point(x,y));};
  return {find,list,screen,point,click,btn:text=>find("button",text)};
}
interact=u=>{
  const {find,list,screen,point,click,btn}=controls(u);
  assert.deepEqual(draws.at(-1),[7,7,400,400]);
  assert.equal(list.items.length,109);
  assert(!btn("Далее ›"));
  const search=find("edittext");
  search.text="extra";search.onChanging();
  assert.equal(list.items.length,107);
  click(207,207);
  assert.equal(list.items.length,109);
  assert.match(list.selection.text,/●.*Detail/);
  assert(find("statictext","Выбрано  2"));
  btn("Ещё здесь").onClick();
  assert.match(list.selection.text,/Background/);
  assert(find("statictext","Выбрано  2"));
  list.onDoubleClick();
  assert.match(list.selection.text,/○.*Background/);
  list.events.keydown({keyName:"Space"});
  assert.match(list.selection.text,/●.*Background/);
  screen.wheel({...point(207,207),deltaY:-1});
  assert(find("statictext","125 %"));
  assert.deepEqual(draws.at(-1),[-43,-43,500,500]);
  btn("+").onClick();btn("К объекту").onClick();
  btn("+").onClick();
  screen.mousedown(point(207,207));screen.mousemove(point(257,207));screen.mouseup(point(257,207));
  assert(find("statictext","Выбрано  2"),"drag does not toggle");
  click(257,207);assert(find("statictext","Выбрано  1"),"hit after pan and zoom");
  btn("Вписать").onClick();assert(find("statictext","100 %"));
  click(207,207);
  const only=find("checkbox","Отмеченные");only.value=true;only.onClick();
  assert.equal(list.items.length,2);
  return 1;
};
assert(api.pick(state,job));
assert.equal(job.marks.n0,1,"Preserve automatic spot mode");
assert.equal(job.marks.n1,2);
const before=JSON.stringify(job);
interact=u=>{
  const {btn}=controls(u);btn("Снять все").onClick();
  assert(!btn("Применить маску").enabled);
  return 2;
};
assert(!api.pick(state,job));assert.equal(JSON.stringify(job),before);
console.log("109 items, zoom, panning, path hits, overlays, filters, keyboard, apply and cancel OK");
