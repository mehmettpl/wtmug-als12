const Storage = (function () {
  const KEY = "wtmug_als12_yoklama_v1";

  function genId() {
    return "c_" + Date.now() + "_" + Math.random().toString(36).slice(2, 9);
  }

  function isAvailable() {
    try {
      const t = "__t__";
      localStorage.setItem(t, t);
      localStorage.removeItem(t);
      return true;
    } catch (e) {
      return false;
    }
  }

  function defaults() {
    const courses = [];
    for (let i = 1; i <= 5; i++) {
      courses.push({ id: genId(), name: "Ders " + i, students: [] });
    }
    return {
      version: 2,
      courses: courses,
      activeCourseId: courses[0].id,
      activeWeek: 1,
    };
  }

  function normalize(data) {
    if (!data || typeof data !== "object") return defaults();
    if (!Array.isArray(data.courses) || data.courses.length === 0) {
      return defaults();
    }
    data.courses.forEach((c) => {
      if (!Array.isArray(c.students)) c.students = [];
      c.students.forEach((s) => {
        if (!s.attendance || typeof s.attendance !== "object") {
          s.attendance = {};
          for (let w = 1; w <= 14; w++) s.attendance[w] = false;
        }
        // Eski kayıtlarda eksik haftalar
        for (let w = 1; w <= 14; w++) {
          if (typeof s.attendance[w] !== "boolean") s.attendance[w] = false;
        }
      });
    });
    if (!data.courses.some((c) => c.id === data.activeCourseId)) {
      data.activeCourseId = data.courses[0].id;
    }
    if (
      !Number.isInteger(data.activeWeek) ||
      data.activeWeek < 1 ||
      data.activeWeek > 14
    ) {
      data.activeWeek = 1;
    }
    return data;
  }

  function load() {
    if (!isAvailable()) {
      console.warn("localStorage kullanılamıyor — veriler kalıcı değil.");
      return defaults();
    }
    try {
      const raw = localStorage.getItem(KEY);
      if (!raw) {
        const d = defaults();
        localStorage.setItem(KEY, JSON.stringify(d));
        return d;
      }
      return normalize(JSON.parse(raw));
    } catch (e) {
      console.error("Storage.load hatası:", e);
      return defaults();
    }
  }

  function save(data) {
    if (!isAvailable()) {
      showToastSafe("Depolama kullanılamıyor", "error");
      return false;
    }
    try {
      localStorage.setItem(KEY, JSON.stringify(data));
      return true;
    } catch (e) {
      console.error("Storage.save hatası:", e);
      showToastSafe("Kaydetme başarısız: " + e.message, "error");
      return false;
    }
  }

  function reset() {
    if (isAvailable()) {
      try { localStorage.removeItem(KEY); } catch (e) {}
    }
    const d = defaults();
    save(d);
    return d;
  }

  // Toast varsa kullan (app.js yüklendiğinde tanımlı olur)
  function showToastSafe(msg, type) {
    if (window.showToast) window.showToast(msg, type);
    else console.warn(msg);
  }

  return { load, save, reset, genId, defaults, isAvailable, KEY };
})();
