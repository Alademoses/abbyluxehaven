// =============================================================================
// ABBYLUXEHAVEN — SAFE IMAGE COPY & VERIFICATION SCRIPT
// Run from project root: node copy-product-images.js
// Copies the 12 confirmed images from Abby-Products/ into abbyluxehaven/assets/products/
// Preserves all originals in Abby-Products/ and never overwrites existing files.
// Leaves chanel.jpeg and y2k.jpeg untouched/unconnected.
// =============================================================================

const fs = require("fs");
const path = require("path");

const ROOT_DIR = __dirname;
const SOURCE_DIR = path.join(ROOT_DIR, "Abby-Products");
const DEST_DIR = path.join(ROOT_DIR, "abbyluxehaven", "assets", "products");

const IMAGE_MAPPINGS = [
  { source: "Amber oud.jpeg", target: "amber-oud.jpeg" },
  { source: "mirava.jpeg", target: "mirava.jpeg" },
  { source: "vvs moisasanite.jpeg", target: "vvs-moissanite.jpeg" },
  { source: "Party jewelry set.jpeg", target: "party-jewellery.jpeg" },
  { source: "Poedagar leather.jpeg", target: "poedagar-leather.jpeg" },
  { source: "shoe.jpeg", target: "reebok.jpeg" },
  { source: "Hermes.jpeg", target: "hermes.jpeg" },
  { source: "Coach bag.jpeg", target: "coach-bag.jpeg" },
  { source: "Timberland.jpeg", target: "timberland.jpeg" },
  { source: "palazzo two piece set.jpeg", target: "palazzo-two-piece.jpeg" },
  { source: "high quality two piece.jpeg", target: "high-quality-two-piece.jpeg" },
  { source: "LUXURY SHIRTS.jpeg", target: "luxury-shirts.jpeg" }
];

function main() {
  if (!fs.existsSync(SOURCE_DIR)) {
    console.error("Error: Abby-Products directory not found at", SOURCE_DIR);
    process.exit(1);
  }

  fs.mkdirSync(DEST_DIR, { recursive: true });

  let copied = 0;
  let alreadyExists = 0;
  let errors = 0;

  console.log("=== Copying ABBYLUXEHAVEN Product Images ===");
  console.log("From:", SOURCE_DIR);
  console.log("To:  ", DEST_DIR);
  console.log("");

  for (const item of IMAGE_MAPPINGS) {
    const srcPath = path.join(SOURCE_DIR, item.source);
    const destPath = path.join(DEST_DIR, item.target);

    if (!fs.existsSync(srcPath)) {
      console.error(`[MISSING SOURCE] ${item.source}`);
      errors++;
      continue;
    }

    if (fs.existsSync(destPath)) {
      const srcSize = fs.statSync(srcPath).size;
      const destSize = fs.statSync(destPath).size;
      if (srcSize === destSize) {
        console.log(`[SKIPPED - ALREADY EXISTS] ${item.target} (${destSize} bytes)`);
      } else {
        console.warn(`[SKIPPED - EXISTS WITH DIFFERENT SIZE] ${item.target} (src=${srcSize}, dest=${destSize})`);
      }
      alreadyExists++;
      continue;
    }

    try {
      fs.copyFileSync(srcPath, destPath, fs.constants.COPYFILE_EXCL);
      const copiedSize = fs.statSync(destPath).size;
      console.log(`[COPIED] ${item.source} -> ${item.target} (${copiedSize} bytes)`);
      copied++;
    } catch (err) {
      console.error(`[ERROR] Failed copying ${item.source}:`, err.message);
      errors++;
    }
  }

  console.log("");
  console.log("=== Summary ===");
  console.log(`Copied: ${copied}`);
  console.log(`Already present (not overwritten): ${alreadyExists}`);
  console.log(`Errors: ${errors}`);
  console.log("Untouched unconfirmed files in Abby-Products: chanel.jpeg, y2k.jpeg");

  // Verify every target path exists in destination
  const missingDest = IMAGE_MAPPINGS.filter(
    (item) => !fs.existsSync(path.join(DEST_DIR, item.target))
  );

  if (missingDest.length) {
    console.error("\nVerification failed. Missing target files:");
    missingDest.forEach((m) => console.error(" - " + m.target));
    process.exit(1);
  }

  console.log("\nVerification passed: All 12 target images exist in abbyluxehaven/assets/products/.");
}

main();

