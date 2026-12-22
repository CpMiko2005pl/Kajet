const K = window.kajet;
const pole = document.getElementById('tekst');
const blad = document.getElementById('blad');

if (K.platforma === 'darwin') document.getElementById('skroty').textContent = '⌘ Enter zapisuje, Esc chowa';

let trwa = false;
async function zapisz() {
  if (trwa || !pole.value.trim()) return;
  trwa = true;
  try {
    await K.szybka.zapisz(pole.value);
    pole.value = '';
    blad.textContent = '';
  } catch (e) {
    blad.textContent = e.message;
  } finally {
    trwa = false;
  }
}

addEventListener('keydown', (e) => {
  if (e.key === 'Escape') K.szybka.zamknij();
  else if (e.key === 'Enter' && (e.ctrlKey || e.metaKey)) {
    e.preventDefault();
    zapisz();
  }
});
addEventListener('focus', () => pole.focus());
