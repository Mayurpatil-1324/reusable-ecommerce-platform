import type { CurrencyCode, ImageAsset, LocaleCode, SeoMetadata } from './common.js';

export type BusinessType =
  | 'cosmetics'
  | 'fashion'
  | 'footwear'
  | 'electronics'
  | 'lifestyle'
  | 'general';

export type ThemePreset = 'luxury' | 'editorial' | 'minimal' | 'bold';

export type ThemeColorTokens = {
  background: string;
  surface: string;
  surfaceMuted: string;
  text: string;
  textMuted: string;
  primary: string;
  primaryContrast: string;
  secondary: string;
  secondaryContrast: string;
  accent: string;
  border: string;
  success: string;
  warning: string;
  danger: string;
};

export type ThemeTypographyTokens = {
  fontSans: string;
  fontDisplay: string;
  fontMono: string;
  baseSizePx: number;
  lineHeightBase: number;
  lineHeightHeading: number;
  letterSpacingWide: string;
};

export type ThemeSpacingTokens = {
  xs: string;
  sm: string;
  md: string;
  lg: string;
  xl: string;
  xxl: string;
  containerMaxWidth: string;
};

export type ThemeBorderTokens = {
  radiusNone: string;
  radiusSm: string;
  radiusMd: string;
  radiusLg: string;
  radiusFull: string;
  widthThin: string;
};

export type ThemeShadowTokens = {
  none: string;
  sm: string;
  md: string;
  lg: string;
};

export type ThemeComponentTokens = {
  buttonRadius: string;
  cardRadius: string;
  inputRadius: string;
  headerHeight: string;
};

export interface ThemeTokens {
  colors: ThemeColorTokens;
  typography: ThemeTypographyTokens;
  spacing: ThemeSpacingTokens;
  borders: ThemeBorderTokens;
  shadows: ThemeShadowTokens;
  components: ThemeComponentTokens;
}

export interface PartialThemeTokens {
  colors?: Partial<ThemeColorTokens>;
  typography?: Partial<ThemeTypographyTokens>;
  spacing?: Partial<ThemeSpacingTokens>;
  borders?: Partial<ThemeBorderTokens>;
  shadows?: Partial<ThemeShadowTokens>;
  components?: Partial<ThemeComponentTokens>;
}

export interface ThemeConfig {
  preset: ThemePreset;
  tokens?: PartialThemeTokens;
}

export type FeatureFlagKey =
  | 'wishlist'
  | 'reviews'
  | 'coupons'
  | 'productComparison'
  | 'recentlyViewed'
  | 'backInStockAlerts'
  | 'priceDropAlerts'
  | 'loyalty'
  | 'referrals'
  | 'giftCards'
  | 'newsletter'
  | 'supportTickets'
  | 'beautyAI'
  | 'skinAnalysis'
  | 'hairAnalysis'
  | 'beautyRoutines'
  | 'ingredientChecker'
  | 'shadeFinder'
  | 'virtualTryOn'
  | 'sizeGuide'
  | 'fitGuide'
  | 'outfitRecommendations';

export type FeatureFlags = Partial<Record<FeatureFlagKey, boolean>>;

export type CategoryAttributeType =
  | 'text'
  | 'textarea'
  | 'number'
  | 'boolean'
  | 'select'
  | 'multiselect'
  | 'list';

export interface AttributeOption {
  value: string;
  label: string;
}

export interface CategoryAttributeDefinition {
  key: string;
  label: string;
  type: CategoryAttributeType;
  required?: boolean;
  filterable?: boolean;
  variantAxis?: boolean;
  unit?: string;
  description?: string;
  options?: AttributeOption[];
}

export interface CategoryConfig {
  slug: string;
  name: string;
  description?: string;
  image?: ImageAsset;
  visible: boolean;
  order: number;
  parentSlug?: string;
  attributeKeys: string[];
}

export type PageSectionType =
  | 'hero-banner'
  | 'promo-banner'
  | 'category-grid'
  | 'featured-products'
  | 'trending-products'
  | 'best-sellers'
  | 'new-arrivals'
  | 'collections'
  | 'testimonials'
  | 'newsletter'
  | 'brand-showcase'
  | 'editorial'
  | 'custom-promo';

export type PageSectionLayoutVariant =
  | 'default'
  | 'split'
  | 'centered'
  | 'full-bleed'
  | 'grid'
  | 'carousel'
  | 'minimal';

export interface PageSectionConfig<TContent = Record<string, unknown>> {
  id: string;
  type: PageSectionType;
  visible: boolean;
  order: number;
  variant?: PageSectionLayoutVariant;
  title?: string;
  subtitle?: string;
  content: TContent;
}

export interface NavItem {
  label: string;
  href: string;
  children?: NavItem[];
}

export interface FooterColumn {
  heading: string;
  links: { label: string; href: string }[];
}

export interface SocialLink {
  platform: 'instagram' | 'facebook' | 'youtube' | 'x' | 'pinterest' | 'linkedin' | 'tiktok';
  url: string;
  label?: string;
}

export interface ContactInfo {
  email: string;
  phone?: string;
  address?: string;
  supportHours?: string;
}

export type PaymentProviderKey = 'razorpay' | 'mock' | 'cod';
export type ShippingProviderKey = 'mock' | 'shiprocket' | 'delhivery' | 'manual';

export interface StoreIntegrationRefs {
  paymentProviders: PaymentProviderKey[];
  shippingProvider: ShippingProviderKey;
  mediaProvider: 'cloudinary';
}

export interface ProductDisplayConfig {
  productsPerPage: number;
  showRatings: boolean;
  showDiscountBadge: boolean;
  showQuickAdd: boolean;
  showStockIndicator: boolean;
  defaultSort: 'featured' | 'newest' | 'price-asc' | 'price-desc' | 'rating-desc';
}

export interface StoreBranding {
  tagline?: string;
  logo: ImageAsset;
  logoDark?: ImageAsset;
  faviconUrl?: string;
}

export interface StoreConfig {
  schemaVersion: number;
  storeId: string;
  storeName: string;
  businessType: BusinessType;
  branding: StoreBranding;
  theme: ThemeConfig;
  currency: CurrencyCode;
  locale: LocaleCode;
  supportedLocales: LocaleCode[];
  navigation: {
    header: NavItem[];
    footer: FooterColumn[];
  };
  homepageSections: PageSectionConfig[];
  productDisplay: ProductDisplayConfig;
  categories: CategoryConfig[];
  attributeDefinitions: CategoryAttributeDefinition[];
  features: FeatureFlags;
  integrations: StoreIntegrationRefs;
  seo: SeoMetadata;
  contact: ContactInfo;
  socialLinks: SocialLink[];
}
