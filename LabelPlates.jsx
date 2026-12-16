#target illustrator
/* Label Plates 1.3.0 | Разбор этикетки | Adobe Illustrator, ExtendScript ES3
   Local only. Never saves the document. Only explicit Replace All edits source colors.
   The 8244 mask profile records geometry relative to the label cut, in points. */
(function () {
    var TITLE = "Разбор этикетки", MARK = "LP1|", MM = 72 / 25.4, GAP = 60,
        PROCESS = "@CMYK", PAPER = "@paper", TECH = "@tech", BAD = "@check",
        doc, tempFiles = [], unlocks = [], lastContext = "";
    function val(obj, prop, fallback) {
        if(obj===null || typeof obj==="undefined")return fallback;
        try { var a = obj[prop]; return (a === null || typeof a === "undefined") ? fallback : a; }
        catch (_) { return fallback; }
    }
    function clean(s) { return String(s || "").replace(/[\s\u00a0\u200b]+/g," ").replace(/^ +| +$/g,""); }
    function truncateText(s,n) { s=clean(s); return s.length > n ? s.substr(0,n-1)+"…" : s; }
    function key(s) {
        return clean(s).toLowerCase().replace(/ё/g,"е").replace(/[\s\u00ad_\u2010-\u2015\-.,:®™]/g,"")
            .replace(/^(pantone|пантон|pms)/,"").replace(/([a-z0-9])с$/,"$1c");
    }
    function role(s) {
        var a=key(s);
        if (/^(шапка|легенда|header|legend|штамп|таблицасоглас)/.test(a)) return "head";
        if (/^(размеры|размерэтикетки|размерность|dimensions?|sizes?$)/.test(a)) return "dim";
        if (/^(лин[иеыя]ярез|линиирез|рез$|высеч|выруб|контуррез|контурвысеч|контурвыруб|линиявысеч|линияобрез|cut$|cutline|cutcontour|dieline|diecut|knife)/.test(a)) return "die";
        if (/^(банка|флакон|бутылка|рендер|продуктиэтикетка|мокап|mockup|bottle|продукт$|визуализация|разборэтикетки)/.test(a)) return "skip";
        return "";
    }
    function isGuide(s) {
        return role(s)==="die" || /^(чз|границычз|честныйзнак|датирование|регистрация|registration|приводка|размеры|биговка|техконтур|техметка|сгиб)$/.test(key(s));
    }
    function finish(s) {
        var a=key(s);
        if (/софттач|softtouch/.test(a)) return "soft";
        if (/белила|подложкабел|белаякраска|^white(ink|base|flexo)?$|^opaquewhite$/.test(a)) return "white";
        if (/тиснен|фольг|серебро|золото|foil|emboss|silver|gold/.test(a)) return "foil";
        if (/лак$|^лак|varnish|конгрев|лакиров/.test(a)) return "finish";
        return "";
    }
    function rank(j) {
        return j.kind==="white" ? 20 : j.id===PROCESS ? 30 : j.kind==="soft" ? 40 :
            j.kind==="foil" ? 50 : j.kind ? 60 : 10;
    }
    function jobsort(a,b) { return rank(a)-rank(b) || a.order-b.order || a.index-b.index; }
    function mm(x) { return String(Math.round(x*10/MM)/10).replace(".",","); }
    function w(b){return b[2]-b[0];} function h(b){return b[1]-b[3];}
    function cx(b){return (b[0]+b[2])/2;} function cy(b){return (b[1]+b[3])/2;}
    function bounds(a) {
        var b=val(a,"geometricBounds",null) || val(a,"visibleBounds",null);
        return (b && b.length===4 && isFinite(b[0]+b[1]+b[2]+b[3])) ?
            [Math.min(b[0],b[2]),Math.max(b[1],b[3]),Math.max(b[0],b[2]),Math.min(b[1],b[3])] : null;
    }
    function inside(a,b) { return !!(a&&b&&cx(a)>=b[0]&&cx(a)<=b[2]&&cy(a)<=b[1]&&cy(a)>=b[3]); }
    function hit(a,b,p) {
        return a[0]<b[2]+p && b[0]<a[2]+p && a[1]>b[3]-p && b[1]>a[3]-p;
    }
    function union(a,b) { return !a ? b : !b ? a : [Math.min(a[0],b[0]),Math.max(a[1],b[1]),Math.max(a[2],b[2]),Math.min(a[3],b[3])]; }
    function moveRect(b,x,y) { return [b[0]+x,b[1]+y,b[2]+x,b[3]+y]; }
    function narrow(a,b) { return [Math.max(a[0],b[0]),Math.min(a[1],b[1]),Math.min(a[2],b[2]),Math.max(a[3],b[3])]; }
    function normBox(b,o) { return [b[0]-o[0],o[1]-b[1],w(b),h(b)]; }
    function nearBox(a,b,epsilon) {
        for(var i=0;i<4;i++) if (Math.abs(a[i]-b[i])>epsilon) return false; return true;
    }
    function fmt(e) { return (e.message || String(e)) + (e.line ? "  (строка "+e.line+")" : ""); }
    function fail(msg) { throw new Error(msg); }
    function note(s,msg) {
        for(var i=0;i<s.warnings.length;i++) if (s.warnings[i]===msg) return;
        s.warnings.push(msg);
    }
    function dictCopy(o) { var d={}; for (var k in o) if (o.hasOwnProperty(k)) d[k]=o[k]; return d; }
    function count(o) { var n=0; for(var k in o) if (o.hasOwnProperty(k)&&o[k]) n++; return n; }
    function cmyk(c,m,y,k) {
        var v=new CMYKColor(); v.cyan=c; v.magenta=m; v.yellow=y; v.black=k; return v;
    }
    function maskColor(kind) {
        return kind==="white" ? cmyk(60,0,0,0) : kind==="soft" ? cmyk(0,0,100,0) :
            kind==="foil" ? cmyk(33,25,26,5) : cmyk(0,75,15,0);
    }
    function spotId(sp) { return "S:"+sp.name; }
    function isProcessSpot(sp) { return sp.colorType===ColorModel.PROCESS; }
    function spotPaint(sp) { var c=new SpotColor(); c.spot=sp; c.tint=100; return c; }
    function flatKey(c) {
        var a=[],i;
        switch(c.typename) {
        case "CMYKColor": a=[c.cyan,c.magenta,c.yellow,c.black]; break;
        case "RGBColor": a=[c.red,c.green,c.blue]; break;
        case "GrayColor": a=[c.gray]; break;
        case "LabColor": a=[c.l,c.a,c.b]; break;
        default: return "";
        }
        for(i=0;i<a.length;i++) a[i]=Math.round(100*a[i]);
        return "P:"+c.typename+":"+a.join("/");
    }
    function paper(c) {
        return (c.typename==="CMYKColor" && c.cyan+c.magenta+c.yellow+c.black<0.015) ||
          (c.typename==="RGBColor" && c.red+c.green+c.blue>=764.99) ||
          (c.typename==="GrayColor" && c.gray<0.01);
    }
    function indexSpots(s) {
        var spots=doc.spots;
        for(var i=0;i<spots.length;i++){
            var sp=spots[i];
            if (sp.colorType!==ColorModel.SPOT || isGuide(sp.name)) continue;
            var id=spotId(sp), al="$"+key(sp.name);
            s.inks[id]={name:sp.name,sp:sp};
            if(s.alias[al] && s.alias[al]!==id) s.alias[al]="?";
            else s.alias[al]=id;
        }
    }
    function colorId(c,s,header) {
        if(!c || c.typename==="NoColor") return "";
        var id,i,q;
        if (c.typename==="SpotColor"){
            var sp=c.spot;
            if (sp.colorType===ColorModel.REGISTRATION || isGuide(sp.name)) return TECH;
            if (c.tint<0.005) return PAPER;
            if (!isProcessSpot(sp)){
                id=spotId(sp);
                if(!s.inks[id]) s.inks[id]={name:sp.name,sp:sp};
                return id;
            }
            if(paper(sp.color)) return PAPER;
            id="G:"+sp.name;
        } else if (c.typename==="GradientColor"){
            var st=c.gradient.gradientStops, base="";
            for(i=0;i<st.length;i++){
                q=colorId(st[i].color,s,header);
                if(!q||q===PAPER) continue;
                if(base && base!==q){ note(s,"Градиент из разных красок пропущен. Проверьте его вручную."); return BAD; }
                base=q;
            }
            return base || PAPER;
        } else if(c.typename==="PatternColor"){
            note(s,"Узор оставлен в CMYK целиком. Проверьте его состав."); return PROCESS;
        } else {
            if(paper(c)) return PAPER;
            id=flatKey(c);
        }
        if(!id) return PROCESS;
        if(header) return id;
        return s.flat[id] || PROCESS;
    }
    function processName(text) {
        return /^[cс][mм][yуи][kк]$/.test(key(text));
    }
    function idTitle(s,id) {
        if(id===PROCESS)return "CMYK";
        if(id===PAPER)return "Бумага";
        if(id===TECH || id===BAD)return "";
        if(s.inks[id])return s.inks[id].name;
        return "";
    }

    function pathOf(x) {
        if(x.typename!=="CompoundPathItem")return x.typename==="PathItem"?x:null;
        var a=x.pathItems,p,found=null;
        for(var i=0;i<a.length;i++){
            p=a[i];
            if(val(p,"clipping",false))return p;
            if(!found && (val(p,"filled",false)||val(p,"stroked",false)))found=p;
        }
        return found || (a.length?a[0]:null);
    }
    function clipOf(g) {
        if(g.typename!=="GroupItem" || !g.clipped) return null;
        var a=g.pageItems;
        for(var i=0;i<a.length;i++){var p=pathOf(a[i]); if(p&&p.clipping) return a[i];}
        return null;
    }
    function effective(x) {
        var c=clipOf(x);
        if(c) return bounds(c);
        if(x.typename==="GroupItem" && x.pageItems.length===1 && x.pageItems[0].typename==="GroupItem") return effective(x.pageItems[0]);
        return bounds(x);
    }
    // A linked photo can extend well outside its wrapper. Use the actual clipping
    // rectangles before rejecting a group whose raw bounds miss the artboard.
    function visibleGroupBox(x){
        if(x.typename!=="GroupItem" || x.clipped)return effective(x);
        var b=null,items=x.pageItems;
        for(var i=0;i<items.length;i++){
            var child=items[i];
            if(!child.hidden && !val(child,"guides",false))b=union(b,visibleGroupBox(child));
        }
        return b;
    }
    function inCut(b,cut){
        if(!b || !cut)return false;
        var margin=5*MM;
        return inside(b,cut) && b[0]>=cut[0]-margin && b[1]<=cut[1]+margin &&
            b[2]<=cut[2]+margin && b[3]>=cut[3]-margin;
    }
    // Inspect nested artwork before deciding which objects belong to an ink.
    // A clipped image is a single object for this spatial pass.
    function dimensionText(x) {
        return x.typename==="TextFrame" && /^\d+(?:[.,]\d+)?\s*(?:мм|mm|см|cm)\.?$/i.test(clean(x.contents));
    }
    function green(c) {
        if(!c)return false;
        if(c.typename==="SpotColor")c=val(c.spot,"color",null);
        if(!c)return false;
        return c.typename==="RGBColor" ? c.green>c.red+30 && c.green>c.blue+45 :
            c.typename==="CMYKColor" && c.cyan>18 && c.magenta<25 && c.yellow>55 && c.black<30;
    }
    function inspectEntry(s,x,b,layer,base) {
        var hint=base||role(val(x,"name","")),a={x:x,b:b,layer:layer,hint:hint},i,p,paint,child;
        if(!b || x.hidden || val(x,"guides",false)){a.ignore=true;return a;}
        if(hint==="skip"){
            if(s.retryCut && inCut(b,s.retryCut))hint=a.hint="";
            else {s.skippedBoxes.push(b);a.ignore=true;return a;}
        }
        if(x.typename==="GroupItem" && !x.clipped){
            a.kids=[];
            var items=x.pageItems;
            for(i=0;i<items.length;i++){
                child=items[i];
                a.kids.push(inspectEntry(s,child,effective(child),layer,hint));
            }
        }else{
            if(dimensionText(x))a.measure=true;
            p=pathOf(x);
            if(p && !p.clipping){
                paint=p.stroked?p.strokeColor:p.filled?p.fillColor:null;
                if(paint && paint.typename==="SpotColor" && role(paint.spot.name)==="die"){
                    a.hint="die";a.cutInk=true;
                }
                // An unnamed outline can be a process stroke or an expanded green ring.
                if(p.stroked && !p.filled || x.typename==="CompoundPathItem" && green(paint)){
                    if(green(paint) || (paint && paint.typename==="SpotColor" && isGuide(paint.spot.name)))
                        a.outline=true;
                }
            }
            if(p && p.stroked && !p.filled && !p.clipping)a.frame=true;
            s.parts.push(a);
        }
        if(p && (a.hint==="die" || a.outline) && w(b)>0 && h(b)>0 && inside(b,s.rect)){
            var area=w(b)*h(b),size=w(s.rect)*h(s.rect),priority=1;
            if(a.cutInk)priority=5;
            else if(a.hint==="die" && (a.frame || a.outline))priority=4;
            else if(a.outline)priority=3;
            else if(role(val(x,"name",""))==="die")priority=2;
            if(area>=size*0.025 && area<size*0.99 &&
                (!s.cut || priority>s.cutPriority || (priority===s.cutPriority && area>w(s.cut)*h(s.cut)))){
                s.cut=b;s.cutPriority=priority;s.cutEntry=a;
            }
        }
        return a;
    }
    function rootWalk(s,L,inherited,path,live) {
        var r=inherited || role(L.name), v=live && L.visible, i,x,b;
        var here=path ? path+" / "+L.name : L.name;
        var sub=L.layers, items=L.pageItems;
        for(i=0;i<sub.length;i++) rootWalk(s,sub[i],r,here,v);
        var n=items.length;
        for(i=0;i<n;i++){
            x=items[i];
            if (x.parent.typename!=="Layer" || (x.parent!==L && x.parent.name!==L.name) || val(x,"guides",false)) continue;
            b=effective(x);
            if(x.typename==="GroupItem" && (!b || (hit(b,s.rect,0) && (!inside(b,s.rect) || w(b)>w(s.rect) || h(b)>h(s.rect)))))
                b=visibleGroupBox(x)||b;
            if(!b)continue;
            s.busy.push(b);
            if(!inside(b,s.rect))continue;
            if(!v || x.hidden){s.hiddenBoxes.push({b:b,layer:here});continue;}
            if(r==="skip"){
                if(here.indexOf(TITLE+" • ")>=0)continue;
                if(!s.retryCut || !inCut(b,s.retryCut)){s.skippedBoxes.push(b);continue;}
            }
            if(w(b)>w(s.rect)*1.3 && !clipOf(x))
                note(s,"Есть объект шире монтажной области. Проверьте группировку и вылеты.");
            s.page.push(inspectEntry(s,x,b,here,r));
        }
    }
    // A swatch may have an arbitrary name and a Lab preview. Check the physical
    // dimension above the frame before treating such a stroke as a cutting line.
    function measuredFrame(s) {
        if(s.cut && s.cutPriority>=4)return;
        var i,j,a,b,mmText,size,c,delta,best=1e6;
        for(i=0;i<s.parts.length;i++){
            a=s.parts[i];
            if(!a.measure || w(a.b)<h(a.b))continue;
            mmText=clean(a.x.contents).replace(",",".");
            size=parseFloat(mmText)*MM*(/(см|cm)/i.test(mmText)?10:1);
            for(j=0;j<s.parts.length;j++){
                c=s.parts[j];if(!c.frame)continue;
                b=c.b;
                if(Math.abs(w(b)-size)>3.5 || h(b)<10 || Math.abs(cx(b)-cx(a.b))>w(b)*0.25)continue;
                delta=a.b[3]-b[1];
                if(delta>=-1 && delta<=30 && delta<best){
                    best=delta;s.cut=b;c.outline=true;s.cutEntry=c;
                }
            }
        }
    }
    // Without a cut path, look for a blank band below the legend or above a dimension.
    function headerBoundary(s) {
        var b=s.rect,i,a,top=b[1],high=top,split=null,gap=0,marker=false;
        var parts=s.parts.slice(0);
        parts.sort(function(x,y){return y.b[1]-x.b[1];});
        for(i=0;i<parts.length;i++){
            a=parts[i];
            if(a.b[1]<top-h(b)*0.63)break;
            if(high-a.b[1]>Math.max(gap,10,h(b)*0.028) && marker){
                split=(high+a.b[1])/2;gap=high-a.b[1];
            }
            if(a.measure && w(a.b)>h(a.b) && a.b[1]<top-h(b)*0.2)return a.b[1]+1;
            if(a.x.typename==="TextFrame" && /^(?:цвета|краски|печать|отделка|pantone|пантон|pms |black\s*\d|cmyk|смик|размер этикетки|софт[\s-]?тач)/i.test(clean(a.x.contents)))marker=true;
            high=Math.min(high,a.b[3]);
        }
        return split;
    }
    function classify(s,a) {
        if(a.ignore)return;
        var b=a.b,k=a.hint,i;
        if(a.measure && (!s.cut || !inside(b,s.cut)))k="dim";
        // A service layer can also contain the entire pasted label. A layer
        // name alone must never exempt that artwork from separation.
        if(s.cut && hit(b,s.cut,0.1) && a!==s.cutEntry && !a.cutInk && !a.measure){
            if(k==="head" || k==="dim" || k==="die"){
                if(!(a.frame && nearBox(b,s.cut,1)))k="";
            }
        }
        if(!k && a.kids){
            // Even a single parent may contain a header, dimensions, a cut and the inks.
            for(i=0;i<a.kids.length;i++)classify(s,a.kids[i]);
            return;
        }
        if(s.cut && !hit(b,s.cut,0.1)){
            // Includes table borders, outlined lettering, SKU, swatches and side notes.
            if(k!=="dim")k=b[3]>=s.cut[1]?"head":"outside";
        }else if(a===s.cutEntry || (s.cut && a.outline && nearBox(b,s.cut,1)))k="die";
        else if(!k && !s.cut && s.split!==null && b[3]>=s.split)k="head";
        if(k){a.fixed=true;s[k].push(a);return;}
        s.art.push(a);
    }
    function labelKey(line) {
        return clean(line).replace(/^[\u2022\-\d]+[.)]\s*/,"").replace(/^(цвета?|краски?|печать|отделка|слои|технологии)\s*[:=]\s*/i,"");
    }
    function headerWalk(s,x) {
        var i,a=x.typename;
        if(x.hidden) return;
        if(a==="GroupItem"){
            var items=x.pageItems;
            for(i=0;i<items.length;i++) headerWalk(s,items[i]);
        } else if(a==="TextFrame"){
            var b=bounds(x), parts=String(x.contents).split(/[\r\n,;|+]+/);
            for(i=0;i<parts.length;i++){
                var t=labelKey(parts[i]);
                if(t) s.words.push({text:t,b:b,part:i,split:parts.length>1});
            }
        } else {
            var p=pathOf(x),u=bounds(x);
            if(!p||!u||!p.filled||p.clipping) return;
            if(w(u)<5 || h(u)<5 || w(u)/h(u)<0.68 || w(u)/h(u)>1.45) return;
            var col=p.fillColor, id=colorId(col,s,true);
            if(id && id!==PAPER && id!==TECH && id!==BAD) s.chips.push({b:u,id:id,col:col});
        }
    }
    function headerInfo(s) {
        var i,j,t,id,k,ch,d,best,word,score;
        s.words.sort(function(a,b){
            return (Math.abs(cy(a.b)-cy(b.b))>2?cy(b.b)-cy(a.b):a.b[0]-b.b[0])||a.part-b.part;
        });
        for(i=0;i<s.words.length;i++){
            word=s.words[i]; t=word.text; k=key(t);
            if(k==="8244") s.sku=true;
            if(!k || isGuide(t) || role(t) || /^(размер|прозрачн|границы|size|артикул)/.test(k))continue;
            if(processName(t)){s.declared[PROCESS]="CMYK";continue;}
            if(t.length>68)continue;
            id=s.inks["S:"+t] ? "S:"+t : s.alias["$"+k];
            if(id==="?"){note(s,"Несколько похожих красок для «"+t+"». Сверьте имена.");id="";}
            best=null; score=1e6;
            if(!word.split) for(j=0;j<s.chips.length;j++){
                ch=s.chips[j]; var dx=word.b[0]-ch.b[2],dy=Math.abs(cy(word.b)-cy(ch.b));
                if(dx< -2 || dx>Math.max(28,1.8*w(ch.b)) || dy>h(ch.b)*0.63) continue;
                d=Math.abs(dx)+2*dy; if(d<score){score=d;best=ch;}
            }
            if(id && best && best.id.indexOf("S:")===0 && best.id!==id)
                note(s,"Рядом с «"+t+"» образец «"+idTitle(s,best.id)+"». Сверьте его с краской в рисунке.");
            if(!id && best && best.id.indexOf("S:")===0) id=best.id;
            if(!id && best && /^(P:|G:)/.test(best.id) && (finish(t)||/^(pantone|пантон|pms|black\s*\d)/i.test(t))) {
                id=best.id; s.flat[id]=id; s.inks[id]={name:t,col:best.col};
                note(s,"«"+t+"» задан процессным образцом. Цвет сравнивается по значениям.");
            }
            if(!id && finish(t)) id="M:"+k;
            if(!id && /^(pantone|пантон|pms|black\s*\d)/i.test(t)) id="M:"+k;
            if(!id)continue;
            s.declared[id]=t; s.order[id]=i;
        }
        for(i=0;i<s.chips.length;i++){
            id=s.chips[i].id;
            if(id.indexOf("S:")===0 && !s.declared[id]) s.declared[id]=s.inks[id].name;
        }
    }
    function addPaint(n,s,id) {
        if(!id||id===TECH||id===BAD||id===PAPER) return;
        n.ids[id]=true;
    }
    // Illustrator may return a host object even for an unused thread port.
    // Count frames in the story, and never gate the whole document on one frame.
    function storySize(frame) {
        return val(val(val(frame,"story",null),"textFrames",null),"length",0);
    }
    function lineContents(frame) {
        var lines=frame.lines, parts=[];
        for(var i=0;i<lines.length;i++)parts.push(String(lines[i].contents));
        return parts.join("\u0000");
    }
    function readText(n,s) {
        var a=n.x,chars=a.characters,N=chars.length,i,r=null;
        n.threaded=storySize(a)>1;
        if(n.threaded) {
            n.lineText=lineContents(a);
            note(s,"Связанные рамки будут проверены при копировании. Разгруппировка не нужна.");
        }
        n.text=String(a.contents); n.len=N; n.runs=[];
        for(i=0;i<N;i++){
            var c=chars[i],attr=c.characterAttributes,fc=val(attr,"fillColor",null),zc=val(attr,"strokeColor",null);
            var f=colorId(fc,s,false),z=colorId(zc,s,false),fr=solidRef(s,fc,f),zr=solidRef(s,zc,z);
            var blank=/^[\s\u00ad\u200b\uFEFF]+$/.test(c.contents);
            if(!r || r.f!==f || r.z!==z || r.fr!==fr || r.zr!==zr) {
                r={a:i,e:i+1,f:f,z:z,fr:fr,zr:zr,printing:false}; n.runs.push(r);
            } else r.e=i+1;
            if(!blank){r.printing=true;addPaint(n,s,f); addPaint(n,s,z);}
            if(f || z) n.inked=true;
        }
    }
    function selected(x,s) {
        var u=val(x,"uuid","");
        if(u && s.sel["$"+u]) return true;
        for(var i=0;i<s.selected.length;i++) if(s.selected[i]===x) return true;
        return false;
    }
    // Keep each compound intact. Holes can be listed before the painted outline.
    function compoundInk(x,s) {
        var list=x.pathItems,f="",z="",p,id,i,clip=false;
        for(i=0;i<list.length;i++){
            p=list[i];
            if(val(p,"clipping",false))clip=true;
            if(val(p,"filled",false)){
                id=colorId(val(p,"fillColor",null),s,false);
                if(id)f=f && f!==id?BAD:id;
            }
            if(val(p,"stroked",false)){
                id=colorId(val(p,"strokeColor",null),s,false);
                if(id)z=z && z!==id?BAD:id;
            }
        }
        return {f:f,z:z,clip:clip};
    }
    // Read a live Appearance on an expendable duplicate. Never run a menu
    // command on the source, or keep swatches from the temporary document.
    function inspectAppearance(n,s,tmp) {
        var layer=tmp.layers.add(),copy,p,id="",i,items,ink,colors,k;
        var probe={inks:{},flat:s.flat,warnings:[]},stack=[];
        try{
            tmp.selection=null;
            release(n.x);
            copy=n.x.duplicate(layer,ElementPlacement.PLACEATEND);
            if(!copy || copy===n.x || copy.parent!==layer)return "";
            copy.locked=false;copy.selected=true;
            if(app.activeDocument!==tmp || !tmp.selection || tmp.selection.length!==1)return "";
            app.executeMenuCommand("expandStyle");
            if(app.activeDocument!==tmp)return "";
            stack.push(layer);
            while(stack.length){
                p=stack.pop();
                if(p.typename!=="Layer" && p.hidden)continue;
                if(p.typename==="Layer" || p.typename==="GroupItem"){
                    items=p.pageItems;
                    for(i=0;i<items.length;i++)stack.push(items[i]);
                    continue;
                }
                if(p.typename==="CompoundPathItem")ink=compoundInk(p,probe);
                else if(p.typename==="PathItem")ink={f:p.filled?colorId(p.fillColor,probe,false):"",
                    z:p.stroked?colorId(p.strokeColor,probe,false):""};
                else return BAD;
                colors=[ink.f,ink.z];
                for(k=0;k<2;k++){
                    if(!colors[k])continue;
                    if(id && id!==colors[k])return BAD;
                    id=colors[k];
                }
            }
            if(id && id!==PROCESS && id!==PAPER && id!==TECH && !s.inks[id])return BAD;
            return id;
        }finally{
            try{layer.remove();}catch(_){}
        }
    }
    function recoverAppearance(s) {
        var pending=[],i,n,tmp=null,id,closed=true;
        for(i=0;i<s.leaves.length;i++)if(s.leaves[i].unknown)pending.push(s.leaves[i]);
        if(!pending.length)return;
        lastContext="Проверка оформления составных контуров";
        try{
            try{tmp=app.documents.add(doc.documentColorSpace);}catch(_){return;}
            if(!tmp || tmp===doc){tmp=null;return;}
            for(i=0;i<pending.length;i++){
                n=pending[i];id="";
                try{id=inspectAppearance(n,s,tmp);}catch(_){}
                if(!id)continue;
                n.unknown=false;
                if(id===BAD){n.uncertain=true;continue;}
                n.f=id;n.appearance=true;n.inked=true;n.canMask=true;addPaint(n,s,id);
            }
        }finally{
            if(tmp){
                try{tmp.close(SaveOptions.DONOTSAVECHANGES);}catch(_){closed=false;}
                try{doc.activate();}catch(_){}
                if(!restoreLocks())fail("Проверьте блокировки исходных слоёв.");
                if(!closed || app.activeDocument!==doc)fail("Не удалось вернуться из проверки оформления. Исходный макет не перекрашен.");
            }
        }
    }
    // If Illustrator cannot expose a compound's paint, retain the original
    // appearance only with its own small, otherwise single-spot vector group.
    function iconInk(group,s) {
        var stack=[group],n,i,id="",k,missing=[];
        if(group.clip || w(group.b)>12*MM || h(group.b)>12*MM)return;
        while(stack.length){
            n=stack.pop();
            if(n.skip||n.fixed||n.clip||n.clipPath||n.uncertain)return;
            if(n.type==="GroupItem"){
                for(i=0;i<n.children.length;i++)stack.push(n.children[i]);
            }else if(n.unknown)missing.push(n);
            else {
                if(n.type!=="PathItem" && n.type!=="CompoundPathItem")return;
                if(!n.inked || n.inferred)return;
                for(i=0;i<2;i++){
                    k=i?n.z:n.f;
                    if(!k)continue;
                    if(k.indexOf("S:")!==0 || !s.inks[k] || finish(s.inks[k].name) || (id && id!==k))return;
                    id=k;
                }
            }
        }
        if(!id || !missing.length)return;
        for(i=0;i<missing.length;i++){
            n=missing[i];n.f=id;n.unknown=false;n.inferred=true;n.inked=true;
            addPaint(n,s,id);
        }
        note(s,"Для части значка краска определена по его одноцветной группе «"+idTitle(s,id)+"». Проверьте копию.");
    }
    function registerArtwork(s) {
        var i,k,n,unresolved=0,g;
        recoverAppearance(s);
        for(i=0;i<s.leaves.length;i++){
            n=s.leaves[i];
            if(!n.unknown)continue;
            for(g=n.owner;g && n.unknown;g=g.owner){
                if(!g.checked){g.checked=true;iconInk(g,s);}
            }
        }
        for(i=0;i<s.leaves.length;i++){
            n=s.leaves[i];
            if(n.unknown || n.uncertain)unresolved++;
            if(n.canMask)s.choices.push(n);
            recordColors(s,n);
        }
        indexArtwork(s);
        if(unresolved)s.warnings.unshift("Составные контуры без однозначной краски пропущены ("+unresolved+"). Проверьте оформление значков в исходнике.");
    }
    function indexArtwork(s){
        s.used={};s.backgrounds={};s.images=0;
        for(var i=0;i<s.leaves.length;i++){
            var n=s.leaves[i],k;
            for(k in n.ids) if(n.ids.hasOwnProperty(k)) {
                s.used[k]=(s.used[k]||0)+1;
                if(n.f===k||n.image) {
                    if(!s.backgrounds[k])s.backgrounds[k]=[];
                    s.backgrounds[k].push(n);
                }
            }
            if(n.raster)s.images++;
        }
    }
    function tree(s,x,layer,chosen,clip,hidden,entry) {
        var t=x.typename, b=effective(x), name=clean(val(x,"name","")),p,i,g,k,child;
        var n={x:x,type:t,b:b,layer:layer,name:name,ids:{},children:[],uid:val(x,"uuid",""),sel:chosen||selected(x,s)};
        if(entry && entry.fixed){n.fixed=true;return n;}
        if((entry && entry.ignore)||hidden||x.hidden||!b||val(x,"guides",false)){n.skip=true;return n;}
        if(t==="GroupItem"){
            g=clipOf(x);
            n.clip=!!g;
            var clipLeaf=null,chosenPhoto=false;
            if(x.clipped && !g) note(s,"Проверьте группу с нестандартной обтравочной маской.");
            var list=x.pageItems, next=layer+(name ? " / "+name : "");
            for(i=0;i<list.length;i++){
                var ch=list[i], isClip=!!(g && (ch===g || val(pathOf(ch),"clipping",false)));
                child=tree(s,ch,next,n.sel,isClip,false,entry && entry.kids ? entry.kids[i] : null);
                if (isClip)clipLeaf=child;
                if (child.image && child.sel)chosenPhoto=true;
                child.owner=n;n.children.push(child);
            }
            if(clipLeaf && chosenPhoto)clipLeaf.sel=true;
            return n;
        }
        n.clipPath=!!clip;
        p=pathOf(x);
        if(t==="CompoundPathItem"){
            var ink=compoundInk(x,s);
            n.f=ink.f;n.z=ink.z;
            if(n.f===BAD || n.z===BAD){n.uncertain=true;n.f=n.z="";}
            n.inked=!!(n.f||n.z);
            n.unknown=!n.inked && !n.uncertain && !clip && !ink.clip;
            addPaint(n,s,n.f);addPaint(n,s,n.z);
            n.canMask=n.inked||n.clipPath;
        } else if(p){
            n.f=p.filled?colorId(p.fillColor,s,false):"";
            n.z=p.stroked?colorId(p.strokeColor,s,false):"";
            n.inked=!!(n.f||n.z);
            addPaint(n,s,n.f);addPaint(n,s,n.z);
            n.canMask=n.inked||n.clipPath;
        } else if(t==="TextFrame"){
            readText(n,s); n.canMask=!!n.inked;
        } else if(t==="RasterItem"||t==="PlacedItem"||t==="MeshItem"){
            n.image=true; n.raster=t!=="MeshItem"; n.ids[PROCESS]=true;
            if(t==="PlacedItem"){
                var file=val(x,"file",null);
                if(file && !name) n.name=File.decode(file.name);
                if(!file || !val(file,"exists",false)) note(s,"Не найдена внешняя связь. Проверьте панель «Связи» перед выпуском.");
            }
            if(t==="MeshItem") note(s,"Сетчатый градиент перенесён в CMYK целиком.");
        } else {
            note(s,"Не разобран объект "+t+". Проверьте эффекты и символы."); n.skip=true; return n;
        }
        n.num=s.leaves.length; n.token="n"+n.num;
        s.leaves.push(n);
        return n;
    }
    function validBounds(b) {
        if(!b || b.length!==4)return false;
        for(var i=0;i<4;i++)if(typeof b[i]!=="number" || !isFinite(b[i]))return false;
        return b[0]<=b[2] && b[1]>=b[3];
    }
    // Derive geometry from the same objects that will be copied, after classification.
    function itemBounds(items) {
        var result=null,b,i;
        if(!items)return null;
        for(i=0;i<items.length;i++){
            b=val(items[i],"b",null);
            if(validBounds(b))result=union(result,b);
        }
        return result;
    }
    function countInside(boxes,b){
        var n=0;
        for(var i=0;i<boxes.length;i++)if(inside(boxes[i],b))n++;
        return n;
    }
    function scan(idx,retryCut) {
        var board=doc.artboards[idx],a=board.artboardRect;
        var s={idx:idx,name:board.name,rect:[a[0],a[1],a[2],a[3]],head:[],dim:[],die:[],outside:[],art:[],busy:[],page:[],parts:[],
            retryCut:retryCut,skippedBoxes:[],hiddenBoxes:[],
            sources:{},refs:{},
            selected:[],sel:{},words:[],chips:[],declared:{},order:{},inks:{},flat:{},alias:{},warnings:[],
            leaves:[],choices:[],roots:[],images:0,used:{},backgrounds:{},jobs:[],onlyImages:false,knockout:true};
        var i,q=doc.selection;
        if(q && !q.typename)for(i=0;i<q.length;i++){s.selected.push(q[i]);s.sel["$"+val(q[i],"uuid","")]=true;}
        indexSpots(s);
        for(i=0;i<doc.layers.length;i++)rootWalk(s,doc.layers[i],"","",true);
        measuredFrame(s);
        s.split=s.cut?null:headerBoundary(s);
        for(i=0;i<s.page.length;i++)classify(s,s.page[i]);
        s.focus=s.cut||itemBounds(s.art)||s.rect;
        for(i=0;i<s.head.length;i++) headerWalk(s,s.head[i].x);
        headerInfo(s);
        for(i=0;i<s.page.length;i++){
            var entry=s.page[i];
            lastContext="Объект слоя «"+entry.layer+"»";
            s.roots.push(tree(s,entry.x,entry.layer,false,false,false,entry));
        }
        lastContext="";
        registerArtwork(s);
        lastContext="";
        if(s.cut && !count(s.used) && !retryCut && countInside(s.skippedBoxes,s.cut)){
            var recovered=scan(idx,s.cut);
            if(count(recovered.used)){
                note(recovered,"Объекты найдены по контуру на слое или в группе с именем продукта. Проверьте состав красок.");
                return recovered;
            }
        }
        if(!s.leaves.length){
            var hidden=0,hiddenLayer="";
            for(i=0;i<s.hiddenBoxes.length;i++)if(inside(s.hiddenBoxes[i].b,s.focus)){
                hidden++;if(!hiddenLayer)hiddenLayer=s.hiddenBoxes[i].layer;
            }
            var reason=s.cut?"Контур найден. Внутри нет доступных объектов для разбора.":"В этой области нет доступных объектов для разбора.";
            if(hidden)reason+=" Скрыто объектов или групп — "+hidden+". Проверьте видимость на слое «"+hiddenLayer+"».";
            else if(s.art.length)reason+=" Проверьте типы объектов ниже. Символы и эффекты могут требовать разбора оформления на копии.";
            else reason+=" Проверьте активную область и видимость рисунка в панели «Слои».";
            s.warnings.unshift(reason);
        }
        s.preset=profile8244(s);
        buildJobs(s);
        return s;
    }

    // Keep the exact source color alongside its plate. A CMYK plate may include
    // many unrelated recipes, photographs and effects; only solids can be mapped.
    function solidRef(s,c,id){
        if(!c || !id || id===PAPER || id===TECH || id===BAD)return null;
        var raw,tint=100;
        if(c.typename==="SpotColor"){
            raw=isProcessSpot(c.spot)?"G:"+c.spot.name:spotId(c.spot);
            tint=val(c,"tint",100);
        }else raw=flatKey(c);
        if(!raw)return null;
        var k=tint+"|"+raw;
        if(!s.refs[k])s.refs[k]={raw:raw,base:id,tint:tint};
        return s.refs[k];
    }
    function sourceName(id){
        if(id.indexOf("S:")===0)return id.substr(2);
        if(id.indexOf("G:")===0)return id.substr(2)+" (глобальный)";
        var a=id.split(":"),values=a[2].split("/");
        for(var i=0;i<values.length;i++)values[i]=String(Number(values[i])/100);
        return a[1].replace(/Color$/,"")+"  "+values.join(" / ");
    }
    function recordSolid(s,n,ref){
        if(!ref)return;
        var id=ref.raw;
        if(!s.sources[id])s.sources[id]={id:id,plate:ref.base,name:sourceName(id),total:0};
        if(s.sources[id].last!==n){
            s.sources[id].last=n;s.sources[id].total++;
        }
    }
    function recordColors(s,n){
        var i,p,r;
        if(n.runs){
            for(i=0;i<n.runs.length;i++){
                r=n.runs[i];
                if(r.printing){recordSolid(s,n,r.fr);recordSolid(s,n,r.zr);}
            }
            return;
        }
        if(n.image || n.unknown || n.uncertain || n.appearance || n.inferred)return;
        var paths=n.type==="CompoundPathItem"?n.x.pathItems:[n.x];
        for(i=0;i<paths.length;i++){
            p=paths[i];
            var fr=val(p,"filled",false)?solidRef(s,val(p,"fillColor",null),n.f):null;
            var zr=val(p,"stroked",false)?solidRef(s,val(p,"strokeColor",null),n.z):null;
            if(fr || zr){
                if(!n.solids)n.solids=[];
                n.solids.push({path:p,fr:fr,zr:zr});
                recordSolid(s,n,fr);recordSolid(s,n,zr);
            }
        }
    }
    function targetSpot(s,id){
        var ink=s.inks[id];
        return !!(ink && ink.sp && ink.sp.colorType===ColorModel.SPOT && !isGuide(ink.sp.name));
    }
    function sourcesFor(s,id){
        var a=[],k;
        for(k in s.sources)if(s.sources.hasOwnProperty(k) && s.sources[k].plate===id)a.push(s.sources[k]);
        a.sort(function(x,y){return y.total-x.total || (x.name<y.name?-1:1);});
        return a;
    }
    function replacements(s,id,raw){
        var plan={ops:[],total:0,text:0,shades:false},a=plan.ops,n,r,i,k,items,start;
        function add(ref,stroke){
            if(!ref || ref.base!==id || (raw && ref.raw!==raw))return;
            if(ref.tint!==100)plan.shades=true;
            a.push({n:n,r:r,ref:ref,prop:stroke?"strokeColor":"fillColor"});
        }
        for(i=0;i<s.leaves.length;i++){
            n=s.leaves[i];items=n.solids || n.runs;
            if(!items || !n.ids[id])continue;
            start=a.length;
            for(k=0;k<items.length;k++){
                r=items[k];if(n.runs && !r.printing)continue;
                add(r.fr,false);add(r.zr,true);
            }
            if(a.length>start){plan.total++;if(n.runs)plan.text++;}
        }
        return plan;
    }
    function readChannel(op,last){
        var r=op.r;
        if(r.path)return r.path[op.prop];
        return op.n.x.characters[last?r.e-1:r.a].characterAttributes[op.prop];
    }
    function writeChannel(op,c){
        if(op.r.path)op.r.path[op.prop]=c;
        else span(op.n.x,op.r.a,op.r.e,op.prop==="fillColor"?c:null,op.prop==="strokeColor"?c:null);
    }
    function checkText(n){
        if(n.runs && (n.x.characters.length!==n.len || String(n.x.contents)!==n.text ||
            (n.threaded && lineContents(n.x)!==n.lineText)))fail("Изменился текст или его переносы.");
    }
    function checkSpot(c,id,tint){
        if(!c || c.typename!=="SpotColor" || spotId(c.spot)!==id || !(Math.abs(c.tint-tint)<0.02))
            fail("Illustrator не подтвердил новую краску.");
    }
    // The only operation that edits existing artwork. Snapshot every channel
    // before writing, as paths in a compound can share appearance attributes.
    function repaint(s,q){
        if(!targetSpot(s,q.target) || q.target===q.id)fail("Выберите другую плашечную краску.");
        var plan=replacements(s,q.id,q.raw),a=plan.ops,sp=s.inks[q.target].sp;
        if(!plan.total || plan.total!==q.total)fail("Число совпадений изменилось. Проверьте макет ещё раз.");
        var i,op,c,changed=0,error="",undoFailed=false,locked=true;
        try{
            for(i=0;i<a.length;i++){
                op=a[i];
                if(!i || op.n!==a[i-1].n)checkText(op.n);
                op.old=readChannel(op,false);
                if(solidRef(s,op.old,colorId(op.old,s,false))!==op.ref)fail("Исходный цвет изменился. Повторите анализ.");
                op.tint=q.keep?op.ref.tint:100;
            }
            for(i=0;i<a.length;i++){
                op=a[i];release(op.r.path||op.n.x);
                c=spotPaint(sp);c.tint=op.tint;
                changed=i+1;writeChannel(op,c);
            }
            for(i=0;i<a.length;i++){
                op=a[i];checkSpot(readChannel(op,false),q.target,op.tint);
                if(!op.r.path){
                    checkSpot(readChannel(op,true),q.target,op.tint);
                    if(!i || op.n!==a[i-1].n)checkText(op.n);
                }
            }
        }catch(e){
            error=fmt(e);
            for(i=changed-1;i>=0;i--)try{
                op=a[i];writeChannel(op,op.old);
                c=readChannel(op,false);
                if(solidRef(s,c,colorId(c,s,false))!==op.ref)undoFailed=true;
            }catch(_){undoFailed=true;}
        }finally{locked=restoreLocks();}
        if(error)fail(error+"\n"+(undoFailed?"Восстановлены не все цвета. Проверьте оригинал перед сохранением.":changed?"Возвращены прежние цвета.":"Замена не выполнена.")+(locked?"":" Проверьте блокировки слоёв."));
        return "Заменено объектов   "+plan.total+"   →   "+truncateText(sp.name,42)+(locked?"":"   ·   Проверьте блокировки");
    }

    function profile8244(s) {
        if(!s.cut || !(s.sku || /(^|\D)8244(\D|$)/.test(doc.name))) return null;
        if(Math.abs(w(s.cut)-136*MM)>3.2 || Math.abs(h(s.cut)-107*MM)>3.2) return null;
        if(!s.used[s.alias["$black7c"]] || !s.used[s.alias["$3252c"]]) return null;
        var o=[cx(s.cut)-68*MM,cy(s.cut)+53.5*MM];
        var target=[
            [0,215.28,201.09,88.03],[44.69,60.12,68.37,12],[260.64,260.59,23.46,11.29],
            [222.8,232.69,32.17,57.21],[296.42,233.2,68.03,56.69],
            [222.9,42.72,101.05,9.5],[222.9,71.13,101.05,9.5],[222.9,95.24,101.05,9.5],
            [336.57,43.35,27.77,3.63],[336.57,53.73,27.77,3.63],[336.57,63.33,27.77,5.19],
            [336.57,73.71,27.77,5.19],[336.57,84.87,27.77,3.63],[336.57,95.26,27.77,3.63],
            [336.57,105.64,27.77,3.63],[336.57,116.02,27.77,3.63]];
        var white={},soft={},found={},i,j,n,t,b;
        for(i=0;i<s.choices.length;i++){
            n=s.choices[i]; b=normBox(n.b,o);
            if(n.type==="TextFrame"){
                t=clean(n.text).toUpperCase().replace(/\s/g,"");
                if(/^(TEENCARE|TEEN|CARE)$/.test(t) && b[0]<130 && b[1]>60 && b[1]<145){
                    white[n.token]=2; n.friendly="TEEN CARE";
                }
                continue;
            }
            for(j=0;j<target.length;j++){
                if(found["p"+j]|| !nearBox(b,target[j],0.9)) continue;
                if((j===3||j===4)&&n.f!==PAPER)continue;
                found["p"+j]=true; white[n.token]=2;
                if(j===0)soft[n.token]=2;
                n.friendly=["Нижняя бирюзовая плашка","Плашка PRO INTIMO","Плашка артикула","Фон штрихкода","Поле ЧЗ",
                    "Фото • сакура","Фото • малина","Фото • алоэ"][j] || ("Шкала pH • "+(15-j));
                break;
            }
            if(nearBox(b,[124.36,24.39,31.87,31.87],1))n.friendly="Серебряный крест";
            if(nearBox(b,[0,192.65,201.09,22.64],1))n.friendly="Серебряная полоса";
        }
        if(!count(soft) || count(found)<8) {
            note(s,"Обнаружен другой вариант 8244. Выберите объекты для масок вручную.");return null;
        }
        if(count(found)!==16 || count(white)<17)
            note(s,"Часть макета 8244 изменилась. Сверьте галочки для белил.");
        return {white:white,soft:soft};
    }
    function makeJob(s,id,title,kind) {
        var ink=s.inks[id]||{}, ix=s.jobs.length, n,i;
        var job={id:id,title:title,kind:kind||"",index:ix,order:typeof s.order[id]==="number"?s.order[id]:5000+ix,
                 ink:ink,auto:{},marks:{},used:s.used[id]||0,declared:!!s.declared[id]};
        if(job.kind){
            for(i=0;i<s.choices.length;i++){
                n=s.choices[i];
                if(n.ids[id]) job.auto[n.token]=1;
                else if(key(n.name)===key(title) || key(n.layer.split(" / ").pop())===key(title)) job.auto[n.token]=2;
            }
            if(!count(job.auto) && s.preset && s.preset[kind]) job.auto=dictCopy(s.preset[kind]);
            job.marks=dictCopy(job.auto);
        }
        job.on=job.kind?!!count(job.marks):!!job.used;
        s.jobs.push(job);
        return job;
    }
    function plateKey(name){
        return key(clean(name).replace(/\s*\(макет\)\s*$/i,""));
    }
    // An unused caption and a nearby swatch can describe the same ink. Keep
    // the real swatch when artwork uses it. Never merge two inks in actual use.
    function preferUsedInks(s,all){
        var preferred={},id,k,old;
        for(id in all)if(all.hasOwnProperty(id) && id!==PROCESS){
            k="$"+plateKey(s.declared[id]||idTitle(s,id));if(k==="$")continue;
            old=preferred[k];
            if(!old){preferred[k]=id;continue;}
            if(s.used[old] && s.used[id])continue;
            if(s.used[id] || (!s.used[old] && id.indexOf("S:")===0 && old.indexOf("M:")===0)){
                all[old]=false;preferred[k]=id;
            }else all[id]=false;
        }
    }
    function buildJobs(s) {
        var all={},id,i,j,kind,t,seen={},a=s.jobs,def;
        for(id in s.declared) if(s.declared.hasOwnProperty(id)) all[id]=true;
        for(id in s.used) if(s.used.hasOwnProperty(id)) all[id]=true;
        preferUsedInks(s,all);
        for(id in all) if(all.hasOwnProperty(id) && all[id]){
            // The process plate has a fixed name independent of header or swatch text.
            if(id===TECH || id===PAPER || id===BAD)continue;
            if(id===PROCESS){
                makeJob(s,PROCESS,"CMYK","");
                continue;
            }
            t=s.declared[id]||idTitle(s,id); kind=finish(t)||finish(idTitle(s,id));
            if(!kind && id.indexOf("M:")===0) {
                kind="assign";
                note(s,"Для «"+t+"» не найден образец. Назначьте объекты или проверьте имя краски.");
            }
            if(!kind && !s.used[id]) kind="assign";
            j=makeJob(s,id,t,kind);
            if(kind) seen[kind]=true;
            seen["$"+key(t)]=true;
        }
        def=[["white","Белила флекса"],["soft","Матовый софт-тач лак"],["foil","Тиснение серебро"]];
        for(i=0;i<def.length;i++){
            kind=def[i][0];t=def[i][1];
            if(seen[kind] || seen["$"+key(t)])continue;
            id=s.alias["$"+key(t)];
            if(!id||id==="?") id="M:"+key(t);
            makeJob(s,id,t,kind);
        }
        a.sort(jobsort);
    }
    function jobCount(s,j) {
        return j.kind ? count(j.marks) : j.id===PROCESS&&s.onlyImages ? s.images : j.used;
    }
    function picked(s) {
        var a=[];
        for(var i=0;i<s.jobs.length;i++) if(s.jobs[i].on) a.push(s.jobs[i]);
        return a;
    }
    function paperOn(s,n,j) {
        if(!s.knockout || j.kind) return false;
        var a=s.backgrounds[j.id]||[],b=n.b;
        for(var i=0;i<a.length;i++){
            var under=a[i];
            if(under.num<=n.num || under===n || w(under.b)<1 || h(under.b)<1)continue;
            var z=narrow(under.b,b);
            if(w(z)>0&&h(z)>0&&w(z)*h(z)>0.34*Math.max(0.01,w(b)*h(b)))return true;
        }
        return false;
    }
    function plan(n,s,j) {
        var m={n:n,take:false},i,c;
        if(n.fixed){m.take=true;return m;}
        if(n.skip) return m;
        if(n.type==="GroupItem"){
            m.kids=[];
            for(i=0;i<n.children.length;i++){
                c=plan(n.children[i],s,j); m.kids.push(c);
                if(c.take)m.take=true;
                if(c.take&&c.n.clipPath&&c.paint) m.flatClip=true;
                if(c.take&&!c.n.clipPath) m.content=true;
            }
        } else if(j.kind && j.marks[n.token]){
            m.take=true; m.paint=j.marks[n.token]===2;
        } else if(!j.kind){
            if(j.id===PROCESS && s.onlyImages) m.take=!!n.raster;
            else{
                m.white=!!(n.f===PAPER||n.z===PAPER||n.runs) && paperOn(s,n,j);
                m.take=!!n.ids[j.id] || (m.white && (n.f===PAPER||n.z===PAPER||hasWhite(n)));
            }
        }
        return m;
    }
    function hasWhite(n) {
        if(n.runs) for(var i=0;i<n.runs.length;i++) if(n.runs[i].f===PAPER||n.runs[i].z===PAPER) return true;
        return false;
    }
    function keepColor(id,m,j) { return id===j.id || (m.white && id===PAPER); }
    function describe(n,s) {
        var names=[],k;
        for(k in n.ids) if(n.ids.hasOwnProperty(k)) names.push(idTitle(s,k));
        var title=n.friendly || (n.text?truncateText(n.text,45):n.name) || (n.clipPath?"Контур фотографии":
            n.type==="CompoundPathItem"?"Составной контур":n.f===PAPER?"Белый фон":n.f?"Фигура":"Линия");
        var col=names.length?names.join(" + "):idTitle(s,n.f||n.z);
        n.title=title; n.sz=mm(w(n.b))+" × "+mm(h(n.b))+" мм";
        n.desc=truncateText(title,30)+"   ·   "+n.sz+(col?"   ·   "+truncateText(col,20):"");
        n.search=clean(title+" "+n.layer+" "+col+" "+n.sz+" "+n.name+" "+(n.text||"")+" "+(n.clipPath?" фото маска обтравка":"")).toLowerCase();
        n.hint=title+"\n"+n.layer+"\n"+n.sz+"    X "+mm(n.b[0]-s.focus[0])+"    Y "+mm(s.focus[1]-n.b[1])+" мм";
    }

    // Keep each glyph compound intact. Traverse groups in reverse because
    // Illustrator's pageItems collection shrinks as unused glyphs are removed.
    function filterLetters(x,s,m,j,seen){
        var i,p,a,f,z,painted=false;
        if(x.typename==="GroupItem"){
            if(x.clipped)fail("У букв есть обтравочная маска. Проверьте оформление текста.");
            a=x.pageItems;
            for(i=a.length-1;i>=0;i--){
                p=a[i];
                if(filterLetters(p,s,m,j,seen))painted=true;
                else p.remove();
            }
            return painted;
        }
        if(x.typename==="PathItem")a=[x];
        else if(x.typename==="CompoundPathItem")a=x.pathItems;
        else fail("После перевода букв остался объект "+x.typename+".");
        for(i=0;i<a.length;i++){
            p=a[i];
            if(p.clipping)fail("Обнаружена маска в контурах текста.");
            f=p.filled?colorId(p.fillColor,s,false):"";
            z=p.stroked?colorId(p.strokeColor,s,false):"";
            if(f===BAD || z===BAD)fail("Не удалось определить краску букв.");
            if(f && (m.paint || keepColor(f,m,j))){
                if(m.paint)p.fillColor=j.paint;
                seen[f]=true;painted=true;
            }else if(p.filled)p.filled=false;
            if(z && (m.paint || keepColor(z,m,j))){
                if(m.paint)p.strokeColor=j.paint;
                seen[z]=true;painted=true;
            }else if(p.stroked)p.stroked=false;
        }
        return painted;
    }
    function outlineCopy(copy,m,j,s,where){
        var n=m.n,seen={},a=n.runs,r,i,group,expected={};
        if(copy===n.x)fail("Нельзя менять исходный текст.");
        try{
            for(i=0;i<a.length;i++){
                r=a[i];if(!r.printing)continue;
                if(r.f && (m.paint || keepColor(r.f,m,j)))expected[r.f]=true;
                if(r.z && (m.paint || keepColor(r.z,m,j)))expected[r.z]=true;
            }
            if(!count(expected)){copy.remove();return;}
            // Outline the untouched, full duplicate before any NoColor writes.
            group=copy.createOutline();
            if(!group || group.typename!=="GroupItem" || !group.pageItems.length)
                fail("Illustrator не вернул контуры букв.");
            if(!filterLetters(group,s,m,j,seen))fail("В контурах нет нужной краски.");
            for(i in expected)if(expected.hasOwnProperty(i) && !seen[i])
                fail("В контурах не найдена краска «"+idTitle(s,i)+"».");
            s.outlined=(s.outlined||0)+1;
        }catch(e){fail("Не удалось перевести в кривые "+where+".\n"+fmt(e));}
    }
    function probeFrame(tf,tmp,repaintBlank){
        var layer=tmp.layers.add(),copy,g,stage="Копирование",a,i,attr,changed=0;
        try{
            copy=tf.duplicate(layer,ElementPlacement.PLACEATEND);
            if((!copy || copy.typename!=="TextFrame") && layer.pageItems.length===1)copy=layer.pageItems[0];
            if(!copy || copy===tf || copy.parent!==layer || app.activeDocument!==tmp ||
                copy.typename!=="TextFrame" || copy.contents!==tf.contents ||
                copy.characters.length!==tf.characters.length || storySize(copy)>1)
                fail("Не удалось изолировать текстовую рамку.");
            if(repaintBlank){
                stage="Пробная заливка";
                a=copy.characters;
                for(i=0;i<a.length;i++){
                    attr=a[i].characterAttributes;
                    if(attr.fillColor && attr.fillColor.typename==="NoColor" &&
                      (!attr.strokeColor || attr.strokeColor.typename==="NoColor")){
                        attr.fillColor=cmyk(0,0,0,100);changed++;
                    }
                }
                if(!changed)return {ok:false};
            }
            stage="Кривые";
            g=copy.createOutline();
            if(!g || g.typename!=="GroupItem" || !g.pageItems.length)fail("Нет контуров букв.");
            return {ok:true};
        }catch(e){return {ok:false,stage:stage,reason:stage+" — "+fmt(e)};}
        finally{try{layer.remove();}catch(_){}}
    }
    function diagnoseText(s){
        var selection=s.selected.length>0,frames=doc.textFrames,items=[],problems=[],i,x,tf,insideScope,blocked;
        var scope=selection?"Выделение в Illustrator":"Область «"+s.name+"»";
        for(i=0;i<frames.length;i++){
            tf=frames[i];blocked=false;
            insideScope=!selection && inside(bounds(tf),s.rect);
            for(x=tf;x && x.typename!=="Document" && x.typename!=="Application";x=x.parent){
                if(selection && selected(x,s))insideScope=true;
                if(val(x,"hidden",false) || val(x,"locked",false) || (x.typename==="Layer" && !x.visible))blocked=true;
            }
            if(insideScope)items.push({tf:tf,blocked:blocked});
        }
        if(!items.length)return scope+". Текстовых рамок нет. Выделите текст или группу чёрной стрелкой (V) перед запуском.";
        var ok=0,skip=0,tmp=null,progress=makeProgress("Проверка текста",items.length),r,retry,label,txt,closed=true;
        try{
            tmp=app.documents.add(doc.documentColorSpace);
            if(!tmp || tmp===doc || app.activeDocument!==tmp)fail("Не удалось открыть временный документ.");
            for(i=0;i<items.length;i++){
                tf=items[i].tf;txt=clean(val(tf,"contents",""));
                label="«"+(truncateText(txt,38)||"пустая рамка")+"» · "+val(val(tf,"layer",null),"name","");
                tick(progress,i+1,(i+1)+" / "+items.length+"    "+label);
                if(items[i].blocked){skip++;continue;}
                if(!txt){problems.push(label+" — нет печатных знаков.");continue;}
                r=probeFrame(tf,tmp,false);
                if(r.ok){ok++;continue;}
                if(r.stage==="Кривые"){
                    retry=probeFrame(tf,tmp,true);
                    if(retry.ok)r.reason+=". С пробной заливкой невидимых букв рамка перевелась.";
                }
                problems.push(label+"\n"+r.reason);
            }
        }finally{
            if(tmp && tmp!==doc)try{tmp.close(SaveOptions.DONOTSAVECHANGES);}catch(_){closed=false;}
            try{doc.activate();}catch(_){}
            stopProgress(progress);
            if(!closed || app.activeDocument!==doc)fail("Проверьте, закрыт ли временный документ. Не сохраняйте его.");
        }
        var stats=scope+". Рамок "+items.length+", в кривые переведено на копиях "+ok+".";
        if(skip)stats+="\nПропущено скрытых или заблокированных рамок "+skip+".";
        if(problems.length)stats+="\n\n"+problems.slice(0,7).join("\n\n")+(problems.length>7?"\nЕщё "+(problems.length-7)+". Проверьте меньшее выделение.":"");
        else if(ok)stats+="\nПо отдельности проверенные рамки переводятся. Ошибка при общей обработке возможна и в этом случае.";
        return stats+"\n\nТекст в рабочем документе не изменён.";
    }

    // Release locks temporarily for duplication or confirmed replacement.
    function release(x) {
        var a=x,parents=[],i;
        while(a && a.typename!=="Document" && a.typename!=="Application"){
            parents.push(a); a=a.parent;
        }
        for(i=parents.length-1;i>=0;i--) if(val(parents[i],"locked",false)){
            parents[i].locked=false; unlocks.push(parents[i]);
        }
    }
    function restoreLocks() {
        var ok=true;
        while(unlocks.length){
            var x=unlocks.pop();
            try{x.locked=true;}catch(_){ok=false;}
        }
        return ok;
    }
    function duplicateAt(x,dest,dx,dy) {
        release(x);
        var r=x.duplicate(dest,ElementPlacement.PLACEATEND);
        if(!r || r.typename!==x.typename) r=dest.pageItems[dest.pageItems.length-1];
        if(!r || r===x || r.typename!==x.typename || (r.parent!==dest && (r.parent.typename!==dest.typename || r.parent.name!==dest.name))) fail("Не удалось проверить копию "+x.typename+".");
        if(r.locked) r.locked=false;
        r.translate(dx,dy,true,true,true,true);
        return r;
    }
    function changeAttrs(attr,fill,stroke) {
        if(fill) attr.fillColor=fill;
        if(stroke) attr.strokeColor=stroke;
    }
    function span(tf,start,stop,fill,stroke) {
        if(stop<=start || (!fill&&!stroke))return;
        if(stop-start>1) {
            var tr=tf.textRange, offset=val(tr,"start",null), valid=false;
            if(typeof offset==="number") try{
                tr.end=offset+stop; tr.start=offset+start;
                valid=tr.start===offset+start && tr.end===offset+stop && tr.length===stop-start;
            }catch(_){}
            if(valid){changeAttrs(tr.characterAttributes,fill,stroke);return;}
        }
        var a=tf.characters;
        for(var i=start;i<stop;i++)changeAttrs(a[i].characterAttributes,fill,stroke);
    }
    function separateText(copy,m,j,s) {
        var n=m.n;
        var size=storySize(copy), where="«"+truncateText(n.text,36)+"» (слой «"+n.layer+"»)";
        if(size>1 || (n.threaded && size!==1))
            fail("Не удалось получить независимую копию рамки "+where+". Проверьте перетекание текста между рамками. Разгруппировка не нужна.");
        if(copy.characters.length!==n.len || copy.contents!==n.text ||
            (n.threaded && lineContents(copy)!==n.lineText))
            fail("После копирования изменился текст или переносы в рамке "+where+". Проверьте перетекание текста и шрифты.");
        if(s && s.outline){outlineCopy(copy,m,j,s,where);return;}
        var no=new NoColor(),i,r,fill,stroke;
        var lineCount=copy.lines.length;
        for(i=n.runs.length-1;i>=0;i--){
            r=n.runs[i]; fill=null; stroke=null;
            if(r.f) fill=m.paint ? j.paint : keepColor(r.f,m,j)?null:no;
            if(r.z) stroke=m.paint ? j.paint : keepColor(r.z,m,j)?null:no;
            span(copy,r.a,r.e,fill,stroke);
        }
        if(copy.contents!==n.text || copy.characters.length!==n.len || copy.lines.length!==lineCount ||
            (n.threaded && lineContents(copy)!==n.lineText))
            fail("Изменился перенос в тексте «"+truncateText(n.text,28)+"». Проверьте наличие шрифта.");
    }
    function uninkClip(item) {
        var p=pathOf(item);
        if(!p) return;
        if(p.filled)p.filled=false;
        if(p.stroked)p.stroked=false;
    }
    function separateItem(copy,m,j,s) {
        var n=m.n,i,c,p,x,items;
        if(copy.typename!==n.type) fail("Не совпала структура группы. Сборка остановлена.");
        if(n.fixed)return;
        if(copy.locked)copy.locked=false;
        if(!m.take){
            if(n.clipPath) uninkClip(copy);
            else if(s && s.outline && n.runs && !n.threaded && storySize(copy)<=1)copy.remove();
            else if(!copy.hidden) copy.hidden=true;
            return;
        }
        if(n.type==="GroupItem"){
            items=copy.pageItems;
            if(items.length!==m.kids.length) fail("Изменилось число элементов в копии группы.");
            var refs=[];
            for(i=0;i<items.length;i++)refs.push(items[i]);
            if(m.flatClip && !m.content && copy.clipped) copy.clipped=false;
            for(i=0;i<m.kids.length;i++){
                c=m.kids[i]; x=refs[i];
                separateItem(x,c,j,s);
            }
        } else if(n.type==="TextFrame") {
            separateText(copy,m,j,s);
        } else if(!n.image) {
            if(n.type==="CompoundPathItem" && !m.paint){
                // Keep holes, winding, tint and live effects intact on a matching plate.
                if((!n.f || keepColor(n.f,m,j)) && (!n.z || keepColor(n.z,m,j)))return;
                var paths=copy.pathItems;
                for(i=0;i<paths.length;i++){
                    p=paths[i];
                    if(p.filled && !keepColor(n.f,m,j))p.filled=false;
                    if(p.stroked && !keepColor(n.z,m,j))p.stroked=false;
                }
                return;
            }
            p=pathOf(copy);
            if(!p) fail("Не удалось получить контур.");
            if(m.paint){
                if(n.clipPath && val(p,"clipping",false) && !val(copy.parent,"clipped",false))p.clipping=false;
                if(n.f || n.clipPath){
                    p.filled=true; p.fillColor=j.paint;
                    try{p.fillOverprint=false;}catch(_){}
                }
                if(n.z && !n.clipPath){p.stroked=true; p.strokeColor=j.paint;}
                else if(p.stroked)p.stroked=false;
                copy.opacity=100;
                try{copy.blendingMode=BlendModes.NORMAL;}catch(_){}
            }else{
                if(p.filled && !keepColor(n.f,m,j))p.filled=false;
                if(p.stroked && !keepColor(n.z,m,j))p.stroked=false;
            }
        }
    }
    function soloClip(m) {
        if(m.n.clipPath && m.paint)return m;
        if(!m.kids) return null;
        var unique=null;
        for(var i=0;i<m.kids.length;i++)if(m.kids[i].take){
            if(unique) return null;
            unique=m.kids[i];
        }
        return unique && (!m.n.clip || unique.n.clipPath) ? soloClip(unique) : null;
    }
    function doArt(s,j,layer,dx,dy) {
        var i,m,copy,total=0;
        for(i=0;i<s.roots.length;i++){
            m=plan(s.roots[i],s,j);
            if(!m.take) continue;
            m=soloClip(m)||m;
            copy=duplicateAt(m.n.x,layer,dx,dy);
            separateItem(copy,m,j,s);total++;
        }
        if(!total)fail("Для «"+j.title+"» не найдено видимых объектов.");
    }
    function inkFor(j,tx) {
        if(j.id===PROCESS) return null;
        var ink=j.ink;
        if(ink.sp) return spotPaint(ink.sp);
        if(ink.col) return ink.col;
        var old;
        try{old=doc.swatches.getByName(j.title);}catch(_){}
        if(old && old.color.typename==="SpotColor" && old.color.spot.colorType===ColorModel.SPOT) return old.color;
        if(old)fail("У образца «"+j.title+"» уже есть процессный цвет. Дайте маске другое имя.");
        var sp=doc.spots.add(); tx.spots.push(sp);
        sp.name=j.title; sp.colorType=ColorModel.SPOT; sp.color=maskColor(j.kind);
        return spotPaint(sp);
    }
    function newLayer(parent,name) {var l=parent.layers.add(); l.name=name; return l;}
    function labelText(layer,str,x,y,sz,width,centered,color) {
        var t=layer.textFrames.add();
        t.contents=str;
        var a=t.textRange.characterAttributes;
        try {a.textFont=app.textFonts.getByName("MyriadPro-Regular");}
        catch(_){try{a.textFont=app.textFonts.getByName("ArialMT");}catch(__){}}
        a.size=sz; a.fillColor=color||cmyk(0,0,0,100); a.strokeColor=new NoColor();
        if(t.width>width) a.size=sz*width/t.width*0.98;
        t.left=x-(centered?t.width/2:0); t.top=y+t.height/2;
        return t;
    }
    function layout(s) {
        var b=s.rect,art=itemBounds(s.art),top,dim=itemBounds(s.dim);
        if(!validBounds(b) || w(b)<=0 || h(b)<=0)
            fail("Не удалось определить границы исходной монтажной области. Выберите её заново.");
        if(!validBounds(s.focus))s.focus=art||b;
        top=s.focus[1];
        if(art)top=Math.max(top,art[1]);
        if(dim)top=Math.max(top,dim[1]);
        // In the supplied layout the caption is 15.5 pt above the size annotation.
        return {width:w(b),height:h(b),ty:top+15.5,base:s.focus[1],cx:cx(s.focus)};
    }
    function captionSlot(s,info,width,height) {
        var lo=info.base+height/2+1,hi=s.rect[1]-height/2-1;
        var blocks=[s.head,s.dim,s.outside,s.art],a,b,i,k,up,down,closest=null;
        if(hi<lo)return null;
        var slots=[[lo,hi]],next,l,r;
        for(k=0;k<blocks.length;k++){
            a=blocks[k]||[];
            for(i=0;i<a.length;i++){
                b=a[i].b;
                if(!validBounds(b) || b[1]<=info.base || b[2]<info.cx-width/2-1 || b[0]>info.cx+width/2+1)continue;
                up=b[1]+height/2+1;down=b[3]-height/2-1;
                // Never jump over the header into the top margin.
                if(k===0)up=hi+1;
                next=[];
                for(var j=0;j<slots.length;j++){
                    l=slots[j][0];r=slots[j][1];
                    if(l<=down)next.push([l,Math.min(r,down)]);
                    if(r>=up)next.push([Math.max(l,up),r]);
                }
                slots=next;
                if(!slots.length)return null;
            }
        }
        for(i=0;i<slots.length;i++){
            var y=Math.max(slots[i][0],Math.min(slots[i][1],info.ty));
            if(closest===null || Math.abs(y-info.ty)<Math.abs(closest-info.ty))closest=y;
        }
        return closest;
    }
    function addCaption(s,j,layer,dx,dy,info) {
        var maxWidth=2*Math.min(info.cx-s.rect[0],s.rect[2]-info.cx)-4;
        var x=info.cx+dx,t=labelText(layer,j.title,x,info.ty+dy,12,Math.max(1,maxWidth),true);
        var y=captionSlot(s,info,t.width,t.height);
        for(var size=11;y===null && size>=7;size--){
            if(t.textRange.characterAttributes.size<=size)continue;
            t.textRange.characterAttributes.size=size;
            y=captionSlot(s,info,t.width,t.height);
        }
        if(y===null || maxWidth<1){
            t.remove();
            note(s,"Для подписи «"+j.title+"» нет места над этикеткой. Название сохранено в имени области.");
            return null;
        }
        t.left=x-t.width/2;t.top=y+dy+t.height/2;
        t.name="Название • "+j.title;
        return t;
    }

    function recordKey(s) {return MARK+s.idx+"|"+encodeURIComponent(s.name)+"|";}
    function pack(s) {
        var str=recordKey(s)+[s.onlyImages?1:0,s.knockout?1:0,1,1,1].join(""),i,j,k,n,m;
        for(i=0;i<s.jobs.length;i++){
            j=s.jobs[i]; m=[];
            if(j.kind && j.edited){
                for(k=0;k<s.choices.length;k++){
                    n=s.choices[k];
                    if(j.marks[n.token]){
                        if(!n.uid)return "";
                        m.push(j.marks[n.token]+":"+n.uid);
                    }
                }
            }
            str+="|"+[encodeURIComponent(j.id),j.on?1:0,j.edited?1:0,encodeURIComponent(j.title),j.custom?1:0,m.join(",")].join("~");
        }
        return str;
    }
    function retrieve(s) {
        var i,L,G,j,v;
        for(i=0;i<doc.layers.length;i++){
            L=doc.layers[i];
            if(L.name.indexOf(TITLE+" • ")!==0)continue;
            for(var k=0;k<L.layers.length;k++){
                if(!/^(Шапка макета|Легенда|Названия красок)$/.test(L.layers[k].name))continue;
                G=L.layers[k].textFrames;
                for(j=0;j<G.length;j++){
                    if(val(G[j],"name","").indexOf("Название • ")!==0)continue;
                    v=val(G[j],"note","");
                    if(v.indexOf(recordKey(s))===0)return v;
                }
            }
        }
        return "";
    }
    function recall(s,str) {
        if(!str || str.indexOf(recordKey(s))!==0)return false;
        var a=str.substr(recordKey(s).length).split("|"),k=a[0],i,b,m,j,q,id,t,d={},map={};
        if(!/^[01]{5}$/.test(k))return false;
        for(i=0;i<s.choices.length;i++)d["$"+s.choices[i].uid]=s.choices[i];
        for(i=0;i<s.jobs.length;i++)map[s.jobs[i].id]=s.jobs[i];
        s.onlyImages=k.charAt(0)==="1"; s.knockout=k.charAt(1)==="1";
        // Older files stored optional template flags. Always preserve the master.
        for(i=1;i<a.length;i++){
            b=a[i].split("~"); if(b.length!==6)continue;
            id=decodeURIComponent(b[0]);j=map[id];t=decodeURIComponent(b[3]);
            if(id===TECH || id===PAPER || id===BAD)continue;
            if(!j && (id===PROCESS || isGuide(t) || processName(t)))continue;
            if(!j && id.indexOf("M:")===0) {
                for(var ix=0;ix<s.jobs.length;ix++) if(key(t)===key(s.jobs[ix].title)&&s.jobs[ix].kind)j=s.jobs[ix];
            }
            if(!j && b[4]==="1" && t.length>0 && t.length<=70) {
                var known=s.alias["$"+key(t)];
                if(known&&known!=="?" && map[known])j=map[known];
                else {j=makeJob(s,known&&known!=="?"?known:id,t,"custom");j.custom=true;}
            }
            if(!j)continue;
            j.on=b[1]==="1";
            if(b[2]!=="1" || !j.kind)continue;
            m=b[5]?b[5].split(","):[]; var marks={},ok=true;
            for(var p=0;p<m.length;p++){
                q=m[p].split(":");
                if(!d["$"+q[1]]){ok=false;break;}
                marks[d["$"+q[1]].token]=Number(q[0])===1?1:2;
            }
            if(ok){j.marks=marks;j.edited=true;}
            else {j.on=false;note(s,"«"+j.title+"» выключено. Часть отмеченных объектов заменена.");}
        }
        s.jobs.sort(jobsort);
        return true;
    }
    function busy(s,rc) {
        var i;
        for(i=0;i<doc.artboards.length;i++)if(hit(doc.artboards[i].artboardRect,rc,0.5))return true;
        for(i=0;i<s.busy.length;i++)if(hit(s.busy[i],rc,0.25))return true;
        return false;
    }
    function safeNames() {
        var a={},i;
        for(i=0;i<doc.artboards.length;i++)a["$"+doc.artboards[i].name]=1;
        return a;
    }
    function unique(n,lookup) {
        var test=n,i=1;
        while(lookup["$"+test])test=n+" • "+(++i);
        lookup["$"+test]=1;return test;
    }
    function removeBoards(start) {
        var a=doc.artboards;
        while(a.length>start)a[a.length-1].remove();
    }
    function place(s,jobs,info,tx) {
        var W=info.width,H=info.height,wstep=W+GAP,hstep=H+GAP,src=s.rect, names=safeNames();
        var candidates=[],i,a,j,r,c,b,ok,x,y,rects,ab,last="";
        var n=jobs.length,cols=Math.min(n,8),lower=src[3],top=src[1],left=src[0];
        for(i=0;i<tx.start;i++) {
            a=doc.artboards[i].artboardRect; lower=Math.min(lower,a[3]); top=Math.max(top,a[1]); left=Math.min(left,a[0]);
        }
        candidates.push([src[2]+GAP,src[1],cols]);
        for(i=0;i<4;i++){
            var col=i===0?cols:Math.max(1,Math.floor(cols/(i+1)));
            if(i>0&&col===cols)continue;
            for(j=0;j<4;j++)candidates.push([src[0],src[3]-GAP-j*hstep,col]);
            candidates.push([src[0],lower-GAP,col],[left,lower-GAP,col],[src[0],top+Math.ceil(n/col)*hstep,col],
                [src[0]-col*wstep,src[1],col]);
            if(col===1)break;
        }
        for(i=0;i<candidates.length;i++){
            c=candidates[i];ok=true;rects=[];
            for(j=0;j<n;j++){
                x=c[0]+(j%c[2])*wstep;y=c[1]-Math.floor(j/c[2])*hstep;
                r=[x,y,x+W,y-H];
                if(busy(s,r)){ok=false;break;}
                rects.push(r);
            }
            if(!ok) continue;
            try{
                for(j=0;j<n;j++){
                    ab=doc.artboards.add(rects[j]); b=ab.artboardRect;
                    if(!nearBox(b,rects[j],0.1))fail("Illustrator переместил область за границы холста.");
                    rects[j]=[b[0],b[1],b[2],b[3]];
                }
            }catch(e){last=fmt(e);removeBoards(tx.start);continue;}
            for(j=0;j<n;j++)doc.artboards[tx.start+j].name=unique(jobs[j].title,names);
            return rects;
        }
        fail("Не нашлось места для комплекта. Освободите место справа или снизу от этикетки."+ (last?"\n"+last:""));
    }
    function makeProgress(title,amount) {
        var p={}; try{
            p.win=new Window("palette",title); p.win.alignChildren="fill";
            p.text=p.win.add("statictext",undefined,"Подготовка…"); p.text.preferredSize.width=385;
            p.bar=p.win.add("progressbar",undefined,0,amount);p.win.center();p.win.show();
        }catch(_) {}
        return p;
    }
    function tick(p,index,msg) { try{p.text.text=msg;p.bar.value=index;p.win.update();}catch(_){} }
    function stopProgress(p) {try{p.win.close();}catch(_){}}
    function assemble(s,jobs) {
        lastContext="Расчёт места для названия краски";
        var start=doc.artboards.length,tx={start:start,spots:[],layer:null}, i,j,info=layout(s),ol=doc.activeLayer;
        var view=doc.artboards.getActiveArtboardIndex(),progress=makeProgress(TITLE,jobs.length+1),done=false;
        try{
            lastContext="Размещение монтажных областей";
            var dest=place(s,jobs,info,tx);
            var parent=tx.layer=newLayer(doc,TITLE+" • "+s.name+" • "+(start+1)+"–"+(start+jobs.length));
            var layers=[];
            for(i=jobs.length-1;i>=0;i--){
                j=jobs[i];lastContext="Краска «"+j.title+"»";j.paint=inkFor(j,tx);
                layers[i]=newLayer(parent,("0"+(i+1)).slice(-2)+"  "+j.title);
            }
            var stamp=null,head=newLayer(parent,"Названия красок");
            for(i=0;i<jobs.length;i++){
                j=jobs[i];var r=dest[i],dx=r[0]-s.rect[0],dy=r[1]-s.rect[1];
                tick(progress,i+1,(i+1)+" / "+jobs.length+"      "+j.title);
                lastContext="Разбор «"+j.title+"»";
                doArt(s,j,layers[i],dx,dy);
                lastContext="Подпись «"+j.title+"»";
                var caption=addCaption(s,j,head,dx,dy,info);
                if(!stamp)stamp=caption;
            }
            if(stamp){
                try{
                    var data=s.remember?pack(s):recordKey(s)+"off";
                    stamp.note=data;
                    if(s.remember && (!data || stamp.note!==data))note(s,"Не удалось запомнить выбор. Комплект создан.");
                }catch(_){if(s.remember)note(s,"Настройки не сохранились. Комплект создан.");}
            }
            tick(progress,jobs.length+1,"Готово"); done=true;
            lastContext=""; return {start:start+1,end:start+jobs.length,created:tx.spots.length};
        } finally {
            var warn=[];
            if(!done){
                try{if(tx.layer)tx.layer.remove();}catch(_){warn.push("слой");}
                try{removeBoards(start);}catch(_){warn.push("области");}
                for(i=tx.spots.length-1;i>=0;i--)try{tx.spots[i].remove();}catch(_){warn.push("образец");}
            }
            if(!restoreLocks())warn.push("блокировки");
            try{doc.activeLayer=ol;}catch(_){}
            try{doc.artboards.setActiveArtboardIndex(view);}catch(_){}
            stopProgress(progress);
            if(warn.length) alert("Проверьте документ. Восстановлены не все элементы ("+warn.join(", ")+").",TITLE);
        }
    }

    function row(box) {var g=box.add("group");g.orientation="row";g.alignChildren=["left","center"];g.spacing=7;return g;}
    function col(box) {var g=box.add("group");g.orientation="column";g.alignChildren="fill";g.spacing=6;return g;}
    function fixed(q,x,y){q.preferredSize=[x,y];return q;}
    function st(g,t,x){var a=g.add("statictext",undefined,t);if(x)a.preferredSize.width=x;return a;}
    function multi(g,t,x,y){return fixed(g.add("statictext",undefined,t,{multiline:true}),x,y);}
    function btn(g,t,width,fn) {
        var b=fixed(g.add("button",undefined,t),width,27);b.onClick=fn;return b;
    }
    function check(g,t,v){var a=g.add("checkbox",undefined,t);a.value=!!v;return a;}
    function thumbnail(s) {
        if(s.tried)return s.img;
        s.tried=true;
        var b=s.focus,longSide=Math.max(w(b),h(b),1),res=Math.min(900,72*2600/longSide);
        for(var i=0;i<2 && !s.img;i++)try{
            var f=new File(Folder.temp.fsName+"/LabelPlates_"+(new Date().getTime())+"_"+Math.floor(Math.random()*1000000)+".png");
            var o=new ImageCaptureOptions();
            o.resolution=Math.max(72,i?Math.min(300,72*950/longSide):res);
            o.antiAliasing=true;o.transparency=false;
            tempFiles.push(f);doc.imageCapture(f,b,o);
            if(f.exists)s.img=ScriptUI.newImage(f);
        }catch(_){}
        return s.img;
    }
    function limitTo(x,lo,hi){return Math.max(lo,Math.min(x,hi));}
    // Offsets and mouse positions are in panel pixels. Illustrator Y runs upwards.
    function maskView(b,W,H,view){
        var fit=Math.min((W-14)/Math.max(w(b),1),(H-14)/Math.max(h(b),1));
        var scale=fit*view.zoom,dw=w(b)*scale,dh=h(b)*scale;
        var mx=Math.max(0,(dw-W+14)/2),my=Math.max(0,(dh-H+14)/2);
        view.x=limitTo(view.x,-mx,mx);view.y=limitTo(view.y,-my,my);
        return {b:b,W:W,H:H,fit:fit,scale:scale,dw:dw,dh:dh,x:(W-dw)/2+view.x,y:(H-dh)/2+view.y};
    }
    function maskPoint(m,x,y){
        return [m.b[0]+(x-m.x)/m.scale,m.b[1]-(y-m.y)/m.scale];
    }
    function maskZoom(v,m,level,x,y){
        var next=limitTo(level,1,16),k=next/v.zoom;
        v.x=v.x*k+(x-m.W/2)*(1-k);
        v.y=v.y*k+(y-m.H/2)*(1-k);
        v.zoom=next;
        return maskView(m.b,m.W,m.H,v);
    }
    function centerMask(v,m,b,zoom){
        if(zoom)v.zoom=limitTo(Math.min(m.W/Math.max(w(b),1),m.H/Math.max(h(b),1))*0.68/m.fit,1,16);
        v.x=(cx(m.b)-cx(b))*m.fit*v.zoom;
        v.y=(cy(b)-cy(m.b))*m.fit*v.zoom;
        return maskView(m.b,m.W,m.H,v);
    }
    // Read path points on demand only for candidates under the pointer.
    function maskGeometry(n){
        if(n.geomReady)return n.geom;
        n.geomReady=true;
        if(n.type!=="PathItem" && n.type!=="CompoundPathItem")return null;
        try{
            var paths=n.type==="PathItem"?[n.x]:n.x.pathItems,lines=[],even=false,sw=0;
            for(var i=0;i<paths.length;i++){
                var p=paths[i],pts=p.pathPoints,len=pts.length;
                if(!len)continue;
                if(p.evenodd)even=true;
                if(p.stroked)sw=Math.max(sw,p.strokeWidth/2);
                var a=pts[0].anchor;
                for(var j=0;j<len;j++){
                    var from=pts[j],to=pts[(j+1)%len],c=from.rightDirection,d=to.leftDirection,b=to.anchor;
                    var edge=j+1<len || p.closed;
                    var steps=edge && (a[0]!==c[0]||a[1]!==c[1]||d[0]!==b[0]||d[1]!==b[1])?16:1;
                    var x=a[0],y=a[1];
                    for(var k=1;k<=steps;k++){
                        var t=k/steps,r=1-t;
                        var xx=r*r*r*a[0]+3*r*r*t*c[0]+3*r*t*t*d[0]+t*t*t*b[0];
                        var yy=r*r*r*a[1]+3*r*r*t*c[1]+3*r*t*t*d[1]+t*t*t*b[1];
                        lines.push([x,y,xx,yy,edge]);x=xx;y=yy;
                    }
                    a=b;
                }
            }
            if(lines.length)n.geom={lines:lines,even:even,sw:sw};
        }catch(_){}
        return n.geom;
    }
    function maskContains(n,x,y,tol){
        var b=n.b;
        if(x<b[0]-tol || x>b[2]+tol || y>b[1]+tol || y<b[3]-tol)return false;
        var geom=maskGeometry(n);
        if(!geom)return true;
        var winding=0,fill=!!(n.f||n.clipPath),radius=tol+geom.sw;
        for(var i=0;i<geom.lines.length;i++){
            var a=geom.lines[i],dx=a[2]-a[0],dy=a[3]-a[1],u=x-a[0],v=y-a[1];
            if(a[4]||fill){
                var k=limitTo((u*dx+v*dy)/(dx*dx+dy*dy||1),0,1);
                var ex=u-k*dx,ey=v-k*dy;
                if(ex*ex+ey*ey<=radius*radius)return true;
            }
            if(fill && (a[1]>y)!==(a[3]>y) && u<dx*v/dy)winding+=dy>0?1:-1;
        }
        return geom.even?winding%2!==0:winding!==0;
    }
    function maskHits(s,m,x,y){
        var pt=maskPoint(m,x,y),px=pt[0],py=pt[1],b=m.b,hits=[],near=[],tol=2.5/m.scale;
        if(px<b[0]||px>b[2]||py>b[1]||py<b[3])return hits;
        for(var i=0;i<s.choices.length;i++){
            var n=s.choices[i],ok=true;
            if(!maskContains(n,px,py,tol))continue;
            for(var p=n.owner;p && ok;p=p.owner)if(p.clip){
                for(var j=0;j<p.children.length;j++)if(p.children[j].clipPath && !maskContains(p.children[j],px,py,0))ok=false;
            }
            if(!ok)continue;
            if(maskContains(n,px,py,0))hits.push(n);else near.push(n);
        }
        function smaller(a,b){return w(a.b)*h(a.b)-w(b.b)*h(b.b)||a.num-b.num;}
        return hits.sort(smaller).concat(near.sort(smaller));
    }
    function drawSelection(q,s,picks,focus,img,m){
        var g=q.graphics;
        function box(bd,color,thick,fill){
            var v=narrow(m.b,bd);
            if(w(v)<0 || h(v)<0)return;
            var x=m.x+(v[0]-m.b[0])*m.scale,y=m.y+(m.b[1]-v[1])*m.scale;
            g.newPath();g.rectPath(x,y,Math.max(1,w(v)*m.scale),Math.max(1,h(v)*m.scale));
            if(fill)g.fillPath(g.newBrush(g.BrushType.SOLID_COLOR,color));
            else g.strokePath(g.newPen(g.PenType.SOLID_COLOR,color,thick));
        }
        g.newPath();g.rectPath(0,0,m.W,m.H);g.fillPath(g.newBrush(g.BrushType.SOLID_COLOR,[0.25,0.25,0.25,1]));
        box(m.b,[1,1,1,1],1,true);
        if(img)try{g.drawImage(img,m.x,m.y,m.dw,m.dh);}catch(_){img=null;}
        box(m.b,[0.65,0.68,0.70,1],1,false);
        for(var i=0;i<s.choices.length;i++){
            var n=s.choices[i];
            if(!img)box(n.b,[0.72,0.74,0.75,1],1,false);
            if(picks[n.token]){
                box(n.b,[0,0.56,0.29,1],3,false);
            }
        }
        if(focus)box(focus.b,[0.92,0.06,0.32,1],1.5,false);
    }
    function picker(s,j){
        var picks=dictCopy(j.marks),initial=dictCopy(j.auto),changed=!!j.edited,img=thumbnail(s);
        var focus=null,filtered=[],ordered=s.choices.slice(0),i,selectedCount=0,sync=false,painting=false;
        var view={x:0,y:0,zoom:1},drag=null,under=[],pos=0,hover=null;
        var sw=1150,sh=780;
        try{
            var screens=$.screens,screen=screens[0];
            for(i=0;i<screens.length;i++)if(screens[i].primary)screen=screens[i];
            sw=screen.right-screen.left;sh=screen.bottom-screen.top;
        }catch(_){}
        var lw=limitTo(Math.round(sw*0.36),370,450),rw=limitTo(sw-lw-108,405,630);
        var ph=limitTo(sh-290,238,478),width=lw+rw+14;
        for(i=0;i<ordered.length;i++){
            if(!ordered[i].desc)describe(ordered[i],s);
            if(ordered[i].sel)selectedCount++;
        }
        ordered.sort(function(a,b){
            var x=a.sel?0:picks[a.token]?1:a.friendly?2:3,y=b.sel?0:picks[b.token]?1:b.friendly?2:3;
            return x-y || b.b[1]-a.b[1] || a.b[0]-b.b[0] || a.num-b.num;
        });
        var u=new Window("dialog","Маска  /  "+j.title);
        u.orientation="column";u.alignChildren="fill";u.margins=13;u.spacing=9;
        var main=row(u);main.alignChildren=["left","top"];main.spacing=14;
        var left=col(main),right=col(main),tools=row(left);st(tools,"Поиск",44);
        var search=fixed(tools.add("edittext",undefined,""),lw-183,27),only=check(tools,"Отмеченные",false);
        search.helpTip="Часть текста, имя слоя, цвет или размер";
        var list=fixed(left.add("listbox",undefined,[],{multiselect:false}),lw,ph);
        list.minimumSize=[lw,ph];list.maximumSize=[lw,ph];
        list.helpTip="Один щелчок показывает объект. Двойной щелчок или пробел меняет отметку.";
        var nav=row(left),toggleButton=btn(nav,"Отметить",106,function(){toggle(focus,false);});
        var stat=st(nav,"",lw-252);
        btn(nav,"Все найденные",132,function(){
            if(!filtered.length)return;
            for(var k=0;k<filtered.length;k++)mark(filtered[k],true);
            changed=true;render();
        });
        st(left,"Двойной щелчок или пробел меняет отметку.",lw);
        var bar=row(right);
        var minus=btn(bar,"−",34,function(){zoom(1/1.5);});
        var percent=st(bar,"",51);
        var plus=btn(bar,"+",34,function(){zoom(1.5);});
        btn(bar,"Вписать",78,function(){view={x:0,y:0,zoom:1};hover=null;redraw();});
        var toObject=btn(bar,"К объекту",92,function(){
            if(focus){centerMask(view,metrics(),focus.b,true);hover=null;redraw();}
        });
        var next=btn(bar,"Ещё здесь",81,function(){cycle();});
        next.helpTip="Показать следующий объект под последним щелчком без изменения маски.";
        var preview=fixed(right.add("panel"),rw,ph);
        preview.minimumSize=[rw,ph];preview.maximumSize=[rw,ph];
        preview.helpTip="Клик меняет выбор. Alt + клик переключает фокус между объектами в одной точке. Для сдвига тяните мышью.";
        var desc=multi(right,"",rw,47);
        st(u,"Щелчок на этикетке меняет выбор. Тяните мышью для сдвига. Зелёная рамка показывает выбор, розовая — фокус.",width);
        var actions=row(u);
        var sel=btn(actions,"Из выделения Illustrator",184,function(){
            picks={};
            for(var k=0;k<ordered.length;k++)if(ordered[k].sel)picks[ordered[k].token]=2;
            changed=true;clearFocus();search.text="";only.value=true;render();
        });
        sel.enabled=!!selectedCount;
        sel.helpTip="Заменяет галочки выделением на исходной области. Для фото выберите обтравочную группу.";
        btn(actions,"Автовыбор",107,function(){
            picks=dictCopy(initial);changed=false;clearFocus();only.value=false;search.text="";render();
        });
        btn(actions,"Снять все",98,function(){
            picks={};changed=true;clearFocus();only.value=false;render();
        });
        var countText=st(actions,"",width-693);
        actions.add("button",undefined,"Отмена",{name:"cancel"}).preferredSize=[87,30];
        var apply=fixed(actions.add("button",undefined,"Применить маску",{name:"ok"}),175,30);
        function metrics(){return maskView(s.focus,preview.size.width||rw,preview.size.height||ph,view);}
        function clearFocus(){focus=null;hover=null;under=[];pos=0;}
        function mark(n,on){picks[n.token]=on?(j.marks[n.token]||initial[n.token]||2):0;}
        function label(n){return (picks[n.token]?"●  ":"○  ")+truncateText(n.desc,Math.floor((lw-40)/6.7));}
        function index(n){
            for(var k=0;k<filtered.length;k++)if(filtered[k]===n)return k;
            return -1;
        }
        function redraw(){
            var n=hover||focus;
            percent.text=Math.round(view.zoom*100)+" %";
            plus.enabled=view.zoom<16;minus.enabled=view.zoom>1;
            toObject.enabled=toggleButton.enabled=!!focus;
            toggleButton.text=focus && picks[focus.token]?"Снять":"Отметить";
            next.enabled=under.length>1;
            var extra=under.length>1 && n===focus?"    "+(pos+1)+" / "+under.length:"";
            desc.text=n?(picks[n.token]?"Выбрано   ·   ":"")+truncateText(n.title,39)+extra+"\n"+
                n.sz+"   ·   "+truncateText(n.layer,36):
                (img?"Щёлкните по объекту на этикетке.":"Показаны границы объектов. Выберите рамку.")+
                "\nЕсли объекты перекрываются, нажмите «Ещё здесь».";
            if(painting || !u.visible)return;
            painting=true;
            try{
                preview.visible=false;preview.visible=true;
                try{preview.notify("onDraw");}catch(_){}
                try{u.update();}catch(_){}
            }finally{painting=false;}
        }
        function refresh(){
            var total=count(picks);countText.text="Выбрано  "+total;apply.enabled=total>0;
            stat.text="Найдено  "+filtered.length;
            redraw();
        }
        function syncList(){
            var k=index(focus);
            sync=true;
            try{
                if(k>=0){list.items[k].text=label(focus);list.selection=k;}
                else list.selection=null;
            }finally{sync=false;}
            refresh();
        }
        function render(){
            var query=clean(search.text).toLowerCase(),q=key(query),n;
            sync=true;
            try{
                filtered=[];list.removeAll();
                for(var k=0;k<ordered.length;k++){
                    n=ordered[k];if(only.value && !picks[n.token])continue;
                    if(query && n.search.indexOf(query)<0 && (!q || key(n.search).indexOf(q)<0))continue;
                    filtered.push(n);list.add("item",label(n));
                }
                if(index(focus)<0)clearFocus();
            }finally{sync=false;}
            syncList();
        }
        function reveal(){
            // The preview always represents the entire artwork, independent of list filters.
            if(index(focus)<0){
                search.text="";only.value=false;render();
            }else syncList();
        }
        function toggle(n,fromImage){
            if(!n)return;
            focus=n;hover=null;changed=true;mark(n,!picks[n.token]);
            if(only.value && !picks[n.token]){clearFocus();render();}
            else if(fromImage)reveal();
            else syncList();
        }
        function cycle(){
            if(!under.length)return;
            pos=(pos+1)%under.length;focus=under[pos];hover=null;reveal();
        }
        function zoom(factor,x,y){
            var m=metrics();
            if(typeof x!=="number"||typeof y!=="number"){x=m.W/2;y=m.H/2;}
            maskZoom(view,m,view.zoom*factor,x,y);hover=null;redraw();
        }
        list.onChange=function(){
            if(sync || !list.selection)return;
            var n=filtered[list.selection.index];if(!n)return;
            clearFocus();focus=n;
            if(view.zoom>1)centerMask(view,metrics(),n.b,false);
            redraw();
        };
        list.onDoubleClick=function(){if(list.selection)toggle(filtered[list.selection.index],false);};
        list.addEventListener("keydown",function(e){
            if(e.keyName==="Space" || e.keyName===" "){
                if(e.preventDefault)e.preventDefault();
                toggle(focus,false);
            }
        });
        search.onChanging=only.onClick=function(){clearFocus();render();};
        preview.onDraw=function(){try{drawSelection(this,s,picks,hover||focus,img,metrics());}catch(_){}};
        preview.addEventListener("mousedown",function(e){
            if(e.button===2)return;
            drag={x:e.clientX,y:e.clientY,ox:view.x,oy:view.y,moved:false};
        });
        preview.addEventListener("mousemove",function(e){
            if(painting)return;
            if(drag){
                var dx=e.clientX-drag.x,dy=e.clientY-drag.y;
                if(!drag.moved && dx*dx+dy*dy<16)return;
                drag.moved=true;hover=null;
                if(view.zoom>1){
                    view.x=drag.ox+dx;view.y=drag.oy+dy;metrics();redraw();
                }
            }else{
                var a=maskHits(s,metrics(),e.clientX,e.clientY),n=a.length?a[0]:null;
                if(hover!==n){hover=n;redraw();}
            }
        });
        preview.addEventListener("mouseup",function(e){
            var d=drag;drag=null;
            if(!d || d.moved || Math.abs(d.x-e.clientX)>=4 || Math.abs(d.y-e.clientY)>=4)return;
            var all=maskHits(s,metrics(),e.clientX,e.clientY);hover=null;
            if(!all.length){clearFocus();syncList();return;}
            under=all;pos=0;
            if(e.altKey){
                for(var k=0;k<under.length;k++)if(under[k]===focus)pos=k;
                cycle();
            }else toggle(under[0],true);
        });
        preview.addEventListener("mouseout",function(){
            if(painting)return;
            drag=null;
            if(hover){hover=null;redraw();}
        });
        // Some Illustrator builds only expose wheel events to native lists.
        function wheel(e){
            var d=e.wheelDelta || -e.deltaY || -e.detail;
            if(!d)return;
            if(e.preventDefault)e.preventDefault();
            zoom(d>0?1.25:0.8,e.clientX,e.clientY);
        }
        try{preview.addEventListener("mousewheel",wheel);}catch(_){}
        try{preview.addEventListener("wheel",wheel);}catch(_){}
        u.onShow=function(){list.active=true;refresh();};
        render();u.center();
        if(u.show()===1 && count(picks)){j.marks=picks;j.edited=changed;j.on=true;return true;}
        return false;
    }

    function replaceDialog(s,j){
        var list=sourcesFor(s,j.id),dest=[],id,i,labels=[],names=["Выберите плашку…"],result=null;
        if(!list.length)return null;
        for(id in s.inks)if(s.inks.hasOwnProperty(id) && id!==j.id && targetSpot(s,id))dest.push(id);
        if(!dest.length){
            alert("В документе нет другой плашечной краски. Добавьте её в «Образцы» как Spot Color и снова запустите скрипт.",TITLE);return null;
        }
        function rank(k){return typeof s.order[k]==="number"?s.order[k]:s.declared[k]?100000:200000;}
        dest.sort(function(a,b){return rank(a)-rank(b)||(a<b?-1:1);});
        var suggestion=0,matches=0;
        for(i=0;i<dest.length;i++){
            id=dest[i];
            names.push(s.inks[id].sp.name+(s.declared[id]?"    ·    из шапки":""));
            if(typeof s.order[id]==="number" && plateKey(s.inks[id].sp.name)===plateKey(j.ink.name||j.title)){
                suggestion=i+1;matches++;
            }
        }
        var win=new Window("dialog","Замена цвета   /   "+j.title);
        win.alignChildren="fill";win.margins=18;win.spacing=9;
        st(win,"Что заменить на исходной этикетке «"+truncateText(s.name,38)+"»",472);
        if(list.length>1)labels.push("Все однотонные цвета этой строки (без изображений)");
        for(i=0;i<list.length;i++)labels.push(list[i].name+"    ·    "+list[i].total);
        var src=fixed(win.add("dropdownlist",undefined,labels),472,28);src.selection=0;
        st(win,"Новая плашечная краска из «Образцов»");
        var dst=fixed(win.add("dropdownlist",undefined,names),472,28);dst.selection=matches===1?suggestion:0;
        var keep=check(win,"Сохранить оттенки плашек (иначе 100 %)",true);
        var stats=multi(win,"",472,41);
        multi(win,"Изменится оригинал, включая заблокированные объекты. Шапка, фото и градиенты сохранятся. «Отмена» в основном окне не вернёт прежний цвет.",472,54);
        var buttons=row(win);buttons.alignment="right";
        var cancel=buttons.add("button",undefined,"Отмена",{name:"cancel"});
        var apply=fixed(buttons.add("button",undefined,"Заменить все"),201,31);
        var raw,plan;
        function update(){
            var ix=src.selection?src.selection.index:0;
            raw=list.length===1?list[0].id:ix?list[ix-1].id:"";
            plan=replacements(s,j.id,raw);
            keep.enabled=plan.shades;
            stats.text="Объектов для замены   "+plan.total+"    ·    Из них текстовых рамок   "+plan.text+
                "\nОстанется без изменений в этой строке   "+Math.max(0,j.used-plan.total);
            apply.text="Заменить все   ·   "+plan.total;
            apply.enabled=!!(plan.total && dst.selection && dst.selection.index>0);
        }
        src.onChange=dst.onChange=update;
        apply.onClick=function(){
            if(!apply.enabled)return;
            result={id:j.id,raw:raw,target:dest[dst.selection.index-1],keep:keep.value,total:plan.total};
            win.close(1);
        };
        update();win.center();win.show();return result;
    }

    function infoLine(s,j) {
        var c=jobCount(s,j);
        if(j.id===PROCESS) return s.onlyImages?"Только изображения   ·   "+s.images:"Фото "+s.images+"    Прочие "+(j.used-s.images);
        if(!c) return j.kind?"Укажите объекты":"Нет объектов";
        if(j.kind) return (j.edited?"Ваш выбор":j.used?"По краске":s.preset&&s.preset[j.kind]?"Образец 8244":"По имени")+"   ·   "+c;
        return (j.declared?"По легенде":"По макету")+"   ·   "+c;
    }
    function addMask(s) {
        var x=new Window("dialog","Дополнительная маска");x.alignChildren="fill";
        st(x,"Название технологии или плашечной краски");
        var name=fixed(x.add("edittext",undefined,""),360,26);name.active=true;
        var choices=["Новая маска"],id;
        for(id in s.inks)if(s.inks.hasOwnProperty(id)&&s.inks[id].sp){choices.push(s.inks[id].name);}
        var select=x.add("dropdownlist",undefined,choices);select.selection=0;
        select.onChange=function(){if(this.selection&&this.selection.index)name.text=this.selection.text;};
        multi(x,"Если такого образца ещё нет, при сборке появится новая плашечная краска. Её экранный цвет условный.",366,48);
        var buttons=row(x);buttons.add("button",undefined,"Отмена",{name:"cancel"});buttons.add("button",undefined,"Выбрать объекты",{name:"ok"});
        if(x.show()!==1)return;
        var n=clean(name.text);
        if(!n || n.length>70 || isGuide(n) || processName(n)){alert("Укажите уникальное название маски до 70 знаков.");return;}
        for(var i=0;i<s.jobs.length;i++) if(key(s.jobs[i].title)===key(n) || key(idTitle(s,s.jobs[i].id))===key(n)){
            if(s.jobs[i].kind)picker(s,s.jobs[i]);
            else alert("Краска уже есть в списке. Для отдельной маски задайте новое имя.");
            return;
        }
        id=s.inks["S:"+n]?"S:"+n:s.alias["$"+key(n)];
        if(!id||id==="?")id="M:"+key(n);
        var j=makeJob(s,id,n,"custom");j.custom=true;
        if(!picker(s,j))s.jobs.pop();
        s.jobs.sort(jobsort);
    }
    function dialog(s) {
        var win=new Window("dialog",TITLE+"   /   1.3.0");
        win.orientation="column";win.alignChildren="fill";win.margins=15;win.spacing=9;
        var src=row(win),labels=[],i;
        for(i=0;i<doc.artboards.length;i++)labels.push((i+1)+"   "+doc.artboards[i].name);
        st(src,"Исходник",72);
        var ab=fixed(src.add("dropdownlist",undefined,labels),336,27);ab.selection=s.idx;
        st(src,s.preset?"Этикетка    136 × 107 мм":s.cut?"Контур    "+mm(w(s.cut))+" × "+mm(h(s.cut))+" мм":"Без линии реза",212);
        var status="Объектов на этикетке  "+s.leaves.length+"     ·     Изображений  "+s.images;
        if(s.saved)status+="     ·     Выбор загружен из файла";
        if(!s.leaves.length){
            status="Нет доступных объектов. Откройте «Проверка».";
            if(s.cut)status="Контур найден. Внутри нет доступных объектов. Откройте «Проверка».";
        }
        st(win,s.resultText||status,660);
        var panel=win.add("panel",undefined,"Монтажные области");panel.alignChildren="fill";panel.margins=[12,15,12,10];panel.spacing=4;
        var size=7,rows=[],page=0,result=null;
        function oneRow(){
            var g=row(panel);
            var choice=fixed(check(g," ",false),241,27);
            var msg=st(g,"",177);
            var edit=btn(g,"Объекты…",95,function(){if(choice.job){picker(s,choice.job);display();}});
            var replace=btn(g,"Заменить…",101,function(){
                if(!choice.job)return;
                var q=replaceDialog(s,choice.job);
                if(!q)return;
                s.knockout=ko.value;
                result={idx:s.idx,repaint:q,state:pack(s),remember:remember.value,outline:curves.value};
                win.close(2);
            });
            replace.helpTip="Заменить эту краску во всех совпадениях на исходной этикетке";
            choice.onClick=function(){
                var j=this.job;if(!j)return;
                j.on=this.value;
                if(j.on && j.kind && !count(j.marks)){
                    if(!picker(s,j))j.on=false;
                }
                display();
            };
            rows.push({c:choice,m:msg,e:edit,b:replace});
        }
        for(i=0;i<size;i++)oneRow();
        var nav=row(panel);var prev=btn(nav,"‹",40,function(){page--;display();});
        var stat=st(nav,"",78);var next=btn(nav,"›",40,function(){page++;display();});
        btn(nav,"Все готовые",115,function(){
            for(var k=0;k<s.jobs.length;k++) s.jobs[k].on=jobCount(s,s.jobs[k])>0;display();
        });
        btn(nav,"Снять все",102,function(){
            for(var k=0;k<s.jobs.length;k++)s.jobs[k].on=false;display();
        });
        var add=btn(nav,"+ Своя маска",151,function(){addMask(s);page=Math.floor((s.jobs.length-1)/size);display();});
        add.enabled=!!s.choices.length;
        var opts=win.add("panel",undefined,"Оформление");opts.margins=[12,15,12,10];opts.alignChildren="fill";
        var line=row(opts);
        st(line,"Копия 1:1   ·   Шапка, размеры и контур сохраняются",382);
        line.spacing=18;
        var remember=check(line,"Запомнить выбор в AI",s.remember!==false);
        line=row(opts);line.spacing=16;
        var ko=check(line,"Сохранить белую выворотку",s.knockout),photo=check(line,"В CMYK только изображения",s.onlyImages);
        line=row(opts);line.spacing=16;
        var curves=check(line,"Текст этикетки в кривые",!!s.outline);
        curves.helpTip="Только на новых копиях. Текст шапки, размеры и названия красок остаются редактируемыми.";
        var testText=btn(line,s.selected.length?"Проверить выделение":"Проверить текст области",193,function(){
            s.knockout=ko.value;s.remember=remember.value;s.outline=curves.value;
            result={testText:true};win.close(2);
        });
        testText.helpTip="Проверка на временных копиях рамок. Для проверки участка выделите его до запуска скрипта.";
        ko.helpTip="Сохраняет белые объекты поверх плашки по пересечению их габаритов. Проверьте результат.";
        photo.onClick=function(){s.onlyImages=this.value;display();};
        var msg=multi(win,"",630,36),foot=row(win);
        var help=btn(foot,"Справка",102,function(){
            alert("«Этикетка» — исходная монтажная область.\n\nНовые области повторяют размер исходной. Скрипт сохраняет оформление за пределами реза и сам контур. Над этикеткой появится название краски.\n\nДля покрытия нажмите «Объекты…». Слева прокручивайте список колесом. Щелчок по строке покажет объект, двойной щелчок или пробел изменит отметку. Справа щёлкните по самой этикетке. Меняйте масштаб кнопками «+» и «−», перетаскивайте мышью. «К объекту» приближает выбранную строку. Alt со щелчком переключает фокус между наложенными объектами. Для фото выберите контур маски.\n\n«Заменить…» меняет краску сразу во всех совпадениях на исходной этикетке. Выберите плашку и подтвердите число объектов. Файл автоматически не сохраняется.\n\n«Текст этикетки в кривые» переводит буквы на новых копиях до разделения красок. Шапка и подписи остаются текстом. Для проверки старых копий выделите участок чёрной стрелкой перед запуском и нажмите «Проверить выделение».\n\nШапка остаётся цветной. Проверьте связи, шрифты, выворотки и наложения.",TITLE);
        });
        var warn=btn(foot,"Проверка",123,function(){alert(s.warnings.join("\n\n")||"Предупреждений при анализе нет.",TITLE);});
        warn.enabled=s.warnings.length>0;
        var reset=btn(foot,"Сбросить",108,function(){result={idx:s.idx,reset:true};win.close(2);});
        foot.add("button",undefined,"Отмена",{name:"cancel"});
        var go=fixed(foot.add("button",undefined,"Собрать"),187,33);
        win.defaultElement=go;
        function display(){
            var m=Math.max(1,Math.ceil(s.jobs.length/size)),j,r;
            page=Math.max(0,Math.min(m-1,page));
            for(var k=0;k<size;k++){
                r=rows[k];j=s.jobs[page*size+k];
                r.c.job=j;r.c.text=j?truncateText(j.title,31):" ";r.c.value=j?j.on:false;
                r.c.enabled=!!(j && (j.kind?s.choices.length:jobCount(s,j)>0 || j.on));
                r.c.helpTip=j?j.title+(j.ink.sp?"\nОбразец «"+j.ink.sp.name+"»":j.kind&&!j.ink.col?"\nБудет создан новый образец":""):"";
                r.m.text=j?infoLine(s,j):"";
                r.b.visible=!!(j && j.used && sourcesFor(s,j.id).length);
                r.e.visible=!!(j&&j.kind);r.e.enabled=!!s.choices.length;
            }
            prev.enabled=page>0;next.enabled=page+1<m;stat.text="  "+(page+1)+"  /  "+m;
            var a=picked(s),ready=!!a.length,reason="";
            for(k=0;k<a.length;k++)if(!jobCount(s,a[k])) {ready=false;reason="Нужны объекты для «"+a[k].title+"».";}
            if(!a.length)reason="Отметьте хотя бы одну краску или маску.";
            if(!s.leaves.length){ready=false;reason="Проверьте видимость рисунка в панели «Слои»."; }
            go.text="Собрать   ·   "+a.length;go.enabled=ready;
            msg.text=(reason || "Новые области будут добавлены справа или ниже. Исходные области сохранятся.")+"\n"+
                (s.warnings.length?"Проверка ("+s.warnings.length+")    "+truncateText(s.warnings[0],76):"Название краски появится над этикеткой. Размер области не изменится.");
        }
        ab.onChange=function(){if(this.selection && this.selection.index!==s.idx){result={idx:this.selection.index};win.close(2);}};
        go.onClick=function(){
            if(!go.enabled)return;
            s.knockout=ko.value;s.remember=remember.value;s.outline=curves.value;
            result={run:true};win.close(1);
        };
        display();win.center();win.show();return result;
    }

    function firstBoard(){
        var a=doc.artboards,v=a.getActiveArtboardIndex(),exact=-1;
        if(/^(этикетка|label|master|исходник|оригинал)$/.test(key(a[v].name)))return v;
        for(var i=0;i<a.length;i++){
            if(/^(этикетка|label|master|исходник|оригинал)$/.test(key(a[i].name))){exact=i;break;}
        }
        return exact>=0 ? exact : v;
    }
    function run(){
        if(!app.documents.length){alert("Откройте макет в Illustrator и запустите скрипт ещё раз.",TITLE);return;}
        doc=app.activeDocument;
        var old=app.coordinateSystem, choice={idx:firstBoard()},s,jobs,progress,data,done;
        try{
            app.coordinateSystem=CoordinateSystem.DOCUMENTCOORDINATESYSTEM;
            while(choice){
                progress=makeProgress(TITLE,3); lastContext="Анализ макета";
                try{
                    tick(progress,1,"Читаю шапку, краски и текст…");
                    s=scan(choice.idx);
                    tick(progress,2,"Проверяю маски…");
                    if(choice.repaint){
                        s.resultText=choice.message;s.remember=choice.remember;s.outline=choice.outline;
                        if(choice.state)recall(s,choice.state);
                        else note(s,"Проверьте выбор масок. У объектов нет постоянных идентификаторов.");
                        for(var r=0;r<s.jobs.length;r++){
                            var j=s.jobs[r];
                            if(!jobCount(s,j))j.on=false;
                            else if(choice.ok && j.id===choice.repaint.target)j.on=true;
                        }
                    }else if(!choice.reset)try{s.saved=recall(s,retrieve(s));}catch(_){note(s,"Сохранённые отметки недоступны. Сверьте выбор.");}
                    if(doc.documentColorSpace!==DocumentColorSpace.CMYK)note(s,"Документ в RGB. Проверьте преобразование в CMYK.");
                }finally{stopProgress(progress);}
                lastContext="Настройки разбора";
                choice=dialog(s);
                while(choice && choice.testText){
                    try{alert(diagnoseText(s),"Проверка текста");}
                    catch(problem){alert("Проверка прервана.\n"+fmt(problem),TITLE);}
                    choice=dialog(s);
                }
                if(choice && choice.repaint){
                    lastContext="Замена цвета";
                    try{
                        choice.message=repaint(s,choice.repaint);choice.ok=true;
                    }catch(err){
                        alert("Замена остановлена.\n"+fmt(err),TITLE);
                    }
                    try{app.redraw();}catch(_){}
                    continue;
                }
                if(choice && choice.run){
                    jobs=picked(s);
                    if(!jobs.length)return;
                    done=assemble(s,jobs);
                    var lines=["Готово. Новые монтажные области "+done.start+"–"+done.end+"."];
                    for(var k=0;k<jobs.length && k<12;k++)lines.push((done.start+k)+"    "+jobs[k].title);
                    if(s.outline)lines.push("\nВ кривые переведено текстовых рамок этикетки "+(s.outlined||0)+". Шапка и подписи остались текстом.");
                    if(done.created)lines.push("\nДобавлены плашечные образцы ("+done.created+"). Проверьте их названия и условные цвета.");
                    if(s.warnings.length)lines.push("\n"+s.warnings.slice(0,5).join("\n"));
                    lines.push("\nСверьте маски, выворотку и связи. Сохраните результат через «Сохранить как…».");
                    alert(lines.join("\n"),TITLE);return;
                }
            }
        }finally{
            try{app.coordinateSystem=old;}catch(_){}
            restoreLocks();
            for(var i=0;i<tempFiles.length;i++)try{if(tempFiles[i].exists)tempFiles[i].remove();}catch(_){}
        }
    }
    try{run();}
    catch(error){alert("Сборка остановлена.\n"+(lastContext?lastContext+"\n":"")+fmt(error),TITLE);}
}());
