
import React, { useState } from 'react';
import ReactMarkdown from 'react-markdown';
import { ProductData } from '../types';

interface TelegramPreviewProps {
  product: ProductData;
  generatedText: string;
  loading: boolean;
  onRephrase?: (mode: 'shorter' | 'hype' | 'urgent') => void;
  isRephrasing?: boolean;
}

export const TelegramPreview: React.FC<TelegramPreviewProps> = ({ 
    product, 
    generatedText, 
    loading, 
    onRephrase, 
    isRephrasing,
}) => {
  const [viewMode, setViewMode] = useState<'mobile' | 'desktop'>('mobile');

  return (
    <div className="w-full flex flex-col items-center gap-6">
      
      {/* Device View Toggle */}
      <div className="flex bg-slate-800 p-1 rounded-lg border border-slate-700 shadow-lg z-10">
          <button 
              onClick={() => setViewMode('mobile')}
              className={`px-4 py-1.5 rounded-md text-xs font-medium transition-all flex items-center gap-2 ${viewMode === 'mobile' ? 'bg-slate-600 text-white shadow ring-1 ring-white/10' : 'text-slate-400 hover:text-slate-200'}`}
          >
              <i className="fa-solid fa-mobile-screen"></i> נייד
          </button>
          <button 
              onClick={() => setViewMode('desktop')}
              className={`px-4 py-1.5 rounded-md text-xs font-medium transition-all flex items-center gap-2 ${viewMode === 'desktop' ? 'bg-slate-600 text-white shadow ring-1 ring-white/10' : 'text-slate-400 hover:text-slate-200'}`}
          >
              <i className="fa-solid fa-desktop"></i> מחשב
          </button>
      </div>

      <div className={`w-full transition-all duration-500 ease-in-out ${viewMode === 'mobile' ? 'max-w-[360px]' : 'max-w-[580px]'}`}>
        
        <div className="bg-telegram-bg rounded-lg overflow-hidden shadow-2xl border border-gray-800 font-sans relative">
          
          {/* Telegram Header Mockup */}
          <div className="bg-telegram-surface px-4 py-3 flex items-center gap-3 border-b border-gray-800 select-none">
            <div className="w-10 h-10 rounded-full bg-gradient-to-tr from-blue-400 to-purple-500 flex items-center justify-center text-white font-bold text-lg shadow-inner">
              <i className="fa-solid fa-robot"></i>
            </div>
            <div>
              <h3 className="text-white font-semibold text-sm cursor-pointer hover:underline">AffiliateAI Bot</h3>
              <p className="text-telegram-primary text-xs">בוט</p>
            </div>
            <div className="mr-auto text-slate-500 text-sm">
                <i className="fa-solid fa-ellipsis-vertical px-2 cursor-pointer hover:text-slate-300"></i>
            </div>
          </div>

          {/* Message Area */}
          <div className="p-4 bg-[url('https://cdn.pixabay.com/photo/2019/04/04/18/50/pattern-4103332_1280.png')] bg-repeat bg-opacity-5 min-h-[300px]">
            <div className={`bg-telegram-surface rounded-tl-lg rounded-tr-lg rounded-bl-lg p-1 shadow-md mr-auto transition-all duration-300 border border-slate-700/30 ${viewMode === 'mobile' ? 'max-w-[95%]' : 'max-w-[85%]'}`}>
              
              {/* Product Image */}
              <div className="relative rounded-lg overflow-hidden mb-2 bg-gray-900 aspect-video flex items-center justify-center group cursor-pointer">
                {product.imageUrl ? (
                  <>
                      <img 
                        src={product.imageUrl} 
                        alt="Product" 
                        className="w-full h-full object-cover transition-transform duration-700 group-hover:scale-105"
                      />
                      {/* Zoom hint overlay */}
                      <div className="absolute inset-0 bg-black/20 opacity-0 group-hover:opacity-100 transition-opacity flex items-center justify-center pointer-events-none">
                          <i className="fa-solid fa-expand text-white/90 text-xl drop-shadow-md"></i>
                      </div>
                  </>
                ) : (
                  <div className="text-gray-600 flex flex-col items-center">
                    <i className="fa-regular fa-image text-3xl mb-2"></i>
                    <span className="text-xs">אין תמונה</span>
                  </div>
                )}
              </div>

              {/* Generated Text */}
              <div className={`px-3 pb-2 text-telegram-text leading-relaxed whitespace-pre-wrap text-right ${viewMode === 'mobile' ? 'text-sm' : 'text-base'}`} dir="rtl">
                {loading || isRephrasing ? (
                  <div className="animate-pulse space-y-2 py-2">
                    <div className="h-4 bg-telegram-message rounded w-3/4 opacity-70"></div>
                    <div className="h-4 bg-telegram-message rounded w-full opacity-70"></div>
                    <div className="h-4 bg-telegram-message rounded w-5/6 opacity-70"></div>
                  </div>
                ) : generatedText ? (
                  <ReactMarkdown 
                    components={{
                      a: ({node, ...props}) => <span className="text-telegram-primary font-medium hover:underline cursor-pointer break-all" {...props} />,
                      strong: ({node, ...props}) => <span className="font-bold text-white" {...props} />,
                      ul: ({node, ...props}) => <ul className="list-disc list-inside space-y-1 my-2" {...props} />,
                      li: ({node, ...props}) => <li className="text-telegram-text" {...props} />,
                    }}
                  >
                    {generatedText}
                  </ReactMarkdown>
                ) : (
                  <span className="text-telegram-hint italic">
                    הטקסט שייוצר על ידי ה-AI יופיע כאן...
                  </span>
                )}
              </div>
              
              <div className="flex justify-end px-2 pb-1 gap-1 items-center select-none">
                 {generatedText && <i className="fa-solid fa-check-double text-[10px] text-telegram-primary"></i>}
                 <span className="text-[10px] text-telegram-hint">
                    {new Date().toLocaleTimeString('he-IL', {hour: '2-digit', minute:'2-digit'})}
                 </span>
              </div>
            </div>
          </div>

          {/* Footer / CTA Mockup */}
          <div className="bg-telegram-surface p-3 border-t border-gray-800 flex justify-center hover:bg-slate-800/50 transition-colors cursor-pointer select-none">
            <button className="text-telegram-primary text-sm font-medium uppercase tracking-wide">
              צפה בערוץ
            </button>
          </div>
        </div>

        {/* Smart Edits Toolbar */}
        {generatedText && !loading && !isRephrasing && onRephrase && (
            <div className="flex flex-wrap items-center justify-center gap-3 animate-in fade-in slide-in-from-bottom-2 mt-4">
                <button 
                    onClick={() => onRephrase('shorter')}
                    className="px-4 py-2 bg-slate-800 hover:bg-slate-700 text-xs text-slate-300 rounded-full border border-slate-700 transition-all hover:scale-105 active:scale-95 flex items-center gap-2 shadow-lg"
                >
                    <i className="fa-solid fa-scissors text-blue-400"></i> קצר יותר
                </button>
                <button 
                    onClick={() => onRephrase('hype')}
                    className="px-4 py-2 bg-slate-800 hover:bg-slate-700 text-xs text-slate-300 rounded-full border border-slate-700 transition-all hover:scale-105 active:scale-95 flex items-center gap-2 shadow-lg"
                >
                    <i className="fa-solid fa-fire text-orange-400"></i> הוסף התלהבות
                </button>
                <button 
                    onClick={() => onRephrase('urgent')}
                    className="px-4 py-2 bg-slate-800 hover:bg-slate-700 text-xs text-slate-300 rounded-full border border-slate-700 transition-all hover:scale-105 active:scale-95 flex items-center gap-2 shadow-lg"
                >
                    <i className="fa-solid fa-stopwatch text-red-400"></i> דחיפות
                </button>
            </div>
        )}

      </div>
    </div>
  );
};
