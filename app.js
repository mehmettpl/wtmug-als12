/* ============================================================
   NFC Yoklama – Ana Uygulama
   ============================================================ */

const state = {
  activeTab: "yoklama",
  currentLesson: null,
  currentWeek: 1,
  scanning: false,
  pendingUid: null,
  presentThisWeek: [],
};

/* ---------- YARDIMCILAR ---------- */
const $ = (sel) => document.querySelector(sel);
const $$ = (sel) => document.querySelectorAll(sel);

function toast(msg) {
  // basit inline bildirim
  const el = document.createElement("div");
  el.textContent = msg;
  el.style.cssText = `
    position:fixed; bottom:100px; left:50%; transform:translateX(-50%);
    background:#1e293b; color:#fff; padding:10px 18px; border-radius:10px;
    font-size:13px; z-index:999; border:1px solid #334155;
    box-shadow:0 6px 20px rgba(0,0,0,.4); opacity:0; transition:opacity .2s;
  `;
  document.body.appendChild(el);
  requestAnimationFrame(() => el.style.opacity = "1");
  setTimeout(() => { el.style.opacity = "0"; setTimeout(() => el.remove(), 250); }, 2200);
}

/* ---------- SEKME YÖNETİMİ ---------- */
function switchTab(tab) {
  state.activeTab = tab;
  $$(".tab-panel").forEach(p => p.classList.remove("active"));
  $(`#tab-${tab}`).classList.add("active");
  $$(".tabbar button").forEach(b => b.classList.toggle("active", b.dataset.tab === tab));
  if (tab === "rapor") renderReport();
  if (tab === "ayarlar") renderManageLessons();
}

/* ---------- DERS & HAFTA SEÇİMİ ---------- */
function fillLessonSelects() {
  const lessons = Storage.getLessons();
  const opts = lessons.map(l => `<option value="${l.id}">${escapeHtml(l.name)}</option>`).join("");

  ["#lessonSelect", "#reportLessonSelect"].forEach(sel => {
    const el = $(sel);
    const prev = el.value;
    el.innerHTML = opts || '<option value="">Ders yok</option>';
    if (prev && lessons.some(l => l.id === prev)) el.value = prev;
  });
}

function fillWeekSelect() {
  const el = $("#weekSelect");
  let html = "";
  for (let w = 1; w <= 14; w++) html += `<option value="${w}">${w}. Hafta</option>`;
  el.innerHTML = html;
  const saved = parseInt(localStorage.getItem("nfc_lastWeek") || "1", 10);
  el.value = Math.min(Math.max(saved, 1), 14);
  state.currentWeek = parseInt(el.value, 10);
}

/* ---------- YOKLAMA EKRANI ---------- */
function refreshYoklama() {
  const lessonId = $("#lessonSelect").value;
  state.currentLesson = lessonId;
  const lesson = Storage.getLesson(lessonId);
  if (!lesson) return;

  const week = state.currentWeek;
  const att = Storage.getAttendance(lessonId);
  const students = Storage.getStudents();

  // Bu hafta gelenler
  const present = lesson.students.filter(sid => att[sid]?.[String(week)]);
  state.presentThisWeek = present;
  $("#presentCount").textContent = present.length;

  const live = $("#liveList");
  live.innerHTML = present.length
    ? present.map(sid => {
        const s = students[sid];
        if (!s) return "";
        return `<li><span>✅ ${escapeHtml(s.firstName)} ${escapeHtml(s.lastName)}</span>
                <span class="att-yes">${escapeHtml(s.schoolNo)}</span></li>`;
      }).join("")
    : '<li class="empty">Henüz kimse okutmadı.</li>';

  // Ders listesi
  const enrolled = $("#enrolledList");
  if (!lesson.students.length) {
    enrolled.innerHTML = '<li class="empty">Bu derste kayıtlı öğrenci yok.</li>';
  } else {
    enrolled.innerHTML = lesson.students.map(sid => {
      const s = students[sid];
      if (!s) return "";
      const ok = att[sid]?.[String(week)];
      return `<li>
        <span>${ok ? "✔️" : "▫️"} ${escapeHtml(s.firstName)} ${escapeHtml(s.lastName)}</span>
        <span class="${ok ? "att-yes" : "att-no"}">${escapeHtml(s.schoolNo)}</span>
      </li>`;
    }).join("");
  }

  $("#nfcStatus").textContent = NFC.isSupported()
    ? (state.scanning ? "📶 NFC taraması açık — kartınızı okutun..." : "")
    : "⚠️ Bu cihaz Web NFC desteklemiyor (Android Chrome gerekir).";
}

