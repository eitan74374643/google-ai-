
export interface ProductData {
  title: string;
  price: string;
  originalPrice?: string;
  description: string;
  imageUrl: string;
  affiliateLink: string;
  features: string[];
  platform: 'AliExpress' | 'Amazon' | 'Other';
  customInstructions?: string;
  searchContext?: string;
  originalLink?: string; // For validation of shortened links
}

export interface GeneratedPost {
  text: string;
  hashtags: string[];
}

export enum BotStatus {
  IDLE = 'IDLE',
  FETCHING = 'FETCHING',
  GENERATING = 'GENERATING',
  COMPLETE = 'COMPLETE',
  ERROR = 'ERROR'
}

export type PlanType = 'FREE' | 'PREMIUM' | 'MAX';
export type PaymentStatus = 'IDLE' | 'PENDING' | 'APPROVED' | 'REJECTED';

export interface AppSettings {
  affiliateId: string;
  affiliateTrace: string;
  targetChannelId: string;
  // New Settings
  telegramBotToken: string;
  autoPostIntervalMinutes: number; // e.g., 20, 30, 60
  autoPostStartTime: number; // Hour 0-23
  autoPostEndTime: number; // Hour 0-23
  useDeepScan: boolean; // Toggle for 1 vs 2 API calls
  
  // Official API Credentials
  aliExpressAppKey?: string;
  aliExpressAppSecret?: string;
}

export interface UserProfile {
  id: string;
  name: string;
  email: string;
  avatar: string;
  plan: PlanType;
  lastPostDate: number; // Timestamp
  settings: AppSettings;
  isLoggedIn: boolean;
  // Subscription Data
  subscriptionActive: boolean;
  nextBillingDate?: number;
  last4Digits?: string;
  // Verification
  paymentStatus: PaymentStatus;
  requestedPlan?: PlanType;
  paymentName?: string; // Name on the payment method (Bank/PayPal)
}