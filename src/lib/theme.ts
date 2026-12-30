export const colors = {
  bg: '#09090E',
  surface: '#14141D',
  surface2: '#1D1D2A',
  border: '#2A2A3C',
  text: '#F5F5FA',
  textDim: '#A6A6BD',
  textMuted: '#85859D',
  accent: '#FF6B8B',
  accent2: '#FFB547',
  success: '#34D399',
  /** Error red, kept clearly apart from the brand pink and AA (4.5:1+) on every dark surface. */
  danger: '#F2453D',
  warning: '#FBBF24',
};

/**
 * Colour roles, so every screen uses colour the same way: the brand pink is the one
 * primary action, green means saved or done, amber means waiting or needs a look, red
 * is only for errors and deleting, and neutrals carry everything secondary.
 */
export const roles = {
  primary: colors.accent,
  onPrimary: '#0B0B10',
  success: colors.success,
  pending: colors.warning,
  error: colors.danger,
  neutral: colors.textDim,
};

export const brand: [string, string] = ['#FF6B8B', '#FFB547'];

export const modes = {
  receipt: {
    title: 'Receipt',
    verb: 'Scan a receipt',
    blurb: 'Items, totals and tax read out, with bill splitting.',
    icon: 'receipt',
    colors: ['#34D399', '#0EA5E9'] as [string, string],
  },
  menu: {
    title: 'Menu',
    verb: 'Read a menu',
    blurb: 'Translate dishes, explain them and flag dietary needs.',
    icon: 'restaurant',
    colors: ['#FFB547', '#FF6B8B'] as [string, string],
  },
  plant: {
    title: 'Plant',
    verb: 'Identify a plant',
    blurb: 'Name it, check its health and get care tips.',
    icon: 'leaf',
    colors: ['#A3E635', '#22C55E'] as [string, string],
  },
} as const;
