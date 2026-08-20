import React from "react";

// Make React available globally for JSX in vitest (happy-dom doesn't auto-inject React)
// eslint-disable-next-line @typescript-eslint/no-explicit-any
(globalThis as any).React = React;
