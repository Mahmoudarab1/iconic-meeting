/* =========================================================
   تصدير CSV بيفتح في Excel على طول
   (بنحط BOM في الأول عشان العربي يظهر صح)
   ========================================================= */
const BOM = '\uFEFF';

// بنحول صفوف مصفوفات لنص CSV، وكل خانة بين علامتي تنصيص
function toCsv(headers, rows) {
  const line = cells => cells
    .map(cell => '"' + String(cell == null ? '' : cell).replace(/"/g, '""') + '"')
    .join(',');

  return BOM + [headers, ...rows].map(line).join('\r\n');
}

// التاريخ والوقت بصيغة مقروءة في الإكسل
function stamp(iso) {
  if (!iso) return '';
  const d = new Date(iso);
  const p = n => String(n).padStart(2, '0');
  return d.getFullYear() + '-' + p(d.getMonth() + 1) + '-' + p(d.getDate()) +
    ' ' + p(d.getHours()) + ':' + p(d.getMinutes());
}

module.exports = { toCsv, stamp };
