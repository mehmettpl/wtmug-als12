(function () {
  "use strict";

  // ---------- Durum ----------
  let data = Storage.load();
  let currentEnroll = null; // { uid, courseId, week }
  let lastUid = "";
  let lastUidTime = 0;

  // ---------- Yardımcılar ----------
  function $(id) { return document.getElementById(id); }

  function escapeHtml(str) {
    return String(str).replace(/[&<>"']/g, (c) => ({
      "&": "&amp;",
      "<": "&lt;",
      ">": "&gt;",
      '"': "&quot;",
      "'": "&#39;",
    }[c]));
  }

  function setScanStatus(msg, type) {
    const el = $("scan-status");
    el.textContent = msg;
    el.className = "status " + (type || "");
  }

  function vibrate(ms) {
    try { if (navigator.vibrate) navigator.vibrate(ms); } catch (e) {}
  }

  // ---------- Sekmeler ----------
  function initTabs() {
    document.querySelectorAll(".tab-btn").forEach((btn) => {
      btn.addEventListener("click", () => {
        document.querySelectorAll(".tab-btn").forEach((b) => b.classList.remove("active"));
        document.querySelectorAll(".tab-panel").forEach((p) => p.classList.remove("active"));
        btn.classList.add("active");
        const panel = $("tab-" + btn.dataset.tab);
        if (panel) panel.classList.add("active");
        if (btn.dataset.tab === "report") renderReport();
      });
    });
  }

  // ---------- Seçimleri doldur ----------
  function populateCourseSelects() {
    ["att-course-select", "report-course-select"].forEach((id) => {
      const sel = $(id);
      if (!sel) return;
      const prev = sel.value;
      sel.innerHTML = "";
      data.courses.forEach((c) => {
        const opt = document.createElement("option");
        opt.value = c.id;
        opt.textContent = c.name;
        sel.appendChild(opt);
      });
      // Önceki seçim geçerliyse koru, yoksa activeCourseId, yoksa ilk ders
      if (prev && data.courses.some((c) => c.id === prev)) {
        sel.value = prev;
      } else if (
        data.activeCourseId &&
        data.courses.some((c) => c.id === data.activeCourseId)
      ) {
        sel.value = data.activeCourseId;
      }
    });
  }

  function populateWeekSelect() {
    const sel = $("att-week-select");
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
    const id = $("att-course-select").value;
    return data.courses.find((c) => c.id === id);
  }
  function getAttWeek() {
    return parseInt($("att-week-select").value, 10) || 1;
  }

  function renderAttendanceList() {
    const course = getAttCourse();
    const week = getAttWeek();
    const list = $("attendance-list");
    if (!course) { list.innerHTML = ""; return; }

    const present = course.students.filter(
      (s) => s.attendance && s.attendance[week]
    );
    if (present.length === 0) {
      list.innerHTML = '<li class="empty">Bu hafta henüz kimse yoklamada değil.</li>';
      return;
    }
    list.innerHTML = present
      .map(
        (s) =>
          `<li>✅ <strong>${escapeHtml(s.okulNo)}</strong> – ${escapeHtml(s.adSoyad)}</li>`
      )
      .join("");
  }

  // ---------- NFC akışı ----------
  async function handleStartScan() {
    const course = getAttCourse();
    if (!course) {
      setScanStatus("Önce bir ders seçin.", "error");
      return;
    }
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
    }
  }

  function handleStopScan() {
    NFC.stop();
    $("start-scan-btn").classList.remove("hidden");
    $("stop-scan-btn").classList.add("hidden");
    setScanStatus("Tarama durduruldu.", "");
  }

  function handleUid(rawUid, courseId, week) {
    const uid = rawUid.toUpperCase().trim();

    // Debounce: aynı kartı 2 sn içinde ikinci kez okutmayı yok say
    const now = Date.now();
    if (uid === lastUid && now - lastUidTime < 2000) return;
    lastUid = uid;
    lastUidTime = now;

    // Güncel veriyi çek
    data = Storage.load();
    const course = data.courses.find((c) => c.id === courseId);
    if (!course) return;

    // Modal zaten açıksa yeni kartla ezme
    if (!$("enroll-modal").classList.contains("hidden")) {
      setScanStatus(
        "⚠️ Kayıt formu açık. Önce mevcut formu tamamlayın veya iptal edin.",
        "warn"
      );
      return;
    }

    const student = course.students.find(
      (s) => (s.uid || "").toUpperCase() === uid
    );

    if (student) {
      if (student.attendance[week]) {
        setScanStatus(
          `⚠️ ${student.adSoyad} bu hafta zaten yoklamada.`,
          "warn"
        );
        return;
      }
      student.attendance[week] = true;
      Storage.save(data);
      setScanStatus(
        `✅ ${student.okulNo} – ${student.adSoyad} "Geldi" işaretlendi.`,
        "ok"
      );
      renderAttendanceList();
      vibrate(120);
    } else {
      setScanStatus(`🆕 Yeni kart: ${uid} – kayıt formu açılıyor…`, "warn");
      openEnrollModal(uid, courseId, week);
    }
  }

  // ---------- Kimlik Tanıtma ----------
  function openEnrollModal(uid, courseId, week) {
    currentEnroll = { uid, courseId, week };
    $("enroll-uid").value = uid;
    $("enroll-okulno").value = "";
    $("enroll-adsoyad").value = "";
    $("ocr-status").textContent = "";
    $("ocr-status").className = "status";
    $("enroll-modal").classList.remove("hidden");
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
      alert("Okul No ve Ad Soyad zorunludur.");
      return;
    }

    data = Storage.load();
    const course = data.courses.find((c) => c.id === courseId);
    if (!course) { closeEnrollModal(); return; }

    // Aynı UID kontrolü
    if (course.students.some((s) => (s.uid || "").toUpperCase() === uid)) {
      alert("Bu kart bu derste zaten kayıtlı.");
      closeEnrollModal();
      return;
    }

    // Aynı okul no kontrolü (uyarı)
    if (course.students.some((s) => s.okulNo === okulNo)) {
      if (!confirm("Bu okul numarası zaten kayıtlı. Yine de eklemek istiyor musunuz?")) {
        return;
      }
    }

    // 14 haftalık kayıt: yalnızca bulunduğumuz hafta "Geldi"
    const attendance = {};
    for (let w = 1; w <= 14; w++) attendance[w] = w === week;

    course.students.push({ uid, okulNo, adSoyad, attendance });
    Storage.save(data);

    closeEnrollModal();
    setScanStatus(
      `✅ Yeni öğrenci "${adSoyad}" kaydedildi ve bu hafta "Geldi" işaretlendi.`,
      "ok"
    );
    renderAttendanceList();
    vibrate(150);
  }

  // ---------- OCR ----------
  function handleOcrClick() {
    $("ocr-file-input").click();
  }

  async function handleOcrFile(e) {
    const file = e.target.files && e.target.files[0];
    if (!file) return;
    const statusEl = $("ocr-status");
    try {
      statusEl.textContent = "OCR başlatılıyor…";
      statusEl.className = "status warn";

      const text = await OCR.recognize(file, (msg) => {
        statusEl.textContent = msg;
      });
      const parsed = OCR.parse(text);

      if (parsed.okulNo) $("enroll-okulno").value = parsed.okulNo;
      if (parsed.adSoyad) $("enroll-adsoyad").value = parsed.adSoyad;

      if (parsed.okulNo || parsed.adSoyad) {
        statusEl.textContent = "✓ OCR tamamlandı. Lütfen bilgileri kontrol edin.";
        statusEl.className = "status ok";
      } else {
        statusEl.textContent =
          "Metin bulundu ama ayrıştırılamadı. Lütfen bilgileri elle girin.";
        statusEl.className = "status warn";
        console.log("OCR ham metin:\n", parsed.rawText);
      }
    } catch (err) {
      console.error("OCR hatası:", err);
      statusEl.textContent = "OCR hatası: " + err.message;
      statusEl.className = "status error";
    } finally {
      e.target.value = ""; // aynı dosya tekrar seçilebilsin
    }
  }

  // ---------- Ayarlar / Dersler ----------
  function renderCourseList() {
    const list = $("course-list");
    list.innerHTML = "";
    data.courses.forEach((c) => {
      const li = document.createElement("li");
      li.className = "course-item";
      li.innerHTML = `
        <span class="course-name">${escapeHtml(c.name)}</span>
        <span class="course-count">${c.students.length} öğr.</span>
        <span class="course-actions">
          <button type="button" class="btn-icon rename" data-id="${c.id}" title="Yeniden Adlandır">✏️</button>
          <button type="button" class="btn-icon delete" data-id="${c.id}" title="Sil">🗑️</button>
        </span>`;
      list.appendChild(li);
    });
    list.querySelectorAll(".rename").forEach((b) =>
      b.addEventListener("click", () => renameCourse(b.dataset.id))
    );
    list.querySelectorAll(".delete").forEach((b) =>
      b.addEventListener("click", () => deleteCourse(b.dataset.id))
    );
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
    }
  }

  function deleteCourse(id) {
    const c = data.courses.find((x) => x.id === id);
    if (!c) return;
    if (!confirm(`"${c.name}" silinecek. Tüm yoklama verileri de silinir. Emin misiniz?`)) return;
    data.courses = data.courses.filter((x) => x.id !== id);
    if (data.activeCourseId === id) {
      data.activeCourseId = data.courses[0] ? data.courses[0].id : null;
    }
    Storage.save(data);
    populateCourseSelects();
    renderCourseList();
    renderAttendanceList();
    renderReport();
  }

  function handleAddCourse(e) {
    e.preventDefault();
    const name = $("new-course-name").value.trim();
    if (!name) return;
    data.courses.push({ id: Storage.genId(), name: name, students: [] });
    Storage.save(data);
    $("new-course-name").value = "";
    populateCourseSelects();
    renderCourseList();
  }

  // ---------- Rapor ----------
  function renderReport() {
    const id = $("report-course-select").value;
    const course = data.courses.find((c) => c.id === id);
    Report.render(course, $("report-area"));
  }

  // ---------- Export / Reset ----------
  function handleExport() {
    const blob = new Blob([JSON.stringify(data, null, 2)], {
      type: "application/json",
    });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download =
      "yoklama-yedek-" + new Date().toISOString().slice(0, 10) + ".json";
    document.body.appendChild(a);
    a.click();
    a.remove();
    URL.revokeObjectURL(url);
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
  }

  // ---------- Başlat ----------
  function init() {
    initTabs();
    populateCourseSelects();
    populateWeekSelect();
    renderCourseList();
    renderAttendanceList();
    renderReport();

    // Olay dinleyicileri
    $("start-scan-btn").addEventListener("click", handleStartScan);
    $("stop-scan-btn").addEventListener("click", handleStopScan);

    $("att-course-select").addEventListener("change", () => {
      data = Storage.load();
      data.activeCourseId = $("att-course-select").value;
      Storage.save(data);
      renderAttendanceList();
    });

    $("att-week-select").addEventListener("change", () => {
      data = Storage.load();
      data.activeWeek = getAttWeek();
      Storage.save(data);
      renderAttendanceList();
    });

    $("report-course-select").addEventListener("change", renderReport);

    $("enroll-form").addEventListener("submit", handleEnrollSubmit);
    $("enroll-cancel").addEventListener("click", closeEnrollModal);
    $("ocr-btn").addEventListener("click", handleOcrClick);
    $("ocr-file-input").addEventListener("change", handleOcrFile);

    $("add-course-form").addEventListener("submit", handleAddCourse);
    $("export-btn").addEventListener("click", handleExport);
    $("reset-btn").addEventListener("click", handleReset);

    // Başlangıç uyarıları
    if (
      location.protocol !== "https:" &&
      location.hostname !== "localhost" &&
      location.hostname !== "127.0.0.1"
    ) {
      setScanStatus(
        "⚠️ Uygulama HTTPS üzerinden açılmalı (NFC + Kamera için zorunlu).",
        "error"
      );
    } else if (!NFC.isSupported()) {
      setScanStatus(
        "ℹ️ Bu tarayıcı Web NFC desteklemiyor. Android + Chrome kullanın.",
        "warn"
      );
    } else {
      setScanStatus("Hazır. Bir ders ve hafta seçip 'Yoklama Al' butonuna basın.", "");
    }
  }

  if (document.readyState === "loading") {
    document.addEventListener("DOMContentLoaded", init);
  } else {
    init();
  }
})();