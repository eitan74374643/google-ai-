import React, { useState } from 'react';
import { loginUser, registerUser } from '../services/authService';
import { UserProfile } from '../types';

interface AuthModalProps {
  onAuthSuccess: (user: UserProfile) => void; 
}

export const AuthModal: React.FC<AuthModalProps> = ({ }) => {
  const [isLogin, setIsLogin] = useState(true);
  
  // Form State
  const [name, setName] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!email || !password) return;
    if (!isLogin && !name) return;
    
    setError(null);
    setLoading(true);

    try {
        if (isLogin) {
            await loginUser(email, password);
        } else {
            await registerUser(name, email, password);
        }
    } catch (err: any) {
        setError(err.message || "Authentication failed");
        setLoading(false);
    }
  };

  return (
    <div className="fixed inset-0 bg-black/90 backdrop-blur-sm z-[100] flex items-center justify-center p-4">
      <div className="bg-slate-900 border border-slate-700 w-full max-w-sm rounded-2xl shadow-2xl overflow-hidden flex flex-col animate-in fade-in zoom-in duration-300">
        
        {/* Header / Tabs */}
        <div className="flex border-b border-slate-700">
            <button 
                onClick={() => { setIsLogin(true); setError(null); }}
                className={`flex-1 py-4 text-sm font-bold transition-colors ${isLogin ? 'bg-slate-800 text-white border-b-2 border-blue-500' : 'bg-slate-900 text-slate-500 hover:text-slate-300'}`}
            >
                התחברות
            </button>
            <button 
                onClick={() => { setIsLogin(false); setError(null); }}
                className={`flex-1 py-4 text-sm font-bold transition-colors ${!isLogin ? 'bg-slate-800 text-white border-b-2 border-blue-500' : 'bg-slate-900 text-slate-500 hover:text-slate-300'}`}
            >
                הרשמה
            </button>
        </div>

        <div className="p-8">
            <div className="w-14 h-14 rounded-2xl bg-gradient-to-br from-blue-600 to-indigo-600 flex items-center justify-center mx-auto mb-6 shadow-lg shadow-blue-500/20">
                <i className={`fa-solid ${isLogin ? 'fa-right-to-bracket' : 'fa-user-plus'} text-white text-2xl`}></i>
            </div>
            
            <h2 className="text-xl font-bold text-white mb-2 text-center">
                {isLogin ? 'ברוך שובך!' : 'צור חשבון חדש'}
            </h2>
            <p className="text-slate-400 text-xs mb-6 text-center">
                {isLogin ? 'הכנס את פרטי החשבון שלך' : 'הנתונים שלך נשמרים מקומית בדפדפן זה.'}
            </p>

            {error && (
                <div className="bg-red-900/20 border border-red-500/30 text-red-400 text-xs p-3 rounded-lg mb-4 text-center">
                    <i className="fa-solid fa-circle-exclamation ml-1"></i> {error}
                </div>
            )}

            <form onSubmit={handleSubmit} className="space-y-4">
                
                {!isLogin && (
                    <div className="space-y-1">
                        <label className="text-xs text-slate-400 mr-1">שם מלא</label>
                        <input 
                            type="text" 
                            value={name}
                            onChange={(e) => setName(e.target.value)}
                            placeholder="ישראל ישראלי"
                            className="w-full bg-slate-950 border border-slate-700 rounded-lg px-4 py-3 text-white text-right focus:border-blue-500 focus:outline-none transition-all"
                        />
                    </div>
                )}

                <div className="space-y-1">
                    <label className="text-xs text-slate-400 mr-1">אימייל</label>
                    <input 
                        type="email" 
                        value={email}
                        onChange={(e) => setEmail(e.target.value)}
                        placeholder="your@email.com"
                        className="w-full bg-slate-950 border border-slate-700 rounded-lg px-4 py-3 text-white text-right focus:border-blue-500 focus:outline-none transition-all"
                        dir="ltr"
                    />
                </div>

                <div className="space-y-1">
                    <label className="text-xs text-slate-400 mr-1">סיסמה</label>
                    <input 
                        type="password" 
                        value={password}
                        onChange={(e) => setPassword(e.target.value)}
                        placeholder="••••••••"
                        className="w-full bg-slate-950 border border-slate-700 rounded-lg px-4 py-3 text-white text-right focus:border-blue-500 focus:outline-none transition-all"
                        dir="ltr"
                    />
                </div>
                
                <button 
                    type="submit"
                    disabled={loading || !email || !password}
                    className="w-full bg-blue-600 hover:bg-blue-500 text-white py-3 rounded-xl font-bold shadow-lg transition-all transform active:scale-95 flex items-center justify-center gap-2 mt-4"
                >
                    {loading ? <i className="fa-solid fa-circle-notch fa-spin"></i> : (isLogin ? 'התחבר' : 'הירשם')}
                </button>
            </form>
        </div>
      </div>
    </div>
  );
};