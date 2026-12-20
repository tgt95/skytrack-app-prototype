import { readdir, readFile, writeFile, mkdir } from "node:fs/promises";
import { dirname, join, resolve } from "node:path";
import { fileURLToPath } from "node:url";

const projectRoot = resolve(dirname(fileURLToPath(import.meta.url)), "..");
const sourceRoot = join(projectRoot, "icons");
const outputFile = join(projectRoot, "src/ui/components/custom-icons.tsx");
const weights = ["thin", "light", "regular", "bold", "fill", "duotone"];

function pascalCase(value) {
  return value
    .replace(/([a-z0-9])([A-Z])/g, "$1 $2")
    .split(/[^a-zA-Z0-9]+/)
    .filter(Boolean)
    .map((part) => part[0].toUpperCase() + part.slice(1))
    .join("");
}

function componentNameFor(iconName) {
  const normalizedName = iconName.replace(/^ic(?=[A-Z])/, "");
  return `${pascalCase(normalizedName)}Icon`;
}

function decodeEntities(value) {
  return value.replace(/&(#x[\da-f]+|#\d+|amp|lt|gt|quot|apos);/gi, (match, entity) => {
    if (entity[0] === "#") {
      const codePoint =
        entity[1].toLowerCase() === "x" ? Number.parseInt(entity.slice(2), 16) : Number.parseInt(entity.slice(1), 10);
      return String.fromCodePoint(codePoint);
    }
    return { amp: "&", lt: "<", gt: ">", quot: '"', apos: "'" }[entity.toLowerCase()] ?? match;
  });
}

function parseAttributes(source) {
  const attributes = [];
  const pattern = /([^\s=/>]+)(?:\s*=\s*(?:"([^"]*)"|'([^']*)'|([^\s>]+)))?/g;
  for (const match of source.matchAll(pattern)) {
    attributes.push([match[1], decodeEntities(match[2] ?? match[3] ?? match[4] ?? "")]);
  }
  return attributes;
}

function attributeName(name) {
  if (name === "class") return "className";
  if (name === "for") return "htmlFor";
  if (name === "xlink:href") return "xlinkHref";
  if (name === "xml:space") return "xmlSpace";
  return name
    .replace(/:([a-z])/g, (_, letter) => letter.toUpperCase())
    .replace(/-([a-z])/g, (_, letter) => letter.toUpperCase());
}

function jsxValue(value) {
  return JSON.stringify(value).replace(/</g, "\\u003c");
}

function renderSvg(svg, filePath) {
  const tokens = svg.match(/<!--[\s\S]*?-->|<\?[\s\S]*?\?>|<![^>]*>|<\/?[\w:.-]+(?:\s[^<>]*?)?\s*\/?>|[^<]+/g) ?? [];
  const stack = [];
  let rootAttributes;
  let rootViewBox;
  const roots = [];

  for (const token of tokens) {
    if (token.startsWith("<!--") || token.startsWith("<?") || token.startsWith("<!")) continue;
    if (token.startsWith("</")) {
      const node = stack.pop();
      if (!node) throw new Error(`${filePath}: unexpected closing tag ${token}`);
      if (stack.length) stack.at(-1).children.push(node);
      else roots.push(node);
      continue;
    }
    if (!token.startsWith("<")) {
      const text = decodeEntities(token).trim();
      if (text && stack.length) stack.at(-1).children.push({ text });
      continue;
    }

    const selfClosing = /\/\s*>$/.test(token);
    const match = token.match(/^<([\w:.-]+)([\s\S]*?)\/?\s*>$/);
    if (!match) throw new Error(`${filePath}: could not parse SVG token ${token}`);
    const [, tag, rawAttributes] = match;
    const attributes = parseAttributes(rawAttributes);
    if (!stack.length && !rootAttributes) {
      if (tag !== "svg") throw new Error(`${filePath}: root element must be <svg>`);
      rootViewBox = attributes.find(([name]) => name === "viewBox")?.[1];
      if (!rootViewBox) throw new Error(`${filePath}: root <svg> needs a viewBox`);
      rootAttributes = attributes.filter(([name]) => !["xmlns", "xmlns:xlink", "width", "height"].includes(name));
    } else if (!stack.length) {
      throw new Error(`${filePath}: found multiple root elements`);
    }

    const node = { tag, attributes, children: [] };
    if (selfClosing) {
      if (stack.length) stack.at(-1).children.push(node);
      else roots.push(node);
    } else {
      stack.push(node);
    }
  }

  if (stack.length) throw new Error(`${filePath}: unclosed <${stack.at(-1).tag}> element`);
  if (roots.length !== 1) throw new Error(`${filePath}: expected one root <svg>`);
  return {
    viewBox: rootViewBox,
    attributes: rootAttributes,
    children: roots[0].children,
  };
}

