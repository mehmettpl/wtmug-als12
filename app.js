(function () {
  "use strict";

  // ---------- Yardımcılar ----------
  const $ = (id) => document.getElementById(id);
  function escapeHtml(str) {
    return String(str).replace(/[&<>"']/g, (c) =>
      ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c])
    );
  }

  // ---------- Toast ----------
  window.showToast = function (message, type) {
    const c = $("toast-container");
    if (!c) return;
    const t = document.createElement("div");
    t.className = "toast toast-" + (type || "info");
    t.textContent = message;
    c.appendChild(t);
    setTimeout(() => {
      t.classList.add("hiding");
      setTimeout(() => t.remove(), 260);
    }, 2800);
  };

  // ---------- Durum ----------
  let data = Storage.load();
  let currentEnroll = null;
  let lastUid = "";
  let lastUidTime = 0;

  // ---------- Header ----------
  function setHeader(text) {
    const el = $("header-subtitle");
    if (el) el.textContent = text;
  }

  function setScanStatus(msg, type) {
    const el = $("scan-status");
    if (!el) return;
    el.textContent = msg;
    el.className = "status " + (type || "");
  }

  function vibrate(ms) {
    try { if (navigator.vibrate) navigator.vibrate(ms); } catch (e) {}
  }

  // ---------- Sekmeler ----------
  function initTabs() {
    document.querySelectorAll(".nav-btn").forEach((btn) => {
      btn.addEventListener("click", () => switchTab(btn.dataset.tab));
    });
  }

  function switchTab(tab) {
    document.querySelectorAll(".nav-btn").forEach((b) => b.classList.toggle("active", b.dataset.tab === tab));
    document.querySelectorAll(".tab-panel").forEach((p) => p.classList.remove("active"));
    const panel = $("tab-" + tab);
    if (panel) panel.classList.add("active");
    window.scrollTo({ top: 0, behavior: "smooth" });

    if (tab === "report") renderReport();
    if (tab === "settings") renderCourseList();
  }

  // ---------- Seçim doldur ----------
  function populateCourseSelects() {
    ["att-course-select", "report-course-select"].forEach((id) => {
      const sel = $(id);
      if (!sel) return;
      const prev = sel.value;
      sel.innerHTML = "";
      data.courses.forEach((c) => {
        const opt = document.createElement("option");
        opt.value = c.id;
        opt.textContent = c.name + " (" + c.students.length + ")";
        sel.appendChild(opt);
      });
      if (prev && data.courses.some((c) => c.id === prev)) sel.value = prev;
      else if (data.activeCourseId && data.courses.some((c) => c.id === data.activeCourseId)) sel.value = data.activeCourseId;
    });
  }

  function populateWeekSelect() {
    const sel = $("att-week-select");
    if (!sel) return;
    sel.innerHTML = "";
    for (let w = 1; w <= 14; w++) {
      const opt = document.createElement("option");
      opt.value = String(w);
      opt.textContent = "Hafta " + w;
      sel.appendChild(opt);
    }
    sel.value = String(data.activeWeek || 1);
  }

  // ---------- Yoklama ----------
  function getAttCourse() {
    return data.courses.find((c) => c.id === $("att-course-select").value);
  }
  function getAttWeek() {
    return parseInt($("att-week-select").value, 10) || 1;
  }

  function renderAttendanceList() {
    const course = getAttCourse();
    const week = getAttWeek();
    const list = $("attendance-list");
    const count = $("attendance-count");
    if (!course) { list.innerHTML = ""; if (count) count.textContent = "0"; return; }

    const present = course.students.filter((s) => s.attendance && s.attendance[week]);
    if (count) count.textContent = String(present.length);

    if (present.length === 0) {
      list.innerHTML = '<div class="empty-state"><div class="icon">📋</div><p>Bu hafta henüz kimse yoklamada değil.</p></div>';
      return;
    }
    list.innerHTML = present
      .map((s) =>
        `<li class="list-item">
          <span style="font-size:20px">✅</span>
          <div class="li-main">
            <div class="li-title">${escapeHtml(s.adSoyad)}</div>
            <div class="li-sub">No: ${escapeHtml(s.okulNo)}</div>
          </div>
        </li>`
      )
      .join("");
  }

  // ---------- NFC / Manuel akış ----------
  async function handleStartScan() {
    const course = getAttCourse();
    if (!course) { setScanStatus("Önce bir ders seçin.", "error"); return; }
    const week = getAttWeek();

    data.activeCourseId = course.id;
    data.activeWeek = week;
    Storage.save(data);

    const ok = await NFC.start(
      (uid) => handleUid(uid, course.id, week),
      (msg, type) => setScanStatus(msg, type)
    );

    if (ok) {
      $("start-scan-btn").classList.add("hidden");
      $("stop-scan-btn").classList.remove("hidden");
      setHeader(course.name + " · Hafta " + week + " · Taranıyor");
    }
  }

  function handleStopScan() {
    NFC.stop();
    $("start-scan-btn").classList.remove("hidden");
    $("stop-scan-btn").classList.add("hidden");
    setScanStatus("Tarama durduruldu.", "");
    setHeader("Hazır");
  }

  function handleUid(rawUid, courseId, week) {
    const uid = String(rawUid || "").toUpperCase().trim();
    if (!uid) return;

    // Debounce
    const now = Date.now();
    if (uid === lastUid && now - lastUidTime < 2000) return;
    lastUid = uid;
    lastUidTime = now;

    data = Storage.load();
    const course = data.courses.find((c) => c.id === courseId);
    if (!course) { console.warn("[UID] Ders bulunamadı:", courseId); return; }

    if (!$("enroll-modal").classList.contains("hidden")) {
      setScanStatus("⚠️ Kayıt formu açık. Önce onu tamamlayın.", "warn");
      return;
    }

    const student = course.students.find((s) => (s.uid || "").toUpperCase() === uid);

    if (student) {
      if (student.attendance[week]) {
        setScanStatus(`⚠️ ${student.adSoyad} bu hafta zaten yoklamada.`, "warn");
        showToast(student.adSoyad + " zaten işaretli", "warn");
        return;
      }
      student.attendance[week] = true;
      Storage.save(data);
      setScanStatus(`✅ ${student.okulNo} – ${student.adSoyad} "Geldi" işaretlendi.`, "ok");
      showToast(student.adSoyad + " eklendi", "success");
      renderAttendanceList();
      vibrate(120);
    } else {
      setScanStatus(`🆕 Yeni kart: ${uid} – kayıt formu açılıyor…`, "warn");
      openEnrollModal(uid, courseId, week);
    }
  }

  // ---------- Kayıt ----------
  function openEnrollModal(uid, courseId, week) {
    currentEnroll = { uid, courseId, week };
    $("enroll-uid").value = uid;
    $("enroll-okulno").value = "";
    $("enroll-adsoyad").value = "";
    $("ocr-status").textContent = "";
    $("ocr-status").className = "status";
    $("enroll-modal").classList.remove("hidden");
    setTimeout(() => $("enroll-okulno").focus(), 100);
  }

  function closeEnrollModal() {
    currentEnroll = null;
    $("enroll-modal").classList.add("hidden");
  }

  function handleEnrollSubmit(e) {
    e.preventDefault();
    if (!currentEnroll) return;
    const { uid, courseId, week } = currentEnroll;

    const okulNo = $("enroll-okulno").value.trim();
    const adSoyad = $("enroll-adsoyad").value.trim();

    if (!okulNo || !adSoyad) {
      showToast("Okul No ve Ad Soyad zorunludur", "error");
      return;
    }

    data = Storage.load();
    const course = data.courses.find((c) => c.id === courseId);
    if (!course) { closeEnrollModal(); return; }

    if (course.students.some((s) => (s.uid || "").toUpperCase() === uid)) {
      showToast("Bu kart bu derste zaten kayıtlı", "error");
      closeEnrollModal();
      return;
    }

    if (course.students.some((s) => s.okulNo === okulNo)) {
      if (!confirm("Bu okul numarası zaten kayıtlı. Yine de eklemek istiyor musunuz?")) return;
    }

    const attendance = {};
    for (let w = 1; w <= 14; w++) attendance[w] = w === week;

    course.students.push({ uid, okulNo, adSoyad, attendance });
    if (Storage.save(data)) {
      closeEnrollModal();
      setScanStatus(`✅ "${adSoyad}" kaydedildi ve bu hafta "Geldi" işaretlendi.`, "ok");
      showToast(adSoyad + " kaydedildi", "success");
      renderAttendanceList();
      populateCourseSelects();
      vibrate(150);
    } else {
      showToast("Kayıt başarısız", "error");
    }
  }

  // ---------- OCR ----------
  function handleOcrClick() { $("ocr-file-input").click(); }

  async function handleOcrFile(e) {
    const file = e.target.files && e.target.files[0];
    if (!file) return;
    const statusEl = $("ocr-status");
    try {
      statusEl.textContent = "OCR başlatılıyor…";
      statusEl.className = "status warn";

      const text = await OCR.recognize(file, (msg) => { statusEl.textContent = msg; });
      const parsed = OCR.parse(text);

      if (parsed.okulNo) $("enroll-okulno").value = parsed.okulNo;
      if (parsed.adSoyad) $("enroll-adsoyad").value = parsed.adSoyad;

      if (parsed.okulNo || parsed.adSoyad) {
        statusEl.textContent = "✓ OCR tamamlandı. Lütfen bilgileri kontrol edin.";
        statusEl.className = "status ok";
      } else {
        statusEl.textContent = "Metin bulundu ama ayrıştırılamadı. Elle girin.";
        statusEl.className = "status warn";
        console.log("OCR ham metin:\n", parsed.rawText);
      }
    } catch (err) {
      console.error("OCR hatası:", err);
      statusEl.textContent = "OCR hatası: " + err.message;
      statusEl.className = "status error";
    } finally {
      e.target.value = "";
    }
  }

  // ---------- Manuel UID ----------
  function openManualModal() {
    const course = getAttCourse();
    if (!course) { showToast("Önce ders seçin", "warn"); return; }
    $("manual-uid-input").value = "";
    $("manual-uid-modal").classList.remove("hidden");
    setTimeout(() => $("manual-uid-input").focus(), 100);
  }

  function handleManualSubmit() {
    const uid = $("manual-uid-input").value.trim();
    if (!uid) { showToast("UID girin", "warn"); return; }
    const course = getAttCourse();
    const week = getAttWeek();
    $("manual-uid-modal").classList.add("hidden");
    handleUid(uid, course.id, week);
  }

  function randomUid() {
    const bytes = [];
    for (let i = 0; i < 4; i++) bytes.push(Math.floor(Math.random() * 256).toString(16).padStart(2, "0").toUpperCase());
    $("manual-uid-input").value = bytes.join(":");
  }

  // ---------- Dersler ----------
  function renderCourseList() {
    const list = $("course-list");
    if (!list) return;
    if (data.courses.length === 0) {
      list.innerHTML = '<div class="empty-state"><div class="icon">📚</div><p>Henüz ders yok. Aşağıdan ekleyin.</p></div>';
      return;
    }
    list.innerHTML = data.courses
      .map((c) =>
        `<li class="course-item">
          <span class="course-name">${escapeHtml(c.name)}</span>
          <span class="course-count">${c.students.length} öğr.</span>
          <span class="course-actions">
            <button class="icon-btn" data-rename="${c.id}" title="Yeniden Adlandır">✏️</button>
            <button class="icon-btn" data-delete="${c.id}" title="Sil">🗑️</button>
          </span>
        </li>`
      )
      .join("");

    list.querySelectorAll("[data-rename]").forEach((b) => b.addEventListener("click", () => renameCourse(b.dataset.rename)));
    list.querySelectorAll("[data-delete]").forEach((b) => b.addEventListener("click", () => deleteCourse(b.dataset.delete)));
  }

  function renameCourse(id) {
    const c = data.courses.find((x) => x.id === id);
    if (!c) return;
    const yeni = prompt("Yeni ders adı:", c.name);
    if (yeni && yeni.trim()) {
      c.name = yeni.trim();
      Storage.save(data);
      populateCourseSelects();
      renderCourseList();
      renderReport();
      showToast("Ders adı güncellendi", "success");
    }
  }

  function deleteCourse(id) {
    if (data.courses.length <= 1) {
      showToast("En az bir ders kalmalı", "warn");
      return;
    }
    const c = data.courses.find((x) => x.id === id);
    if (!c) return;
    if (!confirm(`"${c.name}" silinecek. Tüm yoklama verileri de silinir. Emin misiniz?`)) return;
    data.courses = data.courses.filter((x) => x.id !== id);
    if (data.activeCourseId === id) data.activeCourseId = data.courses[0].id;
    Storage.save(data);
    populateCourseSelects();
    renderCourseList();
    renderAttendanceList();
    renderReport();
    showToast("Ders silindi", "success");
  }

  function handleAddCourse(e) {
    e.preventDefault();
    const input = $("new-course-name");
    const name = input.value.trim();
    if (!name) { showToast("Ders adı boş olamaz", "warn"); return; }
    data.courses.push({ id: Storage.genId(), name, students: [] });
    if (Storage.save(data)) {
      input.value = "";
      populateCourseSelects();
      renderCourseList();
      showToast("Ders eklendi: " + name, "success");
    }
  }

  // ---------- Rapor ----------
  function renderReport() {
    const id = $("report-course-select").value;
    const course = data.courses.find((c) => c.id === id);
    Report.render(course, $("report-area"), $("report-summary"));
  }

  // ---------- Yedek / Sıfırla ----------
  function handleExport() {
    const blob = new Blob([JSON.stringify(data, null, 2)], { type: "application/json" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = "yoklama-yedek-" + new Date().toISOString().slice(0, 10) + ".json";
    document.body.appendChild(a);
    a.click();
    a.remove();
    URL.revokeObjectURL(url);
    showToast("Yedek indirildi", "success");
  }

  function handleReset() {
    if (!confirm("TÜM veriler silinecek ve varsayılan 5 ders oluşturulacak. Emin misiniz?")) return;
    data = Storage.reset();
    populateCourseSelects();
    populateWeekSelect();
    renderCourseList();
    renderAttendanceList();
    renderReport();
    setScanStatus("Veriler sıfırlandı.", "ok");
    showToast("Veriler sıfırlandı", "success");
    setHeader("Hazır");
  }

  // ---------- Modal kapatma ----------
  function initModals() {
    document.querySelectorAll("[data-close]").forEach((btn) => {
      btn.addEventListener("click", () => {
        $(btn.dataset.close).classList.add("hidden");
        if (btn.dataset.close === "enroll-modal") currentEnroll = null;
      });
    });
    document.querySelectorAll(".modal").forEach((m) => {
      m.addEventListener("click", (e) => {
        if (e.target === m) {
          m.classList.add("hidden");
          if (m.id === "enroll-modal") currentEnroll = null;
        }
      });
    });
  }

  // ---------- Başlat ----------
  function attachListeners() {
    $("start-scan-btn").addEventListener("click", handleStartScan);
    $("stop-scan-btn").addEventListener("click", handleStopScan);
    $("manual-scan-btn").addEventListener("click", openManualModal);

    $("att-course-select").addEventListener("change", () => {
      data.activeCourseId = $("att-course-select").value;
      Storage.save(data);
      renderAttendanceList();
    });
    $("att-week-select").addEventListener("change", () => {
      data.activeWeek = getAttWeek();
      Storage.save(data);
      renderAttendanceList();
    });
    $("report-course-select").addEventListener("change", renderReport);

    $("enroll-form").addEventListener("submit", handleEnrollSubmit);
    $("ocr-btn").addEventListener("click", handleOcrClick);
    $("ocr-file-input").addEventListener("change", handleOcrFile);

    $("manual-uid-submit").addEventListener("click", handleManualSubmit);
    $("manual-uid-random").addEventListener("click", randomUid);
    $("manual-uid-input").addEventListener("keydown", (e) => {
      if (e.key === "Enter") handleManualSubmit();
    });

    $("add-course-form").addEventListener("submit", handleAddCourse);
    $("export-btn").addEventListener("click", handleExport);
    $("reset-btn").addEventListener("click", handleReset);
  }

  function showEnvBanner() {
    const banner = $("nfc-banner");
    if (!banner) return;
    if (!Storage.isAvailable()) {
      banner.textContent = "⚠️ localStorage kullanılamıyor. Veriler kalıcı olmayacak. Gizli modu kapatın.";
      banner.className = "banner banner-warn";
      return;
    }
    if (!NFC.isSecure()) {
      banner.textContent = "⚠️ HTTPS olmadan NFC ve kamera çalışmaz. GitHub Pages kullanın.";
      banner.className = "banner banner-warn";
      return;
    }
    if (!NFC.isSupported()) {
      banner.innerHTML = "ℹ️ Bu tarayıcı <strong>Web NFC desteklemiyor</strong>. Gerçek yoklama için Android + Chrome kullanın. Test için <strong>⌨️ Kart olmadan manuel giriş</strong> butonunu deneyin.";
      banner.className = "banner banner-info";
    }
  }

  function init() {
    try {
      console.log("[App] Başlatılıyor…");
      initTabs();
      initModals();
      populateCourseSelects();
      populateWeekSelect();
      renderCourseList();
      renderAttendanceList();
      renderReport();
      attachListeners();
      showEnvBanner();
      setScanStatus("Hazır. Ders ve hafta seçip 'Yoklama Al' butonuna basın.", "");
      setHeader("Hazır");
      console.log("[App] Hazır. Dersler:", data.courses.length);
    } catch (err) {
      console.error("[App] Başlatma hatası:", err);
      document.body.innerHTML =
        '<div style="padding:24px;font-family:sans-serif;max-width:500px;margin:0 auto">' +
        "<h1 style='color:#ef4444'>Uygulama başlatılamadı</h1>" +
        "<p>Hata: <code>" + (err && err.message) + "</code></p>" +
        "<p>Lütfen sayfayı yenileyin. Sorun devam ederse konsolu (F12) kontrol edin.</p>" +
        '<button onclick="location.reload()" style="padding:10px 20px;background:#4f46e5;color:white;border:none;border-radius:8px;font-size:16px;cursor:pointer">Yenile</button>' +
        "</div>";
    }
  }

  if (document.readyState === "loading") {
    document.addEventListener("DOMContentLoaded", init);
  } else {
    init();
  }
})();
