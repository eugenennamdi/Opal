import React from "react";
import ReactDOM from "react-dom/client";
import { App } from "./App";
import "./index.css";

class OpalErrorBoundary extends React.Component<
  { children: React.ReactNode },
  { error: Error | null }
> {
  state: { error: Error | null } = { error: null };

  static getDerivedStateFromError(error: Error) {
    return { error };
  }

  render() {
    if (this.state.error) {
      return (
        <div className="flex min-h-[100dvh] items-center justify-center bg-[#F2F4F7] p-6 text-[#0B0D11]">
          <div className="max-w-md rounded-[14px] bg-white p-6 text-center shadow-[0_0_0_1px_rgba(11,13,17,0.08),0_8px_24px_rgba(11,13,17,0.06)]">
            <p className="text-sm font-semibold">Opal workspace hit an unexpected error</p>
            <p className="mt-2 font-mono text-xs text-[#667085]">{this.state.error.message}</p>
            <button
              type="button"
              onClick={() => window.location.reload()}
              className="mt-4 inline-flex cursor-pointer items-center justify-center rounded-[9px] bg-[#0B0D11] px-4 py-2 text-xs font-medium text-white hover:bg-[#1E2430]"
            >
              Reload workspace
            </button>
          </div>
        </div>
      );
    }
    return this.props.children;
  }
}

ReactDOM.createRoot(document.getElementById("root")!).render(
  <React.StrictMode>
    <OpalErrorBoundary>
      <App />
    </OpalErrorBoundary>
  </React.StrictMode>,
);
