import { Component, type ErrorInfo, type ReactNode } from "react";

interface Props {
  children: ReactNode;
  onRetry?: () => void;
}

interface State {
  hasError: boolean;
  message: string;
}

/**
 * Error boundary around lazy-loaded RepoLens views (e.g. Architecture diagram)
 * so a chunk load or render failure shows a retry card instead of blanking the page.
 */
export class RepoLensErrorBoundary extends Component<Props, State> {
  state: State = { hasError: false, message: "" };

  static getDerivedStateFromError(error: Error): State {
    return {
      hasError: true,
      message: error?.message || "Could not load this view.",
    };
  }

  componentDidCatch(error: Error, info: ErrorInfo) {
    console.error("[repolens] lazy view render error", {
      message: error?.message,
      componentStack: info.componentStack,
    });
  }

  private handleRetry = () => {
    this.setState({ hasError: false, message: "" });
    this.props.onRetry?.();
  };

  render() {
    if (this.state.hasError) {
      return (
        <div
          role="alert"
          className="space-y-3 rounded-2xl border border-red-200 bg-red-50/90 p-5 text-xs text-red-900"
        >
          <p className="text-sm font-semibold">Could not display the Architecture diagram</p>
          <p className="text-[#45515E]">{this.state.message}</p>
          <button
            type="button"
            onClick={this.handleRetry}
            className="rounded-full bg-[#0B2545] px-4 py-1.5 font-semibold text-[#FAF6F0] hover:bg-[#2E6F9E]"
          >
            Retry
          </button>
        </div>
      );
    }
    return this.props.children;
  }
}

