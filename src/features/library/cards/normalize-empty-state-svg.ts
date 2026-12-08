const SVG_NS = "http://www.w3.org/2000/svg";
const ARTWORK_SELECTOR = "[data-normalize-artwork]";

type ViewBox = [x: number, y: number, width: number, height: number];
export type NormalizedEmptyStateSvg = {
  full: string;
  transparent: string;
};

function serializeVariants(svg: SVGSVGElement, viewBox: ViewBox): NormalizedEmptyStateSvg {
  const serializer = new XMLSerializer();
  const full = serializer.serializeToString(svg);
  const transparentSvg = svg.cloneNode(true) as SVGSVGElement;
  const mutedBackdrop = Array.from(transparentSvg.querySelectorAll("rect")).find(
    (rect) =>
      rect.getAttribute("fill") === "var(--muted)" &&
      isFullCanvasBackdrop(rect, viewBox),
  );
  mutedBackdrop?.remove();

  return {
    full,
    transparent: serializer.serializeToString(transparentSvg),
  };
}

function readViewBox(svg: SVGSVGElement): ViewBox | null {
  const viewBox = svg
    .getAttribute("viewBox")
    ?.trim()
    .split(/[\s,]+/)
    .map(Number);

  if (viewBox?.length === 4 && viewBox.every(Number.isFinite)) {
    return viewBox as ViewBox;
  }

  const width = Number.parseFloat(svg.getAttribute("width") ?? "");
  const height = Number.parseFloat(svg.getAttribute("height") ?? "");
  return width > 0 && height > 0 ? [0, 0, width, height] : null;
}

function isFullCanvasBackdrop(element: Element, viewBox: ViewBox) {
  if (element.tagName.toLowerCase() !== "rect") return false;

  const [x, y, width, height] = viewBox;
  const rectX = Number(element.getAttribute("x") ?? 0);
  const rectY = Number(element.getAttribute("y") ?? 0);
  const rectWidth = Number(element.getAttribute("width"));
  const rectHeight = Number(element.getAttribute("height"));
  const widthTolerance = width * 0.01;
  const heightTolerance = height * 0.01;

  return (
    Math.abs(rectX - x) <= widthTolerance &&
    Math.abs(rectY - y) <= heightTolerance &&
    Math.abs(rectWidth - width) <= widthTolerance &&
    Math.abs(rectHeight - height) <= heightTolerance
  );
}

function findOrCreateArtworkGroup(svg: SVGSVGElement, viewBox: ViewBox) {
  const markedGroup = svg.querySelector<SVGGElement>(ARTWORK_SELECTOR);
  if (markedGroup) return markedGroup;

  const clippedCanvas = Array.from(svg.children).find(
    (element): element is SVGGElement =>
      element.tagName.toLowerCase() === "g" &&
      element.getAttribute("clip-path")?.includes("clip0") === true,
  );

  const container = clippedCanvas ?? svg;
  const artworkChildren = Array.from(container.children).filter((element) => {
    const tagName = element.tagName.toLowerCase();
    if (["defs", "title", "desc", "metadata"].includes(tagName)) return false;
    if (isFullCanvasBackdrop(element, viewBox)) return false;

    // Exported scene grids live in their own clipped group. Keep them at the
    // original scale while normalizing the main illustration.
    if (tagName === "g" && element.hasAttribute("clip-path")) return false;
    return true;
  });

  if (artworkChildren.length === 0) return null;

  if (artworkChildren.length === 1 && artworkChildren[0].tagName === "g") {
    const group = artworkChildren[0] as SVGGElement;
    group.setAttribute("data-normalize-artwork", "");
    return group;
  }

  const group = svg.ownerDocument.createElementNS(SVG_NS, "g");
  group.setAttribute("data-normalize-artwork", "");
  container.appendChild(group);
  artworkChildren.forEach((child) => group.appendChild(child));
  return group;
}

function measureArtwork(svg: SVGSVGElement, viewBox: ViewBox) {
  if (!document.body) return null;

  const probe = document.createElementNS(SVG_NS, "svg");
  probe.setAttribute("width", String(viewBox[2]));
  probe.setAttribute("height", String(viewBox[3]));
  probe.style.position = "fixed";
  probe.style.left = "-10000px";
  probe.style.top = "0";
  probe.style.visibility = "hidden";
  probe.style.pointerEvents = "none";
  probe.style.overflow = "visible";

  const probeSvg = svg.cloneNode(true) as SVGSVGElement;
  probe.appendChild(probeSvg);
  document.body.appendChild(probe);

  try {
    const artwork = probeSvg.querySelector<SVGGraphicsElement>(ARTWORK_SELECTOR);
    if (!artwork) return null;
    const bounds = artwork.getBBox();
    return bounds.width > 0 && bounds.height > 0 ? bounds : null;
  } catch {
    return null;
  } finally {
    probe.remove();
  }
}

/** Fits the main illustration to a shared viewBox occupancy without changing layout size. */
export function normalizeEmptyStateSvg(
  source: string,
  artworkOccupancy: number,
): NormalizedEmptyStateSvg {
  if (
    !Number.isFinite(artworkOccupancy) ||
    artworkOccupancy <= 0 ||
    artworkOccupancy > 1
  ) {
    return { full: source, transparent: source };
  }

  if (typeof DOMParser === "undefined" || typeof document === "undefined") {
    return { full: source, transparent: source };
  }

  try {
    const parsed = new DOMParser().parseFromString(source, "image/svg+xml");
    const documentElement = parsed.documentElement;
    if (documentElement.tagName.toLowerCase() !== "svg") {
      return { full: source, transparent: source };
    }
    const svg = documentElement as unknown as SVGSVGElement;

    const viewBox = readViewBox(svg);
    if (!viewBox) return { full: source, transparent: source };

    const artwork = findOrCreateArtworkGroup(svg, viewBox);
    const bounds = artwork && measureArtwork(svg, viewBox);
    if (!artwork || !bounds) return { full: source, transparent: source };

    const [x, y, width, height] = viewBox;
    const targetWidth = width * artworkOccupancy;
    const targetHeight = height * artworkOccupancy;
    const scale = Math.min(
      targetWidth / bounds.width,
      targetHeight / bounds.height,
    );
    const translateX = x + (width - bounds.width * scale) / 2 - bounds.x * scale;
    const translateY = y + (height - bounds.height * scale) / 2 - bounds.y * scale;

    artwork.setAttribute(
      "transform",
      `translate(${translateX} ${translateY}) scale(${scale})`,
    );

    return serializeVariants(svg, viewBox);
  } catch {
    return { full: source, transparent: source };
  }
}
