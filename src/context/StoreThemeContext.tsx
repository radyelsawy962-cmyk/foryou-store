import React, { createContext, useContext } from 'react';
import { AppFrame } from '../types/store';

interface StoreThemeContextValue {
  activeAppFrame: AppFrame | null;
}

const StoreThemeContext = createContext<StoreThemeContextValue>({
  activeAppFrame: null,
});

export function StoreThemeProvider({
  activeAppFrame,
  children,
}: {
  activeAppFrame: AppFrame | null;
  children: React.ReactNode;
}) {
  return (
    <StoreThemeContext.Provider value={{ activeAppFrame }}>
      {children}
    </StoreThemeContext.Provider>
  );
}

export function useStoreTheme() {
  return useContext(StoreThemeContext);
}
