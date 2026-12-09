const STORAGE_KEY = "clinical_coding_indexer_v2";

const AGE_GROUPS = ["<1 yr", "1-4 yrs", "5-14 yrs", "15-49 yrs", "50+ yrs"];

const COMMON_CODES = [
  { system: "ICD-10", code: "B50.9", desc: "Plasmodium falciparum malaria, unspecified" },
  { system: "ICD-10", code: "J18.9", desc: "Pneumonia, unspecified organism" },
  { system: "ICD-10", code: "A09", desc: "Infectious gastroenteritis and colitis, unspecified" },
  { system: "ICD-10", code: "I10", desc: "Essential (primary) hypertension" },
  { system: "ICD-10", code: "E11.9", desc: "Type 2 diabetes mellitus without complications" },
  { system: "ICD-10", code: "O80", desc: "Single spontaneous delivery" },
  { system: "ICD-10", code: "O82", desc: "Single delivery by caesarean section" },
  { system: "ICD-10", code: "N39.0", desc: "Urinary tract infection, site not specified" },
  { system: "ICD-11", code: "1F40", desc: "Malaria due to Plasmodium falciparum" },
  { system: "ICD-11", code: "CA40.Z", desc: "Pneumonia, organism unspecified" },
  { system: "ICD-11", code: "BA00", desc: "Essential hypertension" },
  { system: "ICD-11", code: "5A11", desc: "Type 2 diabetes mellitus" },
  { system: "ICD-11", code: "JB20.Z", desc: "Single spontaneous delivery, unspecified" }
];

let episodes = JSON.parse(localStorage.getItem(STORAGE_KEY)) || [];

const form = document.getElementById("codingForm");
const quickCodePicker = document.getElementById("quickCodePicker");
const codeSystemSelect = document.getElementById("codeSystem");
const icdCodeInput = document.getElementById("icdCode");
const primaryDiagnosisInput = document.getElementById("primaryDiagnosis");
const codingStatusSelect = document.getElementById("codingStatus");

const episodesBody = document.getElementById("episodesBody");
const diseaseIndexBody = document.getElementById("diseaseIndexBody");
const diseaseIndexFoot= document.getElementById("diseaseIndexFoot");
const searchInput = document.getElementById("searchInput");
const sexFilter = document.getElementById("sexFilter");
const ageGroupFilter = document.getElementById("ageGroupFilter");
const systemFilter = document.getElementById("systemFilter");
const statusFilter = document.getElementById("statusFilter");

document.getElementById("dischargeDate").valueAsDate = new Date();

// Populate quick code dropdown
COMMON_CODES.forEach((item, index) => {
  const opt = document.createElement("option");
  opt.value = index;
  opt.textContent = `[${item.system}] ${item.code} — ${item.desc}`;
  quickCodePicker.appendChild(opt);
});

quickCodePicker.addEventListener("change", () => {
  if (quickCodePicker.value === "") return;
  const selected = COMMON_CODES[Number(quickCodePicker.value)];
  codeSystemSelect.value = selected.system;
  icdCodeInput.value = selected.code;
  primaryDiagnosisInput.value = selected.desc;
  if (codingStatusSelect.value === "Uncoded") {
    codingStatusSelect.value = "Coded";
  }
});

// Tab navigation
document.querySelectorAll(".tab-btn").forEach((btn) => {
  btn.addEventListener("click", () => {
    document.querySelectorAll(".tab-btn").forEach(b => b.classList.remove("active"));
    document.querySelectorAll(".tab-panel").forEach(p => p.classList.remove("active"));
    btn.classList.add("active");
    document.getElementById(btn.dataset.tab).classList.add("active");
  });
});

function saveAndRender() {
  localStorage.setItem(STORAGE_KEY, JSON.stringify(episodes));
  render();
}

function formatAgeLabel(ageGroup) {
  return ageGroup === "<1 yr" ? "&lt;1 yr" : ageGroup;
}