/* ---------- NFC BAŞLAT ---------- */
async function startScan() {
  if (state.scanning) { toast("Tarama zaten açık."); return; }
  const lessonId = $("#lessonSelect").value;
  if (!lessonId) { toast("Önce ders seçin."); return; }

  const ok = await NFC.start(
    (uid) => handleUid(uid),
    (err) => { $("#nfcStatus").textContent = err; state.scanning = false; }
  );
  if (ok) {
    state.scanning = true;
    $("#startScanBtn").textContent = "⏹️ Taramayı Durdur";
    $("#nfcStatus").textContent = "📶 NFC taraması açık — kartınızı okutun...";
  }
}

async function stopScan() {
  await NFC.stop();
  state.scanning = false;
  $("#startScanBtn").textContent = "📶 Yoklama Al (NFC Tara)";
  $("#nfcStatus").textContent = "";
}

/* ---------- UID İŞLEME ---------- */
function handleUid(uid) {
  const lessonId = state.currentLesson || $("#lessonSelect").value;
  const week = state.currentWeek;
  if (!lessonId) { toast("Ders seçili değil."); return; }

  const student = Storage.findByUid(uid);
  const lesson = Storage.getLesson(lessonId);

  if (student && lesson.students.includes(student.id)) {
    Storage.markPresent(lessonId, student.id, week);
    refreshYoklama();
    if (navigator.vibrate) navigator.vibrate(80);
    toast(`✅ ${student.firstName} ${student.lastName} — Geldi`);
    return;
  }

  // Kayıtsız → kimlik formu
  openIdentityModal(uid);
}

/* ---------- KİMLİK MODAL ---------- */
function openIdentityModal(uid) {
  state.pendingUid = uid;
  $("#uidInput").value = uid;
  $("#schoolNoInput").value = "";
  $("#firstNameInput").value = "";
  $("#lastNameInput").value = "";
  $("#ocrStatus").textContent = "";
  $("#ocrVideo").classList.add("hidden");
  $("#identityModal").classList.remove("hidden");
}

function closeIdentityModal() {
  OCR.stopCamera($("#ocrVideo"));
  $("#ocrVideo").classList.add("hidden");
  $("#identityModal").classList.add("hidden");
  state.pendingUid = null;
}

async function saveIdentity() {
  const uid = state.pendingUid;
  const schoolNo = $("#schoolNoInput").value.trim();
  const firstName = $("#firstNameInput").value.trim();
  const lastName = $("#lastNameInput").value.trim();
  const lessonId = state.currentLesson || $("#lessonSelect").value;

  if (!schoolNo || !firstName || !lastName) {
    toast("Okul No, Ad ve Soyad zorunlu.");
    return;
  }

  // Aynı UID zaten var mı?
  let student = Storage.findByUid(uid);
  if (!student) {
    student = Storage.addStudent({ uid, schoolNo, firstName, lastName });
  }

  Storage.enrollStudent(lessonId, student.id, state.currentWeek);
  Storage.markPresent(lessonId, student.id, state.currentWeek);

  closeIdentityModal();
  refreshYoklama();
  toast(`✅ ${firstName} ${lastName} kaydedildi ve yoklamaya eklendi.`);
}

