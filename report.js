const Report = (function () {
  function escapeHtml(str) {
    return String(str).replace(/[&<>"']/g, (c) =>
      ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c])
    );
  }

  function render(course, container, summaryEl) {
    if (!course) {
      container.innerHTML = '<div class="empty-state"><div class="icon">📊</div><p>Ders seçilmedi.</p></div>';
      if (summaryEl) summaryEl.innerHTML = "";
      return;
    }
    if (!course.students || course.students.length === 0) {
      container.innerHTML = '<div class="empty-state"><div class="icon">👥</div><p>Bu derste henüz kayıtlı öğrenci yok. Yoklama alarak öğrenci ekleyin.</p></div>';
      if (summaryEl) {
        summaryEl.innerHTML = `
          <div class="stat"><div class="label">Öğrenci</div><div class="value">0</div></div>
          <div class="stat"><div class="label">Hafta</div><div class="value">14</div></div>
          <div class="stat"><div class="label">Toplam Katılım</div><div class="value">0</div></div>
        `;
      }
      return;
    }

    const weeks = [];
    for (let w = 1; w <= 14; w++) weeks.push(w);

    const sorted = course.students.slice().sort((a, b) =>
      String(a.okulNo).localeCompare(String(b.okulNo), "tr", { numeric: true })
    );

    let totalAll = 0;
    let html = '<table class="report-table"><thead><tr>';
    html += '<th class="sticky-col">Öğrenci</th>';
    weeks.forEach((w) => (html += `<th>H${w}</th>`));
    html += "<th>Toplam</th></tr></thead><tbody>";

    sorted.forEach((s) => {
      const total = weeks.reduce((acc, w) => acc + (s.attendance && s.attendance[w] ? 1 : 0), 0);
      totalAll += total;
      html += "<tr>";
      html += `<td class="sticky-col" title="${escapeHtml(s.adSoyad)}">${escapeHtml(s.okulNo)} – ${escapeHtml(s.adSoyad)}</td>`;
      weeks.forEach((w) => {
        const ok = s.attendance && s.attendance[w];
        html += `<td class="center">${ok ? '<span class="check">✔</span>' : ""}</td>`;
      });
      html += `<td class="center total-cell">${total}</td>`;
      html += "</tr>";
    });

    html += "</tbody></table>";
    container.innerHTML = html;

    if (summaryEl) {
      summaryEl.innerHTML = `
        <div class="stat"><div class="label">Öğrenci</div><div class="value">${course.students.length}</div></div>
        <div class="stat"><div class="label">Hafta</div><div class="value">14</div></div>
        <div class="stat"><div class="label">Toplam Katılım</div><div class="value">${totalAll}</div></div>
      `;
    }
  }

  return { render };
})();
