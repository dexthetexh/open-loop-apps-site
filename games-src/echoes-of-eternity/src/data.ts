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
    bio: `Rowed the dead across the Belfry flood for eleven years. Never lost a passenger. Lost a brother. She's looking for his rope.`,
    scenes: [
      { minTrust: 0, title: `The Ferrywoman`, lines: [
        `Maren sits closest to the fire and furthest from everyone else.`,
        `"Eleven years I rowed the dead across. Great passengers. Never complain about the seating."`,
        `"Then the river stopped. My brother's rope went down with the Belfry. I'd know his knots anywhere."`,
      ] },
      { minTrust: 2, title: `Knots`, lines: [
        `She's teaching Ivo a knot. For the ninth time.`,
        `"A good knot holds because it remembers how it was tied." She looks at Ivo. "Unlike some people."`,
        `Ivo: "Unlike who?"`,
      ] },
      { minTrust: 4, title: `What the River Took`, lines: [
        `"He didn't drown. He went back to ring the bell, so the town would run."`,
        `"Hero. Idiot. Same word in our family."`,
        `"I've been angry so long I forgot his laugh. Only the rope stayed."`,
      ] },
      { minTrust: 6, title: `The Rope`, lines: [
        `The rope lies across her knees. She hasn't let go of it since the Belfry.`,
        `"There's more of him down there. I can feel it."`,
        `"Or I put this down and finally go somewhere dry. Ever been dry, Bearer? I hear it's nice."`,
      ] },
    ],
    endings: {
      peace: { title: `Somewhere Dry`, leaves: true, dies: false, lines: [
        `Maren ties the rope to the Archive door. A ferryman's knot. The one Ivo still can't do.`,
        `"If anyone needs a crossing, they'll know where to find a line."`,
        `She walks into the grey morning and doesn't look back. You're fairly sure she's smiling. She'd deny it.`,
      ] },
      search: { title: `The Last Crossing`, leaves: true, dies: true, lines: [
        `At night the drowned bell rings. It shouldn't.`,
        `Maren's bedroll is empty. Down at the black water, a rope trails into the dark, pulled taut. Someone is holding the other end.`,
        `Her hook stays on the shelf by the lanterns. Nobody touches it. Nobody would dare.`,
      ] },
    },
  },
  ivo: {
    id: 'ivo', name: 'Ivo', title: 'the lamplighter', tint: 0xf3c97a, weapon: 'lantern pole',
    stanceStyle: { vanguard: 'swings his lantern pole in wide, burning arcs', bulwark: 'raises his lantern to dazzle and taunt', tending: 'shares the warmth of his flame' },
    bio: `Lit the Ossuary lanterns for forty years. Forgot his daughter's name somewhere around year thirty-eight. Remembers every wick.`,
    scenes: [
      { minTrust: 0, title: `The Lamplighter`, lines: [
        `Ivo trims the wick of an empty lantern. Habit. Mostly habit.`,
        `"Forty years, one lantern per name. Then I reached for hers and got nothing."`,
        `"I remember her coat, though. Green. A truly criminal green."`,
      ] },
      { minTrust: 2, title: `Green Coat`, lines: [
        `He laughs at something Maren says, then stops, like the laugh was borrowed.`,
        `"She laughed like that. Too loud, all at once. I used to shush her in the Ossuary."`,
        `"The dead never minded. I should have let her."`,
      ] },
      { minTrust: 4, title: `Wicks`, lines: [
        `"Every lantern down there is a promise. 'I won't let you go dark.'"`,
        `"Most people broke it. I'm not judging. I forgot my own daughter. I'm in no position to judge a candle."`,
      ] },
      { minTrust: 6, title: `The Name`, lines: [
        `He holds out a scrap of lantern-paper. One word, half burned.`,
        `"Found it in the Ossuary. I think it's hers. I haven't read it."`,
        `"If I remember her, I don't think I'll stay. So. No pressure. Tell me what to do."`,
      ] },
    ],
    endings: {
      remember: { title: `Her Name Was Liesl`, leaves: true, dies: true, lines: [
        `You read the name aloud. Ivo closes his eyes. "Liesl. Of course. Liesl."`,
        `He lights the lantern he's carried since you met him and sets it on the highest shelf.`,
        `By morning he's gone. The lantern hasn't gone out since. Of course it hasn't. He trimmed the wick.`,
      ] },
      forget: { title: `The Unread Name`, leaves: false, dies: false, lines: [
        `You fold the paper into his coat pocket, unread. "Not yet."`,
        `He nods, relieved and ashamed at once. He stays.`,
        `Some nights he holds the paper near the fire. Never close enough to burn.`,
      ] },
    },
  },
  sela: {
    id: 'sela', name: 'Sela', title: 'the cartographer', tint: 0xc9b4ff, weapon: 'compass blade', arrivesAfter: 'maren',
    stanceStyle: { vanguard: 'cuts precise lines through the enemy', bulwark: 'marks the ground and holds it', tending: 'charts a safe path and pulls you back to it' },
    bio: `Maps rooms that no longer exist. Her maps are always right, which is the worst part.`,
    scenes: [
      { minTrust: 0, title: `The Cartographer`, lines: [
        `A woman with ink to her elbows waits at the Archive door. "You're the Bearer. I've drawn you twice. You were taller."`,
        `"I map what's lost. The Reach is shrinking. Someone should write down what used to be there."`,
      ] },
      { minTrust: 3, title: `Margins`, lines: [
        `Sela shows you a map of the Archive. In the margin, tiny and neat: "Maren's rope, by the door."`,
        `"I write down the small things. Nobody else does." A pause. "Also, you're standing on a trapdoor. Kidding. Probably."`,
      ] },
    ],
    endings: {},
  },
};

