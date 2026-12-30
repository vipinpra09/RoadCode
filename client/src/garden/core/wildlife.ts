import { SeededRng } from './random';
import { clamp, dampAngle } from './characterMath';
import type { GardenAreaId } from './types';

export type WildlifeSpeciesId =
  | 'deer'
  | 'cow'
  | 'lion'
  | 'brachiosaurus'
  | 'triceratops'
  | 'stegosaurus'
  | 'tyrannosaurus'
  | 'velociraptor'
  | 'pteranodon'
  | 'woolly_mammoth'
  | 'smilodon'
  | 'woolly_rhinoceros'
  | 'arctic_fox'
  | 'snowy_owl'
  | 'yeti'
  | 'tropical_monkey'
  | 'golden_langur';

export type WildlifeCategory =
  | 'sanctuary'
  | 'dinosaur'
  | 'pterosaur'
  | 'ice_age'
  | 'mythical'
  | 'tropical';

export type WildlifeState =
  | 'IDLE'
  | 'WALK'
  | 'GRAZE'
  | 'BROWSE'
  | 'REST'
  | 'DRINK'
  | 'LOOK_AROUND'
  | 'REACT'
  | 'FLEE'
  | 'PATROL'
  | 'HUNT'
  | 'ROAR'
  | 'DEFEND_TERRITORY'
  | 'GLIDE';

export interface SpeciesInfo {
  id: WildlifeSpeciesId;
  name: string;
  emoji: string;
  category: WildlifeCategory;
  classificationLabel: string;
  era: string;
  diet: 'Herbivore' | 'Carnivore' | 'Omnivore';
  habitat: string;
  areaId: GardenAreaId;
  temperament: string;
  behaviorFact: string;
  discoverDist: number;
  photoDist: number;
  dangerRadius?: number;
  warningTitle?: string;
  warningSubtitle?: string;
}

