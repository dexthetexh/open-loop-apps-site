/**
 * Content for the Echoes of Eternity MVP (v0.5). Pure data, no Phaser.
 * World, enemy and skill numbers carry over from v0.4 (0.4.0-dev.2) where they existed.
 */

export type BiomeId = 'ashen' | 'belfry' | 'ossuary';
export type RegionState = 'thriving' | 'struggling' | 'lost';
export type EnemyKind = 'husk' | 'seeker' | 'warden' | 'mourner' | 'bellkeeper' | 'lastwarden';
export type StanceId = 'vanguard' | 'bulwark' | 'tending';

export interface Biome {
  id: BiomeId; name: string; tile: string; accent: number; floorTint: number;
  blurb: string; guardian: EnemyKind; ingredients: string[];
}

export const REGION_NAME = 'The Sundered Reach';

export const BIOMES: Record<BiomeId, Biome> = {
  ashen: {
    id: 'ashen', name: 'Ashen Stacks', tile: 'ashen-stacks', accent: 0xe8a65a, floorTint: 0xffffff,
    blurb: 'Burned libraries where the dead still reach for books that are no longer there.',
    guardian: 'mourner', ingredients: ['ashlily', 'embroot', 'barley'],
  },
  belfry: {
    id: 'belfry', name: 'Drowned Belfry', tile: 'drowned-belfry', accent: 0x6fd6e0, floorTint: 0xffffff,
    blurb: 'A bell tower that sank with its town. The water still keeps time.',
    guardian: 'bellkeeper', ingredients: ['eel', 'plum', 'mint'],
  },
  ossuary: {
    id: 'ossuary', name: 'Lantern Ossuary', tile: 'lantern-ossuary', accent: 0xf0c26a, floorTint: 0xffffff,
    blurb: 'Bones laid in rows, each with a lantern someone promised to keep lit.',
    guardian: 'lastwarden', ingredients: ['moth', 'salt', 'tallow'],
  },
};
export const BIOME_IDS: BiomeId[] = ['ashen', 'belfry', 'ossuary'];

export interface EnemyDef {
  kind: EnemyKind; name: string; atlas: string; hp: number; radius: number; speed: number;
  poise: boolean; breakMax: number; xp: number; scale: number; tint?: number;
  attack: { windup: number; active: number; recovery: number; damage: number; range: number; arc?: number; radius?: number };
  ranged?: boolean; guardian?: boolean; shadow: number;
}

// v0.4 numbers for husk, seeker, warden, bellkeeper. Guardians that reuse art are scaled and tinted.
export const ENEMIES: Record<EnemyKind, EnemyDef> = {
  husk: { kind: 'husk', name: 'Husk', atlas: 'husk', hp: 42, radius: 15, speed: 78, poise: false, breakMax: 40, xp: 6, scale: 0.5, shadow: 0.7,
    attack: { windup: 620, active: 120, recovery: 650, damage: 12, range: 62, arc: (100 * Math.PI) / 180 } },
  seeker: { kind: 'seeker', name: 'Seeker', atlas: 'seeker', hp: 30, radius: 13, speed: 92, poise: false, breakMax: 30, xp: 8, scale: 0.5, shadow: 0.55, ranged: true,
    attack: { windup: 720, active: 60, recovery: 1000, damage: 10, range: 300 } },
  warden: { kind: 'warden', name: 'Warden', atlas: 'warden', hp: 85, radius: 19, speed: 46, poise: true, breakMax: 80, xp: 12, scale: 0.5, shadow: 0.85,
    attack: { windup: 1050, active: 140, recovery: 900, damage: 18, range: 170, radius: 64 } },
  mourner: { kind: 'mourner', name: 'The Mourner', atlas: 'husk', hp: 520, radius: 34, speed: 60, poise: true, breakMax: 220, xp: 60, scale: 1.05, shadow: 1.6, tint: 0xd9a27a, guardian: true,
    attack: { windup: 820, active: 140, recovery: 700, damage: 20, range: 110, arc: (140 * Math.PI) / 180 } },
  bellkeeper: { kind: 'bellkeeper', name: 'The Bellkeeper', atlas: 'bellkeeper', hp: 720, radius: 38, speed: 40, poise: true, breakMax: 260, xp: 80, scale: 0.5, shadow: 1.9, guardian: true,
    attack: { windup: 900, active: 140, recovery: 700, damage: 20, range: 180 } },
  lastwarden: { kind: 'lastwarden', name: 'The Last Warden', atlas: 'warden', hp: 640, radius: 36, speed: 38, poise: true, breakMax: 240, xp: 70, scale: 0.95, shadow: 1.7, tint: 0xf3d08a, guardian: true,
    attack: { windup: 1100, active: 160, recovery: 800, damage: 24, range: 200, radius: 90 } },
};

/** Threat cost per enemy when building waves (v0.4 used husk 1, seeker 2, warden 3). */
export const THREAT: Partial<Record<EnemyKind, number>> = { husk: 1, seeker: 2, warden: 3 };

// Player numbers (v0.4).
export const PLAYER = {
  radius: 14, speed: 190, baseMaxHp: 100,
  light: { windup: 70, active: 90, recovery: 150, damage: 12, range: 74, arc: (115 * Math.PI) / 180, lunge: 60, break: 8 },
  heavy: { windup: 320, active: 110, recovery: 300, damage: 32, range: 92, arc: (170 * Math.PI) / 180, lunge: 120, break: 26 },
  dodge: { duration: 250, speed: 540, iframes: 230, cooldown: 650 },
  pulse: { windup: 140, active: 80, recovery: 200, damage: 22, radius: 128, cooldown: 6000, break: 14 },
  hitGrace: 550,
};

