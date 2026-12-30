// This is an original, deliberately controlled login/to-do fixture.
// Tests interact with DOM inputs, click events and observed state.
export async function executeFixture(mount, mode, attempt) {
  mount.replaceChildren();
  const steps = [];
  let healed = false;
  const pause = () => new Promise(resolve => setTimeout(resolve, 90));
  const h = (tag, text, parent=mount) => {
    const node = document.createElement(tag);
    if (text) node.textContent = text;
    parent.append(node);
    return node;
  };
  const header = h("h3","Fixture: " + mode);
  const form = h("form", "");
  const emailLabel=h("label","Email",form);
  const email=h("input","",emailLabel);email.type="email";email.required=true;
  const passwordLabel=h("label","Password",form);
  const password=h("input","",passwordLabel);password.type="password";password.required=true;
  const login=h("button","Sign in",form);login.type="submit";login.id=mode==="drift"?"login-v2":"login-submit";
  const feedback=h("p","Awaiting login"); feedback.setAttribute("role","status");
  form.addEventListener("submit",e=>{
    e.preventDefault();
    if (email.value!=="demo@example.test" || password.value!=="FixturePass123!") {
      feedback.textContent="Invalid credentials"; return;
    }
    if (mode==="bug" || (mode==="flaky" && attempt===1)) {
      feedback.textContent=mode==="bug"?"Injected persistent failure":"Injected transient failure";return;
    }
    feedback.textContent="Authenticated";
    form.hidden=true;
    const panel=h("section",""); panel.id="task-panel";
    h("h4","Your tasks",panel);
    const todo=h("input","",panel);todo.placeholder="New task";todo.setAttribute("aria-label","New task");
    const add=h("button","Add task",panel);add.type="button";
    const list=h("ul","",panel);
    add.addEventListener("click",()=>{
      const value=todo.value.trim();
      if (!value) return;
      const item=h("li","",list);
      const title=h("span",value,item);
      const completed=h("input","",item);completed.type="checkbox";completed.setAttribute("aria-label","Complete "+value);
      completed.addEventListener("change",()=>title.classList.toggle("done",completed.checked));
      const remove=h("button","Delete",item);remove.addEventListener("click",()=>item.remove());
      todo.value="";
    });
  });
  const check=(label, condition)=>{
    steps.push({label, passed:Boolean(condition)});
    return Boolean(condition);
  };
  check("Fixture mounted",mount.contains(header));
  email.value="demo@example.test";password.value="FixturePass123!";
  check("Credentials entered",email.validity.valid && password.value.length>0);
  let button=mount.querySelector("#login-submit");
  if (!button) {
    const candidates=[...mount.querySelectorAll("button")].filter(el=>el.textContent==="Sign in");
    if(candidates.length===1){button=candidates[0];healed=true;steps.push({label:"Recovered changed selector by unique accessible button text",passed:true});}
  }
  if(!check("Login control located",button))return {status:"failed",steps,healed,message:"Login button not found"};
  button.click(); await pause();
  if(!check("Authenticated",feedback.textContent==="Authenticated"))
    return {status:"failed",steps,healed,message:feedback.textContent};
  const panel=mount.querySelector("#task-panel");
  if(!check("Task panel displayed",panel && !panel.hidden))return {status:"failed",steps,healed,message:"Task panel missing"};
  const input=panel.querySelector('input[aria-label="New task"]');
  input.value="Verify release";
  panel.querySelector("button").click();await pause();
  const item=panel.querySelector("li");
  check("Task creation",item?.querySelector("span")?.textContent==="Verify release");
  const checkbox=item?.querySelector('input[type="checkbox"]');checkbox?.click();
  check("Task completion",item?.querySelector("span")?.classList.contains("done"));
  item?.querySelector("button")?.click();
  check("Task deletion",panel.querySelectorAll("li").length===0);
  return {status:steps.every(s=>s.passed)?"passed":"failed",steps,healed,message:steps.every(s=>s.passed)?"All assertions passed":"Task assertion failed"};
}