/* ---------- OCR ---------- */
async function startOcr() {
  const video = $("#ocrVideo");
  const statusEl = $("#ocrStatus");
  try {
    video.classList.remove("hidden");
    statusEl.textContent = "Kamera açılıyor...";
    await OCR.startCamera(video);
    statusEl.textContent = "Kimlik kartını kameraya tutun, 1 saniye bekleyin...";
    await new Promise(r => setTimeout(r, 1200));
    statusEl.textContent = "Okunuyor... %0";
    const res = await OCR.recognize(video, (p) => {
      statusEl.textContent = `Okunuyor... %${p}`;
    });
    if (res.schoolNo) $("#schoolNoInput").value = res.schoolNo;
    if (res.firstName) $("#firstNameInput").value = res.firstName;
    if (res.lastName) $("#lastNameInput").value = res.lastName;
    statusEl.textContent = "✅ Okundu. Kontrol edip düzeltebilirsiniz.";
  } catch (e) {
    statusEl.textContent = "OCR başarısız: " + e.message;
  } finally {
    OCR.stopCamera(video);
    setTimeout(() => video.classList.add("hidden"), 500);
  }
}

/* ---------- RAPOR ---------- */
function renderReport() {
  const lessonId = $("#reportLessonSelect").value;
  const lesson = Storage.getLesson(lessonId);
  const table = $("#reportTable");
  const empty = $("#reportEmpty");

  if (!lesson || !lesson.students.length) {
    table.style.display = "none";
    empty.style.display = "block";
    return;
  }
  table.style.display = "table";
  empty.style.display = "none";

  const att = Storage.getAttendance(lessonId);
  const students = Storage.getStudents();

  // HEAD
  let head = "<tr><th>Öğrenci</th>";
  for (let w = 1; w <= 14; w++) head += `<th>H${w}</th>`;
  head += '<th>Toplam</th></tr>';
  table.tHead.innerHTML = head;

  // BODY
  let body = "";
  lesson.students.forEach(sid => {
    const s = students[sid];
    if (!s) return;
    const map = att[sid] || {};
    let total = 0;
    let row = `<tr><td>${escapeHtml(s.firstName)} ${escapeHtml(s.lastName)}<br>
               <small style="color:#94a3b8;">${escapeHtml(s.schoolNo)}</small></td>`;
    for (let w = 1; w <= 14; w++) {
      const ok = !!map[String(w)];
      if (ok) total++;
      row += `<td>${ok ? '<span class="att-yes">✔</span>' : '<span class="att-no">·</span>'}</td>`;
    }
    row += `<td class="total-col">${total}</td></tr>`;
    body += row;
  });
  table.tBodies[0].innerHTML = body;
}

/* ---------- CSV ---------- */
function exportCsv() {
  const lessonId = $("#reportLessonSelect").value;
  const lesson = Storage.getLesson(lessonId);
  if (!lesson) return toast("Ders yok.");

  const att = Storage.getAttendance(lessonId);
  const students = Storage.getStudents();

  let csv = "Okul No;Ad Soyad";
  for (let w = 1; w <= 14; w++) csv += `;H${w}`;
  csv += ";Toplam\n";

  lesson.students.forEach(sid => {
    const s = students[sid];
    if (!s) return;
    const map = att[sid] || {};
    let total = 0;
    let row = `${s.schoolNo};${s.firstName} ${s.lastName}`;
    for (let w = 1; w <= 14; w++) {
      const ok = !!map[String(w)];
      if (ok) total++;
      row += `;${ok ? "G" : "-"}`;
    }
    row += `;${total}`;
    csv += row + "\n";
  });

  const blob = new Blob(["\uFEFF" + csv], { type: "text/csv;charset=utf-8;" });
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url;
  a.download = `${lesson.name}-rapor.csv`;
  a.click();
  URL.revokeObjectURL(url);
}

