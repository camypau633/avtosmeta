(function(){
"use strict";
const $=(s,root=document)=>root.querySelector(s), $$=(s,root=document)=>[...root.querySelectorAll(s)];
const money=n=>new Intl.NumberFormat("ru-RU",{maximumFractionDigits:0}).format(Math.round(Number(n)||0))+" ₽";
const number=n=>new Intl.NumberFormat("ru-RU",{maximumFractionDigits:1}).format(Number(n)||0);
const esc=s=>String(s).replace(/[&<>"']/g,c=>({"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#39;"}[c]));
const cars=window.CARS_DATA||[],fuelNames={petrol:"Бензин",diesel:"Дизель",hybrid:"Гибрид",electric:"Электро"};
let state={cars:[null,null],results:null},toastTimer;
function notify(msg){const el=$("#toast");el.textContent=msg;el.classList.add("show");clearTimeout(toastTimer);toastTimer=setTimeout(()=>el.classList.remove("show"),2600)}
function clone(v){return JSON.parse(JSON.stringify(v))}
function carById(id){return cars.find(c=>c.id===id)}
function makeDefault(id){return clone(carById(id)||cars[0])}
function filteredCars(i){const q=$("#car"+(i+1)+"Search").value.trim().toLocaleLowerCase("ru");return cars.filter(c=>!q||(c.name+" "+(c.brand||"")+" "+c.year+" "+c.kind).toLocaleLowerCase("ru").includes(q)).sort((a,b)=>(a.brand||"").localeCompare(b.brand||"","ru")||a.name.localeCompare(b.name,"ru"))}
function fillSelect(i){
 const sel=$("#car"+(i+1)+"Select"),current=state.cars[i]?.id,list=filteredCars(i);
 sel.innerHTML=list.map(c=>'<option value="'+esc(c.id)+'">'+esc(c.name+" · "+c.year+" · "+c.kind+" · "+money(c.price))+'</option>').join("");
 if(list.some(c=>c.id===current))sel.value=current;
 else if(String(current||"").startsWith("custom-")){sel.insertAdjacentHTML("beforeend",'<option value="'+esc(current)+'">'+esc(state.cars[i].name)+" · свои данные</option>");sel.value=current}
 else if(list.length){sel.value=list[0].id;state.cars[i]=makeDefault(list[0].id)}
 else sel.innerHTML='<option value="">Ничего не найдено</option>';
 preview(i);
}
function fillSelects(){[0,1].forEach(fillSelect)}
function preview(i){const c=state.cars[i];if(!c)return;$("#car"+(i+1)+"Preview").innerHTML="<strong>"+esc(c.name)+"</strong>"+esc(c.year+" · "+c.kind)+"<br>"+money(c.price)+" · "+c.hp+" л.с. · "+number(c.consumption)+" "+(c.fuel==="electric"?"кВт·ч":"л")+"/100 км"}
function chooseCar(i,id){if(!carById(id))return;state.cars[i]=makeDefault(id);preview(i)}
function showStep(n){$$(".screen").forEach(s=>s.classList.remove("active"));$("#screen"+n).classList.add("active");$$(".step").forEach((s,i)=>{s.classList.toggle("active",i===n-1);s.classList.toggle("done",i<n-1)});window.scrollTo({top:0,behavior:"smooth"})}
function usePreset(key){const map={"jolion-rav4":["haval-jolion","toyota-rav4"],"petrol-hybrid":["haval-jolion","evolute-i-space"],"vesta-rio":["lada-vesta-ng","kia-rio"]};const ids=map[key];if(!ids)return;ids.forEach((id,i)=>chooseCar(i,id));[0,1].forEach(i=>{$("#car"+(i+1)+"Search").value="";fillSelect(i)});showStep(2);renderForms()}
function renderForms(){
 [0,1].forEach(i=>{const c=state.cars[i],n=i+1;$("#formTitle"+n).textContent=c.name;if(!Number.isFinite(Number(c.energyPrice)))c.energyPrice=c.fuel==="electric"?12:63;
 const field=(label,key,value,unit="",step="1",min="0")=>'<div class="field"><label>'+label+'</label><div class="input-with-unit"><input data-car="'+i+'" data-key="'+key+'" type="number" min="'+min+'" step="'+step+'" value="'+esc(value)+'">'+(unit?'<span>'+unit+'</span>':"")+'</div></div>';
 const select=(label,key,opts,val)=>'<div class="field"><label>'+label+'</label><select data-car="'+i+'" data-key="'+key+'">'+opts.map(o=>'<option value="'+o[0]+'" '+(o[0]===val?"selected":"")+'>'+o[1]+'</option>').join("")+'</select></div>';
 const fuelOpts=Object.entries(fuelNames).map(([k,v])=>[k,v]);
 $("#form"+n).innerHTML='<div class="field full"><label>Название автомобиля</label><input data-car="'+i+'" data-key="name" type="text" maxlength="55" value="'+esc(c.name)+'"></div>'+
 field("Цена покупки","price",c.price,"₽","10000","100000")+field("Мощность","hp",c.hp,"л.с.","1","1")+
 select("Тип двигателя","fuel",fuelOpts,c.fuel)+field("Расход на 100 км","consumption",c.consumption,c.fuel==="electric"?"кВт·ч":"л","0.1","0.1")+
 field("Цена топлива / энергии","energyPrice",c.energyPrice,c.fuel==="electric"?"₽/кВт·ч":"₽/л","0.1","0")+
 field("Плановое ТО за год","service",c.service,"₽","1000","0")+field("ОСАГО за год","insurance",c.insurance,"₽","500","0")+
 field("Потеря цены за 3 года","depreciation",Math.round(c.depreciation*100),"%","1","0")+
 '<div class="field full"><label>Покупка</label><div class="finance-toggle"><button type="button" data-finance="'+i+'" data-mode="cash" class="'+(c.finance?.mode!=="loan"?"active":"")+'">Наличные</button><button type="button" data-finance="'+i+'" data-mode="loan" class="'+(c.finance?.mode==="loan"?"active":"")+'">Автокредит</button></div><div class="finance-fields" id="finance'+i+'" style="'+(c.finance?.mode==="loan"?"":"display:none")+'">'+
 '<div class="field"><label>Первоначальный взнос, ₽</label><input type="number" min="0" data-loan="'+i+'" data-key="down" value="'+(c.finance?.down??Math.round(c.price*.2))+'"></div>'+
 '<div class="field"><label>Срок кредита, лет</label><input type="number" min="1" max="10" data-loan="'+i+'" data-key="term" value="'+(c.finance?.term??5)+'"></div>'+
 '<div class="field"><label>Ставка, % годовых</label><input type="number" min="0" max="60" step=".1" data-loan="'+i+'" data-key="rate" value="'+(c.finance?.rate??19)+'"></div>'+
 '<div class="field"><label>Платёж в месяц</label><div class="help" id="payment'+i+'">Оценка по аннуитетной схеме</div></div></div></div>';
 c.finance=c.finance||{mode:"cash",down:Math.round(c.price*.2),term:5,rate:19};
 });
}
function readForms(){
 $$("[data-car]").forEach(el=>{const i=Number(el.dataset.car),k=el.dataset.key;let v=el.value;if(k==="name")v=v.trim()||"Мой автомобиль";else if(k!=="fuel")v=Number(v);if(k==="depreciation")v=Math.max(0,Math.min(90,v))/100;if(k==="price")v=Math.max(100000,v);if(k==="hp")v=Math.max(1,v);if(k==="consumption")v=Math.max(.1,v);if(["energyPrice","service","insurance"].includes(k))v=Math.max(0,v);state.cars[i][k]=v});
 $$("[data-loan]").forEach(el=>{const c=state.cars[Number(el.dataset.loan)];c.finance[el.dataset.key]=Math.max(0,Number(el.value)||0)});
}
function annuity(principal,rate,months,paidMonths){if(principal<=0||months<=0)return{payment:0,interest:0};const r=rate/1200,payment=r===0?principal/months:principal*r/(1-Math.pow(1+r,-months));let balance=principal,interest=0;for(let m=0;m<Math.min(months,paidMonths);m++){const int=balance*r,part=Math.min(balance,payment-int);interest+=int;balance-=part}return{payment,interest}}
function calculateCar(c,years,mileage){
 const distance=years*mileage,lossRate=Math.min(.85,Math.max(0,c.depreciation)*Math.pow(years/3,.82)),depreciation=c.price*lossRate;
 const energy=distance/100*c.consumption*Math.max(0,c.energyPrice||0);
 // Упрощённая федеральная оценка. Фактические ставки и льготы зависят от региона.
 const taxRate=c.hp<=100?12:c.hp<=150?25:c.hp<=200?50:c.hp<=250?75:150,tax=c.hp*taxRate*years;
 const insurance=Math.max(0,c.insurance)*years,service=Math.max(0,c.service)*years;
 const months=Math.max(1,Math.round((c.finance?.term||1)*12)),principal=Math.max(0,c.price-Math.min(c.price,c.finance?.down||0));
 const loan=c.finance?.mode==="loan"?annuity(principal,c.finance.rate||0,months,Math.min(years*12,months)):{payment:0,interest:0};
 const creditInterest=loan.interest,total=depreciation+energy+tax+insurance+service+creditInterest;
 return{distance,depreciation,energy,tax,insurance,service,creditInterest,total,perKm:distance?total/distance:0,monthly:loan.payment,resaleValue:c.price-depreciation};
}
function getSettings(){const years=Number($("#years").value),mileage=Number($("#mileage").value);if(![1,3,5].includes(years)||!Number.isFinite(mileage)||mileage<1000||mileage>100000)throw Error("Укажите срок 1, 3 или 5 лет и пробег от 1 000 до 100 000 км в год.");return{years,mileage}}
function runCalculation(){readForms();const s=getSettings(),results=state.cars.map(c=>calculateCar(c,s.years,s.mileage));state.results={...s,cars:clone(state.cars),results};renderResults();updateUrl();showStep(3)}
function renderResults(){
 const {years,results,cars:cs}=state.results;
 const a=results[0],b=results[1],diff=Math.abs(a.total-b.total),winner=a.total<=b.total?0:1;
 $("#winnerBanner").innerHTML=`<div><div class="winner-kicker">${diff<1?"РАЗНИЦА В РАСХОДАХ МИНИМАЛЬНА":"НИЖЕ СТОИМОСТЬ ВЛАДЕНИЯ ЗА "+years+" ЛЕТ"}</div><h3>${diff<1?"По расчёту почти ничья":esc(cs[winner].name)+" дешевле в содержании"}</h3><p>На одинаковом пробеге ${number(state.results.mileage)} км в год.</p></div><div class="winner-saving"><b>${money(diff)}</b><span>${diff<1?"разница":"экономия за весь срок"}</span></div>`;
 const max=Math.max(a.total,b.total,1);
 $("#resultCars").innerHTML=cs.map((c,i)=>`<article class="result-car ${i===winner?"winner":""}"><div class="result-car-head"><span class="picker-label">АВТОМОБИЛЬ 0${i+1}</span>${i===winner?'<span class="badge-win">ДЕШЕВЛЕ</span>':""}</div><h3>${esc(c.name)}</h3><div class="car-sub">${esc(c.kind)} · ${c.hp} л.с.</div><div class="total-cost">${money(results[i].total)}</div><div class="per-km">${number(results[i].perKm)} ₽ за 1 км · ${number(results[i].distance)} км</div><div class="cost-mini"><span style="width:${results[i].total/max*100}%"></span></div></article>`).join("");
 $("#chartPeriod").textContent=years+" "+(years===1?"ГОД":years<5?"ГОДА":"ЛЕТ");
 const cats=[["energy","Топливо / энергия","fuel"],["depreciation","Потеря цены","depreciation"],["creditInterest","Проценты по кредиту","credit"],["taxInsurance","Налог и ОСАГО","tax"],["service","ТО","service"]];
 $("#costBars").innerHTML=results.map((r,i)=>{const vals=[r.energy,r.depreciation,r.creditInterest,r.tax+r.insurance,r.service],sum=vals.reduce((x,y)=>x+y,0)||1;return `<div class="stack-group"><div class="stack-label">Авто 0${i+1}</div><div><div class="stack-line">${cats.map((c,j)=>`<span class="stack-segment ${c[2]}" title="${c[1]}: ${money(vals[j])}" style="width:${vals[j]/sum*100}%"></span>`).join("")}</div><div class="stack-caption">${esc(cs[i].name)} · ${money(r.total)}</div></div></div>`}).join("");
 $("#resultDetails").innerHTML=cs.map((c,i)=>{const r=results[i];return `<article class="detail-card"><h4>Авто 0${i+1} · ${esc(c.name)}</h4>${[["Потеря стоимости",r.depreciation],["Топливо / энергия",r.energy],["Транспортный налог",r.tax],["ОСАГО",r.insurance],["Плановое ТО",r.service],["Проценты по кредиту",r.creditInterest],["Остаточная стоимость",r.resaleValue]].map(([k,v])=>`<div class="detail-row"><span>${k}</span><b>${money(v)}</b></div>`).join("")}</article>`}).join("");
}
function serializable(){return{v:2,years:Number($("#years").value),mileage:Number($("#mileage").value),cars:state.cars.map(c=>({...c}))}}
function updateUrl(){try{const encoded=btoa(unescape(encodeURIComponent(JSON.stringify(serializable())))),url=new URL(location.href);url.searchParams.set("car1",state.cars[0].id||"custom");url.searchParams.set("car2",state.cars[1].id||"custom");url.searchParams.set("duel",encoded);history.replaceState(null,"",url)}catch(e){console.warn("URL encoding failed",e)}}
function loadFromUrl(){const p=new URLSearchParams(location.search);if(p.has("duel")){try{const obj=JSON.parse(decodeURIComponent(escape(atob(p.get("duel")))));if((obj.v===1||obj.v===2)&&Array.isArray(obj.cars)&&obj.cars.length===2){state.cars=obj.cars.map(c=>({...makeDefault(c.id),...c,finance:c.finance||{mode:"cash"}}));$("#years").value=[1,3,5].includes(Number(obj.years))?obj.years:3;$("#mileage").value=Math.min(100000,Math.max(1000,Number(obj.mileage)||15000));return true}}catch(e){console.warn("Bad shared duel URL",e)}}const ids=[p.get("car1"),p.get("car2")];if(ids.some(Boolean)){ids.forEach((id,i)=>{if(carById(id))state.cars[i]=makeDefault(id)});return true}return false}
async function copyLink(){updateUrl();try{await navigator.clipboard.writeText(location.href);notify("Ссылка скопирована")}catch(e){const t=document.createElement("textarea");t.value=location.href;document.body.append(t);t.select();document.execCommand("copy");t.remove();notify("Ссылка скопирована")}}
function drawShareCard(){
 const canvas=$("#shareCanvas"),ctx=canvas.getContext("2d"),{years,results,cars:cs}=state.results,a=results[0],b=results[1],winner=a.total<=b.total?0:1,diff=Math.abs(a.total-b.total);
 ctx.fillStyle="#111820";ctx.fillRect(0,0,1080,1080);ctx.fillStyle="#19232d";ctx.fillRect(42,42,996,996);ctx.strokeStyle="#c6f05b";ctx.lineWidth=2;ctx.strokeRect(42,42,996,996);
 ctx.fillStyle="#c6f05b";ctx.fillRect(78,78,8,42);ctx.fillStyle="#f2f4f5";ctx.font="900 30px Arial";ctx.fillText("AVTOSMETA",101,110);ctx.fillStyle="#a4b0ba";ctx.font="600 15px Arial";ctx.fillText("СРАВНЕНИЕ СТОИМОСТИ ВЛАДЕНИЯ",78,151);
 ctx.fillStyle="#f2f4f5";ctx.font="800 44px Arial";ctx.fillText("СОВОКУПНЫЕ РАСХОДЫ",78,226);ctx.fillText("ЗА ВЫБРАННЫЙ ПЕРИОД",78,278);
 ctx.fillStyle="#a4b0ba";ctx.font="18px Arial";ctx.fillText(years+" "+(years===1?"ГОД":years<5?"ГОДА":"ЛЕТ")+"  /  "+money(state.results.mileage)+" КМ В ГОД",80,322);
 const drawCar=(x,c,r,i)=>{ctx.fillStyle="#202c37";ctx.fillRect(x,365,442,300);ctx.strokeStyle=i===winner?"#c6f05b":"#46545f";ctx.lineWidth=2;ctx.strokeRect(x,365,442,300);ctx.fillStyle=i===winner?"#c6f05b":"#6db8df";ctx.font="800 17px Arial";ctx.fillText("АВТОМОБИЛЬ 0"+(i+1),x+25,407);ctx.fillStyle="#f2f4f5";ctx.font="800 28px Arial";wrap(ctx,c.name,x+25,456,390,34,2);ctx.fillStyle="#a4b0ba";ctx.font="16px Arial";ctx.fillText(c.kind,x+25,535);ctx.fillStyle="#f2f4f5";ctx.font="800 34px Arial";ctx.fillText(money(r.total),x+25,594);ctx.fillStyle="#a4b0ba";ctx.font="17px Arial";ctx.fillText(number(r.perKm)+" ₽ / КМ",x+25,630);if(i===winner){ctx.fillStyle="#c6f05b";ctx.font="800 13px Arial";ctx.fillText("НИЖЕ СТОИМОСТЬ ВЛАДЕНИЯ",x+250,407)}};
 drawCar(78,cs[0],a,0);drawCar(560,cs[1],b,1);
 ctx.fillStyle="#c6f05b";ctx.font="800 18px Arial";ctx.fillText(diff<1?"РАЗНИЦА В РАСХОДАХ": "ЭКОНОМИЯ ЗА ПЕРИОД",80,739);
 ctx.fillStyle="#f2f4f5";ctx.font="900 52px Arial";ctx.fillText(money(diff),78,807);
 ctx.fillStyle="#a4b0ba";ctx.font="17px Arial";ctx.fillText(diff<1?"По указанным параметрам значения близки.":cs[winner].name+" имеет меньшую расчётную стоимость владения.",80,851);
 ctx.strokeStyle="#46545f";ctx.beginPath();ctx.moveTo(78,902);ctx.lineTo(1000,902);ctx.stroke();
 ctx.fillStyle="#a4b0ba";ctx.font="15px Arial";ctx.fillText("Топливо · налог · ОСАГО · ТО · кредит · потеря цены",80,940);
 ctx.fillStyle="#c6f05b";ctx.font="800 17px Arial";ctx.fillText("AVTOSMETA",80,984);ctx.fillStyle="#a4b0ba";ctx.font="13px Arial";ctx.fillText("Ориентировочный расчёт · camypau633.github.io/avtosmeta",202,984);
}
function wrap(ctx,text,x,y,maxWidth,lineHeight,maxLines){const words=String(text).split(/\s+/);let line="",lines=0;for(const word of words){const test=line?line+" "+word:word;if(ctx.measureText(test).width>maxWidth&&line){ctx.fillText(line,x,y);line=word;y+=lineHeight;lines++;if(lines>=maxLines-1)break}else line=test}if(line){let out=line;while(ctx.measureText(out).width>maxWidth&&out.length>3)out=out.slice(0,-2)+"…";ctx.fillText(out,x,y)}}
function downloadCard(){if(!state.results)return;drawShareCard();const link=document.createElement("a");link.download="avtosmeta-result.png";link.href=$("#shareCanvas").toDataURL("image/png");link.click()}
function makeCustom(i){readForms();const c=state.cars[i];const name=prompt("Как назвать автомобиль?",c.name);if(name!==null){c.name=name.trim()||"Мой автомобиль";c.id="custom-"+(i+1);$("#car"+(i+1)+"Search").value="";fillSelect(i);renderForms();showStep(2)}}
function bind(){
 [0,1].forEach(i=>{$("#car"+(i+1)+"Search").addEventListener("input",()=>fillSelect(i));$("#car"+(i+1)+"Select").addEventListener("change",e=>chooseCar(i,e.target.value))});
 $$("[data-preset]").forEach(b=>b.addEventListener("click",()=>usePreset(b.dataset.preset)));
 $("#custom1").addEventListener("click",()=>makeCustom(0));$("#custom2").addEventListener("click",()=>makeCustom(1));
 $("#toStep2").addEventListener("click",()=>{renderForms();showStep(2)});$("#backTo1").addEventListener("click",()=>showStep(1));
 $("#calculate").addEventListener("click",()=>{try{runCalculation()}catch(e){notify(e.message)}});
 $("#copyLink").addEventListener("click",copyLink);$("#downloadCard").addEventListener("click",downloadCard);
 $("#editDuel").addEventListener("click",()=>{renderForms();showStep(2)});
 $("#newDuel").addEventListener("click",()=>{history.replaceState(null,"",location.pathname);state.cars=[makeDefault("haval-jolion"),makeDefault("toyota-rav4")];state.results=null;[0,1].forEach(i=>{$("#car"+(i+1)+"Search").value=""});fillSelects();showStep(1)});
 $("#themeToggle").addEventListener("click",()=>{document.body.classList.toggle("light");try{localStorage.setItem("avt_theme",document.body.classList.contains("light")?"light":"dark")}catch(e){}});
 $("#toTop").addEventListener("click",e=>{e.preventDefault();window.scrollTo({top:0,behavior:"smooth"})});
 document.addEventListener("change",e=>{if(e.target.matches('[data-car][data-key="fuel"]')){readForms();const i=Number(e.target.dataset.car),c=state.cars[i];c.energyPrice=c.fuel==="electric"?12:63;renderForms()}});
 document.addEventListener("click",e=>{const b=e.target.closest("[data-finance]");if(!b)return;const i=Number(b.dataset.finance),mode=b.dataset.mode;state.cars[i].finance.mode=mode;$$('[data-finance="'+i+'"]').forEach(x=>x.classList.toggle("active",x.dataset.mode===mode));$("#finance"+i).style.display=mode==="loan"?"grid":"none"});
}
function init(){const count=$("#catalogCount");if(count)count.textContent=cars.length+" моделей";if(cars.length<100){console.warn("Catalog contains fewer than 100 cars:",cars.length);notify("Каталог загружен не полностью.")}if(!cars.length){notify("Не удалось загрузить каталог.");return}state.cars=[makeDefault("haval-jolion"),makeDefault("toyota-rav4")];const fromUrl=loadFromUrl();bind();fillSelects();renderForms();[0,1].forEach(preview);try{if(localStorage.getItem("avt_theme")==="light")document.body.classList.add("light")}catch(e){}if(fromUrl){showStep(2);notify("Параметры из ссылки загружены. Проверьте их и нажмите «Посчитать».")}}
document.addEventListener("DOMContentLoaded",init);
})();