export const SPECIES_CATALOG: Record<WildlifeSpeciesId, SpeciesInfo> = {
  deer: {
    id: 'deer',
    name: 'Meadow Deer',
    emoji: '🦌',
    category: 'sanctuary',
    classificationLabel: 'Sanctuary Mammal',
    era: 'Modern Era',
    diet: 'Herbivore',
    habitat: 'Grand Flower Valley & Emerald Grasslands',
    areaId: 'entrance',
    temperament: 'Gentle & Shy',
    behaviorFact: 'Travels in small graceful herds, grazes among wildflowers, and bounds away when startled.',
    discoverDist: 16,
    photoDist: 18,
  },
  cow: {
    id: 'cow',
    name: 'Highland Cow',
    emoji: '🐄',
    category: 'sanctuary',
    classificationLabel: 'Sanctuary Mammal',
    era: 'Modern Era',
    diet: 'Herbivore',
    habitat: 'Emerald Grasslands & Village Meadows',
    areaId: 'grasslands',
    temperament: 'Calm & Friendly',
    behaviorFact: 'Spends peaceful afternoons grazing in open meadows and resting quietly beside wooden fences.',
    discoverDist: 16,
    photoDist: 18,
  },
  lion: {
    id: 'lion',
    name: 'Savannah Lion',
    emoji: '🦁',
    category: 'sanctuary',
    classificationLabel: 'Sanctuary Mammal',
    era: 'Modern Era',
    diet: 'Carnivore',
    habitat: 'Remote Wild Savannah Valley',
    areaId: 'grasslands',
    temperament: 'Territorial (Observe Safely)',
    behaviorFact: 'Patrols its sunlit valley territory and roars defensively if approached too closely—never attacks unprovoked.',
    discoverDist: 22,
    photoDist: 24,
    dangerRadius: 11.5,
    warningTitle: 'Lion Territory Warning',
    warningSubtitle: 'Give the savannah pride space and photograph safely from outside the boundary.',
  },
  brachiosaurus: {
    id: 'brachiosaurus',
    name: 'Brachiosaurus',
    emoji: '🦕',
    category: 'dinosaur',
    classificationLabel: 'Sauropod Dinosaur',
    era: 'Late Jurassic',
    diet: 'Herbivore',
    habitat: 'Sauropod Valley, Dinosaur Island',
    areaId: 'dinosaur_island',
    temperament: 'Gentle Giant',
    behaviorFact: 'Uses its towering neck and longer forelimbs to browse high treetop ferns while moving in calm, heavy strides.',
    discoverDist: 38,
    photoDist: 44,
  },
  triceratops: {
    id: 'triceratops',
    name: 'Triceratops',
    emoji: '🦏',
    category: 'dinosaur',
    classificationLabel: 'Ceratopsian Dinosaur',
    era: 'Late Cretaceous',
    diet: 'Herbivore',
    habitat: 'Sauropod Valley & Prehistoric Jungle',
    areaId: 'dinosaur_island',
    temperament: 'Steady & Herd-Minded',
    behaviorFact: 'Its broad bony frill and three brow horns help signal herd mates while grazing low cycads and meadow grass.',
    discoverDist: 26,
    photoDist: 30,
  },
  stegosaurus: {
    id: 'stegosaurus',
    name: 'Stegosaurus',
    emoji: '🦎',
    category: 'dinosaur',
    classificationLabel: 'Armored Dinosaur',
    era: 'Late Jurassic',
    diet: 'Herbivore',
    habitat: 'Fossil Canyon & Jungle Fringe',
    areaId: 'dinosaur_island',
    temperament: 'Calm & Unhurried',
    behaviorFact: 'Carries alternating diamond dorsal plates for display and thermoregulation, plus a spiked tail held clear of ferns.',
    discoverDist: 26,
    photoDist: 30,
  },
  tyrannosaurus: {
    id: 'tyrannosaurus',
    name: 'Tyrannosaurus rex',
    emoji: '🦖',
    category: 'dinosaur',
    classificationLabel: 'Theropod Dinosaur',
    era: 'Late Cretaceous',
    diet: 'Carnivore',
    habitat: 'Volcanic Ridge Saddle, Dinosaur Island',
    areaId: 'dinosaur_island',
    temperament: 'Territorial (Observe From Afar)',
    behaviorFact: 'Patrols its basalt territory with thunderous footsteps and issues a warning roar if visitors step too close—this is a peaceful sanctuary, so step back safely.',
    discoverDist: 34,
    photoDist: 38,
    dangerRadius: 15.5,
    warningTitle: 'T. rex Territory Warning',
    warningSubtitle: 'Step back toward Sauropod Valley or the ridge lookout to observe safely with Zuno.',
  },
  velociraptor: {
    id: 'velociraptor',
    name: 'Velociraptor',
    emoji: '🪶',
    category: 'dinosaur',
    classificationLabel: 'Feathered Dromaeosaur',
    era: 'Late Cretaceous',
    diet: 'Carnivore',
    habitat: 'Raptor Forest, Dinosaur Island',
    areaId: 'dinosaur_island',
    temperament: 'Curious & Shy',
    behaviorFact: 'Compact, agile, and covered in warm insulating feathers. It watches cautiously from behind dense forest trunks and darts back when crowded.',
    discoverDist: 22,
    photoDist: 26,
  },
  pteranodon: {
    id: 'pteranodon',
    name: 'Pteranodon',
    emoji: '🦅',
    category: 'pterosaur',
    classificationLabel: 'Flying Prehistoric Reptile (NOT a dinosaur)',
    era: 'Late Cretaceous',
    diet: 'Carnivore',
    habitat: 'Skies above Waterfall Lagoon & Volcanic Ridge',
    areaId: 'dinosaur_island',
    temperament: 'Soaring & Peaceful',
    behaviorFact: 'A large crested pterosaur—a flying prehistoric reptile rather than a true dinosaur—that rides warm updrafts above the island cliffs.',
    discoverDist: 44,
    photoDist: 52,
  },
  woolly_mammoth: {
    id: 'woolly_mammoth',
    name: 'Woolly Mammoth',
    emoji: '🦣',
    category: 'ice_age',
    classificationLabel: 'Ice Age Elephantid',
    era: 'Pleistocene (Ice Age)',
    diet: 'Herbivore',
    habitat: 'Mammoth Valley, Frostbound Island',
    areaId: 'frostbound_island',
    temperament: 'Gentle Herd Giant',
    behaviorFact: 'Thick shaggy coats and towering curved ivory tusks shield these calm giants as they sweep snow away to graze in close-knit family herds.',
    discoverDist: 34,
    photoDist: 40,
  },
  smilodon: {
    id: 'smilodon',
    name: 'Smilodon',
    emoji: '🐅',
    category: 'ice_age',
    classificationLabel: 'Saber-Toothed Cat (Felidae)',
    era: 'Pleistocene (Ice Age)',
    diet: 'Carnivore',
    habitat: 'Sabertooth Forest, Frostbound Island',
    areaId: 'frostbound_island',
    temperament: 'Territorial (Observe Safely)',
    behaviorFact: 'Built with powerful muscular shoulders and long curved canine teeth, Smilodon stalks quietly among frosted pines and warns visitors to keep a respectful distance.',
    discoverDist: 26,
    photoDist: 32,
    dangerRadius: 12.5,
    warningTitle: 'Smilodon Territory Warning',
    warningSubtitle: 'Give the saber-toothed cat room among the frosted pines and photograph safely from afar.',
  },
  woolly_rhinoceros: {
    id: 'woolly_rhinoceros',
    name: 'Woolly Rhinoceros',
    emoji: '🦏',
    category: 'ice_age',
    classificationLabel: 'Ice Age Perissodactyl',
    era: 'Pleistocene (Ice Age)',
    diet: 'Herbivore',
    habitat: 'Mammoth Valley Edge, Frostbound Island',
    areaId: 'frostbound_island',
    temperament: 'Sturdy & Calm',
    behaviorFact: 'Covered in dense rust-brown wool with two prominent keratin horns, it uses its broad front horn like a plow across frozen steppe meadows.',
    discoverDist: 26,
    photoDist: 32,
  },
  arctic_fox: {
    id: 'arctic_fox',
    name: 'Arctic Fox',
    emoji: '🦊',
    category: 'ice_age',
    classificationLabel: 'Polar Canid',
    era: 'Pleistocene–Modern',
    diet: 'Carnivore',
    habitat: 'Frosthaven Village Fringe & Sabertooth Forest',
    areaId: 'frostbound_island',
    temperament: 'Playful & Quick',
    behaviorFact: 'Its fluffy snow-white winter coat and bushy tail act as insulation as it bounds playfully between snowdrifts and frosted boulders.',
    discoverDist: 20,
    photoDist: 24,
  },
  snowy_owl: {
    id: 'snowy_owl',
    name: 'Snowy Owl',
    emoji: '🦉',
    category: 'ice_age',
    classificationLabel: 'Arctic Raptor (Bird)',
    era: 'Pleistocene–Modern',
    diet: 'Carnivore',
    habitat: 'Sabertooth Forest Pines & Frozen Crystal Lake',
    areaId: 'frostbound_island',
    temperament: 'Watchful & Serene',
    behaviorFact: 'Rests silently on high snow-draped pine perches before taking smooth, nearly soundless flights across Frozen Crystal Lake.',
    discoverDist: 30,
    photoDist: 36,
  },
  yeti: {
    id: 'yeti',
    name: 'Frostbound Yeti',
    emoji: '👣',
    category: 'mythical',
    classificationLabel: 'Mythical Creature (Folklore — NOT a real species)',
    era: 'Legend & Folklore',
    diet: 'Omnivore',
    habitat: "Yeti's Peak, Frostbound Island",
    areaId: 'frostbound_island',
    temperament: 'Mysterious, Rare & Peaceful',
    behaviorFact: 'A mythical snow-dwelling legend spotted only amidst swirling summit mist. Leave giant footprints alone and Zuno will wave calmly from the lookout!',
    discoverDist: 12,
    photoDist: 28,
  },
  tropical_monkey: {
    id: 'tropical_monkey',
    name: 'Paradise Macaque',
    emoji: '🐒',
    category: 'tropical',
    classificationLabel: 'Tropical Rainforest Primate',
    era: 'Modern Era',
    diet: 'Omnivore',
    habitat: 'Golden Banana Grove & Papaya Terrace, Monkey Paradise',
    areaId: 'monkey_paradise',
    temperament: 'Playful, Curious & Banana-Loving',
    behaviorFact: 'Climbs banana and papaya trees, swings between canopy vines, peels ripe bananas before eating, grooms troop mates, and climbs back up high when startled!',
    discoverDist: 20,
    photoDist: 26,
  },
  golden_langur: {
    id: 'golden_langur',
    name: 'Golden Sanctuary Langur',
    emoji: '🐵',
    category: 'tropical',
    classificationLabel: 'Rare Canopy Primate',
    era: 'Modern Era',
    diet: 'Herbivore',
    habitat: 'Hidden Monkey Sanctuary, Monkey Paradise',
    areaId: 'monkey_paradise',
    temperament: 'Serene, Wise & Gentle',
    behaviorFact: 'A rare creamy-golden rainforest primate that watches peacefully over the lantern-lit Hidden Monkey Sanctuary beside Twin Falls Gorge.',
    discoverDist: 16,
    photoDist: 24,
  },
};

