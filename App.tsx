import React, { useState, useEffect, useRef } from 'react';
import { ProductForm } from './components/ProductForm';
import { TelegramPreview } from './components/TelegramPreview';
import { ProductData, BotStatus, UserProfile, PlanType } from './types';
import { generateAffiliateCopy, fastRephrase, suggestTrendingKeyword, getSearchContext } from './services/geminiService';
import { sendToTelegram } from './services/telegramService';
import { subscribeToAuth, logout, recordUsage, checkPlanLimits, upgradeUserPlan } from './services/authService';
import { SettingsModal } from './components/SettingsModal';
import { AuthModal } from './components/AuthModal';
import { PaymentModal } from './components/PaymentModal';
import { fetchProductDetails } from './services/aliExpressService';
import { useToast } from './hooks/useToast';

// Tiny silent MP3 to keep the browser tab active in the background
const SILENT_MP3 = "data:audio/mp3;base64,SUQzBAAAAAAAI1RTSSEAAAAAAAAPAAADTGF2ZjU4LjIwLjEwMAAAAAAAAAAAAAAA//OEAAAAAAAAAAAAAAAAAAAAAAAASW5mbwAAAA8AAAAEAAABIADAwMDAwMDAwMDAwMDAwMDAwMDAwMDAwMDV1dXV1dXV1dXV1dXV1dXV1dXV1dXV1f////////////////////////////////////8AAAAATGF2YzU4LjEzAAAAAAAAAAAAAAAAJAAAAAAAAAAAASAAAAAA//OEAAAAAAAAAAAAAAAAAAAAAAA=";

