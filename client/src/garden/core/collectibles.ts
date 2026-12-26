import type { CollectibleItemDef, CollectibleKind } from './types';

/**
 * Hand-curated + well-spaced collectible placements across all 5 connected areas.
 * Bamboo shoots also feed Zuno! Golden leaves unlock the Secret Garden quest.
 */
export const GARDEN_COLLECTIBLES: readonly CollectibleItemDef[] = [
  // Golden Leaves (7 total — find 5 to complete the quest)
  { id: 'leaf-1', kind: 'golden_leaf', x: -3.2, z: 21.0, yOffset: 0.9, areaId: 'entrance', label: 'Golden Leaf' },
  { id: 'leaf-2', kind: 'golden_leaf', x: -13.5, z: 7.2, yOffset: 1.0, areaId: 'waterfall', label: 'Golden Leaf' },
  { id: 'leaf-3', kind: 'golden_leaf', x: -29.2, z: -3.5, yOffset: 1.0, areaId: 'waterfall', label: 'Golden Leaf' },
  { id: 'leaf-4', kind: 'golden_leaf', x: 18.5, z: 5.5, yOffset: 0.95, areaId: 'bamboo', label: 'Golden Leaf' },
  { id: 'leaf-5', kind: 'golden_leaf', x: 27.5, z: -6.2, yOffset: 1.0, areaId: 'bamboo', label: 'Golden Leaf' },
  { id: 'leaf-6', kind: 'golden_leaf', x: 6.0, z: -26.0, yOffset: 4.5, areaId: 'treehouse', label: 'Canopy Leaf' },
  { id: 'leaf-7', kind: 'golden_leaf', x: -22.5, z: -31.5, yOffset: 1.1, areaId: 'secret', label: 'Sanctuary Leaf' },

  // Fresh Bamboo (Zuno's food resource!)
  { id: 'bamboo-1', kind: 'bamboo', x: 5.2, z: 16.5, yOffset: 0.65, areaId: 'entrance', label: 'Fresh Bamboo' },
  { id: 'bamboo-2', kind: 'bamboo', x: 12.2, z: 10.0, yOffset: 0.65, areaId: 'bamboo', label: 'Fresh Bamboo' },
  { id: 'bamboo-3', kind: 'bamboo', x: 21.5, z: 1.2, yOffset: 0.65, areaId: 'bamboo', label: 'Fresh Bamboo' },
  { id: 'bamboo-4', kind: 'bamboo', x: 26.8, z: 4.8, yOffset: 0.65, areaId: 'bamboo', label: 'Fresh Bamboo' },
  { id: 'bamboo-5', kind: 'bamboo', x: 24.5, z: -9.0, yOffset: 0.65, areaId: 'bamboo', label: 'Fresh Bamboo' },
  { id: 'bamboo-6', kind: 'bamboo', x: -16.8, z: -9.5, yOffset: 0.65, areaId: 'waterfall', label: 'Fresh Bamboo' },

  // Blossom Flowers
  { id: 'flower-1', kind: 'flower', x: -6.2, z: 19.2, yOffset: 0.55, areaId: 'entrance', label: 'Sun Blossom' },
  { id: 'flower-2', kind: 'flower', x: 7.4, z: 19.8, yOffset: 0.55, areaId: 'entrance', label: 'Petal Blossom' },
  { id: 'flower-3', kind: 'flower', x: -15.5, z: 0.5, yOffset: 0.55, areaId: 'waterfall', label: 'Mist Lily' },
  { id: 'flower-4', kind: 'flower', x: -27.2, z: -12.8, yOffset: 0.55, areaId: 'waterfall', label: 'River Orchid' },
  { id: 'flower-5', kind: 'flower', x: 13.8, z: -13.2, yOffset: 0.55, areaId: 'treehouse', label: 'Amber Bloom' },
  { id: 'flower-6', kind: 'flower', x: -28.0, z: -34.2, yOffset: 0.6, areaId: 'secret', label: 'Moon Blossom' },

  // Garden Coins
  { id: 'coin-1', kind: 'coin', x: 0.0, z: 20.5, yOffset: 0.9, areaId: 'entrance', label: 'Garden Coin' },
  { id: 'coin-2', kind: 'coin', x: -21.6, z: -2.6, yOffset: 2.55, areaId: 'waterfall', label: 'Bridge Coin' },
  { id: 'coin-3', kind: 'coin', x: -26.2, z: -8.2, yOffset: 0.9, areaId: 'waterfall', label: 'Garden Coin' },
  { id: 'coin-4', kind: 'coin', x: 16.5, z: 7.2, yOffset: 0.9, areaId: 'bamboo', label: 'Garden Coin' },
  { id: 'coin-5', kind: 'coin', x: 28.5, z: -4.2, yOffset: 0.9, areaId: 'bamboo', label: 'Garden Coin' },
  { id: 'coin-6', kind: 'coin', x: 4.0, z: -4.5, yOffset: 0.9, areaId: 'treehouse', label: 'Garden Coin' },
  { id: 'coin-7', kind: 'coin', x: 8.1, z: -24.5, yOffset: 4.35, areaId: 'treehouse', label: 'Deck Coin' },
  { id: 'coin-8', kind: 'coin', x: -21.2, z: -26.2, yOffset: 0.95, areaId: 'secret', label: 'Ancient Coin' },

  // Rare Crystals (Secret Garden & elevated rewards)
  { id: 'crystal-1', kind: 'crystal', x: -25.5, z: -34.5, yOffset: 1.5, areaId: 'secret', label: 'Starlight Crystal' },
  { id: 'crystal-2', kind: 'crystal', x: -28.8, z: -37.2, yOffset: 1.15, areaId: 'secret', label: 'Aurora Crystal' },
  { id: 'crystal-3', kind: 'crystal', x: -21.8, z: -37.8, yOffset: 1.15, areaId: 'secret', label: 'Prism Crystal' },
  { id: 'crystal-4', kind: 'crystal', x: 6.0, z: -28.8, yOffset: 4.65, areaId: 'treehouse', label: 'Sun Crystal' },
];

export const COLLECTIBLE_BY_ID: Record<string, CollectibleItemDef> = Object.fromEntries(
  GARDEN_COLLECTIBLES.map((c) => [c.id, c]),
);

export function countCollectedByKind(collectedIds: ReadonlySet<string>): Record<CollectibleKind, number> {
  const counts: Record<CollectibleKind, number> = {
    golden_leaf: 0,
    flower: 0,
    coin: 0,
    bamboo: 0,
    crystal: 0,
  };
  for (const id of collectedIds) {
    const def = COLLECTIBLE_BY_ID[id];
    if (def) counts[def.kind]++;
  }
  return counts;
}

export function totalCollectiblesByKind(): Record<CollectibleKind, number> {
  const counts: Record<CollectibleKind, number> = {
    golden_leaf: 0,
    flower: 0,
    coin: 0,
    bamboo: 0,
    crystal: 0,
  };
  for (const def of GARDEN_COLLECTIBLES) {
    counts[def.kind]++;
  }
  return counts;
}
