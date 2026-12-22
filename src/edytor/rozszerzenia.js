import StarterKit from '@tiptap/starter-kit';
import { TaskList, TaskItem } from '@tiptap/extension-list';
import { TableKit } from '@tiptap/extension-table';
import { Details, DetailsSummary, DetailsContent } from '@tiptap/extension-details';
import { TextStyle, Color } from '@tiptap/extension-text-style';
import Highlight from '@tiptap/extension-highlight';
import TextAlign from '@tiptap/extension-text-align';
import Subscript from '@tiptap/extension-subscript';
import Superscript from '@tiptap/extension-superscript';
import { InlineMath, BlockMath } from '@tiptap/extension-mathematics';
import { Placeholder } from '@tiptap/extensions';
import { Ramka, Obraz, Nagranie, Plik, LinkNotatki, Termin, Kod } from './wezly.js';
import { Szukaj, Tagi, Uchwyt, Przenoszenie } from './dodatki.js';
import { Podpowiedzi } from './podpowiedzi.jsx';
import { okienko } from '../stan.js';

const katexOptions = { throwOnError: false, trust: false, maxSize: 20, maxExpand: 500 };

// Sama treść (schemat): dla importu, eksportu i podglądów.
export const rozszerzeniaTresci = (wzor = {}) => [
  StarterKit.configure({
    codeBlock: false, heading: { levels: [1, 2, 3, 4] },
    link: { openOnClick: false, autolink: true, defaultProtocol: 'https', protocols: ['mailto'], HTMLAttributes: { rel: 'noopener noreferrer nofollow', target: null } },
    dropcursor: { color: 'var(--akcent)', width: 2 },
  }),
  TaskList, TaskItem.configure({ nested: true }),
  TableKit.configure({ table: { resizable: true, cellMinWidth: 60 } }),
  Details.configure({ persist: true }), DetailsSummary, DetailsContent,
  TextStyle, Color, Highlight.configure({ multicolor: true }), Subscript, Superscript,
  TextAlign.configure({ types: ['heading', 'paragraph'] }),
  InlineMath.configure({ katexOptions, onClick: wzor.wTekscie }), BlockMath.configure({ katexOptions, onClick: wzor.blok }),
  Kod, Ramka, Obraz, Nagranie, Plik, LinkNotatki, Termin,
];

export function rozszerzeniaEdytora({ menuBloku }) {
  let edytor = null;
  const edytuj = rodzaj => (node, pos) => {
    if (!edytor?.isEditable) return;
    okienko.value = {
      typ: 'wzor', latex: node.attrs.latex, blok: rodzaj === 'Block',
      zapisz: latex => edytor.chain().setNodeSelection(pos)[latex ? `update${rodzaj}Math` : `delete${rodzaj}Math`](latex ? { latex, pos } : { pos }).focus().run(),
    };
  };
  return {
    podlacz: e => { edytor = e; },
    lista: [
      ...rozszerzeniaTresci({ wTekscie: edytuj('Inline'), blok: edytuj('Block') }),
      Placeholder.configure({
        includeChildren: true, showOnlyCurrent: true,
        placeholder: ({ node, editor }) => {
          if (node.type.name === 'heading') return 'Nagłówek';
          if (node.type.name === 'detailsSummary') return 'Tytuł sekcji';
          return editor.isEmpty ? 'Pisz tutaj. Znak / otwiera listę bloków.' : 'Napisz coś albo wpisz /';
        },
      }),
      Szukaj, Tagi, Przenoszenie, Podpowiedzi, Uchwyt.configure({ menu: menuBloku }),
    ],
  };
}
