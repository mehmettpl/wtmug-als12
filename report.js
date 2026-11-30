/**
 * 14 haftalık yoklama matrisi.
 */
const Report = (function () {
  function escapeHtml(str) {
    return String(str).replace(/[&<>"']/g, (c) => ({
      "&": "&amp;",
      "<": "&lt;",
      ">": "&gt;",
      '"': "&quot;",
      "'": "&#39;",
    }[c]));
  }

  function render(course, container) {
    if (!course) {
      container.innerHTML = '<p class="empty">Ders seçilmedi.</p>';
      return;
    }
    if (!course.students || course.students.length === 0) {
      container.innerHTML =
        '<p class="empty">Bu derste henüz kayıtlı öğrenci yok.</p>';
      return;
    }

    const weeks = [];
    for (let w = 1; w <= 14; w++) weeks.push(w);

    // Öğrencileri okul numarasına göre sırala (varsa)
    const sorted = course.students.slice().sort((a, b) =>
      String(a.okulNo).localeCompare(String(b.okulNo), "tr", { numeric: true })
    );

    let html = '<table class="report-table"><thead><tr>';
    html += '<th class="sticky-col">Öğrenci</th>';
    weeks.forEach((w) => (html += `<th>H${w}</th>`));
    html += "<th>Toplam</th></tr></thead><tbody>";

    sorted.forEach((s) => {
      const total = weeks.reduce(
        (acc, w) => acc + (s.attendance && s.attendance[w] ? 1 : 0),
        0
      );
      html += "<tr>";
      html += `<td class="sticky-col" title="${escapeHtml(s.adSoyad)}">${escapeHtml(
        s.okulNo
      )} – ${escapeHtml(s.adSoyad)}</td>`;
      weeks.forEach((w) => {
        const ok = s.attendance && s.attendance[w];
        html += `<td class="center">${ok ? "✔" : ""}</td>`;
      });
      html += `<td class="center"><strong>${total}</strong></td>`;
      html += "</tr>";
    });

    html += "</tbody></table>";
    container.innerHTML = html;
  }

  return { render };
})();