const App: React.FC = () => {
  const [user, setUser] = useState<UserProfile | null>(null);
  const [isAuthLoading, setIsAuthLoading] = useState(true);
  
  // Modals
  const [showSettings, setShowSettings] = useState(false);
  const [showAuthModal, setShowAuthModal] = useState(false);
  const [paymentModalData, setPaymentModalData] = useState<{plan: PlanType, price: string} | null>(null);
  
  // Limit Reached Modal State
  const [limitReachedMsg, setLimitReachedMsg] = useState<string | null>(null);

  const [status, setStatus] = useState<BotStatus>(BotStatus.IDLE);
  const [product, setProduct] = useState<ProductData | null>(null);
  const [generatedText, setGeneratedText] = useState<string>("");
  const [isRephrasing, setIsRephrasing] = useState(false);
  
  // Mobile Simulation Mode
  const [isMobileMode, setIsMobileMode] = useState(false);
  
  // Telegram Sending States
  const [isSending, setIsSending] = useState(false);
  const [targetChannel, setTargetChannel] = useState("");

  // Auto Uploader States (MAX Plan)
  const [autoPilotActive, setAutoPilotActive] = useState(false);
  const [nextAutoPostTime, setNextAutoPostTime] = useState<Date | null>(null);
  const [autoLog, setAutoLog] = useState<string>("");

  // Refs for AutoPilot to access latest state inside intervals without resetting the timer
  const userRef = useRef(user);
  const autoPilotActiveRef = useRef(autoPilotActive);
  const audioRef = useRef<HTMLAudioElement | null>(null);

  const { showSuccessToast, showErrorToast, showInfoToast } = useToast();

  // Initialize Auth Subscription
  useEffect(() => {
    const unsubscribe = subscribeToAuth((u) => {
        setUser(u);
        if (u) {
            setTargetChannel(u.settings.targetChannelId);
            setShowAuthModal(false);
        }
        setIsAuthLoading(false);
    });

    return () => unsubscribe();
  }, []);

  // Keep refs synced
  useEffect(() => {
    userRef.current = user;
    autoPilotActiveRef.current = autoPilotActive;
    if (user) {
      setTargetChannel(user.settings.targetChannelId);
    }
  }, [user, autoPilotActive]);

  // --- CRITICAL FIX: Prevent Tab Close when Bot is Running ---
  useEffect(() => {
    const handleBeforeUnload = (e: BeforeUnloadEvent) => {
      if (autoPilotActive) {
        e.preventDefault();
        e.returnValue = ''; // Standard for Chrome/Firefox to show warning
        return '';
      }
    };

    window.addEventListener('beforeunload', handleBeforeUnload);
    return () => window.removeEventListener('beforeunload', handleBeforeUnload);
  }, [autoPilotActive]);

  // --- NEW: Screen Wake Lock (Prevent Sleep) & Audio Keep-Alive ---
  useEffect(() => {
    let wakeLock: any = null;

    const requestWakeLock = async () => {
      if ('wakeLock' in navigator && autoPilotActive) {
        try {
          // Request screen wake lock
          wakeLock = await (navigator as any).wakeLock.request('screen');
          console.log('Active: Screen Wake Lock (Bot will keep running)');
        } catch (err) {
          console.warn('Wake Lock error:', err);
        }
      }
    };

    // Audio Logic for Background Execution
    if (autoPilotActive) {
      requestWakeLock();
      // Play silent audio to prevent browser throttling
      if (audioRef.current) {
        audioRef.current.volume = 0.01; // Just barely audible (silent in reality)
        audioRef.current.play().catch(e => console.log("Audio autoplay blocked - interact with page first", e));
      }
    } else {
      if (wakeLock) wakeLock.release();
      if (audioRef.current) {
        audioRef.current.pause();
      }
    }

    return () => {
      if (wakeLock) wakeLock.release();
      if (audioRef.current) audioRef.current.pause();
    };
  }, [autoPilotActive]);

  // --- Auto Pilot Logic (Max Plan Only) ---
  useEffect(() => {
    let intervalId: any;

    // Only set up the interval if Pilot is Active
    if (!autoPilotActive) {
        setNextAutoPostTime(null);
        setAutoLog("");
        if (intervalId) clearInterval(intervalId);
        return;
    }

    const runAutoPilot = async () => {
      const currentUser = userRef.current;
      
      // Strict Plan Check
      if (!currentUser || currentUser.plan !== 'MAX') {
          setAutoPilotActive(false);
          showErrorToast("Auto-Bot is only available for the MAX plan.");
          if (intervalId) clearInterval(intervalId);
          return;
      }

      if (!autoPilotActiveRef.current) return;

      const now = new Date();
      const hour = now.getHours();
      
      const { 
          autoPostStartTime, 
          autoPostEndTime, 
          telegramBotToken, 
          targetChannelId, 
          affiliateId, 
          affiliateTrace, 
          useDeepScan,
          aliExpressAppKey,
          aliExpressAppSecret
      } = currentUser.settings;

      const isOperatingHours = hour >= autoPostStartTime && hour < autoPostEndTime;
      
      if (!isOperatingHours) {
        const msg = `💤 מחוץ לשעות פעילות (${autoPostStartTime}:00 - ${autoPostEndTime}:00)`;
        console.log("AutoPilot:", msg);
        setAutoLog(msg);
        return;
      }

      const msg = `🚀 מפעיל בוט אוטומטי... (${now.toLocaleTimeString()})`;
      console.log("AutoPilot:", msg);
      setAutoLog(msg);
      
      try {
        // 1. Get Keyword (Smart History & Rotation)
        setAutoLog("🧠 מחפש רעיון ויראלי (AI)...");
        await new Promise(r => setTimeout(r, 1000)); // UI delay for readability
        const keyword = await suggestTrendingKeyword();
        
        // 2. Fetch Product (Deep Scan: 100 Items -> Filter -> AI Select)
        setAutoLog(`🔍 סורק ${useDeepScan ? '100' : '50'} מוצרים עבור "${keyword}"...`);
        const prod = await fetchProductDetails(
            keyword, 
            affiliateId, 
            affiliateTrace, 
            useDeepScan, 
            true, // Strict Mode = True
            aliExpressAppKey, 
            aliExpressAppSecret
        );
        
        // 3. Search Grounding (Enrich with Real-Time Data)
        setAutoLog("🌍 מעשיר בנתוני שוק (Google)...");
        try {
            const context = await getSearchContext(prod.title);
            prod.searchContext = context;
        } catch (e) {
            console.log("AutoPilot Grounding skipped", e);
        }

        // 4. Generate Copy
        setAutoLog("✍️ כותב פוסט שיווקי...");
        const copy = await generateAffiliateCopy(prod);
        
        // 5. Send to Telegram
        setAutoLog("✈️ שולח לטלגרם...");
        await sendToTelegram(prod.imageUrl, copy, targetChannelId, telegramBotToken);
        
        // 6. Record Usage
        if (currentUser) await recordUsage(currentUser.id);
        
        showSuccessToast(`✅ אוטומציה הצליחה: פוסט חדש נשלח לערוץ!`);
        setAutoLog(`✅ פוסט נשלח בהצלחה! הבא בעוד ${currentUser?.settings.autoPostIntervalMinutes || 30} דקות.`);

      } catch (error: any) {
        showErrorToast(`❌ אוטומציה נכשלה: ${error.message}`);
        setAutoLog(`❌ שגיאת אוטומציה: ${error.message}`);
        console.error("AutoPilot Error:", error);
      } finally {
        const intervalMinutes = currentUser?.settings.autoPostIntervalMinutes || 30;
        const nextTime = new Date(Date.now() + intervalMinutes * 60 * 1000);
        setNextAutoPostTime(nextTime);
        setAutoLog(prev => `${prev}\n\nהפעלה הבאה: ${nextTime.toLocaleTimeString('he-IL', {hour: '2-digit', minute:'2-digit'})}`);
      }
    };

    // Initial run
    runAutoPilot(); 

    // Set up interval for subsequent runs
    const intervalMinutes = user?.settings.autoPostIntervalMinutes || 30;
    intervalId = setInterval(runAutoPilot, intervalMinutes * 60 * 1000);

    return () => clearInterval(intervalId); // Cleanup
  }, [autoPilotActive, user?.settings]); // Depend on user settings for interval changes


  const handleGenerateClick = async (productData: ProductData) => {
    if (!user) {
      setShowAuthModal(true);
      return;
    }

    const { allowed, reason } = checkPlanLimits(user);
    if (!allowed) {
      setLimitReachedMsg(reason || "הגעת למגבלת התוכנית שלך.");
      showInfoToast(reason || "הגעת למגבלת התוכנית שלך.");
      return;
    }

    setProduct(productData);
    setStatus(BotStatus.GENERATING);
    setGeneratedText("");

    try {
      const copy = await generateAffiliateCopy(productData);
      setGeneratedText(copy);
      setStatus(BotStatus.COMPLETE);
      await recordUsage(user.id); // Record usage after successful generation
      showSuccessToast("🎉 הפוסט נוצר בהצלחה!");
    } catch (error: any) {
      showErrorToast(`⚠️ שגיאה ביצירת הפוסט: ${error.message}`);
      setStatus(BotStatus.ERROR);
      console.error("Content Generation Error:", error);
    }
  };

  const handleRephrase = async (mode: 'shorter' | 'hype' | 'urgent') => {
    if (!generatedText || !user) return;
    if (user.plan === 'FREE') {
      showErrorToast("פיצ'ר העריכה החכמה זמין רק למנויי PREMIUM/MAX.");
      return;
    }

    setIsRephrasing(true);
    try {
      const rephrased = await fastRephrase(generatedText, mode);
      setGeneratedText(rephrased);
      showSuccessToast("📝 הפוסט נערך בהצלחה!");
    } catch (error: any) {
      showErrorToast(`⚠️ שגיאה בעריכה: ${error.message}`);
    } finally {
      setIsRephrasing(false);
    }
  };

  const handleCopyPost = () => {
    if (generatedText) {
      navigator.clipboard.writeText(generatedText);
      showSuccessToast("📋 הפוסט הועתק ללוח!");
    }
  };

  const handleSendToTelegram = async () => {
    if (!product || !generatedText || !user) return;

    if (!user.settings.telegramBotToken || !user.settings.targetChannelId) {
      showErrorToast("אנא הגדר את טוקן הבוט ומזהה הערוץ בהגדרות.");
      setShowSettings(true);
      return;
    }
    if (user.plan === 'FREE' && user.lastPostDate !== 0) { // Allow first post on free
      showErrorToast("שליחה לטלגרם זמינה רק למנויי Premium/Max, או לפוסט החינמי הראשון.");
      return;
    }

    setIsSending(true);
    try {
      await sendToTelegram(
        product.imageUrl, 
        generatedText, 
        user.settings.targetChannelId, 
        user.settings.telegramBotToken
      );
      showSuccessToast("🚀 הפוסט נשלח בהצלחה לטלגרם!");
      await recordUsage(user.id);
      // Re-fetch user to update lastPostDate
      subscribeToAuth((u) => setUser(u)); 
    } catch (error: any) {
      showErrorToast(`❌ שגיאה בשליחה לטלגרם: ${error.message}`);
      console.error("Telegram Send Error:", error);
    } finally {
      setIsSending(false);
    }
  };

  const toggleAutoPilot = () => {
    if (!user) {
        setShowAuthModal(true);
        return;
    }
    if (user.plan !== 'MAX') {
        showErrorToast("הבוט האוטומטי זמין רק למנויי MAX.");
        return;
    }
    setAutoPilotActive(prev => !prev);
  };

  // Function to handle opening payment modal from settings
  const handleUpgradeFromSettings = (plan: PlanType) => {
    if (!user) {
        setShowAuthModal(true);
        return;
    }
    // Already on requested plan or higher
    if ((plan === 'PREMIUM' && (user.plan === 'PREMIUM' || user.plan === 'MAX')) ||
        (plan === 'MAX' && user.plan === 'MAX')) {
        showInfoToast(`אתה כבר בתוכנית ${plan} או בתוכנית גבוהה יותר.`);
        return;
    }

    setShowSettings(false); // Close settings modal first
    const price = plan === 'PREMIUM' ? "$10" : "$40";
    setPaymentModalData({ plan, price });
  };


  if (isAuthLoading) {
    return (
      <div className="flex items-center justify-center min-h-screen bg-slate-900 text-white text-xl">
        <i className="fa-solid fa-spinner fa-spin mr-3"></i> טוען...
      </div>
    );
  }

  // If user is null, show AuthModal
  if (!user || showAuthModal) {
    return <AuthModal onAuthSuccess={u => setUser(u)} />;
  }

  return (
    <div className="min-h-screen bg-slate-900 flex flex-col items-center p-4 sm:p-6 lg:p-8 relative overflow-hidden">
      
      {/* Background gradient effects */}
      <div className="absolute inset-0 z-0 opacity-10">
        <div className="w-80 h-80 bg-purple-500 rounded-full blur-[100px] absolute top-10 left-10 animate-blob mix-blend-multiply filter"></div>
        <div className="w-96 h-96 bg-blue-500 rounded-full blur-[100px] absolute bottom-0 right-0 animate-blob animation-delay-2000 mix-blend-multiply filter"></div>
      </div>
      
      {/* Silent Audio for Wake Lock */}
      <audio ref={audioRef} src={SILENT_MP3} loop preload="auto"></audio>

      {/* Header */}
      <header className="w-full max-w-4xl flex justify-between items-center py-4 px-2 mb-8 z-10">
        <h1 className="text-3xl font-bold text-transparent bg-clip-text bg-gradient-to-r from-blue-400 to-purple-500 drop-shadow-lg flex items-center gap-3">
          <i className="fa-solid fa-robot text-blue-300"></i> AffiliateAI Bot
        </h1>
        <div className="flex items-center gap-4">
          {user.plan === 'MAX' && (
            <div className="relative group">
                <span className={`inline-flex items-center gap-2 px-3 py-1 text-sm font-medium rounded-full cursor-pointer transition-colors duration-200 
                  ${autoPilotActive ? 'bg-green-600/20 text-green-400 border border-green-500/30' : 'bg-slate-700/50 text-slate-400 border border-slate-600/50 hover:border-slate-500/50'}`}
                  onClick={toggleAutoPilot}
                >
                  <i className={`fa-solid fa-power-off ${autoPilotActive ? 'text-green-400' : 'text-slate-400'}`}></i>
                  Auto-Bot
                  {autoPilotActive && <i className="fa-solid fa-circle-notch fa-spin text-green-400"></i>}
                </span>
                {autoPilotActive && autoLog && (
                  <div className="absolute top-full right-0 mt-2 p-3 text-xs bg-slate-800 text-slate-300 rounded-lg shadow-xl border border-slate-700 min-w-[250px] whitespace-pre-wrap max-h-40 overflow-y-auto custom-scrollbar opacity-0 group-hover:opacity-100 transition-opacity duration-300 pointer-events-none group-hover:pointer-events-auto">
                    {autoLog}
                  </div>
                )}
            </div>
          )}
          <button 
            onClick={() => setShowSettings(true)}
            className="text-slate-300 hover:text-white transition-colors text-lg"
            title="הגדרות"
          >
            <i className="fa-solid fa-gear"></i>
          </button>
          <button 
            onClick={logout}
            className="text-red-400 hover:text-red-300 transition-colors text-lg"
            title="התנתק"
          >
            <i className="fa-solid fa-right-from-bracket"></i>
          </button>
        </div>
      </header>

      {/* Main Content Area */}
      <main className="w-full max-w-4xl grid grid-cols-1 lg:grid-cols-2 gap-8 mb-8 z-10">
        <ProductForm onGenerate={handleGenerateClick} status={status} userSettings={user.settings} />
        <div className="relative">
          <TelegramPreview 
            product={product || { title: '', price: '', description: '', imageUrl: '', affiliateLink: '', features: [], platform: 'Other' }}
            generatedText={generatedText}
            loading={status === BotStatus.GENERATING}
            onRephrase={user.plan !== 'FREE' ? handleRephrase : undefined}
            isRephrasing={isRephrasing}
          />

          {generatedText && status === BotStatus.COMPLETE && (
            <div className="flex flex-wrap gap-4 justify-center mt-6 animate-in fade-in slide-in-from-bottom-2 z-20">
              <button
                onClick={handleCopyPost}
                className="bg-slate-700 hover:bg-slate-600 text-white px-6 py-3 rounded-full shadow-lg transition-all transform active:scale-95 flex items-center gap-2 text-sm font-medium border border-slate-600"
              >
                <i className="fa-solid fa-copy"></i> העתק פוסט
              </button>
              <button
                onClick={handleSendToTelegram}
                disabled={isSending}
                className={`px-6 py-3 rounded-full shadow-lg transition-all transform active:scale-95 flex items-center gap-2 text-sm font-medium
                  ${isSending 
                    ? 'bg-blue-800 text-blue-300 cursor-not-allowed' 
                    : 'bg-gradient-to-r from-blue-600 to-indigo-600 hover:from-blue-500 hover:to-indigo-500 text-white shadow-blue-900/50'
                  }`}
              >
                {isSending ? (
                  <>
                    <i className="fa-solid fa-paper-plane fa-fade"></i> שולח לטלגרם...
                  </>
                ) : (
                  <>
                    <i className="fa-solid fa-paper-plane"></i> שלח לטלגרם
                  </>
                )}
              </button>
            </div>
          )}
        </div>
      </main>

      {/* Footer */}
      <footer className="w-full max-w-4xl text-center py-6 text-slate-500 text-sm z-10">
        &copy; {new Date().getFullYear()} AffiliateAI Bot. כל הזכויות שמורות.
      </footer>

      {showSettings && <SettingsModal user={user} onClose={() => setShowSettings(false)} onUpdateUser={setUser} onUpgradeClick={handleUpgradeFromSettings} />}
      {paymentModalData && <PaymentModal plan={paymentModalData.plan} price={paymentModalData.price} onSuccess={() => { setPaymentModalData(null); setShowSettings(true); showSuccessToast("שדרוג בוצע בהצלחה!"); }} onClose={() => setPaymentModalData(null)} />}

      {limitReachedMsg && (
        <div className="fixed inset-0 bg-black/80 backdrop-blur-sm z-[110] flex items-center justify-center p-4">
          <div className="bg-slate-900 border border-slate-700 w-full max-w-sm rounded-2xl p-8 text-center animate-in zoom-in duration-300">
            <div className="w-16 h-16 bg-red-500/20 text-red-500 rounded-full flex items-center justify-center mx-auto mb-4 text-3xl">
              <i className="fa-solid fa-triangle-exclamation"></i>
            </div>
            <h2 className="text-2xl font-bold text-white mb-2">מגבלת שימוש</h2>
            <p className="text-slate-400">{limitReachedMsg}</p>
            <button onClick={() => setLimitReachedMsg(null)} className="mt-6 bg-blue-600 hover:bg-blue-500 text-white px-6 py-3 rounded-lg font-bold">
              הבנתי
            </button>
          </div>
        </div>
      )}
    </div>
  );
};

export default App;