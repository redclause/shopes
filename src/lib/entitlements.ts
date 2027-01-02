export const tiers = [
  "Free",
  "Starter",
  "Professional",
  "Business",
  "Agency",
] as const;
export const features = [
  "projects",
  "keywordSearches",
  "trackedKeywords",
  "crawlPages",
  "aiGenerations",
  "productAnalyses",
  "competitors",
  "history",
  "reports",
  "exports",
] as const;
type Feature = (typeof features)[number];
type Tier = (typeof tiers)[number];
type Limits = Partial<Record<Feature, number>>;
export const plans: Readonly<Record<Tier, Limits>> = {
  Free: {},
  Starter: {},
  Professional: {},
  Business: {},
  Agency: {},
};
// Observe only. Quotas remain unset pending usage measurements and product approval.
// Independent API, security and billing safeguards still apply.
export function entitlement(plan: Tier, feature: Feature, usage: number) {
  const limit = plans[plan][feature] ?? null;
  return {
    allowed: true,
    limit,
    used: usage,
    over: limit !== null && usage > limit,
  };
}
