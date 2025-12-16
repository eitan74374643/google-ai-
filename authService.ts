
import { UserProfile, PlanType, AppSettings, PaymentStatus } from '../types';

// --- LocalStorage Keys ---
const STORAGE_KEY_CURRENT_USER = "affiliateai_current_user_id"; 
const STORAGE_KEY_USERS_DB = "affiliateai_users_db"; 
const STORAGE_KEY_SYS_CONFIG = "affiliateai_sys_config";

// Admin Emails
const ADMIN_EMAILS = ['keitan2106@gmail.com', 'keitna2106@gmail.com'];

// --- Default Settings ---
const DEFAULT_SETTINGS: AppSettings = {
  affiliateId: "il1251095399rssae",
  affiliateTrace: "AutoUploaderBot",
  targetChannelId: "-1002570103055",
  telegramBotToken: "7637270179:AAGPieb4XXlFNVbvjwpwddBNBSLgHMBWLaI",
  autoPostIntervalMinutes: 30,
  autoPostStartTime: 8,  
  autoPostEndTime: 22,
  useDeepScan: true,
  // Pre-filled with your provided keys
  aliExpressAppKey: "515668",
  aliExpressAppSecret: "BRlovmaf9gUKMbz4Yq4kZCuZsMgeWWjJ"
};

// --- Types ---
export type PaymentMode = 'PAYPAL_AUTOMATED' | 'CALL_MANAGER';

export interface SystemConfig {
  paymentLink: string; 
  walletAddress: string; 
  paymentMode: PaymentMode;
  paymentInstructions: string;
  contactLink: string; 
  paypalClientId: string;
  managerPhoneNumber: string;
  masterUnlockCode: string;
}

const DEFAULT_SYS_CONFIG: SystemConfig = {
    paymentLink: "https://ko-fi.com/keitan", 
    walletAddress: "",
    paymentMode: 'CALL_MANAGER',
    paymentInstructions: "Call manager to unlock",
    contactLink: "https://t.me/keitan2106",
    paypalClientId: "",
    managerPhoneNumber: "0500000000",
    masterUnlockCode: "MAX2025"
};

interface StoredUser extends UserProfile {
    password?: string;
}

let currentUser: UserProfile | null = null;
let authListener: ((user: UserProfile | null) => void) | null = null;

// --- Helpers ---
const generateId = () => 'user_' + Math.random().toString(36).substr(2, 9);

const getUsersDB = (): Record<string, StoredUser> => {
    const dbStr = localStorage.getItem(STORAGE_KEY_USERS_DB);
    return dbStr ? JSON.parse(dbStr) : {};
};

const saveUsersDB = (db: Record<string, StoredUser>) => {
    localStorage.setItem(STORAGE_KEY_USERS_DB, JSON.stringify(db));
};

// --- Auth Functions (Login/Register/Logout same as before) ---
export const subscribeToAuth = (callback: (user: UserProfile | null) => void) => {
    authListener = callback;
    const currentUserId = localStorage.getItem(STORAGE_KEY_CURRENT_USER);
    if (currentUserId) {
        const db = getUsersDB();
        const storedUser = db[currentUserId];
        if (storedUser) {
             // Expiration Logic
            if (storedUser.subscriptionActive && storedUser.nextBillingDate) {
                if (Date.now() > storedUser.nextBillingDate) {
                    storedUser.plan = 'FREE';
                    storedUser.subscriptionActive = false;
                    storedUser.nextBillingDate = undefined;
                    db[currentUserId] = storedUser;
                    saveUsersDB(db);
                }
            }
            const { password, ...safeProfile } = storedUser;
            // Migration for old users without useDeepScan
            if (safeProfile.settings.useDeepScan === undefined) {
                safeProfile.settings.useDeepScan = true;
            }
            currentUser = safeProfile;
            callback(currentUser);
        } else { callback(null); }
    } else { callback(null); }
    return () => { authListener = null; };
};

