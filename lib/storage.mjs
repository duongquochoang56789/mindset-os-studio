import fs from "node:fs/promises";
import path from "node:path";

export function sanitizeId(id) {
  const safe = String(id || "")
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLowerCase()
    .replace(/[^a-z0-9_-]+/g, "-")
    .replace(/^-+|-+$/g, "")
    .slice(0, 64);

  return safe || `os-${Date.now()}`;
}

function resolveInsideDir(dir, id) {
  const safeId = sanitizeId(id);
  const resolvedDir = path.resolve(dir);
  const target = path.resolve(resolvedDir, `${safeId}.json`);
  if (!target.startsWith(resolvedDir + path.sep)) {
    throw new Error("Đường dẫn lưu trữ không hợp lệ.");
  }
  return { safeId, target };
}

export async function listBlueprints(dir) {
  const resolvedDir = path.resolve(dir);
  let entries;
  try {
    entries = await fs.readdir(resolvedDir, { withFileTypes: true });
  } catch (err) {
    if (err && err.code === "ENOENT") return [];
    throw err;
  }

  const blueprints = [];
  for (const entry of entries) {
    if (!entry.isFile() || !entry.name.endsWith(".json")) continue;
    try {
      const raw = await fs.readFile(path.join(resolvedDir, entry.name), "utf8");
      const parsed = JSON.parse(raw);
      if (parsed && typeof parsed === "object" && parsed.title && parsed.identity) {
        blueprints.push(parsed);
      }
    } catch {
      // Ignore corrupt JSON files
    }
  }
  return blueprints;
}

export async function saveBlueprint(dir, blueprint) {
  const resolvedDir = path.resolve(dir);
  await fs.mkdir(resolvedDir, { recursive: true });
  const { safeId, target } = resolveInsideDir(resolvedDir, blueprint.id || blueprint.title);
  const normalized = { ...blueprint, id: safeId };
  await fs.writeFile(target, JSON.stringify(normalized, null, 2) + "\n", "utf8");
  return normalized;
}

export async function deleteBlueprint(dir, id) {
  const { target } = resolveInsideDir(dir, id);
  try {
    await fs.unlink(target);
    return true;
  } catch (err) {
    if (err && err.code === "ENOENT") return false;
    throw err;
  }
}
