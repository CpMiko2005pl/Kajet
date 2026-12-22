/** Błąd z komunikatem, który można pokazać człowiekowi. */
export class BladKajet extends Error {}

const SYSTEMOWE = {
  ENOSPC: 'Na dysku skończyło się miejsce.',
  EACCES: 'Brak dostępu do pliku lub folderu.',
  EPERM: 'System nie pozwolił zapisać pliku. Może używa go inny program.',
  EBUSY: 'Plik jest teraz używany przez inny program.',
  EROFS: 'Ten dysk jest tylko do odczytu.',
  ENOENT: 'Nie znaleziono pliku.',
  EMFILE: 'Otwartych jest zbyt wiele plików naraz. Spróbuj ponownie.',
};

export function komunikat(blad) {
  if (blad instanceof BladKajet) return blad.message;
  return SYSTEMOWE[blad?.code] ?? 'Coś poszło nie tak. Spróbuj jeszcze raz.';
}
