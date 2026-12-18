import acresUseltonUrl from "./worlds/55_acres_uselton_rd_shelbyville_tn_real_estate.glb?url";
import railroadUrl from "./worlds/750_railroad_ave_shelbyville_tn_real_estate.glb?url";
import stonebridgeUrl from "./worlds/community_clubhouse__stonebridge_lebanon_tn.glb?url";
import leevilleUrl from "./worlds/roofing_assessment_leeville_pike.glb?url";
import acresUseltonPreviewUrl from "./worlds/previews/55-acres-uselton-rd.png?url";
import railroadPreviewUrl from "./worlds/previews/750-railroad-ave.png?url";
import stonebridgePreviewUrl from "./worlds/previews/community-clubhouse-stonebridge-lebanon-tn.png?url";
import leevillePreviewUrl from "./worlds/previews/leeville-pike.png?url";
import type { WorldWeight } from "@/domain/world-management";
import bundledWorldsSeed from "./seeds/worlds.json";

export interface BundledWorldAsset {
  id: string;
  name: string;
  location: string;
  fileName: string;
  fileSize: number;
  weight?: WorldWeight;
  url: string;
  previewUrl: string;
}

const assetUrls: Record<string, Pick<BundledWorldAsset, "url" | "previewUrl">> = {
  "bundled-world-750-railroad-ave": {
    url: railroadUrl,
    previewUrl: railroadPreviewUrl,
  },
  "bundled-world-leeville-pike-roof-assessment": {
    url: leevilleUrl,
    previewUrl: leevillePreviewUrl,
  },
  "bundled-world-55-acres-uselton-rd": {
    url: acresUseltonUrl,
    previewUrl: acresUseltonPreviewUrl,
  },
  "bundled-world-community-clubhouse-stonebridge-lebanon-tn": {
    url: stonebridgeUrl,
    previewUrl: stonebridgePreviewUrl,
  },
};

/** World records come from JSON; Vite resolves the shipped binary URLs here. */
export const BUNDLED_WORLD_ASSETS: BundledWorldAsset[] = bundledWorldsSeed.worlds.map((world) => {
  const urls = assetUrls[world.id];
  if (!urls) throw new Error(`Missing bundled World asset URLs: ${world.id}`);
  return {
    ...world,
    weight: "weight" in world ? (world.weight as WorldWeight) : undefined,
    ...urls,
  };
});

const assetsById = new Map(BUNDLED_WORLD_ASSETS.map((asset) => [asset.id, asset]));

export function bundledWorldAssetById(id: string): BundledWorldAsset | undefined {
  return assetsById.get(id);
}
