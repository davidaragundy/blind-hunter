/** What you carry. The story and the things in the house put it in and take it out; the interface only shows it. Shells are the ones the gun loads from. */
export type ItemInfo = { name: string; /** In the middle of a sentence, if that is not 'the' and its name. */ as?: string; /** One plain line, as he would think it. */ about: string; /** The most you can carry. */ most: number; /** Can be used from the inventory. */ use?: 'heal' | 'light' | 'read' | 'listen' | 'throw'; /** Health it gives back, of 100. */ heals?: number; /** How long that takes his hands. */ seconds?: number; /** What the button says when he does it, if not Use. */ verb?: string };
/** Every item there is, in the order the inventory shows them. Add here first; its model goes in items.ts, or its words in papers.ts. */
export const ITEMS: Record<string, ItemInfo> = {
  backpack: { name: 'Kayla’s backpack', about: 'It still smells of her shampoo.', as: 'Kayla’s backpack', most: 1 },
  shells: { name: 'Shells', about: '12 gauge buckshot.', most: 60 }, lastshell: { name: 'One shell', about: 'The last one. She picked it up.', most: 1 }, revolver: { name: 'Old .38', about: 'Rust on the barrel. What is in it is all there is.', most: 1 },
  bandaid: { name: 'Band-aids', about: 'For cuts. Better than nothing.', most: 12, use: 'heal', heals: 15, seconds: 2.5, verb: 'Put one on' }, bandage: { name: 'Gauze', about: 'Wrap it tight and it stops the bleeding.', most: 6, use: 'heal', heals: 40, seconds: 4, verb: 'Wrap the wound' }, pills: { name: 'Painkillers', about: 'His wife’s name is on the bottle. They take the shake out of your hands for a while.', most: 6, use: 'heal', heals: 25, seconds: 2.5, verb: 'Take one' }, spray: { name: 'Wound spray', about: 'Cleans it and numbs it. It stings first.', most: 4, use: 'heal', heals: 60, seconds: 3, verb: 'Spray the wound' },
  flashlight: { name: 'Flashlight', about: 'The deputy’s. It works if you hit it.', most: 1, use: 'light', verb: 'Switch on or off' }, lighter: { name: 'Lighter', about: 'Brass, with his initials. It gets too hot to hold.', most: 1, use: 'light', verb: 'Light it' }, candle: { name: 'Candle', about: 'More light than the lighter, and it leaves a hand free.', most: 3, use: 'light', verb: 'Light it' },
  caplamp: { name: 'Miner’s lamp', about: 'It clips to my shirt. Both hands stay free.', most: 1, use: 'light', verb: 'Switch on or off' },
  lockpick: { name: 'Bent wiper steel', about: 'I’ve opened every locker in that school with less.', most: 1 }, stone: { name: 'Stone', about: 'Heavy enough for a window.', most: 1, use: 'throw', verb: 'Hold it ready' }, fuse: { name: 'Fuse', about: '30 amps. Still good.', most: 3 },
  housekeys: { name: 'Drema’s house keys', about: 'They were in her hand. One of them is for the gun room.', as: 'Drema’s house keys', most: 1 }, gunkey: { name: 'Small brass key', about: 'It was in the clock. It fits the gun cabinet.', most: 1 }, cagekey: { name: 'Brass tag and key', as: 'the brass key', about: 'The tag says CONNIE. It was cut today.', most: 1 },
  coatphone: { name: 'Kayla’s phone', about: 'Cracked, four percent left. It is still recording.', most: 1, use: 'listen', verb: 'Hold it to your ear' },
  poster: { name: 'Missing poster', about: 'Lindsey Breeden, 21. It has been folded a thousand times.', most: 1, use: 'read' }, dellanote: { name: 'Note from Drema', about: 'About a key.', most: 1, use: 'read' }, ruthletter: { name: 'Connie’s letter', about: 'It was packed, and never sent.', most: 1, use: 'read' }, bible: { name: 'Page from the Bible', about: 'Their family, in his handwriting.', most: 1, use: 'read' }, deputybook: { name: 'Deputy’s notebook', about: 'The last pages he wrote.', most: 1, use: 'read' }, ledger: { name: 'His ledger', about: 'One line for each of them.', most: 1, use: 'read' }, card: { name: 'Card', about: 'From the present in her car.', most: 1, use: 'read' },
  wallet: { name: 'Wallet', about: 'Her school photo is in it. She hates that photo.', most: 1 }, truckkeys: { name: 'Truck keys', about: 'Mine. The truck is down at the road.', most: 1 }, phone: { name: 'My phone', about: 'Dead.', most: 1 }, glasses: { name: 'Reading glasses', about: 'For small print.', most: 1 },
};
/** What a father has in his pockets. */ export const POCKETS: [string, number][] = [['wallet', 1], ['truckkeys', 1], ['phone', 1], ['glasses', 1]];
/** How a prompt names it: the small brass key. */ export const called = (id: string) => ITEMS[id].as ?? 'the ' + ITEMS[id].name.toLowerCase();
const ORDER = Object.keys(ITEMS);
export class Bag {
  private own = new Map<string, number>(); /** Told whenever anything changes: which item, and how many more or fewer. */ onChange: (id: string, by: number) => void = () => {}; /** What using an item does, beyond healing and reading: lights and the recording. */ onUse: (id: string) => void = () => {};
  constructor(private gun: { reserve: number }) {}
  count(id: string) { return id === 'shells' ? this.gun.reserve : this.own.get(id) ?? 0; } has(id: string) { return this.count(id) > 0; }
  /** Returns how many fitted. */
  add(id: string, n = 1) { const i = ITEMS[id]; if (!i) throw new Error('no item called ' + id); const fit = Math.max(0, Math.min(n, i.most - this.count(id))); if (!fit) return 0; this.put(id, this.count(id) + fit); this.onChange(id, fit); return fit; }
  /** False, and nothing happens, when you have too few. */
  take(id: string, n = 1) { if (this.count(id) < n) return false; this.put(id, this.count(id) - n); this.onChange(id, -n); return true; }
  private put(id: string, n: number) { if (id === 'shells') this.gun.reserve = n; else if (n) this.own.set(id, n); else this.own.delete(id); }
  /** Everything he has, shells too, in order. */ all(): [string, number][] { return ORDER.map((id) => [id, this.count(id)] as [string, number]).filter(([, n]) => n > 0); }
  /** What to use for a wound this deep: the smallest thing that mends it, or else the best there is. */ remedy(lost: number) { const l = ORDER.filter((id) => ITEMS[id].heals && this.has(id)).sort((a, b) => ITEMS[a].heals! - ITEMS[b].heals!); return l.find((id) => ITEMS[id].heals! >= lost - 8) ?? l.at(-1) ?? ''; }
  /** Shells are kept with the gun, not here. */ list(): [string, number][] { return [...this.own]; }
  load(l: [string, number][] = []) { this.own = new Map(l.filter(([id]) => ITEMS[id])); }
}