export const registerUser = async (name: string, email: string, password: string): Promise<void> => {
    return new Promise((resolve, reject) => {
        setTimeout(() => {
            const db = getUsersDB();
            if (Object.values(db).some(u => u.email.toLowerCase() === email.toLowerCase())) {
                reject(new Error("Email already registered"));
                return;
            }
            const newId = generateId();
            const isAdmin = ADMIN_EMAILS.includes(email.toLowerCase());
            
            // Use defaults which now include the App Key/Secret
            const newUser: StoredUser = {
                id: newId,
                name: name,
                email: email,
                password: password, 
                avatar: `https://ui-avatars.com/api/?name=${encodeURIComponent(name)}&background=random&color=fff`,
                plan: isAdmin ? 'MAX' : 'FREE', 
                lastPostDate: 0,
                settings: DEFAULT_SETTINGS,
                isLoggedIn: true,
                subscriptionActive: isAdmin,
                paymentStatus: isAdmin ? 'APPROVED' : 'IDLE'
            };
            db[newId] = newUser;
            saveUsersDB(db);
            localStorage.setItem(STORAGE_KEY_CURRENT_USER, newId);
            const { password: _, ...safeProfile } = newUser;
            currentUser = safeProfile;
            if (authListener) authListener(currentUser);
            resolve();
        }, 800);
    });
};

export const loginUser = async (email: string, password: string): Promise<void> => {
    return new Promise((resolve, reject) => {
        setTimeout(() => {
            const db = getUsersDB();
            const foundUser = Object.values(db).find(u => u.email.toLowerCase() === email.toLowerCase() && u.password === password);
            if (foundUser) {
                localStorage.setItem(STORAGE_KEY_CURRENT_USER, foundUser.id);
                const { password: _, ...safeProfile } = foundUser;
                // Migration for old users without useDeepScan
                if (safeProfile.settings.useDeepScan === undefined) {
                    safeProfile.settings.useDeepScan = true;
                }
                currentUser = safeProfile;
                if (authListener) authListener(currentUser);
                resolve();
            } else {
                reject(new Error("Invalid email or password"));
            }
        }, 800);
    });
};

export const logout = async () => {
    currentUser = null;
    localStorage.removeItem(STORAGE_KEY_CURRENT_USER);
    if (authListener) authListener(null);
};

export const getCurrentUserId = () => currentUser?.id;

export const updateSettings = async (userId: string, settings: Partial<AppSettings>) => {
    const db = getUsersDB();
    const storedUser = db[userId];
    if (storedUser) {
        const newSettings = { ...storedUser.settings, ...settings };
        const updatedUser = { ...storedUser, settings: newSettings };
        db[userId] = updatedUser;
        saveUsersDB(db);
        const { password, ...safeProfile } = updatedUser;
        currentUser = safeProfile;
        if (authListener) authListener(safeProfile);
    }
};

// --- NEW FUNCTION: REDEEM CODE ---
export const redeemActivationCode = async (userId: string, code: string): Promise<boolean> => {
    const sysConfig = await fetchSystemConfig();
    const db = getUsersDB();
    const storedUser = db[userId];

    if (!storedUser) return false;

    // Check against the Master Code set in Admin Panel
    if (code === sysConfig.masterUnlockCode) {
        // Unlock MAX Plan
        const durationMs = 30 * 24 * 60 * 60 * 1000;
        const expirationDate = Date.now() + durationMs;

        const updatedUser: StoredUser = {
            ...storedUser,
            plan: 'MAX', // Always give MAX for the code
            subscriptionActive: true,
            nextBillingDate: expirationDate,
            last4Digits: 'CODE-ACTIVATION',
            paymentStatus: 'APPROVED',
            requestedPlan: undefined
        };

        db[userId] = updatedUser;
        saveUsersDB(db);

        const { password, ...safeProfile } = updatedUser;
        currentUser = safeProfile;
        if (authListener) authListener(safeProfile);
        return true;
    }
    
    return false;
};

export const upgradeUserPlan = async (userId: string, plan: PlanType, transactionId: string) => {
    // Legacy support for PayPal auto-approve
    const db = getUsersDB();
    const storedUser = db[userId];
    if (storedUser) {
        const durationMs = 30 * 24 * 60 * 60 * 1000;
        const expirationDate = Date.now() + durationMs;
        const updatedUser: StoredUser = {
            ...storedUser,
            plan: plan,
            subscriptionActive: true,
            nextBillingDate: expirationDate,
            last4Digits: transactionId,
            paymentStatus: 'APPROVED'
        };
        db[userId] = updatedUser;
        saveUsersDB(db);
        const { password, ...safeProfile } = updatedUser;
        currentUser = safeProfile;
        if (authListener) authListener(safeProfile);
    }
};

