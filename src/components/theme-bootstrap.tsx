"use client";

import { useEffect } from "react";

export function ThemeBootstrap() {
  useEffect(() => {
    try {
      let theme = window.localStorage.getItem("theme");
      if (theme !== "light" && theme !== "dark") {
        theme = window.matchMedia("(prefers-color-scheme: dark)").matches ? "dark" : "light";
      }

      document.documentElement.setAttribute("data-theme", theme);

      if (window.localStorage.getItem("sidebar:collapsed") === "1") {
        document.documentElement.setAttribute("data-sidebar-collapsed", "");
      } else {
        document.documentElement.removeAttribute("data-sidebar-collapsed");
      }
      window.dispatchEvent(new Event("sidebar-collapsed-change"));
    } catch {
      document.documentElement.setAttribute("data-theme", "light");
    }
  }, []);

  return null;
}
