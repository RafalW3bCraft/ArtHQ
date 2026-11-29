import { services } from "@shared/catalog";

// Return only internal routes and the explicitly supported booking context.
export function authDestination(requested: string | null): string {
  if (["/start", "/orders", "/admin", "/community"].includes(requested || "")) return requested!;
  if (!requested?.startsWith("/start?")) return "/orders";
  const params = new URLSearchParams(requested.slice("/start?".length));
  if ([...params.keys()].some(key => !["service", "package"].includes(key)) || params.getAll("service").length !== 1 || params.getAll("package").length > 1) return "/orders";
  const service = params.get("service");
  if (!services.some(item => item.id === service)) return "/orders";
  const offer = params.get("package");
  if (offer !== null && !/^[a-z0-9-]{1,80}$/.test(offer)) return "/orders";
  return `/start?service=${service}${offer ? `&package=${offer}` : ""}`;
}
