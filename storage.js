const Storage = (() => {
  const K = {
    LESSONS: "nfc_lessons",
    STUDENTS: "nfc_students",
    ATT: "nfc_attendance",
  };

  const read = (key, def) => {
    try { return JSON.parse(localStorage.getItem(key)) ?? def; }
    catch { return def; }
  };
  const write = (key, val) => localStorage.setItem(key, JSON.stringify(val));

  const uid = () => "id_" + Math.random().toString(36).slice(2, 10) + Date.now().toString(36);

  // ---- Init ----
  function init() {
    let lessons = read(K.LESSONS, null);
    if (!lessons || !lessons.length) {
      lessons = [1,2,3,4,5].map(i => ({ id: uid(), name: "Ders " + i, students: [] }));
      write(K.LESSONS, lessons);
    }
    if (!read(K.STUDENTS, null)) write(K.STUDENTS, {});
    if (!read(K.ATT, null)) write(K.ATT, {});
  }

  // ---- Lessons ----
  const getLessons = () => read(K.LESSONS, []);
  const saveLessons = (ls) => write(K.LESSONS, ls);

  function addLesson(name) {
    const ls = getLessons();
    ls.push({ id: uid(), name: name.trim(), students: [] });
    saveLessons(ls);
    return ls;
  }
  function updateLessonName(id, name) {
    const ls = getLessons();
    const l = ls.find(x => x.id === id);
    if (l) l.name = name;
    saveLessons(ls);
  }
  function deleteLesson(id) {
    saveLessons(getLessons().filter(l => l.id !== id));
    const att = read(K.ATT, {});
    delete att[id];
    write(K.ATT, att);
  }
  function getLesson(id) { return getLessons().find(l => l.id === id); }

  // ---- Students ----
  const getStudents = () => read(K.STUDENTS, {});
  const saveStudents = (s) => write(K.STUDENTS, s);

  function findByUid(uidVal) {
    const students = getStudents();
    return Object.values(students).find(s => s.uid === uidVal) || null;
  }
  function addStudent({ uid: uidVal, schoolNo, firstName, lastName }) {
    const students = getStudents();
    const id = uid();
    students[id] = { id, uid: uidVal, schoolNo, firstName, lastName };
    saveStudents(students);
    return students[id];
  }

  // ---- Enrollment ----
  function enrollStudent(lessonId, studentId, currentWeek) {
    const ls = getLessons();
    const l = ls.find(x => x.id === lessonId);
    if (!l) return;
    if (!l.students.includes(studentId)) l.students.push(studentId);
    saveLessons(ls);

    const att = read(K.ATT, {});
    if (!att[lessonId]) att[lessonId] = {};
    const map = {};
    for (let w = 1; w <= 14; w++) map[String(w)] = (w === currentWeek);
    att[lessonId][studentId] = map;
    write(K.ATT, att);
  }

  // ---- Attendance ----
  function markPresent(lessonId, studentId, week) {
    const att = read(K.ATT, {});
    if (!att[lessonId]) att[lessonId] = {};
    if (!att[lessonId][studentId]) {
      const map = {};
      for (let w = 1; w <= 14; w++) map[String(w)] = (w === week);
      att[lessonId][studentId] = map;
    } else {
      att[lessonId][studentId][String(week)] = true;
    }
    write(K.ATT, att);
  }

  const getAttendance = (lessonId) => read(K.ATT, {})[lessonId] || {};
  const getAllAttendance = () => read(K.ATT, {});

  // ---- Backup ----
  function exportAll() {
    return {
      lessons: getLessons(),
      students: getStudents(),
      attendance: getAllAttendance(),
    };
  }
  function importAll(data) {
    if (data.lessons) saveLessons(data.lessons);
    if (data.students) saveStudents(data.students);
    if (data.attendance) write(K.ATT, data.attendance);
  }
  function resetAll() {
    localStorage.removeItem(K.LESSONS);
    localStorage.removeItem(K.STUDENTS);
    localStorage.removeItem(K.ATT);
    init();
  }

  return {
    init, uid,
    getLessons, addLesson, updateLessonName, deleteLesson, getLesson,
    getStudents, findByUid, addStudent,
    enrollStudent, markPresent, getAttendance,
    exportAll, importAll, resetAll,
  };
})();
