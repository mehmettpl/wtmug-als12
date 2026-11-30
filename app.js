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
      row += `<td