function render() {
  const query = searchInput.value.toLowerCase();
  const sexVal = sexFilter.value;
  const ageVal = ageGroupFilter.value;
  const sysVal = systemFilter.value;
  const statVal = statusFilter.value;

  const filtered = episodes.filter((ep) => {
    const matchesQuery =
      ep.episodeId.toLowerCase().includes(query) ||
      ep.patientInitials.toLowerCase().includes(query) ||
      ep.icdCode.toLowerCase().includes(query) ||
      ep.primaryDiagnosis.toLowerCase().includes(query) ||
      ep.wardClinic.toLowerCase().includes(query);
    const matchesSex = sexVal === "ALL" || ep.sex === sexVal;
    const matchesAge = ageVal === "ALL" || ep.ageGroup === ageVal;
    const matchesSystem = sysVal === "ALL" || ep.codeSystem === sysVal;
    const matchesStatus = statVal === "ALL" || ep.codingStatus === statVal;
    return matchesQuery && matchesSex && matchesAge && matchesSystem && matchesStatus;
  });

  // Update KPI Cards
  document.getElementById("totalCount").textContent = episodes.length;
  document.getElementById("uncodedCount").textContent = episodes.filter(e => e.codingStatus === "Uncoded").length;
  document.getElementById("codedCount").textContent = episodes.filter(e => e.codingStatus === "Coded").length;
  document.getElementById("verifiedCount").textContent = episodes.filter(e => e.codingStatus === "Verified").length;

  // Render Episode Register
  episodesBody.innerHTML = filtered.map((ep) => `
    <tr>
      <td><strong>${ep.episodeId}</strong></td>
      <td>${ep.patientInitials}</td>
      <td>${ep.sex || "-"}</td>
      <td>${ep.ageGroup ? formatAgeLabel(ep.ageGroup) : "-"}</td>
      <td>${ep.careType}<br><small style="color:#64748b">${ep.wardClinic}</small></td>
      <td>${ep.dischargeDate}</td>
      <td>${ep.codeSystem}</td>
      <td>${ep.icdCode ? `<span class="code-pill">${ep.icdCode}</span>` : `<span class="missing-code">Missing Code</span>`}</td>
      <td>${ep.primaryDiagnosis}</td>
      <td>${ep.secondaryCode || "-"}</td>
      <td>${ep.outcome}</td>
      <td><span class="badge ${ep.codingStatus}">${ep.codingStatus}</span></td>
      <td style="white-space:nowrap;">
        <button class="btn btn-secondary btn-sm" onclick="assignOrAdvance('${ep.id}')">Advance</button>
        <button class="btn btn-danger btn-sm" onclick="deleteEpisode('${ep.id}')">Delete</button>
      </td>
    </tr>
  `).join("");

  renderDiseaseIndex();
}

function buildDisaggregatedRows() {
  const codedEpisodes = episodes.filter(
    (ep) => ep.icdCode && (ep.codingStatus === "Coded" || ep.codingStatus === "Verified")
  );

  const grouped = {};
  codedEpisodes.forEach((ep) => {
    const code = ep.icdCode.toUpperCase();
    const key = `${ep.codeSystem}|${code}`;
    if (!grouped[key]) {
      grouped[key] = {
        system: ep.codeSystem,
        code,
        diagnosis: ep.primaryDiagnosis,
        male: 0,
        female: 0,
        ages: {
          "<1 yr": 0,
          "1-4 yrs": 0,
          "5-14 yrs": 0,
          "15-49 yrs": 0,
          "50+ yrs": 0
        },
        total: 0,
        alive: 0,
        deaths: 0
      };
    }

    const row = grouped[key];
    row.total += 1;

    if (ep.sex === "Male") row.male += 1;
    if (ep.sex === "Female") row.female += 1;

    if (ep.ageGroup && Object.prototype.hasOwnProperty.call(row.ages, ep.ageGroup)) {
      row.ages[ep.ageGroup] += 1;
    }

    if (ep.outcome === "Died") row.deaths += 1;
    else row.alive += 1;
  });

  return Object.values(grouped).sort((a, b) => b.total - a.total);
}
function getTallyTotals(rows) {
  return rows.reduce(
    (acc, row) => {
      acc.male += row.male;
      acc.female += row.female;
      AGE_GROUPS.forEach((group) => {
        acc.ages[group] += row.ages[group];
      });
      acc.total += row.total;
      acc.alive += row.alive;
      acc.deaths += row.deaths;
      return acc;
    },
    {
      male: 0,
      female: 0,
      ages: {
        "<1 yr": 0,
        "1-4 yrs": 0,
        "5-14 yrs": 0,
        "15-49 yrs": 0,
        "50+ yrs": 0
      },
      total: 0,
      alive: 0,
      deaths: 0
    }
  );
}