export type BarkEvent = 'start' | 'clear' | 'hurt' | 'down' | 'guardian' | 'home' | 'echo';
/** Short combat and camp quips. One line, a few seconds on screen. */
export const BARKS: Record<CompanionId, Record<BarkEvent, string[]>> = {
  maren: {
    start: [`Same as always. Hit the sad ones until they stop being sad.`, `Stay close. I'm not rowing you back.`, `Smells like old grief in here. And mildew.`, `Eyes up. The dead don't knock.`],
    clear: [`Next.`, `That's one fare I won't collect.`, `They had it coming. Probably. Centuries ago.`, `Tidy. Let's not stay for tea.`, `Rest easy. Somewhere drier.`],
    hurt: [`You're leaking, Bearer.`, `Don't die. The floor's cold and you complain.`, `Less bleeding, more stabbing.`],
    down: [`Up. Now. I don't do eulogies.`, `Somebody's napping on the job.`],
    guardian: [`Big one. Sad one. Usual combination.`, `Whatever you lost, friend, it isn't here.`],
    home: [`Home. Such as it is.`, `Fire's still going. Good.`, `Boots off before the hearth. I mean it.`],
    echo: [`Go on. I'll keep watch. Don't cry where I can see.`],
  },
  ivo: {
    start: [`Lovely place. Needs more lanterns. Everywhere needs more lanterns.`, `I've definitely been here before. Or somewhere with walls.`, `Right behind you! Mostly behind you.`, `Mind the bones. They were people. Rude to step on people.`],
    clear: [`Did we win? We won. I think we won.`, `Rest well, whoever you were. Sorry about the face.`, `Forty years of trimming wicks. Turns out it's good cardio.`, `I'll remember this room. Probably.`],
    hurt: [`Bearer, you're the colour of a bad candle.`, `Should we retreat? Strategically? With dignity?`, `That looks like it hurt. Did it hurt? It looked like it hurt.`],
    down: [`Ah. Someone's gone dim.`, `Don't worry, I'll do the brave part. Where's the brave part?`],
    guardian: [`Oh, that's big. That's very big. Do they always get bigger?`, `I'd light a lantern for that one. Several. A bonfire.`],
    home: [`Home! I remembered the way. Don't tell Maren it was luck.`, `The hearth. I'll sit by it and forget something.`],
    echo: [`Memories are like wicks. Trim them gently.`],
  },
  sela: {
    start: [`Room's eleven paces shorter than my map says. Somebody's lying.`, `Noted: hostile. Again.`, `I've drawn this room. It had fewer monsters.`],
    clear: [`Map updated. Fewer monsters. Better map.`, `Clean. I'll mark it with a little star.`, `That one was on my chart as "probably fine".`],
    hurt: [`You're losing blood. I'll note where.`, `Please don't die mid-sketch.`],
    down: [`Companion down. Correcting the map.`],
    guardian: [`I labelled that one "absolutely not".`],
    home: [`The Archive. Exactly where I left it. Unlike everything else.`],
    echo: [`Write down what they say. Nobody else will.`],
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
  { id: 'ash-reader', biome: 'ashen', title: "The Last Reader", question: "Who remembers the books?",
    text: "An old man reads aloud to an empty room. The pages crumble as he turns them. He keeps going anyway.",
    choices: [
      { label: "Sit and listen to the end", result: "He finishes, closes the book and nods at you. Best audience he's had in a century. Only audience, too.", effect: { region: 1, trust: { ivo: 1 } } },
      { label: "Pocket a page that hasn't burned", result: "He doesn't notice. The page is warm. You feel like you shoplifted from a funeral.", effect: { fragments: 3, region: -1 } },
    ] },
  { id: 'ash-children', biome: 'ashen', title: "Counting Stairs", question: "How many stairs were there?",
    text: "A girl counts the stairs of a burned library. Forty. She starts over. \"Forty-one,\" she insists. The last step isn't there.",
    choices: [
      { label: "Count the last step with her", result: "\"Forty-one!\" you say together. She laughs and is gone. The stair is there after all. Architecture is mostly belief.", effect: { region: 1, trust: { maren: 1 } } },
      { label: "Tell her the stair is gone", result: "She nods, very serious, and sits on step forty. Still there when you leave. Waiting for the stair to come around.", effect: { xp: 30 } },
    ] },
  { id: 'ash-letter', biome: 'ashen', title: "The Unsent Letter", question: "Should some letters stay unsent?",
    text: "A clerk holds out a letter he wrote forty years ago. The address burned with the Stacks. \"Postage was expensive,\" he explains.",
    choices: [
      { label: "Burn it in his lamp", result: "The smoke goes straight up, like it knows the way. The clerk breathes out for the first time in forty years.", effect: { region: 1 } },
      { label: "Keep it, read it later", result: "You never open it. It sits on an Archive shelf and glows. Very passive-aggressive, for a letter.", effect: { fragments: 2, trust: { ivo: 1 } } },
    ] },
  { id: 'ash-fire', biome: 'ashen', title: "Who Lit the Fire", question: "Does it matter who started it?",
    text: "Two scholars argue over who started the fire. Neither remembers they were brothers. Or that they died carrying the same shelf.",
    choices: [
      { label: "Remind them they were brothers", result: "The shouting stops. They look at their sooty hands, then at each other. \"...You still owe me a book.\"", effect: { region: 1, trust: { maren: 1, ivo: 1 } } },
      { label: "Let them argue", result: "Their voices follow you down the hall. Some arguments outlive the people. Most, actually.", effect: { xp: 20, region: -1 } },
    ] },
  { id: 'ash-index', biome: 'ashen', title: "The Index", question: "What's worth saving?",
    text: "A librarian saved one card from every drawer: ten thousand titles. Now she can carry one. She asks you to pick.",
    choices: [
      { label: "\"A book of children's songs\"", result: "She hums one. You know the tune. You have no idea how. Neither does she.", effect: { region: 1, xp: 15 } },
      { label: "\"A history of the Archive\"", result: "She hands you the card. It reads: BEARER, see also: OATH. Ominous cross-referencing.", effect: { fragments: 3, flag: 'oath-hint' } },
    ] },
  { id: 'ash-mourner', biome: 'ashen', title: "The Mourner's Veil", question: "Can grief be put down?",
    text: "The great Husk of the Stacks was a widow once. She stood at a grave in endless rain until the ash buried her.",
    choices: [
      { label: "Tell her the rain has stopped", result: "She looks up. The ash slides off her like a coat. Underneath there's only quiet.", effect: { region: 1, trust: { ivo: 1 } } },
      { label: "Stand in the rain with her", result: "You stand until your bones ache. She doesn't thank you. Grief doesn't send thank-you notes.", effect: { trust: { maren: 1, ivo: 1 } } },
    ] },
  { id: 'ash-ink', biome: 'ashen', title: "Ink and Ash", question: "Who were you, before?",
    text: "On a scorched desk: your handwriting. A list of names, all crossed out but the last. You wrote it. You can't read it.",
    choices: [
      { label: "Squint harder", result: "The letters swim. Something in you says: not yet. Your past self had terrible penmanship.", effect: { xp: 40, flag: 'own-name' } },
      { label: "Cross it out like the others", result: "Your hand does it without hesitating. That scares you more than anything in the Stacks.", effect: { fragments: 4, region: -1 } },
    ] },
  { id: 'ash-garden', biome: 'ashen', title: "The Rooftop Garden", question: "Should anything grow here?",
    text: "Lilies grew back grey from the ash on the library roof. A gardener waters them with a can that's always empty.",
    choices: [
      { label: "Fill her can from your flask", result: "One lily turns white. Just one. She acts like you invented spring.", effect: { region: 1, trust: { maren: 1 } } },
      { label: "Cut a lily to take home", result: "It never wilts. The hearth smells like spring now. Maren pretends not to notice.", effect: { fragments: 2, xp: 10 } },
    ] },

  // Drowned Belfry
  { id: 'bel-toll', biome: 'belfry', title: "The Last Toll", question: "Who rang the bell?",
    text: "A young man climbs the belfry as the flood rises and rings so the town will run. He keeps ringing underwater. You know these knots.",
    choices: [
      { label: "Tell Maren what you saw", result: "She's quiet a long time. \"He always did finish what he started. Idiot.\" She says it like a prayer.", effect: { trust: { maren: 2 }, flag: 'maren-brother' } },
      { label: "Keep it to yourself for now", result: "You carry it home. Some news needs the right moment. And maybe a drink first.", effect: { region: 1, xp: 20 } },
    ] },
  { id: 'bel-choir', biome: 'belfry', title: "The Drowned Choir", question: "Is a song finished if no one hears it?",
    text: "Underwater, a choir sings with no breath behind it. Bubbles rise on the high notes. They're waiting for the conductor to lower his hands.",
    choices: [
      { label: "Lower his hands", result: "The song ends. The water goes still, then slowly starts to drain. Standing ovation from the fish.", effect: { region: 1 } },
      { label: "Let them sing", result: "You stay for the verse. The tune follows you home. It's catchy. Ivo hums it wrong for a week.", effect: { xp: 25, trust: { ivo: 1 } } },
    ] },
  { id: 'bel-ferry', biome: 'belfry', title: "Fare", question: "What is owed for a crossing?",
    text: "A drowned man holds out a coin for a ferry that stopped running. He's been waiting at the landing since the flood.",
    choices: [
      { label: "Ask Maren to row him across", result: "She rows him over in a boat made of memory and refuses the coin. \"Paid long ago.\" Then, quieter: \"First freebie in eleven years.\"", effect: { trust: { maren: 1 }, region: 1 } },
      { label: "Take the coin, point him onward", result: "He walks into the water, unafraid. The coin is warm. It feels like a debt with interest.", effect: { fragments: 3 } },
    ] },
  { id: 'bel-clock', biome: 'belfry', title: "Stopped Clocks", question: "Should the hours start again?",
    text: "Every clock in the Belfry stopped the minute the water reached the bell. A clockmaker winds them. They stop again.",
    choices: [
      { label: "Wind them all at once", result: "For one heartbeat every clock ticks together. Then silence. \"That was all I wanted.\" Easy man to please.", effect: { region: 1, xp: 15 } },
      { label: "Take his key", result: "He lets you. He looks relieved. The key is bronze, like the gears above the Archive. Suspicious.", effect: { fragments: 3, flag: 'bronze-key' } },
    ] },
  { id: 'bel-mother', biome: 'belfry', title: "Above the Water", question: "Who do you save first?",
    text: "A mother holds two children above the rising water. She can lift only one onto the roof. She's been deciding for a very long time.",
    choices: [
      { label: "Take one child yourself", result: "Your arms aren't really there. Neither is the child. But she stops deciding. All three are gone, together.", effect: { region: 1, trust: { maren: 1, ivo: 1 } } },
      { label: "Look away", result: "You couldn't have changed it. You tell yourself that on the way home. You'll tell yourself that a lot.", effect: { xp: 30, region: -1 } },
    ] },
  { id: 'bel-rope', biome: 'belfry', title: "The Brother's Rope", question: "Should Maren keep searching?", arcFinal: 'maren',
    requires: { trust: ['maren', 6] },
    text: "A rope rises from the black water, tied in knots Maren would know anywhere. Something on the other end is holding on.",
    choices: [
      { label: "Tell her to let go", result: "She cuts the rope at the waterline and keeps her length. \"Enough,\" she whispers. \"That's enough.\"", effect: { ending: { companion: 'maren', ending: 'peace' }, region: 1 } },
      { label: "Tell her to follow it", result: "She wraps it twice around her wrist. \"See you on the other side, Bearer.\" She doesn't say which side.", effect: { ending: { companion: 'maren', ending: 'search' } } },
    ] },
  { id: 'bel-wedding', biome: 'belfry', title: "The Wedding Bell", question: "Is joy worth remembering?",
    text: "A bride waits on the belfry steps in a dress gone green with water. The groom is late. He's always late.",
    choices: [
      { label: "Ring the bell for her", result: "It rings cracked and beautiful. She turns, laughing, and someone you can't see takes her hand. Fashionably late, then.", effect: { region: 1, xp: 15 } },
      { label: "Tell her he isn't coming", result: "She already knew. She thanks you for saying it out loud. Then she walks down the steps into the water.", effect: { trust: { ivo: 1 }, fragments: 2 } },
    ] },
  { id: 'bel-keeper', biome: 'belfry', title: "Keeper of the Hours", question: "Was it waiting for you?",
    text: "The Bellkeeper, as it was: a bronze servant keeping time for a kneeling guard. The guard had your stance. Your sword. The guard left.",
    choices: [
      { label: "Kneel where the guard knelt", result: "The stone is worn to the shape of your knees. Far away, the Archive turns a great gear. No pressure.", effect: { xp: 40, flag: 'oath-kneel' } },
      { label: "Tell the Bellkeeper to rest", result: "Its bronze head bows. The tolling stops. The whole Belfry breathes out.", effect: { region: 1, fragments: 2 } },
    ] },
  { id: 'bel-swimmer', biome: 'belfry', title: "The Swimmer", question: "How far is far enough?",
    text: "The fastest swimmer in town is still racing for the far shore. The shore is gone. She won't stop until she gets there.",
    choices: [
      { label: "Tell her she made it", result: "She stops and floats, finally resting. Kindest lie you've told in ages. Maren approves, loudly.", effect: { region: 1, trust: { maren: 1 } } },
      { label: "Swim beside her a while", result: "You swim until your arms burn. She grins and keeps going. You lose. Badly.", effect: { xp: 25 } },
    ] },

  // Lantern Ossuary
  { id: 'oss-promise', biome: 'ossuary', title: "A Promise Kept", question: "Who keeps the lights?",
    text: "Every evening a widow climbs to the highest niche to light her husband's lantern. His bones were moved years ago.",
    choices: [
      { label: "Light it with her", result: "Two hands, one taper. The flame climbs higher than it should. She bows and toddles off to bed.", effect: { region: 1, trust: { ivo: 1 } } },
      { label: "Tell her his bones are gone", result: "She pats your hand. \"I know, dear. I'm not lighting it for him.\"", effect: { xp: 25 } },
    ] },
  { id: 'oss-painter', biome: 'ossuary', title: "The Skull Painter", question: "What should we look like when we're gone?",
    text: "A painter decorates skulls with flowers and names, so no one is just bone. He's run out of names. He asks you for one.",
    choices: [
      { label: "Give him the name on your plaque", result: "\"BEARER,\" he paints in gold. Then he frowns. \"This one isn't dead yet. Weird.\"", effect: { xp: 30, flag: 'bearer-skull' } },
      { label: "Give him Ivo's name", result: "Ivo sees it and laughs. A real laugh, too loud, all at once. Then: \"Is my forehead really that big?\"", effect: { trust: { ivo: 2 }, region: 1 } },
    ] },
  { id: 'oss-moths', biome: 'ossuary', title: "Moths", question: "Is a small light worth keeping?",
    text: "A boy catches lantern moths for his sister, who fears the dark. He's been at it a hundred years. The jar is full. She's long gone.",
    choices: [
      { label: "Help him open the jar", result: "The moths pour out like a river of soft light and settle on every dark lantern in the hall.", effect: { region: 1, xp: 15 } },
      { label: "Carry the jar home", result: "It sits on the hearth. On bad nights you can read by it. Ivo calls it \"the competition\".", effect: { fragments: 3 } },
    ] },
  { id: 'oss-warden', biome: 'ossuary', title: "The Last Warden", question: "What does a guard do with nothing left to guard?",
    text: "The Warden stood at the gate while the town buried its dead. The town stopped coming. It's still standing there, shield up.",
    choices: [
      { label: "Relieve it of duty", result: "Old words come out of you, ones you didn't know you knew. The shield lowers like a held breath let go.", effect: { region: 1, flag: 'oath-words' } },
      { label: "Salute and walk on", result: "It doesn't salute back. Its shield tracks you out of sight. Rude, but professional.", effect: { xp: 30, trust: { maren: 1 } } },
    ] },
  { id: 'oss-name', biome: 'ossuary', title: "The Half-Burned Name", question: "Should Ivo remember?", arcFinal: 'ivo',
    requires: { trust: ['ivo', 6] },
    text: "In the one lantern Ivo could never light, there's a scrap of paper with a name on it. Ivo stands behind you, not breathing.",
    choices: [
      { label: "Read him the name", result: "You read it aloud. His face changes slowly, like a lantern lit from inside.", effect: { ending: { companion: 'ivo', ending: 'remember' }, region: 1 } },
      { label: "Keep it from him, for now", result: "You fold it into his coat. \"Not yet.\" He nods. You both pretend that's kinder.", effect: { ending: { companion: 'ivo', ending: 'forget' } } },
    ] },
  { id: 'oss-bones', biome: 'ossuary', title: "Sorting", question: "Does it matter whose bones are whose?",
    text: "A gravedigger spent decades putting collapsed skeletons back together. She's almost done. There's one bone left over.",
    choices: [
      { label: "Tell her it's hers", result: "She looks at her own bony hand and laughs. Then she lies down, at last, among the people she put back together.", effect: { region: 1, xp: 15 } },
      { label: "Help her look for its owner", result: "You search until your eyes ache. No luck. Ivo suggests \"a very tall cat\". She thanks you anyway.", effect: { trust: { ivo: 1, maren: 1 } } },
    ] },
  { id: 'oss-candle', biome: 'ossuary', title: "Vigil", question: "How long should anyone mourn?",
    text: "An old couple keep vigil for a son lost in a war nobody remembers. The candle's burned to the brass. They're waiting for permission to stop.",
    choices: [
      { label: "Give them permission", result: "They blow it out together, holding hands. The smoke curls into the shape of a boy, waving.", effect: { region: 1, trust: { ivo: 1 } } },
      { label: "Give them a new candle", result: "They light it, grateful. You wonder if that was right. You'll wonder for a long time.", effect: { fragments: 2, xp: 15 } },
    ] },
  { id: 'oss-mirror', biome: 'ossuary', title: "The Lantern Mirror", question: "Who's under the hood?",
    text: "A polished lantern shows your face for the first time since you woke. It's not quite a face yet. It gets clearer every time you die.",
    choices: [
      { label: "Look until it's clear", result: "For one breath: a stranger with tired eyes and an oath on their lips. Then the flame gutters. Decent cheekbones, at least.", effect: { xp: 40, flag: 'saw-face' } },
      { label: "Cover the lantern", result: "Some answers should arrive in their own time. Also, you weren't ready for the hair.", effect: { fragments: 3 } },
    ] },
];

/** Lore entries carried over from v0.4, plus new ones unlocked by progress. */
export interface Lore { id: string; title: string; body: string; threshold?: number; flag?: string }
export const LORE: Lore[] = [
  { id: 'waking', title: 'The First Waking', threshold: 0, body: "You wake on cold stone with dust in your mouth and no name in it. A cracked plaque at your feet says BEARER. The sword beside it fits your hand like it's been there a thousand years. It probably has." },
  { id: 'shelves', title: 'Why the Shelves Are Empty', threshold: 4, body: "Every fragment you bring home lands on a shelf and glows. The Archive once kept every memory of the dead, until the great mechanism broke and spilled them across the Reach. The Husks aren't monsters. They're people still looking for what they lost." },
  { id: 'returning', title: 'On Returning', threshold: 10, body: "Dying doesn't hurt the way it should. A fall, then the stone floor, again. The Archive isn't reviving you. It's remembering you, a bit more each time. One day the copy will match the original. You'd like to meet them." },
  { id: 'oath-1', title: 'Oath Fragment I: The Bell', flag: 'bellkeeper-down', body: "The Bellkeeper falls silent and a memory surfaces: you, kneeling in a bronze hall, swearing to keep the hours when no one else could. On its broken rim someone carved BEARER. It wasn't guarding the realm from you. It was waiting for you." },
  { id: 'mechanism', title: 'The Mechanism Above', threshold: 20, body: "High in the Archive: a ring of bronze teeth as wide as a town square. One tooth is snapped clean through, smooth, like it was done on purpose. Footprints in the dust, your size, walk away from it. Hm." },
  { id: 'companions', title: 'The Ones Who Stay', threshold: 30, body: "The Archive keeps more than the dead. It keeps the ones who refused to go: a ferrywoman with a rope, a lamplighter with no oil. Did it bring them here for you, or you for them? Nobody filled out the paperwork." },
  { id: 'oath-2', title: 'Oath Fragment II: The Words', flag: 'oath-words', body: "The Warden's words come back at night: \"Stand down. The hours are kept.\" You said them once, to a hall full of wardens. You promised to return before the mechanism wound down. You did not return." },
  { id: 'reach', title: 'The Sundered Reach', threshold: 45, body: "From the highest window you can see the whole Reach: the Stacks smouldering, the Belfry spire above black water, the Ossuary's lanterns in the hills. Each one changes a little every time you come home. Some heal. Some fade. All because you went." },
];

/** Camp lines for the closing glimpse of the next unresolved Echo. */
export const GLIMPSE = [
  "The fire burns low. Somewhere in the {biome}, a voice is asking a question.",
  "In the embers: the {biome}, and someone who's been waiting a very long time.",
  "You dream of the {biome}. Someone asks: {question}",
];

export const STATE_LABEL: Record<RegionState, string> = { thriving: 'Healing', struggling: 'Struggling', lost: 'Fading' };