export const ROOM_SIZE = 560; // world units (v0.4)
export const ROOMS_PER_EXPEDITION = 4; // plus the guardian

// ---------- Stances ----------
export interface Stance { id: StanceId; name: string; key: string; short: string; desc: string; color: number }
export const STANCES: Stance[] = [
  { id: 'vanguard', name: 'Vanguard', key: '1', short: 'Pressure', color: 0xff8a6a,
    desc: 'Companions press the attack and break enemies faster. You deal 10% more damage.' },
  { id: 'bulwark', name: 'Bulwark', key: '2', short: 'Protect', color: 0x8ab4ff,
    desc: 'Companions taunt nearby enemies and you take 25% less damage.' },
  { id: 'tending', name: 'Tending', key: '3', short: 'Heal', color: 0x9ff0b0,
    desc: 'Companions hold back and mend you over time, and burning fades faster.' },
];

// ---------- Skills (v0.4 memories, now permanent ranks) ----------
export type SkillId = 'ember-edge' | 'iron-resolve' | 'glass-step' | 'split-moment' | 'returning-light' | 'quickened-pulse' | 'steady-focus' | 'shared-breath';
export interface Skill { id: SkillId; name: string; glyph: string; max: number; cost: number; describe: (r: number) => string }
export const SKILLS: Skill[] = [
  { id: 'iron-resolve', name: 'Iron Resolve', glyph: 'IR', max: 3, cost: 1, describe: (r) => `+${25 * r} maximum health.` },
  { id: 'ember-edge', name: 'Ember Edge', glyph: 'EM', max: 3, cost: 1, describe: (r) => `Strikes set foes burning for ${4 * r} damage per second over 3 seconds.` },
  { id: 'glass-step', name: 'Glass Step', glyph: 'GS', max: 2, cost: 1, describe: (r) => `Dodging leaves an echo that shatters for ${14 * r} damage.` },
  { id: 'split-moment', name: 'Split Moment', glyph: 'SM', max: 2, cost: 2, describe: (r) => `Every third light strike sends a second slash forward for ${12 * r} damage.` },
  { id: 'returning-light', name: 'Returning Light', glyph: 'RL', max: 2, cost: 2, describe: (r) => `Echo Pulse hits restore 4 health each, up to ${10 * r} per cast.` },
  { id: 'quickened-pulse', name: 'Quickened Pulse', glyph: 'QP', max: 2, cost: 2, describe: (r) => `Each dodge takes ${(0.9 * r).toFixed(1)}s off Echo Pulse's cooldown.` },
  { id: 'steady-focus', name: 'Steady Focus', glyph: 'SF', max: 3, cost: 1, describe: (r) => `Focus fills ${20 * r}% faster.` },
  { id: 'shared-breath', name: 'Shared Breath', glyph: 'SB', max: 2, cost: 2, describe: (r) => `Duo techs recharge ${15 * r}% faster and heal ${10 * r} more.` },
];
export const skillById = (id: SkillId) => SKILLS.find((s) => s.id === id)!;

// ---------- Ingredients and recipes ----------
export const INGREDIENTS: Record<string, { name: string; note: string }> = {
  ashlily: { name: 'Ash Lily', note: 'Grows only where something burned.' },
  embroot: { name: 'Ember Root', note: 'Warm to the touch for days.' },
  barley: { name: 'Grey Barley', note: 'From fields no one harvests now.' },
  eel: { name: 'Belfry Eel', note: 'Swims in the drowned bell tower.' },
  plum: { name: 'Drowned Plum', note: 'Sweet, and a little salt.' },
  mint: { name: 'River Mint', note: 'Smells like a morning you almost remember.' },
  moth: { name: 'Lantern Moth', note: 'Drawn to any light, even a dying one.' },
  salt: { name: 'Bone Salt', note: 'Ground from the ossuary walls. Better not to ask.' },
  tallow: { name: 'Candle Tallow', note: 'Left by mourners who stopped coming.' },
};

