import { api } from "../lib/api";
import type {
  AquariumSummary,
  AquariumPurchase,
  AquariumPlacement,
} from "../../shared/aquarium.mjs";
export const aquariumApi = {
  summary: (signal?: AbortSignal) =>
    api<AquariumSummary>("/aquarium", { signal }),
  purchase: (itemId: string, requestId: string) =>
    api<AquariumPurchase>("/aquarium/purchase", {
      method: "POST",
      body: { itemId, requestId },
    }),
  feed: () =>
    api<{ fed: boolean; aquarium: AquariumSummary }>("/aquarium/feed", {
      method: "POST",
      body: {},
    }),
  fish: (version: number, id: string, name: string, visible: boolean) =>
    api<AquariumSummary>("/aquarium/fish", {
      method: "PATCH",
      body: { version, id, name, visible },
    }),
  layout: (version: number, placements: AquariumPlacement[]) =>
    api<AquariumSummary>("/aquarium/layout", {
      method: "PUT",
      body: { version, placements },
    }),
};
