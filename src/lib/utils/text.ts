export function normalizeEmail(value?: string | null) {
  return value?.trim().toLowerCase() ?? null;
}

export function normalizeUrl(value?: string | null) {
  if (!value) return null;
  return value.trim().toLowerCase().replace(/^https?:\/\//, "").replace(/\/$/, "");
}

export function normalizeText(value?: string | null) {
  return value?.trim().toLowerCase().replace(/\s+/g, " ") ?? "";
}

export function companyDomainFromEmail(email?: string | null) {
  if (!email || !email.includes("@")) return null;
  return email.split("@")[1]?.toLowerCase() ?? null;
}

export function buildFullName(firstName?: string | null, lastName?: string | null, fallback?: string | null) {
  const joined = [firstName?.trim(), lastName?.trim()].filter(Boolean).join(" ");
  return joined || fallback?.trim() || "Unknown Lead";
}

export function buildFullText(subject: string, firstLine: string, body: string, cta: string) {
  return [subject, "", firstLine, "", body, "", cta].join("\n");
}