export const submitPaymentRequest = async (userId: string, requestedPlan: PlanType, transactionId: string, payerName: string) => {
     // Kept for backward compatibility if you switch mode back to Manual Link
    const db = getUsersDB();
    const storedUser = db[userId];
    if (storedUser) {
        const updatedUser: StoredUser = {
            ...storedUser,
            requestedPlan: requestedPlan, 
            last4Digits: transactionId,
            paymentName: payerName,
            paymentStatus: 'PENDING'
        };
        db[userId] = updatedUser;
        saveUsersDB(db);
        const { password, ...safeProfile } = updatedUser;
        currentUser = safeProfile;
        if (authListener) authListener(safeProfile);
    }
};

// Admin Functions (Get/Approve/Reject/Cancel/Usage) - Kept same
export const getPendingPayments = (): UserProfile[] => {
    const db = getUsersDB();
    return Object.values(db).filter(u => u.paymentStatus === 'PENDING').map(({ password, ...u }) => u);
};
export const approvePaymentRequest = async (userId: string) => {
    const db = getUsersDB();
    const storedUser = db[userId];
    if (storedUser && storedUser.requestedPlan) {
        const durationMs = 30 * 24 * 60 * 60 * 1000;
        const expirationDate = Date.now() + durationMs;
        const updatedUser: StoredUser = {
            ...storedUser,
            plan: storedUser.requestedPlan,
            subscriptionActive: true,
            nextBillingDate: expirationDate,
            paymentStatus: 'APPROVED',
            requestedPlan: undefined
        };
        db[userId] = updatedUser;
        saveUsersDB(db);
        if (currentUser?.id === userId) {
            const { password, ...safeProfile } = updatedUser;
            currentUser = safeProfile;
            if (authListener) authListener(safeProfile);
        }
    }
};
export const rejectPaymentRequest = async (userId: string) => {
    const db = getUsersDB();
    const storedUser = db[userId];
    if (storedUser) {
        const updatedUser: StoredUser = { ...storedUser, paymentStatus: 'REJECTED', requestedPlan: undefined, last4Digits: undefined, paymentName: undefined };
        db[userId] = updatedUser;
        saveUsersDB(db);
        if (currentUser?.id === userId) {
             const { password, ...safeProfile } = updatedUser;
            currentUser = safeProfile;
            if (authListener) authListener(safeProfile);
        }
    }
};
export const cancelSubscription = async (userId: string) => {
    const db = getUsersDB();
    const storedUser = db[userId];
    if (storedUser) {
        const updatedUser: StoredUser = { ...storedUser, plan: 'FREE', subscriptionActive: false, nextBillingDate: undefined, last4Digits: undefined, paymentStatus: 'IDLE', paymentName: undefined };
        db[userId] = updatedUser;
        saveUsersDB(db);
        const { password, ...safeProfile } = updatedUser;
        currentUser = safeProfile;
        if (authListener) authListener(safeProfile);
    }
};
export const recordUsage = async (userId: string) => {
    const db = getUsersDB();
    const storedUser = db[userId];
    if (storedUser) {
        const updatedUser = { ...storedUser, lastPostDate: Date.now() };
        db[userId] = updatedUser;
        saveUsersDB(db);
        const { password, ...safeProfile } = updatedUser;
        currentUser = safeProfile;
    }
};

// --- System Config ---
export const fetchSystemConfig = async (): Promise<SystemConfig> => {
    const savedConfig = localStorage.getItem(STORAGE_KEY_SYS_CONFIG);
    if (savedConfig) {
        return JSON.parse(savedConfig) as SystemConfig;
    }
    return DEFAULT_SYS_CONFIG;
};

export const updateSystemConfig = async (config: SystemConfig) => {
    localStorage.setItem(STORAGE_KEY_SYS_CONFIG, JSON.stringify(config));
};

export const checkPlanLimits = (user: UserProfile): { allowed: boolean; reason?: string } => {
  if (user.plan === 'MAX' || user.plan === 'PREMIUM') { return { allowed: true }; }
  const oneWeekMs = 7 * 24 * 60 * 60 * 1000;
  const timeSinceLastPost = Date.now() - user.lastPostDate;
  if (timeSinceLastPost < oneWeekMs && user.lastPostDate !== 0) {
    const daysLeft = Math.ceil((oneWeekMs - timeSinceLastPost) / (24 * 60 * 60 * 1000));
    return { allowed: false, reason: `הגעת למקסימום בתוכנית FREE (פוסט 1 בשבוע). תוכל לפרסם שוב בעוד ${daysLeft} ימים.` };
  }
  return { allowed: true };
};