/* ---------- AYARLAR ---------- */
function renderManageLessons() {
  const list = $("#lessonManageList");
  const lessons = Storage.getLessons();
  if (!lessons.length) {
    list.innerHTML = '<li class="empty">Ders yok.</li>';
    return;
  }
  list.innerHTML = lessons.map(l => `
    <li data-id="${l.id}">
      <input class="input" data-id="${l.id}" value="${escapeHtml(l.name)}" />
      <button class="btn btn-danger" data-del="${l.id}">Sil</button>
    </li>
  `).join("");

  list.querySelectorAll("input[data-id]").forEach(inp => {
    inp.addEventListener("change", () => {
      Storage.updateLessonName(inp.dataset.id, inp.value.trim() || "İsimsiz Ders");
      fillLessonSelects();
    });
  });
  list.querySelectorAll("button[data-del]").forEach(btn => {
    btn.addEventListener("click", () => {
      if (confirm("Bu ders ve tüm yoklama verisi silinsin mi?")) {
        Storage.deleteLesson(btn.dataset.del);
        fillLessonSelects();
        renderManageLessons();
        refreshYoklama();
        renderReport();
      }
    });
  });
}

/* ---------- YEDEKLEME ---------- */
function exportJson() {
  const data = Storage.exportAll();
  const blob = new Blob([JSON.stringify(data, null, 2)], { type: "application/json" });
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url;
  a.download = "nfc-yoklama-yedek.json";
  a.click();
  URL.revokeObjectURL(url);
}

function importJson(file) {
  const reader = new FileReader();
  reader.onload = () => {
    try {
      const data = JSON.parse(reader.result);
      Storage.importAll(data);
      fillLessonSelects();
      refreshYoklama();
      renderManageLessons();
      renderReport();
      toast("✅ Veriler içe aktarıldı.");
    } catch (e) {
      toast("❌ Geçersiz JSON.");
    }
  };
  reader.readAsText(file);
}

/* ---------- YARDIMCI: HTML ESCAPE ---------- */
function escapeHtml(str) {
  return String(str || "")
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&#39;");
}

/* ---------- INIT ---------- */
function init() {
  Storage.init();
  fillLessonSelects();
  fillWeekSelect();
  refreshYoklama();

  // Sekmeler
  $$(".tabbar button").forEach(b => b.addEventListener("click", () => switchTab(b.dataset.tab)));

  // Ders / hafta değişimi
  $("#lessonSelect").addEventListener("change", () => {
    state.currentLesson = $("#lessonSelect").value;
    refreshYoklama();
  });
  $("#weekSelect").addEventListener("change", () => {
    state.currentWeek = parseInt($("#weekSelect").value, 10);
    localStorage.setItem("nfc_lastWeek", state.currentWeek);
    refreshYoklama();
  });
  $("#reportLessonSelect").addEventListener("change", renderReport);

  // NFC
  $("#startScanBtn").addEventListener("click", () => {
    if (state.scanning) stopScan();
    else startScan();
  });

  // Kimlik modal
  $("#saveIdentityBtn").addEventListener("click", saveIdentity);
  $("#cancelIdentityBtn").addEventListener("click", closeIdentityModal);
  $("#scanIdBtn").addEventListener("click", startOcr);

  // Ayarlar
  $("#addLessonBtn").addEventListener("click", () => {
    const name = $("#newLessonName").value.trim();
    if (!name) return toast("Ders adı girin.");
    Storage.addLesson(name);
    $("#newLessonName").value = "";
    fillLessonSelects();
    renderManageLessons();
  });
  $("#exportJsonBtn").addEventListener("click", exportJson);
  $("#importJsonInput").addEventListener("change", (e) => {
    if (e.target.files[0]) importJson(e.target.files[0]);
    e.target.value = "";
  });
  $("#resetAllBtn").addEventListener("click", () => {
    if (confirm("TÜM veriler silinecek. Emin misiniz?")) {
      Storage.resetAll();
      fillLessonSelects();
      fillWeekSelect();
      refreshYoklama();
      renderManageLessons();
      renderReport();
      toast("Tüm veriler silindi.");
    }
  });
  $("#exportCsvBtn").addEventListener("click", exportCsv);

  // Service Worker
  if ("serviceWorker" in navigator) {
    navigator.serviceWorker.register("./sw.js").catch(() => {});
  }
}

document.addEventListener("DOMContentLoaded", init);
