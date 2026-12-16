import React from "react";
import cuteLogoImg from "../assets/images/kita_cute_logo_1797429980785.jpg";

interface ErrorBoundaryState {
  hasError: boolean;
  message: string;
}

export class ErrorBoundary extends React.Component<
  { children: React.ReactNode },
  ErrorBoundaryState
> {
  constructor(props: { children: React.ReactNode }) {
    super(props);
    this.state = { hasError: false, message: "" };
  }

  static getDerivedStateFromError(error: Error): ErrorBoundaryState {
    return {
      hasError: true,
      message: error?.message || "Something went wrong.",
    };
  }

  render() {
    if (this.state.hasError) {
      return (
        <div className="min-h-screen bg-[#FFF8F6] text-[#2D1F27] flex items-center justify-center p-6">
          <div className="max-w-md w-full rounded-[2rem] bg-white border border-rose-200 p-8 text-center shadow-sm">
            <img
              src={cuteLogoImg}
              alt="Kita Logo"
              className="w-16 h-16 rounded-2xl mx-auto object-cover border border-rose-200"
            />
            <h1 className="mt-5 font-display text-xl font-bold text-[#2D1F27]">
              Kita paused to recover
            </h1>
            <p className="mt-2 text-sm text-[#6B535E] leading-relaxed">
              A temporary display or audio error occurred. Reload to reconnect cleanly.
            </p>
            <button
              type="button"
              onClick={() => window.location.reload()}
              className="mt-6 min-h-[44px] px-6 py-2.5 rounded-2xl bg-[#E11D48] hover:bg-[#BE123C] text-white text-sm font-semibold transition-colors"
            >
              Reload Kita
            </button>
          </div>
        </div>
      );
    }

    return this.props.children;
  }
}