function renderDiseaseIndex() {
  const rows = buildDisaggregatedRows();

  if (!rows.length) {
    diseaseIndexBody.innerHTML = `<tr><td colspan="13" style="text-align:center;color:#64748b;">No coded or verified episodes yet.</td></tr>`;
    diseaseIndexFoot.innerHTML ="";
    return;
  }

  diseaseIndexBody.innerHTML = rows.map((row) => `
    <tr>
      <td>${row.system}</td>
      <td><span class="code-pill">${row.code}</span></td>
      <td>${row.diagnosis}</td>
      <td class="num">${row.male}</td>
      <td class="num">${row.female}</td>
      <td class="num">${row.ages["<1 yr"]}</td>
      <td class="num">${row.ages["1-4 yrs"]}</td>
      <td class="num">${row.ages["5-14 yrs"]}</td>
      <td class="num">${row.ages["15-49 yrs"]}</td>
      <td class="num">${row.ages["50+ yrs"]}</td>
      <td class="num"><strong>${row.total}</strong></td>
      <td class="num">${row.alive}</td>
      <td class="num">${row.deaths}</td>
    </tr>
  `).join("");
  const totals = getTallyTotals(rows);

  diseaseIndexFoot.innerHTML = `
    <tr class="grand-total-row">
      <td colspan="3"><strong>Grand Total</strong></td>
      <td class="num"><strong>${totals.male}</strong></td>
      <td class="num"><strong>${totals.female}</strong></td>
      <td class="num"><strong>${totals.ages["<1 yr"]}</strong></td>
      <td class="num"><strong>${totals.ages["1-4 yrs"]}</strong></td>
      <td class="num"><strong>${totals.ages["5-14 yrs"]}</strong></td>
      <td class="num"><strong>${totals.ages["15-49 yrs"]}</strong></td>
      <td class="num"><strong>${totals.ages["50+ yrs"]}</strong></td>
      <td class="num"><strong>${totals.total}</strong></td>
      <td class="num"><strong>${totals.alive}</strong></td>
      <td class="num"><strong>${totals.deaths}</strong></td>
    </tr>
  `;
}

form.addEventListener("submit", (e) => {
  e.preventDefault();
  const codeVal = icdCodeInput.value.trim().toUpperCase();
  const statusVal = codingStatusSelect.value;

  if ((statusVal === "Coded" || statusVal === "Verified") && !codeVal) {
    alert("Please enter an ICD code before marking the episode as Coded or Verified.");
    return;
  }

  episodes.unshift({
    id: crypto.randomUUID(),
    episodeId: document.getElementById("episodeId").value.trim(),
    patientInitials: document.getElementById("patientInitials").value.trim(),
    sex: document.getElementById("sexField").value,
    ageGroup: document.getElementById("ageGroupField").value,
    careType: document.getElementById("careType").value,
    wardClinic: document.getElementById("wardClinic").value,
    dischargeDate: document.getElementById("dischargeDate").value,
    codeSystem: codeSystemSelect.value,
    icdCode: codeVal,
    primaryDiagnosis: primaryDiagnosisInput.value.trim(),
    secondaryCode: document.getElementById("secondaryCode").value.trim().toUpperCase(),
    outcome: document.getElementById("outcomeField").value,
    codingStatus: statusVal,
    coderName: document.getElementById("coderName").value.trim()
  });

  form.reset();
  document.getElementById("dischargeDate").valueAsDate = new Date();
  saveAndRender();
});