export type BuffId = 'hp' | 'damage' | 'focus' | 'dodge' | 'pulse' | 'companionHeal' | 'break' | 'fragments' | 'xp' | 'ward';
export interface Recipe { id: string; name: string; needs: Record<string, number>; buff: BuffId; value: number; text: string; flavor: string }
export const RECIPES: Recipe[] = [
  { id: 'barley-broth', name: 'Grey Barley Broth', needs: { barley: 2 }, buff: 'hp', value: 30, text: '+30 maximum health next expedition.', flavor: 'Plain, filling, and still warm when the fire is not.' },
  { id: 'ember-skewer', name: 'Ember Root Skewers', needs: { embroot: 1, salt: 1 }, buff: 'damage', value: 0.15, text: '+15% damage next expedition.', flavor: 'They crackle as you eat them.' },
  { id: 'lily-tea', name: 'Ash Lily Tea', needs: { ashlily: 1, mint: 1 }, buff: 'focus', value: 0.35, text: 'Focus fills 35% faster next expedition.', flavor: 'Bitter first, then quiet.' },
  { id: 'eel-stew', name: 'Belfry Eel Stew', needs: { eel: 2 }, buff: 'companionHeal', value: 0.5, text: 'Companion healing is 50% stronger next expedition.', flavor: 'Maren cooks it the way her brother did.' },
  { id: 'plum-cake', name: 'Drowned Plum Cake', needs: { plum: 2, barley: 1 }, buff: 'xp', value: 0.3, text: '+30% experience next expedition.', flavor: 'Ivo says his daughter liked these. He is not sure.' },
  { id: 'moth-bread', name: 'Lantern Moth Flatbread', needs: { moth: 2 }, buff: 'fragments', value: 0.5, text: '+50% fragments found next expedition.', flavor: 'It glows a little. Eat it anyway.' },
  { id: 'salt-fish', name: 'Bone-Salted Eel', needs: { eel: 1, salt: 1 }, buff: 'break', value: 0.3, text: 'You break enemies 30% faster next expedition.', flavor: 'Firm and sharp, like a decision.' },
  { id: 'mint-cordial', name: 'River Mint Cordial', needs: { mint: 2 }, buff: 'dodge', value: 0.3, text: 'Dodge recovers 30% faster next expedition.', flavor: 'Cold enough to wake you.' },
  { id: 'tallow-lamp', name: 'Mourner\'s Supper', needs: { tallow: 1, plum: 1, ashlily: 1 }, buff: 'ward', value: 40, text: 'Start each room with a 40-point ward.', flavor: 'Eaten by candlelight, in silence, as the old custom asks.' },
  { id: 'ember-porridge', name: 'Ember Porridge', needs: { embroot: 1, barley: 1, moth: 1 }, buff: 'pulse', value: 0.3, text: 'Echo Pulse recharges 30% faster next expedition.', flavor: 'It keeps you warm for hours.' },
];

// ---------- Modifiers ----------
export type ModifierId = 'ashfall' | 'rising-water' | 'tolling-hour' | 'hollow-dead' | 'ember-wind' | 'glass-silence' | 'kind-lanterns' | 'wardens-vigil' | 'swift-grief' | 'fading-light';
export interface Modifier { id: ModifierId; name: string; text: string; danger: number }
export const MODIFIERS: Modifier[] = [
  { id: 'ashfall', name: 'Ashfall', text: 'More Husks walk in the ash.', danger: 1 },
  { id: 'rising-water', name: 'Rising Water', text: 'You move 10% slower. More Seekers.', danger: 1 },
  { id: 'tolling-hour', name: 'Tolling Hour', text: 'A distant bell marks the ground for impact every 14 seconds.', danger: 2 },
  { id: 'hollow-dead', name: 'Hollow Dead', text: 'Enemies have 20% more health and drop 40% more fragments.', danger: 2 },
  { id: 'ember-wind', name: 'Ember Wind', text: 'Burning patches drift across the floor.', danger: 2 },
  { id: 'glass-silence', name: 'Glass Silence', text: 'No Echo Pulse, but Focus fills twice as fast.', danger: 1 },
  { id: 'kind-lanterns', name: 'Kind Lanterns', text: 'Fallen enemies sometimes leave light that heals.', danger: 0 },
  { id: 'wardens-vigil', name: 'Wardens\' Vigil', text: 'Wardens guard every room.', danger: 2 },
  { id: 'swift-grief', name: 'Swift Grief', text: 'Enemies move 15% faster. 25% more experience.', danger: 2 },
  { id: 'fading-light', name: 'Fading Light', text: 'Companions deal less damage, but you find more ingredients.', danger: 1 },
];
export const modById = (id: ModifierId) => MODIFIERS.find((m) => m.id === id)!;

// ---------- Companions ----------
export type CompanionId = 'maren' | 'ivo' | 'sela';
export interface CompanionDef {
  id: CompanionId; name: string; title: string; tint: number; weapon: string;
  stanceStyle: Record<StanceId, string>; bio: string;
  /** Camp scenes, shown in order as trust grows. The last one is decided by an Echo choice. */
  scenes: { minTrust: number; title: string; lines: string[] }[];
  endings: Record<string, { title: string; lines: string[]; leaves: boolean; dies: boolean }>;
  arrivesAfter?: CompanionId; // joins once that companion's arc has ended
}