export const ALL_SPECIES_IDS = Object.keys(SPECIES_CATALOG) as WildlifeSpeciesId[];

export interface WildlifeSpawnDef {
  id: string;
  species: WildlifeSpeciesId;
  homeX: number;
  homeZ: number;
  territoryRadius: number;
  variant?: number; // antlers, spot color, mane tone, plumage tint
  flightAltitude?: number;
}

export const WILDLIFE_SPAWNS: readonly WildlifeSpawnDef[] = [
  // Deer herd in Grand Flower Valley & forest clearing
  { id: 'deer-1', species: 'deer', homeX: -14, homeZ: 28, territoryRadius: 11, variant: 1 },
  { id: 'deer-2', species: 'deer', homeX: -18, homeZ: 31, territoryRadius: 11, variant: 0 },
  { id: 'deer-3', species: 'deer', homeX: -11, homeZ: 34, territoryRadius: 11, variant: 0 },
  // Second small deer pair near Waterfall north meadow
  { id: 'deer-4', species: 'deer', homeX: -15, homeZ: -12, territoryRadius: 9, variant: 1 },
  { id: 'deer-5', species: 'deer', homeX: -12, homeZ: -14, territoryRadius: 9, variant: 0 },

  // Peaceful Cow herd in Emerald Grasslands
  { id: 'cow-1', species: 'cow', homeX: 34, homeZ: 32, territoryRadius: 12, variant: 0 },
  { id: 'cow-2', species: 'cow', homeX: 39, homeZ: 36, territoryRadius: 12, variant: 1 },
  { id: 'cow-3', species: 'cow', homeX: 43, homeZ: 30, territoryRadius: 12, variant: 0 },
  { id: 'cow-4', species: 'cow', homeX: 22, homeZ: 26, territoryRadius: 10, variant: 1 },

  // Lions patrolling their dedicated remote Savannah Valley (safe territory boundary)
  { id: 'lion-1', species: 'lion', homeX: 62, homeZ: 24, territoryRadius: 15, variant: 1 },
  { id: 'lion-2', species: 'lion', homeX: 66, homeZ: 18, territoryRadius: 14, variant: 0 },

  // ── Dinosaur Island Prehistoric Ecosystem ─────────────────────────────────
  // Sauropod Valley — gentle towering Brachiosaurus herd visible from overlook
  { id: 'brach-1', species: 'brachiosaurus', homeX: -196, homeZ: -141, territoryRadius: 10, variant: 0 },
  { id: 'brach-2', species: 'brachiosaurus', homeX: -205, homeZ: -133, territoryRadius: 9, variant: 1 },
  { id: 'brach-3', species: 'brachiosaurus', homeX: -190, homeZ: -148, territoryRadius: 8.5, variant: 0 },

  // Triceratops grazing herds
  { id: 'tric-1', species: 'triceratops', homeX: -183, homeZ: -125, territoryRadius: 8.5, variant: 0 },
  { id: 'tric-2', species: 'triceratops', homeX: -188, homeZ: -144, territoryRadius: 8, variant: 1 },
  { id: 'tric-3', species: 'triceratops', homeX: -178, homeZ: -118, territoryRadius: 7.5, variant: 0 },

  // Stegosaurus roaming calmly near Fossil Canyon & jungle edge
  { id: 'steg-1', species: 'stegosaurus', homeX: -188, homeZ: -162, territoryRadius: 8.5, variant: 0 },
  { id: 'steg-2', species: 'stegosaurus', homeX: -196, homeZ: -114, territoryRadius: 7.5, variant: 1 },

  // Tyrannosaurus rex — territorial patrol near Volcanic Ridge saddle (safe radius!)
  { id: 'trex-1', species: 'tyrannosaurus', homeX: -214, homeZ: -157, territoryRadius: 9.5, variant: 0 },

  // Velociraptor — feathered woodland scouts in Raptor Forest
  { id: 'raptor-1', species: 'velociraptor', homeX: -230, homeZ: -118, territoryRadius: 9.5, variant: 0 },
  { id: 'raptor-2', species: 'velociraptor', homeX: -235, homeZ: -126, territoryRadius: 8.5, variant: 1 },
  { id: 'raptor-3', species: 'velociraptor', homeX: -226, homeZ: -130, territoryRadius: 8.5, variant: 0 },

  // Pteranodon — soaring flying prehistoric reptiles (NOT dinosaurs)
  { id: 'ptera-1', species: 'pteranodon', homeX: -208, homeZ: -134, territoryRadius: 24, variant: 0, flightAltitude: 19 },
  { id: 'ptera-2', species: 'pteranodon', homeX: -204, homeZ: -112, territoryRadius: 20, variant: 1, flightAltitude: 16.5 },

  // ── Frostbound Island — The Ice Age Wildlife Ecosystem ────────────────────
  // Woolly Mammoth family herd roaming Mammoth Valley
  { id: 'mammoth-1', species: 'woolly_mammoth', homeX: -28, homeZ: 196, territoryRadius: 9.5, variant: 0 },
  { id: 'mammoth-2', species: 'woolly_mammoth', homeX: -35, homeZ: 189, territoryRadius: 9.0, variant: 1 },
  { id: 'mammoth-3', species: 'woolly_mammoth', homeX: -22, homeZ: 203, territoryRadius: 8.5, variant: 0 },

  // Woolly Rhinoceros grazing alongside Mammoth Valley rim
  { id: 'rhino-1', species: 'woolly_rhinoceros', homeX: -19, homeZ: 191, territoryRadius: 8.0, variant: 0 },
  { id: 'rhino-2', species: 'woolly_rhinoceros', homeX: -34, homeZ: 206, territoryRadius: 7.5, variant: 1 },

  // Smilodon stalking peacefully inside Sabertooth Forest
  { id: 'smilodon-1', species: 'smilodon', homeX: 25, homeZ: 186, territoryRadius: 9.5, variant: 0 },
  { id: 'smilodon-2', species: 'smilodon', homeX: 30, homeZ: 176, territoryRadius: 8.5, variant: 1 },

  // Arctic Foxes darting playfully around Frosthaven edge & forest trail
  { id: 'fox-1', species: 'arctic_fox', homeX: 11, homeZ: 171, territoryRadius: 9.0, variant: 0 },
  { id: 'fox-2', species: 'arctic_fox', homeX: -14, homeZ: 175, territoryRadius: 8.5, variant: 1 },
  { id: 'fox-3', species: 'arctic_fox', homeX: 15, homeZ: 198, territoryRadius: 8.0, variant: 0 },

  // Snowy Owls — perched watchfully & periodically gliding over Crystal Lake
  { id: 'owl-1', species: 'snowy_owl', homeX: 21, homeZ: 210, territoryRadius: 15, variant: 0, flightAltitude: 11.5 },
  { id: 'owl-2', species: 'snowy_owl', homeX: 26, homeZ: 184, territoryRadius: 13, variant: 1, flightAltitude: 12.5 },

  // Rare Mythical Yeti dwelling peacefully on Yeti's Peak
  { id: 'yeti-1', species: 'yeti', homeX: -34, homeZ: 236.5, territoryRadius: 5.5, variant: 0 },
];

