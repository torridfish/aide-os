"use client";

import { createContext, useCallback, useContext, useEffect, useMemo, useState } from "react";
import { ICON_STYLE_STORAGE_KEY, resolveIconStyle, type IconStyle } from "@/lib/icon-style";

interface IconStyleContextValue {
  iconStyle: IconStyle;
  setIconStyle: (style: IconStyle) => void;
}

const IconStyleContext = createContext<IconStyleContextValue | null>(null);

export function IconStyleProvider({ children }: { children: React.ReactNode }) {
  const [iconStyle, setIconStyleState] = useState<IconStyle>("line");

  useEffect(() => {
    try {
      setIconStyleState(resolveIconStyle(window.localStorage.getItem(ICON_STYLE_STORAGE_KEY)));
    } catch {
      // Keep the default style when browser storage is unavailable.
    }

    const syncStoredStyle = (event: StorageEvent) => {
      if (event.key !== ICON_STYLE_STORAGE_KEY && event.key !== null) return;
      setIconStyleState(resolveIconStyle(event.newValue));
    };
    window.addEventListener("storage", syncStoredStyle);
    return () => window.removeEventListener("storage", syncStoredStyle);
  }, []);

  const setIconStyle = useCallback((style: IconStyle) => {
    setIconStyleState(style);
    try {
      window.localStorage.setItem(ICON_STYLE_STORAGE_KEY, style);
    } catch {
      // Keep the current selection for this page when browser storage is unavailable.
    }
  }, []);

  const value = useMemo(() => ({ iconStyle, setIconStyle }), [iconStyle, setIconStyle]);
  return <IconStyleContext.Provider value={value}>{children}</IconStyleContext.Provider>;
}

export function useIconStyle() {
  const context = useContext(IconStyleContext);
  return context ?? { iconStyle: "line" as const, setIconStyle: (_style: IconStyle) => {} };
}
