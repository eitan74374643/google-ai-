import React, { useState, useEffect } from 'react';
import { PlanType } from '../types';
import { fetchSystemConfig, getCurrentUserId, redeemActivationCode } from '../services/authService';

interface PaymentModalProps {
  plan: PlanType;
  price: string;
  onSuccess: () => void;
  onClose: () => void;
}

export const PaymentModal: React.FC<PaymentModalProps> = ({ plan, price, onSuccess, onClose }) => {
  const [success, setSuccess] = useState(false);
  const [phone, setPhone] = useState('');
  const [code, setCode] = useState('');
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');

  useEffect(() => {
    fetchSystemConfig().then(config => {
        setPhone(config.managerPhoneNumber || "0500000000");
    });
  }, []);

  const handleUnlock = async () => {
      if(!code) return;
      setLoading(true);
      setError('');
      
      // Simulate network delay for effect
      await new Promise(resolve => setTimeout(resolve, 800));

      const userId = getCurrentUserId();
      if(userId) {
          const result = await redeemActivationCode(userId, code);
          if(result) {
              setSuccess(true);
              setTimeout(() => {
                  onSuccess();
              }, 2000);
          } else {
              setError('קוד שגוי. אנא צור קשר עם המנהל.');
              setLoading(false);
          }
      }
  };

  if (success) {
    return (
      <div className="fixed inset-0 bg-black/90 backdrop-blur-sm z-[110] flex items-center justify-center p-4">
        <div className="bg-slate-900 border border-slate-700 w-full max-w-sm rounded-2xl p-8 text-center animate-in zoom-in duration-300">
          <div className="w-16 h-16 bg-green-500/20 text-green-500 rounded-full flex items-center justify-center mx-auto mb-4 text-3xl">
            <i className="fa-solid fa-check"></i>
          </div>
          <h2 className="text-2xl font-bold text-white mb-2">קוד התקבל!</h2>
          <p className="text-slate-400">החשבון שודרג ל-MAX בהצלחה.</p>
        </div>
      </div>
    );
  }

  return (
    <div className="fixed inset-0 bg-black/90 backdrop-blur-sm z-[110] flex items-center justify-center p-4">
      <div className="bg-slate-900 border border-slate-700 w-full max-w-md rounded-2xl shadow-2xl overflow-hidden flex flex-col animate-in fade-in slide-in-from-bottom-8 duration-300 relative">
        
        <button onClick={onClose} className="absolute top-4 left-4 text-slate-400 hover:text-white z-10">
            <i className="fa-solid fa-xmark text-xl"></i>
        </button>

        <div className="bg-gradient-to-r from-blue-900 to-slate-900 p-6 border-b border-slate-800">
          <h2 className="text-xl font-bold text-white flex items-center gap-2">
            <i className="fa-solid fa-unlock-keyhole text-yellow-400"></i> שחרור חבילת MAX
          </h2>
          <p className="text-slate-400 text-xs mt-1">גרסה מלאה ללא הגבלות</p>
        </div>

        <div className="p-8 text-center space-y-8">
            
            {/* Step 1: Call */}
            <div className="bg-slate-800/50 p-6 rounded-xl border border-slate-700">
                <div className="w-12 h-12 bg-green-500/20 text-green-400 rounded-full flex items-center justify-center mx-auto mb-3 text-xl animate-pulse">
                    <i className="fa-solid fa-phone"></i>
                </div>
                <h3 className="text-lg font-bold text-white mb-2">שלב 1: התקשר למנהל</h3>
                <p className="text-sm text-slate-400 mb-4">
                    התקשר עכשיו כדי לבצע תשלום ולקבל את <strong>קוד הגישה</strong>.
                </p>
                <a 
                    href={`tel:${phone}`}
                    className="block w-full bg-green-600 hover:bg-green-500 text-white py-3 rounded-lg font-bold shadow-lg shadow-green-900/30 transition-transform active:scale-95"
                >
                    <i className="fa-solid fa-phone ml-2"></i> התקשר למנהל ({phone})
                </a>
            </div>

            {/* Step 2: Enter Code */}
            <div className="relative">
                <div className="absolute inset-0 flex items-center" aria-hidden="true">
                    <div className="w-full border-t border-slate-800"></div>
                </div>
                <div className="relative flex justify-center">
                    <span className="bg-slate-900 px-2 text-sm text-slate-500">יש לך כבר קוד?</span>
                </div>
            </div>

            <div>
                 <h3 className="text-lg font-bold text-white mb-3">שלב 2: הכנס קוד גישה</h3>
                 <input 
                    type="text" 
                    value={code}
                    onChange={(e) => setCode(e.target.value.toUpperCase())}
                    className="w-full bg-slate-950 border-2 border-slate-700 rounded-lg px-4 py-4 text-white text-center text-xl font-mono tracking-widest focus:border-blue-500 focus:outline-none mb-3 uppercase placeholder-slate-700"
                    placeholder="ENTER-CODE"
                    dir="ltr"
                 />
                 
                 {error && (
                     <p className="text-red-400 text-xs mb-3 animate-pulse">{error}</p>
                 )}

                 <button 
                    onClick={handleUnlock}
                    disabled={!code || loading}
                    className={`w-full py-3 rounded-lg font-bold shadow-lg flex items-center justify-center gap-2 transition-all
                        ${!code || loading ? 'bg-slate-800 text-slate-600 cursor-not-allowed' : 'bg-blue-600 hover:bg-blue-500 text-white'}
                    `}
                 >
                     {loading ? <i className="fa-solid fa-circle-notch fa-spin"></i> : <i className="fa-solid fa-lock-open"></i>}
                     שחרר גישה (MAX)
                 </button>
            </div>

        </div>
      </div>
    </div>
  );
};