export type GroundValidPredicate = (x: number, z: number) => boolean;

/**
 * Reusable pure wildlife AI agent shared by sanctuary animals and Dinosaur Island fauna.
 * Zero DOM/Three imports — unit-testable in Node with Vitest.
 */
export class WildlifeAgent {
  readonly def: WildlifeSpawnDef;
  x: number;
  z: number;
  flightY = 0;
  yaw = 0;
  speed = 0;
  state: WildlifeState = 'IDLE';
  warningActive = false;

  private timer = 2.0;
  private flightAngle = 0;
  private targetX: number;
  private targetZ: number;
  private readonly rng: SeededRng;

  constructor(def: WildlifeSpawnDef, seed = 4040) {
    this.def = def;
    this.x = def.homeX;
    this.z = def.homeZ;
    this.targetX = def.homeX;
    this.targetZ = def.homeZ;
    this.rng = new SeededRng(seed);
    this.yaw = this.rng.range(0, Math.PI * 2);
    this.flightAngle = this.rng.range(0, Math.PI * 2);
    this.flightY = def.flightAltitude ?? 18;
    this.timer = this.rng.range(1.2, 4.5);
    if (def.species === 'pteranodon') {
      this.state = 'GLIDE';
    } else if (def.species === 'snowy_owl') {
      this.state = def.variant === 0 ? 'GLIDE' : 'IDLE';
    }
  }

