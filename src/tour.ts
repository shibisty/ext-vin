// A short guided tour of the window: a dimmed overlay with a "hole" around one part of the UI and a card next to it.
// Keyboard: → / Enter next, ← back, Esc leave; Tab stays inside the card. Steps whose target is missing or hidden
// are skipped. Texts are Russian source strings passed through `tr` like the rest of the UI.

export interface TourStep {
  /** CSS selector of the part to highlight */
  target: string;
  title: string;
  text: string;
  /** Prepare the UI before the step is shown (switch a tab, fill an example…) */
  before?: () => void | Promise<void>;
}

export interface TourOptions {
  tr: (s: string) => string;
  /** No transitions when reduced motion is on */
  reduceMotion?: () => boolean;
  onEnd?: (completed: boolean) => void;
}

const visible = (el: Element | null): el is HTMLElement => {
  if (!el || !(el instanceof HTMLElement) || el.closest('[hidden]')) return false;
  for (let n: HTMLElement | null = el; n; n = n.parentElement) if (getComputedStyle(n).display === 'none') return false;
  return true;
};

/** Indices of the steps that can be shown right now; a step with `before` counts, since it may reveal its target */
export function visibleSteps(steps: TourStep[], doc: Document = document): number[] {
  return steps.map((s, i) => (s.before || visible(doc.querySelector(s.target)) ? i : -1)).filter(i => i >= 0);
}

let active: { stop: (completed: boolean) => void } | null = null;
export const tourRunning = (): boolean => active !== null;

export function startTour(steps: TourStep[], o: TourOptions): void {
  if (active) active.stop(false);
  const doc = document;
  const prevFocus = doc.activeElement as HTMLElement | null;
  const layer = doc.createElement('div');
  layer.className = 'tour-layer';
  if (o.reduceMotion?.()) layer.classList.add('tour-still');
  const hole = doc.createElement('div');
  hole.className = 'tour-hole';
  const card = doc.createElement('div');
  card.className = 'tour-card';
  card.setAttribute('role', 'dialog');
  card.setAttribute('aria-modal', 'true');
  card.setAttribute('aria-labelledby', 'tourTitle');
  card.setAttribute('aria-describedby', 'tourText');
  const count = doc.createElement('p'); count.className = 'tour-count';
  const title = doc.createElement('h2'); title.id = 'tourTitle';
  const text = doc.createElement('p'); text.id = 'tourText';
  const nav = doc.createElement('div'); nav.className = 'tour-nav';
  const mk = (label: string, cls: string) => { const b = doc.createElement('button'); b.type = 'button'; b.className = cls; b.textContent = o.tr(label); return b; };
  const skip = mk('Пропустить тур', 'link tour-skip');
  const back = mk('Назад', 'sec');
  const next = mk('Далее', '');
  nav.append(skip, back, next);
  card.append(count, title, text, nav);
  layer.append(hole, card);
  doc.body.append(layer);

  let pos = 0;
  let order: number[] = [];

  async function show(p: number): Promise<void> {
    const wanted = order[p];
    const prep = steps[wanted].before;
    if (prep) await prep();
    if (!active) return;                                 // left while the step was being prepared
    order = visibleSteps(steps);                         // a step's preparation may reveal or hide parts
    let idx = order.indexOf(wanted);
    if (idx < 0) idx = order.findIndex(i => i > wanted); // the step became hidden: take the next visible one
    if (idx < 0) { stop(true); return; }
    if (!visible(doc.querySelector(steps[order[idx]].target))) {   // prepared, but its part is still not there
      order.splice(idx, 1);
      if (idx >= order.length) { stop(true); return; }
      return show(idx);
    }
    pos = idx;
    const step = steps[order[pos]];
    const target = doc.querySelector(step.target) as HTMLElement;
    target.scrollIntoView({ block: 'nearest', behavior: 'auto' });
    count.textContent = `${pos + 1} / ${order.length}`;
    title.textContent = o.tr(step.title);
    text.textContent = o.tr(step.text);
    back.disabled = pos === 0;
    next.textContent = o.tr(pos === order.length - 1 ? 'Готово' : 'Далее');
    place(target);
    next.focus();
  }

  function place(target: HTMLElement): void {
    const r = target.getBoundingClientRect();
    const pad = 4;
    Object.assign(hole.style, { left: `${r.left - pad}px`, top: `${r.top - pad}px`, width: `${r.width + pad * 2}px`, height: `${r.height + pad * 2}px` });
    const vw = doc.documentElement.clientWidth, vh = doc.documentElement.clientHeight;
    const cw = Math.min(340, vw - 16);
    card.style.width = `${cw}px`;
    card.style.left = `${Math.max(8, Math.min(r.left, vw - cw - 8))}px`;
    const ch = card.offsetHeight || 150;
    // below the part if it fits, otherwise above, otherwise pinned to the bottom of the window
    const below = r.bottom + pad + 8, above = r.top - pad - 8 - ch;
    card.style.top = `${below + ch <= vh ? below : above >= 8 ? above : Math.max(8, vh - ch - 8)}px`;
  }

  function stop(completed: boolean): void {
    if (!active) return;
    active = null;
    doc.removeEventListener('keydown', onKey, true);
    window.removeEventListener('resize', onResize);
    layer.remove();
    if (prevFocus && prevFocus.isConnected) prevFocus.focus();
    o.onEnd?.(completed);
  }

  const go = (d: number) => {
    const p = pos + d;
    if (p >= order.length) { stop(true); return; }
    if (p >= 0) void show(p);
  };
  function onKey(e: KeyboardEvent): void {
    if (e.key === 'Escape') { e.preventDefault(); stop(false); }
    else if (e.key === 'ArrowRight' || (e.key === 'Enter' && e.target === next)) { e.preventDefault(); go(1); }
    else if (e.key === 'ArrowLeft') { e.preventDefault(); go(-1); }
    else if (e.key === 'Tab') {
      const items = [skip, back, next].filter(b => !b.disabled);
      const i = items.indexOf(doc.activeElement as HTMLButtonElement);
      e.preventDefault();
      items[(i + (e.shiftKey ? -1 : 1) + items.length) % items.length].focus();
    } else return;
    e.stopPropagation();                                 // the page underneath does not see tour keys
  }
  const onResize = () => { const t = order.length ? doc.querySelector(steps[order[pos]].target) : null; if (t instanceof HTMLElement) place(t); };

  next.addEventListener('click', () => go(1));
  back.addEventListener('click', () => go(-1));
  skip.addEventListener('click', () => stop(false));
  layer.addEventListener('click', e => { if (e.target === layer || e.target === hole) e.stopPropagation(); });
  doc.addEventListener('keydown', onKey, true);
  window.addEventListener('resize', onResize);
  active = { stop };
  order = visibleSteps(steps);
  if (!order.length) { stop(false); return; }
  void show(0);
}

export function stopTour(): void { active?.stop(false); }
