import { ClerkProvider } from '@clerk/react';
import { QueryClientProvider } from '@tanstack/react-query';
import React from 'react';
import ReactDOM from 'react-dom/client';
import { BrowserRouter } from 'react-router-dom';
import { App } from './App';
import { PandaMascotProvider } from './components/panda';
import { AuthProvider } from './hooks/useAuth';
import { ThemeProvider } from './hooks/useTheme';
import { ToastProvider } from './hooks/useToast';
import './index.css';
import { CLERK_AUTH_ENABLED, CLERK_PUBLISHABLE_KEY } from './lib/clerkConfig';
import { queryClient } from './lib/queryClient';

function AppTree() {
  return (
    <QueryClientProvider client={queryClient}>
      <BrowserRouter>
        <ThemeProvider>
          <ToastProvider>
            <AuthProvider>
              <PandaMascotProvider>
                <App />
              </PandaMascotProvider>
            </AuthProvider>
          </ToastProvider>
        </ThemeProvider>
      </BrowserRouter>
    </QueryClientProvider>
  );
}

ReactDOM.createRoot(document.getElementById('root')!).render(
  <React.StrictMode>
    {CLERK_AUTH_ENABLED ? (
      <ClerkProvider
        publishableKey={CLERK_PUBLISHABLE_KEY}
        signInUrl="/login"
        signUpUrl="/register"
        signInFallbackRedirectUrl="/onboarding"
        signUpFallbackRedirectUrl="/onboarding"
      >
        <AppTree />
      </ClerkProvider>
    ) : (
      <AppTree />
    )}
  </React.StrictMode>,
);
