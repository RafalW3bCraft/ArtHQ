// Only operator-configured Hosting domains may become an OAuth callback host.
// Matching the whole host prevents suffix matches and unregistered previews.
export function resolveAuthDomain(configured: string | undefined, hosts: string | undefined, location: Pick<Location, "host" | "protocol">) {
  const approved = (hosts || "").split(",").map(host => host.trim().toLowerCase()).filter(Boolean);
  return location.protocol === "https:" && approved.includes(location.host.toLowerCase())
    ? location.host.toLowerCase() : configured;
}
