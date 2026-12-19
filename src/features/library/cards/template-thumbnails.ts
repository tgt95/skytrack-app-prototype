import buildingFacade from "@/assets/images/mission-templates/building-facade.jpg";
import constructionProgress from "@/assets/images/mission-templates/construction-progress.jpg";
import craneInspection from "@/assets/images/mission-templates/crane-inspection.jpg";
import heritage3d from "@/assets/images/mission-templates/heritage-3d.jpg";
import heritageVisual from "@/assets/images/mission-templates/heritage-visual.jpg";
import industrialFacility from "@/assets/images/mission-templates/industrial-facility.jpg";
import perimeterPatrol from "@/assets/images/mission-templates/perimeter-patrol.jpg";
import plantInspection from "@/assets/images/mission-templates/plant-inspection.jpg";
import searchRescue from "@/assets/images/mission-templates/search-rescue.jpg";
import terrainErosion from "@/assets/images/mission-templates/terrain-erosion.jpg";
import warehouseFire from "@/assets/images/mission-templates/warehouse-fire.jpg";
import warehouseInventory from "@/assets/images/mission-templates/warehouse-inventory.jpg";

const TEMPLATE_THUMBNAILS: Record<string, string> = {
  "building-facade": buildingFacade,
  "construction-progress": constructionProgress,
  "crane-inspection": craneInspection,
  "heritage-3d": heritage3d,
  "heritage-visual": heritageVisual,
  "industrial-facility": industrialFacility,
  "perimeter-patrol": perimeterPatrol,
  "plant-inspection": plantInspection,
  "search-rescue": searchRescue,
  "terrain-erosion": terrainErosion,
  "warehouse-fire": warehouseFire,
  "warehouse-inventory": warehouseInventory,
};

export function getTemplateThumbnail(thumbnailKey: string): string | undefined {
  return TEMPLATE_THUMBNAILS[thumbnailKey];
}
