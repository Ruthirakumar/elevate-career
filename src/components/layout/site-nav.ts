/** Public-site navigation. Anchors are absolute (`/#…`) so they work from any page. */
export const MARKETING_NAV = [
  { label: "Subjects", href: "/#subjects" },
  { label: "How it works", href: "/#how-it-works" },
  { label: "For parents", href: "/#parents" },
  { label: "Safety", href: "/#safety" },
  { label: "FAQ", href: "/#faq" },
] as const;

export const AUTH_LINKS = {
  login: "/login",
  signup: "/signup",
} as const;
