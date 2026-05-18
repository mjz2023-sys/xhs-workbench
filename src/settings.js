import { defaultSettings } from "./defaults.js";
import { readSettings, writeSettings } from "./storage.js";

function splitLines(value) {
  if (Array.isArray(value)) return value.map(String).map((item) => item.trim()).filter(Boolean);
  return String(value || "").split(/\r?\n|,/u).map((item) => item.trim()).filter(Boolean);
}

function normalizeBrand(brand = {}) {
  return {
    name: String(brand.name || "").trim(),
    business: String(brand.business || "").trim(),
    audience: String(brand.audience || "").trim(),
    markets: splitLines(brand.markets),
    services: splitLines(brand.services),
    constraints: splitLines(brand.constraints),
    pillars: splitLines(brand.pillars),
    proofPoints: splitLines(brand.proofPoints),
    serviceFacts: splitLines(brand.serviceFacts),
    process: splitLines(brand.process),
    faq: splitLines(brand.faq),
    caseMaterials: splitLines(brand.caseMaterials),
    contentAngles: splitLines(brand.contentAngles),
    doNotPublish: splitLines(brand.doNotPublish)
  };
}

function normalizeComplianceRules(rules = []) {
  return (Array.isArray(rules) ? rules : []).map((rule) => ({
    from: String(rule.from || "").trim(),
    to: String(rule.to || "").trim()
  })).filter((rule) => rule.from);
}

function normalizeStyleTemplates(templates = []) {
  return (Array.isArray(templates) ? templates : []).map((template) => ({
    id: String(template.id || "").trim(),
    name: String(template.name || "").trim(),
    bestFor: String(template.bestFor || "").trim(),
    palette: String(template.palette || "").trim(),
    layout: String(template.layout || "").trim(),
    elements: splitLines(template.elements),
    avoid: splitLines(template.avoid)
  })).filter((template) => template.id && template.name);
}

export function normalizeSettings(settings = {}) {
  const defaults = defaultSettings();
  return {
    brand: normalizeBrand({ ...defaults.brand, ...(settings.brand || {}) }),
    complianceRules: normalizeComplianceRules(settings.complianceRules || defaults.complianceRules),
    styleTemplates: normalizeStyleTemplates(settings.styleTemplates || defaults.styleTemplates)
  };
}

export async function getSettings() {
  const settings = await readSettings();
  if (settings) return normalizeSettings(settings);
  const initial = normalizeSettings(defaultSettings());
  await writeSettings(initial);
  return initial;
}

export async function saveSettings(settings) {
  const normalized = normalizeSettings(settings);
  await writeSettings(normalized);
  return normalized;
}
