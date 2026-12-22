#!/usr/bin/env node
/** Scan source and client bundles for secret names or committed secret values. */
const fs = require("node:fs");
const path = require("node:path");

const roots = ["lib", "app", "components", "scripts", ".env.example"];
const bundleRoot = path.join(".next", "static");
const forbidden = [
  /RESEND_API_KEY/,
  /LEAD_FROM_EMAIL/,
  /LEAD_WEBHOOK_SECRET\s*=\s*['"][^'"]+['"]/,
  /LEAD_WEBHOOK_URL\s*=\s*['"]https?:\/\/[^'"]+['"]/,
  /ANTHROPIC_API_KEY\s*=\s*['"]sk-/,
];
const bundleForbidden = [
  /LEAD_WEBHOOK_SECRET/,
  /LEAD_WEBHOOK_URL/,
  /ANTHROPIC_API_KEY/,
  /sk-ant-/,
];

function walk(target, files = []) {
  if (!fs.existsSync(target)) return files;
  const stat = fs.statSync(target);
  if (stat.isFile()) {
    files.push(target);
    return files;
  }
  for (const name of fs.readdirSync(target)) {
    if (name === "node_modules" || name === ".git") continue;
    walk(path.join(target, name), files);
  }
  return files;
}

let failed = false;
for (const root of roots) {
  for (const file of walk(root)) {
    if (file.endsWith("scan-secrets.js") || file.endsWith(".test.ts")) continue;
    if (!/\.(ts|tsx|js|mjs|example)$/.test(file) && path.basename(file) !== ".env.example") continue;
    const text = fs.readFileSync(file, "utf8");
    for (const pattern of forbidden) {
      if (pattern.test(text)) {
        console.error(`secret scan failed: ${file} matched ${pattern}`);
        failed = true;
      }
    }
  }
}

if (fs.existsSync(bundleRoot)) {
  for (const file of walk(bundleRoot)) {
    if (!/\.(js|css|map|txt)$/.test(file)) continue;
    const text = fs.readFileSync(file, "utf8");
    for (const pattern of bundleForbidden) {
      if (pattern.test(text)) {
        console.error(`client bundle leak: ${file} matched ${pattern}`);
        failed = true;
      }
    }
  }
}

if (failed) process.exit(1);
console.log("secret scan passed");
