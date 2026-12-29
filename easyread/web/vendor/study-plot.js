var StudyPlot=(()=>{var Rc=Object.defineProperty;var zm=Object.getOwnPropertyDescriptor;var Vm=Object.getOwnPropertyNames;var Gm=Object.prototype.hasOwnProperty;var td=(i,e)=>{for(var t in e)Rc(i,t,{get:e[t],enumerable:!0})},Hm=(i,e,t,n)=>{if(e&&typeof e=="object"||typeof e=="function")for(let s of Vm(e))!Gm.call(i,s)&&s!==t&&Rc(i,s,{get:()=>e[s],enumerable:!(n=zm(e,s))||n.enumerable});return i};var Wm=i=>Hm(Rc({},"__esModule",{value:!0}),i);var KM={};td(KM,{formatValue:()=>bn,isSolid:()=>Mi,liveText:()=>Bo,liveValue:()=>qc,motionNames:()=>xs,motionProblems:()=>Td,motionReferences:()=>Po,mountPlot:()=>Nm,namedColors:()=>lr,parsePlot:()=>Lo,scopeOf:()=>Ei,setLabelMath:()=>wm,solidBounds:()=>Qs,toJs:()=>Wn});var nd=["sum","prod","integral","diff"],lr=["red","orange","yellow","green","teal","blue","purple","pink","gray"],wo=["sphere","box","cylinder","cone","prism"];function Mi(i){return wo.some(e=>e===i.type)}function xs({states:i}){return i.flatMap(({name:e,start:t})=>[...t,null].map((n,s)=>e+"'".repeat(s)))}var Cc=["sin","cos","tan","asin","acos","atan","atan2","sinh","cosh","tanh","exp","ln","log","log2","log10","sqrt","abs","floor","ceil","round","sign","min","max","mod","heaviside"],Hn={pi:Math.PI,e:Math.E},id=["x","y","z","r","theta"],cr=["t","u","v"];var _e=class extends Error{},Xm=["<=",">=","+","-","*","/","^","(",")","[","]","{","}",",","|",":","=","<",">"],Ym=new Map([["\u2264",{kind:"symbol",text:"<="}],["\u2265",{kind:"symbol",text:">="}],["\u2212",{kind:"symbol",text:"-"}],["\xD7",{kind:"symbol",text:"*"}],["\xB7",{kind:"symbol",text:"*"}],["\u03C0",{kind:"name",text:"pi"}],["\u03B8",{kind:"name",text:"theta"}],["\u221A",{kind:"name",text:"sqrt"}]]),qm=/\d+(?:\.\d*)?|\.\d+/y,$m=/[A-Za-z][A-Za-z0-9]*(?:_[A-Za-z0-9_]+)?'{0,2}/y,Zm=/#[0-9a-fA-F]{6}(?![0-9A-Za-z])/y,jm=/"[^"]*"/y;function Ao(i){let e=[],t=0,n=0;for(;t<i.length;){if(/\s/.test(i[t])){t+=1;continue}let s=Jm(i,t,n>0);if(!s)break;Ve(s.token,"{")&&(n+=1),Ve(s.token,"}")&&(n-=1),e.push(s.token),t+=s.length}return e}function Jm(i,e,t){let n=i[e],s=Ym.get(n);if(s)return{token:s,length:1};if(n==="#")return t?Km(i,e):void 0;if(n==='"')return Qm(i,e);let r=Eo(qm,i,e);if(r)return{token:{kind:"number",text:r},length:r.length};let o=Eo($m,i,e);if(o)return{token:{kind:"name",text:o},length:o.length};let a=Xm.find(l=>i.startsWith(l,e));if(a)return{token:{kind:"symbol",text:a},length:a.length};throw new _e(`Unexpected character "${n}"`)}function Km(i,e){let t=Eo(Zm,i,e);return t?{token:{kind:"color",text:t.toLowerCase()},length:t.length}:void 0}function Qm(i,e){let t=Eo(jm,i,e);if(!t)throw new _e("Missing closing quote");return{token:{kind:"string",text:t.slice(1,-1)},length:t.length}}function Eo(i,e,t){return i.lastIndex=t,i.exec(e)?.[0]}function Ve(i,e){return i?.kind==="symbol"&&i.text===e}function eg(i){return i?`but found "${i.text}"`:"at the end of the line"}var wi=class{constructor(e){this.tokens=e}tokens;position=0;get done(){return this.position>=this.tokens.length}peek(){return this.tokens[this.position]}next(){let e=this.peek();if(!e)throw new _e("Unexpected end of line");return this.position+=1,e}at(e){let t=this.peek();return t!==void 0&&t.kind!=="string"&&t.text===e}accept(e){return this.at(e)?(this.position+=1,!0):!1}expect(e){if(!this.accept(e))throw new _e(`Expected "${e}" ${eg(this.peek())}`)}end(){let e=this.peek();if(e)throw new _e(`Unexpected "${e.text}"`)}};var Pc=["point","segment","vector","circle","arc","polygon","label","view","points","area","bars","stems","for","in","step","to","radius","from","at","equal","free","turn","tilt"],tg=["+","-","*","/","^"],sd={"+":[10,11],"-":[10,11],"*":[20,21],"/":[20,21],"^":[40,39]},ng=30;function dr(i=[],e=[]){let t=new Map(Cc.map(n=>[n,ig(n)]));for(let[n,s]of e)t.set(n,{min:s,max:s});return{functions:t,parameters:new Set(i)}}function ig(i){return i==="atan2"||i==="mod"?{min:2,max:2}:i==="min"||i==="max"?{min:2,max:1/0}:{min:1,max:1}}function ys(i){return Object.hasOwn(Hn,i)}function Pn(i){return id.some(e=>e===i)}function fr(i){return Cc.some(e=>e===i)}function hr(i,e){return Pc.includes(i)||!!e.words?.includes(i)}function To(i,e){return{...i,parameters:new Set([...i.parameters,...e]),functions:new Map([...i.functions].filter(([t])=>!e.includes(t)||fr(t)))}}function rd(i,e){return e.functions.has(i)||e.parameters.has(i)||ys(i)||Pn(i)||hr(i,e)||Ro(i)||cr.some(t=>t===i)}function Ro(i){return nd.some(e=>e===i)}function Ic(i,e){return i.flatMap(t=>t.kind==="name"?sg(t.text,e).map(n=>({kind:"name",text:n})):[t])}function sg(i,e){return rd(i,e)||!/^[A-Za-z]+$/.test(i)?[i]:od(i,e)??[i]}function od(i,e){if(i==="")return[];for(let t=i.length;t>0;t-=1){let n=i.slice(0,t);if(!rd(n,e)||hr(n,e))continue;let s=od(i.slice(t),e);if(s)return[n,...s]}}var ur=class{constructor(e,t){this.stream=e;this.context=t}stream;context;absDepth=0;expression(e=0,t=!1){let n=this.prefix();for(;;){let s=this.infix(t);if(!s||s.powers[0]<e)return n;s.explicit&&this.stream.next(),n={kind:"binary",op:s.op,left:n,right:this.expression(s.powers[1])}}}infix(e){let t=this.stream.peek();if(!t)return;let n=t.kind==="symbol"?tg.find(s=>s===t.text):void 0;return n?e&&n!=="^"?void 0:{op:n,explicit:!0,powers:sd[n]}:this.startsImplicitFactor(t,e)?{op:"*",explicit:!1,powers:sd["*"]}:void 0}startsImplicitFactor(e,t){return e.kind==="name"?!hr(e.text,this.context)&&!(t&&this.context.functions.has(e.text)):Ve(e,"(")||Ve(e,"|")&&this.absDepth===0}prefix(){let e=this.stream.peek();if(!e)throw new _e("Expected an expression at the end of the line");if(this.stream.next(),e.kind==="number")return{kind:"number",value:Number(e.text)};if(e.kind==="name")return this.name(e.text);if(Ve(e,"-"))return{kind:"unary",op:"-",arg:this.expression(ng)};if(Ve(e,"("))return this.group();if(Ve(e,"|"))return this.abs();throw new _e(`Unexpected "${e.text}"`)}name(e){if(hr(e,this.context))throw new _e(`Expected an expression before "${e}"`);if(Ro(e)&&this.stream.at("("))return this.bind(e);let t=this.context.functions.get(e);return t?this.application(e,t):{kind:"name",name:e}}application(e,t){let n=this.stream.at("(")?this.parenthesized():[this.bareArgument(e)];if(n.length<t.min||n.length>t.max)throw new _e(rg(e,t));return{kind:"call",name:e,args:n}}bind(e){let t=e==="diff"?1:2,n=e==="diff"?"diff(f(s), s, a)":`${e}(f(k), k, 1, n)`,[s,r,...o]=this.parenthesized();if(r?.kind!=="name"||o.length!==t)throw new _e(`Write ${n}`);return{kind:"bind",op:e,variable:r.name,body:s,args:o}}bareArgument(e){let t=this.stream.peek();if(!(t!==void 0&&(t.kind==="number"||t.kind==="name"&&!hr(t.text,this.context)||Ve(t,"-")||Ve(t,"|"))))throw new _e(`${e} needs an argument, e.g. ${e}(x)`);return this.expression(0,!0)}group(){let[e,...t]=this.listUntilClose();if(t.length>0)throw new _e('Unexpected ","; a point or tuple must stand on its own');return e}parenthesized(){return this.stream.expect("("),this.listUntilClose()}listUntilClose(){let e=this.absDepth;this.absDepth=0;let t=[this.expression()];for(;this.stream.accept(",");)t.push(this.expression());return this.stream.expect(")"),this.absDepth=e,t}abs(){this.absDepth+=1;let e=this.expression();return this.stream.expect("|"),this.absDepth-=1,{kind:"abs",arg:e}}};function rg(i,{min:e,max:t}){let n=e===t?`${e}`:`at least ${e}`;return`${i} takes ${n} argument${t===1?"":"s"}`}function ad(i,e=dr()){let t=new wi(Ic(Ao(i),e)),n=new ur(t,e).expression();return t.end(),n}function lt(i,e={names:new Set,calls:new Set}){if(i.kind==="name"&&e.names.add(i.name),i.kind==="call"&&e.calls.add(i.name),i.kind==="bind"){let t=lt(i.body);t.names.forEach(n=>{n!==i.variable&&e.names.add(n)}),t.calls.forEach(n=>e.calls.add(n));for(let n of i.args)lt(n,e);return e}for(let t of og(i))lt(t,e);return e}function og(i){switch(i.kind){case"unary":case"abs":return[i.arg];case"binary":return[i.left,i.right];case"call":return i.args;case"bind":return[i.body,...i.args];default:return[]}}function Co(i){let e=i.findIndex(n=>Ve(n,"{"));if(e<0)return{body:[...i],attributes:{}};let t=i.findIndex(n=>Ve(n,"}"));if(t<0)throw new _e('Missing "}" after the attributes');if(t!==i.length-1)throw new _e("Attributes in { } must end the line");return{body:i.slice(0,e),attributes:ag(new wi(i.slice(e+1,t)))}}function ag(i){let e={};for(;!i.done;){let t=i.next(),n=t.kind==="name"?t.text:"";if(n==="label")e.label=lg(i);else if(n==="color")e.color=cg(i);else if(n==="dashed")e.dashed=!0;else if(n==="hidden")e.hidden=!0;else if(n==="play")e.play=!0;else if(n==="opacity")e.opacity=hg(i);else throw new _e(`Unknown attribute "${t.text}"; use label, color, dashed, hidden, opacity or play`);i.done||i.expect(",")}return e}function lg(i){i.expect(":");let e=i.next();if(e.kind!=="string")throw new _e('label takes quoted text, e.g. label: "tangent"');return e.text}function cg(i){i.expect(":");let e=i.next();if(e.kind==="color")return`#${e.text.slice(1)}`;let t=lr.find(n=>e.kind==="name"&&n===e.text);if(!t)throw new _e(`Unknown color "${e.text}"; use ${lr.join(", ")} or #rrggbb`);return t}function hg(i){i.expect(":");let e=i.next(),t=e.kind==="number"?Number(e.text):NaN;if(!(t>0&&t<=1))throw new _e("opacity takes a number above 0 and up to 1, e.g. opacity: 0.4");return t}var ug=["=","<","<=",">",">="];function pr(i,e,t){try{return[t()]}catch(n){if(!(n instanceof _e))throw n;return e(i,n.message),[]}}var In=class{constructor(e,t){this.context=t;this.stream=new wi(Ic(e,t)),this.parser=new ur(this.stream,t)}context;stream;parser;expression(){return this.parser.expression()}constant(){let e=this.expression();return on([e],[],this.context),e}name(){let e=this.stream.next();if(e.kind!=="name")throw new _e(`Expected a name but found "${e.text}"`);return e.text}text(){let e=this.stream.next();if(e.kind!=="string")throw new _e(`Expected quoted text but found "${e.text}"`);return e.text}comparison(){let e=this.stream.peek(),t=ug.find(n=>Ve(e,n));if(!t)throw new _e(`Expected "=", "<" or ">" ${e?`but found "${e.text}"`:"at the end of the line"}`);return this.stream.next(),t}tuple(){this.stream.expect("(");let e=[this.expression()];for(;this.stream.accept(",");)e.push(this.expression());if(this.stream.expect(")"),e.length<2||e.length>3)throw new _e("A point needs 2 or 3 coordinates");return e}point(){let e=this.tuple();return on(e,[],this.context),{coords:e}}range(){this.stream.expect("[");let e=this.constant();this.stream.expect(",");let t=this.constant();return this.stream.expect("]"),{min:e,max:t}}domains(e){let t={};if(!this.stream.accept("for"))return t;do{let n=this.name();if(!e.includes(n))throw new _e(`"${n}" is not a variable here; use ${e.join(" or ")}`);if(Object.hasOwn(t,n))throw new _e(`The domain of "${n}" is given twice`);this.stream.expect("in"),t[n]=this.range()}while(this.stream.accept(","));return t}};function on(i,e,t){for(let n of i)for(let s of lt(n).names)if(!(e.includes(s)||t.parameters.has(s)||ys(s)))throw new _e(Pn(s)?`"${s}" cannot be used here`:`Unknown name "${s}"; define it with a line like ${s} = 1`)}function mr(i,e,t){let n=t.definedOn.get(i);if(n===void 0)throw new _e(`"${i}" is a built-in name and cannot be redefined`);if(n!==e)throw new _e(`"${i}" is already defined on line ${n}`)}var ld="motion t, then indented lines such as q = 2, q' = 0, q'' = -9 sin(q)";function dg([i,e]){return i?.kind==="name"&&i.text==="motion"&&(e===void 0||e.kind==="name")}function cd(i){let e=[],t=[],n=null;for(let s of i){if(n&&s.indent>n.head.indent){n.body.push(s);continue}n=null,dg(s.tokens)?t.push(n={head:s,body:[]}):e.push(s)}return{lines:e,motions:t}}var Dc=i=>i.replace(/'+$/,""),Lc=i=>i.length-Dc(i).length,Nc=([i,e])=>i?.kind==="name"&&Ve(e,"=");function Uc({body:i}){let e=new Map;for(let{number:t,tokens:n}of i){if(!Nc(n))continue;let s=Dc(n[0].text),r=e.get(s);r?r.orders.push(Lc(n[0].text)):e.set(s,{name:s,line:t,orders:[Lc(n[0].text)]})}return[...e.values()]}function hd(i,e,t,n){let s=!1,r=(g,b)=>{s=!0,n(g,b)},o=(g,b)=>pr(g,r,b)[0],{head:a,body:l}=i,c=o(a.number,()=>pg(a,e,t)),h=Uc(i);h.length||r(a.number,`This motion has no quantities. Write ${ld}`);for(let{name:g,line:b}of h)o(b,()=>fg(g,b,e));let d=new Map(h.map(({name:g})=>[g,[]])),u=new Map,p=[];for(let g of l){if(!Nc(g.tokens)){p.push(g);continue}o(g.number,()=>{let[{text:b}]=g.tokens,I=Dc(b),C=Lc(b),U=Co(g.tokens),F=d.get(I)??[];if(F.some(L=>L.order===C))throw new _e(`"${b}" is given twice in this motion`);F.push({line:g.number,order:C,value:U.body.slice(2)}),u.set(I,{...u.get(I),...U.attributes})})}if(!c||s)return[];let m=new Map(h.map(({name:g,orders:b})=>[g,Math.max(...b)])),y=h.flatMap(({name:g})=>Array.from({length:m.get(g)??0},(b,I)=>g+"'".repeat(I))),x=h.map(({name:g})=>g+"'".repeat(m.get(g)??0)),f=mg(To(e,[c.variable,...y]),x),_=g=>{let b=ud(g,f,y,c.variable),I=b.expression();return b.stream.end(),gg(I,f,x)},E=h.flatMap(({name:g,line:b})=>{let I=d.get(g)??[],C=m.get(g)??0,U=z=>I.find(W=>W.order===z),F=U(C);if(C===0||!F)return r(b,`"${g}" has no rule. Add ${g}' = \u2026 (how fast it changes) or ${g}'' = \u2026 (how fast ${g}' changes)`),[];let L=Array.from({length:C},(z,W)=>{let O=U(W),Y=g+"'".repeat(W);if(!O){r(F.line,`Give ${Y} at the start, e.g. ${Y} = 0`);return}return o(O.line,()=>{let B=new In(O.value,e),q=B.expression();return B.stream.end(),on([q],[],e),q})}),k=o(F.line,()=>_(F.value));return k&&L.every(z=>z!==void 0)?[{line:b,name:g,start:L,rule:k,attributes:u.get(g)??{}}]:[]}),M=[],T=[];for(let{number:g,tokens:b}of p)o(g,()=>{if(b[0].text==="when")M.push(yg(g,b.slice(1),_,f,y,h,c.variable));else if(b[0].text==="keep")T.push({line:g,value:_(b.slice(1))});else throw new _e(`Inside a motion write q = \u2026, q' = \u2026, q'' = \u2026, when \u2026 then \u2026 or keep \u2026, not "${b[0].text}"`)});if(s)return[];let w=[a.text,...l.map(g=>"  "+g.text)].join(`
`);return[{line:a.number,source:w,attributes:{},type:"motion",variable:c.variable,range:c.range,states:E,events:M,keeps:T}]}function Po(i){let e=new Set([i.variable,...i.states.flatMap(({name:r,start:o})=>o.map((a,l)=>r+"'".repeat(l)))]),t=[...i.states.map(r=>r.rule),...i.keeps.map(r=>r.value),...i.events.flatMap(r=>[r.left,r.right,...r.changes.map(o=>o.value)])],n=[...i.states.flatMap(r=>r.start),i.range.min,i.range.max],s=(r,o)=>r.flatMap(a=>{let{names:l,calls:c}=lt(a);return[...[...l].filter(h=>!o.has(h)),...c]});return[...new Set([...s(t,e),...s(n,new Set)])]}function fg(i,e,t){if(Pn(i))throw new _e(`"${i}" is an axis of the plots; give this quantity another name, e.g. p${i[0]}`);mr(i,e,t)}function pg(i,e,t){let n=new In(i.tokens.slice(1),e);if(n.stream.done)throw new _e(`Name the clock of this motion: ${ld}`);let s=n.name();if(Pn(s)||e.functions.has(s))throw new _e(`"${s}" cannot be the clock of a motion; use t`);let r=n.stream.accept("in")?n.range():void 0;n.stream.end();let o=t.find(l=>l.type==="parameter"&&l.name===s),a=r??(o?.type==="parameter"?o.range:void 0);if(!a)throw new _e(`How long does it run? Give ${s} a slider (${s} = 0 in [0, 10] { play }) or write motion ${s} in [0, 10]`);return{variable:s,range:a}}function mg(i,e){return{...i,functions:new Map([...i.functions].filter(([t])=>!e.includes(t)))}}function ud(i,e,t,n){let s=[];for(let r=0;r<i.length;r++)s.push(i[r]),i[r].kind==="name"&&t.includes(i[r].text)&&Ve(i[r+1],"(")&&i[r+2]?.text===n&&Ve(i[r+3],")")&&(r+=3);return new In(s,e)}function gg(i,e,t){let n=[...lt(i).names].find(s=>t.includes(s));if(n)throw new _e(`${n} is what the rule gives, so it cannot be used inside the motion; write out what it equals`);return on([i],[],e),i}function xg(i){let e=[[]],t=0;for(let n of i)(Ve(n,"(")||Ve(n,"["))&&(t+=1),(Ve(n,")")||Ve(n,"]"))&&(t-=1),t===0&&Ve(n,",")?e.push([]):e[e.length-1].push(n);return e}function yg(i,e,t,n,s,r,o){let a="when q < 0 then q' = -0.8 q'",l=e.findIndex(y=>y.kind==="name"&&y.text==="then");if(l<1)throw new _e(`Say what happens then, e.g. ${a}, or \u2026 then stop`);let c=ud(e.slice(0,l),n,s,o),h=c.expression(),d=c.comparison(),u=c.expression();if(c.stream.end(),d==="=")throw new _e(`when needs < or >, the side on which something happens, e.g. ${a}`);on([h,u],[],n);let p=[],m=[];for(let y of xg(e.slice(l+1))){let[x,f]=y;if(x?.text==="stop"&&!Ve(f,"=")){if(y.length>2)throw new _e("Write then stop, or then stop q");if(f&&!r.some(({name:_})=>_===f.text))throw new _e(`"${f.text}" is not a quantity of this motion`);m.push(...f?[f.text]:r.map(({name:_})=>_))}else{if(!Nc(y))throw new _e(`After then write new values or stop, e.g. ${a}`);if(!s.includes(x.text))throw new _e(`"${x.text}" cannot be set here; this motion can set ${s.join(", ")}`);p.push({name:x.text,value:t(y.slice(2))})}}return{line:i,left:h,right:u,comparison:d,changes:p,rest:m}}var _g=["point","segment","vector","circle","arc","polygon","label","view","points","area","bars","stems"],gr=["x","y","z"];function Lo(i){let e=[],t=(u,p)=>e.push({line:u,message:p}),{lines:n,motions:s}=cd(bg(i,t)),r=Sg(n,s),o=n.flatMap(u=>pr(u.number,t,()=>wg(u,r))),a=s.flatMap(u=>hd(u,r,o,t)),l=[...o,...a].sort((u,p)=>u.line-p.line),c=Gg(l,t),h=c.some(Hg)?3:2,d=Xg(c,h,t);return e.sort((u,p)=>u.line-p.line),{dimension:h,statements:d,errors:e}}function Oc(i){let e=new Map(i.filter(fd).flatMap(a=>Do(a).map(l=>[l,a]))),t=new Set,n=[],s=[],r=new Set,o=a=>{if(!t.has(a)){if(n.includes(a)){n.slice(n.indexOf(a)).forEach(l=>r.add(l));return}n.push(a);for(let l of vg(a)){let c=e.get(l);c&&o(c)}n.pop(),t.add(a),r.has(a)||s.push(a)}};return e.forEach(o),{ordered:s,cyclic:[...r]}}function fd(i){return i.type==="parameter"||i.type==="function"||i.type==="motion"}function Do(i){return i.type==="motion"?xs(i):[i.name]}function vg(i){if(i.type==="motion")return Po(i);if(i.type==="parameter"){let{names:n,calls:s}=lt(i.value);return[...n,...s]}let{names:e,calls:t}=lt(i.body);return[...[...e].filter(n=>!i.params.includes(n)),...t]}function bg(i,e){return i.split(/\r?\n/).flatMap((t,n)=>pr(n+1,e,()=>({number:n+1,indent:t.length-t.trimStart().length,text:t.trim(),tokens:Ao(t)}))).filter(t=>t.tokens.length>0)}function Sg(i,e){let t=[],n=[],s=new Map;for(let{number:r,tokens:o}of i){let a=pd(o),l=a?.name??Mg(o);l===void 0||s.has(l)||(s.set(l,r),a?n.push([l,a.params.length]):t.push(l))}for(let{name:r,orders:o,line:a}of e.flatMap(Uc))if(!(!No(r)||s.has(r))){s.set(r,a);for(let l=0;l<=Math.max(1,...o);l++)n.push([r+"'".repeat(l),1])}return{...dr(t,n),definedOn:s}}function No(i){return!i.includes("'")&&!Pn(i)&&!ys(i)&&!fr(i)&&!Ro(i)&&!Pc.includes(i)}function Mg([i,e]){return i?.kind==="name"&&Ve(e,"=")&&No(i.text)?i.text:void 0}function pd(i){let[e,t]=i;if(e?.kind!=="name"||!No(e.text)||!Ve(t,"("))return;let n=[],s=2;for(;;){let r=i[s],o=i[s+1];if(r?.kind!=="name")return;if(n.push(r.text),s+=2,Ve(o,")"))break;if(!Ve(o,","))return}return Ve(i[s],"=")?{name:e.text,params:n,length:s+1}:void 0}function wg(i,e){let{body:t,attributes:n}=Co(i.tokens),s={line:i.number,source:i.text,attributes:n,...Eg(t,e,i.number)};if(n.opacity!==void 0&&!Mi(s))throw new _e(`opacity belongs to solids: ${wo.join(", ")}`);return s}function Eg(i,e,t){let[n]=i;if(!n)throw new _e('Expected a statement before "{"');if(n.kind==="name"&&n.text.includes("'")&&Ve(i[1],"="))throw new _e(`"${n.text}" is a rate; it belongs under a motion line (motion t, then indented lines q = \u2026, q' = \u2026)`);let s=_g.find(l=>n.kind==="name"&&n.text===l);if(s)return Fg(s,new In(i.slice(1),e));let r=pd(i);if(r)return Ig(r,i.slice(r.length),e,t);let o=wo.find(l=>n.kind==="name"&&n.text===l);if(o&&Ve(i[1],"("))return kg(o,i.slice(1),e);let a=new In(i,e);return Lg(i)?Dg(a):Ag(a,e,t)}function Ag(i,e,t){let n=i.expression(),s=i.comparison(),r=i.expression(),o=n.kind==="name"&&s==="="?n.name:void 0,a=gr.find(l=>l===o);if(o===void 0||a&&lt(r).names.has(a))return Pg(i,n,r,s);if(a)return Tg(i,a,r);if(o==="r")return Rg(i,r);if(Pn(o))throw new _e(`"${o}" is a reserved variable and cannot be a parameter`);return Cg(i,o,r,e,t)}function Tg(i,e,t){let n=gr.filter(r=>r!==e);on([t],n,i.context);let s=i.domains(n);return i.stream.end(),{type:"explicit",axis:e,body:t,domains:s}}function Rg(i,e){on([e],["theta"],i.context);let t=i.domains(["theta"]);return i.stream.end(),{type:"polar",body:e,domains:t}}function Cg(i,e,t,n,s){mr(e,s,n);let r=[...lt(t).names].find(Pn);if(r)throw new _e(`"${e}" depends on ${r}; write ${e}(${r}) = ... to define a function`);on([t],[],n);let o=i.stream.accept("in")?i.range():void 0,a=i.stream.accept("step")?i.constant():void 0;return i.stream.end(),{type:"parameter",name:e,value:t,...o?{range:o}:{},...a?{step:a}:{}}}function Pg(i,e,t,n){on([e,t],gr,i.context);let s=new Set([...lt(e).names,...lt(t).names]);if(!gr.some(r=>s.has(r)))throw new _e("Nothing to plot: the equation does not use x, y or z");return i.stream.end(),{type:"implicit",left:e,right:t,comparison:n,dimension:s.has("z")?3:2}}function Ig({name:i,params:e},t,n,s){mr(i,s,n);let r=e.find(c=>!Pn(c)&&!No(c));if(r)throw new _e(`"${r}" cannot be a function parameter`);if(new Set(e).size!==e.length)throw new _e(`The parameters of ${i} must be different names`);let o=new In(t,To(n,e)),a=o.expression();on([a],e,o.context);let l=o.domains(e);return o.stream.end(),{type:"function",name:i,params:e,body:a,plotted:e.length===1&&e[0]==="x",domains:l}}function Lg(i){if(!Ve(i[0],"("))return!1;let e=0,t=!1;for(let[n,s]of i.entries())if((Ve(s,"(")||Ve(s,"["))&&(e+=1),(Ve(s,")")||Ve(s,"]"))&&(e-=1),Ve(s,",")&&e===1&&(t=!0),e===0){let r=i[n+1];return t&&(r===void 0||r.kind==="name"&&r.text==="for")}return!1}function Dg(i){let e=i.tuple(),t=Ng(e,i.context);if(t.length===0)return i.stream.end(),{type:"point",point:{coords:e}};if(t.length>2)throw new _e(`A parametric plot takes one or two variables, not ${t.join(", ")}`);if(t.length===2&&e.length===2)throw new _e(`A parametric surface in ${t.join(" and ")} needs three components`);let n=i.domains(t);return i.stream.end(),{type:"parametric",components:e,variables:t,domains:n}}function Ng(i,e){return[...new Set(i.flatMap(n=>[...lt(n).names]))].filter(n=>!e.parameters.has(n)&&!ys(n)).sort(Ug)}function Ug(i,e){let t=n=>{let s=cr.findIndex(r=>r===n);return s<0?cr.length:s};return t(i)-t(e)||i.localeCompare(e)}function Fg(i,e){let t=Og(i,e);return e.stream.end(),t}function Og(i,e){switch(i){case"point":return{type:"point",point:e.point()};case"segment":{let t=e.point();e.stream.expect("to");let n=e.point();return Io([t,n]),{type:"segment",from:t,to:n}}case"vector":{let t=e.point();if(!e.stream.accept("to"))return{type:"vector",from:zg(t),to:t};let n=e.point();return Io([t,n]),{type:"vector",from:t,to:n}}case"circle":{let t=e.point();return e.stream.expect("radius"),{type:"circle",center:t,radius:e.constant()}}case"arc":{let t=e.point();e.stream.expect("radius");let n=e.constant();e.stream.expect("from");let s=e.constant();return e.stream.expect("to"),{type:"arc",center:t,radius:n,from:s,to:e.constant()}}case"polygon":{let t=[e.point()];for(;!e.stream.done;)t.push(e.point());if(t.length<3)throw new _e("A polygon needs at least 3 points");return Io(t),{type:"polygon",points:t}}case"label":{let t=e.text();return e.stream.expect("at"),{type:"label",text:t,at:e.point()}}case"points":{let t=[e.point()];for(;!e.stream.done;)t.push(e.point());return Io(t),{type:"points",points:t}}case"area":{let t=Fc(e),n=e.stream.accept("to")?Fc(e):void 0;return{type:"area",body:t,...n?{base:n}:{},domain:dd(e,"area f(x) for x in [0, 2]")}}case"bars":case"stems":{let t=Fc(e),n=dd(e,`${i} f(x) for x in [0, 4] step 1`),s=e.stream.accept("step")?e.constant():{kind:"number",value:1};return{type:"bars",body:t,domain:n,step:s,stems:i==="stems"}}case"view":return Vg(e)}}var Bg={sphere:"sphere (0, 0, 1) radius 0.3",box:"box (0, 0, 1) size (2, 1, 0.5) rotate pi/6 about (0, 1, 0)",cylinder:"cylinder (0, 0, 0) to (0, 0, 2) radius 0.3",cone:"cone (0, 0, 0) to (0, 0, 2) radius 0.3",prism:"prism (0, 0, 0) (3, 0, 0) (3, 0, 2) by (0, 1, 0)"};function kg(i,e,t){let n=new In(e,{...t,words:["size","rotate","about","by"]}),s=`, e.g. ${Bg[i]}`,r=()=>{let c=n.point();if(c.coords.length!==3)throw new _e(`A ${i} stands in space and needs 3 coordinates${s}`);return c},o=c=>{if(!n.stream.accept(c))throw new _e(`A ${i} needs "${c}"${s}`)},l=(()=>{let c=r();switch(i){case"sphere":return o("radius"),{type:"sphere",center:c,radius:n.constant()};case"box":{o("size");let h=r();if(!n.stream.accept("rotate"))return{type:"box",center:c,size:h};let d=n.constant();return o("about"),{type:"box",center:c,size:h,turn:{angle:d,axis:r()}}}case"cylinder":case"cone":{o("to");let h=r();return o("radius"),{type:i,from:c,to:h,radius:n.constant()}}case"prism":{let h=[c];for(;Ve(n.stream.peek(),"(");)h.push(r());if(h.length<3)throw new _e(`A prism needs at least 3 points${s}`);return o("by"),{type:"prism",points:h,by:r()}}}})();return n.stream.end(),l}function Fc(i){let e=i.expression();return on([e],["x"],i.context),e}function dd(i,e){let{x:t}=i.domains(["x"]);if(!t)throw i.stream.done||i.stream.end(),new _e(`Give the range of x, e.g. ${e}`);return t}function Io(i){if(new Set(i.map(e=>e.coords.length)).size>1)throw new _e("Points in one statement must all have 2 or all have 3 coordinates")}function zg(i){return{coords:i.coords.map(()=>({kind:"number",value:0}))}}function Vg(i){let e={},t={type:"view",ranges:e,names:{}};do{let n=i.name();if(n==="equal"||n==="free"){t.fit=n;continue}if(n==="turn"||n==="tilt"){t[n]=i.constant();continue}let s=gr.find(r=>r===n);if(!s)throw new _e(`view takes x, y or z ranges, equal, free, turn or tilt, not "${n}"`);if(e[s])throw new _e(`view sets ${s} twice`);i.stream.peek()?.kind!=="string"&&(e[s]=i.range()),i.stream.peek()?.kind==="string"&&(t.names[s]=i.text()),i.stream.accept(",")}while(!i.stream.done);return t}function Gg(i,e){let t=new Set(Oc(i).cyclic);for(let n of t)fd(n)&&e(n.line,`"${Do(n)[0]}" is defined in terms of itself`);return i.filter(n=>!t.has(n))}function Hg(i){switch(i.type){case"explicit":return i.axis==="z"||lt(i.body).names.has("z");case"implicit":return i.dimension===3;case"parametric":return i.components.length===3;case"view":return i.ranges.z!==void 0;case"sphere":case"box":case"cylinder":case"cone":case"prism":return!0;default:return Wg(i).some(e=>e.coords.length===3)}}function Wg(i){switch(i.type){case"point":return[i.point];case"segment":case"vector":return[i.from,i.to];case"circle":case"arc":return[i.center];case"points":case"polygon":return i.points;case"label":return[i.at];default:return[]}}function Xg(i,e,t){return i.flatMap(n=>e===3&&(n.type==="area"||n.type==="bars")?(t(n.line,"area, bars and stems are only available in 2D plots"),[]):n.type!=="implicit"?[n]:e===3&&n.comparison!=="="?(t(n.line,"Shaded regions are only available in 2D plots"),[]):[{...n,dimension:e}])}var Yc={};td(Yc,{derivative:()=>Ed,evenPowerRoot:()=>Xc,scopeOf:()=>Ei,toGlsl:()=>_d,toJs:()=>Wn});var Yg=64;function yn(i,e,t=0){if(i.kind!=="call"||fr(i.name)||!Object.hasOwn(e,i.name))return Fo(i,o=>yn(o,e,t));let{params:n,body:s}=e[i.name];if(n.length!==i.args.length||t>=Yg)return{kind:"number",value:NaN};let r=new Map(n.map((o,a)=>[o,yn(i.args[a],e,t)]));return yn(Uo(s,r),e,t+1)}function Uo(i,e){if(i.kind==="name")return e.get(i.name)??i;if(i.kind==="bind"){let t=`${i.variable}~`,n=Uo(i.body,new Map([...e,[i.variable,{kind:"name",name:t}]]));return{...i,variable:t,body:n,args:i.args.map(s=>Uo(s,e))}}return Fo(i,t=>Uo(t,e))}function Fo(i,e){switch(i.kind){case"unary":return{...i,arg:e(i.arg)};case"abs":return{...i,arg:e(i.arg)};case"binary":return{...i,left:e(i.left),right:e(i.right)};case"call":return{...i,args:i.args.map(e)};case"bind":return{...i,body:e(i.body),args:i.args.map(e)};default:return i}}var qg=new Map([["sin","Math.sin"],["cos","Math.cos"],["tan","Math.tan"],["asin","Math.asin"],["acos","Math.acos"],["atan","Math.atan"],["atan2","Math.atan2"],["sinh","Math.sinh"],["cosh","Math.cosh"],["tanh","Math.tanh"],["exp","Math.exp"],["ln","Math.log"],["log","Math.log10"],["log2","Math.log2"],["log10","Math.log10"],["sqrt","Math.sqrt"],["abs","Math.abs"],["floor","Math.floor"],["ceil","Math.ceil"],["round","Math.round"],["sign","Math.sign"],["min","Math.min"],["max","Math.max"],["mod","mod"],["heaviside","bind.heaviside"]]);function $g(i,e){return i-e*Math.floor(i/e)}var Zg=2e3,Bc=[0,.5384693101056831,.906179845938664],md=[.5688888888888889,.47862867049936647,.23692688505618908],gd=24;function xd(i,e,t,n){let s=Math.ceil(i-1e-9),r=Math.floor(e+1e-9);if(!Number.isFinite(s)||!Number.isFinite(r)||r-s>=Zg)return NaN;let o=t;for(let a=s;a<=r;a++)o=n(o,a);return o}var jg={heaviside:i=>i<0?0:i>0?1:i===0?.5:NaN,sum:(i,e,t)=>xd(e,t,0,(n,s)=>n+i(s)),prod:(i,e,t)=>xd(e,t,1,(n,s)=>n*i(s)),integral(i,e,t){if(e===t)return 0;if(!Number.isFinite(e)||!Number.isFinite(t))return NaN;let n=(t-e)/gd/2,s=0;for(let r=0;r<gd;r++){let o=e+n*(2*r+1);s+=md[0]*i(o);for(let a=1;a<Bc.length;a++)s+=md[a]*(i(o-n*Bc[a])+i(o+n*Bc[a]))}return s*n},diff(i,e){let t=1e-4*Math.max(1,Math.abs(e));return(8*(i(e+t)-i(e-t))-(i(e+2*t)-i(e-2*t)))/(12*t)}};function Wn(i,e,t){let n=Object.assign(Object.create(null),t.parameters),s=e.map((a,l)=>`v${l}`),r=kc(yn(i,t.functions),new Map(e.map((a,l)=>[a,s[l]])),t.motions??{}),o=new Function("p","mod","bind","motion",`return (${s.join(", ")}) => ${r};`);return{variables:e,evaluate:o(n,$g,jg,t.motions??{}),update:a=>{Object.assign(n,a)}}}function kc(i,e,t){let n=s=>kc(s,e,t);switch(i.kind){case"number":return String(i.value);case"name":return e.get(i.name)??Jg(i.name)??`p[${JSON.stringify(i.name)}]`;case"unary":return`(- ${n(i.arg)})`;case"abs":return`Math.abs(${n(i.arg)})`;case"binary":{let s=n(i.left),r=n(i.right);return i.op==="^"?`Math.pow(${s}, ${r})`:`(${s} ${i.op} ${r})`}case"bind":{let s=`b${e.size}`,r=kc(i.body,new Map([...e,[i.variable,s]]),t);return`bind.${i.op}(${s} => ${r}, ${i.args.map(n).join(", ")})`}case"call":{let s=qg.get(i.name);return s?`${s}(${i.args.map(n).join(", ")})`:Object.hasOwn(t,i.name)?`motion[${JSON.stringify(i.name)}].value(p, ${n(i.args[0])})`:"NaN"}}}function Jg(i){return Object.hasOwn(Hn,i)?String(Hn[i]):void 0}var yd=64,Kg={ipow:`float ipow(float b, int n) {
  float r = 1.0;
  for (int i = 0; i < ${yd}; i++) {
    if (i >= abs(n)) break;
    r *= b;
  }
  return n < 0 ? 1.0 / r : r;
}`,spow:`float spow(float b, float e) {
  if (b >= 0.0 || e != floor(e)) return pow(b, e);
  float r = pow(-b, e);
  return mod(e, 2.0) == 0.0 ? r : -r;
}`},Qg=["sin","cos","tan","asin","acos","atan","sinh","cosh","tanh","exp","log2","sqrt","abs","floor","ceil","sign","mod"],e0=new Map([["ln","log"],["atan2","atan"]]);function _d(i,e,t){let n={variables:new Set(e),parameters:t.parameters,uniforms:{},helpers:new Set},s=oi(yn(i,t.functions),n),r=["ipow","spow"].filter(o=>n.helpers.has(o)).map(o=>Kg[o]).join(`
`);return{code:s,uniforms:n.uniforms,prelude:r}}function oi(i,e){switch(i.kind){case"number":return zc(i.value);case"name":return t0(i.name,e);case"unary":return`(-${oi(i.arg,e)})`;case"abs":return`abs(${oi(i.arg,e)})`;case"binary":return i.op==="^"?n0(i.left,i.right,e):`(${oi(i.left,e)} ${i.op} ${oi(i.right,e)})`;case"call":return s0(i.name,i.args.map(t=>oi(t,e)));case"bind":return"(0.0 / 0.0)"}}function t0(i,e){if(e.variables.has(i))return i;if(Object.hasOwn(Hn,i))return zc(Hn[i]);let t=`u_${i}`;return e.uniforms[t]=Object.hasOwn(e.parameters,i)?e.parameters[i]:NaN,t}function n0(i,e,t){let n=i0(e);return n!==void 0&&Math.abs(n)<=yd?(t.helpers.add("ipow"),`ipow(${oi(i,t)}, ${n})`):(t.helpers.add("spow"),`spow(${oi(i,t)}, ${oi(e,t)})`)}function i0(i){if(i.kind==="number")return Number.isInteger(i.value)?i.value:void 0;if(i.kind==="unary"&&i.arg.kind==="number"&&Number.isInteger(i.arg.value))return-i.arg.value}function s0(i,e){if(Qg.includes(i))return`${i}(${e.join(", ")})`;let t=e0.get(i);return t?`${t}(${e.join(", ")})`:i==="log"||i==="log10"?`(log(${e[0]}) / log(10.0))`:i==="heaviside"?`(0.5 + 0.5 * sign(${e[0]}))`:i==="round"?`floor(${e[0]} + 0.5)`:i==="min"||i==="max"?e.reduce((n,s)=>`${i}(${n}, ${s})`):"(0.0 / 0.0)"}function zc(i){if(Number.isNaN(i))return"(0.0 / 0.0)";if(i<0||Object.is(i,-0))return`(-${zc(-i)})`;if(i===1/0)return"(1.0 / 0.0)";let e=String(i);return/[.e]/.test(e)?e:`${e}.0`}var r0=[0,.2,.3,.8,.8888888888888888,1,1],o0=[[],[1/5],[3/40,9/40],[44/45,-56/15,32/9],[19372/6561,-25360/2187,64448/6561,-212/729],[9017/3168,-355/33,46732/5247,49/176,-5103/18656],[35/384,0,500/1113,125/192,-2187/6784,11/84]],a0=[71/57600,0,-71/16695,71/1920,-17253/339200,22/525,-1/40],l0=[-12715105075/11282082432,0,87487479700/32700410799,-10690763975/1880347072,701980252875/199316789632,-1453857185/822651844,69997945/29380423];function Gc(i,e,t,n){let s=1-t;for(let r=0;r<e;r++)n[r]=i[r]+t*(i[e+r]+s*(i[2*e+r]+t*(i[3*e+r]+s*i[4*e+r])))}var Vc=class{constructor(e,t,n){this.system=e;this.from=t;this.to=n;this.end=t,this.y=new Float64Array(e.size)}system;from;to;segments=[];breaks=[];end;failure=null;last=0;y;read(e,t,n){let s=.02*(this.to-this.from);if(!this.segments.length||!(n>=this.from-s)||n>this.end+(this.failure?0:s))return NaN;let r=this.segmentAt(n),{offset:o,order:a}=this.system.quantities[e];return Gc(r.terms,this.system.size,(n-r.start)/r.step,this.y),t<a?this.y[o+t]:r.resting[e]?0:this.system.rule(e,n,this.y)}segmentAt(e){let{segments:t}=this,n=o=>t[o].start<=e&&(o+1===t.length||e<t[o+1].start);if(this.last<t.length&&n(this.last))return t[this.last];let s=0,r=t.length-1;for(;s<r;){let o=s+r+1>>1;t[o].start<=e?s=o:r=o-1}return this.last=s,t[s]}};function vd(i,e,t,n){let{size:s,quantities:r,events:o}=i,a=new Vc(i,t,n),l=n-t,c=W=>(a.failure=W,a),h=Float64Array.from(e),d=t,u=r.map(()=>!1),p=(W,O,Y)=>{r.forEach(({offset:B,order:q},ae)=>{if(u[ae]){Y[B]=0,q===2&&(Y[B+1]=0);return}let Q=i.rule(ae,W,O);q===2?(Y[B]=O[B+1],Y[B+1]=Q):Y[B]=Q})},m=W=>W.every(Number.isFinite),y=Array.from({length:7},()=>new Float64Array(s)),x=new Float64Array(s),f=new Float64Array(s),_=new Float64Array(s),E=new Float64Array(s),M=Float64Array.from(h,Math.abs);if(p(d,h,y[0]),!(l>0)||!m(h)||!m(y[0]))return c({kind:"start"});let T=o.map(()=>!0),w=o.map(()=>({at:-1/0,close:0})),g=0,b=W=>{let O=1e-6*l;_.set(h);for(let Y=0;Y<2;Y++){p(d+Y*O,_,E);for(let B=0;B<s;B++)_[B]+=O*E[B]}return W.guard(d+2*O,_)},I=W=>{let{offset:O,order:Y}=r[W];Y===2&&(h[O+1]=0),u=u.map((B,q)=>B||q===W)},C=W=>r.findIndex(({offset:O,order:Y})=>W>=O&&W<O+Y),U=W=>{let O=u,Y=Float64Array.from(h);for(let{offset:B}of W.changes){let q=C(B),{order:ae,offset:Q}=r[q];(ae===1||B===Q+1&&Math.abs(h[B])<=.01*M[B])&&I(q)}b(W)>=W.guard(d,h)||(u=O,h.set(Y))},F=W=>{let O=o[W],Y=O.changes.map(q=>q.value(d,h));O.changes.forEach(({offset:q},ae)=>{h[q]=Y[ae];let Q=C(q);u[Q]&&(u=u.map((Te,$)=>Te&&$!==Q))}),O.rest.forEach(I);let B=w[W];return B.close=d-B.at<1e-4*l?B.close+1:0,B.at=d,a.breaks[a.breaks.length-1]!==d&&a.breaks.push(d),T[W]=B.close<3&&b(O)>0,T[W]||U(O),g+=1,m(h)};for(let[W,O]of o.entries()){let Y=O.guard(d,h);if(T[W]=Y>0||Y===0&&b(O)>0,Y===0&&!T[W]&&!F(W))return c({kind:"infinite",at:d})}g&&p(d,h,y[0]);let L=l/100,k=l*1e-12,z=L/10;for(let W=0;d<n;W++){if(W>=4e4)return c({kind:"steps",at:d});z=Math.min(z,L);let O=d+z>=n-k;O&&(z=n-d);for(let Q=1;Q<7;Q++){for(let Te=0;Te<s;Te++){let $=0;for(let se=0;se<Q;se++)$+=o0[Q][se]*y[se][Te];f[Te]=h[Te]+z*$}p(d+r0[Q]*z,f,y[Q])}x.set(f);let Y=0;for(let Q=0;Q<s;Q++){let Te=0;for(let xe=0;xe<7;xe++)Te+=a0[xe]*y[xe][Q];let $=1e-8*Math.max(M[Q],Math.abs(x[Q]),Math.abs(z*y[0][Q])),se=Math.abs(z*Te);(se>0||Number.isNaN(se))&&(Y=Math.max(Y,$>0?se/$:1/0)),Number.isNaN(se)&&(Y=1/0)}if(Y>1&&z>k){z=Math.max(k,z*(Number.isFinite(Y)?Math.max(.2,.9*Y**-.2):.1));continue}if(!m(x)||!m(y[6]))return c({kind:"infinite",at:d});let B=new Float64Array(5*s);for(let Q=0;Q<s;Q++){let Te=x[Q]-h[Q],$=z*y[0][Q]-Te,se=0;for(let xe=0;xe<7;xe++)se+=l0[xe]*y[xe][Q];B[Q]=h[Q],B[s+Q]=Te,B[2*s+Q]=$,B[3*s+Q]=Te-z*y[6][Q]-$,B[4*s+Q]=z*se}a.segments.push({start:d,step:z,terms:B,resting:u});let q=c0(o,T,B,s,d,z),ae=q?q.part*z:z;q&&Gc(B,s,q.part,x),d=!q&&O?n:d+ae,h=Float64Array.from(x);for(let Q=0;Q<s;Q++)M[Q]=Math.max(M[Q],Math.abs(h[Q]));if(a.end=d,q){if(g>=5e3)return c({kind:"events",at:d});if(q.part===0&&a.segments.pop(),!F(q.index))return c({kind:"infinite",at:d});if(p(d,h,y[0]),!m(y[0]))return c({kind:"infinite",at:d})}else y[0].set(y[6]);z*=Y>0?Math.min(5,Math.max(.2,.9*Y**-.2)):5}return a.breaks[a.breaks.length-1]===n&&a.segments.length&&a.breaks.pop(),a}function c0(i,e,t,n,s,r){if(!i.length)return null;let o=new Float64Array(n),a=(c,h)=>(Gc(t,n,h,o),c.guard(s+h*r,o)),l=null;return i.forEach((c,h)=>{let d=0;for(let u=1;u<=8;u++){let p=u/8;if(l&&d>=l.part)return;let m=a(c,p);if(!e[h])m>0&&(e[h]=!0);else if(m<0){let y=d,x=p;for(let f=0;f<50&&x-y>1e-15;f++){let _=(y+x)/2;a(c,_)>=0?y=_:x=_}(!l||y<l.part)&&(l={index:h,part:y});return}d=p}}),l}var h0=4,u0=64,Hc=class{constructor(e,t,n,s){this.motion=e;this.uses=n;this.key=s;let r=(u,p)=>{let m=Wn(u,p,t);return this.compiled.push(m),m},o=Sd(e),a=u=>r(u,[e.variable,...o]),l=u=>(p,m)=>u.evaluate(p,...m),c=e.states.map(({rule:u})=>l(a(u))),h=u=>e.states.findIndex(p=>p.name===u),d=0;this.system={size:o.length,quantities:e.states.map(({start:u})=>({offset:(d+=u.length)-u.length,order:u.length})),rule:(u,p,m)=>c[u](p,m),events:e.events.map(({left:u,right:p,comparison:m,changes:y,rest:x})=>{let f=l(a(u)),_=l(a(p)),E=m.startsWith("<")?1:-1;return{guard:(M,T)=>E*(f(M,T)-_(M,T)),changes:y.map(({name:M,value:T})=>({offset:o.indexOf(M),value:l(a(T))})),rest:x.map(h)}})},this.start=e.states.flatMap(({start:u})=>u.map(p=>r(p,[]))),this.range=[r(e.range.min,[]),r(e.range.max,[])],this.keeps=e.keeps.map(({value:u})=>({value:a(u),terms:Oo(u).map(a)}))}motion;uses;key;compiled=[];system;start;range;keeps;solved=[];loaded=null;solution(e){let t=this.uses.map(o=>e[o]),n=this.solved.findIndex(o=>o.values.every((a,l)=>Object.is(a,t[l]))),[s]=n<0?[]:this.solved.splice(n,1),r=s??{values:t,solution:this.solve(e)};return this.solved.unshift(r),this.solved.length=Math.min(this.solved.length,h0),r.solution}functions(){let e={};return this.motion.states.forEach(({name:t,start:n},s)=>{for(let r=0;r<=n.length;r++)e[t+"'".repeat(r)]={uses:this.uses,key:this.key,value:(o,a)=>this.solution(o).read(s,r,a)}}),e}kept(e,t){let n=this.solution(e);this.load({...e});let s=t.map(r=>[r,...this.motion.states.flatMap(({start:o},a)=>o.map((l,c)=>n.read(a,c,r)))]);return this.keeps.map(({value:r,terms:o})=>({values:s.map(a=>r.evaluate(...a)),scale:Math.max(...s.flatMap(a=>o.map(l=>Math.abs(l.evaluate(...a)))))}))}load(e){if(this.loaded!==e){this.loaded=e;for(let t of this.compiled)t.update(e)}}solve(e){let t={...e},{system:n}=this;return this.load(t),vd({...n,rule:(s,r,o)=>(this.load(t),n.rule(s,r,o))},this.start.map(s=>s.evaluate()),this.range[0].evaluate(),this.range[1].evaluate())}};function Sd(i){return i.states.flatMap(({name:e,start:t})=>t.map((n,s)=>e+"'".repeat(s)))}function Oo(i){return i.kind==="unary"?Oo(i.arg):i.kind==="binary"&&(i.op==="+"||i.op==="-")?[...Oo(i.left),...Oo(i.right)]:[i]}var bd=new WeakMap,_s=new Map;function Wc(i,e){let t=bd.get(i);if(t)return t;let n=d0(i,e),s=new Set([i.variable,...Sd(i)]),r=new Set,o=[],a=(h,d)=>{for(let u of h){let{names:p,calls:m}=lt(u);p.forEach(y=>{d.has(y)||r.add(y)}),m.forEach(y=>{let x=e.motions?.[y];x&&(x.uses.forEach(f=>r.add(f)),o.push(y+":"+x.key))})}};a([...n.states.map(h=>h.rule),...n.keeps.map(h=>h.value),...n.events.flatMap(h=>[h.left,h.right,...h.changes.map(d=>d.value)])],s),a([...n.states.flatMap(h=>h.start),n.range.min,n.range.max],new Set);let l=JSON.stringify([n.variable,n.range,n.states.map(({name:h,start:d,rule:u})=>[h,d,u]),n.events.map(({left:h,right:d,comparison:u,changes:p,rest:m})=>[h,d,u,p,m]),n.keeps.map(h=>h.value),o]),c=_s.get(l)??new Hc(n,e,[...r],l);return _s.delete(l),_s.set(l,c),_s.size>u0&&_s.delete(_s.keys().next().value),bd.set(i,c),c}function Md(i,e){return Wc(i,e).functions()}function d0(i,e){let t=n=>yn(n,e.functions);return{...i,range:{min:t(i.range.min),max:t(i.range.max)},states:i.states.map(n=>({...n,start:n.start.map(t),rule:t(n.rule)})),events:i.events.map(n=>({...n,left:t(n.left),right:t(n.right),changes:n.changes.map(s=>({...s,value:t(s.value)}))})),keeps:i.keeps.map(n=>({...n,value:t(n.value)}))}}function wd(i,e,t,n){let s=[];if(!t.motions)return{expr:i,lifted:s};let r=o=>{if(o.kind!=="call"||!t.motions?.[o.name])return Fo(o,r);if(o.args.some(l=>[...lt(l).names].some(c=>e.includes(c))))throw new Error(`${o.name}(\u2026) can follow the clock in this line, but not ${e.join(", ")}`);let a=n();return s.push({name:a,expr:o}),{kind:"name",name:a}};return{expr:r(yn(i,t.functions)),lifted:s}}function Ei(i,e={}){let{ordered:t,cyclic:n}=Oc(i.statements);if(n.length>0)throw new Error(`Circular definitions: ${n.flatMap(Do).join(", ")}`);let s={parameters:{},functions:{},motions:{}};for(let r of t)r.type==="function"?s.functions[r.name]={params:r.params,body:r.body}:r.type==="motion"?Object.assign(s.motions??{},Md(r,s)):s.parameters[r.name]=Object.hasOwn(e,r.name)?e[r.name]:Wn(r.value,[],s).evaluate();return s}function Ed(i,e,t){return Ji(yn(i,t.functions),e)}function Xc(i){if(i.kind!=="binary"||i.op!=="^")return i;let e=vn(i.right);return e!==void 0&&e>=2&&Number.isInteger(e/2)?Xc(i.left):i}function Ji(i,e){let t=n=>Ji(n,e);switch(i.kind){case"number":return We(0);case"name":return We(i.name===e?1:0);case"bind":return We(NaN);case"unary":return vs(t(i.arg));case"abs":return Mt(Ut("sign",i.arg),t(i.arg));case"call":return p0(i.name,i.args,e);case"binary":{let{left:n,right:s}=i;switch(i.op){case"+":return Ki(t(n),t(s));case"-":return Ln(t(n),t(s));case"*":return Ki(Mt(t(n),s),Mt(n,t(s)));case"/":return _n(Ln(Mt(t(n),s),Mt(n,t(s))),Ai(s,We(2)));case"^":return f0(n,s,e)}}}}function f0(i,e,t){let n=Ji(i,t);if(!lt(e).names.has(t))return Mt(Mt(e,Ai(i,Ln(e,We(1)))),n);let s=Ji(e,t),r=Ki(Mt(s,Ut("ln",i)),_n(Mt(e,n),i));return Mt(Ai(i,e),r)}function p0(i,e,t){let[n,s]=e,r=o=>Ji(o,t);switch(i){case"atan2":return _n(Ln(Mt(s,r(n)),Mt(n,r(s))),Ki(Ai(s,We(2)),Ai(n,We(2))));case"mod":return Ln(r(n),Mt(r(s),Ut("floor",_n(n,s))));case"min":case"max":return m0(i,e,t);default:return Mt(g0(i,n),r(n))}}function m0(i,e,t){let[n,s,...r]=e;if(r.length>0)return Ji(Ut(i,Ut(i,n,s),...r),t);let o=i==="min"?Ln(s,n):Ln(n,s),a=Mt(We(.5),Ki(We(1),Ut("sign",o))),l=c=>Ji(c,t);return Ki(Mt(a,l(n)),Mt(Ln(We(1),a),l(s)))}function g0(i,e){let t=Ai(e,We(2));switch(i){case"sin":return Ut("cos",e);case"cos":return vs(Ut("sin",e));case"tan":return _n(We(1),Ai(Ut("cos",e),We(2)));case"asin":return _n(We(1),Ut("sqrt",Ln(We(1),t)));case"acos":return vs(_n(We(1),Ut("sqrt",Ln(We(1),t))));case"atan":return _n(We(1),Ki(We(1),t));case"sinh":return Ut("cosh",e);case"cosh":return Ut("sinh",e);case"tanh":return Ln(We(1),Ai(Ut("tanh",e),We(2)));case"exp":return Ut("exp",e);case"ln":return _n(We(1),e);case"log":case"log10":return _n(We(1),Mt(e,We(Math.LN10)));case"log2":return _n(We(1),Mt(e,We(Math.LN2)));case"sqrt":return _n(We(1),Mt(We(2),Ut("sqrt",e)));case"abs":return Ut("sign",e);case"sign":case"heaviside":case"floor":case"ceil":case"round":return We(0);default:return We(NaN)}}function vn(i){if(i.kind==="number")return i.value;if(i.kind==="unary"&&i.arg.kind==="number")return-i.arg.value}function We(i){return i<0?{kind:"unary",op:"-",arg:{kind:"number",value:-i}}:{kind:"number",value:i}}function Ut(i,...e){return{kind:"call",name:i,args:e}}function vs(i){let e=vn(i);return e!==void 0?We(-e):i.kind==="unary"?i.arg:{kind:"unary",op:"-",arg:i}}function Ki(i,e){let[t,n]=[vn(i),vn(e)];return t!==void 0&&n!==void 0?We(t+n):t===0?e:n===0?i:{kind:"binary",op:"+",left:i,right:e}}function Ln(i,e){let[t,n]=[vn(i),vn(e)];return t!==void 0&&n!==void 0?We(t-n):n===0?i:t===0?vs(e):{kind:"binary",op:"-",left:i,right:e}}function Mt(i,e){let[t,n]=[vn(i),vn(e)];return t!==void 0&&n!==void 0?We(t*n):t===0||n===0?We(0):t===1?e:n===1?i:t===-1?vs(e):n===-1?vs(i):{kind:"binary",op:"*",left:i,right:e}}function _n(i,e){let[t,n]=[vn(i),vn(e)];return t!==void 0&&n!==void 0&&n!==0?We(t/n):t===0?We(0):n===1?i:{kind:"binary",op:"/",left:i,right:e}}function Ai(i,e){let[t,n]=[vn(i),vn(e)];return n===0?We(1):n===1?i:t!==void 0&&n!==void 0?We(t**n):{kind:"binary",op:"^",left:i,right:e}}function x0(i){let e=[],t=[];for(let n of i.statements)n.type==="parameter"&&e.push(n.name),n.type==="function"&&t.push([n.name,n.params.length]),n.type==="motion"&&xs(n).forEach(s=>t.push([s,1]));return dr(e,t)}function qc(i,e){let t=x0(e),n=ad(i,t);for(let s of lt(n).names)if(!t.parameters.has(s)&&!Object.hasOwn(Hn,s))throw new _e(`Unknown name "${s}"`);return(s={})=>{let r;try{r=Ei(e,s)}catch{return NaN}return Wn(n,[],r).evaluate()}}function bn(i,e){if(Number.isNaN(i))return"?";if(!Number.isFinite(i))return i>0?"\u221E":"\u2212\u221E";let t=Math.abs(i),n;if(e!==void 0)n=t.toFixed(e);else if(t!==0&&(t<1e-4||t>=1e7)){let[s,r]=t.toExponential(2).split("e");n=`${s.replace(/\.?0+$/,"")}\xD710^${Number(r)}`}else n=t.toFixed(t===0?0:Math.min(6,Math.max(0,2-Math.floor(Math.log10(t))))),n.includes(".")&&(n=n.replace(/\.?0+$/,""));return i<0&&Number(n.replace(/×.*/,""))!==0?`\u2212${n}`:n}var y0=/\{\{([^{}]+)\}\}/g;function Bo(i,e){if(!i.includes("{{"))return()=>i;let t=[],n=0;for(let s of i.matchAll(y0)){let[,r,o]=/^(.*?)(?::\s*(\d))?\s*$/.exec(s[1])??[s[1],s[1]],a=qc(r,e);t.push(i.slice(n,s.index),l=>bn(a(l),o===void 0?void 0:Number(o))),n=s.index+s[0].length}return t.push(i.slice(n)),s=>t.map(r=>typeof r=="string"?r:r(s)).join("")}var _0=.001,Ad=24;function Td(i,e={}){let t=i.statements.filter(s=>s.type==="motion");if(!t.length)return[];let n=Ei(i,e);return t.flatMap(s=>{let r=Wc(s,n),o=r.solution(n.parameters);if(o.failure)return[{line:s.line,message:v0(o.failure,s.variable)}];if(!s.keeps.length)return[];let a=[o.from,...o.breaks,o.end],l=new Map;for(let c=0;c+1<a.length;c++){let[h,d]=[a[c],a[c+1]],u=d-h;if(!(u>1e-9*(o.to-o.from)))continue;let p=Array.from({length:Ad+1},(m,y)=>h+u*Math.min(y/Ad,1-1e-9));r.kept(n.parameters,p).forEach(({values:m,scale:y},x)=>{if(l.has(x))return;let f=m.findIndex(E=>!(Math.abs(E-m[0])<=_0*y));if(f<0)return;let{variable:_}=s;l.set(x,{line:s.keeps[x].line,message:`This should stay the same but goes from ${bn(m[0])} at ${_} = ${bn(h)} to ${bn(m[f])} at ${_} = ${bn(p[f])}. Check the signs and factors of the rules; if something really takes it away (friction), remove this keep`})})}return[...l.values()]})}function v0(i,e){if(i.kind==="start")return"This motion cannot start: a start value or a rule is not a number there. Check for division by zero and names without a value";let t=`${e} = ${bn(i.at)}`;switch(i.kind){case"infinite":return`This motion runs off to infinity near ${t}, so nothing is shown after that. Check the signs of the rules, or end the clock before it`;case"steps":return`This motion changes too fast to follow past ${t}. If a rule flips with the sign of a speed (friction), end that part with when \u2026 then stop`;case"events":return`A when line happens over and over near ${t}. Its change must move the motion away from the condition`}}var Bi={LEFT:0,MIDDLE:1,RIGHT:2,ROTATE:0,DOLLY:1,PAN:2},ki={ROTATE:0,PAN:1,DOLLY_PAN:2,DOLLY_ROTATE:3},df=0,Th=1,ff=2;var Qr=1,pf=2,Ys=3,Kn=0,Ot=1,Tt=2,os=0,qs=1,Rh=2,Ch=3,Ph=4,mf=5;var as=100,gf=101,xf=102,yf=103,_f=104,vf=200,bf=201,Sf=202,Mf=203,Ih=204,Lh=205,wf=206,Ef=207,Af=208,Tf=209,Rf=210,Cf=211,Pf=212,If=213,Lf=214,_a=0,va=1,ba=2,Os=3,Sa=4,Ma=5,wa=6,Ea=7,Dh=0,Df=1,Nf=2,Qn=0,Nh=1,Uh=2,Fh=3,Oh=4,Bh=5,kh=6,zh=7;var Vh=300,xi=301,zi=302,eo=303,to=304,Aa=1e3,qn=1001,Ta=1002,yt=1003,Qa=1004;var Gh=1005;var Kt=1006,Uf=1007;var ls=1008;var dn=1009,Hh=1010,Wh=1011,$s=1012,el=1013,Bn=1014,An=1015,kn=1016,tl=1017,nl=1018,cs=1020,Xh=35902,Yh=35899,qh=1021,$h=1022,zn=1023,Zn=1026,ei=1027,Zh=1028,il=1029,Vi=1030,sl=1031;var rl=1033,no=33776,io=33777,so=33778,ro=33779,ol=35840,al=35841,ll=35842,cl=35843,hl=36196,ul=37492,dl=37496,fl=37488,pl=37489,oo=37490,ml=37491,gl=37808,xl=37809,yl=37810,_l=37811,vl=37812,bl=37813,Sl=37814,Ml=37815,wl=37816,El=37817,Al=37818,Tl=37819,Rl=37820,Cl=37821,Pl=36492,Il=36494,Ll=36495,Dl=36283,Nl=36284,ao=36285,Ul=36286;var Er=2300,Ra=2301,xa=2302,xh=2303,yh=2400,_h=2401,vh=2402;var Ff=3200;var jh=0,Of=1,yi="",Zt="srgb",Ar="srgb-linear",Tr="linear",it="srgb";var ya=7680;var Bf=519,kf=512,zf=513,Vf=514,Jh=515,Gf=516,Hf=517,Kh=518,Qh=519,eu=35044;var tu="300 es",Mn=2e3,Rr=2001;function b0(i){for(let e=i.length-1;e>=0;--e)if(i[e]>=65535)return!0;return!1}var S0={Int8Array,Uint8Array,Uint8ClampedArray,Int16Array,Uint16Array,Int32Array,Uint32Array,Float32Array,Float64Array};typeof Float16Array<"u"&&(S0.Float16Array=Float16Array);function M0(i){return ArrayBuffer.isView(i)&&!(i instanceof DataView)}function Cr(i){return document.createElementNS("http://www.w3.org/1999/xhtml",i)}function Wf(){let i=Cr("canvas");return i.style.display="block",i}var Rd={},Bs=null;function Pr(...i){let e="THREE."+i.shift();Bs?Bs("log",e,...i):console.log(e,...i)}function Xf(i){let e=i[0];if(typeof e=="string"&&e.startsWith("TSL:")){let t=i[1];t&&t.isStackTrace?i[0]+=" "+t.getLocation():i[1]='Stack trace not available. Enable "THREE.Node.captureStackTrace" to capture stack traces.'}return i}function Ce(...i){i=Xf(i);let e="THREE."+i.shift();if(Bs)Bs("warn",e,...i);else{let t=i[0];t&&t.isStackTrace?console.warn(t.getError(e)):console.warn(e,...i)}}function De(...i){i=Xf(i);let e="THREE."+i.shift();if(Bs)Bs("error",e,...i);else{let t=i[0];t&&t.isStackTrace?console.error(t.getError(e)):console.error(e,...i)}}function $n(...i){let e=i.join(" ");e in Rd||(Rd[e]=!0,Ce(...i))}function Yf(i,e,t){return new Promise(function(n,s){function r(){switch(i.clientWaitSync(e,i.SYNC_FLUSH_COMMANDS_BIT,0)){case i.WAIT_FAILED:s();break;case i.TIMEOUT_EXPIRED:setTimeout(r,t);break;default:n()}}setTimeout(r,t)})}var qf={[_a]:_a,[ba]:wa,[Sa]:Sa,[Os]:Ma,[va]:va,[wa]:ba,[Ea]:Ea,[Ma]:Os},On=class{addEventListener(e,t){this._listeners===void 0&&(this._listeners={});let n=this._listeners;n[e]===void 0&&(n[e]=[]),n[e].indexOf(t)===-1&&n[e].push(t)}hasEventListener(e,t){let n=this._listeners;return n===void 0?!1:n[e]!==void 0&&n[e].indexOf(t)!==-1}removeEventListener(e,t){let n=this._listeners;if(n===void 0)return;let s=n[e];if(s!==void 0){let r=s.indexOf(t);r!==-1&&s.splice(r,1)}}dispatchEvent(e){let t=this._listeners;if(t===void 0)return;let n=t[e.type];if(n!==void 0){e.target=this;let s=n.slice(0);for(let r=0,o=s.length;r<o;r++)s[r].call(this,e);e.target=null}}},Ht=["00","01","02","03","04","05","06","07","08","09","0a","0b","0c","0d","0e","0f","10","11","12","13","14","15","16","17","18","19","1a","1b","1c","1d","1e","1f","20","21","22","23","24","25","26","27","28","29","2a","2b","2c","2d","2e","2f","30","31","32","33","34","35","36","37","38","39","3a","3b","3c","3d","3e","3f","40","41","42","43","44","45","46","47","48","49","4a","4b","4c","4d","4e","4f","50","51","52","53","54","55","56","57","58","59","5a","5b","5c","5d","5e","5f","60","61","62","63","64","65","66","67","68","69","6a","6b","6c","6d","6e","6f","70","71","72","73","74","75","76","77","78","79","7a","7b","7c","7d","7e","7f","80","81","82","83","84","85","86","87","88","89","8a","8b","8c","8d","8e","8f","90","91","92","93","94","95","96","97","98","99","9a","9b","9c","9d","9e","9f","a0","a1","a2","a3","a4","a5","a6","a7","a8","a9","aa","ab","ac","ad","ae","af","b0","b1","b2","b3","b4","b5","b6","b7","b8","b9","ba","bb","bc","bd","be","bf","c0","c1","c2","c3","c4","c5","c6","c7","c8","c9","ca","cb","cc","cd","ce","cf","d0","d1","d2","d3","d4","d5","d6","d7","d8","d9","da","db","dc","dd","de","df","e0","e1","e2","e3","e4","e5","e6","e7","e8","e9","ea","eb","ec","ed","ee","ef","f0","f1","f2","f3","f4","f5","f6","f7","f8","f9","fa","fb","fc","fd","fe","ff"],Cd=1234567,Mr=Math.PI/180,ks=180/Math.PI;function Gi(){let i=Math.random()*4294967295|0,e=Math.random()*4294967295|0,t=Math.random()*4294967295|0,n=Math.random()*4294967295|0;return(Ht[i&255]+Ht[i>>8&255]+Ht[i>>16&255]+Ht[i>>24&255]+"-"+Ht[e&255]+Ht[e>>8&255]+"-"+Ht[e>>16&15|64]+Ht[e>>24&255]+"-"+Ht[t&63|128]+Ht[t>>8&255]+"-"+Ht[t>>16&255]+Ht[t>>24&255]+Ht[n&255]+Ht[n>>8&255]+Ht[n>>16&255]+Ht[n>>24&255]).toLowerCase()}function Oe(i,e,t){return Math.max(e,Math.min(t,i))}function nu(i,e){return(i%e+e)%e}function w0(i,e,t,n,s){return n+(i-e)*(s-n)/(t-e)}function E0(i,e,t){return i!==e?(t-i)/(e-i):0}function wr(i,e,t){return(1-t)*i+t*e}function A0(i,e,t,n){return wr(i,e,1-Math.exp(-t*n))}function T0(i,e=1){return e-Math.abs(nu(i,e*2)-e)}function R0(i,e,t){return i<=e?0:i>=t?1:(i=(i-e)/(t-e),i*i*(3-2*i))}function C0(i,e,t){return i<=e?0:i>=t?1:(i=(i-e)/(t-e),i*i*i*(i*(i*6-15)+10))}function P0(i,e){return i+Math.floor(Math.random()*(e-i+1))}function I0(i,e){return i+Math.random()*(e-i)}function L0(i){return i*(.5-Math.random())}function D0(i){i!==void 0&&(Cd=i);let e=Cd+=1831565813;return e=Math.imul(e^e>>>15,e|1),e^=e+Math.imul(e^e>>>7,e|61),((e^e>>>14)>>>0)/4294967296}function N0(i){return i*Mr}function U0(i){return i*ks}function F0(i){return i>0&&Number.isInteger(i)&&2**Math.round(Math.log2(i))===i}function O0(i){return Math.pow(2,Math.ceil(Math.log2(i)))}function lo(i){return Math.pow(2,Math.floor(Math.log2(i)))}function B0(i,e,t,n,s){let r=Math.cos,o=Math.sin,a=r(t/2),l=o(t/2),c=r((e+n)/2),h=o((e+n)/2),d=r((e-n)/2),u=o((e-n)/2),p=r((n-e)/2),m=o((n-e)/2);switch(s){case"XYX":i.set(a*h,l*d,l*u,a*c);break;case"YZY":i.set(l*u,a*h,l*d,a*c);break;case"ZXZ":i.set(l*d,l*u,a*h,a*c);break;case"XZX":i.set(a*h,l*m,l*p,a*c);break;case"YXY":i.set(l*p,a*h,l*m,a*c);break;case"ZYZ":i.set(l*m,l*p,a*h,a*c);break;default:Ce("MathUtils: .setQuaternionFromProperEuler() encountered an unknown order: "+s)}}function Fl(i){switch(i.constructor){case Uint32Array:return 4294967295;case Uint16Array:return 65535;case Uint8Array:case Uint8ClampedArray:return 255;case Int32Array:return 2147483647;case Int16Array:return 32767;case Int8Array:return 127;default:return}}function iu(i,e){if(e.constructor===Float32Array||typeof Float16Array<"u"&&e.constructor===Float16Array)return i;let t=Fl(e);if(t===void 0)throw new Error("THREE.MathUtils: Invalid component type.");return Math.max(i/t,-1)}function su(i,e){if(e.constructor===Float32Array||typeof Float16Array<"u"&&e.constructor===Float16Array)return i;let t=Fl(e);if(t===void 0)throw new Error("THREE.MathUtils: Invalid component type.");return Math.round(i*t)}var co={DEG2RAD:Mr,RAD2DEG:ks,generateUUID:Gi,clamp:Oe,euclideanModulo:nu,mapLinear:w0,inverseLerp:E0,lerp:wr,damp:A0,pingpong:T0,smoothstep:R0,smootherstep:C0,randInt:P0,randFloat:I0,randFloatSpread:L0,seededRandom:D0,degToRad:N0,radToDeg:U0,isPowerOfTwo:F0,ceilPowerOfTwo:O0,floorPowerOfTwo:lo,setQuaternionFromProperEuler:B0,normalize:su,denormalize:iu},ve=class{static{this.prototype.isVector2=!0}constructor(e=0,t=0){this.x=e,this.y=t}get width(){return this.x}set width(e){this.x=e}get height(){return this.y}set height(e){this.y=e}set(e,t){return this.x=e,this.y=t,this}setScalar(e){return this.x=e,this.y=e,this}setX(e){return this.x=e,this}setY(e){return this.y=e,this}setComponent(e,t){switch(e){case 0:this.x=t;break;case 1:this.y=t;break;default:throw new Error("THREE.Vector2: index is out of range: "+e)}return this}getComponent(e){switch(e){case 0:return this.x;case 1:return this.y;default:throw new Error("THREE.Vector2: index is out of range: "+e)}}clone(){return new this.constructor(this.x,this.y)}copy(e){return this.x=e.x,this.y=e.y,this}add(e){return this.x+=e.x,this.y+=e.y,this}addScalar(e){return this.x+=e,this.y+=e,this}addVectors(e,t){return this.x=e.x+t.x,this.y=e.y+t.y,this}addScaledVector(e,t){return this.x+=e.x*t,this.y+=e.y*t,this}sub(e){return this.x-=e.x,this.y-=e.y,this}subScalar(e){return this.x-=e,this.y-=e,this}subVectors(e,t){return this.x=e.x-t.x,this.y=e.y-t.y,this}multiply(e){return this.x*=e.x,this.y*=e.y,this}multiplyScalar(e){return this.x*=e,this.y*=e,this}divide(e){return this.x/=e.x,this.y/=e.y,this}divideScalar(e){return this.multiplyScalar(1/e)}applyMatrix3(e){let t=this.x,n=this.y,s=e.elements;return this.x=s[0]*t+s[3]*n+s[6],this.y=s[1]*t+s[4]*n+s[7],this}min(e){return this.x=Math.min(this.x,e.x),this.y=Math.min(this.y,e.y),this}max(e){return this.x=Math.max(this.x,e.x),this.y=Math.max(this.y,e.y),this}clamp(e,t){return this.x=Oe(this.x,e.x,t.x),this.y=Oe(this.y,e.y,t.y),this}clampScalar(e,t){return this.x=Oe(this.x,e,t),this.y=Oe(this.y,e,t),this}clampLength(e,t){let n=this.length();return this.divideScalar(n||1).multiplyScalar(Oe(n,e,t))}floor(){return this.x=Math.floor(this.x),this.y=Math.floor(this.y),this}ceil(){return this.x=Math.ceil(this.x),this.y=Math.ceil(this.y),this}round(){return this.x=Math.round(this.x),this.y=Math.round(this.y),this}roundToZero(){return this.x=Math.trunc(this.x),this.y=Math.trunc(this.y),this}negate(){return this.x=-this.x,this.y=-this.y,this}dot(e){return this.x*e.x+this.y*e.y}cross(e){return this.x*e.y-this.y*e.x}lengthSq(){return this.x*this.x+this.y*this.y}length(){return Math.sqrt(this.x*this.x+this.y*this.y)}manhattanLength(){return Math.abs(this.x)+Math.abs(this.y)}normalize(){return this.divideScalar(this.length()||1)}angle(){return Math.atan2(-this.y,-this.x)+Math.PI}angleTo(e){let t=Math.sqrt(this.lengthSq()*e.lengthSq());if(t===0)return Math.PI/2;let n=this.dot(e)/t;return Math.acos(Oe(n,-1,1))}distanceTo(e){return Math.sqrt(this.distanceToSquared(e))}distanceToSquared(e){let t=this.x-e.x,n=this.y-e.y;return t*t+n*n}manhattanDistanceTo(e){return Math.abs(this.x-e.x)+Math.abs(this.y-e.y)}setLength(e){return this.normalize().multiplyScalar(e)}lerp(e,t){return this.x+=(e.x-this.x)*t,this.y+=(e.y-this.y)*t,this}lerpVectors(e,t,n){return this.x=e.x+(t.x-e.x)*n,this.y=e.y+(t.y-e.y)*n,this}equals(e){return e.x===this.x&&e.y===this.y}fromArray(e,t=0){return this.x=e[t],this.y=e[t+1],this}toArray(e=[],t=0){return e[t]=this.x,e[t+1]=this.y,e}fromBufferAttribute(e,t){return this.x=e.getX(t),this.y=e.getY(t),this}rotateAround(e,t){let n=Math.cos(t),s=Math.sin(t),r=this.x-e.x,o=this.y-e.y;return this.x=r*n-o*s+e.x,this.y=r*s+o*n+e.y,this}random(){return this.x=Math.random(),this.y=Math.random(),this}*[Symbol.iterator](){yield this.x,yield this.y}},Lt=class{constructor(e=0,t=0,n=0,s=1){this.isQuaternion=!0,this._x=e,this._y=t,this._z=n,this._w=s}static slerpFlat(e,t,n,s,r,o,a){let l=n[s+0],c=n[s+1],h=n[s+2],d=n[s+3],u=r[o+0],p=r[o+1],m=r[o+2],y=r[o+3];if(d!==y||l!==u||c!==p||h!==m){let x=l*u+c*p+h*m+d*y;x<0&&(u=-u,p=-p,m=-m,y=-y,x=-x);let f=1-a;if(x<.9995){let _=Math.acos(x),E=Math.sin(_);f=Math.sin(f*_)/E,a=Math.sin(a*_)/E,l=l*f+u*a,c=c*f+p*a,h=h*f+m*a,d=d*f+y*a}else{l=l*f+u*a,c=c*f+p*a,h=h*f+m*a,d=d*f+y*a;let _=1/Math.sqrt(l*l+c*c+h*h+d*d);l*=_,c*=_,h*=_,d*=_}}e[t]=l,e[t+1]=c,e[t+2]=h,e[t+3]=d}static multiplyQuaternionsFlat(e,t,n,s,r,o){let a=n[s],l=n[s+1],c=n[s+2],h=n[s+3],d=r[o],u=r[o+1],p=r[o+2],m=r[o+3];return e[t]=a*m+h*d+l*p-c*u,e[t+1]=l*m+h*u+c*d-a*p,e[t+2]=c*m+h*p+a*u-l*d,e[t+3]=h*m-a*d-l*u-c*p,e}get x(){return this._x}set x(e){this._x=e,this._onChangeCallback()}get y(){return this._y}set y(e){this._y=e,this._onChangeCallback()}get z(){return this._z}set z(e){this._z=e,this._onChangeCallback()}get w(){return this._w}set w(e){this._w=e,this._onChangeCallback()}set(e,t,n,s){return this._x=e,this._y=t,this._z=n,this._w=s,this._onChangeCallback(),this}clone(){return new this.constructor(this._x,this._y,this._z,this._w)}copy(e){return this._x=e.x,this._y=e.y,this._z=e.z,this._w=e.w,this._onChangeCallback(),this}setFromEuler(e,t=!0){let n=e._x,s=e._y,r=e._z,o=e._order,a=Math.cos,l=Math.sin,c=a(n/2),h=a(s/2),d=a(r/2),u=l(n/2),p=l(s/2),m=l(r/2);switch(o){case"XYZ":this._x=u*h*d+c*p*m,this._y=c*p*d-u*h*m,this._z=c*h*m+u*p*d,this._w=c*h*d-u*p*m;break;case"YXZ":this._x=u*h*d+c*p*m,this._y=c*p*d-u*h*m,this._z=c*h*m-u*p*d,this._w=c*h*d+u*p*m;break;case"ZXY":this._x=u*h*d-c*p*m,this._y=c*p*d+u*h*m,this._z=c*h*m+u*p*d,this._w=c*h*d-u*p*m;break;case"ZYX":this._x=u*h*d-c*p*m,this._y=c*p*d+u*h*m,this._z=c*h*m-u*p*d,this._w=c*h*d+u*p*m;break;case"YZX":this._x=u*h*d+c*p*m,this._y=c*p*d+u*h*m,this._z=c*h*m-u*p*d,this._w=c*h*d-u*p*m;break;case"XZY":this._x=u*h*d-c*p*m,this._y=c*p*d-u*h*m,this._z=c*h*m+u*p*d,this._w=c*h*d+u*p*m;break;default:Ce("Quaternion: .setFromEuler() encountered an unknown order: "+o)}return t===!0&&this._onChangeCallback(),this}setFromAxisAngle(e,t){let n=t/2,s=Math.sin(n);return this._x=e.x*s,this._y=e.y*s,this._z=e.z*s,this._w=Math.cos(n),this._onChangeCallback(),this}setFromRotationMatrix(e){let t=e.elements,n=t[0],s=t[4],r=t[8],o=t[1],a=t[5],l=t[9],c=t[2],h=t[6],d=t[10],u=n+a+d;if(u>0){let p=.5/Math.sqrt(u+1);this._w=.25/p,this._x=(h-l)*p,this._y=(r-c)*p,this._z=(o-s)*p}else if(n>a&&n>d){let p=2*Math.sqrt(1+n-a-d);this._w=(h-l)/p,this._x=.25*p,this._y=(s+o)/p,this._z=(r+c)/p}else if(a>d){let p=2*Math.sqrt(1+a-n-d);this._w=(r-c)/p,this._x=(s+o)/p,this._y=.25*p,this._z=(l+h)/p}else{let p=2*Math.sqrt(1+d-n-a);this._w=(o-s)/p,this._x=(r+c)/p,this._y=(l+h)/p,this._z=.25*p}return this._onChangeCallback(),this}setFromUnitVectors(e,t){let n=e.dot(t)+1;return n<1e-8?(n=0,Math.abs(e.x)>Math.abs(e.z)?(this._x=-e.y,this._y=e.x,this._z=0,this._w=n):(this._x=0,this._y=-e.z,this._z=e.y,this._w=n)):(this._x=e.y*t.z-e.z*t.y,this._y=e.z*t.x-e.x*t.z,this._z=e.x*t.y-e.y*t.x,this._w=n),this.normalize()}angleTo(e){return 2*Math.acos(Math.abs(Oe(this.dot(e),-1,1)))}rotateTowards(e,t){let n=this.angleTo(e);if(n===0)return this;let s=Math.min(1,t/n);return this.slerp(e,s),this}identity(){return this.set(0,0,0,1)}invert(){return this.conjugate()}conjugate(){return this._x*=-1,this._y*=-1,this._z*=-1,this._onChangeCallback(),this}dot(e){return this._x*e._x+this._y*e._y+this._z*e._z+this._w*e._w}lengthSq(){return this._x*this._x+this._y*this._y+this._z*this._z+this._w*this._w}length(){return Math.sqrt(this._x*this._x+this._y*this._y+this._z*this._z+this._w*this._w)}normalize(){let e=this.length();return e===0?(this._x=0,this._y=0,this._z=0,this._w=1):(e=1/e,this._x=this._x*e,this._y=this._y*e,this._z=this._z*e,this._w=this._w*e),this._onChangeCallback(),this}multiply(e){return this.multiplyQuaternions(this,e)}premultiply(e){return this.multiplyQuaternions(e,this)}multiplyQuaternions(e,t){let n=e._x,s=e._y,r=e._z,o=e._w,a=t._x,l=t._y,c=t._z,h=t._w;return this._x=n*h+o*a+s*c-r*l,this._y=s*h+o*l+r*a-n*c,this._z=r*h+o*c+n*l-s*a,this._w=o*h-n*a-s*l-r*c,this._onChangeCallback(),this}slerp(e,t){let n=e._x,s=e._y,r=e._z,o=e._w,a=this.dot(e);a<0&&(n=-n,s=-s,r=-r,o=-o,a=-a);let l=1-t;if(a<.9995){let c=Math.acos(a),h=Math.sin(c);l=Math.sin(l*c)/h,t=Math.sin(t*c)/h,this._x=this._x*l+n*t,this._y=this._y*l+s*t,this._z=this._z*l+r*t,this._w=this._w*l+o*t,this._onChangeCallback()}else this._x=this._x*l+n*t,this._y=this._y*l+s*t,this._z=this._z*l+r*t,this._w=this._w*l+o*t,this.normalize();return this}slerpQuaternions(e,t,n){return this.copy(e).slerp(t,n)}random(){let e=2*Math.PI*Math.random(),t=2*Math.PI*Math.random(),n=Math.random(),s=Math.sqrt(1-n),r=Math.sqrt(n);return this.set(s*Math.sin(e),s*Math.cos(e),r*Math.sin(t),r*Math.cos(t))}equals(e){return e._x===this._x&&e._y===this._y&&e._z===this._z&&e._w===this._w}fromArray(e,t=0){return this._x=e[t],this._y=e[t+1],this._z=e[t+2],this._w=e[t+3],this._onChangeCallback(),this}toArray(e=[],t=0){return e[t]=this._x,e[t+1]=this._y,e[t+2]=this._z,e[t+3]=this._w,e}fromBufferAttribute(e,t){return this._x=e.getX(t),this._y=e.getY(t),this._z=e.getZ(t),this._w=e.getW(t),this._onChangeCallback(),this}toJSON(){return this.toArray()}_onChange(e){return this._onChangeCallback=e,this}_onChangeCallback(){}*[Symbol.iterator](){yield this._x,yield this._y,yield this._z,yield this._w}},R=class{static{this.prototype.isVector3=!0}constructor(e=0,t=0,n=0){this.x=e,this.y=t,this.z=n}set(e,t,n){return n===void 0&&(n=this.z),this.x=e,this.y=t,this.z=n,this}setScalar(e){return this.x=e,this.y=e,this.z=e,this}setX(e){return this.x=e,this}setY(e){return this.y=e,this}setZ(e){return this.z=e,this}setComponent(e,t){switch(e){case 0:this.x=t;break;case 1:this.y=t;break;case 2:this.z=t;break;default:throw new Error("THREE.Vector3: index is out of range: "+e)}return this}getComponent(e){switch(e){case 0:return this.x;case 1:return this.y;case 2:return this.z;default:throw new Error("THREE.Vector3: index is out of range: "+e)}}clone(){return new this.constructor(this.x,this.y,this.z)}copy(e){return this.x=e.x,this.y=e.y,this.z=e.z,this}add(e){return this.x+=e.x,this.y+=e.y,this.z+=e.z,this}addScalar(e){return this.x+=e,this.y+=e,this.z+=e,this}addVectors(e,t){return this.x=e.x+t.x,this.y=e.y+t.y,this.z=e.z+t.z,this}addScaledVector(e,t){return this.x+=e.x*t,this.y+=e.y*t,this.z+=e.z*t,this}sub(e){return this.x-=e.x,this.y-=e.y,this.z-=e.z,this}subScalar(e){return this.x-=e,this.y-=e,this.z-=e,this}subVectors(e,t){return this.x=e.x-t.x,this.y=e.y-t.y,this.z=e.z-t.z,this}multiply(e){return this.x*=e.x,this.y*=e.y,this.z*=e.z,this}multiplyScalar(e){return this.x*=e,this.y*=e,this.z*=e,this}multiplyVectors(e,t){return this.x=e.x*t.x,this.y=e.y*t.y,this.z=e.z*t.z,this}applyEuler(e){return this.applyQuaternion(Pd.setFromEuler(e))}applyAxisAngle(e,t){return this.applyQuaternion(Pd.setFromAxisAngle(e,t))}applyMatrix3(e){let t=this.x,n=this.y,s=this.z,r=e.elements;return this.x=r[0]*t+r[3]*n+r[6]*s,this.y=r[1]*t+r[4]*n+r[7]*s,this.z=r[2]*t+r[5]*n+r[8]*s,this}applyNormalMatrix(e){return this.applyMatrix3(e).normalize()}applyMatrix4(e){let t=this.x,n=this.y,s=this.z,r=e.elements,o=1/(r[3]*t+r[7]*n+r[11]*s+r[15]);return this.x=(r[0]*t+r[4]*n+r[8]*s+r[12])*o,this.y=(r[1]*t+r[5]*n+r[9]*s+r[13])*o,this.z=(r[2]*t+r[6]*n+r[10]*s+r[14])*o,this}applyQuaternion(e){let t=this.x,n=this.y,s=this.z,r=e.x,o=e.y,a=e.z,l=e.w,c=2*(o*s-a*n),h=2*(a*t-r*s),d=2*(r*n-o*t);return this.x=t+l*c+o*d-a*h,this.y=n+l*h+a*c-r*d,this.z=s+l*d+r*h-o*c,this}project(e){return this.applyMatrix4(e.matrixWorldInverse).applyMatrix4(e.projectionMatrix)}unproject(e){return this.applyMatrix4(e.projectionMatrixInverse).applyMatrix4(e.matrixWorld)}transformDirection(e){let t=this.x,n=this.y,s=this.z,r=e.elements;return this.x=r[0]*t+r[4]*n+r[8]*s,this.y=r[1]*t+r[5]*n+r[9]*s,this.z=r[2]*t+r[6]*n+r[10]*s,this.normalize()}divide(e){return this.x/=e.x,this.y/=e.y,this.z/=e.z,this}divideScalar(e){return this.multiplyScalar(1/e)}min(e){return this.x=Math.min(this.x,e.x),this.y=Math.min(this.y,e.y),this.z=Math.min(this.z,e.z),this}max(e){return this.x=Math.max(this.x,e.x),this.y=Math.max(this.y,e.y),this.z=Math.max(this.z,e.z),this}clamp(e,t){return this.x=Oe(this.x,e.x,t.x),this.y=Oe(this.y,e.y,t.y),this.z=Oe(this.z,e.z,t.z),this}clampScalar(e,t){return this.x=Oe(this.x,e,t),this.y=Oe(this.y,e,t),this.z=Oe(this.z,e,t),this}clampLength(e,t){let n=this.length();return this.divideScalar(n||1).multiplyScalar(Oe(n,e,t))}floor(){return this.x=Math.floor(this.x),this.y=Math.floor(this.y),this.z=Math.floor(this.z),this}ceil(){return this.x=Math.ceil(this.x),this.y=Math.ceil(this.y),this.z=Math.ceil(this.z),this}round(){return this.x=Math.round(this.x),this.y=Math.round(this.y),this.z=Math.round(this.z),this}roundToZero(){return this.x=Math.trunc(this.x),this.y=Math.trunc(this.y),this.z=Math.trunc(this.z),this}negate(){return this.x=-this.x,this.y=-this.y,this.z=-this.z,this}dot(e){return this.x*e.x+this.y*e.y+this.z*e.z}lengthSq(){return this.x*this.x+this.y*this.y+this.z*this.z}length(){return Math.sqrt(this.x*this.x+this.y*this.y+this.z*this.z)}manhattanLength(){return Math.abs(this.x)+Math.abs(this.y)+Math.abs(this.z)}normalize(){return this.divideScalar(this.length()||1)}setLength(e){return this.normalize().multiplyScalar(e)}lerp(e,t){return this.x+=(e.x-this.x)*t,this.y+=(e.y-this.y)*t,this.z+=(e.z-this.z)*t,this}lerpVectors(e,t,n){return this.x=e.x+(t.x-e.x)*n,this.y=e.y+(t.y-e.y)*n,this.z=e.z+(t.z-e.z)*n,this}cross(e){return this.crossVectors(this,e)}crossVectors(e,t){let n=e.x,s=e.y,r=e.z,o=t.x,a=t.y,l=t.z;return this.x=s*l-r*a,this.y=r*o-n*l,this.z=n*a-s*o,this}projectOnVector(e){let t=e.lengthSq();if(t===0)return this.set(0,0,0);let n=e.dot(this)/t;return this.copy(e).multiplyScalar(n)}projectOnPlane(e){return $c.copy(this).projectOnVector(e),this.sub($c)}reflect(e){return this.sub($c.copy(e).multiplyScalar(2*this.dot(e)))}angleTo(e){let t=Math.sqrt(this.lengthSq()*e.lengthSq());if(t===0)return Math.PI/2;let n=this.dot(e)/t;return Math.acos(Oe(n,-1,1))}distanceTo(e){return Math.sqrt(this.distanceToSquared(e))}distanceToSquared(e){let t=this.x-e.x,n=this.y-e.y,s=this.z-e.z;return t*t+n*n+s*s}manhattanDistanceTo(e){return Math.abs(this.x-e.x)+Math.abs(this.y-e.y)+Math.abs(this.z-e.z)}setFromSpherical(e){return this.setFromSphericalCoords(e.radius,e.phi,e.theta)}setFromSphericalCoords(e,t,n){let s=Math.sin(t)*e;return this.x=s*Math.sin(n),this.y=Math.cos(t)*e,this.z=s*Math.cos(n),this}setFromCylindrical(e){return this.setFromCylindricalCoords(e.radius,e.theta,e.y)}setFromCylindricalCoords(e,t,n){return this.x=e*Math.sin(t),this.y=n,this.z=e*Math.cos(t),this}setFromMatrixPosition(e){let t=e.elements;return this.x=t[12],this.y=t[13],this.z=t[14],this}setFromMatrixScale(e){let t=this.setFromMatrixColumn(e,0).length(),n=this.setFromMatrixColumn(e,1).length(),s=this.setFromMatrixColumn(e,2).length();return this.x=t,this.y=n,this.z=s,this}setFromMatrixColumn(e,t){return this.fromArray(e.elements,t*4)}setFromMatrix3Column(e,t){return this.fromArray(e.elements,t*3)}setFromEuler(e){return this.x=e._x,this.y=e._y,this.z=e._z,this}setFromColor(e){return this.x=e.r,this.y=e.g,this.z=e.b,this}equals(e){return e.x===this.x&&e.y===this.y&&e.z===this.z}fromArray(e,t=0){return this.x=e[t],this.y=e[t+1],this.z=e[t+2],this}toArray(e=[],t=0){return e[t]=this.x,e[t+1]=this.y,e[t+2]=this.z,e}fromBufferAttribute(e,t){return this.x=e.getX(t),this.y=e.getY(t),this.z=e.getZ(t),this}random(){return this.x=Math.random(),this.y=Math.random(),this.z=Math.random(),this}randomDirection(){let e=Math.random()*Math.PI*2,t=Math.random()*2-1,n=Math.sqrt(1-t*t);return this.x=n*Math.cos(e),this.y=t,this.z=n*Math.sin(e),this}*[Symbol.iterator](){yield this.x,yield this.y,yield this.z}},$c=new R,Pd=new Lt,Ue=class{static{this.prototype.isMatrix3=!0}constructor(e,t,n,s,r,o,a,l,c){this.elements=[1,0,0,0,1,0,0,0,1],e!==void 0&&this.set(e,t,n,s,r,o,a,l,c)}set(e,t,n,s,r,o,a,l,c){let h=this.elements;return h[0]=e,h[1]=s,h[2]=a,h[3]=t,h[4]=r,h[5]=l,h[6]=n,h[7]=o,h[8]=c,this}identity(){return this.set(1,0,0,0,1,0,0,0,1),this}copy(e){let t=this.elements,n=e.elements;return t[0]=n[0],t[1]=n[1],t[2]=n[2],t[3]=n[3],t[4]=n[4],t[5]=n[5],t[6]=n[6],t[7]=n[7],t[8]=n[8],this}extractBasis(e,t,n){return e.setFromMatrix3Column(this,0),t.setFromMatrix3Column(this,1),n.setFromMatrix3Column(this,2),this}setFromMatrix4(e){let t=e.elements;return this.set(t[0],t[4],t[8],t[1],t[5],t[9],t[2],t[6],t[10]),this}multiply(e){return this.multiplyMatrices(this,e)}premultiply(e){return this.multiplyMatrices(e,this)}multiplyMatrices(e,t){let n=e.elements,s=t.elements,r=this.elements,o=n[0],a=n[3],l=n[6],c=n[1],h=n[4],d=n[7],u=n[2],p=n[5],m=n[8],y=s[0],x=s[3],f=s[6],_=s[1],E=s[4],M=s[7],T=s[2],w=s[5],g=s[8];return r[0]=o*y+a*_+l*T,r[3]=o*x+a*E+l*w,r[6]=o*f+a*M+l*g,r[1]=c*y+h*_+d*T,r[4]=c*x+h*E+d*w,r[7]=c*f+h*M+d*g,r[2]=u*y+p*_+m*T,r[5]=u*x+p*E+m*w,r[8]=u*f+p*M+m*g,this}multiplyScalar(e){let t=this.elements;return t[0]*=e,t[3]*=e,t[6]*=e,t[1]*=e,t[4]*=e,t[7]*=e,t[2]*=e,t[5]*=e,t[8]*=e,this}determinant(){let e=this.elements,t=e[0],n=e[1],s=e[2],r=e[3],o=e[4],a=e[5],l=e[6],c=e[7],h=e[8];return t*o*h-t*a*c-n*r*h+n*a*l+s*r*c-s*o*l}invert(){let e=this.elements,t=e[0],n=e[1],s=e[2],r=e[3],o=e[4],a=e[5],l=e[6],c=e[7],h=e[8],d=h*o-a*c,u=a*l-h*r,p=c*r-o*l,m=t*d+n*u+s*p;if(m===0)return this.set(0,0,0,0,0,0,0,0,0);let y=1/m;return e[0]=d*y,e[1]=(s*c-h*n)*y,e[2]=(a*n-s*o)*y,e[3]=u*y,e[4]=(h*t-s*l)*y,e[5]=(s*r-a*t)*y,e[6]=p*y,e[7]=(n*l-c*t)*y,e[8]=(o*t-n*r)*y,this}transpose(){let e,t=this.elements;return e=t[1],t[1]=t[3],t[3]=e,e=t[2],t[2]=t[6],t[6]=e,e=t[5],t[5]=t[7],t[7]=e,this}getNormalMatrix(e){return this.setFromMatrix4(e).invert().transpose()}transposeIntoArray(e){let t=this.elements;return e[0]=t[0],e[1]=t[3],e[2]=t[6],e[3]=t[1],e[4]=t[4],e[5]=t[7],e[6]=t[2],e[7]=t[5],e[8]=t[8],this}setUvTransform(e,t,n,s,r,o,a){let l=Math.cos(r),c=Math.sin(r);return this.set(n*l,n*c,-n*(l*o+c*a)+o+e,-s*c,s*l,-s*(-c*o+l*a)+a+t,0,0,1),this}scale(e,t){return $n("Matrix3: .scale() is deprecated. Use .makeScale() instead."),this.premultiply(Zc.makeScale(e,t)),this}rotate(e){return $n("Matrix3: .rotate() is deprecated. Use .makeRotation() instead."),this.premultiply(Zc.makeRotation(-e)),this}translate(e,t){return $n("Matrix3: .translate() is deprecated. Use .makeTranslation() instead."),this.premultiply(Zc.makeTranslation(e,t)),this}makeTranslation(e,t){return e.isVector2?this.set(1,0,e.x,0,1,e.y,0,0,1):this.set(1,0,e,0,1,t,0,0,1),this}makeRotation(e){let t=Math.cos(e),n=Math.sin(e);return this.set(t,-n,0,n,t,0,0,0,1),this}makeScale(e,t){return this.set(e,0,0,0,t,0,0,0,1),this}equals(e){let t=this.elements,n=e.elements;for(let s=0;s<9;s++)if(t[s]!==n[s])return!1;return!0}fromArray(e,t=0){for(let n=0;n<9;n++)this.elements[n]=e[n+t];return this}toArray(e=[],t=0){let n=this.elements;return e[t]=n[0],e[t+1]=n[1],e[t+2]=n[2],e[t+3]=n[3],e[t+4]=n[4],e[t+5]=n[5],e[t+6]=n[6],e[t+7]=n[7],e[t+8]=n[8],e}clone(){return new this.constructor().fromArray(this.elements)}},Zc=new Ue,Id=new Ue().set(.4123908,.3575843,.1804808,.212639,.7151687,.0721923,.0193308,.1191948,.9505322),Ld=new Ue().set(3.2409699,-1.5373832,-.4986108,-.9692436,1.8759675,.0415551,.0556301,-.203977,1.0569715);function k0(){let i={enabled:!0,workingColorSpace:Ar,spaces:{},convert:function(s,r,o){return this.enabled===!1||r===o||!r||!o||(this.spaces[r].transfer===it&&(s.r=di(s.r),s.g=di(s.g),s.b=di(s.b)),this.spaces[r].primaries!==this.spaces[o].primaries&&(s.applyMatrix3(this.spaces[r].toXYZ),s.applyMatrix3(this.spaces[o].fromXYZ)),this.spaces[o].transfer===it&&(s.r=Fs(s.r),s.g=Fs(s.g),s.b=Fs(s.b))),s},workingToColorSpace:function(s,r){return this.convert(s,this.workingColorSpace,r)},colorSpaceToWorking:function(s,r){return this.convert(s,r,this.workingColorSpace)},getPrimaries:function(s){return this.spaces[s].primaries},getTransfer:function(s){return s===yi?Tr:this.spaces[s].transfer},getToneMappingMode:function(s){return this.spaces[s].outputColorSpaceConfig.toneMappingMode||"standard"},getLuminanceCoefficients:function(s,r=this.workingColorSpace){return s.fromArray(this.spaces[r].luminanceCoefficients)},define:function(s){Object.assign(this.spaces,s)},_getMatrix:function(s,r,o){return s.copy(this.spaces[o].fromXYZ).multiply(this.spaces[r].toXYZ)},_getDrawingBufferColorSpace:function(s){return this.spaces[s].outputColorSpaceConfig.drawingBufferColorSpace},_getUnpackColorSpace:function(s=this.workingColorSpace){return this.spaces[s].workingColorSpaceConfig.unpackColorSpace}},e=[.64,.33,.3,.6,.15,.06],t=[.2126,.7152,.0722],n=[.3127,.329];return i.define({[Ar]:{primaries:e,whitePoint:n,transfer:Tr,toXYZ:Id,fromXYZ:Ld,luminanceCoefficients:t,workingColorSpaceConfig:{unpackColorSpace:Zt},outputColorSpaceConfig:{drawingBufferColorSpace:Zt}},[Zt]:{primaries:e,whitePoint:n,transfer:it,toXYZ:Id,fromXYZ:Ld,luminanceCoefficients:t,outputColorSpaceConfig:{drawingBufferColorSpace:Zt}}}),i}var Je=k0();function di(i){return i<.04045?i*.0773993808:Math.pow(i*.9478672986+.0521327014,2.4)}function Fs(i){return i<.0031308?i*12.92:1.055*Math.pow(i,.41666)-.055}var bs,Ca=class{static getDataURL(e,t="image/png"){if(/^data:/i.test(e.src)||typeof HTMLCanvasElement>"u")return e.src;let n;if(e instanceof HTMLCanvasElement)n=e;else{bs===void 0&&(bs=Cr("canvas")),bs.width=e.width,bs.height=e.height;let s=bs.getContext("2d");e instanceof ImageData?s.putImageData(e,0,0):s.drawImage(e,0,0,e.width,e.height),n=bs}return n.toDataURL(t)}static sRGBToLinear(e){if(typeof HTMLImageElement<"u"&&e instanceof HTMLImageElement||typeof HTMLCanvasElement<"u"&&e instanceof HTMLCanvasElement||typeof ImageBitmap<"u"&&e instanceof ImageBitmap){let t=Cr("canvas");t.width=e.width,t.height=e.height;let n=t.getContext("2d");n.drawImage(e,0,0,e.width,e.height);let s=n.getImageData(0,0,e.width,e.height),r=s.data;for(let o=0;o<r.length;o++)r[o]=di(r[o]/255)*255;return n.putImageData(s,0,0),t}else if(e.data){let t=e.data.slice(0);for(let n=0;n<t.length;n++)t instanceof Uint8Array||t instanceof Uint8ClampedArray?t[n]=Math.floor(di(t[n]/255)*255):t[n]=di(t[n]);return{data:t,width:e.width,height:e.height}}else return Ce("ImageUtils.sRGBToLinear(): Unsupported image type. No color space conversion applied."),e}},z0=0,zs=class{constructor(e=null){this.isTextureSource=!0,Object.defineProperty(this,"id",{value:z0++}),this.uuid=Gi(),this.data=e,this.dataReady=!0,this.version=0}getSize(e){let t=this.data;return typeof HTMLVideoElement<"u"&&t instanceof HTMLVideoElement?e.set(t.videoWidth,t.videoHeight,0):typeof VideoFrame<"u"&&t instanceof VideoFrame?e.set(t.displayWidth,t.displayHeight,0):t!==null?e.set(t.width||0,t.height||0,t.depth||0):e.set(0,0,0),e}set needsUpdate(e){e===!0&&this.version++}toJSON(e){let t=e===void 0||typeof e=="string";if(!t&&e.images[this.uuid]!==void 0)return e.images[this.uuid];let n={uuid:this.uuid,url:""},s=this.data;if(s!==null){let r;if(Array.isArray(s)){r=[];for(let o=0,a=s.length;o<a;o++)s[o].isDataTexture?r.push(jc(s[o].image)):r.push(jc(s[o]))}else r=jc(s);n.url=r}return t||(e.images[this.uuid]=n),n}};function jc(i){return typeof HTMLImageElement<"u"&&i instanceof HTMLImageElement||typeof HTMLCanvasElement<"u"&&i instanceof HTMLCanvasElement||typeof ImageBitmap<"u"&&i instanceof ImageBitmap?Ca.getDataURL(i):i.data?{data:Array.from(i.data),width:i.width,height:i.height,type:i.data.constructor.name}:(Ce("Texture: Unable to serialize Texture."),{})}var V0=0,Jc=new R,en=class i extends On{constructor(e=i.DEFAULT_IMAGE,t=i.DEFAULT_MAPPING,n=qn,s=qn,r=Kt,o=ls,a=zn,l=dn,c=i.DEFAULT_ANISOTROPY,h=yi){super(),this.isTexture=!0,Object.defineProperty(this,"id",{value:V0++}),this.uuid=Gi(),this.name="",this.source=new zs(e),this.mipmaps=[],this.mapping=t,this.channel=0,this.wrapS=n,this.wrapT=s,this.magFilter=r,this.minFilter=o,this.anisotropy=c,this.format=a,this.internalFormat=null,this.type=l,this.offset=new ve(0,0),this.repeat=new ve(1,1),this.center=new ve(0,0),this.rotation=0,this.matrixAutoUpdate=!0,this.matrix=new Ue,this.generateMipmaps=!0,this.mipmapsAutoUpdate=!0,this.premultiplyAlpha=!1,this.flipY=!0,this.unpackAlignment=4,this.colorSpace=h,this.userData={},this.updateRanges=[],this.version=0,this.onUpdate=null,this.renderTarget=null,this.isRenderTargetTexture=!1,this.isArrayTexture=!!(e&&e.depth&&e.depth>1),this.pmremVersion=0,this.isPMREMTexture=!1,this.normalized=!1}get width(){return this.source.getSize(Jc).x}get height(){return this.source.getSize(Jc).y}get depth(){return this.source.getSize(Jc).z}get image(){return this.source.data}set image(e){this.source.data=e}updateMatrix(){this.matrix.setUvTransform(this.offset.x,this.offset.y,this.repeat.x,this.repeat.y,this.rotation,this.center.x,this.center.y)}addUpdateRange(e,t){this.updateRanges.push({start:e,count:t})}clearUpdateRanges(){this.updateRanges.length=0}clone(){return new this.constructor().copy(this)}copy(e){return this.name=e.name,this.source=e.source,this.mipmaps=e.mipmaps.slice(0),this.mapping=e.mapping,this.channel=e.channel,this.wrapS=e.wrapS,this.wrapT=e.wrapT,this.magFilter=e.magFilter,this.minFilter=e.minFilter,this.anisotropy=e.anisotropy,this.format=e.format,this.internalFormat=e.internalFormat,this.type=e.type,this.normalized=e.normalized,this.offset.copy(e.offset),this.repeat.copy(e.repeat),this.center.copy(e.center),this.rotation=e.rotation,this.matrixAutoUpdate=e.matrixAutoUpdate,this.matrix.copy(e.matrix),this.generateMipmaps=e.generateMipmaps,this.mipmapsAutoUpdate=e.mipmapsAutoUpdate,this.premultiplyAlpha=e.premultiplyAlpha,this.flipY=e.flipY,this.unpackAlignment=e.unpackAlignment,this.colorSpace=e.colorSpace,this.renderTarget=e.renderTarget,this.isRenderTargetTexture=e.isRenderTargetTexture,this.isPMREMTexture=e.isPMREMTexture,this.isArrayTexture=e.isArrayTexture,this.userData=JSON.parse(JSON.stringify(e.userData)),this.needsUpdate=!0,this}setValues(e){for(let t in e){let n=e[t];if(n===void 0){Ce(`Texture.setValues(): parameter '${t}' has value of undefined.`);continue}let s=this[t];if(s===void 0){Ce(`Texture.setValues(): property '${t}' does not exist.`);continue}s&&n&&s.isVector2&&n.isVector2||s&&n&&s.isVector3&&n.isVector3||s&&n&&s.isMatrix3&&n.isMatrix3?s.copy(n):this[t]=n}}toJSON(e){let t=e===void 0||typeof e=="string";if(!t&&e.textures[this.uuid]!==void 0)return e.textures[this.uuid];let n={metadata:{version:4.7,type:"Texture",generator:"Texture.toJSON"},uuid:this.uuid,name:this.name,image:this.source.toJSON(e).uuid,mapping:this.mapping,channel:this.channel,repeat:[this.repeat.x,this.repeat.y],offset:[this.offset.x,this.offset.y],center:[this.center.x,this.center.y],rotation:this.rotation,wrap:[this.wrapS,this.wrapT],format:this.format,internalFormat:this.internalFormat,type:this.type,normalized:this.normalized,colorSpace:this.colorSpace,minFilter:this.minFilter,magFilter:this.magFilter,anisotropy:this.anisotropy,flipY:this.flipY,generateMipmaps:this.generateMipmaps,mipmapsAutoUpdate:this.mipmapsAutoUpdate,premultiplyAlpha:this.premultiplyAlpha,unpackAlignment:this.unpackAlignment};return Object.keys(this.userData).length>0&&(n.userData=this.userData),t||(e.textures[this.uuid]=n),n}dispose(){this.dispatchEvent({type:"dispose"})}transformUv(e){if(this.mapping!==Vh)return e;if(e.applyMatrix3(this.matrix),e.x<0||e.x>1)switch(this.wrapS){case Aa:e.x=e.x-Math.floor(e.x);break;case qn:e.x=e.x<0?0:1;break;case Ta:Math.abs(Math.floor(e.x)%2)===1?e.x=Math.ceil(e.x)-e.x:e.x=e.x-Math.floor(e.x);break}if(e.y<0||e.y>1)switch(this.wrapT){case Aa:e.y=e.y-Math.floor(e.y);break;case qn:e.y=e.y<0?0:1;break;case Ta:Math.abs(Math.floor(e.y)%2)===1?e.y=Math.ceil(e.y)-e.y:e.y=e.y-Math.floor(e.y);break}return this.flipY&&(e.y=1-e.y),e}set needsUpdate(e){e===!0&&(this.version++,this.source.needsUpdate=!0)}set needsPMREMUpdate(e){e===!0&&this.pmremVersion++}};en.DEFAULT_IMAGE=null;en.DEFAULT_MAPPING=Vh;en.DEFAULT_ANISOTROPY=1;var tt=class{static{this.prototype.isVector4=!0}constructor(e=0,t=0,n=0,s=1){this.x=e,this.y=t,this.z=n,this.w=s}get width(){return this.z}set width(e){this.z=e}get height(){return this.w}set height(e){this.w=e}set(e,t,n,s){return this.x=e,this.y=t,this.z=n,this.w=s,this}setScalar(e){return this.x=e,this.y=e,this.z=e,this.w=e,this}setX(e){return this.x=e,this}setY(e){return this.y=e,this}setZ(e){return this.z=e,this}setW(e){return this.w=e,this}setComponent(e,t){switch(e){case 0:this.x=t;break;case 1:this.y=t;break;case 2:this.z=t;break;case 3:this.w=t;break;default:throw new Error("THREE.Vector4: index is out of range: "+e)}return this}getComponent(e){switch(e){case 0:return this.x;case 1:return this.y;case 2:return this.z;case 3:return this.w;default:throw new Error("THREE.Vector4: index is out of range: "+e)}}clone(){return new this.constructor(this.x,this.y,this.z,this.w)}copy(e){return this.x=e.x,this.y=e.y,this.z=e.z,this.w=e.w!==void 0?e.w:1,this}add(e){return this.x+=e.x,this.y+=e.y,this.z+=e.z,this.w+=e.w,this}addScalar(e){return this.x+=e,this.y+=e,this.z+=e,this.w+=e,this}addVectors(e,t){return this.x=e.x+t.x,this.y=e.y+t.y,this.z=e.z+t.z,this.w=e.w+t.w,this}addScaledVector(e,t){return this.x+=e.x*t,this.y+=e.y*t,this.z+=e.z*t,this.w+=e.w*t,this}sub(e){return this.x-=e.x,this.y-=e.y,this.z-=e.z,this.w-=e.w,this}subScalar(e){return this.x-=e,this.y-=e,this.z-=e,this.w-=e,this}subVectors(e,t){return this.x=e.x-t.x,this.y=e.y-t.y,this.z=e.z-t.z,this.w=e.w-t.w,this}multiply(e){return this.x*=e.x,this.y*=e.y,this.z*=e.z,this.w*=e.w,this}multiplyScalar(e){return this.x*=e,this.y*=e,this.z*=e,this.w*=e,this}applyMatrix4(e){let t=this.x,n=this.y,s=this.z,r=this.w,o=e.elements;return this.x=o[0]*t+o[4]*n+o[8]*s+o[12]*r,this.y=o[1]*t+o[5]*n+o[9]*s+o[13]*r,this.z=o[2]*t+o[6]*n+o[10]*s+o[14]*r,this.w=o[3]*t+o[7]*n+o[11]*s+o[15]*r,this}divide(e){return this.x/=e.x,this.y/=e.y,this.z/=e.z,this.w/=e.w,this}divideScalar(e){return this.multiplyScalar(1/e)}setAxisAngleFromQuaternion(e){let t=Oe(e.w,-1,1);this.w=2*Math.acos(t);let n=Math.sqrt(1-t*t);return n<1e-4?(this.x=1,this.y=0,this.z=0):(this.x=e.x/n,this.y=e.y/n,this.z=e.z/n),this}setAxisAngleFromRotationMatrix(e){let t,n,s,r,l=e.elements,c=l[0],h=l[4],d=l[8],u=l[1],p=l[5],m=l[9],y=l[2],x=l[6],f=l[10];if(Math.abs(h-u)<.01&&Math.abs(d-y)<.01&&Math.abs(m-x)<.01){if(Math.abs(h+u)<.1&&Math.abs(d+y)<.1&&Math.abs(m+x)<.1&&Math.abs(c+p+f-3)<.1)return this.set(1,0,0,0),this;t=Math.PI;let E=(c+1)/2,M=(p+1)/2,T=(f+1)/2,w=(h+u)/4,g=(d+y)/4,b=(m+x)/4;return E>M&&E>T?E<.01?(n=0,s=.707106781,r=.707106781):(n=Math.sqrt(E),s=w/n,r=g/n):M>T?M<.01?(n=.707106781,s=0,r=.707106781):(s=Math.sqrt(M),n=w/s,r=b/s):T<.01?(n=.707106781,s=.707106781,r=0):(r=Math.sqrt(T),n=g/r,s=b/r),this.set(n,s,r,t),this}let _=Math.sqrt((x-m)*(x-m)+(d-y)*(d-y)+(u-h)*(u-h));return Math.abs(_)<.001&&(_=1),this.x=(x-m)/_,this.y=(d-y)/_,this.z=(u-h)/_,this.w=Math.acos((c+p+f-1)/2),this}setFromMatrixPosition(e){let t=e.elements;return this.x=t[12],this.y=t[13],this.z=t[14],this.w=t[15],this}min(e){return this.x=Math.min(this.x,e.x),this.y=Math.min(this.y,e.y),this.z=Math.min(this.z,e.z),this.w=Math.min(this.w,e.w),this}max(e){return this.x=Math.max(this.x,e.x),this.y=Math.max(this.y,e.y),this.z=Math.max(this.z,e.z),this.w=Math.max(this.w,e.w),this}clamp(e,t){return this.x=Oe(this.x,e.x,t.x),this.y=Oe(this.y,e.y,t.y),this.z=Oe(this.z,e.z,t.z),this.w=Oe(this.w,e.w,t.w),this}clampScalar(e,t){return this.x=Oe(this.x,e,t),this.y=Oe(this.y,e,t),this.z=Oe(this.z,e,t),this.w=Oe(this.w,e,t),this}clampLength(e,t){let n=this.length();return this.divideScalar(n||1).multiplyScalar(Oe(n,e,t))}floor(){return this.x=Math.floor(this.x),this.y=Math.floor(this.y),this.z=Math.floor(this.z),this.w=Math.floor(this.w),this}ceil(){return this.x=Math.ceil(this.x),this.y=Math.ceil(this.y),this.z=Math.ceil(this.z),this.w=Math.ceil(this.w),this}round(){return this.x=Math.round(this.x),this.y=Math.round(this.y),this.z=Math.round(this.z),this.w=Math.round(this.w),this}roundToZero(){return this.x=Math.trunc(this.x),this.y=Math.trunc(this.y),this.z=Math.trunc(this.z),this.w=Math.trunc(this.w),this}negate(){return this.x=-this.x,this.y=-this.y,this.z=-this.z,this.w=-this.w,this}dot(e){return this.x*e.x+this.y*e.y+this.z*e.z+this.w*e.w}lengthSq(){return this.x*this.x+this.y*this.y+this.z*this.z+this.w*this.w}length(){return Math.sqrt(this.x*this.x+this.y*this.y+this.z*this.z+this.w*this.w)}manhattanLength(){return Math.abs(this.x)+Math.abs(this.y)+Math.abs(this.z)+Math.abs(this.w)}normalize(){return this.divideScalar(this.length()||1)}setLength(e){return this.normalize().multiplyScalar(e)}lerp(e,t){return this.x+=(e.x-this.x)*t,this.y+=(e.y-this.y)*t,this.z+=(e.z-this.z)*t,this.w+=(e.w-this.w)*t,this}lerpVectors(e,t,n){return this.x=e.x+(t.x-e.x)*n,this.y=e.y+(t.y-e.y)*n,this.z=e.z+(t.z-e.z)*n,this.w=e.w+(t.w-e.w)*n,this}equals(e){return e.x===this.x&&e.y===this.y&&e.z===this.z&&e.w===this.w}fromArray(e,t=0){return this.x=e[t],this.y=e[t+1],this.z=e[t+2],this.w=e[t+3],this}toArray(e=[],t=0){return e[t]=this.x,e[t+1]=this.y,e[t+2]=this.z,e[t+3]=this.w,e}fromBufferAttribute(e,t){return this.x=e.getX(t),this.y=e.getY(t),this.z=e.getZ(t),this.w=e.getW(t),this}random(){return this.x=Math.random(),this.y=Math.random(),this.z=Math.random(),this.w=Math.random(),this}*[Symbol.iterator](){yield this.x,yield this.y,yield this.z,yield this.w}},Pa=class extends On{constructor(e=1,t=1,n={}){super(),n=Object.assign({generateMipmaps:!1,internalFormat:null,minFilter:Kt,depthBuffer:!0,stencilBuffer:!1,resolveColorBuffer:!0,resolveDepthBuffer:!0,resolveStencilBuffer:!0,storeMultisampledColorBuffer:!0,storeMultisampledDepthBuffer:!0,storeMultisampledStencilBuffer:!0,depthTexture:null,samples:0,count:1,depth:1,multiview:!1,useArrayDepthTexture:!1},n),this.isRenderTarget=!0,this.width=e,this.height=t,this.depth=n.depth,this.scissor=new tt(0,0,e,t),this.scissorTest=!1,this.viewport=new tt(0,0,e,t),this.textures=[];let s=n.count;for(let r=0;r<s;r++)this.textures[r]=new en({width:e,height:t,depth:n.depth}),this.textures[r].isRenderTargetTexture=!0,this.textures[r].renderTarget=this;this._setTextureOptions(n),this.depthBuffer=n.depthBuffer,this.stencilBuffer=n.stencilBuffer,this.resolveColorBuffer=n.resolveColorBuffer,this.resolveDepthBuffer=n.resolveDepthBuffer,this.resolveStencilBuffer=n.resolveStencilBuffer,this.storeMultisampledColorBuffer=n.storeMultisampledColorBuffer,this.storeMultisampledDepthBuffer=n.storeMultisampledDepthBuffer,this.storeMultisampledStencilBuffer=n.storeMultisampledStencilBuffer,this._depthTexture=null,this.depthTexture=n.depthTexture,this.samples=n.samples,this.multiview=n.multiview,this.useArrayDepthTexture=n.useArrayDepthTexture}_setTextureOptions(e={}){let t={minFilter:Kt,generateMipmaps:!1,flipY:!1,internalFormat:null};e.mapping!==void 0&&(t.mapping=e.mapping),e.wrapS!==void 0&&(t.wrapS=e.wrapS),e.wrapT!==void 0&&(t.wrapT=e.wrapT),e.wrapR!==void 0&&(t.wrapR=e.wrapR),e.magFilter!==void 0&&(t.magFilter=e.magFilter),e.minFilter!==void 0&&(t.minFilter=e.minFilter),e.format!==void 0&&(t.format=e.format),e.type!==void 0&&(t.type=e.type),e.anisotropy!==void 0&&(t.anisotropy=e.anisotropy),e.colorSpace!==void 0&&(t.colorSpace=e.colorSpace),e.flipY!==void 0&&(t.flipY=e.flipY),e.generateMipmaps!==void 0&&(t.generateMipmaps=e.generateMipmaps),e.mipmapsAutoUpdate!==void 0&&(t.mipmapsAutoUpdate=e.mipmapsAutoUpdate),e.internalFormat!==void 0&&(t.internalFormat=e.internalFormat);for(let n=0;n<this.textures.length;n++)this.textures[n].setValues(t)}get texture(){return this.textures[0]}set texture(e){this.textures[0]=e}set depthTexture(e){this._depthTexture!==null&&this._depthTexture.renderTarget===this&&(this._depthTexture.renderTarget=null),e!==null&&e.renderTarget===null&&(e.renderTarget=this),this._depthTexture=e}get depthTexture(){return this._depthTexture}setSize(e,t,n=1){if(this.width!==e||this.height!==t||this.depth!==n){this.width=e,this.height=t,this.depth=n;for(let r=0,o=this.textures.length;r<o;r++){let a=this.textures[r],l=a.images?a.images[0]:a.image;l.width=e,l.height=t,l.depth=n,a.isData3DTexture!==!0&&(a.isArrayTexture=l.depth>1)}let s=this._depthTexture;this.textures.length===0&&s!==null&&s.renderTarget===this&&(s.image.width=e,s.image.height=t,s.image.depth=n),this.dispose()}this.viewport.set(0,0,e,t),this.scissor.set(0,0,e,t)}clone(){return new this.constructor().copy(this)}copy(e){this.width=e.width,this.height=e.height,this.depth=e.depth,this.scissor.copy(e.scissor),this.scissorTest=e.scissorTest,this.viewport.copy(e.viewport),this.textures.length=0;for(let t=0,n=e.textures.length;t<n;t++){this.textures[t]=e.textures[t].clone(),this.textures[t].isRenderTargetTexture=!0,this.textures[t].renderTarget=this;let s=Object.assign({},e.textures[t].image);this.textures[t].source=new zs(s)}if(this.depthBuffer=e.depthBuffer,this.stencilBuffer=e.stencilBuffer,this.resolveColorBuffer=e.resolveColorBuffer,this.resolveDepthBuffer=e.resolveDepthBuffer,this.resolveStencilBuffer=e.resolveStencilBuffer,this.storeMultisampledColorBuffer=e.storeMultisampledColorBuffer,this.storeMultisampledDepthBuffer=e.storeMultisampledDepthBuffer,this.storeMultisampledStencilBuffer=e.storeMultisampledStencilBuffer,e.depthTexture!==null)if(e.depthTexture.renderTarget===e){let t=e.depthTexture.clone();t.renderTarget=null,this.depthTexture=t}else this.depthTexture=e.depthTexture;else this.depthTexture=null;return this.samples=e.samples,this.multiview=e.multiview,this.useArrayDepthTexture=e.useArrayDepthTexture,this}dispose(){this.dispatchEvent({type:"dispose"})}},cn=class extends Pa{constructor(e=1,t=1,n={}){super(e,t,n),this.isWebGLRenderTarget=!0}},Ir=class extends en{constructor(e=null,t=1,n=1,s=1){super(null),this.isDataArrayTexture=!0,this.image={data:e,width:t,height:n,depth:s},this.magFilter=yt,this.minFilter=yt,this.wrapR=qn,this.generateMipmaps=!1,this.flipY=!1,this.unpackAlignment=1,this.layerUpdates=new Set}copy(e){return super.copy(e),this.wrapR=e.wrapR,this}addLayerUpdate(e){this.layerUpdates.add(e)}clearLayerUpdates(){this.layerUpdates.clear()}};var Ia=class extends en{constructor(e=null,t=1,n=1,s=1){super(null),this.isData3DTexture=!0,this.image={data:e,width:t,height:n,depth:s},this.magFilter=yt,this.minFilter=yt,this.wrapR=qn,this.generateMipmaps=!1,this.flipY=!1,this.unpackAlignment=1}copy(e){return super.copy(e),this.wrapR=e.wrapR,this}};var Ye=class i{static{this.prototype.isMatrix4=!0}constructor(e,t,n,s,r,o,a,l,c,h,d,u,p,m,y,x){this.elements=[1,0,0,0,0,1,0,0,0,0,1,0,0,0,0,1],e!==void 0&&this.set(e,t,n,s,r,o,a,l,c,h,d,u,p,m,y,x)}set(e,t,n,s,r,o,a,l,c,h,d,u,p,m,y,x){let f=this.elements;return f[0]=e,f[4]=t,f[8]=n,f[12]=s,f[1]=r,f[5]=o,f[9]=a,f[13]=l,f[2]=c,f[6]=h,f[10]=d,f[14]=u,f[3]=p,f[7]=m,f[11]=y,f[15]=x,this}identity(){return this.set(1,0,0,0,0,1,0,0,0,0,1,0,0,0,0,1),this}clone(){return new i().fromArray(this.elements)}copy(e){let t=this.elements,n=e.elements;return t[0]=n[0],t[1]=n[1],t[2]=n[2],t[3]=n[3],t[4]=n[4],t[5]=n[5],t[6]=n[6],t[7]=n[7],t[8]=n[8],t[9]=n[9],t[10]=n[10],t[11]=n[11],t[12]=n[12],t[13]=n[13],t[14]=n[14],t[15]=n[15],this}copyPosition(e){let t=this.elements,n=e.elements;return t[12]=n[12],t[13]=n[13],t[14]=n[14],this}setFromMatrix3(e){let t=e.elements;return this.set(t[0],t[3],t[6],0,t[1],t[4],t[7],0,t[2],t[5],t[8],0,0,0,0,1),this}extractBasis(e,t,n){return this.determinantAffine()===0?(e.set(1,0,0),t.set(0,1,0),n.set(0,0,1),this):(e.setFromMatrixColumn(this,0),t.setFromMatrixColumn(this,1),n.setFromMatrixColumn(this,2),this)}makeBasis(e,t,n){return this.set(e.x,t.x,n.x,0,e.y,t.y,n.y,0,e.z,t.z,n.z,0,0,0,0,1),this}extractRotation(e){if(e.determinantAffine()===0)return this.identity();let t=this.elements,n=e.elements,s=1/Ss.setFromMatrixColumn(e,0).length(),r=1/Ss.setFromMatrixColumn(e,1).length(),o=1/Ss.setFromMatrixColumn(e,2).length();return t[0]=n[0]*s,t[1]=n[1]*s,t[2]=n[2]*s,t[3]=0,t[4]=n[4]*r,t[5]=n[5]*r,t[6]=n[6]*r,t[7]=0,t[8]=n[8]*o,t[9]=n[9]*o,t[10]=n[10]*o,t[11]=0,t[12]=0,t[13]=0,t[14]=0,t[15]=1,this}makeRotationFromEuler(e){let t=this.elements,n=e.x,s=e.y,r=e.z,o=Math.cos(n),a=Math.sin(n),l=Math.cos(s),c=Math.sin(s),h=Math.cos(r),d=Math.sin(r);if(e.order==="XYZ"){let u=o*h,p=o*d,m=a*h,y=a*d;t[0]=l*h,t[4]=-l*d,t[8]=c,t[1]=p+m*c,t[5]=u-y*c,t[9]=-a*l,t[2]=y-u*c,t[6]=m+p*c,t[10]=o*l}else if(e.order==="YXZ"){let u=l*h,p=l*d,m=c*h,y=c*d;t[0]=u+y*a,t[4]=m*a-p,t[8]=o*c,t[1]=o*d,t[5]=o*h,t[9]=-a,t[2]=p*a-m,t[6]=y+u*a,t[10]=o*l}else if(e.order==="ZXY"){let u=l*h,p=l*d,m=c*h,y=c*d;t[0]=u-y*a,t[4]=-o*d,t[8]=m+p*a,t[1]=p+m*a,t[5]=o*h,t[9]=y-u*a,t[2]=-o*c,t[6]=a,t[10]=o*l}else if(e.order==="ZYX"){let u=o*h,p=o*d,m=a*h,y=a*d;t[0]=l*h,t[4]=m*c-p,t[8]=u*c+y,t[1]=l*d,t[5]=y*c+u,t[9]=p*c-m,t[2]=-c,t[6]=a*l,t[10]=o*l}else if(e.order==="YZX"){let u=o*l,p=o*c,m=a*l,y=a*c;t[0]=l*h,t[4]=y-u*d,t[8]=m*d+p,t[1]=d,t[5]=o*h,t[9]=-a*h,t[2]=-c*h,t[6]=p*d+m,t[10]=u-y*d}else if(e.order==="XZY"){let u=o*l,p=o*c,m=a*l,y=a*c;t[0]=l*h,t[4]=-d,t[8]=c*h,t[1]=u*d+y,t[5]=o*h,t[9]=p*d-m,t[2]=m*d-p,t[6]=a*h,t[10]=y*d+u}return t[3]=0,t[7]=0,t[11]=0,t[12]=0,t[13]=0,t[14]=0,t[15]=1,this}makeRotationFromQuaternion(e){return this.compose(G0,e,H0)}lookAt(e,t,n){let s=this.elements;return an.subVectors(e,t),an.lengthSq()===0&&(an.z=1),an.normalize(),Ti.crossVectors(n,an),Ti.lengthSq()===0&&(Math.abs(n.z)===1?an.x+=1e-4:an.z+=1e-4,an.normalize(),Ti.crossVectors(n,an)),Ti.normalize(),ko.crossVectors(an,Ti),s[0]=Ti.x,s[4]=ko.x,s[8]=an.x,s[1]=Ti.y,s[5]=ko.y,s[9]=an.y,s[2]=Ti.z,s[6]=ko.z,s[10]=an.z,this}multiply(e){return this.multiplyMatrices(this,e)}premultiply(e){return this.multiplyMatrices(e,this)}multiplyMatrices(e,t){let n=e.elements,s=t.elements,r=this.elements,o=n[0],a=n[4],l=n[8],c=n[12],h=n[1],d=n[5],u=n[9],p=n[13],m=n[2],y=n[6],x=n[10],f=n[14],_=n[3],E=n[7],M=n[11],T=n[15],w=s[0],g=s[4],b=s[8],I=s[12],C=s[1],U=s[5],F=s[9],L=s[13],k=s[2],z=s[6],W=s[10],O=s[14],Y=s[3],B=s[7],q=s[11],ae=s[15];return r[0]=o*w+a*C+l*k+c*Y,r[4]=o*g+a*U+l*z+c*B,r[8]=o*b+a*F+l*W+c*q,r[12]=o*I+a*L+l*O+c*ae,r[1]=h*w+d*C+u*k+p*Y,r[5]=h*g+d*U+u*z+p*B,r[9]=h*b+d*F+u*W+p*q,r[13]=h*I+d*L+u*O+p*ae,r[2]=m*w+y*C+x*k+f*Y,r[6]=m*g+y*U+x*z+f*B,r[10]=m*b+y*F+x*W+f*q,r[14]=m*I+y*L+x*O+f*ae,r[3]=_*w+E*C+M*k+T*Y,r[7]=_*g+E*U+M*z+T*B,r[11]=_*b+E*F+M*W+T*q,r[15]=_*I+E*L+M*O+T*ae,this}multiplyScalar(e){let t=this.elements;return t[0]*=e,t[4]*=e,t[8]*=e,t[12]*=e,t[1]*=e,t[5]*=e,t[9]*=e,t[13]*=e,t[2]*=e,t[6]*=e,t[10]*=e,t[14]*=e,t[3]*=e,t[7]*=e,t[11]*=e,t[15]*=e,this}determinant(){let e=this.elements,t=e[0],n=e[4],s=e[8],r=e[12],o=e[1],a=e[5],l=e[9],c=e[13],h=e[2],d=e[6],u=e[10],p=e[14],m=e[3],y=e[7],x=e[11],f=e[15],_=l*p-c*u,E=a*p-c*d,M=a*u-l*d,T=o*p-c*h,w=o*u-l*h,g=o*d-a*h;return t*(y*_-x*E+f*M)-n*(m*_-x*T+f*w)+s*(m*E-y*T+f*g)-r*(m*M-y*w+x*g)}determinantAffine(){let e=this.elements,t=e[0],n=e[4],s=e[8],r=e[1],o=e[5],a=e[9],l=e[2],c=e[6],h=e[10];return t*(o*h-a*c)-n*(r*h-a*l)+s*(r*c-o*l)}transpose(){let e=this.elements,t;return t=e[1],e[1]=e[4],e[4]=t,t=e[2],e[2]=e[8],e[8]=t,t=e[6],e[6]=e[9],e[9]=t,t=e[3],e[3]=e[12],e[12]=t,t=e[7],e[7]=e[13],e[13]=t,t=e[11],e[11]=e[14],e[14]=t,this}setPosition(e,t,n){let s=this.elements;return e.isVector3?(s[12]=e.x,s[13]=e.y,s[14]=e.z):(s[12]=e,s[13]=t,s[14]=n),this}invert(){let e=this.elements,t=e[0],n=e[1],s=e[2],r=e[3],o=e[4],a=e[5],l=e[6],c=e[7],h=e[8],d=e[9],u=e[10],p=e[11],m=e[12],y=e[13],x=e[14],f=e[15],_=t*a-n*o,E=t*l-s*o,M=t*c-r*o,T=n*l-s*a,w=n*c-r*a,g=s*c-r*l,b=h*y-d*m,I=h*x-u*m,C=h*f-p*m,U=d*x-u*y,F=d*f-p*y,L=u*f-p*x,k=_*L-E*F+M*U+T*C-w*I+g*b;if(k===0)return this.set(0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0);let z=1/k;return e[0]=(a*L-l*F+c*U)*z,e[1]=(s*F-n*L-r*U)*z,e[2]=(y*g-x*w+f*T)*z,e[3]=(u*w-d*g-p*T)*z,e[4]=(l*C-o*L-c*I)*z,e[5]=(t*L-s*C+r*I)*z,e[6]=(x*M-m*g-f*E)*z,e[7]=(h*g-u*M+p*E)*z,e[8]=(o*F-a*C+c*b)*z,e[9]=(n*C-t*F-r*b)*z,e[10]=(m*w-y*M+f*_)*z,e[11]=(d*M-h*w-p*_)*z,e[12]=(a*I-o*U-l*b)*z,e[13]=(t*U-n*I+s*b)*z,e[14]=(y*E-m*T-x*_)*z,e[15]=(h*T-d*E+u*_)*z,this}scale(e){let t=this.elements,n=e.x,s=e.y,r=e.z;return t[0]*=n,t[4]*=s,t[8]*=r,t[1]*=n,t[5]*=s,t[9]*=r,t[2]*=n,t[6]*=s,t[10]*=r,t[3]*=n,t[7]*=s,t[11]*=r,this}getMaxScaleOnAxis(){let e=this.elements,t=e[0]*e[0]+e[1]*e[1]+e[2]*e[2],n=e[4]*e[4]+e[5]*e[5]+e[6]*e[6],s=e[8]*e[8]+e[9]*e[9]+e[10]*e[10];return Math.sqrt(Math.max(t,n,s))}makeTranslation(e,t,n){return e.isVector3?this.set(1,0,0,e.x,0,1,0,e.y,0,0,1,e.z,0,0,0,1):this.set(1,0,0,e,0,1,0,t,0,0,1,n,0,0,0,1),this}makeRotationX(e){let t=Math.cos(e),n=Math.sin(e);return this.set(1,0,0,0,0,t,-n,0,0,n,t,0,0,0,0,1),this}makeRotationY(e){let t=Math.cos(e),n=Math.sin(e);return this.set(t,0,n,0,0,1,0,0,-n,0,t,0,0,0,0,1),this}makeRotationZ(e){let t=Math.cos(e),n=Math.sin(e);return this.set(t,-n,0,0,n,t,0,0,0,0,1,0,0,0,0,1),this}makeRotationAxis(e,t){let n=Math.cos(t),s=Math.sin(t),r=1-n,o=e.x,a=e.y,l=e.z,c=r*o,h=r*a;return this.set(c*o+n,c*a-s*l,c*l+s*a,0,c*a+s*l,h*a+n,h*l-s*o,0,c*l-s*a,h*l+s*o,r*l*l+n,0,0,0,0,1),this}makeScale(e,t,n){return this.set(e,0,0,0,0,t,0,0,0,0,n,0,0,0,0,1),this}makeShear(e,t,n,s,r,o){return this.set(1,n,r,0,e,1,o,0,t,s,1,0,0,0,0,1),this}compose(e,t,n){let s=this.elements,r=t._x,o=t._y,a=t._z,l=t._w,c=r+r,h=o+o,d=a+a,u=r*c,p=r*h,m=r*d,y=o*h,x=o*d,f=a*d,_=l*c,E=l*h,M=l*d,T=n.x,w=n.y,g=n.z;return s[0]=(1-(y+f))*T,s[1]=(p+M)*T,s[2]=(m-E)*T,s[3]=0,s[4]=(p-M)*w,s[5]=(1-(u+f))*w,s[6]=(x+_)*w,s[7]=0,s[8]=(m+E)*g,s[9]=(x-_)*g,s[10]=(1-(u+y))*g,s[11]=0,s[12]=e.x,s[13]=e.y,s[14]=e.z,s[15]=1,this}decompose(e,t,n){let s=this.elements;e.x=s[12],e.y=s[13],e.z=s[14];let r=this.determinantAffine();if(r===0)return n.set(1,1,1),t.identity(),this;let o=Ss.set(s[0],s[1],s[2]).length(),a=Ss.set(s[4],s[5],s[6]).length(),l=Ss.set(s[8],s[9],s[10]).length();r<0&&(o=-o),Dn.copy(this);let c=1/o,h=1/a,d=1/l;return Dn.elements[0]*=c,Dn.elements[1]*=c,Dn.elements[2]*=c,Dn.elements[4]*=h,Dn.elements[5]*=h,Dn.elements[6]*=h,Dn.elements[8]*=d,Dn.elements[9]*=d,Dn.elements[10]*=d,t.setFromRotationMatrix(Dn),n.x=o,n.y=a,n.z=l,this}makePerspective(e,t,n,s,r,o,a=Mn,l=!1){let c=this.elements,h=2*r/(t-e),d=2*r/(n-s),u=(t+e)/(t-e),p=(n+s)/(n-s),m,y;if(l)m=r/(o-r),y=o*r/(o-r);else if(a===Mn)m=-(o+r)/(o-r),y=-2*o*r/(o-r);else if(a===Rr)m=-o/(o-r),y=-o*r/(o-r);else throw new Error("THREE.Matrix4.makePerspective(): Invalid coordinate system: "+a);return c[0]=h,c[4]=0,c[8]=u,c[12]=0,c[1]=0,c[5]=d,c[9]=p,c[13]=0,c[2]=0,c[6]=0,c[10]=m,c[14]=y,c[3]=0,c[7]=0,c[11]=-1,c[15]=0,this}makeOrthographic(e,t,n,s,r,o,a=Mn,l=!1){let c=this.elements,h=2/(t-e),d=2/(n-s),u=-(t+e)/(t-e),p=-(n+s)/(n-s),m,y;if(l)m=1/(o-r),y=o/(o-r);else if(a===Mn)m=-2/(o-r),y=-(o+r)/(o-r);else if(a===Rr)m=-1/(o-r),y=-r/(o-r);else throw new Error("THREE.Matrix4.makeOrthographic(): Invalid coordinate system: "+a);return c[0]=h,c[4]=0,c[8]=0,c[12]=u,c[1]=0,c[5]=d,c[9]=0,c[13]=p,c[2]=0,c[6]=0,c[10]=m,c[14]=y,c[3]=0,c[7]=0,c[11]=0,c[15]=1,this}equals(e){let t=this.elements,n=e.elements;for(let s=0;s<16;s++)if(t[s]!==n[s])return!1;return!0}fromArray(e,t=0){for(let n=0;n<16;n++)this.elements[n]=e[n+t];return this}toArray(e=[],t=0){let n=this.elements;return e[t]=n[0],e[t+1]=n[1],e[t+2]=n[2],e[t+3]=n[3],e[t+4]=n[4],e[t+5]=n[5],e[t+6]=n[6],e[t+7]=n[7],e[t+8]=n[8],e[t+9]=n[9],e[t+10]=n[10],e[t+11]=n[11],e[t+12]=n[12],e[t+13]=n[13],e[t+14]=n[14],e[t+15]=n[15],e}},Ss=new R,Dn=new Ye,G0=new R(0,0,0),H0=new R(1,1,1),Ti=new R,ko=new R,an=new R,Dd=new Ye,Nd=new Lt,Ii=class i{constructor(e=0,t=0,n=0,s=i.DEFAULT_ORDER){this.isEuler=!0,this._x=e,this._y=t,this._z=n,this._order=s}get x(){return this._x}set x(e){this._x=e,this._onChangeCallback()}get y(){return this._y}set y(e){this._y=e,this._onChangeCallback()}get z(){return this._z}set z(e){this._z=e,this._onChangeCallback()}get order(){return this._order}set order(e){this._order=e,this._onChangeCallback()}set(e,t,n,s=this._order){return this._x=e,this._y=t,this._z=n,this._order=s,this._onChangeCallback(),this}clone(){return new this.constructor(this._x,this._y,this._z,this._order)}copy(e){return this._x=e._x,this._y=e._y,this._z=e._z,this._order=e._order,this._onChangeCallback(),this}setFromRotationMatrix(e,t=this._order,n=!0){let s=e.elements,r=s[0],o=s[4],a=s[8],l=s[1],c=s[5],h=s[9],d=s[2],u=s[6],p=s[10];switch(t){case"XYZ":this._y=Math.asin(Oe(a,-1,1)),Math.abs(a)<.9999999?(this._x=Math.atan2(-h,p),this._z=Math.atan2(-o,r)):(this._x=Math.atan2(u,c),this._z=0);break;case"YXZ":this._x=Math.asin(-Oe(h,-1,1)),Math.abs(h)<.9999999?(this._y=Math.atan2(a,p),this._z=Math.atan2(l,c)):(this._y=Math.atan2(-d,r),this._z=0);break;case"ZXY":this._x=Math.asin(Oe(u,-1,1)),Math.abs(u)<.9999999?(this._y=Math.atan2(-d,p),this._z=Math.atan2(-o,c)):(this._y=0,this._z=Math.atan2(l,r));break;case"ZYX":this._y=Math.asin(-Oe(d,-1,1)),Math.abs(d)<.9999999?(this._x=Math.atan2(u,p),this._z=Math.atan2(l,r)):(this._x=0,this._z=Math.atan2(-o,c));break;case"YZX":this._z=Math.asin(Oe(l,-1,1)),Math.abs(l)<.9999999?(this._x=Math.atan2(-h,c),this._y=Math.atan2(-d,r)):(this._x=0,this._y=Math.atan2(a,p));break;case"XZY":this._z=Math.asin(-Oe(o,-1,1)),Math.abs(o)<.9999999?(this._x=Math.atan2(u,c),this._y=Math.atan2(a,r)):(this._x=Math.atan2(-h,p),this._y=0);break;default:Ce("Euler: .setFromRotationMatrix() encountered an unknown order: "+t)}return this._order=t,n===!0&&this._onChangeCallback(),this}setFromQuaternion(e,t,n){return Dd.makeRotationFromQuaternion(e),this.setFromRotationMatrix(Dd,t,n)}setFromVector3(e,t=this._order){return this.set(e.x,e.y,e.z,t)}reorder(e){return Nd.setFromEuler(this),this.setFromQuaternion(Nd,e)}equals(e){return e._x===this._x&&e._y===this._y&&e._z===this._z&&e._order===this._order}fromArray(e){return this._x=e[0],this._y=e[1],this._z=e[2],e[3]!==void 0&&(this._order=e[3]),this._onChangeCallback(),this}toArray(e=[],t=0){return e[t]=this._x,e[t+1]=this._y,e[t+2]=this._z,e[t+3]=this._order,e}_onChange(e){return this._onChangeCallback=e,this}_onChangeCallback(){}*[Symbol.iterator](){yield this._x,yield this._y,yield this._z,yield this._order}};Ii.DEFAULT_ORDER="XYZ";var Lr=class{constructor(){this.mask=1}set(e){this.mask=(1<<e|0)>>>0}enable(e){this.mask|=1<<e|0}enableAll(){this.mask=-1}toggle(e){this.mask^=1<<e|0}disable(e){this.mask&=~(1<<e|0)}disableAll(){this.mask=0}test(e){return(this.mask&e.mask)!==0}isEnabled(e){return(this.mask&(1<<e|0))!==0}},W0=0,Ud=new R,Ms=new Lt,ai=new Ye,zo=new R,xr=new R,X0=new R,Y0=new Lt,Fd=new R(1,0,0),Od=new R(0,1,0),Bd=new R(0,0,1),kd={type:"added"},q0={type:"removed"},ws={type:"childadded",child:null},Kc={type:"childremoved",child:null},Qc=!0,eh=!0,wn=class i extends On{constructor(){super(),this.isObject3D=!0,Object.defineProperty(this,"id",{value:W0++}),this.uuid=Gi(),this.name="",this.type="Object3D",this.parent=null,this.children=[],this.up=i.DEFAULT_UP.clone();let e=new R,t=new Ii,n=new Lt,s=new R(1,1,1);function r(){n.setFromEuler(t,!1)}function o(){t.setFromQuaternion(n,void 0,!1)}t._onChange(r),n._onChange(o),Object.defineProperties(this,{position:{configurable:!0,enumerable:!0,value:e},rotation:{configurable:!0,enumerable:!0,value:t},quaternion:{configurable:!0,enumerable:!0,value:n},scale:{configurable:!0,enumerable:!0,value:s},modelViewMatrix:{value:new Ye},normalMatrix:{value:new Ue}}),this.matrix=new Ye,this.matrixWorld=new Ye,this.matrixAutoUpdate=Qc,this.matrixWorldAutoUpdate=eh,this.matrixWorldNeedsUpdate=!1,this.layers=new Lr,this.visible=!0,this.castShadow=!1,this.receiveShadow=!1,this.frustumCulled=!0,this.renderOrder=0,this.animations=[],this.customDepthMaterial=void 0,this.customDistanceMaterial=void 0,this.static=!1,this.userData={},this.pivot=null}onBeforeShadow(){}onAfterShadow(){}onBeforeRender(){}onAfterRender(){}applyMatrix4(e){this.matrixAutoUpdate&&this.updateMatrix(),this.matrix.premultiply(e),this.matrix.decompose(this.position,this.quaternion,this.scale),this.pivot!==null&&this.position.copy(this.pivot).applyMatrix4(this.matrix).sub(this.pivot)}applyQuaternion(e){return this.quaternion.premultiply(e),this}setRotationFromAxisAngle(e,t){this.quaternion.setFromAxisAngle(e,t)}setRotationFromEuler(e){this.quaternion.setFromEuler(e,!0)}setRotationFromMatrix(e){this.quaternion.setFromRotationMatrix(e)}setRotationFromQuaternion(e){this.quaternion.copy(e)}rotateOnAxis(e,t){return Ms.setFromAxisAngle(e,t),this.quaternion.multiply(Ms),this}rotateOnWorldAxis(e,t){return Ms.setFromAxisAngle(e,t),this.quaternion.premultiply(Ms),this}rotateX(e){return this.rotateOnAxis(Fd,e)}rotateY(e){return this.rotateOnAxis(Od,e)}rotateZ(e){return this.rotateOnAxis(Bd,e)}translateOnAxis(e,t){return Ud.copy(e).applyQuaternion(this.quaternion),this.position.add(Ud.multiplyScalar(t)),this}translateX(e){return this.translateOnAxis(Fd,e)}translateY(e){return this.translateOnAxis(Od,e)}translateZ(e){return this.translateOnAxis(Bd,e)}localToWorld(e){return this.updateWorldMatrix(!0,!1),e.applyMatrix4(this.matrixWorld)}worldToLocal(e){return this.updateWorldMatrix(!0,!1),e.applyMatrix4(ai.copy(this.matrixWorld).invert())}lookAt(e,t,n){e.isVector3?zo.copy(e):zo.set(e,t,n);let s=this.parent;this.updateWorldMatrix(!0,!1),xr.setFromMatrixPosition(this.matrixWorld),this.isCamera||this.isLight?ai.lookAt(xr,zo,this.up):ai.lookAt(zo,xr,this.up),this.quaternion.setFromRotationMatrix(ai),s&&(ai.extractRotation(s.matrixWorld),Ms.setFromRotationMatrix(ai),this.quaternion.premultiply(Ms.invert()))}add(e){if(arguments.length>1){for(let t=0;t<arguments.length;t++)this.add(arguments[t]);return this}return e===this?(De("Object3D.add: object can't be added as a child of itself.",e),this):(e&&e.isObject3D?(e.removeFromParent(),e.parent=this,this.children.push(e),e.dispatchEvent(kd),ws.child=e,this.dispatchEvent(ws),ws.child=null):De("Object3D.add: object not an instance of THREE.Object3D.",e),this)}remove(e){if(arguments.length>1){for(let n=0;n<arguments.length;n++)this.remove(arguments[n]);return this}let t=this.children.indexOf(e);return t!==-1&&(e.parent=null,this.children.splice(t,1),e.dispatchEvent(q0),Kc.child=e,this.dispatchEvent(Kc),Kc.child=null),this}removeFromParent(){let e=this.parent;return e!==null&&e.remove(this),this}clear(){return this.remove(...this.children)}attach(e){return this.updateWorldMatrix(!0,!1),ai.copy(this.matrixWorld).invert(),e.parent!==null&&(e.parent.updateWorldMatrix(!0,!1),ai.multiply(e.parent.matrixWorld)),e.applyMatrix4(ai),e.removeFromParent(),e.parent=this,this.children.push(e),e.updateWorldMatrix(!1,!0),e.dispatchEvent(kd),ws.child=e,this.dispatchEvent(ws),ws.child=null,this}getObjectById(e){return this.getObjectByProperty("id",e)}getObjectByName(e){return this.getObjectByProperty("name",e)}getObjectByProperty(e,t){if(this[e]===t)return this;for(let n=0,s=this.children.length;n<s;n++){let o=this.children[n].getObjectByProperty(e,t);if(o!==void 0)return o}}getObjectsByProperty(e,t,n=[]){this[e]===t&&n.push(this);let s=this.children;for(let r=0,o=s.length;r<o;r++)s[r].getObjectsByProperty(e,t,n);return n}getWorldPosition(e){return this.updateWorldMatrix(!0,!1),e.setFromMatrixPosition(this.matrixWorld)}getWorldQuaternion(e){return this.updateWorldMatrix(!0,!1),this.matrixWorld.decompose(xr,e,X0),e}getWorldScale(e){return this.updateWorldMatrix(!0,!1),this.matrixWorld.decompose(xr,Y0,e),e}getWorldDirection(e){this.updateWorldMatrix(!0,!1);let t=this.matrixWorld.elements;return e.set(t[8],t[9],t[10]).normalize()}raycast(){}intersectsFrustum(){return!0}traverse(e){e(this);let t=this.children;for(let n=0,s=t.length;n<s;n++)t[n].traverse(e)}traverseVisible(e){if(this.visible===!1)return;e(this);let t=this.children;for(let n=0,s=t.length;n<s;n++)t[n].traverseVisible(e)}traverseAncestors(e){let t=this.parent;t!==null&&(e(t),t.traverseAncestors(e))}updateMatrix(){this.matrix.compose(this.position,this.quaternion,this.scale);let e=this.pivot;if(e!==null){let t=e.x,n=e.y,s=e.z,r=this.matrix.elements;r[12]+=t-r[0]*t-r[4]*n-r[8]*s,r[13]+=n-r[1]*t-r[5]*n-r[9]*s,r[14]+=s-r[2]*t-r[6]*n-r[10]*s}this.matrixWorldNeedsUpdate=!0}updateMatrixWorld(e){this.matrixAutoUpdate&&this.updateMatrix(),(this.matrixWorldNeedsUpdate||e)&&(this.matrixWorldAutoUpdate===!0&&(this.parent===null?this.matrixWorld.copy(this.matrix):this.matrixWorld.multiplyMatrices(this.parent.matrixWorld,this.matrix)),this.matrixWorldNeedsUpdate=!1,e=!0);let t=this.children;for(let n=0,s=t.length;n<s;n++)t[n].updateMatrixWorld(e)}updateWorldMatrix(e,t,n=!1){let s=this.parent;if(e===!0&&s!==null&&s.updateWorldMatrix(!0,!1)===!0&&(n=!0),this.matrixAutoUpdate&&this.updateMatrix(),(this.matrixWorldNeedsUpdate||n)&&(this.matrixWorldAutoUpdate===!0&&(this.parent===null?this.matrixWorld.copy(this.matrix):this.matrixWorld.multiplyMatrices(this.parent.matrixWorld,this.matrix)),this.matrixWorldNeedsUpdate=!1,n=!0),t===!0){let r=this.children;for(let o=0,a=r.length;o<a;o++)r[o].updateWorldMatrix(!1,!0,n)}return n}toJSON(e){let t=e===void 0||typeof e=="string",n={};t&&(e={geometries:{},materials:{},textures:{},images:{},shapes:{},skeletons:{},animations:{},nodes:{}},n.metadata={version:4.7,type:"Object",generator:"Object3D.toJSON"});let s={};s.uuid=this.uuid,s.type=this.type,s.name=this.name,s.castShadow=this.castShadow,s.receiveShadow=this.receiveShadow,s.visible=this.visible,s.frustumCulled=this.frustumCulled,s.renderOrder=this.renderOrder,s.static=this.static,s.matrixAutoUpdate=this.matrixAutoUpdate,s.matrixWorldAutoUpdate=this.matrixWorldAutoUpdate,Object.keys(this.userData).length>0&&(s.userData=this.userData),s.layers=this.layers.mask,s.matrix=this.matrix.toArray(),s.up=this.up.toArray(),this.pivot!==null&&(s.pivot=this.pivot.toArray()),this.morphTargetDictionary!==void 0&&(s.morphTargetDictionary=Object.assign({},this.morphTargetDictionary)),this.morphTargetInfluences!==void 0&&(s.morphTargetInfluences=this.morphTargetInfluences.slice()),this.isMesh&&(s.count=this.count),this.isInstancedMesh&&(s.type="InstancedMesh",s.instanceMatrix=this.instanceMatrix.toJSON(),this.instanceColor!==null&&(s.instanceColor=this.instanceColor.toJSON()),this.morphTexture!==null&&(s.morphTexture=this.morphTexture.toJSON(e))),this.isBatchedMesh&&(s.type="BatchedMesh",s.perObjectFrustumCulled=this.perObjectFrustumCulled,s.sortObjects=this.sortObjects,s.drawRanges=this._drawRanges,s.reservedRanges=this._reservedRanges,s.geometryInfo=this._geometryInfo.map(a=>({...a,boundingBox:a.boundingBox?a.boundingBox.toJSON():void 0,boundingSphere:a.boundingSphere?a.boundingSphere.toJSON():void 0})),s.instanceInfo=this._instanceInfo.map(a=>({...a})),s.availableInstanceIds=this._availableInstanceIds.slice(),s.availableGeometryIds=this._availableGeometryIds.slice(),s.nextIndexStart=this._nextIndexStart,s.nextVertexStart=this._nextVertexStart,s.geometryCount=this._geometryCount,s.maxInstanceCount=this._maxInstanceCount,s.maxVertexCount=this._maxVertexCount,s.maxIndexCount=this._maxIndexCount,s.geometryInitialized=this._geometryInitialized,s.matricesTexture=this._matricesTexture.toJSON(e),s.indirectTexture=this._indirectTexture.toJSON(e),this._colorsTexture!==null&&(s.colorsTexture=this._colorsTexture.toJSON(e)),this.boundingSphere!==null&&(s.boundingSphere=this.boundingSphere.toJSON()),this.boundingBox!==null&&(s.boundingBox=this.boundingBox.toJSON()));function r(a,l){return a[l.uuid]===void 0&&(a[l.uuid]=l.toJSON(e)),l.uuid}if(this.isScene)this.background&&(this.background.isColor?s.background=this.background.toJSON():this.background.isTexture&&(s.background=this.background.toJSON(e).uuid)),this.environment&&this.environment.isTexture&&this.environment.isRenderTargetTexture!==!0&&(s.environment=this.environment.toJSON(e).uuid);else if(this.isMesh||this.isLine||this.isPoints){s.geometry=r(e.geometries,this.geometry);let a=this.geometry.parameters;if(a!==void 0&&a.shapes!==void 0){let l=a.shapes;if(Array.isArray(l))for(let c=0,h=l.length;c<h;c++){let d=l[c];r(e.shapes,d)}else r(e.shapes,l)}}if(this.isSkinnedMesh&&(s.bindMode=this.bindMode,s.bindMatrix=this.bindMatrix.toArray(),this.skeleton!==void 0&&(r(e.skeletons,this.skeleton),s.skeleton=this.skeleton.uuid)),this.material!==void 0)if(Array.isArray(this.material)){let a=[];for(let l=0,c=this.material.length;l<c;l++)a.push(r(e.materials,this.material[l]));s.material=a}else s.material=r(e.materials,this.material);if(this.children.length>0){s.children=[];for(let a=0;a<this.children.length;a++)s.children.push(this.children[a].toJSON(e).object)}if(this.animations.length>0){s.animations=[];for(let a=0;a<this.animations.length;a++){let l=this.animations[a];s.animations.push(r(e.animations,l))}}if(t){let a=o(e.geometries),l=o(e.materials),c=o(e.textures),h=o(e.images),d=o(e.shapes),u=o(e.skeletons),p=o(e.animations),m=o(e.nodes);a.length>0&&(n.geometries=a),l.length>0&&(n.materials=l),c.length>0&&(n.textures=c),h.length>0&&(n.images=h),d.length>0&&(n.shapes=d),u.length>0&&(n.skeletons=u),p.length>0&&(n.animations=p),m.length>0&&(n.nodes=m)}return n.object=s,n;function o(a){let l=[];for(let c in a){let h=a[c];delete h.metadata,l.push(h)}return l}}clone(e){return new this.constructor().copy(this,e)}copy(e,t=!0){if(this.name=e.name,this.up.copy(e.up),this.position.copy(e.position),this.rotation.order=e.rotation.order,this.quaternion.copy(e.quaternion),this.scale.copy(e.scale),this.pivot=e.pivot!==null?e.pivot.clone():null,this.matrix.copy(e.matrix),this.matrixWorld.copy(e.matrixWorld),this.matrixAutoUpdate=e.matrixAutoUpdate,this.matrixWorldAutoUpdate=e.matrixWorldAutoUpdate,this.matrixWorldNeedsUpdate=e.matrixWorldNeedsUpdate,this.layers.mask=e.layers.mask,this.visible=e.visible,this.castShadow=e.castShadow,this.receiveShadow=e.receiveShadow,this.frustumCulled=e.frustumCulled,this.renderOrder=e.renderOrder,this.static=e.static,this.animations=e.animations.slice(),this.userData=JSON.parse(JSON.stringify(e.userData)),t===!0)for(let n=0;n<e.children.length;n++){let s=e.children[n];this.add(s.clone())}return this}dispose(){this.dispatchEvent({type:"dispose"})}static get DEFAULT_MATRIX_AUTO_UPDATE(){return $n('Object3D: "DEFAULT_MATRIX_AUTO_UPDATE" has been deprecated. Set "matrixAutoUpdate" per object instead.'),Qc}static set DEFAULT_MATRIX_AUTO_UPDATE(e){$n('Object3D: "DEFAULT_MATRIX_AUTO_UPDATE" has been deprecated. Set "matrixAutoUpdate" per object instead.'),Qc=e}static get DEFAULT_MATRIX_WORLD_AUTO_UPDATE(){return $n('Object3D: "DEFAULT_MATRIX_WORLD_AUTO_UPDATE" has been deprecated. Set "matrixWorldAutoUpdate" per object instead.'),eh}static set DEFAULT_MATRIX_WORLD_AUTO_UPDATE(e){$n('Object3D: "DEFAULT_MATRIX_WORLD_AUTO_UPDATE" has been deprecated. Set "matrixWorldAutoUpdate" per object instead.'),eh=e}};wn.DEFAULT_UP=new R(0,1,0);var mt=class extends wn{constructor(){super(),this.isGroup=!0,this.type="Group"}},$0={type:"move"},Vs=class{constructor(){this._targetRay=null,this._grip=null,this._hand=null}getHandSpace(){return this._hand===null&&(this._hand=new mt,this._hand.matrixAutoUpdate=!1,this._hand.visible=!1,this._hand.joints={},this._hand.inputState={pinching:!1}),this._hand}getTargetRaySpace(){return this._targetRay===null&&(this._targetRay=new mt,this._targetRay.matrixAutoUpdate=!1,this._targetRay.visible=!1,this._targetRay.hasLinearVelocity=!1,this._targetRay.linearVelocity=new R,this._targetRay.hasAngularVelocity=!1,this._targetRay.angularVelocity=new R),this._targetRay}getGripSpace(){return this._grip===null&&(this._grip=new mt,this._grip.matrixAutoUpdate=!1,this._grip.visible=!1,this._grip.hasLinearVelocity=!1,this._grip.linearVelocity=new R,this._grip.hasAngularVelocity=!1,this._grip.angularVelocity=new R,this._grip.eventsEnabled=!1),this._grip}dispatchEvent(e){return this._targetRay!==null&&this._targetRay.dispatchEvent(e),this._grip!==null&&this._grip.dispatchEvent(e),this._hand!==null&&this._hand.dispatchEvent(e),this}connect(e){if(e&&e.hand){let t=this._hand;if(t)for(let n of e.hand.values())this._getHandJoint(t,n)}return this.dispatchEvent({type:"connected",data:e}),this}disconnect(e){return this.dispatchEvent({type:"disconnected",data:e}),this._targetRay!==null&&(this._targetRay.visible=!1),this._grip!==null&&(this._grip.visible=!1),this._hand!==null&&(this._hand.visible=!1),this}update(e,t,n){let s=null,r=null,o=null,a=this._targetRay,l=this._grip,c=this._hand;if(e&&t.session.visibilityState!=="visible-blurred"){if(c&&e.hand){o=!0;for(let y of e.hand.values()){let x=t.getJointPose(y,n),f=this._getHandJoint(c,y);x!==null&&(f.matrix.fromArray(x.transform.matrix),f.matrix.decompose(f.position,f.quaternion,f.scale),f.matrixWorldNeedsUpdate=!0,f.jointRadius=x.radius),f.visible=x!==null}let h=c.joints["index-finger-tip"],d=c.joints["thumb-tip"],u=h.position.distanceTo(d.position),p=.02,m=.005;c.inputState.pinching&&u>p+m?(c.inputState.pinching=!1,this.dispatchEvent({type:"pinchend",handedness:e.handedness,target:this})):!c.inputState.pinching&&u<=p-m&&(c.inputState.pinching=!0,this.dispatchEvent({type:"pinchstart",handedness:e.handedness,target:this}))}else l!==null&&e.gripSpace&&(r=t.getPose(e.gripSpace,n),r!==null&&(l.matrix.fromArray(r.transform.matrix),l.matrix.decompose(l.position,l.quaternion,l.scale),l.matrixWorldNeedsUpdate=!0,r.linearVelocity?(l.hasLinearVelocity=!0,l.linearVelocity.copy(r.linearVelocity)):l.hasLinearVelocity=!1,r.angularVelocity?(l.hasAngularVelocity=!0,l.angularVelocity.copy(r.angularVelocity)):l.hasAngularVelocity=!1,l.eventsEnabled&&l.dispatchEvent({type:"gripUpdated",data:e,target:this})));a!==null&&(s=t.getPose(e.targetRaySpace,n),s===null&&r!==null&&(s=r),s!==null&&(a.matrix.fromArray(s.transform.matrix),a.matrix.decompose(a.position,a.quaternion,a.scale),a.matrixWorldNeedsUpdate=!0,s.linearVelocity?(a.hasLinearVelocity=!0,a.linearVelocity.copy(s.linearVelocity)):a.hasLinearVelocity=!1,s.angularVelocity?(a.hasAngularVelocity=!0,a.angularVelocity.copy(s.angularVelocity)):a.hasAngularVelocity=!1,this.dispatchEvent($0)))}return a!==null&&(a.visible=s!==null),l!==null&&(l.visible=r!==null),c!==null&&(c.visible=o!==null),this}_getHandJoint(e,t){if(e.joints[t.jointName]===void 0){let n=new mt;n.matrixAutoUpdate=!1,n.visible=!1,e.joints[t.jointName]=n,e.add(n)}return e.joints[t.jointName]}},$f={aliceblue:15792383,antiquewhite:16444375,aqua:65535,aquamarine:8388564,azure:15794175,beige:16119260,bisque:16770244,black:0,blanchedalmond:16772045,blue:255,blueviolet:9055202,brown:10824234,burlywood:14596231,cadetblue:6266528,chartreuse:8388352,chocolate:13789470,coral:16744272,cornflowerblue:6591981,cornsilk:16775388,crimson:14423100,cyan:65535,darkblue:139,darkcyan:35723,darkgoldenrod:12092939,darkgray:11119017,darkgreen:25600,darkgrey:11119017,darkkhaki:12433259,darkmagenta:9109643,darkolivegreen:5597999,darkorange:16747520,darkorchid:10040012,darkred:9109504,darksalmon:15308410,darkseagreen:9419919,darkslateblue:4734347,darkslategray:3100495,darkslategrey:3100495,darkturquoise:52945,darkviolet:9699539,deeppink:16716947,deepskyblue:49151,dimgray:6908265,dimgrey:6908265,dodgerblue:2003199,firebrick:11674146,floralwhite:16775920,forestgreen:2263842,fuchsia:16711935,gainsboro:14474460,ghostwhite:16316671,gold:16766720,goldenrod:14329120,gray:8421504,green:32768,greenyellow:11403055,grey:8421504,honeydew:15794160,hotpink:16738740,indianred:13458524,indigo:4915330,ivory:16777200,khaki:15787660,lavender:15132410,lavenderblush:16773365,lawngreen:8190976,lemonchiffon:16775885,lightblue:11393254,lightcoral:15761536,lightcyan:14745599,lightgoldenrodyellow:16448210,lightgray:13882323,lightgreen:9498256,lightgrey:13882323,lightpink:16758465,lightsalmon:16752762,lightseagreen:2142890,lightskyblue:8900346,lightslategray:7833753,lightslategrey:7833753,lightsteelblue:11584734,lightyellow:16777184,lime:65280,limegreen:3329330,linen:16445670,magenta:16711935,maroon:8388608,mediumaquamarine:6737322,mediumblue:205,mediumorchid:12211667,mediumpurple:9662683,mediumseagreen:3978097,mediumslateblue:8087790,mediumspringgreen:64154,mediumturquoise:4772300,mediumvioletred:13047173,midnightblue:1644912,mintcream:16121850,mistyrose:16770273,moccasin:16770229,navajowhite:16768685,navy:128,oldlace:16643558,olive:8421376,olivedrab:7048739,orange:16753920,orangered:16729344,orchid:14315734,palegoldenrod:15657130,palegreen:10025880,paleturquoise:11529966,palevioletred:14381203,papayawhip:16773077,peachpuff:16767673,peru:13468991,pink:16761035,plum:14524637,powderblue:11591910,purple:8388736,rebeccapurple:6697881,red:16711680,rosybrown:12357519,royalblue:4286945,saddlebrown:9127187,salmon:16416882,sandybrown:16032864,seagreen:3050327,seashell:16774638,sienna:10506797,silver:12632256,skyblue:8900331,slateblue:6970061,slategray:7372944,slategrey:7372944,snow:16775930,springgreen:65407,steelblue:4620980,tan:13808780,teal:32896,thistle:14204888,tomato:16737095,turquoise:4251856,violet:15631086,wheat:16113331,white:16777215,whitesmoke:16119285,yellow:16776960,yellowgreen:10145074},Nn={h:0,s:0,l:0},Qi={h:0,s:0,l:0};function th(i,e,t){return t<0&&(t+=1),t>1&&(t-=1),t<1/6?i+(e-i)*6*t:t<1/2?e:t<2/3?i+(e-i)*6*(2/3-t):i}var Ge=class{constructor(e,t,n){return this.isColor=!0,this.r=1,this.g=1,this.b=1,this.set(e,t,n)}set(e,t,n){if(t===void 0&&n===void 0){let s=e;s&&s.isColor?this.copy(s):typeof s=="number"?this.setHex(s):typeof s=="string"&&this.setStyle(s)}else this.setRGB(e,t,n);return this}setScalar(e){return this.r=e,this.g=e,this.b=e,this}setHex(e,t=Zt){return e=Math.floor(e),this.r=(e>>16&255)/255,this.g=(e>>8&255)/255,this.b=(e&255)/255,Je.colorSpaceToWorking(this,t),this}setRGB(e,t,n,s=Je.workingColorSpace){return this.r=e,this.g=t,this.b=n,Je.colorSpaceToWorking(this,s),this}setHSL(e,t,n,s=Je.workingColorSpace){if(e=nu(e,1),t=Oe(t,0,1),n=Oe(n,0,1),t===0)this.r=this.g=this.b=n;else{let r=n<=.5?n*(1+t):n+t-n*t,o=2*n-r;this.r=th(o,r,e+1/3),this.g=th(o,r,e),this.b=th(o,r,e-1/3)}return Je.colorSpaceToWorking(this,s),this}setStyle(e,t=Zt){function n(r){r!==void 0&&parseFloat(r)<1&&Ce("Color: Alpha component of "+e+" will be ignored.")}let s;if(s=/^(\w+)\(([^\)]*)\)/.exec(e)){let r,o=s[1],a=s[2];switch(o){case"rgb":case"rgba":if(r=/^\s*(\d+)\s*,\s*(\d+)\s*,\s*(\d+)\s*(?:,\s*(\d+(?:\.\d+)?|\.\d+)\s*)?$/.exec(a))return n(r[4]),this.setRGB(Math.min(255,parseInt(r[1],10))/255,Math.min(255,parseInt(r[2],10))/255,Math.min(255,parseInt(r[3],10))/255,t);if(r=/^\s*(\d+(?:\.\d+)?|\.\d+)\%\s*,\s*(\d+(?:\.\d+)?|\.\d+)\%\s*,\s*(\d+(?:\.\d+)?|\.\d+)\%\s*(?:,\s*(\d+(?:\.\d+)?|\.\d+)\s*)?$/.exec(a))return n(r[4]),this.setRGB(Math.min(100,parseFloat(r[1]))/100,Math.min(100,parseFloat(r[2]))/100,Math.min(100,parseFloat(r[3]))/100,t);break;case"hsl":case"hsla":if(r=/^\s*([+-]?(?:\d+(?:\.\d+)?|\.\d+))\s*,\s*(\d+(?:\.\d+)?|\.\d+)\%\s*,\s*(\d+(?:\.\d+)?|\.\d+)\%\s*(?:,\s*(\d+(?:\.\d+)?|\.\d+)\s*)?$/.exec(a))return n(r[4]),this.setHSL(parseFloat(r[1])/360,parseFloat(r[2])/100,parseFloat(r[3])/100,t);break;default:Ce("Color: Unknown color model "+e)}}else if(s=/^\#([A-Fa-f\d]+)$/.exec(e)){let r=s[1],o=r.length;if(o===3)return this.setRGB(parseInt(r.charAt(0),16)/15,parseInt(r.charAt(1),16)/15,parseInt(r.charAt(2),16)/15,t);if(o===6)return this.setHex(parseInt(r,16),t);Ce("Color: Invalid hex color "+e)}else if(e&&e.length>0)return this.setColorName(e,t);return this}setColorName(e,t=Zt){let n=$f[e.toLowerCase()];return n!==void 0?this.setHex(n,t):Ce("Color: Unknown color "+e),this}clone(){return new this.constructor(this.r,this.g,this.b)}copy(e){return this.r=e.r,this.g=e.g,this.b=e.b,this}copySRGBToLinear(e){return this.r=di(e.r),this.g=di(e.g),this.b=di(e.b),this}copyLinearToSRGB(e){return this.r=Fs(e.r),this.g=Fs(e.g),this.b=Fs(e.b),this}convertSRGBToLinear(){return this.copySRGBToLinear(this),this}convertLinearToSRGB(){return this.copyLinearToSRGB(this),this}getHex(e=Zt){return Je.workingToColorSpace(Wt.copy(this),e),Math.round(Oe(Wt.r*255,0,255))*65536+Math.round(Oe(Wt.g*255,0,255))*256+Math.round(Oe(Wt.b*255,0,255))}getHexString(e=Zt){return("000000"+this.getHex(e).toString(16)).slice(-6)}getHSL(e,t=Je.workingColorSpace){Je.workingToColorSpace(Wt.copy(this),t);let n=Wt.r,s=Wt.g,r=Wt.b,o=Math.max(n,s,r),a=Math.min(n,s,r),l,c,h=(a+o)/2;if(a===o)l=0,c=0;else{let d=o-a;switch(c=h<=.5?d/(o+a):d/(2-o-a),o){case n:l=(s-r)/d+(s<r?6:0);break;case s:l=(r-n)/d+2;break;case r:l=(n-s)/d+4;break}l/=6}return e.h=l,e.s=c,e.l=h,e}getRGB(e,t=Je.workingColorSpace){return Je.workingToColorSpace(Wt.copy(this),t),e.r=Wt.r,e.g=Wt.g,e.b=Wt.b,e}getStyle(e=Zt){Je.workingToColorSpace(Wt.copy(this),e);let t=Wt.r,n=Wt.g,s=Wt.b;return e!==Zt?`color(${e} ${t.toFixed(3)} ${n.toFixed(3)} ${s.toFixed(3)})`:`rgb(${Math.round(t*255)},${Math.round(n*255)},${Math.round(s*255)})`}offsetHSL(e,t,n){return this.getHSL(Nn),this.setHSL(Nn.h+e,Nn.s+t,Nn.l+n)}add(e){return this.r+=e.r,this.g+=e.g,this.b+=e.b,this}addColors(e,t){return this.r=e.r+t.r,this.g=e.g+t.g,this.b=e.b+t.b,this}addScalar(e){return this.r+=e,this.g+=e,this.b+=e,this}sub(e){return this.r=Math.max(0,this.r-e.r),this.g=Math.max(0,this.g-e.g),this.b=Math.max(0,this.b-e.b),this}multiply(e){return this.r*=e.r,this.g*=e.g,this.b*=e.b,this}multiplyScalar(e){return this.r*=e,this.g*=e,this.b*=e,this}lerp(e,t){return this.r+=(e.r-this.r)*t,this.g+=(e.g-this.g)*t,this.b+=(e.b-this.b)*t,this}lerpColors(e,t,n){return this.r=e.r+(t.r-e.r)*n,this.g=e.g+(t.g-e.g)*n,this.b=e.b+(t.b-e.b)*n,this}lerpHSL(e,t){this.getHSL(Nn),e.getHSL(Qi),Nn.s===0&&(Nn.h=Qi.h),Qi.s===0&&(Qi.h=Nn.h);let n=wr(Nn.h,Qi.h,t),s=wr(Nn.s,Qi.s,t),r=wr(Nn.l,Qi.l,t);return this.setHSL(n,s,r),this}setFromVector3(e){return this.r=e.x,this.g=e.y,this.b=e.z,this}applyMatrix3(e){let t=this.r,n=this.g,s=this.b,r=e.elements;return this.r=r[0]*t+r[3]*n+r[6]*s,this.g=r[1]*t+r[4]*n+r[7]*s,this.b=r[2]*t+r[5]*n+r[8]*s,this}equals(e){return e.r===this.r&&e.g===this.g&&e.b===this.b}fromArray(e,t=0){return this.r=e[t],this.g=e[t+1],this.b=e[t+2],this}toArray(e=[],t=0){return e[t]=this.r,e[t+1]=this.g,e[t+2]=this.b,e}fromBufferAttribute(e,t){return this.r=e.getX(t),this.g=e.getY(t),this.b=e.getZ(t),this}toJSON(){return this.getHex()}*[Symbol.iterator](){yield this.r,yield this.g,yield this.b}},Wt=new Ge;Ge.NAMES=$f;var Dr=class extends wn{constructor(){super(),this.isScene=!0,this.type="Scene",this.background=null,this.environment=null,this.fog=null,this.backgroundBlurriness=0,this.backgroundIntensity=1,this.backgroundRotation=new Ii,this.environmentIntensity=1,this.environmentRotation=new Ii,this.overrideMaterial=null,typeof __THREE_DEVTOOLS__<"u"&&__THREE_DEVTOOLS__.dispatchEvent(new CustomEvent("observe",{detail:this}))}copy(e,t){return super.copy(e,t),this.background=e.background!==null?e.background.clone():null,this.environment=e.environment!==null?e.environment.clone():null,this.fog=e.fog!==null?e.fog.clone():null,this.backgroundBlurriness=e.backgroundBlurriness,this.backgroundIntensity=e.backgroundIntensity,this.backgroundRotation.copy(e.backgroundRotation),this.environmentIntensity=e.environmentIntensity,this.environmentRotation.copy(e.environmentRotation),this.overrideMaterial=e.overrideMaterial!==null?e.overrideMaterial.clone():null,this.matrixAutoUpdate=e.matrixAutoUpdate,this}toJSON(e){let t=super.toJSON(e);return this.fog!==null&&(t.object.fog=this.fog.toJSON()),t.object.backgroundBlurriness=this.backgroundBlurriness,t.object.backgroundIntensity=this.backgroundIntensity,t.object.backgroundRotation=this.backgroundRotation.toArray(),t.object.environmentIntensity=this.environmentIntensity,t.object.environmentRotation=this.environmentRotation.toArray(),t}},Un=new R,li=new R,nh=new R,ci=new R,Es=new R,As=new R,zd=new R,ih=new R,sh=new R,rh=new R,oh=new tt,ah=new tt,lh=new tt,Nr=class i{constructor(e=new R,t=new R,n=new R){this.a=e,this.b=t,this.c=n}static getNormal(e,t,n,s){s.subVectors(n,t),Un.subVectors(e,t),s.cross(Un);let r=s.lengthSq();return r>0?s.multiplyScalar(1/Math.sqrt(r)):s.set(0,0,0)}static getBarycoord(e,t,n,s,r){Un.subVectors(s,t),li.subVectors(n,t),nh.subVectors(e,t);let o=Un.dot(Un),a=Un.dot(li),l=Un.dot(nh),c=li.dot(li),h=li.dot(nh),d=o*c-a*a;if(d===0)return r.set(0,0,0),null;let u=1/d,p=(c*l-a*h)*u,m=(o*h-a*l)*u;return r.set(1-p-m,m,p)}static containsPoint(e,t,n,s){return this.getBarycoord(e,t,n,s,ci)===null?!1:ci.x>=0&&ci.y>=0&&ci.x+ci.y<=1}static getInterpolation(e,t,n,s,r,o,a,l){return this.getBarycoord(e,t,n,s,ci)===null?(l.x=0,l.y=0,"z"in l&&(l.z=0),"w"in l&&(l.w=0),null):(l.setScalar(0),l.addScaledVector(r,ci.x),l.addScaledVector(o,ci.y),l.addScaledVector(a,ci.z),l)}static getInterpolatedAttribute(e,t,n,s,r,o){return oh.setScalar(0),ah.setScalar(0),lh.setScalar(0),oh.fromBufferAttribute(e,t),ah.fromBufferAttribute(e,n),lh.fromBufferAttribute(e,s),o.setScalar(0),o.addScaledVector(oh,r.x),o.addScaledVector(ah,r.y),o.addScaledVector(lh,r.z),o}static isFrontFacing(e,t,n,s){return Un.subVectors(n,t),li.subVectors(e,t),Un.cross(li).dot(s)<0}set(e,t,n){return this.a.copy(e),this.b.copy(t),this.c.copy(n),this}setFromPointsAndIndices(e,t,n,s){return this.a.copy(e[t]),this.b.copy(e[n]),this.c.copy(e[s]),this}setFromAttributeAndIndices(e,t,n,s){return this.a.fromBufferAttribute(e,t),this.b.fromBufferAttribute(e,n),this.c.fromBufferAttribute(e,s),this}clone(){return new this.constructor().copy(this)}copy(e){return this.a.copy(e.a),this.b.copy(e.b),this.c.copy(e.c),this}getArea(){return Un.subVectors(this.c,this.b),li.subVectors(this.a,this.b),Un.cross(li).length()*.5}getMidpoint(e){return e.addVectors(this.a,this.b).add(this.c).multiplyScalar(1/3)}getNormal(e){return i.getNormal(this.a,this.b,this.c,e)}getPlane(e){return e.setFromCoplanarPoints(this.a,this.b,this.c)}getBarycoord(e,t){return i.getBarycoord(e,this.a,this.b,this.c,t)}getInterpolation(e,t,n,s,r){return i.getInterpolation(e,this.a,this.b,this.c,t,n,s,r)}containsPoint(e){return i.containsPoint(e,this.a,this.b,this.c)}isFrontFacing(e){return i.isFrontFacing(this.a,this.b,this.c,e)}intersectsBox(e){return e.intersectsTriangle(this)}closestPointToPoint(e,t){let n=this.a,s=this.b,r=this.c,o,a;Es.subVectors(s,n),As.subVectors(r,n),ih.subVectors(e,n);let l=Es.dot(ih),c=As.dot(ih);if(l<=0&&c<=0)return t.copy(n);sh.subVectors(e,s);let h=Es.dot(sh),d=As.dot(sh);if(h>=0&&d<=h)return t.copy(s);let u=l*d-h*c;if(u<=0&&l>=0&&h<=0&&l-h>0)return o=l/(l-h),t.copy(n).addScaledVector(Es,o);rh.subVectors(e,r);let p=Es.dot(rh),m=As.dot(rh);if(m>=0&&p<=m)return t.copy(r);let y=p*c-l*m;if(y<=0&&c>=0&&m<=0)return a=c/(c-m),t.copy(n).addScaledVector(As,a);let x=h*m-p*d;if(x<=0&&d-h>=0&&p-m>=0)return zd.subVectors(r,s),a=(d-h)/(d-h+(p-m)),t.copy(s).addScaledVector(zd,a);let f=1/(x+y+u);return o=y*f,a=u*f,t.copy(n).addScaledVector(Es,o).addScaledVector(As,a)}equals(e){return e.a.equals(this.a)&&e.b.equals(this.b)&&e.c.equals(this.c)}},hn=class{constructor(e=new R(1/0,1/0,1/0),t=new R(-1/0,-1/0,-1/0)){this.isBox3=!0,this.min=e,this.max=t}set(e,t){return this.min.copy(e),this.max.copy(t),this}setFromArray(e){this.makeEmpty();for(let t=0,n=e.length;t<n;t+=3)this.expandByPoint(Fn.fromArray(e,t));return this}setFromBufferAttribute(e){this.makeEmpty();for(let t=0,n=e.count;t<n;t++)this.expandByPoint(Fn.fromBufferAttribute(e,t));return this}setFromPoints(e){this.makeEmpty();for(let t=0,n=e.length;t<n;t++)this.expandByPoint(e[t]);return this}setFromCenterAndSize(e,t){let n=Fn.copy(t).multiplyScalar(.5);return this.min.copy(e).sub(n),this.max.copy(e).add(n),this}setFromObject(e,t=!1){return this.makeEmpty(),this.expandByObject(e,t)}clone(){return new this.constructor().copy(this)}copy(e){return this.min.copy(e.min),this.max.copy(e.max),this}makeEmpty(){return this.min.x=this.min.y=this.min.z=1/0,this.max.x=this.max.y=this.max.z=-1/0,this}isEmpty(){return this.max.x<this.min.x||this.max.y<this.min.y||this.max.z<this.min.z}getCenter(e){return this.isEmpty()?e.set(0,0,0):e.addVectors(this.min,this.max).multiplyScalar(.5)}getSize(e){return this.isEmpty()?e.set(0,0,0):e.subVectors(this.max,this.min)}expandByPoint(e){return this.min.min(e),this.max.max(e),this}expandByVector(e){return this.min.sub(e),this.max.add(e),this}expandByScalar(e){return this.min.addScalar(-e),this.max.addScalar(e),this}expandByObject(e,t=!1){e.updateWorldMatrix(!1,!1);let n=e.geometry;if(n!==void 0){let r=n.getAttribute("position");if(t===!0&&r!==void 0&&e.isInstancedMesh!==!0&&e.isBatchedMesh!==!0)for(let o=0,a=r.count;o<a;o++)e.isMesh===!0?e.getVertexPosition(o,Fn):Fn.fromBufferAttribute(r,o),Fn.applyMatrix4(e.matrixWorld),this.expandByPoint(Fn);else e.boundingBox!==void 0?(e.boundingBox===null&&e.computeBoundingBox(),Vo.copy(e.boundingBox)):(n.boundingBox===null&&n.computeBoundingBox(),Vo.copy(n.boundingBox)),Vo.applyMatrix4(e.matrixWorld),this.union(Vo)}let s=e.children;for(let r=0,o=s.length;r<o;r++)this.expandByObject(s[r],t);return this}containsPoint(e){return e.x>=this.min.x&&e.x<=this.max.x&&e.y>=this.min.y&&e.y<=this.max.y&&e.z>=this.min.z&&e.z<=this.max.z}containsBox(e){return this.min.x<=e.min.x&&e.max.x<=this.max.x&&this.min.y<=e.min.y&&e.max.y<=this.max.y&&this.min.z<=e.min.z&&e.max.z<=this.max.z}getParameter(e,t){return t.set((e.x-this.min.x)/(this.max.x-this.min.x),(e.y-this.min.y)/(this.max.y-this.min.y),(e.z-this.min.z)/(this.max.z-this.min.z))}intersectsBox(e){return e.max.x>=this.min.x&&e.min.x<=this.max.x&&e.max.y>=this.min.y&&e.min.y<=this.max.y&&e.max.z>=this.min.z&&e.min.z<=this.max.z}intersectsSphere(e){return e.isEmpty()?!1:(this.clampPoint(e.center,Fn),Fn.distanceToSquared(e.center)<=e.radius*e.radius)}intersectsPlane(e){let t,n;return e.normal.x>0?(t=e.normal.x*this.min.x,n=e.normal.x*this.max.x):(t=e.normal.x*this.max.x,n=e.normal.x*this.min.x),e.normal.y>0?(t+=e.normal.y*this.min.y,n+=e.normal.y*this.max.y):(t+=e.normal.y*this.max.y,n+=e.normal.y*this.min.y),e.normal.z>0?(t+=e.normal.z*this.min.z,n+=e.normal.z*this.max.z):(t+=e.normal.z*this.max.z,n+=e.normal.z*this.min.z),t<=-e.constant&&n>=-e.constant}intersectsTriangle(e){if(this.isEmpty()||(this.getCenter(yr),Go.subVectors(this.max,yr),Ts.subVectors(e.a,yr),Rs.subVectors(e.b,yr),Cs.subVectors(e.c,yr),!ch(Z0,Ts,Rs,Cs,Go)))return!1;Ri.subVectors(Rs,Ts),Ci.subVectors(Cs,Rs),es.subVectors(Ts,Cs);let t=[0,-Ri.z,Ri.y,0,-Ci.z,Ci.y,0,-es.z,es.y,Ri.z,0,-Ri.x,Ci.z,0,-Ci.x,es.z,0,-es.x,-Ri.y,Ri.x,0,-Ci.y,Ci.x,0,-es.y,es.x,0];return ch(t,Ts,Rs,Cs,Go)?(Ho.crossVectors(Ri,Ci),t=[Ho.x,Ho.y,Ho.z],ch(t,Ts,Rs,Cs,Go)):!1}clampPoint(e,t){return t.copy(e).clamp(this.min,this.max)}distanceToPoint(e){return this.clampPoint(e,Fn).distanceTo(e)}getBoundingSphere(e){return this.isEmpty()?e.makeEmpty():(this.getCenter(e.center),e.radius=this.getSize(Fn).length()*.5),e}intersect(e){return this.min.max(e.min),this.max.min(e.max),this.isEmpty()&&this.makeEmpty(),this}union(e){return this.min.min(e.min),this.max.max(e.max),this}applyMatrix4(e){return this.isEmpty()?this:(hi[0].set(this.min.x,this.min.y,this.min.z).applyMatrix4(e),hi[1].set(this.min.x,this.min.y,this.max.z).applyMatrix4(e),hi[2].set(this.min.x,this.max.y,this.min.z).applyMatrix4(e),hi[3].set(this.min.x,this.max.y,this.max.z).applyMatrix4(e),hi[4].set(this.max.x,this.min.y,this.min.z).applyMatrix4(e),hi[5].set(this.max.x,this.min.y,this.max.z).applyMatrix4(e),hi[6].set(this.max.x,this.max.y,this.min.z).applyMatrix4(e),hi[7].set(this.max.x,this.max.y,this.max.z).applyMatrix4(e),this.setFromPoints(hi),this)}translate(e){return this.min.add(e),this.max.add(e),this}equals(e){return e.min.equals(this.min)&&e.max.equals(this.max)}toJSON(){return{min:this.min.toArray(),max:this.max.toArray()}}fromJSON(e){return this.min.fromArray(e.min),this.max.fromArray(e.max),this}},hi=[new R,new R,new R,new R,new R,new R,new R,new R],Fn=new R,Vo=new hn,Ts=new R,Rs=new R,Cs=new R,Ri=new R,Ci=new R,es=new R,yr=new R,Go=new R,Ho=new R,ts=new R,Z0=[1,0,0,0,1,0,0,0,1];function ch(i,e,t,n,s){for(let r=0,o=i.length-3;r<=o;r+=3){ts.fromArray(i,r);let a=s.x*Math.abs(ts.x)+s.y*Math.abs(ts.y)+s.z*Math.abs(ts.z),l=e.dot(ts),c=t.dot(ts),h=n.dot(ts);if(Math.max(-Math.max(l,c,h),Math.min(l,c,h))>a)return!1}return!0}var wt=new R,Wo=new ve,j0=0,Jt=class extends On{constructor(e,t,n=!1){if(super(),Array.isArray(e))throw new TypeError("THREE.BufferAttribute: array should be a Typed Array.");this.isBufferAttribute=!0,Object.defineProperty(this,"id",{value:j0++}),this.name="",this.array=e,this.itemSize=t,this.count=e!==void 0?e.length/t:0,this.normalized=n,this.usage=eu,this.updateRanges=[],this.gpuType=An,this.version=0,this._normalizationScale=e!==void 0?Fl(e):void 0}onUploadCallback(){}set needsUpdate(e){e===!0&&this.version++}setUsage(e){return this.usage=e,this}addUpdateRange(e,t){this.updateRanges.push({start:e,count:t})}clearUpdateRanges(){this.updateRanges.length=0}copy(e){return this.name=e.name,this.array=new e.array.constructor(e.array),this.itemSize=e.itemSize,this.count=e.count,this.normalized=e.normalized,this.usage=e.usage,this.gpuType=e.gpuType,this._normalizationScale=e._normalizationScale,this}copyAt(e,t,n){e*=this.itemSize,n*=t.itemSize;for(let s=0,r=this.itemSize;s<r;s++)this.array[e+s]=t.array[n+s];return this}copyArray(e){return this.array.set(e),this}applyMatrix3(e){if(this.itemSize===2)for(let t=0,n=this.count;t<n;t++)Wo.fromBufferAttribute(this,t),Wo.applyMatrix3(e),this.setXY(t,Wo.x,Wo.y);else if(this.itemSize===3)for(let t=0,n=this.count;t<n;t++)wt.fromBufferAttribute(this,t),wt.applyMatrix3(e),this.setXYZ(t,wt.x,wt.y,wt.z);return this}applyMatrix4(e){for(let t=0,n=this.count;t<n;t++)wt.fromBufferAttribute(this,t),wt.applyMatrix4(e),this.setXYZ(t,wt.x,wt.y,wt.z);return this}applyNormalMatrix(e){for(let t=0,n=this.count;t<n;t++)wt.fromBufferAttribute(this,t),wt.applyNormalMatrix(e),this.setXYZ(t,wt.x,wt.y,wt.z);return this}transformDirection(e){for(let t=0,n=this.count;t<n;t++)wt.fromBufferAttribute(this,t),wt.transformDirection(e),this.setXYZ(t,wt.x,wt.y,wt.z);return this}set(e,t=0){return this.array.set(e,t),this}getComponent(e,t){let n=this.array[e*this.itemSize+t];return this.normalized&&(n=this._denormalize(n)),n}setComponent(e,t,n){return this.normalized&&(n=this._normalize(n)),this.array[e*this.itemSize+t]=n,this}getX(e){let t=this.array[e*this.itemSize];return this.normalized&&(t=this._denormalize(t)),t}setX(e,t){return this.normalized&&(t=this._normalize(t)),this.array[e*this.itemSize]=t,this}getY(e){let t=this.array[e*this.itemSize+1];return this.normalized&&(t=this._denormalize(t)),t}setY(e,t){return this.normalized&&(t=this._normalize(t)),this.array[e*this.itemSize+1]=t,this}getZ(e){let t=this.array[e*this.itemSize+2];return this.normalized&&(t=this._denormalize(t)),t}setZ(e,t){return this.normalized&&(t=this._normalize(t)),this.array[e*this.itemSize+2]=t,this}getW(e){let t=this.array[e*this.itemSize+3];return this.normalized&&(t=this._denormalize(t)),t}setW(e,t){return this.normalized&&(t=this._normalize(t)),this.array[e*this.itemSize+3]=t,this}setXY(e,t,n){return e*=this.itemSize,this.normalized&&(t=this._normalize(t),n=this._normalize(n)),this.array[e+0]=t,this.array[e+1]=n,this}setXYZ(e,t,n,s){return e*=this.itemSize,this.normalized&&(t=this._normalize(t),n=this._normalize(n),s=this._normalize(s)),this.array[e+0]=t,this.array[e+1]=n,this.array[e+2]=s,this}setXYZW(e,t,n,s,r){return e*=this.itemSize,this.normalized&&(t=this._normalize(t),n=this._normalize(n),s=this._normalize(s),r=this._normalize(r)),this.array[e+0]=t,this.array[e+1]=n,this.array[e+2]=s,this.array[e+3]=r,this}onUpload(e){return this.onUploadCallback=e,this}clone(){return new this.constructor(this.array,this.itemSize).copy(this)}toJSON(){let e={itemSize:this.itemSize,type:this.array.constructor.name,array:Array.from(this.array),normalized:this.normalized};return e.name=this.name,e.usage=this.usage,e.gpuType=this.gpuType,e}dispose(){this.dispatchEvent({type:"dispose"})}_denormalize(e){let t=this._normalizationScale;return t!==void 0?Math.max(e/t,-1):iu(e,this.array)}_normalize(e){let t=this._normalizationScale;return t!==void 0?Math.round(e*t):su(e,this.array)}};var Ur=class extends Jt{constructor(e,t,n){super(new Uint16Array(e),t,n)}};var Fr=class extends Jt{constructor(e,t,n){super(new Uint32Array(e),t,n)}};var qe=class extends Jt{constructor(e,t,n){super(new Float32Array(e),t,n)}},J0=new hn,_r=new R,hh=new R,En=class{constructor(e=new R,t=-1){this.isSphere=!0,this.center=e,this.radius=t}set(e,t){return this.center.copy(e),this.radius=t,this}setFromPoints(e,t){let n=this.center;t!==void 0?n.copy(t):J0.setFromPoints(e).getCenter(n);let s=0;for(let r=0,o=e.length;r<o;r++)s=Math.max(s,n.distanceToSquared(e[r]));return this.radius=Math.sqrt(s),this}copy(e){return this.center.copy(e.center),this.radius=e.radius,this}isEmpty(){return this.radius<0}makeEmpty(){return this.center.set(0,0,0),this.radius=-1,this}containsPoint(e){return this.radius>=0&&e.distanceToSquared(this.center)<=this.radius*this.radius}distanceToPoint(e){return e.distanceTo(this.center)-this.radius}intersectsSphere(e){if(this.isEmpty()||e.isEmpty())return!1;let t=this.radius+e.radius;return e.center.distanceToSquared(this.center)<=t*t}intersectsBox(e){return e.intersectsSphere(this)}intersectsPlane(e){return Math.abs(e.distanceToPoint(this.center))<=this.radius}clampPoint(e,t){let n=this.center.distanceToSquared(e);return t.copy(e),n>this.radius*this.radius&&(t.sub(this.center).normalize(),t.multiplyScalar(this.radius).add(this.center)),t}getBoundingBox(e){return this.isEmpty()?(e.makeEmpty(),e):(e.set(this.center,this.center),e.expandByScalar(this.radius),e)}applyMatrix4(e){return this.center.applyMatrix4(e),this.radius=this.radius*e.getMaxScaleOnAxis(),this}translate(e){return this.center.add(e),this}expandByPoint(e){if(this.isEmpty())return this.center.copy(e),this.radius=0,this;_r.subVectors(e,this.center);let t=_r.lengthSq();if(t>this.radius*this.radius){let n=Math.sqrt(t),s=(n-this.radius)*.5;this.center.addScaledVector(_r,s/n),this.radius+=s}return this}union(e){return e.isEmpty()?this:this.isEmpty()?(this.copy(e),this):(this.center.equals(e.center)===!0?this.radius=Math.max(this.radius,e.radius):(hh.subVectors(e.center,this.center).setLength(e.radius),this.expandByPoint(_r.copy(e.center).add(hh)),this.expandByPoint(_r.copy(e.center).sub(hh))),this)}equals(e){return e.center.equals(this.center)&&e.radius===this.radius}clone(){return new this.constructor().copy(this)}toJSON(){return{radius:this.radius,center:this.center.toArray()}}fromJSON(e){return this.radius=e.radius,this.center.fromArray(e.center),this}},K0=0,Sn=new Ye,uh=new wn,Ps=new R,ln=new hn,vr=new hn,Xn=new R,Xo=new R,Yo=new R,Qe=class i extends On{constructor(){super(),this.isBufferGeometry=!0,Object.defineProperty(this,"id",{value:K0++}),this.uuid=Gi(),this.name="",this.type="BufferGeometry",this.index=null,this.indirect=null,this.indirectOffset=0,this.attributes={},this.morphAttributes={},this.morphTargetsRelative=!1,this.groups=[],this.boundingBox=null,this.boundingSphere=null,this.drawRange={start:0,count:1/0},this.userData={},this._transformed=!1}getIndex(){return this.index}setIndex(e){return Array.isArray(e)?this.index=new(b0(e)?Fr:Ur)(e,1):this.index=e,this}setIndirect(e,t=0){return this.indirect=e,this.indirectOffset=t,this}getIndirect(){return this.indirect}getAttribute(e){return this.attributes[e]}setAttribute(e,t){return this.attributes[e]=t,this}deleteAttribute(e){return delete this.attributes[e],this}hasAttribute(e){return this.attributes[e]!==void 0}addGroup(e,t,n=0){this.groups.push({start:e,count:t,materialIndex:n})}clearGroups(){this.groups=[]}setDrawRange(e,t){this.drawRange.start=e,this.drawRange.count=t}applyMatrix4(e){let t=this.attributes.position;t!==void 0&&(t.applyMatrix4(e),t.needsUpdate=!0);let n=this.attributes.normal;if(n!==void 0){let r=new Ue().getNormalMatrix(e);n.applyNormalMatrix(r),n.needsUpdate=!0}let s=this.attributes.tangent;return s!==void 0&&(s.transformDirection(e),s.needsUpdate=!0),this.boundingBox!==null&&this.computeBoundingBox(),this.boundingSphere!==null&&this.computeBoundingSphere(),this._transformed=!0,this}applyQuaternion(e){return Sn.makeRotationFromQuaternion(e),this.applyMatrix4(Sn),this}rotateX(e){return Sn.makeRotationX(e),this.applyMatrix4(Sn),this}rotateY(e){return Sn.makeRotationY(e),this.applyMatrix4(Sn),this}rotateZ(e){return Sn.makeRotationZ(e),this.applyMatrix4(Sn),this}translate(e,t,n){return Sn.makeTranslation(e,t,n),this.applyMatrix4(Sn),this}scale(e,t,n){return Sn.makeScale(e,t,n),this.applyMatrix4(Sn),this}lookAt(e){return uh.lookAt(e),uh.updateMatrix(),this.applyMatrix4(uh.matrix),this}center(){return this.computeBoundingBox(),this.boundingBox.getCenter(Ps).negate(),this.translate(Ps.x,Ps.y,Ps.z),this}setFromPoints(e){let t=this.getAttribute("position");if(t===void 0){let n=[];for(let s=0,r=e.length;s<r;s++){let o=e[s];n.push(o.x,o.y,o.z||0)}this.setAttribute("position",new qe(n,3))}else{let n=Math.min(e.length,t.count);for(let s=0;s<n;s++){let r=e[s];t.setXYZ(s,r.x,r.y,r.z||0)}e.length>t.count&&Ce("BufferGeometry: Buffer size too small for points data. Use .dispose() and create a new geometry."),t.needsUpdate=!0}return this}computeBoundingBox(){this.boundingBox===null&&(this.boundingBox=new hn);let e=this.attributes.position,t=this.morphAttributes.position;if(e&&e.isGLBufferAttribute){De("BufferGeometry.computeBoundingBox(): GLBufferAttribute requires a manual bounding box.",this),this.boundingBox.set(new R(-1/0,-1/0,-1/0),new R(1/0,1/0,1/0));return}if(e!==void 0){if(this.boundingBox.setFromBufferAttribute(e),t)for(let n=0,s=t.length;n<s;n++){let r=t[n];ln.setFromBufferAttribute(r),this.morphTargetsRelative?(Xo.addVectors(this.boundingBox.min,ln.min),Yo.addVectors(this.boundingBox.max,ln.max),this.boundingBox.expandByPoint(Xo),this.boundingBox.expandByPoint(Yo)):(this.boundingBox.expandByPoint(ln.min),this.boundingBox.expandByPoint(ln.max))}}else this.boundingBox.makeEmpty();(isNaN(this.boundingBox.min.x)||isNaN(this.boundingBox.min.y)||isNaN(this.boundingBox.min.z))&&De('BufferGeometry.computeBoundingBox(): Computed min/max have NaN values. The "position" attribute is likely to have NaN values.',this)}computeBoundingSphere(){this.boundingSphere===null&&(this.boundingSphere=new En);let e=this.attributes.position,t=this.morphAttributes.position;if(e&&e.isGLBufferAttribute){De("BufferGeometry.computeBoundingSphere(): GLBufferAttribute requires a manual bounding sphere.",this),this.boundingSphere.set(new R,1/0);return}if(e){let n=this.boundingSphere.center;if(ln.setFromBufferAttribute(e),t)for(let r=0,o=t.length;r<o;r++){let a=t[r];vr.setFromBufferAttribute(a),this.morphTargetsRelative?(Xo.addVectors(ln.min,vr.min),Yo.addVectors(ln.max,vr.max),ln.expandByPoint(Xo),ln.expandByPoint(Yo)):(ln.expandByPoint(vr.min),ln.expandByPoint(vr.max))}ln.getCenter(n);let s=0;for(let r=0,o=e.count;r<o;r++)Xn.fromBufferAttribute(e,r),s=Math.max(s,n.distanceToSquared(Xn));if(t)for(let r=0,o=t.length;r<o;r++){let a=t[r],l=this.morphTargetsRelative;for(let c=0,h=a.count;c<h;c++)Xn.fromBufferAttribute(a,c),l&&(Ps.fromBufferAttribute(e,c),Xn.add(Ps)),s=Math.max(s,n.distanceToSquared(Xn))}this.boundingSphere.radius=Math.sqrt(s),isNaN(this.boundingSphere.radius)&&De('BufferGeometry.computeBoundingSphere(): Computed radius is NaN. The "position" attribute is likely to have NaN values.',this)}}computeTangents(){let e=this.index,t=this.attributes;if(e===null||t.position===void 0||t.normal===void 0||t.uv===void 0){De("BufferGeometry: .computeTangents() failed. Missing required attributes (index, position, normal or uv)");return}let n=t.position,s=t.normal,r=t.uv,o=this.getAttribute("tangent");(o===void 0||o.count!==n.count)&&(o=new Jt(new Float32Array(4*n.count),4),this.setAttribute("tangent",o));let a=[],l=[],c=new Uint8Array(n.count);for(let I=0;I<n.count;I++)a[I]=new R,l[I]=new R;let h=new R,d=new R,u=new R,p=new ve,m=new ve,y=new ve,x=new R,f=new R;function _(I,C,U){c[I]=c[C]=c[U]=1,h.fromBufferAttribute(n,I),d.fromBufferAttribute(n,C),u.fromBufferAttribute(n,U),p.fromBufferAttribute(r,I),m.fromBufferAttribute(r,C),y.fromBufferAttribute(r,U),d.sub(h),u.sub(h),m.sub(p),y.sub(p);let F=1/(m.x*y.y-y.x*m.y);isFinite(F)&&(x.copy(d).multiplyScalar(y.y).addScaledVector(u,-m.y).multiplyScalar(F),f.copy(u).multiplyScalar(m.x).addScaledVector(d,-y.x).multiplyScalar(F),a[I].add(x),a[C].add(x),a[U].add(x),l[I].add(f),l[C].add(f),l[U].add(f))}let E=this.groups;E.length===0&&(E=[{start:0,count:e.count}]);for(let I=0,C=E.length;I<C;++I){let U=E[I],F=U.start,L=U.count;for(let k=F,z=Math.min(e.count,F+L);k<z;k+=3)_(e.getX(k+0),e.getX(k+1),e.getX(k+2))}let M=new R,T=new R,w=new R,g=new R;function b(I){w.fromBufferAttribute(s,I),g.copy(w);let C=a[I];M.copy(C),M.sub(w.multiplyScalar(w.dot(C))).normalize(),M.lengthSq()===0&&(Math.abs(g.x)<.9?M.set(1,0,0):M.set(0,1,0),M.crossVectors(g,M).normalize()),T.crossVectors(g,C);let F=T.dot(l[I])<0?-1:1;o.setXYZW(I,M.x,M.y,M.z,F)}for(let I=0,C=n.count;I<C;++I)c[I]&&b(I);this._transformed=!0}computeVertexNormals(){let e=this.index,t=this.getAttribute("position");if(t!==void 0){let n=this.getAttribute("normal");if(n===void 0||n.count!==t.count)n=new Jt(new Float32Array(t.count*3),3),this.setAttribute("normal",n);else for(let u=0,p=n.count;u<p;u++)n.setXYZ(u,0,0,0);let s=new R,r=new R,o=new R,a=new R,l=new R,c=new R,h=new R,d=new R;if(e)for(let u=0,p=e.count;u<p;u+=3){let m=e.getX(u+0),y=e.getX(u+1),x=e.getX(u+2);s.fromBufferAttribute(t,m),r.fromBufferAttribute(t,y),o.fromBufferAttribute(t,x),h.subVectors(o,r),d.subVectors(s,r),h.cross(d),a.fromBufferAttribute(n,m),l.fromBufferAttribute(n,y),c.fromBufferAttribute(n,x),a.add(h),l.add(h),c.add(h),n.setXYZ(m,a.x,a.y,a.z),n.setXYZ(y,l.x,l.y,l.z),n.setXYZ(x,c.x,c.y,c.z)}else for(let u=0,p=t.count;u<p;u+=3)s.fromBufferAttribute(t,u+0),r.fromBufferAttribute(t,u+1),o.fromBufferAttribute(t,u+2),h.subVectors(o,r),d.subVectors(s,r),h.cross(d),n.setXYZ(u+0,h.x,h.y,h.z),n.setXYZ(u+1,h.x,h.y,h.z),n.setXYZ(u+2,h.x,h.y,h.z);this.normalizeNormals(),n.needsUpdate=!0}}normalizeNormals(){let e=this.attributes.normal;for(let t=0,n=e.count;t<n;t++)Xn.fromBufferAttribute(e,t),Xn.normalize(),e.setXYZ(t,Xn.x,Xn.y,Xn.z)}toNonIndexed(){function e(a,l){let c=a.array,h=a.itemSize,d=a.normalized,u=new c.constructor(l.length*h),p=0,m=0;for(let y=0,x=l.length;y<x;y++){a.isInterleavedBufferAttribute?p=l[y]*a.data.stride+a.offset:p=l[y]*h;for(let f=0;f<h;f++)u[m++]=c[p++]}return new Jt(u,h,d)}if(this.index===null)return Ce("BufferGeometry.toNonIndexed(): BufferGeometry is already non-indexed."),this;let t=new i,n=this.index.array,s=this.attributes;for(let a in s){let l=s[a],c=e(l,n);t.setAttribute(a,c)}let r=this.morphAttributes;for(let a in r){let l=[],c=r[a];for(let h=0,d=c.length;h<d;h++){let u=c[h],p=e(u,n);l.push(p)}t.morphAttributes[a]=l}t.morphTargetsRelative=this.morphTargetsRelative;let o=this.groups;for(let a=0,l=o.length;a<l;a++){let c=o[a];t.addGroup(c.start,c.count,c.materialIndex)}return t}toJSON(){let e={metadata:{version:4.7,type:"BufferGeometry",generator:"BufferGeometry.toJSON"}};if(e.uuid=this.uuid,e.type=this.parameters!==void 0&&this._transformed===!0?"BufferGeometry":this.type,e.name=this.name,Object.keys(this.userData).length>0&&(e.userData=this.userData),this.parameters!==void 0&&this._transformed!==!0){let l=this.parameters;for(let c in l)l[c]!==void 0&&(e[c]=l[c]);return e}e.data={attributes:{}};let t=this.index;t!==null&&(e.data.index={type:t.array.constructor.name,array:Array.prototype.slice.call(t.array)});let n=this.attributes;for(let l in n){let c=n[l];e.data.attributes[l]=c.toJSON(e.data)}let s={},r=!1;for(let l in this.morphAttributes){let c=this.morphAttributes[l],h=[];for(let d=0,u=c.length;d<u;d++){let p=c[d];h.push(p.toJSON(e.data))}h.length>0&&(s[l]=h,r=!0)}r&&(e.data.morphAttributes=s,e.data.morphTargetsRelative=this.morphTargetsRelative);let o=this.groups;o.length>0&&(e.data.groups=JSON.parse(JSON.stringify(o)));let a=this.boundingSphere;return a!==null&&(e.data.boundingSphere=a.toJSON()),e}clone(){return new this.constructor().copy(this)}copy(e){this.index=null,this.attributes={},this.morphAttributes={},this.groups=[],this.boundingBox=null,this.boundingSphere=null;let t={};this.name=e.name;let n=e.index;n!==null&&this.setIndex(n.clone());let s=e.attributes;for(let c in s){let h=s[c];this.setAttribute(c,h.clone(t))}let r=e.morphAttributes;for(let c in r){let h=[],d=r[c];for(let u=0,p=d.length;u<p;u++)h.push(d[u].clone(t));this.morphAttributes[c]=h}this.morphTargetsRelative=e.morphTargetsRelative;let o=e.groups;for(let c=0,h=o.length;c<h;c++){let d=o[c];this.addGroup(d.start,d.count,d.materialIndex)}let a=e.boundingBox;a!==null&&(this.boundingBox=a.clone());let l=e.boundingSphere;return l!==null&&(this.boundingSphere=l.clone()),this.drawRange.start=e.drawRange.start,this.drawRange.count=e.drawRange.count,this.userData=e.userData,this._transformed=e._transformed,this}dispose(){this.dispatchEvent({type:"dispose"})}},La=class{constructor(e,t){this.isInterleavedBuffer=!0,this.array=e,this.stride=t,this.count=e!==void 0?e.length/t:0,this.usage=eu,this.updateRanges=[],this.version=0,this.uuid=Gi()}onUploadCallback(){}set needsUpdate(e){e===!0&&this.version++}setUsage(e){return this.usage=e,this}addUpdateRange(e,t){this.updateRanges.push({start:e,count:t})}clearUpdateRanges(){this.updateRanges.length=0}copy(e){return this.array=new e.array.constructor(e.array),this.count=e.count,this.stride=e.stride,this.usage=e.usage,this}copyAt(e,t,n){e*=this.stride,n*=t.stride;for(let s=0,r=this.stride;s<r;s++)this.array[e+s]=t.array[n+s];return this}set(e,t=0){return this.array.set(e,t),this}clone(e){e.arrayBuffers===void 0&&(e.arrayBuffers={});let t=Vd(this.array);e.arrayBuffers[t]===void 0&&(e.arrayBuffers[t]=this.array.slice(0).buffer);let n=new this.array.constructor(e.arrayBuffers[t]),s=new this.constructor(n,this.stride);return s.setUsage(this.usage),s}onUpload(e){return this.onUploadCallback=e,this}toJSON(e){e.arrayBuffers===void 0&&(e.arrayBuffers={});let t=Vd(this.array);e.arrayBuffers[t]===void 0&&(e.arrayBuffers[t]=Array.from(new Uint32Array(this.array.slice(0).buffer)));let n={uuid:this.uuid,buffer:t,type:this.array.constructor.name,stride:this.stride};return n.usage=this.usage,n}};function Vd(i){return i.buffer._uuid===void 0&&(i.buffer._uuid=Gi()),i.byteOffset===0&&i.byteLength===i.buffer.byteLength?i.buffer._uuid:i.buffer._uuid+":"+i.byteOffset+":"+i.byteLength}var $t=new R,tn=class i{constructor(e,t,n,s=!1){this.isInterleavedBufferAttribute=!0,this.name="",this.data=e,this.itemSize=t,this.offset=n,this.normalized=s,this._normalizationScale=e!==void 0?Fl(e.array):void 0}get count(){return this.data.count}get array(){return this.data.array}set needsUpdate(e){this.data.needsUpdate=e}applyMatrix4(e){for(let t=0,n=this.data.count;t<n;t++)$t.fromBufferAttribute(this,t),$t.applyMatrix4(e),this.setXYZ(t,$t.x,$t.y,$t.z);return this}applyNormalMatrix(e){for(let t=0,n=this.count;t<n;t++)$t.fromBufferAttribute(this,t),$t.applyNormalMatrix(e),this.setXYZ(t,$t.x,$t.y,$t.z);return this}transformDirection(e){for(let t=0,n=this.count;t<n;t++)$t.fromBufferAttribute(this,t),$t.transformDirection(e),this.setXYZ(t,$t.x,$t.y,$t.z);return this}getComponent(e,t){let n=this.array[e*this.data.stride+this.offset+t];return this.normalized&&(n=this._denormalize(n)),n}setComponent(e,t,n){return this.normalized&&(n=this._normalize(n)),this.data.array[e*this.data.stride+this.offset+t]=n,this}setX(e,t){return this.normalized&&(t=this._normalize(t)),this.data.array[e*this.data.stride+this.offset]=t,this}setY(e,t){return this.normalized&&(t=this._normalize(t)),this.data.array[e*this.data.stride+this.offset+1]=t,this}setZ(e,t){return this.normalized&&(t=this._normalize(t)),this.data.array[e*this.data.stride+this.offset+2]=t,this}setW(e,t){return this.normalized&&(t=this._normalize(t)),this.data.array[e*this.data.stride+this.offset+3]=t,this}getX(e){let t=this.data.array[e*this.data.stride+this.offset];return this.normalized&&(t=this._denormalize(t)),t}getY(e){let t=this.data.array[e*this.data.stride+this.offset+1];return this.normalized&&(t=this._denormalize(t)),t}getZ(e){let t=this.data.array[e*this.data.stride+this.offset+2];return this.normalized&&(t=this._denormalize(t)),t}getW(e){let t=this.data.array[e*this.data.stride+this.offset+3];return this.normalized&&(t=this._denormalize(t)),t}setXY(e,t,n){return e=e*this.data.stride+this.offset,this.normalized&&(t=this._normalize(t),n=this._normalize(n)),this.data.array[e+0]=t,this.data.array[e+1]=n,this}setXYZ(e,t,n,s){return e=e*this.data.stride+this.offset,this.normalized&&(t=this._normalize(t),n=this._normalize(n),s=this._normalize(s)),this.data.array[e+0]=t,this.data.array[e+1]=n,this.data.array[e+2]=s,this}setXYZW(e,t,n,s,r){return e=e*this.data.stride+this.offset,this.normalized&&(t=this._normalize(t),n=this._normalize(n),s=this._normalize(s),r=this._normalize(r)),this.data.array[e+0]=t,this.data.array[e+1]=n,this.data.array[e+2]=s,this.data.array[e+3]=r,this}clone(e){if(e===void 0){Pr("InterleavedBufferAttribute.clone(): Cloning an interleaved buffer attribute will de-interleave buffer data.");let t=[];for(let n=0;n<this.count;n++){let s=n*this.data.stride+this.offset;for(let r=0;r<this.itemSize;r++)t.push(this.data.array[s+r])}return new Jt(new this.array.constructor(t),this.itemSize,this.normalized)}else return e.interleavedBuffers===void 0&&(e.interleavedBuffers={}),e.interleavedBuffers[this.data.uuid]===void 0&&(e.interleavedBuffers[this.data.uuid]=this.data.clone(e)),new i(e.interleavedBuffers[this.data.uuid],this.itemSize,this.offset,this.normalized)}toJSON(e){if(e===void 0){Pr("InterleavedBufferAttribute.toJSON(): Serializing an interleaved buffer attribute will de-interleave buffer data.");let t=[];for(let n=0;n<this.count;n++){let s=n*this.data.stride+this.offset;for(let r=0;r<this.itemSize;r++)t.push(this.data.array[s+r])}return{itemSize:this.itemSize,type:this.array.constructor.name,array:t,normalized:this.normalized}}else return e.interleavedBuffers===void 0&&(e.interleavedBuffers={}),e.interleavedBuffers[this.data.uuid]===void 0&&(e.interleavedBuffers[this.data.uuid]=this.data.toJSON(e)),{isInterleavedBufferAttribute:!0,itemSize:this.itemSize,data:this.data.uuid,offset:this.offset,normalized:this.normalized}}_denormalize(e){let t=this._normalizationScale;return t!==void 0?Math.max(e/t,-1):iu(e,this.data.array)}_normalize(e){let t=this._normalizationScale;return t!==void 0?Math.round(e*t):su(e,this.data.array)}},dh=new R,Q0=new R,ex=new Ue,jt=class{constructor(e=new R(1,0,0),t=0){this.isPlane=!0,this.normal=e,this.constant=t}set(e,t){return this.normal.copy(e),this.constant=t,this}setComponents(e,t,n,s){return this.normal.set(e,t,n),this.constant=s,this}setFromNormalAndCoplanarPoint(e,t){return this.normal.copy(e),this.constant=-t.dot(this.normal),this}setFromCoplanarPoints(e,t,n){let s=dh.subVectors(n,t).cross(Q0.subVectors(e,t)).normalize();return this.setFromNormalAndCoplanarPoint(s,e),this}copy(e){return this.normal.copy(e.normal),this.constant=e.constant,this}normalize(){let e=1/this.normal.length();return this.normal.multiplyScalar(e),this.constant*=e,this}negate(){return this.constant*=-1,this.normal.negate(),this}distanceToPoint(e){return this.normal.dot(e)+this.constant}distanceToSphere(e){return this.distanceToPoint(e.center)-e.radius}projectPoint(e,t){return t.copy(e).addScaledVector(this.normal,-this.distanceToPoint(e))}intersectLine(e,t,n=!0){let s=e.delta(dh),r=this.normal.dot(s);if(r===0)return this.distanceToPoint(e.start)===0?t.copy(e.start):null;let o=-(e.start.dot(this.normal)+this.constant)/r;return n===!0&&(o<0||o>1)?null:t.copy(e.start).addScaledVector(s,o)}intersectsLine(e){let t=this.distanceToPoint(e.start),n=this.distanceToPoint(e.end);return t<0&&n>0||n<0&&t>0}intersectsBox(e){return e.intersectsPlane(this)}intersectsSphere(e){return e.intersectsPlane(this)}coplanarPoint(e){return e.copy(this.normal).multiplyScalar(-this.constant)}applyMatrix4(e,t){let n=t||ex.getNormalMatrix(e),s=this.coplanarPoint(dh).applyMatrix4(e),r=this.normal.applyMatrix3(n).normalize();return this.constant=-s.dot(r),this}translate(e){return this.constant-=e.dot(this.normal),this}equals(e){return e.normal.equals(this.normal)&&e.constant===this.constant}clone(){return new this.constructor().copy(this)}toJSON(){return{normal:this.normal.toArray(),constant:this.constant}}fromJSON(e){return this.normal.fromArray(e.normal),this.constant=e.constant,this}},tx=0,fi=class extends On{constructor(){super(),this.isMaterial=!0,Object.defineProperty(this,"id",{value:tx++}),this.uuid=Gi(),this.name="",this.type="Material",this.blending=qs,this.side=Kn,this.vertexColors=!1,this.opacity=1,this.transparent=!1,this.alphaHash=!1,this.blendSrc=Ih,this.blendDst=Lh,this.blendEquation=as,this.blendSrcAlpha=null,this.blendDstAlpha=null,this.blendEquationAlpha=null,this.blendColor=new Ge(0,0,0),this.blendAlpha=0,this.depthFunc=Os,this.depthTest=!0,this.depthWrite=!0,this.stencilWriteMask=255,this.stencilFunc=Bf,this.stencilRef=0,this.stencilFuncMask=255,this.stencilFail=ya,this.stencilZFail=ya,this.stencilZPass=ya,this.stencilWrite=!1,this.clippingPlanes=null,this.clipIntersection=!1,this.clipShadows=!1,this.shadowSide=null,this.colorWrite=!0,this.precision=null,this.polygonOffset=!1,this.polygonOffsetFactor=0,this.polygonOffsetUnits=0,this.dithering=!1,this.alphaToCoverage=!1,this.premultipliedAlpha=!1,this.forceSinglePass=!1,this.allowOverride=!0,this.visible=!0,this.toneMapped=!0,this.userData={},this.version=0,this._alphaTest=0}get alphaTest(){return this._alphaTest}set alphaTest(e){this._alphaTest>0!=e>0&&this.version++,this._alphaTest=e}onBeforeRender(){}onBeforeCompile(){}customProgramCacheKey(){return this.onBeforeCompile.toString()}setValues(e){if(e!==void 0)for(let t in e){let n=e[t];if(n===void 0){Ce(`Material: parameter '${t}' has value of undefined.`);continue}let s=this[t];if(s===void 0){Ce(`Material: '${t}' is not a property of THREE.${this.type}.`);continue}s&&s.isColor?s.set(n):s&&s.isVector2&&n&&n.isVector2||s&&s.isEuler&&n&&n.isEuler||s&&s.isVector3&&n&&n.isVector3?s.copy(n):this[t]=n}}toJSON(e){let t=e===void 0||typeof e=="string";t&&(e={textures:{},images:{}});let n={metadata:{version:4.7,type:"Material",generator:"Material.toJSON"}};n.uuid=this.uuid,n.type=this.type,n.blending=this.blending,n.side=this.side,n.shadowSide=this.shadowSide,n.vertexColors=this.vertexColors,n.opacity=this.opacity,n.transparent=this.transparent,n.blendSrc=this.blendSrc,n.blendDst=this.blendDst,n.blendEquation=this.blendEquation,n.blendSrcAlpha=this.blendSrcAlpha,n.blendDstAlpha=this.blendDstAlpha,n.blendEquationAlpha=this.blendEquationAlpha,n.blendColor=this.blendColor.getHex(),n.blendAlpha=this.blendAlpha,n.depthFunc=this.depthFunc,n.depthTest=this.depthTest,n.depthWrite=this.depthWrite,n.colorWrite=this.colorWrite,n.clipIntersection=this.clipIntersection,n.clipShadows=this.clipShadows,n.stencilWriteMask=this.stencilWriteMask,n.stencilFunc=this.stencilFunc,n.stencilRef=this.stencilRef,n.stencilFuncMask=this.stencilFuncMask,n.stencilFail=this.stencilFail,n.stencilZFail=this.stencilZFail,n.stencilZPass=this.stencilZPass,n.stencilWrite=this.stencilWrite,n.polygonOffset=this.polygonOffset,n.polygonOffsetFactor=this.polygonOffsetFactor,n.polygonOffsetUnits=this.polygonOffsetUnits,n.dithering=this.dithering,n.alphaTest=this.alphaTest,n.alphaHash=this.alphaHash,n.alphaToCoverage=this.alphaToCoverage,n.premultipliedAlpha=this.premultipliedAlpha,n.forceSinglePass=this.forceSinglePass,n.allowOverride=this.allowOverride,n.visible=this.visible,n.toneMapped=this.toneMapped,n.name=this.name,this.color&&this.color.isColor&&(n.color=this.color.getHex()),this.roughness!==void 0&&(n.roughness=this.roughness),this.metalness!==void 0&&(n.metalness=this.metalness),this.sheen!==void 0&&(n.sheen=this.sheen),this.sheenColor&&this.sheenColor.isColor&&(n.sheenColor=this.sheenColor.getHex()),this.sheenRoughness!==void 0&&(n.sheenRoughness=this.sheenRoughness),this.emissive&&this.emissive.isColor&&(n.emissive=this.emissive.getHex()),this.emissiveIntensity!==void 0&&(n.emissiveIntensity=this.emissiveIntensity),this.specular&&this.specular.isColor&&(n.specular=this.specular.getHex()),this.specularIntensity!==void 0&&(n.specularIntensity=this.specularIntensity),this.specularColor&&this.specularColor.isColor&&(n.specularColor=this.specularColor.getHex()),this.shininess!==void 0&&(n.shininess=this.shininess),this.clearcoat!==void 0&&(n.clearcoat=this.clearcoat),this.clearcoatRoughness!==void 0&&(n.clearcoatRoughness=this.clearcoatRoughness),this.diffuseRoughness!==void 0&&(n.diffuseRoughness=this.diffuseRoughness),this.diffuseRoughnessMap&&this.diffuseRoughnessMap.isTexture&&(n.diffuseRoughnessMap=this.diffuseRoughnessMap.toJSON(e).uuid),this.clearcoatMap&&this.clearcoatMap.isTexture&&(n.clearcoatMap=this.clearcoatMap.toJSON(e).uuid),this.clearcoatRoughnessMap&&this.clearcoatRoughnessMap.isTexture&&(n.clearcoatRoughnessMap=this.clearcoatRoughnessMap.toJSON(e).uuid),this.clearcoatNormalMap&&this.clearcoatNormalMap.isTexture&&(n.clearcoatNormalMap=this.clearcoatNormalMap.toJSON(e).uuid,n.clearcoatNormalScale=this.clearcoatNormalScale.toArray()),this.sheenColorMap&&this.sheenColorMap.isTexture&&(n.sheenColorMap=this.sheenColorMap.toJSON(e).uuid),this.sheenRoughnessMap&&this.sheenRoughnessMap.isTexture&&(n.sheenRoughnessMap=this.sheenRoughnessMap.toJSON(e).uuid),this.dispersion!==void 0&&(n.dispersion=this.dispersion),this.retroreflectivity!==void 0&&(n.retroreflectivity=this.retroreflectivity),this.iridescence!==void 0&&(n.iridescence=this.iridescence),this.iridescenceIOR!==void 0&&(n.iridescenceIOR=this.iridescenceIOR),this.iridescenceThicknessMinimum!==void 0&&(n.iridescenceThicknessMinimum=this.iridescenceThicknessMinimum),this.iridescenceThicknessMaximum!==void 0&&(n.iridescenceThicknessMaximum=this.iridescenceThicknessMaximum),this.iridescenceMap&&this.iridescenceMap.isTexture&&(n.iridescenceMap=this.iridescenceMap.toJSON(e).uuid),this.iridescenceThicknessMap&&this.iridescenceThicknessMap.isTexture&&(n.iridescenceThicknessMap=this.iridescenceThicknessMap.toJSON(e).uuid),this.anisotropy!==void 0&&(n.anisotropy=this.anisotropy),this.anisotropyRotation!==void 0&&(n.anisotropyRotation=this.anisotropyRotation),this.anisotropyMap&&this.anisotropyMap.isTexture&&(n.anisotropyMap=this.anisotropyMap.toJSON(e).uuid),this.map&&this.map.isTexture&&(n.map=this.map.toJSON(e).uuid),this.matcap&&this.matcap.isTexture&&(n.matcap=this.matcap.toJSON(e).uuid),this.alphaMap&&this.alphaMap.isTexture&&(n.alphaMap=this.alphaMap.toJSON(e).uuid),this.lightMap&&this.lightMap.isTexture&&(n.lightMap=this.lightMap.toJSON(e).uuid,n.lightMapIntensity=this.lightMapIntensity),this.aoMap&&this.aoMap.isTexture&&(n.aoMap=this.aoMap.toJSON(e).uuid,n.aoMapIntensity=this.aoMapIntensity),this.bumpMap&&this.bumpMap.isTexture&&(n.bumpMap=this.bumpMap.toJSON(e).uuid,n.bumpScale=this.bumpScale),this.normalMap&&this.normalMap.isTexture&&(n.normalMap=this.normalMap.toJSON(e).uuid,n.normalMapType=this.normalMapType,n.normalScale=this.normalScale.toArray()),this.displacementMap&&this.displacementMap.isTexture&&(n.displacementMap=this.displacementMap.toJSON(e).uuid,n.displacementScale=this.displacementScale,n.displacementBias=this.displacementBias),this.roughnessMap&&this.roughnessMap.isTexture&&(n.roughnessMap=this.roughnessMap.toJSON(e).uuid),this.metalnessMap&&this.metalnessMap.isTexture&&(n.metalnessMap=this.metalnessMap.toJSON(e).uuid),this.emissiveMap&&this.emissiveMap.isTexture&&(n.emissiveMap=this.emissiveMap.toJSON(e).uuid),this.specularMap&&this.specularMap.isTexture&&(n.specularMap=this.specularMap.toJSON(e).uuid),this.specularIntensityMap&&this.specularIntensityMap.isTexture&&(n.specularIntensityMap=this.specularIntensityMap.toJSON(e).uuid),this.specularColorMap&&this.specularColorMap.isTexture&&(n.specularColorMap=this.specularColorMap.toJSON(e).uuid),this.envMap&&this.envMap.isTexture&&(n.envMap=this.envMap.toJSON(e).uuid,this.combine!==void 0&&(n.combine=this.combine)),this.envMapRotation!==void 0&&(n.envMapRotation=this.envMapRotation.toArray()),this.envMapIntensity!==void 0&&(n.envMapIntensity=this.envMapIntensity),this.reflectivity!==void 0&&(n.reflectivity=this.reflectivity),this.refractionRatio!==void 0&&(n.refractionRatio=this.refractionRatio),this.gradientMap&&this.gradientMap.isTexture&&(n.gradientMap=this.gradientMap.toJSON(e).uuid),this.transmission!==void 0&&(n.transmission=this.transmission),this.transmissionMap&&this.transmissionMap.isTexture&&(n.transmissionMap=this.transmissionMap.toJSON(e).uuid),this.thickness!==void 0&&(n.thickness=this.thickness),this.thicknessMap&&this.thicknessMap.isTexture&&(n.thicknessMap=this.thicknessMap.toJSON(e).uuid),this.attenuationDistance!==void 0&&(n.attenuationDistance=this.attenuationDistance),this.attenuationColor!==void 0&&(n.attenuationColor=this.attenuationColor.getHex()),this.size!==void 0&&(n.size=this.size),this.sizeAttenuation!==void 0&&(n.sizeAttenuation=this.sizeAttenuation),Array.isArray(this.clippingPlanes)&&this.clippingPlanes.length>0&&(n.clippingPlanes=this.clippingPlanes.map(r=>r.toJSON())),this.rotation!==void 0&&(n.rotation=this.rotation),this.depthPacking!==void 0&&(n.depthPacking=this.depthPacking),this.linewidth!==void 0&&(n.linewidth=this.linewidth),this.linecap!==void 0&&(n.linecap=this.linecap),this.linejoin!==void 0&&(n.linejoin=this.linejoin),this.dashSize!==void 0&&(n.dashSize=this.dashSize),this.gapSize!==void 0&&(n.gapSize=this.gapSize),this.scale!==void 0&&(n.scale=this.scale),this.wireframe!==void 0&&(n.wireframe=this.wireframe),this.wireframeLinewidth!==void 0&&(n.wireframeLinewidth=this.wireframeLinewidth),this.wireframeLinecap!==void 0&&(n.wireframeLinecap=this.wireframeLinecap),this.wireframeLinejoin!==void 0&&(n.wireframeLinejoin=this.wireframeLinejoin),this.flatShading!==void 0&&(n.flatShading=this.flatShading),this.fog!==void 0&&(n.fog=this.fog),Object.keys(this.userData).length>0&&(n.userData=this.userData);function s(r){let o=[];for(let a in r){let l=r[a];delete l.metadata,o.push(l)}return o}if(t){let r=s(e.textures),o=s(e.images);r.length>0&&(n.textures=r),o.length>0&&(n.images=o)}return n}fromJSON(e,t){if(e.uuid!==void 0&&(this.uuid=e.uuid),e.name!==void 0&&(this.name=e.name),e.color!==void 0&&this.color!==void 0&&this.color.setHex(e.color),e.roughness!==void 0&&(this.roughness=e.roughness),e.metalness!==void 0&&(this.metalness=e.metalness),e.sheen!==void 0&&(this.sheen=e.sheen),e.sheenColor!==void 0&&(this.sheenColor=new Ge().setHex(e.sheenColor)),e.sheenRoughness!==void 0&&(this.sheenRoughness=e.sheenRoughness),e.emissive!==void 0&&this.emissive!==void 0&&this.emissive.setHex(e.emissive),e.specular!==void 0&&this.specular!==void 0&&this.specular.setHex(e.specular),e.specularIntensity!==void 0&&(this.specularIntensity=e.specularIntensity),e.specularColor!==void 0&&this.specularColor!==void 0&&this.specularColor.setHex(e.specularColor),e.shininess!==void 0&&(this.shininess=e.shininess),e.clearcoat!==void 0&&(this.clearcoat=e.clearcoat),e.clearcoatRoughness!==void 0&&(this.clearcoatRoughness=e.clearcoatRoughness),e.diffuseRoughness!==void 0&&(this.diffuseRoughness=e.diffuseRoughness),e.dispersion!==void 0&&(this.dispersion=e.dispersion),e.retroreflectivity!==void 0&&(this.retroreflectivity=e.retroreflectivity),e.iridescence!==void 0&&(this.iridescence=e.iridescence),e.iridescenceIOR!==void 0&&(this.iridescenceIOR=e.iridescenceIOR),e.iridescenceThicknessMinimum!==void 0&&(this.iridescenceThicknessMinimum=e.iridescenceThicknessMinimum),e.iridescenceThicknessMaximum!==void 0&&(this.iridescenceThicknessMaximum=e.iridescenceThicknessMaximum),e.iridescenceThicknessRange!==void 0&&(this.iridescenceThicknessMinimum=e.iridescenceThicknessRange[0],this.iridescenceThicknessMaximum=e.iridescenceThicknessRange[1]),e.transmission!==void 0&&(this.transmission=e.transmission),e.thickness!==void 0&&(this.thickness=e.thickness),e.attenuationDistance!==void 0&&(this.attenuationDistance=e.attenuationDistance===null?1/0:e.attenuationDistance),e.attenuationColor!==void 0&&this.attenuationColor!==void 0&&this.attenuationColor.setHex(e.attenuationColor),e.anisotropy!==void 0&&(this.anisotropy=e.anisotropy),e.anisotropyRotation!==void 0&&(this.anisotropyRotation=e.anisotropyRotation),e.fog!==void 0&&(this.fog=e.fog),e.flatShading!==void 0&&(this.flatShading=e.flatShading),e.blending!==void 0&&(this.blending=e.blending),e.combine!==void 0&&(this.combine=e.combine),e.side!==void 0&&(this.side=e.side),e.shadowSide!==void 0&&(this.shadowSide=e.shadowSide),e.opacity!==void 0&&(this.opacity=e.opacity),e.transparent!==void 0&&(this.transparent=e.transparent),e.alphaTest!==void 0&&(this.alphaTest=e.alphaTest),e.alphaHash!==void 0&&(this.alphaHash=e.alphaHash),e.depthFunc!==void 0&&(this.depthFunc=e.depthFunc),e.depthTest!==void 0&&(this.depthTest=e.depthTest),e.depthWrite!==void 0&&(this.depthWrite=e.depthWrite),e.colorWrite!==void 0&&(this.colorWrite=e.colorWrite),e.clippingPlanes!==void 0&&(this.clippingPlanes=e.clippingPlanes.map(n=>new jt().fromJSON(n))),e.clipIntersection!==void 0&&(this.clipIntersection=e.clipIntersection),e.clipShadows!==void 0&&(this.clipShadows=e.clipShadows),e.depthPacking!==void 0&&(this.depthPacking=e.depthPacking),e.blendSrc!==void 0&&(this.blendSrc=e.blendSrc),e.blendDst!==void 0&&(this.blendDst=e.blendDst),e.blendEquation!==void 0&&(this.blendEquation=e.blendEquation),e.blendSrcAlpha!==void 0&&(this.blendSrcAlpha=e.blendSrcAlpha),e.blendDstAlpha!==void 0&&(this.blendDstAlpha=e.blendDstAlpha),e.blendEquationAlpha!==void 0&&(this.blendEquationAlpha=e.blendEquationAlpha),e.blendColor!==void 0&&this.blendColor!==void 0&&this.blendColor.setHex(e.blendColor),e.blendAlpha!==void 0&&(this.blendAlpha=e.blendAlpha),e.stencilWriteMask!==void 0&&(this.stencilWriteMask=e.stencilWriteMask),e.stencilFunc!==void 0&&(this.stencilFunc=e.stencilFunc),e.stencilRef!==void 0&&(this.stencilRef=e.stencilRef),e.stencilFuncMask!==void 0&&(this.stencilFuncMask=e.stencilFuncMask),e.stencilFail!==void 0&&(this.stencilFail=e.stencilFail),e.stencilZFail!==void 0&&(this.stencilZFail=e.stencilZFail),e.stencilZPass!==void 0&&(this.stencilZPass=e.stencilZPass),e.stencilWrite!==void 0&&(this.stencilWrite=e.stencilWrite),e.wireframe!==void 0&&(this.wireframe=e.wireframe),e.wireframeLinewidth!==void 0&&(this.wireframeLinewidth=e.wireframeLinewidth),e.wireframeLinecap!==void 0&&(this.wireframeLinecap=e.wireframeLinecap),e.wireframeLinejoin!==void 0&&(this.wireframeLinejoin=e.wireframeLinejoin),e.rotation!==void 0&&(this.rotation=e.rotation),e.linewidth!==void 0&&(this.linewidth=e.linewidth),e.linecap!==void 0&&(this.linecap=e.linecap),e.linejoin!==void 0&&(this.linejoin=e.linejoin),e.dashSize!==void 0&&(this.dashSize=e.dashSize),e.gapSize!==void 0&&(this.gapSize=e.gapSize),e.scale!==void 0&&(this.scale=e.scale),e.polygonOffset!==void 0&&(this.polygonOffset=e.polygonOffset),e.polygonOffsetFactor!==void 0&&(this.polygonOffsetFactor=e.polygonOffsetFactor),e.polygonOffsetUnits!==void 0&&(this.polygonOffsetUnits=e.polygonOffsetUnits),e.dithering!==void 0&&(this.dithering=e.dithering),e.alphaToCoverage!==void 0&&(this.alphaToCoverage=e.alphaToCoverage),e.premultipliedAlpha!==void 0&&(this.premultipliedAlpha=e.premultipliedAlpha),e.forceSinglePass!==void 0&&(this.forceSinglePass=e.forceSinglePass),e.allowOverride!==void 0&&(this.allowOverride=e.allowOverride),e.visible!==void 0&&(this.visible=e.visible),e.toneMapped!==void 0&&(this.toneMapped=e.toneMapped),e.userData!==void 0&&(this.userData=e.userData),e.vertexColors!==void 0&&(typeof e.vertexColors=="number"?this.vertexColors=e.vertexColors>0:this.vertexColors=e.vertexColors),e.size!==void 0&&(this.size=e.size),e.sizeAttenuation!==void 0&&(this.sizeAttenuation=e.sizeAttenuation),e.map!==void 0&&(this.map=t[e.map]||null),e.matcap!==void 0&&(this.matcap=t[e.matcap]||null),e.alphaMap!==void 0&&(this.alphaMap=t[e.alphaMap]||null),e.bumpMap!==void 0&&(this.bumpMap=t[e.bumpMap]||null),e.bumpScale!==void 0&&(this.bumpScale=e.bumpScale),e.normalMap!==void 0&&(this.normalMap=t[e.normalMap]||null),e.normalMapType!==void 0&&(this.normalMapType=e.normalMapType),e.normalScale!==void 0){let n=e.normalScale;Array.isArray(n)===!1&&(n=[n,n]),this.normalScale=new ve().fromArray(n)}return e.displacementMap!==void 0&&(this.displacementMap=t[e.displacementMap]||null),e.displacementScale!==void 0&&(this.displacementScale=e.displacementScale),e.displacementBias!==void 0&&(this.displacementBias=e.displacementBias),e.roughnessMap!==void 0&&(this.roughnessMap=t[e.roughnessMap]||null),e.metalnessMap!==void 0&&(this.metalnessMap=t[e.metalnessMap]||null),e.emissiveMap!==void 0&&(this.emissiveMap=t[e.emissiveMap]||null),e.emissiveIntensity!==void 0&&(this.emissiveIntensity=e.emissiveIntensity),e.specularMap!==void 0&&(this.specularMap=t[e.specularMap]||null),e.specularIntensityMap!==void 0&&(this.specularIntensityMap=t[e.specularIntensityMap]||null),e.specularColorMap!==void 0&&(this.specularColorMap=t[e.specularColorMap]||null),e.envMap!==void 0&&(this.envMap=t[e.envMap]||null),e.envMapRotation!==void 0&&this.envMapRotation.fromArray(e.envMapRotation),e.envMapIntensity!==void 0&&(this.envMapIntensity=e.envMapIntensity),e.reflectivity!==void 0&&(this.reflectivity=e.reflectivity),e.refractionRatio!==void 0&&(this.refractionRatio=e.refractionRatio),e.lightMap!==void 0&&(this.lightMap=t[e.lightMap]||null),e.lightMapIntensity!==void 0&&(this.lightMapIntensity=e.lightMapIntensity),e.aoMap!==void 0&&(this.aoMap=t[e.aoMap]||null),e.aoMapIntensity!==void 0&&(this.aoMapIntensity=e.aoMapIntensity),e.gradientMap!==void 0&&(this.gradientMap=t[e.gradientMap]||null),e.clearcoatMap!==void 0&&(this.clearcoatMap=t[e.clearcoatMap]||null),e.clearcoatRoughnessMap!==void 0&&(this.clearcoatRoughnessMap=t[e.clearcoatRoughnessMap]||null),e.clearcoatNormalMap!==void 0&&(this.clearcoatNormalMap=t[e.clearcoatNormalMap]||null),e.clearcoatNormalScale!==void 0&&(this.clearcoatNormalScale=new ve().fromArray(e.clearcoatNormalScale)),e.diffuseRoughnessMap!==void 0&&(this.diffuseRoughnessMap=t[e.diffuseRoughnessMap]||null),e.iridescenceMap!==void 0&&(this.iridescenceMap=t[e.iridescenceMap]||null),e.iridescenceThicknessMap!==void 0&&(this.iridescenceThicknessMap=t[e.iridescenceThicknessMap]||null),e.transmissionMap!==void 0&&(this.transmissionMap=t[e.transmissionMap]||null),e.thicknessMap!==void 0&&(this.thicknessMap=t[e.thicknessMap]||null),e.anisotropyMap!==void 0&&(this.anisotropyMap=t[e.anisotropyMap]||null),e.sheenColorMap!==void 0&&(this.sheenColorMap=t[e.sheenColorMap]||null),e.sheenRoughnessMap!==void 0&&(this.sheenRoughnessMap=t[e.sheenRoughnessMap]||null),this}clone(){return new this.constructor().copy(this)}copy(e){this.name=e.name,this.blending=e.blending,this.side=e.side,this.vertexColors=e.vertexColors,this.opacity=e.opacity,this.transparent=e.transparent,this.blendSrc=e.blendSrc,this.blendDst=e.blendDst,this.blendEquation=e.blendEquation,this.blendSrcAlpha=e.blendSrcAlpha,this.blendDstAlpha=e.blendDstAlpha,this.blendEquationAlpha=e.blendEquationAlpha,this.blendColor.copy(e.blendColor),this.blendAlpha=e.blendAlpha,this.depthFunc=e.depthFunc,this.depthTest=e.depthTest,this.depthWrite=e.depthWrite,this.stencilWriteMask=e.stencilWriteMask,this.stencilFunc=e.stencilFunc,this.stencilRef=e.stencilRef,this.stencilFuncMask=e.stencilFuncMask,this.stencilFail=e.stencilFail,this.stencilZFail=e.stencilZFail,this.stencilZPass=e.stencilZPass,this.stencilWrite=e.stencilWrite;let t=e.clippingPlanes,n=null;if(t!==null){let s=t.length;n=new Array(s);for(let r=0;r!==s;++r)n[r]=t[r].clone()}return this.clippingPlanes=n,this.clipIntersection=e.clipIntersection,this.clipShadows=e.clipShadows,this.shadowSide=e.shadowSide,this.colorWrite=e.colorWrite,this.precision=e.precision,this.polygonOffset=e.polygonOffset,this.polygonOffsetFactor=e.polygonOffsetFactor,this.polygonOffsetUnits=e.polygonOffsetUnits,this.dithering=e.dithering,this.alphaTest=e.alphaTest,this.alphaHash=e.alphaHash,this.alphaToCoverage=e.alphaToCoverage,this.premultipliedAlpha=e.premultipliedAlpha,this.forceSinglePass=e.forceSinglePass,this.allowOverride=e.allowOverride,this.visible=e.visible,this.toneMapped=e.toneMapped,this.userData=JSON.parse(JSON.stringify(e.userData)),this}dispose(){this.dispatchEvent({type:"dispose"})}set needsUpdate(e){e===!0&&this.version++}};var ui=new R,fh=new R,qo=new R,$o=new R,Li=class{constructor(e=new R,t=new R(0,0,-1)){this.origin=e,this.direction=t}set(e,t){return this.origin.copy(e),this.direction.copy(t),this}copy(e){return this.origin.copy(e.origin),this.direction.copy(e.direction),this}at(e,t){return t.copy(this.origin).addScaledVector(this.direction,e)}lookAt(e){return this.direction.copy(e).sub(this.origin).normalize(),this}recast(e){return this.origin.copy(this.at(e,ui)),this}closestPointToPoint(e,t){t.subVectors(e,this.origin);let n=t.dot(this.direction);return n<0?t.copy(this.origin):t.copy(this.origin).addScaledVector(this.direction,n)}distanceToPoint(e){return Math.sqrt(this.distanceSqToPoint(e))}distanceSqToPoint(e){let t=ui.subVectors(e,this.origin).dot(this.direction);return t<0?this.origin.distanceToSquared(e):(ui.copy(this.origin).addScaledVector(this.direction,t),ui.distanceToSquared(e))}distanceSqToSegment(e,t,n,s){fh.copy(e).add(t).multiplyScalar(.5),qo.copy(t).sub(e).normalize(),$o.copy(this.origin).sub(fh);let r=e.distanceTo(t)*.5,o=-this.direction.dot(qo),a=$o.dot(this.direction),l=-$o.dot(qo),c=$o.lengthSq(),h=Math.abs(1-o*o),d,u,p,m;if(h>0)if(d=o*l-a,u=o*a-l,m=r*h,d>=0)if(u>=-m)if(u<=m){let y=1/h;d*=y,u*=y,p=d*(d+o*u+2*a)+u*(o*d+u+2*l)+c}else u=r,d=Math.max(0,-(o*u+a)),p=-d*d+u*(u+2*l)+c;else u=-r,d=Math.max(0,-(o*u+a)),p=-d*d+u*(u+2*l)+c;else u<=-m?(d=Math.max(0,-(-o*r+a)),u=d>0?-r:Math.min(Math.max(-r,-l),r),p=-d*d+u*(u+2*l)+c):u<=m?(d=0,u=Math.min(Math.max(-r,-l),r),p=u*(u+2*l)+c):(d=Math.max(0,-(o*r+a)),u=d>0?r:Math.min(Math.max(-r,-l),r),p=-d*d+u*(u+2*l)+c);else u=o>0?-r:r,d=Math.max(0,-(o*u+a)),p=-d*d+u*(u+2*l)+c;return n&&n.copy(this.origin).addScaledVector(this.direction,d),s&&s.copy(fh).addScaledVector(qo,u),p}intersectSphere(e,t){if(e.radius<0)return null;ui.subVectors(e.center,this.origin);let n=ui.dot(this.direction),s=ui.dot(ui)-n*n,r=e.radius*e.radius;if(s>r)return null;let o=Math.sqrt(r-s),a=n-o,l=n+o;return l<0?null:a<0?this.at(l,t):this.at(a,t)}intersectsSphere(e){return e.radius<0?!1:this.distanceSqToPoint(e.center)<=e.radius*e.radius}distanceToPlane(e){let t=e.normal.dot(this.direction);if(t===0)return e.distanceToPoint(this.origin)===0?0:null;let n=-(this.origin.dot(e.normal)+e.constant)/t;return n>=0?n:null}intersectPlane(e,t){let n=this.distanceToPlane(e);return n===null?null:this.at(n,t)}intersectsPlane(e){let t=e.distanceToPoint(this.origin);return t===0||e.normal.dot(this.direction)*t<0}intersectBox(e,t){let n,s,r,o,a,l,c=1/this.direction.x,h=1/this.direction.y,d=1/this.direction.z,u=this.origin;return c>=0?(n=(e.min.x-u.x)*c,s=(e.max.x-u.x)*c):(n=(e.max.x-u.x)*c,s=(e.min.x-u.x)*c),h>=0?(r=(e.min.y-u.y)*h,o=(e.max.y-u.y)*h):(r=(e.max.y-u.y)*h,o=(e.min.y-u.y)*h),n>o||r>s||((r>n||isNaN(n))&&(n=r),(o<s||isNaN(s))&&(s=o),d>=0?(a=(e.min.z-u.z)*d,l=(e.max.z-u.z)*d):(a=(e.max.z-u.z)*d,l=(e.min.z-u.z)*d),n>l||a>s)||((a>n||n!==n)&&(n=a),(l<s||s!==s)&&(s=l),s<0)?null:this.at(n>=0?n:s,t)}intersectsBox(e){return this.intersectBox(e,ui)!==null}intersectTriangle(e,t,n,s,r){let o=this.origin,a=this.direction,l=a.x,c=a.y,h=a.z,d=e.x-o.x,u=e.y-o.y,p=e.z-o.z,m=t.x-o.x,y=t.y-o.y,x=t.z-o.z,f=n.x-o.x,_=n.y-o.y,E=n.z-o.z,M=Math.abs(l),T=Math.abs(c),w=Math.abs(h),g,b,I,C,U,F,L,k,z,W,O,Y;if(M>=T&&M>=w?(I=l,F=d,z=m,Y=f,l>=0?(g=c,b=h,C=u,U=p,L=y,k=x,W=_,O=E):(g=h,b=c,C=p,U=u,L=x,k=y,W=E,O=_)):T>=w?(I=c,F=u,z=y,Y=_,c>=0?(g=h,b=l,C=p,U=d,L=x,k=m,W=E,O=f):(g=l,b=h,C=d,U=p,L=m,k=x,W=f,O=E)):(I=h,F=p,z=x,Y=E,h>=0?(g=l,b=c,C=d,U=u,L=m,k=y,W=f,O=_):(g=c,b=l,C=u,U=d,L=y,k=m,W=_,O=f)),I===0)return null;let B=g/I,q=b/I,ae=1/I,Q=C-B*F,Te=U-q*F,$=L-B*z,se=k-q*z,xe=W-B*Y,Re=O-q*Y,ge=xe*se-Re*$,Be=Q*Re-Te*xe,bt=$*Te-se*Q;if(s){if(ge<0||Be<0||bt<0)return null}else if((ge<0||Be<0||bt<0)&&(ge>0||Be>0||bt>0))return null;let Pe=ge+Be+bt;if(Pe===0)return null;let st=ae*(ge*F+Be*z+bt*Y);return(Pe>0?st<0:st>0)?null:this.at(st/Pe,r)}applyMatrix4(e){return this.origin.applyMatrix4(e),this.direction.transformDirection(e),this}equals(e){return e.origin.equals(this.origin)&&e.direction.equals(this.direction)}clone(){return new this.constructor().copy(this)}},pi=class extends fi{constructor(e){super(),this.isMeshBasicMaterial=!0,this.type="MeshBasicMaterial",this.color=new Ge(16777215),this.map=null,this.lightMap=null,this.lightMapIntensity=1,this.aoMap=null,this.aoMapIntensity=1,this.specularMap=null,this.alphaMap=null,this.envMap=null,this.envMapRotation=new Ii,this.combine=Dh,this.reflectivity=1,this.refractionRatio=.98,this.wireframe=!1,this.wireframeLinewidth=1,this.wireframeLinecap="round",this.wireframeLinejoin="round",this.fog=!0,this.setValues(e)}copy(e){return super.copy(e),this.color.copy(e.color),this.map=e.map,this.lightMap=e.lightMap,this.lightMapIntensity=e.lightMapIntensity,this.aoMap=e.aoMap,this.aoMapIntensity=e.aoMapIntensity,this.specularMap=e.specularMap,this.alphaMap=e.alphaMap,this.envMap=e.envMap,this.envMapRotation.copy(e.envMapRotation),this.combine=e.combine,this.reflectivity=e.reflectivity,this.refractionRatio=e.refractionRatio,this.wireframe=e.wireframe,this.wireframeLinewidth=e.wireframeLinewidth,this.wireframeLinecap=e.wireframeLinecap,this.wireframeLinejoin=e.wireframeLinejoin,this.fog=e.fog,this}},Gd=new Ye,ns=new Li,Zo=new En,Hd=new R,jo=new R,Jo=new R,Ko=new R,Wd=new R,Xd=new R,Yd=new R,Qo=new ve,ea=new ve,ta=new ve,ph=new tt,na=new tt,qd=new R,ia=new R,ot=class extends wn{constructor(e=new Qe,t=new pi){super(),this.isMesh=!0,this.type="Mesh",this.geometry=e,this.material=t,this.morphTargetDictionary=void 0,this.morphTargetInfluences=void 0,this.count=1,this.updateMorphTargets()}copy(e,t){return super.copy(e,t),e.morphTargetInfluences!==void 0?this.morphTargetInfluences=e.morphTargetInfluences.slice():this.morphTargetInfluences=void 0,e.morphTargetDictionary!==void 0?this.morphTargetDictionary=Object.assign({},e.morphTargetDictionary):this.morphTargetDictionary=void 0,this.material=Array.isArray(e.material)?e.material.slice():e.material,this.geometry=e.geometry,this.count=e.count,this}updateMorphTargets(){let t=this.geometry.morphAttributes,n=Object.keys(t);if(n.length>0){let s=t[n[0]];if(s!==void 0){this.morphTargetInfluences=[],this.morphTargetDictionary={};for(let r=0,o=s.length;r<o;r++){let a=s[r].name||String(r);this.morphTargetInfluences.push(0),this.morphTargetDictionary[a]=r}}}}getVertexPosition(e,t){return this.getVertexAttribute("position",e,t)}getVertexAttribute(e,t,n){let s=this.geometry,r=s.attributes[e],o=s.morphAttributes[e],a=s.morphTargetsRelative;n.fromBufferAttribute(r,t);let l=this.morphTargetInfluences;if(o&&l){na.setScalar(0);for(let c=0,h=o.length;c<h;c++){let d=l[c];d!==0&&(ph.fromBufferAttribute(o[c],t),a?na.addScaledVector(ph,d):na.addScaledVector(ph.sub(n),d))}n.add(na)}return n}intersectsFrustum(e){return e.intersectsObject(this)}raycast(e,t){let n=this.geometry,s=this.material,r=this.matrixWorld;s!==void 0&&(n.boundingSphere===null&&n.computeBoundingSphere(),Zo.copy(n.boundingSphere),Zo.applyMatrix4(r),ns.copy(e.ray).recast(e.near),!(Zo.containsPoint(ns.origin)===!1&&(ns.intersectSphere(Zo,Hd)===null||ns.origin.distanceToSquared(Hd)>(e.far-e.near)**2))&&(Gd.copy(r).invert(),ns.copy(e.ray).applyMatrix4(Gd),!(n.boundingBox!==null&&ns.intersectsBox(n.boundingBox)===!1)&&this._computeIntersections(e,t,ns)))}_computeIntersections(e,t,n){let s,r=this.geometry,o=this.material,a=r.index,l=r.attributes.position,c=r.attributes.uv,h=r.attributes.uv1,d=r.attributes.normal,u=r.groups,p=r.drawRange;if(a!==null)if(Array.isArray(o))for(let m=0,y=u.length;m<y;m++){let x=u[m],f=o[x.materialIndex],_=Math.max(x.start,p.start),E=Math.min(a.count,Math.min(x.start+x.count,p.start+p.count));for(let M=_,T=E;M<T;M+=3){let w=a.getX(M),g=a.getX(M+1),b=a.getX(M+2);s=sa(this,f,e,n,c,h,d,w,g,b),s&&(s.faceIndex=Math.floor(M/3),s.face.materialIndex=x.materialIndex,t.push(s))}}else{let m=Math.max(0,p.start),y=Math.min(a.count,p.start+p.count);for(let x=m,f=y;x<f;x+=3){let _=a.getX(x),E=a.getX(x+1),M=a.getX(x+2);s=sa(this,o,e,n,c,h,d,_,E,M),s&&(s.faceIndex=Math.floor(x/3),t.push(s))}}else if(l!==void 0)if(Array.isArray(o))for(let m=0,y=u.length;m<y;m++){let x=u[m],f=o[x.materialIndex],_=Math.max(x.start,p.start),E=Math.min(l.count,Math.min(x.start+x.count,p.start+p.count));for(let M=_,T=E;M<T;M+=3){let w=M,g=M+1,b=M+2;s=sa(this,f,e,n,c,h,d,w,g,b),s&&(s.faceIndex=Math.floor(M/3),s.face.materialIndex=x.materialIndex,t.push(s))}}else{let m=Math.max(0,p.start),y=Math.min(l.count,p.start+p.count);for(let x=m,f=y;x<f;x+=3){let _=x,E=x+1,M=x+2;s=sa(this,o,e,n,c,h,d,_,E,M),s&&(s.faceIndex=Math.floor(x/3),t.push(s))}}}};function nx(i,e,t,n,s,r,o,a){let l;if(e.side===Ot?l=n.intersectTriangle(o,r,s,!0,a):l=n.intersectTriangle(s,r,o,e.side===Kn,a),l===null)return null;ia.copy(a),ia.applyMatrix4(i.matrixWorld);let c=t.ray.origin.distanceTo(ia);return c<t.near||c>t.far?null:{distance:c,point:ia.clone(),object:i}}function sa(i,e,t,n,s,r,o,a,l,c){i.getVertexAttribute("position",a,jo),i.getVertexAttribute("position",l,Jo),i.getVertexAttribute("position",c,Ko);let h=nx(i,e,t,n,jo,Jo,Ko,qd);if(h){let d=new R;Nr.getBarycoord(qd,jo,Jo,Ko,d),s&&(i.getVertexAttribute("uv",a,Qo),i.getVertexAttribute("uv",l,ea),i.getVertexAttribute("uv",c,ta),h.uv=new ve().addScaledVector(Qo,d.x).addScaledVector(ea,d.y).addScaledVector(ta,d.z)),r&&(i.getVertexAttribute("uv1",a,Qo),i.getVertexAttribute("uv1",l,ea),i.getVertexAttribute("uv1",c,ta),h.uv1=new ve().addScaledVector(Qo,d.x).addScaledVector(ea,d.y).addScaledVector(ta,d.z)),o&&(i.getVertexAttribute("normal",a,Wd),i.getVertexAttribute("normal",l,Xd),i.getVertexAttribute("normal",c,Yd),h.normal=new R().addScaledVector(Wd,d.x).addScaledVector(Xd,d.y).addScaledVector(Yd,d.z),h.normal.dot(n.direction)>0&&h.normal.multiplyScalar(-1));let u={a,b:l,c,normal:new R,materialIndex:0};Nr.getNormal(jo,Jo,Ko,u.normal),h.face=u,h.barycoord=d}return h}var Da=class extends en{constructor(e=null,t=1,n=1,s,r,o,a,l,c=yt,h=yt,d,u){super(null,o,a,l,c,h,s,r,d,u),this.isDataTexture=!0,this.image={data:e,width:t,height:n},this.generateMipmaps=!1,this.flipY=!1,this.unpackAlignment=1}};var is=new En,ix=new ve(.5,.5),ra=new R,ss=class{constructor(e=new jt,t=new jt,n=new jt,s=new jt,r=new jt,o=new jt){this.planes=[e,t,n,s,r,o]}set(e,t,n,s,r,o){let a=this.planes;return a[0].copy(e),a[1].copy(t),a[2].copy(n),a[3].copy(s),a[4].copy(r),a[5].copy(o),this}copy(e){let t=this.planes;for(let n=0;n<6;n++)t[n].copy(e.planes[n]);return this}setFromProjectionMatrix(e,t=Mn,n=!1){let s=this.planes,r=e.elements,o=r[0],a=r[1],l=r[2],c=r[3],h=r[4],d=r[5],u=r[6],p=r[7],m=r[8],y=r[9],x=r[10],f=r[11],_=r[12],E=r[13],M=r[14],T=r[15];if(s[0].setComponents(c-o,p-h,f-m,T-_).normalize(),s[1].setComponents(c+o,p+h,f+m,T+_).normalize(),s[2].setComponents(c+a,p+d,f+y,T+E).normalize(),s[3].setComponents(c-a,p-d,f-y,T-E).normalize(),n)s[4].setComponents(l,u,x,M).normalize(),s[5].setComponents(c-l,p-u,f-x,T-M).normalize();else if(s[4].setComponents(c-l,p-u,f-x,T-M).normalize(),t===Mn)s[5].setComponents(c+l,p+u,f+x,T+M).normalize();else if(t===Rr)s[5].setComponents(l,u,x,M).normalize();else throw new Error("THREE.Frustum.setFromProjectionMatrix(): Invalid coordinate system: "+t);return this}intersectsObject(e){if(e.boundingSphere!==void 0)e.boundingSphere===null&&e.computeBoundingSphere(),is.copy(e.boundingSphere).applyMatrix4(e.matrixWorld);else{let t=e.geometry;t.boundingSphere===null&&t.computeBoundingSphere(),is.copy(t.boundingSphere).applyMatrix4(e.matrixWorld)}return this.intersectsSphere(is)}intersectsSprite(e){is.center.set(0,0,0);let t=ix.distanceTo(e.center);return is.radius=.7071067811865476+t,is.applyMatrix4(e.matrixWorld),this.intersectsSphere(is)}intersectsSphere(e){let t=this.planes,n=e.center,s=-e.radius;for(let r=0;r<6;r++)if(t[r].distanceToPoint(n)<s)return!1;return!0}intersectsBox(e){let t=this.planes;for(let n=0;n<6;n++){let s=t[n];if(ra.x=s.normal.x>0?e.max.x:e.min.x,ra.y=s.normal.y>0?e.max.y:e.min.y,ra.z=s.normal.z>0?e.max.z:e.min.z,s.distanceToPoint(ra)<0)return!1}return!0}containsPoint(e){let t=this.planes;for(let n=0;n<6;n++)if(t[n].distanceToPoint(e)<0)return!1;return!0}clone(){return new this.constructor().copy(this)}},$d=new Ye,Na=class i{constructor(){this.coordinateSystem=Mn,this._frustums=[],this._count=0}setFromArrayCamera(e){let t=e.cameras,n=this._frustums;for(let s=0;s<t.length;s++){let r=t[s];$d.multiplyMatrices(r.projectionMatrix,r.matrixWorldInverse),n[s]===void 0&&(n[s]=new ss),n[s].setFromProjectionMatrix($d,r.coordinateSystem,r.reversedDepth)}return this._count=t.length,this}getFrustum(e){return this._frustums[e]}intersectsObject(e){let t=this._frustums;for(let n=0;n<this._count;n++)if(t[n].intersectsObject(e))return!0;return!1}intersectsSprite(e){let t=this._frustums;for(let n=0;n<this._count;n++)if(t[n].intersectsSprite(e))return!0;return!1}intersectsSphere(e){let t=this._frustums;for(let n=0;n<this._count;n++)if(t[n].intersectsSphere(e))return!0;return!1}intersectsBox(e){let t=this._frustums;for(let n=0;n<this._count;n++)if(t[n].intersectsBox(e))return!0;return!1}containsPoint(e){let t=this._frustums;for(let n=0;n<this._count;n++)if(t[n].containsPoint(e))return!0;return!1}copy(e){this.coordinateSystem=e.coordinateSystem;let t=this._frustums,n=e._frustums;for(let s=0;s<e._count;s++)t[s]===void 0&&(t[s]=new ss),t[s].copy(n[s]);return this._count=e._count,this}clone(){return new i().copy(this)}};var Di=class extends fi{constructor(e){super(),this.isLineBasicMaterial=!0,this.type="LineBasicMaterial",this.color=new Ge(16777215),this.map=null,this.linewidth=1,this.linecap="round",this.linejoin="round",this.fog=!0,this.setValues(e)}copy(e){return super.copy(e),this.color.copy(e.color),this.map=e.map,this.linewidth=e.linewidth,this.linecap=e.linecap,this.linejoin=e.linejoin,this.fog=e.fog,this}},Ua=new R,Fa=new R,Zd=new Ye,br=new Li,oa=new En,mh=new R,jd=new R,Oa=class extends wn{constructor(e=new Qe,t=new Di){super(),this.isLine=!0,this.type="Line",this.geometry=e,this.material=t,this.morphTargetDictionary=void 0,this.morphTargetInfluences=void 0,this.updateMorphTargets()}copy(e,t){return super.copy(e,t),e.morphTargetInfluences!==void 0?this.morphTargetInfluences=e.morphTargetInfluences.slice():this.morphTargetInfluences=void 0,e.morphTargetDictionary!==void 0?this.morphTargetDictionary=Object.assign({},e.morphTargetDictionary):this.morphTargetDictionary=void 0,this.material=Array.isArray(e.material)?e.material.slice():e.material,this.geometry=e.geometry,this}computeLineDistances(){let e=this.geometry;if(e.index===null){let t=e.attributes.position,n=[0];for(let s=1,r=t.count;s<r;s++)Ua.fromBufferAttribute(t,s-1),Fa.fromBufferAttribute(t,s),n[s]=n[s-1],n[s]+=Ua.distanceTo(Fa);e.setAttribute("lineDistance",new qe(n,1))}else Ce("Line.computeLineDistances(): Computation only possible with non-indexed BufferGeometry.");return this}intersectsFrustum(e){return e.intersectsObject(this)}raycast(e,t){let n=this.geometry,s=this.matrixWorld,r=e.params.Line.threshold,o=n.drawRange;if(n.boundingSphere===null&&n.computeBoundingSphere(),oa.copy(n.boundingSphere),oa.applyMatrix4(s),oa.radius+=r,e.ray.intersectsSphere(oa)===!1)return;Zd.copy(s).invert(),br.copy(e.ray).applyMatrix4(Zd);let a=r/s.getMaxScaleOnAxis(),l=a*a,c=this.isLineSegments?2:1,h=n.index,u=n.attributes.position;if(h!==null){let p=Math.max(0,o.start),m=Math.min(h.count,o.start+o.count);for(let y=p,x=m-1;y<x;y+=c){let f=h.getX(y),_=h.getX(y+1),E=aa(this,e,br,l,f,_,y);E&&t.push(E)}if(this.isLineLoop){let y=h.getX(m-1),x=h.getX(p),f=aa(this,e,br,l,y,x,m-1);f&&t.push(f)}}else{let p=Math.max(0,o.start),m=Math.min(u.count,o.start+o.count);for(let y=p,x=m-1;y<x;y+=c){let f=aa(this,e,br,l,y,y+1,y);f&&t.push(f)}if(this.isLineLoop){let y=aa(this,e,br,l,m-1,p,m-1);y&&t.push(y)}}}updateMorphTargets(){let t=this.geometry.morphAttributes,n=Object.keys(t);if(n.length>0){let s=t[n[0]];if(s!==void 0){this.morphTargetInfluences=[],this.morphTargetDictionary={};for(let r=0,o=s.length;r<o;r++){let a=s[r].name||String(r);this.morphTargetInfluences.push(0),this.morphTargetDictionary[a]=r}}}}};function aa(i,e,t,n,s,r,o){let a=i.geometry.attributes.position;if(Ua.fromBufferAttribute(a,s),Fa.fromBufferAttribute(a,r),t.distanceSqToSegment(Ua,Fa,mh,jd)>n)return;mh.applyMatrix4(i.matrixWorld);let c=e.ray.origin.distanceTo(mh);if(!(c<e.near||c>e.far))return{distance:c,point:jd.clone().applyMatrix4(i.matrixWorld),index:o,face:null,faceIndex:null,barycoord:null,object:i}}var Jd=new R,Kd=new R,Ni=class extends Oa{constructor(e,t){super(e,t),this.isLineSegments=!0,this.type="LineSegments"}computeLineDistances(){let e=this.geometry;if(e.index===null){let t=e.attributes.position,n=[];for(let s=0,r=t.count;s<r;s+=2)Jd.fromBufferAttribute(t,s),Kd.fromBufferAttribute(t,s+1),n[s]=s===0?0:n[s-1],n[s+1]=n[s]+Jd.distanceTo(Kd);e.setAttribute("lineDistance",new qe(n,1))}else Ce("LineSegments.computeLineDistances(): Computation only possible with non-indexed BufferGeometry.");return this}};var Ba=class extends fi{constructor(e){super(),this.isPointsMaterial=!0,this.type="PointsMaterial",this.color=new Ge(16777215),this.map=null,this.alphaMap=null,this.size=1,this.sizeAttenuation=!0,this.fog=!0,this.setValues(e)}copy(e){return super.copy(e),this.color.copy(e.color),this.map=e.map,this.alphaMap=e.alphaMap,this.size=e.size,this.sizeAttenuation=e.sizeAttenuation,this.fog=e.fog,this}},Qd=new Ye,bh=new Li,la=new En,ca=new R,Or=class extends wn{constructor(e=new Qe,t=new Ba){super(),this.isPoints=!0,this.type="Points",this.geometry=e,this.material=t,this.morphTargetDictionary=void 0,this.morphTargetInfluences=void 0,this.updateMorphTargets()}copy(e,t){return super.copy(e,t),e.morphTargetInfluences!==void 0?this.morphTargetInfluences=e.morphTargetInfluences.slice():this.morphTargetInfluences=void 0,e.morphTargetDictionary!==void 0?this.morphTargetDictionary=Object.assign({},e.morphTargetDictionary):this.morphTargetDictionary=void 0,this.material=Array.isArray(e.material)?e.material.slice():e.material,this.geometry=e.geometry,this}intersectsFrustum(e){return e.intersectsObject(this)}raycast(e,t){let n=this.geometry,s=this.matrixWorld,r=e.params.Points.threshold,o=n.drawRange;if(n.boundingSphere===null&&n.computeBoundingSphere(),la.copy(n.boundingSphere),la.applyMatrix4(s),la.radius+=r,e.ray.intersectsSphere(la)===!1)return;Qd.copy(s).invert(),bh.copy(e.ray).applyMatrix4(Qd);let a=r/s.getMaxScaleOnAxis(),l=a*a,c=n.index,d=n.attributes.position;if(c!==null){let u=Math.max(0,o.start),p=Math.min(c.count,o.start+o.count);for(let m=u,y=p;m<y;m++){let x=c.getX(m);ca.fromBufferAttribute(d,x),ef(ca,x,l,s,e,t,this)}}else{let u=Math.max(0,o.start),p=Math.min(d.count,o.start+o.count);for(let m=u,y=p;m<y;m++)ca.fromBufferAttribute(d,m),ef(ca,m,l,s,e,t,this)}}updateMorphTargets(){let t=this.geometry.morphAttributes,n=Object.keys(t);if(n.length>0){let s=t[n[0]];if(s!==void 0){this.morphTargetInfluences=[],this.morphTargetDictionary={};for(let r=0,o=s.length;r<o;r++){let a=s[r].name||String(r);this.morphTargetInfluences.push(0),this.morphTargetDictionary[a]=r}}}}};function ef(i,e,t,n,s,r,o){let a=bh.distanceSqToPoint(i);if(a<t){let l=new R;bh.closestPointToPoint(i,l),l.applyMatrix4(n);let c=s.ray.origin.distanceTo(l);if(c<s.near||c>s.far)return;r.push({distance:c,distanceToRay:Math.sqrt(a),point:l,index:e,face:null,faceIndex:null,barycoord:null,object:o})}}var Br=class extends en{constructor(e=[],t=xi,n,s,r,o,a,l,c,h){super(e,t,n,s,r,o,a,l,c,h),this.isCubeTexture=!0,this.flipY=!1}get images(){return this.image}set images(e){this.image=e}};var mi=class extends en{constructor(e,t,n=Bn,s,r,o,a=yt,l=yt,c,h=Zn,d=1){if(h!==Zn&&h!==ei)throw new Error("THREE.DepthTexture: format must be either THREE.DepthFormat or THREE.DepthStencilFormat");let u={width:e,height:t,depth:d};super(u,s,r,o,a,l,h,n,c),this.isDepthTexture=!0,this.flipY=!1,this.generateMipmaps=!1,this.compareFunction=null}copy(e){return super.copy(e),this.source=new zs(Object.assign({},e.image)),this.compareFunction=e.compareFunction,this}toJSON(e){let t=super.toJSON(e);return t.compareFunction=this.compareFunction,t}},kr=class extends mi{constructor(e,t=Bn,n=xi,s,r,o=yt,a=yt,l,c=Zn){let h={width:e,height:e,depth:1},d=[h,h,h,h,h,h];super(e,e,t,n,s,r,o,a,l,c),this.image=d,this.isCubeDepthTexture=!0,this.isCubeTexture=!0}get images(){return this.image}set images(e){this.image=e}},zr=class extends en{constructor(e=null){super(),this.sourceTexture=e,this.isExternalTexture=!0}copy(e){return super.copy(e),this.sourceTexture=e.sourceTexture,this}},jn=class i extends Qe{constructor(e=1,t=1,n=1,s=1,r=1,o=1){super(),this.type="BoxGeometry",this.parameters={width:e,height:t,depth:n,widthSegments:s,heightSegments:r,depthSegments:o};let a=this;s=Math.floor(s),r=Math.floor(r),o=Math.floor(o);let l=[],c=[],h=[],d=[],u=0,p=0;m("z","y","x",-1,-1,n,t,e,o,r,0),m("z","y","x",1,-1,n,t,-e,o,r,1),m("x","z","y",1,1,e,n,t,s,o,2),m("x","z","y",1,-1,e,n,-t,s,o,3),m("x","y","z",1,-1,e,t,n,s,r,4),m("x","y","z",-1,-1,e,t,-n,s,r,5),this.setIndex(l),this.setAttribute("position",new qe(c,3)),this.setAttribute("normal",new qe(h,3)),this.setAttribute("uv",new qe(d,2));function m(y,x,f,_,E,M,T,w,g,b,I){let C=M/g,U=T/b,F=M/2,L=T/2,k=w/2,z=g+1,W=b+1,O=0,Y=0,B=new R;for(let q=0;q<W;q++){let ae=q*U-L;for(let Q=0;Q<z;Q++){let Te=Q*C-F;B[y]=Te*_,B[x]=ae*E,B[f]=k,c.push(B.x,B.y,B.z),B[y]=0,B[x]=0,B[f]=w>0?1:-1,h.push(B.x,B.y,B.z),d.push(Q/g),d.push(1-q/b),O+=1}}for(let q=0;q<b;q++)for(let ae=0;ae<g;ae++){let Q=u+ae+z*q,Te=u+ae+z*(q+1),$=u+(ae+1)+z*(q+1),se=u+(ae+1)+z*q;l.push(Q,Te,se),l.push(Te,$,se),Y+=6}a.addGroup(p,Y,I),p+=Y,u+=O}}copy(e){return super.copy(e),this.parameters=Object.assign({},e.parameters),this}static fromJSON(e){return new i(e.width,e.height,e.depth,e.widthSegments,e.heightSegments,e.depthSegments)}};var Vr=class i extends Qe{constructor(e=1,t=1,n=1,s=32,r=1,o=!1,a=0,l=Math.PI*2){super(),this.type="CylinderGeometry",this.parameters={radiusTop:e,radiusBottom:t,height:n,radialSegments:s,heightSegments:r,openEnded:o,thetaStart:a,thetaLength:l};let c=this;s=Math.floor(s),r=Math.floor(r);let h=[],d=[],u=[],p=[],m=0,y=[],x=n/2,f=0;_(),o===!1&&(e>0&&E(!0),t>0&&E(!1)),this.setIndex(h),this.setAttribute("position",new qe(d,3)),this.setAttribute("normal",new qe(u,3)),this.setAttribute("uv",new qe(p,2));function _(){let M=new R,T=new R,w=0,g=(t-e)/n;for(let b=0;b<=r;b++){let I=[],C=b/r,U=C*(t-e)+e;for(let F=0;F<=s;F++){let L=F/s,k=L*l+a,z=Math.sin(k),W=Math.cos(k);T.x=U*z,T.y=-C*n+x,T.z=U*W,d.push(T.x,T.y,T.z),M.set(z,g,W).normalize(),u.push(M.x,M.y,M.z),p.push(L,1-C),I.push(m++)}y.push(I)}for(let b=0;b<s;b++)for(let I=0;I<r;I++){let C=y[I][b],U=y[I+1][b],F=y[I+1][b+1],L=y[I][b+1];(e>0||I!==0)&&(h.push(C,U,L),w+=3),(t>0||I!==r-1)&&(h.push(U,F,L),w+=3)}c.addGroup(f,w,0),f+=w}function E(M){let T=m,w=new ve,g=new R,b=0,I=M===!0?e:t,C=M===!0?1:-1;for(let F=1;F<=s;F++)d.push(0,x*C,0),u.push(0,C,0),p.push(.5,.5),m++;let U=m;for(let F=0;F<=s;F++){let k=F/s*l+a,z=Math.cos(k),W=Math.sin(k);g.x=I*W,g.y=x*C,g.z=I*z,d.push(g.x,g.y,g.z),u.push(0,C,0),w.x=z*.5+.5,w.y=W*.5*C+.5,p.push(w.x,w.y),m++}for(let F=0;F<s;F++){let L=T+F,k=U+F;M===!0?h.push(k,k+1,L):h.push(k+1,k,L),b+=3}c.addGroup(f,b,M===!0?1:2),f+=b}}copy(e){return super.copy(e),this.parameters=Object.assign({},e.parameters),this}static fromJSON(e){return new i(e.radiusTop,e.radiusBottom,e.height,e.radialSegments,e.heightSegments,e.openEnded,e.thetaStart,e.thetaLength)}};function sx(i,e,t=2){let n=e&&e.length,s=n?e[0]*t:i.length,r=Zf(i,0,s,t,!0),o=[];if(!r||r.next===r.prev)return o;let a,l,c;if(n&&(r=cx(i,e,r,t)),i.length>80*t){a=i[0],l=i[1];let h=a,d=l;for(let u=t;u<s;u+=t){let p=i[u],m=i[u+1];p<a&&(a=p),m<l&&(l=m),p>h&&(h=p),m>d&&(d=m)}c=Math.max(h-a,d-l),c=c!==0?32767/c:0}return Gr(r,o,t,a,l,c,0),o}function Zf(i,e,t,n,s){let r;if(s===vx(i,e,t,n)>0)for(let o=e;o<t;o+=n)r=tf(o/n|0,i[o],i[o+1],r);else for(let o=t-n;o>=e;o-=n)r=tf(o/n|0,i[o],i[o+1],r);return r&&Gs(r,r.next)&&(Wr(r),r=r.next),r}function rs(i,e){if(!i)return i;e||(e=i);let t=i,n;do if(n=!1,!t.steiner&&(Gs(t,t.next)||xt(t.prev,t,t.next)===0)){if(Wr(t),t=e=t.prev,t===t.next)break;n=!0}else t=t.next;while(n||t!==e);return e}function Gr(i,e,t,n,s,r,o){if(!i)return;!o&&r&&px(i,n,s,r);let a=i;for(;i.prev!==i.next;){let l=i.prev,c=i.next;if(r?ox(i,n,s,r):rx(i)){e.push(l.i,i.i,c.i),Wr(i),i=c.next,a=c.next;continue}if(i=c,i===a){o?o===1?(i=ax(rs(i),e),Gr(i,e,t,n,s,r,2)):o===2&&lx(i,e,t,n,s,r):Gr(rs(i),e,t,n,s,r,1);break}}}function rx(i){let e=i.prev,t=i,n=i.next;if(xt(e,t,n)>=0)return!1;let s=e.x,r=t.x,o=n.x,a=e.y,l=t.y,c=n.y,h=Math.min(s,r,o),d=Math.min(a,l,c),u=Math.max(s,r,o),p=Math.max(a,l,c),m=n.next;for(;m!==e;){if(m.x>=h&&m.x<=u&&m.y>=d&&m.y<=p&&Sr(s,a,r,l,o,c,m.x,m.y)&&xt(m.prev,m,m.next)>=0)return!1;m=m.next}return!0}function ox(i,e,t,n){let s=i.prev,r=i,o=i.next;if(xt(s,r,o)>=0)return!1;let a=s.x,l=r.x,c=o.x,h=s.y,d=r.y,u=o.y,p=Math.min(a,l,c),m=Math.min(h,d,u),y=Math.max(a,l,c),x=Math.max(h,d,u),f=Sh(p,m,e,t,n),_=Sh(y,x,e,t,n),E=i.prevZ,M=i.nextZ;for(;E&&E.z>=f&&M&&M.z<=_;){if(E.x>=p&&E.x<=y&&E.y>=m&&E.y<=x&&E!==s&&E!==o&&Sr(a,h,l,d,c,u,E.x,E.y)&&xt(E.prev,E,E.next)>=0||(E=E.prevZ,M.x>=p&&M.x<=y&&M.y>=m&&M.y<=x&&M!==s&&M!==o&&Sr(a,h,l,d,c,u,M.x,M.y)&&xt(M.prev,M,M.next)>=0))return!1;M=M.nextZ}for(;E&&E.z>=f;){if(E.x>=p&&E.x<=y&&E.y>=m&&E.y<=x&&E!==s&&E!==o&&Sr(a,h,l,d,c,u,E.x,E.y)&&xt(E.prev,E,E.next)>=0)return!1;E=E.prevZ}for(;M&&M.z<=_;){if(M.x>=p&&M.x<=y&&M.y>=m&&M.y<=x&&M!==s&&M!==o&&Sr(a,h,l,d,c,u,M.x,M.y)&&xt(M.prev,M,M.next)>=0)return!1;M=M.nextZ}return!0}function ax(i,e){let t=i;do{let n=t.prev,s=t.next.next;!Gs(n,s)&&Jf(n,t,t.next,s)&&Hr(n,s)&&Hr(s,n)&&(e.push(n.i,t.i,s.i),Wr(t),Wr(t.next),t=i=s),t=t.next}while(t!==i);return rs(t)}function lx(i,e,t,n,s,r){let o=i;do{let a=o.next.next;for(;a!==o.prev;){if(o.i!==a.i&&xx(o,a)){let l=Kf(o,a);o=rs(o,o.next),l=rs(l,l.next),Gr(o,e,t,n,s,r,0),Gr(l,e,t,n,s,r,0);return}a=a.next}o=o.next}while(o!==i)}function cx(i,e,t,n){let s=[];for(let r=0,o=e.length;r<o;r++){let a=e[r]*n,l=r<o-1?e[r+1]*n:i.length,c=Zf(i,a,l,n,!1);c===c.next&&(c.steiner=!0),s.push(gx(c))}s.sort(hx);for(let r=0;r<s.length;r++)t=ux(s[r],t);return t}function hx(i,e){let t=i.x-e.x;if(t===0&&(t=i.y-e.y,t===0)){let n=(i.next.y-i.y)/(i.next.x-i.x),s=(e.next.y-e.y)/(e.next.x-e.x);t=n-s}return t}function ux(i,e){let t=dx(i,e);if(!t)return e;let n=Kf(t,i);return rs(n,n.next),rs(t,t.next)}function dx(i,e){let t=e,n=i.x,s=i.y,r=-1/0,o;if(Gs(i,t))return t;do{if(Gs(i,t.next))return t.next;if(s<=t.y&&s>=t.next.y&&t.next.y!==t.y){let d=t.x+(s-t.y)*(t.next.x-t.x)/(t.next.y-t.y);if(d<=n&&d>r&&(r=d,o=t.x<t.next.x?t:t.next,d===n))return o}t=t.next}while(t!==e);if(!o)return null;let a=o,l=o.x,c=o.y,h=1/0;t=o;do{if(n>=t.x&&t.x>=l&&n!==t.x&&jf(s<c?n:r,s,l,c,s<c?r:n,s,t.x,t.y)){let d=Math.abs(s-t.y)/(n-t.x);Hr(t,i)&&(d<h||d===h&&(t.x>o.x||t.x===o.x&&fx(o,t)))&&(o=t,h=d)}t=t.next}while(t!==a);return o}function fx(i,e){return xt(i.prev,i,e.prev)<0&&xt(e.next,i,i.next)<0}function px(i,e,t,n){let s=i;do s.z===0&&(s.z=Sh(s.x,s.y,e,t,n)),s.prevZ=s.prev,s.nextZ=s.next,s=s.next;while(s!==i);s.prevZ.nextZ=null,s.prevZ=null,mx(s)}function mx(i){let e,t=1;do{let n=i,s;i=null;let r=null;for(e=0;n;){e++;let o=n,a=0;for(let c=0;c<t&&(a++,o=o.nextZ,!!o);c++);let l=t;for(;a>0||l>0&&o;)a!==0&&(l===0||!o||n.z<=o.z)?(s=n,n=n.nextZ,a--):(s=o,o=o.nextZ,l--),r?r.nextZ=s:i=s,s.prevZ=r,r=s;n=o}r.nextZ=null,t*=2}while(e>1);return i}function Sh(i,e,t,n,s){return i=(i-t)*s|0,e=(e-n)*s|0,i=(i|i<<8)&16711935,i=(i|i<<4)&252645135,i=(i|i<<2)&858993459,i=(i|i<<1)&1431655765,e=(e|e<<8)&16711935,e=(e|e<<4)&252645135,e=(e|e<<2)&858993459,e=(e|e<<1)&1431655765,i|e<<1}function gx(i){let e=i,t=i;do(e.x<t.x||e.x===t.x&&e.y<t.y)&&(t=e),e=e.next;while(e!==i);return t}function jf(i,e,t,n,s,r,o,a){return(s-o)*(e-a)>=(i-o)*(r-a)&&(i-o)*(n-a)>=(t-o)*(e-a)&&(t-o)*(r-a)>=(s-o)*(n-a)}function Sr(i,e,t,n,s,r,o,a){return!(i===o&&e===a)&&jf(i,e,t,n,s,r,o,a)}function xx(i,e){return i.next.i!==e.i&&i.prev.i!==e.i&&!yx(i,e)&&(Hr(i,e)&&Hr(e,i)&&_x(i,e)&&(xt(i.prev,i,e.prev)||xt(i,e.prev,e))||Gs(i,e)&&xt(i.prev,i,i.next)>0&&xt(e.prev,e,e.next)>0)}function xt(i,e,t){return(e.y-i.y)*(t.x-e.x)-(e.x-i.x)*(t.y-e.y)}function Gs(i,e){return i.x===e.x&&i.y===e.y}function Jf(i,e,t,n){let s=ua(xt(i,e,t)),r=ua(xt(i,e,n)),o=ua(xt(t,n,i)),a=ua(xt(t,n,e));return!!(s!==r&&o!==a||s===0&&ha(i,t,e)||r===0&&ha(i,n,e)||o===0&&ha(t,i,n)||a===0&&ha(t,e,n))}function ha(i,e,t){return e.x<=Math.max(i.x,t.x)&&e.x>=Math.min(i.x,t.x)&&e.y<=Math.max(i.y,t.y)&&e.y>=Math.min(i.y,t.y)}function ua(i){return i>0?1:i<0?-1:0}function yx(i,e){let t=i;do{if(t.i!==i.i&&t.next.i!==i.i&&t.i!==e.i&&t.next.i!==e.i&&Jf(t,t.next,i,e))return!0;t=t.next}while(t!==i);return!1}function Hr(i,e){return xt(i.prev,i,i.next)<0?xt(i,e,i.next)>=0&&xt(i,i.prev,e)>=0:xt(i,e,i.prev)<0||xt(i,i.next,e)<0}function _x(i,e){let t=i,n=!1,s=(i.x+e.x)/2,r=(i.y+e.y)/2;do t.y>r!=t.next.y>r&&t.next.y!==t.y&&s<(t.next.x-t.x)*(r-t.y)/(t.next.y-t.y)+t.x&&(n=!n),t=t.next;while(t!==i);return n}function Kf(i,e){let t=Mh(i.i,i.x,i.y),n=Mh(e.i,e.x,e.y),s=i.next,r=e.prev;return i.next=e,e.prev=i,t.next=s,s.prev=t,n.next=t,t.prev=n,r.next=n,n.prev=r,n}function tf(i,e,t,n){let s=Mh(i,e,t);return n?(s.next=n.next,s.prev=n,n.next.prev=s,n.next=s):(s.prev=s,s.next=s),s}function Wr(i){i.next.prev=i.prev,i.prev.next=i.next,i.prevZ&&(i.prevZ.nextZ=i.nextZ),i.nextZ&&(i.nextZ.prevZ=i.prevZ)}function Mh(i,e,t){return{i,x:e,y:t,prev:null,next:null,z:0,prevZ:null,nextZ:null,steiner:!1}}function vx(i,e,t,n){let s=0;for(let r=e,o=t-n;r<t;r+=n)s+=(i[o]-i[r])*(i[r+1]+i[o+1]),o=r;return s}var wh=class{static triangulate(e,t,n=2){return sx(e,t,n)}},Xr=class i{static area(e){let t=e.length,n=0;for(let s=t-1,r=0;r<t;s=r++)n+=e[s].x*e[r].y-e[r].x*e[s].y;return n*.5}static isClockWise(e){return i.area(e)<0}static triangulateShape(e,t){let n=[],s=[],r=[];nf(e),sf(n,e);let o=e.length;t.forEach(nf);for(let l=0;l<t.length;l++)s.push(o),o+=t[l].length,sf(n,t[l]);let a=wh.triangulate(n,s);for(let l=0;l<a.length;l+=3)r.push(a.slice(l,l+3));return r}};function nf(i){let e=i.length;e>2&&i[e-1].equals(i[0])&&i.pop()}function sf(i,e){for(let t=0;t<e.length;t++)i.push(e[t].x),i.push(e[t].y)}var gi=class i extends Qe{constructor(e=1,t=1,n=1,s=1){super(),this.type="PlaneGeometry",this.parameters={width:e,height:t,widthSegments:n,heightSegments:s};let r=e/2,o=t/2,a=Math.floor(n),l=Math.floor(s),c=a+1,h=l+1,d=e/a,u=t/l,p=[],m=[],y=[],x=[];for(let f=0;f<h;f++){let _=f*u-o;for(let E=0;E<c;E++){let M=E*d-r;m.push(M,-_,0),y.push(0,0,1),x.push(E/a),x.push(1-f/l)}}for(let f=0;f<l;f++)for(let _=0;_<a;_++){let E=_+c*f,M=_+c*(f+1),T=_+1+c*(f+1),w=_+1+c*f;p.push(E,M,w),p.push(M,T,w)}this.setIndex(p),this.setAttribute("position",new qe(m,3)),this.setAttribute("normal",new qe(y,3)),this.setAttribute("uv",new qe(x,2))}copy(e){return super.copy(e),this.parameters=Object.assign({},e.parameters),this}static fromJSON(e){return new i(e.width,e.height,e.widthSegments,e.heightSegments)}};var Yr=class i extends Qe{constructor(e=1,t=32,n=16,s=0,r=Math.PI*2,o=0,a=Math.PI){super(),this.type="SphereGeometry",this.parameters={radius:e,widthSegments:t,heightSegments:n,phiStart:s,phiLength:r,thetaStart:o,thetaLength:a},t=Math.max(3,Math.floor(t)),n=Math.max(2,Math.floor(n));let l=Math.min(o+a,Math.PI),c=0,h=[],d=new R,u=new R,p=[],m=[],y=[],x=[];for(let f=0;f<=n;f++){let _=[],E=f/n,M=o+E*a,T=e*Math.cos(M),w=Math.sqrt(e*e-T*T),g=0;f===0&&o===0?g=.5/t:f===n&&l===Math.PI&&(g=-.5/t);for(let b=0;b<=t;b++){let I=b/t,C=s+I*r;d.x=-w*Math.cos(C),d.y=T,d.z=w*Math.sin(C),m.push(d.x,d.y,d.z),u.copy(d).normalize(),y.push(u.x,u.y,u.z),x.push(I+g,1-E),_.push(c++)}h.push(_)}for(let f=0;f<n;f++)for(let _=0;_<t;_++){let E=h[f][_+1],M=h[f][_],T=h[f+1][_],w=h[f+1][_+1];(f!==0||o>0)&&p.push(E,M,w),(f!==n-1||l<Math.PI)&&p.push(M,T,w)}this.setIndex(p),this.setAttribute("position",new qe(m,3)),this.setAttribute("normal",new qe(y,3)),this.setAttribute("uv",new qe(x,2))}copy(e){return super.copy(e),this.parameters=Object.assign({},e.parameters),this}static fromJSON(e){return new i(e.radius,e.widthSegments,e.heightSegments,e.phiStart,e.phiLength,e.thetaStart,e.thetaLength)}};var qr=class extends Qe{constructor(e=null){if(super(),this.type="WireframeGeometry",this.parameters={geometry:e},e!==null){let t=[],n=new Set,s=new R,r=new R;if(e.index!==null){let o=e.attributes.position,a=e.index,l=e.groups;l.length===0&&(l=[{start:0,count:a.count,materialIndex:0}]);for(let c=0,h=l.length;c<h;++c){let d=l[c],u=d.start,p=d.count;for(let m=u,y=Math.min(a.count,u+p);m<y;m+=3)for(let x=0;x<3;x++){let f=a.getX(m+x),_=a.getX(m+(x+1)%3);s.fromBufferAttribute(o,f),r.fromBufferAttribute(o,_),rf(s,r,n)===!0&&(t.push(s.x,s.y,s.z),t.push(r.x,r.y,r.z))}}}else{let o=e.attributes.position;for(let a=0,l=o.count/3;a<l;a++)for(let c=0;c<3;c++){let h=3*a+c,d=3*a+(c+1)%3;s.fromBufferAttribute(o,h),r.fromBufferAttribute(o,d),rf(s,r,n)===!0&&(t.push(s.x,s.y,s.z),t.push(r.x,r.y,r.z))}}this.setAttribute("position",new qe(t,3))}}copy(e){return super.copy(e),this.parameters=Object.assign({},e.parameters),this}};function rf(i,e,t){let n=`${i.x},${i.y},${i.z}-${e.x},${e.y},${e.z}`,s=`${e.x},${e.y},${e.z}-${i.x},${i.y},${i.z}`;return t.has(n)===!0||t.has(s)===!0?!1:(t.add(n),t.add(s),!0)}function hs(i){let e={};for(let t in i){e[t]={};for(let n in i[t]){let s=i[t][n];if(of(s))s.isRenderTargetTexture?(Ce("UniformsUtils: Textures of render targets cannot be cloned via cloneUniforms() or mergeUniforms()."),e[t][n]=null):e[t][n]=s.clone();else if(Array.isArray(s))if(of(s[0])){let r=[];for(let o=0,a=s.length;o<a;o++)r[o]=s[o].clone();e[t][n]=r}else e[t][n]=s.slice();else e[t][n]=s}}return e}function Xt(i){let e={};for(let t=0;t<i.length;t++){let n=hs(i[t]);for(let s in n)e[s]=n[s]}return e}function of(i){return i&&(i.isColor||i.isMatrix3||i.isMatrix4||i.isVector2||i.isVector3||i.isVector4||i.isTexture||i.isQuaternion)}function bx(i){let e=[];for(let t=0;t<i.length;t++)e.push(i[t].clone());return e}function ru(i){let e=i.getRenderTarget();return e===null?i.outputColorSpace:e.isXRRenderTarget===!0?e.texture.colorSpace:Je.workingColorSpace}var ho={clone:hs,merge:Xt},Sx=`void main() {
	gl_Position = projectionMatrix * modelViewMatrix * vec4( position, 1.0 );
}`,Mx=`void main() {
	gl_FragColor = vec4( 1.0, 0.0, 0.0, 1.0 );
}`,gt=class extends fi{constructor(e){super(),this.isShaderMaterial=!0,this.type="ShaderMaterial",this.defines={},this.uniforms={},this.uniformsGroups=[],this.vertexShader=Sx,this.fragmentShader=Mx,this.linewidth=1,this.wireframe=!1,this.wireframeLinewidth=1,this.fog=!1,this.lights=!1,this.clipping=!1,this.forceSinglePass=!0,this.extensions={clipCullDistance:!1,multiDraw:!1},this.defaultAttributeValues={color:[1,1,1],uv:[0,0],uv1:[0,0]},this.index0AttributeName=void 0,this.uniformsNeedUpdate=!1,this.glslVersion=null,e!==void 0&&this.setValues(e)}copy(e){return super.copy(e),this.fragmentShader=e.fragmentShader,this.vertexShader=e.vertexShader,this.uniforms=hs(e.uniforms),this.uniformsGroups=bx(e.uniformsGroups),this.defines=Object.assign({},e.defines),this.linewidth=e.linewidth,this.wireframe=e.wireframe,this.wireframeLinewidth=e.wireframeLinewidth,this.fog=e.fog,this.lights=e.lights,this.clipping=e.clipping,this.extensions=Object.assign({},e.extensions),this.glslVersion=e.glslVersion,this.defaultAttributeValues=Object.assign({},e.defaultAttributeValues),this.index0AttributeName=e.index0AttributeName,this.uniformsNeedUpdate=e.uniformsNeedUpdate,this}toJSON(e){let t=super.toJSON(e);t.glslVersion=this.glslVersion,t.uniforms={};for(let s in this.uniforms){let o=this.uniforms[s].value;o&&o.isTexture?t.uniforms[s]={type:"t",value:o.toJSON(e).uuid}:o&&o.isColor?t.uniforms[s]={type:"c",value:o.getHex()}:o&&o.isVector2?t.uniforms[s]={type:"v2",value:o.toArray()}:o&&o.isVector3?t.uniforms[s]={type:"v3",value:o.toArray()}:o&&o.isVector4?t.uniforms[s]={type:"v4",value:o.toArray()}:o&&o.isMatrix3?t.uniforms[s]={type:"m3",value:o.toArray()}:o&&o.isMatrix4?t.uniforms[s]={type:"m4",value:o.toArray()}:t.uniforms[s]={value:o}}Object.keys(this.defines).length>0&&(t.defines=this.defines),t.vertexShader=this.vertexShader,t.fragmentShader=this.fragmentShader,t.lights=this.lights,t.clipping=this.clipping;let n={};for(let s in this.extensions)this.extensions[s]===!0&&(n[s]=!0);return Object.keys(n).length>0&&(t.extensions=n),t}fromJSON(e,t){if(super.fromJSON(e,t),e.uniforms!==void 0)for(let n in e.uniforms){let s=e.uniforms[n];switch(this.uniforms[n]={},s.type){case"t":this.uniforms[n].value=t[s.value]||null;break;case"c":this.uniforms[n].value=new Ge().setHex(s.value);break;case"v2":this.uniforms[n].value=new ve().fromArray(s.value);break;case"v3":this.uniforms[n].value=new R().fromArray(s.value);break;case"v4":this.uniforms[n].value=new tt().fromArray(s.value);break;case"m3":this.uniforms[n].value=new Ue().fromArray(s.value);break;case"m4":this.uniforms[n].value=new Ye().fromArray(s.value);break;default:this.uniforms[n].value=s.value}}if(e.defines!==void 0&&(this.defines=e.defines),e.vertexShader!==void 0&&(this.vertexShader=e.vertexShader),e.fragmentShader!==void 0&&(this.fragmentShader=e.fragmentShader),e.glslVersion!==void 0&&(this.glslVersion=e.glslVersion),e.extensions!==void 0)for(let n in e.extensions)this.extensions[n]=e.extensions[n];return e.lights!==void 0&&(this.lights=e.lights),e.clipping!==void 0&&(this.clipping=e.clipping),this}},ka=class extends gt{constructor(e){super(e),this.isRawShaderMaterial=!0,this.type="RawShaderMaterial"}};var za=class extends fi{constructor(e){super(),this.isMeshDepthMaterial=!0,this.type="MeshDepthMaterial",this.depthPacking=Ff,this.map=null,this.alphaMap=null,this.displacementMap=null,this.displacementScale=1,this.displacementBias=0,this.wireframe=!1,this.wireframeLinewidth=1,this.setValues(e)}copy(e){return super.copy(e),this.depthPacking=e.depthPacking,this.map=e.map,this.alphaMap=e.alphaMap,this.displacementMap=e.displacementMap,this.displacementScale=e.displacementScale,this.displacementBias=e.displacementBias,this.wireframe=e.wireframe,this.wireframeLinewidth=e.wireframeLinewidth,this}},Va=class extends fi{constructor(e){super(),this.isMeshDistanceMaterial=!0,this.type="MeshDistanceMaterial",this.map=null,this.alphaMap=null,this.displacementMap=null,this.displacementScale=1,this.displacementBias=0,this.setValues(e)}copy(e){return super.copy(e),this.map=e.map,this.alphaMap=e.alphaMap,this.displacementMap=e.displacementMap,this.displacementScale=e.displacementScale,this.displacementBias=e.displacementBias,this}};function Is(i,e){return!i||i.constructor===e?i:typeof e.BYTES_PER_ELEMENT=="number"?new e(i):Array.prototype.slice.call(i)}function da(i){return i!==void 0&&i.inTangents!==void 0&&i.outTangents!==void 0}var Ui=class{constructor(e,t,n,s){this.parameterPositions=e,this._cachedIndex=0,this.resultBuffer=s!==void 0?s:new t.constructor(n),this.sampleValues=t,this.valueSize=n,this.settings=null,this.DefaultSettings_={}}evaluate(e){let t=this.parameterPositions,n=this._cachedIndex,s=t[n],r=t[n-1];n:{e:{let o;t:{i:if(!(e<s)){for(let a=n+2;;){if(s===void 0){if(e<r)break i;return n=t.length,this._cachedIndex=n,this.copySampleValue_(n-1)}if(n===a)break;if(r=s,s=t[++n],e<s)break e}o=t.length;break t}if(!(e>=r)){let a=t[1];e<a&&(n=2,r=a);for(let l=n-2;;){if(r===void 0)return this._cachedIndex=0,this.copySampleValue_(0);if(n===l)break;if(s=r,r=t[--n-1],e>=r)break e}o=n,n=0;break t}break n}for(;n<o;){let a=n+o>>>1;e<t[a]?o=a:n=a+1}if(s=t[n],r=t[n-1],r===void 0)return this._cachedIndex=0,this.copySampleValue_(0);if(s===void 0)return n=t.length,this._cachedIndex=n,this.copySampleValue_(n-1)}this._cachedIndex=n,this.intervalChanged_(n,r,s)}return this.interpolate_(n,r,e,s)}getSettings_(){return this.settings||this.DefaultSettings_}copySampleValue_(e){let t=this.resultBuffer,n=this.sampleValues,s=this.valueSize,r=e*s;for(let o=0;o!==s;++o)t[o]=n[r+o];return t}interpolate_(){throw new Error("THREE.Interpolant: Call to abstract method.")}intervalChanged_(){}},Ga=class extends Ui{constructor(e,t,n,s){super(e,t,n,s),this._weightPrev=-0,this._offsetPrev=-0,this._weightNext=-0,this._offsetNext=-0,this.DefaultSettings_={endingStart:yh,endingEnd:yh}}intervalChanged_(e,t,n){let s=this.parameterPositions,r=e-2,o=e+1,a=s[r],l=s[o];if(a===void 0)switch(this.getSettings_().endingStart){case _h:r=e,a=2*t-n;break;case vh:r=s.length-2,a=t+s[r]-s[r+1];break;default:r=e,a=n}if(l===void 0)switch(this.getSettings_().endingEnd){case _h:o=e,l=2*n-t;break;case vh:o=1,l=n+s[1]-s[0];break;default:o=e-1,l=t}let c=(n-t)*.5,h=this.valueSize;this._weightPrev=c/(t-a),this._weightNext=c/(l-n),this._offsetPrev=r*h,this._offsetNext=o*h}interpolate_(e,t,n,s){let r=this.resultBuffer,o=this.sampleValues,a=this.valueSize,l=e*a,c=l-a,h=this._offsetPrev,d=this._offsetNext,u=this._weightPrev,p=this._weightNext,m=(n-t)/(s-t),y=m*m,x=y*m,f=-u*x+2*u*y-u*m,_=(1+u)*x+(-1.5-2*u)*y+(-.5+u)*m+1,E=(-1-p)*x+(1.5+p)*y+.5*m,M=p*x-p*y;for(let T=0;T!==a;++T)r[T]=f*o[h+T]+_*o[c+T]+E*o[l+T]+M*o[d+T];return r}},Ha=class extends Ui{constructor(e,t,n,s){super(e,t,n,s)}interpolate_(e,t,n,s){let r=this.resultBuffer,o=this.sampleValues,a=this.valueSize,l=e*a,c=l-a,h=(n-t)/(s-t),d=1-h;for(let u=0;u!==a;++u)r[u]=o[c+u]*d+o[l+u]*h;return r}},Wa=class extends Ui{constructor(e,t,n,s){super(e,t,n,s)}interpolate_(e){return this.copySampleValue_(e-1)}},Xa=class extends Ui{interpolate_(e,t,n,s){let r=this.resultBuffer,o=this.sampleValues,a=this.valueSize,l=e*a,c=l-a,h=this.inTangents,d=this.outTangents;if(!h||!d){let m=(n-t)/(s-t),y=1-m;for(let x=0;x!==a;++x)r[x]=o[c+x]*y+o[l+x]*m;return r}let u=a*2,p=e-1;for(let m=0;m!==a;++m){let y=o[c+m],x=o[l+m],f=p*u+m*2,_=d[f],E=d[f+1],M=e*u+m*2,T=h[M],w=h[M+1],g=Ex(n,t,_,T,s);r[m]=Qf(g,y,E,w,x)}return r}};function Qf(i,e,t,n,s){let r=1-i;return r*r*r*e+3*r*r*i*t+3*r*i*i*n+i*i*i*s}function wx(i,e,t,n,s){let r=1-i;return 3*r*r*(t-e)+6*r*i*(n-t)+3*i*i*(s-n)}function Ex(i,e,t,n,s){let r=(i-e)/(s-e);for(let o=0;o<8;o++){let a=Qf(r,e,t,n,s)-i;if(Math.abs(a)<1e-10)break;let l=wx(r,e,t,n,s);if(Math.abs(l)<1e-10)break;r=Math.max(0,Math.min(1,r-a/l))}return r}var un=class{constructor(e,t,n,s){if(e===void 0)throw new Error("THREE.KeyframeTrack: track name is undefined");if(t===void 0||t.length===0)throw new Error("THREE.KeyframeTrack: no keyframes in track named "+e);this.name=e,this.times=Is(t,this.TimeBufferType),this.values=Is(n,this.ValueBufferType),this.setInterpolation(s||this.DefaultInterpolation)}static toJSON(e){let t=e.constructor,n;if(t.toJSON!==this.toJSON)n=t.toJSON(e);else{n={name:e.name,times:Is(e.times,Array),values:Is(e.values,Array)};let s=e.getInterpolation();s!==e.DefaultInterpolation&&(n.interpolation=s),da(e.settings)&&(n.settings={inTangents:Is(e.settings.inTangents,Array),outTangents:Is(e.settings.outTangents,Array)})}return n.type=e.ValueTypeName,n}InterpolantFactoryMethodDiscrete(e){return new Wa(this.times,this.values,this.getValueSize(),e)}InterpolantFactoryMethodLinear(e){return new Ha(this.times,this.values,this.getValueSize(),e)}InterpolantFactoryMethodSmooth(e){return new Ga(this.times,this.values,this.getValueSize(),e)}InterpolantFactoryMethodBezier(e){let t=new Xa(this.times,this.values,this.getValueSize(),e);return this.settings&&(t.inTangents=this.settings.inTangents,t.outTangents=this.settings.outTangents),t}setInterpolation(e){let t;switch(e){case Er:t=this.InterpolantFactoryMethodDiscrete;break;case Ra:t=this.InterpolantFactoryMethodLinear;break;case xa:t=this.InterpolantFactoryMethodSmooth;break;case xh:t=this.InterpolantFactoryMethodBezier;break}if(t===void 0){let n="unsupported interpolation for "+this.ValueTypeName+" keyframe track named "+this.name;if(this.createInterpolant===void 0)if(e!==this.DefaultInterpolation)this.setInterpolation(this.DefaultInterpolation);else throw new Error(n);return Ce("KeyframeTrack:",n),this}return this.createInterpolant=t,this}getInterpolation(){switch(this.createInterpolant){case this.InterpolantFactoryMethodDiscrete:return Er;case this.InterpolantFactoryMethodLinear:return Ra;case this.InterpolantFactoryMethodSmooth:return xa;case this.InterpolantFactoryMethodBezier:return xh}}getValueSize(){return this.values.length/this.times.length}shift(e){if(e!==0){let t=this.times;for(let n=0,s=t.length;n!==s;++n)t[n]+=e;da(this.settings)&&(af(this.settings.inTangents,e),af(this.settings.outTangents,e))}return this}scale(e){if(e!==1){let t=this.times;for(let n=0,s=t.length;n!==s;++n)t[n]*=e;da(this.settings)&&(lf(this.settings.inTangents,e),lf(this.settings.outTangents,e))}return this}trim(e,t){let n=this.times,s=n.length,r=0,o=s-1;for(;r!==s&&n[r]<e;)++r;for(;o!==-1&&n[o]>t;)--o;if(++o,r!==0||o!==s){r>=o&&(o=Math.max(o,1),r=o-1);let a=this.getValueSize();this.times=n.slice(r,o),this.values=this.values.slice(r*a,o*a)}return this}validate(){let e=!0,t=this.getValueSize();t-Math.floor(t)!==0&&(De("KeyframeTrack: Invalid value size in track.",this),e=!1);let n=this.times,s=this.values,r=n.length;r===0&&(De("KeyframeTrack: Track is empty.",this),e=!1);let o=null;for(let a=0;a!==r;a++){let l=n[a];if(typeof l=="number"&&isNaN(l)){De("KeyframeTrack: Time is not a valid number.",this,a,l),e=!1;break}if(o!==null&&o>l){De("KeyframeTrack: Out of order keys.",this,a,l,o),e=!1;break}o=l}if(s!==void 0&&M0(s))for(let a=0,l=s.length;a!==l;++a){let c=s[a];if(isNaN(c)){De("KeyframeTrack: Value is not a valid number.",this,a,c),e=!1;break}}return e}optimize(){let e=this.times.slice(),t=this.values.slice(),n=this.getValueSize(),s=this.getInterpolation()===xa,r=e.length-1,o=1;for(let a=1;a<r;++a){let l=!1,c=e[a],h=e[a+1];if(c!==h&&(a!==1||c!==e[0]))if(s)l=!0;else{let d=a*n,u=d-n,p=d+n;for(let m=0;m!==n;++m){let y=t[d+m];if(y!==t[u+m]||y!==t[p+m]){l=!0;break}}}if(l){if(a!==o){e[o]=e[a];let d=a*n,u=o*n;for(let p=0;p!==n;++p)t[u+p]=t[d+p]}++o}}if(r>0){e[o]=e[r];for(let a=r*n,l=o*n,c=0;c!==n;++c)t[l+c]=t[a+c];++o}return o!==e.length?(this.times=e.slice(0,o),this.values=t.slice(0,o*n)):(this.times=e,this.values=t),this}clone(){let e=this.times.slice(),t=this.values.slice(),n=this.constructor,s=new n(this.name,e,t);return s.createInterpolant=this.createInterpolant,da(this.settings)&&(s.settings={inTangents:this.settings.inTangents.slice(),outTangents:this.settings.outTangents.slice()}),s}};function af(i,e){for(let t=0,n=i.length;t!==n;t+=2)i[t]+=e}function lf(i,e){for(let t=0,n=i.length;t!==n;t+=2)i[t]*=e}un.prototype.ValueTypeName="";un.prototype.TimeBufferType=Float32Array;un.prototype.ValueBufferType=Float32Array;un.prototype.DefaultInterpolation=Ra;var Fi=class extends un{constructor(e,t,n){super(e,t,n)}};Fi.prototype.ValueTypeName="bool";Fi.prototype.ValueBufferType=Array;Fi.prototype.DefaultInterpolation=Er;Fi.prototype.InterpolantFactoryMethodLinear=void 0;Fi.prototype.InterpolantFactoryMethodSmooth=void 0;var Ya=class extends un{constructor(e,t,n,s){super(e,t,n,s)}};Ya.prototype.ValueTypeName="color";var qa=class extends un{constructor(e,t,n,s){super(e,t,n,s)}};qa.prototype.ValueTypeName="number";var $a=class extends Ui{constructor(e,t,n,s){super(e,t,n,s)}interpolate_(e,t,n,s){let r=this.resultBuffer,o=this.sampleValues,a=this.valueSize,l=(n-t)/(s-t),c=e*a;for(let h=c+a;c!==h;c+=4)Lt.slerpFlat(r,0,o,c-a,o,c,l);return r}},$r=class extends un{constructor(e,t,n,s){super(e,t,n,s)}InterpolantFactoryMethodLinear(e){return new $a(this.times,this.values,this.getValueSize(),e)}};$r.prototype.ValueTypeName="quaternion";$r.prototype.InterpolantFactoryMethodSmooth=void 0;var Oi=class extends un{constructor(e,t,n){super(e,t,n)}};Oi.prototype.ValueTypeName="string";Oi.prototype.ValueBufferType=Array;Oi.prototype.DefaultInterpolation=Er;Oi.prototype.InterpolantFactoryMethodLinear=void 0;Oi.prototype.InterpolantFactoryMethodSmooth=void 0;var Za=class extends un{constructor(e,t,n,s){super(e,t,n,s)}};Za.prototype.ValueTypeName="vector";var ja=class{constructor(e,t,n){let s=this,r=!1,o=0,a=0,l,c=[];this.onStart=void 0,this.onLoad=e,this.onProgress=t,this.onError=n,this._abortController=null,this.itemStart=function(h){a++,r===!1&&s.onStart!==void 0&&s.onStart(h,o,a),r=!0},this.itemEnd=function(h){o++,s.onProgress!==void 0&&s.onProgress(h,o,a),o===a&&(r=!1,s.onLoad!==void 0&&s.onLoad())},this.itemError=function(h){s.onError!==void 0&&s.onError(h)},this.resolveURL=function(h){return h=h.normalize("NFC"),l?l(h):h},this.setURLModifier=function(h){return l=h,this},this.addHandler=function(h,d){return c.push(h,d),this},this.removeHandler=function(h){let d=c.indexOf(h);return d!==-1&&c.splice(d,2),this},this.getHandler=function(h){for(let d=0,u=c.length;d<u;d+=2){let p=c[d],m=c[d+1];if(p.global&&(p.lastIndex=0),p.test(h))return m}return null},this.abort=function(){return this.abortController.abort(),this._abortController=null,this}}get abortController(){return this._abortController||(this._abortController=new AbortController),this._abortController}},ep=new ja,Ja=class{constructor(e){this.manager=e!==void 0?e:ep,this.crossOrigin="anonymous",this.withCredentials=!1,this.path="",this.resourcePath="",this.requestHeader={},this.priority="auto",this.cache="default",typeof __THREE_DEVTOOLS__<"u"&&__THREE_DEVTOOLS__.dispatchEvent(new CustomEvent("observe",{detail:this}))}load(){}loadAsync(e,t){let n=this;return new Promise(function(s,r){n.load(e,s,t,r)})}parse(){}setCrossOrigin(e){return this.crossOrigin=e,this}setWithCredentials(e){return this.withCredentials=e,this}setPath(e){return this.path=e,this}setResourcePath(e){return this.resourcePath=e,this}setRequestHeader(e){return this.requestHeader=e,this}setPriority(e){return this.priority=e,this}setCache(e){return this.cache=e,this}abort(){return this}};Ja.DEFAULT_MATERIAL_NAME="__DEFAULT";var fa=new R,pa=new Lt,Yn=new R,Zr=class extends wn{constructor(){super(),this.isCamera=!0,this.type="Camera",this.matrixWorldInverse=new Ye,this.projectionMatrix=new Ye,this.projectionMatrixInverse=new Ye,this.coordinateSystem=Mn,this._reversedDepth=!1}get reversedDepth(){return this._reversedDepth}copy(e,t){return super.copy(e,t),this.matrixWorldInverse.copy(e.matrixWorldInverse),this.projectionMatrix.copy(e.projectionMatrix),this.projectionMatrixInverse.copy(e.projectionMatrixInverse),this.coordinateSystem=e.coordinateSystem,this}getWorldDirection(e){return super.getWorldDirection(e).negate()}updateMatrixWorld(e){super.updateMatrixWorld(e),this.matrixWorld.decompose(fa,pa,Yn),Yn.x===1&&Yn.y===1&&Yn.z===1?this.matrixWorldInverse.copy(this.matrixWorld).invert():this.matrixWorldInverse.compose(fa,pa,Yn.set(1,1,1)).invert()}updateWorldMatrix(e,t,n=!1){let s=super.updateWorldMatrix(e,t,n);return this.matrixWorld.decompose(fa,pa,Yn),Yn.x===1&&Yn.y===1&&Yn.z===1?this.matrixWorldInverse.copy(this.matrixWorld).invert():this.matrixWorldInverse.compose(fa,pa,Yn.set(1,1,1)).invert(),s}clone(){return new this.constructor().copy(this)}},Pi=new R,cf=new ve,hf=new ve,Ft=class extends Zr{constructor(e=50,t=1,n=.1,s=2e3){super(),this.isPerspectiveCamera=!0,this.type="PerspectiveCamera",this.fov=e,this.zoom=1,this.near=n,this.far=s,this.focus=10,this.aspect=t,this.view=null,this.filmGauge=35,this.filmOffset=0,this.updateProjectionMatrix()}copy(e,t){return super.copy(e,t),this.fov=e.fov,this.zoom=e.zoom,this.near=e.near,this.far=e.far,this.focus=e.focus,this.aspect=e.aspect,this.view=e.view===null?null:Object.assign({},e.view),this.filmGauge=e.filmGauge,this.filmOffset=e.filmOffset,this}setFocalLength(e){let t=.5*this.getFilmHeight()/e;this.fov=ks*2*Math.atan(t),this.updateProjectionMatrix()}getFocalLength(){let e=Math.tan(Mr*.5*this.fov);return .5*this.getFilmHeight()/e}getEffectiveFOV(){return ks*2*Math.atan(Math.tan(Mr*.5*this.fov)/this.zoom)}getFilmWidth(){return this.filmGauge*Math.min(this.aspect,1)}getFilmHeight(){return this.filmGauge/Math.max(this.aspect,1)}getViewBounds(e,t,n){Pi.set(-1,-1,.5).applyMatrix4(this.projectionMatrixInverse),t.set(Pi.x,Pi.y).multiplyScalar(-e/Pi.z),Pi.set(1,1,.5).applyMatrix4(this.projectionMatrixInverse),n.set(Pi.x,Pi.y).multiplyScalar(-e/Pi.z)}getViewSize(e,t){return this.getViewBounds(e,cf,hf),t.subVectors(hf,cf)}setViewOffset(e,t,n,s,r,o){this.aspect=e/t,this.view===null&&(this.view={enabled:!0,fullWidth:1,fullHeight:1,offsetX:0,offsetY:0,width:1,height:1}),this.view.enabled=!0,this.view.fullWidth=e,this.view.fullHeight=t,this.view.offsetX=n,this.view.offsetY=s,this.view.width=r,this.view.height=o,this.updateProjectionMatrix()}clearViewOffset(){this.view!==null&&(this.view.enabled=!1),this.updateProjectionMatrix()}updateProjectionMatrix(){let e=this.near,t=e*Math.tan(Mr*.5*this.fov)/this.zoom,n=2*t,s=this.aspect*n,r=-.5*s,o=this.view;if(this.view!==null&&this.view.enabled){let l=o.fullWidth,c=o.fullHeight;r+=o.offsetX*s/l,t-=o.offsetY*n/c,s*=o.width/l,n*=o.height/c}let a=this.filmOffset;a!==0&&(r+=e*a/this.getFilmWidth()),this.projectionMatrix.makePerspective(r,r+s,t,t-n,e,this.far,this.coordinateSystem,this.reversedDepth),this.projectionMatrixInverse.copy(this.projectionMatrix).invert()}toJSON(e){let t=super.toJSON(e);return t.object.fov=this.fov,t.object.zoom=this.zoom,t.object.near=this.near,t.object.far=this.far,t.object.focus=this.focus,t.object.aspect=this.aspect,this.view!==null&&(t.object.view=Object.assign({},this.view)),t.object.filmGauge=this.filmGauge,t.object.filmOffset=this.filmOffset,t}};var Hs=class extends Zr{constructor(e=-1,t=1,n=1,s=-1,r=.1,o=2e3){super(),this.isOrthographicCamera=!0,this.type="OrthographicCamera",this.zoom=1,this.view=null,this.left=e,this.right=t,this.top=n,this.bottom=s,this.near=r,this.far=o,this.updateProjectionMatrix()}copy(e,t){return super.copy(e,t),this.left=e.left,this.right=e.right,this.top=e.top,this.bottom=e.bottom,this.near=e.near,this.far=e.far,this.zoom=e.zoom,this.view=e.view===null?null:Object.assign({},e.view),this}setViewOffset(e,t,n,s,r,o){this.view===null&&(this.view={enabled:!0,fullWidth:1,fullHeight:1,offsetX:0,offsetY:0,width:1,height:1}),this.view.enabled=!0,this.view.fullWidth=e,this.view.fullHeight=t,this.view.offsetX=n,this.view.offsetY=s,this.view.width=r,this.view.height=o,this.updateProjectionMatrix()}clearViewOffset(){this.view!==null&&(this.view.enabled=!1),this.updateProjectionMatrix()}updateProjectionMatrix(){let e=(this.right-this.left)/(2*this.zoom),t=(this.top-this.bottom)/(2*this.zoom),n=(this.right+this.left)/2,s=(this.top+this.bottom)/2,r=n-e,o=n+e,a=s+t,l=s-t;if(this.view!==null&&this.view.enabled){let c=(this.right-this.left)/this.view.fullWidth/this.zoom,h=(this.top-this.bottom)/this.view.fullHeight/this.zoom;r+=c*this.view.offsetX,o=r+c*this.view.width,a-=h*this.view.offsetY,l=a-h*this.view.height}this.projectionMatrix.makeOrthographic(r,o,a,l,this.near,this.far,this.coordinateSystem,this.reversedDepth),this.projectionMatrixInverse.copy(this.projectionMatrix).invert()}toJSON(e){let t=super.toJSON(e);return t.object.zoom=this.zoom,t.object.left=this.left,t.object.right=this.right,t.object.top=this.top,t.object.bottom=this.bottom,t.object.near=this.near,t.object.far=this.far,this.view!==null&&(t.object.view=Object.assign({},this.view)),t}};var jr=class extends Qe{constructor(){super(),this.isInstancedBufferGeometry=!0,this.type="InstancedBufferGeometry",this.instanceCount=1/0}copy(e){return super.copy(e),this.instanceCount=e.instanceCount,this}toJSON(){let e=super.toJSON();return e.instanceCount=this.instanceCount,e.isInstancedBufferGeometry=!0,e}},Jn=class extends La{constructor(e,t,n=1){super(e,t),this.isInstancedInterleavedBuffer=!0,this.meshPerAttribute=n}copy(e){return super.copy(e),this.meshPerAttribute=e.meshPerAttribute,this}clone(e){let t=super.clone(e);return t.meshPerAttribute=this.meshPerAttribute,t}toJSON(e){let t=super.toJSON(e);return t.isInstancedInterleavedBuffer=!0,t.meshPerAttribute=this.meshPerAttribute,t}};var Ls=-90,Ds=1,Ws=class extends wn{constructor(e,t,n){super(),this.type="CubeCamera",this.renderTarget=n,this.coordinateSystem=null,this.activeMipmapLevel=0;let s=new Ft(Ls,Ds,e,t);s.layers=this.layers,this.add(s);let r=new Ft(Ls,Ds,e,t);r.layers=this.layers,this.add(r);let o=new Ft(Ls,Ds,e,t);o.layers=this.layers,this.add(o);let a=new Ft(Ls,Ds,e,t);a.layers=this.layers,this.add(a);let l=new Ft(Ls,Ds,e,t);l.layers=this.layers,this.add(l);let c=new Ft(Ls,Ds,e,t);c.layers=this.layers,this.add(c)}updateCoordinateSystem(){let e=this.coordinateSystem,t=this.children.concat(),[n,s,r,o,a,l]=t;for(let c of t)this.remove(c);if(e===Mn)n.up.set(0,1,0),n.lookAt(1,0,0),s.up.set(0,1,0),s.lookAt(-1,0,0),r.up.set(0,0,-1),r.lookAt(0,1,0),o.up.set(0,0,1),o.lookAt(0,-1,0),a.up.set(0,1,0),a.lookAt(0,0,1),l.up.set(0,1,0),l.lookAt(0,0,-1);else if(e===Rr)n.up.set(0,-1,0),n.lookAt(-1,0,0),s.up.set(0,-1,0),s.lookAt(1,0,0),r.up.set(0,0,1),r.lookAt(0,1,0),o.up.set(0,0,-1),o.lookAt(0,-1,0),a.up.set(0,-1,0),a.lookAt(0,0,1),l.up.set(0,-1,0),l.lookAt(0,0,-1);else throw new Error("THREE.CubeCamera.updateCoordinateSystem(): Invalid coordinate system: "+e);for(let c of t)this.add(c),c.updateMatrixWorld()}update(e,t){this.parent===null&&this.updateMatrixWorld();let{renderTarget:n,activeMipmapLevel:s}=this;this.coordinateSystem!==e.coordinateSystem&&(this.coordinateSystem=e.coordinateSystem,this.updateCoordinateSystem());let[r,o,a,l,c,h]=this.children,d=e.getRenderTarget(),u=e.getActiveCubeFace(),p=e.getActiveMipmapLevel(),m=e.xr.enabled;e.xr.enabled=!1;let y=n.texture.mipmapsAutoUpdate;n.texture.mipmapsAutoUpdate=!1;let x=!1;e.isWebGLRenderer===!0?x=e.state.buffers.depth.getReversed():x=e.reversedDepthBuffer,e.setRenderTarget(n,0,s),x&&e.autoClear===!1&&e.clearDepth(),e.render(t,r),e.setRenderTarget(n,1,s),x&&e.autoClear===!1&&e.clearDepth(),e.render(t,o),e.setRenderTarget(n,2,s),x&&e.autoClear===!1&&e.clearDepth(),e.render(t,a),e.setRenderTarget(n,3,s),x&&e.autoClear===!1&&e.clearDepth(),e.render(t,l),e.setRenderTarget(n,4,s),x&&e.autoClear===!1&&e.clearDepth(),e.render(t,c),n.texture.mipmapsAutoUpdate=y,e.setRenderTarget(n,5,s),x&&e.autoClear===!1&&e.clearDepth(),e.render(t,h),e.setRenderTarget(d,u,p),e.xr.enabled=m,n.texture.needsPMREMUpdate=!0}},Ka=class extends Ft{constructor(e=[]){super(),this.isArrayCamera=!0,this.isMultiViewCamera=!1,this.cameras=e,this.perCameraFrustumCulled=!1}};var ou="\\[\\]\\.:\\/",Ax=new RegExp("["+ou+"]","g"),au="[^"+ou+"]",Tx="[^"+ou.replace("\\.","")+"]",Rx=/((?:WC+[\/:])*)/.source.replace("WC",au),Cx=/(WCOD+)?/.source.replace("WCOD",Tx),Px=/(?:\.(WC+)(?:\[(.+)\])?)?/.source.replace("WC",au),Ix=/\.(WC+)(?:\[(.+)\])?/.source.replace("WC",au),Lx=new RegExp("^"+Rx+Cx+Px+Ix+"$"),Dx=["material","materials","bones","map"],ma=["__proto__","constructor","prototype"],Eh=class{constructor(e,t,n){let s=n||ht.parseTrackName(t);this._targetGroup=e,this._bindings=e.subscribe_(t,s)}getValue(e,t){this.bind();let n=this._targetGroup.nCachedObjects_,s=this._bindings[n];s!==void 0&&s.getValue(e,t)}setValue(e,t){let n=this._bindings;for(let s=this._targetGroup.nCachedObjects_,r=n.length;s!==r;++s)n[s].setValue(e,t)}bind(){let e=this._bindings;for(let t=this._targetGroup.nCachedObjects_,n=e.length;t!==n;++t)e[t].bind()}unbind(){let e=this._bindings;for(let t=this._targetGroup.nCachedObjects_,n=e.length;t!==n;++t)e[t].unbind()}},ht=class i{constructor(e,t,n){this.path=t,this.parsedPath=n||i.parseTrackName(t),this.node=i.findNode(e,this.parsedPath.nodeName),this.rootNode=e,this.getValue=this._getValue_unbound,this.setValue=this._setValue_unbound}static create(e,t,n){return e&&e.isAnimationObjectGroup?new i.Composite(e,t,n):new i(e,t,n)}static sanitizeNodeName(e){return e.replace(/\s/g,"_").replace(Ax,"")}static parseTrackName(e){let t=Lx.exec(e);if(t===null)throw new Error("THREE.PropertyBinding: Cannot parse trackName: "+e);let n={nodeName:t[2],objectName:t[3],objectIndex:t[4],propertyName:t[5],propertyIndex:t[6]},s=n.nodeName&&n.nodeName.lastIndexOf(".");if(s!==void 0&&s!==-1){let r=n.nodeName.substring(s+1);Dx.indexOf(r)!==-1&&(n.nodeName=n.nodeName.substring(0,s),n.objectName=r)}if(n.propertyName===null||n.propertyName.length===0)throw new Error("THREE.PropertyBinding: can not parse propertyName from trackName: "+e);return n}static findNode(e,t){if(t===void 0||t===""||t==="."||t===-1||t===e.name||t===e.uuid)return e;if(e.skeleton){let n=e.skeleton.getBoneByName(t);if(n!==void 0)return n}if(e.children){let n=function(r){for(let o=0;o<r.length;o++){let a=r[o];if(a.name===t||a.uuid===t)return a;let l=n(a.children);if(l)return l}return null},s=n(e.children);if(s)return s}return null}_getValue_unavailable(){}_setValue_unavailable(){}_getValue_direct(e,t){e[t]=this.targetObject[this.propertyName]}_getValue_array(e,t){let n=this.resolvedProperty;for(let s=0,r=n.length;s!==r;++s)e[t++]=n[s]}_getValue_arrayElement(e,t){e[t]=this.resolvedProperty[this.propertyIndex]}_getValue_toArray(e,t){this.resolvedProperty.toArray(e,t)}_setValue_direct(e,t){this.targetObject[this.propertyName]=e[t]}_setValue_direct_setNeedsUpdate(e,t){this.targetObject[this.propertyName]=e[t],this.targetObject.needsUpdate=!0}_setValue_direct_setMatrixWorldNeedsUpdate(e,t){this.targetObject[this.propertyName]=e[t],this.targetObject.matrixWorldNeedsUpdate=!0}_setValue_array(e,t){let n=this.resolvedProperty;for(let s=0,r=n.length;s!==r;++s)n[s]=e[t++]}_setValue_array_setNeedsUpdate(e,t){let n=this.resolvedProperty;for(let s=0,r=n.length;s!==r;++s)n[s]=e[t++];this.targetObject.needsUpdate=!0}_setValue_array_setMatrixWorldNeedsUpdate(e,t){let n=this.resolvedProperty;for(let s=0,r=n.length;s!==r;++s)n[s]=e[t++];this.targetObject.matrixWorldNeedsUpdate=!0}_setValue_arrayElement(e,t){this.resolvedProperty[this.propertyIndex]=e[t]}_setValue_arrayElement_setNeedsUpdate(e,t){this.resolvedProperty[this.propertyIndex]=e[t],this.targetObject.needsUpdate=!0}_setValue_arrayElement_setMatrixWorldNeedsUpdate(e,t){this.resolvedProperty[this.propertyIndex]=e[t],this.targetObject.matrixWorldNeedsUpdate=!0}_setValue_fromArray(e,t){this.resolvedProperty.fromArray(e,t)}_setValue_fromArray_setNeedsUpdate(e,t){this.resolvedProperty.fromArray(e,t),this.targetObject.needsUpdate=!0}_setValue_fromArray_setMatrixWorldNeedsUpdate(e,t){this.resolvedProperty.fromArray(e,t),this.targetObject.matrixWorldNeedsUpdate=!0}_getValue_unbound(e,t){this.bind(),this.getValue(e,t)}_setValue_unbound(e,t){this.bind(),this.setValue(e,t)}bind(){let e=this.node,t=this.parsedPath,n=t.objectName,s=t.propertyName,r=t.propertyIndex;if(e||(e=i.findNode(this.rootNode,t.nodeName),this.node=e),this.getValue=this._getValue_unavailable,this.setValue=this._setValue_unavailable,!e){Ce("PropertyBinding: No target node found for track: "+this.path+".");return}if(ma.includes(n)||ma.includes(t.objectIndex)||ma.includes(s)||ma.includes(r)){De("PropertyBinding: Can not bind to unsafe property for track: "+this.path+".");return}if(n){let c=t.objectIndex;switch(n){case"materials":if(!e.material){De("PropertyBinding: Can not bind to material as node does not have a material.",this);return}if(!e.material.materials){De("PropertyBinding: Can not bind to material.materials as node.material does not have a materials array.",this);return}e=e.material.materials;break;case"bones":if(!e.skeleton){De("PropertyBinding: Can not bind to bones as node does not have a skeleton.",this);return}e=e.skeleton.bones;for(let h=0;h<e.length;h++)if(e[h].name===c){c=h;break}break;case"map":if("map"in e){e=e.map;break}if(!e.material){De("PropertyBinding: Can not bind to material as node does not have a material.",this);return}if(!e.material.map){De("PropertyBinding: Can not bind to material.map as node.material does not have a map.",this);return}e=e.material.map;break;default:if(e[n]===void 0){De("PropertyBinding: Can not bind to objectName of node undefined.",this);return}e=e[n]}if(c!==void 0){if(e[c]===void 0){De("PropertyBinding: Trying to bind to objectIndex of objectName, but is undefined.",this,e);return}e=e[c]}}let o=e[s];if(o===void 0){let c=t.nodeName;De("PropertyBinding: Trying to update property for track: "+c+"."+s+" but it wasn't found.",e);return}let a=this.Versioning.None;this.targetObject=e,e.isMaterial===!0?a=this.Versioning.NeedsUpdate:e.isObject3D===!0&&(a=this.Versioning.MatrixWorldNeedsUpdate);let l=this.BindingType.Direct;if(r!==void 0){if(s==="morphTargetInfluences"){if(!e.geometry){De("PropertyBinding: Can not bind to morphTargetInfluences because node does not have a geometry.",this);return}if(!e.geometry.morphAttributes){De("PropertyBinding: Can not bind to morphTargetInfluences because node does not have a geometry.morphAttributes.",this);return}e.morphTargetDictionary[r]!==void 0&&(r=e.morphTargetDictionary[r])}if(o[r]===void 0){De("PropertyBinding: Trying to update property index for track: "+this.path+" but it wasn't found.",e);return}l=this.BindingType.ArrayElement,this.resolvedProperty=o,this.propertyIndex=r}else o.fromArray!==void 0&&o.toArray!==void 0?(l=this.BindingType.HasFromToArray,this.resolvedProperty=o):Array.isArray(o)?(l=this.BindingType.EntireArray,this.resolvedProperty=o):this.propertyName=s;this.getValue=this.GetterByBindingType[l],this.setValue=this.SetterByBindingTypeAndVersioning[l][a]}unbind(){this.node=null,this.getValue=this._getValue_unbound,this.setValue=this._setValue_unbound}};ht.Composite=Eh;ht.prototype.BindingType={Direct:0,EntireArray:1,ArrayElement:2,HasFromToArray:3};ht.prototype.Versioning={None:0,NeedsUpdate:1,MatrixWorldNeedsUpdate:2};ht.prototype.GetterByBindingType=[ht.prototype._getValue_direct,ht.prototype._getValue_array,ht.prototype._getValue_arrayElement,ht.prototype._getValue_toArray];ht.prototype.SetterByBindingTypeAndVersioning=[[ht.prototype._setValue_direct,ht.prototype._setValue_direct_setNeedsUpdate,ht.prototype._setValue_direct_setMatrixWorldNeedsUpdate],[ht.prototype._setValue_array,ht.prototype._setValue_array_setNeedsUpdate,ht.prototype._setValue_array_setMatrixWorldNeedsUpdate],[ht.prototype._setValue_arrayElement,ht.prototype._setValue_arrayElement_setNeedsUpdate,ht.prototype._setValue_arrayElement_setMatrixWorldNeedsUpdate],[ht.prototype._setValue_fromArray,ht.prototype._setValue_fromArray_setNeedsUpdate,ht.prototype._setValue_fromArray_setMatrixWorldNeedsUpdate]];var iE=new Float32Array(1);var Xs=class{constructor(e=1,t=0,n=0){this.radius=e,this.phi=t,this.theta=n}set(e,t,n){return this.radius=e,this.phi=t,this.theta=n,this}copy(e){return this.radius=e.radius,this.phi=e.phi,this.theta=e.theta,this}makeSafe(){return this.phi=Oe(this.phi,1e-6,Math.PI-1e-6),this}setFromVector3(e){return this.setFromCartesianCoords(e.x,e.y,e.z)}setFromCartesianCoords(e,t,n){return this.radius=Math.sqrt(e*e+t*t+n*n),this.radius===0?(this.theta=0,this.phi=0):(this.theta=Math.atan2(e,n),this.phi=Math.acos(Oe(t/this.radius,-1,1))),this}clone(){return new this.constructor().copy(this)}};var Ah=class{static{this.prototype.isMatrix2=!0}constructor(e,t,n,s){this.elements=[1,0,0,1],e!==void 0&&this.set(e,t,n,s)}identity(){return this.set(1,0,0,1),this}fromArray(e,t=0){for(let n=0;n<4;n++)this.elements[n]=e[n+t];return this}set(e,t,n,s){let r=this.elements;return r[0]=e,r[2]=t,r[1]=n,r[3]=s,this}};var uf=new R,ga=new R,Ns=new R,Us=new R,gh=new R,Nx=new R,Ux=new R,Jr=class{constructor(e=new R,t=new R){this.start=e,this.end=t}set(e,t){return this.start.copy(e),this.end.copy(t),this}copy(e){return this.start.copy(e.start),this.end.copy(e.end),this}getCenter(e){return e.addVectors(this.start,this.end).multiplyScalar(.5)}delta(e){return e.subVectors(this.end,this.start)}distanceSq(){return this.start.distanceToSquared(this.end)}distance(){return this.start.distanceTo(this.end)}at(e,t){return this.delta(t).multiplyScalar(e).add(this.start)}closestPointToPointParameter(e,t){uf.subVectors(e,this.start),ga.subVectors(this.end,this.start);let n=ga.dot(ga);if(n===0)return 0;let r=ga.dot(uf)/n;return t&&(r=Oe(r,0,1)),r}closestPointToPoint(e,t,n){let s=this.closestPointToPointParameter(e,t);return this.delta(n).multiplyScalar(s).add(this.start)}distanceSqToLine3(e,t=Nx,n=Ux){let s=10000000000000001e-32,r,o,a=this.start,l=e.start,c=this.end,h=e.end;Ns.subVectors(c,a),Us.subVectors(h,l),gh.subVectors(a,l);let d=Ns.dot(Ns),u=Us.dot(Us),p=Us.dot(gh);if(d<=s&&u<=s)return t.copy(a),n.copy(l),t.distanceToSquared(n);if(d<=s)r=0,o=p/u,o=Oe(o,0,1);else{let m=Ns.dot(gh);if(u<=s)o=0,r=Oe(-m/d,0,1);else{let y=Ns.dot(Us),x=d*u-y*y;x!==0?r=Oe((y*p-m*u)/x,0,1):r=0,o=(y*r+p)/u,o<0?(o=0,r=Oe(-m/d,0,1)):o>1&&(o=1,r=Oe((y-m)/d,0,1))}}return t.copy(a).addScaledVector(Ns,r),n.copy(l).addScaledVector(Us,o),t.distanceToSquared(n)}applyMatrix4(e){return this.start.applyMatrix4(e),this.end.applyMatrix4(e),this}equals(e){return e.start.equals(this.start)&&e.end.equals(this.end)}clone(){return new this.constructor().copy(this)}};var Kr=class extends On{constructor(e,t=null){super(),this.object=e,this.domElement=t,this.enabled=!0,this.state=-1,this.keys={},this.mouseButtons={LEFT:null,MIDDLE:null,RIGHT:null},this.touches={ONE:null,TWO:null}}connect(e){this.domElement!==null&&this.disconnect(),this.domElement=e}disconnect(){}dispose(){}update(){}};function lu(i,e,t,n){let s=Fx(n);switch(t){case qh:return i*e;case Zh:return i*e/s.components*s.byteLength;case il:return i*e/s.components*s.byteLength;case Vi:return i*e*2/s.components*s.byteLength;case sl:return i*e*2/s.components*s.byteLength;case $h:return i*e*3/s.components*s.byteLength;case zn:return i*e*4/s.components*s.byteLength;case rl:return i*e*4/s.components*s.byteLength;case no:case io:return Math.floor((i+3)/4)*Math.floor((e+3)/4)*8;case so:case ro:return Math.floor((i+3)/4)*Math.floor((e+3)/4)*16;case al:case cl:return Math.max(i,16)*Math.max(e,8)/4;case ol:case ll:return Math.max(i,8)*Math.max(e,8)/2;case hl:case ul:case fl:case pl:return Math.floor((i+3)/4)*Math.floor((e+3)/4)*8;case dl:case oo:case ml:return Math.floor((i+3)/4)*Math.floor((e+3)/4)*16;case gl:return Math.floor((i+3)/4)*Math.floor((e+3)/4)*16;case xl:return Math.floor((i+4)/5)*Math.floor((e+3)/4)*16;case yl:return Math.floor((i+4)/5)*Math.floor((e+4)/5)*16;case _l:return Math.floor((i+5)/6)*Math.floor((e+4)/5)*16;case vl:return Math.floor((i+5)/6)*Math.floor((e+5)/6)*16;case bl:return Math.floor((i+7)/8)*Math.floor((e+4)/5)*16;case Sl:return Math.floor((i+7)/8)*Math.floor((e+5)/6)*16;case Ml:return Math.floor((i+7)/8)*Math.floor((e+7)/8)*16;case wl:return Math.floor((i+9)/10)*Math.floor((e+4)/5)*16;case El:return Math.floor((i+9)/10)*Math.floor((e+5)/6)*16;case Al:return Math.floor((i+9)/10)*Math.floor((e+7)/8)*16;case Tl:return Math.floor((i+9)/10)*Math.floor((e+9)/10)*16;case Rl:return Math.floor((i+11)/12)*Math.floor((e+9)/10)*16;case Cl:return Math.floor((i+11)/12)*Math.floor((e+11)/12)*16;case Pl:case Il:case Ll:return Math.ceil(i/4)*Math.ceil(e/4)*16;case Dl:case Nl:return Math.ceil(i/4)*Math.ceil(e/4)*8;case ao:case Ul:return Math.ceil(i/4)*Math.ceil(e/4)*16}throw new Error(`Unable to determine texture byte length for ${t} format.`)}function Fx(i){switch(i){case dn:case Hh:return{byteLength:1,components:1};case $s:case Wh:case kn:return{byteLength:2,components:1};case tl:case nl:return{byteLength:2,components:4};case Bn:case el:case An:return{byteLength:4,components:1};case Xh:case Yh:return{byteLength:4,components:3}}throw new Error(`THREE.TextureUtils: Unknown texture type ${i}.`)}typeof __THREE_DEVTOOLS__<"u"&&__THREE_DEVTOOLS__.dispatchEvent(new CustomEvent("register",{detail:{revision:"188"}}));typeof window<"u"&&(window.__THREE__?Ce("WARNING: Multiple instances of Three.js being imported."):window.__THREE__="188");function Sp(){let i=null,e=!1,t=null,n=null;function s(r,o){n=i.requestAnimationFrame(s),t(r,o)}return{start:function(){e!==!0&&t!==null&&i!==null&&(n=i.requestAnimationFrame(s),e=!0)},stop:function(){i!==null&&i.cancelAnimationFrame(n),e=!1},setAnimationLoop:function(r){t=r},setContext:function(r){i=r}}}function Bx(i){let e=new WeakMap;function t(l,c){let h=l.array,d=l.usage,u=h.byteLength,p=i.createBuffer();i.bindBuffer(c,p),i.bufferData(c,h,d),l.onUploadCallback();let m;if(h instanceof Float32Array)m=i.FLOAT;else if(typeof Float16Array<"u"&&h instanceof Float16Array)m=i.HALF_FLOAT;else if(h instanceof Uint16Array)m=i.UNSIGNED_SHORT;else if(h instanceof Int16Array)m=i.SHORT;else if(h instanceof Uint32Array)m=i.UNSIGNED_INT;else if(h instanceof Int32Array)m=i.INT;else if(h instanceof Int8Array)m=i.BYTE;else if(h instanceof Uint8Array)m=i.UNSIGNED_BYTE;else if(h instanceof Uint8ClampedArray)m=i.UNSIGNED_BYTE;else throw new Error("THREE.WebGLAttributes: Unsupported buffer data format: "+h);return{buffer:p,type:m,bytesPerElement:h.BYTES_PER_ELEMENT,version:l.version,size:u}}function n(l,c,h){let d=c.array,u=c.updateRanges;if(i.bindBuffer(h,l),u.length===0)i.bufferSubData(h,0,d);else{u.sort(s);let p=0;for(let m=1;m<u.length;m++){let y=u[p],x=u[m];x.start<=y.start+y.count+1?y.count=Math.max(y.count,x.start+x.count-y.start):(++p,u[p]=x)}u.length=p+1;for(let m=0,y=u.length;m<y;m++){let x=u[m];i.bufferSubData(h,x.start*d.BYTES_PER_ELEMENT,d,x.start,x.count)}c.clearUpdateRanges()}c.onUploadCallback()}function s(l,c){return l.start-c.start}function r(l){return l.isInterleavedBufferAttribute&&(l=l.data),e.get(l)}function o(l){l.isInterleavedBufferAttribute&&(l=l.data);let c=e.get(l);c&&(i.deleteBuffer(c.buffer),e.delete(l))}function a(l,c){if(l.isInterleavedBufferAttribute&&(l=l.data),l.isGLBufferAttribute){let d=e.get(l);(!d||d.version<l.version)&&e.set(l,{buffer:l.buffer,type:l.type,bytesPerElement:l.elementSize,version:l.version});return}let h=e.get(l);if(h===void 0)e.set(l,t(l,c));else if(h.version<l.version){if(h.size!==l.array.byteLength)throw new Error("THREE.WebGLAttributes: The size of the buffer attribute's array buffer does not match the original size. Resizing buffer attributes is not supported.");n(h.buffer,l,c),h.version=l.version}}return{get:r,remove:o,update:a}}var kx=`#ifdef USE_ALPHAHASH
	if ( diffuseColor.a < getAlphaHashThreshold( vPosition ) ) discard;
#endif`,zx=`#ifdef USE_ALPHAHASH
	const float ALPHA_HASH_SCALE = 0.05;
	float hash2D( vec2 value ) {
		return fract( 1.0e4 * sin( 17.0 * value.x + 0.1 * value.y ) * ( 0.1 + abs( sin( 13.0 * value.y + value.x ) ) ) );
	}
	float hash3D( vec3 value ) {
		return hash2D( vec2( hash2D( value.xy ), value.z ) );
	}
	float getAlphaHashThreshold( vec3 position ) {
		float maxDeriv = max(
			length( dFdx( position.xyz ) ),
			length( dFdy( position.xyz ) )
		);
		float pixScale = 1.0 / ( ALPHA_HASH_SCALE * maxDeriv );
		vec2 pixScales = vec2(
			exp2( floor( log2( pixScale ) ) ),
			exp2( ceil( log2( pixScale ) ) )
		);
		vec2 alpha = vec2(
			hash3D( floor( pixScales.x * position.xyz ) ),
			hash3D( floor( pixScales.y * position.xyz ) )
		);
		float lerpFactor = fract( log2( pixScale ) );
		float x = ( 1.0 - lerpFactor ) * alpha.x + lerpFactor * alpha.y;
		float a = min( lerpFactor, 1.0 - lerpFactor );
		vec3 cases = vec3(
			x * x / ( 2.0 * a * ( 1.0 - a ) ),
			( x - 0.5 * a ) / ( 1.0 - a ),
			1.0 - ( ( 1.0 - x ) * ( 1.0 - x ) / ( 2.0 * a * ( 1.0 - a ) ) )
		);
		float threshold = ( x < ( 1.0 - a ) )
			? ( ( x < a ) ? cases.x : cases.y )
			: cases.z;
		return clamp( threshold , 1.0e-6, 1.0 );
	}
#endif`,Vx=`#ifdef USE_ALPHAMAP
	diffuseColor.a *= texture2D( alphaMap, vAlphaMapUv ).g;
#endif`,Gx=`#ifdef USE_ALPHAMAP
	uniform sampler2D alphaMap;
#endif`,Hx=`#ifdef USE_ALPHATEST
	#ifdef ALPHA_TO_COVERAGE
	diffuseColor.a = smoothstep( alphaTest, alphaTest + fwidth( diffuseColor.a ), diffuseColor.a );
	if ( diffuseColor.a == 0.0 ) discard;
	#else
	if ( diffuseColor.a < alphaTest ) discard;
	#endif
#endif`,Wx=`#ifdef USE_ALPHATEST
	uniform float alphaTest;
#endif`,Xx=`#ifdef USE_AOMAP
	float ambientOcclusion = ( texture2D( aoMap, vAoMapUv ).r - 1.0 ) * aoMapIntensity + 1.0;
	#if defined( STANDARD )
		reflectedLight.indirectDiffuse *= computeMultiBounceOcclusion( ambientOcclusion, material.diffuseContribution );
	#else
		reflectedLight.indirectDiffuse *= ambientOcclusion;
	#endif
	#if defined( USE_CLEARCOAT ) 
		clearcoatSpecularIndirect *= computeSpecularOcclusion( saturate( dot( geometryClearcoatNormal, geometryViewDir ) ), ambientOcclusion, material.clearcoatRoughness );
	#endif
	#if defined( USE_SHEEN ) 
		sheenSpecularIndirect *= ambientOcclusion;
	#endif
	#if defined( STANDARD )
		float dotNV = saturate( dot( geometryNormal, geometryViewDir ) );
		float specularOcclusion = computeSpecularOcclusion( dotNV, ambientOcclusion, material.roughness );
		reflectedLight.indirectSpecular *= computeMultiBounceOcclusion( specularOcclusion, material.specularColorBlended );
	#endif
#endif`,Yx=`#ifdef USE_AOMAP
	uniform sampler2D aoMap;
	uniform float aoMapIntensity;
#endif`,qx=`#ifdef USE_BATCHING
	#if ! defined( GL_ANGLE_multi_draw )
	#define gl_DrawID _gl_DrawID
	uniform int _gl_DrawID;
	#endif
	uniform highp sampler2D batchingTexture;
	uniform highp usampler2D batchingIdTexture;
	mat4 getBatchingMatrix( const in float i ) {
		int size = textureSize( batchingTexture, 0 ).x;
		int j = int( i ) * 4;
		int x = j % size;
		int y = j / size;
		vec4 v1 = texelFetch( batchingTexture, ivec2( x, y ), 0 );
		vec4 v2 = texelFetch( batchingTexture, ivec2( x + 1, y ), 0 );
		vec4 v3 = texelFetch( batchingTexture, ivec2( x + 2, y ), 0 );
		vec4 v4 = texelFetch( batchingTexture, ivec2( x + 3, y ), 0 );
		return mat4( v1, v2, v3, v4 );
	}
	float getIndirectIndex( const in int i ) {
		int size = textureSize( batchingIdTexture, 0 ).x;
		int x = i % size;
		int y = i / size;
		return float( texelFetch( batchingIdTexture, ivec2( x, y ), 0 ).r );
	}
#endif
#ifdef USE_BATCHING_COLOR
	uniform sampler2D batchingColorTexture;
	vec4 getBatchingColor( const in float i ) {
		int size = textureSize( batchingColorTexture, 0 ).x;
		int j = int( i );
		int x = j % size;
		int y = j / size;
		return texelFetch( batchingColorTexture, ivec2( x, y ), 0 );
	}
#endif`,$x=`#ifdef USE_BATCHING
	mat4 batchingMatrix = getBatchingMatrix( getIndirectIndex( gl_DrawID ) );
#endif`,Zx=`vec3 transformed = vec3( position );
#ifdef USE_ALPHAHASH
	vPosition = vec3( position );
#endif`,jx=`vec3 objectNormal = vec3( normal );
#ifdef USE_TANGENT
	vec3 objectTangent = vec3( tangent.xyz );
#endif`,Jx=`float G_BlinnPhong_Implicit( ) {
	return 0.25;
}
float D_BlinnPhong( const in float shininess, const in float dotNH ) {
	return RECIPROCAL_PI * ( shininess * 0.5 + 1.0 ) * pow( dotNH, shininess );
}
vec3 BRDF_BlinnPhong( const in vec3 lightDir, const in vec3 viewDir, const in vec3 normal, const in vec3 specularColor, const in float shininess ) {
	vec3 halfDir = normalize( lightDir + viewDir );
	float dotNH = saturate( dot( normal, halfDir ) );
	float dotVH = saturate( dot( viewDir, halfDir ) );
	vec3 F = F_Schlick( specularColor, 1.0, dotVH );
	float G = G_BlinnPhong_Implicit( );
	float D = D_BlinnPhong( shininess, dotNH );
	return F * ( G * D );
} // validated`,Kx=`#ifdef USE_IRIDESCENCE
	const mat3 XYZ_TO_REC709 = mat3(
		 3.2404542, -0.9692660,  0.0556434,
		-1.5371385,  1.8760108, -0.2040259,
		-0.4985314,  0.0415560,  1.0572252
	);
	vec3 Fresnel0ToIor( vec3 fresnel0 ) {
		vec3 sqrtF0 = sqrt( fresnel0 );
		return ( vec3( 1.0 ) + sqrtF0 ) / ( vec3( 1.0 ) - sqrtF0 );
	}
	vec3 IorToFresnel0( vec3 transmittedIor, float incidentIor ) {
		return pow2( ( transmittedIor - vec3( incidentIor ) ) / ( transmittedIor + vec3( incidentIor ) ) );
	}
	float IorToFresnel0( float transmittedIor, float incidentIor ) {
		return pow2( ( transmittedIor - incidentIor ) / ( transmittedIor + incidentIor ));
	}
	vec3 evalSensitivity( float OPD, vec3 shift ) {
		float phase = 2.0 * PI * OPD * 1.0e-9;
		vec3 val = vec3( 5.4856e-13, 4.4201e-13, 5.2481e-13 );
		vec3 pos = vec3( 1.6810e+06, 1.7953e+06, 2.2084e+06 );
		vec3 var = vec3( 4.3278e+09, 9.3046e+09, 6.6121e+09 );
		vec3 xyz = val * sqrt( 2.0 * PI * var ) * cos( pos * phase + shift ) * exp( - pow2( phase ) * var );
		xyz.x += 9.7470e-14 * sqrt( 2.0 * PI * 4.5282e+09 ) * cos( 2.2399e+06 * phase + shift[ 0 ] ) * exp( - 4.5282e+09 * pow2( phase ) );
		xyz /= 1.0685e-7;
		vec3 rgb = XYZ_TO_REC709 * xyz;
		return rgb;
	}
	vec3 evalIridescence( float outsideIOR, float eta2, float cosTheta1, float thinFilmThickness, vec3 baseF0 ) {
		vec3 I;
		float iridescenceIOR = mix( outsideIOR, eta2, smoothstep( 0.0, 0.03, thinFilmThickness ) );
		float sinTheta2Sq = pow2( outsideIOR / iridescenceIOR ) * ( 1.0 - pow2( cosTheta1 ) );
		float cosTheta2Sq = 1.0 - sinTheta2Sq;
		if ( cosTheta2Sq < 0.0 ) {
			return vec3( 1.0 );
		}
		float cosTheta2 = sqrt( cosTheta2Sq );
		float R0 = IorToFresnel0( iridescenceIOR, outsideIOR );
		float R12 = F_Schlick( R0, 1.0, cosTheta1 );
		float T121 = 1.0 - R12;
		float phi12 = 0.0;
		if ( iridescenceIOR < outsideIOR ) phi12 = PI;
		float phi21 = PI - phi12;
		vec3 baseIOR = Fresnel0ToIor( clamp( baseF0, 0.0, 0.9999 ) );		vec3 R1 = IorToFresnel0( baseIOR, iridescenceIOR );
		vec3 R23 = F_Schlick( R1, 1.0, cosTheta2 );
		vec3 phi23 = vec3( 0.0 );
		if ( baseIOR[ 0 ] < iridescenceIOR ) phi23[ 0 ] = PI;
		if ( baseIOR[ 1 ] < iridescenceIOR ) phi23[ 1 ] = PI;
		if ( baseIOR[ 2 ] < iridescenceIOR ) phi23[ 2 ] = PI;
		float OPD = 2.0 * iridescenceIOR * thinFilmThickness * cosTheta2;
		vec3 phi = vec3( phi21 ) + phi23;
		vec3 R123 = clamp( R12 * R23, 1e-5, 0.9999 );
		vec3 r123 = sqrt( R123 );
		vec3 Rs = pow2( T121 ) * R23 / ( vec3( 1.0 ) - R123 );
		vec3 C0 = R12 + Rs;
		I = C0;
		vec3 Cm = Rs - T121;
		for ( int m = 1; m <= 2; ++ m ) {
			Cm *= r123;
			vec3 Sm = 2.0 * evalSensitivity( float( m ) * OPD, float( m ) * phi );
			I += Cm * Sm;
		}
		return max( I, vec3( 0.0 ) );
	}
#endif`,Qx=`#ifdef USE_BUMPMAP
	uniform sampler2D bumpMap;
	uniform float bumpScale;
	vec2 dHdxy_fwd() {
		vec2 dSTdx = dFdx( vBumpMapUv );
		vec2 dSTdy = dFdy( vBumpMapUv );
		float Hll = bumpScale * texture2D( bumpMap, vBumpMapUv ).x;
		float dBx = bumpScale * texture2D( bumpMap, vBumpMapUv + dSTdx ).x - Hll;
		float dBy = bumpScale * texture2D( bumpMap, vBumpMapUv + dSTdy ).x - Hll;
		return vec2( dBx, dBy );
	}
	vec3 perturbNormalArb( vec3 surf_pos, vec3 surf_norm, vec2 dHdxy, float faceDirection ) {
		vec3 vSigmaX = normalize( dFdx( surf_pos.xyz ) );
		vec3 vSigmaY = normalize( dFdy( surf_pos.xyz ) );
		vec3 vN = surf_norm;
		vec3 R1 = cross( vSigmaY, vN );
		vec3 R2 = cross( vN, vSigmaX );
		float fDet = dot( vSigmaX, R1 ) * faceDirection;
		vec3 vGrad = sign( fDet ) * ( dHdxy.x * R1 + dHdxy.y * R2 );
		return normalize( abs( fDet ) * surf_norm - vGrad );
	}
#endif`,ey=`#if NUM_CLIPPING_PLANES > 0
	vec4 plane;
	#ifdef ALPHA_TO_COVERAGE
		float distanceToPlane, distanceGradient;
		float clipOpacity = 1.0;
		#pragma unroll_loop_start
		for ( int i = 0; i < UNION_CLIPPING_PLANES; i ++ ) {
			plane = clippingPlanes[ i ];
			distanceToPlane = - dot( vClipPosition, plane.xyz ) + plane.w;
			distanceGradient = fwidth( distanceToPlane ) / 2.0;
			clipOpacity *= smoothstep( - distanceGradient, distanceGradient, distanceToPlane );
			if ( clipOpacity == 0.0 ) discard;
		}
		#pragma unroll_loop_end
		#if UNION_CLIPPING_PLANES < NUM_CLIPPING_PLANES
			float unionClipOpacity = 1.0;
			#pragma unroll_loop_start
			for ( int i = UNION_CLIPPING_PLANES; i < NUM_CLIPPING_PLANES; i ++ ) {
				plane = clippingPlanes[ i ];
				distanceToPlane = - dot( vClipPosition, plane.xyz ) + plane.w;
				distanceGradient = fwidth( distanceToPlane ) / 2.0;
				unionClipOpacity *= 1.0 - smoothstep( - distanceGradient, distanceGradient, distanceToPlane );
			}
			#pragma unroll_loop_end
			clipOpacity *= 1.0 - unionClipOpacity;
		#endif
		diffuseColor.a *= clipOpacity;
		if ( diffuseColor.a == 0.0 ) discard;
	#else
		#pragma unroll_loop_start
		for ( int i = 0; i < UNION_CLIPPING_PLANES; i ++ ) {
			plane = clippingPlanes[ i ];
			if ( dot( vClipPosition, plane.xyz ) > plane.w ) discard;
		}
		#pragma unroll_loop_end
		#if UNION_CLIPPING_PLANES < NUM_CLIPPING_PLANES
			bool clipped = true;
			#pragma unroll_loop_start
			for ( int i = UNION_CLIPPING_PLANES; i < NUM_CLIPPING_PLANES; i ++ ) {
				plane = clippingPlanes[ i ];
				clipped = ( dot( vClipPosition, plane.xyz ) > plane.w ) && clipped;
			}
			#pragma unroll_loop_end
			if ( clipped ) discard;
		#endif
	#endif
#endif`,ty=`#if NUM_CLIPPING_PLANES > 0
	varying vec3 vClipPosition;
	uniform vec4 clippingPlanes[ NUM_CLIPPING_PLANES ];
#endif`,ny=`#if NUM_CLIPPING_PLANES > 0
	varying vec3 vClipPosition;
#endif`,iy=`#if NUM_CLIPPING_PLANES > 0
	vClipPosition = - mvPosition.xyz;
#endif`,sy=`#if defined( USE_COLOR ) || defined( USE_COLOR_ALPHA )
	diffuseColor *= vColor;
#endif`,ry=`#if defined( USE_COLOR ) || defined( USE_COLOR_ALPHA )
	varying vec4 vColor;
#endif`,oy=`#if defined( USE_COLOR ) || defined( USE_COLOR_ALPHA ) || defined( USE_INSTANCING_COLOR ) || defined( USE_BATCHING_COLOR )
	varying vec4 vColor;
#endif`,ay=`#if defined( USE_COLOR ) || defined( USE_COLOR_ALPHA ) || defined( USE_INSTANCING_COLOR ) || defined( USE_BATCHING_COLOR )
	vColor = vec4( 1.0 );
#endif
#ifdef USE_COLOR_ALPHA
	vColor *= color;
#elif defined( USE_COLOR )
	vColor.rgb *= color;
#endif
#ifdef USE_INSTANCING_COLOR
	vColor.rgb *= instanceColor.rgb;
#endif
#ifdef USE_BATCHING_COLOR
	vColor *= getBatchingColor( getIndirectIndex( gl_DrawID ) );
#endif`,ly=`#define PI 3.141592653589793
#define PI2 6.283185307179586
#define PI_HALF 1.5707963267948966
#define RECIPROCAL_PI 0.3183098861837907
#define RECIPROCAL_PI2 0.15915494309189535
#define EPSILON 1e-6
#ifndef saturate
#define saturate( a ) clamp( a, 0.0, 1.0 )
#endif
#define whiteComplement( a ) ( 1.0 - saturate( a ) )
float pow2( const in float x ) { return x*x; }
vec3 pow2( const in vec3 x ) { return x*x; }
float pow3( const in float x ) { return x*x*x; }
float pow4( const in float x ) { float x2 = x*x; return x2*x2; }
float max3( const in vec3 v ) { return max( max( v.x, v.y ), v.z ); }
float average( const in vec3 v ) { return dot( v, vec3( 0.3333333 ) ); }
highp float rand( const in vec2 uv ) {
	const highp float a = 12.9898, b = 78.233, c = 43758.5453;
	highp float dt = dot( uv.xy, vec2( a,b ) ), sn = mod( dt, PI );
	return fract( sin( sn ) * c );
}
#ifdef HIGH_PRECISION
	float precisionSafeLength( vec3 v ) { return length( v ); }
#else
	float precisionSafeLength( vec3 v ) {
		float maxComponent = max3( abs( v ) );
		return length( v / maxComponent ) * maxComponent;
	}
#endif
struct IncidentLight {
	vec3 color;
	vec3 direction;
	bool visible;
};
struct ReflectedLight {
	vec3 directDiffuse;
	vec3 directSpecular;
	vec3 indirectDiffuse;
	vec3 indirectSpecular;
};
#ifdef USE_ALPHAHASH
	varying vec3 vPosition;
#endif
vec3 transformDirection( in vec3 dir, in mat4 matrix ) {
	return normalize( ( matrix * vec4( dir, 0.0 ) ).xyz );
}
#define inverseTransformDirection transformDirectionByInverseViewMatrix
vec3 transformNormalByInverseViewMatrix( in vec3 normal, in mat4 viewMatrix ) {
	return normalize( ( vec4( normal, 0.0 ) * viewMatrix ).xyz );
}
vec3 transformDirectionByInverseViewMatrix( in vec3 dir, in mat4 viewMatrix ) {
	return normalize( ( vec4( dir, 0.0 ) * viewMatrix ).xyz );
}
bool isPerspectiveMatrix( mat4 m ) {
	return m[ 2 ][ 3 ] == - 1.0;
}
vec2 equirectUv( in vec3 dir ) {
	float u = atan( dir.z, dir.x ) * RECIPROCAL_PI2 + 0.5;
	float v = asin( clamp( dir.y, - 1.0, 1.0 ) ) * RECIPROCAL_PI + 0.5;
	return vec2( u, v );
}
vec3 BRDF_Lambert( const in vec3 diffuseColor ) {
	return RECIPROCAL_PI * diffuseColor;
}
vec3 F_Schlick( const in vec3 f0, const in float f90, const in float dotVH ) {
	float fresnel = exp2( ( - 5.55473 * dotVH - 6.98316 ) * dotVH );
	return f0 * ( 1.0 - fresnel ) + ( f90 * fresnel );
}
float F_Schlick( const in float f0, const in float f90, const in float dotVH ) {
	float fresnel = exp2( ( - 5.55473 * dotVH - 6.98316 ) * dotVH );
	return f0 * ( 1.0 - fresnel ) + ( f90 * fresnel );
} // validated`,cy=`vec3 transformedNormal = objectNormal;
#ifdef USE_TANGENT
	vec3 transformedTangent = objectTangent;
#endif
#ifdef USE_BATCHING
	mat3 bm = mat3( batchingMatrix );
	transformedNormal /= vec3( dot( bm[ 0 ], bm[ 0 ] ), dot( bm[ 1 ], bm[ 1 ] ), dot( bm[ 2 ], bm[ 2 ] ) );
	transformedNormal = bm * transformedNormal;
	#ifdef USE_TANGENT
		transformedTangent = bm * transformedTangent;
	#endif
#endif
#ifdef USE_INSTANCING
	mat3 im = mat3( instanceMatrix );
	transformedNormal /= vec3( dot( im[ 0 ], im[ 0 ] ), dot( im[ 1 ], im[ 1 ] ), dot( im[ 2 ], im[ 2 ] ) );
	transformedNormal = im * transformedNormal;
	#ifdef USE_TANGENT
		transformedTangent = im * transformedTangent;
	#endif
#endif
transformedNormal = normalMatrix * transformedNormal;
#ifdef FLIP_SIDED
	transformedNormal = - transformedNormal;
#endif
#ifdef USE_TANGENT
	transformedTangent = ( modelViewMatrix * vec4( transformedTangent, 0.0 ) ).xyz;
#endif`,hy=`#ifdef USE_DISPLACEMENTMAP
	uniform sampler2D displacementMap;
	uniform float displacementScale;
	uniform float displacementBias;
#endif`,uy=`#ifdef USE_DISPLACEMENTMAP
	transformed += normalize( objectNormal ) * ( texture2D( displacementMap, vDisplacementMapUv ).x * displacementScale + displacementBias );
#endif`,dy=`#ifdef USE_EMISSIVEMAP
	vec4 emissiveColor = texture2D( emissiveMap, vEmissiveMapUv );
	#ifdef DECODE_VIDEO_TEXTURE_EMISSIVE
		emissiveColor = sRGBTransferEOTF( emissiveColor );
	#endif
	totalEmissiveRadiance *= emissiveColor.rgb;
#endif`,fy=`#ifdef USE_EMISSIVEMAP
	uniform sampler2D emissiveMap;
#endif`,py="gl_FragColor = linearToOutputTexel( gl_FragColor );",my=`vec4 LinearTransferOETF( in vec4 value ) {
	return value;
}
vec4 sRGBTransferEOTF( in vec4 value ) {
	return vec4( mix( pow( value.rgb * 0.9478672986 + vec3( 0.0521327014 ), vec3( 2.4 ) ), value.rgb * 0.0773993808, vec3( lessThanEqual( value.rgb, vec3( 0.04045 ) ) ) ), value.a );
}
vec4 sRGBTransferOETF( in vec4 value ) {
	return vec4( mix( pow( value.rgb, vec3( 0.41666 ) ) * 1.055 - vec3( 0.055 ), value.rgb * 12.92, vec3( lessThanEqual( value.rgb, vec3( 0.0031308 ) ) ) ), value.a );
}`,gy=`#ifdef USE_ENVMAP
	#ifdef ENV_WORLDPOS
		vec3 cameraToFrag;
		if ( isOrthographic ) {
			cameraToFrag = normalize( vec3( - viewMatrix[ 0 ][ 2 ], - viewMatrix[ 1 ][ 2 ], - viewMatrix[ 2 ][ 2 ] ) );
		} else {
			cameraToFrag = normalize( vWorldPosition - cameraPosition );
		}
		vec3 worldNormal = transformNormalByInverseViewMatrix( normal, viewMatrix );
		#ifdef ENVMAP_MODE_REFLECTION
			vec3 reflectVec = reflect( cameraToFrag, worldNormal );
		#else
			vec3 reflectVec = refract( cameraToFrag, worldNormal, refractionRatio );
		#endif
	#else
		vec3 reflectVec = vReflect;
	#endif
	#ifdef ENVMAP_TYPE_CUBE
		vec4 envColor = textureCube( envMap, envMapRotation * reflectVec );
		#ifdef ENVMAP_BLENDING_MULTIPLY
			outgoingLight = mix( outgoingLight, outgoingLight * envColor.xyz, specularStrength * reflectivity );
		#elif defined( ENVMAP_BLENDING_MIX )
			outgoingLight = mix( outgoingLight, envColor.xyz, specularStrength * reflectivity );
		#elif defined( ENVMAP_BLENDING_ADD )
			outgoingLight += envColor.xyz * specularStrength * reflectivity;
		#endif
	#endif
#endif`,xy=`#ifdef USE_ENVMAP
	uniform float envMapIntensity;
	uniform mat3 envMapRotation;
	uniform samplerCube envMap;
	#ifdef ENVMAP_TYPE_PMREM
		float roughnessToMip( const in float roughness ) {
			float r = clamp( roughness, 0.0, 1.0 );
			return ENVMAP_MAX_LOD * r * ( 2.0 - r );
		}
	#endif
#endif`,yy=`#ifdef USE_ENVMAP
	uniform float reflectivity;
	#if defined( USE_BUMPMAP ) || defined( USE_NORMALMAP ) || defined( PHONG ) || defined( LAMBERT )
		#define ENV_WORLDPOS
	#endif
	#ifdef ENV_WORLDPOS
		varying vec3 vWorldPosition;
		uniform float refractionRatio;
	#else
		varying vec3 vReflect;
	#endif
#endif`,_y=`#ifdef USE_ENVMAP
	#if defined( USE_BUMPMAP ) || defined( USE_NORMALMAP ) || defined( PHONG ) || defined( LAMBERT )
		#define ENV_WORLDPOS
	#endif
	#ifdef ENV_WORLDPOS
		
		varying vec3 vWorldPosition;
	#else
		varying vec3 vReflect;
		uniform float refractionRatio;
	#endif
#endif`,vy=`#ifdef USE_ENVMAP
	#ifdef ENV_WORLDPOS
		vWorldPosition = worldPosition.xyz;
	#else
		vec3 cameraToVertex;
		if ( isOrthographic ) {
			cameraToVertex = normalize( vec3( - viewMatrix[ 0 ][ 2 ], - viewMatrix[ 1 ][ 2 ], - viewMatrix[ 2 ][ 2 ] ) );
		} else {
			cameraToVertex = normalize( worldPosition.xyz - cameraPosition );
		}
		vec3 worldNormal = transformNormalByInverseViewMatrix( transformedNormal, viewMatrix );
		#ifdef ENVMAP_MODE_REFLECTION
			vReflect = reflect( cameraToVertex, worldNormal );
		#else
			vReflect = refract( cameraToVertex, worldNormal, refractionRatio );
		#endif
	#endif
#endif`,by=`#ifdef USE_FOG
	vFogDepth = - mvPosition.z;
#endif`,Sy=`#ifdef USE_FOG
	varying float vFogDepth;
#endif`,My=`#ifdef USE_FOG
	#ifdef FOG_EXP2
		float fogFactor = 1.0 - exp( - fogDensity * fogDensity * vFogDepth * vFogDepth );
	#else
		float fogFactor = smoothstep( fogNear, fogFar, vFogDepth );
	#endif
	gl_FragColor.rgb = mix( gl_FragColor.rgb, fogColor, fogFactor );
#endif`,wy=`#ifdef USE_FOG
	uniform vec3 fogColor;
	varying float vFogDepth;
	#ifdef FOG_EXP2
		uniform float fogDensity;
	#else
		uniform float fogNear;
		uniform float fogFar;
	#endif
#endif`,Ey=`#ifdef USE_GRADIENTMAP
	uniform sampler2D gradientMap;
#endif
vec3 getGradientIrradiance( vec3 normal, vec3 lightDirection ) {
	float dotNL = dot( normal, lightDirection );
	vec2 coord = vec2( dotNL * 0.5 + 0.5, 0.0 );
	#ifdef USE_GRADIENTMAP
		return vec3( textureLod( gradientMap, coord, 0.0 ).r );
	#else
		vec2 fw = fwidth( coord ) * 0.5;
		return mix( vec3( 0.7 ), vec3( 1.0 ), smoothstep( 0.7 - fw.x, 0.7 + fw.x, coord.x ) );
	#endif
}`,Ay=`#ifdef USE_LIGHTMAP
	uniform sampler2D lightMap;
	uniform float lightMapIntensity;
#endif`,Ty=`LambertMaterial material;
material.diffuseColor = diffuseColor.rgb;
material.specularStrength = specularStrength;`,Ry=`varying vec3 vViewPosition;
struct LambertMaterial {
	vec3 diffuseColor;
	float specularStrength;
};
void RE_Direct_Lambert( const in IncidentLight directLight, const in vec3 geometryPosition, const in vec3 geometryNormal, const in vec3 geometryViewDir, const in vec3 geometryClearcoatNormal, const in LambertMaterial material, inout ReflectedLight reflectedLight ) {
	float dotNL = saturate( dot( geometryNormal, directLight.direction ) );
	vec3 irradiance = dotNL * directLight.color;
	reflectedLight.directDiffuse += irradiance * BRDF_Lambert( material.diffuseColor );
}
void RE_IndirectDiffuse_Lambert( const in vec3 irradiance, const in vec3 geometryPosition, const in vec3 geometryNormal, const in vec3 geometryViewDir, const in vec3 geometryClearcoatNormal, const in LambertMaterial material, inout ReflectedLight reflectedLight ) {
	reflectedLight.indirectDiffuse += irradiance * BRDF_Lambert( material.diffuseColor );
}
#define RE_Direct				RE_Direct_Lambert
#define RE_IndirectDiffuse		RE_IndirectDiffuse_Lambert`,Cy=`uniform bool receiveShadow;
uniform vec3 ambientLightColor;
vec3 getAmbientLightIrradiance( const in vec3 ambientLightColor ) {
	vec3 irradiance = ambientLightColor;
	return irradiance;
}
float getDistanceAttenuation( const in float lightDistance, const in float cutoffDistance, const in float decayExponent ) {
	float distanceFalloff = 1.0 / max( pow( lightDistance, decayExponent ), 0.01 );
	if ( cutoffDistance > 0.0 ) {
		distanceFalloff *= pow2( saturate( 1.0 - pow4( lightDistance / cutoffDistance ) ) );
	}
	return distanceFalloff;
}
float getSpotAttenuation( const in float coneCosine, const in float penumbraCosine, const in float angleCosine ) {
	return smoothstep( coneCosine, penumbraCosine, angleCosine );
}
#if NUM_SUN_LIGHTS > 0
	struct SunLight {
		vec3 direction;
		vec3 color;
	};
	uniform SunLight sunLights[ NUM_SUN_LIGHTS ];
	void getSunLightInfo( const in SunLight sunLight, out IncidentLight light ) {
		light.color = sunLight.color;
		light.direction = sunLight.direction;
		light.visible = true;
	}
#endif
#if NUM_DIR_LIGHTS > 0
	struct DirectionalLight {
		vec3 direction;
		vec3 color;
	};
	uniform DirectionalLight directionalLights[ NUM_DIR_LIGHTS ];
	void getDirectionalLightInfo( const in DirectionalLight directionalLight, out IncidentLight light ) {
		light.color = directionalLight.color;
		light.direction = directionalLight.direction;
		light.visible = true;
	}
#endif
#if NUM_POINT_LIGHTS > 0
	struct PointLight {
		vec3 position;
		vec3 color;
		float distance;
		float decay;
	};
	uniform PointLight pointLights[ NUM_POINT_LIGHTS ];
	void getPointLightInfo( const in PointLight pointLight, const in vec3 geometryPosition, out IncidentLight light ) {
		vec3 lVector = pointLight.position - geometryPosition;
		light.direction = normalize( lVector );
		float lightDistance = length( lVector );
		light.color = pointLight.color;
		light.color *= getDistanceAttenuation( lightDistance, pointLight.distance, pointLight.decay );
		light.visible = ( light.color != vec3( 0.0 ) );
	}
#endif
#if NUM_SPOT_LIGHTS > 0
	struct SpotLight {
		vec3 position;
		vec3 direction;
		vec3 color;
		float distance;
		float decay;
		float coneCos;
		float penumbraCos;
	};
	uniform SpotLight spotLights[ NUM_SPOT_LIGHTS ];
	void getSpotLightInfo( const in SpotLight spotLight, const in vec3 geometryPosition, out IncidentLight light ) {
		vec3 lVector = spotLight.position - geometryPosition;
		light.direction = normalize( lVector );
		float angleCos = dot( light.direction, spotLight.direction );
		float spotAttenuation = getSpotAttenuation( spotLight.coneCos, spotLight.penumbraCos, angleCos );
		if ( spotAttenuation > 0.0 ) {
			float lightDistance = length( lVector );
			light.color = spotLight.color * spotAttenuation;
			light.color *= getDistanceAttenuation( lightDistance, spotLight.distance, spotLight.decay );
			light.visible = ( light.color != vec3( 0.0 ) );
		} else {
			light.color = vec3( 0.0 );
			light.visible = false;
		}
	}
#endif
#if NUM_RECT_AREA_LIGHTS > 0
	struct RectAreaLight {
		vec3 color;
		vec3 position;
		vec3 halfWidth;
		vec3 halfHeight;
	};
	uniform sampler2D ltc_1;	uniform sampler2D ltc_2;
	uniform RectAreaLight rectAreaLights[ NUM_RECT_AREA_LIGHTS ];
#endif
#if NUM_HEMI_LIGHTS > 0
	struct HemisphereLight {
		vec3 direction;
		vec3 skyColor;
		vec3 groundColor;
	};
	uniform HemisphereLight hemisphereLights[ NUM_HEMI_LIGHTS ];
	vec3 getHemisphereLightIrradiance( const in HemisphereLight hemiLight, const in vec3 normal ) {
		float dotNL = dot( normal, hemiLight.direction );
		float hemiDiffuseWeight = 0.5 * dotNL + 0.5;
		vec3 irradiance = mix( hemiLight.groundColor, hemiLight.skyColor, hemiDiffuseWeight );
		return irradiance;
	}
	vec3 getHemisphereLightRadiance( const in HemisphereLight hemiLight, const in vec3 radianceVec, const in float roughness ) {
		float alpha = pow2( roughness );
		float t = 2.0 * alpha / ( 1.0 + alpha );
		float dotRL = dot( radianceVec, hemiLight.direction );
		float pixelHalfWidth = 0.5 * length( vec2( dFdx( dotRL ), dFdy( dotRL ) ) );
		float lobeWidth2 = pow2( t ) * ( 1.0 - pow2( dotRL ) );
		float upper = sqrt( pow2( dotRL + pixelHalfWidth ) + lobeWidth2 );
		float lower = sqrt( pow2( dotRL - pixelHalfWidth ) + lobeWidth2 );
		float hemiSpecularWeight = saturate( dotRL / max( upper + lower, 2e-4 ) + 0.5 );
		return mix( hemiLight.groundColor, hemiLight.skyColor, hemiSpecularWeight ) * RECIPROCAL_PI;
	}
#endif
vec3 getIndirectLightRadiance( const in vec3 lookupVec, const in vec3 lookupNormal, const in float roughness ) {
	vec3 radiance = getAmbientLightIrradiance( ambientLightColor ) * RECIPROCAL_PI;
	#if ( NUM_HEMI_LIGHTS > 0 )
		vec3 radianceVec = normalize( mix( lookupVec, lookupNormal, pow4( roughness ) ) );
		#pragma unroll_loop_start
		for ( int i = 0; i < NUM_HEMI_LIGHTS; i ++ ) {
			radiance += getHemisphereLightRadiance( hemisphereLights[ i ], radianceVec, roughness );
		}
		#pragma unroll_loop_end
	#endif
	return radiance;
}
#include <lightprobes_pars_fragment>`,Py=`#ifdef USE_ANISOTROPY
	vec3 getAnisotropyBentNormal( const in vec3 viewDir, const in vec3 normal, const in float roughness, const in vec3 bitangent, const in float anisotropy ) {
		vec3 bentNormal = cross( bitangent, viewDir );
		bentNormal = normalize( cross( bentNormal, bitangent ) );
		return normalize( mix( bentNormal, normal, pow2( pow2( 1.0 - anisotropy * ( 1.0 - roughness ) ) ) ) );
	}
#endif
#ifdef USE_ENVMAP
	vec3 getIBLIrradiance( const in vec3 normal ) {
		#ifdef ENVMAP_TYPE_PMREM
			vec3 worldNormal = transformNormalByInverseViewMatrix( normal, viewMatrix );
			vec4 envMapColor = textureLod( envMap, envMapRotation * worldNormal, ENVMAP_MAX_LOD );
			return PI * envMapColor.rgb * envMapIntensity;
		#else
			return vec3( 0.0 );
		#endif
	}
	vec3 getIBLRadiance( const in vec3 viewDir, const in vec3 normal, const in float roughness ) {
		#ifdef ENVMAP_TYPE_PMREM
			vec3 reflectVec = reflect( - viewDir, normal );
			reflectVec = normalize( mix( reflectVec, normal, pow4( roughness ) ) );
			reflectVec = transformDirectionByInverseViewMatrix( reflectVec, viewMatrix );
			vec4 envMapColor = textureLod( envMap, envMapRotation * reflectVec, roughnessToMip( roughness ) );
			return envMapColor.rgb * envMapIntensity;
		#else
			return vec3( 0.0 );
		#endif
	}
	#ifdef USE_RETROREFLECTION
		vec3 getIBLRetroRadiance( const in vec3 viewDir, const in vec3 normal, const in float roughness ) {
			#ifdef ENVMAP_TYPE_PMREM
				vec3 retroVec = normalize( mix( viewDir, normal, pow4( roughness ) ) );
				retroVec = transformDirectionByInverseViewMatrix( retroVec, viewMatrix );
				vec4 envMapColor = textureLod( envMap, envMapRotation * retroVec, roughnessToMip( roughness ) );
				return envMapColor.rgb * envMapIntensity;
			#else
				return vec3( 0.0 );
			#endif
		}
	#endif
	#ifdef USE_ANISOTROPY
		vec3 getIBLAnisotropyRadiance( const in vec3 viewDir, const in vec3 normal, const in float roughness, const in vec3 bitangent, const in float anisotropy ) {
			#ifdef ENVMAP_TYPE_PMREM
				return getIBLRadiance( viewDir, getAnisotropyBentNormal( viewDir, normal, roughness, bitangent, anisotropy ), roughness );
			#else
				return vec3( 0.0 );
			#endif
		}
		#ifdef USE_RETROREFLECTION
			vec3 getIBLAnisotropyRetroRadiance( const in vec3 viewDir, const in vec3 normal, const in float roughness, const in vec3 bitangent, const in float anisotropy ) {
				#ifdef ENVMAP_TYPE_PMREM
					return getIBLRetroRadiance( viewDir, getAnisotropyBentNormal( viewDir, normal, roughness, bitangent, anisotropy ), roughness );
				#else
					return vec3( 0.0 );
				#endif
			}
		#endif
	#endif
#endif`,Iy=`ToonMaterial material;
material.diffuseColor = diffuseColor.rgb;`,Ly=`varying vec3 vViewPosition;
struct ToonMaterial {
	vec3 diffuseColor;
};
void RE_Direct_Toon( const in IncidentLight directLight, const in vec3 geometryPosition, const in vec3 geometryNormal, const in vec3 geometryViewDir, const in vec3 geometryClearcoatNormal, const in ToonMaterial material, inout ReflectedLight reflectedLight ) {
	vec3 irradiance = getGradientIrradiance( geometryNormal, directLight.direction ) * directLight.color;
	reflectedLight.directDiffuse += irradiance * BRDF_Lambert( material.diffuseColor );
}
void RE_IndirectDiffuse_Toon( const in vec3 irradiance, const in vec3 geometryPosition, const in vec3 geometryNormal, const in vec3 geometryViewDir, const in vec3 geometryClearcoatNormal, const in ToonMaterial material, inout ReflectedLight reflectedLight ) {
	reflectedLight.indirectDiffuse += irradiance * BRDF_Lambert( material.diffuseColor );
}
#define RE_Direct				RE_Direct_Toon
#define RE_IndirectDiffuse		RE_IndirectDiffuse_Toon`,Dy=`BlinnPhongMaterial material;
material.diffuseColor = diffuseColor.rgb;
material.specularColor = specular;
material.specularShininess = shininess;
material.specularStrength = specularStrength;`,Ny=`varying vec3 vViewPosition;
struct BlinnPhongMaterial {
	vec3 diffuseColor;
	vec3 specularColor;
	float specularShininess;
	float specularStrength;
};
void RE_Direct_BlinnPhong( const in IncidentLight directLight, const in vec3 geometryPosition, const in vec3 geometryNormal, const in vec3 geometryViewDir, const in vec3 geometryClearcoatNormal, const in BlinnPhongMaterial material, inout ReflectedLight reflectedLight ) {
	float dotNL = saturate( dot( geometryNormal, directLight.direction ) );
	vec3 irradiance = dotNL * directLight.color;
	reflectedLight.directDiffuse += irradiance * BRDF_Lambert( material.diffuseColor );
	reflectedLight.directSpecular += irradiance * BRDF_BlinnPhong( directLight.direction, geometryViewDir, geometryNormal, material.specularColor, material.specularShininess ) * material.specularStrength;
}
void RE_IndirectDiffuse_BlinnPhong( const in vec3 irradiance, const in vec3 geometryPosition, const in vec3 geometryNormal, const in vec3 geometryViewDir, const in vec3 geometryClearcoatNormal, const in BlinnPhongMaterial material, inout ReflectedLight reflectedLight ) {
	reflectedLight.indirectDiffuse += irradiance * BRDF_Lambert( material.diffuseColor );
}
#define RE_Direct				RE_Direct_BlinnPhong
#define RE_IndirectDiffuse		RE_IndirectDiffuse_BlinnPhong`,Uy=`PhysicalMaterial material;
material.diffuseColor = diffuseColor.rgb;
material.diffuseContribution = diffuseColor.rgb * ( 1.0 - metalnessFactor );
material.metalness = metalnessFactor;
vec3 dxy = max( abs( dFdx( nonPerturbedNormal ) ), abs( dFdy( nonPerturbedNormal ) ) );
float geometryRoughness = max( max( dxy.x, dxy.y ), dxy.z );
material.roughness = max( roughnessFactor, 0.045 );
material.roughness += geometryRoughness;
material.roughness = min( material.roughness, 1.0 );
#ifdef USE_DIFFUSE_ROUGHNESS
	float diffuseRoughnessFactor = diffuseRoughness;
	#ifdef USE_DIFFUSE_ROUGHNESSMAP
		diffuseRoughnessFactor *= texture2D( diffuseRoughnessMap, vDiffuseRoughnessMapUv ).r;
	#endif
	material.diffuseRoughness = saturate( diffuseRoughnessFactor );
#endif
#ifdef IOR
	material.ior = ior;
	#ifdef USE_SPECULAR
		float specularIntensityFactor = specularIntensity;
		vec3 specularColorFactor = specularColor;
		#ifdef USE_SPECULAR_COLORMAP
			specularColorFactor *= texture2D( specularColorMap, vSpecularColorMapUv ).rgb;
		#endif
		#ifdef USE_SPECULAR_INTENSITYMAP
			specularIntensityFactor *= texture2D( specularIntensityMap, vSpecularIntensityMapUv ).a;
		#endif
		material.specularF90 = mix( specularIntensityFactor, 1.0, metalnessFactor );
	#else
		float specularIntensityFactor = 1.0;
		vec3 specularColorFactor = vec3( 1.0 );
		material.specularF90 = 1.0;
	#endif
	material.specularColor = min( pow2( ( material.ior - 1.0 ) / ( material.ior + 1.0 ) ) * specularColorFactor, vec3( 1.0 ) ) * specularIntensityFactor;
	material.specularColorBlended = mix( material.specularColor, diffuseColor.rgb, metalnessFactor );
#else
	material.specularColor = vec3( 0.04 );
	material.specularColorBlended = mix( material.specularColor, diffuseColor.rgb, metalnessFactor );
	material.specularF90 = 1.0;
#endif
#ifdef USE_CLEARCOAT
	material.clearcoat = clearcoat;
	material.clearcoatRoughness = clearcoatRoughness;
	material.clearcoatF0 = vec3( 0.04 );
	material.clearcoatF90 = 1.0;
	#ifdef USE_CLEARCOATMAP
		material.clearcoat *= texture2D( clearcoatMap, vClearcoatMapUv ).x;
	#endif
	#ifdef USE_CLEARCOAT_ROUGHNESSMAP
		material.clearcoatRoughness *= texture2D( clearcoatRoughnessMap, vClearcoatRoughnessMapUv ).y;
	#endif
	material.clearcoat = saturate( material.clearcoat );	material.clearcoatRoughness = max( material.clearcoatRoughness, 0.045 );
	material.clearcoatRoughness += geometryRoughness;
	material.clearcoatRoughness = min( material.clearcoatRoughness, 1.0 );
#endif
#ifdef USE_DISPERSION
	material.dispersion = dispersion;
#endif
#ifdef USE_RETROREFLECTION
	material.retroreflectivity = retroreflectivity;
#endif
#ifdef USE_IRIDESCENCE
	material.iridescence = iridescence;
	material.iridescenceIOR = iridescenceIOR;
	#ifdef USE_IRIDESCENCEMAP
		material.iridescence *= texture2D( iridescenceMap, vIridescenceMapUv ).r;
	#endif
	#ifdef USE_IRIDESCENCE_THICKNESSMAP
		material.iridescenceThickness = (iridescenceThicknessMaximum - iridescenceThicknessMinimum) * texture2D( iridescenceThicknessMap, vIridescenceThicknessMapUv ).g + iridescenceThicknessMinimum;
	#else
		material.iridescenceThickness = iridescenceThicknessMaximum;
	#endif
#endif
#ifdef USE_SHEEN
	material.sheenColor = sheenColor;
	#ifdef USE_SHEEN_COLORMAP
		material.sheenColor *= texture2D( sheenColorMap, vSheenColorMapUv ).rgb;
	#endif
	material.sheenRoughness = clamp( sheenRoughness, 0.0001, 1.0 );
	#ifdef USE_SHEEN_ROUGHNESSMAP
		material.sheenRoughness *= texture2D( sheenRoughnessMap, vSheenRoughnessMapUv ).a;
	#endif
#endif
#ifdef USE_ANISOTROPY
	#ifdef USE_ANISOTROPYMAP
		mat2 anisotropyMat = mat2( anisotropyVector.x, anisotropyVector.y, - anisotropyVector.y, anisotropyVector.x );
		vec3 anisotropyPolar = texture2D( anisotropyMap, vAnisotropyMapUv ).rgb;
		vec2 anisotropyV = anisotropyMat * normalize( 2.0 * anisotropyPolar.rg - vec2( 1.0 ) ) * anisotropyPolar.b;
	#else
		vec2 anisotropyV = anisotropyVector;
	#endif
	material.anisotropy = length( anisotropyV );
	if( material.anisotropy == 0.0 ) {
		anisotropyV = vec2( 1.0, 0.0 );
	} else {
		anisotropyV /= material.anisotropy;
		material.anisotropy = saturate( material.anisotropy );
	}
	material.alphaT = mix( pow2( material.roughness ), 1.0, pow2( material.anisotropy ) );
	material.anisotropyT = tbn[ 0 ] * anisotropyV.x + tbn[ 1 ] * anisotropyV.y;
	material.anisotropyB = tbn[ 1 ] * anisotropyV.x - tbn[ 0 ] * anisotropyV.y;
#endif`,Fy=`uniform sampler2D dfgLUT;
struct PhysicalMaterial {
	vec3 diffuseColor;
	vec3 diffuseContribution;
	vec3 specularColor;
	vec3 specularColorBlended;
	float roughness;
	float metalness;
	float specularF90;
	float dispersion;
	vec2 dfg;
	vec3 multiScatteringCompensation;
	#ifdef USE_DIFFUSE_ROUGHNESS
		float diffuseRoughness;
	#endif
	#ifdef USE_RETROREFLECTION
		float retroreflectivity;
	#endif
	#ifdef USE_CLEARCOAT
		float clearcoat;
		float clearcoatRoughness;
		vec3 clearcoatF0;
		float clearcoatF90;
	#endif
	#ifdef USE_IRIDESCENCE
		float iridescence;
		float iridescenceIOR;
		float iridescenceThickness;
		vec3 iridescenceFresnel;
		vec3 iridescenceF0Dielectric;
		vec3 iridescenceF0Metallic;
	#endif
	#ifdef USE_SHEEN
		vec3 sheenColor;
		float sheenRoughness;
	#endif
	#ifdef IOR
		float ior;
	#endif
	#ifdef USE_TRANSMISSION
		float transmission;
		float transmissionAlpha;
		float thickness;
		float attenuationDistance;
		vec3 attenuationColor;
	#endif
	#ifdef USE_ANISOTROPY
		float anisotropy;
		float alphaT;
		vec3 anisotropyT;
		vec3 anisotropyB;
	#endif
};
vec3 clearcoatSpecularDirect = vec3( 0.0 );
vec3 clearcoatSpecularIndirect = vec3( 0.0 );
vec3 sheenSpecularDirect = vec3( 0.0 );
vec3 sheenSpecularIndirect = vec3(0.0 );
vec3 Schlick_to_F0( const in vec3 f, const in float f90, const in float dotVH ) {
    float x = clamp( 1.0 - dotVH, 0.0, 1.0 );
    float x2 = x * x;
    float x5 = clamp( x * x2 * x2, 0.0, 0.9999 );
    return ( f - vec3( f90 ) * x5 ) / ( 1.0 - x5 );
}
#ifdef USE_DIFFUSE_ROUGHNESS
	const float EON_EPSILON = 1e-7;
	float FON_DirectionalAlbedo( const in float mu, const in float roughness, const in float A ) {
		float muComp = 1.0 - mu;
		float gOverPi = muComp * ( 0.0571085289 + muComp * ( 0.491881867 + muComp * ( - 0.332181442 + muComp * 0.0714429953 ) ) );
		return A * ( 1.0 + roughness * gOverPi );
	}
	vec3 BRDF_EON( const in vec3 lightDir, const in vec3 viewDir, const in vec3 normal, const in vec3 diffuseColor, const in float roughness ) {
		vec3 rho = saturate( diffuseColor );
		if ( roughness <= EON_EPSILON ) return BRDF_Lambert( rho );
		float dotNL = saturate( dot( normal, lightDir ) );
		float dotNV = saturate( dot( normal, viewDir ) );
		float s = dot( lightDir, viewDir ) - dotNL * dotNV;
		float sOverT = ( s > 0.0 ) ? s / max( max( dotNL, dotNV ), EON_EPSILON ) : s;
		float A = 1.0 / ( 1.0 + ( 0.5 - 2.0 / ( 3.0 * PI ) ) * roughness );
		vec3 singleScatter = rho * RECIPROCAL_PI * A * ( 1.0 + roughness * sOverT );
		float averageAlbedo = A * ( 1.0 + ( 2.0 / 3.0 - 28.0 / ( 15.0 * PI ) ) * roughness );
		float albedoV = FON_DirectionalAlbedo( dotNV, roughness, A );
		float albedoL = FON_DirectionalAlbedo( dotNL, roughness, A );
		vec3 rhoMultiScatter = rho * rho * averageAlbedo / max( vec3( EON_EPSILON ), vec3( 1.0 ) - rho * ( 1.0 - averageAlbedo ) );
		vec3 multiScatter = rhoMultiScatter * RECIPROCAL_PI
			* max( EON_EPSILON, 1.0 - albedoV )
			* max( EON_EPSILON, 1.0 - albedoL )
			/ max( EON_EPSILON, 1.0 - averageAlbedo );
		return singleScatter + multiScatter;
	}
	vec3 EON_DirectionalAlbedo( const in vec3 diffuseColor, const in float roughness, const in float dotNV ) {
		vec3 rho = saturate( diffuseColor );
		if ( roughness <= EON_EPSILON ) return rho;
		float A = 1.0 / ( 1.0 + ( 0.5 - 2.0 / ( 3.0 * PI ) ) * roughness );
		float directionalAlbedo = FON_DirectionalAlbedo( dotNV, roughness, A );
		float averageAlbedo = A * ( 1.0 + ( 2.0 / 3.0 - 28.0 / ( 15.0 * PI ) ) * roughness );
		vec3 rhoMultiScatter = rho * rho * averageAlbedo / max( vec3( EON_EPSILON ), vec3( 1.0 ) - rho * ( 1.0 - averageAlbedo ) );
		return rho * directionalAlbedo + rhoMultiScatter * ( 1.0 - directionalAlbedo );
	}
#endif
float V_GGX_SmithCorrelated( const in float alpha, const in float dotNL, const in float dotNV ) {
	float a2 = pow2( alpha );
	float gv = dotNL * sqrt( a2 + ( 1.0 - a2 ) * pow2( dotNV ) );
	float gl = dotNV * sqrt( a2 + ( 1.0 - a2 ) * pow2( dotNL ) );
	return 0.5 / max( gv + gl, EPSILON );
}
float D_GGX( const in float alpha, const in float dotNH ) {
	float a2 = pow2( alpha );
	float denom = pow2( dotNH ) * ( a2 - 1.0 ) + 1.0;
	return RECIPROCAL_PI * a2 / pow2( denom );
}
#ifdef USE_ANISOTROPY
	float V_GGX_SmithCorrelated_Anisotropic( const in float alphaT, const in float alphaB, const in float dotTV, const in float dotBV, const in float dotTL, const in float dotBL, const in float dotNV, const in float dotNL ) {
		float gv = dotNL * length( vec3( alphaT * dotTV, alphaB * dotBV, dotNV ) );
		float gl = dotNV * length( vec3( alphaT * dotTL, alphaB * dotBL, dotNL ) );
		return 0.5 / max( gv + gl, EPSILON );
	}
	float D_GGX_Anisotropic( const in float alphaT, const in float alphaB, const in float dotNH, const in float dotTH, const in float dotBH ) {
		float a2 = alphaT * alphaB;
		highp vec3 v = vec3( alphaB * dotTH, alphaT * dotBH, a2 * dotNH );
		highp float v2 = dot( v, v );
		float w2 = a2 / v2;
		return RECIPROCAL_PI * a2 * pow2 ( w2 );
	}
#endif
#ifdef USE_CLEARCOAT
	vec3 BRDF_GGX_Clearcoat( const in vec3 lightDir, const in vec3 viewDir, const in vec3 normal, const in PhysicalMaterial material) {
		vec3 f0 = material.clearcoatF0;
		float f90 = material.clearcoatF90;
		float roughness = max( material.clearcoatRoughness, 0.045 );
		float alpha = pow2( roughness );
		vec3 halfDir = normalize( lightDir + viewDir );
		float dotNL = saturate( dot( normal, lightDir ) );
		float dotNV = saturate( dot( normal, viewDir ) );
		float dotNH = saturate( dot( normal, halfDir ) );
		float dotVH = saturate( dot( viewDir, halfDir ) );
		vec3 F = F_Schlick( f0, f90, dotVH );
		float V = V_GGX_SmithCorrelated( alpha, dotNL, dotNV );
		float D = D_GGX( alpha, dotNH );
		return F * ( V * D );
	}
#endif
vec3 BRDF_GGX( const in vec3 lightDir, const in vec3 viewDir, const in vec3 normal, const in PhysicalMaterial material ) {
	vec3 f0 = material.specularColorBlended;
	float f90 = material.specularF90;
	float roughness = max( material.roughness, 0.045 );
	float alpha = pow2( roughness );
	vec3 halfDir = normalize( lightDir + viewDir );
	float dotNL = saturate( dot( normal, lightDir ) );
	float dotNV = saturate( dot( normal, viewDir ) );
	float dotNH = saturate( dot( normal, halfDir ) );
	float dotVH = saturate( dot( viewDir, halfDir ) );
	vec3 F = F_Schlick( f0, f90, dotVH );
	#ifdef USE_IRIDESCENCE
		F = mix( F, material.iridescenceFresnel, material.iridescence );
	#endif
	#ifdef USE_ANISOTROPY
		float dotTL = dot( material.anisotropyT, lightDir );
		float dotTV = dot( material.anisotropyT, viewDir );
		float dotTH = dot( material.anisotropyT, halfDir );
		float dotBL = dot( material.anisotropyB, lightDir );
		float dotBV = dot( material.anisotropyB, viewDir );
		float dotBH = dot( material.anisotropyB, halfDir );
		float alphaT = max( material.alphaT, alpha );
		float V = V_GGX_SmithCorrelated_Anisotropic( alphaT, alpha, dotTV, dotBV, dotTL, dotBL, dotNV, dotNL );
		float D = D_GGX_Anisotropic( alphaT, alpha, dotNH, dotTH, dotBH );
	#else
		float V = V_GGX_SmithCorrelated( alpha, dotNL, dotNV );
		float D = D_GGX( alpha, dotNH );
	#endif
	return F * ( V * D );
}
vec2 LTC_Uv( const in vec3 N, const in vec3 V, const in float roughness ) {
	const float LUT_SIZE = 64.0;
	const float LUT_SCALE = ( LUT_SIZE - 1.0 ) / LUT_SIZE;
	const float LUT_BIAS = 0.5 / LUT_SIZE;
	float dotNV = saturate( dot( N, V ) );
	vec2 uv = vec2( roughness, sqrt( 1.0 - dotNV ) );
	uv = uv * LUT_SCALE + LUT_BIAS;
	return uv;
}
float LTC_ClippedSphereFormFactor( const in vec3 f ) {
	float l = length( f );
	return max( ( l * l + f.z ) / ( l + 1.0 ), 0.0 );
}
vec3 LTC_EdgeVectorFormFactor( const in vec3 v1, const in vec3 v2 ) {
	float x = dot( v1, v2 );
	float y = abs( x );
	float a = 0.8543985 + ( 0.4965155 + 0.0145206 * y ) * y;
	float b = 3.4175940 + ( 4.1616724 + y ) * y;
	float v = a / b;
	float theta_sintheta = ( x > 0.0 ) ? v : 0.5 * inversesqrt( max( 1.0 - x * x, 1e-7 ) ) - v;
	return cross( v1, v2 ) * theta_sintheta;
}
vec3 LTC_Evaluate( const in vec3 N, const in vec3 V, const in vec3 P, const in mat3 mInv, const in vec3 rectCoords[ 4 ] ) {
	vec3 v1 = rectCoords[ 1 ] - rectCoords[ 0 ];
	vec3 v2 = rectCoords[ 3 ] - rectCoords[ 0 ];
	vec3 lightNormal = cross( v1, v2 );
	if( dot( lightNormal, P - rectCoords[ 0 ] ) < 0.0 ) return vec3( 0.0 );
	vec3 T1, T2;
	T1 = normalize( V - N * dot( V, N ) );
	T2 = - cross( N, T1 );
	mat3 mat = mInv * transpose( mat3( T1, T2, N ) );
	vec3 coords[ 4 ];
	coords[ 0 ] = mat * ( rectCoords[ 0 ] - P );
	coords[ 1 ] = mat * ( rectCoords[ 1 ] - P );
	coords[ 2 ] = mat * ( rectCoords[ 2 ] - P );
	coords[ 3 ] = mat * ( rectCoords[ 3 ] - P );
	coords[ 0 ] = normalize( coords[ 0 ] );
	coords[ 1 ] = normalize( coords[ 1 ] );
	coords[ 2 ] = normalize( coords[ 2 ] );
	coords[ 3 ] = normalize( coords[ 3 ] );
	vec3 vectorFormFactor = vec3( 0.0 );
	vectorFormFactor += LTC_EdgeVectorFormFactor( coords[ 0 ], coords[ 1 ] );
	vectorFormFactor += LTC_EdgeVectorFormFactor( coords[ 1 ], coords[ 2 ] );
	vectorFormFactor += LTC_EdgeVectorFormFactor( coords[ 2 ], coords[ 3 ] );
	vectorFormFactor += LTC_EdgeVectorFormFactor( coords[ 3 ], coords[ 0 ] );
	float result = LTC_ClippedSphereFormFactor( vectorFormFactor );
	return vec3( result );
}
#if defined( USE_SHEEN )
float D_Charlie( float roughness, float dotNH ) {
	float alpha = pow2( roughness );
	float invAlpha = 1.0 / alpha;
	float cos2h = dotNH * dotNH;
	float sin2h = max( 1.0 - cos2h, 0.0078125 );
	return ( 2.0 + invAlpha ) * pow( sin2h, invAlpha * 0.5 ) / ( 2.0 * PI );
}
float V_Neubelt( float dotNV, float dotNL ) {
	return saturate( 1.0 / ( 4.0 * ( dotNL + dotNV - dotNL * dotNV ) ) );
}
vec3 BRDF_Sheen( const in vec3 lightDir, const in vec3 viewDir, const in vec3 normal, vec3 sheenColor, const in float sheenRoughness ) {
	vec3 halfDir = normalize( lightDir + viewDir );
	float dotNL = saturate( dot( normal, lightDir ) );
	float dotNV = saturate( dot( normal, viewDir ) );
	float dotNH = saturate( dot( normal, halfDir ) );
	float D = D_Charlie( sheenRoughness, dotNH );
	float V = V_Neubelt( dotNV, dotNL );
	return sheenColor * ( D * V );
}
#endif
float IBLSheenBRDF( const in vec3 normal, const in vec3 viewDir, const in float roughness ) {
	float dotNV = saturate( dot( normal, viewDir ) );
	float r2 = roughness * roughness;
	float rInv = 1.0 / ( roughness + 0.1 );
	float a = -1.9362 + 1.0678 * roughness + 0.4573 * r2 - 0.8469 * rInv;
	float b = -0.6014 + 0.5538 * roughness - 0.4670 * r2 - 0.1255 * rInv;
	float DG = exp( a * dotNV + b );
	return saturate( DG );
}
vec3 EnvironmentBRDF( const in vec3 normal, const in vec3 viewDir, const in vec3 specularColor, const in float specularF90, const in float roughness ) {
	float dotNV = saturate( dot( normal, viewDir ) );
	vec2 fab = textureLod( dfgLUT, vec2( roughness, dotNV ), 0.0 ).rg;
	return specularColor * fab.x + specularF90 * fab.y;
}
#ifdef USE_IRIDESCENCE
void computeMultiscatteringIridescence( const in vec2 fab, const in vec3 specularColor, const in float specularF90, const in float iridescence, const in vec3 iridescenceF0, inout vec3 singleScatter, inout vec3 multiScatter ) {
#else
void computeMultiscattering( const in vec2 fab, const in vec3 specularColor, const in float specularF90, inout vec3 singleScatter, inout vec3 multiScatter ) {
#endif
	#ifdef USE_IRIDESCENCE
		vec3 Fr = mix( specularColor, iridescenceF0, iridescence );
	#else
		vec3 Fr = specularColor;
	#endif
	vec3 FssEss = Fr * fab.x + specularF90 * fab.y;
	float Ess = fab.x + fab.y;
	float Ems = 1.0 - Ess;
	vec3 Favg = Fr + ( 1.0 - Fr ) * 0.047619;	vec3 Fms = FssEss * Favg / ( 1.0 - Ems * Favg );
	singleScatter += FssEss;
	multiScatter += Fms * Ems;
}
#if NUM_RECT_AREA_LIGHTS > 0
	void RE_Direct_RectArea_Physical( const in RectAreaLight rectAreaLight, const in vec3 geometryPosition, const in vec3 geometryNormal, const in vec3 geometryViewDir, const in vec3 geometryClearcoatNormal, const in PhysicalMaterial material, inout ReflectedLight reflectedLight ) {
		vec3 normal = geometryNormal;
		vec3 viewDir = geometryViewDir;
		vec3 position = geometryPosition;
		vec3 lightPos = rectAreaLight.position;
		vec3 halfWidth = rectAreaLight.halfWidth;
		vec3 halfHeight = rectAreaLight.halfHeight;
		vec3 lightColor = rectAreaLight.color;
		float roughness = material.roughness;
		vec3 rectCoords[ 4 ];
		rectCoords[ 0 ] = lightPos + halfWidth - halfHeight;		rectCoords[ 1 ] = lightPos - halfWidth - halfHeight;
		rectCoords[ 2 ] = lightPos - halfWidth + halfHeight;
		rectCoords[ 3 ] = lightPos + halfWidth + halfHeight;
		vec2 uv = LTC_Uv( normal, viewDir, roughness );
		vec4 t1 = textureLod( ltc_1, uv, 0.0 );
		vec4 t2 = textureLod( ltc_2, uv, 0.0 );
		mat3 mInv = mat3(
			vec3( t1.x, 0, t1.y ),
			vec3(    0, 1,    0 ),
			vec3( t1.z, 0, t1.w )
		);
		vec3 fresnel = ( material.specularColorBlended * t2.x + ( material.specularF90 - material.specularColorBlended ) * t2.y );
		reflectedLight.directSpecular += lightColor * fresnel * LTC_Evaluate( normal, viewDir, position, mInv, rectCoords );
		reflectedLight.directDiffuse += lightColor * material.diffuseContribution * LTC_Evaluate( normal, viewDir, position, mat3( 1.0 ), rectCoords );
		#ifdef USE_CLEARCOAT
			vec3 Ncc = geometryClearcoatNormal;
			vec2 uvClearcoat = LTC_Uv( Ncc, viewDir, material.clearcoatRoughness );
			vec4 t1Clearcoat = textureLod( ltc_1, uvClearcoat, 0.0 );
			vec4 t2Clearcoat = textureLod( ltc_2, uvClearcoat, 0.0 );
			mat3 mInvClearcoat = mat3(
				vec3( t1Clearcoat.x, 0, t1Clearcoat.y ),
				vec3(             0, 1,             0 ),
				vec3( t1Clearcoat.z, 0, t1Clearcoat.w )
			);
			vec3 fresnelClearcoat = material.clearcoatF0 * t2Clearcoat.x + ( material.clearcoatF90 - material.clearcoatF0 ) * t2Clearcoat.y;
			clearcoatSpecularDirect += lightColor * fresnelClearcoat * LTC_Evaluate( Ncc, viewDir, position, mInvClearcoat, rectCoords );
		#endif
	}
#endif
void RE_Direct_Physical( const in IncidentLight directLight, const in vec3 geometryPosition, const in vec3 geometryNormal, const in vec3 geometryViewDir, const in vec3 geometryClearcoatNormal, const in PhysicalMaterial material, inout ReflectedLight reflectedLight ) {
	float dotNL = saturate( dot( geometryNormal, directLight.direction ) );
	vec3 irradiance = dotNL * directLight.color;
	#ifdef USE_CLEARCOAT
		float dotNLcc = saturate( dot( geometryClearcoatNormal, directLight.direction ) );
		vec3 ccIrradiance = dotNLcc * directLight.color;
		clearcoatSpecularDirect += ccIrradiance * BRDF_GGX_Clearcoat( directLight.direction, geometryViewDir, geometryClearcoatNormal, material );
	#endif
	#ifdef USE_SHEEN
 
 		sheenSpecularDirect += irradiance * BRDF_Sheen( directLight.direction, geometryViewDir, geometryNormal, material.sheenColor, material.sheenRoughness );
 
 		float sheenAlbedoV = IBLSheenBRDF( geometryNormal, geometryViewDir, material.sheenRoughness );
 		float sheenAlbedoL = IBLSheenBRDF( geometryNormal, directLight.direction, material.sheenRoughness );
 
 		float sheenEnergyComp = 1.0 - max3( material.sheenColor ) * max( sheenAlbedoV, sheenAlbedoL );
 
 		irradiance *= sheenEnergyComp;
 
 	#endif
	vec3 specularBRDF = BRDF_GGX( directLight.direction, geometryViewDir, geometryNormal, material );
	#ifdef USE_RETROREFLECTION
		vec3 retroViewDir = reflect( - geometryViewDir, geometryNormal );
		vec3 retroSpecularBRDF = BRDF_GGX( directLight.direction, retroViewDir, geometryNormal, material );
		specularBRDF = mix( specularBRDF, retroSpecularBRDF, saturate( material.retroreflectivity ) );
	#endif
	reflectedLight.directSpecular += irradiance * specularBRDF * material.multiScatteringCompensation;
	vec3 halfDir = normalize( directLight.direction + geometryViewDir );
	float dotVH = saturate( dot( geometryViewDir, halfDir ) );
	vec3 F = F_Schlick( material.specularColor, material.specularF90, dotVH );
	#ifdef USE_RETROREFLECTION
		vec3 retroHalfDir = normalize( directLight.direction + retroViewDir );
		float dotRetroVH = saturate( dot( retroViewDir, retroHalfDir ) );
		vec3 retroF = F_Schlick( material.specularColor, material.specularF90, dotRetroVH );
		F = mix( F, retroF, saturate( material.retroreflectivity ) );
	#endif
	#ifdef USE_DIFFUSE_ROUGHNESS
		vec3 diffuseBRDF = BRDF_EON( directLight.direction, geometryViewDir, geometryNormal, material.diffuseColor, material.diffuseRoughness ) * ( 1.0 - material.metalness );
	#else
		vec3 diffuseBRDF = BRDF_Lambert( material.diffuseContribution );
	#endif
	reflectedLight.directDiffuse += irradiance * diffuseBRDF * ( 1.0 - F );
}
void RE_IndirectDiffuse_Physical( const in vec3 irradiance, const in vec3 geometryPosition, const in vec3 geometryNormal, const in vec3 geometryViewDir, const in vec3 geometryClearcoatNormal, const in PhysicalMaterial material, inout ReflectedLight reflectedLight ) {
	vec3 singleScattering = vec3( 0.0 );
	vec3 multiScattering = vec3( 0.0 );
	#ifdef USE_IRIDESCENCE
		computeMultiscatteringIridescence( material.dfg, material.specularColor, material.specularF90, material.iridescence, material.iridescenceF0Dielectric, singleScattering, multiScattering );
	#else
		computeMultiscattering( material.dfg, material.specularColor, material.specularF90, singleScattering, multiScattering );
	#endif
	#ifdef USE_DIFFUSE_ROUGHNESS
		float dotNV = saturate( dot( geometryNormal, geometryViewDir ) );
		vec3 diffuseAlbedo = EON_DirectionalAlbedo( material.diffuseColor, material.diffuseRoughness, dotNV ) * ( 1.0 - material.metalness );
		vec3 diffuse = irradiance * RECIPROCAL_PI * diffuseAlbedo * ( 1.0 - singleScattering - multiScattering );
	#else
		vec3 diffuse = irradiance * BRDF_Lambert( material.diffuseContribution ) * ( 1.0 - singleScattering - multiScattering );
	#endif
	#ifdef USE_SHEEN
		float sheenAlbedo = IBLSheenBRDF( geometryNormal, geometryViewDir, material.sheenRoughness );
		sheenSpecularIndirect += irradiance * material.sheenColor * sheenAlbedo * RECIPROCAL_PI;
		float sheenEnergyComp = 1.0 - max3( material.sheenColor ) * sheenAlbedo;
		diffuse *= sheenEnergyComp;
	#endif
	reflectedLight.indirectDiffuse += diffuse;
}
void RE_IndirectSpecular_Physical( const in vec3 radiance, const in vec3 clearcoatRadiance, const in vec3 geometryPosition, const in vec3 geometryNormal, const in vec3 geometryViewDir, const in vec3 geometryClearcoatNormal, const in PhysicalMaterial material, inout ReflectedLight reflectedLight) {
	#ifdef USE_CLEARCOAT
		clearcoatSpecularIndirect += clearcoatRadiance * EnvironmentBRDF( geometryClearcoatNormal, geometryViewDir, material.clearcoatF0, material.clearcoatF90, material.clearcoatRoughness );
	#endif
	vec3 singleScatteringDielectric = vec3( 0.0 );
	vec3 multiScatteringDielectric = vec3( 0.0 );
	vec3 singleScatteringMetallic = vec3( 0.0 );
	vec3 multiScatteringMetallic = vec3( 0.0 );
	#ifdef USE_IRIDESCENCE
		computeMultiscatteringIridescence( material.dfg, material.specularColor, material.specularF90, material.iridescence, material.iridescenceF0Dielectric, singleScatteringDielectric, multiScatteringDielectric );
		computeMultiscatteringIridescence( material.dfg, material.diffuseColor, material.specularF90, material.iridescence, material.iridescenceF0Metallic, singleScatteringMetallic, multiScatteringMetallic );
	#else
		computeMultiscattering( material.dfg, material.specularColor, material.specularF90, singleScatteringDielectric, multiScatteringDielectric );
		computeMultiscattering( material.dfg, material.diffuseColor, material.specularF90, singleScatteringMetallic, multiScatteringMetallic );
	#endif
	vec3 singleScattering = mix( singleScatteringDielectric, singleScatteringMetallic, material.metalness );
	vec3 multiScattering = mix( multiScatteringDielectric, multiScatteringMetallic, material.metalness );
	vec3 indirectSpecular = radiance * ( singleScattering + multiScattering );
	#ifdef USE_SHEEN
		float sheenAlbedo = IBLSheenBRDF( geometryNormal, geometryViewDir, material.sheenRoughness );
		float sheenEnergyComp = 1.0 - max3( material.sheenColor ) * sheenAlbedo;
		indirectSpecular *= sheenEnergyComp;
	#endif
	reflectedLight.indirectSpecular += indirectSpecular;
}
#define RE_Direct				RE_Direct_Physical
#define RE_Direct_RectArea		RE_Direct_RectArea_Physical
#define RE_IndirectDiffuse		RE_IndirectDiffuse_Physical
#define RE_IndirectSpecular		RE_IndirectSpecular_Physical
float computeSpecularOcclusion( const in float dotNV, const in float ambientOcclusion, const in float roughness ) {
	return saturate( pow( dotNV + ambientOcclusion, exp2( - 16.0 * roughness - 1.0 ) ) - 1.0 + ambientOcclusion );
}
vec3 computeMultiBounceOcclusion( const in float visibility, const in vec3 albedo ) {
	vec3 a = 2.0404 * albedo - 0.3324;
	vec3 b = - 4.7951 * albedo + 0.6417;
	vec3 c = 2.7552 * albedo + 0.6903;
	return max( vec3( visibility ), ( ( visibility * a + b ) * visibility + c ) * visibility );
}`,Oy=`
vec3 geometryPosition = - vViewPosition;
vec3 geometryNormal = normal;
vec3 geometryViewDir = ( isOrthographic ) ? vec3( 0, 0, 1 ) : normalize( vViewPosition );
vec3 geometryClearcoatNormal = vec3( 0.0 );
#ifdef USE_CLEARCOAT
	geometryClearcoatNormal = clearcoatNormal;
#endif
#ifdef USE_IRIDESCENCE
	float dotNVi = saturate( dot( normal, geometryViewDir ) );
	if ( material.iridescenceThickness == 0.0 ) {
		material.iridescence = 0.0;
	} else {
		material.iridescence = saturate( material.iridescence );
	}
	if ( material.iridescence > 0.0 ) {
		vec3 iridescenceFresnelDielectric = evalIridescence( 1.0, material.iridescenceIOR, dotNVi, material.iridescenceThickness, material.specularColor );
		vec3 iridescenceFresnelMetallic = evalIridescence( 1.0, material.iridescenceIOR, dotNVi, material.iridescenceThickness, material.diffuseColor );
		material.iridescenceFresnel = mix( iridescenceFresnelDielectric, iridescenceFresnelMetallic, material.metalness );
		material.iridescenceF0Dielectric = Schlick_to_F0( iridescenceFresnelDielectric, 1.0, dotNVi );
		material.iridescenceF0Metallic = Schlick_to_F0( iridescenceFresnelMetallic, 1.0, dotNVi );
	}
#endif
#ifdef STANDARD
	float dotNVms = saturate( dot( geometryNormal, geometryViewDir ) );
	material.dfg = textureLod( dfgLUT, vec2( material.roughness, dotNVms ), 0.0 ).rg;
	#if ( NUM_SUN_LIGHTS > 0 || NUM_DIR_LIGHTS > 0 || NUM_POINT_LIGHTS > 0 || NUM_SPOT_LIGHTS > 0 )
		float EssMs = material.dfg.x + material.dfg.y;
		material.multiScatteringCompensation = 1.0 + material.specularColorBlended * ( 1.0 / EssMs - 1.0 );
	#endif
#endif
IncidentLight directLight;
#if ( NUM_POINT_LIGHTS > 0 ) && defined( RE_Direct )
	PointLight pointLight;
	#if defined( USE_SHADOWMAP ) && NUM_POINT_LIGHT_SHADOWS > 0
	PointLightShadow pointLightShadow;
	#endif
	#pragma unroll_loop_start
	for ( int i = 0; i < NUM_POINT_LIGHTS; i ++ ) {
		pointLight = pointLights[ i ];
		getPointLightInfo( pointLight, geometryPosition, directLight );
		#if defined( USE_SHADOWMAP ) && ( UNROLLED_LOOP_INDEX < NUM_POINT_LIGHT_SHADOWS ) && ( defined( SHADOWMAP_TYPE_PCF ) || defined( SHADOWMAP_TYPE_BASIC ) )
		pointLightShadow = pointLightShadows[ i ];
		directLight.color *= ( directLight.visible && receiveShadow ) ? getPointShadow( pointShadowMap[ i ], pointLightShadow.shadowMapSize, pointLightShadow.shadowIntensity, pointLightShadow.shadowBias, pointLightShadow.shadowRadius, vPointShadowCoord[ i ], pointLightShadow.shadowCameraNear, pointLightShadow.shadowCameraFar ) : 1.0;
		#endif
		RE_Direct( directLight, geometryPosition, geometryNormal, geometryViewDir, geometryClearcoatNormal, material, reflectedLight );
	}
	#pragma unroll_loop_end
#endif
#if ( NUM_SPOT_LIGHTS > 0 ) && defined( RE_Direct )
	SpotLight spotLight;
	vec4 spotColor;
	vec3 spotLightCoord;
	bool inSpotLightMap;
	#if defined( USE_SHADOWMAP ) && NUM_SPOT_LIGHT_SHADOWS > 0
	SpotLightShadow spotLightShadow;
	#endif
	#pragma unroll_loop_start
	for ( int i = 0; i < NUM_SPOT_LIGHTS; i ++ ) {
		spotLight = spotLights[ i ];
		getSpotLightInfo( spotLight, geometryPosition, directLight );
		#if ( UNROLLED_LOOP_INDEX < NUM_SPOT_LIGHT_SHADOWS_WITH_MAPS )
		#define SPOT_LIGHT_MAP_INDEX UNROLLED_LOOP_INDEX
		#elif ( UNROLLED_LOOP_INDEX < NUM_SPOT_LIGHT_SHADOWS )
		#define SPOT_LIGHT_MAP_INDEX NUM_SPOT_LIGHT_MAPS
		#else
		#define SPOT_LIGHT_MAP_INDEX ( UNROLLED_LOOP_INDEX - NUM_SPOT_LIGHT_SHADOWS + NUM_SPOT_LIGHT_SHADOWS_WITH_MAPS )
		#endif
		#if ( SPOT_LIGHT_MAP_INDEX < NUM_SPOT_LIGHT_MAPS )
			spotLightCoord = vSpotLightCoord[ i ].xyz / vSpotLightCoord[ i ].w;
			inSpotLightMap = all( lessThan( abs( spotLightCoord * 2. - 1. ), vec3( 1.0 ) ) );
			spotColor = texture2D( spotLightMap[ SPOT_LIGHT_MAP_INDEX ], spotLightCoord.xy );
			directLight.color = inSpotLightMap ? directLight.color * spotColor.rgb : directLight.color;
		#endif
		#undef SPOT_LIGHT_MAP_INDEX
		#if defined( USE_SHADOWMAP ) && ( UNROLLED_LOOP_INDEX < NUM_SPOT_LIGHT_SHADOWS )
		spotLightShadow = spotLightShadows[ i ];
		directLight.color *= ( directLight.visible && receiveShadow ) ? getShadow( spotShadowMap[ i ], spotLightShadow.shadowMapSize, spotLightShadow.shadowIntensity, spotLightShadow.shadowBias, spotLightShadow.shadowRadius, vSpotLightCoord[ i ] ) : 1.0;
		#endif
		RE_Direct( directLight, geometryPosition, geometryNormal, geometryViewDir, geometryClearcoatNormal, material, reflectedLight );
	}
	#pragma unroll_loop_end
#endif
#if ( NUM_SUN_LIGHTS > 0 ) && defined( RE_Direct )
	SunLight sunLight;
	#if defined( USE_SHADOWMAP ) && NUM_SUN_LIGHT_SHADOWS > 0
	SunLightShadow sunLightShadow;
	#endif
	#pragma unroll_loop_start
	for ( int i = 0; i < NUM_SUN_LIGHTS; i ++ ) {
		sunLight = sunLights[ i ];
		getSunLightInfo( sunLight, directLight );
		#if defined( USE_SHADOWMAP ) && ( UNROLLED_LOOP_INDEX < NUM_SUN_LIGHT_SHADOWS )
		sunLightShadow = sunLightShadows[ i ];
		directLight.color *= ( directLight.visible && receiveShadow ) ? getSunShadow( sunShadowMap[ i ], sunLightShadow, UNROLLED_LOOP_INDEX ) : 1.0;
		#endif
		RE_Direct( directLight, geometryPosition, geometryNormal, geometryViewDir, geometryClearcoatNormal, material, reflectedLight );
	}
	#pragma unroll_loop_end
#endif
#if ( NUM_DIR_LIGHTS > 0 ) && defined( RE_Direct )
	DirectionalLight directionalLight;
	#if defined( USE_SHADOWMAP ) && NUM_DIR_LIGHT_SHADOWS > 0
	DirectionalLightShadow directionalLightShadow;
	#endif
	#pragma unroll_loop_start
	for ( int i = 0; i < NUM_DIR_LIGHTS; i ++ ) {
		directionalLight = directionalLights[ i ];
		getDirectionalLightInfo( directionalLight, directLight );
		#if defined( USE_SHADOWMAP ) && ( UNROLLED_LOOP_INDEX < NUM_DIR_LIGHT_SHADOWS )
		directionalLightShadow = directionalLightShadows[ i ];
		directLight.color *= ( directLight.visible && receiveShadow ) ? getShadow( directionalShadowMap[ i ], directionalLightShadow.shadowMapSize, directionalLightShadow.shadowIntensity, directionalLightShadow.shadowBias, directionalLightShadow.shadowRadius, vDirectionalShadowCoord[ i ] ) : 1.0;
		#endif
		RE_Direct( directLight, geometryPosition, geometryNormal, geometryViewDir, geometryClearcoatNormal, material, reflectedLight );
	}
	#pragma unroll_loop_end
#endif
#if ( NUM_RECT_AREA_LIGHTS > 0 ) && defined( RE_Direct_RectArea )
	RectAreaLight rectAreaLight;
	#pragma unroll_loop_start
	for ( int i = 0; i < NUM_RECT_AREA_LIGHTS; i ++ ) {
		rectAreaLight = rectAreaLights[ i ];
		RE_Direct_RectArea( rectAreaLight, geometryPosition, geometryNormal, geometryViewDir, geometryClearcoatNormal, material, reflectedLight );
	}
	#pragma unroll_loop_end
#endif
#if defined( RE_IndirectDiffuse )
	vec3 irradiance = getAmbientLightIrradiance( ambientLightColor );
	#if ( NUM_HEMI_LIGHTS > 0 )
		#pragma unroll_loop_start
		for ( int i = 0; i < NUM_HEMI_LIGHTS; i ++ ) {
			irradiance += getHemisphereLightIrradiance( hemisphereLights[ i ], geometryNormal );
		}
		#pragma unroll_loop_end
	#endif
	#if NUM_LIGHT_PROBE_GRIDS > 0
		vec3 probeWorldPos = ( ( vec4( geometryPosition, 1.0 ) - viewMatrix[ 3 ] ) * viewMatrix ).xyz;
		vec3 probeWorldNormal = transformNormalByInverseViewMatrix( geometryNormal, viewMatrix );
		int probeGrid = - 1;
		#pragma unroll_loop_start
		for ( int i = 0; i < NUM_LIGHT_PROBE_GRIDS; i ++ ) {
			if ( isInsideLightProbeGrid( probeWorldPos, probeWorldNormal, probesMin[ i ], probesMax[ i ], probesResolution[ i ] ) ) probeGrid = UNROLLED_LOOP_INDEX;
		}
		#pragma unroll_loop_end
		#pragma unroll_loop_start
		for ( int i = 0; i < NUM_LIGHT_PROBE_GRIDS; i ++ ) {
			if ( probeGrid == UNROLLED_LOOP_INDEX ) irradiance += getLightProbeGridIrradiance( probesSH[ i ], probesMin[ i ], probesMax[ i ], probesResolution[ i ], probeWorldPos, probeWorldNormal ) * probesIntensity[ i ];
		}
		#pragma unroll_loop_end
	#endif
#endif
#if defined( RE_IndirectSpecular )
	#ifdef USE_ANISOTROPY
		vec3 radianceNormal = getAnisotropyBentNormal( geometryViewDir, geometryNormal, material.roughness, material.anisotropyB, material.anisotropy );
	#else
		vec3 radianceNormal = geometryNormal;
	#endif
	vec3 radiance = getIndirectLightRadiance( reflect( - geometryViewDir, radianceNormal ), radianceNormal, material.roughness );
	#ifdef USE_RETROREFLECTION
		radiance = mix( radiance, getIndirectLightRadiance( geometryViewDir, radianceNormal, material.roughness ), saturate( material.retroreflectivity ) );
	#endif
	vec3 clearcoatRadiance = vec3( 0.0 );
	#ifdef USE_CLEARCOAT
		clearcoatRadiance += getIndirectLightRadiance( reflect( - geometryViewDir, geometryClearcoatNormal ), geometryClearcoatNormal, material.clearcoatRoughness );
	#endif
#endif`,By=`#if defined( RE_IndirectDiffuse )
	#ifdef USE_LIGHTMAP
		vec4 lightMapTexel = texture2D( lightMap, vLightMapUv );
		vec3 lightMapIrradiance = lightMapTexel.rgb * lightMapIntensity;
		irradiance += lightMapIrradiance;
	#endif
	#if defined( USE_ENVMAP ) && defined( ENVMAP_TYPE_PMREM )
		#if defined( STANDARD ) || defined( LAMBERT ) || defined( PHONG )
			irradiance += getIBLIrradiance( geometryNormal );
		#endif
	#endif
#endif
#if defined( USE_ENVMAP ) && defined( RE_IndirectSpecular )
	#ifdef USE_ANISOTROPY
		vec3 iblRadiance = getIBLAnisotropyRadiance( geometryViewDir, geometryNormal, material.roughness, material.anisotropyB, material.anisotropy );
	#else
		vec3 iblRadiance = getIBLRadiance( geometryViewDir, geometryNormal, material.roughness );
	#endif
	#ifdef USE_RETROREFLECTION
		#ifdef USE_ANISOTROPY
			vec3 retroIBLRadiance = getIBLAnisotropyRetroRadiance( geometryViewDir, geometryNormal, material.roughness, material.anisotropyB, material.anisotropy );
		#else
			vec3 retroIBLRadiance = getIBLRetroRadiance( geometryViewDir, geometryNormal, material.roughness );
		#endif
		iblRadiance = mix( iblRadiance, retroIBLRadiance, saturate( material.retroreflectivity ) );
	#endif
	radiance += iblRadiance;
	#ifdef USE_CLEARCOAT
		clearcoatRadiance += getIBLRadiance( geometryViewDir, geometryClearcoatNormal, material.clearcoatRoughness );
	#endif
#endif`,ky=`#if defined( RE_IndirectDiffuse )
	RE_IndirectDiffuse( irradiance, geometryPosition, geometryNormal, geometryViewDir, geometryClearcoatNormal, material, reflectedLight );
#endif
#if defined( RE_IndirectSpecular )
	RE_IndirectSpecular( radiance, clearcoatRadiance, geometryPosition, geometryNormal, geometryViewDir, geometryClearcoatNormal, material, reflectedLight );
#endif`,zy=`#if NUM_LIGHT_PROBE_GRIDS > 0
uniform highp sampler3D probesSH[ NUM_LIGHT_PROBE_GRIDS ];
uniform vec3 probesMin[ NUM_LIGHT_PROBE_GRIDS ];
uniform vec3 probesMax[ NUM_LIGHT_PROBE_GRIDS ];
uniform vec3 probesResolution[ NUM_LIGHT_PROBE_GRIDS ];
uniform float probesIntensity[ NUM_LIGHT_PROBE_GRIDS ];
bool isInsideLightProbeGrid( vec3 worldPos, vec3 worldNormal, vec3 probesMin, vec3 probesMax, vec3 probesResolution ) {
	vec3 spacing = ( probesMax - probesMin ) / probesResolution;
	vec3 samplePos = worldPos + worldNormal * spacing * 0.5 * step( 1.5, probesResolution );
	vec3 margin = spacing * 0.01;
	return all( greaterThanEqual( samplePos, probesMin - margin ) ) && all( lessThanEqual( samplePos, probesMax + margin ) );
}
vec3 getLightProbeGridIrradiance( highp sampler3D probesSH, vec3 probesMin, vec3 probesMax, vec3 probesResolution, vec3 worldPos, vec3 worldNormal ) {
	vec3 res = probesResolution;
	vec3 gridRange = probesMax - probesMin;
	vec3 probeSpacing = gridRange / res;
	vec3 samplePos = worldPos + worldNormal * probeSpacing * 0.5;
	vec3 uvw = clamp( ( samplePos - probesMin ) / gridRange, 0.5 / res, 1.0 - 0.5 / res );
	float nz          = res.z;
	float paddedSlices = nz + 2.0;
	float atlasDepth  = 7.0 * paddedSlices;
	float uvZBase     = uvw.z * nz + 1.0;
	vec4 s0 = textureLod( probesSH, vec3( uvw.xy, ( uvZBase                       ) / atlasDepth ), 0.0 );
	vec4 s1 = textureLod( probesSH, vec3( uvw.xy, ( uvZBase +       paddedSlices   ) / atlasDepth ), 0.0 );
	vec4 s2 = textureLod( probesSH, vec3( uvw.xy, ( uvZBase + 2.0 * paddedSlices   ) / atlasDepth ), 0.0 );
	vec4 s3 = textureLod( probesSH, vec3( uvw.xy, ( uvZBase + 3.0 * paddedSlices   ) / atlasDepth ), 0.0 );
	vec4 s4 = textureLod( probesSH, vec3( uvw.xy, ( uvZBase + 4.0 * paddedSlices   ) / atlasDepth ), 0.0 );
	vec4 s5 = textureLod( probesSH, vec3( uvw.xy, ( uvZBase + 5.0 * paddedSlices   ) / atlasDepth ), 0.0 );
	vec4 s6 = textureLod( probesSH, vec3( uvw.xy, ( uvZBase + 6.0 * paddedSlices   ) / atlasDepth ), 0.0 );
	vec3 c0 = s0.xyz;
	vec3 c1 = vec3( s0.w, s1.xy );
	vec3 c2 = vec3( s1.zw, s2.x );
	vec3 c3 = s2.yzw;
	vec3 c4 = s3.xyz;
	vec3 c5 = vec3( s3.w, s4.xy );
	vec3 c6 = vec3( s4.zw, s5.x );
	vec3 c7 = s5.yzw;
	vec3 c8 = s6.xyz;
	float x = worldNormal.x, y = worldNormal.y, z = worldNormal.z;
	vec3 result = c0 * 0.886227;
	result += c1 * 2.0 * 0.511664 * y;
	result += c2 * 2.0 * 0.511664 * z;
	result += c3 * 2.0 * 0.511664 * x;
	result += c4 * 2.0 * 0.429043 * x * y;
	result += c5 * 2.0 * 0.429043 * y * z;
	result += c6 * ( 0.743125 * z * z - 0.247708 );
	result += c7 * 2.0 * 0.429043 * x * z;
	result += c8 * 0.429043 * ( x * x - y * y );
	return max( result, vec3( 0.0 ) );
}
#endif`,Vy=`#if defined( USE_LOGARITHMIC_DEPTH_BUFFER )
	gl_FragDepth = vIsPerspective == 0.0 ? gl_FragCoord.z : log2( vFragDepth ) * logDepthBufFC * 0.5;
#endif`,Gy=`#if defined( USE_LOGARITHMIC_DEPTH_BUFFER )
	uniform float logDepthBufFC;
	varying float vFragDepth;
	varying float vIsPerspective;
#endif`,Hy=`#ifdef USE_LOGARITHMIC_DEPTH_BUFFER
	varying float vFragDepth;
	varying float vIsPerspective;
#endif`,Wy=`#ifdef USE_LOGARITHMIC_DEPTH_BUFFER
	vFragDepth = 1.0 + gl_Position.w;
	vIsPerspective = float( isPerspectiveMatrix( projectionMatrix ) );
#endif`,Xy=`#ifdef USE_MAP
	vec4 sampledDiffuseColor = texture2D( map, vMapUv );
	#ifdef DECODE_VIDEO_TEXTURE
		sampledDiffuseColor = sRGBTransferEOTF( sampledDiffuseColor );
	#endif
	diffuseColor *= sampledDiffuseColor;
#endif`,Yy=`#ifdef USE_MAP
	uniform sampler2D map;
#endif`,qy=`#if defined( USE_MAP ) || defined( USE_ALPHAMAP )
	#if defined( USE_POINTS_UV )
		vec2 uv = vUv;
	#else
		vec2 uv = ( uvTransform * vec3( gl_PointCoord.x, 1.0 - gl_PointCoord.y, 1 ) ).xy;
	#endif
#endif
#ifdef USE_MAP
	diffuseColor *= texture2D( map, uv );
#endif
#ifdef USE_ALPHAMAP
	diffuseColor.a *= texture2D( alphaMap, uv ).g;
#endif`,$y=`#if defined( USE_POINTS_UV )
	varying vec2 vUv;
#else
	#if defined( USE_MAP ) || defined( USE_ALPHAMAP )
		uniform mat3 uvTransform;
	#endif
#endif
#ifdef USE_MAP
	uniform sampler2D map;
#endif
#ifdef USE_ALPHAMAP
	uniform sampler2D alphaMap;
#endif`,Zy=`float metalnessFactor = metalness;
#ifdef USE_METALNESSMAP
	vec4 texelMetalness = texture2D( metalnessMap, vMetalnessMapUv );
	metalnessFactor *= texelMetalness.b;
#endif`,jy=`#ifdef USE_METALNESSMAP
	uniform sampler2D metalnessMap;
#endif`,Jy=`#ifdef USE_INSTANCING_MORPH
	float morphTargetInfluences[ MORPHTARGETS_COUNT ];
	float morphTargetBaseInfluence = texelFetch( morphTexture, ivec2( 0, gl_InstanceID ), 0 ).r;
	for ( int i = 0; i < MORPHTARGETS_COUNT; i ++ ) {
		morphTargetInfluences[i] =  texelFetch( morphTexture, ivec2( i + 1, gl_InstanceID ), 0 ).r;
	}
#endif`,Ky=`#if defined( USE_MORPHCOLORS )
	#if defined( USE_COLOR_ALPHA )
		vColor *= morphTargetBaseInfluence;
	#elif defined( USE_COLOR )
		vColor.rgb *= morphTargetBaseInfluence;
	#endif
	for ( int i = 0; i < MORPHTARGETS_COUNT; i ++ ) {
		#if defined( USE_COLOR_ALPHA )
			if ( morphTargetInfluences[ i ] != 0.0 ) vColor += getMorph( gl_VertexID, i, 2 ) * morphTargetInfluences[ i ];
		#elif defined( USE_COLOR )
			if ( morphTargetInfluences[ i ] != 0.0 ) vColor.rgb += getMorph( gl_VertexID, i, 2 ).rgb * morphTargetInfluences[ i ];
		#endif
	}
#endif`,Qy=`#ifdef USE_MORPHNORMALS
	objectNormal *= morphTargetBaseInfluence;
	for ( int i = 0; i < MORPHTARGETS_COUNT; i ++ ) {
		if ( morphTargetInfluences[ i ] != 0.0 ) objectNormal += getMorph( gl_VertexID, i, 1 ).xyz * morphTargetInfluences[ i ];
	}
#endif`,e_=`#ifdef USE_MORPHTARGETS
	#ifndef USE_INSTANCING_MORPH
		uniform float morphTargetBaseInfluence;
		uniform float morphTargetInfluences[ MORPHTARGETS_COUNT ];
	#endif
	uniform sampler2DArray morphTargetsTexture;
	uniform ivec2 morphTargetsTextureSize;
	vec4 getMorph( const in int vertexIndex, const in int morphTargetIndex, const in int offset ) {
		int texelIndex = vertexIndex * MORPHTARGETS_TEXTURE_STRIDE + offset;
		int y = texelIndex / morphTargetsTextureSize.x;
		int x = texelIndex - y * morphTargetsTextureSize.x;
		ivec3 morphUV = ivec3( x, y, morphTargetIndex );
		return texelFetch( morphTargetsTexture, morphUV, 0 );
	}
#endif`,t_=`#ifdef USE_MORPHTARGETS
	transformed *= morphTargetBaseInfluence;
	for ( int i = 0; i < MORPHTARGETS_COUNT; i ++ ) {
		if ( morphTargetInfluences[ i ] != 0.0 ) transformed += getMorph( gl_VertexID, i, 0 ).xyz * morphTargetInfluences[ i ];
	}
#endif`,n_=`float faceDirection = gl_FrontFacing ? 1.0 : - 1.0;
#ifdef FLAT_SHADED
	vec3 fdx = dFdx( vViewPosition );
	vec3 fdy = dFdy( vViewPosition );
	vec3 normal = normalize( cross( fdx, fdy ) );
#else
	vec3 normal = normalize( vNormal );
	#ifdef DOUBLE_SIDED
		normal *= faceDirection;
	#endif
#endif
#if defined( USE_NORMALMAP_TANGENTSPACE ) || defined( USE_CLEARCOAT_NORMALMAP ) || defined( USE_ANISOTROPY )
	#ifdef USE_TANGENT
		mat3 tbn = mat3( normalize( vTangent ), normalize( vBitangent ), normal );
	#else
		mat3 tbn = getTangentFrame( - vViewPosition, normal,
		#if defined( USE_NORMALMAP )
			vNormalMapUv
		#elif defined( USE_CLEARCOAT_NORMALMAP )
			vClearcoatNormalMapUv
		#else
			vUv
		#endif
		);
	#endif
	#ifdef DOUBLE_SIDED
		tbn[0] *= faceDirection;
		tbn[1] *= faceDirection;
	#endif
#endif
#ifdef USE_CLEARCOAT_NORMALMAP
	#ifdef USE_TANGENT
		mat3 tbn2 = mat3( normalize( vTangent ), normalize( vBitangent ), normal );
	#else
		mat3 tbn2 = getTangentFrame( - vViewPosition, normal, vClearcoatNormalMapUv );
	#endif
	#ifdef DOUBLE_SIDED
		tbn2[0] *= faceDirection;
		tbn2[1] *= faceDirection;
	#endif
#endif
vec3 nonPerturbedNormal = normal;`,i_=`#ifdef USE_NORMALMAP_OBJECTSPACE
	normal = texture2D( normalMap, vNormalMapUv ).xyz * 2.0 - 1.0;
	#ifdef FLIP_SIDED
		normal = - normal;
	#endif
	#ifdef DOUBLE_SIDED
		normal = normal * faceDirection;
	#endif
	normal = normalize( normalMatrix * normal );
#elif defined( USE_NORMALMAP_TANGENTSPACE )
	vec3 mapN = texture2D( normalMap, vNormalMapUv ).xyz * 2.0 - 1.0;
	#if defined( USE_PACKED_NORMALMAP )
		mapN = vec3( mapN.xy, sqrt( saturate( 1.0 - dot( mapN.xy, mapN.xy ) ) ) );
	#endif
	mapN.xy *= normalScale;
	normal = normalize( tbn * mapN );
#elif defined( USE_BUMPMAP )
	normal = perturbNormalArb( - vViewPosition, normal, dHdxy_fwd(), faceDirection );
#endif`,s_=`#ifndef FLAT_SHADED
	varying vec3 vNormal;
	#ifdef USE_TANGENT
		varying vec3 vTangent;
		varying vec3 vBitangent;
	#endif
#endif`,r_=`#ifndef FLAT_SHADED
	varying vec3 vNormal;
	#ifdef USE_TANGENT
		varying vec3 vTangent;
		varying vec3 vBitangent;
	#endif
#endif`,o_=`#ifndef FLAT_SHADED
	vNormal = normalize( transformedNormal );
	#ifdef USE_TANGENT
		vTangent = normalize( transformedTangent );
		vBitangent = normalize( cross( vNormal, vTangent ) * tangent.w );
		#ifdef FLIP_SIDED
			vBitangent = - vBitangent;
		#endif
	#endif
#endif`,a_=`#ifdef USE_NORMALMAP
	uniform sampler2D normalMap;
	uniform vec2 normalScale;
#endif
#ifdef USE_NORMALMAP_OBJECTSPACE
	uniform mat3 normalMatrix;
#endif
#if ! defined ( USE_TANGENT ) && ( defined ( USE_NORMALMAP_TANGENTSPACE ) || defined ( USE_CLEARCOAT_NORMALMAP ) || defined( USE_ANISOTROPY ) )
	mat3 getTangentFrame( vec3 eye_pos, vec3 surf_norm, vec2 uv ) {
		vec3 q0 = dFdx( eye_pos.xyz );
		vec3 q1 = dFdy( eye_pos.xyz );
		vec2 st0 = dFdx( uv.st );
		vec2 st1 = dFdy( uv.st );
		vec3 N = surf_norm;
		vec3 q1perp = cross( q1, N );
		vec3 q0perp = cross( N, q0 );
		vec3 T = q1perp * st0.x + q0perp * st1.x;
		vec3 B = q1perp * st0.y + q0perp * st1.y;
		float det = max( dot( T, T ), dot( B, B ) );
		float scale = ( det == 0.0 ) ? 0.0 : inversesqrt( det );
		return mat3( T * scale, B * scale, N );
	}
#endif`,l_=`#ifdef USE_CLEARCOAT
	vec3 clearcoatNormal = nonPerturbedNormal;
#endif`,c_=`#ifdef USE_CLEARCOAT_NORMALMAP
	vec3 clearcoatMapN = texture2D( clearcoatNormalMap, vClearcoatNormalMapUv ).xyz * 2.0 - 1.0;
	clearcoatMapN.xy *= clearcoatNormalScale;
	clearcoatNormal = normalize( tbn2 * clearcoatMapN );
#endif`,h_=`#ifdef USE_CLEARCOATMAP
	uniform sampler2D clearcoatMap;
#endif
#ifdef USE_CLEARCOAT_NORMALMAP
	uniform sampler2D clearcoatNormalMap;
	uniform vec2 clearcoatNormalScale;
#endif
#ifdef USE_CLEARCOAT_ROUGHNESSMAP
	uniform sampler2D clearcoatRoughnessMap;
#endif`,u_=`#ifdef USE_IRIDESCENCEMAP
	uniform sampler2D iridescenceMap;
#endif
#ifdef USE_IRIDESCENCE_THICKNESSMAP
	uniform sampler2D iridescenceThicknessMap;
#endif`,d_=`#ifdef OPAQUE
diffuseColor.a = 1.0;
#endif
#ifdef USE_TRANSMISSION
diffuseColor.a *= material.transmissionAlpha;
#endif
gl_FragColor = vec4( outgoingLight, diffuseColor.a );`,f_=`vec3 packNormalToRGB( const in vec3 normal ) {
	return normalize( normal ) * 0.5 + 0.5;
}
vec3 unpackRGBToNormal( const in vec3 rgb ) {
	return 2.0 * rgb.xyz - 1.0;
}
const float PackUpscale = 256. / 255.;const float UnpackDownscale = 255. / 256.;const float ShiftRight8 = 1. / 256.;
const float Inv255 = 1. / 255.;
const vec4 PackFactors = vec4( 1.0, 256.0, 256.0 * 256.0, 256.0 * 256.0 * 256.0 );
const vec2 UnpackFactors2 = vec2( UnpackDownscale, 1.0 / PackFactors.g );
const vec3 UnpackFactors3 = vec3( UnpackDownscale / PackFactors.rg, 1.0 / PackFactors.b );
const vec4 UnpackFactors4 = vec4( UnpackDownscale / PackFactors.rgb, 1.0 / PackFactors.a );
vec4 packDepthToRGBA( const in float v ) {
	if( v <= 0.0 )
		return vec4( 0., 0., 0., 0. );
	if( v >= 1.0 )
		return vec4( 1., 1., 1., 1. );
	float vuf;
	float af = modf( v * PackFactors.a, vuf );
	float bf = modf( vuf * ShiftRight8, vuf );
	float gf = modf( vuf * ShiftRight8, vuf );
	return vec4( vuf * Inv255, gf * PackUpscale, bf * PackUpscale, af );
}
vec3 packDepthToRGB( const in float v ) {
	if( v <= 0.0 )
		return vec3( 0., 0., 0. );
	if( v >= 1.0 )
		return vec3( 1., 1., 1. );
	float vuf;
	float bf = modf( v * PackFactors.b, vuf );
	float gf = modf( vuf * ShiftRight8, vuf );
	return vec3( vuf * Inv255, gf * PackUpscale, bf );
}
vec2 packDepthToRG( const in float v ) {
	if( v <= 0.0 )
		return vec2( 0., 0. );
	if( v >= 1.0 )
		return vec2( 1., 1. );
	float vuf;
	float gf = modf( v * 256., vuf );
	return vec2( vuf * Inv255, gf );
}
float unpackRGBAToDepth( const in vec4 v ) {
	return dot( v, UnpackFactors4 );
}
float unpackRGBToDepth( const in vec3 v ) {
	return dot( v, UnpackFactors3 );
}
float unpackRGToDepth( const in vec2 v ) {
	return v.r * UnpackFactors2.r + v.g * UnpackFactors2.g;
}
vec4 pack2HalfToRGBA( const in vec2 v ) {
	vec4 r = vec4( v.x, fract( v.x * 255.0 ), v.y, fract( v.y * 255.0 ) );
	return vec4( r.x - r.y / 255.0, r.y, r.z - r.w / 255.0, r.w );
}
vec2 unpackRGBATo2Half( const in vec4 v ) {
	return vec2( v.x + ( v.y / 255.0 ), v.z + ( v.w / 255.0 ) );
}
float viewZToOrthographicDepth( const in float viewZ, const in float near, const in float far ) {
	return ( viewZ + near ) / ( near - far );
}
float orthographicDepthToViewZ( const in float depth, const in float near, const in float far ) {
	#ifdef USE_REVERSED_DEPTH_BUFFER
	
		return depth * ( far - near ) - far;
	#else
		return depth * ( near - far ) - near;
	#endif
}
float viewZToPerspectiveDepth( const in float viewZ, const in float near, const in float far ) {
	return ( ( near + viewZ ) * far ) / ( ( far - near ) * viewZ );
}
float perspectiveDepthToViewZ( const in float depth, const in float near, const in float far ) {
	
	#ifdef USE_REVERSED_DEPTH_BUFFER
		return ( near * far ) / ( ( near - far ) * depth - near );
	#else
		return ( near * far ) / ( ( far - near ) * depth - far );
	#endif
}`,p_=`#ifdef PREMULTIPLIED_ALPHA
	gl_FragColor.rgb *= gl_FragColor.a;
#endif`,m_=`vec4 mvPosition = vec4( transformed, 1.0 );
#ifdef USE_BATCHING
	mvPosition = batchingMatrix * mvPosition;
#endif
#ifdef USE_INSTANCING
	mvPosition = instanceMatrix * mvPosition;
#endif
mvPosition = modelViewMatrix * mvPosition;
gl_Position = projectionMatrix * mvPosition;`,g_=`#ifdef DITHERING
	gl_FragColor.rgb = dithering( gl_FragColor.rgb );
#endif`,x_=`#ifdef DITHERING
	vec3 dithering( vec3 color ) {
		float grid_position = rand( gl_FragCoord.xy );
		vec3 dither_shift_RGB = vec3( 0.25 / 255.0, -0.25 / 255.0, 0.25 / 255.0 );
		dither_shift_RGB = mix( 2.0 * dither_shift_RGB, -2.0 * dither_shift_RGB, grid_position );
		return color + dither_shift_RGB;
	}
#endif`,y_=`float roughnessFactor = roughness;
#ifdef USE_ROUGHNESSMAP
	vec4 texelRoughness = texture2D( roughnessMap, vRoughnessMapUv );
	roughnessFactor *= texelRoughness.g;
#endif`,__=`#ifdef USE_ROUGHNESSMAP
	uniform sampler2D roughnessMap;
#endif`,v_=`#if NUM_SPOT_LIGHT_COORDS > 0
	varying vec4 vSpotLightCoord[ NUM_SPOT_LIGHT_COORDS ];
#endif
#if NUM_SPOT_LIGHT_MAPS > 0
	uniform sampler2D spotLightMap[ NUM_SPOT_LIGHT_MAPS ];
#endif
#ifdef USE_SHADOWMAP
	#if NUM_SUN_LIGHT_SHADOWS > 0
		#define SUN_LIGHT_CASCADES 2
		#if defined( SHADOWMAP_TYPE_PCF )
			uniform sampler2DShadow sunShadowMap[ NUM_SUN_LIGHT_SHADOWS ];
		#else
			uniform sampler2D sunShadowMap[ NUM_SUN_LIGHT_SHADOWS ];
		#endif
		uniform mat4 sunShadowMatrix[ NUM_SUN_LIGHT_SHADOWS * SUN_LIGHT_CASCADES ];
		uniform vec4 sunShadowCascade[ NUM_SUN_LIGHT_SHADOWS * SUN_LIGHT_CASCADES ];
		varying vec4 vSunShadowWorldPosition;
		varying vec3 vSunShadowWorldNormal;
		struct SunLightShadow {
			float shadowIntensity;
			float shadowBias;
			float shadowNormalBias;
			float shadowRadius;
			vec2 shadowMapSize;
		};
		uniform SunLightShadow sunLightShadows[ NUM_SUN_LIGHT_SHADOWS ];
	#endif
	#if NUM_DIR_LIGHT_SHADOWS > 0
		#if defined( SHADOWMAP_TYPE_PCF )
			uniform sampler2DShadow directionalShadowMap[ NUM_DIR_LIGHT_SHADOWS ];
		#else
			uniform sampler2D directionalShadowMap[ NUM_DIR_LIGHT_SHADOWS ];
		#endif
		varying vec4 vDirectionalShadowCoord[ NUM_DIR_LIGHT_SHADOWS ];
		struct DirectionalLightShadow {
			float shadowIntensity;
			float shadowBias;
			float shadowNormalBias;
			float shadowRadius;
			vec2 shadowMapSize;
		};
		uniform DirectionalLightShadow directionalLightShadows[ NUM_DIR_LIGHT_SHADOWS ];
	#endif
	#if NUM_SPOT_LIGHT_SHADOWS > 0
		#if defined( SHADOWMAP_TYPE_PCF )
			uniform sampler2DShadow spotShadowMap[ NUM_SPOT_LIGHT_SHADOWS ];
		#else
			uniform sampler2D spotShadowMap[ NUM_SPOT_LIGHT_SHADOWS ];
		#endif
		struct SpotLightShadow {
			float shadowIntensity;
			float shadowBias;
			float shadowNormalBias;
			float shadowRadius;
			vec2 shadowMapSize;
		};
		uniform SpotLightShadow spotLightShadows[ NUM_SPOT_LIGHT_SHADOWS ];
	#endif
	#if NUM_POINT_LIGHT_SHADOWS > 0
		#if defined( SHADOWMAP_TYPE_PCF )
			uniform samplerCubeShadow pointShadowMap[ NUM_POINT_LIGHT_SHADOWS ];
		#elif defined( SHADOWMAP_TYPE_BASIC )
			uniform samplerCube pointShadowMap[ NUM_POINT_LIGHT_SHADOWS ];
		#endif
		varying vec4 vPointShadowCoord[ NUM_POINT_LIGHT_SHADOWS ];
		struct PointLightShadow {
			float shadowIntensity;
			float shadowBias;
			float shadowNormalBias;
			float shadowRadius;
			vec2 shadowMapSize;
			float shadowCameraNear;
			float shadowCameraFar;
		};
		uniform PointLightShadow pointLightShadows[ NUM_POINT_LIGHT_SHADOWS ];
	#endif
	#if defined( SHADOWMAP_TYPE_PCF )
		float interleavedGradientNoise( vec2 position ) {
			return fract( 52.9829189 * fract( dot( position, vec2( 0.06711056, 0.00583715 ) ) ) );
		}
		vec2 vogelDiskSample( int sampleIndex, int samplesCount, float phi ) {
			const float goldenAngle = 2.399963229728653;
			float r = sqrt( ( float( sampleIndex ) + 0.5 ) / float( samplesCount ) );
			float theta = float( sampleIndex ) * goldenAngle + phi;
			return vec2( cos( theta ), sin( theta ) ) * r;
		}
	#endif
	#if defined( SHADOWMAP_TYPE_PCF )
		float getShadow( sampler2DShadow shadowMap, vec2 shadowMapSize, float shadowIntensity, float shadowBias, float shadowRadius, vec4 shadowCoord ) {
			float shadow = 1.0;
			shadowCoord.xyz /= shadowCoord.w;
			#ifdef USE_REVERSED_DEPTH_BUFFER
				shadowCoord.z -= shadowBias;
			#else
				shadowCoord.z += shadowBias;
			#endif
			bool inFrustum = shadowCoord.x >= 0.0 && shadowCoord.x <= 1.0 && shadowCoord.y >= 0.0 && shadowCoord.y <= 1.0;
			bool frustumTest = inFrustum && shadowCoord.z <= 1.0;
			if ( frustumTest ) {
				vec2 texelSize = vec2( 1.0 ) / shadowMapSize;
				vec2 radius = shadowRadius * texelSize;
				float phi = interleavedGradientNoise( gl_FragCoord.xy ) * PI2;
				shadow = (
					texture( shadowMap, vec3( shadowCoord.xy + vogelDiskSample( 0, 5, phi ) * radius, shadowCoord.z ) ) +
					texture( shadowMap, vec3( shadowCoord.xy + vogelDiskSample( 1, 5, phi ) * radius, shadowCoord.z ) ) +
					texture( shadowMap, vec3( shadowCoord.xy + vogelDiskSample( 2, 5, phi ) * radius, shadowCoord.z ) ) +
					texture( shadowMap, vec3( shadowCoord.xy + vogelDiskSample( 3, 5, phi ) * radius, shadowCoord.z ) ) +
					texture( shadowMap, vec3( shadowCoord.xy + vogelDiskSample( 4, 5, phi ) * radius, shadowCoord.z ) )
				) * 0.2;
			}
			return mix( 1.0, shadow, shadowIntensity );
		}
	#elif defined( SHADOWMAP_TYPE_VSM )
		float getShadow( sampler2D shadowMap, vec2 shadowMapSize, float shadowIntensity, float shadowBias, float shadowRadius, vec4 shadowCoord ) {
			float shadow = 1.0;
			shadowCoord.xyz /= shadowCoord.w;
			#ifdef USE_REVERSED_DEPTH_BUFFER
				shadowCoord.z -= shadowBias;
			#else
				shadowCoord.z += shadowBias;
			#endif
			bool inFrustum = shadowCoord.x >= 0.0 && shadowCoord.x <= 1.0 && shadowCoord.y >= 0.0 && shadowCoord.y <= 1.0;
			bool frustumTest = inFrustum && shadowCoord.z <= 1.0;
			if ( frustumTest ) {
				vec2 distribution = textureLod( shadowMap, shadowCoord.xy, 0.0 ).rg;
				float mean = distribution.x;
				float variance = distribution.y * distribution.y;
				#ifdef USE_REVERSED_DEPTH_BUFFER
					float hard_shadow = step( mean, shadowCoord.z );
				#else
					float hard_shadow = step( shadowCoord.z, mean );
				#endif
				
				if ( hard_shadow == 1.0 ) {
					shadow = 1.0;
				} else {
					variance = max( variance, 0.0000001 );
					float d = shadowCoord.z - mean;
					float p_max = variance / ( variance + d * d );
					p_max = clamp( ( p_max - 0.3 ) / 0.65, 0.0, 1.0 );
					shadow = max( hard_shadow, p_max );
				}
			}
			return mix( 1.0, shadow, shadowIntensity );
		}
	#else
		float getShadow( sampler2D shadowMap, vec2 shadowMapSize, float shadowIntensity, float shadowBias, float shadowRadius, vec4 shadowCoord ) {
			float shadow = 1.0;
			shadowCoord.xyz /= shadowCoord.w;
			#ifdef USE_REVERSED_DEPTH_BUFFER
				shadowCoord.z -= shadowBias;
			#else
				shadowCoord.z += shadowBias;
			#endif
			bool inFrustum = shadowCoord.x >= 0.0 && shadowCoord.x <= 1.0 && shadowCoord.y >= 0.0 && shadowCoord.y <= 1.0;
			bool frustumTest = inFrustum && shadowCoord.z <= 1.0;
			if ( frustumTest ) {
				float depth = textureLod( shadowMap, shadowCoord.xy, 0.0 ).r;
				#ifdef USE_REVERSED_DEPTH_BUFFER
					shadow = step( depth, shadowCoord.z );
				#else
					shadow = step( shadowCoord.z, depth );
				#endif
			}
			return mix( 1.0, shadow, shadowIntensity );
		}
	#endif
	#if NUM_SUN_LIGHT_SHADOWS > 0
		float getSunShadow(
			#if defined( SHADOWMAP_TYPE_PCF )
				sampler2DShadow shadowMap,
			#else
				sampler2D shadowMap,
			#endif
			SunLightShadow sunLightShadow,
			int shadowIndex
		) {
			vec4 shadowWorldPosition = vec4( vSunShadowWorldPosition.xyz + vSunShadowWorldNormal * sunLightShadow.shadowNormalBias, 1.0 );
			float viewDepth = vSunShadowWorldPosition.w;
			int cascadeOffset = shadowIndex * SUN_LIGHT_CASCADES;
			float shadow = 1.0;
			for ( int i = SUN_LIGHT_CASCADES - 1; i >= 0; i -- ) {
				vec4 cascade = sunShadowCascade[ cascadeOffset + i ];
				if ( viewDepth >= cascade.x && viewDepth < cascade.y ) {
					float cascadeShadow = getShadow(
						shadowMap,
						sunLightShadow.shadowMapSize,
						sunLightShadow.shadowIntensity,
						sunLightShadow.shadowBias,
						sunLightShadow.shadowRadius,
						sunShadowMatrix[ cascadeOffset + i ] * shadowWorldPosition
					);
					shadow = mix( cascadeShadow, shadow, smoothstep( cascade.z, cascade.y, viewDepth ) );
				}
			}
			return shadow;
		}
	#endif
	#if NUM_POINT_LIGHT_SHADOWS > 0
	#if defined( SHADOWMAP_TYPE_PCF )
	float getPointShadow( samplerCubeShadow shadowMap, vec2 shadowMapSize, float shadowIntensity, float shadowBias, float shadowRadius, vec4 shadowCoord, float shadowCameraNear, float shadowCameraFar ) {
		float shadow = 1.0;
		vec3 lightToPosition = shadowCoord.xyz;
		vec3 bd3D = normalize( lightToPosition );
		vec3 absVec = abs( lightToPosition );
		float viewSpaceZ = max( max( absVec.x, absVec.y ), absVec.z );
		if ( viewSpaceZ - shadowCameraFar <= 0.0 && viewSpaceZ - shadowCameraNear >= 0.0 ) {
			float lightDistance = length( lightToPosition );
			float depthRange = shadowCameraFar - shadowCameraNear;
			#ifdef USE_REVERSED_DEPTH_BUFFER
				float depthA = - shadowCameraNear / depthRange - shadowBias;
				float depthB = shadowCameraNear * shadowCameraFar / ( depthRange * lightDistance );
			#else
				float depthA = shadowCameraFar / depthRange + shadowBias;
				float depthB = - shadowCameraNear * shadowCameraFar / ( depthRange * lightDistance );
			#endif
			float texelSize = shadowRadius / shadowMapSize.x;
			vec3 absDir = abs( bd3D );
			vec3 tangent = absDir.x > absDir.z ? vec3( 0.0, 1.0, 0.0 ) : vec3( 1.0, 0.0, 0.0 );
			tangent = normalize( cross( bd3D, tangent ) );
			vec3 bitangent = cross( bd3D, tangent );
			float phi = interleavedGradientNoise( gl_FragCoord.xy ) * PI2;
			shadow = 0.0;
			for ( int i = 0; i < 5; i ++ ) {
				vec2 offset = vogelDiskSample( i, 5, phi );
				vec3 direction = bd3D + ( tangent * offset.x + bitangent * offset.y ) * texelSize;
				vec3 absDirection = abs( direction );
				float dp = depthA + depthB / max( max( absDirection.x, absDirection.y ), absDirection.z );
				shadow += texture( shadowMap, vec4( direction, dp ) );
			}
			shadow *= 0.2;
		}
		return mix( 1.0, shadow, shadowIntensity );
	}
	#elif defined( SHADOWMAP_TYPE_BASIC )
	float getPointShadow( samplerCube shadowMap, vec2 shadowMapSize, float shadowIntensity, float shadowBias, float shadowRadius, vec4 shadowCoord, float shadowCameraNear, float shadowCameraFar ) {
		float shadow = 1.0;
		vec3 lightToPosition = shadowCoord.xyz;
		vec3 absVec = abs( lightToPosition );
		float viewSpaceZ = max( max( absVec.x, absVec.y ), absVec.z );
		if ( viewSpaceZ - shadowCameraFar <= 0.0 && viewSpaceZ - shadowCameraNear >= 0.0 ) {
			float dp = ( shadowCameraFar * ( viewSpaceZ - shadowCameraNear ) ) / ( viewSpaceZ * ( shadowCameraFar - shadowCameraNear ) );
			dp += shadowBias;
			vec3 bd3D = normalize( lightToPosition );
			float depth = textureLod( shadowMap, bd3D, 0.0 ).r;
			#ifdef USE_REVERSED_DEPTH_BUFFER
				depth = 1.0 - depth;
			#endif
			shadow = step( dp, depth );
		}
		return mix( 1.0, shadow, shadowIntensity );
	}
	#endif
	#endif
#endif`,b_=`#if NUM_SPOT_LIGHT_COORDS > 0
	uniform mat4 spotLightMatrix[ NUM_SPOT_LIGHT_COORDS ];
	varying vec4 vSpotLightCoord[ NUM_SPOT_LIGHT_COORDS ];
#endif
#ifdef USE_SHADOWMAP
	#if NUM_SUN_LIGHT_SHADOWS > 0
		varying vec4 vSunShadowWorldPosition;
		varying vec3 vSunShadowWorldNormal;
	#endif
	#if NUM_DIR_LIGHT_SHADOWS > 0
		uniform mat4 directionalShadowMatrix[ NUM_DIR_LIGHT_SHADOWS ];
		varying vec4 vDirectionalShadowCoord[ NUM_DIR_LIGHT_SHADOWS ];
		struct DirectionalLightShadow {
			float shadowIntensity;
			float shadowBias;
			float shadowNormalBias;
			float shadowRadius;
			vec2 shadowMapSize;
		};
		uniform DirectionalLightShadow directionalLightShadows[ NUM_DIR_LIGHT_SHADOWS ];
	#endif
	#if NUM_SPOT_LIGHT_SHADOWS > 0
		struct SpotLightShadow {
			float shadowIntensity;
			float shadowBias;
			float shadowNormalBias;
			float shadowRadius;
			vec2 shadowMapSize;
		};
		uniform SpotLightShadow spotLightShadows[ NUM_SPOT_LIGHT_SHADOWS ];
	#endif
	#if NUM_POINT_LIGHT_SHADOWS > 0
		uniform mat4 pointShadowMatrix[ NUM_POINT_LIGHT_SHADOWS ];
		varying vec4 vPointShadowCoord[ NUM_POINT_LIGHT_SHADOWS ];
		struct PointLightShadow {
			float shadowIntensity;
			float shadowBias;
			float shadowNormalBias;
			float shadowRadius;
			vec2 shadowMapSize;
			float shadowCameraNear;
			float shadowCameraFar;
		};
		uniform PointLightShadow pointLightShadows[ NUM_POINT_LIGHT_SHADOWS ];
	#endif
#endif`,S_=`#if ( defined( USE_SHADOWMAP ) && ( NUM_DIR_LIGHT_SHADOWS > 0 || NUM_SUN_LIGHT_SHADOWS > 0 || NUM_POINT_LIGHT_SHADOWS > 0 ) ) || ( NUM_SPOT_LIGHT_COORDS > 0 )
	#ifdef HAS_NORMAL
		vec3 shadowWorldNormal = transformNormalByInverseViewMatrix( transformedNormal, viewMatrix );
	#else
		vec3 shadowWorldNormal = vec3( 0.0 );
	#endif
	vec4 shadowWorldPosition;
#endif
#if defined( USE_SHADOWMAP )
	#if NUM_SUN_LIGHT_SHADOWS > 0
		vSunShadowWorldPosition = vec4( worldPosition.xyz, - mvPosition.z );
		vSunShadowWorldNormal = shadowWorldNormal;
	#endif
	#if NUM_DIR_LIGHT_SHADOWS > 0
		#pragma unroll_loop_start
		for ( int i = 0; i < NUM_DIR_LIGHT_SHADOWS; i ++ ) {
			shadowWorldPosition = worldPosition + vec4( shadowWorldNormal * directionalLightShadows[ i ].shadowNormalBias, 0 );
			vDirectionalShadowCoord[ i ] = directionalShadowMatrix[ i ] * shadowWorldPosition;
		}
		#pragma unroll_loop_end
	#endif
	#if NUM_POINT_LIGHT_SHADOWS > 0
		#pragma unroll_loop_start
		for ( int i = 0; i < NUM_POINT_LIGHT_SHADOWS; i ++ ) {
			shadowWorldPosition = worldPosition + vec4( shadowWorldNormal * pointLightShadows[ i ].shadowNormalBias, 0 );
			vPointShadowCoord[ i ] = pointShadowMatrix[ i ] * shadowWorldPosition;
		}
		#pragma unroll_loop_end
	#endif
#endif
#if NUM_SPOT_LIGHT_COORDS > 0
	#pragma unroll_loop_start
	for ( int i = 0; i < NUM_SPOT_LIGHT_COORDS; i ++ ) {
		shadowWorldPosition = worldPosition;
		#if ( defined( USE_SHADOWMAP ) && UNROLLED_LOOP_INDEX < NUM_SPOT_LIGHT_SHADOWS )
			shadowWorldPosition.xyz += shadowWorldNormal * spotLightShadows[ i ].shadowNormalBias;
		#endif
		vSpotLightCoord[ i ] = spotLightMatrix[ i ] * shadowWorldPosition;
	}
	#pragma unroll_loop_end
#endif`,M_=`float getShadowMask() {
	float shadow = 1.0;
	#ifdef USE_SHADOWMAP
	#if NUM_SUN_LIGHT_SHADOWS > 0
	SunLightShadow sunLight;
	#pragma unroll_loop_start
	for ( int i = 0; i < NUM_SUN_LIGHT_SHADOWS; i ++ ) {
		sunLight = sunLightShadows[ i ];
		shadow *= receiveShadow ? getSunShadow( sunShadowMap[ i ], sunLight, UNROLLED_LOOP_INDEX ) : 1.0;
	}
	#pragma unroll_loop_end
	#endif
	#if NUM_DIR_LIGHT_SHADOWS > 0
	DirectionalLightShadow directionalLight;
	#pragma unroll_loop_start
	for ( int i = 0; i < NUM_DIR_LIGHT_SHADOWS; i ++ ) {
		directionalLight = directionalLightShadows[ i ];
		shadow *= receiveShadow ? getShadow( directionalShadowMap[ i ], directionalLight.shadowMapSize, directionalLight.shadowIntensity, directionalLight.shadowBias, directionalLight.shadowRadius, vDirectionalShadowCoord[ i ] ) : 1.0;
	}
	#pragma unroll_loop_end
	#endif
	#if NUM_SPOT_LIGHT_SHADOWS > 0
	SpotLightShadow spotLight;
	#pragma unroll_loop_start
	for ( int i = 0; i < NUM_SPOT_LIGHT_SHADOWS; i ++ ) {
		spotLight = spotLightShadows[ i ];
		shadow *= receiveShadow ? getShadow( spotShadowMap[ i ], spotLight.shadowMapSize, spotLight.shadowIntensity, spotLight.shadowBias, spotLight.shadowRadius, vSpotLightCoord[ i ] ) : 1.0;
	}
	#pragma unroll_loop_end
	#endif
	#if NUM_POINT_LIGHT_SHADOWS > 0 && ( defined( SHADOWMAP_TYPE_PCF ) || defined( SHADOWMAP_TYPE_BASIC ) )
	PointLightShadow pointLight;
	#pragma unroll_loop_start
	for ( int i = 0; i < NUM_POINT_LIGHT_SHADOWS; i ++ ) {
		pointLight = pointLightShadows[ i ];
		shadow *= receiveShadow ? getPointShadow( pointShadowMap[ i ], pointLight.shadowMapSize, pointLight.shadowIntensity, pointLight.shadowBias, pointLight.shadowRadius, vPointShadowCoord[ i ], pointLight.shadowCameraNear, pointLight.shadowCameraFar ) : 1.0;
	}
	#pragma unroll_loop_end
	#endif
	#endif
	return shadow;
}`,w_=`#ifdef USE_SKINNING
	mat4 boneMatX = getBoneMatrix( skinIndex.x );
	mat4 boneMatY = getBoneMatrix( skinIndex.y );
	mat4 boneMatZ = getBoneMatrix( skinIndex.z );
	mat4 boneMatW = getBoneMatrix( skinIndex.w );
#endif`,E_=`#ifdef USE_SKINNING
	uniform mat4 bindMatrix;
	uniform mat4 bindMatrixInverse;
	uniform highp sampler2D boneTexture;
	mat4 getBoneMatrix( const in float i ) {
		int size = textureSize( boneTexture, 0 ).x;
		int j = int( i ) * 4;
		int x = j % size;
		int y = j / size;
		vec4 v1 = texelFetch( boneTexture, ivec2( x, y ), 0 );
		vec4 v2 = texelFetch( boneTexture, ivec2( x + 1, y ), 0 );
		vec4 v3 = texelFetch( boneTexture, ivec2( x + 2, y ), 0 );
		vec4 v4 = texelFetch( boneTexture, ivec2( x + 3, y ), 0 );
		return mat4( v1, v2, v3, v4 );
	}
#endif`,A_=`#ifdef USE_SKINNING
	vec4 skinVertex = bindMatrix * vec4( transformed, 1.0 );
	vec4 skinned = vec4( 0.0 );
	skinned += boneMatX * skinVertex * skinWeight.x;
	skinned += boneMatY * skinVertex * skinWeight.y;
	skinned += boneMatZ * skinVertex * skinWeight.z;
	skinned += boneMatW * skinVertex * skinWeight.w;
	transformed = ( bindMatrixInverse * skinned ).xyz;
#endif`,T_=`#ifdef USE_SKINNING
	mat4 skinMatrix = mat4( 0.0 );
	skinMatrix += skinWeight.x * boneMatX;
	skinMatrix += skinWeight.y * boneMatY;
	skinMatrix += skinWeight.z * boneMatZ;
	skinMatrix += skinWeight.w * boneMatW;
	skinMatrix = bindMatrixInverse * skinMatrix * bindMatrix;
	objectNormal = vec4( skinMatrix * vec4( objectNormal, 0.0 ) ).xyz;
	#ifdef USE_TANGENT
		objectTangent = vec4( skinMatrix * vec4( objectTangent, 0.0 ) ).xyz;
	#endif
#endif`,R_=`float specularStrength;
#ifdef USE_SPECULARMAP
	vec4 texelSpecular = texture2D( specularMap, vSpecularMapUv );
	specularStrength = texelSpecular.r;
#else
	specularStrength = 1.0;
#endif`,C_=`#ifdef USE_SPECULARMAP
	uniform sampler2D specularMap;
#endif`,P_=`#if defined( TONE_MAPPING )
	gl_FragColor.rgb = toneMapping( gl_FragColor.rgb );
#endif`,I_=`#ifndef saturate
#define saturate( a ) clamp( a, 0.0, 1.0 )
#endif
uniform float toneMappingExposure;
vec3 LinearToneMapping( vec3 color ) {
	return saturate( toneMappingExposure * color );
}
vec3 ReinhardToneMapping( vec3 color ) {
	color *= toneMappingExposure;
	return saturate( color / ( vec3( 1.0 ) + color ) );
}
vec3 CineonToneMapping( vec3 color ) {
	color *= toneMappingExposure;
	color = max( vec3( 0.0 ), color - 0.004 );
	return pow( ( color * ( 6.2 * color + 0.5 ) ) / ( color * ( 6.2 * color + 1.7 ) + 0.06 ), vec3( 2.2 ) );
}
vec3 RRTAndODTFit( vec3 v ) {
	vec3 a = v * ( v + 0.0245786 ) - 0.000090537;
	vec3 b = v * ( 0.983729 * v + 0.4329510 ) + 0.238081;
	return a / b;
}
vec3 ACESFilmicToneMapping( vec3 color ) {
	const mat3 ACESInputMat = mat3(
		vec3( 0.59719, 0.07600, 0.02840 ),		vec3( 0.35458, 0.90834, 0.13383 ),
		vec3( 0.04823, 0.01566, 0.83777 )
	);
	const mat3 ACESOutputMat = mat3(
		vec3(  1.60475, -0.10208, -0.00327 ),		vec3( -0.53108,  1.10813, -0.07276 ),
		vec3( -0.07367, -0.00605,  1.07602 )
	);
	color *= toneMappingExposure / 0.6;
	color = ACESInputMat * color;
	color = RRTAndODTFit( color );
	color = ACESOutputMat * color;
	return saturate( color );
}
const mat3 LINEAR_REC2020_TO_LINEAR_SRGB = mat3(
	vec3( 1.6605, - 0.1246, - 0.0182 ),
	vec3( - 0.5876, 1.1329, - 0.1006 ),
	vec3( - 0.0728, - 0.0083, 1.1187 )
);
const mat3 LINEAR_SRGB_TO_LINEAR_REC2020 = mat3(
	vec3( 0.6274, 0.0691, 0.0164 ),
	vec3( 0.3293, 0.9195, 0.0880 ),
	vec3( 0.0433, 0.0113, 0.8956 )
);
vec3 agxDefaultContrastApprox( vec3 x ) {
	vec3 x2 = x * x;
	vec3 x4 = x2 * x2;
	return + 15.5 * x4 * x2
		- 40.14 * x4 * x
		+ 31.96 * x4
		- 6.868 * x2 * x
		+ 0.4298 * x2
		+ 0.1191 * x
		- 0.00232;
}
vec3 AgXToneMapping( vec3 color ) {
	const mat3 AgXInsetMatrix = mat3(
		vec3( 0.856627153315983, 0.137318972929847, 0.11189821299995 ),
		vec3( 0.0951212405381588, 0.761241990602591, 0.0767994186031903 ),
		vec3( 0.0482516061458583, 0.101439036467562, 0.811302368396859 )
	);
	const mat3 AgXOutsetMatrix = mat3(
		vec3( 1.1271005818144368, - 0.1413297634984383, - 0.14132976349843826 ),
		vec3( - 0.11060664309660323, 1.157823702216272, - 0.11060664309660294 ),
		vec3( - 0.016493938717834573, - 0.016493938717834257, 1.2519364065950405 )
	);
	const float AgxMinEv = - 12.47393;	const float AgxMaxEv = 4.026069;
	color *= toneMappingExposure;
	color = LINEAR_SRGB_TO_LINEAR_REC2020 * color;
	color = AgXInsetMatrix * color;
	color = max( color, 1e-10 );	color = log2( color );
	color = ( color - AgxMinEv ) / ( AgxMaxEv - AgxMinEv );
	color = clamp( color, 0.0, 1.0 );
	color = agxDefaultContrastApprox( color );
	color = AgXOutsetMatrix * color;
	color = pow( max( vec3( 0.0 ), color ), vec3( 2.2 ) );
	color = LINEAR_REC2020_TO_LINEAR_SRGB * color;
	color = clamp( color, 0.0, 1.0 );
	return color;
}
vec3 NeutralToneMapping( vec3 color ) {
	const float StartCompression = 0.8 - 0.04;
	const float Desaturation = 0.15;
	color *= toneMappingExposure;
	float x = min( color.r, min( color.g, color.b ) );
	float offset = x < 0.08 ? x - 6.25 * x * x : 0.04;
	color -= offset;
	float peak = max( color.r, max( color.g, color.b ) );
	if ( peak < StartCompression ) return color;
	float d = 1. - StartCompression;
	float newPeak = 1. - d * d / ( peak + d - StartCompression );
	color *= newPeak / peak;
	float g = 1. - 1. / ( Desaturation * ( peak - newPeak ) + 1. );
	return mix( color, vec3( newPeak ), g );
}
vec3 CustomToneMapping( vec3 color ) { return color; }`,L_=`#ifdef USE_TRANSMISSION
	material.transmission = transmission;
	material.transmissionAlpha = 1.0;
	material.thickness = thickness;
	material.attenuationDistance = attenuationDistance;
	material.attenuationColor = attenuationColor;
	#ifdef USE_TRANSMISSIONMAP
		material.transmission *= texture2D( transmissionMap, vTransmissionMapUv ).r;
	#endif
	#ifdef USE_THICKNESSMAP
		material.thickness *= texture2D( thicknessMap, vThicknessMapUv ).g;
	#endif
	vec3 pos = vWorldPosition;
	vec3 v = normalize( cameraPosition - pos );
	vec3 n = transformNormalByInverseViewMatrix( normal, viewMatrix );
	vec4 transmitted = getIBLVolumeRefraction(
		n, v, material.roughness, material.diffuseContribution, material.specularColorBlended, material.specularF90,
		pos, modelMatrix, viewMatrix, projectionMatrix, material.dispersion, material.ior, material.thickness,
		material.attenuationColor, material.attenuationDistance );
	material.transmissionAlpha = mix( material.transmissionAlpha, transmitted.a, material.transmission );
	totalDiffuse = mix( totalDiffuse, transmitted.rgb, material.transmission );
#endif`,D_=`#ifdef USE_TRANSMISSION
	uniform float transmission;
	uniform float thickness;
	uniform float attenuationDistance;
	uniform vec3 attenuationColor;
	#ifdef USE_TRANSMISSIONMAP
		uniform sampler2D transmissionMap;
	#endif
	#ifdef USE_THICKNESSMAP
		uniform sampler2D thicknessMap;
	#endif
	uniform vec2 transmissionSamplerSize;
	uniform sampler2D transmissionSamplerMap;
	uniform mat4 modelMatrix;
	uniform mat4 projectionMatrix;
	varying vec3 vWorldPosition;
	float w0( float a ) {
		return ( 1.0 / 6.0 ) * ( a * ( a * ( - a + 3.0 ) - 3.0 ) + 1.0 );
	}
	float w1( float a ) {
		return ( 1.0 / 6.0 ) * ( a *  a * ( 3.0 * a - 6.0 ) + 4.0 );
	}
	float w2( float a ){
		return ( 1.0 / 6.0 ) * ( a * ( a * ( - 3.0 * a + 3.0 ) + 3.0 ) + 1.0 );
	}
	float w3( float a ) {
		return ( 1.0 / 6.0 ) * ( a * a * a );
	}
	float g0( float a ) {
		return w0( a ) + w1( a );
	}
	float g1( float a ) {
		return w2( a ) + w3( a );
	}
	float h0( float a ) {
		return - 1.0 + w1( a ) / ( w0( a ) + w1( a ) );
	}
	float h1( float a ) {
		return 1.0 + w3( a ) / ( w2( a ) + w3( a ) );
	}
	vec4 bicubic( sampler2D tex, vec2 uv, vec4 texelSize, float lod ) {
		uv = uv * texelSize.zw + 0.5;
		vec2 iuv = floor( uv );
		vec2 fuv = fract( uv );
		float g0x = g0( fuv.x );
		float g1x = g1( fuv.x );
		float h0x = h0( fuv.x );
		float h1x = h1( fuv.x );
		float h0y = h0( fuv.y );
		float h1y = h1( fuv.y );
		vec2 p0 = ( vec2( iuv.x + h0x, iuv.y + h0y ) - 0.5 ) * texelSize.xy;
		vec2 p1 = ( vec2( iuv.x + h1x, iuv.y + h0y ) - 0.5 ) * texelSize.xy;
		vec2 p2 = ( vec2( iuv.x + h0x, iuv.y + h1y ) - 0.5 ) * texelSize.xy;
		vec2 p3 = ( vec2( iuv.x + h1x, iuv.y + h1y ) - 0.5 ) * texelSize.xy;
		return g0( fuv.y ) * ( g0x * textureLod( tex, p0, lod ) + g1x * textureLod( tex, p1, lod ) ) +
			g1( fuv.y ) * ( g0x * textureLod( tex, p2, lod ) + g1x * textureLod( tex, p3, lod ) );
	}
	vec4 textureBicubic( sampler2D sampler, vec2 uv, float lod ) {
		vec2 fLodSize = vec2( textureSize( sampler, int( lod ) ) );
		vec2 cLodSize = vec2( textureSize( sampler, int( lod + 1.0 ) ) );
		vec2 fLodSizeInv = 1.0 / fLodSize;
		vec2 cLodSizeInv = 1.0 / cLodSize;
		vec4 fSample = bicubic( sampler, uv, vec4( fLodSizeInv, fLodSize ), floor( lod ) );
		vec4 cSample = bicubic( sampler, uv, vec4( cLodSizeInv, cLodSize ), ceil( lod ) );
		return mix( fSample, cSample, fract( lod ) );
	}
	vec3 getVolumeTransmissionRay( const in vec3 n, const in vec3 v, const in float thickness, const in float ior, const in mat4 modelMatrix ) {
		vec3 refractionVector = refract( - v, normalize( n ), 1.0 / ior );
		vec3 modelScale;
		modelScale.x = length( vec3( modelMatrix[ 0 ].xyz ) );
		modelScale.y = length( vec3( modelMatrix[ 1 ].xyz ) );
		modelScale.z = length( vec3( modelMatrix[ 2 ].xyz ) );
		return normalize( refractionVector ) * thickness * modelScale;
	}
	float applyIorToRoughness( const in float roughness, const in float ior ) {
		return roughness * clamp( ior * 2.0 - 2.0, 0.0, 1.0 );
	}
	vec4 getTransmissionSample( const in vec2 fragCoord, const in float roughness, const in float ior ) {
		float lod = log2( transmissionSamplerSize.x ) * applyIorToRoughness( roughness, ior );
		return textureBicubic( transmissionSamplerMap, fragCoord.xy, lod );
	}
	vec3 volumeAttenuation( const in float transmissionDistance, const in vec3 attenuationColor, const in float attenuationDistance ) {
		if ( isinf( attenuationDistance ) ) {
			return vec3( 1.0 );
		} else {
			vec3 attenuationCoefficient = -log( attenuationColor ) / attenuationDistance;
			vec3 transmittance = exp( - attenuationCoefficient * transmissionDistance );			return transmittance;
		}
	}
	vec4 getIBLVolumeRefraction( const in vec3 n, const in vec3 v, const in float roughness, const in vec3 diffuseColor,
		const in vec3 specularColor, const in float specularF90, const in vec3 position, const in mat4 modelMatrix,
		const in mat4 viewMatrix, const in mat4 projMatrix, const in float dispersion, const in float ior, const in float thickness,
		const in vec3 attenuationColor, const in float attenuationDistance ) {
		vec4 transmittedLight;
		vec3 transmittance;
		#ifdef USE_DISPERSION
			float halfSpread = ( ior - 1.0 ) * 0.025 * dispersion;
			vec3 iors = vec3( ior - halfSpread, ior, ior + halfSpread );
			for ( int i = 0; i < 3; i ++ ) {
				vec3 transmissionRay = getVolumeTransmissionRay( n, v, thickness, iors[ i ], modelMatrix );
				vec3 refractedRayExit = position + transmissionRay;
				vec4 ndcPos = projMatrix * viewMatrix * vec4( refractedRayExit, 1.0 );
				vec2 refractionCoords = ndcPos.xy / ndcPos.w;
				refractionCoords += 1.0;
				refractionCoords /= 2.0;
				vec4 transmissionSample = getTransmissionSample( refractionCoords, roughness, iors[ i ] );
				transmittedLight[ i ] = transmissionSample[ i ];
				transmittedLight.a += transmissionSample.a;
				transmittance[ i ] = diffuseColor[ i ] * volumeAttenuation( length( transmissionRay ), attenuationColor, attenuationDistance )[ i ];
			}
			transmittedLight.a /= 3.0;
		#else
			vec3 transmissionRay = getVolumeTransmissionRay( n, v, thickness, ior, modelMatrix );
			vec3 refractedRayExit = position + transmissionRay;
			vec4 ndcPos = projMatrix * viewMatrix * vec4( refractedRayExit, 1.0 );
			vec2 refractionCoords = ndcPos.xy / ndcPos.w;
			refractionCoords += 1.0;
			refractionCoords /= 2.0;
			transmittedLight = getTransmissionSample( refractionCoords, roughness, ior );
			transmittance = diffuseColor * volumeAttenuation( length( transmissionRay ), attenuationColor, attenuationDistance );
		#endif
		vec3 attenuatedColor = transmittance * transmittedLight.rgb;
		vec3 F = EnvironmentBRDF( n, v, specularColor, specularF90, roughness );
		float transmittanceFactor = ( transmittance.r + transmittance.g + transmittance.b ) / 3.0;
		return vec4( ( 1.0 - F ) * attenuatedColor, 1.0 - ( 1.0 - transmittedLight.a ) * transmittanceFactor );
	}
#endif`,N_=`#if defined( USE_UV ) || defined( USE_ANISOTROPY )
	varying vec2 vUv;
#endif
#ifdef USE_MAP
	varying vec2 vMapUv;
#endif
#ifdef USE_ALPHAMAP
	varying vec2 vAlphaMapUv;
#endif
#ifdef USE_LIGHTMAP
	varying vec2 vLightMapUv;
#endif
#ifdef USE_AOMAP
	varying vec2 vAoMapUv;
#endif
#ifdef USE_BUMPMAP
	varying vec2 vBumpMapUv;
#endif
#ifdef USE_NORMALMAP
	varying vec2 vNormalMapUv;
#endif
#ifdef USE_EMISSIVEMAP
	varying vec2 vEmissiveMapUv;
#endif
#ifdef USE_METALNESSMAP
	varying vec2 vMetalnessMapUv;
#endif
#ifdef USE_ROUGHNESSMAP
	varying vec2 vRoughnessMapUv;
#endif
#ifdef USE_DIFFUSE_ROUGHNESSMAP
	varying vec2 vDiffuseRoughnessMapUv;
#endif
#ifdef USE_ANISOTROPYMAP
	varying vec2 vAnisotropyMapUv;
#endif
#ifdef USE_CLEARCOATMAP
	varying vec2 vClearcoatMapUv;
#endif
#ifdef USE_CLEARCOAT_NORMALMAP
	varying vec2 vClearcoatNormalMapUv;
#endif
#ifdef USE_CLEARCOAT_ROUGHNESSMAP
	varying vec2 vClearcoatRoughnessMapUv;
#endif
#ifdef USE_IRIDESCENCEMAP
	varying vec2 vIridescenceMapUv;
#endif
#ifdef USE_IRIDESCENCE_THICKNESSMAP
	varying vec2 vIridescenceThicknessMapUv;
#endif
#ifdef USE_SHEEN_COLORMAP
	varying vec2 vSheenColorMapUv;
#endif
#ifdef USE_SHEEN_ROUGHNESSMAP
	varying vec2 vSheenRoughnessMapUv;
#endif
#ifdef USE_SPECULARMAP
	varying vec2 vSpecularMapUv;
#endif
#ifdef USE_SPECULAR_COLORMAP
	varying vec2 vSpecularColorMapUv;
#endif
#ifdef USE_SPECULAR_INTENSITYMAP
	varying vec2 vSpecularIntensityMapUv;
#endif
#ifdef USE_TRANSMISSIONMAP
	uniform mat3 transmissionMapTransform;
	varying vec2 vTransmissionMapUv;
#endif
#ifdef USE_THICKNESSMAP
	uniform mat3 thicknessMapTransform;
	varying vec2 vThicknessMapUv;
#endif`,U_=`#if defined( USE_UV ) || defined( USE_ANISOTROPY )
	varying vec2 vUv;
#endif
#ifdef USE_MAP
	uniform mat3 mapTransform;
	varying vec2 vMapUv;
#endif
#ifdef USE_ALPHAMAP
	uniform mat3 alphaMapTransform;
	varying vec2 vAlphaMapUv;
#endif
#ifdef USE_LIGHTMAP
	uniform mat3 lightMapTransform;
	varying vec2 vLightMapUv;
#endif
#ifdef USE_AOMAP
	uniform mat3 aoMapTransform;
	varying vec2 vAoMapUv;
#endif
#ifdef USE_BUMPMAP
	uniform mat3 bumpMapTransform;
	varying vec2 vBumpMapUv;
#endif
#ifdef USE_NORMALMAP
	uniform mat3 normalMapTransform;
	varying vec2 vNormalMapUv;
#endif
#ifdef USE_DISPLACEMENTMAP
	uniform mat3 displacementMapTransform;
	varying vec2 vDisplacementMapUv;
#endif
#ifdef USE_EMISSIVEMAP
	uniform mat3 emissiveMapTransform;
	varying vec2 vEmissiveMapUv;
#endif
#ifdef USE_METALNESSMAP
	uniform mat3 metalnessMapTransform;
	varying vec2 vMetalnessMapUv;
#endif
#ifdef USE_ROUGHNESSMAP
	uniform mat3 roughnessMapTransform;
	varying vec2 vRoughnessMapUv;
#endif
#ifdef USE_DIFFUSE_ROUGHNESSMAP
	uniform mat3 diffuseRoughnessMapTransform;
	varying vec2 vDiffuseRoughnessMapUv;
#endif
#ifdef USE_ANISOTROPYMAP
	uniform mat3 anisotropyMapTransform;
	varying vec2 vAnisotropyMapUv;
#endif
#ifdef USE_CLEARCOATMAP
	uniform mat3 clearcoatMapTransform;
	varying vec2 vClearcoatMapUv;
#endif
#ifdef USE_CLEARCOAT_NORMALMAP
	uniform mat3 clearcoatNormalMapTransform;
	varying vec2 vClearcoatNormalMapUv;
#endif
#ifdef USE_CLEARCOAT_ROUGHNESSMAP
	uniform mat3 clearcoatRoughnessMapTransform;
	varying vec2 vClearcoatRoughnessMapUv;
#endif
#ifdef USE_SHEEN_COLORMAP
	uniform mat3 sheenColorMapTransform;
	varying vec2 vSheenColorMapUv;
#endif
#ifdef USE_SHEEN_ROUGHNESSMAP
	uniform mat3 sheenRoughnessMapTransform;
	varying vec2 vSheenRoughnessMapUv;
#endif
#ifdef USE_IRIDESCENCEMAP
	uniform mat3 iridescenceMapTransform;
	varying vec2 vIridescenceMapUv;
#endif
#ifdef USE_IRIDESCENCE_THICKNESSMAP
	uniform mat3 iridescenceThicknessMapTransform;
	varying vec2 vIridescenceThicknessMapUv;
#endif
#ifdef USE_SPECULARMAP
	uniform mat3 specularMapTransform;
	varying vec2 vSpecularMapUv;
#endif
#ifdef USE_SPECULAR_COLORMAP
	uniform mat3 specularColorMapTransform;
	varying vec2 vSpecularColorMapUv;
#endif
#ifdef USE_SPECULAR_INTENSITYMAP
	uniform mat3 specularIntensityMapTransform;
	varying vec2 vSpecularIntensityMapUv;
#endif
#ifdef USE_TRANSMISSIONMAP
	uniform mat3 transmissionMapTransform;
	varying vec2 vTransmissionMapUv;
#endif
#ifdef USE_THICKNESSMAP
	uniform mat3 thicknessMapTransform;
	varying vec2 vThicknessMapUv;
#endif`,F_=`#if defined( USE_UV ) || defined( USE_ANISOTROPY )
	vUv = vec3( uv, 1 ).xy;
#endif
#ifdef USE_MAP
	vMapUv = ( mapTransform * vec3( MAP_UV, 1 ) ).xy;
#endif
#ifdef USE_ALPHAMAP
	vAlphaMapUv = ( alphaMapTransform * vec3( ALPHAMAP_UV, 1 ) ).xy;
#endif
#ifdef USE_LIGHTMAP
	vLightMapUv = ( lightMapTransform * vec3( LIGHTMAP_UV, 1 ) ).xy;
#endif
#ifdef USE_AOMAP
	vAoMapUv = ( aoMapTransform * vec3( AOMAP_UV, 1 ) ).xy;
#endif
#ifdef USE_BUMPMAP
	vBumpMapUv = ( bumpMapTransform * vec3( BUMPMAP_UV, 1 ) ).xy;
#endif
#ifdef USE_NORMALMAP
	vNormalMapUv = ( normalMapTransform * vec3( NORMALMAP_UV, 1 ) ).xy;
#endif
#ifdef USE_DISPLACEMENTMAP
	vDisplacementMapUv = ( displacementMapTransform * vec3( DISPLACEMENTMAP_UV, 1 ) ).xy;
#endif
#ifdef USE_EMISSIVEMAP
	vEmissiveMapUv = ( emissiveMapTransform * vec3( EMISSIVEMAP_UV, 1 ) ).xy;
#endif
#ifdef USE_METALNESSMAP
	vMetalnessMapUv = ( metalnessMapTransform * vec3( METALNESSMAP_UV, 1 ) ).xy;
#endif
#ifdef USE_ROUGHNESSMAP
	vRoughnessMapUv = ( roughnessMapTransform * vec3( ROUGHNESSMAP_UV, 1 ) ).xy;
#endif
#ifdef USE_DIFFUSE_ROUGHNESSMAP
	vDiffuseRoughnessMapUv = ( diffuseRoughnessMapTransform * vec3( DIFFUSE_ROUGHNESSMAP_UV, 1 ) ).xy;
#endif
#ifdef USE_ANISOTROPYMAP
	vAnisotropyMapUv = ( anisotropyMapTransform * vec3( ANISOTROPYMAP_UV, 1 ) ).xy;
#endif
#ifdef USE_CLEARCOATMAP
	vClearcoatMapUv = ( clearcoatMapTransform * vec3( CLEARCOATMAP_UV, 1 ) ).xy;
#endif
#ifdef USE_CLEARCOAT_NORMALMAP
	vClearcoatNormalMapUv = ( clearcoatNormalMapTransform * vec3( CLEARCOAT_NORMALMAP_UV, 1 ) ).xy;
#endif
#ifdef USE_CLEARCOAT_ROUGHNESSMAP
	vClearcoatRoughnessMapUv = ( clearcoatRoughnessMapTransform * vec3( CLEARCOAT_ROUGHNESSMAP_UV, 1 ) ).xy;
#endif
#ifdef USE_IRIDESCENCEMAP
	vIridescenceMapUv = ( iridescenceMapTransform * vec3( IRIDESCENCEMAP_UV, 1 ) ).xy;
#endif
#ifdef USE_IRIDESCENCE_THICKNESSMAP
	vIridescenceThicknessMapUv = ( iridescenceThicknessMapTransform * vec3( IRIDESCENCE_THICKNESSMAP_UV, 1 ) ).xy;
#endif
#ifdef USE_SHEEN_COLORMAP
	vSheenColorMapUv = ( sheenColorMapTransform * vec3( SHEEN_COLORMAP_UV, 1 ) ).xy;
#endif
#ifdef USE_SHEEN_ROUGHNESSMAP
	vSheenRoughnessMapUv = ( sheenRoughnessMapTransform * vec3( SHEEN_ROUGHNESSMAP_UV, 1 ) ).xy;
#endif
#ifdef USE_SPECULARMAP
	vSpecularMapUv = ( specularMapTransform * vec3( SPECULARMAP_UV, 1 ) ).xy;
#endif
#ifdef USE_SPECULAR_COLORMAP
	vSpecularColorMapUv = ( specularColorMapTransform * vec3( SPECULAR_COLORMAP_UV, 1 ) ).xy;
#endif
#ifdef USE_SPECULAR_INTENSITYMAP
	vSpecularIntensityMapUv = ( specularIntensityMapTransform * vec3( SPECULAR_INTENSITYMAP_UV, 1 ) ).xy;
#endif
#ifdef USE_TRANSMISSIONMAP
	vTransmissionMapUv = ( transmissionMapTransform * vec3( TRANSMISSIONMAP_UV, 1 ) ).xy;
#endif
#ifdef USE_THICKNESSMAP
	vThicknessMapUv = ( thicknessMapTransform * vec3( THICKNESSMAP_UV, 1 ) ).xy;
#endif`,O_=`#if defined( USE_ENVMAP ) || defined( DISTANCE ) || defined ( USE_SHADOWMAP ) || defined ( USE_TRANSMISSION ) || NUM_SPOT_LIGHT_COORDS > 0
	vec4 worldPosition = vec4( transformed, 1.0 );
	#ifdef USE_BATCHING
		worldPosition = batchingMatrix * worldPosition;
	#endif
	#ifdef USE_INSTANCING
		worldPosition = instanceMatrix * worldPosition;
	#endif
	worldPosition = modelMatrix * worldPosition;
#endif`,B_=`varying vec2 vUv;
uniform mat3 uvTransform;
void main() {
	vUv = ( uvTransform * vec3( uv, 1 ) ).xy;
	gl_Position = vec4( position.xy, 1.0, 1.0 );
}`,k_=`uniform sampler2D t2D;
uniform float backgroundIntensity;
varying vec2 vUv;
void main() {
	vec4 texColor = texture2D( t2D, vUv );
	#ifdef DECODE_VIDEO_TEXTURE
		texColor = vec4( mix( pow( texColor.rgb * 0.9478672986 + vec3( 0.0521327014 ), vec3( 2.4 ) ), texColor.rgb * 0.0773993808, vec3( lessThanEqual( texColor.rgb, vec3( 0.04045 ) ) ) ), texColor.w );
	#endif
	texColor.rgb *= backgroundIntensity;
	gl_FragColor = texColor;
	#include <tonemapping_fragment>
	#include <colorspace_fragment>
}`,z_=`varying vec3 vWorldDirection;
#include <common>
void main() {
	vWorldDirection = transformDirection( position, modelMatrix );
	#include <begin_vertex>
	#include <project_vertex>
	gl_Position.z = gl_Position.w;
}`,V_=`uniform float backgroundBlurriness;
uniform float backgroundIntensity;
uniform mat3 backgroundRotation;
varying vec3 vWorldDirection;
#include <envmap_common_pars_fragment>
#ifndef ENVMAP_TYPE_PMREM
vec3 cubeDirection( int axis, float side, vec2 uv ) {
	vec3 d = vec3( 2.0 * uv - 1.0, side );
	return axis == 0 ? d.zxy : axis == 1 ? d.yzx : d;
}
vec4 sampleBlurred( vec3 direction ) {
	vec3 a = abs( direction );
	int axis = a.x > a.z && a.x > a.y ? 0 : a.z > a.y ? 2 : 1;
	vec3 d = direction / max( max( a.x, a.y ), a.z );
	float side = d[ axis ];
	vec2 uv = 0.5 * ( axis == 0 ? d.yz : axis == 1 ? d.zx : d.xy ) + 0.5;
	float size = float( textureSize( envMap, 0 ).x );
	vec2 p = uv * size - 0.5;
	vec2 i = floor( p );
	vec2 f = p - i;
	vec2 s1 = ( 1.0 + f * ( 3.0 + f * ( 3.0 - 2.0 * f ) ) ) / 6.0;
	vec2 s0 = 1.0 - s1;
	vec2 q = 1.0 - f;
	vec2 t0 = ( i + 0.5 - q * q * q / ( 6.0 * s0 ) ) / size;
	vec2 t1 = ( i + 1.5 + f * f * f / ( 6.0 * s1 ) ) / size;
	return mix(
		mix( textureCube( envMap, cubeDirection( axis, side, t0 ) ), textureCube( envMap, cubeDirection( axis, side, vec2( t1.x, t0.y ) ) ), s1.x ),
		mix( textureCube( envMap, cubeDirection( axis, side, vec2( t0.x, t1.y ) ) ), textureCube( envMap, cubeDirection( axis, side, t1 ) ), s1.x ),
		s1.y
	);
}
#endif
void main() {
	#ifdef ENVMAP_TYPE_PMREM
		vec4 texColor = textureLod( envMap, backgroundRotation * vWorldDirection, roughnessToMip( backgroundBlurriness ) );
	#else
		vec3 direction = backgroundRotation * vWorldDirection;
		vec4 texColor;
		if ( backgroundBlurriness > 0.0 ) {
			texColor = sampleBlurred( direction );
		} else {
			texColor = textureCube( envMap, direction );
		}
	#endif
	texColor.rgb *= backgroundIntensity;
	gl_FragColor = texColor;
	#include <tonemapping_fragment>
	#include <colorspace_fragment>
}`,G_=`varying vec3 vWorldDirection;
#include <common>
void main() {
	vWorldDirection = transformDirection( position, modelMatrix );
	#include <begin_vertex>
	#include <project_vertex>
	gl_Position.z = gl_Position.w;
}`,H_=`uniform samplerCube tCube;
uniform float tFlip;
uniform float opacity;
varying vec3 vWorldDirection;
void main() {
	vec4 texColor = textureCube( tCube, vec3( tFlip * vWorldDirection.x, vWorldDirection.yz ) );
	gl_FragColor = texColor;
	gl_FragColor.a *= opacity;
	#include <tonemapping_fragment>
	#include <colorspace_fragment>
}`,W_=`#include <common>
#include <batching_pars_vertex>
#include <uv_pars_vertex>
#include <displacementmap_pars_vertex>
#include <morphtarget_pars_vertex>
#include <skinning_pars_vertex>
#include <logdepthbuf_pars_vertex>
#include <clipping_planes_pars_vertex>
varying vec2 vHighPrecisionZW;
void main() {
	#include <uv_vertex>
	#include <batching_vertex>
	#include <skinbase_vertex>
	#include <morphinstance_vertex>
	#ifdef USE_DISPLACEMENTMAP
		#include <beginnormal_vertex>
		#include <morphnormal_vertex>
		#include <skinnormal_vertex>
	#endif
	#include <begin_vertex>
	#include <morphtarget_vertex>
	#include <skinning_vertex>
	#include <displacementmap_vertex>
	#include <project_vertex>
	#include <logdepthbuf_vertex>
	#include <clipping_planes_vertex>
	vHighPrecisionZW = gl_Position.zw;
}`,X_=`#if DEPTH_PACKING == 3200
	uniform float opacity;
#endif
#include <common>
#include <packing>
#include <uv_pars_fragment>
#include <map_pars_fragment>
#include <alphamap_pars_fragment>
#include <alphatest_pars_fragment>
#include <alphahash_pars_fragment>
#include <logdepthbuf_pars_fragment>
#include <clipping_planes_pars_fragment>
varying vec2 vHighPrecisionZW;
void main() {
	vec4 diffuseColor = vec4( 1.0 );
	#include <clipping_planes_fragment>
	#if DEPTH_PACKING == 3200
		diffuseColor.a = opacity;
	#endif
	#include <map_fragment>
	#include <alphamap_fragment>
	#include <alphatest_fragment>
	#include <alphahash_fragment>
	#include <logdepthbuf_fragment>
	#ifdef USE_REVERSED_DEPTH_BUFFER
		float fragCoordZ = vHighPrecisionZW[ 0 ] / vHighPrecisionZW[ 1 ];
	#else
		float fragCoordZ = 0.5 * vHighPrecisionZW[ 0 ] / vHighPrecisionZW[ 1 ] + 0.5;
	#endif
	#if DEPTH_PACKING == 3200
		gl_FragColor = vec4( vec3( 1.0 - fragCoordZ ), opacity );
	#elif DEPTH_PACKING == 3201
		gl_FragColor = packDepthToRGBA( fragCoordZ );
	#elif DEPTH_PACKING == 3202
		gl_FragColor = vec4( packDepthToRGB( fragCoordZ ), 1.0 );
	#elif DEPTH_PACKING == 3203
		gl_FragColor = vec4( packDepthToRG( fragCoordZ ), 0.0, 1.0 );
	#endif
}`,Y_=`#define DISTANCE
varying vec3 vWorldPosition;
#include <common>
#include <batching_pars_vertex>
#include <uv_pars_vertex>
#include <displacementmap_pars_vertex>
#include <morphtarget_pars_vertex>
#include <skinning_pars_vertex>
#include <clipping_planes_pars_vertex>
void main() {
	#include <uv_vertex>
	#include <batching_vertex>
	#include <skinbase_vertex>
	#include <morphinstance_vertex>
	#ifdef USE_DISPLACEMENTMAP
		#include <beginnormal_vertex>
		#include <morphnormal_vertex>
		#include <skinnormal_vertex>
	#endif
	#include <begin_vertex>
	#include <morphtarget_vertex>
	#include <skinning_vertex>
	#include <displacementmap_vertex>
	#include <project_vertex>
	#include <worldpos_vertex>
	#include <clipping_planes_vertex>
	vWorldPosition = worldPosition.xyz;
}`,q_=`#define DISTANCE
uniform vec3 referencePosition;
uniform float nearDistance;
uniform float farDistance;
varying vec3 vWorldPosition;
#include <common>
#include <uv_pars_fragment>
#include <map_pars_fragment>
#include <alphamap_pars_fragment>
#include <alphatest_pars_fragment>
#include <alphahash_pars_fragment>
#include <clipping_planes_pars_fragment>
void main() {
	vec4 diffuseColor = vec4( 1.0 );
	#include <clipping_planes_fragment>
	#include <map_fragment>
	#include <alphamap_fragment>
	#include <alphatest_fragment>
	#include <alphahash_fragment>
	float dist = length( vWorldPosition - referencePosition );
	dist = ( dist - nearDistance ) / ( farDistance - nearDistance );
	dist = saturate( dist );
	gl_FragColor = vec4( dist, 0.0, 0.0, 1.0 );
}`,$_=`varying vec3 vWorldDirection;
#include <common>
void main() {
	vWorldDirection = transformDirection( position, modelMatrix );
	#include <begin_vertex>
	#include <project_vertex>
}`,Z_=`uniform sampler2D tEquirect;
varying vec3 vWorldDirection;
#include <common>
void main() {
	vec3 direction = normalize( vWorldDirection );
	vec2 sampleUV = equirectUv( direction );
	gl_FragColor = texture2D( tEquirect, sampleUV );
	#include <tonemapping_fragment>
	#include <colorspace_fragment>
}`,j_=`uniform float scale;
attribute float lineDistance;
varying float vLineDistance;
#include <common>
#include <uv_pars_vertex>
#include <color_pars_vertex>
#include <fog_pars_vertex>
#include <morphtarget_pars_vertex>
#include <logdepthbuf_pars_vertex>
#include <clipping_planes_pars_vertex>
void main() {
	vLineDistance = scale * lineDistance;
	#include <uv_vertex>
	#include <color_vertex>
	#include <morphinstance_vertex>
	#include <morphcolor_vertex>
	#include <begin_vertex>
	#include <morphtarget_vertex>
	#include <project_vertex>
	#include <logdepthbuf_vertex>
	#include <clipping_planes_vertex>
	#include <fog_vertex>
}`,J_=`uniform vec3 diffuse;
uniform float opacity;
uniform float dashSize;
uniform float totalSize;
varying float vLineDistance;
#include <common>
#include <color_pars_fragment>
#include <uv_pars_fragment>
#include <map_pars_fragment>
#include <fog_pars_fragment>
#include <logdepthbuf_pars_fragment>
#include <clipping_planes_pars_fragment>
void main() {
	vec4 diffuseColor = vec4( diffuse, opacity );
	#include <clipping_planes_fragment>
	if ( mod( vLineDistance, totalSize ) > dashSize ) {
		discard;
	}
	vec3 outgoingLight = vec3( 0.0 );
	#include <logdepthbuf_fragment>
	#include <map_fragment>
	#include <color_fragment>
	outgoingLight = diffuseColor.rgb;
	#include <opaque_fragment>
	#include <tonemapping_fragment>
	#include <colorspace_fragment>
	#include <fog_fragment>
	#include <premultiplied_alpha_fragment>
}`,K_=`#include <common>
#include <batching_pars_vertex>
#include <uv_pars_vertex>
#include <envmap_pars_vertex>
#include <color_pars_vertex>
#include <fog_pars_vertex>
#include <morphtarget_pars_vertex>
#include <skinning_pars_vertex>
#include <logdepthbuf_pars_vertex>
#include <clipping_planes_pars_vertex>
void main() {
	#include <uv_vertex>
	#include <color_vertex>
	#include <morphinstance_vertex>
	#include <morphcolor_vertex>
	#include <batching_vertex>
	#if defined ( USE_ENVMAP ) || defined ( USE_SKINNING )
		#include <beginnormal_vertex>
		#include <morphnormal_vertex>
		#include <skinbase_vertex>
		#include <skinnormal_vertex>
		#include <defaultnormal_vertex>
	#endif
	#include <begin_vertex>
	#include <morphtarget_vertex>
	#include <skinning_vertex>
	#include <project_vertex>
	#include <logdepthbuf_vertex>
	#include <clipping_planes_vertex>
	#include <worldpos_vertex>
	#include <envmap_vertex>
	#include <fog_vertex>
}`,Q_=`uniform vec3 diffuse;
uniform float opacity;
#ifndef FLAT_SHADED
	varying vec3 vNormal;
#endif
#include <common>
#include <dithering_pars_fragment>
#include <color_pars_fragment>
#include <uv_pars_fragment>
#include <map_pars_fragment>
#include <alphamap_pars_fragment>
#include <alphatest_pars_fragment>
#include <alphahash_pars_fragment>
#include <aomap_pars_fragment>
#include <lightmap_pars_fragment>
#include <envmap_common_pars_fragment>
#include <envmap_pars_fragment>
#include <fog_pars_fragment>
#include <specularmap_pars_fragment>
#include <logdepthbuf_pars_fragment>
#include <clipping_planes_pars_fragment>
void main() {
	vec4 diffuseColor = vec4( diffuse, opacity );
	#include <clipping_planes_fragment>
	#include <logdepthbuf_fragment>
	#include <map_fragment>
	#include <color_fragment>
	#include <alphamap_fragment>
	#include <alphatest_fragment>
	#include <alphahash_fragment>
	#include <specularmap_fragment>
	ReflectedLight reflectedLight = ReflectedLight( vec3( 0.0 ), vec3( 0.0 ), vec3( 0.0 ), vec3( 0.0 ) );
	#ifdef USE_LIGHTMAP
		vec4 lightMapTexel = texture2D( lightMap, vLightMapUv );
		reflectedLight.indirectDiffuse += lightMapTexel.rgb * lightMapIntensity * RECIPROCAL_PI;
	#else
		reflectedLight.indirectDiffuse += vec3( 1.0 );
	#endif
	#include <aomap_fragment>
	reflectedLight.indirectDiffuse *= diffuseColor.rgb;
	vec3 outgoingLight = reflectedLight.indirectDiffuse;
	#include <envmap_fragment>
	#include <opaque_fragment>
	#include <tonemapping_fragment>
	#include <colorspace_fragment>
	#include <fog_fragment>
	#include <premultiplied_alpha_fragment>
	#include <dithering_fragment>
}`,ev=`#define LAMBERT
varying vec3 vViewPosition;
#include <common>
#include <batching_pars_vertex>
#include <uv_pars_vertex>
#include <displacementmap_pars_vertex>
#include <envmap_pars_vertex>
#include <color_pars_vertex>
#include <fog_pars_vertex>
#include <normal_pars_vertex>
#include <morphtarget_pars_vertex>
#include <skinning_pars_vertex>
#include <shadowmap_pars_vertex>
#include <logdepthbuf_pars_vertex>
#include <clipping_planes_pars_vertex>
void main() {
	#include <uv_vertex>
	#include <color_vertex>
	#include <morphinstance_vertex>
	#include <morphcolor_vertex>
	#include <batching_vertex>
	#include <beginnormal_vertex>
	#include <morphnormal_vertex>
	#include <skinbase_vertex>
	#include <skinnormal_vertex>
	#include <defaultnormal_vertex>
	#include <normal_vertex>
	#include <begin_vertex>
	#include <morphtarget_vertex>
	#include <skinning_vertex>
	#include <displacementmap_vertex>
	#include <project_vertex>
	#include <logdepthbuf_vertex>
	#include <clipping_planes_vertex>
	vViewPosition = - mvPosition.xyz;
	#include <worldpos_vertex>
	#include <envmap_vertex>
	#include <shadowmap_vertex>
	#include <fog_vertex>
}`,tv=`#define LAMBERT
uniform vec3 diffuse;
uniform vec3 emissive;
uniform float opacity;
#include <common>
#include <dithering_pars_fragment>
#include <color_pars_fragment>
#include <uv_pars_fragment>
#include <map_pars_fragment>
#include <alphamap_pars_fragment>
#include <alphatest_pars_fragment>
#include <alphahash_pars_fragment>
#include <aomap_pars_fragment>
#include <lightmap_pars_fragment>
#include <emissivemap_pars_fragment>
#include <envmap_common_pars_fragment>
#include <envmap_pars_fragment>
#include <envmap_physical_pars_fragment>
#include <fog_pars_fragment>
#include <bsdfs>
#include <lights_pars_begin>
#include <normal_pars_fragment>
#include <lights_lambert_pars_fragment>
#include <shadowmap_pars_fragment>
#include <bumpmap_pars_fragment>
#include <normalmap_pars_fragment>
#include <specularmap_pars_fragment>
#include <logdepthbuf_pars_fragment>
#include <clipping_planes_pars_fragment>
void main() {
	vec4 diffuseColor = vec4( diffuse, opacity );
	#include <clipping_planes_fragment>
	ReflectedLight reflectedLight = ReflectedLight( vec3( 0.0 ), vec3( 0.0 ), vec3( 0.0 ), vec3( 0.0 ) );
	vec3 totalEmissiveRadiance = emissive;
	#include <logdepthbuf_fragment>
	#include <map_fragment>
	#include <color_fragment>
	#include <alphamap_fragment>
	#include <alphatest_fragment>
	#include <alphahash_fragment>
	#include <specularmap_fragment>
	#include <normal_fragment_begin>
	#include <normal_fragment_maps>
	#include <emissivemap_fragment>
	#include <lights_lambert_fragment>
	#include <lights_fragment_begin>
	#include <lights_fragment_maps>
	#include <lights_fragment_end>
	#include <aomap_fragment>
	vec3 outgoingLight = reflectedLight.directDiffuse + reflectedLight.indirectDiffuse + totalEmissiveRadiance;
	#include <envmap_fragment>
	#include <opaque_fragment>
	#include <tonemapping_fragment>
	#include <colorspace_fragment>
	#include <fog_fragment>
	#include <premultiplied_alpha_fragment>
	#include <dithering_fragment>
}`,nv=`#define MATCAP
varying vec3 vViewPosition;
#include <common>
#include <batching_pars_vertex>
#include <uv_pars_vertex>
#include <color_pars_vertex>
#include <displacementmap_pars_vertex>
#include <fog_pars_vertex>
#include <normal_pars_vertex>
#include <morphtarget_pars_vertex>
#include <skinning_pars_vertex>
#include <logdepthbuf_pars_vertex>
#include <clipping_planes_pars_vertex>
void main() {
	#include <uv_vertex>
	#include <color_vertex>
	#include <morphinstance_vertex>
	#include <morphcolor_vertex>
	#include <batching_vertex>
	#include <beginnormal_vertex>
	#include <morphnormal_vertex>
	#include <skinbase_vertex>
	#include <skinnormal_vertex>
	#include <defaultnormal_vertex>
	#include <normal_vertex>
	#include <begin_vertex>
	#include <morphtarget_vertex>
	#include <skinning_vertex>
	#include <displacementmap_vertex>
	#include <project_vertex>
	#include <logdepthbuf_vertex>
	#include <clipping_planes_vertex>
	#include <fog_vertex>
	vViewPosition = - mvPosition.xyz;
}`,iv=`#define MATCAP
uniform vec3 diffuse;
uniform float opacity;
uniform sampler2D matcap;
varying vec3 vViewPosition;
#include <common>
#include <dithering_pars_fragment>
#include <color_pars_fragment>
#include <uv_pars_fragment>
#include <map_pars_fragment>
#include <alphamap_pars_fragment>
#include <alphatest_pars_fragment>
#include <alphahash_pars_fragment>
#include <fog_pars_fragment>
#include <normal_pars_fragment>
#include <bumpmap_pars_fragment>
#include <normalmap_pars_fragment>
#include <logdepthbuf_pars_fragment>
#include <clipping_planes_pars_fragment>
void main() {
	vec4 diffuseColor = vec4( diffuse, opacity );
	#include <clipping_planes_fragment>
	#include <logdepthbuf_fragment>
	#include <map_fragment>
	#include <color_fragment>
	#include <alphamap_fragment>
	#include <alphatest_fragment>
	#include <alphahash_fragment>
	#include <normal_fragment_begin>
	#include <normal_fragment_maps>
	vec3 viewDir = normalize( vViewPosition );
	vec3 x = normalize( vec3( viewDir.z, 0.0, - viewDir.x ) );
	vec3 y = cross( viewDir, x );
	vec2 uv = vec2( dot( x, normal ), dot( y, normal ) ) * 0.495 + 0.5;
	#ifdef USE_MATCAP
		vec4 matcapColor = texture2D( matcap, uv );
	#else
		vec4 matcapColor = vec4( vec3( mix( 0.2, 0.8, uv.y ) ), 1.0 );
	#endif
	vec3 outgoingLight = diffuseColor.rgb * matcapColor.rgb;
	#include <opaque_fragment>
	#include <tonemapping_fragment>
	#include <colorspace_fragment>
	#include <fog_fragment>
	#include <premultiplied_alpha_fragment>
	#include <dithering_fragment>
}`,sv=`#define NORMAL
#if defined( FLAT_SHADED ) || defined( USE_BUMPMAP ) || defined( USE_NORMALMAP_TANGENTSPACE )
	varying vec3 vViewPosition;
#endif
#include <common>
#include <batching_pars_vertex>
#include <uv_pars_vertex>
#include <displacementmap_pars_vertex>
#include <normal_pars_vertex>
#include <morphtarget_pars_vertex>
#include <skinning_pars_vertex>
#include <logdepthbuf_pars_vertex>
#include <clipping_planes_pars_vertex>
void main() {
	#include <uv_vertex>
	#include <batching_vertex>
	#include <beginnormal_vertex>
	#include <morphinstance_vertex>
	#include <morphnormal_vertex>
	#include <skinbase_vertex>
	#include <skinnormal_vertex>
	#include <defaultnormal_vertex>
	#include <normal_vertex>
	#include <begin_vertex>
	#include <morphtarget_vertex>
	#include <skinning_vertex>
	#include <displacementmap_vertex>
	#include <project_vertex>
	#include <logdepthbuf_vertex>
	#include <clipping_planes_vertex>
#if defined( FLAT_SHADED ) || defined( USE_BUMPMAP ) || defined( USE_NORMALMAP_TANGENTSPACE )
	vViewPosition = - mvPosition.xyz;
#endif
}`,rv=`#define NORMAL
uniform float opacity;
#if defined( FLAT_SHADED ) || defined( USE_BUMPMAP ) || defined( USE_NORMALMAP_TANGENTSPACE )
	varying vec3 vViewPosition;
#endif
#include <uv_pars_fragment>
#include <normal_pars_fragment>
#include <bumpmap_pars_fragment>
#include <normalmap_pars_fragment>
#include <logdepthbuf_pars_fragment>
#include <clipping_planes_pars_fragment>
void main() {
	vec4 diffuseColor = vec4( 0.0, 0.0, 0.0, opacity );
	#include <clipping_planes_fragment>
	#include <logdepthbuf_fragment>
	#include <normal_fragment_begin>
	#include <normal_fragment_maps>
	gl_FragColor = vec4( normalize( normal ) * 0.5 + 0.5, diffuseColor.a );
	#ifdef OPAQUE
		gl_FragColor.a = 1.0;
	#endif
}`,ov=`#define PHONG
varying vec3 vViewPosition;
#include <common>
#include <batching_pars_vertex>
#include <uv_pars_vertex>
#include <displacementmap_pars_vertex>
#include <envmap_pars_vertex>
#include <color_pars_vertex>
#include <fog_pars_vertex>
#include <normal_pars_vertex>
#include <morphtarget_pars_vertex>
#include <skinning_pars_vertex>
#include <shadowmap_pars_vertex>
#include <logdepthbuf_pars_vertex>
#include <clipping_planes_pars_vertex>
void main() {
	#include <uv_vertex>
	#include <color_vertex>
	#include <morphcolor_vertex>
	#include <batching_vertex>
	#include <beginnormal_vertex>
	#include <morphinstance_vertex>
	#include <morphnormal_vertex>
	#include <skinbase_vertex>
	#include <skinnormal_vertex>
	#include <defaultnormal_vertex>
	#include <normal_vertex>
	#include <begin_vertex>
	#include <morphtarget_vertex>
	#include <skinning_vertex>
	#include <displacementmap_vertex>
	#include <project_vertex>
	#include <logdepthbuf_vertex>
	#include <clipping_planes_vertex>
	vViewPosition = - mvPosition.xyz;
	#include <worldpos_vertex>
	#include <envmap_vertex>
	#include <shadowmap_vertex>
	#include <fog_vertex>
}`,av=`#define PHONG
uniform vec3 diffuse;
uniform vec3 emissive;
uniform vec3 specular;
uniform float shininess;
uniform float opacity;
#include <common>
#include <dithering_pars_fragment>
#include <color_pars_fragment>
#include <uv_pars_fragment>
#include <map_pars_fragment>
#include <alphamap_pars_fragment>
#include <alphatest_pars_fragment>
#include <alphahash_pars_fragment>
#include <aomap_pars_fragment>
#include <lightmap_pars_fragment>
#include <emissivemap_pars_fragment>
#include <envmap_common_pars_fragment>
#include <envmap_pars_fragment>
#include <envmap_physical_pars_fragment>
#include <fog_pars_fragment>
#include <bsdfs>
#include <lights_pars_begin>
#include <normal_pars_fragment>
#include <lights_phong_pars_fragment>
#include <shadowmap_pars_fragment>
#include <bumpmap_pars_fragment>
#include <normalmap_pars_fragment>
#include <specularmap_pars_fragment>
#include <logdepthbuf_pars_fragment>
#include <clipping_planes_pars_fragment>
void main() {
	vec4 diffuseColor = vec4( diffuse, opacity );
	#include <clipping_planes_fragment>
	ReflectedLight reflectedLight = ReflectedLight( vec3( 0.0 ), vec3( 0.0 ), vec3( 0.0 ), vec3( 0.0 ) );
	vec3 totalEmissiveRadiance = emissive;
	#include <logdepthbuf_fragment>
	#include <map_fragment>
	#include <color_fragment>
	#include <alphamap_fragment>
	#include <alphatest_fragment>
	#include <alphahash_fragment>
	#include <specularmap_fragment>
	#include <normal_fragment_begin>
	#include <normal_fragment_maps>
	#include <emissivemap_fragment>
	#include <lights_phong_fragment>
	#include <lights_fragment_begin>
	#include <lights_fragment_maps>
	#include <lights_fragment_end>
	#include <aomap_fragment>
	vec3 outgoingLight = reflectedLight.directDiffuse + reflectedLight.indirectDiffuse + reflectedLight.directSpecular + reflectedLight.indirectSpecular + totalEmissiveRadiance;
	#include <envmap_fragment>
	#include <opaque_fragment>
	#include <tonemapping_fragment>
	#include <colorspace_fragment>
	#include <fog_fragment>
	#include <premultiplied_alpha_fragment>
	#include <dithering_fragment>
}`,lv=`#define STANDARD
varying vec3 vViewPosition;
#ifdef USE_TRANSMISSION
	varying vec3 vWorldPosition;
#endif
#include <common>
#include <batching_pars_vertex>
#include <uv_pars_vertex>
#include <displacementmap_pars_vertex>
#include <color_pars_vertex>
#include <fog_pars_vertex>
#include <normal_pars_vertex>
#include <morphtarget_pars_vertex>
#include <skinning_pars_vertex>
#include <shadowmap_pars_vertex>
#include <logdepthbuf_pars_vertex>
#include <clipping_planes_pars_vertex>
void main() {
	#include <uv_vertex>
	#include <color_vertex>
	#include <morphinstance_vertex>
	#include <morphcolor_vertex>
	#include <batching_vertex>
	#include <beginnormal_vertex>
	#include <morphnormal_vertex>
	#include <skinbase_vertex>
	#include <skinnormal_vertex>
	#include <defaultnormal_vertex>
	#include <normal_vertex>
	#include <begin_vertex>
	#include <morphtarget_vertex>
	#include <skinning_vertex>
	#include <displacementmap_vertex>
	#include <project_vertex>
	#include <logdepthbuf_vertex>
	#include <clipping_planes_vertex>
	vViewPosition = - mvPosition.xyz;
	#include <worldpos_vertex>
	#include <shadowmap_vertex>
	#include <fog_vertex>
#ifdef USE_TRANSMISSION
	vWorldPosition = worldPosition.xyz;
#endif
}`,cv=`#define STANDARD
#ifdef PHYSICAL
	#define IOR
	#define USE_SPECULAR
#endif
uniform vec3 diffuse;
uniform vec3 emissive;
uniform float roughness;
uniform float metalness;
uniform float opacity;
#ifdef IOR
	uniform float ior;
#endif
#ifdef USE_SPECULAR
	uniform float specularIntensity;
	uniform vec3 specularColor;
	#ifdef USE_SPECULAR_COLORMAP
		uniform sampler2D specularColorMap;
	#endif
	#ifdef USE_SPECULAR_INTENSITYMAP
		uniform sampler2D specularIntensityMap;
	#endif
#endif
#ifdef USE_CLEARCOAT
	uniform float clearcoat;
	uniform float clearcoatRoughness;
#endif
#ifdef USE_DIFFUSE_ROUGHNESS
	uniform float diffuseRoughness;
	#ifdef USE_DIFFUSE_ROUGHNESSMAP
		uniform sampler2D diffuseRoughnessMap;
	#endif
#endif
#ifdef USE_DISPERSION
	uniform float dispersion;
#endif
#ifdef USE_RETROREFLECTION
	uniform float retroreflectivity;
#endif
#ifdef USE_IRIDESCENCE
	uniform float iridescence;
	uniform float iridescenceIOR;
	uniform float iridescenceThicknessMinimum;
	uniform float iridescenceThicknessMaximum;
#endif
#ifdef USE_SHEEN
	uniform vec3 sheenColor;
	uniform float sheenRoughness;
	#ifdef USE_SHEEN_COLORMAP
		uniform sampler2D sheenColorMap;
	#endif
	#ifdef USE_SHEEN_ROUGHNESSMAP
		uniform sampler2D sheenRoughnessMap;
	#endif
#endif
#ifdef USE_ANISOTROPY
	uniform vec2 anisotropyVector;
	#ifdef USE_ANISOTROPYMAP
		uniform sampler2D anisotropyMap;
	#endif
#endif
varying vec3 vViewPosition;
#include <common>
#include <dithering_pars_fragment>
#include <color_pars_fragment>
#include <uv_pars_fragment>
#include <map_pars_fragment>
#include <alphamap_pars_fragment>
#include <alphatest_pars_fragment>
#include <alphahash_pars_fragment>
#include <aomap_pars_fragment>
#include <lightmap_pars_fragment>
#include <emissivemap_pars_fragment>
#include <iridescence_fragment>
#include <envmap_common_pars_fragment>
#include <envmap_physical_pars_fragment>
#include <fog_pars_fragment>
#include <lights_pars_begin>
#include <normal_pars_fragment>
#include <lights_physical_pars_fragment>
#include <transmission_pars_fragment>
#include <shadowmap_pars_fragment>
#include <bumpmap_pars_fragment>
#include <normalmap_pars_fragment>
#include <clearcoat_pars_fragment>
#include <iridescence_pars_fragment>
#include <roughnessmap_pars_fragment>
#include <metalnessmap_pars_fragment>
#include <logdepthbuf_pars_fragment>
#include <clipping_planes_pars_fragment>
void main() {
	vec4 diffuseColor = vec4( diffuse, opacity );
	#include <clipping_planes_fragment>
	ReflectedLight reflectedLight = ReflectedLight( vec3( 0.0 ), vec3( 0.0 ), vec3( 0.0 ), vec3( 0.0 ) );
	vec3 totalEmissiveRadiance = emissive;
	#include <logdepthbuf_fragment>
	#include <map_fragment>
	#include <color_fragment>
	#include <alphamap_fragment>
	#include <alphatest_fragment>
	#include <alphahash_fragment>
	#include <roughnessmap_fragment>
	#include <metalnessmap_fragment>
	#include <normal_fragment_begin>
	#include <normal_fragment_maps>
	#include <clearcoat_normal_fragment_begin>
	#include <clearcoat_normal_fragment_maps>
	#include <emissivemap_fragment>
	#include <lights_physical_fragment>
	#include <lights_fragment_begin>
	#include <lights_fragment_maps>
	#include <lights_fragment_end>
	#include <aomap_fragment>
	vec3 totalDiffuse = reflectedLight.directDiffuse + reflectedLight.indirectDiffuse;
	vec3 totalSpecular = reflectedLight.directSpecular + reflectedLight.indirectSpecular;
	#include <transmission_fragment>
	vec3 outgoingLight = totalDiffuse + totalSpecular + totalEmissiveRadiance;
	#ifdef USE_SHEEN
 
		outgoingLight = outgoingLight + sheenSpecularDirect + sheenSpecularIndirect;
 
 	#endif
	#ifdef USE_CLEARCOAT
		float dotNVcc = saturate( dot( geometryClearcoatNormal, geometryViewDir ) );
		vec3 Fcc = F_Schlick( material.clearcoatF0, material.clearcoatF90, dotNVcc );
		outgoingLight = outgoingLight * ( 1.0 - material.clearcoat * Fcc ) + ( clearcoatSpecularDirect + clearcoatSpecularIndirect ) * material.clearcoat;
	#endif
	#include <opaque_fragment>
	#include <tonemapping_fragment>
	#include <colorspace_fragment>
	#include <fog_fragment>
	#include <premultiplied_alpha_fragment>
	#include <dithering_fragment>
}`,hv=`#define TOON
varying vec3 vViewPosition;
#include <common>
#include <batching_pars_vertex>
#include <uv_pars_vertex>
#include <displacementmap_pars_vertex>
#include <color_pars_vertex>
#include <fog_pars_vertex>
#include <normal_pars_vertex>
#include <morphtarget_pars_vertex>
#include <skinning_pars_vertex>
#include <shadowmap_pars_vertex>
#include <logdepthbuf_pars_vertex>
#include <clipping_planes_pars_vertex>
void main() {
	#include <uv_vertex>
	#include <color_vertex>
	#include <morphinstance_vertex>
	#include <morphcolor_vertex>
	#include <batching_vertex>
	#include <beginnormal_vertex>
	#include <morphnormal_vertex>
	#include <skinbase_vertex>
	#include <skinnormal_vertex>
	#include <defaultnormal_vertex>
	#include <normal_vertex>
	#include <begin_vertex>
	#include <morphtarget_vertex>
	#include <skinning_vertex>
	#include <displacementmap_vertex>
	#include <project_vertex>
	#include <logdepthbuf_vertex>
	#include <clipping_planes_vertex>
	vViewPosition = - mvPosition.xyz;
	#include <worldpos_vertex>
	#include <shadowmap_vertex>
	#include <fog_vertex>
}`,uv=`#define TOON
uniform vec3 diffuse;
uniform vec3 emissive;
uniform float opacity;
#include <common>
#include <dithering_pars_fragment>
#include <color_pars_fragment>
#include <uv_pars_fragment>
#include <map_pars_fragment>
#include <alphamap_pars_fragment>
#include <alphatest_pars_fragment>
#include <alphahash_pars_fragment>
#include <aomap_pars_fragment>
#include <lightmap_pars_fragment>
#include <emissivemap_pars_fragment>
#include <gradientmap_pars_fragment>
#include <fog_pars_fragment>
#include <bsdfs>
#include <lights_pars_begin>
#include <normal_pars_fragment>
#include <lights_toon_pars_fragment>
#include <shadowmap_pars_fragment>
#include <bumpmap_pars_fragment>
#include <normalmap_pars_fragment>
#include <logdepthbuf_pars_fragment>
#include <clipping_planes_pars_fragment>
void main() {
	vec4 diffuseColor = vec4( diffuse, opacity );
	#include <clipping_planes_fragment>
	ReflectedLight reflectedLight = ReflectedLight( vec3( 0.0 ), vec3( 0.0 ), vec3( 0.0 ), vec3( 0.0 ) );
	vec3 totalEmissiveRadiance = emissive;
	#include <logdepthbuf_fragment>
	#include <map_fragment>
	#include <color_fragment>
	#include <alphamap_fragment>
	#include <alphatest_fragment>
	#include <alphahash_fragment>
	#include <normal_fragment_begin>
	#include <normal_fragment_maps>
	#include <emissivemap_fragment>
	#include <lights_toon_fragment>
	#include <lights_fragment_begin>
	#include <lights_fragment_maps>
	#include <lights_fragment_end>
	#include <aomap_fragment>
	vec3 outgoingLight = reflectedLight.directDiffuse + reflectedLight.indirectDiffuse + totalEmissiveRadiance;
	#include <opaque_fragment>
	#include <tonemapping_fragment>
	#include <colorspace_fragment>
	#include <fog_fragment>
	#include <premultiplied_alpha_fragment>
	#include <dithering_fragment>
}`,dv=`uniform float size;
uniform float scale;
#include <common>
#include <color_pars_vertex>
#include <fog_pars_vertex>
#include <morphtarget_pars_vertex>
#include <logdepthbuf_pars_vertex>
#include <clipping_planes_pars_vertex>
#ifdef USE_POINTS_UV
	varying vec2 vUv;
	uniform mat3 uvTransform;
#endif
void main() {
	#ifdef USE_POINTS_UV
		vUv = ( uvTransform * vec3( uv, 1 ) ).xy;
	#endif
	#include <color_vertex>
	#include <morphinstance_vertex>
	#include <morphcolor_vertex>
	#include <begin_vertex>
	#include <morphtarget_vertex>
	#include <project_vertex>
	gl_PointSize = size;
	#ifdef USE_SIZEATTENUATION
		bool isPerspective = isPerspectiveMatrix( projectionMatrix );
		if ( isPerspective ) gl_PointSize *= ( scale / - mvPosition.z );
	#endif
	#include <logdepthbuf_vertex>
	#include <clipping_planes_vertex>
	#include <worldpos_vertex>
	#include <fog_vertex>
}`,fv=`uniform vec3 diffuse;
uniform float opacity;
#include <common>
#include <color_pars_fragment>
#include <map_particle_pars_fragment>
#include <alphatest_pars_fragment>
#include <alphahash_pars_fragment>
#include <fog_pars_fragment>
#include <logdepthbuf_pars_fragment>
#include <clipping_planes_pars_fragment>
void main() {
	vec4 diffuseColor = vec4( diffuse, opacity );
	#include <clipping_planes_fragment>
	vec3 outgoingLight = vec3( 0.0 );
	#include <logdepthbuf_fragment>
	#include <map_particle_fragment>
	#include <color_fragment>
	#include <alphatest_fragment>
	#include <alphahash_fragment>
	outgoingLight = diffuseColor.rgb;
	#include <opaque_fragment>
	#include <tonemapping_fragment>
	#include <colorspace_fragment>
	#include <fog_fragment>
	#include <premultiplied_alpha_fragment>
}`,pv=`#include <common>
#include <batching_pars_vertex>
#include <fog_pars_vertex>
#include <morphtarget_pars_vertex>
#include <skinning_pars_vertex>
#include <logdepthbuf_pars_vertex>
#include <shadowmap_pars_vertex>
void main() {
	#include <batching_vertex>
	#include <beginnormal_vertex>
	#include <morphinstance_vertex>
	#include <morphnormal_vertex>
	#include <skinbase_vertex>
	#include <skinnormal_vertex>
	#include <defaultnormal_vertex>
	#include <begin_vertex>
	#include <morphtarget_vertex>
	#include <skinning_vertex>
	#include <project_vertex>
	#include <logdepthbuf_vertex>
	#include <worldpos_vertex>
	#include <shadowmap_vertex>
	#include <fog_vertex>
}`,mv=`uniform vec3 color;
uniform float opacity;
#include <common>
#include <fog_pars_fragment>
#include <bsdfs>
#include <lights_pars_begin>
#include <logdepthbuf_pars_fragment>
#include <shadowmap_pars_fragment>
#include <shadowmask_pars_fragment>
void main() {
	#include <logdepthbuf_fragment>
	gl_FragColor = vec4( color, opacity * ( 1.0 - getShadowMask() ) );
	#include <tonemapping_fragment>
	#include <colorspace_fragment>
	#include <fog_fragment>
	#include <premultiplied_alpha_fragment>
}`,gv=`uniform float rotation;
uniform vec2 center;
#include <common>
#include <uv_pars_vertex>
#include <fog_pars_vertex>
#include <logdepthbuf_pars_vertex>
#include <clipping_planes_pars_vertex>
void main() {
	#include <uv_vertex>
	vec4 mvPosition = modelViewMatrix[ 3 ];
	vec2 scale = vec2( length( modelMatrix[ 0 ].xyz ), length( modelMatrix[ 1 ].xyz ) );
	#ifndef USE_SIZEATTENUATION
		bool isPerspective = isPerspectiveMatrix( projectionMatrix );
		if ( isPerspective ) scale *= - mvPosition.z;
	#endif
	vec2 alignedPosition = ( position.xy - ( center - vec2( 0.5 ) ) ) * scale;
	vec2 rotatedPosition;
	rotatedPosition.x = cos( rotation ) * alignedPosition.x - sin( rotation ) * alignedPosition.y;
	rotatedPosition.y = sin( rotation ) * alignedPosition.x + cos( rotation ) * alignedPosition.y;
	mvPosition.xy += rotatedPosition;
	gl_Position = projectionMatrix * mvPosition;
	#include <logdepthbuf_vertex>
	#include <clipping_planes_vertex>
	#include <fog_vertex>
}`,xv=`uniform vec3 diffuse;
uniform float opacity;
#include <common>
#include <uv_pars_fragment>
#include <map_pars_fragment>
#include <alphamap_pars_fragment>
#include <alphatest_pars_fragment>
#include <alphahash_pars_fragment>
#include <fog_pars_fragment>
#include <logdepthbuf_pars_fragment>
#include <clipping_planes_pars_fragment>
void main() {
	vec4 diffuseColor = vec4( diffuse, opacity );
	#include <clipping_planes_fragment>
	vec3 outgoingLight = vec3( 0.0 );
	#include <logdepthbuf_fragment>
	#include <map_fragment>
	#include <alphamap_fragment>
	#include <alphatest_fragment>
	#include <alphahash_fragment>
	outgoingLight = diffuseColor.rgb;
	#include <opaque_fragment>
	#include <tonemapping_fragment>
	#include <colorspace_fragment>
	#include <fog_fragment>
}`,He={alphahash_fragment:kx,alphahash_pars_fragment:zx,alphamap_fragment:Vx,alphamap_pars_fragment:Gx,alphatest_fragment:Hx,alphatest_pars_fragment:Wx,aomap_fragment:Xx,aomap_pars_fragment:Yx,batching_pars_vertex:qx,batching_vertex:$x,begin_vertex:Zx,beginnormal_vertex:jx,bsdfs:Jx,iridescence_fragment:Kx,bumpmap_pars_fragment:Qx,clipping_planes_fragment:ey,clipping_planes_pars_fragment:ty,clipping_planes_pars_vertex:ny,clipping_planes_vertex:iy,color_fragment:sy,color_pars_fragment:ry,color_pars_vertex:oy,color_vertex:ay,common:ly,defaultnormal_vertex:cy,displacementmap_pars_vertex:hy,displacementmap_vertex:uy,emissivemap_fragment:dy,emissivemap_pars_fragment:fy,colorspace_fragment:py,colorspace_pars_fragment:my,envmap_fragment:gy,envmap_common_pars_fragment:xy,envmap_pars_fragment:yy,envmap_pars_vertex:_y,envmap_physical_pars_fragment:Py,envmap_vertex:vy,fog_vertex:by,fog_pars_vertex:Sy,fog_fragment:My,fog_pars_fragment:wy,gradientmap_pars_fragment:Ey,lightmap_pars_fragment:Ay,lights_lambert_fragment:Ty,lights_lambert_pars_fragment:Ry,lights_pars_begin:Cy,lights_toon_fragment:Iy,lights_toon_pars_fragment:Ly,lights_phong_fragment:Dy,lights_phong_pars_fragment:Ny,lights_physical_fragment:Uy,lights_physical_pars_fragment:Fy,lights_fragment_begin:Oy,lights_fragment_maps:By,lights_fragment_end:ky,lightprobes_pars_fragment:zy,logdepthbuf_fragment:Vy,logdepthbuf_pars_fragment:Gy,logdepthbuf_pars_vertex:Hy,logdepthbuf_vertex:Wy,map_fragment:Xy,map_pars_fragment:Yy,map_particle_fragment:qy,map_particle_pars_fragment:$y,metalnessmap_fragment:Zy,metalnessmap_pars_fragment:jy,morphinstance_vertex:Jy,morphcolor_vertex:Ky,morphnormal_vertex:Qy,morphtarget_pars_vertex:e_,morphtarget_vertex:t_,normal_fragment_begin:n_,normal_fragment_maps:i_,normal_pars_fragment:s_,normal_pars_vertex:r_,normal_vertex:o_,normalmap_pars_fragment:a_,clearcoat_normal_fragment_begin:l_,clearcoat_normal_fragment_maps:c_,clearcoat_pars_fragment:h_,iridescence_pars_fragment:u_,opaque_fragment:d_,packing:f_,premultiplied_alpha_fragment:p_,project_vertex:m_,dithering_fragment:g_,dithering_pars_fragment:x_,roughnessmap_fragment:y_,roughnessmap_pars_fragment:__,shadowmap_pars_fragment:v_,shadowmap_pars_vertex:b_,shadowmap_vertex:S_,shadowmask_pars_fragment:M_,skinbase_vertex:w_,skinning_pars_vertex:E_,skinning_vertex:A_,skinnormal_vertex:T_,specularmap_fragment:R_,specularmap_pars_fragment:C_,tonemapping_fragment:P_,tonemapping_pars_fragment:I_,transmission_fragment:L_,transmission_pars_fragment:D_,uv_pars_fragment:N_,uv_pars_vertex:U_,uv_vertex:F_,worldpos_vertex:O_,background_vert:B_,background_frag:k_,backgroundCube_vert:z_,backgroundCube_frag:V_,cube_vert:G_,cube_frag:H_,depth_vert:W_,depth_frag:X_,distance_vert:Y_,distance_frag:q_,equirect_vert:$_,equirect_frag:Z_,linedashed_vert:j_,linedashed_frag:J_,meshbasic_vert:K_,meshbasic_frag:Q_,meshlambert_vert:ev,meshlambert_frag:tv,meshmatcap_vert:nv,meshmatcap_frag:iv,meshnormal_vert:sv,meshnormal_frag:rv,meshphong_vert:ov,meshphong_frag:av,meshphysical_vert:lv,meshphysical_frag:cv,meshtoon_vert:hv,meshtoon_frag:uv,points_vert:dv,points_frag:fv,shadow_vert:pv,shadow_frag:mv,sprite_vert:gv,sprite_frag:xv},po=class extends cn{constructor(e=1,t={}){super(e,e,t),this.isWebGLCubeRenderTarget=!0;let n={width:e,height:e,depth:1},s=[n,n,n,n,n,n];this.texture=new Br(s),this._setTextureOptions(t),this.texture.isRenderTargetTexture=!0}fromEquirectangularTexture(e,t){this.texture.type=t.type,this.texture.colorSpace=t.colorSpace,this.texture.generateMipmaps=t.generateMipmaps,this.texture.minFilter=t.minFilter,this.texture.magFilter=t.magFilter;let n={uniforms:{tEquirect:{value:null}},vertexShader:`

				varying vec3 vWorldDirection;

				vec3 transformDirection( in vec3 dir, in mat4 matrix ) {

					return normalize( ( matrix * vec4( dir, 0.0 ) ).xyz );

				}

				void main() {

					vWorldDirection = transformDirection( position, modelMatrix );

					#include <begin_vertex>
					#include <project_vertex>

				}
			`,fragmentShader:`

				uniform sampler2D tEquirect;

				varying vec3 vWorldDirection;

				#include <common>

				void main() {

					vec3 direction = normalize( vWorldDirection );

					vec2 sampleUV = equirectUv( direction );

					gl_FragColor = texture2D( tEquirect, sampleUV );

				}
			`},s=new jn(5,5,5),r=new gt({name:"CubemapFromEquirect",uniforms:hs(n.uniforms),vertexShader:n.vertexShader,fragmentShader:n.fragmentShader,side:Ot,blending:os});r.uniforms.tEquirect.value=t;let o=new ot(s,r),a=t.minFilter;return t.minFilter===ls&&(t.minFilter=Kt),new Ws(1,10,this).update(e,o),t.minFilter=a,o.geometry.dispose(),o.material.dispose(),this}clear(e,t=!0,n=!0,s=!0){let r=e.getRenderTarget();for(let o=0;o<6;o++)e.setRenderTarget(this,o),e.clear(t,n,s);e.setRenderTarget(r)}},kl=class{constructor(e,t){this._renderer=e,this._name=t,this._cubeCamera=new Ws(1,10,null),this._boxMesh=new ot(new jn(5,5,5),null),this._cubemapMaterial=null,this._equirectMaterial=null}fromTexture(e,t){let n;return e.mapping===xi||e.mapping===zi?(this._cubemapMaterial===null&&(this._cubemapMaterial=np(this._name)),n=this._cubemapMaterial,n.uniforms.flipEnvMap.value=e.isRenderTargetTexture===!1?-1:1):(this._equirectMaterial===null&&(this._equirectMaterial=tp(this._name)),n=this._equirectMaterial),n.uniforms.envMap.value=e,this.render(t,0,n),t}render(e,t,n){let s=this._boxMesh,r=this._cubeCamera;s.material=n,r.renderTarget=e,r.activeMipmapLevel=t;let o=e.width>>t;e.viewport.set(0,0,o,o),r.update(this._renderer,s),e.viewport.set(0,0,e.width,e.height)}compileCubemapShader(){this._cubemapMaterial===null&&(this._cubemapMaterial=np(this._name),this._compileMaterial(this._cubemapMaterial))}compileEquirectangularShader(){this._equirectMaterial===null&&(this._equirectMaterial=tp(this._name),this._compileMaterial(this._equirectMaterial))}dispose(){this._cubemapMaterial!==null&&this._cubemapMaterial.dispose(),this._equirectMaterial!==null&&this._equirectMaterial.dispose(),this._boxMesh.geometry.dispose()}_compileMaterial(e){this._boxMesh.material=e,this._renderer.compile(this._boxMesh,this._cubeCamera.children[0])}};function zl(i,e,t){return new po(i,{minFilter:ls,generateMipmaps:e,type:kn,colorSpace:Ar,depthBuffer:t})}function js(i,e,t){return new gt({name:i,uniforms:e,vertexShader:He.cube_vert,fragmentShader:t,side:Ot,blending:os,depthTest:!1,depthWrite:!1})}function tp(i){return js(i+"EquirectangularToCubemap",{envMap:{value:null}},`

		varying vec3 vWorldDirection;

		uniform sampler2D envMap;

		#include <common>

		void main() {

			// Average four subpixel samples to preserve small, bright features.
			vec3 direction = normalize( vWorldDirection );
			vec3 dx = dFdx( direction ) * 0.25;
			vec3 dy = dFdy( direction ) * 0.25;

			vec3 color = textureLod( envMap, equirectUv( normalize( direction - dx - dy ) ), 0.0 ).rgb;
			color += textureLod( envMap, equirectUv( normalize( direction + dx - dy ) ), 0.0 ).rgb;
			color += textureLod( envMap, equirectUv( normalize( direction - dx + dy ) ), 0.0 ).rgb;
			color += textureLod( envMap, equirectUv( normalize( direction + dx + dy ) ), 0.0 ).rgb;
			gl_FragColor = vec4( color * 0.25, 1.0 );

		}
	`)}function np(i){return js(i+"CubemapToCubemap",{envMap:{value:null},flipEnvMap:{value:-1}},`

		varying vec3 vWorldDirection;

		uniform samplerCube envMap;
		uniform float flipEnvMap;

		void main() {

			gl_FragColor = vec4( textureLod( envMap, vec3( flipEnvMap * vWorldDirection.x, vWorldDirection.yz ), 0.0 ).rgb, 1.0 );

		}
	`)}var yv=256,ip=256,_v=512,uu=class{constructor(e){this._cubeMapGenerator=new kl(e,"BackgroundBlur"),this._sourceTarget=null,this._blurMaterial=null}fromTexture(e,t,n=null){let s=t*9-1,r=(s<0?Math.max(s+1,0):Math.pow(2,s))/64,o=Math.min(Math.max(lo(6/r),16),yv),a=Math.min(2*o,ip),l=2/a,c=2/o,h=Math.max(Math.sqrt(Math.max(r*r-c*c/3-l*l/6,0)),.25*c);n!==null&&n.width!==o&&(n.dispose(),n=null),n===null&&(n=zl(o,!1,!1),n.texture.minFilter=Kt);let d=this._getSourceTarget(e);this._blurMaterial===null&&(this._blurMaterial=vv());let u=this._blurMaterial.uniforms;return u.envMap.value=d.texture,u.falloff.value=-.5/(h*h),u.level.value=Math.log2(d.width/a),u.sourceSize.value=a,u.radius.value=o>16?Math.ceil(4*h/l):0,this._cubeMapGenerator.render(n,0,this._blurMaterial),n}dispose(){this._sourceTarget!==null&&this._sourceTarget.dispose(),this._blurMaterial!==null&&this._blurMaterial.dispose(),this._cubeMapGenerator.dispose()}_getSourceTarget(e){let t=e.image,s=e.mapping===xi||e.mapping===zi?t[0].width||t[0].image.width:t.width/8,r=Math.min(Math.max(lo(s),ip),_v);return this._sourceTarget!==null&&this._sourceTarget.width!==r&&(this._sourceTarget.dispose(),this._sourceTarget=null),this._sourceTarget===null&&(this._sourceTarget=zl(r,!0,!1)),this._cubeMapGenerator.fromTexture(e,this._sourceTarget),this._sourceTarget}};function vv(){return js("BackgroundBlur",{envMap:{value:null},falloff:{value:0},level:{value:0},sourceSize:{value:0},radius:{value:0}},`

		#include <common>

		uniform samplerCube envMap;
		uniform float falloff;
		uniform float level;
		uniform int sourceSize;
		uniform int radius;

		varying vec3 vWorldDirection;

		// The texels of a cube map get smaller towards the edges of a face.
		// Taps read a coarser level there, so that they do not skip texels.
		vec3 sampleSource( vec3 tap ) {

			vec3 a = abs( tap );

			float m = max( a.x, max( a.y, a.z ) );

			return textureLod( envMap, tap, m < 1.0 ? level - 2.0 * log2( m ) : level ).rgb;

		}

		void main() {

			vec3 direction = normalize( vWorldDirection );
			float spacing = 2.0 / float( sourceSize );
			vec3 color = vec3( 0.0 );
			float weightSum = 0.0;

			if ( radius > 0 ) {

				vec3 up = abs( direction.z ) < 0.999 ? vec3( 0.0, 0.0, 1.0 ) : vec3( 1.0, 0.0, 0.0 );
				vec3 tangent = normalize( cross( up, direction ) );
				vec3 bitangent = cross( direction, tangent );

				// Weight tangent-plane taps by angular Gaussian and solid angle.
				// Uniform bounds prevent loop unrolling.
				int radius2 = radius * radius;

				for ( int i = - radius; i <= radius; i ++ ) {

					int jMax = int( sqrt( float( radius2 - i * i ) + 0.5 ) );
					float ox = float( i ) * spacing;
					vec3 row = direction + ox * tangent;

					for ( int j = 0; j <= jMax; j ++ ) {

						float oy = float( j ) * spacing;
						float r2 = ox * ox + oy * oy;
						float theta = atan( sqrt( r2 ) );
						float invR = inversesqrt( 1.0 + r2 );
						float weight = exp( falloff * theta * theta ) * invR * invR * invR;
						vec3 dy = oy * bitangent;

						color += weight * sampleSource( row + dy );
						weightSum += weight;

						// Mirrored taps share Gaussian and solid angle weights.
						if ( j > 0 ) {

							color += weight * sampleSource( row - dy );
							weightSum += weight;

						}

					}

				}

			} else {

				// Wide blurs pair every texel of the source with its antipode.
				for ( int axis = 0; axis < 3; axis ++ ) {

					for ( int y = 0; y < sourceSize; y ++ ) {

						for ( int x = 0; x < sourceSize; x ++ ) {

							vec2 st = ( vec2( float( x ), float( y ) ) + 0.5 ) * spacing - 1.0;

							vec3 d = axis == 0 ? vec3( 1.0, st ) : axis == 1 ? vec3( st.x, 1.0, st.y ) : vec3( st, 1.0 );
							float r2 = dot( d, d );
							float solidAngle = inversesqrt( r2 * r2 * r2 );
							float theta = acos( clamp( dot( direction, d * inversesqrt( r2 ) ), - 1.0, 1.0 ) );
							float weight = exp( falloff * theta * theta ) * solidAngle;

							color += weight * textureLod( envMap, d, level ).rgb;
							weightSum += weight;

							theta = PI - theta;
							weight = exp( falloff * theta * theta ) * solidAngle;

							color += weight * textureLod( envMap, - d, level ).rgb;
							weightSum += weight;

						}

					}

				}

			}

			gl_FragColor = vec4( color / weightSum, 1.0 );

		}
	`)}var de={common:{diffuse:{value:new Ge(16777215)},opacity:{value:1},map:{value:null},mapTransform:{value:new Ue},alphaMap:{value:null},alphaMapTransform:{value:new Ue},alphaTest:{value:0}},specularmap:{specularMap:{value:null},specularMapTransform:{value:new Ue}},envmap:{envMap:{value:null},envMapRotation:{value:new Ue},reflectivity:{value:1},ior:{value:1.5},refractionRatio:{value:.98},dfgLUT:{value:null}},aomap:{aoMap:{value:null},aoMapIntensity:{value:1},aoMapTransform:{value:new Ue}},lightmap:{lightMap:{value:null},lightMapIntensity:{value:1},lightMapTransform:{value:new Ue}},bumpmap:{bumpMap:{value:null},bumpMapTransform:{value:new Ue},bumpScale:{value:1}},normalmap:{normalMap:{value:null},normalMapTransform:{value:new Ue},normalScale:{value:new ve(1,1)}},displacementmap:{displacementMap:{value:null},displacementMapTransform:{value:new Ue},displacementScale:{value:1},displacementBias:{value:0}},emissivemap:{emissiveMap:{value:null},emissiveMapTransform:{value:new Ue}},metalnessmap:{metalnessMap:{value:null},metalnessMapTransform:{value:new Ue}},roughnessmap:{roughnessMap:{value:null},roughnessMapTransform:{value:new Ue}},gradientmap:{gradientMap:{value:null}},fog:{fogDensity:{value:25e-5},fogNear:{value:1},fogFar:{value:2e3},fogColor:{value:new Ge(16777215)}},lights:{ambientLightColor:{value:[]},sunLights:{value:[],properties:{direction:{},color:{}}},sunLightShadows:{value:[],properties:{shadowIntensity:1,shadowBias:{},shadowNormalBias:{},shadowRadius:{},shadowMapSize:{}}},sunShadowMatrix:{value:[]},sunShadowCascade:{value:[]},directionalLights:{value:[],properties:{direction:{},color:{}}},directionalLightShadows:{value:[],properties:{shadowIntensity:1,shadowBias:{},shadowNormalBias:{},shadowRadius:{},shadowMapSize:{}}},directionalShadowMatrix:{value:[]},spotLights:{value:[],properties:{color:{},position:{},direction:{},distance:{},coneCos:{},penumbraCos:{},decay:{}}},spotLightShadows:{value:[],properties:{shadowIntensity:1,shadowBias:{},shadowNormalBias:{},shadowRadius:{},shadowMapSize:{}}},spotLightMap:{value:[]},spotLightMatrix:{value:[]},pointLights:{value:[],properties:{color:{},position:{},decay:{},distance:{}}},pointLightShadows:{value:[],properties:{shadowIntensity:1,shadowBias:{},shadowNormalBias:{},shadowRadius:{},shadowMapSize:{},shadowCameraNear:{},shadowCameraFar:{}}},pointShadowMatrix:{value:[]},hemisphereLights:{value:[],properties:{direction:{},skyColor:{},groundColor:{}}},rectAreaLights:{value:[],properties:{color:{},position:{},width:{},height:{}}},ltc_1:{value:null},ltc_2:{value:null},probesSH:{value:[]},probesMin:{value:[]},probesMax:{value:[]},probesResolution:{value:[]},probesIntensity:{value:[]}},points:{diffuse:{value:new Ge(16777215)},opacity:{value:1},size:{value:1},scale:{value:1},map:{value:null},alphaMap:{value:null},alphaMapTransform:{value:new Ue},alphaTest:{value:0},uvTransform:{value:new Ue}},sprite:{diffuse:{value:new Ge(16777215)},opacity:{value:1},center:{value:new ve(.5,.5)},rotation:{value:0},map:{value:null},mapTransform:{value:new Ue},alphaMap:{value:null},alphaMapTransform:{value:new Ue},alphaTest:{value:0}}},Qt={basic:{uniforms:Xt([de.common,de.specularmap,de.envmap,de.aomap,de.lightmap,de.fog]),vertexShader:He.meshbasic_vert,fragmentShader:He.meshbasic_frag},lambert:{uniforms:Xt([de.common,de.specularmap,de.envmap,de.aomap,de.lightmap,de.emissivemap,de.bumpmap,de.normalmap,de.displacementmap,de.fog,de.lights,{emissive:{value:new Ge(0)},envMapIntensity:{value:1}}]),vertexShader:He.meshlambert_vert,fragmentShader:He.meshlambert_frag},phong:{uniforms:Xt([de.common,de.specularmap,de.envmap,de.aomap,de.lightmap,de.emissivemap,de.bumpmap,de.normalmap,de.displacementmap,de.fog,de.lights,{emissive:{value:new Ge(0)},specular:{value:new Ge(1118481)},shininess:{value:30},envMapIntensity:{value:1}}]),vertexShader:He.meshphong_vert,fragmentShader:He.meshphong_frag},standard:{uniforms:Xt([de.common,de.envmap,de.aomap,de.lightmap,de.emissivemap,de.bumpmap,de.normalmap,de.displacementmap,de.roughnessmap,de.metalnessmap,de.fog,de.lights,{emissive:{value:new Ge(0)},roughness:{value:1},metalness:{value:0},envMapIntensity:{value:1}}]),vertexShader:He.meshphysical_vert,fragmentShader:He.meshphysical_frag},toon:{uniforms:Xt([de.common,de.aomap,de.lightmap,de.emissivemap,de.bumpmap,de.normalmap,de.displacementmap,de.gradientmap,de.fog,de.lights,{emissive:{value:new Ge(0)}}]),vertexShader:He.meshtoon_vert,fragmentShader:He.meshtoon_frag},matcap:{uniforms:Xt([de.common,de.bumpmap,de.normalmap,de.displacementmap,de.fog,{matcap:{value:null}}]),vertexShader:He.meshmatcap_vert,fragmentShader:He.meshmatcap_frag},points:{uniforms:Xt([de.points,de.fog]),vertexShader:He.points_vert,fragmentShader:He.points_frag},dashed:{uniforms:Xt([de.common,de.fog,{scale:{value:1},dashSize:{value:1},totalSize:{value:2}}]),vertexShader:He.linedashed_vert,fragmentShader:He.linedashed_frag},depth:{uniforms:Xt([de.common,de.displacementmap]),vertexShader:He.depth_vert,fragmentShader:He.depth_frag},normal:{uniforms:Xt([de.common,de.bumpmap,de.normalmap,de.displacementmap,{opacity:{value:1}}]),vertexShader:He.meshnormal_vert,fragmentShader:He.meshnormal_frag},sprite:{uniforms:Xt([de.sprite,de.fog]),vertexShader:He.sprite_vert,fragmentShader:He.sprite_frag},background:{uniforms:{uvTransform:{value:new Ue},t2D:{value:null},backgroundIntensity:{value:1}},vertexShader:He.background_vert,fragmentShader:He.background_frag},backgroundCube:{uniforms:{envMap:{value:null},backgroundBlurriness:{value:0},backgroundIntensity:{value:1},backgroundRotation:{value:new Ue}},vertexShader:He.backgroundCube_vert,fragmentShader:He.backgroundCube_frag},cube:{uniforms:{tCube:{value:null},tFlip:{value:-1},opacity:{value:1}},vertexShader:He.cube_vert,fragmentShader:He.cube_frag},equirect:{uniforms:{tEquirect:{value:null}},vertexShader:He.equirect_vert,fragmentShader:He.equirect_frag},distance:{uniforms:Xt([de.common,de.displacementmap,{referencePosition:{value:new R},nearDistance:{value:1},farDistance:{value:1e3}}]),vertexShader:He.distance_vert,fragmentShader:He.distance_frag},shadow:{uniforms:Xt([de.lights,de.fog,{color:{value:new Ge(0)},opacity:{value:1}}]),vertexShader:He.shadow_vert,fragmentShader:He.shadow_frag}};Qt.physical={uniforms:Xt([Qt.standard.uniforms,{clearcoat:{value:0},clearcoatMap:{value:null},clearcoatMapTransform:{value:new Ue},clearcoatNormalMap:{value:null},clearcoatNormalMapTransform:{value:new Ue},clearcoatNormalScale:{value:new ve(1,1)},clearcoatRoughness:{value:0},clearcoatRoughnessMap:{value:null},clearcoatRoughnessMapTransform:{value:new Ue},diffuseRoughness:{value:0},diffuseRoughnessMap:{value:null},diffuseRoughnessMapTransform:{value:new Ue},dispersion:{value:0},retroreflectivity:{value:0},iridescence:{value:0},iridescenceMap:{value:null},iridescenceMapTransform:{value:new Ue},iridescenceIOR:{value:1.3},iridescenceThicknessMinimum:{value:100},iridescenceThicknessMaximum:{value:400},iridescenceThicknessMap:{value:null},iridescenceThicknessMapTransform:{value:new Ue},sheen:{value:0},sheenColor:{value:new Ge(0)},sheenColorMap:{value:null},sheenColorMapTransform:{value:new Ue},sheenRoughness:{value:1},sheenRoughnessMap:{value:null},sheenRoughnessMapTransform:{value:new Ue},transmission:{value:0},transmissionMap:{value:null},transmissionMapTransform:{value:new Ue},transmissionSamplerSize:{value:new ve},transmissionSamplerMap:{value:null},thickness:{value:0},thicknessMap:{value:null},thicknessMapTransform:{value:new Ue},attenuationDistance:{value:0},attenuationColor:{value:new Ge(0)},specularColor:{value:new Ge(1,1,1)},specularColorMap:{value:null},specularColorMapTransform:{value:new Ue},specularIntensity:{value:1},specularIntensityMap:{value:null},specularIntensityMapTransform:{value:new Ue},anisotropyVector:{value:new ve},anisotropyMap:{value:null},anisotropyMapTransform:{value:new Ue}}]),vertexShader:He.meshphysical_vert,fragmentShader:He.meshphysical_frag};var Ol={r:0,b:0,g:0},bv=new Ye,Mp=new Ue;Mp.set(-1,0,0,0,1,0,0,0,1);function Sv(i,e,t,n,s,r){let o=new Ge(0),a=s===!0?0:1,l,c,h=null,d=0,u=null,p=new WeakMap,m=null;function y(T){let w=T.isScene===!0?T.background:null;if(w&&w.isTexture){let g=w.mapping;(g===xi||g===zi||g===eo||g===to)&&T.backgroundBlurriness>0&&w.isPMREMTexture===!1?w=x(T):w=e.get(w)}return w}function x(T){let w=T.background,g=p.get(T);g===void 0&&(g={texture:null,version:0,blurriness:0,renderTarget:null,onTextureDispose:function(){g.texture.removeEventListener("dispose",g.onTextureDispose),g.texture=null,g.renderTarget.dispose(),g.renderTarget=null}},p.set(T,g));let b=T.backgroundBlurriness;if(g.texture!==w||g.version!==w.pmremVersion||g.blurriness!==b){let I=w.image;if(!(I&&(w.isCubeTexture===!0?I.length===6&&I.includes(void 0)===!1:I.height>0)))return null;m===null&&(m=new uu(i)),g.renderTarget=m.fromTexture(w,b,g.renderTarget),g.texture!==w&&(g.texture!==null&&g.texture.removeEventListener("dispose",g.onTextureDispose),w.addEventListener("dispose",g.onTextureDispose),g.texture=w),g.version=w.pmremVersion,g.blurriness=b}return g.renderTarget.texture}function f(T){let w=!1,g=y(T);g===null?E(o,a):g&&g.isColor&&(E(g,1),w=!0);let b=i.xr.getEnvironmentBlendMode();b==="additive"?t.buffers.color.setClear(0,0,0,1,r):b==="alpha-blend"&&t.buffers.color.setClear(0,0,0,0,r),(i.autoClear||w)&&(t.buffers.depth.setTest(!0),t.buffers.depth.setMask(!0),t.buffers.color.setMask(!0),i.clear(i.autoClearColor,i.autoClearDepth,i.autoClearStencil))}function _(T,w){let g=y(w);g&&g.isCubeTexture?(c===void 0&&(c=new ot(new jn(1,1,1),new gt({name:"BackgroundCubeMaterial",uniforms:hs(Qt.backgroundCube.uniforms),vertexShader:Qt.backgroundCube.vertexShader,fragmentShader:Qt.backgroundCube.fragmentShader,side:Ot,depthTest:!1,depthWrite:!1,fog:!1,allowOverride:!1})),c.geometry.deleteAttribute("normal"),c.geometry.deleteAttribute("uv"),c.onBeforeRender=function(b,I,C){this.matrixWorld.copyPosition(C.matrixWorld)},Object.defineProperty(c.material,"envMap",{get:function(){return this.uniforms.envMap.value}}),n.update(c)),c.material.uniforms.envMap.value=g,c.material.uniforms.backgroundBlurriness.value=w.backgroundBlurriness,c.material.uniforms.backgroundIntensity.value=w.backgroundIntensity,c.material.uniforms.backgroundRotation.value.setFromMatrix4(bv.makeRotationFromEuler(w.backgroundRotation)).transpose(),g.isRenderTargetTexture===!1&&c.material.uniforms.backgroundRotation.value.premultiply(Mp),c.material.toneMapped=Je.getTransfer(g.colorSpace)!==it,(h!==g||d!==g.version||u!==i.toneMapping)&&(c.material.needsUpdate=!0,h=g,d=g.version,u=i.toneMapping),c.layers.enableAll(),T.unshift(c,c.geometry,c.material,0,0,null)):g&&g.isTexture&&(l===void 0&&(l=new ot(new gi(2,2),new gt({name:"BackgroundMaterial",uniforms:hs(Qt.background.uniforms),vertexShader:Qt.background.vertexShader,fragmentShader:Qt.background.fragmentShader,side:Kn,depthTest:!1,depthWrite:!1,fog:!1,allowOverride:!1})),l.geometry.deleteAttribute("normal"),Object.defineProperty(l.material,"map",{get:function(){return this.uniforms.t2D.value}}),n.update(l)),l.material.uniforms.t2D.value=g,l.material.uniforms.backgroundIntensity.value=w.backgroundIntensity,l.material.toneMapped=Je.getTransfer(g.colorSpace)!==it,g.matrixAutoUpdate===!0&&g.updateMatrix(),l.material.uniforms.uvTransform.value.copy(g.matrix),(h!==g||d!==g.version||u!==i.toneMapping)&&(l.material.needsUpdate=!0,h=g,d=g.version,u=i.toneMapping),l.layers.enableAll(),T.unshift(l,l.geometry,l.material,0,0,null))}function E(T,w){T.getRGB(Ol,ru(i)),t.buffers.color.setClear(Ol.r,Ol.g,Ol.b,w,r)}function M(){c!==void 0&&(c.geometry.dispose(),c.material.dispose(),c=void 0),l!==void 0&&(l.geometry.dispose(),l.material.dispose(),l=void 0),p=new WeakMap,m!==null&&(m.dispose(),m=null)}return{getClearColor:function(){return o},setClearColor:function(T,w=1){o.set(T),a=w,E(o,a)},getClearAlpha:function(){return a},setClearAlpha:function(T){a=T,E(o,a)},render:f,addToRenderList:_,dispose:M}}function Mv(i,e){let t=i.getParameter(i.MAX_VERTEX_ATTRIBS),n={},s=u(null),r=s,o=!1;function a(U,F,L,k,z){let W=!1,O=d(U,k,L,F);r!==O&&(r=O,c(r.object)),W=p(U,k,L,z),W&&m(U,k,L,z),z!==null&&e.update(z,i.ELEMENT_ARRAY_BUFFER),(W||o)&&(o=!1,M(U,F,L,k),z!==null&&i.bindBuffer(i.ELEMENT_ARRAY_BUFFER,e.get(z).buffer))}function l(){return i.createVertexArray()}function c(U){return i.bindVertexArray(U)}function h(U){return i.deleteVertexArray(U)}function d(U,F,L,k){let z=k.wireframe===!0,W=n[F.id];W===void 0&&(W={},n[F.id]=W);let O=U.isInstancedMesh===!0?U.id:0,Y=W[O];Y===void 0&&(Y={},W[O]=Y);let B=Y[L.id];B===void 0&&(B={},Y[L.id]=B);let q=B[z];return q===void 0&&(q=u(l()),B[z]=q),q}function u(U){let F=[],L=[],k=[];for(let z=0;z<t;z++)F[z]=0,L[z]=0,k[z]=0;return{geometry:null,program:null,wireframe:!1,newAttributes:F,enabledAttributes:L,attributeDivisors:k,object:U,attributes:{},index:null}}function p(U,F,L,k){let z=r.attributes,W=F.attributes,O=0,Y=L.getAttributes();for(let B in Y)if(Y[B].location>=0){let ae=z[B],Q=W[B];if(Q===void 0&&(B==="instanceMatrix"&&U.instanceMatrix&&(Q=U.instanceMatrix),B==="instanceColor"&&U.instanceColor&&(Q=U.instanceColor)),ae===void 0||ae.attribute!==Q||Q&&ae.data!==Q.data)return!0;O++}return r.attributesNum!==O||r.index!==k}function m(U,F,L,k){let z={},W=F.attributes,O=0,Y=L.getAttributes();for(let B in Y)if(Y[B].location>=0){let ae=W[B];ae===void 0&&(B==="instanceMatrix"&&U.instanceMatrix&&(ae=U.instanceMatrix),B==="instanceColor"&&U.instanceColor&&(ae=U.instanceColor));let Q={};Q.attribute=ae,ae&&ae.data&&(Q.data=ae.data),z[B]=Q,O++}r.attributes=z,r.attributesNum=O,r.index=k}function y(){let U=r.newAttributes;for(let F=0,L=U.length;F<L;F++)U[F]=0}function x(U){f(U,0)}function f(U,F){let L=r.newAttributes,k=r.enabledAttributes,z=r.attributeDivisors;L[U]=1,k[U]===0&&(i.enableVertexAttribArray(U),k[U]=1),z[U]!==F&&(i.vertexAttribDivisor(U,F),z[U]=F)}function _(){let U=r.newAttributes,F=r.enabledAttributes;for(let L=0,k=F.length;L<k;L++)F[L]!==U[L]&&(i.disableVertexAttribArray(L),F[L]=0)}function E(U,F,L,k,z,W,O){O===!0?i.vertexAttribIPointer(U,F,L,z,W):i.vertexAttribPointer(U,F,L,k,z,W)}function M(U,F,L,k){y();let z=k.attributes,W=L.getAttributes(),O=F.defaultAttributeValues;for(let Y in W){let B=W[Y];if(B.location>=0){let q=z[Y];if(q===void 0&&(Y==="instanceMatrix"&&U.instanceMatrix&&(q=U.instanceMatrix),Y==="instanceColor"&&U.instanceColor&&(q=U.instanceColor)),q!==void 0){let ae=q.normalized,Q=q.itemSize,Te=e.get(q);if(Te===void 0)continue;let $=Te.buffer,se=Te.type,xe=Te.bytesPerElement,Re=se===i.INT||se===i.UNSIGNED_INT||q.gpuType===el;if(q.isInterleavedBufferAttribute){let ge=q.data,Be=ge.isInterleavedBuffer===!0?ge.stride:ge.itemSize,bt=q.offset;if(ge.isInstancedInterleavedBuffer||ge.isInstancedBufferAttribute){for(let Pe=0;Pe<B.locationSize;Pe++)f(B.location+Pe,ge.meshPerAttribute);U.isInstancedMesh!==!0&&k._maxInstanceCount===void 0&&(k._maxInstanceCount=ge.meshPerAttribute*ge.count)}else for(let Pe=0;Pe<B.locationSize;Pe++)x(B.location+Pe);i.bindBuffer(i.ARRAY_BUFFER,$);for(let Pe=0;Pe<B.locationSize;Pe++)E(B.location+Pe,Q/B.locationSize,se,ae,Be*xe,(bt+Q/B.locationSize*Pe)*xe,Re)}else{if(q.isInstancedBufferAttribute){for(let ge=0;ge<B.locationSize;ge++)f(B.location+ge,q.meshPerAttribute);U.isInstancedMesh!==!0&&k._maxInstanceCount===void 0&&(k._maxInstanceCount=q.meshPerAttribute*q.count)}else for(let ge=0;ge<B.locationSize;ge++)x(B.location+ge);i.bindBuffer(i.ARRAY_BUFFER,$);for(let ge=0;ge<B.locationSize;ge++)E(B.location+ge,Q/B.locationSize,se,ae,Q*xe,Q/B.locationSize*ge*xe,Re)}}else if(O!==void 0){let ae=O[Y];if(ae!==void 0)switch(ae.length){case 2:i.vertexAttrib2fv(B.location,ae);break;case 3:i.vertexAttrib3fv(B.location,ae);break;case 4:i.vertexAttrib4fv(B.location,ae);break;default:i.vertexAttrib1fv(B.location,ae)}}}}_()}function T(){I();for(let U in n){let F=n[U];for(let L in F){let k=F[L];for(let z in k){let W=k[z];for(let O in W)h(W[O].object),delete W[O];delete k[z]}}delete n[U]}}function w(U){if(n[U.id]===void 0)return;let F=n[U.id];for(let L in F){let k=F[L];for(let z in k){let W=k[z];for(let O in W)h(W[O].object),delete W[O];delete k[z]}}delete n[U.id]}function g(U){for(let F in n){let L=n[F];for(let k in L){let z=L[k];if(z[U.id]===void 0)continue;let W=z[U.id];for(let O in W)h(W[O].object),delete W[O];delete z[U.id]}}}function b(U){for(let F in n){let L=n[F],k=U.isInstancedMesh===!0?U.id:0,z=L[k];if(z!==void 0){for(let W in z){let O=z[W];for(let Y in O)h(O[Y].object),delete O[Y];delete z[W]}delete L[k],Object.keys(L).length===0&&delete n[F]}}}function I(){C(),o=!0,r!==s&&(r=s,c(r.object))}function C(){s.geometry=null,s.program=null,s.wireframe=!1}return{setup:a,reset:I,resetDefaultState:C,dispose:T,releaseStatesOfGeometry:w,releaseStatesOfObject:b,releaseStatesOfProgram:g,initAttributes:y,enableAttribute:x,disableUnusedAttributes:_}}function wv(i,e,t){let n;function s(l){n=l}function r(l,c){i.drawArrays(n,l,c),t.update(c,n,1)}function o(l,c,h){h!==0&&(i.drawArraysInstanced(n,l,c,h),t.update(c,n,h))}function a(l,c,h){if(h===0)return;e.get("WEBGL_multi_draw").multiDrawArraysWEBGL(n,l,0,c,0,h);let u=0;for(let p=0;p<h;p++)u+=c[p];t.update(u,n,1)}this.setMode=s,this.render=r,this.renderInstances=o,this.renderMultiDraw=a}function Ev(i,e,t,n){let s;function r(){if(s!==void 0)return s;if(e.has("EXT_texture_filter_anisotropic")===!0){let g=e.get("EXT_texture_filter_anisotropic");s=i.getParameter(g.MAX_TEXTURE_MAX_ANISOTROPY_EXT)}else s=0;return s}function o(g){return!(g!==zn&&n.convert(g)!==i.getParameter(i.IMPLEMENTATION_COLOR_READ_FORMAT))}function a(g){let b=g===kn&&(e.has("EXT_color_buffer_half_float")||e.has("EXT_color_buffer_float"));return!(g!==dn&&g!==An&&!b&&n.convert(g)!==i.getParameter(i.IMPLEMENTATION_COLOR_READ_TYPE))}function l(g){if(g==="highp"){if(i.getShaderPrecisionFormat(i.VERTEX_SHADER,i.HIGH_FLOAT).precision>0&&i.getShaderPrecisionFormat(i.FRAGMENT_SHADER,i.HIGH_FLOAT).precision>0)return"highp";g="mediump"}return g==="mediump"&&i.getShaderPrecisionFormat(i.VERTEX_SHADER,i.MEDIUM_FLOAT).precision>0&&i.getShaderPrecisionFormat(i.FRAGMENT_SHADER,i.MEDIUM_FLOAT).precision>0?"mediump":"lowp"}let c=t.precision!==void 0?t.precision:"highp",h=l(c);h!==c&&(Ce("WebGLRenderer:",c,"not supported, using",h,"instead."),c=h);let d=t.reversedDepthBuffer===!0&&e.has("EXT_clip_control"),u=t.logarithmicDepthBuffer===!0&&d===!1;t.reversedDepthBuffer===!0&&d===!1&&Ce("WebGLRenderer: Unable to use reversed depth buffer due to missing EXT_clip_control extension. Fallback to default depth buffer."),t.logarithmicDepthBuffer===!0&&d===!0&&Ce("WebGLRenderer: Logarithmic depth buffer is ignored when reversed depth buffer is enabled.");let p=i.getParameter(i.MAX_TEXTURE_IMAGE_UNITS),m=i.getParameter(i.MAX_VERTEX_TEXTURE_IMAGE_UNITS),y=i.getParameter(i.MAX_TEXTURE_SIZE),x=i.getParameter(i.MAX_CUBE_MAP_TEXTURE_SIZE),f=i.getParameter(i.MAX_VERTEX_ATTRIBS),_=i.getParameter(i.MAX_VERTEX_UNIFORM_VECTORS),E=i.getParameter(i.MAX_VARYING_VECTORS),M=i.getParameter(i.MAX_FRAGMENT_UNIFORM_VECTORS),T=i.getParameter(i.MAX_SAMPLES),w=i.getParameter(i.SAMPLES);return{isWebGL2:!0,getMaxAnisotropy:r,getMaxPrecision:l,textureFormatReadable:o,textureTypeReadable:a,precision:c,logarithmicDepthBuffer:u,reversedDepthBuffer:d,maxTextures:p,maxVertexTextures:m,maxTextureSize:y,maxCubemapSize:x,maxAttributes:f,maxVertexUniforms:_,maxVaryings:E,maxFragmentUniforms:M,maxSamples:T,samples:w}}function Av(i){let e=this,t=null,n=0,s=!1,r=!1,o=new jt,a=new Ue,l={value:null,needsUpdate:!1};this.uniform=l,this.numPlanes=0,this.numIntersection=0,this.init=function(d,u){let p=d.length!==0||u||n!==0||s;return s=u,n=d.length,p},this.beginShadows=function(){r=!0,h(null)},this.endShadows=function(){r=!1},this.setGlobalState=function(d,u){t=h(d,u,0)},this.setState=function(d,u,p){let m=d.clippingPlanes,y=d.clipIntersection,x=d.clipShadows,f=i.get(d);if(!s||m===null||m.length===0||r&&!x)r?h(null):c();else{let _=r?0:n,E=_*4,M=f.clippingState||null;l.value=M,M=h(m,u,E,p);for(let T=0;T!==E;++T)M[T]=t[T];f.clippingState=M,this.numIntersection=y?this.numPlanes:0,this.numPlanes+=_}};function c(){l.value!==t&&(l.value=t,l.needsUpdate=n>0),e.numPlanes=n,e.numIntersection=0}function h(d,u,p,m){let y=d!==null?d.length:0,x=null;if(y!==0){if(x=l.value,m!==!0||x===null){let f=p+y*4,_=u.matrixWorldInverse;a.getNormalMatrix(_),(x===null||x.length<f)&&(x=new Float32Array(f));for(let E=0,M=p;E!==y;++E,M+=4)o.copy(d[E]).applyMatrix4(_,a),o.normal.toArray(x,M),x[M+3]=o.constant}l.value=x,l.needsUpdate=!0}return e.numPlanes=y,e.numIntersection=0,x}}var sp=256,Tv=3,Rv=20,wp=256,Ep=16,Cv=3,Pv=new R,Iv=new Ge,Vl=class i{constructor(e){this._renderer=e,this._cubeSize=0,this._sourceTarget=null,this._cubeMapGenerator=new kl(e,"PMREM"),this._blurMaterial=null,this._ggxMaterial=null,this._integrationMaterial=null}fromScene(e,t=0,n=.1,s=100,r={}){let{size:o=256,position:a=Pv}=r,l=this._renderer;this._setSize(o);let c=this._allocateTarget(),h=this._getSourceTarget(!0);t>0&&(h.texture.mipmapsAutoUpdate=!1);let d=l.autoClear,u=l.autoClearColor,p=l.autoClearDepth,m=l.autoClearStencil,y=e.background;l.autoClear=!0,l.autoClearColor=!0,l.autoClearDepth=!0,l.autoClearStencil=!0,y===null&&(e.background=l.getClearColor(Iv));let x=new Ws(n,s,h);return x.position.copy(a),x.update(l,e),l.autoClear=d,l.autoClearColor=u,l.autoClearDepth=p,l.autoClearStencil=m,e.background=y,t>0&&(h.texture.mipmapsAutoUpdate=!0,this._blur(c,t)),this._applyPMREM(c),c}fromEquirectangular(e,t=null){return this._fromTexture(e,t)}fromCubemap(e,t=null){return this._fromTexture(e,t)}compileCubemapShader(){this._cubeMapGenerator.compileCubemapShader()}compileEquirectangularShader(){this._cubeMapGenerator.compileEquirectangularShader()}dispose(){this._sourceTarget!==null&&this._sourceTarget.dispose(),this._blurMaterial!==null&&this._blurMaterial.dispose(),this._ggxMaterial!==null&&this._ggxMaterial.dispose(),this._integrationMaterial!==null&&this._integrationMaterial.dispose(),this._cubeMapGenerator.dispose()}static lodToRoughness(e,t){return t>0?1-Math.sqrt(1-e/t):0}_setSize(e){this._cubeSize=Math.max(sp,lo(e))}_fromTexture(e,t){e.mapping===xi||e.mapping===zi?this._setSize(e.image.length===0?sp:e.image[0].width||e.image[0].image.width):this._setSize(e.image.width/4);let n=t||this._allocateTarget();return this._cubeMapGenerator.fromTexture(e,this._getSourceTarget()),this._applyPMREM(n),n}_allocateTarget(){let e=this._cubeSize,t=zl(e,!1,!1),n=Math.log2(e)-Tv;for(let s=0;s<=n;s++)t.texture.mipmaps.push({width:e>>s,height:e>>s});return t.texture.name="PMREM",t.texture.isPMREMTexture=!0,t}_getSourceTarget(e=!1){let t=this._cubeSize,n=this._sourceTarget;return(n===null||n.width!==t||e&&n.depthBuffer===!1)&&(n!==null&&n.dispose(),this._sourceTarget=zl(t,!0,e)),this._sourceTarget}_applyPMREM(e){this._ggxMaterial===null&&(this._ggxMaterial=Lv(),this._integrationMaterial=Dv());let t=this._cubeSize,n=e.texture.mipmaps.length-1,s=this._ggxMaterial.uniforms;s.envMap.value=this._sourceTarget.texture;let r=this._integrationMaterial.uniforms;r.envMap.value=this._sourceTarget.texture,r.sourceLod.value=Math.log2(t/Ep);for(let o=0;o<=n;o++){let a=i.lodToRoughness(o,n);if(o>n-Cv)r.roughness.value=a,this._cubeMapGenerator.render(e,o,this._integrationMaterial);else{let l=a>0?Math.log2(t)+.5*Math.log2(6/(wp*Math.pow(a,4)))+.5:0;s.roughness.value=a,s.lodBias.value=l,this._cubeMapGenerator.render(e,o,this._ggxMaterial)}}}_blur(e,t){this._blurMaterial===null&&(this._blurMaterial=Nv());let n=this._blurMaterial,s=n.uniforms,r=this._sourceTarget;s.sigma.value=Math.min(t,Math.PI)/Math.SQRT2,s.envMap.value=r.texture,this._cubeMapGenerator.render(e,0,n),s.envMap.value=e.texture,this._cubeMapGenerator.render(r,0,n)}};function Lv(){return js("PMREMGGXConvolution",{envMap:{value:null},roughness:{value:0},lodBias:{value:0}},`

		#define GGX_SAMPLES ${wp}u

		varying vec3 vWorldDirection;

		uniform samplerCube envMap;
		uniform float roughness;
		uniform float lodBias;

		#include <common>

		// Van der Corput radical inverse
		float radicalInverse_VdC( uint bits ) {

			bits = ( bits << 16u ) | ( bits >> 16u );
			bits = ( ( bits & 0x55555555u ) << 1u ) | ( ( bits & 0xAAAAAAAAu ) >> 1u );
			bits = ( ( bits & 0x33333333u ) << 2u ) | ( ( bits & 0xCCCCCCCCu ) >> 2u );
			bits = ( ( bits & 0x0F0F0F0Fu ) << 4u ) | ( ( bits & 0xF0F0F0F0u ) >> 4u );
			bits = ( ( bits & 0x00FF00FFu ) << 8u ) | ( ( bits & 0xFF00FF00u ) >> 8u );
			return float( bits ) * 2.3283064365386963e-10; // / 0x100000000

		}

		// Hammersley sequence
		vec2 hammersley( uint i, uint N ) {

			return vec2( float( i ) / float( N ), radicalInverse_VdC( i ) );

		}

		void main() {

			vec3 N = normalize( vWorldDirection );

			// For very low roughness, just sample the environment directly
			if ( roughness < 0.001 ) {

				gl_FragColor = vec4( textureLod( envMap, N, 0.0 ).rgb, 1.0 );
				return;

			}

			float alpha = roughness * roughness;
			float alpha2 = alpha * alpha;

			// Tangent space basis for VNDF sampling
			vec3 up = abs( N.z ) < 0.999 ? vec3( 0.0, 0.0, 1.0 ) : vec3( 1.0, 0.0, 0.0 );
			vec3 tangent = normalize( cross( up, N ) );
			vec3 bitangent = cross( N, tangent );

			vec3 prefilteredColor = vec3( 0.0 );
			float totalWeight = 0.0;

			for ( uint i = 0u; i < GGX_SAMPLES; i ++ ) {

				vec2 Xi = hammersley( i, GGX_SAMPLES );

				// With V = N, sample the reflected direction directly.
				float invQ = 1.0 / ( 1.0 - Xi.x + alpha2 * Xi.x );
				float NdotL = ( 1.0 - Xi.x - alpha2 * Xi.x ) * invQ;

				if ( NdotL > 0.0 ) {

					float phi = 2.0 * PI * Xi.y;
					float sinTheta = 2.0 * alpha * sqrt( Xi.x * ( 1.0 - Xi.x ) ) * invQ;
					vec3 L = N * NdotL + ( tangent * cos( phi ) + bitangent * sin( phi ) ) * sinTheta;

					// Match the source mip to the sample's solid angle. The terms
					// independent of the sample are precomputed in lodBias.
					float d = alpha2 * invQ;
					float lod = max( log2( d ) + lodBias, 0.0 );

					// Weight by NdotL for the split-sum approximation
					prefilteredColor += textureLod( envMap, L, lod ).rgb * NdotL;
					totalWeight += NdotL;

				}

			}

			gl_FragColor = vec4( prefilteredColor / totalWeight, 1.0 );

		}
	`)}function Dv(){return js("PMREMGGXIntegration",{envMap:{value:null},roughness:{value:0},sourceLod:{value:0},sourceSize:{value:Ep}},`

		varying vec3 vWorldDirection;

		uniform samplerCube envMap;
		uniform float roughness;
		uniform float sourceLod;
		uniform int sourceSize;

		void main() {

			vec3 N = normalize( vWorldDirection );

			float alpha = roughness * roughness;
			float alpha2 = alpha * alpha;

			float texelSize = 2.0 / float( sourceSize );

			vec3 prefilteredColor = vec3( 0.0 );
			float totalWeight = 0.0;

			// Pair opposite texels: only the one in N's hemisphere contributes.
			for ( int face = 0; face < 3; face ++ ) {

				for ( int y = 0; y < sourceSize; y ++ ) {

					for ( int x = 0; x < sourceSize; x ++ ) {

						vec2 uv = ( vec2( x, y ) + 0.5 ) * texelSize - 1.0;
						vec3 texelDirection = face == 0 ? vec3( 1.0, uv ) : ( face == 1 ? vec3( uv.x, 1.0, uv.y ) : vec3( uv, 1.0 ) );

						float invDistance = inversesqrt( 1.0 + dot( uv, uv ) );
						float NdotL = dot( N, texelDirection );
						texelDirection *= NdotL < 0.0 ? - 1.0 : 1.0;
						NdotL = abs( NdotL ) * invDistance;

						// With V = N, NdotH squared is ( 1 + NdotL ) / 2. Common factors
						// in the GGX distribution and texel solid angle cancel when normalized.
						float d = 1.0 + alpha2 + ( alpha2 - 1.0 ) * NdotL;
						float weight = NdotL * invDistance * invDistance * invDistance / ( d * d );

						prefilteredColor += textureLod( envMap, texelDirection, sourceLod ).rgb * weight;
						totalWeight += weight;

					}

				}

			}

			gl_FragColor = vec4( prefilteredColor / totalWeight, 1.0 );

		}
	`)}function Nv(){return js("PMREMSphericalGaussianBlur",{envMap:{value:null},sigma:{value:0}},`

		#define SAMPLES ${Rv}
		#define GOLDEN_ANGLE 2.39996322973

		varying vec3 vWorldDirection;

		uniform samplerCube envMap;
		uniform float sigma;

		#include <common>

		void main() {

			vec3 outputDirection = normalize( vWorldDirection );

			vec3 up = abs( outputDirection.z ) < 0.999 ? vec3( 0.0, 0.0, 1.0 ) : vec3( 1.0, 0.0, 0.0 );
			vec3 tangent = normalize( cross( up, outputDirection ) );
			vec3 bitangent = cross( outputDirection, tangent );

			// Truncate the kernel at three standard deviations or at the antipode.
			float thetaMax = min( 3.0 * sigma, PI );
			float truncation = 1.0 - exp( - 0.5 * thetaMax * thetaMax / ( sigma * sigma ) );

			vec3 accumColor = vec3( 0.0 );
			float accumWeight = 0.0;

			for ( int i = 0; i < SAMPLES; i ++ ) {

				// Stratified inverse-CDF sampling of the Gaussian, placed on a golden-angle spiral.
				float stratum = ( float( i ) + 0.5 ) / float( SAMPLES );
				float theta = sigma * sqrt( - 2.0 * log( 1.0 - stratum * truncation ) );
				float phi = float( i ) * GOLDEN_ANGLE;

				vec3 offset = cos( phi ) * tangent + sin( phi ) * bitangent;
				vec3 sampleDirection = cos( theta ) * outputDirection + sin( theta ) * offset;

				// Correct the planar sample density to solid angle.
				float weight = sin( theta ) / theta;

				accumColor += weight * textureLod( envMap, sampleDirection, 0.0 ).rgb;
				accumWeight += weight;

			}

			gl_FragColor = vec4( accumColor / accumWeight, 1.0 );

		}
	`)}function Uv(i){let e=new WeakMap,t=new WeakMap,n=null;function s(u,p=!1){return u==null?null:p?o(u):r(u)}function r(u){if(u&&u.isTexture){let p=u.mapping;if(p===eo||p===to)if(e.has(u)){let m=e.get(u).texture;return a(m,u.mapping)}else{let m=u.image;if(m&&m.height>0){let y=new po(m.height);return y.fromEquirectangularTexture(i,u),e.set(u,y),u.addEventListener("dispose",c),a(y.texture,u.mapping)}else return null}}return u}function o(u){if(u&&u.isTexture&&u.isPMREMTexture!==!0){let p=u.mapping,m=p===eo||p===to,y=p===xi||p===zi;if(m||y){let x=t.get(u),f=x!==void 0?x.texture.pmremVersion:0;if(u.isRenderTargetTexture&&u.pmremVersion!==f)return n===null&&(n=new Vl(i)),x=m?n.fromEquirectangular(u,x):n.fromCubemap(u,x),x.texture.pmremVersion=u.pmremVersion,t.set(u,x),x.texture;if(x!==void 0)return x.texture;{let _=u.image;return m&&_&&_.height>0||y&&_&&l(_)?(n===null&&(n=new Vl(i)),x=m?n.fromEquirectangular(u):n.fromCubemap(u),x.texture.pmremVersion=u.pmremVersion,t.set(u,x),u.addEventListener("dispose",h),x.texture):null}}}return u}function a(u,p){return p===eo?u.mapping=xi:p===to&&(u.mapping=zi),u}function l(u){let p=0,m=6;for(let y=0;y<m;y++)u[y]!==void 0&&p++;return p===m}function c(u){let p=u.target;p.removeEventListener("dispose",c);let m=e.get(p);m!==void 0&&(e.delete(p),m.dispose())}function h(u){let p=u.target;p.removeEventListener("dispose",h);let m=t.get(p);m!==void 0&&(t.delete(p),m.dispose())}function d(){e=new WeakMap,t=new WeakMap,n!==null&&(n.dispose(),n=null)}return{get:s,dispose:d}}function Fv(i){let e={};function t(n){if(e[n]!==void 0)return e[n];let s=i.getExtension(n);return e[n]=s,s}return{has:function(n){return t(n)!==null},init:function(){t("EXT_color_buffer_float"),t("WEBGL_clip_cull_distance"),t("OES_texture_float_linear"),t("EXT_color_buffer_half_float"),t("WEBGL_multisampled_render_to_texture"),t("WEBGL_render_shared_exponent")},get:function(n){let s=t(n);return s===null&&$n("WebGLRenderer: "+n+" extension not supported."),s}}}function Ov(i,e,t,n){let s={},r=new WeakMap,o=new FinalizationRegistry(m=>delete s[m]);function a(m){l(m.target)}function l(m){m.index!==null&&e.remove(m.index);for(let x in m.attributes)e.remove(m.attributes[x]);m.removeEventListener("dispose",a),delete s[m.id],o.unregister(m);let y=r.get(m);y&&(e.remove(y),r.delete(m)),n.releaseStatesOfGeometry(m),m.isInstancedBufferGeometry===!0&&delete m._maxInstanceCount,t.memory.geometries--}function c(m,y){return s[y.id]!==void 0||(y.addEventListener("dispose",a),s[y.id]=new WeakRef(y),o.register(y,y.id,y),t.memory.geometries++),y}function h(m){let y=m.attributes;for(let x in y)e.update(y[x],i.ARRAY_BUFFER)}function d(m){let y=m.index,x=m.attributes.position,f=0;if(x===void 0)return;let _=y!==null?y.count:x.count-1,E=x.count>=65535?Fr:Ur,M=new E(Math.ceil(_/3)*6,1),T=M.array;if(y!==null){let g=y.array;f=y.version;for(let b=0,I=0;b<_;b+=3){let C=g[b+0],U=g[b+1],F=g[b+2];T[I++]=C,T[I++]=U,T[I++]=U,T[I++]=F,T[I++]=F,T[I++]=C}}else{f=x.version;for(let g=0,b=0;g<_;g+=3){let I=g+0,C=g+1,U=g+2;T[b++]=I,T[b++]=C,T[b++]=C,T[b++]=U,T[b++]=U,T[b++]=I}}M.version=f;let w=r.get(m);w&&e.remove(w),r.set(m,M)}function u(m){let y=r.get(m);if(y){let x=m.index;x!==null&&y.version<x.version&&d(m)}else d(m);return r.get(m)}function p(){for(let m in s){let y=s[m].deref();y!==void 0&&l(y)}}return{get:c,update:h,getWireframeAttribute:u,dispose:p}}function Bv(i,e,t){let n;function s(d){n=d}let r,o;function a(d){r=d.type,o=d.bytesPerElement}function l(d,u){i.drawElements(n,u,r,d*o),t.update(u,n,1)}function c(d,u,p){p!==0&&(i.drawElementsInstanced(n,u,r,d*o,p),t.update(u,n,p))}function h(d,u,p){if(p===0)return;e.get("WEBGL_multi_draw").multiDrawElementsWEBGL(n,u,0,r,d,0,p);let y=0;for(let x=0;x<p;x++)y+=u[x];t.update(y,n,1)}this.setMode=s,this.setIndex=a,this.render=l,this.renderInstances=c,this.renderMultiDraw=h}function kv(i){let e={geometries:0,textures:0},t={frame:0,calls:0,triangles:0,points:0,lines:0};function n(r,o,a){switch(t.calls++,o){case i.TRIANGLES:t.triangles+=a*(r/3);break;case i.LINES:t.lines+=a*(r/2);break;case i.LINE_STRIP:t.lines+=a*(r-1);break;case i.LINE_LOOP:t.lines+=a*r;break;case i.POINTS:t.points+=a*r;break;default:De("WebGLInfo: Unknown draw mode:",o);break}}function s(){t.calls=0,t.triangles=0,t.points=0,t.lines=0}return{memory:e,render:t,programs:null,autoReset:!0,reset:s,update:n}}function zv(i,e,t){let n=new WeakMap,s=new tt;function r(o,a,l){let c=o.morphTargetInfluences,h=a.morphAttributes.position||a.morphAttributes.normal||a.morphAttributes.color,d=h!==void 0?h.length:0,u=n.get(a);if(u===void 0||u.count!==d){let I=function(){g.dispose(),n.delete(a),a.removeEventListener("dispose",I)};u!==void 0&&u.texture.dispose();let p=a.morphAttributes.position!==void 0,m=a.morphAttributes.normal!==void 0,y=a.morphAttributes.color!==void 0,x=a.morphAttributes.position||[],f=a.morphAttributes.normal||[],_=a.morphAttributes.color||[],E=0;p===!0&&(E=1),m===!0&&(E=2),y===!0&&(E=3);let M=a.attributes.position.count*E,T=1;M>e.maxTextureSize&&(T=Math.ceil(M/e.maxTextureSize),M=e.maxTextureSize);let w=new Float32Array(M*T*4*d),g=new Ir(w,M,T,d);g.type=An,g.needsUpdate=!0;let b=E*4;for(let C=0;C<d;C++){let U=x[C],F=f[C],L=_[C],k=M*T*4*C;for(let z=0;z<U.count;z++){let W=z*b;p===!0&&(s.fromBufferAttribute(U,z),w[k+W+0]=s.x,w[k+W+1]=s.y,w[k+W+2]=s.z,w[k+W+3]=0),m===!0&&(s.fromBufferAttribute(F,z),w[k+W+4]=s.x,w[k+W+5]=s.y,w[k+W+6]=s.z,w[k+W+7]=0),y===!0&&(s.fromBufferAttribute(L,z),w[k+W+8]=s.x,w[k+W+9]=s.y,w[k+W+10]=s.z,w[k+W+11]=L.itemSize===4?s.w:1)}}u={count:d,texture:g,size:new ve(M,T)},n.set(a,u),a.addEventListener("dispose",I)}if(o.isInstancedMesh===!0&&o.morphTexture!==null)l.getUniforms().setValue(i,"morphTexture",o.morphTexture,t);else{let p=0;for(let y=0;y<c.length;y++)p+=c[y];let m=a.morphTargetsRelative?1:1-p;l.getUniforms().setValue(i,"morphTargetBaseInfluence",m),l.getUniforms().setValue(i,"morphTargetInfluences",c)}l.getUniforms().setValue(i,"morphTargetsTexture",u.texture,t),l.getUniforms().setValue(i,"morphTargetsTextureSize",u.size)}return{update:r}}function Vv(i,e,t,n,s){let r=new WeakMap;function o(c){let h=s.render.frame,d=c.geometry,u=e.get(c,d);if(r.get(u)!==h&&(e.update(u),r.set(u,h)),c.isInstancedMesh&&(c.hasEventListener("dispose",l)===!1&&c.addEventListener("dispose",l),r.get(c)!==h&&(t.update(c.instanceMatrix,i.ARRAY_BUFFER),c.instanceColor!==null&&t.update(c.instanceColor,i.ARRAY_BUFFER),r.set(c,h))),c.isSkinnedMesh){let p=c.skeleton;r.get(p)!==h&&(p.update(),r.set(p,h))}return u}function a(){r=new WeakMap}function l(c){let h=c.target;h.removeEventListener("dispose",l),n.releaseStatesOfObject(h),t.remove(h.instanceMatrix),h.instanceColor!==null&&t.remove(h.instanceColor)}return{update:o,dispose:a}}var Gv={[Nh]:"LINEAR_TONE_MAPPING",[Uh]:"REINHARD_TONE_MAPPING",[Fh]:"CINEON_TONE_MAPPING",[Oh]:"ACES_FILMIC_TONE_MAPPING",[kh]:"AGX_TONE_MAPPING",[zh]:"NEUTRAL_TONE_MAPPING",[Bh]:"CUSTOM_TONE_MAPPING"};function Hv(i,e,t,n,s,r){let o=new cn(e,t,{type:i,depthBuffer:s,stencilBuffer:r,samples:n?4:0,storeMultisampledDepthBuffer:!1,storeMultisampledStencilBuffer:!1,resolveDepthBuffer:!1,resolveStencilBuffer:!1}),a=null,l=null,c=null,h=new Qe;h.setAttribute("position",new qe([-1,3,0,-1,-1,0,3,-1,0],3)),h.setAttribute("uv",new qe([0,2,0,0,2,0],2));let d=new ka({uniforms:{tDiffuse:{value:null}},vertexShader:`
			precision highp float;

			uniform mat4 modelViewMatrix;
			uniform mat4 projectionMatrix;

			attribute vec3 position;
			attribute vec2 uv;

			varying vec2 vUv;

			void main() {
				vUv = uv;
				gl_Position = projectionMatrix * modelViewMatrix * vec4( position, 1.0 );
			}`,fragmentShader:`
			precision highp float;

			uniform sampler2D tDiffuse;

			varying vec2 vUv;

			#include <tonemapping_pars_fragment>
			#include <colorspace_pars_fragment>

			void main() {
				gl_FragColor = texture2D( tDiffuse, vUv );

				#ifdef LINEAR_TONE_MAPPING
					gl_FragColor.rgb = LinearToneMapping( gl_FragColor.rgb );
				#elif defined( REINHARD_TONE_MAPPING )
					gl_FragColor.rgb = ReinhardToneMapping( gl_FragColor.rgb );
				#elif defined( CINEON_TONE_MAPPING )
					gl_FragColor.rgb = CineonToneMapping( gl_FragColor.rgb );
				#elif defined( ACES_FILMIC_TONE_MAPPING )
					gl_FragColor.rgb = ACESFilmicToneMapping( gl_FragColor.rgb );
				#elif defined( AGX_TONE_MAPPING )
					gl_FragColor.rgb = AgXToneMapping( gl_FragColor.rgb );
				#elif defined( NEUTRAL_TONE_MAPPING )
					gl_FragColor.rgb = NeutralToneMapping( gl_FragColor.rgb );
				#elif defined( CUSTOM_TONE_MAPPING )
					gl_FragColor.rgb = CustomToneMapping( gl_FragColor.rgb );
				#endif

				#ifdef SRGB_TRANSFER
					gl_FragColor = sRGBTransferOETF( gl_FragColor );
				#endif
			}`,depthTest:!1,depthWrite:!1}),u=new ot(h,d),p=new Hs(-1,1,1,-1,0,1),m=null,y=null,x=!1,f,_=null,E=[],M=!1,T=performance.now();this.setSize=function(w,g){o.setSize(w,g),a!==null&&a.setSize(w,g),l!==null&&l.setSize(w,g);for(let b=0;b<E.length;b++){let I=E[b];I.setSize&&I.setSize(w,g)}},this.setEffects=function(w){E=w,M=E.length>0&&E[0].isRenderPass===!0;let g=o.width,b=o.height;E.length>0&&a===null&&(a=new cn(g,b,{type:kn,depthBuffer:!1,stencilBuffer:!1}),l=new cn(g,b,{type:kn,depthBuffer:!1,stencilBuffer:!1}));let I=s===!0&&E.some(C=>C.needsDepthTexture===!0);I!==(o.depthTexture!==null)&&(I===!0&&c===null&&(c=new mi(g,b),r===!0&&(c.format=ei,c.type=cs)),o.dispose(),o.depthTexture=I?c:null,o.resolveDepthBuffer=I,o.storeMultisampledDepthBuffer=I);for(let C=0;C<E.length;C++){let U=E[C];U.setSize&&U.setSize(g,b),I&&U.needsDepthTexture===!0&&U.setDepthTexture&&U.setDepthTexture(c)}},this.begin=function(w,g){if(x||w.toneMapping===Qn&&E.length===0)return!1;if(_=g,g!==null){let b=g.width,I=g.height;(o.width!==b||o.height!==I)&&this.setSize(b,I)}return M===!1&&w.setRenderTarget(o),f=w.toneMapping,w.toneMapping=Qn,!0},this.hasRenderPass=function(){return M},this.end=function(w){w.toneMapping=f,x=!0;let g=performance.now(),b=(g-T)/1e3;T=g;let I=o,C=a;for(let U=0;U<E.length;U++){let F=E[U];F.enabled!==!1&&(F.render(w,C,I,b),F.needsSwap!==!1&&(I=C,C=C===a?l:a))}if(m!==w.outputColorSpace||y!==w.toneMapping){m=w.outputColorSpace,y=w.toneMapping,d.defines={},Je.getTransfer(m)===it&&(d.defines.SRGB_TRANSFER="");let U=Gv[y];U&&(d.defines[U]=""),d.needsUpdate=!0}d.uniforms.tDiffuse.value=I.texture,w.setRenderTarget(_),w.render(u,p),_=null,x=!1},this.isCompositing=function(){return x},this.dispose=function(){o.dispose(),a!==null&&a.dispose(),l!==null&&l.dispose(),c!==null&&c.dispose(),h.dispose(),d.dispose()}}var Ap=new en,Tp=new mi(1,1),Rp=new kr(1),Cp=new Ir,Pp=new Ia,Ip=new Br,rp=[],op=[],ap=new Float32Array(16),lp=new Float32Array(9),cp=new Float32Array(4);function Js(i,e,t){let n=i[0];if(n<=0||n>0)return i;let s=e*t,r=rp[s];if(r===void 0&&(r=new Float32Array(s),rp[s]=r),e!==0){n.toArray(r,0);for(let o=1,a=0;o!==e;++o)a+=t,i[o].toArray(r,a)}return r}function Rt(i,e){if(i.length!==e.length)return!1;for(let t=0,n=i.length;t<n;t++)if(i[t]!==e[t])return!1;return!0}function Ct(i,e){for(let t=0,n=e.length;t<n;t++)i[t]=e[t]}function Hl(i,e){let t=op[e];t===void 0&&(t=new Int32Array(e),op[e]=t);for(let n=0;n!==e;++n)t[n]=i.allocateTextureUnit();return t}function Wv(i,e){let t=this.cache;t[0]!==e&&(i.uniform1f(this.addr,e),t[0]=e)}function Xv(i,e){let t=this.cache;if(e.x!==void 0)(t[0]!==e.x||t[1]!==e.y)&&(i.uniform2f(this.addr,e.x,e.y),t[0]=e.x,t[1]=e.y);else{if(Rt(t,e))return;i.uniform2fv(this.addr,e),Ct(t,e)}}function Yv(i,e){let t=this.cache;if(e.x!==void 0)(t[0]!==e.x||t[1]!==e.y||t[2]!==e.z)&&(i.uniform3f(this.addr,e.x,e.y,e.z),t[0]=e.x,t[1]=e.y,t[2]=e.z);else if(e.r!==void 0)(t[0]!==e.r||t[1]!==e.g||t[2]!==e.b)&&(i.uniform3f(this.addr,e.r,e.g,e.b),t[0]=e.r,t[1]=e.g,t[2]=e.b);else{if(Rt(t,e))return;i.uniform3fv(this.addr,e),Ct(t,e)}}function qv(i,e){let t=this.cache;if(e.x!==void 0)(t[0]!==e.x||t[1]!==e.y||t[2]!==e.z||t[3]!==e.w)&&(i.uniform4f(this.addr,e.x,e.y,e.z,e.w),t[0]=e.x,t[1]=e.y,t[2]=e.z,t[3]=e.w);else{if(Rt(t,e))return;i.uniform4fv(this.addr,e),Ct(t,e)}}function $v(i,e){let t=this.cache,n=e.elements;if(n===void 0){if(Rt(t,e))return;i.uniformMatrix2fv(this.addr,!1,e),Ct(t,e)}else{if(Rt(t,n))return;cp.set(n),i.uniformMatrix2fv(this.addr,!1,cp),Ct(t,n)}}function Zv(i,e){let t=this.cache,n=e.elements;if(n===void 0){if(Rt(t,e))return;i.uniformMatrix3fv(this.addr,!1,e),Ct(t,e)}else{if(Rt(t,n))return;lp.set(n),i.uniformMatrix3fv(this.addr,!1,lp),Ct(t,n)}}function jv(i,e){let t=this.cache,n=e.elements;if(n===void 0){if(Rt(t,e))return;i.uniformMatrix4fv(this.addr,!1,e),Ct(t,e)}else{if(Rt(t,n))return;ap.set(n),i.uniformMatrix4fv(this.addr,!1,ap),Ct(t,n)}}function Jv(i,e){let t=this.cache;e=Number(e),t[0]!==e&&(i.uniform1i(this.addr,e),t[0]=e)}function Kv(i,e){let t=this.cache;if(e.x!==void 0)(t[0]!==e.x||t[1]!==e.y)&&(i.uniform2i(this.addr,e.x,e.y),t[0]=e.x,t[1]=e.y);else{if(Rt(t,e))return;i.uniform2iv(this.addr,e),Ct(t,e)}}function Qv(i,e){let t=this.cache;if(e.x!==void 0)(t[0]!==e.x||t[1]!==e.y||t[2]!==e.z)&&(i.uniform3i(this.addr,e.x,e.y,e.z),t[0]=e.x,t[1]=e.y,t[2]=e.z);else{if(Rt(t,e))return;i.uniform3iv(this.addr,e),Ct(t,e)}}function eb(i,e){let t=this.cache;if(e.x!==void 0)(t[0]!==e.x||t[1]!==e.y||t[2]!==e.z||t[3]!==e.w)&&(i.uniform4i(this.addr,e.x,e.y,e.z,e.w),t[0]=e.x,t[1]=e.y,t[2]=e.z,t[3]=e.w);else{if(Rt(t,e))return;i.uniform4iv(this.addr,e),Ct(t,e)}}function tb(i,e){let t=this.cache;t[0]!==e&&(i.uniform1ui(this.addr,e),t[0]=e)}function nb(i,e){let t=this.cache;if(e.x!==void 0)(t[0]!==e.x||t[1]!==e.y)&&(i.uniform2ui(this.addr,e.x,e.y),t[0]=e.x,t[1]=e.y);else{if(Rt(t,e))return;i.uniform2uiv(this.addr,e),Ct(t,e)}}function ib(i,e){let t=this.cache;if(e.x!==void 0)(t[0]!==e.x||t[1]!==e.y||t[2]!==e.z)&&(i.uniform3ui(this.addr,e.x,e.y,e.z),t[0]=e.x,t[1]=e.y,t[2]=e.z);else{if(Rt(t,e))return;i.uniform3uiv(this.addr,e),Ct(t,e)}}function sb(i,e){let t=this.cache;if(e.x!==void 0)(t[0]!==e.x||t[1]!==e.y||t[2]!==e.z||t[3]!==e.w)&&(i.uniform4ui(this.addr,e.x,e.y,e.z,e.w),t[0]=e.x,t[1]=e.y,t[2]=e.z,t[3]=e.w);else{if(Rt(t,e))return;i.uniform4uiv(this.addr,e),Ct(t,e)}}function Wl(i){return i.version===0&&(i.compareFunction=Qh,i.needsUpdate=!0),i}function rb(i,e,t){let n=this.cache,s=t.allocateTextureUnit();n[0]!==s&&(i.uniform1i(this.addr,s),n[0]=s);let r;this.type===i.SAMPLER_2D_SHADOW?r=Wl(Tp):r=Ap,t.setTexture2D(e||r,s)}function ob(i,e,t){let n=this.cache,s=t.allocateTextureUnit();n[0]!==s&&(i.uniform1i(this.addr,s),n[0]=s),t.setTexture3D(e||Pp,s)}function ab(i,e,t){let n=this.cache,s=t.allocateTextureUnit();n[0]!==s&&(i.uniform1i(this.addr,s),n[0]=s);let r;this.type===i.SAMPLER_CUBE_SHADOW?r=Wl(Rp):r=Ip,t.setTextureCube(e||r,s)}function lb(i,e,t){let n=this.cache,s=t.allocateTextureUnit();n[0]!==s&&(i.uniform1i(this.addr,s),n[0]=s),t.setTexture2DArray(e||Cp,s)}function cb(i){switch(i){case 5126:return Wv;case 35664:return Xv;case 35665:return Yv;case 35666:return qv;case 35674:return $v;case 35675:return Zv;case 35676:return jv;case 5124:case 35670:return Jv;case 35667:case 35671:return Kv;case 35668:case 35672:return Qv;case 35669:case 35673:return eb;case 5125:return tb;case 36294:return nb;case 36295:return ib;case 36296:return sb;case 35678:case 36198:case 36298:case 36306:case 35682:return rb;case 35679:case 36299:case 36307:return ob;case 35680:case 36300:case 36308:case 36293:return ab;case 36289:case 36303:case 36311:case 36292:return lb}}function hb(i,e){i.uniform1fv(this.addr,e)}function ub(i,e){let t=Js(e,this.size,2);i.uniform2fv(this.addr,t)}function db(i,e){let t=Js(e,this.size,3);i.uniform3fv(this.addr,t)}function fb(i,e){let t=Js(e,this.size,4);i.uniform4fv(this.addr,t)}function pb(i,e){let t=Js(e,this.size,4);i.uniformMatrix2fv(this.addr,!1,t)}function mb(i,e){let t=Js(e,this.size,9);i.uniformMatrix3fv(this.addr,!1,t)}function gb(i,e){let t=Js(e,this.size,16);i.uniformMatrix4fv(this.addr,!1,t)}function xb(i,e){i.uniform1iv(this.addr,e)}function yb(i,e){i.uniform2iv(this.addr,e)}function _b(i,e){i.uniform3iv(this.addr,e)}function vb(i,e){i.uniform4iv(this.addr,e)}function bb(i,e){i.uniform1uiv(this.addr,e)}function Sb(i,e){i.uniform2uiv(this.addr,e)}function Mb(i,e){i.uniform3uiv(this.addr,e)}function wb(i,e){i.uniform4uiv(this.addr,e)}function Eb(i,e,t){let n=this.cache,s=e.length,r=Hl(t,s);Rt(n,r)||(i.uniform1iv(this.addr,r),Ct(n,r));let o;this.type===i.SAMPLER_2D_SHADOW?o=Wl(Tp):o=Ap;for(let a=0;a!==s;++a)t.setTexture2D(e[a]||o,r[a])}function Ab(i,e,t){let n=this.cache,s=e.length,r=Hl(t,s);Rt(n,r)||(i.uniform1iv(this.addr,r),Ct(n,r));for(let o=0;o!==s;++o)t.setTexture3D(e[o]||Pp,r[o])}function Tb(i,e,t){let n=this.cache,s=e.length,r=Hl(t,s);Rt(n,r)||(i.uniform1iv(this.addr,r),Ct(n,r));let o;this.type===i.SAMPLER_CUBE_SHADOW?o=Wl(Rp):o=Ip;for(let a=0;a!==s;++a)t.setTextureCube(e[a]||o,r[a])}function Rb(i,e,t){let n=this.cache,s=e.length,r=Hl(t,s);Rt(n,r)||(i.uniform1iv(this.addr,r),Ct(n,r));for(let o=0;o!==s;++o)t.setTexture2DArray(e[o]||Cp,r[o])}function Cb(i){switch(i){case 5126:return hb;case 35664:return ub;case 35665:return db;case 35666:return fb;case 35674:return pb;case 35675:return mb;case 35676:return gb;case 5124:case 35670:return xb;case 35667:case 35671:return yb;case 35668:case 35672:return _b;case 35669:case 35673:return vb;case 5125:return bb;case 36294:return Sb;case 36295:return Mb;case 36296:return wb;case 35678:case 36198:case 36298:case 36306:case 35682:return Eb;case 35679:case 36299:case 36307:return Ab;case 35680:case 36300:case 36308:case 36293:return Tb;case 36289:case 36303:case 36311:case 36292:return Rb}}var du=class{constructor(e,t,n){this.id=e,this.addr=n,this.cache=[],this.type=t.type,this.setValue=cb(t.type)}},fu=class{constructor(e,t,n){this.id=e,this.addr=n,this.cache=[],this.type=t.type,this.size=t.size,this.setValue=Cb(t.type)}},pu=class{constructor(e){this.id=e,this.seq=[],this.map={}}setValue(e,t,n){let s=this.seq;for(let r=0,o=s.length;r!==o;++r){let a=s[r];a.setValue(e,t[a.id],n)}}},cu=/(\w+)(\])?(\[|\.)?/g;function hp(i,e){i.seq.push(e),i.map[e.id]=e}function Pb(i,e,t){let n=i.name,s=n.length;for(cu.lastIndex=0;;){let r=cu.exec(n),o=cu.lastIndex,a=r[1],l=r[2]==="]",c=r[3];if(l&&(a=a|0),c===void 0||c==="["&&o+2===s){hp(t,c===void 0?new du(a,i,e):new fu(a,i,e));break}else{let d=t.map[a];d===void 0&&(d=new pu(a),hp(t,d)),t=d}}}var Zs=class{constructor(e,t){this.seq=[],this.map={};let n=e.getProgramParameter(t,e.ACTIVE_UNIFORMS);for(let o=0;o<n;++o){let a=e.getActiveUniform(t,o),l=e.getUniformLocation(t,a.name);Pb(a,l,this)}let s=[],r=[];for(let o of this.seq)o.type===e.SAMPLER_2D_SHADOW||o.type===e.SAMPLER_CUBE_SHADOW||o.type===e.SAMPLER_2D_ARRAY_SHADOW?s.push(o):r.push(o);s.length>0&&(this.seq=s.concat(r))}setValue(e,t,n,s){let r=this.map[t];r!==void 0&&r.setValue(e,n,s)}setOptional(e,t,n){let s=t[n];s!==void 0&&this.setValue(e,n,s)}static upload(e,t,n,s){for(let r=0,o=t.length;r!==o;++r){let a=t[r],l=n[a.id];l.needsUpdate!==!1&&a.setValue(e,l.value,s)}}static seqWithValue(e,t){let n=[];for(let s=0,r=e.length;s!==r;++s){let o=e[s];o.id in t&&n.push(o)}return n}};function up(i,e,t){let n=i.createShader(e);return i.shaderSource(n,t),i.compileShader(n),n}var Ib=37297,Lb=0;function Db(i,e){let t=i.split(`
`),n=[],s=Math.max(e-6,0),r=Math.min(e+6,t.length);for(let o=s;o<r;o++){let a=o+1;n.push(`${a===e?">":" "} ${a}: ${t[o]}`)}return n.join(`
`)}var dp=new Ue;function Nb(i){Je._getMatrix(dp,Je.workingColorSpace,i);let e=`mat3( ${dp.elements.map(t=>t.toFixed(4))} )`;switch(Je.getTransfer(i)){case Tr:return[e,"LinearTransferOETF"];case it:return[e,"sRGBTransferOETF"];default:return Ce("WebGLProgram: Unsupported color space: ",i),[e,"LinearTransferOETF"]}}function fp(i,e,t){let n=i.getShaderParameter(e,i.COMPILE_STATUS),r=(i.getShaderInfoLog(e)||"").trim();if(n&&r==="")return"";let o=/ERROR: 0:(\d+)/.exec(r);if(o){let a=parseInt(o[1]);return t.toUpperCase()+`

`+r+`

`+Db(i.getShaderSource(e),a)}else return r}function Ub(i,e){let t=Nb(e);return[`vec4 ${i}( vec4 value ) {`,`	return ${t[1]}( vec4( ${t[0]} * value.rgb, value.a ) );`,"}"].join(`
`)}var Fb={[Nh]:"Linear",[Uh]:"Reinhard",[Fh]:"Cineon",[Oh]:"ACESFilmic",[kh]:"AgX",[zh]:"Neutral",[Bh]:"Custom"};function Ob(i,e){let t=Fb[e];return t===void 0?(Ce("WebGLProgram: Unsupported toneMapping:",e),"vec3 "+i+"( vec3 color ) { return LinearToneMapping( color ); }"):"vec3 "+i+"( vec3 color ) { return "+t+"ToneMapping( color ); }"}var Bl=new R;function Bb(){Je.getLuminanceCoefficients(Bl);let i=Bl.x.toFixed(4),e=Bl.y.toFixed(4),t=Bl.z.toFixed(4);return["float luminance( const in vec3 rgb ) {",`	const vec3 weights = vec3( ${i}, ${e}, ${t} );`,"	return dot( weights, rgb );","}"].join(`
`)}function kb(i){return[i.extensionClipCullDistance?"#extension GL_ANGLE_clip_cull_distance : require":"",i.extensionMultiDraw?"#extension GL_ANGLE_multi_draw : require":""].filter(fo).join(`
`)}function zb(i){let e=[];for(let t in i){let n=i[t];n!==!1&&e.push("#define "+t+" "+n)}return e.join(`
`)}function Vb(i,e){let t={},n=i.getProgramParameter(e,i.ACTIVE_ATTRIBUTES);for(let s=0;s<n;s++){let r=i.getActiveAttrib(e,s),o=r.name,a=1;r.type===i.FLOAT_MAT2&&(a=2),r.type===i.FLOAT_MAT3&&(a=3),r.type===i.FLOAT_MAT4&&(a=4),t[o]={type:r.type,location:i.getAttribLocation(e,o),locationSize:a}}return t}function fo(i){return i!==""}function pp(i,e){let t=e.numSpotLightShadows+e.numSpotLightMaps-e.numSpotLightShadowsWithMaps;return i.replace(/NUM_SUN_LIGHTS/g,e.numSunLights).replace(/NUM_DIR_LIGHTS/g,e.numDirLights).replace(/NUM_SPOT_LIGHTS/g,e.numSpotLights).replace(/NUM_SPOT_LIGHT_MAPS/g,e.numSpotLightMaps).replace(/NUM_SPOT_LIGHT_COORDS/g,t).replace(/NUM_RECT_AREA_LIGHTS/g,e.numRectAreaLights).replace(/NUM_POINT_LIGHTS/g,e.numPointLights).replace(/NUM_HEMI_LIGHTS/g,e.numHemiLights).replace(/NUM_SUN_LIGHT_SHADOWS/g,e.numSunLightShadows).replace(/NUM_DIR_LIGHT_SHADOWS/g,e.numDirLightShadows).replace(/NUM_SPOT_LIGHT_SHADOWS_WITH_MAPS/g,e.numSpotLightShadowsWithMaps).replace(/NUM_SPOT_LIGHT_SHADOWS/g,e.numSpotLightShadows).replace(/NUM_POINT_LIGHT_SHADOWS/g,e.numPointLightShadows).replace(/NUM_LIGHT_PROBE_GRIDS/g,e.numLightProbeGrids)}function mp(i,e){return i.replace(/NUM_CLIPPING_PLANES/g,e.numClippingPlanes).replace(/UNION_CLIPPING_PLANES/g,e.numClippingPlanes-e.numClipIntersection)}var Gb=/^[ \t]*#include +<([\w\d./]+)>/gm;function mu(i){return i.replace(Gb,Hb)}function Hb(i,e){let t=He[e];if(t===void 0)throw new Error("THREE.WebGLProgram: Can not resolve #include <"+e+">");return mu(t)}var Wb=/#pragma unroll_loop_start\s+for\s*\(\s*int\s+i\s*=\s*(\d+)\s*;\s*i\s*<\s*(\d+)\s*;\s*i\s*\+\+\s*\)\s*{([\s\S]+?)}\s+#pragma unroll_loop_end/g;function gp(i){return i.replace(Wb,Xb)}function Xb(i,e,t,n){let s="";for(let r=parseInt(e);r<parseInt(t);r++)s+=n.replace(/\[\s*i\s*\]/g,"[ "+r+" ]").replace(/UNROLLED_LOOP_INDEX/g,r);return s}function xp(i){let e=`precision ${i.precision} float;
	precision ${i.precision} int;
	precision ${i.precision} sampler2D;
	precision ${i.precision} samplerCube;
	precision ${i.precision} sampler3D;
	precision ${i.precision} sampler2DArray;
	precision ${i.precision} sampler2DShadow;
	precision ${i.precision} samplerCubeShadow;
	precision ${i.precision} sampler2DArrayShadow;
	precision ${i.precision} isampler2D;
	precision ${i.precision} isampler3D;
	precision ${i.precision} isamplerCube;
	precision ${i.precision} isampler2DArray;
	precision ${i.precision} usampler2D;
	precision ${i.precision} usampler3D;
	precision ${i.precision} usamplerCube;
	precision ${i.precision} usampler2DArray;
	`;return i.precision==="highp"?e+=`
#define HIGH_PRECISION`:i.precision==="mediump"?e+=`
#define MEDIUM_PRECISION`:i.precision==="lowp"&&(e+=`
#define LOW_PRECISION`),e}var Yb={[Qr]:"SHADOWMAP_TYPE_PCF",[Ys]:"SHADOWMAP_TYPE_VSM"};function qb(i){return Yb[i.shadowMapType]||"SHADOWMAP_TYPE_BASIC"}var $b={[zi]:"ENVMAP_MODE_REFRACTION"};function Zb(i){return i.envMap===!1?"ENVMAP_MODE_REFLECTION":$b[i.envMapMode]||"ENVMAP_MODE_REFLECTION"}var jb={[Dh]:"ENVMAP_BLENDING_MULTIPLY",[Df]:"ENVMAP_BLENDING_MIX",[Nf]:"ENVMAP_BLENDING_ADD"};function Jb(i){return i.envMap===!1?"ENVMAP_BLENDING_NONE":jb[i.combine]||"ENVMAP_BLENDING_NONE"}function Kb(i,e,t,n){let s=i.getContext(),r=t.defines,o=t.vertexShader,a=t.fragmentShader,l=qb(t),c=t.envMapPMREM===!0?"ENVMAP_TYPE_PMREM":"ENVMAP_TYPE_CUBE",h=Zb(t),d=Jb(t),u=kb(t),p=zb(r),m=s.createProgram(),y,x,f=t.glslVersion?"#version "+t.glslVersion+`
`:"";t.isRawShaderMaterial?(y=["#define SHADER_TYPE "+t.shaderType,"#define SHADER_NAME "+t.shaderName,p].filter(fo).join(`
`),y.length>0&&(y+=`
`),x=["#define SHADER_TYPE "+t.shaderType,"#define SHADER_NAME "+t.shaderName,p].filter(fo).join(`
`),x.length>0&&(x+=`
`)):(y=[xp(t),"#define SHADER_TYPE "+t.shaderType,"#define SHADER_NAME "+t.shaderName,p,t.extensionClipCullDistance?"#define USE_CLIP_DISTANCE":"",t.batching?"#define USE_BATCHING":"",t.batchingColor?"#define USE_BATCHING_COLOR":"",t.instancing?"#define USE_INSTANCING":"",t.instancingColor?"#define USE_INSTANCING_COLOR":"",t.instancingMorph?"#define USE_INSTANCING_MORPH":"",t.useFog&&t.fog?"#define USE_FOG":"",t.useFog&&t.fogExp2?"#define FOG_EXP2":"",t.map?"#define USE_MAP":"",t.envMap?"#define USE_ENVMAP":"",t.envMap?"#define "+h:"",t.lightMap?"#define USE_LIGHTMAP":"",t.aoMap?"#define USE_AOMAP":"",t.bumpMap?"#define USE_BUMPMAP":"",t.normalMap?"#define USE_NORMALMAP":"",t.normalMapObjectSpace?"#define USE_NORMALMAP_OBJECTSPACE":"",t.normalMapTangentSpace?"#define USE_NORMALMAP_TANGENTSPACE":"",t.displacementMap?"#define USE_DISPLACEMENTMAP":"",t.emissiveMap?"#define USE_EMISSIVEMAP":"",t.anisotropy?"#define USE_ANISOTROPY":"",t.anisotropyMap?"#define USE_ANISOTROPYMAP":"",t.clearcoatMap?"#define USE_CLEARCOATMAP":"",t.clearcoatRoughnessMap?"#define USE_CLEARCOAT_ROUGHNESSMAP":"",t.clearcoatNormalMap?"#define USE_CLEARCOAT_NORMALMAP":"",t.diffuseRoughnessMap?"#define USE_DIFFUSE_ROUGHNESSMAP":"",t.iridescenceMap?"#define USE_IRIDESCENCEMAP":"",t.iridescenceThicknessMap?"#define USE_IRIDESCENCE_THICKNESSMAP":"",t.specularMap?"#define USE_SPECULARMAP":"",t.specularColorMap?"#define USE_SPECULAR_COLORMAP":"",t.specularIntensityMap?"#define USE_SPECULAR_INTENSITYMAP":"",t.roughnessMap?"#define USE_ROUGHNESSMAP":"",t.metalnessMap?"#define USE_METALNESSMAP":"",t.alphaMap?"#define USE_ALPHAMAP":"",t.alphaHash?"#define USE_ALPHAHASH":"",t.transmission?"#define USE_TRANSMISSION":"",t.transmissionMap?"#define USE_TRANSMISSIONMAP":"",t.thicknessMap?"#define USE_THICKNESSMAP":"",t.sheenColorMap?"#define USE_SHEEN_COLORMAP":"",t.sheenRoughnessMap?"#define USE_SHEEN_ROUGHNESSMAP":"",t.mapUv?"#define MAP_UV "+t.mapUv:"",t.alphaMapUv?"#define ALPHAMAP_UV "+t.alphaMapUv:"",t.lightMapUv?"#define LIGHTMAP_UV "+t.lightMapUv:"",t.aoMapUv?"#define AOMAP_UV "+t.aoMapUv:"",t.emissiveMapUv?"#define EMISSIVEMAP_UV "+t.emissiveMapUv:"",t.bumpMapUv?"#define BUMPMAP_UV "+t.bumpMapUv:"",t.normalMapUv?"#define NORMALMAP_UV "+t.normalMapUv:"",t.displacementMapUv?"#define DISPLACEMENTMAP_UV "+t.displacementMapUv:"",t.metalnessMapUv?"#define METALNESSMAP_UV "+t.metalnessMapUv:"",t.roughnessMapUv?"#define ROUGHNESSMAP_UV "+t.roughnessMapUv:"",t.anisotropyMapUv?"#define ANISOTROPYMAP_UV "+t.anisotropyMapUv:"",t.clearcoatMapUv?"#define CLEARCOATMAP_UV "+t.clearcoatMapUv:"",t.clearcoatNormalMapUv?"#define CLEARCOAT_NORMALMAP_UV "+t.clearcoatNormalMapUv:"",t.clearcoatRoughnessMapUv?"#define CLEARCOAT_ROUGHNESSMAP_UV "+t.clearcoatRoughnessMapUv:"",t.diffuseRoughnessMapUv?"#define DIFFUSE_ROUGHNESSMAP_UV "+t.diffuseRoughnessMapUv:"",t.iridescenceMapUv?"#define IRIDESCENCEMAP_UV "+t.iridescenceMapUv:"",t.iridescenceThicknessMapUv?"#define IRIDESCENCE_THICKNESSMAP_UV "+t.iridescenceThicknessMapUv:"",t.sheenColorMapUv?"#define SHEEN_COLORMAP_UV "+t.sheenColorMapUv:"",t.sheenRoughnessMapUv?"#define SHEEN_ROUGHNESSMAP_UV "+t.sheenRoughnessMapUv:"",t.specularMapUv?"#define SPECULARMAP_UV "+t.specularMapUv:"",t.specularColorMapUv?"#define SPECULAR_COLORMAP_UV "+t.specularColorMapUv:"",t.specularIntensityMapUv?"#define SPECULAR_INTENSITYMAP_UV "+t.specularIntensityMapUv:"",t.transmissionMapUv?"#define TRANSMISSIONMAP_UV "+t.transmissionMapUv:"",t.thicknessMapUv?"#define THICKNESSMAP_UV "+t.thicknessMapUv:"",t.vertexTangents&&t.flatShading===!1?"#define USE_TANGENT":"",t.vertexNormals?"#define HAS_NORMAL":"",t.vertexColors?"#define USE_COLOR":"",t.vertexAlphas?"#define USE_COLOR_ALPHA":"",t.vertexUv1s?"#define USE_UV1":"",t.vertexUv2s?"#define USE_UV2":"",t.vertexUv3s?"#define USE_UV3":"",t.pointsUvs?"#define USE_POINTS_UV":"",t.flatShading?"#define FLAT_SHADED":"",t.skinning?"#define USE_SKINNING":"",t.morphTargets?"#define USE_MORPHTARGETS":"",t.morphNormals&&t.flatShading===!1?"#define USE_MORPHNORMALS":"",t.morphColors?"#define USE_MORPHCOLORS":"",t.morphTargetsCount>0?"#define MORPHTARGETS_TEXTURE_STRIDE "+t.morphTextureStride:"",t.morphTargetsCount>0?"#define MORPHTARGETS_COUNT "+t.morphTargetsCount:"",t.doubleSided?"#define DOUBLE_SIDED":"",t.flipSided?"#define FLIP_SIDED":"",t.shadowMapEnabled?"#define USE_SHADOWMAP":"",t.shadowMapEnabled?"#define "+l:"",t.sizeAttenuation?"#define USE_SIZEATTENUATION":"",t.logarithmicDepthBuffer?"#define USE_LOGARITHMIC_DEPTH_BUFFER":"",t.reversedDepthBuffer?"#define USE_REVERSED_DEPTH_BUFFER":"","uniform mat4 modelMatrix;","uniform mat4 modelViewMatrix;","uniform mat4 projectionMatrix;","uniform mat4 viewMatrix;","uniform mat3 normalMatrix;","uniform vec3 cameraPosition;","uniform bool isOrthographic;","#ifdef USE_INSTANCING","	attribute mat4 instanceMatrix;","#endif","#ifdef USE_INSTANCING_COLOR","	attribute vec3 instanceColor;","#endif","#ifdef USE_INSTANCING_MORPH","	uniform sampler2D morphTexture;","#endif","attribute vec3 position;","attribute vec3 normal;","attribute vec2 uv;","#ifdef USE_UV1","	attribute vec2 uv1;","#endif","#ifdef USE_UV2","	attribute vec2 uv2;","#endif","#ifdef USE_UV3","	attribute vec2 uv3;","#endif","#ifdef USE_TANGENT","	attribute vec4 tangent;","#endif","#if defined( USE_COLOR_ALPHA )","	attribute vec4 color;","#elif defined( USE_COLOR )","	attribute vec3 color;","#endif","#ifdef USE_SKINNING","	attribute vec4 skinIndex;","	attribute vec4 skinWeight;","#endif",`
`].filter(fo).join(`
`),x=[xp(t),"#define SHADER_TYPE "+t.shaderType,"#define SHADER_NAME "+t.shaderName,p,t.useFog&&t.fog?"#define USE_FOG":"",t.useFog&&t.fogExp2?"#define FOG_EXP2":"",t.alphaToCoverage?"#define ALPHA_TO_COVERAGE":"",t.map?"#define USE_MAP":"",t.matcap?"#define USE_MATCAP":"",t.envMap?"#define USE_ENVMAP":"",t.envMap?"#define "+c:"",t.envMap?"#define "+h:"",t.envMap?"#define "+d:"",t.envMapPMREM?"#define ENVMAP_MAX_LOD "+t.envMapMaxLod+".0":"",t.envMapPMREM?"#define ENVMAP_SIZE "+t.envMapSize+".0":"",t.lightMap?"#define USE_LIGHTMAP":"",t.aoMap?"#define USE_AOMAP":"",t.bumpMap?"#define USE_BUMPMAP":"",t.normalMap?"#define USE_NORMALMAP":"",t.normalMapObjectSpace?"#define USE_NORMALMAP_OBJECTSPACE":"",t.normalMapTangentSpace?"#define USE_NORMALMAP_TANGENTSPACE":"",t.packedNormalMap?"#define USE_PACKED_NORMALMAP":"",t.emissiveMap?"#define USE_EMISSIVEMAP":"",t.anisotropy?"#define USE_ANISOTROPY":"",t.anisotropyMap?"#define USE_ANISOTROPYMAP":"",t.clearcoat?"#define USE_CLEARCOAT":"",t.clearcoatMap?"#define USE_CLEARCOATMAP":"",t.clearcoatRoughnessMap?"#define USE_CLEARCOAT_ROUGHNESSMAP":"",t.clearcoatNormalMap?"#define USE_CLEARCOAT_NORMALMAP":"",t.diffuseRoughness?"#define USE_DIFFUSE_ROUGHNESS":"",t.diffuseRoughnessMap?"#define USE_DIFFUSE_ROUGHNESSMAP":"",t.dispersion?"#define USE_DISPERSION":"",t.retroreflection?"#define USE_RETROREFLECTION":"",t.iridescence?"#define USE_IRIDESCENCE":"",t.iridescenceMap?"#define USE_IRIDESCENCEMAP":"",t.iridescenceThicknessMap?"#define USE_IRIDESCENCE_THICKNESSMAP":"",t.specularMap?"#define USE_SPECULARMAP":"",t.specularColorMap?"#define USE_SPECULAR_COLORMAP":"",t.specularIntensityMap?"#define USE_SPECULAR_INTENSITYMAP":"",t.roughnessMap?"#define USE_ROUGHNESSMAP":"",t.metalnessMap?"#define USE_METALNESSMAP":"",t.alphaMap?"#define USE_ALPHAMAP":"",t.alphaTest?"#define USE_ALPHATEST":"",t.alphaHash?"#define USE_ALPHAHASH":"",t.sheen?"#define USE_SHEEN":"",t.sheenColorMap?"#define USE_SHEEN_COLORMAP":"",t.sheenRoughnessMap?"#define USE_SHEEN_ROUGHNESSMAP":"",t.transmission?"#define USE_TRANSMISSION":"",t.transmissionMap?"#define USE_TRANSMISSIONMAP":"",t.thicknessMap?"#define USE_THICKNESSMAP":"",t.vertexTangents&&t.flatShading===!1?"#define USE_TANGENT":"",t.vertexColors||t.instancingColor?"#define USE_COLOR":"",t.vertexAlphas||t.batchingColor?"#define USE_COLOR_ALPHA":"",t.vertexUv1s?"#define USE_UV1":"",t.vertexUv2s?"#define USE_UV2":"",t.vertexUv3s?"#define USE_UV3":"",t.pointsUvs?"#define USE_POINTS_UV":"",t.gradientMap?"#define USE_GRADIENTMAP":"",t.flatShading?"#define FLAT_SHADED":"",t.doubleSided?"#define DOUBLE_SIDED":"",t.flipSided?"#define FLIP_SIDED":"",t.shadowMapEnabled?"#define USE_SHADOWMAP":"",t.shadowMapEnabled?"#define "+l:"",t.premultipliedAlpha?"#define PREMULTIPLIED_ALPHA":"",t.decodeVideoTexture?"#define DECODE_VIDEO_TEXTURE":"",t.decodeVideoTextureEmissive?"#define DECODE_VIDEO_TEXTURE_EMISSIVE":"",t.logarithmicDepthBuffer?"#define USE_LOGARITHMIC_DEPTH_BUFFER":"",t.reversedDepthBuffer?"#define USE_REVERSED_DEPTH_BUFFER":"","uniform mat4 viewMatrix;","uniform vec3 cameraPosition;","uniform bool isOrthographic;",t.toneMapping!==Qn?"#define TONE_MAPPING":"",t.toneMapping!==Qn?He.tonemapping_pars_fragment:"",t.toneMapping!==Qn?Ob("toneMapping",t.toneMapping):"",t.dithering?"#define DITHERING":"",t.opaque?"#define OPAQUE":"",He.colorspace_pars_fragment,Ub("linearToOutputTexel",t.outputColorSpace),Bb(),t.useDepthPacking?"#define DEPTH_PACKING "+t.depthPacking:"",`
`].filter(fo).join(`
`)),o=mu(o),o=pp(o,t),o=mp(o,t),a=mu(a),a=pp(a,t),a=mp(a,t),o=gp(o),a=gp(a),t.isRawShaderMaterial!==!0&&(f=`#version 300 es
`,y=[u,"#define attribute in","#define varying out","#define texture2D texture"].join(`
`)+`
`+y,x=["#define varying in",t.glslVersion===tu?"":"layout(location = 0) out highp vec4 pc_fragColor;",t.glslVersion===tu?"":"#define gl_FragColor pc_fragColor","#define gl_FragDepthEXT gl_FragDepth","#define texture2D texture","#define textureCube texture","#define texture2DProj textureProj","#define texture2DLodEXT textureLod","#define texture2DProjLodEXT textureProjLod","#define textureCubeLodEXT textureLod","#define texture2DGradEXT textureGrad","#define texture2DProjGradEXT textureProjGrad","#define textureCubeGradEXT textureGrad"].join(`
`)+`
`+x);let _=f+y+o,E=f+x+a,M=up(s,s.VERTEX_SHADER,_),T=up(s,s.FRAGMENT_SHADER,E);s.attachShader(m,M),s.attachShader(m,T),t.index0AttributeName!==void 0?s.bindAttribLocation(m,0,t.index0AttributeName):t.hasPositionAttribute===!0&&s.bindAttribLocation(m,0,"position"),s.linkProgram(m);function w(C){if(i.debug.checkShaderErrors){let U=s.getProgramInfoLog(m)||"",F=s.getShaderInfoLog(M)||"",L=s.getShaderInfoLog(T)||"",k=U.trim(),z=F.trim(),W=L.trim(),O=!0,Y=!0;if(s.getProgramParameter(m,s.LINK_STATUS)===!1)if(O=!1,typeof i.debug.onShaderError=="function")i.debug.onShaderError(s,m,M,T);else{let B=fp(s,M,"vertex"),q=fp(s,T,"fragment");De("WebGLProgram: Shader Error "+s.getError()+" - VALIDATE_STATUS "+s.getProgramParameter(m,s.VALIDATE_STATUS)+`

Material Name: `+C.name+`
Material Type: `+C.type+`

Program Info Log: `+k+`
`+B+`
`+q)}else k!==""?Ce("WebGLProgram: Program Info Log:",k):(z===""||W==="")&&(Y=!1);Y&&(C.diagnostics={runnable:O,programLog:k,vertexShader:{log:z,prefix:y},fragmentShader:{log:W,prefix:x}})}s.deleteShader(M),s.deleteShader(T),g=new Zs(s,m),b=Vb(s,m)}let g;this.getUniforms=function(){return g===void 0&&w(this),g};let b;this.getAttributes=function(){return b===void 0&&w(this),b};let I=t.rendererExtensionParallelShaderCompile===!1;return this.isReady=function(){return I===!1&&(I=s.getProgramParameter(m,Ib)),I},this.destroy=function(){n.releaseStatesOfProgram(this),s.deleteProgram(m),this.program=void 0},this.type=t.shaderType,this.name=t.shaderName,this.id=Lb++,this.cacheKey=e,this.usedTimes=1,this.program=m,this.vertexShader=M,this.fragmentShader=T,this}var Qb=0,gu=class{constructor(){this.shaderCache=new Map,this.materialCache=new Map}update(e,t,n){let s=this._getShaderCacheForMaterial(e);return s.has(t)===!1&&(s.add(t),t.usedTimes++),s.has(n)===!1&&(s.add(n),n.usedTimes++),this}remove(e){let t=this.materialCache.get(e);for(let n of t)n.usedTimes--,n.usedTimes===0&&this.shaderCache.delete(n.code);return this.materialCache.delete(e),this}getVertexShaderStage(e){return this._getShaderStage(e.vertexShader)}getFragmentShaderStage(e){return this._getShaderStage(e.fragmentShader)}dispose(){this.shaderCache.clear(),this.materialCache.clear()}_getShaderCacheForMaterial(e){let t=this.materialCache,n=t.get(e);return n===void 0&&(n=new Set,t.set(e,n)),n}_getShaderStage(e){let t=this.shaderCache,n=t.get(e);return n===void 0&&(n=new xu(e),t.set(e,n)),n}},xu=class{constructor(e){this.id=Qb++,this.code=e,this.usedTimes=0}};function eS(i){return i===Vi||i===oo||i===ao}function tS(i,e,t,n,s,r){let o=new Lr,a=new gu,l=new Set,c=[],h=new Map,d=n.logarithmicDepthBuffer,u={MeshDepthMaterial:"depth",MeshDistanceMaterial:"distance",MeshNormalMaterial:"normal",MeshBasicMaterial:"basic",MeshLambertMaterial:"lambert",MeshPhongMaterial:"phong",MeshToonMaterial:"toon",MeshStandardMaterial:"physical",MeshPhysicalMaterial:"physical",MeshMatcapMaterial:"matcap",LineBasicMaterial:"basic",LineDashedMaterial:"dashed",PointsMaterial:"points",ShadowMaterial:"shadow",SpriteMaterial:"sprite"};function p(g){return l.add(g),g===0?"uv":`uv${g}`}function m(g,b,I,C,U,F){let L=C.fog,k=U.geometry,z=g.isMeshStandardMaterial||g.isMeshLambertMaterial||g.isMeshPhongMaterial?C.environment:null,W=g.isMeshStandardMaterial||g.isMeshLambertMaterial&&!g.envMap||g.isMeshPhongMaterial&&!g.envMap,O=e.get(g.envMap||z,W),Y=u[g.type],B=n.precision;g.precision!==null&&(B=n.getMaxPrecision(g.precision),B!==g.precision&&Ce("WebGLProgram.getParameters:",g.precision,"not supported, using",B,"instead."));let q=k.morphAttributes.position||k.morphAttributes.normal||k.morphAttributes.color,ae=q!==void 0?q.length:0,Q=0;k.morphAttributes.position!==void 0&&(Q=1),k.morphAttributes.normal!==void 0&&(Q=2),k.morphAttributes.color!==void 0&&(Q=3);let Te,$,se,xe;if(Y){let me=Qt[Y];Te=me.vertexShader,$=me.fragmentShader}else{Te=g.vertexShader,$=g.fragmentShader;let me=a.getVertexShaderStage(g),ze=a.getFragmentShaderStage(g);a.update(g,me,ze),se=me.id,xe=ze.id}let Re=i.getRenderTarget(),ge=i.state.buffers.depth.getReversed(),Be=U.isInstancedMesh===!0,bt=U.isBatchedMesh===!0,Pe=!!g.map,st=!!g.matcap,ut=!!O,Ze=ut&&O.isPMREMTexture===!0,Dt=!!g.aoMap,_t=!!g.lightMap,pn=!!g.bumpMap&&g.wireframe===!1,dt=!!g.normalMap,Tn=!!g.displacementMap,Nt=!!g.emissiveMap,rn=!!g.metalnessMap,mn=!!g.roughnessMap,gn=g.anisotropy>0,N=g.clearcoat>0,xn=g.diffuseRoughness>0,ft=g.dispersion>0,pt=g.retroreflectivity>0,le=g.iridescence>0,Et=g.sheen>0,Ie=g.transmission>0,Fe=gn&&!!g.anisotropyMap,A=N&&!!g.clearcoatMap,v=N&&!!g.clearcoatNormalMap,V=N&&!!g.clearcoatRoughnessMap,ee=xn&&!!g.diffuseRoughnessMap,K=le&&!!g.iridescenceMap,re=le&&!!g.iridescenceThicknessMap,ce=Et&&!!g.sheenColorMap,j=Et&&!!g.sheenRoughnessMap,J=!!g.specularMap,oe=!!g.specularColorMap,be=!!g.specularIntensityMap,P=Ie&&!!g.transmissionMap,Z=Ie&&!!g.thicknessMap,te=!!g.gradientMap,ie=!!g.alphaMap,fe=g.alphaTest>0,pe=!!g.alphaHash,Le=!!g.extensions,ne=Qn;g.toneMapped&&(Re===null||Re.isXRRenderTarget===!0)&&(ne=i.toneMapping);let ke=Ze?O.isCompressedCubeTexture?O.image[0].mipmaps:O.mipmaps:null,Ee={shaderID:Y,shaderType:g.type,shaderName:g.name,vertexShader:Te,fragmentShader:$,defines:g.defines,customVertexShaderID:se,customFragmentShaderID:xe,isRawShaderMaterial:g.isRawShaderMaterial===!0,glslVersion:g.glslVersion,precision:B,batching:bt,batchingColor:bt&&U._colorsTexture!==null,instancing:Be,instancingColor:Be&&U.instanceColor!==null,instancingMorph:Be&&U.morphTexture!==null,outputColorSpace:Re===null?i.outputColorSpace:Re.isXRRenderTarget===!0?Re.texture.colorSpace:Je.workingColorSpace,alphaToCoverage:!!g.alphaToCoverage,map:Pe,matcap:st,envMap:ut,envMapMode:ut&&O.mapping,envMapPMREM:Ze,envMapMaxLod:Ze?ke.length-1:null,envMapSize:Ze?ke[0].width:null,aoMap:Dt,lightMap:_t,bumpMap:pn,normalMap:dt,displacementMap:Tn,emissiveMap:Nt,normalMapObjectSpace:dt&&g.normalMapType===Of,normalMapTangentSpace:dt&&g.normalMapType===jh,packedNormalMap:dt&&g.normalMapType===jh&&eS(g.normalMap.format),metalnessMap:rn,roughnessMap:mn,anisotropy:gn,anisotropyMap:Fe,clearcoat:N,clearcoatMap:A,clearcoatNormalMap:v,clearcoatRoughnessMap:V,diffuseRoughness:xn,diffuseRoughnessMap:ee,dispersion:ft,retroreflection:pt,iridescence:le,iridescenceMap:K,iridescenceThicknessMap:re,sheen:Et,sheenColorMap:ce,sheenRoughnessMap:j,specularMap:J,specularColorMap:oe,specularIntensityMap:be,transmission:Ie,transmissionMap:P,thicknessMap:Z,gradientMap:te,opaque:g.transparent===!1&&g.blending===qs&&g.alphaToCoverage===!1,alphaMap:ie,alphaTest:fe,alphaHash:pe,combine:g.combine,mapUv:Pe&&p(g.map.channel),aoMapUv:Dt&&p(g.aoMap.channel),lightMapUv:_t&&p(g.lightMap.channel),bumpMapUv:pn&&p(g.bumpMap.channel),normalMapUv:dt&&p(g.normalMap.channel),displacementMapUv:Tn&&p(g.displacementMap.channel),emissiveMapUv:Nt&&p(g.emissiveMap.channel),metalnessMapUv:rn&&p(g.metalnessMap.channel),roughnessMapUv:mn&&p(g.roughnessMap.channel),anisotropyMapUv:Fe&&p(g.anisotropyMap.channel),clearcoatMapUv:A&&p(g.clearcoatMap.channel),clearcoatNormalMapUv:v&&p(g.clearcoatNormalMap.channel),clearcoatRoughnessMapUv:V&&p(g.clearcoatRoughnessMap.channel),diffuseRoughnessMapUv:ee&&p(g.diffuseRoughnessMap.channel),iridescenceMapUv:K&&p(g.iridescenceMap.channel),iridescenceThicknessMapUv:re&&p(g.iridescenceThicknessMap.channel),sheenColorMapUv:ce&&p(g.sheenColorMap.channel),sheenRoughnessMapUv:j&&p(g.sheenRoughnessMap.channel),specularMapUv:J&&p(g.specularMap.channel),specularColorMapUv:oe&&p(g.specularColorMap.channel),specularIntensityMapUv:be&&p(g.specularIntensityMap.channel),transmissionMapUv:P&&p(g.transmissionMap.channel),thicknessMapUv:Z&&p(g.thicknessMap.channel),alphaMapUv:ie&&p(g.alphaMap.channel),vertexTangents:!!k.attributes.tangent&&(dt||gn),vertexNormals:!!k.attributes.normal,vertexColors:g.vertexColors,vertexAlphas:g.vertexColors===!0&&!!k.attributes.color&&k.attributes.color.itemSize===4,pointsUvs:U.isPoints===!0&&!!k.attributes.uv&&(Pe||ie),fog:!!L,useFog:g.fog===!0,fogExp2:!!L&&L.isFogExp2,flatShading:g.wireframe===!1&&(g.flatShading===!0||k.attributes.normal===void 0&&dt===!1&&(g.isMeshLambertMaterial||g.isMeshPhongMaterial||g.isMeshStandardMaterial||g.isMeshPhysicalMaterial)),sizeAttenuation:g.sizeAttenuation===!0,logarithmicDepthBuffer:d,reversedDepthBuffer:ge,skinning:U.isSkinnedMesh===!0,hasPositionAttribute:k.attributes.position!==void 0,morphTargets:k.morphAttributes.position!==void 0,morphNormals:k.morphAttributes.normal!==void 0,morphColors:k.morphAttributes.color!==void 0,morphTargetsCount:ae,morphTextureStride:Q,numSunLights:b.sun.length,numDirLights:b.directional.length,numPointLights:b.point.length,numSpotLights:b.spot.length,numSpotLightMaps:b.spotLightMap.length,numRectAreaLights:b.rectArea.length,numHemiLights:b.hemi.length,numSunLightShadows:b.sunShadowMap.length,numDirLightShadows:b.directionalShadowMap.length,numPointLightShadows:b.pointShadowMap.length,numSpotLightShadows:b.spotShadowMap.length,numSpotLightShadowsWithMaps:b.numSpotLightShadowsWithMaps,numLightProbeGrids:F.filter(me=>me.texture!==null).length,numClippingPlanes:r.numPlanes,numClipIntersection:r.numIntersection,dithering:g.dithering,shadowMapEnabled:i.shadowMap.enabled&&I.length>0,shadowMapType:i.shadowMap.type,toneMapping:ne,decodeVideoTexture:Pe&&g.map.isVideoTexture===!0&&Je.getTransfer(g.map.colorSpace)===it,decodeVideoTextureEmissive:Nt&&g.emissiveMap.isVideoTexture===!0&&Je.getTransfer(g.emissiveMap.colorSpace)===it,premultipliedAlpha:g.premultipliedAlpha,doubleSided:g.side===Tt,flipSided:g.side===Ot,useDepthPacking:g.depthPacking>=0,depthPacking:g.depthPacking||0,index0AttributeName:g.index0AttributeName,extensionClipCullDistance:Le&&g.extensions.clipCullDistance===!0&&t.has("WEBGL_clip_cull_distance"),extensionMultiDraw:(Le&&g.extensions.multiDraw===!0||bt)&&t.has("WEBGL_multi_draw"),rendererExtensionParallelShaderCompile:t.has("KHR_parallel_shader_compile"),customProgramCacheKey:g.customProgramCacheKey()};return Ee.vertexUv1s=l.has(1),Ee.vertexUv2s=l.has(2),Ee.vertexUv3s=l.has(3),l.clear(),Ee}function y(g){let b=[];if(g.shaderID?b.push(g.shaderID):(b.push(g.customVertexShaderID),b.push(g.customFragmentShaderID)),g.defines!==void 0)for(let I in g.defines)b.push(I),b.push(g.defines[I]);return g.isRawShaderMaterial===!1&&(x(b,g),f(b,g)),b.push(g.customProgramCacheKey),b.join()}function x(g,b){g.push(b.precision),g.push(b.outputColorSpace),g.push(b.envMapMode),g.push(b.envMapPMREM),g.push(b.envMapMaxLod),g.push(b.envMapSize),g.push(b.mapUv),g.push(b.alphaMapUv),g.push(b.lightMapUv),g.push(b.aoMapUv),g.push(b.bumpMapUv),g.push(b.normalMapUv),g.push(b.displacementMapUv),g.push(b.emissiveMapUv),g.push(b.metalnessMapUv),g.push(b.roughnessMapUv),g.push(b.anisotropyMapUv),g.push(b.clearcoatMapUv),g.push(b.clearcoatNormalMapUv),g.push(b.clearcoatRoughnessMapUv),g.push(b.diffuseRoughnessMapUv),g.push(b.iridescenceMapUv),g.push(b.iridescenceThicknessMapUv),g.push(b.sheenColorMapUv),g.push(b.sheenRoughnessMapUv),g.push(b.specularMapUv),g.push(b.specularColorMapUv),g.push(b.specularIntensityMapUv),g.push(b.transmissionMapUv),g.push(b.thicknessMapUv),g.push(b.combine),g.push(b.fogExp2),g.push(b.sizeAttenuation),g.push(b.morphTargetsCount),g.push(b.numSunLights),g.push(b.numDirLights),g.push(b.numPointLights),g.push(b.numSpotLights),g.push(b.numSpotLightMaps),g.push(b.numHemiLights),g.push(b.numRectAreaLights),g.push(b.numSunLightShadows),g.push(b.numDirLightShadows),g.push(b.numPointLightShadows),g.push(b.numSpotLightShadows),g.push(b.numSpotLightShadowsWithMaps),g.push(b.numLightProbeGrids),g.push(b.shadowMapType),g.push(b.toneMapping),g.push(b.numClippingPlanes),g.push(b.numClipIntersection),g.push(b.depthPacking)}function f(g,b){o.disableAll(),b.instancing&&o.enable(0),b.instancingColor&&o.enable(1),b.instancingMorph&&o.enable(2),b.matcap&&o.enable(3),b.envMap&&o.enable(4),b.normalMapObjectSpace&&o.enable(5),b.normalMapTangentSpace&&o.enable(6),b.clearcoat&&o.enable(7),b.iridescence&&o.enable(8),b.alphaTest&&o.enable(9),b.vertexColors&&o.enable(10),b.vertexAlphas&&o.enable(11),b.vertexUv1s&&o.enable(12),b.vertexUv2s&&o.enable(13),b.vertexUv3s&&o.enable(14),b.vertexTangents&&o.enable(15),b.anisotropy&&o.enable(16),b.alphaHash&&o.enable(17),b.batching&&o.enable(18),b.dispersion&&o.enable(19),b.retroreflection&&o.enable(24),b.diffuseRoughness&&o.enable(25),b.batchingColor&&o.enable(20),b.gradientMap&&o.enable(21),b.packedNormalMap&&o.enable(22),b.vertexNormals&&o.enable(23),g.push(o.mask),o.disableAll(),b.fog&&o.enable(0),b.useFog&&o.enable(1),b.flatShading&&o.enable(2),b.logarithmicDepthBuffer&&o.enable(3),b.reversedDepthBuffer&&o.enable(4),b.skinning&&o.enable(5),b.morphTargets&&o.enable(6),b.morphNormals&&o.enable(7),b.morphColors&&o.enable(8),b.premultipliedAlpha&&o.enable(9),b.shadowMapEnabled&&o.enable(10),b.doubleSided&&o.enable(11),b.flipSided&&o.enable(12),b.useDepthPacking&&o.enable(13),b.dithering&&o.enable(14),b.transmission&&o.enable(15),b.sheen&&o.enable(16),b.opaque&&o.enable(17),b.pointsUvs&&o.enable(18),b.decodeVideoTexture&&o.enable(19),b.decodeVideoTextureEmissive&&o.enable(20),b.alphaToCoverage&&o.enable(21),b.numLightProbeGrids>0&&o.enable(22),b.hasPositionAttribute&&o.enable(23),g.push(o.mask)}function _(g){let b=u[g.type],I;if(b){let C=Qt[b];I=ho.clone(C.uniforms)}else I=g.uniforms;return I}function E(g,b){let I=h.get(b);return I!==void 0?++I.usedTimes:(I=new Kb(i,b,g,s),c.push(I),h.set(b,I)),I}function M(g){if(--g.usedTimes===0){let b=c.indexOf(g);c[b]=c[c.length-1],c.pop(),h.delete(g.cacheKey),g.destroy()}}function T(g){a.remove(g)}function w(){a.dispose()}return{getParameters:m,getProgramCacheKey:y,getUniforms:_,acquireProgram:E,releaseProgram:M,releaseShaderCache:T,programs:c,dispose:w}}function nS(){let i=new WeakMap;function e(o){return i.has(o)}function t(o){let a=i.get(o);return a===void 0&&(a={},i.set(o,a)),a}function n(o){i.delete(o)}function s(o,a,l){i.get(o)[a]=l}function r(){i=new WeakMap}return{has:e,get:t,remove:n,update:s,dispose:r}}function iS(i,e){return i.groupOrder!==e.groupOrder?i.groupOrder-e.groupOrder:i.renderOrder!==e.renderOrder?i.renderOrder-e.renderOrder:i.material.id!==e.material.id?i.material.id-e.material.id:i.materialVariant!==e.materialVariant?i.materialVariant-e.materialVariant:i.z!==e.z?i.z-e.z:i.id-e.id}function yp(i,e){return i.groupOrder!==e.groupOrder?i.groupOrder-e.groupOrder:i.renderOrder!==e.renderOrder?i.renderOrder-e.renderOrder:i.z!==e.z?e.z-i.z:i.id-e.id}function _p(){let i=[],e=0,t=[],n=[],s=[];function r(){e=0,t.length=0,n.length=0,s.length=0}function o(u){let p=0;return u.isInstancedMesh&&(p+=2),u.isSkinnedMesh&&(p+=1),p}function a(u,p,m,y,x,f){let _=i[e];return _===void 0?(_={id:u.id,object:u,geometry:p,material:m,materialVariant:o(u),groupOrder:y,renderOrder:u.renderOrder,z:x,group:f},i[e]=_):(_.id=u.id,_.object=u,_.geometry=p,_.material=m,_.materialVariant=o(u),_.groupOrder=y,_.renderOrder=u.renderOrder,_.z=x,_.group=f),e++,_}function l(u,p,m,y,x,f,_){_.reversedDepth===!0&&(x=-x);let E=a(u,p,m,y,x,f);m.transmission>0?n.push(E):m.transparent===!0?s.push(E):t.push(E)}function c(u,p,m,y,x,f){let _=a(u,p,m,y,x,f);m.transmission>0?n.unshift(_):m.transparent===!0?s.unshift(_):t.unshift(_)}function h(u,p){t.length>1&&t.sort(u||iS),n.length>1&&n.sort(p||yp),s.length>1&&s.sort(p||yp)}function d(){for(let u=e,p=i.length;u<p;u++){let m=i[u];if(m.id===null)break;m.id=null,m.object=null,m.geometry=null,m.material=null,m.group=null}}return{opaque:t,transmissive:n,transparent:s,init:r,push:l,unshift:c,finish:d,sort:h}}function sS(){let i=new WeakMap;function e(n,s){let r=i.get(n),o;return r===void 0?(o=new _p,i.set(n,[o])):s>=r.length?(o=new _p,r.push(o)):o=r[s],o}function t(){i=new WeakMap}return{get:e,dispose:t}}function rS(){let i={};return{get:function(e){if(i[e.id]!==void 0)return i[e.id];let t;switch(e.type){case"SunLight":case"DirectionalLight":t={direction:new R,color:new Ge};break;case"SpotLight":t={position:new R,direction:new R,color:new Ge,distance:0,coneCos:0,penumbraCos:0,decay:0};break;case"PointLight":t={position:new R,color:new Ge,distance:0,decay:0};break;case"HemisphereLight":t={direction:new R,skyColor:new Ge,groundColor:new Ge};break;case"RectAreaLight":t={color:new Ge,position:new R,halfWidth:new R,halfHeight:new R};break}return i[e.id]=t,t}}}function oS(){let i={};return{get:function(e){if(i[e.id]!==void 0)return i[e.id];let t;switch(e.type){case"SunLight":case"DirectionalLight":t={shadowIntensity:1,shadowBias:0,shadowNormalBias:0,shadowRadius:1,shadowMapSize:new ve};break;case"SpotLight":t={shadowIntensity:1,shadowBias:0,shadowNormalBias:0,shadowRadius:1,shadowMapSize:new ve};break;case"PointLight":t={shadowIntensity:1,shadowBias:0,shadowNormalBias:0,shadowRadius:1,shadowMapSize:new ve,shadowCameraNear:1,shadowCameraFar:1e3};break}return i[e.id]=t,t}}}var aS=0;function lS(i,e){return(e.castShadow?2:0)-(i.castShadow?2:0)+(e.map?1:0)-(i.map?1:0)}function cS(i){let e=new rS,t=oS(),n={version:0,hash:{sunLength:-1,directionalLength:-1,pointLength:-1,spotLength:-1,rectAreaLength:-1,hemiLength:-1,numSunShadows:-1,numDirectionalShadows:-1,numPointShadows:-1,numSpotShadows:-1,numSpotMaps:-1},ambient:[0,0,0],sun:[],sunShadow:[],sunShadowMap:[],sunShadowMatrix:[],sunShadowCascade:[],directional:[],directionalShadow:[],directionalShadowMap:[],directionalShadowMatrix:[],spot:[],spotLightMap:[],spotShadow:[],spotShadowMap:[],spotLightMatrix:[],rectArea:[],rectAreaLTC1:null,rectAreaLTC2:null,point:[],pointShadow:[],pointShadowMap:[],pointShadowMatrix:[],hemi:[],numSpotLightShadowsWithMaps:0},s=new R,r=new Ye,o=new Ye;function a(c){let h=0,d=0,u=0,p=0,m=0,y=0,x=0,f=0,_=0,E=0,M=0,T=0,w=0,g=0,b=0,I=0;c.sort(lS);for(let U=0,F=c.length;U<F;U++){let L=c[U],k=L.color,z=L.intensity,W=L.distance,O=null;if(L.shadow&&L.shadow.map&&(L.shadow.map.texture.format===Vi?O=L.shadow.map.texture:O=L.shadow.map.depthTexture||L.shadow.map.texture),L.isAmbientLight)h+=k.r*z,d+=k.g*z,u+=k.b*z;else if(L.isSunLight){let Y=e.get(L);if(Y.color.copy(L.color).multiplyScalar(L.intensity),L.castShadow){let B=L.shadow,q=t.get(L);q.shadowIntensity=B.intensity,q.shadowBias=B.bias,q.shadowNormalBias=B.normalBias,q.shadowRadius=B.radius,q.shadowMapSize.copy(B.mapSize).multiply(B.getFrameExtents()),n.sunShadow[m]=q,n.sunShadowMap[m]=O;let ae=B.getViewportCount();for(let Q=0;Q<ae;Q++)n.sunShadowMatrix[y+Q]=B.getMatrix(Q),n.sunShadowCascade[y+Q]=B._cascadeData[Q];y+=ae,m++}n.sun[p]=Y,p++}else if(L.isDirectionalLight){let Y=e.get(L);if(Y.color.copy(L.color).multiplyScalar(L.intensity),L.castShadow){let B=L.shadow,q=t.get(L);q.shadowIntensity=B.intensity,q.shadowBias=B.bias,q.shadowNormalBias=B.normalBias,q.shadowRadius=B.radius,q.shadowMapSize=B.mapSize,n.directionalShadow[x]=q,n.directionalShadowMap[x]=O,n.directionalShadowMatrix[x]=L.shadow.matrix,T++}n.directional[x]=Y,x++}else if(L.isSpotLight){let Y=e.get(L);Y.position.setFromMatrixPosition(L.matrixWorld),Y.color.copy(k).multiplyScalar(z),Y.distance=W,Y.coneCos=Math.cos(L.angle),Y.penumbraCos=Math.cos(L.angle*(1-L.penumbra)),Y.decay=L.decay,n.spot[_]=Y;let B=L.shadow;if(L.map&&(n.spotLightMap[b]=L.map,b++,B.updateMatrices(L),L.castShadow&&I++),n.spotLightMatrix[_]=B.matrix,L.castShadow){let q=t.get(L);q.shadowIntensity=B.intensity,q.shadowBias=B.bias,q.shadowNormalBias=B.normalBias,q.shadowRadius=B.radius,q.shadowMapSize=B.mapSize,n.spotShadow[_]=q,n.spotShadowMap[_]=O,g++}_++}else if(L.isRectAreaLight){let Y=e.get(L);Y.color.copy(k).multiplyScalar(z),Y.halfWidth.set(L.width*.5,0,0),Y.halfHeight.set(0,L.height*.5,0),n.rectArea[E]=Y,E++}else if(L.isPointLight){let Y=e.get(L);if(Y.color.copy(L.color).multiplyScalar(L.intensity),Y.distance=L.distance,Y.decay=L.decay,L.castShadow){let B=L.shadow,q=t.get(L);q.shadowIntensity=B.intensity,q.shadowBias=B.bias,q.shadowNormalBias=B.normalBias,q.shadowRadius=B.radius,q.shadowMapSize=B.mapSize,q.shadowCameraNear=B.camera.near,q.shadowCameraFar=B.camera.far,n.pointShadow[f]=q,n.pointShadowMap[f]=O,n.pointShadowMatrix[f]=L.shadow.matrix,w++}n.point[f]=Y,f++}else if(L.isHemisphereLight){let Y=e.get(L);Y.skyColor.copy(L.color).multiplyScalar(z),Y.groundColor.copy(L.groundColor).multiplyScalar(z),n.hemi[M]=Y,M++}}E>0&&(i.has("OES_texture_float_linear")===!0?(n.rectAreaLTC1=de.LTC_FLOAT_1,n.rectAreaLTC2=de.LTC_FLOAT_2):(n.rectAreaLTC1=de.LTC_HALF_1,n.rectAreaLTC2=de.LTC_HALF_2)),n.ambient[0]=h,n.ambient[1]=d,n.ambient[2]=u;let C=n.hash;(C.sunLength!==p||C.directionalLength!==x||C.pointLength!==f||C.spotLength!==_||C.rectAreaLength!==E||C.hemiLength!==M||C.numSunShadows!==m||C.numDirectionalShadows!==T||C.numPointShadows!==w||C.numSpotShadows!==g||C.numSpotMaps!==b)&&(n.sun.length=p,n.directional.length=x,n.spot.length=_,n.rectArea.length=E,n.point.length=f,n.hemi.length=M,n.sunShadow.length=m,n.sunShadowMap.length=m,n.sunShadowMatrix.length=y,n.sunShadowCascade.length=y,n.directionalShadow.length=T,n.directionalShadowMap.length=T,n.directionalShadowMatrix.length=T,n.pointShadow.length=w,n.pointShadowMap.length=w,n.pointShadowMatrix.length=w,n.spotShadow.length=g,n.spotShadowMap.length=g,n.spotLightMatrix.length=g+b-I,n.spotLightMap.length=b,n.numSpotLightShadowsWithMaps=I,C.sunLength=p,C.directionalLength=x,C.pointLength=f,C.spotLength=_,C.rectAreaLength=E,C.hemiLength=M,C.numSunShadows=m,C.numDirectionalShadows=T,C.numPointShadows=w,C.numSpotShadows=g,C.numSpotMaps=b,n.version=aS++)}function l(c,h){let d=0,u=0,p=0,m=0,y=0,x=0,f=h.matrixWorldInverse;for(let _=0,E=c.length;_<E;_++){let M=c[_];if(M.isSunLight){let T=n.sun[d];T.direction.setFromMatrixPosition(M.matrixWorld),T.direction.transformDirection(f),d++}else if(M.isDirectionalLight){let T=n.directional[u];T.direction.setFromMatrixPosition(M.matrixWorld),s.setFromMatrixPosition(M.target.matrixWorld),T.direction.sub(s),T.direction.transformDirection(f),u++}else if(M.isSpotLight){let T=n.spot[m];T.position.setFromMatrixPosition(M.matrixWorld),T.position.applyMatrix4(f),T.direction.setFromMatrixPosition(M.matrixWorld),s.setFromMatrixPosition(M.target.matrixWorld),T.direction.sub(s),T.direction.transformDirection(f),m++}else if(M.isRectAreaLight){let T=n.rectArea[y];T.position.setFromMatrixPosition(M.matrixWorld),T.position.applyMatrix4(f),o.identity(),r.copy(M.matrixWorld),r.premultiply(f),o.extractRotation(r),T.halfWidth.set(M.width*.5,0,0),T.halfHeight.set(0,M.height*.5,0),T.halfWidth.applyMatrix4(o),T.halfHeight.applyMatrix4(o),y++}else if(M.isPointLight){let T=n.point[p];T.position.setFromMatrixPosition(M.matrixWorld),T.position.applyMatrix4(f),p++}else if(M.isHemisphereLight){let T=n.hemi[x];T.direction.setFromMatrixPosition(M.matrixWorld),T.direction.transformDirection(f),x++}}}return{setup:a,setupView:l,state:n}}function vp(i){let e=new cS(i),t=[],n=[],s=[];function r(d){h.camera=d,t.length=0,n.length=0,s.length=0}function o(d){d.isLightProbeGrid?s.push(d):t.push(d)}function a(d){n.push(d)}function l(){e.setup(t),s.sort((d,u)=>d.priority-u.priority||d.id-u.id)}function c(d){e.setupView(t,d)}let h={lightsArray:t,shadowsArray:n,lightProbeGridArray:s,camera:null,lights:e,transmissionRenderTarget:{},textureUnits:0};return{init:r,state:h,setupLights:l,setupLightsView:c,pushLight:o,pushShadow:a}}function hS(i){let e=new WeakMap;function t(s,r=0){let o=e.get(s),a;return o===void 0?(a=new vp(i),e.set(s,[a])):r>=o.length?(a=new vp(i),o.push(a)):a=o[r],a}function n(){e=new WeakMap}return{get:t,dispose:n}}var uS=`void main() {
	gl_Position = vec4( position, 1.0 );
}`,dS=`uniform sampler2D shadow_pass;
uniform vec2 resolution;
uniform float radius;
void main() {
	const float samples = float( VSM_SAMPLES );
	float mean = 0.0;
	float squared_mean = 0.0;
	float uvStride = samples <= 1.0 ? 0.0 : 2.0 / ( samples - 1.0 );
	float uvStart = samples <= 1.0 ? 0.0 : - 1.0;
	for ( float i = 0.0; i < samples; i ++ ) {
		float uvOffset = uvStart + i * uvStride;
		#ifdef HORIZONTAL_PASS
			vec2 distribution = textureLod( shadow_pass, ( gl_FragCoord.xy + vec2( uvOffset, 0.0 ) * radius ) / resolution, 0.0 ).rg;
			mean += distribution.x;
			squared_mean += distribution.y * distribution.y + distribution.x * distribution.x;
		#else
			float depth = textureLod( shadow_pass, ( gl_FragCoord.xy + vec2( 0.0, uvOffset ) * radius ) / resolution, 0.0 ).r;
			mean += depth;
			squared_mean += depth * depth;
		#endif
	}
	mean = mean / samples;
	squared_mean = squared_mean / samples;
	float std_dev = sqrt( max( 0.0, squared_mean - mean * mean ) );
	gl_FragColor = vec4( mean, std_dev, 0.0, 1.0 );
}`,fS=[new R(1,0,0),new R(-1,0,0),new R(0,1,0),new R(0,-1,0),new R(0,0,1),new R(0,0,-1)],pS=[new R(0,-1,0),new R(0,-1,0),new R(0,0,1),new R(0,0,-1),new R(0,-1,0),new R(0,-1,0)],bp=new Ye,uo=new R,hu=new R;function mS(i,e,t){let n=new ss,s=new ve,r=new ve,o=new tt,a=new za,l=new Va,c={},h=t.maxTextureSize,d={[Kn]:Ot,[Ot]:Kn,[Tt]:Tt},u=new gt({defines:{VSM_SAMPLES:8},uniforms:{shadow_pass:{value:null},resolution:{value:new ve},radius:{value:4}},vertexShader:uS,fragmentShader:dS}),p=u.clone();p.defines.HORIZONTAL_PASS=1;let m=new Qe;m.setAttribute("position",new Jt(new Float32Array([-1,-1,.5,3,-1,.5,-1,3,.5]),3));let y=new ot(m,u),x=this;this.enabled=!1,this.autoUpdate=!0,this.needsUpdate=!1,this.type=Qr;let f=this.type;this.render=function(w,g,b){if(x.enabled===!1||x.autoUpdate===!1&&x.needsUpdate===!1||w.length===0)return;this.type===pf&&(Ce("WebGLShadowMap: PCFSoftShadowMap has been removed. Using PCFShadowMap instead."),this.type=Qr);let I=i.getRenderTarget(),C=i.getActiveCubeFace(),U=i.getActiveMipmapLevel(),F=i.state;F.setBlending(os),F.buffers.depth.getReversed()===!0?F.buffers.color.setClear(0,0,0,0):F.buffers.color.setClear(1,1,1,1),F.buffers.depth.setTest(!0),F.setScissorTest(!1);let L=f!==this.type;L&&g.traverse(function(k){k.material&&(Array.isArray(k.material)?k.material.forEach(z=>z.needsUpdate=!0):k.material.needsUpdate=!0)});for(let k=0,z=w.length;k<z;k++){let W=w[k],O=W.shadow;if(O===void 0){Ce("WebGLShadowMap:",W,"has no shadow.");continue}if(O.autoUpdate===!1&&O.needsUpdate===!1)continue;s.copy(O.mapSize);let Y=O.getFrameExtents();s.multiply(Y),r.copy(O.mapSize),(s.x>h||s.y>h)&&(s.x>h&&(r.x=Math.floor(h/Y.x),s.x=r.x*Y.x,O.mapSize.x=r.x),s.y>h&&(r.y=Math.floor(h/Y.y),s.y=r.y*Y.y,O.mapSize.y=r.y));let B=i.state.buffers.depth.getReversed();if(O.camera._reversedDepth=B,O.map===null||L===!0){if(O.map!==null&&(O.map.depthTexture!==null&&(O.map.depthTexture.dispose(),O.map.depthTexture=null),O.map.dispose()),this.type===Ys){if(W.isPointLight){Ce("WebGLShadowMap: VSM shadow maps are not supported for PointLights. Use PCF or BasicShadowMap instead.");continue}O.map=new cn(s.x,s.y,{format:Vi,type:kn,minFilter:Kt,magFilter:Kt,generateMipmaps:!1}),O.map.texture.name=W.name+".shadowMap",O.map.depthTexture=new mi(s.x,s.y,An),O.map.depthTexture.name=W.name+".shadowMapDepth",O.map.depthTexture.format=Zn,O.map.depthTexture.compareFunction=null,O.map.depthTexture.minFilter=yt,O.map.depthTexture.magFilter=yt}else W.isPointLight?(O.map=new po(s.x),O.map.depthTexture=new kr(s.x,Bn)):(O.map=new cn(s.x,s.y),O.map.depthTexture=new mi(s.x,s.y,Bn)),O.map.depthTexture.name=W.name+".shadowMap",O.map.depthTexture.format=Zn,this.type===Qr?(O.map.depthTexture.compareFunction=B?Kh:Jh,O.map.depthTexture.minFilter=Kt,O.map.depthTexture.magFilter=Kt):(O.map.depthTexture.compareFunction=null,O.map.depthTexture.minFilter=yt,O.map.depthTexture.magFilter=yt);O.camera.updateProjectionMatrix()}O.map.isWebGLCubeRenderTarget!==!0&&(O.map.width!==s.x||O.map.height!==s.y)&&O.map.setSize(s.x,s.y);let q=O.map.isWebGLCubeRenderTarget?6:O.getViewportCount();W.isPointLight!==!0&&O.updateMatrices(W,b);let ae=(O.camera.layers.mask&4294967294)!==0?O.camera.layers:b.layers;for(let Q=0;Q<q;Q++){let Te=O.getCamera(Q);if(W.isPointLight){let $=O.camera,se=O.matrix,xe=W.distance||$.far;xe!==$.far&&($.far=xe,$.updateProjectionMatrix()),uo.setFromMatrixPosition(W.matrixWorld),$.position.copy(uo),hu.copy($.position),hu.add(fS[Q]),$.up.copy(pS[Q]),$.lookAt(hu),$.updateMatrixWorld(),se.makeTranslation(-uo.x,-uo.y,-uo.z),bp.multiplyMatrices($.projectionMatrix,$.matrixWorldInverse),O._frustum.setFromProjectionMatrix(bp,$.coordinateSystem,$.reversedDepth)}if(O.map.isWebGLCubeRenderTarget)i.setRenderTarget(O.map,Q),i.clear();else{Q===0&&(i.setRenderTarget(O.map),i.clear());let $=O.getViewport(Q);o.set(r.x*$.x,r.y*$.y,r.x*$.z,r.y*$.w),F.viewport(o)}n=O.getFrustum(Q),M(g,b,Te,W,ae,this.type)}O.isPointLightShadow!==!0&&this.type===Ys&&_(O,b),O.needsUpdate=!1}f=this.type,x.needsUpdate=!1,i.setRenderTarget(I,C,U)};function _(w,g){let b=e.update(y);u.defines.VSM_SAMPLES!==w.blurSamples&&(u.defines.VSM_SAMPLES=w.blurSamples,p.defines.VSM_SAMPLES=w.blurSamples,u.needsUpdate=!0,p.needsUpdate=!0),w.mapPass===null?w.mapPass=new cn(s.x,s.y,{format:Vi,type:kn}):(w.mapPass.width!==w.map.width||w.mapPass.height!==w.map.height)&&w.mapPass.setSize(w.map.width,w.map.height),u.uniforms.shadow_pass.value=w.map.depthTexture,u.uniforms.resolution.value.set(w.map.width,w.map.height),u.uniforms.radius.value=w.radius,i.setRenderTarget(w.mapPass),i.clear(),i.renderBufferDirect(g,null,b,u,y,null),p.uniforms.shadow_pass.value=w.mapPass.texture,p.uniforms.resolution.value.set(w.map.width,w.map.height),p.uniforms.radius.value=w.radius,i.setRenderTarget(w.map),i.clear(),i.renderBufferDirect(g,null,b,p,y,null)}function E(w,g,b,I){let C=null,U=b.isPointLight===!0?w.customDistanceMaterial:w.customDepthMaterial;if(U!==void 0)C=U;else if(C=b.isPointLight===!0?l:a,i.localClippingEnabled&&g.clipShadows===!0&&Array.isArray(g.clippingPlanes)&&g.clippingPlanes.length!==0||g.displacementMap&&g.displacementScale!==0||g.alphaMap&&g.alphaTest>0||g.map&&g.alphaTest>0||g.alphaToCoverage===!0){let F=C.uuid,L=g.uuid,k=c[F];k===void 0&&(k={},c[F]=k);let z=k[L];z===void 0&&(z=C.clone(),k[L]=z,g.addEventListener("dispose",T)),C=z}if(C.visible=g.visible,C.wireframe=g.wireframe,I===Ys?C.side=g.shadowSide!==null?g.shadowSide:g.side:C.side=g.shadowSide!==null?g.shadowSide:d[g.side],C.alphaMap=g.alphaMap,C.alphaTest=g.alphaToCoverage===!0?.5:g.alphaTest,C.map=g.map,C.clipShadows=g.clipShadows,C.clippingPlanes=g.clippingPlanes,C.clipIntersection=g.clipIntersection,C.displacementMap=g.displacementMap,C.displacementScale=g.displacementScale,C.displacementBias=g.displacementBias,C.wireframeLinewidth=g.wireframeLinewidth,C.linewidth=g.linewidth,b.isPointLight===!0&&C.isMeshDistanceMaterial===!0){let F=i.properties.get(C);F.light=b}return C}function M(w,g,b,I,C,U){if(w.visible===!1)return;if(w.layers.test(C)&&(w.isMesh||w.isLine||w.isPoints)&&(w.castShadow||w.receiveShadow&&U===Ys)&&(!w.frustumCulled||w.intersectsFrustum(n))){w.modelViewMatrix.multiplyMatrices(b.matrixWorldInverse,w.matrixWorld);let k=e.update(w),z=w.material;if(Array.isArray(z)){let W=k.groups;for(let O=0,Y=W.length;O<Y;O++){let B=W[O],q=z[B.materialIndex];if(q&&q.visible){let ae=E(w,q,I,U);w.onBeforeShadow(i,w,g,b,k,ae,B),i.renderBufferDirect(b,null,k,ae,w,B),w.onAfterShadow(i,w,g,b,k,ae,B)}}}else if(z.visible){let W=E(w,z,I,U);w.onBeforeShadow(i,w,g,b,k,W,null),i.renderBufferDirect(b,null,k,W,w,null),w.onAfterShadow(i,w,g,b,k,W,null)}}let L=w.children;for(let k=0,z=L.length;k<z;k++)M(L[k],g,b,I,C,U)}function T(w){w.target.removeEventListener("dispose",T);for(let b in c){let I=c[b],C=w.target.uuid;C in I&&(I[C].dispose(),delete I[C])}}}function gS(i,e){function t(){let P=!1,Z=new tt,te=null,ie=new tt(0,0,0,0);return{setMask:function(fe){te!==fe&&!P&&(i.colorMask(fe,fe,fe,fe),te=fe)},setLocked:function(fe){P=fe},setClear:function(fe,pe,Le,ne,ke){ke===!0&&(fe*=ne,pe*=ne,Le*=ne),Z.set(fe,pe,Le,ne),ie.equals(Z)===!1&&(i.clearColor(fe,pe,Le,ne),ie.copy(Z))},reset:function(){P=!1,te=null,ie.set(-1,0,0,0)}}}function n(){let P=!1,Z=!1,te=null,ie=null,fe=null;return{setReversed:function(pe){if(Z!==pe){let Le=e.get("EXT_clip_control");pe?Le.clipControlEXT(Le.LOWER_LEFT_EXT,Le.ZERO_TO_ONE_EXT):Le.clipControlEXT(Le.LOWER_LEFT_EXT,Le.NEGATIVE_ONE_TO_ONE_EXT),Z=pe;let ne=fe;fe=null,this.setClear(ne)}},getReversed:function(){return Z},setTest:function(pe){pe?ge(i.DEPTH_TEST):Be(i.DEPTH_TEST)},setMask:function(pe){te!==pe&&!P&&(i.depthMask(pe),te=pe)},setFunc:function(pe){if(Z&&(pe=qf[pe]),ie!==pe){switch(pe){case _a:i.depthFunc(i.NEVER);break;case va:i.depthFunc(i.ALWAYS);break;case ba:i.depthFunc(i.LESS);break;case Os:i.depthFunc(i.LEQUAL);break;case Sa:i.depthFunc(i.EQUAL);break;case Ma:i.depthFunc(i.GEQUAL);break;case wa:i.depthFunc(i.GREATER);break;case Ea:i.depthFunc(i.NOTEQUAL);break;default:i.depthFunc(i.LEQUAL)}ie=pe}},setLocked:function(pe){P=pe},setClear:function(pe){fe!==pe&&(fe=pe,Z&&(pe=1-pe),i.clearDepth(pe))},reset:function(){P=!1,te=null,ie=null,fe=null,Z=!1}}}function s(){let P=!1,Z=null,te=null,ie=null,fe=null,pe=null,Le=null,ne=null,ke=null;return{setTest:function(Ee){P||(Ee?ge(i.STENCIL_TEST):Be(i.STENCIL_TEST))},setMask:function(Ee){Z!==Ee&&!P&&(i.stencilMask(Ee),Z=Ee)},setFunc:function(Ee,me,ze){(te!==Ee||ie!==me||fe!==ze)&&(i.stencilFunc(Ee,me,ze),te=Ee,ie=me,fe=ze)},setOp:function(Ee,me,ze){(pe!==Ee||Le!==me||ne!==ze)&&(i.stencilOp(Ee,me,ze),pe=Ee,Le=me,ne=ze)},setLocked:function(Ee){P=Ee},setClear:function(Ee){ke!==Ee&&(i.clearStencil(Ee),ke=Ee)},reset:function(){P=!1,Z=null,te=null,ie=null,fe=null,pe=null,Le=null,ne=null,ke=null}}}let r=new t,o=new n,a=new s,l={},c=new WeakMap,h={},d={},u={},p=new WeakMap,m=[],y=null,x=!1,f=null,_=null,E=null,M=null,T=null,w=null,g=null,b=new Ge(0,0,0),I=0,C=!1,U=null,F=null,L=null,k=null,z=null,W=i.getParameter(i.MAX_COMBINED_TEXTURE_IMAGE_UNITS),O=!1,Y=0,B=i.getParameter(i.VERSION);B.indexOf("WebGL")!==-1?(Y=parseFloat(/^WebGL (\d)/.exec(B)[1]),O=Y>=1):B.indexOf("OpenGL ES")!==-1&&(Y=parseFloat(/^OpenGL ES (\d)/.exec(B)[1]),O=Y>=2);let q=null,ae={},Q=i.getParameter(i.SCISSOR_BOX),Te=i.getParameter(i.VIEWPORT),$=new tt().fromArray(Q),se=new tt().fromArray(Te);function xe(P,Z,te,ie){let fe=new Uint8Array(4),pe=i.createTexture();i.bindTexture(P,pe),i.texParameteri(P,i.TEXTURE_MIN_FILTER,i.NEAREST),i.texParameteri(P,i.TEXTURE_MAG_FILTER,i.NEAREST);for(let Le=0;Le<te;Le++)P===i.TEXTURE_3D||P===i.TEXTURE_2D_ARRAY?i.texImage3D(Z,0,i.RGBA,1,1,ie,0,i.RGBA,i.UNSIGNED_BYTE,fe):i.texImage2D(Z+Le,0,i.RGBA,1,1,0,i.RGBA,i.UNSIGNED_BYTE,fe);return pe}let Re={};Re[i.TEXTURE_2D]=xe(i.TEXTURE_2D,i.TEXTURE_2D,1),Re[i.TEXTURE_CUBE_MAP]=xe(i.TEXTURE_CUBE_MAP,i.TEXTURE_CUBE_MAP_POSITIVE_X,6),Re[i.TEXTURE_2D_ARRAY]=xe(i.TEXTURE_2D_ARRAY,i.TEXTURE_2D_ARRAY,1,1),Re[i.TEXTURE_3D]=xe(i.TEXTURE_3D,i.TEXTURE_3D,1,1),r.setClear(0,0,0,1),o.setClear(1),a.setClear(0),ge(i.DEPTH_TEST),o.setFunc(Os),dt(!1),Tn(Th),ge(i.CULL_FACE),_t(os);function ge(P){h[P]!==!0&&(i.enable(P),h[P]=!0)}function Be(P){h[P]!==!1&&(i.disable(P),h[P]=!1)}function bt(P,Z){return P===i.FRAMEBUFFER?u[i.DRAW_FRAMEBUFFER]===Z&&u[i.READ_FRAMEBUFFER]===Z?!1:(i.bindFramebuffer(i.FRAMEBUFFER,Z),u[i.DRAW_FRAMEBUFFER]=Z,u[i.READ_FRAMEBUFFER]=Z,!0):u[P]===Z?!1:(i.bindFramebuffer(P,Z),u[P]=Z,!0)}function Pe(P){return P===i.FRAMEBUFFER&&(P=i.DRAW_FRAMEBUFFER),u[P]||null}function st(P,Z){let te=m,ie=!1;if(P){te=p.get(Z),te===void 0&&(te=[],p.set(Z,te));let fe=P.textures;if(te.length!==fe.length||te[0]!==i.COLOR_ATTACHMENT0){for(let pe=0,Le=fe.length;pe<Le;pe++)te[pe]=i.COLOR_ATTACHMENT0+pe;te.length=fe.length,ie=!0}}else te[0]!==i.BACK&&(te[0]=i.BACK,ie=!0);ie&&i.drawBuffers(te)}function ut(P){return y!==P?(i.useProgram(P),y=P,!0):!1}let Ze={[as]:i.FUNC_ADD,[gf]:i.FUNC_SUBTRACT,[xf]:i.FUNC_REVERSE_SUBTRACT};Ze[yf]=i.MIN,Ze[_f]=i.MAX;let Dt={[vf]:i.ZERO,[bf]:i.ONE,[Sf]:i.SRC_COLOR,[Ih]:i.SRC_ALPHA,[Rf]:i.SRC_ALPHA_SATURATE,[Af]:i.DST_COLOR,[wf]:i.DST_ALPHA,[Mf]:i.ONE_MINUS_SRC_COLOR,[Lh]:i.ONE_MINUS_SRC_ALPHA,[Tf]:i.ONE_MINUS_DST_COLOR,[Ef]:i.ONE_MINUS_DST_ALPHA,[Cf]:i.CONSTANT_COLOR,[Pf]:i.ONE_MINUS_CONSTANT_COLOR,[If]:i.CONSTANT_ALPHA,[Lf]:i.ONE_MINUS_CONSTANT_ALPHA};function _t(P,Z,te,ie,fe,pe,Le,ne,ke,Ee){if(P===os){x===!0&&(Be(i.BLEND),x=!1);return}if(x===!1&&(ge(i.BLEND),x=!0),P!==mf){if(P!==f||Ee!==C){if((_!==as||T!==as)&&(i.blendEquation(i.FUNC_ADD),_=as,T=as),Ee)switch(P){case qs:i.blendFuncSeparate(i.ONE,i.ONE_MINUS_SRC_ALPHA,i.ONE,i.ONE_MINUS_SRC_ALPHA);break;case Rh:i.blendFunc(i.ONE,i.ONE);break;case Ch:i.blendFuncSeparate(i.ZERO,i.ONE_MINUS_SRC_COLOR,i.ZERO,i.ONE);break;case Ph:i.blendFuncSeparate(i.DST_COLOR,i.ONE_MINUS_SRC_ALPHA,i.ZERO,i.ONE);break;default:De("WebGLState: Invalid blending: ",P);break}else switch(P){case qs:i.blendFuncSeparate(i.SRC_ALPHA,i.ONE_MINUS_SRC_ALPHA,i.ONE,i.ONE_MINUS_SRC_ALPHA);break;case Rh:i.blendFuncSeparate(i.SRC_ALPHA,i.ONE,i.ONE,i.ONE);break;case Ch:De("WebGLState: SubtractiveBlending requires material.premultipliedAlpha = true");break;case Ph:De("WebGLState: MultiplyBlending requires material.premultipliedAlpha = true");break;default:De("WebGLState: Invalid blending: ",P);break}E=null,M=null,w=null,g=null,b.set(0,0,0),I=0,f=P,C=Ee}return}fe=fe||Z,pe=pe||te,Le=Le||ie,(Z!==_||fe!==T)&&(i.blendEquationSeparate(Ze[Z],Ze[fe]),_=Z,T=fe),(te!==E||ie!==M||pe!==w||Le!==g)&&(i.blendFuncSeparate(Dt[te],Dt[ie],Dt[pe],Dt[Le]),E=te,M=ie,w=pe,g=Le),(ne.equals(b)===!1||ke!==I)&&(i.blendColor(ne.r,ne.g,ne.b,ke),b.copy(ne),I=ke),f=P,C=!1}function pn(P,Z){P.side===Tt?Be(i.CULL_FACE):ge(i.CULL_FACE);let te=P.side===Ot;Z&&(te=!te),dt(te),P.blending===qs&&P.transparent===!1?_t(os):_t(P.blending,P.blendEquation,P.blendSrc,P.blendDst,P.blendEquationAlpha,P.blendSrcAlpha,P.blendDstAlpha,P.blendColor,P.blendAlpha,P.premultipliedAlpha),o.setFunc(P.depthFunc),o.setTest(P.depthTest),o.setMask(P.depthWrite),r.setMask(P.colorWrite);let ie=P.stencilWrite;a.setTest(ie),ie&&(a.setMask(P.stencilWriteMask),a.setFunc(P.stencilFunc,P.stencilRef,P.stencilFuncMask),a.setOp(P.stencilFail,P.stencilZFail,P.stencilZPass)),rn(P.polygonOffset,P.polygonOffsetFactor,P.polygonOffsetUnits),P.alphaToCoverage===!0?ge(i.SAMPLE_ALPHA_TO_COVERAGE):Be(i.SAMPLE_ALPHA_TO_COVERAGE)}function dt(P){U!==P&&(P?i.frontFace(i.CW):i.frontFace(i.CCW),U=P)}function Tn(P){P!==df?(ge(i.CULL_FACE),P!==F&&(P===Th?i.cullFace(i.BACK):P===ff?i.cullFace(i.FRONT):i.cullFace(i.FRONT_AND_BACK))):Be(i.CULL_FACE),F=P}function Nt(P){P!==L&&(O&&i.lineWidth(P),L=P)}function rn(P,Z,te){P?(ge(i.POLYGON_OFFSET_FILL),(k!==Z||z!==te)&&(k=Z,z=te,o.getReversed()&&(Z=-Z,te=-te),i.polygonOffset(Z,te))):Be(i.POLYGON_OFFSET_FILL)}function mn(P){P?ge(i.SCISSOR_TEST):Be(i.SCISSOR_TEST)}function gn(P){P===void 0&&(P=i.TEXTURE0+W-1),q!==P&&(i.activeTexture(P),q=P)}function N(P,Z,te){te===void 0&&(q===null?te=i.TEXTURE0+W-1:te=q);let ie=ae[te];ie===void 0&&(ie={type:void 0,texture:void 0},ae[te]=ie),(ie.type!==P||ie.texture!==Z)&&(q!==te&&(i.activeTexture(te),q=te),i.bindTexture(P,Z||Re[P]),ie.type=P,ie.texture=Z)}function xn(){let P=ae[q];P!==void 0&&P.type!==void 0&&(i.bindTexture(P.type,null),P.type=void 0,P.texture=void 0)}function ft(){try{i.compressedTexImage2D(...arguments)}catch(P){De("WebGLState:",P)}}function pt(){try{i.compressedTexImage3D(...arguments)}catch(P){De("WebGLState:",P)}}function le(){try{i.texSubImage2D(...arguments)}catch(P){De("WebGLState:",P)}}function Et(){try{i.texSubImage3D(...arguments)}catch(P){De("WebGLState:",P)}}function Ie(){try{i.compressedTexSubImage2D(...arguments)}catch(P){De("WebGLState:",P)}}function Fe(){try{i.compressedTexSubImage3D(...arguments)}catch(P){De("WebGLState:",P)}}function A(){try{i.texStorage2D(...arguments)}catch(P){De("WebGLState:",P)}}function v(){try{i.texStorage3D(...arguments)}catch(P){De("WebGLState:",P)}}function V(){try{i.texImage2D(...arguments)}catch(P){De("WebGLState:",P)}}function ee(){try{i.texImage3D(...arguments)}catch(P){De("WebGLState:",P)}}function K(P){return d[P]!==void 0?d[P]:i.getParameter(P)}function re(P,Z){d[P]!==Z&&(i.pixelStorei(P,Z),d[P]=Z)}function ce(P){$.equals(P)===!1&&(i.scissor(P.x,P.y,P.z,P.w),$.copy(P))}function j(P){se.equals(P)===!1&&(i.viewport(P.x,P.y,P.z,P.w),se.copy(P))}function J(P,Z){let te=c.get(Z);te===void 0&&(te=new WeakMap,c.set(Z,te));let ie=te.get(P);ie===void 0&&(ie=i.getUniformBlockIndex(Z,P.name),i.uniformBlockBinding(Z,ie,ie),te.set(P,ie))}function oe(P,Z,te){let fe=c.get(Z).get(P);l[fe]!==te&&(i.bindBufferBase(i.UNIFORM_BUFFER,fe,te),l[fe]=te)}function be(){i.disable(i.BLEND),i.disable(i.CULL_FACE),i.disable(i.DEPTH_TEST),i.disable(i.POLYGON_OFFSET_FILL),i.disable(i.SCISSOR_TEST),i.disable(i.STENCIL_TEST),i.disable(i.SAMPLE_ALPHA_TO_COVERAGE),i.blendEquation(i.FUNC_ADD),i.blendFunc(i.ONE,i.ZERO),i.blendFuncSeparate(i.ONE,i.ZERO,i.ONE,i.ZERO),i.blendColor(0,0,0,0),i.colorMask(!0,!0,!0,!0),i.clearColor(0,0,0,0),i.depthMask(!0),i.depthFunc(i.LESS),o.setReversed(!1),i.clearDepth(1),i.stencilMask(4294967295),i.stencilFunc(i.ALWAYS,0,4294967295),i.stencilOp(i.KEEP,i.KEEP,i.KEEP),i.clearStencil(0),i.cullFace(i.BACK),i.frontFace(i.CCW),i.polygonOffset(0,0),i.activeTexture(i.TEXTURE0),i.bindFramebuffer(i.FRAMEBUFFER,null),i.bindFramebuffer(i.DRAW_FRAMEBUFFER,null),i.bindFramebuffer(i.READ_FRAMEBUFFER,null),i.useProgram(null),i.lineWidth(1),i.scissor(0,0,i.canvas.width,i.canvas.height),i.viewport(0,0,i.canvas.width,i.canvas.height),i.pixelStorei(i.PACK_ALIGNMENT,4),i.pixelStorei(i.UNPACK_ALIGNMENT,4),i.pixelStorei(i.UNPACK_FLIP_Y_WEBGL,!1),i.pixelStorei(i.UNPACK_PREMULTIPLY_ALPHA_WEBGL,!1),i.pixelStorei(i.UNPACK_COLORSPACE_CONVERSION_WEBGL,i.BROWSER_DEFAULT_WEBGL),i.pixelStorei(i.PACK_ROW_LENGTH,0),i.pixelStorei(i.PACK_SKIP_PIXELS,0),i.pixelStorei(i.PACK_SKIP_ROWS,0),i.pixelStorei(i.UNPACK_ROW_LENGTH,0),i.pixelStorei(i.UNPACK_IMAGE_HEIGHT,0),i.pixelStorei(i.UNPACK_SKIP_PIXELS,0),i.pixelStorei(i.UNPACK_SKIP_ROWS,0),i.pixelStorei(i.UNPACK_SKIP_IMAGES,0),h={},d={},q=null,ae={},u={},l={},p=new WeakMap,m=[],y=null,x=!1,f=null,_=null,E=null,M=null,T=null,w=null,g=null,b=new Ge(0,0,0),I=0,C=!1,U=null,F=null,L=null,k=null,z=null,$.set(0,0,i.canvas.width,i.canvas.height),se.set(0,0,i.canvas.width,i.canvas.height),r.reset(),o.reset(),a.reset()}return{buffers:{color:r,depth:o,stencil:a},enable:ge,disable:Be,bindFramebuffer:bt,getBoundFramebuffer:Pe,drawBuffers:st,useProgram:ut,setBlending:_t,setMaterial:pn,setFlipSided:dt,setCullFace:Tn,setLineWidth:Nt,setPolygonOffset:rn,setScissorTest:mn,activeTexture:gn,bindTexture:N,unbindTexture:xn,compressedTexImage2D:ft,compressedTexImage3D:pt,texImage2D:V,texImage3D:ee,pixelStorei:re,getParameter:K,updateUBOMapping:J,uniformBlockBinding:oe,texStorage2D:A,texStorage3D:v,texSubImage2D:le,texSubImage3D:Et,compressedTexSubImage2D:Ie,compressedTexSubImage3D:Fe,scissor:ce,viewport:j,reset:be}}function xS(i,e,t,n,s,r,o){let a=e.has("WEBGL_multisampled_render_to_texture")?e.get("WEBGL_multisampled_render_to_texture"):null,l=typeof navigator>"u"?!1:/OculusBrowser/g.test(navigator.userAgent),c=new ve,h=new WeakMap,d=new Set,u,p=new WeakMap,m=new Set,y=new FinalizationRegistry(A=>m.delete(A)),x=!1;try{x=typeof OffscreenCanvas<"u"&&new OffscreenCanvas(1,1).getContext("2d")!==null}catch{}function f(A,v){return x?new OffscreenCanvas(A,v):Cr("canvas")}function _(A,v,V){let ee=1,K=Fe(A);if((K.width>V||K.height>V)&&(ee=V/Math.max(K.width,K.height)),ee<1)if(typeof HTMLImageElement<"u"&&A instanceof HTMLImageElement||typeof HTMLCanvasElement<"u"&&A instanceof HTMLCanvasElement||typeof ImageBitmap<"u"&&A instanceof ImageBitmap||typeof VideoFrame<"u"&&A instanceof VideoFrame){let re=Math.floor(ee*K.width),ce=Math.floor(ee*K.height);u===void 0&&(u=f(re,ce));let j=v?f(re,ce):u;return j.width=re,j.height=ce,j.getContext("2d").drawImage(A,0,0,re,ce),Ce("WebGLRenderer: Texture has been resized from ("+K.width+"x"+K.height+") to ("+re+"x"+ce+")."),j}else return"data"in A&&Ce("WebGLRenderer: Image in DataTexture is too big ("+K.width+"x"+K.height+")."),A;return A}function E(A){return A.type===An&&(e.has("OES_texture_float_linear")===!1||e.has("EXT_color_buffer_float")===!1)?!1:A.generateMipmaps}function M(A){i.generateMipmap(A)}function T(A){return A.isWebGLCubeRenderTarget?i.TEXTURE_CUBE_MAP:A.isWebGL3DRenderTarget?i.TEXTURE_3D:A.isWebGLArrayRenderTarget||A.isCompressedArrayTexture?i.TEXTURE_2D_ARRAY:i.TEXTURE_2D}function w(A,v,V,ee,K,re=!1){if(A!==null){if(i[A]!==void 0)return i[A];Ce("WebGLRenderer: Attempt to use non-existing WebGL internal format '"+A+"'")}let ce;ee&&(ce=e.get("EXT_texture_norm16"),ce||Ce("WebGLRenderer: Unable to use normalized textures without EXT_texture_norm16 extension"));let j=v;if(v===i.RED&&(V===i.FLOAT&&(j=i.R32F),V===i.HALF_FLOAT&&(j=i.R16F),V===i.UNSIGNED_BYTE&&(j=i.R8),V===i.UNSIGNED_SHORT&&ce&&(j=ce.R16_EXT),V===i.SHORT&&ce&&(j=ce.R16_SNORM_EXT)),v===i.RED_INTEGER&&(V===i.UNSIGNED_BYTE&&(j=i.R8UI),V===i.UNSIGNED_SHORT&&(j=i.R16UI),V===i.UNSIGNED_INT&&(j=i.R32UI),V===i.BYTE&&(j=i.R8I),V===i.SHORT&&(j=i.R16I),V===i.INT&&(j=i.R32I)),v===i.RG&&(V===i.FLOAT&&(j=i.RG32F),V===i.HALF_FLOAT&&(j=i.RG16F),V===i.UNSIGNED_BYTE&&(j=i.RG8),V===i.UNSIGNED_SHORT&&ce&&(j=ce.RG16_EXT),V===i.SHORT&&ce&&(j=ce.RG16_SNORM_EXT)),v===i.RG_INTEGER&&(V===i.UNSIGNED_BYTE&&(j=i.RG8UI),V===i.UNSIGNED_SHORT&&(j=i.RG16UI),V===i.UNSIGNED_INT&&(j=i.RG32UI),V===i.BYTE&&(j=i.RG8I),V===i.SHORT&&(j=i.RG16I),V===i.INT&&(j=i.RG32I)),v===i.RGB_INTEGER&&(V===i.UNSIGNED_BYTE&&(j=i.RGB8UI),V===i.UNSIGNED_SHORT&&(j=i.RGB16UI),V===i.UNSIGNED_INT&&(j=i.RGB32UI),V===i.BYTE&&(j=i.RGB8I),V===i.SHORT&&(j=i.RGB16I),V===i.INT&&(j=i.RGB32I)),v===i.RGBA_INTEGER&&(V===i.UNSIGNED_BYTE&&(j=i.RGBA8UI),V===i.UNSIGNED_SHORT&&(j=i.RGBA16UI),V===i.UNSIGNED_INT&&(j=i.RGBA32UI),V===i.BYTE&&(j=i.RGBA8I),V===i.SHORT&&(j=i.RGBA16I),V===i.INT&&(j=i.RGBA32I)),v===i.RGB&&(V===i.UNSIGNED_SHORT&&ce&&(j=ce.RGB16_EXT),V===i.SHORT&&ce&&(j=ce.RGB16_SNORM_EXT),V===i.UNSIGNED_INT_5_9_9_9_REV&&(j=i.RGB9_E5),V===i.UNSIGNED_INT_10F_11F_11F_REV&&(j=i.R11F_G11F_B10F)),v===i.RGBA){let J=re?Tr:Je.getTransfer(K);V===i.FLOAT&&(j=i.RGBA32F),V===i.HALF_FLOAT&&(j=i.RGBA16F),V===i.UNSIGNED_BYTE&&(j=J===it?i.SRGB8_ALPHA8:i.RGBA8),V===i.UNSIGNED_SHORT&&ce&&(j=ce.RGBA16_EXT),V===i.SHORT&&ce&&(j=ce.RGBA16_SNORM_EXT),V===i.UNSIGNED_SHORT_4_4_4_4&&(j=i.RGBA4),V===i.UNSIGNED_SHORT_5_5_5_1&&(j=i.RGB5_A1)}return(j===i.R16F||j===i.R32F||j===i.RG16F||j===i.RG32F||j===i.RGBA16F||j===i.RGBA32F)&&e.get("EXT_color_buffer_float"),j}function g(A,v){let V;return A?v===null||v===Bn||v===cs?V=i.DEPTH24_STENCIL8:v===An?V=i.DEPTH32F_STENCIL8:v===$s&&(V=i.DEPTH24_STENCIL8,Ce("DepthTexture: 16 bit depth attachment is not supported with stencil. Using 24-bit attachment.")):v===null||v===Bn||v===cs?V=i.DEPTH_COMPONENT24:v===An?V=i.DEPTH_COMPONENT32F:v===$s&&(V=i.DEPTH_COMPONENT16),V}function b(A,v){return E(A)===!0||A.isFramebufferTexture&&A.minFilter!==yt&&A.minFilter!==Kt?Math.log2(Math.max(v.width,v.height))+1:A.mipmaps.length>0?A.mipmaps.length:A.isCompressedTexture&&Array.isArray(A.image)?v.mipmaps.length:1}function I(A){let v=new WeakRef(A);n.get(A).__ref=v,m.add(v),y.register(A,v,v)}function C(A){let v=n.get(A).__ref;v!==void 0&&(m.delete(v),y.unregister(v))}function U(A){L(A.target)}function F(A){k(A.target)}function L(A){A.removeEventListener("dispose",U),C(A),W(A),A.isVideoTexture&&h.delete(A),A.isHTMLTexture&&d.delete(A)}function k(A){A.removeEventListener("dispose",F),C(A),Y(A)}function z(){for(let A of m){let v=A.deref();v!==void 0&&(v.isRenderTarget===!0?k(v):L(v))}m.clear(),d.clear()}function W(A){let v=n.get(A);if(v.__webglInit===void 0)return;let V=A.source,ee=p.get(V);if(ee){let K=ee[v.__cacheKey];K.usedTimes--,K.usedTimes===0&&O(A),Object.keys(ee).length===0&&p.delete(V)}n.remove(A)}function O(A){let v=n.get(A);i.deleteTexture(v.__webglTexture);let V=A.source,ee=p.get(V);delete ee[v.__cacheKey],o.memory.textures--}function Y(A){let v=n.get(A);v.__depthDisposeCallback&&v.__depthDisposeCallback();let V=A.depthTexture;if(V&&V.renderTarget===A&&L(V),A.isWebGLCubeRenderTarget)for(let K=0;K<6;K++){if(Array.isArray(v.__webglFramebuffer[K]))for(let re=0;re<v.__webglFramebuffer[K].length;re++)i.deleteFramebuffer(v.__webglFramebuffer[K][re]);else i.deleteFramebuffer(v.__webglFramebuffer[K]);v.__webglDepthbuffer&&i.deleteRenderbuffer(v.__webglDepthbuffer[K])}else{if(Array.isArray(v.__webglFramebuffer))for(let K=0;K<v.__webglFramebuffer.length;K++)i.deleteFramebuffer(v.__webglFramebuffer[K]);else i.deleteFramebuffer(v.__webglFramebuffer);if(v.__webglDepthbuffer&&i.deleteRenderbuffer(v.__webglDepthbuffer),v.__webglMultisampledFramebuffer&&i.deleteFramebuffer(v.__webglMultisampledFramebuffer),v.__webglColorRenderbuffer)for(let K=0;K<v.__webglColorRenderbuffer.length;K++)v.__webglColorRenderbuffer[K]&&i.deleteRenderbuffer(v.__webglColorRenderbuffer[K]);v.__webglDepthRenderbuffer&&i.deleteRenderbuffer(v.__webglDepthRenderbuffer)}let ee=A.textures;for(let K=0,re=ee.length;K<re;K++){let ce=n.get(ee[K]);ce.__webglTexture&&(i.deleteTexture(ce.__webglTexture),o.memory.textures--),n.remove(ee[K])}n.remove(A)}let B=0;function q(){B=0}function ae(){return B}function Q(A){B=A}function Te(){let A=B;return A>=s.maxTextures&&Ce("WebGLTextures: Trying to use "+(A+1)+" texture units while this GPU supports only "+s.maxTextures),B+=1,A}function $(A){let v=[];return v.push(A.wrapS),v.push(A.wrapT),v.push(A.wrapR||0),v.push(A.magFilter),v.push(A.minFilter),v.push(A.anisotropy),v.push(A.internalFormat),v.push(A.format),v.push(A.type),v.push(A.generateMipmaps),v.push(A.mipmapsAutoUpdate),v.push(A.premultiplyAlpha),v.push(A.flipY),v.push(A.unpackAlignment),v.push(A.colorSpace),v.join()}function se(A,v){let V=n.get(A);if(A.isVideoTexture&&Et(A),A.isRenderTargetTexture===!1&&A.isExternalTexture!==!0&&A.version>0&&V.__version!==A.version){let ee=A.image;if(ee===null)Ce("WebGLRenderer: Texture marked for update but no image data found.");else if(ee.complete===!1)Ce("WebGLRenderer: Texture marked for update but image is incomplete");else{_t(V,A,v);return}}else A.isExternalTexture&&(V.__webglTexture=A.sourceTexture?A.sourceTexture:null);t.bindTexture(i.TEXTURE_2D,V.__webglTexture,i.TEXTURE0+v)}function xe(A,v){let V=n.get(A);if(A.isRenderTargetTexture===!1&&A.version>0&&V.__version!==A.version){_t(V,A,v);return}else A.isExternalTexture&&(V.__webglTexture=A.sourceTexture?A.sourceTexture:null);t.bindTexture(i.TEXTURE_2D_ARRAY,V.__webglTexture,i.TEXTURE0+v)}function Re(A,v){let V=n.get(A);if(A.isRenderTargetTexture===!1&&A.version>0&&V.__version!==A.version){_t(V,A,v);return}t.bindTexture(i.TEXTURE_3D,V.__webglTexture,i.TEXTURE0+v)}function ge(A,v){let V=n.get(A);if(A.version>0&&V.__version!==A.version){pn(V,A,v);return}t.bindTexture(i.TEXTURE_CUBE_MAP,V.__webglTexture,i.TEXTURE0+v)}let Be={[Aa]:i.REPEAT,[qn]:i.CLAMP_TO_EDGE,[Ta]:i.MIRRORED_REPEAT},bt={[yt]:i.NEAREST,[Qa]:i.NEAREST_MIPMAP_NEAREST,[Gh]:i.NEAREST_MIPMAP_LINEAR,[Kt]:i.LINEAR,[Uf]:i.LINEAR_MIPMAP_NEAREST,[ls]:i.LINEAR_MIPMAP_LINEAR},Pe={[kf]:i.NEVER,[Qh]:i.ALWAYS,[zf]:i.LESS,[Jh]:i.LEQUAL,[Vf]:i.EQUAL,[Kh]:i.GEQUAL,[Gf]:i.GREATER,[Hf]:i.NOTEQUAL};function st(A,v){let V=v.magFilter,ee=v.minFilter;if(v.type===An&&v.format!==Zn&&v.format!==ei&&e.has("OES_texture_float_linear")===!1&&((V!==yt||ee!==yt&&ee!==Qa)&&$n("WebGLRenderer: Unable to use linear filtering with floating point textures. OES_texture_float_linear not supported on this device. Falling back to nearest filtering."),V=yt,ee=ee!==yt&&ee!==Kt&&v.mipmaps.length>0?Qa:yt),i.texParameteri(A,i.TEXTURE_WRAP_S,Be[v.wrapS]),i.texParameteri(A,i.TEXTURE_WRAP_T,Be[v.wrapT]),(A===i.TEXTURE_3D||A===i.TEXTURE_2D_ARRAY)&&i.texParameteri(A,i.TEXTURE_WRAP_R,Be[v.wrapR]),i.texParameteri(A,i.TEXTURE_MAG_FILTER,bt[V]),i.texParameteri(A,i.TEXTURE_MIN_FILTER,bt[ee]),v.compareFunction&&(i.texParameteri(A,i.TEXTURE_COMPARE_MODE,i.COMPARE_REF_TO_TEXTURE),i.texParameteri(A,i.TEXTURE_COMPARE_FUNC,Pe[v.compareFunction])),e.has("EXT_texture_filter_anisotropic")===!0){if(v.magFilter===yt||v.minFilter!==Gh&&v.minFilter!==ls||v.type===An&&e.has("OES_texture_float_linear")===!1)return;if(v.anisotropy>1||n.get(v).__currentAnisotropy){let K=e.get("EXT_texture_filter_anisotropic");i.texParameterf(A,K.TEXTURE_MAX_ANISOTROPY_EXT,Math.min(v.anisotropy,s.getMaxAnisotropy())),n.get(v).__currentAnisotropy=v.anisotropy}}}function ut(A,v){let V=!1;A.__webglInit===void 0&&(A.__webglInit=!0,v.addEventListener("dispose",U),I(v));let ee=v.source,K=p.get(ee);K===void 0&&(K={},p.set(ee,K));let re=$(v);if(re!==A.__cacheKey){K[re]===void 0&&(K[re]={texture:i.createTexture(),usedTimes:0},o.memory.textures++,V=!0),K[re].usedTimes++;let ce=K[A.__cacheKey];ce!==void 0&&(K[A.__cacheKey].usedTimes--,ce.usedTimes===0&&O(v)),A.__cacheKey=re,A.__webglTexture=K[re].texture}return V}function Ze(A,v,V){return Math.floor(Math.floor(A/V)/v)}function Dt(A,v,V,ee){let re=A.updateRanges;if(re.length===0)t.texSubImage2D(i.TEXTURE_2D,0,0,0,v.width,v.height,V,ee,v.data);else{re.sort((be,P)=>be.start-P.start);let ce=0;for(let be=1;be<re.length;be++){let P=re[ce],Z=re[be],te=P.start+P.count,ie=Ze(Z.start,v.width,4),fe=Ze(P.start,v.width,4);Z.start<=te+1&&ie===fe&&Ze(Z.start+Z.count-1,v.width,4)===ie?P.count=Math.max(P.count,Z.start+Z.count-P.start):(++ce,re[ce]=Z)}re.length=ce+1;let j=t.getParameter(i.UNPACK_ROW_LENGTH),J=t.getParameter(i.UNPACK_SKIP_PIXELS),oe=t.getParameter(i.UNPACK_SKIP_ROWS);t.pixelStorei(i.UNPACK_ROW_LENGTH,v.width);for(let be=0,P=re.length;be<P;be++){let Z=re[be],te=Math.floor(Z.start/4),ie=Math.ceil(Z.count/4),fe=te%v.width,pe=Math.floor(te/v.width),Le=ie,ne=1;t.pixelStorei(i.UNPACK_SKIP_PIXELS,fe),t.pixelStorei(i.UNPACK_SKIP_ROWS,pe),t.texSubImage2D(i.TEXTURE_2D,0,fe,pe,Le,ne,V,ee,v.data)}A.clearUpdateRanges(),t.pixelStorei(i.UNPACK_ROW_LENGTH,j),t.pixelStorei(i.UNPACK_SKIP_PIXELS,J),t.pixelStorei(i.UNPACK_SKIP_ROWS,oe)}}function _t(A,v,V){let ee=i.TEXTURE_2D;(v.isDataArrayTexture||v.isCompressedArrayTexture)&&(ee=i.TEXTURE_2D_ARRAY),v.isData3DTexture&&(ee=i.TEXTURE_3D);let K=ut(A,v),re=v.source;t.bindTexture(ee,A.__webglTexture,i.TEXTURE0+V);let ce=n.get(re);if(re.version!==ce.__version||K===!0){if(t.activeTexture(i.TEXTURE0+V),(typeof ImageBitmap<"u"&&v.image instanceof ImageBitmap)===!1){let ne=Je.getPrimaries(Je.workingColorSpace),ke=v.colorSpace===yi?null:Je.getPrimaries(v.colorSpace),Ee=v.colorSpace===yi||ne===ke?i.NONE:i.BROWSER_DEFAULT_WEBGL;t.pixelStorei(i.UNPACK_FLIP_Y_WEBGL,v.flipY),t.pixelStorei(i.UNPACK_PREMULTIPLY_ALPHA_WEBGL,v.premultiplyAlpha),t.pixelStorei(i.UNPACK_COLORSPACE_CONVERSION_WEBGL,Ee)}t.pixelStorei(i.UNPACK_ALIGNMENT,v.unpackAlignment);let J=_(v.image,!1,s.maxTextureSize);J=Ie(v,J);let oe=r.convert(v.format,v.colorSpace),be=r.convert(v.type),P=w(v.internalFormat,oe,be,v.normalized,v.colorSpace,v.isVideoTexture);st(ee,v);let Z,te=v.mipmaps,ie=v.isVideoTexture!==!0,fe=ce.__version===void 0||K===!0,pe=re.dataReady,Le=b(v,J);if(v.isDepthTexture)P=g(v.format===ei,v.type),fe&&(ie?t.texStorage2D(i.TEXTURE_2D,1,P,J.width,J.height):t.texImage2D(i.TEXTURE_2D,0,P,J.width,J.height,0,oe,be,null));else if(v.isDataTexture)if(te.length>0){ie&&fe&&t.texStorage2D(i.TEXTURE_2D,Le,P,te[0].width,te[0].height);for(let ne=0,ke=te.length;ne<ke;ne++)Z=te[ne],ie?pe&&t.texSubImage2D(i.TEXTURE_2D,ne,0,0,Z.width,Z.height,oe,be,Z.data):t.texImage2D(i.TEXTURE_2D,ne,P,Z.width,Z.height,0,oe,be,Z.data);v.generateMipmaps=!1}else ie?(fe&&t.texStorage2D(i.TEXTURE_2D,Le,P,J.width,J.height),pe&&Dt(v,J,oe,be)):t.texImage2D(i.TEXTURE_2D,0,P,J.width,J.height,0,oe,be,J.data);else if(v.isCompressedTexture)if(v.isCompressedArrayTexture){ie&&fe&&t.texStorage3D(i.TEXTURE_2D_ARRAY,Le,P,te[0].width,te[0].height,J.depth);for(let ne=0,ke=te.length;ne<ke;ne++)if(Z=te[ne],v.format!==zn)if(oe!==null)if(ie){if(pe)if(v.layerUpdates.size>0){let Ee=lu(Z.width,Z.height,v.format,v.type);for(let me of v.layerUpdates){let ze=Z.data.subarray(me*Ee/Z.data.BYTES_PER_ELEMENT,(me+1)*Ee/Z.data.BYTES_PER_ELEMENT);t.compressedTexSubImage3D(i.TEXTURE_2D_ARRAY,ne,0,0,me,Z.width,Z.height,1,oe,ze)}}else t.compressedTexSubImage3D(i.TEXTURE_2D_ARRAY,ne,0,0,0,Z.width,Z.height,J.depth,oe,Z.data)}else t.compressedTexImage3D(i.TEXTURE_2D_ARRAY,ne,P,Z.width,Z.height,J.depth,0,Z.data,0,0);else Ce("WebGLRenderer: Attempt to load unsupported compressed texture format in .uploadTexture()");else ie?pe&&t.texSubImage3D(i.TEXTURE_2D_ARRAY,ne,0,0,0,Z.width,Z.height,J.depth,oe,be,Z.data):t.texImage3D(i.TEXTURE_2D_ARRAY,ne,P,Z.width,Z.height,J.depth,0,oe,be,Z.data);v.layerUpdates.size>0&&v.clearLayerUpdates()}else{ie&&fe&&t.texStorage2D(i.TEXTURE_2D,Le,P,te[0].width,te[0].height);for(let ne=0,ke=te.length;ne<ke;ne++)Z=te[ne],v.format!==zn?oe!==null?ie?pe&&t.compressedTexSubImage2D(i.TEXTURE_2D,ne,0,0,Z.width,Z.height,oe,Z.data):t.compressedTexImage2D(i.TEXTURE_2D,ne,P,Z.width,Z.height,0,Z.data):Ce("WebGLRenderer: Attempt to load unsupported compressed texture format in .uploadTexture()"):ie?pe&&t.texSubImage2D(i.TEXTURE_2D,ne,0,0,Z.width,Z.height,oe,be,Z.data):t.texImage2D(i.TEXTURE_2D,ne,P,Z.width,Z.height,0,oe,be,Z.data)}else if(v.isDataArrayTexture)if(ie){if(fe&&t.texStorage3D(i.TEXTURE_2D_ARRAY,Le,P,J.width,J.height,J.depth),pe)if(v.layerUpdates.size>0){let ne=lu(J.width,J.height,v.format,v.type);for(let ke of v.layerUpdates){let Ee=J.data.subarray(ke*ne/J.data.BYTES_PER_ELEMENT,(ke+1)*ne/J.data.BYTES_PER_ELEMENT);t.texSubImage3D(i.TEXTURE_2D_ARRAY,0,0,0,ke,J.width,J.height,1,oe,be,Ee)}v.clearLayerUpdates()}else t.texSubImage3D(i.TEXTURE_2D_ARRAY,0,0,0,0,J.width,J.height,J.depth,oe,be,J.data)}else t.texImage3D(i.TEXTURE_2D_ARRAY,0,P,J.width,J.height,J.depth,0,oe,be,J.data);else if(v.isData3DTexture)ie?(fe&&t.texStorage3D(i.TEXTURE_3D,Le,P,J.width,J.height,J.depth),pe&&t.texSubImage3D(i.TEXTURE_3D,0,0,0,0,J.width,J.height,J.depth,oe,be,J.data)):t.texImage3D(i.TEXTURE_3D,0,P,J.width,J.height,J.depth,0,oe,be,J.data);else if(v.isFramebufferTexture){if(fe)if(ie)t.texStorage2D(i.TEXTURE_2D,Le,P,J.width,J.height);else{let ne=J.width,ke=J.height;for(let Ee=0;Ee<Le;Ee++)t.texImage2D(i.TEXTURE_2D,Ee,P,ne,ke,0,oe,be,null),ne>>=1,ke>>=1}}else if(v.isHTMLTexture){if(typeof i.texElementSubImage2D=="function"){let ne=i.canvas;if(ne.getAttribute("content")!=="drawable"&&ne.setAttribute("content","drawable"),J.hasAttribute("drawable")||J.setAttribute("drawable",""),J.parentNode!==ne){ne.appendChild(J),d.add(v),ne.onpaint=ze=>{let St=ze.changedElements;for(let Rn of d)St.includes(Rn.image)&&(Rn.needsUpdate=!0)},ne.requestPaint();return}let ke;try{ke=ne.getElementImageDefaultSize(J)}catch(ze){if(ze.name!=="InvalidStateError")throw ze;ne.requestPaint();return}let Ee=Math.ceil(ke.width),me=Math.ceil(ke.height);if(Ee===0||me===0)return;(fe||A.__width!==Ee||A.__height!==me)&&(t.texImage2D(i.TEXTURE_2D,0,i.RGBA8,Ee,me,0,i.RGBA,i.UNSIGNED_BYTE,null),A.__width=Ee,A.__height=me),i.texElementSubImage2D(i.TEXTURE_2D,0,0,0,J,{width:Ee,height:me}),i.texParameteri(i.TEXTURE_2D,i.TEXTURE_MIN_FILTER,i.LINEAR),i.texParameteri(i.TEXTURE_2D,i.TEXTURE_WRAP_S,i.CLAMP_TO_EDGE),i.texParameteri(i.TEXTURE_2D,i.TEXTURE_WRAP_T,i.CLAMP_TO_EDGE)}}else if(te.length>0){if(ie&&fe){let ne=Fe(te[0]);t.texStorage2D(i.TEXTURE_2D,Le,P,ne.width,ne.height)}for(let ne=0,ke=te.length;ne<ke;ne++)Z=te[ne],ie?pe&&t.texSubImage2D(i.TEXTURE_2D,ne,0,0,oe,be,Z):t.texImage2D(i.TEXTURE_2D,ne,P,oe,be,Z);v.generateMipmaps=!1}else if(ie){if(fe){let ne=Fe(J);t.texStorage2D(i.TEXTURE_2D,Le,P,ne.width,ne.height)}pe&&t.texSubImage2D(i.TEXTURE_2D,0,0,0,oe,be,J)}else t.texImage2D(i.TEXTURE_2D,0,P,oe,be,J);E(v)&&v.mipmapsAutoUpdate===!0&&M(ee),ce.__version=re.version,v.onUpdate&&v.onUpdate(v)}A.__version=v.version}function pn(A,v,V){if(v.image.length!==6)return;let ee=ut(A,v),K=v.source;t.bindTexture(i.TEXTURE_CUBE_MAP,A.__webglTexture,i.TEXTURE0+V);let re=n.get(K);if(K.version!==re.__version||ee===!0){t.activeTexture(i.TEXTURE0+V);let ce=Je.getPrimaries(Je.workingColorSpace),j=v.colorSpace===yi?null:Je.getPrimaries(v.colorSpace),J=v.colorSpace===yi||ce===j?i.NONE:i.BROWSER_DEFAULT_WEBGL;t.pixelStorei(i.UNPACK_FLIP_Y_WEBGL,v.flipY),t.pixelStorei(i.UNPACK_PREMULTIPLY_ALPHA_WEBGL,v.premultiplyAlpha),t.pixelStorei(i.UNPACK_ALIGNMENT,v.unpackAlignment),t.pixelStorei(i.UNPACK_COLORSPACE_CONVERSION_WEBGL,J);let oe=v.isCompressedTexture||v.image[0].isCompressedTexture,be=v.image[0]&&v.image[0].isDataTexture,P=[];for(let me=0;me<6;me++)!oe&&!be?P[me]=_(v.image[me],!0,s.maxCubemapSize):P[me]=be?v.image[me].image:v.image[me],P[me]=Ie(v,P[me]);let Z=P[0],te=r.convert(v.format,v.colorSpace),ie=r.convert(v.type),fe=w(v.internalFormat,te,ie,v.normalized,v.colorSpace),pe=v.isVideoTexture!==!0,Le=re.__version===void 0||ee===!0,ne=K.dataReady,ke=b(v,Z);st(i.TEXTURE_CUBE_MAP,v);let Ee;if(v.isDepthTexture){if(fe=g(v.format===ei,v.type),Le)if(pe)t.texStorage2D(i.TEXTURE_CUBE_MAP,1,fe,Z.width,Z.height);else for(let me=0;me<6;me++)t.texImage2D(i.TEXTURE_CUBE_MAP_POSITIVE_X+me,0,fe,Z.width,Z.height,0,te,ie,null)}else if(oe){pe&&Le&&t.texStorage2D(i.TEXTURE_CUBE_MAP,ke,fe,Z.width,Z.height);for(let me=0;me<6;me++){Ee=P[me].mipmaps;for(let ze=0;ze<Ee.length;ze++){let St=Ee[ze];v.format!==zn?te!==null?pe?ne&&t.compressedTexSubImage2D(i.TEXTURE_CUBE_MAP_POSITIVE_X+me,ze,0,0,St.width,St.height,te,St.data):t.compressedTexImage2D(i.TEXTURE_CUBE_MAP_POSITIVE_X+me,ze,fe,St.width,St.height,0,St.data):Ce("WebGLRenderer: Attempt to load unsupported compressed texture format in .setTextureCube()"):pe?ne&&t.texSubImage2D(i.TEXTURE_CUBE_MAP_POSITIVE_X+me,ze,0,0,St.width,St.height,te,ie,St.data):t.texImage2D(i.TEXTURE_CUBE_MAP_POSITIVE_X+me,ze,fe,St.width,St.height,0,te,ie,St.data)}}}else{if(Ee=v.mipmaps,pe&&Le){Ee.length>0&&ke++;let me=Fe(P[0]);t.texStorage2D(i.TEXTURE_CUBE_MAP,ke,fe,me.width,me.height)}for(let me=0;me<6;me++)if(be){pe?ne&&t.texSubImage2D(i.TEXTURE_CUBE_MAP_POSITIVE_X+me,0,0,0,P[me].width,P[me].height,te,ie,P[me].data):t.texImage2D(i.TEXTURE_CUBE_MAP_POSITIVE_X+me,0,fe,P[me].width,P[me].height,0,te,ie,P[me].data);for(let ze=0;ze<Ee.length;ze++){let Rn=Ee[ze].image[me].image;pe?ne&&t.texSubImage2D(i.TEXTURE_CUBE_MAP_POSITIVE_X+me,ze+1,0,0,Rn.width,Rn.height,te,ie,Rn.data):t.texImage2D(i.TEXTURE_CUBE_MAP_POSITIVE_X+me,ze+1,fe,Rn.width,Rn.height,0,te,ie,Rn.data)}}else{pe?ne&&t.texSubImage2D(i.TEXTURE_CUBE_MAP_POSITIVE_X+me,0,0,0,te,ie,P[me]):t.texImage2D(i.TEXTURE_CUBE_MAP_POSITIVE_X+me,0,fe,te,ie,P[me]);for(let ze=0;ze<Ee.length;ze++){let St=Ee[ze];pe?ne&&t.texSubImage2D(i.TEXTURE_CUBE_MAP_POSITIVE_X+me,ze+1,0,0,te,ie,St.image[me]):t.texImage2D(i.TEXTURE_CUBE_MAP_POSITIVE_X+me,ze+1,fe,te,ie,St.image[me])}}}E(v)&&v.mipmapsAutoUpdate===!0&&M(i.TEXTURE_CUBE_MAP),re.__version=K.version,v.onUpdate&&v.onUpdate(v)}A.__version=v.version}function dt(A,v,V,ee,K,re){let ce=r.convert(V.format,V.colorSpace),j=r.convert(V.type),J=w(V.internalFormat,ce,j,V.normalized,V.colorSpace),oe=n.get(v),be=n.get(V);if(be.__renderTarget=v,!oe.__hasExternalTextures){let P=Math.max(1,v.width>>re),Z=Math.max(1,v.height>>re);K===i.TEXTURE_3D||K===i.TEXTURE_2D_ARRAY?t.texImage3D(K,re,J,P,Z,v.depth,0,ce,j,null):t.texImage2D(K,re,J,P,Z,0,ce,j,null)}t.bindFramebuffer(i.FRAMEBUFFER,A),le(v)?a.framebufferTexture2DMultisampleEXT(i.FRAMEBUFFER,ee,K,be.__webglTexture,0,pt(v)):(K===i.TEXTURE_2D||K>=i.TEXTURE_CUBE_MAP_POSITIVE_X&&K<=i.TEXTURE_CUBE_MAP_NEGATIVE_Z)&&i.framebufferTexture2D(i.FRAMEBUFFER,ee,K,be.__webglTexture,re),t.bindFramebuffer(i.FRAMEBUFFER,null)}function Tn(A,v,V){if(i.bindRenderbuffer(i.RENDERBUFFER,A),v.depthBuffer){let ee=v.depthTexture,K=ee&&ee.isDepthTexture?ee.type:null,re=g(v.stencilBuffer,K),ce=v.stencilBuffer?i.DEPTH_STENCIL_ATTACHMENT:i.DEPTH_ATTACHMENT;le(v)?a.renderbufferStorageMultisampleEXT(i.RENDERBUFFER,pt(v),re,v.width,v.height):V?i.renderbufferStorageMultisample(i.RENDERBUFFER,pt(v),re,v.width,v.height):i.renderbufferStorage(i.RENDERBUFFER,re,v.width,v.height),i.framebufferRenderbuffer(i.FRAMEBUFFER,ce,i.RENDERBUFFER,A)}else{let ee=v.textures;for(let K=0;K<ee.length;K++){let re=ee[K],ce=r.convert(re.format,re.colorSpace),j=r.convert(re.type),J=w(re.internalFormat,ce,j,re.normalized,re.colorSpace);le(v)?a.renderbufferStorageMultisampleEXT(i.RENDERBUFFER,pt(v),J,v.width,v.height):V?i.renderbufferStorageMultisample(i.RENDERBUFFER,pt(v),J,v.width,v.height):i.renderbufferStorage(i.RENDERBUFFER,J,v.width,v.height)}}i.bindRenderbuffer(i.RENDERBUFFER,null)}function Nt(A,v,V){let ee=v.isWebGLCubeRenderTarget===!0;if(t.bindFramebuffer(i.FRAMEBUFFER,A),!(v.depthTexture&&v.depthTexture.isDepthTexture))throw new Error("THREE.WebGLTextures: renderTarget.depthTexture must be an instance of THREE.DepthTexture.");let K=n.get(v.depthTexture);K.__renderTarget=v;let re=ee?v.depthTexture.image[0]:v.depthTexture.image;(!K.__webglTexture||re.width!==v.width||re.height!==v.height)&&(re.width=v.width,re.height=v.height,v.depthTexture.needsUpdate=!0),ee?ge(v.depthTexture,0):se(v.depthTexture,0);let ce=K.__webglTexture,j=pt(v),J=ee?i.TEXTURE_CUBE_MAP_POSITIVE_X+V:i.TEXTURE_2D,oe=v.depthTexture.format===ei?i.DEPTH_STENCIL_ATTACHMENT:i.DEPTH_ATTACHMENT;if(v.depthTexture.format===Zn)le(v)?a.framebufferTexture2DMultisampleEXT(i.FRAMEBUFFER,oe,J,ce,0,j):i.framebufferTexture2D(i.FRAMEBUFFER,oe,J,ce,0);else if(v.depthTexture.format===ei)le(v)?a.framebufferTexture2DMultisampleEXT(i.FRAMEBUFFER,oe,J,ce,0,j):i.framebufferTexture2D(i.FRAMEBUFFER,oe,J,ce,0);else throw new Error("THREE.WebGLTextures: Unknown depthTexture format.")}function rn(A){let v=n.get(A),V=A.isWebGLCubeRenderTarget===!0;if(v.__boundDepthTexture!==A.depthTexture){let ee=A.depthTexture;if(v.__depthDisposeCallback&&v.__depthDisposeCallback(),ee){let K=()=>{delete v.__boundDepthTexture,delete v.__depthDisposeCallback,ee.removeEventListener("dispose",K)};ee.addEventListener("dispose",K),v.__depthDisposeCallback=K}v.__boundDepthTexture=ee}if(A.depthTexture&&!v.__autoAllocateDepthBuffer)if(V)for(let ee=0;ee<6;ee++)Nt(v.__webglFramebuffer[ee],A,ee);else A.texture.mipmaps.length>0?Nt(v.__webglFramebuffer[0],A,0):Nt(v.__webglFramebuffer,A,0);else if(V){v.__webglDepthbuffer=[];for(let ee=0;ee<6;ee++)if(t.bindFramebuffer(i.FRAMEBUFFER,v.__webglFramebuffer[ee]),v.__webglDepthbuffer[ee]===void 0)v.__webglDepthbuffer[ee]=i.createRenderbuffer(),Tn(v.__webglDepthbuffer[ee],A,!1);else{let K=A.stencilBuffer?i.DEPTH_STENCIL_ATTACHMENT:i.DEPTH_ATTACHMENT,re=v.__webglDepthbuffer[ee];i.bindRenderbuffer(i.RENDERBUFFER,re),i.framebufferRenderbuffer(i.FRAMEBUFFER,K,i.RENDERBUFFER,re)}}else if(A.texture.mipmaps.length>0?t.bindFramebuffer(i.FRAMEBUFFER,v.__webglFramebuffer[0]):t.bindFramebuffer(i.FRAMEBUFFER,v.__webglFramebuffer),v.__webglDepthbuffer===void 0)v.__webglDepthbuffer=i.createRenderbuffer(),Tn(v.__webglDepthbuffer,A,!1);else{let K=A.stencilBuffer?i.DEPTH_STENCIL_ATTACHMENT:i.DEPTH_ATTACHMENT,re=v.__webglDepthbuffer;i.bindRenderbuffer(i.RENDERBUFFER,re),i.framebufferRenderbuffer(i.FRAMEBUFFER,K,i.RENDERBUFFER,re)}t.bindFramebuffer(i.FRAMEBUFFER,null)}function mn(A,v,V){let ee=n.get(A);v!==void 0&&dt(ee.__webglFramebuffer,A,A.texture,i.COLOR_ATTACHMENT0,i.TEXTURE_2D,0),V!==void 0&&rn(A)}function gn(A){let v=A.texture,V=n.get(A),ee=n.get(v);A.addEventListener("dispose",F),I(A);let K=A.textures,re=A.isWebGLCubeRenderTarget===!0,ce=K.length>1;if(ce||(ee.__webglTexture===void 0&&(ee.__webglTexture=i.createTexture()),ee.__version=v.version,o.memory.textures++),re){V.__webglFramebuffer=[];for(let j=0;j<6;j++)if(v.mipmaps.length>0){V.__webglFramebuffer[j]=[];for(let J=0;J<v.mipmaps.length;J++)V.__webglFramebuffer[j][J]=i.createFramebuffer()}else V.__webglFramebuffer[j]=i.createFramebuffer()}else{if(v.mipmaps.length>0){V.__webglFramebuffer=[];for(let j=0;j<v.mipmaps.length;j++)V.__webglFramebuffer[j]=i.createFramebuffer()}else V.__webglFramebuffer=i.createFramebuffer();if(ce)for(let j=0,J=K.length;j<J;j++){let oe=n.get(K[j]);oe.__webglTexture===void 0&&(oe.__webglTexture=i.createTexture(),o.memory.textures++)}if(A.samples>0&&le(A)===!1){V.__webglMultisampledFramebuffer=i.createFramebuffer(),V.__webglColorRenderbuffer=[],t.bindFramebuffer(i.FRAMEBUFFER,V.__webglMultisampledFramebuffer);for(let j=0;j<K.length;j++){let J=K[j];V.__webglColorRenderbuffer[j]=i.createRenderbuffer(),i.bindRenderbuffer(i.RENDERBUFFER,V.__webglColorRenderbuffer[j]);let oe=r.convert(J.format,J.colorSpace),be=r.convert(J.type),P=w(J.internalFormat,oe,be,J.normalized,J.colorSpace,A.isXRRenderTarget===!0),Z=pt(A);i.renderbufferStorageMultisample(i.RENDERBUFFER,Z,P,A.width,A.height),i.framebufferRenderbuffer(i.FRAMEBUFFER,i.COLOR_ATTACHMENT0+j,i.RENDERBUFFER,V.__webglColorRenderbuffer[j])}i.bindRenderbuffer(i.RENDERBUFFER,null),A.depthBuffer&&(V.__webglDepthRenderbuffer=i.createRenderbuffer(),Tn(V.__webglDepthRenderbuffer,A,!0)),t.bindFramebuffer(i.FRAMEBUFFER,null)}}if(re){t.bindTexture(i.TEXTURE_CUBE_MAP,ee.__webglTexture),st(i.TEXTURE_CUBE_MAP,v);for(let j=0;j<6;j++)if(v.mipmaps.length>0)for(let J=0;J<v.mipmaps.length;J++)dt(V.__webglFramebuffer[j][J],A,v,i.COLOR_ATTACHMENT0,i.TEXTURE_CUBE_MAP_POSITIVE_X+j,J);else dt(V.__webglFramebuffer[j],A,v,i.COLOR_ATTACHMENT0,i.TEXTURE_CUBE_MAP_POSITIVE_X+j,0);E(v)?M(i.TEXTURE_CUBE_MAP):v.mipmaps.length>0&&i.texParameteri(i.TEXTURE_CUBE_MAP,i.TEXTURE_MAX_LEVEL,v.mipmaps.length-1),t.unbindTexture()}else if(ce){for(let j=0,J=K.length;j<J;j++){let oe=K[j],be=n.get(oe),P=i.TEXTURE_2D;(A.isWebGL3DRenderTarget||A.isWebGLArrayRenderTarget)&&(P=A.isWebGL3DRenderTarget?i.TEXTURE_3D:i.TEXTURE_2D_ARRAY),t.bindTexture(P,be.__webglTexture),st(P,oe),dt(V.__webglFramebuffer,A,oe,i.COLOR_ATTACHMENT0+j,P,0),E(oe)&&M(P)}t.unbindTexture()}else{let j=i.TEXTURE_2D;if((A.isWebGL3DRenderTarget||A.isWebGLArrayRenderTarget)&&(j=A.isWebGL3DRenderTarget?i.TEXTURE_3D:i.TEXTURE_2D_ARRAY),t.bindTexture(j,ee.__webglTexture),st(j,v),v.mipmaps.length>0)for(let J=0;J<v.mipmaps.length;J++)dt(V.__webglFramebuffer[J],A,v,i.COLOR_ATTACHMENT0,j,J);else dt(V.__webglFramebuffer,A,v,i.COLOR_ATTACHMENT0,j,0);E(v)?M(j):v.mipmaps.length>0&&i.texParameteri(j,i.TEXTURE_MAX_LEVEL,v.mipmaps.length-1),t.unbindTexture()}A.depthBuffer&&rn(A)}function N(A){let v=A.textures;for(let V=0,ee=v.length;V<ee;V++){let K=v[V];if(E(K)&&K.mipmapsAutoUpdate===!0){let re=T(A),ce=n.get(K).__webglTexture;t.bindTexture(re,ce),M(re),t.unbindTexture()}}}let xn=[];function ft(A){if(A.samples>0){if(le(A)===!1){let v=A.textures,V=A.width,ee=A.height,K=i.COLOR_BUFFER_BIT,re=A.stencilBuffer?i.DEPTH_STENCIL_ATTACHMENT:i.DEPTH_ATTACHMENT,ce=n.get(A),j=v.length>1;if(j)for(let oe=0;oe<v.length;oe++)t.bindFramebuffer(i.FRAMEBUFFER,ce.__webglMultisampledFramebuffer),i.framebufferRenderbuffer(i.FRAMEBUFFER,i.COLOR_ATTACHMENT0+oe,i.RENDERBUFFER,null),t.bindFramebuffer(i.FRAMEBUFFER,ce.__webglFramebuffer),i.framebufferTexture2D(i.DRAW_FRAMEBUFFER,i.COLOR_ATTACHMENT0+oe,i.TEXTURE_2D,null,0);t.bindFramebuffer(i.READ_FRAMEBUFFER,ce.__webglMultisampledFramebuffer),A.texture.mipmaps.length>0?t.bindFramebuffer(i.DRAW_FRAMEBUFFER,ce.__webglFramebuffer[0]):t.bindFramebuffer(i.DRAW_FRAMEBUFFER,ce.__webglFramebuffer);for(let oe=0;oe<v.length;oe++){if(A.resolveDepthBuffer&&(A.depthBuffer&&(K|=i.DEPTH_BUFFER_BIT),A.stencilBuffer&&A.resolveStencilBuffer&&(K|=i.STENCIL_BUFFER_BIT)),j){i.framebufferRenderbuffer(i.READ_FRAMEBUFFER,i.COLOR_ATTACHMENT0,i.RENDERBUFFER,ce.__webglColorRenderbuffer[oe]);let be=n.get(v[oe]).__webglTexture;i.framebufferTexture2D(i.DRAW_FRAMEBUFFER,i.COLOR_ATTACHMENT0,i.TEXTURE_2D,be,0)}i.blitFramebuffer(0,0,V,ee,0,0,V,ee,K,i.NEAREST),l===!0&&(xn.length=0,xn.push(i.COLOR_ATTACHMENT0+oe),A.depthBuffer&&A.storeMultisampledDepthBuffer===!1&&xn.push(re),i.invalidateFramebuffer(i.READ_FRAMEBUFFER,xn))}if(t.bindFramebuffer(i.READ_FRAMEBUFFER,null),t.bindFramebuffer(i.DRAW_FRAMEBUFFER,null),j)for(let oe=0;oe<v.length;oe++){t.bindFramebuffer(i.FRAMEBUFFER,ce.__webglMultisampledFramebuffer),i.framebufferRenderbuffer(i.FRAMEBUFFER,i.COLOR_ATTACHMENT0+oe,i.RENDERBUFFER,ce.__webglColorRenderbuffer[oe]);let be=n.get(v[oe]).__webglTexture;t.bindFramebuffer(i.FRAMEBUFFER,ce.__webglFramebuffer),i.framebufferTexture2D(i.DRAW_FRAMEBUFFER,i.COLOR_ATTACHMENT0+oe,i.TEXTURE_2D,be,0)}t.bindFramebuffer(i.DRAW_FRAMEBUFFER,ce.__webglMultisampledFramebuffer)}else if(A.depthBuffer&&A.storeMultisampledDepthBuffer===!1&&l){let v=A.stencilBuffer?i.DEPTH_STENCIL_ATTACHMENT:i.DEPTH_ATTACHMENT;i.invalidateFramebuffer(i.DRAW_FRAMEBUFFER,[v])}}}function pt(A){return Math.min(s.maxSamples,A.samples)}function le(A){let v=n.get(A);return A.samples>0&&e.has("WEBGL_multisampled_render_to_texture")===!0&&v.__useRenderToTexture!==!1}function Et(A){let v=o.render.frame;h.get(A)!==v&&(h.set(A,v),A.update())}function Ie(A,v){let V=A.colorSpace,ee=A.format,K=A.type;return A.isCompressedTexture===!0||A.isVideoTexture===!0||V!==Ar&&V!==yi&&(Je.getTransfer(V)===it?(ee!==zn||K!==dn)&&Ce("WebGLTextures: sRGB encoded textures have to use RGBAFormat and UnsignedByteType."):De("WebGLTextures: Unsupported texture color space:",V)),v}function Fe(A){return typeof HTMLImageElement<"u"&&A instanceof HTMLImageElement?(c.width=A.naturalWidth||A.width,c.height=A.naturalHeight||A.height):typeof VideoFrame<"u"&&A instanceof VideoFrame?(c.width=A.displayWidth,c.height=A.displayHeight):(c.width=A.width,c.height=A.height),c}this.allocateTextureUnit=Te,this.resetTextureUnits=q,this.getTextureUnits=ae,this.setTextureUnits=Q,this.setTexture2D=se,this.setTexture2DArray=xe,this.setTexture3D=Re,this.setTextureCube=ge,this.rebindTextures=mn,this.setupRenderTarget=gn,this.updateRenderTargetMipmap=N,this.updateMultisampleRenderTarget=ft,this.setupDepthRenderbuffer=rn,this.setupFrameBufferTexture=dt,this.useMultisampledRTT=le,this.dispose=z}function yS(i,e){function t(n,s=yi){let r,o=Je.getTransfer(s);if(n===dn)return i.UNSIGNED_BYTE;if(n===tl)return i.UNSIGNED_SHORT_4_4_4_4;if(n===nl)return i.UNSIGNED_SHORT_5_5_5_1;if(n===Xh)return i.UNSIGNED_INT_5_9_9_9_REV;if(n===Yh)return i.UNSIGNED_INT_10F_11F_11F_REV;if(n===Hh)return i.BYTE;if(n===Wh)return i.SHORT;if(n===$s)return i.UNSIGNED_SHORT;if(n===el)return i.INT;if(n===Bn)return i.UNSIGNED_INT;if(n===An)return i.FLOAT;if(n===kn)return i.HALF_FLOAT;if(n===qh)return i.ALPHA;if(n===$h)return i.RGB;if(n===zn)return i.RGBA;if(n===Zn)return i.DEPTH_COMPONENT;if(n===ei)return i.DEPTH_STENCIL;if(n===Zh)return i.RED;if(n===il)return i.RED_INTEGER;if(n===Vi)return i.RG;if(n===sl)return i.RG_INTEGER;if(n===rl)return i.RGBA_INTEGER;if(n===no||n===io||n===so||n===ro)if(o===it)if(r=e.get("WEBGL_compressed_texture_s3tc_srgb"),r!==null){if(n===no)return r.COMPRESSED_SRGB_S3TC_DXT1_EXT;if(n===io)return r.COMPRESSED_SRGB_ALPHA_S3TC_DXT1_EXT;if(n===so)return r.COMPRESSED_SRGB_ALPHA_S3TC_DXT3_EXT;if(n===ro)return r.COMPRESSED_SRGB_ALPHA_S3TC_DXT5_EXT}else return null;else if(r=e.get("WEBGL_compressed_texture_s3tc"),r!==null){if(n===no)return r.COMPRESSED_RGB_S3TC_DXT1_EXT;if(n===io)return r.COMPRESSED_RGBA_S3TC_DXT1_EXT;if(n===so)return r.COMPRESSED_RGBA_S3TC_DXT3_EXT;if(n===ro)return r.COMPRESSED_RGBA_S3TC_DXT5_EXT}else return null;if(n===ol||n===al||n===ll||n===cl)if(r=e.get("WEBGL_compressed_texture_pvrtc"),r!==null){if(n===ol)return r.COMPRESSED_RGB_PVRTC_4BPPV1_IMG;if(n===al)return r.COMPRESSED_RGB_PVRTC_2BPPV1_IMG;if(n===ll)return r.COMPRESSED_RGBA_PVRTC_4BPPV1_IMG;if(n===cl)return r.COMPRESSED_RGBA_PVRTC_2BPPV1_IMG}else return null;if(n===hl||n===ul||n===dl||n===fl||n===pl||n===oo||n===ml)if(r=e.get("WEBGL_compressed_texture_etc"),r!==null){if(n===hl||n===ul)return o===it?r.COMPRESSED_SRGB8_ETC2:r.COMPRESSED_RGB8_ETC2;if(n===dl)return o===it?r.COMPRESSED_SRGB8_ALPHA8_ETC2_EAC:r.COMPRESSED_RGBA8_ETC2_EAC;if(n===fl)return r.COMPRESSED_R11_EAC;if(n===pl)return r.COMPRESSED_SIGNED_R11_EAC;if(n===oo)return r.COMPRESSED_RG11_EAC;if(n===ml)return r.COMPRESSED_SIGNED_RG11_EAC}else return null;if(n===gl||n===xl||n===yl||n===_l||n===vl||n===bl||n===Sl||n===Ml||n===wl||n===El||n===Al||n===Tl||n===Rl||n===Cl)if(r=e.get("WEBGL_compressed_texture_astc"),r!==null){if(n===gl)return o===it?r.COMPRESSED_SRGB8_ALPHA8_ASTC_4x4_KHR:r.COMPRESSED_RGBA_ASTC_4x4_KHR;if(n===xl)return o===it?r.COMPRESSED_SRGB8_ALPHA8_ASTC_5x4_KHR:r.COMPRESSED_RGBA_ASTC_5x4_KHR;if(n===yl)return o===it?r.COMPRESSED_SRGB8_ALPHA8_ASTC_5x5_KHR:r.COMPRESSED_RGBA_ASTC_5x5_KHR;if(n===_l)return o===it?r.COMPRESSED_SRGB8_ALPHA8_ASTC_6x5_KHR:r.COMPRESSED_RGBA_ASTC_6x5_KHR;if(n===vl)return o===it?r.COMPRESSED_SRGB8_ALPHA8_ASTC_6x6_KHR:r.COMPRESSED_RGBA_ASTC_6x6_KHR;if(n===bl)return o===it?r.COMPRESSED_SRGB8_ALPHA8_ASTC_8x5_KHR:r.COMPRESSED_RGBA_ASTC_8x5_KHR;if(n===Sl)return o===it?r.COMPRESSED_SRGB8_ALPHA8_ASTC_8x6_KHR:r.COMPRESSED_RGBA_ASTC_8x6_KHR;if(n===Ml)return o===it?r.COMPRESSED_SRGB8_ALPHA8_ASTC_8x8_KHR:r.COMPRESSED_RGBA_ASTC_8x8_KHR;if(n===wl)return o===it?r.COMPRESSED_SRGB8_ALPHA8_ASTC_10x5_KHR:r.COMPRESSED_RGBA_ASTC_10x5_KHR;if(n===El)return o===it?r.COMPRESSED_SRGB8_ALPHA8_ASTC_10x6_KHR:r.COMPRESSED_RGBA_ASTC_10x6_KHR;if(n===Al)return o===it?r.COMPRESSED_SRGB8_ALPHA8_ASTC_10x8_KHR:r.COMPRESSED_RGBA_ASTC_10x8_KHR;if(n===Tl)return o===it?r.COMPRESSED_SRGB8_ALPHA8_ASTC_10x10_KHR:r.COMPRESSED_RGBA_ASTC_10x10_KHR;if(n===Rl)return o===it?r.COMPRESSED_SRGB8_ALPHA8_ASTC_12x10_KHR:r.COMPRESSED_RGBA_ASTC_12x10_KHR;if(n===Cl)return o===it?r.COMPRESSED_SRGB8_ALPHA8_ASTC_12x12_KHR:r.COMPRESSED_RGBA_ASTC_12x12_KHR}else return null;if(n===Pl||n===Il||n===Ll)if(r=e.get("EXT_texture_compression_bptc"),r!==null){if(n===Pl)return o===it?r.COMPRESSED_SRGB_ALPHA_BPTC_UNORM_EXT:r.COMPRESSED_RGBA_BPTC_UNORM_EXT;if(n===Il)return r.COMPRESSED_RGB_BPTC_SIGNED_FLOAT_EXT;if(n===Ll)return r.COMPRESSED_RGB_BPTC_UNSIGNED_FLOAT_EXT}else return null;if(n===Dl||n===Nl||n===ao||n===Ul)if(r=e.get("EXT_texture_compression_rgtc"),r!==null){if(n===Dl)return r.COMPRESSED_RED_RGTC1_EXT;if(n===Nl)return r.COMPRESSED_SIGNED_RED_RGTC1_EXT;if(n===ao)return r.COMPRESSED_RED_GREEN_RGTC2_EXT;if(n===Ul)return r.COMPRESSED_SIGNED_RED_GREEN_RGTC2_EXT}else return null;return n===cs?i.UNSIGNED_INT_24_8:i[n]!==void 0?i[n]:null}return{convert:t}}var _S=`
void main() {

	gl_Position = vec4( position, 1.0 );

}`,vS=`
uniform sampler2DArray depthColor;
uniform float depthWidth;
uniform float depthHeight;

void main() {

	vec2 coord = vec2( gl_FragCoord.x / depthWidth, gl_FragCoord.y / depthHeight );

	if ( coord.x >= 1.0 ) {

		gl_FragDepth = texture( depthColor, vec3( coord.x - 1.0, coord.y, 1 ) ).r;

	} else {

		gl_FragDepth = texture( depthColor, vec3( coord.x, coord.y, 0 ) ).r;

	}

}`,yu=class{constructor(){this.texture=null,this.mesh=null,this.depthNear=0,this.depthFar=0}init(e,t){if(this.texture===null){let n=new zr(e.texture);(e.depthNear!==t.depthNear||e.depthFar!==t.depthFar)&&(this.depthNear=e.depthNear,this.depthFar=e.depthFar),this.texture=n}}getMesh(e){if(this.texture!==null&&this.mesh===null){let t=e.cameras[0].viewport,n=new gt({vertexShader:_S,fragmentShader:vS,uniforms:{depthColor:{value:this.texture},depthWidth:{value:t.z},depthHeight:{value:t.w}}});this.mesh=new ot(new gi(20,20),n)}return this.mesh}reset(){this.texture=null,this.mesh=null}getDepthTexture(){return this.texture}},_u=class extends On{constructor(e,t){super();let n=this,s=null,r=1,o=null,a="local-floor",l=1,c=null,h=null,d=null,u=null,p=null,m=null,y=typeof XRWebGLBinding<"u",x=new yu,f={},_=t.getContextAttributes(),E=null,M=null,T=[],w=[],g=new ve,b=null,I=null,C=new Ft;C.viewport=new tt;let U=new Ft;U.viewport=new tt;let F=[C,U],L=new Ka,k=null,z=null;this.cameraAutoUpdate=!0,this.enabled=!1,this.isPresenting=!1,this.getController=function($){let se=T[$];return se===void 0&&(se=new Vs,T[$]=se),se.getTargetRaySpace()},this.getControllerGrip=function($){let se=T[$];return se===void 0&&(se=new Vs,T[$]=se),se.getGripSpace()},this.getHand=function($){let se=T[$];return se===void 0&&(se=new Vs,T[$]=se),se.getHandSpace()};function W($){let se=w.indexOf($.inputSource);if(se===-1)return;let xe=T[se];xe!==void 0&&(xe.update($.inputSource,$.frame,c||o),xe.dispatchEvent({type:$.type,data:$.inputSource}))}function O(){s.removeEventListener("select",W),s.removeEventListener("selectstart",W),s.removeEventListener("selectend",W),s.removeEventListener("squeeze",W),s.removeEventListener("squeezestart",W),s.removeEventListener("squeezeend",W),s.removeEventListener("end",O),s.removeEventListener("inputsourceschange",Y);for(let $=0;$<T.length;$++){let se=w[$];se!==null&&(w[$]=null,T[$].disconnect(se))}k=null,z=null,x.reset();for(let $ in f)delete f[$];if(e.setRenderTarget(E),p=null,u=null,d=null,s=null,M=null,Te.stop(),n.isPresenting=!1,e.setPixelRatio(b),e.setSize(g.width,g.height,!1),I!==null){let $=I.camera;$.fov=I.fov,$.zoom=I.zoom,$.updateProjectionMatrix(),I=null}n.dispatchEvent({type:"sessionend"})}this.setFramebufferScaleFactor=function($){r=$,n.isPresenting===!0&&Ce("WebXRManager: Cannot change framebuffer scale while presenting.")},this.setReferenceSpaceType=function($){a=$,n.isPresenting===!0&&Ce("WebXRManager: Cannot change reference space type while presenting.")},this.getReferenceSpace=function(){return c||o},this.setReferenceSpace=function($){c=$},this.getBaseLayer=function(){return u!==null?u:p},this.getBinding=function(){return d===null&&y&&(d=new XRWebGLBinding(s,t)),d},this.getFrame=function(){return m},this.getSession=function(){return s},this.setSession=async function($){if(s=$,s!==null){if(E=e.getRenderTarget(),s.addEventListener("select",W),s.addEventListener("selectstart",W),s.addEventListener("selectend",W),s.addEventListener("squeeze",W),s.addEventListener("squeezestart",W),s.addEventListener("squeezeend",W),s.addEventListener("end",O),s.addEventListener("inputsourceschange",Y),_.xrCompatible!==!0&&await t.makeXRCompatible(),b=e.getPixelRatio(),e.getSize(g),y&&"createProjectionLayer"in XRWebGLBinding.prototype){let xe=null,Re=null,ge=null;_.depth&&(ge=_.stencil?t.DEPTH24_STENCIL8:t.DEPTH_COMPONENT24,xe=_.stencil?ei:Zn,Re=_.stencil?cs:Bn);let Be={colorFormat:t.RGBA8,depthFormat:ge,scaleFactor:r};d=this.getBinding(),u=d.createProjectionLayer(Be),s.updateRenderState({layers:[u]}),e.setPixelRatio(1),e.setSize(u.textureWidth,u.textureHeight,!1),M=new cn(u.textureWidth,u.textureHeight,{format:zn,type:dn,depthTexture:new mi(u.textureWidth,u.textureHeight,Re,void 0,void 0,void 0,void 0,void 0,void 0,xe),stencilBuffer:_.stencil,colorSpace:e.outputColorSpace,samples:_.antialias?4:0,resolveDepthBuffer:u.ignoreDepthValues===!1,resolveStencilBuffer:u.ignoreDepthValues===!1,storeMultisampledDepthBuffer:u.ignoreDepthValues===!1,storeMultisampledStencilBuffer:u.ignoreDepthValues===!1})}else{let xe={antialias:_.antialias,alpha:!0,depth:_.depth,stencil:_.stencil,framebufferScaleFactor:r};p=new XRWebGLLayer(s,t,xe),s.updateRenderState({baseLayer:p}),e.setPixelRatio(1),e.setSize(p.framebufferWidth,p.framebufferHeight,!1),M=new cn(p.framebufferWidth,p.framebufferHeight,{format:zn,type:dn,colorSpace:e.outputColorSpace,stencilBuffer:_.stencil,resolveDepthBuffer:p.ignoreDepthValues===!1,resolveStencilBuffer:p.ignoreDepthValues===!1,storeMultisampledDepthBuffer:p.ignoreDepthValues===!1,storeMultisampledStencilBuffer:p.ignoreDepthValues===!1})}M.isXRRenderTarget=!0,this.setFoveation(l),c=null,o=await s.requestReferenceSpace(a),Te.setContext(s),Te.start(),n.isPresenting=!0,n.dispatchEvent({type:"sessionstart"})}},this.getEnvironmentBlendMode=function(){if(s!==null)return s.environmentBlendMode},this.getDepthTexture=function(){return x.getDepthTexture()};function Y($){for(let se=0;se<$.removed.length;se++){let xe=$.removed[se],Re=w.indexOf(xe);Re>=0&&(w[Re]=null,T[Re].disconnect(xe))}for(let se=0;se<$.added.length;se++){let xe=$.added[se],Re=w.indexOf(xe);if(Re===-1){for(let Be=0;Be<T.length;Be++)if(Be>=w.length){w.push(xe),Re=Be;break}else if(w[Be]===null){w[Be]=xe,Re=Be;break}if(Re===-1)break}let ge=T[Re];ge&&ge.connect(xe)}}function B($,se){se===null?$.matrixWorld.copy($.matrix):$.matrixWorld.multiplyMatrices(se.matrixWorld,$.matrix),$.matrixWorldInverse.copy($.matrixWorld).invert()}this.updateCamera=function($){if(s===null)return;let se=$.near,xe=$.far;x.texture!==null&&(x.depthNear>0&&(se=x.depthNear),x.depthFar>0&&(xe=x.depthFar)),L.near=U.near=C.near=se,L.far=U.far=C.far=xe,(k!==L.near||z!==L.far)&&(s.updateRenderState({depthNear:L.near,depthFar:L.far}),k=L.near,z=L.far),L.layers.mask=$.layers.mask|6,C.layers.mask=L.layers.mask&-5,U.layers.mask=L.layers.mask&-3;let Re=$.parent,ge=L.cameras;B(L,Re);for(let Be=0;Be<ge.length;Be++)B(ge[Be],Re);L.projectionMatrix.copy(C.projectionMatrix),L.projectionMatrixInverse.copy(C.projectionMatrixInverse),I===null&&$.isPerspectiveCamera&&(I={camera:$,fov:$.fov,zoom:$.zoom}),q($,L,Re)};function q($,se,xe){xe===null?$.matrix.copy(se.matrixWorld):($.matrix.copy(xe.matrixWorld),$.matrix.invert(),$.matrix.multiply(se.matrixWorld)),$.matrix.decompose($.position,$.quaternion,$.scale),$.updateMatrixWorld(!0),$.projectionMatrix.copy(se.projectionMatrix),$.projectionMatrixInverse.copy(se.projectionMatrixInverse),$.isPerspectiveCamera&&($.fov=ks*2*Math.atan(1/$.projectionMatrix.elements[5]),$.zoom=1)}this.getCamera=function(){return L},this.getFoveation=function(){if(!(u===null&&p===null))return l},this.setFoveation=function($){l=$,u!==null&&(u.fixedFoveation=$),p!==null&&p.fixedFoveation!==void 0&&(p.fixedFoveation=$)},this.hasDepthSensing=function(){return x.texture!==null},this.getDepthSensingMesh=function(){return x.getMesh(L)},this.getCameraTexture=function($){return f[$]};let ae=null;function Q($,se){if(h=se.getViewerPose(c||o),m=se,h!==null){let xe=h.views;p!==null&&(e.setRenderTargetFramebuffer(M,p.framebuffer),e.setRenderTarget(M));let Re=!1;xe.length!==L.cameras.length&&(L.cameras.length=0,Re=!0);for(let Pe=0;Pe<xe.length;Pe++){let st=xe[Pe],ut=null;if(p!==null)ut=p.getViewport(st);else{let Dt=d.getViewSubImage(u,st);ut=Dt.viewport,Pe===0&&(e.setRenderTargetTextures(M,Dt.colorTexture,Dt.depthStencilTexture),e.setRenderTarget(M))}let Ze=F[Pe];Ze===void 0&&(Ze=new Ft,Ze.layers.enable(Pe),Ze.viewport=new tt,F[Pe]=Ze),Ze.matrix.fromArray(st.transform.matrix),Ze.matrix.decompose(Ze.position,Ze.quaternion,Ze.scale),Ze.projectionMatrix.fromArray(st.projectionMatrix),Ze.projectionMatrixInverse.copy(Ze.projectionMatrix).invert(),Ze.viewport.set(ut.x,ut.y,ut.width,ut.height),Pe===0&&(L.matrix.copy(Ze.matrix),L.matrix.decompose(L.position,L.quaternion,L.scale)),Re===!0&&L.cameras.push(Ze)}let ge=s.enabledFeatures;if(ge&&ge.includes("depth-sensing")&&s.depthUsage=="gpu-optimized"&&y){d=n.getBinding();let Pe=d.getDepthInformation(xe[0]);Pe&&Pe.isValid&&Pe.texture&&x.init(Pe,s.renderState)}if(ge&&ge.includes("camera-access")&&y){e.state.unbindTexture(),d=n.getBinding();for(let Pe=0;Pe<xe.length;Pe++){let st=xe[Pe].camera;if(st){let ut=f[st];ut||(ut=new zr,f[st]=ut);let Ze=d.getCameraImage(st);ut.sourceTexture=Ze}}}}for(let xe=0;xe<T.length;xe++){let Re=w[xe],ge=T[xe];Re!==null&&ge!==void 0&&ge.update(Re,se,c||o)}ae&&ae($,se),se.detectedPlanes&&n.dispatchEvent({type:"planesdetected",data:se}),m=null}let Te=new Sp;Te.setAnimationLoop(Q),this.setAnimationLoop=function($){ae=$},this.dispose=function(){}}},bS=new Ye,Lp=new Ue;Lp.set(-1,0,0,0,1,0,0,0,1);function SS(i,e){function t(x,f){x.matrixAutoUpdate===!0&&x.updateMatrix(),f.value.copy(x.matrix)}function n(x,f){f.color.getRGB(x.fogColor.value,ru(i)),f.isFog?(x.fogNear.value=f.near,x.fogFar.value=f.far):f.isFogExp2&&(x.fogDensity.value=f.density)}function s(x,f,_,E,M){f.isNodeMaterial?f.uniformsNeedUpdate=!1:f.isMeshBasicMaterial?r(x,f):f.isMeshLambertMaterial?(r(x,f),f.envMap&&(x.envMapIntensity.value=f.envMapIntensity)):f.isMeshToonMaterial?(r(x,f),d(x,f)):f.isMeshPhongMaterial?(r(x,f),h(x,f),f.envMap&&(x.envMapIntensity.value=f.envMapIntensity)):f.isMeshStandardMaterial?(r(x,f),u(x,f),f.isMeshPhysicalMaterial&&p(x,f,M)):f.isMeshMatcapMaterial?(r(x,f),m(x,f)):f.isMeshDepthMaterial?r(x,f):f.isMeshDistanceMaterial?(r(x,f),y(x,f)):f.isMeshNormalMaterial?r(x,f):f.isLineBasicMaterial?(o(x,f),f.isLineDashedMaterial&&a(x,f)):f.isPointsMaterial?l(x,f,_,E):f.isSpriteMaterial?c(x,f):f.isShadowMaterial?(x.color.value.copy(f.color),x.opacity.value=f.opacity):f.isShaderMaterial&&(f.uniformsNeedUpdate=!1)}function r(x,f){x.opacity.value=f.opacity,f.color&&x.diffuse.value.copy(f.color),f.emissive&&x.emissive.value.copy(f.emissive).multiplyScalar(f.emissiveIntensity),f.map&&(x.map.value=f.map,t(f.map,x.mapTransform)),f.alphaMap&&(x.alphaMap.value=f.alphaMap,t(f.alphaMap,x.alphaMapTransform)),f.bumpMap&&(x.bumpMap.value=f.bumpMap,t(f.bumpMap,x.bumpMapTransform),x.bumpScale.value=f.bumpScale,f.side===Ot&&(x.bumpScale.value*=-1)),f.normalMap&&(x.normalMap.value=f.normalMap,t(f.normalMap,x.normalMapTransform),x.normalScale.value.copy(f.normalScale),f.side===Ot&&x.normalScale.value.negate()),f.displacementMap&&(x.displacementMap.value=f.displacementMap,t(f.displacementMap,x.displacementMapTransform),x.displacementScale.value=f.displacementScale,x.displacementBias.value=f.displacementBias),f.emissiveMap&&(x.emissiveMap.value=f.emissiveMap,t(f.emissiveMap,x.emissiveMapTransform)),f.specularMap&&(x.specularMap.value=f.specularMap,t(f.specularMap,x.specularMapTransform)),f.alphaTest>0&&(x.alphaTest.value=f.alphaTest);let _=e.get(f),E=_.envMap,M=_.envMapRotation;E&&(x.envMap.value=E,x.envMapRotation.value.setFromMatrix4(bS.makeRotationFromEuler(M)).transpose(),E.isCubeTexture&&E.isRenderTargetTexture===!1&&x.envMapRotation.value.premultiply(Lp),x.reflectivity.value=f.reflectivity,x.ior.value=f.ior,x.refractionRatio.value=f.refractionRatio),f.lightMap&&(x.lightMap.value=f.lightMap,x.lightMapIntensity.value=f.lightMapIntensity,t(f.lightMap,x.lightMapTransform)),f.aoMap&&(x.aoMap.value=f.aoMap,x.aoMapIntensity.value=f.aoMapIntensity,t(f.aoMap,x.aoMapTransform))}function o(x,f){x.diffuse.value.copy(f.color),x.opacity.value=f.opacity,f.map&&(x.map.value=f.map,t(f.map,x.mapTransform))}function a(x,f){x.dashSize.value=f.dashSize,x.totalSize.value=f.dashSize+f.gapSize,x.scale.value=f.scale}function l(x,f,_,E){x.diffuse.value.copy(f.color),x.opacity.value=f.opacity,x.size.value=f.size*_,x.scale.value=E*.5,f.map&&(x.map.value=f.map,t(f.map,x.uvTransform)),f.alphaMap&&(x.alphaMap.value=f.alphaMap,t(f.alphaMap,x.alphaMapTransform)),f.alphaTest>0&&(x.alphaTest.value=f.alphaTest)}function c(x,f){x.diffuse.value.copy(f.color),x.opacity.value=f.opacity,x.rotation.value=f.rotation,f.map&&(x.map.value=f.map,t(f.map,x.mapTransform)),f.alphaMap&&(x.alphaMap.value=f.alphaMap,t(f.alphaMap,x.alphaMapTransform)),f.alphaTest>0&&(x.alphaTest.value=f.alphaTest)}function h(x,f){x.specular.value.copy(f.specular),x.shininess.value=Math.max(f.shininess,1e-4)}function d(x,f){f.gradientMap&&(x.gradientMap.value=f.gradientMap)}function u(x,f){x.metalness.value=f.metalness,f.metalnessMap&&(x.metalnessMap.value=f.metalnessMap,t(f.metalnessMap,x.metalnessMapTransform)),x.roughness.value=f.roughness,f.roughnessMap&&(x.roughnessMap.value=f.roughnessMap,t(f.roughnessMap,x.roughnessMapTransform)),f.envMap&&(x.envMapIntensity.value=f.envMapIntensity)}function p(x,f,_){x.ior.value=f.ior,f.diffuseRoughness>0&&(x.diffuseRoughness.value=f.diffuseRoughness,f.diffuseRoughnessMap&&(x.diffuseRoughnessMap.value=f.diffuseRoughnessMap,t(f.diffuseRoughnessMap,x.diffuseRoughnessMapTransform))),f.sheen>0&&(x.sheenColor.value.copy(f.sheenColor).multiplyScalar(f.sheen),x.sheenRoughness.value=f.sheenRoughness,f.sheenColorMap&&(x.sheenColorMap.value=f.sheenColorMap,t(f.sheenColorMap,x.sheenColorMapTransform)),f.sheenRoughnessMap&&(x.sheenRoughnessMap.value=f.sheenRoughnessMap,t(f.sheenRoughnessMap,x.sheenRoughnessMapTransform))),f.clearcoat>0&&(x.clearcoat.value=f.clearcoat,x.clearcoatRoughness.value=f.clearcoatRoughness,f.clearcoatMap&&(x.clearcoatMap.value=f.clearcoatMap,t(f.clearcoatMap,x.clearcoatMapTransform)),f.clearcoatRoughnessMap&&(x.clearcoatRoughnessMap.value=f.clearcoatRoughnessMap,t(f.clearcoatRoughnessMap,x.clearcoatRoughnessMapTransform)),f.clearcoatNormalMap&&(x.clearcoatNormalMap.value=f.clearcoatNormalMap,t(f.clearcoatNormalMap,x.clearcoatNormalMapTransform),x.clearcoatNormalScale.value.copy(f.clearcoatNormalScale),f.side===Ot&&x.clearcoatNormalScale.value.negate())),f.dispersion>0&&(x.dispersion.value=f.dispersion),f.retroreflectivity>0&&(x.retroreflectivity.value=f.retroreflectivity),f.iridescence>0&&(x.iridescence.value=f.iridescence,x.iridescenceIOR.value=f.iridescenceIOR,x.iridescenceThicknessMinimum.value=f.iridescenceThicknessMinimum,x.iridescenceThicknessMaximum.value=f.iridescenceThicknessMaximum,f.iridescenceMap&&(x.iridescenceMap.value=f.iridescenceMap,t(f.iridescenceMap,x.iridescenceMapTransform)),f.iridescenceThicknessMap&&(x.iridescenceThicknessMap.value=f.iridescenceThicknessMap,t(f.iridescenceThicknessMap,x.iridescenceThicknessMapTransform))),f.transmission>0&&(x.transmission.value=f.transmission,x.transmissionSamplerMap.value=_.texture,x.transmissionSamplerSize.value.set(_.width,_.height),f.transmissionMap&&(x.transmissionMap.value=f.transmissionMap,t(f.transmissionMap,x.transmissionMapTransform)),x.thickness.value=f.thickness,f.thicknessMap&&(x.thicknessMap.value=f.thicknessMap,t(f.thicknessMap,x.thicknessMapTransform)),x.attenuationDistance.value=f.attenuationDistance,x.attenuationColor.value.copy(f.attenuationColor)),f.anisotropy>0&&(x.anisotropyVector.value.set(f.anisotropy*Math.cos(f.anisotropyRotation),f.anisotropy*Math.sin(f.anisotropyRotation)),f.anisotropyMap&&(x.anisotropyMap.value=f.anisotropyMap,t(f.anisotropyMap,x.anisotropyMapTransform))),x.specularIntensity.value=f.specularIntensity,x.specularColor.value.copy(f.specularColor),f.specularColorMap&&(x.specularColorMap.value=f.specularColorMap,t(f.specularColorMap,x.specularColorMapTransform)),f.specularIntensityMap&&(x.specularIntensityMap.value=f.specularIntensityMap,t(f.specularIntensityMap,x.specularIntensityMapTransform))}function m(x,f){f.matcap&&(x.matcap.value=f.matcap)}function y(x,f){let _=e.get(f).light;x.referencePosition.value.setFromMatrixPosition(_.matrixWorld),x.nearDistance.value=_.shadow.camera.near,x.farDistance.value=_.shadow.camera.far}return{refreshFogUniforms:n,refreshMaterialUniforms:s}}function MS(i,e,t,n){let s={},r={};function o(_,E){let M=E.program;n.uniformBlockBinding(_,M,s[_.id])}function a(_,E){let M=s[_.id];M===void 0&&(m(_),M=l(_),s[_.id]=M,_.addEventListener("dispose",x));let T=E.program;n.updateUBOMapping(_,T);let w=e.render.frame;r[_.id]!==w&&(c(_),r[_.id]=w)}function l(_){let E=i.createBuffer(),M=_.__size,T=_.usage;return i.bindBuffer(i.UNIFORM_BUFFER,E),i.bufferData(i.UNIFORM_BUFFER,M,T),i.bindBuffer(i.UNIFORM_BUFFER,null),E}function c(_){let E=s[_.id],M=_.uniforms,T=_.__cache;i.bindBuffer(i.UNIFORM_BUFFER,E);for(let w=0,g=M.length;w<g;w++){let b=M[w];if(Array.isArray(b))for(let I=0,C=b.length;I<C;I++)h(b[I],w,I,T);else h(b,w,0,T)}i.bindBuffer(i.UNIFORM_BUFFER,null)}function h(_,E,M,T){if(u(_,E,M,T)===!0){let w=_.__offset,g=_.value;if(Array.isArray(g)){let b=0;for(let I=0;I<g.length;I++){let C=g[I],U=y(C,!0);d(C,_.__data,b),b+=U.storage/Float32Array.BYTES_PER_ELEMENT}}else d(g,_.__data,0);i.bufferSubData(i.UNIFORM_BUFFER,w,_.__data)}}function d(_,E,M){typeof _=="number"||typeof _=="boolean"?E[M]=_:_.isMatrix3?(E[M]=_.elements[0],E[M+1]=_.elements[1],E[M+2]=_.elements[2],E[M+3]=0,E[M+4]=_.elements[3],E[M+5]=_.elements[4],E[M+6]=_.elements[5],E[M+7]=0,E[M+8]=_.elements[6],E[M+9]=_.elements[7],E[M+10]=_.elements[8],E[M+11]=0):ArrayBuffer.isView(_)?E.set(_.subarray(0,E.length-M),M):_.toArray(E,M)}function u(_,E,M,T){let w=_.value,g=E+"_"+M;if(Array.isArray(w)){T[g]===void 0&&(T[g]=[]);let b=T[g],I=!1;for(let C=0;C<w.length;C++)p(w[C],b,C)===!0&&(I=!0);return I}return p(w,T,g)}function p(_,E,M){if(E[M]===void 0)return typeof _=="number"||typeof _=="boolean"?E[M]=_:ArrayBuffer.isView(_)?E[M]=_.slice():E[M]=_.clone(),!0;{let T=E[M];if(typeof _=="number"||typeof _=="boolean"){if(T!==_)return E[M]=_,!0}else{if(ArrayBuffer.isView(_))return!0;if(T.equals(_)===!1)return T.copy(_),!0}}return!1}function m(_){let E=_.uniforms,M=0,T=16;for(let g=0,b=E.length;g<b;g++){let I=Array.isArray(E[g])?E[g]:[E[g]];for(let C=0,U=I.length;C<U;C++){let F=I[C],L=Array.isArray(F.value)?F.value:[F.value],k=Array.isArray(E[g])||Array.isArray(F.value),z=M;for(let O=0,Y=L.length;O<Y;O++){let B=L[O],q=y(B,k),ae=M%T,Q=ae%q.boundary,Te=ae+Q;M+=Q,Te!==0&&T-Te<q.storage&&(M+=T-Te),O===0&&(z=M),M+=q.storage}let W=F.type==="int"?Int32Array:F.type==="uint"?Uint32Array:Float32Array;F.__data=new W((M-z)/Float32Array.BYTES_PER_ELEMENT),F.__offset=z}}let w=M%T;return w>0&&(M+=T-w),_.__size=M,_.__cache={},this}function y(_,E){let M={boundary:0,storage:0};return typeof _=="number"||typeof _=="boolean"?(M.boundary=4,M.storage=4):_.isVector2?(M.boundary=8,M.storage=8):_.isVector3||_.isColor?(M.boundary=16,M.storage=12):_.isVector4?(M.boundary=16,M.storage=16):_.isMatrix3?(M.boundary=16,M.storage=48):_.isMatrix4?(M.boundary=16,M.storage=64):_.isTexture?Ce("WebGLRenderer: Texture samplers can not be part of an uniforms group."):ArrayBuffer.isView(_)?(M.boundary=16,M.storage=_.byteLength):Ce("WebGLRenderer: Unsupported uniform value type.",_),E===!0&&(M.boundary=16,M.storage=Math.ceil(M.storage/16)*16),M}function x(_){let E=_.target;E.removeEventListener("dispose",x),i.deleteBuffer(s[E.id]),delete s[E.id],delete r[E.id]}function f(){for(let _ in s)i.deleteBuffer(s[_]);s={},r={}}return{bind:o,update:a,dispose:f}}var wS=new Uint16Array([12469,15057,12620,14925,13266,14620,13807,14376,14323,13990,14545,13625,14713,13328,14840,12882,14931,12528,14996,12233,15039,11829,15066,11525,15080,11295,15085,10976,15082,10705,15073,10495,13880,14564,13898,14542,13977,14430,14158,14124,14393,13732,14556,13410,14702,12996,14814,12596,14891,12291,14937,11834,14957,11489,14958,11194,14943,10803,14921,10506,14893,10278,14858,9960,14484,14039,14487,14025,14499,13941,14524,13740,14574,13468,14654,13106,14743,12678,14818,12344,14867,11893,14889,11509,14893,11180,14881,10751,14852,10428,14812,10128,14765,9754,14712,9466,14764,13480,14764,13475,14766,13440,14766,13347,14769,13070,14786,12713,14816,12387,14844,11957,14860,11549,14868,11215,14855,10751,14825,10403,14782,10044,14729,9651,14666,9352,14599,9029,14967,12835,14966,12831,14963,12804,14954,12723,14936,12564,14917,12347,14900,11958,14886,11569,14878,11247,14859,10765,14828,10401,14784,10011,14727,9600,14660,9289,14586,8893,14508,8533,15111,12234,15110,12234,15104,12216,15092,12156,15067,12010,15028,11776,14981,11500,14942,11205,14902,10752,14861,10393,14812,9991,14752,9570,14682,9252,14603,8808,14519,8445,14431,8145,15209,11449,15208,11451,15202,11451,15190,11438,15163,11384,15117,11274,15055,10979,14994,10648,14932,10343,14871,9936,14803,9532,14729,9218,14645,8742,14556,8381,14461,8020,14365,7603,15273,10603,15272,10607,15267,10619,15256,10631,15231,10614,15182,10535,15118,10389,15042,10167,14963,9787,14883,9447,14800,9115,14710,8665,14615,8318,14514,7911,14411,7507,14279,7198,15314,9675,15313,9683,15309,9712,15298,9759,15277,9797,15229,9773,15166,9668,15084,9487,14995,9274,14898,8910,14800,8539,14697,8234,14590,7790,14479,7409,14367,7067,14178,6621,15337,8619,15337,8631,15333,8677,15325,8769,15305,8871,15264,8940,15202,8909,15119,8775,15022,8565,14916,8328,14804,8009,14688,7614,14569,7287,14448,6888,14321,6483,14088,6171,15350,7402,15350,7419,15347,7480,15340,7613,15322,7804,15287,7973,15229,8057,15148,8012,15046,7846,14933,7611,14810,7357,14682,7069,14552,6656,14421,6316,14251,5948,14007,5528,15356,5942,15356,5977,15353,6119,15348,6294,15332,6551,15302,6824,15249,7044,15171,7122,15070,7050,14949,6861,14818,6611,14679,6349,14538,6067,14398,5651,14189,5311,13935,4958,15359,4123,15359,4153,15356,4296,15353,4646,15338,5160,15311,5508,15263,5829,15188,6042,15088,6094,14966,6001,14826,5796,14678,5543,14527,5287,14377,4985,14133,4586,13869,4257,15360,1563,15360,1642,15358,2076,15354,2636,15341,3350,15317,4019,15273,4429,15203,4732,15105,4911,14981,4932,14836,4818,14679,4621,14517,4386,14359,4156,14083,3795,13808,3437,15360,122,15360,137,15358,285,15355,636,15344,1274,15322,2177,15281,2765,15215,3223,15120,3451,14995,3569,14846,3567,14681,3466,14511,3305,14344,3121,14037,2800,13753,2467,15360,0,15360,1,15359,21,15355,89,15346,253,15325,479,15287,796,15225,1148,15133,1492,15008,1749,14856,1882,14685,1886,14506,1783,14324,1608,13996,1398,13702,1183]),ti=null;function ES(){return ti===null&&(ti=new Da(wS,16,16,Vi,kn),ti.name="DFG_LUT",ti.minFilter=Kt,ti.magFilter=Kt,ti.wrapS=qn,ti.wrapT=qn,ti.generateMipmaps=!1,ti.needsUpdate=!0),ti}var Gl=class{constructor(e={}){let{canvas:t=Wf(),context:n=null,depth:s=!0,stencil:r=!1,alpha:o=!1,antialias:a=!1,premultipliedAlpha:l=!0,preserveDrawingBuffer:c=!1,powerPreference:h="default",failIfMajorPerformanceCaveat:d=!1,reversedDepthBuffer:u=!1,outputBufferType:p=dn}=e;this.isWebGLRenderer=!0;let m;if(n!==null){if(typeof WebGLRenderingContext<"u"&&n instanceof WebGLRenderingContext)throw new Error("THREE.WebGLRenderer: WebGL 1 is not supported since r163.");m=n.getContextAttributes().alpha}else m=o;let y=p,x=new Set([rl,sl,il]),f=new Set([dn,Bn,$s,cs,tl,nl]),_=new Uint32Array(4),E=new Int32Array(4),M={textures:[],min:[],max:[],resolution:[],intensity:[]},T=null,w=null,g=[],b=[],I=null;this.domElement=t,this.debug={checkShaderErrors:!0,diagnostics:{keywords:!1},onShaderError:null},this.autoClear=!0,this.autoClearColor=!0,this.autoClearDepth=!0,this.autoClearStencil=!0,this.sortObjects=!0,this.clippingPlanes=[],this.localClippingEnabled=!1,this.toneMapping=Qn,this.toneMappingExposure=1,this.transmissionResolutionScale=1;let C=this,U=!1,F=null,L=null,k=null,z=null;this._outputColorSpace=Zt;let W=0,O=0,Y=null,B=-1,q=null,ae=new tt,Q=new tt,Te=null,$=new Ge(0),se=0,xe=t.width,Re=t.height,ge=1,Be=null,bt=null,Pe=new tt(0,0,xe,Re),st=new tt(0,0,xe,Re),ut=!1,Ze=new ss,Dt=new Na,_t=!1,pn=!1,dt=new Ye,Tn=new R,Nt=new tt,rn={background:null,fog:null,environment:null,overrideMaterial:null,isScene:!0},mn=!1;function gn(){return Y===null?ge:1}let N=n;function xn(S,D){return t.getContext(S,D)}let ft,pt,le,Et,Ie,Fe,A,v,V,ee,K,re,ce,j,J,oe,be,P,Z,te,ie,fe,pe;try{let S={alpha:!0,depth:s,stencil:r,antialias:a,premultipliedAlpha:l,preserveDrawingBuffer:c,powerPreference:h,failIfMajorPerformanceCaveat:d};if("setAttribute"in t&&t.setAttribute("data-engine",`three.js r${"188"}`),t.addEventListener("webglcontextlost",ke,!1),t.addEventListener("webglcontextrestored",Ee,!1),t.addEventListener("webglcontextcreationerror",me,!1),N===null){let D="webgl2";if(N=xn(D,S),N===null)throw xn(D)?new Error("THREE.WebGLRenderer: Error creating WebGL context with your selected attributes."):new Error("THREE.WebGLRenderer: Error creating WebGL context.")}Le()}catch(S){throw t.removeEventListener("webglcontextlost",ke,!1),t.removeEventListener("webglcontextrestored",Ee,!1),t.removeEventListener("webglcontextcreationerror",me,!1),De("WebGLRenderer: "+S.message),S}function Le(){ft=new Fv(N),ft.init(),ie=new yS(N,ft),pt=new Ev(N,ft,e,ie),le=new gS(N,ft),pt.reversedDepthBuffer&&u&&le.buffers.depth.setReversed(!0),L=N.createFramebuffer(),k=N.createFramebuffer(),z=N.createFramebuffer(),Et=new kv(N),Ie=new nS,Fe=new xS(N,ft,le,Ie,pt,ie,Et),A=new Uv(C),v=new Bx(N),fe=new Mv(N,v),V=new Ov(N,v,Et,fe),ee=new Vv(N,V,v,fe,Et),P=new zv(N,pt,Fe),J=new Av(Ie),K=new tS(C,A,ft,pt,fe,J),re=new SS(C,Ie),ce=new sS,j=new hS(ft),be=new Sv(C,A,le,ee,m,l),oe=new mS(C,ee,pt),pe=new MS(N,Et,pt,le),Z=new wv(N,ft,Et),te=new Bv(N,ft,Et),Et.programs=K.programs,C.capabilities=pt,C.extensions=ft,C.properties=Ie,C.renderLists=ce,C.shadowMap=oe,C.state=le,C.info=Et}y!==dn&&(I=new Hv(y,t.width,t.height,a,s,r));let ne=new _u(C,N);this.xr=ne,this.getContext=function(){return N},this.getContextAttributes=function(){return N.getContextAttributes()},this.forceContextLoss=function(){let S=ft.get("WEBGL_lose_context");S&&S.loseContext()},this.forceContextRestore=function(){let S=ft.get("WEBGL_lose_context");S&&S.restoreContext()},this.getPixelRatio=function(){return ge},this.setPixelRatio=function(S){S===void 0||S===ge||(ge=S,this.setSize(xe,Re,!1))},this.getSize=function(S){return S.set(xe,Re)},this.setSize=function(S,D,X=!0){if(ne.isPresenting){Ce("WebGLRenderer: Can't change size while VR device is presenting.");return}xe=S,Re=D,t.width=Math.floor(S*ge),t.height=Math.floor(D*ge),X===!0&&(t.style.width=S+"px",t.style.height=D+"px"),I!==null&&I.setSize(t.width,t.height),this.setViewport(0,0,S,D)},this.getDrawingBufferSize=function(S){return S.set(xe*ge,Re*ge).floor()},this.setDrawingBufferSize=function(S,D,X){xe=S,Re=D,ge=X,t.width=Math.floor(S*X),t.height=Math.floor(D*X),I!==null&&I.setSize(t.width,t.height),this.setViewport(0,0,S,D)},this.setEffects=function(S){if(y===dn){De("WebGLRenderer: setEffects() requires outputBufferType set to HalfFloatType or FloatType.");return}if(S){for(let D=0;D<S.length;D++)if(S[D].isOutputPass===!0){Ce("WebGLRenderer: OutputPass is not needed in setEffects(). Tone mapping and color space conversion are applied automatically.");break}}I.setEffects(S||[])},this.getCurrentViewport=function(S){return S.copy(ae)},this.getViewport=function(S){return S.copy(Pe)},this.setViewport=function(S,D,X,G){S.isVector4?Pe.set(S.x,S.y,S.z,S.w):Pe.set(S,D,X,G),le.viewport(ae.copy(Pe).multiplyScalar(gn()).round())},this.getScissor=function(S){return S.copy(st)},this.setScissor=function(S,D,X,G){S.isVector4?st.set(S.x,S.y,S.z,S.w):st.set(S,D,X,G),le.scissor(Q.copy(st).multiplyScalar(gn()).round())},this.getScissorTest=function(){return ut},this.setScissorTest=function(S){le.setScissorTest(ut=S)},this.setOpaqueSort=function(S){Be=S},this.setTransparentSort=function(S){bt=S},this.getClearColor=function(S){return S.copy(be.getClearColor())},this.setClearColor=function(){be.setClearColor(...arguments)},this.getClearAlpha=function(){return be.getClearAlpha()},this.setClearAlpha=function(){be.setClearAlpha(...arguments)},this.clear=function(S=!0,D=!0,X=!0){let G=0;if(S){let H=!1;if(Y!==null){let he=Y.texture.format;H=x.has(he)}if(H){let he=Y.texture.type,Se=f.has(he),ue=be.getClearColor(),ye=be.getClearAlpha(),Ae=ue.r,Ne=ue.g,je=ue.b;Se?(_[0]=Ae,_[1]=Ne,_[2]=je,_[3]=ye,N.clearBufferuiv(N.COLOR,0,_)):(E[0]=Ae,E[1]=Ne,E[2]=je,E[3]=ye,N.clearBufferiv(N.COLOR,0,E))}else G|=N.COLOR_BUFFER_BIT}D&&(G|=N.DEPTH_BUFFER_BIT,this.state.buffers.depth.setMask(!0)),X&&(G|=N.STENCIL_BUFFER_BIT,this.state.buffers.stencil.setMask(4294967295)),G!==0&&N.clear(G)},this.clearColor=function(){this.clear(!0,!1,!1)},this.clearDepth=function(){this.clear(!1,!0,!1)},this.clearStencil=function(){this.clear(!1,!1,!0)},this.setNodesHandler=function(S){S.setRenderer(this),F=S},this.dispose=function(){t.removeEventListener("webglcontextlost",ke,!1),t.removeEventListener("webglcontextrestored",Ee,!1),t.removeEventListener("webglcontextcreationerror",me,!1),I!==null&&I.dispose(),be.dispose(),ce.dispose(),j.dispose(),Fe.dispose(),Ie.dispose(),A.dispose(),ee.dispose(),V.dispose(),fe.dispose(),pe.dispose(),K.dispose(),ne.dispose(),ne.removeEventListener("sessionstart",Xu),ne.removeEventListener("sessionend",Yu),$i.stop()};function ke(S){S.preventDefault(),Pr("WebGLRenderer: Context Lost."),U=!0}function Ee(){Pr("WebGLRenderer: Context Restored."),U=!1;let S=Et.autoReset,D=oe.enabled,X=oe.autoUpdate,G=oe.needsUpdate,H=oe.type;Le(),Et.autoReset=S,oe.enabled=D,oe.autoUpdate=X,oe.needsUpdate=G,oe.type=H}function me(S){De("WebGLRenderer: A WebGL context could not be created. Reason: ",S.statusMessage)}function ze(S){let D=S.target;D.removeEventListener("dispose",ze),St(D)}function St(S){Rn(S),Ie.remove(S)}function Rn(S){let D=Ie.get(S).programs;D!==void 0&&(D.forEach(function(X){K.releaseProgram(X)}),(S.isShaderMaterial||S.isNodeMaterial)&&K.releaseShaderCache(S))}this.renderBufferDirect=function(S,D,X,G,H,he){D===null&&(D=rn);let Se=H.isMesh&&H.matrixWorld.determinantAffine()<0,ue=Om(S,D,X,G,H);le.setMaterial(G,Se);let ye=X.index,Ae=1;if(G.wireframe===!0){if(ye=V.getWireframeAttribute(X),ye===void 0)return;Ae=2}let Ne=X.drawRange,je=X.attributes.position,we=Ne.start*Ae,Xe=(Ne.start+Ne.count)*Ae;he!==null&&(we=Math.max(we,he.start*Ae),Xe=Math.min(Xe,(he.start+he.count)*Ae)),ye!==null?(we=Math.max(we,0),Xe=Math.min(Xe,ye.count)):je!=null&&(we=Math.max(we,0),Xe=Math.min(Xe,je.count));let vt=Xe-we;if(vt<0||vt===1/0)return;fe.setup(H,G,ue,X,ye);let at,rt=Z;if(ye!==null&&(at=v.get(ye),rt=te,rt.setIndex(at)),H.isMesh)G.wireframe===!0?(le.setLineWidth(G.wireframeLinewidth*gn()),rt.setMode(N.LINES)):rt.setMode(N.TRIANGLES);else if(H.isLine){let Vt=G.linewidth;Vt===void 0&&(Vt=1),le.setLineWidth(Vt*gn()),H.isLineSegments?rt.setMode(N.LINES):H.isLineLoop?rt.setMode(N.LINE_LOOP):rt.setMode(N.LINE_STRIP)}else H.isPoints?rt.setMode(N.POINTS):H.isSprite&&rt.setMode(N.TRIANGLES);if(H.isBatchedMesh)if(ft.get("WEBGL_multi_draw"))rt.renderMultiDraw(H._multiDrawStarts,H._multiDrawCounts,H._multiDrawCount);else{let Vt=H._multiDrawStarts,Me=H._multiDrawCounts,qt=H._multiDrawCount,et=ye?v.get(ye).bytesPerElement:1,Zi=Ie.get(G).currentProgram.getUniforms();for(let Gt=0;Gt<qt;Gt++)Zi.setValue(N,"_gl_DrawID",Gt),rt.render(Vt[Gt]/et,Me[Gt])}else if(H.isInstancedMesh)rt.renderInstances(we,vt,H.count);else if(X.isInstancedBufferGeometry){let Vt=X._maxInstanceCount!==void 0?X._maxInstanceCount:1/0,Me=Math.min(X.instanceCount,Vt);rt.renderInstances(we,vt,Me)}else rt.render(we,vt)};function Wu(S,D,X,G){F!==null&&S.isNodeMaterial&&F.setObject(G,S),_t===!0&&J.setState(S,X,!1),S.transparent===!0&&S.side===Tt&&S.forceSinglePass===!1?(S.side=Ot,S.needsUpdate=!0,ar(S,D,G),S.side=Kn,S.needsUpdate=!0,ar(S,D,G),S.side=Tt):ar(S,D,G)}this.compile=function(S,D,X=null){X===null&&(X=S),F!==null&&F.renderStart(S,D,X),w=j.get(X),w.init(D),b.push(w),X.traverseVisible(function(H){H.isLight&&H.layers.test(D.layers)&&(w.pushLight(H),H.castShadow&&w.pushShadow(H))}),S!==X&&S.traverseVisible(function(H){H.isLight&&H.layers.test(D.layers)&&(w.pushLight(H),H.castShadow&&w.pushShadow(H))}),w.setupLights(),F!==null&&F.updateLights(w.state.lightsArray),pn=this.localClippingEnabled,_t=J.init(this.clippingPlanes,pn),_t===!0&&J.setGlobalState(this.clippingPlanes,D),F!==null&&oe.render(w.state.shadowsArray,X,D);let G=new Set;return S.traverse(function(H){if(!(H.isMesh||H.isPoints||H.isLine||H.isSprite))return;let he=H.material;if(he)if(Array.isArray(he))for(let Se=0;Se<he.length;Se++){let ue=he[Se];Wu(ue,X,D,H),G.add(ue)}else Wu(he,X,D,H),G.add(he)}),w=b.pop(),F!==null&&F.renderEnd(),G},this.compileAsync=function(S,D,X=null){let G=this.compile(S,D,X);return new Promise(H=>{function he(){if(G.forEach(function(Se){let ye=Ie.get(Se).currentProgram;(ye===void 0||ye.isReady())&&G.delete(Se)}),G.size===0){H(S);return}setTimeout(he,10)}ft.get("KHR_parallel_shader_compile")!==null?he():setTimeout(he,10)})};let Ac=null;function Um(S){Ac&&Ac(S)}function Xu(){$i.stop()}function Yu(){$i.start()}let $i=new Sp;$i.setAnimationLoop(Um),typeof self<"u"&&$i.setContext(self),this.setAnimationLoop=function(S){Ac=S,ne.setAnimationLoop(S),S===null?$i.stop():$i.start()},ne.addEventListener("sessionstart",Xu),ne.addEventListener("sessionend",Yu),this.render=function(S,D){if(D!==void 0&&D.isCamera!==!0){De("WebGLRenderer.render: camera is not an instance of THREE.Camera.");return}if(U===!0)return;F!==null&&F.renderStart(S,D);let X=ne.enabled===!0&&ne.isPresenting===!0,G=I!==null&&(Y===null||X)&&I.begin(C,Y);if(S.matrixWorldAutoUpdate===!0&&S.updateMatrixWorld(),D.parent===null&&D.matrixWorldAutoUpdate===!0&&D.updateMatrixWorld(),ne.enabled===!0&&ne.isPresenting===!0&&(I===null||I.isCompositing()===!1)&&(ne.cameraAutoUpdate===!0&&ne.updateCamera(D),D=ne.getCamera()),S.isScene===!0&&S.onBeforeRender(C,S,D,Y),w=j.get(S,b.length),w.init(D),w.state.textureUnits=Fe.getTextureUnits(),b.push(w),dt.multiplyMatrices(D.projectionMatrix,D.matrixWorldInverse),D.isArrayCamera?Dt.setFromArrayCamera(D):Ze.setFromProjectionMatrix(dt,Mn,D.reversedDepth),pn=this.localClippingEnabled,_t=J.init(this.clippingPlanes,pn),T=ce.get(S,g.length),T.init(),g.push(T),this.info.render.frame++,ne.enabled===!0&&ne.isPresenting===!0){let Se=C.xr.getDepthSensingMesh();Se!==null&&Tc(Se,D,-1/0,C.sortObjects)}Tc(S,D,0,C.sortObjects),T.finish(),F!==null&&F.updateLights(w.state.lightsArray),C.sortObjects===!0&&T.sort(Be,bt),mn=ne.enabled===!1||ne.isPresenting===!1||ne.hasDepthSensing()===!1,mn&&be.addToRenderList(T,S),this.info.autoReset===!0&&this.info.reset(),_t===!0&&J.beginShadows();let H=w.state.shadowsArray;if(oe.render(H,S,D),_t===!0&&J.endShadows(),(G&&I.hasRenderPass())===!1){let Se=T.opaque,ue=T.transmissive;if(w.setupLights(),D.isArrayCamera){let ye=D.cameras;if(ue.length>0)for(let Ae=0,Ne=ye.length;Ae<Ne;Ae++){let je=ye[Ae];$u(Se,ue,S,je)}mn&&be.render(S);for(let Ae=0,Ne=ye.length;Ae<Ne;Ae++){let je=ye[Ae];qu(T,S,je,je.viewport)}}else ue.length>0&&$u(Se,ue,S,D),mn&&be.render(S),qu(T,S,D)}Y!==null&&O===0&&(Fe.updateMultisampleRenderTarget(Y),Fe.updateRenderTargetMipmap(Y)),G&&I.end(C),S.isScene===!0&&S.onAfterRender(C,S,D),fe.resetDefaultState(),B=-1,q=null,b.pop(),b.length>0?(w=b[b.length-1],Fe.setTextureUnits(w.state.textureUnits),_t===!0&&J.setGlobalState(C.clippingPlanes,w.state.camera)):w=null,g.pop(),g.length>0?T=g[g.length-1]:T=null,F!==null&&F.renderEnd()};function Tc(S,D,X,G){if(S.visible===!1)return;if(S.layers.test(D.layers)){if(S.isGroup)X=S.renderOrder;else if(S.isLOD)S.autoUpdate===!0&&S.update(D);else if(S.isLight)w.pushLight(S),S.castShadow&&w.pushShadow(S);else if(S.isSprite){let Se=D.isArrayCamera?Dt:Ze;if(!S.frustumCulled||S.intersectsFrustum(Se)){G&&Nt.setFromMatrixPosition(S.matrixWorld).applyMatrix4(dt);let ue=ee.update(S),ye=S.material;ye.visible&&T.push(S,ue,ye,X,Nt.z,null,D)}}else if(S.isMesh||S.isLine||S.isPoints){let Se=D.isArrayCamera?Dt:Ze;if(!S.frustumCulled||S.intersectsFrustum(Se)){let ue=ee.update(S),ye=S.material;if(G&&(S.boundingSphere!==void 0?(S.boundingSphere===null&&S.computeBoundingSphere(),Nt.copy(S.boundingSphere.center)):(ue.boundingSphere===null&&ue.computeBoundingSphere(),Nt.copy(ue.boundingSphere.center)),Nt.applyMatrix4(S.matrixWorld).applyMatrix4(dt)),Array.isArray(ye)){let Ae=ue.groups;for(let Ne=0,je=Ae.length;Ne<je;Ne++){let we=Ae[Ne],Xe=ye[we.materialIndex];Xe&&Xe.visible&&T.push(S,ue,Xe,X,Nt.z,we,D)}}else ye.visible&&T.push(S,ue,ye,X,Nt.z,null,D)}}}let he=S.children;for(let Se=0,ue=he.length;Se<ue;Se++)Tc(he[Se],D,X,G)}function qu(S,D,X,G){let{opaque:H,transmissive:he,transparent:Se}=S;w.setupLightsView(X),_t===!0&&J.setGlobalState(C.clippingPlanes,X),G&&le.viewport(ae.copy(G)),H.length>0&&So(H,D,X),he.length>0&&So(he,D,X),Se.length>0&&So(Se,D,X),le.buffers.depth.setTest(!0),le.buffers.depth.setMask(!0),le.buffers.color.setMask(!0),le.setPolygonOffset(!1)}function $u(S,D,X,G){if((X.isScene===!0?X.overrideMaterial:null)!==null)return;if(w.state.transmissionRenderTarget[G.id]===void 0){let we=ft.has("EXT_color_buffer_half_float")||ft.has("EXT_color_buffer_float");w.state.transmissionRenderTarget[G.id]=new cn(1,1,{generateMipmaps:!0,type:we?kn:dn,minFilter:ls,samples:Math.max(4,pt.samples),stencilBuffer:r,resolveDepthBuffer:!1,resolveStencilBuffer:!1,storeMultisampledDepthBuffer:!1,storeMultisampledStencilBuffer:!1,colorSpace:Je.workingColorSpace})}let he=w.state.transmissionRenderTarget[G.id],Se=G.viewport||ae;he.setSize(Se.z*C.transmissionResolutionScale,Se.w*C.transmissionResolutionScale);let ue=C.getRenderTarget(),ye=C.getActiveCubeFace(),Ae=C.getActiveMipmapLevel();C.setRenderTarget(he),C.getClearColor($),se=C.getClearAlpha(),se<1&&C.setClearColor(16777215,.5),C.clear(),mn&&be.render(X);let Ne=C.toneMapping;C.toneMapping=Qn;let je=G.viewport;if(G.viewport!==void 0&&(G.viewport=void 0),w.setupLightsView(G),_t===!0&&J.setGlobalState(C.clippingPlanes,G),So(S,X,G),Fe.updateMultisampleRenderTarget(he),Fe.updateRenderTargetMipmap(he),ft.has("WEBGL_multisampled_render_to_texture")===!1){let we=!1;for(let Xe=0,vt=D.length;Xe<vt;Xe++){let at=D[Xe],{object:rt,geometry:Vt,material:Me,group:qt}=at;if(Me.side===Tt&&rt.layers.test(G.layers)){let et=Me.side;Me.side=Ot,Me.needsUpdate=!0,Zu(rt,X,G,Vt,Me,qt),Me.side=et,Me.needsUpdate=!0,we=!0}}we===!0&&(Fe.updateMultisampleRenderTarget(he),Fe.updateRenderTargetMipmap(he))}C.setRenderTarget(ue,ye,Ae),C.setClearColor($,se),je!==void 0&&(G.viewport=je),C.toneMapping=Ne}function So(S,D,X){let G=D.isScene===!0?D.overrideMaterial:null;for(let H=0,he=S.length;H<he;H++){let Se=S[H],{object:ue,geometry:ye,group:Ae}=Se,Ne=Se.material;Ne.allowOverride===!0&&G!==null&&(Ne=G),ue.layers.test(X.layers)&&Zu(ue,D,X,ye,Ne,Ae)}}function Zu(S,D,X,G,H,he){F!==null&&H.isNodeMaterial&&F.setObject(S,H),S.onBeforeRender(C,D,X,G,H,he),S.modelViewMatrix.multiplyMatrices(X.matrixWorldInverse,S.matrixWorld),S.normalMatrix.getNormalMatrix(S.modelViewMatrix),H.onBeforeRender(C,D,X,G,S,he),H.transparent===!0&&H.side===Tt&&H.forceSinglePass===!1?(H.side=Ot,H.needsUpdate=!0,C.renderBufferDirect(X,D,G,H,S,he),H.side=Kn,H.needsUpdate=!0,C.renderBufferDirect(X,D,G,H,S,he),H.side=Tt):C.renderBufferDirect(X,D,G,H,S,he),S.onAfterRender(C,D,X,G,H,he)}function ju(S){let D=0;for(let X of S)X.texture!==null&&D++;return D}function ar(S,D,X){D.isScene!==!0&&(D=rn);let G=Ie.get(S),H=w.state.lights,he=w.state.shadowsArray,Se=H.state.version,ue=K.getParameters(S,H.state,he,D,X,w.state.lightProbeGridArray),ye=K.getProgramCacheKey(ue),Ae=G.programs;G.environment=S.isMeshStandardMaterial||S.isMeshLambertMaterial||S.isMeshPhongMaterial?D.environment:null,G.fog=D.fog;let Ne=S.isMeshStandardMaterial||S.isMeshLambertMaterial&&!S.envMap||S.isMeshPhongMaterial&&!S.envMap;G.envMap=A.get(S.envMap||G.environment,Ne),G.envMapRotation=G.environment!==null&&S.envMap===null?D.environmentRotation:S.envMapRotation,Ae===void 0&&(S.addEventListener("dispose",ze),Ae=new Map,G.programs=Ae,G.programVariants=new Map);let je=Ae.get(ye);if(je!==void 0){if(G.currentProgram===je&&G.lightsStateVersion===Se)return Ku(S,ue),je}else ue.uniforms=K.getUniforms(S),F!==null&&S.isNodeMaterial&&F.build(S,X,ue),S.onBeforeCompile(ue,C),je=K.acquireProgram(ue,ye),Ae.set(ye,je),G.uniforms=ue.uniforms;let we=G.uniforms;return(!S.isShaderMaterial&&!S.isRawShaderMaterial||S.clipping===!0)&&(we.clippingPlanes=J.uniform),Ku(S,ue),G.needsLights=km(S),G.lightsStateVersion=Se,G.needsLights&&(we.ambientLightColor.value=H.state.ambient,we.sunLights.value=H.state.sun,we.sunLightShadows.value=H.state.sunShadow,we.directionalLights.value=H.state.directional,we.directionalLightShadows.value=H.state.directionalShadow,we.spotLights.value=H.state.spot,we.spotLightShadows.value=H.state.spotShadow,we.rectAreaLights.value=H.state.rectArea,we.ltc_1.value=H.state.rectAreaLTC1,we.ltc_2.value=H.state.rectAreaLTC2,we.pointLights.value=H.state.point,we.pointLightShadows.value=H.state.pointShadow,we.hemisphereLights.value=H.state.hemi,we.sunShadowMatrix.value=H.state.sunShadowMatrix,we.sunShadowCascade.value=H.state.sunShadowCascade,we.directionalShadowMatrix.value=H.state.directionalShadowMatrix,we.spotLightMatrix.value=H.state.spotLightMatrix,we.spotLightMap.value=H.state.spotLightMap,we.pointShadowMatrix.value=H.state.pointShadowMatrix),G.numLightProbeGrids=ju(w.state.lightProbeGridArray),G.currentProgram=je,G.uniformsList=null,je}function Fm(S,D,X,G,H){let he=Ie.get(S),Se=he.currentProgram.id+","+G+","+H,ue=he.programVariants.get(Se);return ue===void 0?(ue=ar(S,D,X),he.programVariants.set(Se,ue)):(he.currentProgram=ue,he.uniformsList=null,he.outputColorSpace=G,he.toneMapping=H),ue}function Ju(S){if(S.uniformsList===null){let D=S.currentProgram.getUniforms();S.uniformsList=Zs.seqWithValue(D.seq,S.uniforms)}return S.uniformsList}function Ku(S,D){let X=Ie.get(S);X.outputColorSpace=D.outputColorSpace,X.batching=D.batching,X.batchingColor=D.batchingColor,X.instancing=D.instancing,X.instancingColor=D.instancingColor,X.instancingMorph=D.instancingMorph,X.skinning=D.skinning,X.morphTargets=D.morphTargets,X.morphNormals=D.morphNormals,X.morphColors=D.morphColors,X.morphTargetsCount=D.morphTargetsCount,X.numClippingPlanes=D.numClippingPlanes,X.numIntersection=D.numClipIntersection,X.vertexAlphas=D.vertexAlphas,X.vertexTangents=D.vertexTangents,X.toneMapping=D.toneMapping}function Om(S,D,X,G,H){D.isScene!==!0&&(D=rn),Fe.resetTextureUnits();let he=D.fog,Se=G.isMeshStandardMaterial||G.isMeshLambertMaterial||G.isMeshPhongMaterial?D.environment:null,ue=Y===null?C.outputColorSpace:Y.isXRRenderTarget===!0?Y.texture.colorSpace:Je.workingColorSpace,ye=G.isMeshStandardMaterial||G.isMeshLambertMaterial&&!G.envMap||G.isMeshPhongMaterial&&!G.envMap,Ae=A.get(G.envMap||Se,ye),Ne=G.vertexColors===!0&&!!X.attributes.color&&X.attributes.color.itemSize===4,je=!!X.attributes.tangent&&(!!G.normalMap||G.anisotropy>0),we=!!X.morphAttributes.position,Xe=!!X.morphAttributes.normal,vt=!!X.morphAttributes.color,at=Qn;G.toneMapped&&(Y===null||Y.isXRRenderTarget===!0)&&(at=C.toneMapping);let rt=X.morphAttributes.position||X.morphAttributes.normal||X.morphAttributes.color,Vt=rt!==void 0?rt.length:0,Me=Ie.get(G),qt=w.state.lights;if(_t===!0&&(pn===!0||S!==q)){let ct=S===q&&G.id===B;J.setState(G,S,ct)}let et=!1,Zi=!1;G.version===Me.__version?Me.needsLights&&Me.lightsStateVersion!==qt.state.version||H.isBatchedMesh&&Me.batching===!1||!H.isBatchedMesh&&Me.batching===!0||H.isBatchedMesh&&Me.batchingColor===!0&&H._colorsTexture===null||H.isBatchedMesh&&Me.batchingColor===!1&&H._colorsTexture!==null||H.isInstancedMesh&&Me.instancing===!1||!H.isInstancedMesh&&Me.instancing===!0||H.isSkinnedMesh&&Me.skinning===!1||!H.isSkinnedMesh&&Me.skinning===!0||H.isInstancedMesh&&Me.instancingColor===!0&&H.instanceColor===null||H.isInstancedMesh&&Me.instancingColor===!1&&H.instanceColor!==null||H.isInstancedMesh&&Me.instancingMorph===!0&&H.morphTexture===null||H.isInstancedMesh&&Me.instancingMorph===!1&&H.morphTexture!==null||Me.envMap!==Ae||G.fog===!0&&Me.fog!==he||Me.numClippingPlanes!==void 0&&(Me.numClippingPlanes!==J.numPlanes||Me.numIntersection!==J.numIntersection)||Me.vertexAlphas!==Ne||Me.vertexTangents!==je||Me.morphTargets!==we||Me.morphNormals!==Xe||Me.morphColors!==vt||Me.morphTargetsCount!==Vt||Me.numLightProbeGrids!==ju(w.state.lightProbeGridArray)?et=!0:(Me.outputColorSpace!==ue||Me.toneMapping!==at)&&(Zi=!0):(et=!0,Me.__version=G.version);let Gt=Me.currentProgram;(et===!0||Zi===!0)&&(Gt=Zi===!0?Fm(G,D,H,ue,at):ar(G,D,H),F&&G.isNodeMaterial&&F.onUpdateProgram(G,Gt,Me));let Mo=!1,Si=!1,ji=!1,Ke=Gt.getUniforms(),It=Me.uniforms;if(le.useProgram(Gt.program)&&(Mo=!0,Si=!0,ji=!0),G.id!==B&&(B=G.id,Si=!0),Mo||q!==S){le.buffers.depth.getReversed()&&S.reversedDepth!==!0&&(S._reversedDepth=!0,S.updateProjectionMatrix()),Ke.setValue(N,"projectionMatrix",S.projectionMatrix),Ke.setValue(N,"viewMatrix",S.matrixWorldInverse);let At=Ke.map.cameraPosition;At!==void 0&&At.setValue(N,Tn.setFromMatrixPosition(S.matrixWorld)),pt.logarithmicDepthBuffer&&Ke.setValue(N,"logDepthBufFC",2/(Math.log(S.far+1)/Math.LN2)),(G.isMeshPhongMaterial||G.isMeshToonMaterial||G.isMeshLambertMaterial||G.isMeshBasicMaterial||G.isMeshStandardMaterial||G.isShaderMaterial)&&Ke.setValue(N,"isOrthographic",S.isOrthographicCamera===!0),q!==S&&(q=S,Si=!0,ji=!0)}if(Me.needsLights&&(qt.state.sunShadowMap.length>0&&Ke.setValue(N,"sunShadowMap",qt.state.sunShadowMap,Fe),qt.state.directionalShadowMap.length>0&&Ke.setValue(N,"directionalShadowMap",qt.state.directionalShadowMap,Fe),qt.state.spotShadowMap.length>0&&Ke.setValue(N,"spotShadowMap",qt.state.spotShadowMap,Fe),qt.state.pointShadowMap.length>0&&Ke.setValue(N,"pointShadowMap",qt.state.pointShadowMap,Fe)),H.isSkinnedMesh){Ke.setOptional(N,H,"bindMatrix"),Ke.setOptional(N,H,"bindMatrixInverse");let ct=H.skeleton;ct&&(ct.boneTexture===null&&ct.computeBoneTexture(),Ke.setValue(N,"boneTexture",ct.boneTexture,Fe))}H.isBatchedMesh&&(Ke.setOptional(N,H,"batchingTexture"),Ke.setValue(N,"batchingTexture",H._matricesTexture,Fe),Ke.setOptional(N,H,"batchingIdTexture"),Ke.setValue(N,"batchingIdTexture",H._indirectTexture,Fe),Ke.setOptional(N,H,"batchingColorTexture"),H._colorsTexture!==null&&Ke.setValue(N,"batchingColorTexture",H._colorsTexture,Fe));let Cn=X.morphAttributes;if((Cn.position!==void 0||Cn.normal!==void 0||Cn.color!==void 0)&&P.update(H,X,Gt),(Si||Me.receiveShadow!==H.receiveShadow)&&(Me.receiveShadow=H.receiveShadow,Ke.setValue(N,"receiveShadow",H.receiveShadow)),(G.isMeshStandardMaterial||G.isMeshLambertMaterial||G.isMeshPhongMaterial)&&G.envMap===null&&D.environment!==null&&(It.envMapIntensity.value=D.environmentIntensity),It.dfgLUT!==void 0&&(It.dfgLUT.value=ES()),Si){if(Ke.setValue(N,"toneMappingExposure",C.toneMappingExposure),Me.needsLights&&Bm(It,ji),he&&G.fog===!0&&re.refreshFogUniforms(It,he),re.refreshMaterialUniforms(It,G,ge,Re,w.state.transmissionRenderTarget[S.id]),Me.needsLights&&Me.numLightProbeGrids>0){let ct=M,At=0;for(let Gn of w.state.lightProbeGridArray)Gn.texture!==null&&(ct.textures[At]=Gn.texture,ct.min[At]=Gn.boundingBox.min,ct.max[At]=Gn.boundingBox.max,ct.resolution[At]=Gn.resolution,ct.intensity[At]=Gn.intensity,At++);for(let Gn in ct)ct[Gn].length=At;It.probesSH.value=ct.textures,It.probesMin.value=ct.min,It.probesMax.value=ct.max,It.probesResolution.value=ct.resolution,It.probesIntensity.value=ct.intensity}Zs.upload(N,Ju(Me),It,Fe)}if(G.isShaderMaterial&&G.uniformsNeedUpdate===!0&&(Zs.upload(N,Ju(Me),It,Fe),G.uniformsNeedUpdate=!1),G.isSpriteMaterial&&Ke.setValue(N,"center",H.center),Ke.setValue(N,"modelViewMatrix",H.modelViewMatrix),Ke.setValue(N,"normalMatrix",H.normalMatrix),Ke.setValue(N,"modelMatrix",H.matrixWorld),G.uniformsGroups!==void 0){let ct=G.uniformsGroups;for(let At=0,Gn=ct.length;At<Gn;At++){let ed=ct[At];pe.update(ed,Gt),pe.bind(ed,Gt)}}return Gt}function Bm(S,D){S.ambientLightColor.needsUpdate=D,S.sunLights.needsUpdate=D,S.sunLightShadows.needsUpdate=D,S.directionalLights.needsUpdate=D,S.directionalLightShadows.needsUpdate=D,S.pointLights.needsUpdate=D,S.pointLightShadows.needsUpdate=D,S.spotLights.needsUpdate=D,S.spotLightShadows.needsUpdate=D,S.rectAreaLights.needsUpdate=D,S.hemisphereLights.needsUpdate=D}function km(S){return S.isMeshLambertMaterial||S.isMeshToonMaterial||S.isMeshPhongMaterial||S.isMeshStandardMaterial||S.isShadowMaterial||S.isShaderMaterial&&S.lights===!0}this.getActiveCubeFace=function(){return W},this.getActiveMipmapLevel=function(){return O},this.getRenderTarget=function(){return Y},this.setRenderTargetTextures=function(S,D,X){let G=Ie.get(S);G.__autoAllocateDepthBuffer=S.resolveDepthBuffer===!1,G.__autoAllocateDepthBuffer===!1&&(G.__useRenderToTexture=!1),Ie.get(S.texture).__webglTexture=D,Ie.get(S.depthTexture).__webglTexture=G.__autoAllocateDepthBuffer?void 0:X,G.__hasExternalTextures=!0},this.setRenderTargetFramebuffer=function(S,D){let X=Ie.get(S);X.__webglFramebuffer=D,X.__useDefaultFramebuffer=D===void 0},this.setRenderTarget=function(S,D=0,X=0){Y=S,W=D,O=X;let G=null,H=!1,he=!1;if(S){let ue=Ie.get(S);if(ue.__useDefaultFramebuffer!==void 0){le.bindFramebuffer(N.FRAMEBUFFER,ue.__webglFramebuffer),ae.copy(S.viewport),Q.copy(S.scissor),Te=S.scissorTest,le.viewport(ae),le.scissor(Q),le.setScissorTest(Te),B=-1;return}else if(ue.__webglFramebuffer===void 0)Fe.setupRenderTarget(S);else if(ue.__hasExternalTextures)Fe.rebindTextures(S,Ie.get(S.texture).__webglTexture,Ie.get(S.depthTexture).__webglTexture);else if(S.depthBuffer){let Ne=S.depthTexture;if(ue.__boundDepthTexture!==Ne){if(Ne!==null&&Ie.has(Ne)&&(S.width!==Ne.image.width||S.height!==Ne.image.height))throw new Error("THREE.WebGLRenderer: Attached DepthTexture is initialized to the incorrect size.");Fe.setupDepthRenderbuffer(S)}}let ye=S.texture;(ye.isData3DTexture||ye.isDataArrayTexture||ye.isCompressedArrayTexture)&&(he=!0);let Ae=Ie.get(S).__webglFramebuffer;S.isWebGLCubeRenderTarget?(Array.isArray(Ae[D])?G=Ae[D][X]:G=Ae[D],H=!0):S.samples>0&&Fe.useMultisampledRTT(S)===!1?G=Ie.get(S).__webglMultisampledFramebuffer:Array.isArray(Ae)?G=Ae[X]:G=Ae,ae.copy(S.viewport),Q.copy(S.scissor),Te=S.scissorTest}else ae.copy(Pe).multiplyScalar(ge).round(),Q.copy(st).multiplyScalar(ge).round(),Te=ut;if(X!==0&&(G=L),le.bindFramebuffer(N.FRAMEBUFFER,G)&&le.drawBuffers(S,G),le.viewport(ae),le.scissor(Q),le.setScissorTest(Te),H){let ue=Ie.get(S.texture);N.framebufferTexture2D(N.FRAMEBUFFER,N.COLOR_ATTACHMENT0,N.TEXTURE_CUBE_MAP_POSITIVE_X+D,ue.__webglTexture,X)}else if(he){let ue=D;for(let ye=0;ye<S.textures.length;ye++){let Ae=Ie.get(S.textures[ye]);N.framebufferTextureLayer(N.FRAMEBUFFER,N.COLOR_ATTACHMENT0+ye,Ae.__webglTexture,X,ue)}}else if(S!==null&&X!==0){let ue=Ie.get(S.texture);N.framebufferTexture2D(N.FRAMEBUFFER,N.COLOR_ATTACHMENT0,N.TEXTURE_2D,ue.__webglTexture,X)}B=-1};function Qu(S){let D=Ie.get(S);return(D.__readFormat!==S.format||D.__readType!==S.type)&&(D.__readFormat=S.format,D.__readType=S.type,D.__formatReadable=pt.textureFormatReadable(S.format),D.__typeReadable=pt.textureTypeReadable(S.type)),D}this.readRenderTargetPixels=function(S,D,X,G,H,he,Se,ue=0){if(!(S&&S.isWebGLRenderTarget)){De("WebGLRenderer.readRenderTargetPixels: renderTarget is not THREE.WebGLRenderTarget.");return}let ye=Ie.get(S).__webglFramebuffer;if(S.isWebGLCubeRenderTarget&&Se!==void 0&&(ye=ye[Se]),Array.isArray(ye)&&(ye=ye[0]),ye){let Ae=le.getBoundFramebuffer(N.READ_FRAMEBUFFER);le.bindFramebuffer(N.READ_FRAMEBUFFER,ye);try{let Ne=S.textures[ue],je=Ne.format,we=Ne.type;S.textures.length>1&&N.readBuffer(N.COLOR_ATTACHMENT0+ue);let Xe=Qu(Ne);if(Xe.__formatReadable===!1){De("WebGLRenderer.readRenderTargetPixels: renderTarget is not in RGBA or implementation defined format.");return}if(Xe.__typeReadable===!1){De("WebGLRenderer.readRenderTargetPixels: renderTarget is not in UnsignedByteType or implementation defined type.");return}D>=0&&D<=S.width-G&&X>=0&&X<=S.height-H&&N.readPixels(D,X,G,H,ie.convert(je),ie.convert(we),he)}finally{le.bindFramebuffer(N.READ_FRAMEBUFFER,Ae)}}},this.readRenderTargetPixelsAsync=async function(S,D,X,G,H,he,Se,ue=0){if(!(S&&S.isWebGLRenderTarget))throw new Error("THREE.WebGLRenderer.readRenderTargetPixels: renderTarget is not THREE.WebGLRenderTarget.");let ye=Ie.get(S).__webglFramebuffer;if(S.isWebGLCubeRenderTarget&&Se!==void 0&&(ye=ye[Se]),Array.isArray(ye)&&(ye=ye[0]),ye)if(D>=0&&D<=S.width-G&&X>=0&&X<=S.height-H){let Ae=le.getBoundFramebuffer(N.READ_FRAMEBUFFER);le.bindFramebuffer(N.READ_FRAMEBUFFER,ye);let Ne=S.textures[ue],je=Ne.format,we=Ne.type;S.textures.length>1&&N.readBuffer(N.COLOR_ATTACHMENT0+ue);let Xe=Qu(Ne);if(Xe.__formatReadable===!1)throw new Error("THREE.WebGLRenderer.readRenderTargetPixelsAsync: renderTarget is not in RGBA or implementation defined format.");if(Xe.__typeReadable===!1)throw new Error("THREE.WebGLRenderer.readRenderTargetPixelsAsync: renderTarget is not in UnsignedByteType or implementation defined type.");let vt=N.createBuffer();N.bindBuffer(N.PIXEL_PACK_BUFFER,vt),N.bufferData(N.PIXEL_PACK_BUFFER,he.byteLength,N.STREAM_READ),N.readPixels(D,X,G,H,ie.convert(je),ie.convert(we),0),N.bindBuffer(N.PIXEL_PACK_BUFFER,null),le.bindFramebuffer(N.READ_FRAMEBUFFER,Ae);let at=N.fenceSync(N.SYNC_GPU_COMMANDS_COMPLETE,0);return N.flush(),await Yf(N,at,4),N.bindBuffer(N.PIXEL_PACK_BUFFER,vt),N.getBufferSubData(N.PIXEL_PACK_BUFFER,0,he),N.bindBuffer(N.PIXEL_PACK_BUFFER,null),N.deleteBuffer(vt),N.deleteSync(at),he}else throw new Error("THREE.WebGLRenderer.readRenderTargetPixelsAsync: requested read bounds are out of range.")},this.copyFramebufferToTexture=function(S,D=null,X=0){let G=Math.pow(2,-X),H=Math.floor(S.image.width*G),he=Math.floor(S.image.height*G),Se=D!==null?D.x:0,ue=D!==null?D.y:0;Fe.setTexture2D(S,0),le.activeTexture(N.TEXTURE0),N.copyTexSubImage2D(N.TEXTURE_2D,X,0,0,Se,ue,H,he),le.unbindTexture()},this.copyTextureToTexture=function(S,D,X=null,G=null,H=0,he=0){let Se,ue,ye,Ae,Ne,je,we,Xe,vt,at=S.isCompressedTexture?S.mipmaps[he]:S.image;if(X!==null)Se=X.max.x-X.min.x,ue=X.max.y-X.min.y,ye=X.isBox3?X.max.z-X.min.z:1,Ae=X.min.x,Ne=X.min.y,je=X.isBox3?X.min.z:0;else{let Ke=Math.pow(2,-H);Se=Math.floor(S.width*Ke),ue=Math.floor(S.height*Ke),S.isDataArrayTexture?ye=at.depth:S.isData3DTexture?ye=Math.floor(at.depth*Ke):ye=1,Ae=0,Ne=0,je=0}G!==null?(we=G.x,Xe=G.y,vt=G.z):(we=0,Xe=0,vt=0);let rt=ie.convert(D.format),Vt=ie.convert(D.type),Me;D.isData3DTexture?(Fe.setTexture3D(D,0),Me=N.TEXTURE_3D):D.isDataArrayTexture||D.isCompressedArrayTexture?(Fe.setTexture2DArray(D,0),Me=N.TEXTURE_2D_ARRAY):(Fe.setTexture2D(D,0),Me=N.TEXTURE_2D),le.activeTexture(N.TEXTURE0),le.pixelStorei(N.UNPACK_FLIP_Y_WEBGL,D.flipY),le.pixelStorei(N.UNPACK_PREMULTIPLY_ALPHA_WEBGL,D.premultiplyAlpha),le.pixelStorei(N.UNPACK_ALIGNMENT,D.unpackAlignment);let qt=le.getParameter(N.UNPACK_ROW_LENGTH),et=le.getParameter(N.UNPACK_IMAGE_HEIGHT),Zi=le.getParameter(N.UNPACK_SKIP_PIXELS),Gt=le.getParameter(N.UNPACK_SKIP_ROWS),Mo=le.getParameter(N.UNPACK_SKIP_IMAGES);le.pixelStorei(N.UNPACK_ROW_LENGTH,at.width),le.pixelStorei(N.UNPACK_IMAGE_HEIGHT,at.height),le.pixelStorei(N.UNPACK_SKIP_PIXELS,Ae),le.pixelStorei(N.UNPACK_SKIP_ROWS,Ne),le.pixelStorei(N.UNPACK_SKIP_IMAGES,je);let Si=S.isDataArrayTexture||S.isData3DTexture,ji=D.isDataArrayTexture||D.isData3DTexture;if(S.isDepthTexture){let Ke=Ie.get(S),It=Ie.get(D),Cn=Ie.get(Ke.__renderTarget),ct=Ie.get(It.__renderTarget);le.bindFramebuffer(N.READ_FRAMEBUFFER,Cn.__webglFramebuffer),le.bindFramebuffer(N.DRAW_FRAMEBUFFER,ct.__webglFramebuffer);for(let At=0;At<ye;At++)Si&&(N.framebufferTextureLayer(N.READ_FRAMEBUFFER,N.COLOR_ATTACHMENT0,Ie.get(S).__webglTexture,H,je+At),N.framebufferTextureLayer(N.DRAW_FRAMEBUFFER,N.COLOR_ATTACHMENT0,Ie.get(D).__webglTexture,he,vt+At)),N.blitFramebuffer(Ae,Ne,Ae+Se,Ne+ue,we,Xe,we+Se,Xe+ue,N.DEPTH_BUFFER_BIT,N.NEAREST);le.bindFramebuffer(N.READ_FRAMEBUFFER,null),le.bindFramebuffer(N.DRAW_FRAMEBUFFER,null)}else if(H!==0||S.isRenderTargetTexture||Ie.has(S)){let Ke=Ie.get(S),It=Ie.get(D);le.bindFramebuffer(N.READ_FRAMEBUFFER,k),le.bindFramebuffer(N.DRAW_FRAMEBUFFER,z);for(let Cn=0;Cn<ye;Cn++)Si?N.framebufferTextureLayer(N.READ_FRAMEBUFFER,N.COLOR_ATTACHMENT0,Ke.__webglTexture,H,je+Cn):N.framebufferTexture2D(N.READ_FRAMEBUFFER,N.COLOR_ATTACHMENT0,N.TEXTURE_2D,Ke.__webglTexture,H),ji?N.framebufferTextureLayer(N.DRAW_FRAMEBUFFER,N.COLOR_ATTACHMENT0,It.__webglTexture,he,vt+Cn):N.framebufferTexture2D(N.DRAW_FRAMEBUFFER,N.COLOR_ATTACHMENT0,N.TEXTURE_2D,It.__webglTexture,he),H!==0?N.blitFramebuffer(Ae,Ne,Ae+Se,Ne+ue,we,Xe,we+Se,Xe+ue,N.COLOR_BUFFER_BIT,N.NEAREST):ji?N.copyTexSubImage3D(Me,he,we,Xe,vt+Cn,Ae,Ne,Se,ue):N.copyTexSubImage2D(Me,he,we,Xe,Ae,Ne,Se,ue);le.bindFramebuffer(N.READ_FRAMEBUFFER,null),le.bindFramebuffer(N.DRAW_FRAMEBUFFER,null)}else ji?S.isDataTexture||S.isData3DTexture?N.texSubImage3D(Me,he,we,Xe,vt,Se,ue,ye,rt,Vt,at.data):D.isCompressedArrayTexture?N.compressedTexSubImage3D(Me,he,we,Xe,vt,at.width,at.height,ye,rt,at.data):N.texSubImage3D(Me,he,we,Xe,vt,Se,ue,ye,rt,Vt,at):S.isDataTexture?N.texSubImage2D(N.TEXTURE_2D,he,we,Xe,Se,ue,rt,Vt,at.data):S.isCompressedTexture?N.compressedTexSubImage2D(N.TEXTURE_2D,he,we,Xe,at.width,at.height,rt,at.data):N.texSubImage2D(N.TEXTURE_2D,he,we,Xe,Se,ue,rt,Vt,at);le.pixelStorei(N.UNPACK_ROW_LENGTH,qt),le.pixelStorei(N.UNPACK_IMAGE_HEIGHT,et),le.pixelStorei(N.UNPACK_SKIP_PIXELS,Zi),le.pixelStorei(N.UNPACK_SKIP_ROWS,Gt),le.pixelStorei(N.UNPACK_SKIP_IMAGES,Mo),he===0&&D.generateMipmaps===!0&&D.mipmapsAutoUpdate===!0&&N.generateMipmap(Me),le.unbindTexture()},this.initRenderTarget=function(S){Ie.get(S).__webglFramebuffer===void 0&&Fe.setupRenderTarget(S)},this.initTexture=function(S){S.isCubeTexture?Fe.setTextureCube(S,0):S.isData3DTexture?Fe.setTexture3D(S,0):S.isDataArrayTexture||S.isCompressedArrayTexture?Fe.setTexture2DArray(S,0):Fe.setTexture2D(S,0),le.unbindTexture()},this.resetState=function(){W=0,O=0,Y=null,le.reset(),fe.reset()},typeof __THREE_DEVTOOLS__<"u"&&__THREE_DEVTOOLS__.dispatchEvent(new CustomEvent("observe",{detail:this}))}get coordinateSystem(){return Mn}get outputColorSpace(){return this._outputColorSpace}set outputColorSpace(e){this._outputColorSpace=e;let t=this.getContext();t.drawingBufferColorSpace=Je._getDrawingBufferColorSpace(e),t.unpackColorSpace=Je._getUnpackColorSpace()}};var AS=new R(0,0,1),Hi=(i,e)=>new R(...i.coords.map(e)),Ks=(...i)=>i.every(({x:e,y:t,z:n})=>Number.isFinite(e+t+n));function vu(i){let e=new R;return i.forEach((t,n)=>e.add(new R().crossVectors(t,i[(n+1)%i.length]))),e}function Xl(i){if(i.length<3||!Ks(...i))return[];let e=i.map(l=>l.clone().sub(i[0])),t=vu(e),n=t.length()>0?t.toArray().map(Math.abs):Dp(e).map(([l,c])=>l-c),s=n.indexOf(Math.max(...n)),[r,o]=[0,1,2].filter(l=>l!==s),a=e.map(l=>new ve(l.getComponent(r),l.getComponent(o)));return Xr.triangulateShape(a,[]).map(([l,c,h])=>vu([e[l],e[c],e[h]]).dot(t)<0?[l,h,c]:[l,c,h])}function bu(i,e){if(i.type==="sphere"){let o=Hi(i.center,e),a=e(i.radius);return Ks(o)&&a>0?new Ye().compose(o,new Lt,new R(a,a,a)):null}if(i.type==="box"){let o=Hi(i.center,e),a=Hi(i.size,e),l=a.toArray().map(Math.abs),c=Math.max(...l),h=i.turn?TS(Hi(i.turn.axis,e),e(i.turn.angle)):new Lt;if(!Ks(o,a)||!(c>0)||!h)return null;let[d,u,p]=l.map(m=>Math.max(m,c*1e-4));return new Ye().compose(o,h,new R(d,u,p))}let t=Hi(i.from,e),n=Hi(i.to,e).sub(t),s=e(i.radius),r=n.length();return!Ks(t,n)||!(s>0)||!(r>0)?null:new Ye().compose(t,new Lt().setFromUnitVectors(AS,n.normalize()),new R(s,s,r))}function TS(i,e){return Ks(i)&&i.length()>0&&Number.isFinite(e)?new Lt().setFromAxisAngle(i.normalize(),e):null}function Su(i,e){let t=i.points.map(r=>Hi(r,e)),n=Hi(i.by,e);if(!Ks(n,...t))return null;let s=vu(t.map(r=>r.clone().sub(t[0]))).dot(n);return s===0?null:{outline:s>0?t:t.reverse(),by:n}}function Qs(i,e){if(i.type==="prism"){let s=Su(i,e);return s?Dp([...s.outline,...s.outline.map(r=>r.clone().add(s.by))]):null}let t=bu(i,e);return t?[0,1,2].map(s=>[0,4,8,12].map(r=>t.elements[r+s])).map(([s,r,o,a])=>{if(i.type==="sphere"){let h=Math.hypot(s,r,o);return[a-h,a+h]}if(i.type==="box"){let h=(Math.abs(s)+Math.abs(r)+Math.abs(o))/2;return[a-h,a+h]}let l=Math.hypot(s,r),c=i.type==="cone"?0:l;return[Math.min(a-l,a+o-c),Math.max(a+l,a+o+c)]}):null}function Dp(i){return[0,1,2].map(e=>{let t=i.map(n=>n.getComponent(e));return[Math.min(...t),Math.max(...t)]})}function Wi(i,e,...t){let n=document.createElement(i);return n.className=e,n.append(...t),n}var Yl=class{element=Wi("div","plot-readout");constructor(){this.element.setAttribute("aria-hidden","true")}show(e){e&&(this.element.textContent=`(${bn(e.x)}, ${bn(e.y)})`),this.element.classList.toggle("is-shown",e!==null)}};var ql=class{constructor(e,t){this.compiler=e;this.scope=t}compiler;scope;compiled=[];uniformSets=[];lifted=[];function(e,t){let n=this.compiler.toJs(e,t,this.scope);return this.compiled.push(n),(...s)=>n.evaluate(...s)}constant(e){let t=this.function(e,[]);return()=>t()}difference(e,t){let n=r=>r.kind==="number"&&r.value===0,s=r=>this.compiler.evenPowerRoot?.(r)??r;return n(t)?s(e):n(e)?s(t):{kind:"binary",op:"-",left:e,right:t}}field(e,t){let n=wd(e,t,this.scope,()=>`lifted_${this.lifted.length}`),s=n.lifted.map(({name:c,expr:h})=>({name:c,evaluate:this.function(h,[])}));this.lifted.push(...s);let r={...this.scope,parameters:{...this.scope.parameters,...Object.fromEntries(s.map(({name:c,evaluate:h})=>[c,h()]))}},o=this.compiler.toGlsl(n.expr,t,r),a=this.compiler.derivative?.bind(this.compiler),l=a?t.map(c=>this.compiler.toGlsl(a(n.expr,c,r),t,r)):null;return{value:o,gradient:l}}track(e){this.uniformSets.push(e)}update(e){this.scope=e;for(let n of this.compiled)n.update(e.parameters);let t=Object.entries(e.parameters).concat(this.lifted.map(({name:n,evaluate:s})=>[n,s()]));for(let n of this.uniformSets)for(let[s,r]of t){let o=n[`u_${s}`];o&&(o.value=r)}}};function $l(...i){let e={};for(let t of i)for(let[n,s]of Object.entries(t.uniforms))e[n]={value:s};return e}function Zl(...i){let e=new Set(i.flatMap(n=>Object.keys(n.uniforms))),t=new Set(i.flatMap(n=>n.prelude.split(/\n(?=float )/)).filter(Boolean));return[...[...e].map(n=>`uniform float ${n};`),...t].join(`
`)}function er(i,e){if(e(i))return!0;switch(i.kind){case"unary":case"abs":return er(i.arg,e);case"binary":return er(i.left,e)||er(i.right,e);case"call":return i.args.some(t=>er(t,e));case"bind":return[i.body,...i.args].some(t=>er(t,e));default:return!1}}function Np(i){return i.statements.some(e=>{if(e.attributes.hidden)return!1;let t=e.type==="view"?e.ranges.x:e.type==="explicit"||e.type==="function"?e.domains.x:void 0;return!!t&&[t.min,t.max].some(n=>er(n,s=>s.kind==="name"&&s.name==="pi"))})}function RS(i,e){switch(i.type){case"explicit":return e===3||i.axis!=="z";case"function":return i.plotted&&i.params.length===e-1;case"polar":return e===2;case"parametric":{let{components:t,variables:n}=i;return n.length===1?e===3||t.length===2:e===3&&n.length===2&&t.length===3}case"implicit":return i.dimension===e&&(e===2||i.comparison==="=");case"point":case"segment":case"vector":case"circle":case"arc":case"polygon":case"points":case"area":case"bars":return!0;case"sphere":case"box":case"cylinder":case"cone":case"prism":return e===3;case"label":case"parameter":case"motion":case"view":return!1}}function Up(i,e){return i.statements.map(t=>RS(t,i.dimension)?e.pick(t.attributes.color):null)}function Mu(i){let e=i.statements.reduce((t,n)=>n.type==="view"?n.fit??t:t,void 0);return e?e==="equal":i.dimension===3?i.statements.some(t=>!t.attributes.hidden&&Mi(t)):i.statements.some(({type:t,attributes:n})=>!n.hidden&&["circle","arc","polygon","polar","implicit","parametric"].includes(t))}function wu(i){return Object.assign({},...i.statements.map(e=>e.type==="view"?e.names:{}))}function Fp(i,e){let t={};for(let n of i.statements)if(n.type==="view")for(let s of["turn","tilt"]){let r=n[s],o=r?e.constant(r)():NaN;Number.isFinite(o)&&(t[s]=o)}return t}function Op(i,e){let t={};for(let n of i.statements)if(n.type==="view")for(let s of["x","y","z"]){let r=n.ranges[s];if(!r)continue;let o=[e.constant(r.min)(),e.constant(r.max)()];o.every(Number.isFinite)&&o[1]>o[0]&&(t[s]=o)}return t}var Bp=2e3;function kp({min:i,max:e,step:t}){let n=Math.min(Bp,Math.round((e-i)/t));if(!(n>0))return[i];let s=n===Bp?(e-i)/n:t;return Array.from({length:n+1},(r,o)=>Math.min(e,Number((i+o*s).toPrecision(12))))}function Vp(i,e,t){return i.dimension!==2?[]:i.statements.flatMap((n,s)=>{if(n.type!=="point"||n.attributes.hidden)return[];let[r,o]=n.point.coords,a=d=>[...lt(d).names].filter(u=>Object.hasOwn(e,u)),l=a(r),c=a(o),h=[...new Set([...l,...c])];if(h.length===1){let[d]=h,u=kp(e[d]),p=t.function(r,h),m=t.function(o,h);return[{statement:s,pull:(y,x,f)=>({[d]:zp(u,_=>f(p(_),m(_)))})}]}if(l.length===1&&c.length===1){let d=(m,y,x,f,_,E)=>zp(kp(e[m]),M=>x==="x"?E(y(M),_):E(f,y(M))),u=t.function(r,l),p=t.function(o,c);return[{statement:s,pull:(m,y,x)=>({[l[0]]:d(l[0],u,"x",m,y,x),[c[0]]:d(c[0],p,"y",m,y,x)})}]}return[]})}function zp(i,e){let t=i[0],n=1/0;for(let s of i){let r=e(s);r<n&&(n=r,t=s)}return t}function Gp(i,e){let{camera:t,width:n,height:s}=i,r=new Ye().copy(e.matrixWorld).invert();return{...i,toScreen(o,a=new R){return a.copy(o).applyMatrix4(e.matrixWorld).project(t),a.set((a.x+1)/2*n,(1-a.y)/2*s,a.z)},fromScreen(o,a,l,c=new R){return c.set(o/n*2-1,1-a/s*2,l).unproject(t).applyMatrix4(r)}}}function us(i,e,t=0){return i.z>-1&&i.z<1&&i.x>=-t&&i.y>=-t&&i.x<=e.width+t&&i.y<=e.height+t}function Xi(i){let e=i.filter(s=>s.slice(0,2).every(Number.isFinite));if(!e.length)return null;let t=e.map(s=>s[0]),n=e.map(s=>s[1]);return{min:[Math.min(...t),Math.min(...n)],max:[Math.max(...t),Math.max(...n)]}}var CS={beside:[{dx:9,dy:-6,alignX:0,alignY:1},{dx:9,dy:6,alignX:0,alignY:0},{dx:-9,dy:-6,alignX:1,alignY:1},{dx:-9,dy:6,alignX:1,alignY:0},{dx:0,dy:-13,alignX:.5,alignY:1},{dx:0,dy:13,alignX:.5,alignY:0},{dx:15,dy:0,alignX:0,alignY:.5},{dx:-15,dy:0,alignX:1,alignY:.5}],center:[{dx:0,dy:0,alignX:.5,alignY:.5}]},PS=[.8,.6,.4,.95],Hp=10,IS=12,LS=new R;function ni(i,e,t,n,s){let r=i.toScreen(e,LS);if(!us(r,i))return;let{x:o,y:a}=r;i.labels.choose(CS[s].map(({dx:l,dy:c,alignX:h,alignY:d})=>({text:t,color:n,x:o+l,y:a+c,alignX:h,alignY:d})))}function Wp(i,e,t,n){let s=e.map(m=>i.toScreen(m)),r=5;if(!s.some(m=>us(m,i)))return;let o=s.map(({x:m})=>m),a=s.map(({y:m})=>m),l=Math.min(...o),c=Math.max(...o),h=Math.min(...a),d=Math.max(...a),u=(l+c)/2,p=(h+d)/2;i.labels.choose([{text:t,color:n,x:u,y:h-r,alignX:.5,alignY:1},{text:t,color:n,x:c+r,y:p,alignX:0,alignY:.5},{text:t,color:n,x:l-r,y:p,alignX:1,alignY:.5},{text:t,color:n,x:u,y:d+r,alignX:.5,alignY:0},{text:t,color:n,x:u,y:p,alignX:.5,alignY:.5}])}function ds(i,e){for(let{x:t,y:n,dx:s,dy:r}of e){let o=Math.min(60,Math.ceil(Math.hypot(s,r)/7))||1;i.labels.block(Array.from({length:o},(a,l)=>({x:t+s*l/o,y:n+r*l/o})))}}function fs(i,e,t){let n=[],s=new R,r=new R;for(let o=0;o<e.length;o+=6)i.toScreen(s.fromArray(e,o).add(t),s),us(s,i,-IS)&&(i.toScreen(r.fromArray(e,o+3).add(t),r),n.push({x:s.x,y:s.y,dx:r.x-s.x,dy:r.y-s.y}));return n}function jl(i,e,t,n){if(!e.length)return;let s=[0];for(let l=1;l<e.length;l++)s.push(s[l-1]+Math.hypot(e[l].x-e[l-1].x,e[l].y-e[l-1].y));let r=s[s.length-1],o=PS.map(l=>e[Math.max(0,s.findIndex(c=>c>=l*r))]),a=l=>o.map(({x:c,y:h,dx:d,dy:u})=>Math.abs(d)>=Math.abs(u)?{text:t,color:n,x:c,y:h-l*Hp,alignX:.5,alignY:l>0?1:0}:{text:t,color:n,x:c+l*Hp,y:h,alignX:l>0?0:1,alignY:.5});i.labels.choose([...a(1),...a(-1)])}var $e={grid:0,fill:1,region:2,surface:3,stroke:4,point:5,highlight:6};function fn(i,e,t){if(e===2){i.depthTest=!1,i.depthWrite=!1,i.transparent=!0;return}(t===$e.fill||t===$e.point||t===$e.highlight)&&(i.transparent=!0,i.depthWrite=!1)}var DS=`
uniform float size;
void main() {
  gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
  gl_PointSize = size;
}`,NS=`
uniform vec3 color;
uniform vec3 outline;
uniform float size;
uniform float outlineWidth;
void main() {
  float radius = size * 0.5;
  float distance = length(gl_PointCoord - 0.5) * size;
  float alpha = clamp(radius - distance + 0.5, 0.0, 1.0);
  float ring = clamp(distance - (radius - outlineWidth) + 0.5, 0.0, 1.0);
  gl_FragColor = vec4(mix(color, outline, ring), alpha);
  if (alpha <= 0.0) discard;
  #include <colorspace_fragment>
}`,Yi=class{constructor(e,t,n){this.options=n;let s=new gt({vertexShader:DS,fragmentShader:NS,uniforms:{color:{value:e},outline:{value:t},size:{value:n.diameter},outlineWidth:{value:1.5}}}),r=n.layer??$e.point;fn(s,n.dimension,r),this.object=new Or(new Qe().setAttribute("position",this.position),s),this.object.renderOrder=r,this.object.frustumCulled=!1}options;object;position=new qe(new Float32Array(3),3);set color(e){this.object.material.uniforms.color.value=e}moveTo(e,t,n){this.object.visible=[e,t,n].every(Number.isFinite),this.position.setXYZ(0,e,t,n),this.position.needsUpdate=!0}moveAll(e){let t=e.filter(n=>n.every(Number.isFinite));this.object.visible=t.length>0,this.object.geometry.dispose(),this.object.geometry=new Qe().setAttribute("position",new qe(t.flatMap(([n,s,r=0])=>[n,s,r]),3))}update(e){let t=this.object.material.uniforms;t.size.value=this.options.diameter*e,t.outlineWidth.value=1.5*e}dispose(){this.object.geometry.dispose(),this.object.material.dispose()}};de.line={worldUnits:{value:1},linewidth:{value:1},resolution:{value:new ve},dashOffset:{value:0},dashScale:{value:1},dashSize:{value:1},gapSize:{value:1}};Qt.line={uniforms:ho.merge([de.common,de.fog,de.line]),vertexShader:`
		#include <common>
		#include <color_pars_vertex>
		#include <fog_pars_vertex>
		#include <logdepthbuf_pars_vertex>
		#include <clipping_planes_pars_vertex>

		uniform float linewidth;
		uniform vec2 resolution;

		attribute vec3 instanceStart;
		attribute vec3 instanceEnd;

		attribute vec3 instanceColorStart;
		attribute vec3 instanceColorEnd;

		#ifdef WORLD_UNITS

			varying vec4 worldPos;
			varying vec3 worldStart;
			varying vec3 worldEnd;

			#ifdef USE_DASH

				varying vec2 vUv;

			#endif

		#else

			varying vec2 vUv;

		#endif

		#ifdef USE_DASH

			uniform float dashScale;
			attribute float instanceDistanceStart;
			attribute float instanceDistanceEnd;
			varying float vLineDistance;

		#endif

		float trimSegmentAlpha( const in vec4 start, const in vec4 end ) {

			// compute the interpolation factor needed to trim the segment so it terminates
			// between the camera plane and the near plane

			// conservative estimate of the near plane
			float a = projectionMatrix[ 2 ][ 2 ]; // 3nd entry in 3th column
			float b = projectionMatrix[ 3 ][ 2 ]; // 3nd entry in 4th column

			// we need different nearEstimate formula for reversed and default depth buffer
			// a is positive with a reversed depth buffer so it can be used for controlling the code flow
			float nearEstimate = ( a > 0.0 ) ? ( - b / ( a + 1.0 ) ) : ( - 0.5 * b / a );

			return ( nearEstimate - start.z ) / ( end.z - start.z );

		}

		void main() {

			#ifdef USE_COLOR

				vColor.xyz = ( position.y < 0.5 ) ? instanceColorStart : instanceColorEnd;

			#endif

			float aspect = resolution.x / resolution.y;

			// camera space
			vec4 start = modelViewMatrix * vec4( instanceStart, 1.0 );
			vec4 end = modelViewMatrix * vec4( instanceEnd, 1.0 );

			#ifdef USE_DASH

				float lineDistanceStart = dashScale * instanceDistanceStart;
				float lineDistanceEnd = dashScale * instanceDistanceEnd;

			#endif

			#ifdef WORLD_UNITS

				worldStart = start.xyz;
				worldEnd = end.xyz;

			#else

				vUv = uv;

			#endif

			// special case for perspective projection, and segments that terminate either in, or behind, the camera plane
			// clearly the gpu firmware has a way of addressing this issue when projecting into ndc space
			// but we need to perform ndc-space calculations in the shader, so we must address this issue directly
			// perhaps there is a more elegant solution -- WestLangley

			bool perspective = ( projectionMatrix[ 2 ][ 3 ] == - 1.0 ); // 4th entry in the 3rd column

			if ( perspective ) {

				if ( start.z < 0.0 && end.z >= 0.0 ) {

					float alpha = trimSegmentAlpha( start, end );
					end.xyz = mix( start.xyz, end.xyz, alpha );

					#ifdef USE_DASH

						lineDistanceEnd = mix( lineDistanceStart, lineDistanceEnd, alpha );

					#endif

				} else if ( end.z < 0.0 && start.z >= 0.0 ) {

					float alpha = trimSegmentAlpha( end, start );
					start.xyz = mix( end.xyz, start.xyz, alpha );

					#ifdef USE_DASH

						lineDistanceStart = mix( lineDistanceEnd, lineDistanceStart, alpha );

					#endif

				}

			}

			#ifdef USE_DASH

				vLineDistance = ( position.y < 0.5 ) ? lineDistanceStart : lineDistanceEnd;
				vUv = uv;

			#endif

			// clip space
			vec4 clipStart = projectionMatrix * start;
			vec4 clipEnd = projectionMatrix * end;

			// ndc space
			vec3 ndcStart = clipStart.xyz / clipStart.w;
			vec3 ndcEnd = clipEnd.xyz / clipEnd.w;

			// direction
			vec2 dir = ndcEnd.xy - ndcStart.xy;

			// account for clip-space aspect ratio
			dir.x *= aspect;
			dir = normalize( dir );

			#ifdef WORLD_UNITS

				vec3 worldDir = normalize( end.xyz - start.xyz );
				vec3 tmpFwd = perspective ? normalize( mix( start.xyz, end.xyz, 0.5 ) ) : vec3( 0.0, 0.0, - 1.0 );
				vec3 worldUp = normalize( cross( worldDir, tmpFwd ) );
				vec3 worldFwd = cross( worldDir, worldUp );
				worldPos = position.y < 0.5 ? start: end;

				// height offset
				float hw = linewidth * 0.5;
				worldPos.xyz += position.x < 0.0 ? hw * worldUp : - hw * worldUp;

				// don't extend the line if we're rendering dashes because we
				// won't be rendering the endcaps
				#ifndef USE_DASH

					// cap extension
					worldPos.xyz += position.y < 0.5 ? - hw * worldDir : hw * worldDir;

					// add width to the box
					worldPos.xyz += worldFwd * hw;

					// endcaps
					if ( position.y > 1.0 || position.y < 0.0 ) {

						worldPos.xyz -= worldFwd * 2.0 * hw;

					}

				#endif

				// project the worldpos
				vec4 clip = projectionMatrix * worldPos;

				// shift the depth of the projected points so the line
				// segments overlap neatly
				vec3 clipPose = ( position.y < 0.5 ) ? ndcStart : ndcEnd;

				// only shift the depth of vertices in front of the camera (#35137)
				if ( clip.w > 0.0 ) clip.z = clipPose.z * clip.w;

			#else

				vec2 offset = vec2( dir.y, - dir.x );
				// undo aspect ratio adjustment
				dir.x /= aspect;
				offset.x /= aspect;

				// sign flip
				if ( position.x < 0.0 ) offset *= - 1.0;

				// endcaps
				if ( position.y < 0.0 ) {

					offset += - dir;

				} else if ( position.y > 1.0 ) {

					offset += dir;

				}

				// adjust for linewidth
				offset *= linewidth;

				// adjust for clip-space to screen-space conversion // maybe resolution should be based on viewport ...
				offset /= resolution.y;

				// select end
				vec4 clip = ( position.y < 0.5 ) ? clipStart : clipEnd;

				// back to clip space
				offset *= clip.w;

				clip.xy += offset;

			#endif

			gl_Position = clip;

			vec4 mvPosition = ( position.y < 0.5 ) ? start : end; // this is an approximation

			#include <logdepthbuf_vertex>
			#include <clipping_planes_vertex>
			#include <fog_vertex>

		}
		`,fragmentShader:`
		uniform vec3 diffuse;
		uniform float opacity;
		uniform float linewidth;

		#ifdef USE_DASH

			uniform float dashOffset;
			uniform float dashSize;
			uniform float gapSize;

		#endif

		varying float vLineDistance;

		#ifdef WORLD_UNITS

			varying vec4 worldPos;
			varying vec3 worldStart;
			varying vec3 worldEnd;

			#ifdef USE_DASH

				varying vec2 vUv;

			#endif

		#else

			varying vec2 vUv;

		#endif

		#include <common>
		#include <color_pars_fragment>
		#include <fog_pars_fragment>
		#include <logdepthbuf_pars_fragment>
		#include <clipping_planes_pars_fragment>

		vec2 closestLineToLine(vec3 p1, vec3 p2, vec3 p3, vec3 p4) {

			float mua;
			float mub;

			vec3 p13 = p1 - p3;
			vec3 p43 = p4 - p3;

			vec3 p21 = p2 - p1;

			float d1343 = dot( p13, p43 );
			float d4321 = dot( p43, p21 );
			float d1321 = dot( p13, p21 );
			float d4343 = dot( p43, p43 );
			float d2121 = dot( p21, p21 );

			float denom = d2121 * d4343 - d4321 * d4321;

			float numer = d1343 * d4321 - d1321 * d4343;

			mua = numer / denom;
			mua = clamp( mua, 0.0, 1.0 );
			mub = ( d1343 + d4321 * ( mua ) ) / d4343;
			mub = clamp( mub, 0.0, 1.0 );

			return vec2( mua, mub );

		}

		void main() {

			float alpha = opacity;
			vec4 diffuseColor = vec4( diffuse, alpha );

			#include <clipping_planes_fragment>

			#ifdef USE_DASH

				if ( vUv.y < - 1.0 || vUv.y > 1.0 ) discard; // discard endcaps

				if ( mod( vLineDistance + dashOffset, dashSize + gapSize ) > dashSize ) discard; // todo - FIX

			#endif

			#ifdef WORLD_UNITS

				float len;

				if ( isOrthographic ) {

					// View rays are parallel to the z axis so the distance reduces to camera-space XY
					vec2 lineDir = worldEnd.xy - worldStart.xy;
					float t = clamp( dot( worldPos.xy - worldStart.xy, lineDir ) / dot( lineDir, lineDir ), 0.0, 1.0 );
					len = length( worldStart.xy + lineDir * t - worldPos.xy );

				} else {

					// Find the closest points on the view ray and the line segment
					vec3 rayEnd = normalize( worldPos.xyz ) * 1e5;
					vec3 lineDir = worldEnd - worldStart;
					vec2 params = closestLineToLine( worldStart, worldEnd, vec3( 0.0, 0.0, 0.0 ), rayEnd );

					vec3 p1 = worldStart + lineDir * params.x;
					vec3 p2 = rayEnd * params.y;
					vec3 delta = p1 - p2;
					len = length( delta );

				}

				float norm = len / linewidth;

				#ifndef USE_DASH

					#ifdef USE_ALPHA_TO_COVERAGE

						float dnorm = fwidth( norm );
						alpha = 1.0 - smoothstep( 0.5 - dnorm, 0.5 + dnorm, norm );

					#else

						if ( norm > 0.5 ) {

							discard;

						}

					#endif

				#endif

			#else

				#ifdef USE_ALPHA_TO_COVERAGE

					// artifacts appear on some hardware if a derivative is taken within a conditional
					float a = vUv.x;
					float b = ( vUv.y > 0.0 ) ? vUv.y - 1.0 : vUv.y + 1.0;
					float len2 = a * a + b * b;
					float dlen = fwidth( len2 );

					if ( abs( vUv.y ) > 1.0 ) {

						alpha = 1.0 - smoothstep( 1.0 - dlen, 1.0 + dlen, len2 );

					}

				#else

					if ( abs( vUv.y ) > 1.0 ) {

						float a = vUv.x;
						float b = ( vUv.y > 0.0 ) ? vUv.y - 1.0 : vUv.y + 1.0;
						float len2 = a * a + b * b;

						if ( len2 > 1.0 ) discard;

					}

				#endif

			#endif

			#include <logdepthbuf_fragment>
			#include <color_fragment>

			gl_FragColor = vec4( diffuseColor.rgb, alpha );

			#include <tonemapping_fragment>
			#include <colorspace_fragment>
			#include <fog_fragment>
			#include <premultiplied_alpha_fragment>

		}
		`};var tr=class extends gt{constructor(e){super({type:"LineMaterial",uniforms:ho.clone(Qt.line.uniforms),vertexShader:Qt.line.vertexShader,fragmentShader:Qt.line.fragmentShader,clipping:!0}),this.isLineMaterial=!0,this.setValues(e)}get color(){return this.uniforms.diffuse.value}set color(e){this.uniforms.diffuse.value=e}get worldUnits(){return"WORLD_UNITS"in this.defines}set worldUnits(e){e===!0!==this.worldUnits&&(this.needsUpdate=!0),e===!0?this.defines.WORLD_UNITS="":delete this.defines.WORLD_UNITS}get linewidth(){return this.uniforms.linewidth.value}set linewidth(e){this.uniforms.linewidth&&(this.uniforms.linewidth.value=e)}get dashed(){return"USE_DASH"in this.defines}set dashed(e){e===!0!==this.dashed&&(this.needsUpdate=!0),e===!0?this.defines.USE_DASH="":delete this.defines.USE_DASH}get dashScale(){return this.uniforms.dashScale.value}set dashScale(e){this.uniforms.dashScale.value=e}get dashSize(){return this.uniforms.dashSize.value}set dashSize(e){this.uniforms.dashSize.value=e}get dashOffset(){return this.uniforms.dashOffset.value}set dashOffset(e){this.uniforms.dashOffset.value=e}get gapSize(){return this.uniforms.gapSize.value}set gapSize(e){this.uniforms.gapSize.value=e}get opacity(){return this.uniforms.opacity.value}set opacity(e){this.uniforms&&(this.uniforms.opacity.value=e)}get resolution(){return this.uniforms.resolution.value}set resolution(e){this.uniforms.resolution.value.copy(e)}get alphaToCoverage(){return"USE_ALPHA_TO_COVERAGE"in this.defines}set alphaToCoverage(e){this.defines&&(e===!0!==this.alphaToCoverage&&(this.needsUpdate=!0),e===!0?this.defines.USE_ALPHA_TO_COVERAGE="":delete this.defines.USE_ALPHA_TO_COVERAGE)}};var Xp=new hn,Jl=new R,ps=class extends jr{constructor(){super(),this.isLineSegmentsGeometry=!0,this.type="LineSegmentsGeometry";let e=[-1,2,0,1,2,0,-1,1,0,1,1,0,-1,0,0,1,0,0,-1,-1,0,1,-1,0],t=[-1,2,1,2,-1,1,1,1,-1,-1,1,-1,-1,-2,1,-2],n=[0,2,1,2,3,1,2,4,3,4,5,3,4,6,5,6,7,5];this.setIndex(n),this.setAttribute("position",new qe(e,3)),this.setAttribute("uv",new qe(t,2))}applyMatrix4(e){let t=this.attributes.instanceStart,n=this.attributes.instanceEnd;return t!==void 0&&(t.applyMatrix4(e),n.applyMatrix4(e),t.needsUpdate=!0),this.boundingBox!==null&&this.computeBoundingBox(),this.boundingSphere!==null&&this.computeBoundingSphere(),this}setPositions(e){let t;e instanceof Float32Array?t=e:Array.isArray(e)&&(t=new Float32Array(e));let n=this.attributes.instanceStart;if(n!==void 0&&n.count===t.length/6)n.data.array=t,n.data.needsUpdate=!0;else{let s=new Jn(t,6,1);this.setAttribute("instanceStart",new tn(s,3,0)),this.setAttribute("instanceEnd",new tn(s,3,3))}return this.instanceCount=this.attributes.instanceStart.count,this.computeBoundingBox(),this.computeBoundingSphere(),this}setColors(e){let t;e instanceof Float32Array?t=e:Array.isArray(e)&&(t=new Float32Array(e));let n=this.attributes.instanceColorStart;if(n!==void 0&&n.count===t.length/6)n.data.array=t,n.data.needsUpdate=!0;else{let s=new Jn(t,6,1);this.setAttribute("instanceColorStart",new tn(s,3,0)),this.setAttribute("instanceColorEnd",new tn(s,3,3))}return this}fromWireframeGeometry(e){return this.setPositions(e.attributes.position.array),this}fromEdgesGeometry(e){return this.setPositions(e.attributes.position.array),this}fromMesh(e){return this.fromWireframeGeometry(new qr(e.geometry)),this}fromLineSegments(e){let t=e.geometry;return this.setPositions(t.attributes.position.array),this}computeBoundingBox(){this.boundingBox===null&&(this.boundingBox=new hn);let e=this.attributes.instanceStart,t=this.attributes.instanceEnd;e!==void 0&&t!==void 0&&(this.boundingBox.setFromBufferAttribute(e),Xp.setFromBufferAttribute(t),this.boundingBox.union(Xp))}computeBoundingSphere(){this.boundingSphere===null&&(this.boundingSphere=new En),this.boundingBox===null&&this.computeBoundingBox();let e=this.attributes.instanceStart,t=this.attributes.instanceEnd;if(e!==void 0&&t!==void 0){let n=this.boundingSphere.center;this.boundingBox.getCenter(n);let s=0;for(let r=0,o=e.count;r<o;r++)Jl.fromBufferAttribute(e,r),s=Math.max(s,n.distanceToSquared(Jl)),Jl.fromBufferAttribute(t,r),s=Math.max(s,n.distanceToSquared(Jl));this.boundingSphere.radius=Math.sqrt(s),isNaN(this.boundingSphere.radius)&&console.error("THREE.LineSegmentsGeometry.computeBoundingSphere(): Computed radius is NaN. The instanced position data is likely to have NaN values.",this)}}toJSON(){}};var Eu=new tt,Yp=new R,qp=new R,Bt=new tt,kt=new tt,ii=new tt,Au=new R,Tu=new Ye,zt=new Jr,$p=new R,Kl=new hn,Ql=new En,si=new tt,ri,ms;function Zp(i,e,t){return si.set(0,0,-e,1).applyMatrix4(i.projectionMatrix),si.multiplyScalar(1/si.w),si.x=ms/t.width,si.y=ms/t.height,si.applyMatrix4(i.projectionMatrixInverse),si.multiplyScalar(1/si.w),Math.abs(Math.max(si.x,si.y))}function US(i,e){let t=i.matrixWorld,n=i.geometry,s=n.attributes.instanceStart,r=n.attributes.instanceEnd,o=Math.min(n.instanceCount,s.count);for(let a=0,l=o;a<l;a++){zt.start.fromBufferAttribute(s,a),zt.end.fromBufferAttribute(r,a),zt.applyMatrix4(t);let c=new R,h=new R;ri.distanceSqToSegment(zt.start,zt.end,h,c),h.distanceTo(c)<ms*.5&&e.push({point:h,pointOnLine:c,distance:ri.origin.distanceTo(h),object:i,face:null,faceIndex:a,uv:null,uv1:null})}}function FS(i,e,t){let n=e.projectionMatrix,r=i.material.resolution,o=i.matrixWorld,a=i.geometry,l=a.attributes.instanceStart,c=a.attributes.instanceEnd,h=Math.min(a.instanceCount,l.count),d=-e.near;ri.at(1,ii),ii.w=1,ii.applyMatrix4(e.matrixWorldInverse),ii.applyMatrix4(n),ii.multiplyScalar(1/ii.w),ii.x*=r.x/2,ii.y*=r.y/2,ii.z=0,Au.copy(ii),Tu.multiplyMatrices(e.matrixWorldInverse,o);for(let u=0,p=h;u<p;u++){if(Bt.fromBufferAttribute(l,u),kt.fromBufferAttribute(c,u),Bt.w=1,kt.w=1,Bt.applyMatrix4(Tu),kt.applyMatrix4(Tu),Bt.z>d&&kt.z>d)continue;if(Bt.z>d){let E=Bt.z-kt.z,M=(Bt.z-d)/E;Bt.lerp(kt,M)}else if(kt.z>d){let E=kt.z-Bt.z,M=(kt.z-d)/E;kt.lerp(Bt,M)}Bt.applyMatrix4(n),kt.applyMatrix4(n),Bt.multiplyScalar(1/Bt.w),kt.multiplyScalar(1/kt.w),Bt.x*=r.x/2,Bt.y*=r.y/2,kt.x*=r.x/2,kt.y*=r.y/2,zt.start.copy(Bt),zt.start.z=0,zt.end.copy(kt),zt.end.z=0;let y=zt.closestPointToPointParameter(Au,!0);zt.at(y,$p);let x=co.lerp(Bt.z,kt.z,y),f=x>=-1&&x<=1,_=Au.distanceTo($p)<ms*.5;if(f&&_){zt.start.fromBufferAttribute(l,u),zt.end.fromBufferAttribute(c,u),zt.start.applyMatrix4(o),zt.end.applyMatrix4(o);let E=new R,M=new R;ri.distanceSqToSegment(zt.start,zt.end,M,E),t.push({point:M,pointOnLine:E,distance:ri.origin.distanceTo(M),object:i,face:null,faceIndex:u,uv:null,uv1:null})}}}var ec=class extends ot{constructor(e=new ps,t=new tr({color:Math.random()*16777215})){super(e,t),this.isLineSegments2=!0,this.type="LineSegments2"}computeLineDistances(){let e=this.geometry,t=e.attributes.instanceStart,n=e.attributes.instanceEnd,s=new Float32Array(2*t.count);for(let o=0,a=0,l=t.count;o<l;o++,a+=2)Yp.fromBufferAttribute(t,o),qp.fromBufferAttribute(n,o),s[a]=a===0?0:s[a-1],s[a+1]=s[a]+Yp.distanceTo(qp);let r=e.attributes.instanceDistanceStart;if(r!==void 0&&r.count===t.count)r.data.array=s,r.data.needsUpdate=!0;else{let o=new Jn(s,2,1);e.setAttribute("instanceDistanceStart",new tn(o,1,0)),e.setAttribute("instanceDistanceEnd",new tn(o,1,1))}return this}raycast(e,t){let n=this.material.worldUnits,s=e.camera;if(s===null&&!n&&console.error('LineSegments2: "Raycaster.camera" needs to be set in order to raycast against LineSegments2 while worldUnits is set to false.'),n===!1&&(this.material.resolution.x===0||this.material.resolution.y===0))return;let r=e.params.Line2!==void 0&&e.params.Line2.threshold||0;ri=e.ray;let o=this.matrixWorld,a=this.geometry,l=this.material;ms=l.linewidth+r,a.boundingSphere===null&&a.computeBoundingSphere(),Ql.copy(a.boundingSphere).applyMatrix4(o);let c;if(n)c=ms*.5;else{let d=Math.max(s.near,Ql.distanceToPoint(ri.origin));c=Zp(s,d,l.resolution)}if(Ql.radius+=c,ri.intersectsSphere(Ql)===!1)return;a.boundingBox===null&&a.computeBoundingBox(),Kl.copy(a.boundingBox).applyMatrix4(o);let h;if(n)h=ms*.5;else{let d=Math.max(s.near,Kl.distanceToPoint(ri.origin));h=Zp(s,d,l.resolution)}Kl.expandByScalar(h),ri.intersectsBox(Kl)!==!1&&(n?US(this,t):FS(this,s,t))}onBeforeRender(e){let t=this.material.uniforms;t&&t.resolution&&(e.getViewport(Eu),this.material.uniforms.resolution.value.set(Eu.z,Eu.w))}};var OS=7,BS=5,nn=class{constructor(e,t){this.options=t;this.material=new tr({color:e,linewidth:t.width??2.25,dashed:t.dashed??!1,dashSize:OS,gapSize:BS,dashScale:1,worldUnits:!1}),t.clipping&&(this.material.clippingPlanes=t.clipping),fn(this.material,t.dimension,t.layer),this.line=new ec(new ps,this.material),this.line.renderOrder=t.layer,this.line.visible=!1}options;line;material;positions=new Float32Array(0);dashVersion=-1;setSegments(e,t){this.positions=e,this.line.visible=e.length>0,t&&this.line.position.copy(t);let n=new ps;e.length&&n.setPositions(e),this.line.geometry.dispose(),this.line.geometry=n,this.dashVersion=-1}update(e){this.material.resolution.set(e.width,e.height),this.options.dashed&&this.positions.length&&this.dashVersion!==e.version&&(this.dashVersion=e.version,this.measureDashes(e))}dispose(){this.line.geometry.dispose(),this.material.dispose()}measureDashes(e){let t=new Float32Array(this.positions.length/3),n=new R,s=new R,r=new R,o=0;for(let l=0;l<t.length;l+=2)r.fromArray(this.positions,l*3).add(this.line.position),e.toScreen(r,n),r.fromArray(this.positions,l*3+3).add(this.line.position),e.toScreen(r,s),t[l]=o,o+=Math.hypot(s.x-n.x,s.y-n.y),t[l+1]=o;let a=new Jn(t,2,1);this.line.geometry.setAttribute("instanceDistanceStart",new tn(a,1,0)),this.line.geometry.setAttribute("instanceDistanceEnd",new tn(a,1,1))}};function _i(i){let e=i.reduce((s,r)=>s+Math.max(0,r.length-1),0),t=new Float32Array(e*6),n=0;for(let s of i)for(let r=0;r+1<s.length;r++)for(let o of[s[r],s[r+1]])t[n++]=o[0],t[n++]=o[1],t[n++]=o[2]??0;return t}var kS=.24,mo=class{constructor(e,t,n){this.source=e;this.style=t;let s=new pi({color:t.color.color,transparent:!0,opacity:kS,side:Tt});fn(s,n.dimension,$e.fill),this.fill=new ot(new Qe,s),this.fill.renderOrder=$e.fill,this.fill.frustumCulled=!1,this.stroke=new nn(t.color.color,{dashed:t.dashed,dimension:n.dimension,layer:$e.stroke}),this.object.add(this.fill,this.stroke.line),this.refresh()}source;style;object=new mt;stroke;fill;slices=[];refresh(){this.slices=this.source.slices().filter(t=>[t.left,t.right,...t.leftEnds,...t.rightEnds].every(Number.isFinite));let e=this.slices.flatMap(({left:t,right:n,leftEnds:[s,r],rightEnds:[o,a]})=>[t,s,0,n,o,0,n,a,0,t,s,0,n,a,0,t,r,0]);this.fill.geometry.dispose(),this.fill.geometry=new Qe().setAttribute("position",new qe(e,3)),this.stroke.setSegments(_i(this.source.outline?.(this.slices)??[]))}update(e){if(this.stroke.update(e),!this.style.label||!this.slices.length)return;let t=a=>Math.abs(a.leftEnds[1]-a.leftEnds[0]),n=Math.max(...this.slices.map(t)),s=this.slices.filter(a=>t(a)>=n*.6),r=s[Math.floor(s.length/2)]??this.slices[0],o=new R((r.left+r.right)/2,(r.leftEnds[0]+r.leftEnds[1])/2,0);ni(e,o,this.style.label,this.style.color.css,"center")}extent(){return Xi(this.slices.flatMap(({left:e,right:t,leftEnds:n,rightEnds:s})=>[[e,n[0]],[e,n[1]],[t,s[0]],[t,s[1]]]))}drawn(){return this.slices.length>0}dispose(){this.stroke.dispose(),this.fill.geometry.dispose(),this.fill.material.dispose()}},go=class{constructor(e,t,n,s){this.at=e;this.style=n;this.marker=new Yi(n.color.color,s.palette.background.color,{dimension:s.dimension,diameter:10}),this.stroke=t?new nn(n.color.color,{dashed:n.dashed,dimension:s.dimension,layer:$e.stroke}):null,this.stroke&&this.object.add(this.stroke.line),this.object.add(this.marker.object),this.refresh()}at;style;object=new mt;marker;stroke;points=[];refresh(){this.points=this.at().filter(e=>e.every(Number.isFinite)),this.marker.moveAll(this.points),this.stroke?.setSegments(_i(this.points.map(([e,t])=>[[e,0,0],[e,t,0]])))}update(e){this.marker.update(e.pixelRatio),this.stroke?.update(e);let t=this.points[this.points.length-1];this.style.label&&t&&ni(e,new R(t[0],t[1],t[2]??0),this.style.label,this.style.color.css,"beside")}extent(){return Xi(this.points)}drawn(){return this.points.length>0}dispose(){this.marker.dispose(),this.stroke?.dispose()}};function tc(i,e,t,n,s,r,o){let a=null;for(let l=0;l<i.length;l+=6){let c=r.pixelX(i[l]+e),h=r.pixelY(i[l+1]+t),d=r.pixelX(i[l+3]+e),u=r.pixelY(i[l+4]+t),p=d-c,m=u-h,y=p*p+m*m,x=y>0?Math.max(0,Math.min(1,((n-c)*p+(s-h)*m)/y)):0,f=Math.hypot(c+x*p-n,h+x*m-s);f>12||a&&f>=a.distance||(a={x:i[l]+e+x*(i[l+3]-i[l]),y:i[l+1]+t+x*(i[l+4]-i[l+1]),distance:f,...o})}return a}function jp(i){return i.reduce((e,t)=>t&&(!e||t.distance<e.distance)?t:e,null)}function Jp(i,e){return i===e||!!i&&!!e&&i.x===e.x&&i.y===e.y&&i.statement===e.statement}function Kp(i,e,t){return i.view?{x:i.view.worldX(e),y:i.view.worldY(t),statement:null}:null}var zS=Math.cos(5*Math.PI/180),VS=30,GS=.8,Qp=i=>{let e=Math.sin(i*12.9898+78.233)*43758.5453;return e-Math.floor(e)},HS=i=>i.every(Number.isFinite);function WS(i,e){let t=0;for(let n=0;n<i.length;n++)t+=(e[n]-i[n])**2;return Math.sqrt(t)}function XS(i,e,t){let n=0,s=0;for(let a=0;a<i.length;a++)n+=(t[a]-e[a])**2,s+=(i[a]-e[a])*(t[a]-e[a]);let r=n>0?Math.max(0,Math.min(1,s/n)):0,o=0;for(let a=0;a<i.length;a++)o+=(i[a]-e[a]-r*(t[a]-e[a]))**2;return Math.sqrt(o)}function YS(i,e,t){let n=0,s=0,r=0;for(let o=0;o<i.length;o++){let a=e[o]-i[o],l=t[o]-e[o];n+=a*l,s+=a*a,r+=l*l}return s>0&&r>0?n/Math.sqrt(s*r):1}function Ru(i,e,t){let{evaluate:n,measure:s,outside:r,spacing:o,breakLength:a}=t,l=t.minimumDepth??2,c=t.maximumDepth??10,h=t.tolerance??.25,d=t.budget??6e4,u=[],p=[],m=g=>{d--;let b=n(g);return{t:g,point:b,screen:HS(b)?s(b):null}},y=(g,b)=>m(g.t+(b.t-g.t)*(.4+.2*Qp(g.t*7.31+b.t))),x=()=>{p.length>1&&u.push(p),p=[]},f=g=>{g.screen?p.push(g.point):x()},_=(g,b)=>{let I=g,C=b;for(let U=0;U<VS;U++){let F=m((I.t+C.t)/2);F.screen?I=F:C=F}return I},E=(g,b,I,C)=>{if(!g.screen&&!b.screen)return x();if(!g.screen){let L=_(b,g);return x(),f(L),E(L,b,I,1/0)}if(!b.screen){let L=_(g,b);return E(g,L,I,1/0),x()}let U=WS(g.screen,b.screen),F=I>=c||d<=0;if(!F){let L=y(g,b),k=r&&L.screen&&(r(g.screen)&r(b.screen)&r(L.screen))!==0,z=!L.screen||XS(L.screen,g.screen,b.screen)>h||YS(g.screen,L.screen,b.screen)<zS;if(!k&&(I<l||z)){E(g,L,I+1,U),E(L,b,I+1,U);return}}if(F&&U>a&&U>GS*C){x(),f(b);return}f(b)},M=Math.floor(i/o),T=Math.ceil(e/o),w=m(i);f(w);for(let g=M;g<=T;g++){let b=Math.min(e,(g+.5+.5*(Qp(g)-.5))*o);if(b<=w.t)continue;let I=m(b);E(w,I,0,1/0),w=I}return w.t<e&&E(w,m(e),0,1/0),x(),u}function em(i,e,t){let n=0,s=1,r=e[0]-i[0],o=e[1]-i[1],a=[[-r,i[0]-t.minX],[r,t.maxX-i[0]],[-o,i[1]-t.minY],[o,t.maxY-i[1]]];for(let[l,c]of a){if(l===0){if(c<0)return null;continue}let h=c/l;if(l<0){if(h>s)return null;h>n&&(n=h)}else{if(h<n)return null;h<s&&(s=h)}}return[n,s]}var qS=12,tm=1e3,nm=1e3,nc=256,ic=class{constructor(e,t,n){this.source=e;this.style=t;this.context=n;this.stroke=new nn(t.color.color,{dashed:t.dashed,dimension:n.dimension,layer:$e.stroke,clipping:n.clipping})}source;style;context;stroke;positions=new Float32Array(0);origin=new R;sampledVersion=-1;dirty=!0;get object(){return this.stroke.line}refresh(){this.dirty=!0}update(e){(this.dirty||e.view&&e.version!==this.sampledVersion)&&(this.sampledVersion=e.version,this.dirty=!1,this.resample(e.view)),this.stroke.update(e),this.placeLabel(e,this.style.label)}snap(e,t,n){return n.view?tc(this.positions,this.origin.x,this.origin.y,e,t,n.view,{statement:this.style.statement,color:this.style.color.color}):null}drawn(){return this.positions.length>0}extent(e){if(this.source.follows==="x"&&e)return this.heights(e);if(this.source.follows){let[o,a]=this.source.domain();return!Number.isFinite(o)||!Number.isFinite(a)?null:this.source.follows==="x"?{min:[o,0],max:[a,0]}:{min:[0,o],max:[0,a]}}let[t,n]=this.source.domain(),s=[],r=[];for(let o=0;o<=nc;o++){let[a,l]=this.source.evaluate(t+(n-t)*o/nc);Number.isFinite(a)&&Number.isFinite(l)&&(s.push(a),r.push(l))}return s.length?{min:[Math.min(...s),Math.min(...r)],max:[Math.max(...s),Math.max(...r)]}:null}heights([e,t]){let[n,s]=this.source.domain(),r=Math.max(e,n),o=Math.min(t,s);if(!(o>r))return null;let a=[];for(let p=0;p<=nc;p++)a.push(this.source.evaluate(r+(o-r)*p/nc)[1]);let l=a.filter(Number.isFinite).sort((p,m)=>p-m);if(!l.length)return null;let c=p=>l[Math.round(p*(l.length-1))],h=c(.05),d=c(.95),u=Math.max(d-h,1e-9)*3;return{min:[r,Math.max(l[0],h-u)],max:[o,Math.min(l[l.length-1],d+u)]}}dispose(){this.stroke.dispose()}resample(e){let t=e?this.sample2d(e):this.sample3d();this.positions=this.toSegments(t,e),this.stroke.setSegments(this.positions,this.origin)}sample2d(e){let[t,n]=this.source.domain(),s=.5,r=(m,y)=>{let x=(y-m)*s;return[Math.max(t,m-x),Math.min(n,y+x)]},[o,a]=this.source.follows==="x"?r(e.minX,e.maxX):this.source.follows==="y"?r(e.minY,e.maxY):[t,n];if(!(a>o))return[];let l=this.source.follows==="x"?2/e.scaleX:this.source.follows==="y"?2/e.scaleY:(a-o)/tm,c=nm*e.width,h=nm*e.height,d=(m,y)=>Math.max(-y,Math.min(y,m)),u=e.width*s,p=e.height*s;return Ru(o,a,{evaluate:this.source.evaluate,measure:([m,y])=>[d(e.pixelX(m),c),d(e.pixelY(y),h)],outside:([m,y])=>(m<-u?1:0)|(m>e.width+u?2:0)|(y<-p?4:0)|(y>e.height+p?8:0),spacing:l,breakLength:qS})}sample3d(){let[e,t]=this.source.domain();if(!(t>e))return[];let{min:n,max:s}=this.context.box;return Ru(e,t,{evaluate:this.source.evaluate,measure:r=>r.map((o,a)=>(o-n[a])/(s[a]-n[a])*400),spacing:(t-e)/tm,breakLength:40})}toSegments(e,t){if(!t){this.origin.set(0,0,0);let a=[];for(let l of e)for(let c=0;c+1<l.length;c++)a.push(l[c][0],l[c][1],l[c][2]??0,l[c+1][0],l[c+1][1],l[c+1][2]??0);return new Float32Array(a)}this.origin.set(t.centerX,t.centerY,0);let n=(t.maxX-t.minX)*.5,s=(t.maxY-t.minY)*.5,r={minX:t.minX-n,maxX:t.maxX+n,minY:t.minY-s,maxY:t.maxY+s},o=[];for(let a of e)for(let l=0;l+1<a.length;l++){let c=a[l],h=a[l+1],d=em(c,h,r);if(!d)continue;let[u,p]=d;o.push(c[0]+(h[0]-c[0])*u-this.origin.x,c[1]+(h[1]-c[1])*u-this.origin.y,0,c[0]+(h[0]-c[0])*p-this.origin.x,c[1]+(h[1]-c[1])*p-this.origin.y,0)}return new Float32Array(o)}placeLabel(e,t){let n=fs(e,this.positions,this.origin);ds(e,n),t&&jl(e,n,t,this.style.color.css)}};var sc=class{constructor(e,t,n,s=!1){this.at=e;this.style=t;this.handle=s;this.marker=new Yi(t.color.color,n.palette.background.color,{dimension:n.dimension,diameter:s?18:11}),this.refresh()}at;style;handle;marker;position=new R;get object(){return this.marker.object}refresh(){this.position.fromArray(this.at()),this.marker.moveTo(this.position.x,this.position.y,this.position.z)}update(e){this.marker.update(e.pixelRatio),this.style.label&&ni(e,this.position,this.style.label,this.style.color.css,"beside")}snap(e,t,n){let s=n.toScreen(this.position),r=Math.hypot(s.x-e,s.y-t);return r<=12?{x:this.position.x,y:this.position.y,distance:r-.5,statement:this.style.statement,color:this.style.color.color}:null}extent(){return Xi([this.at()])}dispose(){this.marker.dispose()}},gs=class{constructor(e,t,n){this.options=e;this.style=t;if(this.stroke=new nn(t.color.color,{dashed:t.dashed,dimension:n.dimension,layer:$e.stroke}),this.object.add(this.stroke.line),e.fill){let s=new pi({color:t.color.color,transparent:!0,opacity:.18,side:Tt});fn(s,n.dimension,$e.fill),this.fill=new ot(new Qe,s),this.fill.renderOrder=$e.fill,this.object.add(this.fill)}this.refresh()}options;style;object=new mt;stroke;fill=null;positions=new Float32Array(0);points=[];refresh(){this.points=this.options.path();let e=this.points.every(t=>t.every(Number.isFinite));this.positions=e?_i([this.points]):new Float32Array(0),this.stroke.setSegments(this.positions),this.fill&&this.updateFill(e)}update(e){if(this.stroke.update(e),ds(e,fs(e,this.positions,sm)),!this.style.label||!this.options.anchor)return;let{point:t,placement:n}=this.options.anchor();t.every(Number.isFinite)&&ni(e,new R().fromArray(t),this.style.label,this.style.color.css,n)}snap(e,t,n){return n.view?tc(this.positions,0,0,e,t,n.view,{statement:this.style.statement,color:this.style.color.color}):null}extent(){return Xi(this.points)}dispose(){this.stroke.dispose(),this.fill?.geometry.dispose(),this.fill?.material.dispose()}updateFill(e){if(!this.fill)return;let t=this.points.slice(0,-1).map(s=>new R().fromArray(s)),n=e?Xl(t).flat().flatMap(s=>t[s].toArray()):[];this.fill.geometry.dispose(),this.fill.geometry=new Qe().setAttribute("position",new qe(n,3))}},sm=new R,im=12,ZS=4.5,rc=class{constructor(e,t,n){this.ends=e;this.style=t;this.stroke=new nn(t.color.color,{dashed:t.dashed,dimension:n.dimension,layer:$e.stroke});let s=new pi({color:t.color.color,side:Tt});fn(s,n.dimension,$e.stroke),this.head=new ot(new Qe().setAttribute("position",this.headPositions),s),this.head.renderOrder=$e.stroke,this.head.frustumCulled=!1,this.object.add(this.stroke.line,this.head),this.refresh()}ends;style;object=new mt;stroke;head;headPositions=new qe(new Float32Array(9),3);from=new R;to=new R;drawnVersion=-1;refresh(){let[e,t]=this.ends();this.from.fromArray(e),this.to.fromArray(t),this.drawnVersion=-1}update(e){this.drawnVersion!==e.version&&(this.drawnVersion=e.version,this.draw(e)),this.stroke.update(e),ds(e,fs(e,new Float32Array([...this.from.toArray(),...this.to.toArray()]),sm)),this.style.label&&ni(e,this.from.clone().lerp(this.to,.5),this.style.label,this.style.color.css,"beside")}extent(){return Xi([this.from.toArray(),this.to.toArray()])}dispose(){this.stroke.dispose(),this.head.geometry.dispose(),this.head.material.dispose()}draw(e){let t=[this.from,this.to].every(f=>f.toArray().every(Number.isFinite)),n=e.toScreen(this.to),s=e.toScreen(this.from),r=n.x-s.x,o=n.y-s.y,a=Math.hypot(r,o);if(this.head.visible=t&&a>0,!this.head.visible){this.stroke.setSegments(new Float32Array(0));return}let l=r/a,c=o/a,h=Math.min(im,a*.6),d=ZS*h/im,u=n.x-l*h,p=n.y-c*h,m=e.fromScreen(u-c*d,p+l*d,n.z),y=e.fromScreen(u+c*d,p-l*d,n.z),x=e.fromScreen(u+l*1,p+c*1,n.z);this.headPositions.setXYZ(0,this.to.x,this.to.y,this.to.z),this.headPositions.setXYZ(1,m.x,m.y,m.z),this.headPositions.setXYZ(2,y.x,y.y,y.z),this.headPositions.needsUpdate=!0,this.stroke.setSegments(_i([[this.from.toArray(),x.toArray()]]))}},oc=class{constructor(e,t,n){this.text=e;this.at=t;this.color=n;this.refresh()}text;at;color;object=new mt;position=new R;refresh(){this.position.fromArray(this.at())}update(e){this.position.toArray().every(Number.isFinite)&&ni(e,this.position,this.text(),this.color,"center")}extent(){return Xi([this.at()])}dispose(){}};function xo(i,e,t=0,n=2*Math.PI){let s=Math.max(8,Math.ceil(Math.abs(n-t)/(2*Math.PI)*192)),r=[];for(let o=0;o<=s;o++){let a=t+(n-t)*o/s;r.push([i[0]+e*Math.cos(a),i[1]+e*Math.sin(a),i[2]??0])}return r}var jS=`
uniform vec2 halfExtent;
varying vec2 vOffset;
void main() {
  vOffset = position.xy * halfExtent;
  gl_Position = vec4(position.xy, 0.0, 1.0);
}`,JS={"<":"v < 0.0","<=":"v <= 0.0",">":"v > 0.0",">=":"v >= 0.0"},KS=.18,ac=12,QS=7,rm=48;function eM(i,e){let t=Zl(i.value,...i.gradient??[]),n=i.gradient?"vec2 g = gradientAt(p) / scale;":"vec2 g = vec2(dFdx(v), dFdy(v)) * pixelRatio;",s=e==="="?"false":JS[e],r=e==="<"||e==="<="?"1.0":"-1.0";return`
uniform vec2 center;
uniform vec2 scale;
uniform vec3 color;
uniform float halfWidth;
uniform float pixelRatio;
uniform float fill;
uniform float dashed;
uniform vec2 dashPhase;
varying vec2 vOffset;
${t}

float valueAt(vec2 p) {
  float x = p.x;
  float y = p.y;
  return ${i.value.code};
}
${i.gradient?`vec2 gradientAt(vec2 p) {
  float x = p.x;
  float y = p.y;
  return vec2(${i.gradient[0].code}, ${i.gradient[1].code});
}`:""}

float dash(vec2 gradient) {
  vec2 tangent = vec2(-gradient.y, gradient.x);
  float along = abs(tangent.x) >= abs(tangent.y) ? vOffset.x + dashPhase.x : vOffset.y + dashPhase.y;
  float position = mod(along, ${ac.toFixed(1)});
  return clamp(min(position + 0.5, ${QS.toFixed(1)} - position + 0.5), 0.0, 1.0);
}

bool usable(float value) {
  return !isnan(value) && !isinf(value);
}

float changes(vec2 p, float v, vec2 step) {
  float a = valueAt(p + vec2(step.x, 0.0));
  float b = valueAt(p - vec2(step.x, 0.0));
  float c = valueAt(p + vec2(0.0, step.y));
  float d = valueAt(p - vec2(0.0, step.y));
  if (!usable(a) || !usable(b) || !usable(c) || !usable(d)) return 0.0;
  float spread = max(max(abs(a), abs(b)), max(abs(c), abs(d)));
  if (spread > 1e6 * max(abs(v), 1e-6)) return 0.0;
  return (a * v < 0.0 || b * v < 0.0 || c * v < 0.0 || d * v < 0.0) ? 1.0 : 0.0;
}

void main() {
  vec2 p = center + vOffset / scale;
  float v = valueAt(p);
  if (!usable(v)) discard;
  ${n}
  float gradientLength = length(g);
  float distance = abs(v) / max(gradientLength, 1e-30);
  float line = clamp(halfWidth + 0.5 - distance * pixelRatio, 0.0, 1.0);
  if (gradientLength < 1e-12 && abs(v) < 1e-9) line = 1.0;
  if (line < 1.0) line = max(line, changes(p, v, vec2(halfWidth / pixelRatio) / scale));
  if (dashed > 0.0) line *= dash(g);
  float region = 0.0;
  if (${s}) region = fill;
  else if (fill > 0.0) region = fill * clamp(0.5 - ${r} * v / max(gradientLength, 1e-30) * pixelRatio, 0.0, 1.0);
  float alpha = max(line, region);
  if (alpha <= 0.0) discard;
  gl_FragColor = vec4(color, alpha);
  #include <colorspace_fragment>
}`}var lc=class{constructor(e,t,n,s,r){this.value=n;this.style=s;let o={...$l(e.value,...e.gradient??[]),center:{value:new ve},scale:{value:new ve(1,1)},halfExtent:{value:new ve(1,1)},color:{value:s.color.color},halfWidth:{value:1.125},pixelRatio:{value:1},fill:{value:t==="="?0:KS},dashed:{value:s.dashed||t==="<"||t===">"?1:0},dashPhase:{value:new ve}},a=new gt({vertexShader:jS,fragmentShader:eM(e,t),uniforms:o});fn(a,2,t==="="?$e.stroke:$e.region),r.bindings.track(a.uniforms),this.object=new ot(new gi(2,2),a),this.object.frustumCulled=!1,this.object.renderOrder=t==="="?$e.stroke:$e.region}value;style;object;refresh(){}update(e){let t=e.view;if(!t)return;let n=this.object.material.uniforms;n.center.value.set(t.centerX,t.centerY),n.scale.value.set(t.scaleX,t.scaleY),n.halfExtent.value.set(t.width/2,t.height/2),n.pixelRatio.value=e.pixelRatio,n.halfWidth.value=1.125*e.pixelRatio;let s=r=>(r%ac+ac)%ac;n.dashPhase.value.set(s(t.centerX*t.scaleX),s(t.centerY*t.scaleY)),this.style.label&&this.placeLabel(e,this.style.label)}dispose(){this.object.geometry.dispose(),this.object.material.dispose()}placeLabel(e,t){let n=e.view;if(!n)return;let s=rm,r=Math.max(2,Math.round(rm*n.height/n.width)),o=Array.from({length:r+1},(l,c)=>Array.from({length:s+1},(h,d)=>this.value(n.worldX(n.width*d/s),n.worldY(n.height*c/r)))),a=[];for(let l=0;l<r;l++)for(let c=0;c<s;c++){let h=o[l][c],d=o[l][c+1],u=o[l+1][c];(h*d<0||h*u<0)&&a.push({x:n.width*c/s,y:n.height*l/r,dx:h-u,dy:d-h})}a.sort((l,c)=>l.x-c.x),jl(e,a,t,this.style.color.css)}};var nr=`
uniform vec3 surfaceColor;
uniform vec3 lightColor;
uniform vec3 groundColor;
uniform vec3 gridColor;
uniform float specular;
uniform float gridStrength;

vec3 shade(vec3 normal, vec3 toViewer, bool front) {
  vec3 up = normalize((viewMatrix * vec4(0.0, 0.0, 1.0, 0.0)).xyz);
  vec3 key = normalize(vec3(-0.55, 0.65, 0.55));
  float hemisphere = 0.5 + 0.5 * dot(normal, up);
  vec3 ambient = mix(groundColor, lightColor, hemisphere) * 0.5;
  float diffuse = max(dot(normal, key), 0.0) * 0.62;
  float highlight = pow(max(dot(normal, normalize(key + toViewer)), 0.0), 48.0) * specular;
  vec3 base = front ? surfaceColor : surfaceColor * 0.86;
  return base * (ambient + lightColor * diffuse) + lightColor * highlight;
}

float gridLine(float coordinate, float width) {
  float distance = abs(fract(coordinate - 0.5) - 0.5);
  return 1.0 - smoothstep(0.0, max(1.2 * width, 1e-6), distance);
}

vec3 withGrid(vec3 color, float line) {
  return mix(color, gridColor, line * gridStrength);
}
`,om=new Ge(1,1,1);function ir(i,e,t=.4){let n=e.dark?i.clone():i.clone().lerp(om,t);return{surfaceColor:{value:n},lightColor:{value:e.surfaceLight.color},groundColor:{value:new Ge(e.dark?3817290:9080729)},gridColor:{value:e.dark?n.clone().lerp(om,.6):n.clone().multiplyScalar(.35)},specular:{value:e.dark?.25:0},gridStrength:{value:e.dark?.3:.4}}}var am=128,tM=`
varying vec3 vPosition;
void main() {
  vPosition = position;
  gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
}`;function nM(i){let e=Zl(i.value,...i.gradient??[]),t=i.gradient?`vec3 gradientAt(vec3 p, float h) {
  float x = p.x;
  float y = p.y;
  float z = p.z;
  return vec3(${i.gradient.map(n=>n.code).join(", ")});
}`:`vec3 gradientAt(vec3 p, float h) {
  return vec3(
    valueAt(p + vec3(h, 0.0, 0.0)) - valueAt(p - vec3(h, 0.0, 0.0)),
    valueAt(p + vec3(0.0, h, 0.0)) - valueAt(p - vec3(0.0, h, 0.0)),
    valueAt(p + vec3(0.0, 0.0, h)) - valueAt(p - vec3(0.0, 0.0, h)));
}`;return`
uniform vec3 boxMin;
uniform vec3 boxMax;
uniform vec3 origin;
uniform vec3 contentScale;
uniform vec3 gridStep;
uniform mat4 contentToClip;
uniform mat4 contentToView;
uniform mat3 normalToView;
uniform float pixelAngle;
varying vec3 vPosition;
${e}
${nr}

float valueAt(vec3 p) {
  float x = p.x;
  float y = p.y;
  float z = p.z;
  return ${i.value.code};
}

${t}

float hash(vec2 p) {
  return fract(sin(dot(p, vec2(12.9898, 78.233))) * 43758.5453);
}

void main() {
  vec3 direction = normalize(vPosition - origin);
  vec3 inverseDirection = 1.0 / direction;
  vec3 first = (boxMin - origin) * inverseDirection;
  vec3 second = (boxMax - origin) * inverseDirection;
  vec3 nearest = min(first, second);
  vec3 farthest = max(first, second);
  float near = max(max(max(nearest.x, nearest.y), nearest.z), 0.0);
  float far = min(min(farthest.x, farthest.y), farthest.z);
  if (far <= near) discard;
  float step = (far - near) / float(${am});
  float jitter = hash(gl_FragCoord.xy);
  float ta = near;
  float fa = valueAt(origin + direction * ta);
  float tb = ta;
  float fb = fa;
  bool hit = false;
  for (int i = 1; i <= ${am}; i++) {
    tb = min(near + step * (float(i) + jitter - 0.5), far);
    fb = valueAt(origin + direction * tb);
    if (fa * fb < 0.0) {
      hit = true;
      break;
    }
    ta = tb;
    fa = fb;
  }
  if (!hit) discard;
  for (int i = 0; i < 8; i++) {
    float tm = i < 2 ? ta + (tb - ta) * fa / (fa - fb) : 0.5 * (ta + tb);
    float fm = valueAt(origin + direction * tm);
    if (fa * fm < 0.0) {
      tb = tm;
      fb = fm;
    } else {
      ta = tm;
      fa = fm;
    }
  }
  float t = ta + (tb - ta) * clamp(fa / (fa - fb), 0.0, 1.0);
  vec3 point = origin + direction * t;
  vec4 clip = contentToClip * vec4(point, 1.0);
  gl_FragDepth = 0.5 * clip.z / clip.w + 0.5;
  vec3 viewPosition = (contentToView * vec4(point, 1.0)).xyz;
  float pixel = length(viewPosition) * pixelAngle;
  vec3 gradient = gradientAt(point, pixel / max(max(contentScale.x, contentScale.y), contentScale.z));
  vec3 normal = normalize(normalToView * gradient);
  vec3 contentNormal = normalize(gradient);
  vec3 tangential = sqrt(max(1.0 - contentNormal * contentNormal, 0.0));
  vec3 toViewer = normalize(-viewPosition);
  bool front = dot(normal, toViewer) >= 0.0;
  if (!front) normal = -normal;
  vec3 color = shade(normal, toViewer, front);
  vec3 width = pixel * tangential / (contentScale * gridStep * max(abs(dot(normal, toViewer)), 0.15));
  vec3 coordinate = point / gridStep;
  float line = max(max(gridLine(coordinate.x, width.x), gridLine(coordinate.y, width.y)), gridLine(coordinate.z, width.z));
  gl_FragColor = vec4(withGrid(color, line), 1.0);
  #include <colorspace_fragment>
}`}var sr=class{constructor(e,t,n){this.context=n;let{min:s,max:r}=n.box,o=[0,1,2].map(c=>r[c]-s[c]),a=new jn(o[0],o[1],o[2]);a.translate((s[0]+r[0])/2,(s[1]+r[1])/2,(s[2]+r[2])/2);let l=new gt({vertexShader:tM,fragmentShader:nM(e),uniforms:{...$l(e.value,...e.gradient??[]),...ir(t.color.color,n.palette),boxMin:{value:new R(s[0],s[1],s[2])},boxMax:{value:new R(r[0],r[1],r[2])},origin:{value:new R},contentScale:{value:new R(1,1,1)},gridStep:{value:new R().fromArray(n.steps.map(c=>c.major))},contentToClip:{value:new Ye},contentToView:{value:new Ye},normalToView:{value:new Ue},pixelAngle:{value:.001}}});n.bindings.track(l.uniforms),this.object=new ot(a,l),this.object.renderOrder=$e.surface,this.object.frustumCulled=!1}context;object;matrix=new Ye;refresh(){}update(e){let t=e.camera;if(!(t instanceof Ft))return;let n=this.object.material.uniforms,s=n.origin.value;this.object.worldToLocal(s.copy(t.position));let{min:r,max:o}=this.context.box,a=[0,1,2].every(l=>s.getComponent(l)>r[l]&&s.getComponent(l)<o[l]);this.object.material.side=a?Ot:Kn,this.matrix.multiplyMatrices(t.matrixWorldInverse,this.object.matrixWorld),n.contentToView.value.copy(this.matrix),n.contentToClip.value.multiplyMatrices(t.projectionMatrix,this.matrix),n.normalToView.value.getNormalMatrix(this.matrix),n.contentScale.value.setFromMatrixScale(this.object.matrixWorld),n.pixelAngle.value=2*Math.tan(t.fov*Math.PI/360)/(e.height*e.pixelRatio)}dispose(){this.object.geometry.dispose(),this.object.material.dispose()}};var yo=48,iM=`
uniform mat4 placement;
varying vec3 vNormal;
varying vec3 vViewPosition;
varying vec3 vPosition;
void main() {
  vPosition = (placement * vec4(position, 1.0)).xyz;
  vNormal = normalMatrix * normal;
  vec4 viewPosition = modelViewMatrix * vec4(position, 1.0);
  vViewPosition = viewPosition.xyz;
  gl_Position = projectionMatrix * viewPosition;
}`,sM=`
uniform vec3 boxMin;
uniform vec3 boxMax;
uniform float opacity;
varying vec3 vNormal;
varying vec3 vViewPosition;
varying vec3 vPosition;
${nr}
void main() {
  if (any(lessThan(vPosition, boxMin)) || any(greaterThan(vPosition, boxMax))) discard;
  vec3 normal = normalize(vNormal);
  if (!gl_FrontFacing) normal = -normal;
  /* A body is small next to a surface: it keeps more of its own colour, or blue and gray look the same. */
  gl_FragColor = vec4(mix(shade(normal, normalize(-vViewPosition), true), surfaceColor, 0.35), opacity);
  #include <colorspace_fragment>
}`,Cu=i=>Array.from({length:yo+1},(e,t)=>{let n=2*Math.PI*t/yo;return[Math.cos(n),Math.sin(n),i]}),rM=[0,1,2].flatMap(i=>[-.5,.5].flatMap(e=>[-.5,.5].map(t=>[-.5,.5].map(n=>{let s=[e,t];return s.splice(i,0,n),s})))),lm={sphere:{geometry:()=>new Yr(1,yo,yo/2),edges:[]},box:{geometry:()=>new jn(1,1,1),edges:rM},cylinder:{geometry:()=>cm(1),edges:[Cu(0),Cu(1)]},cone:{geometry:()=>cm(0),edges:[Cu(0)]}};function cm(i){return new Vr(i,1,1,yo).rotateX(Math.PI/2).translate(0,0,.5)}var cc=class{constructor(e,t,n,s,r){this.solid=e;this.read=t;this.style=n;this.context=s;let o=ir(n.color.color,s.palette,.12),{min:a,max:l}=s.box,c=d=>new R().fromArray([0,1,2].map(u=>(d<0?a:l)[u]+d*(l[u]-a[u])*1e-4)),h=new gt({vertexShader:iM,fragmentShader:sM,side:Tt,transparent:r<1,depthWrite:r===1,forceSinglePass:!1,polygonOffset:!0,polygonOffsetFactor:1,polygonOffsetUnits:1,uniforms:{...o,opacity:{value:r},placement:{value:new Ye},boxMin:{value:c(-1)},boxMax:{value:c(1)}}});this.mesh=new ot(e.type==="prism"?new Qe:lm[e.type].geometry(),h),this.mesh.matrixAutoUpdate=!1,this.mesh.renderOrder=$e.surface,this.stroke=new nn(o.gridColor.value,{width:1.25,dashed:n.dashed,dimension:3,layer:$e.stroke,clipping:s.clipping}),this.object.add(this.mesh,this.stroke.line),this.refresh()}solid;read;style;context;object=new mt;mesh;stroke;edges=new Float32Array(0);bounds=null;refresh(){if(this.bounds=Qs(this.solid,this.read),this.object.visible=this.bounds!==null,!!this.bounds){if(this.solid.type==="prism")this.buildPrism(this.solid);else{let e=bu(this.solid,this.read);if(!e)return;this.mesh.matrix.copy(e),this.mesh.matrixWorldNeedsUpdate=!0,this.mesh.material.uniforms.placement.value.copy(e),this.edges=_i(lm[this.solid.type].edges.map(t=>t.map(n=>new R().fromArray(n).applyMatrix4(e).toArray())))}this.stroke.setSegments(this.edges)}}update(e){if(!this.bounds||(this.stroke.update(e),ds(e,fs(e,this.edges,oM)),!this.style.label))return;let[t,n,s]=this.bounds;Wp(e,t.flatMap(r=>n.flatMap(o=>s.map(a=>new R(r,o,a)))),this.style.label,this.style.color.css)}drawn(){let{min:e,max:t}=this.context.box;return!!this.bounds&&this.bounds.every(([n,s],r)=>s>=e[r]&&n<=t[r])}dispose(){this.mesh.geometry.dispose(),this.mesh.material.dispose(),this.stroke.dispose()}buildPrism(e){let t=Su(e,this.read);if(!t)return;let{outline:n,by:s}=t,r=n.map(c=>c.clone().add(s)),o=[];for(let[c,h,d]of Xl(n))o.push(n[c],n[d],n[h],r[c],r[h],r[d]);n.forEach((c,h)=>{let d=(h+1)%n.length;o.push(c,n[d],r[d],c,r[d],r[h])});let a=new Qe().setAttribute("position",new qe(o.flatMap(c=>c.toArray()),3));a.computeVertexNormals(),this.mesh.geometry.dispose(),this.mesh.geometry=a;let l=c=>[...c,c[0]].map(h=>h.toArray());this.edges=_i([l(n),l(r),...n.map((c,h)=>[c.toArray(),r[h].toArray()])])}},oM=new R;var aM=[[1,12],[1,6],[1,4],[1,3],[1,2],[1,1],[2,1],[5,1],[10,1]],hm=i=>i.replace("-","\u2212");function vi(i){let e=Math.floor(Math.log10(i)),t=10**e,n=[1,2,5,10].find(a=>a*t>=i*(1-1e-9))??10,s=n===10?1:n,r=n===10?e+1:e,o=s*10**r;return{major:o,minor:o/(s===2?4:5),format:a=>lM(a*s,r)}}function lM(i,e){if(i===0)return"0";if(Math.log10(Math.abs(i))+e>=6||e<=-6){let r=String(Math.abs(i)).replace(/0+$/,""),o=e+String(Math.abs(i)).length-1,a=r.length>1?`${r[0]}.${r.slice(1)}`:r;return`${i<0?"\u2212":""}${a}\xD710${cM(o)}`}if(e>=0)return hm(`${i}${"0".repeat(e)}`);let n=String(Math.abs(i)).padStart(-e+1,"0"),s=`${n.slice(0,e)}.${n.slice(e)}`.replace(/\.?0+$/,"");return`${i<0?"\u2212":""}${s}`}function cM(i){let e="\u2070\xB9\xB2\xB3\u2074\u2075\u2076\u2077\u2078\u2079";return String(i).replace("-","\u207B").replace(/\d/g,t=>e[Number(t)])}function hM(i){let e=aM.find(([r,o])=>Math.PI*r/o>=i);if(!e){let r=vi(i/Math.PI);return{major:r.major*Math.PI,minor:r.minor*Math.PI,format:o=>um(r.format(o))}}let[t,n]=e,s=Math.PI*t/n;return s>3*i?vi(i):{major:s,minor:s/(n>1?2:t===5?5:4),format:r=>uM(r*t,n)}}function um(i){return i==="0"?"0":i==="1"?"\u03C0":i==="\u22121"?"\u2212\u03C0":`${i}\u03C0`}function uM(i,e){if(i===0)return"0";let t=dm(Math.abs(i),e),n=i/t,s=e/t;return`${um(n===1?"1":n===-1?"\u22121":hm(String(n)))}${s===1?"":`/${s}`}`}function dm(i,e){return e===0?i:dm(e,i%e)}var _o=class{constructor(e,t=80,n=[50,160]){this.pi=e;this.target=t;this.band=n}pi;target;band;step=null;choose(e){let t=this.step?this.step.major*e:0;if(!this.step||t<this.band[0]||t>this.band[1]){let n=this.target/e;this.step=this.pi?hM(n):vi(n)}return this.step}};var Yt=96,dM=`
attribute vec2 parameter;
varying vec2 vParameter;
varying vec3 vNormal;
varying vec3 vViewPosition;
varying vec3 vPosition;
void main() {
  vParameter = parameter;
  vPosition = position;
  vNormal = normalMatrix * normal;
  vec4 viewPosition = modelViewMatrix * vec4(position, 1.0);
  vViewPosition = viewPosition.xyz;
  gl_Position = projectionMatrix * viewPosition;
}`,fM=`
uniform vec3 boxMin;
uniform vec3 boxMax;
uniform vec2 parameterStep;
varying vec2 vParameter;
varying vec3 vNormal;
varying vec3 vViewPosition;
varying vec3 vPosition;
${nr}
void main() {
  if (any(lessThan(vPosition, boxMin)) || any(greaterThan(vPosition, boxMax))) discard;
  vec3 toViewer = normalize(-vViewPosition);
  vec3 normal = normalize(vNormal);
  if (!gl_FrontFacing) normal = -normal;
  vec3 color = shade(normal, toViewer, gl_FrontFacing);
  color = mix(color * 0.93, vec3(1.0), 0.3 * clamp((vPosition.z - boxMin.z) / (boxMax.z - boxMin.z), 0.0, 1.0));  // higher is lighter
  vec2 coordinate = vParameter / parameterStep;
  vec2 width = fwidth(coordinate);
  color = withGrid(color, max(gridLine(coordinate.x, width.x), gridLine(coordinate.y, width.y)));
  gl_FragColor = vec4(color, 1.0);
  #include <colorspace_fragment>
}`,hc=class{constructor(e,t,n){this.source=e;this.style=t;let s=new Qe;s.setAttribute("position",new Jt(this.positions,3)),s.setAttribute("parameter",new Jt(this.parameters,2)),s.setIndex(new Jt(this.indices,1));let{min:r,max:o}=n.box,a=c=>new R().fromArray([0,1,2].map(h=>(c<0?r:o)[h]+c*(o[h]-r[h])*1e-4)),l=new gt({vertexShader:dM,fragmentShader:fM,side:Tt,uniforms:{...ir(t.color.color,n.palette),boxMin:{value:a(-1)},boxMax:{value:a(1)},parameterStep:{value:new ve(1,1)}}});this.object=new ot(s,l),this.object.renderOrder=$e.surface,this.refresh()}source;style;object;positions=new Float32Array((Yt+1)**2*3);parameters=new Float32Array((Yt+1)**2*2);indices=new Uint32Array(Yt*Yt*6);labelPoint=new R;refresh(){let[[e,t],[n,s]]=this.source.domains(),r=[];for(let h=0;h<=Yt;h++)for(let d=0;d<=Yt;d++){let u=e+(t-e)*d/Yt,p=n+(s-n)*h/Yt,m=this.source.evaluate(u,p),y=h*(Yt+1)+d,x=m.every(Number.isFinite);r[y]=x,this.positions.set(x?m:[0,0,0],y*3),this.parameters.set([u,p],y*2)}let o=0;for(let h=0;h<Yt;h++)for(let d=0;d<Yt;d++){let u=h*(Yt+1)+d,p=u+1,m=u+Yt+1,y=m+1;r[u]&&r[p]&&r[y]&&(this.indices.set([u,p,y],o),o+=3),r[u]&&r[y]&&r[m]&&(this.indices.set([u,y,m],o),o+=3)}this.indices.fill(0,o);let a=this.object.geometry;a.setDrawRange(0,o),a.attributes.position.needsUpdate=!0,a.attributes.parameter.needsUpdate=!0,a.index&&(a.index.needsUpdate=!0),a.computeVertexNormals(),a.computeBoundingSphere();let l=h=>vi(Math.abs(h)/8||1).major;this.object.material.uniforms.parameterStep.value.set(l(t-e),l(s-n));let c=Math.round(Yt*.75)*(Yt+1)+Math.round(Yt*.75);this.labelPoint.fromArray(r[c]?this.positions:[NaN,NaN,NaN],r[c]?c*3:0)}update(e){this.style.label&&Number.isFinite(this.labelPoint.x)&&ni(e,this.labelPoint,this.style.label,this.style.color.css,"beside")}dispose(){this.object.geometry.dispose(),this.object.material.dispose()}};var fm=[0,2*Math.PI],pM=[-2,2],Pu=240,mM=400;function pm(i,e){let t=[],n=[];return i.statements.forEach((s,r)=>{if(!s.attributes.hidden)try{let o=gM(s,r,e,i);o&&t.push({index:r,element:o})}catch(o){n.push({index:r,message:o instanceof Error?o.message:String(o)})}}),{built:t,failed:n}}function gM(i,e,t,n){let{bindings:s,dimension:r,box:o}=t,a=f=>{let _=Bo(f,n);return()=>_(t.values())},l=i.attributes.label===void 0?void 0:a(i.attributes.label),c=()=>({statement:e,color:t.swatches[e]??t.palette.foreground,dashed:i.attributes.dashed??!1,get label(){return l?.()}}),h=(f,_)=>{if(!f)return()=>_;let E=s.constant(f.min),M=s.constant(f.max);return()=>[E(),M()]},d=f=>{let _=["x","y","z"].indexOf(f);return[o.min[_],o.max[_]]},u=f=>{let _=f.coords.map(E=>s.constant(E));return()=>[_[0]?.()??NaN,_[1]?.()??NaN,_[2]?.()??0]},p=f=>new ic(f,c(),t),m=(f,_,E,M)=>{let T=s.function(f,[_]);return p({follows:E,domain:h(M,[-1/0,1/0]),evaluate:E==="x"?w=>[w,T(w)]:w=>[T(w),w]})},y=f=>new hc(f,c(),t),x=(f,_,E)=>{let[M,T]=["x","y","z"].filter(b=>b!==_),w=s.function(f,[M,T]),g=[h(E[M],d(M)),h(E[T],d(T))];return y({domains:()=>[g[0](),g[1]()],evaluate:(b,I)=>{let C=w(b,I);return _==="z"?[b,I,C]:_==="y"?[b,C,I]:[C,b,I]}})};switch(i.type){case"explicit":return r===3?x(i.body,i.axis,i.domains):i.axis==="z"?null:i.axis==="y"?m(i.body,"x","x",i.domains.x):m(i.body,"y","y",i.domains.y);case"function":return i.plotted?i.params.length===1&&r===2?m(i.body,i.params[0],"x",i.domains[i.params[0]]):i.params.length===2&&r===3?x(i.body,"z",i.domains):null:null;case"polar":{if(r===3)return null;let f=s.function(i.body,["theta"]);return p({follows:null,domain:h(i.domains.theta,fm),evaluate:_=>{let E=f(_);return[E*Math.cos(_),E*Math.sin(_)]}})}case"parametric":{let{components:f,variables:_,domains:E}=i;if(_.length===1){let M=f.map(T=>s.function(T,_));return r===2&&M.length!==2?null:p({follows:null,domain:h(E[_[0]],fm),evaluate:T=>M.map(w=>w(T))})}if(_.length===2&&f.length===3&&r===3){let M=f.map(w=>s.function(w,_)),T=_.map(w=>h(E[w],pM));return y({domains:()=>[T[0](),T[1]()],evaluate:(w,g)=>[M[0](w,g),M[1](w,g),M[2](w,g)]})}return null}case"implicit":{let f=s.difference(i.left,i.right);return i.dimension===2&&r===2?new lc(s.field(f,["x","y"]),i.comparison,s.function(f,["x","y"]),c(),t):i.dimension===3&&r===3&&i.comparison==="="?new sr(s.field(f,["x","y","z"]),c(),t):null}case"point":return new sc(u(i.point),c(),t,t.handles.has(e));case"points":{let f=i.points.map(u);return new go(()=>f.map(_=>_()),!1,c(),t)}case"area":{let f=s.function(i.body,["x"]),_=i.base?s.function(i.base,["x"]):()=>0,E=h(i.domain,[0,1]);return new mo({slices:()=>{let[M,T]=E();return Array.from({length:Pu},(w,g)=>{let b=M+(T-M)*g/Pu,I=M+(T-M)*(g+1)/Pu;return{left:b,right:I,leftEnds:[_(b),f(b)],rightEnds:[_(I),f(I)]}})}},c(),t)}case"bars":{let f=s.function(i.body,["x"]),_=h(i.domain,[0,1]),E=s.constant(i.step),M=T=>{let[w,g]=_(),b=E(),I=Math.floor((g-w)/b+1e-9)+(T?1:0);return b>0&&I>0&&I<=mM?Array.from({length:I},(C,U)=>w+U*b):[]};return i.stems?new go(()=>M(!0).map(T=>[T,f(T),0]),!0,c(),t):new mo({slices:()=>M(!1).map(T=>{let w=T+E(),g=f((T+w)/2);return{left:T,right:w,leftEnds:[0,g],rightEnds:[0,g]}}),outline:T=>T.map(({left:w,right:g,leftEnds:[b,I]})=>[[w,b,0],[w,I,0],[g,I,0],[g,b,0]])},c(),t)}case"segment":{let f=u(i.from),_=u(i.to);return new gs({path:()=>[f(),_()],anchor:()=>({point:f().map((E,M)=>(E+_()[M])/2),placement:"beside"})},c(),t)}case"vector":{let f=u(i.from),_=u(i.to);return new rc(()=>[f(),_()],c(),t)}case"circle":{let f=u(i.center),_=s.constant(i.radius);return new gs({path:()=>xo(f(),_()),anchor:()=>({point:xo(f(),_(),Math.PI/4,Math.PI/4)[0],placement:"beside"})},c(),t)}case"arc":{let f=u(i.center),_=s.constant(i.radius),E=s.constant(i.from),M=s.constant(i.to);return new gs({path:()=>xo(f(),_(),E(),M()),anchor:()=>{let T=(E()+M())/2;return{point:xo(f(),_(),T,T)[0],placement:"beside"}}},c(),t)}case"polygon":{let f=i.points.map(u);return new gs({path:()=>{let _=f.map(E=>E());return _.length?[..._,_[0]]:[]},anchor:()=>{let _=f.map(E=>E());return{point:[0,1,2].map(E=>_.reduce((M,T)=>M+T[E],0)/_.length),placement:"center"}},fill:!0},c(),t)}case"label":{let f=i.attributes.color?t.palette.pick(i.attributes.color).css:t.palette.foreground.css;return new oc(a(i.text),u(i.at),f)}case"sphere":case"box":case"cylinder":case"cone":case"prism":{let f=new Map,_=E=>{let M=f.get(E)??s.constant(E);return f.set(E,M),M()};return new cc(i,_,c(),t,i.attributes.opacity??1)}case"parameter":case"motion":case"view":return null}}var vo=["x","y","z"],mm=[-3,3],xM=[-8,8],Du=25,gm=32,xm=256,yM=[0,2*Math.PI],_M=[-2,2];function ym(i){switch(i.type){case"point":return[i.point];case"segment":case"vector":return[i.from,i.to];case"points":case"polygon":return i.points;default:return[]}}var rr=class{intervals=[null,null,null];add(e,t){if(!t)return;let n=this.intervals[e];this.intervals[e]=n?[Math.min(n[0],t[0]),Math.max(n[1],t[1])]:t}};function Iu(i){let e=i.filter(Number.isFinite).sort((r,o)=>r-o);if(!e.length)return null;let t=[e[0],e[e.length-1]],n=r=>e[Math.round(r*(e.length-1))],s=[n(.02),n(.98)];return t[1]-t[0]>100*Math.max(s[1]-s[0],1e-9)?s:t}function Lu(i,e){if(!i)return null;let t=i[1]-i[0],n=t>0?t*e:Math.max(1,Math.abs(i[0])*e),s=vi((t+2*n)/20).major,r=o=>Number((o*s).toPrecision(12));return[r(Math.floor((i[0]-n)/s+1e-9)),r(Math.ceil((i[1]+n)/s-1e-9))]}function _m(i,e,t){for(let n=0;n<=e;n++)for(let s=0;s<=e;s++){let r=i[0][0]+(i[0][1]-i[0][0])*n/e,o=i[1][0]+(i[1][1]-i[1][0])*s/e;t([r,o])}}function vm(i,e){let t=Du+1,n=(l,c)=>e[l][0]+(e[l][1]-e[l][0])*c/Du,s=new Float64Array(t*t*t);for(let l=0;l<t;l++)for(let c=0;c<t;c++)for(let h=0;h<t;h++)s[(l*t+c)*t+h]=i(n(0,l),n(1,c),n(2,h));let r=[1/0,1/0,1/0],o=[-1/0,-1/0,-1/0],a=(l,c,h)=>{[l,c,h].forEach((d,u)=>{r[u]=Math.min(r[u],n(u,d)),o[u]=Math.max(o[u],n(u,d))})};for(let l=0;l<t;l++)for(let c=0;c<t;c++)for(let h=0;h<t;h++){let d=s[(l*t+c)*t+h],u=[[l+1,c,h],[l,c+1,h],[l,c,h+1]];for(let[p,m,y]of u)p>=t||m>=t||y>=t||!(d*s[(p*t+m)*t+y]<0)||(a(l,c,h),a(p,m,y))}return r[0]<=o[0]?r.map((l,c)=>[l,o[c]]):null}function vM(i,e){let t=vo.map(r=>e[r]??xM),n=vm(i,t);if(!n)return null;let s=n.map(([r,o],a)=>{if(e[vo[a]])return t[a];let l=(t[a][1]-t[a][0])/Du;return[r-l,o+l]});return vm(i,s)??n}function bm(i,e,t){let n=(u,p)=>{if(!u)return p;let m=[e.constant(u.min)(),e.constant(u.max)()];return m.every(Number.isFinite)&&m[1]>m[0]?m:p},s=new rr,r=new rr,o=new rr,a=[];for(let u of i.statements)if(u.type==="explicit"||u.type==="function"&&u.plotted&&u.params.length===2){let p=u.type==="explicit"?vo.indexOf(u.axis):2,m=[0,1,2].filter(f=>f!==p),y=u.type==="function"?u.params:m.map(f=>vo[f]),x=y.map(f=>u.domains[f]?n(u.domains[f],mm):null);x.forEach((f,_)=>s.add(m[_],f)),a.push({axis:p,others:m,evaluate:e.function(u.body,y),domains:x})}else if(u.type==="parametric"){let p=u.components.map(y=>e.function(y,u.variables)),m=[];if(u.variables.length===1){let[y,x]=n(u.domains[u.variables[0]],yM);for(let f=0;f<=xm;f++)m.push(p.map(_=>_(y+(x-y)*f/xm)))}else u.variables.length===2&&_m(u.variables.map(y=>n(u.domains[y],_M)),gm,y=>m.push(p.map(x=>x(...y))));[0,1,2].forEach(y=>r.add(y,Iu(m.map(x=>x[y]??0))))}else if(Mi(u))u.attributes.hidden||Qs(u,p=>e.constant(p)())?.forEach((p,m)=>r.add(m,p));else if(ym(u).length){let p=ym(u).map(m=>m.coords.map(y=>e.constant(y)()));[0,1,2].forEach(m=>r.add(m,Iu(p.map(y=>y[m]??0))))}else u.type==="implicit"&&u.dimension===3&&u.comparison==="="&&vM(e.function(e.difference(u.left,u.right),["x","y","z"]),t)?.forEach((m,y)=>o.add(y,Lu(m,.15)));let l=(u,p)=>{let m=t[vo[u]];if(m)return m;let y=new rr;return y.add(0,s.intervals[u]),y.add(0,Lu(r.intervals[u],.1)),y.add(0,o.intervals[u]),y.add(0,Lu(p,.1)),y.intervals[0]??mm},c=[0,1,2].map(u=>l(u,null)),h=[[],[],[]];for(let{axis:u,others:p,evaluate:m,domains:y}of a)_m(p.map((x,f)=>y[f]??c[x]),gm,([x,f])=>h[u].push(m(x,f)));let d=[0,1,2].map(u=>l(u,Iu(h[u])));return{min:[d[0][0],d[1][0],d[2][0]],max:[d[0][1],d[1][1],d[2][1]]}}function uc(i,e){return i.ctrlKey||i.metaKey||e.ownerDocument.activeElement===e}function Sm(i){i.tabIndex=0,i.classList.add("plot-view")}var bM=(i,e)=>i.left<e.right&&e.left<i.right&&i.top<e.bottom&&e.top<i.bottom,dc=null;function wm(i){dc=i}var Mm=i=>dc!==null&&i.includes("$"),Nu=i=>i.includes("$")?i.replace(/\$/g,""):i,fc=class{element=document.createElement("div");spans=[];texts=[];placed=[];reserved=[];waiting=[];obstacles=[];shown=0;pixelRatio=1;measure=null;widths=new Map;constructor(e){Object.assign(this.element.style,{position:"absolute",inset:"0",overflow:"hidden",pointerEvents:"none",fontSize:"13.5px",lineHeight:"1.2",fontVariantNumeric:"tabular-nums",whiteSpace:"nowrap"}),e.append(this.element)}setHalo(e){this.element.style.textShadow=`0 0 3px ${e}, 0 0 3px ${e}, 0 0 2px ${e}, 0 0 1px ${e}`}begin(e){this.placed=[],this.reserved=[],this.waiting=[],this.obstacles=[],this.pixelRatio=e}add(e){this.placed.push({opacity:1,...e})}choose(e){e.length&&this.waiting.push(e)}block(e){for(let t of e)this.obstacles.push(t)}settle(e,t){for(let n of this.waiting){let s=(o,a)=>{let l=this.bounds(o),c=Math.max(0,-l.left,-l.top,l.right-e,l.bottom-t),h=[...this.reserved,...this.placed.map(u=>this.bounds(u))].filter(u=>bM(l,u)).length,d=this.obstacles.reduce((u,{x:p,y:m})=>u+(p>l.left&&p<l.right&&m>l.top&&m<l.bottom?1:0),0);return c*50+h*150+Math.min(d,30)*4+a},r=n.map(s);this.add(n[r.indexOf(Math.min(...r))])}this.waiting=[]}reserve(e){this.reserved.push(e)}commit(e,t){this.settle(e,t);let n=s=>Math.round(s*this.pixelRatio)/this.pixelRatio;this.placed.forEach((s,r)=>{this.pullIn(s,e,t);let o=this.spans[r]??this.createSpan();this.texts[r]!==s.text&&(this.texts[r]=s.text,Mm(s.text)?o.innerHTML=dc(s.text):o.textContent=Nu(s.text)),o.style.transform=`translate(${n(s.x)}px, ${n(s.y)}px) translate(${-s.alignX*100}%, ${-s.alignY*100}%)`,o.style.color=s.color,o.style.opacity=String(s.opacity),r>=this.shown&&(o.style.display="")});for(let s=this.placed.length;s<this.shown;s++)this.spans[s].style.display="none";this.shown=this.placed.length}draw(e,t,n){let s=getComputedStyle(this.element);e.save(),e.scale(t,t),e.font=`${s.fontSize} ${s.fontFamily}`,e.lineJoin="round",e.lineWidth=3,e.strokeStyle=n;for(let r of this.placed)e.globalAlpha=r.opacity,e.textAlign=r.alignX<.25?"left":r.alignX>.75?"right":"center",e.textBaseline=r.alignY<.25?"top":r.alignY>.75?"bottom":"middle",e.fillStyle=r.color,e.strokeText(Nu(r.text),r.x,r.y),e.fillText(Nu(r.text),r.x,r.y);e.restore()}dispose(){this.element.remove()}pullIn(e,t,n){let s=this.bounds(e);s.right-s.left<t&&(e.x+=Math.max(0,-s.left)-Math.max(0,s.right-t)),s.bottom-s.top<n&&(e.y+=Math.max(0,-s.top)-Math.max(0,s.bottom-n))}bounds(e){let t=this.textWidth(e.text),n=e.x-e.alignX*t,s=e.y-e.alignY*17;return{left:n-3,top:s-3,right:n+t+3,bottom:s+17+3}}textWidth(e){let t=this.widths.get(e);if(t!==void 0)return t;if(Mm(e)){let r=document.createElement("span");Object.assign(r.style,{position:"absolute",visibility:"hidden"}),r.innerHTML=dc(e),this.element.append(r);let o=r.offsetWidth;return r.remove(),o&&this.widths.set(e,o),o}if(this.measure??=document.createElement("canvas").getContext("2d"),!this.measure)return e.length*7;let n=getComputedStyle(this.element);this.measure.font=`${n.fontSize} ${n.fontFamily}`;let s=this.measure.measureText(e).width;return this.widths.set(e,s),s}createSpan(){let e=document.createElement("span");return Object.assign(e.style,{position:"absolute",left:"0",top:"0"}),this.element.append(e),this.spans.push(e),e}};var SM=`
uniform vec2 halfSize;
varying vec2 vOffset;
void main() {
  vOffset = position.xy * halfSize;
  gl_Position = vec4(position.xy, 0.0, 1.0);
}`,MM=`
uniform vec2 minorSpacing;
uniform vec2 majorSpacing;
uniform vec2 minorPhase;
uniform vec2 majorPhase;
uniform vec2 minorAlpha;
uniform vec2 axisOffset;
uniform vec3 minorColor;
uniform vec3 majorColorX;
uniform vec3 majorColorY;
uniform vec3 axisColor;
uniform float pixelRatio;
varying vec2 vOffset;

float coverage(float distance, float halfWidth) {
  return clamp((halfWidth - distance) * pixelRatio + 0.5, 0.0, 1.0);
}

float gridDistance(float offset, float spacing, float phase) {
  return abs(fract(offset / spacing + phase + 0.5) - 0.5) * spacing;
}

void main() {
  float minor = max(
    coverage(gridDistance(vOffset.x, minorSpacing.x, minorPhase.x), 0.5) * minorAlpha.x,
    coverage(gridDistance(vOffset.y, minorSpacing.y, minorPhase.y), 0.5) * minorAlpha.y);
  float majorX = coverage(gridDistance(vOffset.x, majorSpacing.x, majorPhase.x), 0.5);
  float majorY = coverage(gridDistance(vOffset.y, majorSpacing.y, majorPhase.y), 0.5);
  float axis = max(coverage(abs(vOffset.x - axisOffset.x), 0.75), coverage(abs(vOffset.y - axisOffset.y), 0.75));
  vec4 color = vec4(minorColor, minor);
  color = mix(color, vec4(majorColorY, 1.0), majorY);
  color = mix(color, vec4(majorColorX, 1.0), majorX);
  color = mix(color, vec4(axisColor, 1.0), axis);
  gl_FragColor = color;
  #include <colorspace_fragment>
}`,bo=4,Uu=(i,e,t)=>{let n=Math.max(0,Math.min(1,(t-i)/(e-i)));return n*n*(3-2*n)},pc=(i,e)=>{let t=i/e;return t-Math.floor(t)},mc=class{constructor(e,t,n={}){this.palette=e;this.names=n;this.chooserX=new _o(t);let s=new gt({vertexShader:SM,fragmentShader:MM,uniforms:{halfSize:{value:new ve},minorSpacing:{value:new ve},majorSpacing:{value:new ve},minorPhase:{value:new ve},majorPhase:{value:new ve},minorAlpha:{value:new ve},axisOffset:{value:new ve},minorColor:{value:e.gridMinor.color},majorColorX:{value:e.grid.color.clone()},majorColorY:{value:e.grid.color.clone()},axisColor:{value:e.axis.color},pixelRatio:{value:1}}});fn(s,2,$e.grid),this.object=new ot(new gi(2,2),s),this.object.frustumCulled=!1,this.object.renderOrder=$e.grid}palette;names;object;chooserX;chooserY=new _o(!1);update(e,t){let n=this.chooserX.choose(t.scaleX),s=this.chooserY.choose(t.scaleY),r=this.object.material.uniforms;r.halfSize.value.set(t.width/2,t.height/2),r.pixelRatio.value=e.pixelRatio,r.minorSpacing.value.set(n.minor*t.scaleX,s.minor*t.scaleY),r.majorSpacing.value.set(n.major*t.scaleX,s.major*t.scaleY),r.minorPhase.value.set(pc(t.centerX,n.minor),pc(t.centerY,s.minor)),r.majorPhase.value.set(pc(t.centerX,n.major),pc(t.centerY,s.major)),r.minorAlpha.value.set(Uu(8,20,n.minor*t.scaleX),Uu(8,20,s.minor*t.scaleY)),r.axisOffset.value.set(-t.centerX*t.scaleX,-t.centerY*t.scaleY),this.fadeMajor(r.majorColorX.value,n.major*t.scaleX),this.fadeMajor(r.majorColorY.value,s.major*t.scaleY),this.placeLabels(e,t,n,s)}dispose(){this.object.geometry.dispose(),this.object.material.dispose()}fadeMajor(e,t){e.copy(this.palette.gridMinor.color).lerp(this.palette.grid.color,Uu(40,80,t))}placeLabels(e,t,n,s){let r=this.palette.label.css,o=t.pixelX(0),a=t.pixelY(0);e.labels.reserve({left:0,right:t.width,top:a-bo,bottom:a+bo}),e.labels.reserve({left:o-bo,right:o+bo,top:0,bottom:t.height});let l=this.palette.foreground.css,c=Math.max(22,Math.min(t.height-6,a-bo-3));if(this.names.x&&e.labels.choose([0,18,36,54].map(u=>({text:this.names.x,x:t.width-6,alignX:1,y:Math.max(22,c-u),alignY:1,color:l}))),this.names.y){let u={text:this.names.y,y:3,alignY:0,color:l};e.labels.choose([{...u,x:Math.max(6,o+8),alignX:0},{...u,x:Math.min(t.width-6,o-8),alignX:1}])}let h=a<0?{y:4,alignY:0,opacity:.6}:a>t.height-18?{y:t.height-4,alignY:1,opacity:a>t.height?.6:1}:{y:a+4,alignY:0,opacity:1};for(let u=Math.ceil(t.minX/n.major);u<=Math.floor(t.maxX/n.major);u++){let p=t.pixelX(u*n.major);u===0||p<12||p>t.width-12||e.labels.add({text:n.format(u),x:p,alignX:.5,color:r,...h})}let d=o<0?{x:4,alignX:0,opacity:.6}:o>t.width?{x:t.width-4,alignX:1,opacity:.6}:o<30?{x:o+6,alignX:0,opacity:1}:{x:o-6,alignX:1,opacity:1};for(let u=Math.ceil(t.minY/s.major);u<=Math.floor(t.maxY/s.major);u++){let p=t.pixelY(u*s.major);u===0||p<8||p>t.height-8||e.labels.add({text:s.format(u),y:p,alignY:.5,color:r,...d})}o>12&&o<t.width&&a>0&&a<t.height-12&&e.labels.add({text:"0",x:o-6,y:a+4,alignX:1,alignY:0,color:r})}};var wM=80,EM=50,AM=325,Fu=5,TM=.005,gc=class{constructor(e,t,n,s){this.canvas=e;this.view=t;this.onChange=n;this.onReset=s;e.addEventListener("pointerdown",this.pointerDown),e.addEventListener("pointermove",this.pointerMove),e.addEventListener("pointerup",this.pointerUp),e.addEventListener("pointercancel",this.pointerUp),e.addEventListener("wheel",this.wheel,{passive:!1}),e.addEventListener("dblclick",this.onReset),e.addEventListener("keydown",this.keyDown)}canvas;view;onChange;onReset;pointers=new Map;samples=[];velocity=null;lastStep=0;get dragging(){return this.pointers.size>0}step(e){if(!this.velocity)return!1;let t=Math.min(64,e-this.lastStep);this.lastStep=e,this.view.pan(this.velocity.x*t,this.velocity.y*t);let n=Math.exp(-t/AM);return this.velocity.x*=n,this.velocity.y*=n,Math.hypot(this.velocity.x,this.velocity.y)<TM&&(this.velocity=null),this.onChange(),this.velocity!==null}dispose(){this.canvas.removeEventListener("pointerdown",this.pointerDown),this.canvas.removeEventListener("pointermove",this.pointerMove),this.canvas.removeEventListener("pointerup",this.pointerUp),this.canvas.removeEventListener("pointercancel",this.pointerUp),this.canvas.removeEventListener("wheel",this.wheel),this.canvas.removeEventListener("dblclick",this.onReset),this.canvas.removeEventListener("keydown",this.keyDown)}local(e){let t=this.canvas.getBoundingClientRect();return{x:e.clientX-t.left,y:e.clientY-t.top}}centroid(){let e=[...this.pointers.values()],t=e.reduce((r,o)=>r+o.x,0)/e.length,n=e.reduce((r,o)=>r+o.y,0)/e.length,s=e.length>1?Math.hypot(e[0].x-e[1].x,e[0].y-e[1].y):0;return{x:t,y:n,spread:s}}pointerDown=e=>{e.button!==0&&e.pointerType==="mouse"||(this.canvas.setPointerCapture(e.pointerId),this.velocity=null,this.pointers.set(e.pointerId,this.local(e)),this.samples=[])};pointerMove=e=>{if(!this.pointers.has(e.pointerId))return;let t=this.centroid();this.pointers.set(e.pointerId,this.local(e));let n=this.centroid();this.view.pan(n.x-t.x,n.y-t.y),t.spread>0&&n.spread>0&&this.view.zoomAt(n.x,n.y,n.spread/t.spread);let s=performance.now();this.samples.push({time:s,x:n.x,y:n.y}),this.samples=this.samples.filter(r=>s-r.time<=wM),this.onChange()};pointerUp=e=>{if(this.pointers.delete(e.pointerId)){if(this.canvas.hasPointerCapture(e.pointerId)&&this.canvas.releasePointerCapture(e.pointerId),this.pointers.size>0){this.samples=[];return}e.pointerType==="mouse"?this.samples=[]:this.launch()}};launch(){let e=performance.now(),t=this.samples[0],n=this.samples[this.samples.length-1];if(this.samples=[],!t||!n||e-n.time>EM||n.time-t.time<8)return;let s=n.time-t.time,r=(n.x-t.x)/s,o=(n.y-t.y)/s,a=Math.hypot(r,o);a<.05||(a>Fu&&(r*=Fu/a,o*=Fu/a),this.velocity={x:r,y:o},this.lastStep=e,this.onChange())}wheel=e=>{if(!uc(e,this.canvas))return;e.preventDefault(),this.velocity=null;let t=e.deltaMode===1?16:e.deltaMode===2?400:1,n=Math.max(-200,Math.min(200,e.deltaY*t)),{x:s,y:r}=this.local(e);this.view.zoomAt(s,r,Math.exp(-n*(e.ctrlKey?.01:.0015))),this.onChange()};keyDown=e=>{let{width:t,height:n}=this.view,s=e.shiftKey?.5:e.altKey?.02:.1,r={ArrowLeft:[t*s,0],ArrowRight:[-t*s,0],ArrowUp:[0,n*s],ArrowDown:[0,-n*s]},o={"+":1.25,"=":1.25,"-":1/1.25,_:1/1.25};if(e.key in r)this.view.pan(...r[e.key]);else if(e.key in o)this.view.zoomAt(t/2,n/2,o[e.key]);else if(e.key==="0"){this.onReset(),e.preventDefault();return}else return;e.preventDefault(),this.velocity=null,this.onChange()}};var RM=i=>1-(1-i)**3,yc=class{centerX=0;centerY=0;scaleX=50;scaleY=50;width=1;height=1;version=0;transition=null;get minX(){return this.centerX-this.width/2/this.scaleX}get maxX(){return this.centerX+this.width/2/this.scaleX}get minY(){return this.centerY-this.height/2/this.scaleY}get maxY(){return this.centerY+this.height/2/this.scaleY}pixelX(e){return(e-this.centerX)*this.scaleX+this.width/2}pixelY(e){return(this.centerY-e)*this.scaleY+this.height/2}worldX(e){return(e-this.width/2)/this.scaleX+this.centerX}worldY(e){return this.centerY-(e-this.height/2)/this.scaleY}state(){return{centerX:this.centerX,centerY:this.centerY,scaleX:this.scaleX,scaleY:this.scaleY}}set(e){this.centerX=e.centerX,this.centerY=e.centerY,this.scaleX=xc(e.scaleX),this.scaleY=xc(e.scaleY),this.version++}resize(e,t){this.width=Math.max(1,e),this.height=Math.max(1,t),this.version++}pan(e,t){this.transition=null,this.set({...this.state(),centerX:this.centerX-e/this.scaleX,centerY:this.centerY+t/this.scaleY})}zoomAt(e,t,n){this.transition=null;let s=this.worldX(e),r=this.worldY(t),o=xc(this.scaleX*n)/this.scaleX,a=this.scaleX*o,l=xc(this.scaleY*o);this.set({scaleX:a,scaleY:l,centerX:s-(e-this.width/2)/a,centerY:r+(t-this.height/2)/l})}fit(e,t,n=!0){let s=e[1]-e[0],r=t[1]-t[0],o=s>0?this.width/s:1/0,a=r>0?this.height/r:1/0,l=Math.min(o,a),c=h=>Number.isFinite(h)?h:Number.isFinite(l)?l:50;return{centerX:(e[0]+e[1])/2,centerY:(t[0]+t[1])/2,scaleX:c(n?l:o),scaleY:c(n?l:a)}}animateTo(e,t,n=250){this.transition={from:this.state(),to:e,start:t,duration:n}}step(e){if(!this.transition)return!1;let{from:t,to:n,start:s,duration:r}=this.transition,o=RM(Math.min(1,(e-s)/r)),a=(l,c)=>Math.exp(Math.log(l)+(Math.log(c)-Math.log(l))*o);return this.set({centerX:t.centerX+(n.centerX-t.centerX)*o,centerY:t.centerY+(n.centerY-t.centerY)*o,scaleX:a(t.scaleX,n.scaleX),scaleY:a(t.scaleY,n.scaleY)}),o>=1&&(this.transition=null),this.transition!==null}apply(e){e.position.set(this.centerX,this.centerY,1),e.left=-this.width/2/this.scaleX,e.right=this.width/2/this.scaleX,e.top=this.height/2/this.scaleY,e.bottom=-this.height/2/this.scaleY,e.updateProjectionMatrix(),e.updateMatrixWorld()}};function xc(i){return Math.min(1e12,Math.max(1e-9,i))}var _c=[-5,5],Ou=.08,bi=class{constructor(e,t){this.invalidate=t;this.root.add(this.content),this.controls=new gc(e,this.view,()=>{this.moved=!0,t()},()=>this.resetView(!0))}invalidate;dimension=2;view=new yc;camera=new Hs(-1,1,1,-1,.1,10);root=new mt;content=new mt;moved=!1;axes=null;home={ranges:{},extents:()=>[],equal:!0};controls;get dragging(){return this.controls.dragging}configure(e,t,n,s){this.axes&&(this.root.remove(this.axes.object),this.axes.dispose()),this.axes=new mc(e,t,n.names),this.root.add(this.axes.object),this.home=n,(!s||!this.moved)&&this.resetView(!1)}resize(e,t){this.view.resize(e,t),this.moved||this.view.set(this.homeState())}resetView(e=!1){this.moved=!1,e?this.view.animateTo(this.homeState(),performance.now()):this.view.set(this.homeState()),this.invalidate()}step(e){let t=this.view.step(e);return this.controls.step(e)||t}prepare(){this.view.apply(this.camera)}update(e){this.axes?.update(e,this.view)}dispose(){this.controls.dispose(),this.axes?.dispose()}homeState(){let{x:e,y:t}=this.home.ranges;if(!this.home.equal)return this.freeState(e,t);if(e||t)return this.view.fit(e??[0,0],t??[0,0]);let n=_c[0],s=_c[1],r=0,o=0;for(let a of this.home.extents()){let l=(a.max[0]-a.min[0])*Ou,c=(a.max[1]-a.min[1])*Ou;n=Math.min(n,a.min[0]-l),s=Math.max(s,a.max[0]+l),r=Math.min(r,a.min[1]-c),o=Math.max(o,a.max[1]+c)}return this.view.fit([n,s],[r,o])}freeState(e,t){let n=(a,l)=>a.length?[Math.min(...a.map(c=>c.min[l])),Math.max(...a.map(c=>c.max[l]))]:null,s=([a,l],c)=>{let h=(l-a)*c||1;return[a-h,l+h]},r=e??n(this.home.extents().filter(a=>a.max[0]>a.min[0]),0)??_c,o=t;if(!o){let a=n(this.home.extents(r),1)??_c,[l,c]=[Math.min(a[0],0),Math.max(a[1],0)];o=s(c-l>6*(a[1]-a[0])?a:[l,c],Ou)}return this.view.fit(this.withRoom(r,this.view.width,r[0]>=0?38:10,14),this.withRoom(o,this.view.height,o[0]>=0?26:10,this.home.names?.y?24:12),!1)}withRoom([e,t],n,s,r){let o=(t-e)/Math.max(n-s-r,n/3);return[e-s*o,t+r*o]}};var Em={type:"change"},ku={type:"start"},Tm={type:"end"},vc=new Li,Am=new jt,CM=Math.cos(70*co.DEG2RAD),Pt=new R,sn=2*Math.PI,nt={NONE:-1,ROTATE:0,DOLLY:1,PAN:2,TOUCH_ROTATE:3,TOUCH_PAN:4,TOUCH_DOLLY_PAN:5,TOUCH_DOLLY_ROTATE:6},Bu=1e-6,bc=class extends Kr{constructor(e,t=null){super(e,t),this.state=nt.NONE,this.target=new R,this.cursor=new R,this.minDistance=0,this.maxDistance=1/0,this.minZoom=0,this.maxZoom=1/0,this.minTargetRadius=0,this.maxTargetRadius=1/0,this.minPolarAngle=0,this.maxPolarAngle=Math.PI,this.minAzimuthAngle=-1/0,this.maxAzimuthAngle=1/0,this.enableDamping=!1,this.dampingFactor=.05,this.enableZoom=!0,this.zoomSpeed=1,this.enableRotate=!0,this.rotateSpeed=1,this.keyRotateSpeed=1,this.enablePan=!0,this.panSpeed=1,this.screenSpacePanning=!0,this.keyPanSpeed=7,this.zoomToCursor=!1,this.autoRotate=!1,this.autoRotateSpeed=2,this.keys={LEFT:"ArrowLeft",UP:"ArrowUp",RIGHT:"ArrowRight",BOTTOM:"ArrowDown"},this.mouseButtons={LEFT:Bi.ROTATE,MIDDLE:Bi.DOLLY,RIGHT:Bi.PAN},this.touches={ONE:ki.ROTATE,TWO:ki.DOLLY_PAN},this.target0=this.target.clone(),this.position0=this.object.position.clone(),this.zoom0=this.object.zoom,this._cursorStyle="",this._domElementKeyEvents=null,this._lastPosition=new R,this._lastQuaternion=new Lt,this._lastTargetPosition=new R,this._quat=new Lt().setFromUnitVectors(e.up,new R(0,1,0)),this._quatInverse=this._quat.clone().invert(),this._spherical=new Xs,this._sphericalDelta=new Xs,this._scale=1,this._panOffset=new R,this._rotateStart=new ve,this._rotateEnd=new ve,this._rotateDelta=new ve,this._panStart=new ve,this._panEnd=new ve,this._panDelta=new ve,this._dollyStart=new ve,this._dollyEnd=new ve,this._dollyDelta=new ve,this._dollyDirection=new R,this._mouse=new ve,this._performCursorZoom=!1,this._pointers=[],this._pointerPositions={},this._controlActive=!1,this._onPointerMove=IM.bind(this),this._onPointerDown=PM.bind(this),this._onPointerUp=LM.bind(this),this._onContextMenu=kM.bind(this),this._onMouseWheel=UM.bind(this),this._onKeyDown=FM.bind(this),this._onTouchStart=OM.bind(this),this._onTouchMove=BM.bind(this),this._onMouseDown=DM.bind(this),this._onMouseMove=NM.bind(this),this._interceptControlDown=zM.bind(this),this._interceptControlUp=VM.bind(this),this.domElement!==null&&this.connect(this.domElement),this.update()}set cursorStyle(e){this._cursorStyle=e,e==="grab"?this.domElement.style.cursor="grab":this.domElement.style.cursor=""}get cursorStyle(){return this._cursorStyle}connect(e){super.connect(e),this.domElement.addEventListener("pointerdown",this._onPointerDown),this.domElement.addEventListener("pointercancel",this._onPointerUp),this.domElement.addEventListener("contextmenu",this._onContextMenu),this.domElement.addEventListener("wheel",this._onMouseWheel,{passive:!1}),this.domElement.ownerDocument.addEventListener("keydown",this._interceptControlDown,{passive:!0,capture:!0}),this.domElement.style.touchAction="none"}disconnect(){this.state=nt.NONE,this.domElement.removeEventListener("pointerdown",this._onPointerDown),this.domElement.ownerDocument.removeEventListener("pointermove",this._onPointerMove),this.domElement.ownerDocument.removeEventListener("pointerup",this._onPointerUp),this.domElement.removeEventListener("pointercancel",this._onPointerUp),this.domElement.removeEventListener("wheel",this._onMouseWheel),this.domElement.removeEventListener("contextmenu",this._onContextMenu),this.stopListenToKeyEvents(),this.domElement.ownerDocument.removeEventListener("keydown",this._interceptControlDown,{capture:!0}),this.domElement.ownerDocument.removeEventListener("keyup",this._interceptControlUp,{capture:!0}),this._controlActive=!1,this._pointers.length=0,this._pointerPositions={},this.domElement.style.touchAction="",this._cursorStyle==="grab"&&(this.domElement.style.cursor="")}dispose(){this.disconnect()}getPolarAngle(){return this._spherical.phi}getAzimuthalAngle(){return this._spherical.theta}getDistance(){return this.object.position.distanceTo(this.target)}listenToKeyEvents(e){e.addEventListener("keydown",this._onKeyDown),this._domElementKeyEvents=e}stopListenToKeyEvents(){this._domElementKeyEvents!==null&&(this._domElementKeyEvents.removeEventListener("keydown",this._onKeyDown),this._domElementKeyEvents=null)}saveState(){this.target0.copy(this.target),this.position0.copy(this.object.position),this.zoom0=this.object.zoom}reset(){this.target.copy(this.target0),this.object.position.copy(this.position0),this.object.zoom=this.zoom0,this._sphericalDelta.set(0,0,0),this._panOffset.set(0,0,0),this.object.updateProjectionMatrix(),this.dispatchEvent(Em),this.update(),this.state=nt.NONE}pan(e,t){this._pan(e,t),this.update()}dollyIn(e){this._dollyIn(e),this.update()}dollyOut(e){this._dollyOut(e),this.update()}rotateLeft(e){this._rotateLeft(e),this.update()}rotateUp(e){this._rotateUp(e),this.update()}update(e=null){let t=this.object.position;Pt.copy(t).sub(this.target),Pt.applyQuaternion(this._quat),this._spherical.setFromVector3(Pt),this.autoRotate&&this.state===nt.NONE&&this._rotateLeft(this._getAutoRotationAngle(e)),this.enableDamping?(this._spherical.theta+=this._sphericalDelta.theta*this.dampingFactor,this._spherical.phi+=this._sphericalDelta.phi*this.dampingFactor):(this._spherical.theta+=this._sphericalDelta.theta,this._spherical.phi+=this._sphericalDelta.phi);let n=this.minAzimuthAngle,s=this.maxAzimuthAngle;isFinite(n)&&isFinite(s)&&(n<-Math.PI?n+=sn:n>Math.PI&&(n-=sn),s<-Math.PI?s+=sn:s>Math.PI&&(s-=sn),n<=s?this._spherical.theta=Math.max(n,Math.min(s,this._spherical.theta)):this._spherical.theta=this._spherical.theta>(n+s)/2?Math.max(n,this._spherical.theta):Math.min(s,this._spherical.theta)),this._spherical.phi=Math.max(this.minPolarAngle,Math.min(this.maxPolarAngle,this._spherical.phi)),this._spherical.makeSafe(),this.enableDamping===!0?this.target.addScaledVector(this._panOffset,this.dampingFactor):this.target.add(this._panOffset),this.target.sub(this.cursor),this.target.clampLength(this.minTargetRadius,this.maxTargetRadius),this.target.add(this.cursor);let r=!1;if(this.zoomToCursor&&this._performCursorZoom||this.object.isOrthographicCamera)this._spherical.radius=this._clampDistance(this._spherical.radius);else{let o=this._spherical.radius;this._spherical.radius=this._clampDistance(this._spherical.radius*this._scale),r=o!=this._spherical.radius}if(Pt.setFromSpherical(this._spherical),Pt.applyQuaternion(this._quatInverse),t.copy(this.target).add(Pt),this.object.lookAt(this.target),this.enableDamping===!0?(this._sphericalDelta.theta*=1-this.dampingFactor,this._sphericalDelta.phi*=1-this.dampingFactor,this._panOffset.multiplyScalar(1-this.dampingFactor)):(this._sphericalDelta.set(0,0,0),this._panOffset.set(0,0,0)),this.zoomToCursor&&this._performCursorZoom){let o=null;if(this.object.isPerspectiveCamera){let a=Pt.length();o=this._clampDistance(a*this._scale);let l=a-o;this.object.position.addScaledVector(this._dollyDirection,l),this.object.updateMatrixWorld(),r=!!l}else if(this.object.isOrthographicCamera){let a=new R(this._mouse.x,this._mouse.y,0);a.unproject(this.object);let l=this.object.zoom;this.object.zoom=Math.max(this.minZoom,Math.min(this.maxZoom,this.object.zoom/this._scale)),this.object.updateProjectionMatrix(),r=l!==this.object.zoom;let c=new R(this._mouse.x,this._mouse.y,0);c.unproject(this.object),this.object.position.sub(c).add(a),this.object.updateMatrixWorld(),o=Pt.length()}else console.warn("WARNING: OrbitControls.js encountered an unknown camera type - zoom to cursor disabled."),this.zoomToCursor=!1;o!==null&&(this.screenSpacePanning?this.target.set(0,0,-1).transformDirection(this.object.matrix).multiplyScalar(o).add(this.object.position):(vc.origin.copy(this.object.position),vc.direction.set(0,0,-1).transformDirection(this.object.matrix),Math.abs(this.object.up.dot(vc.direction))<CM?this.object.lookAt(this.target):(Am.setFromNormalAndCoplanarPoint(this.object.up,this.target),vc.intersectPlane(Am,this.target))))}else if(this.object.isOrthographicCamera){let o=this.object.zoom;this.object.zoom=Math.max(this.minZoom,Math.min(this.maxZoom,this.object.zoom/this._scale)),o!==this.object.zoom&&(this.object.updateProjectionMatrix(),r=!0)}return this._scale=1,this._performCursorZoom=!1,r||this._lastPosition.distanceToSquared(this.object.position)>Bu||8*(1-this._lastQuaternion.dot(this.object.quaternion))>Bu||this._lastTargetPosition.distanceToSquared(this.target)>Bu?(this.dispatchEvent(Em),this._lastPosition.copy(this.object.position),this._lastQuaternion.copy(this.object.quaternion),this._lastTargetPosition.copy(this.target),!0):!1}_getAutoRotationAngle(e){return e!==null?sn/60*this.autoRotateSpeed*e:sn/60/60*this.autoRotateSpeed}_getZoomScale(e){let t=Math.abs(e*.01);return Math.pow(.95,this.zoomSpeed*t)}_rotateLeft(e){this._sphericalDelta.theta-=e}_rotateUp(e){this._sphericalDelta.phi-=e}_panLeft(e,t){Pt.setFromMatrixColumn(t,0),Pt.multiplyScalar(-e),this._panOffset.add(Pt)}_panUp(e,t){this.screenSpacePanning===!0?Pt.setFromMatrixColumn(t,1):(Pt.setFromMatrixColumn(t,0),Pt.crossVectors(this.object.up,Pt)),Pt.multiplyScalar(e),this._panOffset.add(Pt)}_pan(e,t){let n=this.domElement;if(this.object.isPerspectiveCamera){let s=this.object.position;Pt.copy(s).sub(this.target);let r=Pt.length();r*=Math.tan(this.object.fov/2*Math.PI/180),this._panLeft(2*e*r/n.clientHeight,this.object.matrix),this._panUp(2*t*r/n.clientHeight,this.object.matrix)}else this.object.isOrthographicCamera?(this._panLeft(e*(this.object.right-this.object.left)/this.object.zoom/n.clientWidth,this.object.matrix),this._panUp(t*(this.object.top-this.object.bottom)/this.object.zoom/n.clientHeight,this.object.matrix)):(console.warn("WARNING: OrbitControls.js encountered an unknown camera type - pan disabled."),this.enablePan=!1)}_dollyOut(e){this.object.isPerspectiveCamera||this.object.isOrthographicCamera?this._scale/=e:(console.warn("WARNING: OrbitControls.js encountered an unknown camera type - dolly/zoom disabled."),this.enableZoom=!1)}_dollyIn(e){this.object.isPerspectiveCamera||this.object.isOrthographicCamera?this._scale*=e:(console.warn("WARNING: OrbitControls.js encountered an unknown camera type - dolly/zoom disabled."),this.enableZoom=!1)}_updateZoomParameters(e,t){if(!this.zoomToCursor)return;this._performCursorZoom=!0;let n=this.domElement.getBoundingClientRect(),s=e-n.left,r=t-n.top,o=n.width,a=n.height;this._mouse.x=s/o*2-1,this._mouse.y=-(r/a)*2+1,this._dollyDirection.set(this._mouse.x,this._mouse.y,1).unproject(this.object).sub(this.object.position).normalize()}_clampDistance(e){return Math.max(this.minDistance,Math.min(this.maxDistance,e))}_handleMouseDownRotate(e){this._rotateStart.set(e.clientX,e.clientY)}_handleMouseDownDolly(e){this._updateZoomParameters(e.clientX,e.clientY),this._dollyStart.set(e.clientX,e.clientY)}_handleMouseDownPan(e){this._panStart.set(e.clientX,e.clientY)}_handleMouseMoveRotate(e){this._rotateEnd.set(e.clientX,e.clientY),this._rotateDelta.subVectors(this._rotateEnd,this._rotateStart).multiplyScalar(this.rotateSpeed);let t=this.domElement;this._rotateLeft(sn*this._rotateDelta.x/t.clientHeight),this._rotateUp(sn*this._rotateDelta.y/t.clientHeight),this._rotateStart.copy(this._rotateEnd),this.update()}_handleMouseMoveDolly(e){this._dollyEnd.set(e.clientX,e.clientY),this._dollyDelta.subVectors(this._dollyEnd,this._dollyStart),this._dollyDelta.y>0?this._dollyOut(this._getZoomScale(this._dollyDelta.y)):this._dollyDelta.y<0&&this._dollyIn(this._getZoomScale(this._dollyDelta.y)),this._dollyStart.copy(this._dollyEnd),this.zoomToCursor&&(this._performCursorZoom=!0,this._dollyDirection.set(this._mouse.x,this._mouse.y,1).unproject(this.object).sub(this.object.position).normalize()),this.update()}_handleMouseMovePan(e){this._panEnd.set(e.clientX,e.clientY),this._panDelta.subVectors(this._panEnd,this._panStart).multiplyScalar(this.panSpeed),this._pan(this._panDelta.x,this._panDelta.y),this._panStart.copy(this._panEnd),this.update()}_handleMouseWheel(e){this._updateZoomParameters(e.clientX,e.clientY),e.deltaY<0?this._dollyIn(this._getZoomScale(e.deltaY)):e.deltaY>0&&this._dollyOut(this._getZoomScale(e.deltaY)),this.update()}_handleKeyDown(e){let t=!1;switch(e.code){case this.keys.UP:e.ctrlKey||e.metaKey||e.shiftKey?this.enableRotate&&this._rotateUp(sn*this.keyRotateSpeed/this.domElement.clientHeight):this.enablePan&&this._pan(0,this.keyPanSpeed),t=!0;break;case this.keys.BOTTOM:e.ctrlKey||e.metaKey||e.shiftKey?this.enableRotate&&this._rotateUp(-sn*this.keyRotateSpeed/this.domElement.clientHeight):this.enablePan&&this._pan(0,-this.keyPanSpeed),t=!0;break;case this.keys.LEFT:e.ctrlKey||e.metaKey||e.shiftKey?this.enableRotate&&this._rotateLeft(sn*this.keyRotateSpeed/this.domElement.clientHeight):this.enablePan&&this._pan(this.keyPanSpeed,0),t=!0;break;case this.keys.RIGHT:e.ctrlKey||e.metaKey||e.shiftKey?this.enableRotate&&this._rotateLeft(-sn*this.keyRotateSpeed/this.domElement.clientHeight):this.enablePan&&this._pan(-this.keyPanSpeed,0),t=!0;break}t&&(e.preventDefault(),this.update())}_handleTouchStartRotate(e){if(this._pointers.length===1)this._rotateStart.set(e.pageX,e.pageY);else{let t=this._getSecondPointerPosition(e),n=.5*(e.pageX+t.x),s=.5*(e.pageY+t.y);this._rotateStart.set(n,s)}}_handleTouchStartPan(e){if(this._pointers.length===1)this._panStart.set(e.pageX,e.pageY);else{let t=this._getSecondPointerPosition(e),n=.5*(e.pageX+t.x),s=.5*(e.pageY+t.y);this._panStart.set(n,s)}}_handleTouchStartDolly(e){let t=this._getSecondPointerPosition(e),n=e.pageX-t.x,s=e.pageY-t.y,r=Math.sqrt(n*n+s*s);this._dollyStart.set(0,r)}_handleTouchStartDollyPan(e){this.enableZoom&&this._handleTouchStartDolly(e),this.enablePan&&this._handleTouchStartPan(e)}_handleTouchStartDollyRotate(e){this.enableZoom&&this._handleTouchStartDolly(e),this.enableRotate&&this._handleTouchStartRotate(e)}_handleTouchMoveRotate(e){if(this._pointers.length==1)this._rotateEnd.set(e.pageX,e.pageY);else{let n=this._getSecondPointerPosition(e),s=.5*(e.pageX+n.x),r=.5*(e.pageY+n.y);this._rotateEnd.set(s,r)}this._rotateDelta.subVectors(this._rotateEnd,this._rotateStart).multiplyScalar(this.rotateSpeed);let t=this.domElement;this._rotateLeft(sn*this._rotateDelta.x/t.clientHeight),this._rotateUp(sn*this._rotateDelta.y/t.clientHeight),this._rotateStart.copy(this._rotateEnd)}_handleTouchMovePan(e){if(this._pointers.length===1)this._panEnd.set(e.pageX,e.pageY);else{let t=this._getSecondPointerPosition(e),n=.5*(e.pageX+t.x),s=.5*(e.pageY+t.y);this._panEnd.set(n,s)}this._panDelta.subVectors(this._panEnd,this._panStart).multiplyScalar(this.panSpeed),this._pan(this._panDelta.x,this._panDelta.y),this._panStart.copy(this._panEnd)}_handleTouchMoveDolly(e){let t=this._getSecondPointerPosition(e),n=e.pageX-t.x,s=e.pageY-t.y,r=Math.sqrt(n*n+s*s);this._dollyEnd.set(0,r),this._dollyDelta.set(0,Math.pow(this._dollyEnd.y/this._dollyStart.y,this.zoomSpeed)),this._dollyOut(this._dollyDelta.y),this._dollyStart.copy(this._dollyEnd);let o=(e.pageX+t.x)*.5,a=(e.pageY+t.y)*.5;this._updateZoomParameters(o,a)}_handleTouchMoveDollyPan(e){this.enableZoom&&this._handleTouchMoveDolly(e),this.enablePan&&this._handleTouchMovePan(e)}_handleTouchMoveDollyRotate(e){this.enableZoom&&this._handleTouchMoveDolly(e),this.enableRotate&&this._handleTouchMoveRotate(e)}_addPointer(e){this._pointers.push(e.pointerId)}_removePointer(e){delete this._pointerPositions[e.pointerId];for(let t=0;t<this._pointers.length;t++)if(this._pointers[t]==e.pointerId){this._pointers.splice(t,1);return}}_isTrackingPointer(e){for(let t=0;t<this._pointers.length;t++)if(this._pointers[t]==e.pointerId)return!0;return!1}_trackPointer(e){let t=this._pointerPositions[e.pointerId];t===void 0&&(t=new ve,this._pointerPositions[e.pointerId]=t),t.set(e.pageX,e.pageY)}_getSecondPointerPosition(e){let t=e.pointerId===this._pointers[0]?this._pointers[1]:this._pointers[0];return this._pointerPositions[t]}_customWheelEvent(e){let t=e.deltaMode,n={clientX:e.clientX,clientY:e.clientY,deltaY:e.deltaY};switch(t){case 1:n.deltaY*=16;break;case 2:n.deltaY*=100;break}return e.ctrlKey&&!this._controlActive&&(n.deltaY*=10),n}};function PM(i){this.enabled!==!1&&(this._pointers.length===0&&(this.domElement.setPointerCapture(i.pointerId),this.domElement.ownerDocument.addEventListener("pointermove",this._onPointerMove),this.domElement.ownerDocument.addEventListener("pointerup",this._onPointerUp)),!this._isTrackingPointer(i)&&(this._addPointer(i),i.pointerType==="touch"?this._onTouchStart(i):this._onMouseDown(i),this._cursorStyle==="grab"&&(this.domElement.style.cursor="grabbing")))}function IM(i){this.enabled!==!1&&(i.pointerType==="touch"?this._onTouchMove(i):this._onMouseMove(i))}function LM(i){switch(this._removePointer(i),this._pointers.length){case 0:this.domElement.releasePointerCapture(i.pointerId),this.domElement.ownerDocument.removeEventListener("pointermove",this._onPointerMove),this.domElement.ownerDocument.removeEventListener("pointerup",this._onPointerUp),this.dispatchEvent(Tm),this.state=nt.NONE,this._cursorStyle==="grab"&&(this.domElement.style.cursor="grab");break;case 1:let e=this._pointers[0],t=this._pointerPositions[e];this._onTouchStart({pointerId:e,pageX:t.x,pageY:t.y});break}}function DM(i){let e;switch(i.button){case 0:e=this.mouseButtons.LEFT;break;case 1:e=this.mouseButtons.MIDDLE;break;case 2:e=this.mouseButtons.RIGHT;break;default:e=-1}switch(e){case Bi.DOLLY:if(this.enableZoom===!1)return;this._handleMouseDownDolly(i),this.state=nt.DOLLY;break;case Bi.ROTATE:if(i.ctrlKey||i.metaKey||i.shiftKey){if(this.enablePan===!1)return;this._handleMouseDownPan(i),this.state=nt.PAN}else{if(this.enableRotate===!1)return;this._handleMouseDownRotate(i),this.state=nt.ROTATE}break;case Bi.PAN:if(i.ctrlKey||i.metaKey||i.shiftKey){if(this.enableRotate===!1)return;this._handleMouseDownRotate(i),this.state=nt.ROTATE}else{if(this.enablePan===!1)return;this._handleMouseDownPan(i),this.state=nt.PAN}break;default:this.state=nt.NONE}this.state!==nt.NONE&&this.dispatchEvent(ku)}function NM(i){switch(this.state){case nt.ROTATE:if(this.enableRotate===!1)return;this._handleMouseMoveRotate(i);break;case nt.DOLLY:if(this.enableZoom===!1)return;this._handleMouseMoveDolly(i);break;case nt.PAN:if(this.enablePan===!1)return;this._handleMouseMovePan(i);break}}function UM(i){this.enabled===!1||this.enableZoom===!1||this.state!==nt.NONE||(i.preventDefault(),this.dispatchEvent(ku),this._handleMouseWheel(this._customWheelEvent(i)),this.dispatchEvent(Tm))}function FM(i){this.enabled!==!1&&this._handleKeyDown(i)}function OM(i){switch(this._trackPointer(i),this._pointers.length){case 1:switch(this.touches.ONE){case ki.ROTATE:if(this.enableRotate===!1){this.state=nt.NONE;break}this._handleTouchStartRotate(i),this.state=nt.TOUCH_ROTATE;break;case ki.PAN:if(this.enablePan===!1){this.state=nt.NONE;break}this._handleTouchStartPan(i),this.state=nt.TOUCH_PAN;break;default:this.state=nt.NONE}break;case 2:switch(this.touches.TWO){case ki.DOLLY_PAN:if(this.enableZoom===!1&&this.enablePan===!1)return;this._handleTouchStartDollyPan(i),this.state=nt.TOUCH_DOLLY_PAN;break;case ki.DOLLY_ROTATE:if(this.enableZoom===!1&&this.enableRotate===!1)return;this._handleTouchStartDollyRotate(i),this.state=nt.TOUCH_DOLLY_ROTATE;break;default:this.state=nt.NONE}break;default:this.state=nt.NONE}this.state!==nt.NONE&&this.dispatchEvent(ku)}function BM(i){switch(this._trackPointer(i),this.state){case nt.TOUCH_ROTATE:if(this.enableRotate===!1)return;this._handleTouchMoveRotate(i),this.update();break;case nt.TOUCH_PAN:if(this.enablePan===!1)return;this._handleTouchMovePan(i),this.update();break;case nt.TOUCH_DOLLY_PAN:if(this.enableZoom===!1&&this.enablePan===!1)return;this._handleTouchMoveDollyPan(i),this.update();break;case nt.TOUCH_DOLLY_ROTATE:if(this.enableZoom===!1&&this.enableRotate===!1)return;this._handleTouchMoveDollyRotate(i),this.update();break;default:this.state=nt.NONE}}function kM(i){this.enabled!==!1&&i.preventDefault()}function zM(i){i.key==="Control"&&(this._controlActive=!0,this.domElement.ownerDocument.addEventListener("keyup",this._interceptControlUp,{passive:!0,capture:!0}))}function VM(i){i.key==="Control"&&(this._controlActive=!1,this.domElement.ownerDocument.removeEventListener("keyup",this._interceptControlUp,{passive:!0,capture:!0}))}var Rm=["x","y","z"],Cm=14,GM=36,HM=26,WM=.03,Pm=96;function zu(i,e,t){let n=[];for(let s=Math.ceil(i.min[e]/t.major-1e-9);s*t.major<=i.max[e]+1e-9;s++)n.push(s);return n}function XM(i,e,t,n){let s=[],r=t?i.max[e]:i.min[e],[o,a]=[0,1,2].filter(c=>c!==e),l=(c,h,d)=>{for(let u of[i.min[c],i.max[c]]){let p=[0,0,0];p[e]=r,p[h]=d,p[c]=u,s.push(...p)}};for(let c of zu(i,o,n[o]))l(a,o,c*n[o].major);for(let c of zu(i,a,n[a]))l(o,a,c*n[a].major);return new Qe().setAttribute("position",new qe(s,3))}function YM(i){let e=[i.min,i.max];return[0,1,2].flatMap(t=>{let[n,s]=[0,1,2].filter(r=>r!==t);return[0,1].flatMap(r=>[0,1].map(o=>{let a=e.flatMap(l=>{let c=[0,0,0];return c[t]=l[t],c[n]=e[r][n],c[s]=e[o][s],c});return{geometry:new Qe().setAttribute("position",new qe(a,3)),sides:[[n,r],[s,o]]}}))})}var Sc=class{constructor(e,t,n={},s=!1){this.box=e;this.palette=t;this.names=n;let r=[0,1,2].map(c=>e.max[c]-e.min[c]);this.steps=r.map(c=>vi((s?Math.max(...r):c)/7));let o=new Di({color:t.gridMinor.color.clone().lerp(t.grid.color,.5)}),a=new Di({color:t.grid.color}),l=new Di({color:t.grid.color.clone().lerp(t.axis.color,.4)});this.materials=[o,a,l];for(let c=0;c<3;c++){let h=[0,1].map(d=>new Ni(XM(e,c,d,this.steps),o));this.faces.push(h),this.object.add(...h)}this.edges=YM(e).map(({geometry:c,sides:h})=>({line:new Ni(c,a),sides:h})),this.object.add(...this.edges.map(({line:c})=>c)),this.tickMarks=new Ni(new Qe().setAttribute("position",this.tickPositions),l),this.tickMarks.frustumCulled=!1,this.object.add(this.tickMarks),this.origin=new nn(t.axis.color,{width:1.5,dimension:3,layer:$e.stroke}),this.origin.setSegments(this.originSegments()),this.object.add(this.origin.line)}box;palette;names;object=new mt;steps;faces=[];edges;origin;materials;tickPositions=new qe(new Float32Array(Pm*6),3);tickMarks;update(e,t){let n=this.center();this.faces.forEach((s,r)=>{let o=t.getComponent(r)>n.getComponent(r)?0:1;s[0].visible=o===0,s[1].visible=o===1});for(let{line:s,sides:r}of this.edges)s.visible=r.some(([o,a])=>this.faces[o][a].visible);this.origin.update(e),this.placeLabels(e,t,n)}dispose(){this.object.traverse(e=>{e instanceof Ni&&e.geometry.dispose()}),this.materials.forEach(e=>e.dispose()),this.origin.dispose()}center(){let{min:e,max:t}=this.box;return new R((e[0]+t[0])/2,(e[1]+t[1])/2,(e[2]+t[2])/2)}originSegments(){let{min:e,max:t}=this.box,n=r=>e[r]<=0&&t[r]>=0,s=[];for(let r=0;r<3;r++)if([0,1,2].filter(a=>a!==r).every(n))for(let a of[e[r],t[r]]){let l=[0,0,0];l[r]=a,s.push(...l)}return new Float32Array(s)}placeLabels(e,t,n){let{min:s,max:r}=this.box,o=new R(r[0]-s[0],r[1]-s[1],r[2]-s[2]),a=0;for(let l=0;l<3;l++){let{at:c,outward:h}=this.labelEdge(e,t,n,l),d=h.clone().divide(o).normalize().multiply(o).multiplyScalar(WM),u=this.steps[l],p=e.toScreen(c(0)),m=e.toScreen(c(u.major)),y=Math.ceil(HM/Math.max(Math.hypot(m.x-p.x,m.y-p.y),1e-6));for(let x of zu(this.box,l,u)){let f=c(x*u.major);a<Pm&&(this.tickPositions.setXYZ(a*2,f.x,f.y,f.z),this.tickPositions.setXYZ(a*2+1,f.x+d.x,f.y+d.y,f.z+d.z),a++),x%y===0&&this.place(e,f,h,Cm,u.format(x),this.palette.label.css)}this.placeName(e,x=>c(s[l]+(r[l]-s[l])*x),h,l)}this.tickPositions.needsUpdate=!0,this.tickMarks.geometry.setDrawRange(0,a*2)}labelEdge(e,t,n,s){let{min:r,max:o}=this.box,[a,l]=[0,1,2].filter(f=>f!==s),c=(f,_)=>_?t.getComponent(f)>o[f]:t.getComponent(f)<r[f],h=(f,_,E)=>new R().setComponent(s,E).setComponent(a,f?o[a]:r[a]).setComponent(l,_?o[l]:r[l]),d=[!1,!0].flatMap(f=>[!1,!0].map(_=>({highFirst:f,highSecond:_}))),u=d.filter(f=>c(a,f.highFirst)!==c(l,f.highSecond)),p=(r[s]+o[s])/2,m=f=>{let _=e.toScreen(h(f.highFirst,f.highSecond,p));return s===2?-_.x:_.y},y=(u.length?u:d).reduce((f,_)=>m(_)>m(f)?_:f),x=h(y.highFirst,y.highSecond,p).sub(n).setComponent(s,0);return{at:f=>h(y.highFirst,y.highSecond,f),outward:x}}placeName(e,t,n,s){let r=this.names[Rm[s]]??Rm[s],o=this.palette.foreground.css,a=[.5,.7,.3].map(h=>this.beside(e,t(h),n,GM,r,o)).filter(h=>h!==null),l=e.toScreen(t(1)),c=s===2&&us(l,e,40)?[{text:r,color:o,x:l.x,y:l.y-Cm,alignX:.5,alignY:1}]:[];e.labels.choose([...a,...c])}place(e,t,n,s,r,o){let a=this.beside(e,t,n,s,r,o);a&&e.labels.add(a)}beside(e,t,n,s,r,o){let a=e.toScreen(t);if(!us(a,e,40))return null;let l=.02*Math.max(...this.box.max.map((y,x)=>y-this.box.min[x])),c=e.toScreen(t.clone().addScaledVector(n.clone().normalize(),l)),h=c.x-a.x,d=c.y-a.y,u=Math.hypot(h,d)||1,p=h/u,m=d/u;return{text:r,color:o,x:a.x+p*s,y:a.y+m*s,alignX:.5-p*.5,alignY:.5-m*.5}}};var Im=Math.PI/4,Lm=25*Math.PI/180,Vu=150,Vn=class{constructor(e,t){this.canvas=e;this.invalidate=t;this.camera.up.set(0,0,1),this.root.add(this.content),this.controls=new bc(this.camera,e),Object.assign(this.controls,{enableDamping:!0,dampingFactor:.05,zoomToCursor:!0,screenSpacePanning:!0,minPolarAngle:.01,maxPolarAngle:Math.PI-.01,minDistance:.6,maxDistance:30}),e.addEventListener("wheel",this.gateWheel,{capture:!0}),this.controls.addEventListener("start",this.input),this.controls.addEventListener("change",this.input),e.addEventListener("dblclick",this.reset)}canvas;invalidate;dimension=3;view=null;camera=new Ft(40,1,.01,100);root=new mt;content=new mt;dragging=!1;clipping=[0,1,2].flatMap(e=>[1,-1].map(t=>new jt(new R().setComponent(e,t),1)));half=new R(1,1,1);equal=!1;usable={across:1,up:1};moved=!1;version=0;axes=null;controls;lastInput=-1/0;boxKey="";angles={turn:Im,tilt:Lm};configure(e,t,n,s,r={},o={}){this.angles={turn:r.turn===void 0?Im:r.turn*Math.PI/180,tilt:r.tilt===void 0?Lm:Math.max(-89,Math.min(89,r.tilt))*Math.PI/180},this.axes&&(this.content.remove(this.axes.object),this.axes.dispose());let a=t.max.map((h,d)=>h-t.min[d]),l=Math.max(...a);this.axes=new Sc(t,e,o,s),this.content.add(this.axes.object),this.content.scale.set(...a.map(h=>2/(s?l:h))),this.equal=s,this.half.set(...a.map(h=>s?h/l:1)),this.clipping.forEach((h,d)=>{h.constant=this.half.getComponent(d>>1)+.001}),this.content.position.set(...t.max.map((h,d)=>-(h+t.min[d])/2*this.content.scale.getComponent(d))),this.content.updateMatrixWorld(!0);let c=JSON.stringify([t,s]);(!n||!this.moved||c!==this.boxKey)&&this.resetView(),this.boxKey=c}get steps(){return this.axes?.steps??[]}resize(e,t){let n=Math.max(120,Math.min(e,t));this.room=n/(n-48),this.usable={across:Math.max(.5,1-150/Math.max(1,e)),up:Math.max(.5,1-70/Math.max(1,t))},this.camera.aspect=e/Math.max(1,t),this.camera.updateProjectionMatrix(),this.version++,this.moved||this.resetView()}room=1.1;resetView(){let{turn:e,tilt:t}=this.angles,n=this.camera.fov*Math.PI/180,s=2*Math.atan(Math.tan(n/2)*this.camera.aspect),r=new R(Math.cos(t)*Math.cos(e),Math.cos(t)*Math.sin(e),Math.sin(t)),o=this.equal?this.distanceFor(r,e,Math.tan(s/2)*this.usable.across,Math.tan(n/2)*this.usable.up):this.room*Math.sqrt(3)/Math.sin(Math.min(n,s)/2);this.camera.position.copy(r).multiplyScalar(o),this.controls.target.set(0,0,0),this.controls.update(),this.moved=!1,this.version++,this.invalidate()}distanceFor(e,t,n,s){let r=new R(-Math.sin(t),Math.cos(t),0),o=new R().crossVectors(e,r),a=0;for(let l of[-1,1])for(let c of[-1,1])for(let h of[-1,1]){let d=new R(l,c,h).multiply(this.half);a=Math.max(a,d.dot(e)+Math.max(Math.abs(d.dot(r))/n,Math.abs(d.dot(o))/s))}return a}settled(e){return e-this.lastInput>Vu}step(){return this.controls.update()}prepare(){this.camera.updateMatrixWorld()}update(e){this.axes?.update(e,this.content.worldToLocal(this.camera.position.clone()))}dispose(){this.controls.removeEventListener("start",this.input),this.controls.removeEventListener("change",this.input),this.controls.domElement?.removeEventListener("dblclick",this.reset),this.controls.domElement?.removeEventListener("wheel",this.gateWheel,{capture:!0}),this.controls.dispose(),this.axes?.dispose()}input=()=>{this.moved=!0,this.version++,this.lastInput=performance.now(),this.invalidate()};reset=()=>this.resetView();gateWheel=e=>{e instanceof WheelEvent&&!uc(e,this.canvas)&&e.stopImmediatePropagation()}};var Dm=["blue","red","green","purple","orange","teal","pink","yellow"],qM={background:"#ffffff",foreground:"#1f2328",grid:"#d3d7de",gridMinor:"#eceef2",axis:"#3d4350",label:"#4b5260",surfaceLight:"#ffffff",series:["#2563eb","#dc2626","#16a34a","#7c3aed","#ea580c","#0d9488","#db2777","#ca8a04"]},$M={background:"#16181d",foreground:"#e6e8eb",grid:"#383c46",gridMinor:"#24272e",axis:"#b4bac5",label:"#a3a9b5",surfaceLight:"#ffffff",series:["#60a5fa","#f87171","#4ade80","#a78bfa","#fb923c","#2dd4bf","#f472b6","#facc15"]};function or(i){let e=getComputedStyle(i),t=matchMedia("(prefers-color-scheme: dark)").matches?$M:qM,n=(s,r)=>e.getPropertyValue(s).trim()||r;return{background:n("--plot-bg",t.background),foreground:n("--plot-fg",t.foreground),grid:n("--plot-grid",t.grid),gridMinor:n("--plot-grid-minor",t.gridMinor),axis:n("--plot-axis",t.axis),label:n("--plot-label",t.label),surfaceLight:n("--plot-surface-light",t.surfaceLight),series:t.series.map((s,r)=>n(`--plot-series-${r+1}`,s))}}var qi=null;function Gu(i,e){if(qi??=Object.assign(document.createElement("canvas"),{width:1,height:1}).getContext("2d",{willReadFrequently:!0}),!qi)return i;qi.fillStyle=e,qi.fillRect(0,0,1,1),qi.fillStyle="#000",qi.fillStyle=i,qi.fillRect(0,0,1,1);let[t,n,s]=qi.getImageData(0,0,1,1).data;return`#${[t,n,s].map(r=>r.toString(16).padStart(2,"0")).join("")}`}function Hu(i){return{color:new Ge().setStyle(i,Zt),css:i}}var Mc=class{constructor(e){this.theme=e;let t=Gu(e.background,"#ffffff"),n=a=>Hu(Gu(a,t));this.background=Hu(t),this.foreground=n(e.foreground),this.grid=n(e.grid),this.gridMinor=n(e.gridMinor),this.axis=n(e.axis),this.label=n(e.label),this.surfaceLight=n(e.surfaceLight),this.series=e.series.map(n);let{r:s,g:r,b:o}=this.background.color;this.dark=.2126*s+.7152*r+.0722*o<.2}theme;background;foreground;grid;gridMinor;axis;label;surfaceLight;series;dark;next=0;pick(e){if(e==="gray")return this.axis;if(e?.startsWith("#"))return Hu(Gu(e,this.background.css));let t=Dm.findIndex(n=>n===e);return t>=0?this.series[t%this.series.length]:this.series[this.next++%this.series.length]}};var ZM=22,jM=2;var wc=class{constructor(e,t){this.host=e;this.options=t;this.renderer=new Gl({antialias:!0}),this.renderer.localClippingEnabled=!0;let n=this.renderer.domElement;Sm(n),Object.assign(n.style,{display:"block",width:"100%",height:"100%",touchAction:"none"}),e.append(n),this.labels=new fc(e),n.addEventListener("pointerdown",this.grab),n.addEventListener("pointermove",this.pull),n.addEventListener("pointerup",this.release),n.addEventListener("pointercancel",this.release),n.addEventListener("pointermove",this.pointerMove),n.addEventListener("pointerleave",this.pointerLeave),this.observer=new ResizeObserver(()=>this.resize()),this.observer.observe(e),this.measure()}host;options;renderer;scene=new Dr;labels;observer;stage=null;elements=[];built=[];failed=[];handles=[];pulling=null;highlight=null;document=null;bindings=null;parameters={};palette=null;themeKey="";viewKey="";width=0;height=0;frameRequest=0;settleTimer=0;pointer=null;readout=null;setDocument(e,t={}){this.document=e,this.parameters=t;let n=this.options.theme?.()??or(this.host);this.themeKey=JSON.stringify(n);let s=new Mc(n);this.palette=s;let r=new ql(this.options.compile,this.options.compile.scopeOf(e,t));this.bindings=r,this.clearElements();let o=Op(e,r),a=`${e.dimension}:${JSON.stringify(o)}`,l=a===this.viewKey;this.viewKey=a;let c=this.stageFor(e.dimension),h=c instanceof Vn?bm(e,r,o):{min:[0,0,0],max:[1,1,1]};c instanceof Vn&&c.configure(s,h,l,Mu(e),Fp(e,r),wu(e)),this.handles=Vp(e,this.options.sliders?.()??{},r);let d={bindings:r,palette:s,box:h,clipping:c instanceof Vn?c.clipping:void 0,dimension:e.dimension,swatches:Up(e,s),steps:c instanceof Vn?c.steps:[],values:()=>this.parameters,handles:new Set(this.handles.map(m=>m.statement))},{built:u,failed:p}=pm(e,d);this.built=u,this.failed=p,this.elements=u.map(({element:m})=>m);for(let m of this.elements)c.content.add(m.object);if(c instanceof bi){let m=this.elements,y=x=>m.flatMap(f=>f.extent?.(x)??[]);c.configure(s,Np(e),{ranges:o,extents:y,equal:Mu(e),names:wu(e)},l),this.highlight=new Yi(s.background.color,s.background.color,{dimension:2,diameter:12,layer:$e.highlight}),this.highlight.object.visible=!1,c.root.add(this.highlight.object)}this.renderer.setClearColor(s.background.color,1),this.labels.setHalo(s.background.css),this.invalidate()}setParameters(e){if(!(!this.document||!this.bindings)){this.parameters=e,this.bindings.update(this.options.compile.scopeOf(this.document,e));for(let t of this.elements)t.refresh();this.invalidate()}}problems(){this.draw(performance.now(),!0);let e=t=>this.document?.statements[t].line??0;return[...this.failed.map(({index:t,message:n})=>({line:e(t),message:n})),...this.built.filter(({element:t})=>t.drawn?.()===!1).map(({index:t})=>({line:e(t),message:"This line shows nothing",empty:!0}))]}flush(){this.draw(performance.now(),!0)}resetView(){this.stage instanceof bi?this.stage.resetView(!0):this.stage?.resetView()}resize(){let e=this.options.theme?.()??or(this.host);this.document&&JSON.stringify(e)!==this.themeKey&&this.setDocument(this.document,this.parameters),this.measure(),this.invalidate()}snapshot(){this.draw(performance.now(),!0);let e=this.renderer.domElement,t=Object.assign(document.createElement("canvas"),{width:e.width,height:e.height}),n=t.getContext("2d");return n?(n.drawImage(e,0,0),this.labels.draw(n,this.renderer.getPixelRatio(),this.palette?.background.css??"#ffffff"),new Promise((s,r)=>t.toBlob(o=>o?s(o):r(new Error("Snapshot failed.")),"image/png"))):Promise.reject(new Error("Canvas 2D is unavailable."))}dispose(){cancelAnimationFrame(this.frameRequest),clearTimeout(this.settleTimer),this.observer.disconnect();let e=this.renderer.domElement;e.removeEventListener("pointerdown",this.grab),e.removeEventListener("pointermove",this.pull),e.removeEventListener("pointerup",this.release),e.removeEventListener("pointercancel",this.release),e.removeEventListener("pointermove",this.pointerMove),e.removeEventListener("pointerleave",this.pointerLeave),this.clearElements(),this.stage?.dispose(),this.stage=null,this.renderer.dispose(),this.renderer.forceContextLoss(),e.remove(),this.labels.dispose()}invalidate=()=>{this.frameRequest||(this.frameRequest=requestAnimationFrame(e=>this.draw(e,!1)))};stageFor(e){if(this.stage?.dimension===e)return this.stage;this.stage&&(this.scene.remove(this.stage.root),this.stage.dispose());let t=this.renderer.domElement;return this.stage=e===2?new bi(t,this.invalidate):new Vn(t,this.invalidate),this.stage.resize(this.width,this.height),this.scene.add(this.stage.root),this.stage}clearElements(){for(let e of this.elements)e.object.removeFromParent(),e.dispose();this.elements=[],this.highlight&&(this.highlight.object.removeFromParent(),this.highlight.dispose(),this.highlight=null)}measure(){this.width=this.host.clientWidth,this.height=this.host.clientHeight,this.renderer.setPixelRatio(this.pixelRatio(!0)),this.renderer.setSize(this.width,this.height,!1),this.stage?.resize(this.width,this.height)}pixelRatio(e){let t=Math.min(jM,window.devicePixelRatio||1),n=this.elements.some(s=>s instanceof sr);return e||!n?t:1}draw(e,t){cancelAnimationFrame(this.frameRequest),this.frameRequest=0;let n=this.stage;if(!n||this.width===0||this.height===0)return;let s=n instanceof Vn?n.step():n.step(e),r=t||!(n instanceof Vn)||n.settled(performance.now()),o=this.pixelRatio(r);o!==this.renderer.getPixelRatio()&&(this.renderer.setPixelRatio(o),this.renderer.setSize(this.width,this.height,!1)),r||(clearTimeout(this.settleTimer),this.settleTimer=window.setTimeout(this.invalidate,Vu+20)),n.prepare(),this.scene.updateMatrixWorld();let a=Gp({width:this.width,height:this.height,pixelRatio:o,camera:n.camera,view:n.view,version:n instanceof Vn?n.version:n.view.version,labels:this.labels},n.content);this.labels.begin(o),n.update(a);for(let l of this.elements)l.update(a);this.updateHover(a,n),this.labels.commit(a.width,a.height),this.renderer.render(this.scene,n.camera),s&&this.invalidate()}updateHover(e,t){let n=null,s=this.highlight;if(s&&(s.object.visible=!1),this.pointer&&t instanceof bi&&!t.dragging){let{x:r,y:o}=this.pointer,a=jp(this.elements.map(l=>l.snap?.(r,o,e)??null));n=a?{x:a.x,y:a.y,statement:a.statement}:Kp(e,r,o),a&&s&&(s.color=a.color,s.moveTo(a.x,a.y,0),s.update(e.pixelRatio))}Jp(n,this.readout)||(this.readout=n,this.options.onHover?.(n))}at(e){let t=this.renderer.domElement.getBoundingClientRect();return{x:e.clientX-t.left,y:e.clientY-t.top}}handleAt({x:e,y:t}){let n=this.stage,s=this.bindings,r=this.document;if(!(n instanceof bi)||!s||!r)return null;let o=null,a=ZM;for(let l of this.handles){let c=this.built.find(({index:d})=>d===l.statement)?.element.extent?.();if(!c)continue;let h=Math.hypot(n.view.pixelX(c.min[0])-e,n.view.pixelY(c.min[1])-t);h<=a&&(a=h,o=l)}return o}grab=e=>{if(e.button!==0&&e.pointerType==="mouse")return;let t=this.pulling?null:this.handleAt(this.at(e));t&&(this.pulling={handle:t,pointer:e.pointerId},this.renderer.domElement.setPointerCapture(e.pointerId),this.renderer.domElement.focus({preventScroll:!0}),e.stopImmediatePropagation(),e.preventDefault())};pull=e=>{let t=this.renderer.domElement;if(!this.pulling){t.style.cursor=this.handles.length&&this.handleAt(this.at(e))?"grab":"";return}if(e.stopImmediatePropagation(),e.pointerId!==this.pulling.pointer||!(this.stage instanceof bi))return;t.style.cursor="grabbing";let{x:n,y:s}=this.at(e),r=this.stage.view,o=(a,l)=>Math.hypot(r.pixelX(a)-n,r.pixelY(l)-s);this.options.onPull?.(this.pulling.handle.pull(r.worldX(n),r.worldY(s),o,this.parameters),!1)};release=e=>{!this.pulling||e.pointerId!==this.pulling.pointer||(e.stopImmediatePropagation(),this.pulling=null,this.renderer.domElement.style.cursor="",this.options.onPull?.({},!0))};pointerMove=e=>{let t=this.renderer.domElement.getBoundingClientRect();this.pointer={x:e.clientX-t.left,y:e.clientY-t.top},this.invalidate()};pointerLeave=()=>{this.pointer=null,this.invalidate()}};var JM=1e3,Ec=class{constructor(e,t,n={}){this.onHover=t;this.drag=n;this.element.append(this.host),this.observer=new IntersectionObserver(([s])=>this.observe(s.isIntersecting),{rootMargin:"200px"}),this.observer.observe(e)}onHover;drag;element=Wi("div","plot-stage");host=Wi("div","plot-canvas");observer;scene=null;still=null;document=null;parameters={};visible=!1;sleepTimer=0;theme(){return or(this.host)}setDocument(e,t){this.document=e,this.parameters=t,this.scene?.setDocument(e,t)}setParameters(e){this.parameters=e,this.scene?.setParameters(e)}setHeight(e){this.element.style.height=`${e}px`,this.resize()}problems(){return this.wake(),this.scene?.problems()??[]}flush(){this.scene?.flush()}resetView(){this.scene?.resetView()}resize(){this.scene?.resize()}snapshot(){return this.scene?this.scene.snapshot():this.still?Promise.resolve(this.still.blob):Promise.reject(new Error("The plot has no image yet."))}dispose(){clearTimeout(this.sleepTimer),this.observer.disconnect(),this.scene?.dispose(),this.scene=null,this.clearStill(),this.element.remove()}observe(e){this.visible=e,clearTimeout(this.sleepTimer),e?this.wake():this.scene&&(this.sleepTimer=window.setTimeout(()=>{this.sleep()},JM))}async sleep(){let e=this.scene;if(!e)return;let t=await e.snapshot().catch(()=>null);if(!(this.visible||this.scene!==e)){if(t){let n=URL.createObjectURL(t),s=Wi("img","plot-still");s.alt="",s.src=n,this.clearStill(),this.still={image:s,blob:t,url:n},this.host.append(s)}this.onHover(null),e.dispose(),this.scene=null}}wake(){if(this.scene)return;this.scene=new wc(this.host,{compile:Yc,onHover:this.onHover,...this.drag}),this.document&&this.scene.setDocument(this.document,this.parameters);let e=this.still;e&&requestAnimationFrame(()=>{this.still===e&&this.clearStill()})}clearStill(){this.still&&(this.still.image.remove(),URL.revokeObjectURL(this.still.url),this.still=null)}};function Nm(i,e){let t=Lo(e.source);for(let o of t.statements)o.line<=(e.defines??0)&&(o.attributes={...o.attributes,hidden:!0});let n=Wi("div","plot-root"),s=new Yl,r=new Ec(n,o=>s.show(o),{sliders:()=>e.sliders??{},onPull:e.onPull});return r.element.style.height=`${e.height??320}px`,r.element.append(s.element),n.append(r.element),i.append(n),r.setDocument(t,e.values??{}),{element:n,document:t,errors:()=>t.errors,problems:()=>r.problems(),setValues:o=>r.setParameters(o),flush:()=>r.flush(),resetView:()=>r.resetView(),resize:()=>r.resize(),setHeight:o=>r.setHeight(o),destroy(){r.dispose(),n.remove()}}}return Wm(KM);})();
