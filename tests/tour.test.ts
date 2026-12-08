// @vitest-environment happy-dom
// The window tour: hidden parts are skipped, keyboard navigation, preparing a step, leaving with Esc.
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { startTour, tourRunning, visibleSteps, type TourStep } from '../src/tour';

const tr = (s: string) => `«${s}»`;
const card = () => document.querySelector('.tour-card');
const key = (k: string) => document.dispatchEvent(new KeyboardEvent('keydown', { key: k, bubbles: true }));
const tick = () => new Promise(r => setTimeout(r, 0));

beforeEach(() => {
  document.body.innerHTML = '<button id="a">A</button><button id="b" hidden>B</button><div hidden><span id="c">C</span></div><button id="d">D</button>';
});

describe('tour', () => {
  const steps: TourStep[] = [
    { target: '#a', title: 'Первый', text: 'текст A' },
    { target: '#b', title: 'Скрытый', text: 'текст B' },
    { target: '#c', title: 'Внутри скрытого', text: 'текст C' },
    { target: '#d', title: 'Последний', text: 'текст D' },
  ];
  it('steps whose part is hidden are skipped', () => {
    expect(visibleSteps(steps)).toEqual([0, 3]);
  });
  it('arrows move, the last Next finishes, texts go through tr', async () => {
    const onEnd = vi.fn();
    startTour(steps, { tr, onEnd });
    await tick();
    expect(card()!.querySelector('h2')!.textContent).toBe('«Первый»');
    expect(card()!.querySelector('.tour-count')!.textContent).toBe('1 / 2');
    expect(card()!.getAttribute('role')).toBe('dialog');
    key('ArrowRight'); await tick();
    expect(card()!.querySelector('h2')!.textContent).toBe('«Последний»');
    key('ArrowLeft'); await tick();
    expect(card()!.querySelector('h2')!.textContent).toBe('«Первый»');
    key('ArrowRight'); await tick();
    key('ArrowRight'); await tick();
    expect(tourRunning()).toBe(false);
    expect(card()).toBeNull();
    expect(onEnd).toHaveBeenCalledWith(true);
  });
  it('Esc leaves and reports an unfinished tour', async () => {
    const onEnd = vi.fn();
    startTour(steps, { tr, onEnd });
    await tick();
    key('Escape');
    expect(card()).toBeNull();
    expect(onEnd).toHaveBeenCalledWith(false);
  });
  it('a step can reveal its part before it is shown', async () => {
    const reveal: TourStep = { target: '#b', title: 'Раскрытый', text: 'x', before: () => { document.getElementById('b')!.hidden = false; } };
    startTour([steps[0], reveal], { tr });
    await tick();
    key('ArrowRight'); await tick(); await tick();
    expect(card()!.querySelector('h2')!.textContent).toBe('«Раскрытый»');
    key('Escape');
  });
  it('Tab stays inside the card', async () => {
    startTour(steps, { tr });
    await tick();
    const buttons = [...card()!.querySelectorAll('button')].filter(b => !b.disabled);
    (document.activeElement as HTMLElement).blur?.();
    buttons[buttons.length - 1].focus();
    key('Tab');
    expect(buttons).toContain(document.activeElement);
    key('Escape');
  });
});
