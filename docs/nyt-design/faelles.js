// Fælles adfærd i prøverne: vend kort, ape index og kort over haller
const q = s => document.querySelector(s);
const vend = q('[data-vend]');
if (vend) {
  const for_ = q('.kort .for'), bag = q('.kort .bag'), to = q('.svar .to');
  const saet = aaben => { for_.hidden = aaben; bag.hidden = !aaben; vend.hidden = aaben; to.hidden = !aaben; };
  vend.addEventListener('click', () => { saet(true); q('.svar .ja').focus({ preventScroll: true }); });
  document.querySelectorAll('[data-nyt]').forEach(b => b.addEventListener('click', () => saet(false)));
}
document.querySelectorAll('[data-ape]').forEach(f => f.addEventListener('input', () => {
  const t = n => parseFloat(f.elements[n].value.replace(',', '.')), d = t('r') - t('h');
  f.querySelector('output').textContent = Number.isFinite(d) ? `${d > 0 ? '+' : ''}${String(Math.round(d * 10) / 10).replace('.', ',').replace('-', '−')} cm` : 'Skriv to tal';
}));
const el = q('#kort');
if (el && window.L) {
  const H = JSON.parse(q('#haller').textContent);
  const m = L.map(el, { scrollWheelZoom: false });
  L.tileLayer('https://tile.openstreetmap.org/{z}/{x}/{y}.png', { maxZoom: 19, attribution: '© <a href="https://www.openstreetmap.org/copyright">OpenStreetMap-bidragydere</a>' }).addTo(m);
  const g = L.featureGroup(H.map(([n, a, b, t]) => L.marker([a, b], { title: n, alt: n, icon: L.divIcon({ className: 'nl nl-' + t, iconSize: [26, 26] }) }).bindPopup(document.createTextNode(n).textContent.replace(/</g, '&lt;')))).addTo(m);
  m.fitBounds(g.getBounds(), { padding: [30, 30] });
}