  private pickPointInTerritory(isValidGround?: GroundValidPredicate): void {
    for (let attempt = 0; attempt < 6; attempt++) {
      const a = this.rng.range(0, Math.PI * 2);
      const r = Math.sqrt(this.rng.next()) * this.def.territoryRadius * 0.85;
      const cx = this.def.homeX + Math.cos(a) * r;
      const cz = this.def.homeZ + Math.sin(a) * r;
      if (!isValidGround || isValidGround(cx, cz)) {
        this.targetX = cx;
        this.targetZ = cz;
        return;
      }
    }
    this.targetX = this.def.homeX;
    this.targetZ = this.def.homeZ;
  }

  private tryMove(nextX: number, nextZ: number, isValidGround?: GroundValidPredicate): boolean {
    if (isValidGround && !isValidGround(nextX, nextZ)) {
      return false;
    }
    this.x = nextX;
    this.z = nextZ;
    return true;
  }

  step(
    dt: number,
    playerX: number,
    playerZ: number,
    isValidGround?: GroundValidPredicate,
  ): WildlifeState {
    const clampedDt = Math.min(dt, 0.1);
    this.warningActive = false;

    // ── Pteranodon soaring flight path (flying reptile, above terrain) ──────
    if (this.def.species === 'pteranodon') {
      this.state = 'GLIDE';
      const angularSpeed = 0.22 + (this.def.variant ?? 0) * 0.04;
      this.flightAngle += angularSpeed * clampedDt;
      const rx = this.def.territoryRadius;
      const rz = this.def.territoryRadius * 0.68;
      const nx = this.def.homeX + Math.cos(this.flightAngle) * rx;
      const nz = this.def.homeZ + Math.sin(this.flightAngle) * rz + Math.sin(this.flightAngle * 2) * 3.5;
      const dx = nx - this.x;
      const dz = nz - this.z;
      this.x = nx;
      this.z = nz;
      const baseAlt = this.def.flightAltitude ?? 18;
      this.flightY = baseAlt + Math.sin(this.flightAngle * 2.1 + (this.def.variant ?? 0)) * 2.2;
      this.speed = Math.hypot(dx, dz) / Math.max(clampedDt, 0.001);
      if (Math.hypot(dx, dz) > 0.001) {
        this.yaw = dampAngle(this.yaw, Math.atan2(dx, dz), 4.0, clampedDt);
      }
      return this.state;
    }

    // ── Snowy Owl: alternate serene tree/rock perching and smooth gliding ───
    if (this.def.species === 'snowy_owl') {
      this.timer -= clampedDt;
      if (this.timer <= 0) {
        if (this.state === 'GLIDE') {
          this.state = 'IDLE';
          this.timer = this.rng.range(4.5, 8.0);
        } else {
          this.state = 'GLIDE';
          this.timer = this.rng.range(6.5, 11.5);
        }
      }
      if (this.state === 'GLIDE') {
        this.flightAngle += 0.28 * clampedDt;
        const rx = this.def.territoryRadius;
        const rz = this.def.territoryRadius * 0.72;
        const nx = this.def.homeX + Math.cos(this.flightAngle) * rx;
        const nz = this.def.homeZ + Math.sin(this.flightAngle) * rz;
        const dx = nx - this.x;
        const dz = nz - this.z;
        this.x = nx;
        this.z = nz;
        const baseAlt = this.def.flightAltitude ?? 11.5;
        this.flightY = baseAlt + Math.sin(this.flightAngle * 2.4) * 1.4;
        this.speed = Math.hypot(dx, dz) / Math.max(clampedDt, 0.001);
        if (Math.hypot(dx, dz) > 0.001) {
          this.yaw = dampAngle(this.yaw, Math.atan2(dx, dz), 5.0, clampedDt);
        }
      } else {
        this.speed = 0;
        const faceP = Math.atan2(playerX - this.x, playerZ - this.z);
        this.yaw = dampAngle(this.yaw, faceP, 1.8, clampedDt);
        this.flightY = this.def.variant === 1 ? 5.6 : 4.8;
      }
      return this.state;
    }

    const distToPlayer = Math.hypot(playerX - this.x, playerZ - this.z);

    // ── Territorial Safety Behaviour: Lion, T. rex & Smilodon (never kills!) ─
    if (
      this.def.species === 'lion' ||
      this.def.species === 'tyrannosaurus' ||
      this.def.species === 'smilodon'
    ) {
      const dangerR = SPECIES_CATALOG[this.def.species].dangerRadius ?? 11.5;
      if (distToPlayer < dangerR * 0.72) {
        this.state = 'DEFEND_TERRITORY';
        this.warningActive = true;
        this.speed = 0;
        const faceP = Math.atan2(playerX - this.x, playerZ - this.z);
        this.yaw = dampAngle(this.yaw, faceP, this.def.species === 'tyrannosaurus' ? 3.2 : 5.5, clampedDt);
        return this.state;
      }
      if (distToPlayer < dangerR) {
        this.state = 'ROAR';
        this.warningActive = true;
        this.speed = 0;
        const faceP = Math.atan2(playerX - this.x, playerZ - this.z);
        this.yaw = dampAngle(this.yaw, faceP, this.def.species === 'tyrannosaurus' ? 2.6 : 4.2, clampedDt);
        return this.state;
      }
    }

    // ── Shy / Flee Behaviour: Deer, Velociraptor & playful Arctic Fox ───────
    if (
      (this.def.species === 'deer' && distToPlayer < 6.8) ||
      (this.def.species === 'velociraptor' && distToPlayer < 7.8) ||
      (this.def.species === 'arctic_fox' && distToPlayer < 6.2)
    ) {
      const awayX = this.x - playerX;
      const awayZ = this.z - playerZ;
      const len = Math.hypot(awayX, awayZ) || 1;
      const fleeSpeed =
        this.def.species === 'velociraptor'
          ? 5.9
          : this.def.species === 'arctic_fox'
            ? 5.6
            : 5.4;
      const nextX = this.x + (awayX / len) * fleeSpeed * clampedDt;
      const nextZ = this.z + (awayZ / len) * fleeSpeed * clampedDt;
      const hDist = Math.hypot(nextX - this.def.homeX, nextZ - this.def.homeZ);
      if (hDist <= this.def.territoryRadius * 1.45 && this.tryMove(nextX, nextZ, isValidGround)) {
        this.state = 'FLEE';
        this.speed = fleeSpeed;
      } else {
        this.state = 'REACT';
        this.speed = 0;
      }
      this.yaw = dampAngle(this.yaw, Math.atan2(awayX, awayZ), 8.5, clampedDt);
      this.timer = 1.4;
      return this.state;
    }

    // ── Curious caution for Velociraptor at mid range ───────────────────────
    if (this.def.species === 'velociraptor' && distToPlayer < 13.5) {
      this.state = 'REACT';
      this.speed = 0;
      const faceP = Math.atan2(playerX - this.x, playerZ - this.z);
      this.yaw = dampAngle(this.yaw, faceP, 5.2, clampedDt);
      return this.state;
    }

    // ── Gentle look when player approaches calm herbivores or mythical Yeti ─
    const lookDist =
      this.def.species === 'yeti'
        ? 15.0
        : this.def.species === 'woolly_mammoth'
          ? 10.5
          : this.def.species === 'woolly_rhinoceros'
            ? 7.5
            : this.def.species === 'brachiosaurus'
              ? 9.5
              : this.def.species === 'triceratops' || this.def.species === 'stegosaurus'
                ? 6.5
                : this.def.species === 'cow'
                  ? 5.0
                  : 0;
    if (lookDist > 0 && distToPlayer < lookDist) {
      this.state = this.def.species === 'yeti' && distToPlayer < 9.5 ? 'REACT' : 'LOOK_AROUND';
      this.speed = 0;
      const faceP = Math.atan2(playerX - this.x, playerZ - this.z);
      this.yaw = dampAngle(this.yaw, faceP, this.def.species === 'brachiosaurus' || this.def.species === 'woolly_mammoth' ? 1.15 : 2.6, clampedDt);
      return this.state;
    }

    // ── Normal Autonomous State Timer ───────────────────────────────────────
    this.timer -= clampedDt;
    if (this.timer <= 0) {
      const roll = this.rng.next();
      if (this.def.species === 'lion' || this.def.species === 'tyrannosaurus' || this.def.species === 'smilodon') {
        if (roll < 0.48) {
          this.state = 'PATROL';
          this.pickPointInTerritory(isValidGround);
          this.timer = this.rng.range(4.2, 8.0);
        } else if (roll < 0.72) {
          this.state = 'REST';
          this.timer = this.rng.range(4.2, 7.5);
        } else if (roll < 0.9) {
          this.state = 'LOOK_AROUND';
          this.timer = this.rng.range(2.6, 4.8);
        } else {
          this.state = 'ROAR';
          this.timer = 2.4;
        }
      } else if (this.def.species === 'yeti') {
        if (roll < 0.36) {
          this.state = 'WALK';
          this.pickPointInTerritory(isValidGround);
          this.timer = this.rng.range(3.5, 6.2);
        } else if (roll < 0.66) {
          this.state = 'LOOK_AROUND';
          this.timer = this.rng.range(3.2, 5.5);
        } else if (roll < 0.85) {
          this.state = 'REST';
          this.timer = this.rng.range(4.5, 7.0);
        } else {
          this.state = 'IDLE';
          this.timer = this.rng.range(2.8, 4.8);
        }
      } else if (this.def.species === 'arctic_fox') {
        if (roll < 0.52) {
          this.state = 'PATROL';
          this.pickPointInTerritory(isValidGround);
          this.timer = this.rng.range(2.0, 4.0);
        } else if (roll < 0.78) {
          this.state = 'LOOK_AROUND';
          this.timer = this.rng.range(1.6, 3.0);
        } else {
          this.state = 'REST';
          this.timer = this.rng.range(3.0, 5.0);
        }
      } else if (this.def.species === 'woolly_mammoth') {
        if (roll < 0.38) {
          this.state = 'WALK';
          this.pickPointInTerritory(isValidGround);
          this.timer = this.rng.range(5.0, 9.0);
        } else if (roll < 0.74) {
          this.state = 'GRAZE';
          this.timer = this.rng.range(4.5, 8.0);
        } else if (roll < 0.9) {
          this.state = 'LOOK_AROUND';
          this.timer = this.rng.range(3.2, 5.5);
        } else {
          this.state = 'REST';
          this.timer = this.rng.range(4.8, 8.0);
        }
      } else if (this.def.species === 'brachiosaurus') {
        if (roll < 0.34) {
          this.state = 'WALK';
          this.pickPointInTerritory(isValidGround);
          this.timer = this.rng.range(5.5, 9.5);
        } else if (roll < 0.72) {
          this.state = 'BROWSE';
          this.timer = this.rng.range(4.5, 8.0);
        } else if (roll < 0.9) {
          this.state = 'LOOK_AROUND';
          this.timer = this.rng.range(3.5, 6.0);
        } else {
          this.state = 'REST';
          this.timer = this.rng.range(5.0, 8.5);
        }
      } else if (this.def.species === 'velociraptor') {
        if (roll < 0.56) {
          this.state = 'PATROL';
          this.pickPointInTerritory(isValidGround);
          this.timer = this.rng.range(2.4, 4.8);
        } else if (roll < 0.84) {
          this.state = 'LOOK_AROUND';
          this.timer = this.rng.range(1.8, 3.6);
        } else {
          this.state = 'IDLE';
          this.timer = this.rng.range(1.6, 3.2);
        }
      } else {
        if (roll < 0.36) {
          this.state = 'WALK';
          this.pickPointInTerritory(isValidGround);
          this.timer = this.rng.range(3.5, 7.0);
        } else if (roll < 0.68) {
          this.state = 'GRAZE';
          this.timer = this.rng.range(3.8, 7.0);
        } else if (roll < 0.88) {
          this.state = 'REST';
          this.timer = this.rng.range(4.0, 7.5);
        } else {
          this.state = 'IDLE';
          this.timer = this.rng.range(2.0, 4.0);
        }
      }
    }

    if (this.state === 'WALK' || this.state === 'PATROL') {
      const dx = this.targetX - this.x;
      const dz = this.targetZ - this.z;
      const dist = Math.hypot(dx, dz);
      if (dist > 0.6) {
        const moveSpd =
          this.def.species === 'woolly_mammoth'
            ? 1.25
            : this.def.species === 'woolly_rhinoceros'
              ? 1.35
              : this.def.species === 'smilodon'
                ? 2.4
                : this.def.species === 'arctic_fox'
                  ? 3.4
                  : this.def.species === 'yeti'
                    ? 1.65
                    : this.def.species === 'brachiosaurus'
                      ? 1.15
                      : this.def.species === 'triceratops'
                        ? 1.35
                        : this.def.species === 'stegosaurus'
                          ? 1.2
                          : this.def.species === 'tyrannosaurus'
                            ? 2.25
                            : this.def.species === 'velociraptor'
                              ? 3.1
                              : this.def.species === 'lion'
                                ? 2.1
                                : this.def.species === 'deer'
                                  ? 2.3
                                  : 1.15;
        this.speed = clamp(moveSpd, 0, dist * 2);
        const nextX = this.x + (dx / dist) * this.speed * clampedDt;
        const nextZ = this.z + (dz / dist) * this.speed * clampedDt;
        if (this.tryMove(nextX, nextZ, isValidGround)) {
          this.yaw = dampAngle(
            this.yaw,
            Math.atan2(dx, dz),
            this.def.species === 'brachiosaurus' ? 1.5 : 4.2,
            clampedDt,
          );
        } else {
          this.speed = 0;
          this.pickPointInTerritory(isValidGround);
          this.state = 'LOOK_AROUND';
          this.timer = 1.6;
        }
      } else {
        this.speed = 0;
        this.state =
          this.def.species === 'lion' ||
          this.def.species === 'tyrannosaurus' ||
          this.def.species === 'smilodon' ||
          this.def.species === 'velociraptor' ||
          this.def.species === 'yeti'
            ? 'LOOK_AROUND'
            : this.def.species === 'brachiosaurus'
              ? 'BROWSE'
              : 'GRAZE';
      }
    } else {
      this.speed = 0;
    }

    return this.state;
  }
}
