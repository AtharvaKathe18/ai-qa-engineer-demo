import {MODES, runScenario, summarize} from "./engine.mjs";
import {executeFixture} from "./fixture.mjs";
const $=id=>document.getElementById(id);
const el=(tag,text,parent,cls)=>{const node=document.createElement(tag);if(text!==undefined)node.textContent=String(text);if(cls)node.className=cls;if(parent)parent.append(node);return node;};
const descriptions={normal:"Login and to-do CRUD",drift:"Recover changed selector",flaky:"Transient failure then pass",bug:"Persistent failure across retries"};
const key="qa-browser-lab-v1";
let history=[];
try{const saved=JSON.parse(localStorage.getItem(key)||"[]");if(Array.isArray(saved))history=saved.slice(0,100).filter(r=>MODES.includes(r.mode)&&Array.isArray(r.attempts));}catch{}
let current=[],busy=false,connection=null,liveBusy=false;
function renderMetrics(){const counts=summarize(current);$("metrics").replaceChildren();for(const name of Object.keys(counts)){const card=el("div",undefined,$("metrics"),"metric");el("span",name,card);el("strong",counts[name],card,name);}}
function renderRecord(result,mount){
  const box=el("div",undefined,mount,"result"),head=el("div",undefined,box,"result-head");
  el("strong",descriptions[result.mode]||result.mode,head);el("span",result.status,head,"status "+result.status);
  el("p",result.attempts.length+" attempt(s) · "+(result.healed?"Selector recovered · ":"")+new Date(result.timestamp).toLocaleString(),box,"muted");
  for(const attempt of result.attempts){const d=el("details",undefined,box);el("summary","Attempt "+attempt.number+" · "+attempt.status+" · "+attempt.duration+"ms",d);el("p",attempt.message,d);const list=el("ul",undefined,d);for(const step of attempt.steps||[])el("li",(step.passed?"✓ ":"✗ ")+step.label,list);}
}
function render(){renderMetrics();$("results").replaceChildren();if(!current.length)el("p","No checks executed yet.",$("results"),"muted");current.forEach(x=>renderRecord(x,$("results")));$("history-list").replaceChildren();if(!history.length)el("p","No saved history.",$("history-list"),"muted");history.forEach(x=>renderRecord(x,$("history-list")));}
function setBusy(value){busy=value;document.querySelectorAll("#scenarios button,#all").forEach(x=>x.disabled=value);}
async function run(modes){if(busy)return;setBusy(true);current=[];render();try{for(const mode of modes){const result=await runScenario(mode,(m,a)=>executeFixture($("fixture"),m,a),a=>$("progress").textContent="Running "+mode+" · attempt "+a);current.push(result);history.unshift(result);history=history.slice(0,100);try{localStorage.setItem(key,JSON.stringify(history));}catch{$("progress").textContent="Storage unavailable; results kept for this session.";}render();}$("progress").textContent="Finished "+modes.length+" scenario(s).";}finally{setBusy(false);}}
for(const mode of MODES){const button=el("button",undefined,$("scenarios"),"scenario");el("strong",mode[0].toUpperCase()+mode.slice(1),button);el("small",descriptions[mode],button);button.addEventListener("click",()=>run([mode]));}
$("all").addEventListener("click",()=>run(MODES));
document.querySelectorAll("[data-tab]").forEach(button=>button.addEventListener("click",()=>{document.querySelectorAll("[data-tab]").forEach(x=>x.setAttribute("aria-selected",String(x===button)));document.querySelectorAll(".view").forEach(x=>x.hidden=x.id!==button.dataset.tab);}));
$("export").addEventListener("click",()=>{const u=URL.createObjectURL(new Blob([JSON.stringify(history,null,2)],{type:"application/json"}));const a=document.createElement("a");a.href=u;a.download="qa-browser-lab-history.json";a.click();setTimeout(()=>URL.revokeObjectURL(u),1000);});
function liveState(value){liveBusy=value;for(const id of ["generate","execute","refresh"])$(id).disabled=value||!connection;for(const x of $("connection").elements)x.disabled=value;}
function endpoint(raw){const url=new URL(raw);if(url.username||url.password||url.search||url.hash||url.pathname!=="/")throw new Error("Use a backend origin without credentials, path or query.");if(url.protocol!=="https:"&&!(url.protocol==="http:"&&["localhost","127.0.0.1","[::1]"].includes(url.hostname)))throw new Error("Use HTTPS or a local loopback backend.");return url.origin;}
async function request(path,options={}){
  if(!connection)throw new Error("Connect a backend first.");
  if(!path.startsWith("/")||path.startsWith("//"))throw new Error("Invalid API path.");
  const headers=new Headers(options.headers);if(connection.token)headers.set("Authorization","Bearer "+connection.token);
  if(options.body)headers.set("Content-Type","application/json");
  const response=await fetch(connection.origin+path,{...options,headers,credentials:"omit",redirect:"error",signal:AbortSignal.timeout(120000)});
  if(!response.ok){let reason;try{const data=await response.json();reason=typeof data.detail==="string"?data.detail:null;}catch{}throw new Error(reason||"Backend returned HTTP "+response.status);}
  return response;
}
const json=async(path,options)=> (await request(path,options)).json();
$("connection").addEventListener("submit",async e=>{e.preventDefault();if(liveBusy)return;connection=null;clearLive();liveState(true);try{connection={origin:endpoint($("api").value),token:$("token").value.trim()};const health=await json("/health");if(health.status!=="healthy")throw new Error("Unexpected health response");await json("/api/v1/history?limit=1");$("connection-status").textContent="Connected to "+connection.origin;$("token").value="";}catch(error){connection=null;$("connection-status").textContent="Connection failed: "+error.message;}finally{liveState(false);}});
document.querySelectorAll("[data-demo]").forEach(button=>button.addEventListener("click",()=>{
  if(liveBusy)return;
  const mode=button.dataset.demo;
  $("target").value="http://127.0.0.1:4174/?mode="+mode;
  $("instructions").value="Run the backend's trusted "+mode+" login fixture.";
  const steps=["Open browser","Fill 'Email address' with 'qa@example.test'","Fill 'Password' with 'DemoPass123!'","Click button 'Sign in'","Verify heading 'Your tasks' is visible"];
  if(mode==="normal")steps.push("Fill 'New task' with 'Release verification'","Click button 'Add task'","Verify text 'Release verification' is visible");
  $("plan").value=JSON.stringify([{id:"demo-"+mode,title:"Backend "+mode+" fixture",steps}],null,2);
}));
function formData(){const url=new URL($("target").value);if(!["https:","http:"].includes(url.protocol)||url.username||url.password)throw new Error("Enter an authorized HTTP(S) target URL");const instructions=$("instructions").value.trim();if(!instructions)throw new Error("Testing instructions required");return {url:url.href,instructions};}
async function action(fn){if(liveBusy||!connection)return;liveState(true);try{await fn();}catch(error){$("live-progress").textContent="Error: "+error.message;}finally{liveState(false);}}
$("generate").addEventListener("click",()=>action(async()=>{const payload=formData();$("live-progress").textContent="Generating with connected AI service…";const data=await json("/api/v1/tests/generate",{method:"POST",body:JSON.stringify(payload)});$("plan").value=JSON.stringify(data.tests,null,2);$("live-progress").textContent="Generated "+data.tests.length+" test cases.";}));
const blobs=new Set();
function clearLive(){for(const blob of blobs)URL.revokeObjectURL(blob);blobs.clear();$("live-results").replaceChildren();}
function displayServerResult(result){
  const box=el("div",undefined,$("live-results"),"result"),head=el("div",undefined,box,"result-head");el("strong",result.name,head);el("span",result.status,head,"status "+result.status);el("p",result.duration+" · "+result.url,box,"muted");
  if(result.wasHealed)el("p","Self-healing recorded",box,"Passed");
  if(result.retryInfo)el("p",result.retryInfo.attempts+" attempt(s) · "+(result.retryInfo.note||""),box,"muted");
  if(result.failureDetails)el("p",result.failureDetails.errorMessage,box);
  for(const shot of result.screenshots||[]){
    if(!/^\/api\/v1\/artifacts\/screenshots\/\d+$/.test(shot.screenshotUrl))continue;
    const button=el("button","View PNG evidence",box);
    button.addEventListener("click",async()=>{button.disabled=true;try{const response=await request(shot.screenshotUrl);if(!response.headers.get("content-type")?.startsWith("image/png"))throw new Error("Unexpected image type");const url=URL.createObjectURL(await response.blob());blobs.add(url);const img=el("img",undefined,box);img.src=url;img.alt="Playwright execution screenshot";button.textContent="PNG loaded";}catch(error){button.textContent="PNG unavailable: "+error.message;button.disabled=false;}});
  }
}
$("execute").addEventListener("click",()=>action(async()=>{
  const payload=formData();const raw=$("plan").value.trim();if(raw){payload.testCases=JSON.parse(raw);if(!Array.isArray(payload.testCases)||!payload.testCases.length)throw new Error("Enter a nonempty JSON test-case array.");}
  clearLive();const run=await json("/api/v1/executions/run",{method:"POST",body:JSON.stringify(payload)});const id=encodeURIComponent(run.runId);const deadline=Date.now()+3600000;
  while(Date.now()<deadline){const status=await json("/api/v1/executions/"+id+"/status");$("live-progress").textContent="Run "+run.runId+" · "+status.stage+" · "+status.percent+"% ("+status.completedTests+"/"+status.totalTests+")";if(["completed","aborted"].includes(status.status)){const data=await json("/api/v1/results?runId="+id+"&limit=100");data.results.forEach(displayServerResult);return;}await new Promise(r=>setTimeout(r,1000));}throw new Error("Polling timed out; check backend history.");
}));
$("refresh").addEventListener("click",()=>action(async()=>{clearLive();const data=await json("/api/v1/history?limit=100");for(const run of data.history){const box=el("div",undefined,$("live-results"),"result");el("strong",run.runName+" · "+run.status,box);el("p",run.targetUrl+" · Passed "+run.passed+" · Flaky "+run.flaky+" · Failed "+run.failed+" · Aborted "+run.aborted,box,"muted");}if(!data.history.length)el("p","No backend runs yet.",$("live-results"));$("live-progress").textContent="Server history refreshed.";}));
render();
