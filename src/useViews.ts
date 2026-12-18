import { useEffect, useState } from "react";
export function useViews(handle: string, preview: boolean) {
  const [views, setViews] = useState<{
    views: number;
    recorded: number;
    ownerBonus: number;
  } | null>(null);

  useEffect(() => {
    if (preview) return;
    let cancelled = false,
      started = false,
      finished = false;
    let timer: number | undefined;
    const controller = new AbortController();
    const setCount = (data: {
      views?: number;
      recorded?: number;
      ownerBonus?: number;
      ticket?: string;
    }) => {
      if (
        !cancelled &&
        typeof data.views === "number" &&
        typeof data.recorded === "number" &&
        typeof data.ownerBonus === "number"
      )
        setViews({
          views: data.views,
          recorded: data.recorded,
          ownerBonus: data.ownerBonus,
        });
    };
    let ticket: string | undefined;
    const submit = () => {
      if (
        cancelled ||
        finished ||
        !ticket ||
        document.visibilityState !== "visible"
      )
        return;
      finished = true;
      void fetch("/api/views/" + handle, {
        method: "POST",
        credentials: "same-origin",
        cache: "no-store",
        headers: { "X-Visit-Ticket": ticket },
        signal: controller.signal,
      })
        .then((r) => {
          if (!r.ok) throw new Error("Unavailable");
          return r.json();
        })
        .then(setCount)
        .catch(() => undefined);
    };
    const schedule = () => {
      window.clearTimeout(timer);
      if (!finished && ticket && document.visibilityState === "visible")
        timer = window.setTimeout(submit, 4200);
    };
    const registerVisit = () => {
      if (document.visibilityState !== "visible") {
        window.clearTimeout(timer);
        return;
      }
      if (started) {
        schedule();
        return;
      }
      started = true;
      void fetch("/api/views/" + handle, {
        credentials: "same-origin",
        cache: "no-store",
        signal: controller.signal,
      })
        .then((r) => {
          if (!r.ok) throw new Error("Unavailable");
          return r.json();
        })
        .then((data) => {
          setCount(data);
          if (cancelled) return;
          ticket = typeof data.ticket === "string" ? data.ticket : undefined;
          if (ticket) schedule();
          else finished = true;
        })
        .catch(() => undefined);
    };
    registerVisit();
    document.addEventListener("visibilitychange", registerVisit);
    return () => {
      cancelled = true;
      controller.abort();
      window.clearTimeout(timer);
      document.removeEventListener("visibilitychange", registerVisit);
    };
  }, [handle, preview]);

  return views;
}
