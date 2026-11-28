export interface AquariumItem {
  id: string;
  name: string;
  kind: "fish" | "decor";
  rarity: string;
  price: number;
  description: string;
  art: string;
  palette: string;
}
export interface AquariumFish {
  id: string;
  itemId: string;
  name: string;
  visible: boolean;
  acquiredAt: string;
  baseline: number;
  completions: number;
  stage: number;
}
export interface AquariumDecoration {
  id: string;
  itemId: string;
}
export interface AquariumPlacement {
  id: string;
  x: number;
  y: number;
  flipped: boolean;
  layer: number;
}
export interface AquariumSummary {
  version: number;
  coins: number;
  catalog: readonly AquariumItem[];
  fish: AquariumFish[];
  decorations: AquariumDecoration[];
  placements: AquariumPlacement[];
  fedAt: string | null;
  nextFeedAt: string | null;
  wellbeing: string;
  fishLimit: number;
}
export interface AquariumPurchase {
  itemId: string;
  instanceId: string;
  coinsSpent: number;
  balanceAfter: number;
  aquarium: AquariumSummary;
}
export const FISH_LIMIT: number;
export const FEED_COOLDOWN_MS: number;
export const AQUARIUM_CATALOG: readonly AquariumItem[];
export function aquariumItem(id: string): AquariumItem | undefined;
export function growthStage(completions: number): number;