export const COMPANIONS: Record<CompanionId, CompanionDef> = {
  maren: {
    id: 'maren', name: 'Maren', title: 'the ferrywoman', tint: 0x8fe3d0, weapon: 'boat hook',
    stanceStyle: { vanguard: 'drags enemies off balance with her hook', bulwark: 'plants her pole and draws their eyes', tending: 'binds wounds with knotted rope' },
    bio: 'She ferried the dead across the Belfry flood until the river stopped carrying anyone. She is looking for her brother\'s rope.',
    scenes: [
      { minTrust: 0, title: 'The Ferrywoman', lines: [
        'Maren sits closest to the fire and furthest from everyone else.',
        '"I ran the crossing for eleven years. Tolled the bell, took the coin, rowed them over. Then the water stopped moving."',
        '"My brother tied every knot on that boat. When the Belfry sank, the rope went with it. I would know it anywhere."',
      ] },
      { minTrust: 2, title: 'Knots', lines: [
        'She is teaching Ivo a knot. He keeps forgetting it, and she keeps showing him, without a word of complaint.',
        '"A good knot holds because it remembers how it was tied," she says. "Same as people, I suppose."',
      ] },
      { minTrust: 4, title: 'What the River Took', lines: [
        '"He didn\'t drown," Maren says, to no one. "He went back for the bell. Said the town needed to hear it one more time."',
        '"I\'ve been angry at him for so long I can\'t remember his laugh. Only the rope."',
      ] },
      { minTrust: 6, title: 'The Rope', lines: [
        'The rope lies across her knees. She has not let go of it since the Belfry.',
        '"I could keep looking. There\'s more of him down there, I can feel it. Or I could put this down, and finally go somewhere dry."',
      ] },
    ],
    endings: {
      peace: { title: 'Somewhere Dry', leaves: true, dies: false, lines: [
        'Maren ties the rope to the Archive\'s door, a ferryman\'s knot, the one she taught Ivo.',
        '"Keep it for me," she says. "If anyone needs a crossing, they\'ll know where to find a line."',
        'She walks out into the grey morning and does not look back. You think she is smiling. You hope so.',
      ] },
      search: { title: 'The Last Crossing', leaves: true, dies: true, lines: [
        'In the night you hear the bell of the Drowned Belfry, though it should be silent.',
        'Maren\'s bedroll is empty. Her hook leans by the fire. Down by the black water, a rope trails into the dark, pulled taut, as if someone is still holding the other end.',
        'You keep her hook on the shelf beside the lanterns. It does not glow. It does not need to.',
      ] },
    },
  },
  ivo: {
    id: 'ivo', name: 'Ivo', title: 'the lamplighter', tint: 0xf3c97a, weapon: 'lantern pole',
    stanceStyle: { vanguard: 'swings his lantern pole in wide, burning arcs', bulwark: 'raises his lantern to dazzle and taunt', tending: 'shares the warmth of his flame' },
    bio: 'He lit the lanterns of the Ossuary for forty years. Somewhere along the way he forgot his daughter\'s name.',
    scenes: [
      { minTrust: 0, title: 'The Lamplighter', lines: [
        'Ivo trims the wick of a lantern that has no oil in it, out of habit.',
        '"Forty years I lit them. One for every name. Then one morning I reached for hers and the name wasn\'t there."',
        '"Funny. I remember the colour of her coat. Green. A terrible green."',
      ] },
      { minTrust: 2, title: 'Green Coat', lines: [
        'He laughs at something Maren says, then stops, as if laughing were something he borrowed.',
        '"She laughed like that. Too loud, all at once. I\'d tell her to hush in the Ossuary. I wish I hadn\'t."',
      ] },
      { minTrust: 4, title: 'Wicks', lines: [
        '"Each lantern down there is a promise," Ivo says. "Someone said: I won\'t let you go dark. Most of them broke that promise. I\'m not judging. I broke mine too."',
      ] },
      { minTrust: 6, title: 'The Name', lines: [
        'He holds out his hand. In it is a scrap of lantern-paper with a single word, half burned.',
        '"I found it in the Ossuary. I think it\'s hers. I haven\'t read it. If I remember her, I don\'t think I\'ll stay. Tell me what to do."',
      ] },
    ],
    endings: {
      remember: { title: 'Her Name Was Liesl', leaves: true, dies: true, lines: [
        'You read the name aloud. Ivo closes his eyes. "Liesl," he says. "Liesl. Of course."',
        'He lights one last lantern, the one he has carried since you met him, and sets it on the highest shelf.',
        'By morning he is gone, and the lantern is still burning. It has not gone out since.',
      ] },
      forget: { title: 'The Unread Name', leaves: false, dies: false, lines: [
        'You fold the paper and put it in his coat pocket, unread. "Not yet," you tell him.',
        'He nods, relieved and ashamed at once. He stays. Some nights you see him take the paper out and hold it to the fire, never close enough to burn.',
      ] },
    },
  },
  sela: {
    id: 'sela', name: 'Sela', title: 'the cartographer', tint: 0xc9b4ff, weapon: 'compass blade', arrivesAfter: 'maren',
    stanceStyle: { vanguard: 'cuts precise lines through the enemy', bulwark: 'marks the ground and holds it', tending: 'charts a safe path and pulls you back to it' },
    bio: 'She maps rooms that no longer exist. Her maps are always right, which is the worst part.',
    scenes: [
      { minTrust: 0, title: 'The Cartographer', lines: [
        'A woman with ink to her elbows is waiting at the Archive door. "You\'re the Bearer. I\'ve drawn you twice already. You were taller."',
        '"I map what\'s lost. The Reach is shrinking, and someone ought to write down what was there."',
      ] },
      { minTrust: 3, title: 'Margins', lines: [
        'Sela shows you a map of the Archive. In the margin, in her small neat hand: "Maren\'s rope, by the door."',
        '"I write down the small things," she says. "Nobody else does."',
      ] },
    ],
    endings: {},
  },
};

// ---------- Echoes (vignettes) ----------
export type EchoEffect = {
  region?: number; // +1 better, -1 worse for this biome
  trust?: Partial<Record<CompanionId, number>>;
  fragments?: number; xp?: number;
  ending?: { companion: CompanionId; ending: string };
  flag?: string;
};
export interface Echo {
  id: string; biome: BiomeId; title: string; text: string; question: string;
  choices: { label: string; result: string; effect: EchoEffect }[];
  requires?: { flag?: string; trust?: [CompanionId, number] }; arcFinal?: CompanionId;
}

