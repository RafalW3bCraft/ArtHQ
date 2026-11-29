import "dotenv/config";
import { GoogleAuth } from "google-auth-library";
import { pathToFileURL } from "node:url";

type CloudRequest = (path: string, body?: object, method?: "POST" | "PATCH") => Promise<any>;

export async function configureMonitoring(project: string, site: string, request: CloudRequest) {
  const origin = new URL(site);
  if (!/^[a-z][a-z0-9-]{4,61}[a-z0-9]$/.test(project) || origin.protocol !== "https:" || origin.username || origin.password || origin.port)
    throw new Error("Set a valid MONITORING_PROJECT_ID and HTTPS SITE_URL.");
  const parent = `projects/${project}`;
  async function list(kind: string, field: string) {
    const items: any[] = [];
    let pageToken: string | undefined;
    do {
      const page = await request(`${parent}/${kind}${pageToken ? `?pageToken=${encodeURIComponent(pageToken)}` : ""}`);
      items.push(...(page[field] || []));
      pageToken = page.nextPageToken;
    } while (pageToken);
    return items;
  }
  const checks = await list("uptimeCheckConfigs", "uptimeCheckConfigs");
  const policies = await list("alertPolicies", "alertPolicies");
  const results = [];
  for (const [endpoint, status] of [["health", "ok"], ["readiness", "ready"]]) {
    const displayName = `ArtHQ API ${endpoint}`;
    const previous = checks.find(check => check.displayName === displayName && check.userLabels?.managed_by === "arthq");
    if (previous && previous.monitoredResource?.labels?.host !== origin.hostname)
      throw new Error("Existing monitoring targets another host. Review its resource before replacing it.");
    const desired = {
      displayName, period: "300s", timeout: "10s", checkerType: "STATIC_IP_CHECKERS",
      selectedRegions: ["USA_OREGON", "EUROPE", "ASIA_PACIFIC"],
      monitoredResource: { type: "uptime_url", labels: { project_id: project, host: origin.hostname } },
      httpCheck: { path: `/api/${endpoint}`, requestMethod: "GET", useSsl: true, port: 443, validateSsl: true, acceptedResponseStatusCodes: [{ statusValue: 200 }] },
      contentMatchers: [{ content: JSON.stringify(status), matcher: "MATCHES_JSON_PATH", jsonPathMatcher: { jsonPath: "$.status", jsonMatcher: "EXACT_MATCH" } }],
      logCheckFailures: true, userLabels: { managed_by: "arthq" },
    };
    const { monitoredResource, ...mutable } = desired;
    const check = previous
      ? await request(`${previous.name}?updateMask=displayName,period,timeout,selectedRegions,httpCheck,contentMatchers,logCheckFailures,userLabels`, { ...mutable, name: previous.name }, "PATCH")
      : await request(`${parent}/uptimeCheckConfigs`, desired, "POST");
    const checkId = check.name.split("/").at(-1);
    const policyName = `${displayName} unavailable`;
    const oldPolicy = policies.find(policy => policy.displayName === policyName && policy.userLabels?.managed_by === "arthq");
    const policy = {
      displayName: policyName, enabled: true, combiner: "OR", userLabels: { managed_by: "arthq" },
      documentation: { mimeType: "text/markdown", content: `Check https://${origin.hostname}/api/${endpoint}, Cloud Run revision health and Firestore access. Follow docs/operations.md for recovery. Configure and test an owner-approved notification channel before relying on delivery.` },
      conditions: [{ ...(oldPolicy?.conditions?.[0]?.name ? { name: oldPolicy.conditions[0].name } : {}), displayName: "Two regions fail for five minutes", conditionThreshold: {
        filter: `resource.type="uptime_url" AND metric.type="monitoring.googleapis.com/uptime_check/check_passed" AND metric.label.check_id="${checkId}"`,
        comparison: "COMPARISON_GT", thresholdValue: 1, duration: "300s",
        aggregations: [{ alignmentPeriod: "300s", perSeriesAligner: "ALIGN_NEXT_OLDER", crossSeriesReducer: "REDUCE_COUNT_FALSE", groupByFields: ["resource.label.host"] }],
        trigger: { count: 1 },
      } }],
      alertStrategy: { autoClose: "1800s" },
    };
    const savedPolicy = oldPolicy
      ? await request(`${oldPolicy.name}?updateMask=displayName,enabled,combiner,userLabels,documentation,conditions,alertStrategy`, { ...policy, name: oldPolicy.name }, "PATCH")
      : await request(`${parent}/alertPolicies`, policy, "POST");
    results.push({ check: check.name, policy: savedPolicy.name, notificationChannels: savedPolicy.notificationChannels?.length || 0 });
  }
  return results;
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  try {
    const client = await new GoogleAuth({ scopes: ["https://www.googleapis.com/auth/cloud-platform"] }).getClient();
    const results = await configureMonitoring(process.env.MONITORING_PROJECT_ID || "", process.env.SITE_URL || "", async (path, body, method) => {
      const result = await client.request({ url: `https://monitoring.googleapis.com/v3/${path}`, method: method || "GET", data: body, timeout: 20000 });
      return result.data;
    });
    console.log(JSON.stringify({ checks: results }));
  } catch {
    console.error("Monitoring configuration failed. Check project, site, ADC and Monitoring IAM; credentials were not logged.");
    process.exitCode = 1;
  }
}
