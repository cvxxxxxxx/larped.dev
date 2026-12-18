import { useEffect, useRef, useState } from "react";
import { api } from "./api";
type GoogleApi = {
  accounts: {
    id: {
      initialize(config: {
        client_id: string;
        nonce: string;
        callback: (r: { credential: string }) => void;
      }): void;
      renderButton(element: HTMLElement, options: Record<string, string>): void;
    };
  };
};
declare global {
  interface Window {
    google?: GoogleApi;
  }
}
let loading: Promise<void> | undefined;
function loadGoogle() {
  if (window.google) return Promise.resolve();
  return (loading ??= new Promise<void>((resolve, reject) => {
    const script = document.createElement("script");
    script.src = "https://accounts.google.com/gsi/client";
    script.async = true;
    script.onload = () => resolve();
    script.onerror = () => {
      loading = undefined;
      script.remove();
      reject(Error("Nie udało się połączyć z Google."));
    };
    document.head.appendChild(script);
  }));
}
export function Login({ onLogin }: { onLogin: () => void }) {
  const mount = useRef<HTMLDivElement>(null);
  const [error, setError] = useState(""),
    [attempt, setAttempt] = useState(0);
  useEffect(() => {
    let live = true;
    async function init() {
      const { clientId, nonce } = await api<{
        clientId: string;
        nonce: string;
      }>("auth/start", "POST", {});
      await loadGoogle();
      if (!live || !mount.current || !window.google) return;
      window.google.accounts.id.initialize({
        client_id: clientId,
        nonce,
        callback: async ({ credential }) => {
          try {
            await api("auth/google", "POST", { credential });
            onLogin();
          } catch (e) {
            setError((e as Error).message);
          }
        },
      });
      window.google.accounts.id.renderButton(mount.current, {
        theme: "outline",
        size: "large",
        locale: "pl",
        text: "signin_with",
      });
    }
    void init().catch((e) => {
      if (live) setError(e.message);
    });
    return () => {
      live = false;
    };
  }, [attempt, onLogin]);
  return (
    <div>
      <div ref={mount} />
      {error ? (
        <p role="status">
          {error}{" "}
          <button
            className="text-button"
            onClick={() => {
              setError("");
              setAttempt((n) => n + 1);
            }}
          >
            Ponów
          </button>
        </p>
      ) : (
        <small>Wybierz konto Google, aby opublikować bio.</small>
      )}
    </div>
  );
}