export const ECHOES: Echo[] = [
  // Ashen Stacks
  { id: 'ash-reader', biome: 'ashen', title: 'The Last Reader', question: 'Who will remember the books?',
    text: 'An old man reads aloud to an empty room. The pages crumble as he turns them, and he keeps going, line by line, so that someone has heard the words once more before they are gone.',
    choices: [
      { label: 'Sit and listen until he finishes', result: 'He reaches the last page and smiles at you. The ash settles. The Stacks feel a little less hungry.', effect: { region: 1, trust: { ivo: 1 } } },
      { label: 'Take a page that has not burned yet', result: 'He does not notice. The page is warm and blank on the back. You carry it home.', effect: { fragments: 3, region: -1 } },
    ] },
  { id: 'ash-children', biome: 'ashen', title: 'Counting Stairs', question: 'How many stairs were there?',
    text: 'A child counts the stairs of a library that burned down. She gets to forty and starts again. Forty-one, she says, there were forty-one, but the last one is not there.',
    choices: [
      { label: 'Count the last step with her', result: '"Forty-one," you say together. She laughs, and is gone, and the stair is there after all.', effect: { region: 1, trust: { maren: 1 } } },
      { label: 'Tell her gently that the stair is gone', result: 'She nods, very serious, and sits on step forty. She is still sitting there when you leave.', effect: { xp: 30 } },
    ] },
  { id: 'ash-letter', biome: 'ashen', title: 'The Unsent Letter', question: 'Should some letters stay unsent?',
    text: 'A clerk seals a letter he wrote forty years ago and never sent. The address is to a house that burned with the rest of the Stacks. He holds it out to you.',
    choices: [
      { label: 'Burn it in the clerk\'s lamp', result: 'The smoke goes straight up, as if it knows where to go. The clerk breathes out for the first time in forty years.', effect: { region: 1 } },
      { label: 'Keep it and read it later', result: 'You never open it. It sits on a shelf in the Archive, and it glows faintly.', effect: { fragments: 2, trust: { ivo: 1 } } },
    ] },
  { id: 'ash-fire', biome: 'ashen', title: 'Who Lit the Fire', question: 'Does it matter who started it?',
    text: 'Two scholars argue over who started the fire. Each blames the other. Neither remembers that they were brothers, or that they died trying to carry the same shelf out of the flames.',
    choices: [
      { label: 'Remind them they were brothers', result: 'The argument stops. They look at their hands, still black with soot, and then at each other.', effect: { region: 1, trust: { maren: 1, ivo: 1 } } },
      { label: 'Leave them to their argument', result: 'Their voices follow you down the corridor. Some rooms are better left as they are.', effect: { xp: 20, region: -1 } },
    ] },
  { id: 'ash-index', biome: 'ashen', title: 'The Index', question: 'What is worth saving?',
    text: 'A librarian has saved one card from every drawer of the catalogue: a single title from each of ten thousand books. She asks you which one to keep, now that she can only carry one.',
    choices: [
      { label: '"A book of children\'s songs"', result: 'She hums one under her breath. You know the tune. You do not know how.', effect: { region: 1, xp: 15 } },
      { label: '"A history of the Archive"', result: 'She hands you the card. On it, in faded ink: BEARER, see also: OATH.', effect: { fragments: 3, flag: 'oath-hint' } },
    ] },
  { id: 'ash-mourner', biome: 'ashen', title: 'The Mourner\'s Veil', question: 'Can grief be put down?',
    text: 'The great Husk that guards the Stacks was a widow once. You see her at a graveside in rain that never stopped, refusing to leave. The ash built up around her until she was part of the Stacks.',
    choices: [
      { label: 'Tell her the rain has stopped', result: 'She looks up. The ash falls from her like a coat. Beneath it there is nothing left, only quiet.', effect: { region: 1, trust: { ivo: 1 } } },
      { label: 'Stand with her in the rain a while', result: 'You stand there until your bones ache. She does not thank you. She does not need to.', effect: { trust: { maren: 1, ivo: 1 } } },
    ] },
  { id: 'ash-ink', biome: 'ashen', title: 'Ink and Ash', question: 'Who were you, before?',
    text: 'On a scorched desk you find your own handwriting. A list of names, each crossed out except the last. The last name is smudged. You wrote it, and you cannot read it.',
    choices: [
      { label: 'Try to read it anyway', result: 'The letters swim. Something in you says: not yet. The Archive hums, pleased or warning, you cannot tell.', effect: { xp: 40, flag: 'own-name' } },
      { label: 'Cross it out like the others', result: 'Your hand does it without hesitation, and that frightens you more than anything in the Stacks.', effect: { fragments: 4, region: -1 } },
    ] },
  { id: 'ash-garden', biome: 'ashen', title: 'The Rooftop Garden', question: 'Should anything grow here?',
    text: 'Someone planted lilies on the library roof before it burned. The flowers grew back grey, out of the ash. A gardener waters them with a can that is always empty.',
    choices: [
      { label: 'Fill her can from your flask', result: 'Real water touches the ash lilies. One of them turns white, just one. It is enough.', effect: { region: 1, trust: { maren: 1 } } },
      { label: 'Cut a lily to take home', result: 'It does not wilt. It sits on the Archive hearth and makes the fire smell of spring.', effect: { fragments: 2, xp: 10 } },
    ] },

  // Drowned Belfry
  { id: 'bel-toll', biome: 'belfry', title: 'The Last Toll', question: 'Who rang the bell?',
    text: 'A young man climbs the belfry as the water rises around it. He rings the bell so the town will know to run. He keeps ringing after the water reaches the bell rope. You know his knots.',
    choices: [
      { label: 'Tell Maren what you saw', result: 'She is quiet for a long time. "He always did finish what he started," she says finally.', effect: { trust: { maren: 2 }, flag: 'maren-brother' } },
      { label: 'Keep it to yourself for now', result: 'You carry the image home. Some things wait for the right moment.', effect: { region: 1, xp: 20 } },
    ] },
  { id: 'bel-choir', biome: 'belfry', title: 'The Drowned Choir', question: 'Is a song finished if no one hears it?',
    text: 'Beneath the water, a choir sings a hymn with no breath behind it. Bubbles rise where the high notes should be. They are waiting for the conductor to lower his hands.',
    choices: [
      { label: 'Lower the conductor\'s hands', result: 'The song ends. For a moment the water is perfectly still, and then it begins, very slowly, to drain.', effect: { region: 1 } },
      { label: 'Let them keep singing', result: 'You stay until the end of the verse. When you leave, the melody follows you home.', effect: { xp: 25, trust: { ivo: 1 } } },
    ] },
  { id: 'bel-ferry', biome: 'belfry', title: 'Fare', question: 'What is owed for a crossing?',
    text: 'A drowned man holds out a coin for a ferry that no longer runs. He has been waiting at the landing since the water came. His coin is worn smooth from holding it.',
    choices: [
      { label: 'Ask Maren to take him across', result: 'She rows him over the black water in a boat made of memory. She will not take the coin. "Your crossing was paid long ago," she tells him.', effect: { trust: { maren: 1 }, region: 1 } },
      { label: 'Take the coin and point him onward', result: 'He walks into the water without fear. The coin is warm. It feels like a debt.', effect: { fragments: 3 } },
    ] },
  { id: 'bel-clock', biome: 'belfry', title: 'Stopped Clocks', question: 'Should the hours start again?',
    text: 'Every clock in the Belfry stopped at the same minute: the minute the water reached the bell. A clockmaker winds them, one by one, and one by one they stop again.',
    choices: [
      { label: 'Help him wind them all at once', result: 'For one heartbeat, every clock ticks together. Then they stop. The clockmaker nods. "That was all I wanted."', effect: { region: 1, xp: 15 } },
      { label: 'Take the clockmaker\'s key', result: 'He lets you. He looks almost relieved. The key is bronze, like the mechanism above the Archive.', effect: { fragments: 3, flag: 'bronze-key' } },
    ] },
  { id: 'bel-mother', biome: 'belfry', title: 'Above the Water', question: 'Who do you save first?',
    text: 'A mother holds two children above the rising water. She can lift only one onto the roof. She has been deciding for a very long time.',
    choices: [
      { label: 'Take one child yourself', result: 'Your arms are not really there, and neither is the child. But the mother stops deciding. All three of them are gone, together.', effect: { region: 1, trust: { maren: 1, ivo: 1 } } },
      { label: 'Look away', result: 'You could not have changed it. You tell yourself that on the way home. You tell yourself that a lot.', effect: { xp: 30, region: -1 } },
    ] },
  { id: 'bel-rope', biome: 'belfry', title: 'The Brother\'s Rope', question: 'Should Maren keep searching?', arcFinal: 'maren',
    requires: { trust: ['maren', 6] },
    text: 'Deep in the Belfry, a rope rises from the black water, tied with knots Maren would know anywhere. At the other end, in the dark, something is holding on. It might be her brother. It might only be the river.',
    choices: [
      { label: 'Tell her to let it go', result: 'Maren cuts the rope close to the water. She keeps the length she has. "Enough," she whispers. "That\'s enough."', effect: { ending: { companion: 'maren', ending: 'peace' }, region: 1 } },
      { label: 'Tell her to follow it', result: 'She wraps the rope twice around her wrist. "I\'ll see you on the other side, Bearer," she says, and does not say which side she means.', effect: { ending: { companion: 'maren', ending: 'search' } } },
    ] },
  { id: 'bel-wedding', biome: 'belfry', title: 'The Wedding Bell', question: 'Is joy worth remembering, after?',
    text: 'The bell was rung for a wedding the week before the flood. The bride still waits on the belfry steps in a dress gone green with water. The groom is late. He is always late.',
    choices: [
      { label: 'Ring the bell for her', result: 'The bell sounds, cracked and beautiful. She turns, and she is laughing, and someone you cannot see takes her hand.', effect: { region: 1, xp: 15 } },
      { label: 'Tell her he is not coming', result: 'She already knew. She thanks you for saying it out loud. Then she walks down the steps into the water.', effect: { trust: { ivo: 1 }, fragments: 2 } },
    ] },
  { id: 'bel-keeper', biome: 'belfry', title: 'Keeper of the Hours', question: 'Was it waiting for you?',
    text: 'You see the Bellkeeper as it was: a bronze servant who kept the hours for a kneeling oath-sworn guard. The guard had your stance. Your sword. The guard walked away and the Bellkeeper kept ringing.',
    choices: [
      { label: 'Kneel where the guard knelt', result: 'The stone is worn into the shape of your knees. Something in the Archive answers, far away, like a great tooth turning.', effect: { xp: 40, flag: 'oath-kneel' } },
      { label: 'Ask the Bellkeeper to rest', result: 'Its bronze head bows. The toll stops. In the quiet, the Belfry seems to breathe.', effect: { region: 1, fragments: 2 } },
    ] },
  { id: 'bel-swimmer', biome: 'belfry', title: 'The Swimmer', question: 'How far is far enough?',
    text: 'A girl who swam faster than anyone in town is still swimming for the far shore. The shore is gone. She is very tired. She will not stop until she gets there.',
    choices: [
      { label: 'Tell her she made it', result: 'She stops swimming and floats, looking up, finally resting. It is the kindest lie you have told in a long time.', effect: { region: 1, trust: { maren: 1 } } },
      { label: 'Swim beside her a while', result: 'You swim until your arms burn. She glances at you, grateful, and keeps going. You let her.', effect: { xp: 25 } },
    ] },

  // Lantern Ossuary
  { id: 'oss-promise', biome: 'ossuary', title: 'A Promise Kept', question: 'Who keeps the lights?',
    text: 'A widow climbs to the highest niche every evening to light her husband\'s lantern. The niche is empty. His bones were moved long ago. She lights it anyway.',
    choices: [
      { label: 'Light it with her', result: 'Two hands on one taper. The flame catches higher than it should. She bows to you, and goes on to bed.', effect: { region: 1, trust: { ivo: 1 } } },
      { label: 'Tell her his bones are gone', result: 'She smiles. "I know, dear. I am not lighting it for him."', effect: { xp: 25 } },
    ] },
  { id: 'oss-painter', biome: 'ossuary', title: 'The Skull Painter', question: 'What should we look like when we are gone?',
    text: 'A painter decorates the skulls of the Ossuary with flowers and names, so that no one is just bone. He has run out of names. He asks you for one.',
    choices: [
      { label: 'Give him the name on your plaque', result: '"BEARER," he paints, in careful gold. He frowns. "This one is not dead yet," he says. "Strange."', effect: { xp: 30, flag: 'bearer-skull' } },
      { label: 'Give him Ivo\'s name', result: 'Ivo laughs when he sees it. A real laugh, too loud, all at once.', effect: { trust: { ivo: 2 }, region: 1 } },
    ] },
  { id: 'oss-moths', biome: 'ossuary', title: 'Moths', question: 'Is a small light worth keeping?',
    text: 'A boy catches lantern moths in a jar to make a light for his sister, who is afraid of the dark. He has been catching them for a hundred years. His sister is long gone. The jar is full.',
    choices: [
      { label: 'Help him open the jar', result: 'The moths pour out in a river of soft light and settle on every dark lantern in the hall.', effect: { region: 1, xp: 15 } },
      { label: 'Carry the jar home for him', result: 'It sits on the Archive hearth. On bad nights, you can read by it.', effect: { fragments: 3 } },
    ] },
  { id: 'oss-warden', biome: 'ossuary', title: 'The Last Warden', question: 'What does a guard do when there is nothing left to guard?',
    text: 'The great Warden of the Ossuary stood at the gate when the town came to bury its dead. Then the town stopped coming. It is still standing there, shield up, guarding no one.',
    choices: [
      { label: 'Relieve it of duty', result: 'You speak the old words without knowing how you know them. The shield lowers, slowly, like a held breath let go.', effect: { region: 1, flag: 'oath-words' } },
      { label: 'Salute it and walk on', result: 'It does not salute back. Its shield follows you until you are out of sight.', effect: { xp: 30, trust: { maren: 1 } } },
    ] },
  { id: 'oss-name', biome: 'ossuary', title: 'The Half-Burned Name', question: 'Should Ivo remember?', arcFinal: 'ivo',
    requires: { trust: ['ivo', 6] },
    text: 'In a lantern at the very bottom of the Ossuary, the one lantern Ivo could never bring himself to light, there is a scrap of paper with a name on it. Ivo stands behind you. He has not breathed in a while.',
    choices: [
      { label: 'Read the name to him', result: 'You read it aloud. His face changes, slowly, like a lantern being lit from inside.', effect: { ending: { companion: 'ivo', ending: 'remember' }, region: 1 } },
      { label: 'Keep it from him, for now', result: 'You fold the paper into his coat. "Not yet." He nods, and you both pretend that is kinder.', effect: { ending: { companion: 'ivo', ending: 'forget' } } },
    ] },
  { id: 'oss-bones', biome: 'ossuary', title: 'Sorting', question: 'Does it matter whose bones are whose?',
    text: 'A gravedigger has spent decades sorting bones that were mixed in a collapse, trying to put each person back together. She is almost finished. There is one bone left over.',
    choices: [
      { label: 'Tell her it is hers', result: 'She looks at her own hand, which is bone too, and laughs, and lies down at last among the people she put back together.', effect: { region: 1, xp: 15 } },
      { label: 'Help her look for its owner', result: 'You search until your eyes ache. You never find them. She is grateful you tried.', effect: { trust: { ivo: 1, maren: 1 } } },
    ] },
  { id: 'oss-candle', biome: 'ossuary', title: 'Vigil', question: 'How long should anyone mourn?',
    text: 'An old couple sit vigil for a son who died in a war no one remembers. Their candle has burned down to the brass. They are waiting for permission to stop.',
    choices: [
      { label: 'Give them permission', result: 'They blow out the candle together, holding hands, and the smoke curls into the shape of a boy waving.', effect: { region: 1, trust: { ivo: 1 } } },
      { label: 'Give them a new candle', result: 'They light it gratefully. You wonder if you did the right thing. You will wonder for a long time.', effect: { fragments: 2, xp: 15 } },
    ] },
  { id: 'oss-mirror', biome: 'ossuary', title: 'The Lantern Mirror', question: 'Who is under the hood?',
    text: 'A polished lantern shows your face for the first time since you woke. It is not quite a face yet. It is still being remembered, a little more each time you die.',
    choices: [
      { label: 'Look until it becomes clear', result: 'For one breath you see a stranger with tired eyes and an oath on their lips. Then the flame gutters.', effect: { xp: 40, flag: 'saw-face' } },
      { label: 'Cover the lantern', result: 'Some answers should come in their own time. The Archive feels patient tonight.', effect: { fragments: 3 } },
    ] },
];

