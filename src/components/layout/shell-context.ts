"use client";

import { createContext, useContext } from "react";

export interface CaptureControl {
  /** Opens the capture sheet, with some text already in it if you pass any. */
  open: (initialText?: string) => void;
}

export interface SearchControl {
  open: () => void;
}

// Outside <AppShell> (tests, the login page) these do nothing.
export const CaptureContext = createContext<CaptureControl>({ open: () => {} });
export const SearchContext = createContext<SearchControl>({ open: () => {} });

export const useCapture = () => useContext(CaptureContext);
export const useSearch = () => useContext(SearchContext);
