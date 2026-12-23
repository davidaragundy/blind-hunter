/** What you carry. The story and the things in the house put it in and take it out; the interface only shows it. Shells are the ones the gun loads from. */
export type ItemInfo = { name: string; /** One plain line, as he would think it. */ about: string; /** The most you can carry. */ most: number; /** Can be used from the inventory. */ use?: 'heal' | 'light' | 'read' };
/** Every item there is. Add here first. */
export const ITEMS: Record<string, ItemInfo> = {
  shells: { name: 'Shells', about: '12 gauge.', most: 40 },
};
export class Bag {
  private has = new Map<string, number>(); /** Told whenever anything changes: which item, and how many more or fewer. */ onChange: (id: string, by: number) => void = () => {}; /** Set by the interface: what using an item does beyond healing and light. */ onUse: (id: string) => void = () => {};
  constructor(private gun: { reserve: number }) {}
  count(id: string) { return id === 'shells' ? this.gun.reserve : this.has.get(id) ?? 0; }
  /** Returns how many fitted. */
  add(id: string, n = 1) { const i = ITEMS[id]; if (!i) throw new Error('no item called ' + id); const fit = Math.max(0, Math.min(n, i.most - this.count(id))); if (!fit) return 0; this.put(id, this.count(id) + fit); this.onChange(id, fit); return fit; }
  /** False, and nothing happens, when you have too few. */
  take(id: string, n = 1) { if (this.count(id) < n) return false; this.put(id, this.count(id) - n); this.onChange(id, -n); return true; }
  private put(id: string, n: number) { if (id === 'shells') this.gun.reserve = n; else if (n) this.has.set(id, n); else this.has.delete(id); }
  /** Shells are kept with the gun, not here. */ list(): [string, number][] { return [...this.has]; }
  load(l: [string, number][] = []) { this.has = new Map(l.filter(([id]) => ITEMS[id])); }
}
