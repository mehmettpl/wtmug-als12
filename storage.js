/**
 * localStorage katmanı.
 * Tüm veriler tek anahtar altında JSON olarak tutulur.
 */
const Storage = (function () {
  const KEY = "wtmug_als12_yoklama_v1";

  function genId() {
    return "c_" + Date.now() + "_" + Math.random().toString(36).slice(2, 9);
  }

  function defaults() {
    const courses = [];
    for (let i = 1; i <= 5; i++) {
      courses.push({ id: genId(), name: "Ders " + i, students: [] });
    }
    return {
      version: 1,
      courses: courses,
      activeCourseId: courses[0].id,
      activeWeek: 1,
    };
  }

  function load() {
    try {
      const raw = localStorage.getItem(KEY);
      if (!raw) {
        const d = defaults();
        localStorage.setItem(KEY, JSON.stringify(d));
        return d;
      }
      const data = JSON.parse(raw);
      // Güvenlik: eksik alan varsa varsayılana dön
      if (!Array.isArray(data.courses) || data.courses.length === 0) {
        const d = defaults();
        localStorage.setItem(KEY, JSON.stringify(d));
        return d;
      }
      // Her öğrencide attendance nesnesi var mı?
      data.courses.forEach((c) => {
        if (!Array.isArray(c.students)) c.students = [];
        c.students.forEach((s) => {
          if (!s.attendance || typeof s.attendance !== "object") {
            s.attendance = {};
            for (let w = 1; w <= 14; w++) s.attendance[w] = false;
          }
        });
      });
      return data;
    } catch (e) {
      console.error("Storage.load hatası:", e);
      return defaults();
    }
  }

  function save(data) {
    try {
      localStorage.setItem(KEY, JSON.stringify(data));
      return true;
    } catch (e) {
      console.error("Storage.save hatası:", e);
      alert("Veriler kaydedilemedi! Depolama alanı dolu olabilir.");
      return false;
    }
  }

  function reset() {
    localStorage.removeItem(KEY);
    return load();
  }

  return { load, save, reset, genId, defaults, KEY };
})();