// Fiches des cartes (outils/pages_seo.py) : la carte, posée sur la nébuleuse, s'incline sous le doigt ou la souris,
// avec un reflet qui suit. Sans JavaScript, elle reste penchée en relief, immobile.
(function () {
  var r = document.querySelector('.neb2 .rel');
  if (!r || (window.matchMedia && matchMedia('(prefers-reduced-motion: reduce)').matches)) return;
  var box = r.parentNode;
  function mv(e) {
    var b = box.getBoundingClientRect();
    var x = Math.min(1, Math.max(0, (e.clientX - b.left) / b.width)), y = Math.min(1, Math.max(0, (e.clientY - b.top) / b.height));
    r.style.transform = 'perspective(800px) rotateY(' + ((x - .5) * 24).toFixed(1) + 'deg) rotateX(' + ((.5 - y) * 20).toFixed(1) + 'deg)';
    r.style.setProperty('--mx', (x * 100).toFixed(0) + '%');
    r.style.setProperty('--my', (y * 100).toFixed(0) + '%');
    r.classList.add('on');
  }
  function fin() { r.style.transform = ''; r.classList.remove('on'); }
  box.addEventListener('pointermove', mv);
  box.addEventListener('pointerdown', mv);
  box.addEventListener('pointerleave', fin);
  box.addEventListener('pointerup', function (e) { if (e.pointerType !== 'mouse') fin(); });
})();
