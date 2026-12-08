// =============================================================================
// ABBYLUXEHAVEN — READ-ONLY IMAGE INSPECTOR FOR Abby-Products
// Run from project root: node inspect-abby-products.js
// =============================================================================

const fs = require("fs");
const path = require("path");

const ROOT_DIR = __dirname;
const SOURCE_DIR = path.join(ROOT_DIR, "Abby-Products");
const IMAGE_EXTENSIONS = new Set([
  ".jpg",
  ".jpeg",
  ".png",
  ".webp",
  ".gif",
  ".avif",
  ".bmp",
  ".jfif",
  ".heic",
  ".heif"
]);

function formatBytes(bytes) {
  if (bytes < 1024) return bytes + " B";
  if (bytes < 1024 * 1024) return (bytes / 1024).toFixed(1) + " KB";
  return (bytes / (1024 * 1024)).toFixed(2) + " MB";
}

function walkDirectory(dirPath, collected) {
  const entries = fs.readdirSync(dirPath, { withFileTypes: true });
  entries.sort((a, b) => a.name.localeCompare(b.name));

  for (const entry of entries) {
    const fullPath = path.join(dirPath, entry.name);
    if (entry.isDirectory()) {
      walkDirectory(fullPath, collected);
    } else if (entry.isFile()) {
      const ext = path.extname(entry.name).toLowerCase();
      const stats = fs.statSync(fullPath);
      collected.push({
        fullPath,
        relativePath: path.relative(SOURCE_DIR, fullPath),
        ext,
        size: stats.size,
        isImage: IMAGE_EXTENSIONS.has(ext)
      });
    }
  }
}

function main() {
  if (!fs.existsSync(SOURCE_DIR)) {
    console.error("Error: Abby-Products folder not found at:", SOURCE_DIR);
    process.exit(1);
  }

  const allFiles = [];
  walkDirectory(SOURCE_DIR, allFiles);

  const images = allFiles.filter((f) => f.isImage);
  const otherFiles = allFiles.filter((f) => !f.isImage);

  console.log("=== Abby-Products Inspection ===");
  console.log("Source folder:", SOURCE_DIR);
  console.log("Total image files found:", images.length);
  console.log("");

  images.forEach((file, index) => {
    console.log(`${index + 1}. ${file.relativePath} (${formatBytes(file.size)})`);
    console.log(`   PATH: ${file.fullPath}`);
  });

  if (otherFiles.length) {
    console.log("");
    console.log("Non-image files found:", otherFiles.length);
    otherFiles.forEach((file, index) => {
      console.log(`- ${file.relativePath} (${formatBytes(file.size)})`);
    });
  }
}

main();