window.assignOrAdvance = (id) => {
  const order = ["Uncoded", "Coded", "Verified"];
  episodes = episodes.map((ep) => {
    if (ep.id !== id) return ep;
    let code = ep.icdCode;
    if (!code) {
      const entered = prompt(`Enter ${ep.codeSystem} code for ${ep.episodeId} (${ep.primaryDiagnosis}):`);
      if (!entered || !entered.trim()) return ep;
      code = entered.trim().toUpperCase();
    }
    const nextStatus = order[(order.indexOf(ep.codingStatus) + 1) % order.length];
    return { ...ep, icdCode: code, codingStatus: nextStatus };
  });
  saveAndRender();
};

window.deleteEpisode = (id) => {
  episodes = episodes.filter((ep) => ep.id !== id);
  saveAndRender();
};

function downloadCsv(filename, headers, rows) {
  const csv = [headers, ...rows]
    .map(row => row.map(v => `"${String(v ?? "").replace(/"/g, '""')}"`).join(","))
    .join("\n");
  const blob = new Blob([csv], { type: "text/csv;charset=utf-8;" });
  const link = document.createElement("a");
  link.href = URL.createObjectURL(blob);
  link.download = filename;
  link.click();
}

document.getElementById("exportEpisodesBtn").addEventListener("click", () => {
  if (!episodes.length) return alert("No episodes to export.");
  const headers = [
    "IP/OP No", "Patient", "Sex", "Age Group", "Care Type", "Ward/Clinic",
    "Date", "Code System", "Primary ICD Code", "Primary Diagnosis",
    "Secondary Code", "Outcome", "Coding Status", "Coder"
  ];
  const rows = episodes.map(e => [
    e.episodeId, e.patientInitials, e.sex, e.ageGroup, e.careType, e.wardClinic,
    e.dischargeDate, e.codeSystem, e.icdCode, e.primaryDiagnosis,
    e.secondaryCode, e.outcome, e.codingStatus, e.coderName
  ]);
  downloadCsv(`episode-coding-log-${new Date().toISOString().slice(0, 10)}.csv`, headers, rows);
});

document.getElementById("exportIndexBtn").addEventListener("click", () => {
  const rows = buildDisaggregatedRows();
  if (!rows.length) return alert("No coded episodes available for Disaggregated Tally export.");

  const headers = [
    "System", "ICD Code", "Primary Diagnosis",
    "Male", "Female", ...AGE_GROUPS,
    "Total Cases", "Alive", "Deaths"
  ];

  const csvRows = rows.map(r => [
    r.system, r.code, r.diagnosis,
    r.male, r.female, ...AGE_GROUPS.map(g => r.ages[g]),
    r.total, r.alive, r.deaths
  ]);
  const totals = getTallyTotals(rows);
  csvRows.push([
    "", "", "Grand Total",
    totals.male, totals.female, ...AGE_GROUPS.map(g => totals.ages[g]),
    totals.total, totals.alive, totals.deaths
  ]);

  downloadCsv(
    `disaggregated-disease-tally-${new Date().toISOString().slice(0, 10)}.csv`,
    headers,
    csvRows
  );
});

document.getElementById("clearAllBtn").addEventListener("click", () => {
  if (confirm("Reset and delete all saved coding records?")) {
    episodes = [];
    saveAndRender();
  }
});

searchInput.addEventListener("input", render);
sexFilter.addEventListener("change", render);
ageGroupFilter.addEventListener("change", render);
systemFilter.addEventListener("change", render);
statusFilter.addEventListener("change", render);

render();