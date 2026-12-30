export interface MapDataSelectionFile {
  id: string;
  name: string;
  type: "boundary" | "scene";
  content: string;
}

export function resolveMapDataDatasetSelection<TFile extends MapDataSelectionFile, TLayer, TTerrain>(
  files: readonly TFile[],
  parseScene: (content: string, name: string) => TLayer | null,
  parseTerrain: (content: string, name: string) => TTerrain | null,
  retainedTerrain: TTerrain | null,
  selectedSceneId?: string,
) {
  const parsedScenes = files.flatMap((file) => {
    if (file.type !== "scene") return [];
    const layer = parseScene(file.content, file.name);
    return layer ? [{ file, layer }] : [];
  });
  const sceneFiles = parsedScenes.map(({ file }) => file);
  if (sceneFiles.length === 0) {
    throw new Error("This dataset has no supported map feature layer.");
  }

  const selectedScene = selectedSceneId
    ? (parsedScenes.find(({ file }) => file.id === selectedSceneId) ?? null)
    : (parsedScenes[0] ?? null);
  if (selectedSceneId && !selectedScene) {
    throw new Error("This scene is no longer available in the selected dataset.");
  }

  const datasetTerrain =
    files
      .filter((file) => file.type !== "scene")
      .map((file) => parseTerrain(file.content, file.name))
      .find((terrain): terrain is TTerrain => terrain !== null) ?? null;
  const sceneFile = selectedScene?.file ?? null;
  const layer = selectedScene?.layer ?? null;
  const sceneTerrain = sceneFile ? parseTerrain(sceneFile.content, sceneFile.name) : null;

  if (!layer) {
    throw new Error("This scene has no supported building, tree or landmark geometry.");
  }

  return {
    sceneFiles,
    sceneFile,
    layer,
    sceneTerrain,
    datasetTerrain,
    terrain: sceneTerrain ?? datasetTerrain ?? retainedTerrain,
  };
}
