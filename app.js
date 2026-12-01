import { observeSession } from "./auth-ui.js";
import {
  watchComplaints, createComplaint, updateComplaint,
  watchActionPlans, createActionPlan, updateActionPlan
} from "./firestore-service.js";
import { buildClusters } from "./intelligence.js";

const $ = s => document.querySelector(s);
const $$ = s => [...document.querySelectorAll(s)];
let currentUser = null, profile = null, complaints = [], plans = [], clusters = [];
let stopComplaints = null, stopPlans = null, selectedCluster = null;

function esc(value) {
  return String(value ?? "").replace(/[&<>"']/g, c => ({"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;", "'":"&#39;"}[c]));
}
function dateOf(value) {
  const date = value?.toDate ? value.toDate() : value instanceof Date ? value : null;
  return date ? date.toLocaleDateString("en-IN", {day:"2-digit",month:"short",year:"numeric"}) : "Just now";
}
function statusClass(status) { return String(status || "Open").toLowerCase().replace(/\s+/g,"-"); }
function dateFromString(value) { return value ? new Date(`${value}T23:59:59`) : null; }
function toast(message) {
  const el = $("#toast"); el.textContent = message; el.classList.add("show");
  clearTimeout(toast.timer); toast.timer = setTimeout(() => el.classList.remove("show"), 3300);
}
function setModal(id, open) { $(id).classList.toggle("show", open); }
function complaintRow(c, all = false) {
  const canUpdate = profile.role === "admin" || profile.role === "officer";
  return `<tr>
    <td><span class="complaint-title">${esc(c.title)}</span><span class="complaint-id">${esc(c.id.slice(0,9).toUpperCase())}</span></td>
    <td>${esc(c.category)}</td>${all ? `<td>${esc(c.department)}</td>` : ""}
    <td><span class="pill ${esc((c.priority || "Medium").toLowerCase())}">${esc(c.priority || "Medium")}</span></td>
    <td>${canUpdate ? `<select class="inline-status" data-id="${esc(c.id)}" aria-label="Update complaint status">${["Open","In review","Resolved"].map(s=>`<option ${c.status===s?"selected":""}>${s}</option>`).join("")}</select>` : `<span class="status ${statusClass(c.status)}">${esc(c.status || "Open")}</span>`}</td>
    <td>${dateOf(c.createdAt)}</td></tr>`;
}
function renderComplaints() {
  const recent = [...complaints].sort((a,b)=>(b.createdAt?.toMillis?.()||0)-(a.createdAt?.toMillis?.()||0));
  $("#recentRows").innerHTML = recent.slice(0,5).map(c=>complaintRow(c)).join("") || '<tr><td colspan="5">No complaints submitted yet.</td></tr>';
  renderAllComplaints(recent);
  $("#navComplaintCount").textContent = complaints.length;
  $("#complaintUpdated").textContent = "Live Firestore updates";
  $$(".inline-status").forEach(select => select.addEventListener("change", async e => {
    e.target.disabled = true;
    try { await updateComplaint(e.target.dataset.id,{status:e.target.value}); toast("Complaint status updated."); }
    catch(err) { toast(err.message || "Could not update complaint."); e.target.value = complaints.find(c=>c.id===e.target.dataset.id)?.status || "Open"; }
    finally { e.target.disabled = false; }
  }));
}
function renderAllComplaints(list = complaints) {
  const search = ($("#searchInput")?.value || "").toLowerCase();
  const status = $("#statusFilter")?.value || "All", priority = $("#priorityFilter")?.value || "All";
  const filtered = list.filter(c => (status === "All" || c.status === status) && (priority === "All" || c.priority === priority) &&
    [c.id,c.title,c.department,c.category,c.location,c.description].join(" ").toLowerCase().includes(search));
  $("#allRows").innerHTML = filtered.map(c=>complaintRow(c,true)).join("") || '<tr><td colspan="6">No complaints match your filters.</td></tr>';
  $("#complaintCount").textContent = `(${filtered.length})`;
}
function renderTrendChart() {
  const now = new Date();
  const days = Array.from({length:7},(_,i)=>{const d=new Date(now);d.setHours(0,0,0,0);d.setDate(d.getDate()-(6-i));return d;});
  const counts = days.map(day=>{const next=new Date(day);next.setDate(next.getDate()+1);const received=complaints.filter(c=>{const t=c.createdAt?.toDate?.();return t&&t>=day&&t<next;}).length;const resolved=complaints.filter(c=>{const t=c.updatedAt?.toDate?.();return c.status==="Resolved"&&t&&t>=day&&t<next;}).length;return {day,received,resolved};});
  const max=Math.max(1,...counts.flatMap(x=>[x.received,x.resolved]));
  $("#trendChart").innerHTML=`<div class="live-bars">${counts.map(x=>`<div class="live-bar-day"><div class="live-bar-pair"><i class="received-bar" style="height:${Math.max(3,x.received/max*100)}%" title="${x.received} received"></i><i class="resolved-bar" style="height:${Math.max(3,x.resolved/max*100)}%" title="${x.resolved} resolved"></i></div><small>${x.day.toLocaleDateString("en-IN",{day:"2-digit",month:"short"})}</small><b>${x.received}/${x.resolved}</b></div>`).join("")}</div><p class="muted">Bars show received / currently resolved records by creation day. Resolution counts use the latest status and update timestamp, so they are an operational indicator rather than a historical event log.</p>`;
}
function renderOverview() {
  const days = Number((document.querySelector("#period")?.value || "Last 30 days").match(/\d+/)?.[0] || 30);
  const cutoff = new Date(); cutoff.setHours(0,0,0,0); cutoff.setDate(cutoff.getDate() - days + 1);
  const metricComplaints = complaints.filter(c => { const d=c.createdAt?.toDate?.(); return d && d >= cutoff; });
  const total = metricComplaints.length, resolved = metricComplaints.filter(c=>c.status === "Resolved").length;
  const pending = total - resolved;
  const repeat = clusters.reduce((sum,g)=>sum+g.items.length,0);
  const rate = total ? Math.round(resolved/total*100) : 0;
  const repeatRate = total ? Math.round(repeat/total*100) : 0;
  $("#totalStat").textContent = total.toLocaleString("en-IN");
  $("#resolvedStat").textContent = resolved.toLocaleString("en-IN");
  $("#pendingStat").textContent = pending.toLocaleString("en-IN");
  $("#repeatStat").textContent = repeat.toLocaleString("en-IN");
  $("#resolvedProgress").style.width = `${rate}%`; $("#resolvedRate").textContent = `${rate}% of visible complaints`;
  $("#pendingProgress").style.width = `${total ? 100-rate : 0}%`; $("#pendingRate").textContent = `${total ? Math.round(pending/total*100) : 0}% awaiting resolution`;
  $("#repeatProgress").style.width = `${repeatRate}%`; $("#repeatRate").textContent = `${repeatRate}% in detected repeat groups (overlap may occur)`;
  $("#categoryTotal").textContent = total;
  renderTrendChart();
  const categories = {};
  metricComplaints.forEach(c=>categories[c.category || "Other"]=(categories[c.category || "Other"]||0)+1);
  const colors = ["c1","c2","c3","c4","c5"];
  $("#categoryLegend").innerHTML = Object.entries(categories).sort((a,b)=>b[1]-a[1]).map(([name,count],i)=>`<div><i class="${colors[i%colors.length]}"></i><span>${esc(name)}</span><b>${total?Math.round(count/total*100):0}%</b></div>`).join("") || '<p class="muted">No category data yet.</p>';
  $("#todayLabel").textContent = new Date().toLocaleDateString("en-IN",{weekday:"long",day:"2-digit",month:"long",year:"numeric"});
  $("#period").setAttribute("aria-label", `Dashboard metrics for the last ${days} days`);
  $("#welcomeSubhead").textContent = profile.role === "citizen" ? "Track your submitted grievances and see their progress." : `You are viewing ${complaints.length} complaint records available to your ${profile.role} account.`;
  const top = clusters[0];
  $("#spotlightTitle").textContent = top ? `${top.items.length} related reports detected` : "Intelligence spotlight";
  $("#spotlightText").textContent = top ? `${top.keywords.join(", ")} · ${top.departments.join(", ") || "Department not specified"}. Review this pattern and validate the likely cause before planning a fix.` : "As complaints arrive, GrievanceIQ groups similar unresolved reports and highlights patterns for human review.";
  const attention = clusters.slice(0,3).map(g=>`<div class="action-item"><span class="action-symbol red">↻</span><div><b>${g.items.length} related reports</b><p>${esc(g.keywords.slice(0,3).join(" · "))}</p><small>Review the root-cause hypothesis</small></div></div>`);
  const overdue = plans.filter(p=>p.dueDate && dateFromString(p.dueDate) < new Date() && p.status !== "Completed").length;
  if (overdue) attention.unshift(`<div class="action-item"><span class="action-symbol amber">◷</span><div><b>${overdue} overdue action plan(s)</b><p>Target date has passed</p><small>Update owner and next steps</small></div></div>`);
  $("#attentionCount").textContent = attention.length;
  $("#attentionList").innerHTML = attention.join("") || '<p class="muted">No repeat patterns or overdue plans detected in the visible data.</p>';
}
function renderClusters() {
  clusters = buildClusters(complaints);
  const list = clusters.slice(0,8);
  $("#intelligenceSummary").textContent = list.length ? `${list.length} repeat pattern group(s) detected` : "No repeat patterns detected yet";
  $("#intelligenceDescription").textContent = list.length ? `${list.reduce((n,g)=>n+g.items.length,0)} unresolved complaints currently belong to detected groups. Review the linked reports and validate each hypothesis.` : "At least two similar unresolved complaints are needed before a repeat pattern is shown.";
  $("#clusterList").innerHTML = list.map((g,i)=>`<button class="cluster cluster-select" type="button" data-cluster="${i}" aria-label="Inspect cluster ${esc(g.keywords.join(" "))}">
    <span class="cluster-icon purple">⌁</span><span class="cluster-main"><b>${esc(g.keywords.slice(0,3).join(" · ") || "Similar complaints")}</b><p>${g.items.length} unresolved reports · ${esc(g.departments.join(", ") || "Unassigned")} · ${g.locations.length} location(s)</p><span class="tags">${g.keywords.slice(0,4).map(k=>`<span>${esc(k)}</span>`).join("")}</span></span><span class="cluster-score">${g.signal}<small>heuristic</small></span></button>`).join("") || '<p class="muted">No repeat clusters detected. Add similar unresolved complaints to reveal patterns.</p>';
  $$("[data-cluster]").forEach(btn=>btn.addEventListener("click",()=>showCluster(list[Number(btn.dataset.cluster)])));
  $("#rootList").innerHTML = list.map((g,i)=>`<article class="panel cause-card"><div class="cause-card-top"><span class="cluster-icon purple">⌁</span><span class="hypothesis">Human verification required</span></div><h3>${esc(g.keywords.slice(0,3).join(" · ") || "Similar complaints")}</h3><p>${esc(g.probableCause)}</p><div class="cause-meta"><span>${g.items.length} linked complaints</span><span>${g.locations.length} locations</span><span>${esc(g.departments.join(", "))}</span></div><div class="cause-footer"><span>Pattern signal <b>${g.signal}/100 · heuristic</b></span><button class="text-btn create-from-cluster" data-index="${i}" type="button">Create action plan →</button></div><p class="muted">${esc(g.recommendedCheck)}</p></article>`).join("") || '<p class="muted">No probable repeat patterns yet.</p>';
  $$(".create-from-cluster").forEach(btn=>btn.addEventListener("click",()=>openPlanModal(list[Number(btn.dataset.index)])));
  selectedCluster = list[0] || null; showCluster(selectedCluster);
}
function showCluster(cluster) {
  selectedCluster = cluster;
  if (!cluster) { $("#signalExplanation").innerHTML='<p class="muted">Select a detected cluster to review its evidence.</p>'; return; }
  const rows = cluster.items.slice(0,6).map(c=>`<li><b>${esc(c.title)}</b><span>${esc(c.location || "Location not specified")} · ${dateOf(c.createdAt)}</span></li>`).join("");
  $("#signalExplanation").innerHTML = `<div class="signal-row"><div><b>Text overlap</b><small>Average pair similarity in the group</small></div><strong>${cluster.averageSimilarity}%</strong></div><div class="signal-bar"><i style="width:${cluster.averageSimilarity}%"></i></div><div class="signal-row"><div><b>Pattern signal</b><small>Group size and overlap heuristic</small></div><strong>${cluster.signal}/100</strong></div><div class="signal-bar"><i style="width:${cluster.signal}%"></i></div><p class="muted"><b>Investigation direction:</b> ${esc(cluster.probableCause)}</p><p class="muted"><b>Evidence to collect:</b> ${esc(cluster.recommendedCheck)}</p><h4>Linked reports</h4><ul class="evidence-list">${rows}</ul>`;
}
function renderPlans() {
  const active = plans.filter(p=>p.status !== "Completed").length;
  const completed = plans.filter(p=>p.status === "Completed").length;
  const verified = plans.filter(p=>p.effectivenessVerified === true).length;
  const overdue = plans.filter(p=>p.dueDate && dateFromString(p.dueDate) < new Date() && p.status !== "Completed").length;
  $("#activePlansStat").textContent = active; $("#completedPlansStat").textContent = completed;
  $("#verifiedPlansStat").textContent = `${plans.length ? Math.round(verified/plans.length*100) : 0}%`;
  $("#overduePlansStat").textContent = overdue;
  $("#planList").innerHTML = plans.map(p=>{
    const overduePlan = p.dueDate && dateFromString(p.dueDate) < new Date() && p.status !== "Completed";
    const stateClass = overduePlan ? "overdue" : p.status === "Completed" ? "review" : p.status === "In review" ? "review" : "inprogress";
    return `<div class="plan-row"><span class="plan-status ${stateClass}">${overduePlan?"OVERDUE":esc(p.status).toUpperCase()}</span><div><b>${esc(p.title)}</b><small>${esc(p.department)} · Owner: ${esc(p.owner)} · Due ${esc(p.dueDate || "not set")}</small><small>${p.effectivenessVerified ? `Verified: recurrence reduced (${p.recurrenceBefore} → ${p.recurrenceAfter})` : `Baseline repeat count: ${Number(p.recurrenceBefore||0)}`}</small></div><div class="plan-progress"><span>${Number(p.progress||0)}%</span><i><b style="width:${Math.max(0,Math.min(100,Number(p.progress||0)))}%"></b></i><div class="plan-controls"><select class="plan-status-select" data-id="${esc(p.id)}" aria-label="Action plan status">${["Planned","In progress","In review","Completed"].map(s=>`<option ${p.status===s?"selected":""}>${s}</option>`).join("")}</select><button type="button" class="text-btn plan-progress-btn" data-id="${esc(p.id)}" data-progress="${Number(p.progress||0)}">Update %</button><button type="button" class="text-btn verify-plan-btn" data-id="${esc(p.id)}">Verify recurrence</button></div></div></div>`;
  }).join("") || '<p class="muted">No action plans yet. Create a plan from a detected cluster or start a manual plan.</p>';
  $$(".plan-status-select").forEach(el=>el.addEventListener("change",async e=>{try{await updateActionPlan(e.target.dataset.id,{status:e.target.value,progress:e.target.value==="Completed"?100:undefined});toast("Plan status updated.");}catch(err){toast(err.message);}}));
  $$(".plan-progress-btn").forEach(el=>el.addEventListener("click",async e=>{const value=prompt("Enter progress from 0 to 100",e.currentTarget.dataset.progress);if(value===null)return;const n=Number(value);if(!Number.isInteger(n)||n<0||n>100){toast("Enter a whole number from 0 to 100.");return;}try{await updateActionPlan(e.currentTarget.dataset.id,{progress:n});toast("Plan progress updated.");}catch(err){toast(err.message);}}));
  $$(".verify-plan-btn").forEach(el=>el.addEventListener("click",()=>openVerifyModal(el.dataset.id)));
}
function renderDepartments() {
  const map = {};
  complaints.forEach(c=>{const name=c.department || "Unassigned";map[name] ||= {total:0,resolved:0};map[name].total++;if(c.status==="Resolved")map[name].resolved++;});
  $("#departmentGrid").innerHTML = Object.entries(map).sort((a,b)=>b[1].total-a[1].total).map(([name,d],i)=>{
    const rate=d.total?Math.round(d.resolved/d.total*100):0;
    return `<article class="panel dept-card"><span class="dept-icon ${["blue","green","violet","amber"][i%4]}">▦</span><h3>${esc(name)}</h3><p>Workload based on records visible to your role</p><div class="dept-numbers"><div><b>${d.total}</b><small>Complaints</small></div><div><b>${rate}%</b><small>Resolved</small></div></div><div class="progress"><i style="width:${rate}%"></i></div></article>`;
  }).join("") || '<p class="muted">No department data available yet.</p>';
}
function render() {
  clusters = buildClusters(complaints);
  renderComplaints(); renderOverview(); renderClusters(); renderPlans(); renderDepartments();
}
function navigate(view) {
  $$(".page").forEach(p=>p.classList.toggle("active-page",p.id===view));
  $$(".nav-link").forEach(b=>b.classList.toggle("active",b.dataset.view===view));
  $("#crumb").textContent = ({overview:"Overview",complaints:"Complaints",intelligence:"AI Intelligence",rootcauses:"Root causes",prevention:"Prevention plans",departments:"Departments"})[view] || "Overview";
  $("#sidebar").classList.remove("open"); window.scrollTo({top:0,behavior:"smooth"});
}
$$(".nav-link,[data-view]").forEach(b=>b.addEventListener("click",()=>navigate(b.dataset.view)));
$("#menuBtn").addEventListener("click",()=>$("#sidebar").classList.toggle("open"));
$("#period").addEventListener("change",renderOverview);
["#searchInput","#statusFilter","#priorityFilter"].forEach(sel=>$(sel).addEventListener(sel==="#searchInput"?"input":"change",()=>renderAllComplaints()));

const complaintModal = $("#complaintModal");
function openComplaintModal(){setModal("#complaintModal",true);complaintModal.querySelector('input[name="title"]').focus();}
function closeComplaintModal(){setModal("#complaintModal",false);}
$("#newComplaintBtn").addEventListener("click",openComplaintModal); $("#newComplaintBtn2").addEventListener("click",openComplaintModal);
$("#closeModal").addEventListener("click",closeComplaintModal); $("#cancelModal").addEventListener("click",closeComplaintModal);
complaintModal.addEventListener("click",e=>{if(e.target===complaintModal)closeComplaintModal();});
$("#complaintForm").addEventListener("submit",async e=>{
  e.preventDefault(); const button=e.submitter; button.disabled=true; button.textContent="Submitting…";
  try { const ref=await createComplaint(Object.fromEntries(new FormData(e.currentTarget).entries()),currentUser); e.currentTarget.reset();closeComplaintModal();navigate("complaints");toast(`Complaint submitted · ${ref.id.slice(0,9).toUpperCase()}`); }
  catch(err){toast(err.message || "Could not submit complaint.");}
  finally{button.disabled=false;button.textContent="Submit complaint →";}
});

function openPlanModal(cluster=null) {
  if(profile.role==="citizen"){toast("Only department officers and administrators can create action plans.");return;}
  const form=$("#planForm");form.reset();
  const dept=cluster?.departments?.[0] || profile.department || "";
  form.elements.department.value=dept;
  form.elements.recurrenceBefore.value=cluster?.items?.length || 0;
  if(cluster){form.elements.title.value=`Prevent recurrence: ${cluster.keywords.slice(0,3).join(" ")}`;form.elements.hypothesis.value=cluster.probableCause;form.elements.evidenceToCheck.value=cluster.recommendedCheck;}
  form.dataset.clusterIndex=cluster?String(clusters.indexOf(cluster)):"";
  setModal("#planModal",true);
}
function closePlanModal(){setModal("#planModal",false);}
$("#addPlanBtn").addEventListener("click",()=>openPlanModal());$("#closePlanModal").addEventListener("click",closePlanModal);$("#cancelPlanModal").addEventListener("click",closePlanModal);
$("#planModal").addEventListener("click",e=>{if(e.target.id==="planModal")closePlanModal();});
$("#planForm").addEventListener("submit",async e=>{
  e.preventDefault();const button=e.submitter;button.disabled=true;button.textContent="Saving…";
  try{const data=Object.fromEntries(new FormData(e.currentTarget).entries());const index=e.currentTarget.dataset.clusterIndex;const cluster=index!==""?clusters[Number(index)]:null;await createActionPlan(data,currentUser,cluster);closePlanModal();navigate("prevention");toast("Preventive action plan saved.");}
  catch(err){toast(err.message||"Could not save action plan.");}
  finally{button.disabled=false;button.textContent="Save action plan →";}
});
function openVerifyModal(id){const form=$("#verifyForm");form.reset();form.elements.planId.value=id;setModal("#verifyModal",true);}
function closeVerifyModal(){setModal("#verifyModal",false);}
$("#closeVerifyModal").addEventListener("click",closeVerifyModal);$("#cancelVerifyModal").addEventListener("click",closeVerifyModal);
$("#verifyModal").addEventListener("click",e=>{if(e.target.id==="verifyModal")closeVerifyModal();});
$("#verifyForm").addEventListener("submit",async e=>{
  e.preventDefault();const data=Object.fromEntries(new FormData(e.currentTarget).entries());const button=e.submitter;button.disabled=true;
  try{await updateActionPlan(data.planId,{recurrenceAfter:data.recurrenceAfter,verificationNote:data.verificationNote});closeVerifyModal();toast("Recurrence verification saved. Reduction is marked effective only when the after-count is lower than the baseline.");}
  catch(err){toast(err.message||"Could not save verification.");}
  finally{button.disabled=false;}
});

observeSession((user,userProfile)=>{
  currentUser=user;profile=userProfile;
  $("#addPlanBtn").hidden=profile.role==="citizen";
  if(stopComplaints)stopComplaints();if(stopPlans)stopPlans();
  complaints=[];plans=[];render();
  stopComplaints=watchComplaints(profile,data=>{complaints=data;render();},err=>toast(err.message||"Could not load complaints."));
  stopPlans=watchActionPlans(profile,data=>{plans=data;render();},err=>toast(err.message||"Could not load action plans."));
},()=>{
  if(stopComplaints){stopComplaints();stopComplaints=null;}if(stopPlans){stopPlans();stopPlans=null;}
  currentUser=null;profile=null;complaints=[];plans=[];clusters=[];
});
