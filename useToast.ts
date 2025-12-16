import React, { createContext, useContext, useState, useCallback, ReactNode } from 'react';

export type ToastType = 'success' | 'error' | 'warning' | 'info';

export interface ToastData {
  id: string;
  message: string;
  type: ToastType;
}

interface ToastContextType {
  showSuccessToast: (message: string) => void;
  showErrorToast: (message: string) => void;
  showWarningToast: (message: string) => void;
  showInfoToast: (message: string) => void;
}

const ToastContext = createContext<ToastContextType | undefined>(undefined);

interface ToastContainerProps {
  toasts: ToastData[];
  onClose: (id: string) => void;
}

const ToastContainer: React.FC<ToastContainerProps> = ({ toasts, onClose }) => {
  const getToastColorClass = (type: ToastType) => {
    switch (type) {
      case 'success': return 'bg-green-600';
      case 'error': return 'bg-red-600';
      case 'warning': return 'bg-orange-500';
      case 'info': return 'bg-blue-600';
      default: return 'bg-slate-700';
    }
  };

  const getToastIconClass = (type: ToastType) => {
    switch (type) {
      case 'success': return 'fa-check-circle';
      case 'error': return 'fa-exclamation-circle';
      case 'warning': return 'fa-triangle-exclamation';
      case 'info': return 'fa-info-circle';
      default: return 'fa-info-circle';
    }
  };

  return React.createElement('div', { className: "fixed bottom-4 right-4 z-[150] space-y-3" },
    toasts.map((toast) => 
      React.createElement('div', {
          key: toast.id,
          className: `relative flex items-center gap-3 p-4 pr-10 rounded-lg shadow-xl text-white font-medium text-sm transition-all duration-300 ease-out toast-enter-animation ${getToastColorClass(toast.type)}`
        },
        React.createElement('i', { className: `fa-solid ${getToastIconClass(toast.type)} text-lg` }),
        React.createElement('span', null, toast.message),
        React.createElement('button', {
            onClick: () => onClose(toast.id),
            className: "absolute top-2 right-2 text-white/70 hover:text-white transition-colors",
            'aria-label': "Close toast"
          },
          React.createElement('i', { className: "fa-solid fa-xmark text-sm" })
        )
      )
    )
  );
};

export const ToastProvider: React.FC<{ children: ReactNode }> = ({ children }) => {
  const [toasts, setToasts] = useState<ToastData[]>([]);
  const TOAST_TIMEOUT = 5000;
  const MAX_DISPLAY_TOASTS = 3;

  const removeToast = useCallback((id: string) => {
    setToasts((prev) => prev.filter((toast) => toast.id !== id));
  }, []);

  const showToast = useCallback((message: string, type: ToastType) => {
    const id = Math.random().toString(36).substring(2, 9);
    const newToast: ToastData = { id, message, type };

    setToasts((prev) => {
      let updatedToasts = [...prev, newToast];
      if (updatedToasts.length > MAX_DISPLAY_TOASTS) {
        updatedToasts = updatedToasts.slice(updatedToasts.length - MAX_DISPLAY_TOASTS);
      }
      return updatedToasts;
    });

    setTimeout(() => {
      removeToast(id);
    }, TOAST_TIMEOUT);
  }, [removeToast]);

  const showSuccessToast = useCallback((message: string) => showToast(message, 'success'), [showToast]);
  const showErrorToast = useCallback((message: string) => showToast(message, 'error'), [showToast]);
  const showWarningToast = useCallback((message: string) => showToast(message, 'warning'), [showToast]);
  const showInfoToast = useCallback((message: string) => showToast(message, 'info'), [showToast]);

  return React.createElement(ToastContext.Provider, 
    { value: { showSuccessToast, showErrorToast, showWarningToast, showInfoToast } },
    children,
    React.createElement(ToastContainer, { toasts: toasts, onClose: removeToast })
  );
};

export const useToast = () => {
  const context = useContext(ToastContext);
  if (context === undefined) {
    throw new Error('useToast must be used within a ToastProvider');
  }
  return context;
};