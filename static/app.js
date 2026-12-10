const $ = id => document.getElementById(id);
let engine = null, history = [], busy = false;
const key = "nova-ai-chat-v2";
function status(ok, text) { $("connection").textContent=text; $("statusDot").classList.toggle("ok",ok); }
function addMessage(role,text="") {
  $("welcome").style.display="none";
  const row=document.createElement("div"); row.className="message "+role;
  const avatar=document.createElement("div"); avatar.className="avatar"; avatar.textContent=role==="user"?"ТЫ":"N";
  const bubble=document.createElement("div"); bubble.className="bubble"; bubble.textContent=text;
  row.append(avatar,bubble); $("messages").appendChild(row);
  $("conversation").scrollTop=$("conversation").scrollHeight; return bubble;
}
function save(){try{localStorage.setItem(key,JSON.stringify(history));}catch{}}
function restore(){try{const a=JSON.parse(localStorage.getItem(key)||"[]");if(Array.isArray(a)){history=a.filter(x=>["user","assistant"].includes(x.role)&&typeof x.content==="string");history.forEach(x=>addMessage(x.role,x.content));}}catch{history=[];}}
async function loadModel(){
  if(engine||busy)return;
  if(!navigator.gpu){$("engineTitle").textContent="WebGPU не поддерживается";$("engineMessage").textContent="Попробуй актуальный Chrome или Edge и обнови драйвер Radeon. Без WebGPU эта сборка не запустит модель.";status(false,"WebGPU недоступен");return;}
  $("loadModel").disabled=true;$("loadModel").textContent="Загрузка…";$("engineTitle").textContent="Подготовка модели";status(false,"Загрузка модели");
  try{
    const webllm=await import("https://esm.run/@mlc-ai/web-llm");
    engine=await webllm.CreateMLCEngine($("model").value,{initProgressCallback:r=>{
      const p=Math.round((r.progress||0)*100);$("progressBar").style.width=p+"%";
      $("engineTitle").textContent="Загрузка модели · "+p+"%";$("engineMessage").textContent=r.text||"Скачивание и подготовка модели. Не закрывай вкладку.";
    }});
    $("engineTitle").textContent="NOVA AI готова";$("engineMessage").textContent="Модель загружена и сохранена в кэше браузера.";
    $("progressBar").style.width="100%";$("prompt").disabled=false;$("prompt").placeholder="Напиши сообщение NOVA…";$("send").disabled=false;
    $("loadModel").textContent="Модель загружена";$("model").disabled=true;status(true,"Модель готова");
  }catch(e){engine=null;$("engineTitle").textContent="Не удалось загрузить модель";$("engineMessage").textContent=(e?.message||String(e))+" Проверь WebGPU, драйвер и свободную память.";$("loadModel").disabled=false;$("loadModel").textContent="Повторить загрузку";status(false,"Ошибка загрузки");}
}
async function sendMessage(){
  const text=$("prompt").value.trim();if(!text||busy||!engine)return;
  $("prompt").value="";$("prompt").style.height="auto";history.push({role:"user",content:text});addMessage("user",text);const out=addMessage("assistant","");
  busy=true;$("send").disabled=true;
  try{
    const stream=await engine.chat.completions.create({messages:[{role:"system",content:"Ты NOVA AI — полезный русскоязычный ИИ-ассистент. Отвечай ясно и точно. Если не знаешь ответа, скажи об этом."},...history],temperature:0.7,stream:true,max_tokens:700});
    let answer="";for await(const chunk of stream){answer+=chunk.choices?.[0]?.delta?.content||"";out.textContent=answer;$("conversation").scrollTop=$("conversation").scrollHeight;}
    history.push({role:"assistant",content:answer||"Модель не вернула текст."});save();
  }catch(e){out.classList.add("error");out.textContent="Ошибка генерации: "+(e?.message||String(e));history.pop();}
  finally{busy=false;$("send").disabled=false;$("prompt").focus();}
}
function reset(){if(busy)return;history=[];$("messages").innerHTML="";$("welcome").style.display="";try{localStorage.removeItem(key);}catch{}}
$("loadModel").addEventListener("click",loadModel);$("send").addEventListener("click",sendMessage);$("model").addEventListener("change",()=>{$("engineMessage").textContent="Выбрана модель "+$("model").selectedOptions[0].text+". Нажми «Загрузить модель».";});
$("prompt").addEventListener("keydown",e=>{if(e.key==="Enter"&&!e.shiftKey){e.preventDefault();sendMessage();}});
$("prompt").addEventListener("input",()=>{$("prompt").style.height="auto";$("prompt").style.height=Math.min($("prompt").scrollHeight,180)+"px";});
$("newChat").addEventListener("click",reset);$("clearChat").addEventListener("click",reset);
document.querySelectorAll("[data-prompt]").forEach(b=>b.addEventListener("click",()=>{$("prompt").value=b.dataset.prompt;$("prompt").focus();}));
restore();
if(navigator.gpu){status(true,"WebGPU доступен");}else{status(false,"WebGPU не поддерживается");$("engineTitle").textContent="Нужен браузер с WebGPU";}
