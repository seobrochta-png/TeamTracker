const STORAGE_KEY = "teamtrack-v1";

const state = loadState();

function loadState() {
  const raw = localStorage.getItem(STORAGE_KEY);
  if (raw) {
    try { return JSON.parse(raw); } catch (_) {}
  }
  return { employees: [], attendance: [], performance: [] };
}
function saveState() {
  localStorage.setItem(STORAGE_KEY, JSON.stringify(state));
  renderAll();
}
function uid(prefix) {
  return `${prefix}_${Date.now()}_${Math.random().toString(36).slice(2, 8)}`;
}
function today() { return new Date().toISOString().slice(0,10); }
function fmtDate(value) {
  if (!value) return "—";
  return new Date(value + "T12:00:00").toLocaleDateString(undefined, {year:"numeric", month:"short", day:"numeric"});
}
function employeeName(id) {
  return state.employees.find(e => e.id === id)?.name || "Unknown employee";
}
function toast(message) {
  const el = document.getElementById("toast");
  el.textContent = message;
  el.classList.add("show");
  setTimeout(() => el.classList.remove("show"), 2200);
}
function escapeHtml(value="") {
  return String(value).replace(/[&<>"']/g, c => ({"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#039;"}[c]));
}
function minutesBetween(start, end) {
  if (!start || !end) return null;
  const [sh, sm] = start.split(":").map(Number);
  const [eh, em] = end.split(":").map(Number);
  return (eh * 60 + em) - (sh * 60 + sm);
}
function averageScore(record) {
  const values = [record.quality, record.productivity, record.reliability, record.safety, record.teamwork].map(Number);
  return values.reduce((a,b)=>a+b,0) / values.length;
}

document.querySelectorAll(".tab").forEach(btn => btn.addEventListener("click", () => switchView(btn.dataset.view)));
document.querySelectorAll("[data-go]").forEach(btn => btn.addEventListener("click", () => switchView(btn.dataset.go)));

function switchView(viewId) {
  document.querySelectorAll(".tab").forEach(t => t.classList.toggle("active", t.dataset.view === viewId));
  document.querySelectorAll(".view").forEach(v => v.classList.toggle("active", v.id === viewId));
}

const employeeModal = document.getElementById("employeeModal");
document.getElementById("openEmployeeModal").addEventListener("click", () => openEmployee());
document.getElementById("closeEmployeeModal").addEventListener("click", () => employeeModal.close());
document.getElementById("cancelEmployee").addEventListener("click", () => employeeModal.close());

function openEmployee(id="") {
  const emp = state.employees.find(e => e.id === id);
  document.getElementById("employeeModalTitle").textContent = emp ? "Edit Employee" : "Add Employee";
  document.getElementById("employeeId").value = emp?.id || "";
  document.getElementById("employeeName").value = emp?.name || "";
  document.getElementById("employeeNumber").value = emp?.number || "";
  document.getElementById("employeeRole").value = emp?.role || "";
  document.getElementById("employeeDepartment").value = emp?.department || "";
  document.getElementById("employeeHireDate").value = emp?.hireDate || "";
  document.getElementById("employeeStatus").value = emp?.status || "Active";
  document.getElementById("employeeEmail").value = emp?.email || "";
  employeeModal.showModal();
}

document.getElementById("employeeForm").addEventListener("submit", e => {
  e.preventDefault();
  const id = document.getElementById("employeeId").value;
  const data = {
    id: id || uid("emp"),
    name: document.getElementById("employeeName").value.trim(),
    number: document.getElementById("employeeNumber").value.trim(),
    role: document.getElementById("employeeRole").value.trim(),
    department: document.getElementById("employeeDepartment").value.trim(),
    hireDate: document.getElementById("employeeHireDate").value,
    status: document.getElementById("employeeStatus").value,
    email: document.getElementById("employeeEmail").value.trim()
  };
  if (!data.name || !data.number || !data.role) return;
  const duplicate = state.employees.find(x => x.number.toLowerCase() === data.number.toLowerCase() && x.id !== data.id);
  if (duplicate) return toast("That employee ID is already in use.");
  if (id) Object.assign(state.employees.find(e => e.id === id), data);
  else state.employees.push(data);
  employeeModal.close();
  saveState();
  toast(id ? "Employee updated." : "Employee added.");
});

document.getElementById("employeeSearch").addEventListener("input", renderEmployees);

function renderEmployees() {
  const q = document.getElementById("employeeSearch").value.toLowerCase();
  const filtered = state.employees.filter(e => [e.name,e.number,e.role,e.department].join(" ").toLowerCase().includes(q));
  const host = document.getElementById("employeeList");
  if (!filtered.length) {
    host.innerHTML = `<div class="empty-state">No employees found.</div>`;
    return;
  }
  host.innerHTML = filtered.map(e => `
    <article class="employee-card">
      <div class="card-top">
        <div><h3>${escapeHtml(e.name)}</h3><div class="muted">${escapeHtml(e.role)}${e.department ? " · " + escapeHtml(e.department) : ""}</div></div>
        <span class="badge ${escapeHtml(e.status)}">${escapeHtml(e.status)}</span>
      </div>
      <p><strong>ID:</strong> ${escapeHtml(e.number)}<br><strong>Hire date:</strong> ${fmtDate(e.hireDate)}<br><strong>Email:</strong> ${escapeHtml(e.email || "—")}</p>
      <div class="card-actions">
        <button class="small-button" onclick="openEmployee('${e.id}')">Edit</button>
        <button class="small-button danger" onclick="deleteEmployee('${e.id}')">Delete</button>
      </div>
    </article>`).join("");
}
window.openEmployee = openEmployee;
window.deleteEmployee = function(id) {
  const emp = state.employees.find(e => e.id === id);
  if (!emp || !confirm(`Delete ${emp.name} and all related records?`)) return;
  state.employees = state.employees.filter(e => e.id !== id);
  state.attendance = state.attendance.filter(a => a.employeeId !== id);
  state.performance = state.performance.filter(p => p.employeeId !== id);
  saveState();
  toast("Employee deleted.");
};

function fillEmployeeSelects() {
  const options = state.employees
    .filter(e => e.status !== "Inactive")
    .sort((a,b)=>a.name.localeCompare(b.name))
    .map(e => `<option value="${e.id}">${escapeHtml(e.name)} — ${escapeHtml(e.number)}</option>`).join("");
  ["attendanceEmployee","performanceEmployee"].forEach(id => {
    const el = document.getElementById(id);
    const current = el.value;
    el.innerHTML = `<option value="">Select employee</option>${options}`;
    if ([...el.options].some(o => o.value === current)) el.value = current;
  });
  const allOptions = state.employees.sort((a,b)=>a.name.localeCompare(b.name))
    .map(e => `<option value="${e.id}">${escapeHtml(e.name)}</option>`).join("");
  ["attendanceFilterEmployee","performanceFilterEmployee","reportEmployee"].forEach(id => {
    const el = document.getElementById(id);
    const current = el.value;
    el.innerHTML = `<option value="">All employees</option>${allOptions}`;
    if ([...el.options].some(o => o.value === current)) el.value = current;
  });
}

document.getElementById("attendanceForm").addEventListener("submit", e => {
  e.preventDefault();
  const employeeId = document.getElementById("attendanceEmployee").value;
  const date = document.getElementById("attendanceDate").value;
  if (!employeeId || !date) return toast("Select an employee and date.");
  const existing = state.attendance.find(a => a.employeeId === employeeId && a.date === date);
  const data = {
    id: existing?.id || uid("att"),
    employeeId,
    date,
    status: document.getElementById("attendanceStatus").value,
    scheduledStart: document.getElementById("scheduledStart").value,
    clockIn: document.getElementById("clockIn").value,
    clockOut: document.getElementById("clockOut").value,
    notes: document.getElementById("attendanceNotes").value.trim()
  };
  if (existing) Object.assign(existing, data); else state.attendance.push(data);
  saveState();
  document.getElementById("attendanceNotes").value = "";
  toast(existing ? "Attendance record updated." : "Attendance filed.");
});

["attendanceFilterDate","attendanceFilterEmployee"].forEach(id => document.getElementById(id).addEventListener("change", renderAttendance));
document.getElementById("clearAttendanceFilters").addEventListener("click", () => {
  document.getElementById("attendanceFilterDate").value = "";
  document.getElementById("attendanceFilterEmployee").value = "";
  renderAttendance();
});

function renderAttendance() {
  const dateFilter = document.getElementById("attendanceFilterDate").value;
  const empFilter = document.getElementById("attendanceFilterEmployee").value;
  const records = [...state.attendance]
    .filter(a => !dateFilter || a.date === dateFilter)
    .filter(a => !empFilter || a.employeeId === empFilter)
    .sort((a,b)=>b.date.localeCompare(a.date) || employeeName(a.employeeId).localeCompare(employeeName(b.employeeId)));
  const host = document.getElementById("attendanceList");
  if (!records.length) {
    host.innerHTML = `<div class="empty-state" style="padding:18px">No attendance records found.</div>`;
    return;
  }
  host.innerHTML = `<table>
    <thead><tr><th>Date</th><th>Employee</th><th>Status</th><th>Scheduled</th><th>Clock In</th><th>Clock Out</th><th>Hours</th><th>Notes</th><th></th></tr></thead>
    <tbody>${records.map(a => {
      const mins = minutesBetween(a.clockIn, a.clockOut);
      const hrs = mins != null && mins >= 0 ? (mins / 60).toFixed(2) : "—";
      return `<tr>
        <td>${fmtDate(a.date)}</td><td>${escapeHtml(employeeName(a.employeeId))}</td>
        <td><span class="badge ${escapeHtml(a.status)}">${escapeHtml(a.status)}</span></td>
        <td>${escapeHtml(a.scheduledStart || "—")}</td><td>${escapeHtml(a.clockIn || "—")}</td><td>${escapeHtml(a.clockOut || "—")}</td>
        <td>${hrs}</td><td>${escapeHtml(a.notes || "—")}</td>
        <td><button class="small-button danger" onclick="deleteAttendance('${a.id}')">Delete</button></td>
      </tr>`;
    }).join("")}</tbody></table>`;
}
window.deleteAttendance = function(id) {
  if (!confirm("Delete this attendance record?")) return;
  state.attendance = state.attendance.filter(a => a.id !== id);
  saveState();
  toast("Attendance record deleted.");
};

document.getElementById("performanceForm").addEventListener("submit", e => {
  e.preventDefault();
  const employeeId = document.getElementById("performanceEmployee").value;
  const date = document.getElementById("performanceDate").value;
  if (!employeeId || !date) return toast("Select an employee and review date.");
  state.performance.push({
    id: uid("perf"), employeeId, date,
    type: document.getElementById("reviewType").value,
    quality: Number(document.getElementById("qualityScore").value),
    productivity: Number(document.getElementById("productivityScore").value),
    reliability: Number(document.getElementById("reliabilityScore").value),
    safety: Number(document.getElementById("safetyScore").value),
    teamwork: Number(document.getElementById("teamworkScore").value),
    goals: document.getElementById("performanceGoals").value.trim(),
    notes: document.getElementById("performanceNotes").value.trim()
  });
  saveState();
  document.getElementById("performanceGoals").value = "";
  document.getElementById("performanceNotes").value = "";
  toast("Performance record saved.");
});

["performanceFilterEmployee","performanceFilterType"].forEach(id => document.getElementById(id).addEventListener("change", renderPerformance));
document.getElementById("clearPerformanceFilters").addEventListener("click", () => {
  document.getElementById("performanceFilterEmployee").value = "";
  document.getElementById("performanceFilterType").value = "";
  renderPerformance();
});

function renderPerformance() {
  const empFilter = document.getElementById("performanceFilterEmployee").value;
  const typeFilter = document.getElementById("performanceFilterType").value;
  const records = [...state.performance]
    .filter(p => !empFilter || p.employeeId === empFilter)
    .filter(p => !typeFilter || p.type === typeFilter)
    .sort((a,b)=>b.date.localeCompare(a.date));
  const host = document.getElementById("performanceList");
  if (!records.length) {
    host.innerHTML = `<div class="empty-state">No performance records found.</div>`;
    return;
  }
  host.innerHTML = records.map(p => `
    <article class="performance-card">
      <div class="card-top">
        <div><h3>${escapeHtml(employeeName(p.employeeId))}</h3><div class="muted">${fmtDate(p.date)}</div></div>
        <span class="badge ${p.type.startsWith("Corrective") ? "Corrective" : escapeHtml(p.type)}">${escapeHtml(p.type)}</span>
      </div>
      <div class="score-row">
        ${[["Quality",p.quality],["Productivity",p.productivity],["Reliability",p.reliability],["Safety",p.safety],["Teamwork",p.teamwork]]
          .map(([n,v])=>`<div class="score-box"><small>${n}</small><strong>${v}/5</strong></div>`).join("")}
      </div>
      <div>Overall: <span class="performance-average">${averageScore(p).toFixed(1)}</span> / 5</div>
      ${p.goals ? `<p><strong>Goals:</strong> ${escapeHtml(p.goals)}</p>` : ""}
      ${p.notes ? `<p><strong>Notes:</strong> ${escapeHtml(p.notes)}</p>` : ""}
      <div class="card-actions"><button class="small-button danger" onclick="deletePerformance('${p.id}')">Delete</button></div>
    </article>`).join("");
}
window.deletePerformance = function(id) {
  if (!confirm("Delete this performance record?")) return;
  state.performance = state.performance.filter(p => p.id !== id);
  saveState();
  toast("Performance record deleted.");
};

function renderDashboard() {
  document.getElementById("todayLabel").textContent = new Date().toLocaleDateString(undefined, {weekday:"long", year:"numeric", month:"long", day:"numeric"});
  const active = state.employees.filter(e => e.status === "Active");
  const todays = state.attendance.filter(a => a.date === today());
  document.getElementById("metricEmployees").textContent = active.length;
  document.getElementById("metricPresent").textContent = todays.filter(a => a.status === "Present").length;
  document.getElementById("metricLate").textContent = todays.filter(a => a.status === "Late").length;
  document.getElementById("metricAbsent").textContent = todays.filter(a => a.status === "Absent").length;
  const averages = state.performance.map(averageScore);
  document.getElementById("metricPerformance").textContent = averages.length ? (averages.reduce((a,b)=>a+b,0)/averages.length).toFixed(1) + "/5" : "—";
  document.getElementById("todayAttendanceList").innerHTML = todays.length ? todays.map(a => `
    <div class="list-item"><span>${escapeHtml(employeeName(a.employeeId))}</span><span class="badge ${escapeHtml(a.status)}">${escapeHtml(a.status)}</span></div>`).join("") : "No attendance filed today.";
  const byEmp = {};
  state.performance.forEach(p => (byEmp[p.employeeId] ||= []).push(p));
  const concerns = Object.entries(byEmp).map(([id,records]) => {
    const avg = records.reduce((sum,r)=>sum+averageScore(r),0)/records.length;
    return {id,avg};
  }).filter(x => x.avg < 3).sort((a,b)=>a.avg-b.avg);
  document.getElementById("attentionList").innerHTML = concerns.length ? concerns.map(x => `
    <div class="list-item"><span>${escapeHtml(employeeName(x.id))}</span><strong>${x.avg.toFixed(1)}/5</strong></div>`).join("") : "No performance concerns recorded.";
}

document.getElementById("generateReport").addEventListener("click", generateReport);
function reportFiltered() {
  const emp = document.getElementById("reportEmployee").value;
  const start = document.getElementById("reportStart").value;
  const end = document.getElementById("reportEnd").value;
  const inRange = date => (!start || date >= start) && (!end || date <= end);
  return {
    employeeId: emp,
    attendance: state.attendance.filter(a => (!emp || a.employeeId === emp) && inRange(a.date)),
    performance: state.performance.filter(p => (!emp || p.employeeId === emp) && inRange(p.date))
  };
}
function generateReport() {
  const {employeeId,attendance,performance} = reportFiltered();
  const counts = ["Present","Late","Absent","Excused","Vacation","Sick"].reduce((o,s)=>(o[s]=attendance.filter(a=>a.status===s).length,o),{});
  const avg = performance.length ? performance.reduce((s,p)=>s+averageScore(p),0)/performance.length : null;
  const totalHours = attendance.reduce((s,a)=>{
    const m=minutesBetween(a.clockIn,a.clockOut); return s + (m && m>0 ? m/60 : 0);
  },0);
  document.getElementById("reportOutput").innerHTML = `
    <article class="report-card">
      <h3>${employeeId ? escapeHtml(employeeName(employeeId)) : "All Employees"} Report</h3>
      <div class="report-grid">
        <div class="report-stat"><small>Attendance Records</small><strong>${attendance.length}</strong></div>
        <div class="report-stat"><small>Hours Logged</small><strong>${totalHours.toFixed(2)}</strong></div>
        <div class="report-stat"><small>Late / Absent</small><strong>${counts.Late} / ${counts.Absent}</strong></div>
        <div class="report-stat"><small>Average Performance</small><strong>${avg == null ? "—" : avg.toFixed(2)+"/5"}</strong></div>
      </div>
      <p><strong>Status totals:</strong> Present ${counts.Present}, Late ${counts.Late}, Absent ${counts.Absent}, Excused ${counts.Excused}, Vacation ${counts.Vacation}, Sick ${counts.Sick}</p>
      <p><strong>Performance records:</strong> ${performance.length}</p>
    </article>`;
}

function download(filename, content, type="text/plain") {
  const blob = new Blob([content], {type});
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a"); a.href=url; a.download=filename; a.click();
  setTimeout(()=>URL.revokeObjectURL(url),1000);
}
function csvCell(v) { return `"${String(v ?? "").replace(/"/g,'""')}"`; }
document.getElementById("exportAttendanceCsv").addEventListener("click", () => {
  const {attendance} = reportFiltered();
  const rows = [["Date","Employee","Employee ID","Status","Scheduled Start","Clock In","Clock Out","Hours","Notes"]];
  attendance.forEach(a => {
    const e=state.employees.find(x=>x.id===a.employeeId)||{};
    const m=minutesBetween(a.clockIn,a.clockOut);
    rows.push([a.date,e.name,e.number,a.status,a.scheduledStart,a.clockIn,a.clockOut,m!=null&&m>=0?(m/60).toFixed(2):"",a.notes]);
  });
  download("attendance-report.csv", rows.map(r=>r.map(csvCell).join(",")).join("\n"), "text/csv");
});
document.getElementById("exportPerformanceCsv").addEventListener("click", () => {
  const {performance} = reportFiltered();
  const rows = [["Date","Employee","Employee ID","Type","Quality","Productivity","Reliability","Safety","Teamwork","Overall","Goals","Notes"]];
  performance.forEach(p => {
    const e=state.employees.find(x=>x.id===p.employeeId)||{};
    rows.push([p.date,e.name,e.number,p.type,p.quality,p.productivity,p.reliability,p.safety,p.teamwork,averageScore(p).toFixed(2),p.goals,p.notes]);
  });
  download("performance-report.csv", rows.map(r=>r.map(csvCell).join(",")).join("\n"), "text/csv");
});
document.getElementById("exportAllBtn").addEventListener("click", () => {
  download(`teamtrack-backup-${today()}.json`, JSON.stringify(state,null,2), "application/json");
});
document.getElementById("importBackup").addEventListener("change", async e => {
  const file = e.target.files[0]; if (!file) return;
  try {
    const imported = JSON.parse(await file.text());
    if (!Array.isArray(imported.employees) || !Array.isArray(imported.attendance) || !Array.isArray(imported.performance)) throw new Error();
    if (!confirm("Replace current app data with this backup?")) return;
    state.employees = imported.employees; state.attendance = imported.attendance; state.performance = imported.performance;
    saveState(); toast("Backup imported.");
  } catch { toast("That backup file is not valid."); }
  e.target.value = "";
});

function renderAll() {
  fillEmployeeSelects();
  renderEmployees();
  renderAttendance();
  renderPerformance();
  renderDashboard();
}
document.getElementById("attendanceDate").value = today();
document.getElementById("performanceDate").value = today();
renderAll();
