/** Tekst z okienka szybkiej notatki → { tytul, doc }. Pierwsza linia to tytuł, „- [ ]” zadania, „- ” punkty. */
export function notatkaZTekstu(tekst) {
  const linie = String(tekst ?? '').replace(/\r\n?/g, '\n').split('\n');
  while (linie.length && !linie[0].trim()) linie.shift();
  const tytul = (linie.shift() ?? '').replace(/^\s*(#+|-\s\[[ xX]\]|[-*])\s+/, '').trim();

  const akapit = (t) => (t ? { type: 'paragraph', content: [{ type: 'text', text: t }] } : { type: 'paragraph' });
  const content = [];
  const doListy = (typ, element) => {
    if (content.at(-1)?.type !== typ) content.push({ type: typ, content: [] });
    content.at(-1).content.push(element);
  };

  for (const surowa of linie) {
    const linia = surowa.trim();
    const zadanie = linia.match(/^(?:[-*]\s+)?\[([ xX]?)\]\s+(.*)$/);
    const punkt = linia.match(/^[-*•]\s+(.*)$/);
    if (zadanie) {
      doListy('taskList', { type: 'taskItem', attrs: { checked: /x/i.test(zadanie[1]) }, content: [akapit(zadanie[2])] });
    } else if (punkt) {
      doListy('bulletList', { type: 'listItem', content: [akapit(punkt[1])] });
    } else if (linia) {
      content.push(akapit(linia));
    }
  }
  return { tytul, doc: { type: 'doc', content: content.length ? content : [{ type: 'paragraph' }] } };
}
