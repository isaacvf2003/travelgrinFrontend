export const adminBackendProxySegment = "admin-backend";

export const adminBackendRoutes = [
  "categories",
  "categories/:id",
  "dashboard-history",
  "dlocal-subscription-plans",
  "featured-plan-prices",
  "filter-groups",
  "filter-groups/:id",
  "filter-options",
  "filter-options/:id",
  "filters",
  "oferente-destinations",
  "promo-codes",
  "publications",
  "publications/:id",
  "scraper-settings",
  "provider-form-settings",
  "travel-service-payments",
  "travel-service-payments/refund",
];

export function getAdminBackendPath(segments: string[]) {
  const matches = adminBackendRoutes.some((route) => {
    const parts = route.split("/");
    return parts.length === segments.length && parts.every((part, index) => (
      part === ":id"
        ? Boolean(segments[index]) && ![".", ".."].includes(segments[index])
        : part === segments[index]
    ));
  });
  return matches ? `admin/${segments.map(encodeURIComponent).join("/")}` : null;
}
