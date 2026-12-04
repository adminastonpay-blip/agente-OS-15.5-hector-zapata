import { readFile } from "node:fs/promises";

const path = process.argv[2] ?? "aston-sbom.spdx.json";

let document;
try {
  document = JSON.parse(await readFile(path, "utf8"));
} catch (error) {
  console.error(`SBOM is missing or invalid JSON: ${error.message}`);
  process.exit(1);
}

if (typeof document.spdxVersion !== "string" || !document.spdxVersion.startsWith("SPDX-")) {
  console.error("SBOM does not declare a valid SPDX version.");
  process.exit(1);
}

if (!Array.isArray(document.packages) || document.packages.length === 0) {
  console.error("SBOM contains no package inventory.");
  process.exit(1);
}

const unknownLicenses = document.packages.filter((pkg) => {
  const declared = pkg.licenseDeclared;
  const concluded = pkg.licenseConcluded;
  return (!declared || declared === "NOASSERTION") &&
    (!concluded || concluded === "NOASSERTION");
});

console.log(`Validated ${document.spdxVersion} SBOM with ${document.packages.length} packages.`);
console.log(`${unknownLicenses.length} packages have no asserted license metadata and require manual review.`);

if (unknownLicenses.length > 0) {
  console.log("Packages with unknown license metadata:");
  for (const pkg of unknownLicenses.slice(0, 50)) {
    console.log(`- ${pkg.name ?? pkg.SPDXID ?? "unnamed package"}`);
  }
}
