
import React, { useState, useEffect } from 'react';
import { UserProfile, PlanType } from '../types';
import { updateSettings, cancelSubscription, fetchSystemConfig, updateSystemConfig, PaymentMode, getPendingPayments, approvePaymentRequest, rejectPaymentRequest } from '../services/authService';
import { useToast } from '../hooks/useToast';

interface SettingsModalProps {
  user: UserProfile;
  onClose: () => void;
  onUpdateUser: (user: UserProfile) => void; 
  onUpgradeClick: (plan: PlanType) => void;
}

export const SettingsModal: React.FC<SettingsModalProps> = ({ user, onClose, onUpdateUser, onUpgradeClick }) => {
  const [activeTab, setActiveTab] = useState<'account' | 'plans' | 'admin'>('account');
  
  // Settings State
  const [affId, setAffId] = useState(user.settings.affiliateId);
  const [affTrace, setAffTrace] = useState(user.settings.affiliateTrace);
  const [botToken, setBotToken] = useState(user.settings.telegramBotToken);
  const [channelId, setChannelId] = useState(user.settings.targetChannelId);
  
  // Official API
  const [appKey, setAppKey] = useState(user.settings.aliExpressAppKey || '');
  const [appSecret, setAppSecret] = useState(user.settings.aliExpressAppSecret || '');
  
  // Auto Bot Settings
  const [interval, setIntervalVal] = useState(user.settings.autoPostIntervalMinutes);
  const [startTime, setStartTime] = useState(user.settings.autoPostStartTime);
  const [endTime, setEndTime] = useState(user.settings.autoPostEndTime);
  const [deepScan, setDeepScan] = useState(user.settings.useDeepScan ?? true);

  // Admin Payment Settings
  const [paymentLink, setPaymentLink] = useState('');
  const [contactLink, setContactLink] = useState('');
  const [paypalClientId, setPaypalClientId] = useState('');
  // New Admin Fields
  const [managerPhone, setManagerPhone] = useState('');
  const [unlockCode, setUnlockCode] = useState('');
  
  // Admin: Pending Requests
  const [pendingRequests, setPendingRequests] = useState<UserProfile[]>([]);

  const [saved, setSaved] = useState(false);
  const [loading, setLoading] = useState(false);

  const { showSuccessToast, showErrorToast, showWarningToast } = useToast();

  // Admin check for Keitan
  const isAdmin = user.email.toLowerCase().includes('keitan2106@gmail.com') || user.email.toLowerCase().includes('keitna2106@gmail.com');

  useEffect(() => {
    if (isAdmin) {
      // Async fetch for admin settings
      fetchSystemConfig().then(sysConfig => {
          setPaymentLink(sysConfig.paymentLink);
          setContactLink(sysConfig.contactLink || '');
          setPaypalClientId(sysConfig.paypalClientId || '');
          setManagerPhone(sysConfig.managerPhoneNumber || '');
          setUnlockCode(sysConfig.masterUnlockCode || '');
      });
      refreshPendingRequests();
    }
  }, [isAdmin]);

  const refreshPendingRequests = () => {
      setPendingRequests(getPendingPayments());
  };

  const handleSaveSettings = async () => {
    // SECURITY CHECK: Browser Autofill Detection
    if (appKey.includes('@') || appSecret.includes('@')) {
        showWarningToast("שגיאה: נראה שהדפדפן מילא את האימייל שלך במקום ה-API Key. אנא מחק והדבק את המפתח הנכון.");
        return;
    }

    setLoading(true);
    try {
        // 1. Save User Settings
        const newSettings = { 
            affiliateId: affId.trim(), 
            affiliateTrace: affTrace.trim(),
            telegramBotToken: botToken.trim(),
            targetChannelId: channelId.trim(),
            autoPostIntervalMinutes: Number(interval),
            autoPostStartTime: Number(startTime),
            autoPostEndTime: Number(endTime),
            useDeepScan: deepScan,
            aliExpressAppKey: appKey.trim(),
            aliExpressAppSecret: appSecret.trim()
        };
        
        await updateSettings(user.id, newSettings);
        
        // Optimistic update for UI
        const updatedUser = { ...user, settings: { ...user.settings, ...newSettings } };
        onUpdateUser(updatedUser);
        
        // 2. Save Admin System Config (if admin)
        if (isAdmin) {
            await updateSystemConfig({
                paymentLink: paymentLink,
                walletAddress: "",
                paymentMode: 'CALL_MANAGER',
                paymentInstructions: "Call manager",
                contactLink: contactLink,
                paypalClientId: paypalClientId,
                managerPhoneNumber: managerPhone,
                masterUnlockCode: unlockCode
            });
        }

        setSaved(true);
        showSuccessToast("ההגדרות נשמרו בהצלחה!");
        setTimeout(() => setSaved(false), 2000);
    } catch (error) {
        console.error("Save failed", error);
        showErrorToast("שגיאה בשמירת נתונים");
    } finally {
        setLoading(false);
    }
  };

  const handleCancelPlan = async () => {
    if (window.confirm("האם אתה בטוח שברצונך לבטל את המנוי? החשבון יעבור לגרסה החינמית מיידית.")) {
        try {
            await cancelSubscription(user.id);
            showSuccessToast("המנוי בוטל בהצלחה.");
            setTimeout(() => onClose(), 500); 
        } catch (error) {
            console.error("Cancellation failed", error);
            showErrorToast("שגיאה בביטול המנוי.");
        }
    }
  };

  return (
    <div className="fixed inset-0 bg-black/80 backdrop-blur-sm z-[100] flex items-center justify-center p-4">
      <div className="bg-slate-900 border border-slate-700 w-full max-w-2xl rounded-2xl shadow-2xl overflow-hidden flex flex-col max-h-[90vh]">
        
        {/* Header */}
        <div className="p-6 border-b border-slate-800 flex justify-between items-center bg-slate-800/50">
          <h2 className="text-2xl font-bold text-white">הגדרות וחשבון</h2>
          <button onClick={onClose} className="text-slate-400 hover:text-white transition-colors">
            <i className="fa-solid fa-xmark text-xl"></i>
          </button>
        </div>

        {/* Tabs */}
        <div className="flex border-b border-slate-800 overflow-x-auto">
          <button 
            onClick={() => setActiveTab('account')}
            className={`flex-1 min-w-[100px] py-4 text-sm font-medium transition-colors relative ${activeTab === 'account' ? 'text-blue-400 bg-slate-800/30' : 'text-slate-400 hover:text-slate-200'}`}
          >
            <i className="fa-solid fa-gear ml-2"></i> בוט
            {activeTab === 'account' && <div className="absolute bottom-0 left-0 right-0 h-0.5 bg-blue-500"></div>}
          </button>
          <button 
            onClick={() => setActiveTab('plans')}
            className={`flex-1 min-w-[100px] py-4 text-sm font-medium transition-colors relative ${activeTab === 'plans' ? 'text-purple-400 bg-slate-800/30' : 'text-slate-400 hover:text-slate-200'}`}
          >
            <i className="fa-solid fa-credit-card ml-2"></i> מנוי
            {activeTab === 'plans' && <div className="absolute bottom-0 left-0 right-0 h-0.5 bg-purple-500"></div>}
          </button>
          {isAdmin && (
            <button 
                onClick={() => setActiveTab('admin')}
                className={`flex-1 min-w-[120px] py-4 text-sm font-bold transition-colors relative ${activeTab === 'admin' ? 'text-green-400 bg-slate-800/30' : 'text-slate-400 hover:text-slate-200'}`}
            >
                <i className="fa-solid fa-sack-dollar ml-2"></i> מנהל
                {activeTab === 'admin' && <div className="absolute bottom-0 left-0 right-0 h-0.5 bg-green-500"></div>}
            </button>
          )}
        </div>

        {/* Content */}
        <div className="p-6 overflow-y-auto custom-scrollbar flex-1">
          
          {activeTab === 'admin' && isAdmin && (
            <div className="space-y-6 animate-in fade-in slide-in-from-bottom-2">
                <div className="bg-green-900/20 border border-green-500/30 p-4 rounded-xl">
                    <h3 className="text-lg font-bold text-green-400 mb-2">מערכת תשלומים (Call & Code)</h3>
                    <p className="text-sm text-slate-300">
                        שיטה זו מחליפה את התשלום האוטומטי. המשתמש יתקשר אליך, ישלם, ואתה תיתן לו את קוד הגישה.
                    </p>
                </div>

                <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                    <div className="bg-slate-800/50 p-4 rounded-lg border border-slate-700">
                        <label className="block text-sm font-bold text-white mb-2">
                             <i className="fa-solid fa-phone text-blue-400 ml-1"></i> מספר טלפון למנהל
                        </label>
                        <input 
                            type="text" 
                            value={managerPhone}
                            onChange={(e) => setManagerPhone(e.target.value)}
                            className="w-full bg-slate-950 border border-slate-700 rounded-lg px-4 py-3 text-white focus:border-green-500 focus:outline-none"
                            placeholder="0501234567"
                            dir="ltr"
                        />
                    </div>
                    <div className="bg-slate-800/50 p-4 rounded-lg border border-slate-700">
                        <label className="block text-sm font-bold text-white mb-2">
                            <i className="fa-solid fa-key text-yellow-400 ml-1"></i> קוד מאסטר
                        </label>
                        <input 
                            type="text" 
                            value={unlockCode}
                            onChange={(e) => setUnlockCode(e.target.value)}
                            className="w-full bg-slate-950 border border-slate-700 rounded-lg px-4 py-3 text-white font-mono text-center tracking-widest focus:border-blue-500 focus:outline-none"
                            placeholder="MAX2025"
                            dir="ltr"
                        />
                    </div>
                </div>

                <div className="flex justify-end pt-4 border-t border-slate-800">
                  <button 
                    onClick={handleSaveSettings}
                    disabled={loading}
                    className="bg-green-600 hover:bg-green-500 text-white px-8 py-2.5 rounded-lg text-sm font-medium transition-all shadow-lg shadow-green-900/20 flex items-center gap-2"
                  >
                    {loading ? <i className="fa-solid fa-circle-notch fa-spin"></i> : (saved ? <i className="fa-solid fa-check"></i> : <i className="fa-solid fa-save"></i>)}
                    {saved ? 'נשמר!' : 'שמור הגדרות מנהל'}
                  </button>
                </div>
            </div>
          )}

          {activeTab === 'account' && (
            <div className="space-y-6">
              
              {/* Profile Card */}
              <div className="bg-slate-800/50 p-4 rounded-xl border border-slate-700 flex items-center gap-4">
                  <img src={user.avatar} alt="User" className="w-12 h-12 rounded-full border-2 border-slate-600" />
                  <div>
                    <h3 className="font-bold text-white">{user.name}</h3>
                    <p className="text-xs text-slate-400">{user.email}</p>
                    <span className={`inline-block mt-1 text-[10px] px-2 py-0.5 rounded border ${
                      user.plan === 'MAX' ? 'bg-yellow-500/10 text-yellow-400 border-yellow-500/30' :
                      user.plan === 'PREMIUM' ? 'bg-purple-500/10 text-purple-400 border-purple-500/30' :
                      'bg-slate-700 text-slate-300 border-slate-600'
                    }`}>
                      {user.plan} PLAN
                    </span>
                  </div>
              </div>

              {/* Telegram Settings */}
              <div className="space-y-4">
                <h3 className="text-sm font-semibold text-slate-300 uppercase tracking-wider border-b border-slate-800 pb-2">
                    <i className="fa-brands fa-telegram text-blue-400 ml-2"></i> הגדרות טלגרם
                </h3>
                <div>
                  <label className="block text-xs text-slate-400 mb-1">Telegram Bot Token</label>
                  <input 
                    type="text" 
                    value={botToken}
                    onChange={(e) => setBotToken(e.target.value)}
                    className="w-full bg-slate-950 border border-slate-700 rounded-lg px-4 py-2 text-white text-xs font-mono focus:border-blue-500 focus:outline-none"
                    dir="ltr"
                    autoComplete="off"
                    name="setting_tg_token_v1"
                  />
                </div>
                <div>
                  <label className="block text-xs text-slate-400 mb-1">Target Channel ID</label>
                  <input 
                    type="text" 
                    value={channelId}
                    onChange={(e) => setChannelId(e.target.value)}
                    className="w-full bg-slate-950 border border-slate-700 rounded-lg px-4 py-2 text-white text-xs font-mono focus:border-blue-500 focus:outline-none"
                    dir="ltr"
                    autoComplete="off"
                    name="setting_tg_channel_v1"
                  />
                </div>
              </div>

              {/* AliExpress Settings */}
              <div className="space-y-4">
                <h3 className="text-sm font-semibold text-slate-300 uppercase tracking-wider border-b border-slate-800 pb-2 flex justify-between items-center">
                    <span><i className="fa-solid fa-money-bill-wave text-green-500 ml-2"></i> הגדרות הכנסה (AliExpress)</span>
                </h3>
                
                {/* ID & Trace */}
                <div className="grid grid-cols-2 gap-4">
                    <div>
                      <label className="block text-xs text-slate-400 mb-1">Affiliate ID (Portals)</label>
                      <input 
                        type="text" 
                        value={affId}
                        onChange={(e) => setAffId(e.target.value)}
                        className="w-full bg-slate-950 border border-slate-700 rounded-lg px-4 py-2 text-white text-xs font-mono focus:border-green-500 focus:outline-none"
                        placeholder="il12345678"
                        dir="ltr"
                        autoComplete="off"
                        name="setting_ae_id_v1"
                      />
                    </div>
                    <div>
                      <label className="block text-xs text-slate-400 mb-1">Tracking Trace</label>
                      <input 
                        type="text" 
                        value={affTrace}
                        onChange={(e) => setAffTrace(e.target.value)}
                        className="w-full bg-slate-950 border border-slate-700 rounded-lg px-4 py-2 text-white text-xs font-mono focus:border-green-500 focus:outline-none"
                        placeholder="Bot1"
                        dir="ltr"
                        autoComplete="off"
                        name="setting_ae_trace_v1"
                      />
                    </div>
                </div>

                {/* OFFICIAL API KEYS SECTION */}
                <div className="bg-slate-800/50 p-4 rounded-xl border border-slate-700 mt-2 relative">
                    <h4 className="text-sm font-bold text-white mb-1 flex items-center gap-2">
                        <i className="fa-solid fa-certificate text-orange-400"></i> Official API Keys (Optional)
                    </h4>
                    <p className="text-[10px] text-slate-400 mb-3">
                        הזן מפתחות כדי לייצר קישורי <code>s.click.aliexpress.com</code> אמיתיים (רשמיים).
                        <br/>
                        ללא מפתחות, הבוט ישתמש ב-TinyURL (עובד, אבל פחות יוקרתי).
                    </p>

                    <div className="space-y-3">
                         {/* FAKE FORM TO CONFUSE BROWSER */}
                         <form autoComplete="off" onSubmit={(e) => e.preventDefault()}>
                             <div>
                                <label className="block text-xs text-slate-400 mb-1">App Key</label>
                                <input 
                                    type="text" 
                                    name="setting_ae_k_v1"
                                    id="setting_ae_k_v1"
                                    autoComplete="off"
                                    data-lpignore="true" 
                                    value={appKey}
                                    onChange={(e) => setAppKey(e.target.value)}
                                    className="w-full bg-slate-950 border border-slate-700 rounded-lg px-4 py-2 text-white text-xs font-mono focus:border-orange-500 focus:outline-none"
                                    placeholder="324..."
                                    dir="ltr"
                                />
                             </div>
                             <div className="mt-2">
                                <label className="block text-xs text-slate-400 mb-1">App Secret</label>
                                <input 
                                    // Use 'text' type to bypass password managers
                                    type="text" 
                                    name="setting_ae_s_v1"
                                    id="setting_ae_s_v1"
                                    autoComplete="off"
                                    data-lpignore="true"
                                    value={appSecret}
                                    onChange={(e) => setAppSecret(e.target.value)}
                                    className="w-full bg-slate-950 border border-slate-700 rounded-lg px-4 py-2 text-white text-xs font-mono focus:border-orange-500 focus:outline-none"
                                    placeholder="••••••••••••••••"
                                    dir="ltr"
                                    // Make it LOOK like a password field
                                    style={{ 
                                        WebkitTextSecurity: 'disc',
                                        // @ts-ignore
                                        MozTextSecurity: 'circle' 
                                    } as React.CSSProperties}
                                />
                             </div>
                         </form>
                    </div>
                </div>
              </div>
              
              {/* Auto Bot Settings */}
              {user.plan === 'MAX' && (
                <div className="space-y-4 pt-4 border-t border-slate-800">
                  <h3 className="text-sm font-semibold text-slate-300 uppercase tracking-wider flex items-center gap-2">
                     <i className="fa-solid fa-robot text-purple-400"></i> הגדרות בוט אוטומטי
                  </h3>
                  
                  <div className="grid grid-cols-2 gap-4">
                      <div>
                        <label className="block text-xs text-slate-400 mb-1">תדירות פוסטים (דקות)</label>
                        <select 
                            value={interval}
                            onChange={(e) => setIntervalVal(Number(e.target.value))}
                            className="w-full bg-slate-950 border border-slate-700 rounded-lg px-4 py-2 text-white text-xs focus:border-purple-500 focus:outline-none"
                        >
                            {isAdmin && <option value={1}>בדיקה (דקה אחת)</option>}
                            <option value={20}>כל 20 דקות</option>
                            <option value={30}>כל 30 דקות</option>
                            <option value={45}>כל 45 דקות</option>
                            <option value={60}>כל שעה</option>
                            <option value={120}>כל שעתיים</option>
                        </select>
                      </div>
                      <div>
                         <label className="block text-xs text-slate-400 mb-1">איכות סריקה</label>
                         <button 
                            onClick={() => setDeepScan(!deepScan)}
                            className={`w-full py-2 rounded-lg text-xs font-medium border transition-all ${deepScan ? 'bg-purple-900/30 border-purple-500 text-purple-300' : 'bg-slate-900 border-slate-700 text-slate-500'}`}
                         >
                            {deepScan ? 'Deep Scan (מומלץ)' : 'סריקה רגילה'}
                         </button>
                      </div>
                  </div>

                  <div className="grid grid-cols-2 gap-4">
                      <div>
                        <label className="block text-xs text-slate-400 mb-1">שעת התחלה (0-23)</label>
                        <input 
                            type="number" 
                            min="0" max="23"
                            value={startTime}
                            onChange={(e) => setStartTime(Number(e.target.value))}
                            className="w-full bg-slate-950 border border-slate-700 rounded-lg px-4 py-2 text-white text-xs text-center focus:border-purple-500 focus:outline-none"
                        />
                      </div>
                      <div>
                        <label className="block text-xs text-slate-400 mb-1">שעת סיום (0-23)</label>
                        <input 
                            type="number" 
                            min="0" max="23"
                            value={endTime}
                            onChange={(e) => setEndTime(Number(e.target.value))}
                            className="w-full bg-slate-950 border border-slate-700 rounded-lg px-4 py-2 text-white text-xs text-center focus:border-purple-500 focus:outline-none"
                        />
                      </div>
                  </div>
                </div>
              )}

              <div className="flex justify-end pt-4 border-t border-slate-800">
                <button 
                  onClick={handleSaveSettings}
                  disabled={loading}
                  className="bg-blue-600 hover:bg-blue-500 text-white px-8 py-2.5 rounded-lg text-sm font-medium transition-all shadow-lg shadow-blue-900/20 flex items-center gap-2"
                >
                  {loading ? <i className="fa-solid fa-circle-notch fa-spin"></i> : (saved ? <i className="fa-solid fa-check"></i> : <i className="fa-solid fa-save"></i>)}
                  {saved ? 'נשמר!' : 'שמור שינויים'}
                </button>
              </div>
            </div>
          )}
          
          {/* Plans Tab Content (Same as before) */}
          {activeTab === 'plans' && (
            <div className="space-y-6">
                <div className="text-center mb-8">
                    <h3 className="text-xl font-bold text-white mb-2">התוכנית שלך: <span className="text-blue-400">{user.plan}</span></h3>
                    <p className="text-sm text-slate-400">שדרג כדי לקבל גישה לכל הפיצ'רים וליצור הכנסה אוטומטית.</p>
                </div>
                <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
                    {/* Free Plan */}
                    <div className={`border rounded-xl p-4 flex flex-col ${user.plan === 'FREE' ? 'border-blue-500 bg-blue-900/10' : 'border-slate-700 bg-slate-800/30'}`}>
                        <div className="mb-4">
                            <h4 className="text-lg font-bold text-white">חינם</h4>
                            <p className="text-2xl font-bold text-slate-200 mt-2">$0</p>
                        </div>
                        <ul className="space-y-2 text-xs text-slate-300 mb-6 flex-1">
                            <li><i className="fa-solid fa-check text-blue-500 ml-1"></i> פוסט 1 בשבוע</li>
                            <li><i className="fa-solid fa-check text-blue-500 ml-1"></i> יצירה ידנית בלבד</li>
                        </ul>
                        <button disabled={user.plan === 'FREE'} className="w-full py-2 rounded-lg text-sm font-medium bg-slate-700 text-slate-400 cursor-not-allowed">
                            {user.plan === 'FREE' ? 'נוכחי' : 'בחר'}
                        </button>
                    </div>

                    {/* Premium Plan */}
                    <div className={`border rounded-xl p-4 flex flex-col relative overflow-hidden ${user.plan === 'PREMIUM' ? 'border-purple-500 bg-purple-900/10' : 'border-slate-700 bg-slate-800/30'}`}>
                        <div className="mb-4">
                            <h4 className="text-lg font-bold text-white">Premium</h4>
                            <p className="text-2xl font-bold text-purple-400 mt-2">$10</p>
                        </div>
                        <ul className="space-y-2 text-xs text-slate-300 mb-6 flex-1">
                            <li><i className="fa-solid fa-check text-purple-500 ml-1"></i> ללא הגבלת פוסטים</li>
                            <li><i className="fa-solid fa-check text-purple-500 ml-1"></i> יצירה ידנית מהירה</li>
                            <li><i className="fa-solid fa-check text-purple-500 ml-1"></i> תמיכה ב-AI מתקדם</li>
                        </ul>
                        <button 
                            onClick={() => onUpgradeClick('PREMIUM')}
                            disabled={user.plan === 'PREMIUM' || user.plan === 'MAX'} 
                            className={`w-full py-2 rounded-lg text-sm font-bold transition-all ${user.plan === 'PREMIUM' ? 'bg-slate-700 text-slate-400' : 'bg-purple-600 hover:bg-purple-500 text-white'}`}
                        >
                            {user.plan === 'PREMIUM' ? 'נוכחי' : (user.plan === 'MAX' ? 'כלול' : 'שדרג')}
                        </button>
                    </div>

                    {/* Max Plan */}
                    <div className={`border rounded-xl p-4 flex flex-col relative overflow-hidden transform scale-105 shadow-xl ${user.plan === 'MAX' ? 'border-yellow-500 bg-yellow-900/10' : 'border-slate-600 bg-slate-800'}`}>
                        <div className="absolute top-0 right-0 bg-yellow-500 text-black text-[10px] font-bold px-2 py-0.5">מומלץ</div>
                        <div className="mb-4">
                            <h4 className="text-lg font-bold text-white">MAX Auto</h4>
                            <p className="text-2xl font-bold text-yellow-400 mt-2">$40</p>
                        </div>
                        <ul className="space-y-2 text-xs text-slate-300 mb-6 flex-1">
                            <li><i className="fa-solid fa-check text-yellow-500 ml-1"></i> הכל כולל הכל</li>
                            <li><i className="fa-solid fa-robot text-yellow-500 ml-1"></i> <strong>בוט אוטומטי מלא</strong></li>
                            <li><i className="fa-solid fa-bolt text-yellow-500 ml-1"></i> מפרסם לבד בטלגרם</li>
                            <li><i className="fa-solid fa-brain text-yellow-500 ml-1"></i> מחקר מוצרים אוטומטי</li>
                        </ul>
                        <button 
                            onClick={() => onUpgradeClick('MAX')}
                            disabled={user.plan === 'MAX'}
                            className={`w-full py-2 rounded-lg text-sm font-bold transition-all shadow-lg ${user.plan === 'MAX' ? 'bg-slate-700 text-slate-400' : 'bg-gradient-to-r from-yellow-500 to-orange-500 hover:from-yellow-400 hover:to-orange-400 text-black'}`}
                        >
                            {user.plan === 'MAX' ? 'נוכחי' : 'שדרג ל-MAX'}
                        </button>
                    </div>
                </div>

                {user.plan !== 'FREE' && (
                    <div className="pt-6 border-t border-slate-800 text-center">
                        <button onClick={handleCancelPlan} className="text-red-400 hover:text-red-300 text-xs underline">
                            בטל מנוי וחזור לתוכנית חינם
                        </button>
                    </div>
                )}
            </div>
          )}

        </div>
      </div>
    </div>
  );
};
