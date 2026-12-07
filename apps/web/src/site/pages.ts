/** The legal site's pages (SPEC-029 SG-PRIV-010). `slug` is the served path and the output file name. */
export interface Page {
  readonly slug: string;
  readonly title: string;
  readonly nav: string;
}

export const PAGES: readonly Page[] = [
  { slug: 'index', title: 'Slowglass', nav: 'Home' },
  { slug: 'privacy', title: 'Privacy policy', nav: 'Privacy' },
  { slug: 'health-data', title: 'Consumer Health Data Privacy Policy', nav: 'Health data' },
  { slug: 'crisis-protocol', title: 'Crisis protocol', nav: 'Crisis protocol' },
  { slug: 'delete-data', title: 'How to delete your data', nav: 'Delete your data' },
  { slug: 'terms', title: 'Terms of Service', nav: 'Terms' },
];

/** SG-PRIV-015: the crisis page must name every one of these. */
export const CRISIS_NUMBERS = ['988', '741741', '911'] as const;
