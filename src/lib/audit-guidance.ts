export type Finding = {
  id: string;
  title: string;
  status: "pass" | "warning" | "error";
  detail: string;
};

export function severity(finding: Finding): string {
  if (finding.status === "error") return "High";
  if (finding.id === "robots" && /noindex/i.test(finding.detail))
    return "Critical";
  if (
    finding.status === "warning" &&
    ["title", "http-status", "canonical", "structured-data"].includes(
      finding.id,
    )
  )
    return "High";
  if (finding.status === "warning") return "Medium";
  return "Informational";
}

export function recommendation(finding: Finding): string {
  const guidance: Record<string, string> = {
    "duplicate-title":
      "Write distinct titles for pages with different purposes. Consolidate equivalent URLs if appropriate.",
    "duplicate-description":
      "Describe what makes this page different from the other pages with the same description.",
    "product-schema":
      "On product detail pages, add Product JSON-LD that matches the visible listing.",
    "product-name": "Provide the visible product name in the Product markup.",
    "product-image":
      "Include a crawlable product image URL in the Product markup.",
    "product-offer":
      "Check that offer price and currency match the displayed offer.",
    "product-stock": "Keep offer availability in sync with actual stock.",
    "http-status":
      "Confirm the intended page returns a successful response and redirects to the preferred URL.",
    title:
      "Write a unique, descriptive title that accurately summarizes the page.",
    description:
      "Add a unique, useful meta description that describes the page to potential visitors.",
    canonical:
      "Choose the preferred absolute URL and add one canonical link when appropriate.",
    "canonical-count":
      "Keep at most one consistent canonical link pointing to the preferred URL.",
    h1: "Use a clear primary heading and review the surrounding heading structure.",
    "heading-content": "Ensure the H1 contains meaningful visible text.",
    "images-alt":
      "Add contextual alt text to informative images; use empty alt text for decorative images.",
    links:
      "Add descriptive internal links where they help visitors discover related pages.",
    robots:
      "Review meta robots and response headers to ensure the page can be indexed when intended.",
    viewport:
      "Add a responsive viewport meta tag and test the layout on mobile screen sizes.",
    "open-graph":
      "Add accurate og:title, og:description, and og:image values for social previews.",
    "structured-data":
      "Validate JSON-LD syntax and separately verify schema properties.",
  };
  return (
    guidance[finding.id] ||
    "Review the evidence and confirm whether this applies to the page's intended behavior."
  );
}