/** Lore entries carried over from v0.4, plus new ones unlocked by progress. */
export interface Lore { id: string; title: string; body: string; threshold?: number; flag?: string }
export const LORE: Lore[] = [
  { id: 'waking', title: 'The First Waking', threshold: 0, body: 'You wake on cold stone with dust in your mouth and no name in it. Shelves rise into the dark of the Hollow Archive, and every shelf is empty. Somewhere above you, a great mechanism turns with a sound like a held breath. A cracked plaque at your feet reads only: BEARER. You don\'t remember choosing that word, but your hand fits the sword beside it as if you had held it for a thousand years. When you stand, the Archive\'s dust drifts toward you, the way iron filings lean toward a lodestone.' },
  { id: 'shelves', title: 'Why the Shelves Are Empty', threshold: 4, body: 'Each fragment you bring back settles onto a shelf and glows faintly, like an ember someone forgot to put out. The light shows you things you don\'t own: a child counting stairs, a ferryman\'s knotted rope, a woman laughing at a joke that died with her. The Archive once kept every memory of the dead. When the celestial mechanism broke, the shelves spilled their contents across the fractured realms. The Husks you cut down are not monsters. They are people who are still looking for what they lost.' },
  { id: 'returning', title: 'On Returning', threshold: 10, body: 'Dying does not hurt the way it should. There is a moment of falling and then the familiar weight of the stone floor. Every time, though, you come back with a little more. You have started to recognise the cadence of your own footsteps, and a tune you hum without meaning to. The Archive is not resurrecting you. It is remembering you, piece by piece, and each time it does the copy is a little closer to the original. You wonder who will be standing here when the copy is finished.' },
  { id: 'oath-1', title: 'Oath Fragment I: The Bell', flag: 'bellkeeper-down', body: 'The Bellkeeper\'s chime falls silent, and in the quiet a memory surfaces that belongs to you. You are kneeling in a bronze hall, younger and unscarred. A voice asks whether you will keep the hours when no one else can. You say yes. You swear it on the bell and on your name, and the name is the part the memory won\'t give back. When the vision fades, the guardian\'s remains are just metal, and on its broken rim someone has carved the same word that was on your plaque: BEARER. It wasn\'t guarding the realm from you. It was waiting for you.' },
  { id: 'mechanism', title: 'The Mechanism Above', threshold: 20, body: 'You climb higher in the Archive than you have before and find the mechanism\'s base: a ring of bronze teeth as wide as a city square, with one tooth snapped clean through. The break is old and smooth, as if it were made on purpose. Around it, in the dust, are footprints. They are your size, and they walk away from the damage, not toward it.' },
  { id: 'companions', title: 'The Ones Who Stay', threshold: 30, body: 'The Archive does not only remember the dead. It remembers the ones who refused to go: a ferrywoman with a rope, a lamplighter with no oil. They are not ghosts and not quite living. They are kept, the way you are kept. You wonder whether the Archive brought them here for your sake, or whether you were brought here for theirs.' },
  { id: 'oath-2', title: 'Oath Fragment II: The Words', flag: 'oath-words', body: 'The words that relieved the Last Warden come back to you at night: "Stand down. The hours are kept." You said them once before, a long time ago, to a hall full of wardens. They lowered their shields for you. You told them you would return before the mechanism wound down. You did not return.' },
  { id: 'reach', title: 'The Sundered Reach', threshold: 45, body: 'From the Archive\'s highest window you can see the Reach: the Ashen Stacks smouldering to the east, the Drowned Belfry\'s spire above black water, the Ossuary\'s lanterns in the hills. Each time you return from one of them, it looks a little different. Some places are healing. Some are fading. Either way, they are changing because you went.' },
];

/** Camp lines for the closing glimpse of the next unresolved Echo. */
export const GLIMPSE = [
  'As the fire burns down, you hear it: a voice from the {biome}, asking a question you cannot quite make out.',
  'In the embers you see the {biome}, and someone waiting there who has been waiting a long time.',
  'Sleep comes slowly. When it does, you dream of the {biome}, and a question: {question}',
];

export const STATE_LABEL: Record<RegionState, string> = { thriving: 'Healing', struggling: 'Struggling', lost: 'Fading' };
