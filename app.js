(() => {
"use strict";
const $ = (s, root=document) => root.querySelector(s);
const $$ = (s, root=document) => [...root.querySelectorAll(s)];
const money = n => new Intl.NumberFormat("ru-RU",{maximumFractionDigits:0}).format(Math.round(Number(n)||0)) + " ₽";
const number = n => new Intl.NumberFormat("ru-RU",{maximumFractionDigits:1}).format(Number(n)||0);
const esc = s => String(s).replace(/[&<>"']/g,c=>({"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#39;"}[c]));
const cars = window.CARS_DATA || [];
const fuelNames = {petrol:"Бензин",diesel:"Дизель",hybrid:"Гибрид",electric:"Электро"};
const energyUnits = {petrol:"₽/л",diesel:"₽/л",hybrid:"₽/л",electric:"₽/кВт·ч"};
const defaults = {years:3,mileage:15000};
let state = {cars:[null,null],custom:[false,false],results:null};
let toastTimer;
function notify(msg){const el=$("#toast");el.textContent=msg;el.classList.add("show");clearTimeout(toastTimer);toastTimer=setTimeout(()=>el.classList.remove("show"),2600)}
function clone(obj){return JSON.parse(JSON.stringify(obj))}
function carById(id){return cars.find(c=>c.id===id)}
function makeDefault(id){return clone(carById(id)||cars[0])}
function fillSelects(){
  [1,2].forEach((n,i)=>{const sel=$("#car"+n+"Select");sel.innerHTML=cars.map(c=>'<option value="'+esc(c.id)+'">'+esc(c.name+' · '+c.year)+'</option>').join("");sel.value=state.cars[i]?.id||cars[i]?.id;});
}
function preview(i){
 const c=state.cars[i];if(!c)return;
 $("#car"+(i+1)+"Preview").innerHTML='<strong>'+esc(c.name)+'</strong>'+esc(c.kind)+' · '+money(c.price)+' · '+c.hp+' л.с. · '+number(c.consumption)+' '+(c.fuel==="electric"?"кВт·ч":"л")+'/100 км';
}
function chooseCar(i,id){state.cars[i]=makeDefault(id);state.custom[i]=false;preview(i)}
function showStep(n){
 $$(".screen").forEach(s=>s.classList.remove("active"));$("#screen"+n).classList.add("active");
 $$(".step").forEach((s,i)=>{s.classList.toggle("active",i===n-1);s.classList.toggle("done",i<n-1)});
 window.scrollTo({top:0,behavior:"smooth"});
}
function usePreset(key){
 const map={"jolion-rav4":["haval-jolion","toyota-rav4"],"petrol-hybrid":["haval-jolion","evolute-i-space"],"vesta-rio":["lada-vesta","kia-rio"]};
 const ids=map[key];if(!ids)return;ids.forEach((id,i)=>chooseCar(i,id));fillSelects();preview(0);preview(1);showStep(2);renderForms();
}
function renderForms(){
 [0,1].forEach(i=>{
 const c=state.cars[i],n=i+1;$("#formTitle"+n).textContent=c.name;
 if(!Number.isFinite(Number(c.energyPrice)))c.energyPrice=c.fuel==="electric"?12:62;
 const field=(label,key,value,unit="",step="1",min="0")=>'<div class="field"><label>'+label+'</label><div class="input-with-unit"><input data-car="'+i+'" data-key="'+key+'" type="number" min="'+min+'" step="'+step+'" value="'+esc(value)+'">'+(unit?'<span>'+unit+'</span>':"")+'</div></div>';
 const select=(label,key,opts,val)=>'<div class="field"><label>'+label+'</label><select data-car="'+i+'" data-key="'+key+'">'+opts.map(o=>'<option value="'+o[0]+'" '+(o[0]===val?"selected":"")+'>'+o[1]+'</option>').join("")+'</select></div>';
 const fuelOpts=Object.entries(fuelNames).map(([k,v])=>[k,v]);
 $("#form"+n).innerHTML=
 '<div class="field full"><label>Название автомобиля</label><input data-car="'+i+'" data-key="name" type="text" maxlength="45" value="'+esc(c.name)+'"></div>'+
 field("Цена покупки","price",c.price,"₽","10000","100000")+
 field("Мощность двигателя","hp",c.hp,"л.с.","1","1")+
 select("Тип двигателя","fuel",fuelOpts,c.fuel)+
 field("Расход на 100 км","consumption",c.consumption,c.fuel==="electric"?"кВт·ч":"л","0.1","0.1")+
 field("Цена топлива / энергии","energyPrice",c.energyPrice,c.fuel==="electric"?"₽/кВт·ч":"₽/л","0.1","0")+
 field("Плановое ТО в год","service",c.service,"₽","1000","0")+
 field("ОСАГО в год (оценка)","insurance",c.insurance,"₽","500","0")+
 field("Потеря цены за 3 года","depreciation",Math.round(c.depreciation*100),"%","1","0")+
 '<div class="field full"><label>Способ покупки</label><div class="finance-toggle"><button type="button" data-finance="'+i+'" data-mode="cash" class="'+(c.finance?.mode!=="loan"?"active":"")+'">Наличные</button><button type="button" data-finance="'+i+'" data-mode="loan" class="'+(c.finance?.mode==="loan"?"active":"")+'">Автокредит</button></div><div class="finance-fields" id="finance'+i+'" style="'+(c.finance?.mode==="loan"?"":"display:none")+'">'+
 '<div class="field"><label>Первоначальный взнос, ₽</label><input type="number" min="0" data-loan="'+i+'" data-key="down" value="'+(c.finance?.down??Math.round(c.price*.2))+'"></div>'+
 '<div class="field"><label>Срок кредита, лет</label><input type="number" min="1" max="10" data-loan="'+i+'" data-key="term" value="'+(c.finance?.term??5)+'"></div>'+
 '<div class="field"><label>Ставка, % годовых</label><input type="number" min="0" max="60" step=".1" data-loan="'+i+'" data-key="rate" value="'+(c.finance?.rate??19)+'"></div>'+
 '<div class="field"><label>Платёж в месяц (оценка)</label><div class="help" id="payment'+i+'">Рассчитаем автоматически</div></div></div></div>';
 c.finance=c.finance||{mode:"cash",down:Math.round(c.price*.2),term:5,rate:19};
 });
 updateFuelPriceUnit();
}
function updateFuelPriceUnit(){}
function readForms(){
 $$("[data-car]").forEach(el=>{
 const i=Number(el.dataset.car),key=el.dataset.key;let v=el.value;
 if(key==="name")v=v.trim()||"Мой автомобиль";else if(key==="fuel"){}else v=Number(v);
 if(key==="depreciation")v=Math.max(0,Math.min(90,v))/100;
 if(key==="price")v=Math.max(100000,v);
 if(key==="hp")v=Math.max(1,v);
 if(key==="consumption")v=Math.max(.1,v);
 state.cars[i][key]=v;
 });
 $$("[data-loan]").forEach(el=>{const c=state.cars[Number(el.dataset.loan)];c.finance[el.dataset.key]=Number(el.value)||0});
}
function annuity(principal,annualRate,months,paidMonths=months){
 if(principal<=0||months<=0)return {payment:0,total:0,interest:0};
 const r=annualRate/1200;
 const payment=r===0?principal/months:principal*r/(1-Math.pow(1+r,-months));
 let balance=principal,interest=0,totalPaid=0;
 for(let m=0;m<Math.min(months,paidMonths);m++){const monthInterest=balance*r;const principalPart=Math.min(balance,payment-monthInterest);interest+=monthInterest;balance-=principalPart;totalPaid+=payment;}
 return {payment,total:totalPaid,interest:Math.max(0,interest)};
}
function calculateCar(c,years,mileage){
 const annualDistance=mileage, distance=annualDistance*years;
 const resaleLoss=Math.min(.85,c.depreciation*Math.pow(years/3,0.82));
 const depreciation=c.price*resaleLoss;
 const unitPrice=Math.max(0,Number(c.energyPrice)||0);
 const energy=distance/100*c.consumption*unitPrice;
 const taxRate=c.hp<=100?12:c.hp<=150?25:c.hp<=200?50:c.hp<=250?75:150;
 const tax=c.fuel==="electric"?0:c.hp*taxRate*years;
 const insurance=c.insurance*years;
 const service=c.service*years;
 const loanMonths=Math.max(1,(c.finance?.term||1)*12);
 const finance=c.finance?.mode==="loan"?annuity(Math.max(0,c.price-Math.min(c.price,c.finance.down||0)),c.finance.rate||0,loanMonths,Math.min(years*12,loanMonths)): {payment:0,total:0,interest:0};
 const creditInterest=finance.interest;
 const total=depreciation+energy+tax+insurance+service+creditInterest;
 return {distance,depreciation,energy,tax,insurance,service,creditInterest,total,perKm:distance?total/distance:0,monthly:finance.payment,resaleValue:c.price-depreciation};
}
function getSettings(){
 const years=Number($("#years").value),mileage=Number($("#mileage").value);
 if(![1,3,5].includes(years)||!Number.isFinite(mileage)||mileage<1000||mileage>100000)throw new Error("Проверь срок владения и годовой пробег.");
 return {years,mileage};
}
function runCalculation(){
 readForms();const s=getSettings();
 const results=state.cars.map(c=>calculateCar(c,s.years,s.mileage));
 state.results={...s,cars:clone(state.cars),results};
 renderResults();updateUrl();showStep(3);
}
function renderResults(){
 const {years,results,cars:cs}=state.results;
 const a=results[0],b=results[1],diff=Math.abs(a.total-b.total),winner=a.total<=b.total?0:1,loser=1-winner;
 $("#winnerBanner").innerHTML='<div><div class="winner-kicker">ПОБЕДИТЕЛЬ ДУЭЛИ · '+(diff<1?"НИЧЬЯ":"МЕНЬШЕ РАСХОДОВ")+'</div><h3>'+(diff<1?"Практически ничья":esc(cs[winner].name+" выгоднее"))+'</h3><p>'+(diff<1?"Разница в расчёте практически отсутствует.":"За "+years+" "+(years===1?"год":years<5?"года":"лет")+" владения при заданных условиях.")+'</p></div><div class="winner-saving"><b>'+money(diff)+'</b><span>экономия победителя</span></div>';
 const max=Math.max(a.total,b.total,1);
 $("#resultCars").innerHTML=cs.map((c,i)=>'<article class="result-car '+(i===winner?"winner":"")+'"><div class="result-car-head"><span class="picker-label">АВТОМОБИЛЬ 0'+(i+1)+'</span>'+(i===winner?'<span class="badge-win">ВЫГОДНЕЕ</span>':"")+'</div><h3>'+esc(c.name)+'</h3><div class="car-sub">'+esc(c.kind)+' · '+c.hp+' л.с.</div><div class="total-cost">'+money(results[i].total)+'</div><div class="per-km">'+number(results[i].perKm)+' ₽ за 1 км · '+number(results[i].distance)+' км пробега</div><div class="cost-mini"><span style="width:'+(results[i].total/max*100)+'%"></span></div></article>').join("");
 $("#chartPeriod").textContent=years+" "+(years===1?"ГОД":years<5?"ГОДА":"ЛЕТ");
 const categories=[["energy","Энергия"],["tax","Налог"],["insurance","ОСАГО"],["service","ТО"],["creditInterest","Проценты"],["depreciation","Потеря цены"]];
 const maxCat=Math.max(...categories.flatMap(([k])=>results.map(r=>r[k])),1);
 $("#costBars").innerHTML=categories.map(([k,label])=>'<div class="bar-row"><div class="bar-label">'+label+'</div><div class="bar-pair"><div class="bar-track"><div class="bar-fill one" style="width:'+(a[k]/maxCat*100)+'%"></div></div><div class="bar-track"><div class="bar-fill two" style="width:'+(b[k]/maxCat*100)+'%"></div></div><div class="bar-values"><span>1 · '+money(a[k])+'</span><span>2 · '+money(b[k])+'</span></div></div></div>').join("");
 $("#resultDetails").innerHTML=cs.map((c,i)=>{const r=results[i];return '<article class="detail-card"><h4>Авто 0'+(i+1)+' · '+esc(c.name)+'</h4>'+[['Потеря стоимости',r.depreciation],['Топливо / энергия',r.energy],['Транспортный налог',r.tax],['ОСАГО',r.insurance],['Плановое ТО',r.service],['Переплата по кредиту',r.creditInterest],['Остаточная стоимость',r.resaleValue]].map(([k,v])=>'<div class="detail-row"><span>'+k+'</span><b>'+money(v)+'</b></div>').join("")+'</article>'}).join("");
}
function serializable(){
 return {v:1,years:Number($("#years").value),mileage:Number($("#mileage").value),cars:state.cars.map(c=>({...c}))};
}
function updateUrl(){
 try{const json=JSON.stringify(serializable());const encoded=btoa(unescape(encodeURIComponent(json)));const url=new URL(location.href);url.searchParams.set("car1",state.cars[0].id||"custom");url.searchParams.set("car2",state.cars[1].id||"custom");url.searchParams.set("duel",encoded);history.replaceState(null,"",url)}catch(e){console.warn("URL encoding failed",e)}
}
function loadFromUrl(){
 const p=new URLSearchParams(location.search);
 if(p.has("duel")){try{const obj=JSON.parse(decodeURIComponent(escape(atob(p.get("duel")))));if(obj.v===1&&Array.isArray(obj.cars)&&obj.cars.length===2){state.cars=obj.cars.map((c,i)=>({...makeDefault(c.id),...c,finance:c.finance||{mode:"cash"}}));$("#years").value=[1,3,5].includes(Number(obj.years))?obj.years:3;$("#mileage").value=Math.min(100000,Math.max(1000,Number(obj.mileage)||15000));return true}}catch(e){console.warn("Invalid duel URL",e)}}
 const ids=[p.get("car1"),p.get("car2")];if(ids.some(Boolean)){ids.forEach((id,i)=>{if(carById(id))chooseCar(i,id)});return true}return false;
}
async function copyLink(){
 updateUrl();const url=location.href;
 try{await navigator.clipboard.writeText(url);notify("Ссылка на дуэль скопирована!")}catch(e){const input=document.createElement("textarea");input.value=url;document.body.append(input);input.select();document.execCommand("copy");input.remove();notify("Ссылка скопирована!")}
}
function drawShareCard(){
 const canvas=$("#shareCanvas"),ctx=canvas.getContext("2d"),{years,results,cars:cs}=state.results;
 const a=results[0],b=results[1],winner=a.total<=b.total?0:1,diff=Math.abs(a.total-b.total);
 ctx.fillStyle="#0d141d";ctx.fillRect(0,0,1080,1080);
 const grad=ctx.createLinearGradient(0,0,1080,1080);grad.addColorStop(0,"#1c2a36");grad.addColorStop(1,"#0d141d");ctx.fillStyle=grad;ctx.fillRect(34,34,1012,1012);
 ctx.strokeStyle="#b8f34a";ctx.lineWidth=3;ctx.strokeRect(34,34,1012,1012);
 ctx.fillStyle="#b8f34a";ctx.font="800 34px Manrope,Arial";ctx.fillText("АВТО",78,112);ctx.fillStyle="#f2f5f8";ctx.fillText("ДУЭЛЬ",174,112);
 ctx.fillStyle="#91a0b1";ctx.font="600 19px Manrope,Arial";ctx.fillText("ЧЕСТНОЕ СРАВНЕНИЕ СТОИМОСТИ ВЛАДЕНИЯ",78,151);
 ctx.fillStyle="#f2f5f8";ctx.font="800 52px Manrope,Arial";ctx.fillText("КТО ДЕШЕВЛЕ В СОДЕРЖАНИИ?",78,244);
 ctx.fillStyle="#91a0b1";ctx.font="500 23px Manrope,Arial";ctx.fillText("Расчёт на "+years+" "+(years===1?"год":years<5?"года":"лет")+" · "+money(state.results.mileage)+" км в год",80,291);
 const drawCar=(x,y,c,r,i)=>{ctx.fillStyle="#172331";ctx.fillRect(x,y,440,300);ctx.strokeStyle=i===winner?"#b8f34a":"#405064";ctx.lineWidth=2;ctx.strokeRect(x,y,440,300);ctx.fillStyle=i===winner?"#b8f34a":"#69b9ff";ctx.font="800 20px Manrope,Arial";ctx.fillText("АВТО 0"+(i+1),x+28,y+43);ctx.fillStyle="#f2f5f8";ctx.font="800 31px Manrope,Arial";wrapText(ctx,c.name,x+28,y+95,380,39);ctx.fillStyle="#91a0b1";ctx.font="500 19px Manrope,Arial";ctx.fillText(c.kind,x+28,y+151);ctx.fillStyle="#f2f5f8";ctx.font="800 36px Manrope,Arial";ctx.fillText(money(r.total),x+28,y+215);ctx.fillStyle="#91a0b1";ctx.font="500 19px Manrope,Arial";ctx.fillText(number(r.perKm)+" ₽ / км",x+28,y+257);if(i===winner){ctx.fillStyle="#b8f34a";ctx.font="800 15px Manrope,Arial";ctx.fillText("ВЫГОДНЕЕ",x+300,y+43)}};
 drawCar(80,345,cs[0],a,0);drawCar(560,345,cs[1],b,1);
 ctx.fillStyle="#b8f34a";ctx.font="800 22px Manrope,Arial";ctx.fillText(diff<1?"ПОЧТИ НИЧЬЯ":("ВЫГОДА: "+money(diff)),80,735);
 ctx.fillStyle="#f2f5f8";ctx.font="800 38px Manrope,Arial";ctx.fillText(diff<1?"Разница минимальна":(cs[winner].name+" экономит больше"),80,792);
 ctx.fillStyle="#91a0b1";ctx.font="500 19px Manrope,Arial";ctx.fillText("Топливо · налог · ОСАГО · ТО · кредит · потеря цены",80,850);
 ctx.fillText("Ориентировочный расчёт. Реальные расходы могут отличаться.",80,930);
 ctx.fillStyle="#b8f34a";ctx.font="700 18px Manrope,Arial";ctx.fillText("Создай свою дуэль: "+location.host,80,982);
}
function wrapText(ctx,text,x,y,maxWidth,lineHeight){const words=String(text).split(" ");let line="";for(const word of words){const test=line?line+" "+word:word;if(ctx.measureText(test).width>maxWidth&&line){ctx.fillText(line,x,y);line=word;y+=lineHeight}else line=test}ctx.fillText(line,x,y)}
function downloadCard(){
 if(!state.results)return;drawShareCard();const link=document.createElement("a");link.download="avt duel-result.png".replace(" ","");link.href=$("#shareCanvas").toDataURL("image/png");link.click();
}
function makeCustom(i){
 const c=state.cars[i];state.custom[i]=true;const name=prompt("Название автомобиля:",c.name);if(name!==null){c.name=name.trim()||"Мой автомобиль";renderForms();preview(i)}
}
function bind(){
 $("#car1Select").addEventListener("change",e=>{chooseCar(0,e.target.value);preview(0)});
 $("#car2Select").addEventListener("change",e=>{chooseCar(1,e.target.value);preview(1)});
 $$("[data-preset]").forEach(b=>b.addEventListener("click",()=>usePreset(b.dataset.preset)));
 $("#custom1").addEventListener("click",()=>{state.custom[0]=true;state.cars[0].name=prompt("Название автомобиля:",state.cars[0].name)||state.cars[0].name;renderForms();showStep(2)});
 $("#custom2").addEventListener("click",()=>{state.custom[1]=true;state.cars[1].name=prompt("Название автомобиля:",state.cars[1].name)||state.cars[1].name;renderForms();showStep(2)});
 $("#toStep2").addEventListener("click",()=>{readForms();renderForms();showStep(2)});
 $("#backTo1").addEventListener("click",()=>showStep(1));
 $("#calculate").addEventListener("click",()=>{try{runCalculation()}catch(e){notify(e.message)}});
 $("#copyLink").addEventListener("click",copyLink);$("#downloadCard").addEventListener("click",downloadCard);
 $("#editDuel").addEventListener("click",()=>{renderForms();showStep(2)});
 $("#newDuel").addEventListener("click",()=>{history.replaceState(null,"",location.pathname);state.cars=[makeDefault(cars[0].id),makeDefault(cars[1].id)];state.results=null;fillSelects();preview(0);preview(1);showStep(1)});
 $("#themeToggle").addEventListener("click",()=>{document.body.classList.toggle("light");localStorage.setItem("avt_theme",document.body.classList.contains("light")?"light":"dark")});
 $("#toTop").addEventListener("click",e=>{e.preventDefault();window.scrollTo({top:0,behavior:"smooth"})});
 document.addEventListener("change",e=>{if(e.target.matches('[data-car][data-key="fuel"]')){readForms();const i=Number(e.target.dataset.car);state.cars[i].fuel=e.target.value;state.cars[i].energyPrice=state.cars[i].fuel==="electric"?12:62;renderForms()}});
 document.addEventListener("click",e=>{const b=e.target.closest("[data-finance]");if(!b)return;const i=Number(b.dataset.finance),mode=b.dataset.mode;state.cars[i].finance.mode=mode;$$('[data-finance="'+i+'"]').forEach(x=>x.classList.toggle("active",x.dataset.mode===mode));$("#finance"+i).style.display=mode==="loan"?"grid":"none"});
}
function init(){
 if(!cars.length){notify("Не удалось загрузить базу автомобилей.");return}
 state.cars=[makeDefault(cars[0].id),makeDefault(cars[6].id)];
 const fromUrl=loadFromUrl();fillSelects();
 [0,1].forEach(i=>{const sel=$("#car"+(i+1)+"Select");if(state.cars[i].id)sel.value=state.cars[i].id;preview(i)});
 if(localStorage.getItem("avt_theme")==="light")document.body.classList.add("light");
 bind();renderForms();
 if(fromUrl){showStep(2);notify("Дуэль загружена из ссылки. Проверьте параметры и рассчитайте результат.")}
}
document.addEventListener("DOMContentLoaded",init);
})();