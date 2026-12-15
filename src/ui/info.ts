import type { Category } from '../engine/categories';
import { COLUMN_SPORTS } from '../engine/levels';
import { sportById } from '../data/sports';
import { byId, clear, el, trapFocus } from './dom';

const GROUP_LABEL: Record<Category['group'], string> = {
  region: 'Region — any of these countries counts',
  country: 'Country',
  sport: 'Sport',
  era: 'Year of birth',
  letter: 'Family name',
  reach: 'How widely they are known',
  origin: 'Where they come from',
  name: 'Their name',
  build: 'How tall they stand',
  blend: 'Two things at once — both must be true',
  role: 'Where they play',
  cluster: 'A group of countries — any of them counts',
  giants: 'A different club for each sport',
  prize: 'A different honour for each sport',
  winners: 'Both must be true — a different question for each sport',
  'club-era': 'Both must be true — a different question for each sport',
  'club-prize': 'Both must be true — a different question for each sport',
  switched: 'Both clubs — a different pair for each sport',
};

/**
 * Explains a heading. Regions are the reason this exists: "Southern Europe"
 * silently means Spain and Portugal too, and a player has no way to know that
 * before spending a guess on it.
 */
export class InfoSheet {
  private readonly scrim = byId<HTMLDivElement>('scrim');
  private readonly sheet = byId<HTMLDivElement>('info');
  private readonly title = byId<HTMLHeadingElement>('info-title');
  private readonly kind = byId<HTMLParagraphElement>('info-kind');
  private readonly body = byId<HTMLParagraphElement>('info-body');
  private readonly closeButton = byId<HTMLButtonElement>('info-close');

  private release: (() => void) | null = null;
  private returnFocusTo: HTMLElement | null = null;

  constructor() {
    this.closeButton.addEventListener('click', () => this.close());
    document.addEventListener('keydown', (event) => {
      if (event.key === 'Escape' && this.isOpen) {
        event.preventDefault();
        this.close();
      }
    });
  }

  get isOpen(): boolean {
    return !this.sheet.hidden;
  }

  open(category: Category): void {
    this.returnFocusTo = document.activeElement as HTMLElement | null;

    this.title.textContent = category.label;
    this.kind.textContent = GROUP_LABEL[category.group];
    clear(this.body);
    if (category.ask) {
      for (const id of COLUMN_SPORTS) {
        const line = el('span', { className: 'info-ask' });
        line.dataset.sport = id;
        line.append(el('b', { text: sportById(id).label }), category.ask[id].hint);
        this.body.append(line);
      }
    } else {
      this.body.textContent = category.hint;
    }

    this.scrim.hidden = false;
    this.sheet.hidden = false;
    this.release = trapFocus(this.sheet);
    this.closeButton.focus();
  }

  close(): void {
    if (!this.isOpen) return;
    this.sheet.hidden = true;
    this.scrim.hidden = true;
    this.release?.();
    this.release = null;
    this.returnFocusTo?.focus?.();
    this.returnFocusTo = null;
  }
}
