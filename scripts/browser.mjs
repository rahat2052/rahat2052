/**
 * Chromium launcher shared by the browser test scripts
 * (puppeteer-core + @sparticuz/chromium).
 */
import chromium from "@sparticuz/chromium";
import puppeteer from "puppeteer-core";
import fs from "node:fs";
import zlib from "node:zlib";
import { execSync } from "node:child_process";

/**
 * @sparticuz/chromium bundles Amazon Linux NSS libs for serverless hosts;
 * on minimal Linux containers they may be missing system-wide. Extract the
 * bundled copies and prepend them to LD_LIBRARY_PATH when needed.
 */
function ensureChromiumLibs(execPath) {
  let missing = true;
  try {
    const out = execSync(`ldd "${execPath}" 2>/dev/null | grep -c "not found" || true`)
      .toString()
      .trim();
    missing = out !== "0";
  } catch {
    missing = false; // no ldd → not Linux, assume system libs are fine
  }
  if (!missing) return;
  const libDir = "/tmp/uvslab-chromium-libs";
  if (!fs.existsSync(`${libDir}/lib/libnspr4.so`)) {
    fs.mkdirSync(libDir, { recursive: true });
    const tar = zlib.brotliDecompressSync(
      fs.readFileSync(
        new URL("../node_modules/@sparticuz/chromium/bin/al2023.tar.br", import.meta.url),
      ),
    );
    fs.writeFileSync(`${libDir}/al2023.tar`, tar);
    execSync(`tar -xf ${libDir}/al2023.tar -C ${libDir}`);
  }
  process.env.LD_LIBRARY_PATH = [`${libDir}/lib`, process.env.LD_LIBRARY_PATH]
    .filter(Boolean)
    .join(":");
}

export async function launchBrowser(defaultViewport) {
  const executablePath = await chromium.executablePath();
  ensureChromiumLibs(executablePath);
  return puppeteer.launch({
    args: [...chromium.args, "--no-sandbox"],
    executablePath,
    headless: true,
    defaultViewport,
  });
}