function styleObject(value) {
  const entries = value
    .split(";")
    .map((item) => item.trim())
    .filter(Boolean)
    .map((declaration) => {
      const separator = declaration.indexOf(":");
      if (separator < 0) throw new Error(`invalid SVG style declaration: ${declaration}`);
      const key = attributeName(declaration.slice(0, separator).trim());
      const content = declaration.slice(separator + 1).trim();
      return `${JSON.stringify(key)}: ${JSON.stringify(content)}`;
    });
  return `{ ${entries.join(", ")} }`;
}

function renderNode(node) {
  if ("text" in node) return `{${JSON.stringify(node.text)}}`;
  const props = node.attributes.map(([name, value]) => {
    if (name === "style") return `style={${styleObject(value)}}`;
    if (name === "fill" && value.toLowerCase() !== "none") return `fill="currentColor"`;
    return `${attributeName(name)}=${jsxValue(value)}`;
  });
  const open = `<${node.tag}${props.length ? ` ${props.join(" ")}` : ""}`;
  if (!node.children.length) return `${open} />`;
  return `${open}>${node.children.map(renderNode).join("")}</${node.tag}>`;
}

function rootProps(attributes) {
  const object = Object.fromEntries(attributes);
  return JSON.stringify(object).replace(/</g, "\\u003c");
}

const sourceEntries = await readdir(sourceRoot, { withFileTypes: true });
const sourceIcons = new Map();
function registerSource(iconName, weight, filename) {
  const variants = sourceIcons.get(iconName) ?? new Map();
  if (variants.has(weight)) throw new Error(`Duplicate ${weight} SVG for ${iconName}`);
  variants.set(weight, filename);
  sourceIcons.set(iconName, variants);
}

for (const entry of sourceEntries) {
  if (!entry.isDirectory()) continue;
  for (const weight of weights) {
    const filename = join(sourceRoot, entry.name, `${weight}.svg`);
    try {
      await readFile(filename, "utf8");
      registerSource(entry.name, weight, filename);
    } catch (error) {
      if (error.code !== "ENOENT") throw error;
    }
  }
}

for (const entry of sourceEntries) {
  if (!entry.isFile()) continue;
  const match = entry.name.match(/^(.+)-(thin|light|regular|bold|fill|duotone)\.svg$/i);
  if (!match) continue;
  registerSource(match[1], match[2].toLowerCase(), join(sourceRoot, entry.name));
}

const icons = [];
const names = new Set();
for (const [iconName, files] of [...sourceIcons].sort(([a], [b]) => a.localeCompare(b))) {
  const componentName = componentNameFor(iconName);
  if (componentName === "Icon") throw new Error(`Invalid icon name: ${iconName}`);
  if (names.has(componentName)) throw new Error(`Duplicate generated component name: ${componentName}`);
  names.add(componentName);

  const available = new Map();
  for (const weight of weights) {
    const filename = files.get(weight);
    if (!filename) continue;
    const source = await readFile(filename, "utf8");
    available.set(weight, renderSvg(source, filename));
  }
  if (!available.size) continue;

  const fallbackWeight = available.has("regular") ? "regular" : weights.find((weight) => available.has(weight));
  const viewBoxes = new Set([...available.values()].map((variant) => variant.viewBox));
  if (viewBoxes.size > 1) throw new Error(`${iconName}: all weights must use the same viewBox`);
  const defaultVariant = available.get(fallbackWeight);
  const variants = weights
    .filter((weight) => available.has(weight))
    .map((weight) => {
      return `  ${weight}: <>
    ${available.get(weight).children.map(renderNode).join("\n    ")}
  </>,`;
    });
  icons.push({
    componentName,
    viewBox: defaultVariant.viewBox,
    rootProps: rootProps(defaultVariant.attributes.filter(([name]) => name !== "viewBox")),
    fallbackWeight,
    variants,
  });
}

const output = [
  "/* Generated by `npm run build:icons`. Edit source SVGs in /icons instead. */",
  ...(icons.length ? ['import type { ReactNode } from "react";'] : []),
  `import type { ${icons.length ? "IconProps, " : ""}IconWeight } from "@phosphor-icons/react";`,
  "",
  "export type { IconWeight };",
  "",
  ...icons.flatMap(({ componentName, viewBox, rootProps: attrs, fallbackWeight, variants }) => [
    `const ${componentName}Variants: Partial<Record<IconWeight, ReactNode>> = {`,
    ...variants,
    "};",
    `export function ${componentName}({ weight = "${fallbackWeight}", size = "1em", color, mirrored, ...props }: IconProps) {`,
    `  return <svg {...${attrs}} viewBox=${JSON.stringify(viewBox)} width={size} height={size} color={color} style={{ ...(mirrored ? { transform: "scaleX(-1)" } : {}), ...props.style }} {...props}>{${componentName}Variants[weight] ?? ${componentName}Variants["${fallbackWeight}"]}</svg>;`,
    "}",
    "",
  ]),
].join("\n");

await mkdir(dirname(outputFile), { recursive: true });
await writeFile(outputFile, output.endsWith("\n") ? output : `${output}\n`);
console.log(
  `Generated ${icons.length} custom icon${icons.length === 1 ? "" : "s"} at src/ui/components/custom-icons.tsx`,
);
