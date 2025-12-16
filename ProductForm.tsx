import React, { useState, useRef } from 'react';
import { ProductData, BotStatus, AppSettings } from '../types';
import { fetchProductDetails, shortenUrl } from '../services/aliExpressService';
import { suggestTrendingKeyword, analyzeProductImage, getSearchContext } from '../services/geminiService';
import { useToast } from '../hooks/useToast';

interface ProductFormProps {
  onGenerate: (data: ProductData) => void;
  status: BotStatus;
  userSettings: AppSettings;
}

export const ProductForm: React.FC<ProductFormProps> = ({ onGenerate, status, userSettings }) => {
  const [mode, setMode] = useState<'link' | 'image'>('link');
  const [url, setUrl] = useState('');
  const [loadingFetch, setLoadingFetch] = useState(false);
  const [fetchError, setFetchError] = useState<string | null>(null);
  const [isManual, setIsManual] = useState(false);
  const [useSearchGrounding, setUseSearchGrounding] = useState(false);
  const fileInputRef = useRef<HTMLInputElement>(null);
  
  const { showErrorToast } = useToast();

  // State for manual details
  const [data, setData] = useState<ProductData>({
    title: '',
    price: '',
    originalPrice: '',
    description: '',
    imageUrl: '',
    affiliateLink: '',
    features: [],
    platform: 'AliExpress',
    customInstructions: '',
    searchContext: ''
  });

  const handleUrlChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    setUrl(e.target.value);
    setFetchError(null);
  };

  const handleFetchReal = async (overrideInput?: string) => {
    const inputToUse = overrideInput || url;
    if (!inputToUse) return;
    
    setLoadingFetch(true);
    setFetchError(null);
    
    try {
      // Use dynamic settings from Props + Pass API Keys
      const product = await fetchProductDetails(
        inputToUse, 
        userSettings.affiliateId, 
        userSettings.affiliateTrace,
        userSettings.useDeepScan,
        false, // Not in strict mode for manual fetch
        userSettings.aliExpressAppKey, // Pass Key
        userSettings.aliExpressAppSecret // Pass Secret
      );
      setData(prev => ({...prev, ...product}));
      setIsManual(true);
    } catch (err: any) {
      setFetchError(err.message || "נכשל במשיכת נתוני מוצר");
      showErrorToast(err.message || "נכשל במשיכת נתוני מוצר");
    } finally {
      setLoadingFetch(false);
    }
  };

  const handleAiSuggest = async () => {
    setLoadingFetch(true);
    setFetchError(null);
    try {
      const keyword = await suggestTrendingKeyword();
      setUrl(keyword);
      await handleFetchReal(keyword);
    } catch (err) {
      setFetchError("הצעת AI נכשלה. נסה שנית.");
      showErrorToast("הצעת AI נכשלה. נסה שנית.");
      setLoadingFetch(false);
    }
  };

  const handleImageUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;

    setLoadingFetch(true);
    setFetchError(null);

    const reader = new FileReader();
    reader.onloadend = async () => {
      try {
        const base64String = (reader.result as string).split(',')[1];
        const mimeType = file.type;
        
        const analysis = await analyzeProductImage(base64String, mimeType);
        
        setData(prev => ({
          ...prev,
          title: analysis.title || "",
          description: analysis.description || "",
          price: analysis.price || "",
          features: analysis.features || [],
          imageUrl: reader.result as string, // Use the uploaded image for preview
          platform: 'Other'
        }));
        setIsManual(true);
      } catch (err: any) {
        setFetchError(err.message);
        showErrorToast(err.message);
      } finally {
        setLoadingFetch(false);
      }
    };
    reader.readAsDataURL(file);
  };

  const handleShortenLink = async () => {
      if (!data.affiliateLink) return;
      try {
        const short = await shortenUrl(data.affiliateLink);
        setData(prev => ({ ...prev, affiliateLink: short }));
      } catch (err: any) {
        showErrorToast(`שגיאה בקיצור קישור: ${err.message}`);
      }
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    
    let finalData = { ...data };

    // Search Grounding Step
    if (useSearchGrounding && finalData.title) {
        setLoadingFetch(true); // Re-use loading state for visual feedback
        try {
            const context = await getSearchContext(finalData.title);
            finalData.searchContext = context;
        } catch (err) {
            console.warn("Grounding failed, proceeding without it.");
            showErrorToast("Search Grounding נכשל, ממשיך ללא מידע נוסף.");
        } finally {
            setLoadingFetch(false);
        }
    }

    onGenerate(finalData);
  };

  const isGenerating = status === BotStatus.GENERATING;

  return (
    <div className="bg-slate-800/50 backdrop-blur-md border border-slate-700 rounded-xl p-6 shadow-xl relative overflow-hidden">
      {/* Decorative Glow */}
      <div className="absolute top-0 right-0 w-32 h-32 bg-blue-500/10 rounded-full blur-3xl pointer-events-none"></div>

      <h2 className="text-xl font-bold text-white mb-6 flex items-center gap-2">
        <i className="fa-solid fa-bolt text-yellow-400 ml-2"></i> מקור המוצר
      </h2>

      {/* Mode Tabs */}
      <div className="flex bg-slate-900 p-1 rounded-lg mb-4">
        <button 
            onClick={() => setMode('link')}
            className={`flex-1 py-1.5 text-xs font-semibold rounded-md transition-all flex items-center justify-center ${mode === 'link' ? 'bg-slate-700 text-white shadow' : 'text-slate-400 hover:text-slate-200'}`}
        >
            <i className="fa-solid fa-link ml-2"></i> קישור / מילת מפתח
        </button>
        <button 
            onClick={() => setMode('image')}
            className={`flex-1 py-1.5 text-xs font-semibold rounded-md transition-all flex items-center justify-center ${mode === 'image' ? 'bg-slate-700 text-white shadow' : 'text-slate-400 hover:text-slate-200'}`}
        >
            <i className="fa-solid fa-image ml-2"></i> העלאת תמונה
        </button>
      </div>

      <div className="space-y-4">
        {mode === 'link' ? (
            /* URL Input */
            <div>
            <label className="block text-xs uppercase tracking-wider text-slate-400 font-semibold mb-2">
                קישור למוצר או מילת חיפוש
            </label>
            <div className="flex gap-2">
                <input
                type="text"
                value={url}
                onChange={handleUrlChange}
                placeholder="הדבק קישור או כתוב 'אוזניות בלוטוס'..."
                className="flex-1 bg-slate-900 border border-slate-700 text-white px-4 py-3 rounded-lg focus:ring-2 focus:ring-blue-500 focus:outline-none transition-all text-right"
                />
                <button
                type="button"
                onClick={() => handleFetchReal()}
                disabled={loadingFetch || !url}
                className={`px-4 py-2 rounded-lg font-medium transition-colors border border-slate-600 flex items-center
                    ${loadingFetch ? 'bg-slate-800 text-slate-500 cursor-not-allowed' : 'bg-slate-700 hover:bg-slate-600 text-white'}
                `}
                >
                <i className="fa-solid fa-search"></i>
                </button>
            </div>
            
            {/* AI Suggest Button */}
            <div className="mt-2 flex justify-end">
                <button 
                type="button"
                onClick={handleAiSuggest}
                disabled={loadingFetch}
                className="text-xs flex items-center gap-1.5 text-blue-400 hover:text-blue-300 transition-colors"
                >
                <i className="fa-solid fa-wand-magic-sparkles"></i> 
                {loadingFetch ? "חושב..." : "תן ל-AI למצוא לי מוצר"}
                </button>
            </div>
            </div>
        ) : (
            /* Image Input */
            <div>
                 <label className="block text-xs uppercase tracking-wider text-slate-400 font-semibold mb-2">
                    ניתוח תמונה (Gemini Vision)
                </label>
                <div 
                    onClick={() => fileInputRef.current?.click()}
                    className="border-2 border-dashed border-slate-600 rounded-lg p-6 text-center cursor-pointer hover:border-blue-500 hover:bg-slate-800/50 transition-all group"
                >
                    <input 
                        ref={fileInputRef}
                        type="file" 
                        accept="image/*" 
                        className="hidden" 
                        onChange={handleImageUpload}
                    />
                    <i className="fa-solid fa-cloud-arrow-up text-3xl text-slate-500 group-hover:text-blue-400 mb-2 transition-colors"></i>
                    <p className="text-sm text-slate-300 font-medium">לחץ להעלאת תמונת מוצר</p>
                    <p className="text-xs text-slate-500 mt-1">תומך ב-PNG, JPG</p>
                </div>
            </div>
        )}

        {fetchError && (
             <p className="text-red-400 text-xs mt-2 animate-pulse"><i className="fa-solid fa-triangle-exclamation ml-1"></i> {fetchError}</p>
        )}

        {/* Manual Data Toggle */}
        <div className="flex items-center justify-between py-2 border-t border-slate-700/50 pt-4">
          <span className="text-sm text-slate-300">עריכה ידנית</span>
          <button 
            type="button"
            onClick={() => setIsManual(!isManual)}
            className={`w-12 h-6 rounded-full p-1 transition-colors duration-300 ${isManual ? 'bg-blue-600' : 'bg-slate-600'}`}
          >
            <div className={`bg-white w-4 h-4 rounded-full shadow-md transform duration-300 ${isManual ? '-translate-x-6' : ''}`}></div>
          </button>
        </div>

        {/* Collapsible Manual Inputs */}
        {isManual && (
          <form className="space-y-4 animate-in fade-in slide-in-from-top-4 duration-300">
             <div className="grid grid-cols-2 gap-4">
               <div>
                  <label className="block text-xs text-slate-400 mb-1">כותרת</label>
                  <input 
                    value={data.title}
                    onChange={(e) => setData({...data, title: e.target.value})}
                    className="w-full bg-slate-900 border border-slate-700 rounded p-2 text-sm text-white focus:border-blue-500 focus:outline-none"
                  />
               </div>
               <div>
                  <label className="block text-xs text-slate-400 mb-1">פלטפורמה</label>
                  <select 
                    value={data.platform}
                    onChange={(e) => setData({...data, platform: e.target.value as any})}
                    className="w-full bg-slate-900 border border-slate-700 rounded p-2 text-sm text-white focus:border-blue-500 focus:outline-none"
                  >
                    <option value="AliExpress">AliExpress</option>
                    <option value="Amazon">Amazon</option>
                    <option value="Other">אחר</option>
                  </select>
               </div>
             </div>

             <div className="grid grid-cols-2 gap-4">
                <div>
                  <label className="block text-xs text-slate-400 mb-1">מחיר</label>
                  <input 
                    value={data.price}
                    onChange={(e) => setData({...data, price: e.target.value})}
                    className="w-full bg-slate-900 border border-slate-700 rounded p-2 text-sm text-white focus:border-blue-500 focus:outline-none"
                  />
                </div>
                <div>
                  <label className="block text-xs text-slate-400 mb-1">קישור לתמונה</label>
                  <input 
                    value={data.imageUrl}
                    onChange={(e) => setData({...data, imageUrl: e.target.value})}
                    className="w-full bg-slate-900 border border-slate-700 rounded p-2 text-sm text-white focus:border-blue-500 focus:outline-none text-left"
                    dir="ltr"
                  />
                </div>
             </div>

             <div>
                <label className="block text-xs text-slate-400 mb-1">תיאור</label>
                <textarea 
                  rows={3}
                  value={data.description}
                  onChange={(e) => setData({...data, description: e.target.value})}
                  className="w-full bg-slate-900 border border-slate-700 rounded p-2 text-sm text-white focus:border-blue-500 focus:outline-none"
                />
             </div>
             
             <div>
                <label className="block text-xs text-slate-400 mb-1">קישור שותפים (נוצר אוטומטית)</label>
                <div className="flex gap-2">
                    <input 
                      value={data.affiliateLink}
                      onChange={(e) => setData({...data, affiliateLink: e.target.value})}
                      className="w-full bg-slate-900 border border-slate-700 rounded p-2 text-xs text-blue-300 focus:border-blue-500 focus:outline-none text-left font-mono"
                      dir="ltr"
                      placeholder="הדבק קישור כאן..."
                    />
                    <button 
                       type="button"
                       onClick={handleShortenLink}
                       className="bg-slate-700 hover:bg-slate-600 text-slate-200 px-3 rounded border border-slate-600 transition-colors"
                       title="קצר קישור"
                    >
                       <i className="fa-solid fa-compress"></i>
                    </button>
                </div>
             </div>
          </form>
        )}

        {/* Intelligence Options */}
        <div className="pt-2 space-y-3">
             {/* Search Grounding Toggle */}
            <div className="flex items-center justify-between bg-slate-900/50 p-3 rounded-lg border border-slate-700/50">
                 <div className="flex items-center gap-2">
                    <div className="w-8 h-8 rounded-full bg-blue-500/10 flex items-center justify-center text-blue-400">
                        <i className="fa-brands fa-google"></i>
                    </div>
                    <div>
                        <p className="text-sm font-medium text-white">חיפוש מבוסס עובדות</p>
                        <p className="text-[10px] text-slate-400">העשר במידע וביקורות בזמן אמת</p>
                    </div>
                 </div>
                 <div 
                    onClick={() => setUseSearchGrounding(!useSearchGrounding)}
                    className={`w-10 h-5 rounded-full p-0.5 cursor-pointer transition-colors ${useSearchGrounding ? 'bg-green-500' : 'bg-slate-600'}`}
                 >
                    <div className={`h-4 w-4 bg-white rounded-full shadow-sm transform transition-transform ${useSearchGrounding ? '-translate-x-5' : ''}`}></div>
                 </div>
            </div>

            {/* Custom AI Instructions */}
            <div>
                <label className="block text-xs uppercase tracking-wider text-slate-400 font-semibold mb-2 flex justify-between">
                <span>הוראות AI מותאמות אישית (אופציונלי)</span>
                <span className="text-[10px] bg-indigo-500/20 text-indigo-300 px-1.5 rounded">Pro</span>
                </label>
                <textarea
                rows={2}
                value={data.customInstructions || ''}
                onChange={(e) => setData({...data, customInstructions: e.target.value})}
                placeholder="לדוגמה: 'הוסף הומור', 'תדגיש את חיי הסוללה', 'תכתוב בסגנון צעיר'..."
                className="w-full bg-slate-900 border border-slate-700 text-white px-3 py-2 rounded-lg text-sm focus:ring-1 focus:ring-indigo-500 focus:border-indigo-500 focus:outline-none transition-all placeholder-slate-600"
                />
            </div>
        </div>

        {/* Generate Button */}
        <button
          onClick={handleSubmit}
          disabled={isGenerating || !data.title}
          className={`w-full py-4 rounded-lg font-bold text-lg shadow-lg flex items-center justify-center gap-2 transition-all transform active:scale-95 mt-4
            ${isGenerating || !data.title
              ? 'bg-slate-700 text-slate-500 cursor-not-allowed' 
              : 'bg-gradient-to-r from-blue-600 to-indigo-600 hover:from-blue-500 hover:to-indigo-500 text-white shadow-blue-900/50'
            }`}
        >
          {isGenerating ? (
            <>
              <i className="fa-solid fa-circle-notch fa-spin ml-2"></i> 
              {useSearchGrounding ? "מחפש ויוצר..." : "מייצר תוכן..."}
            </>
          ) : (
            <>
              <i className="fa-solid fa-wand-magic-sparkles ml-2"></i> צור קופירייטינג עם AI
            </>
          )}
        </button>
      </div>
    </div>
  );
};