import { defineConfig } from "vitepress";

const repo = "https://github.com/arifr007/alarm-of-the-union";

export default defineConfig({
  title: "The Alarm of the Union",
  description: "One wake-up alarm, rung through all twelve Inngest primitives.",
  base: process.env.DOCS_BASE || "/",
  cleanUrls: true,
  ignoreDeadLinks: "localhostLinks",
  lastUpdated: true,
  themeConfig: {
    nav: [
      { text: "Guide", link: "/guide/getting-started" },
      { text: "Reference", link: "/reference/api" },
      { text: "Live demo", link: "https://alarm-of-the-union.vercel.app" },
    ],
    sidebar: [
      {
        text: "Guide",
        items: [
          { text: "Getting started", link: "/guide/getting-started" },
          { text: "How a run works", link: "/guide/how-it-works" },
          { text: "The twelve primitives", link: "/guide/primitives" },
          { text: "Project structure", link: "/guide/architecture" },
          { text: "Deploy to Vercel", link: "/guide/deployment" },
          { text: "Metrics and dashboard", link: "/guide/dashboard" },
          { text: "Automation", link: "/guide/automation" },
          { text: "Security", link: "/guide/security" },
          { text: "Testing and CI", link: "/guide/testing" },
          { text: "Lessons learned", link: "/guide/lessons" },
        ],
      },
      {
        text: "Reference",
        items: [
          { text: "HTTP API", link: "/reference/api" },
          { text: "Events", link: "/reference/events" },
          { text: "Configuration", link: "/reference/configuration" },
        ],
      },
      { text: "Contributing", link: "/contributing" },
    ],
    socialLinks: [{ icon: "github", link: repo }],
    editLink: { pattern: `${repo}/edit/main/docs/:path`, text: "Edit this page on GitHub" },
    search: { provider: "local" },
    footer: { message: "Released under the MIT License.", copyright: "Built for Inngest's 12 Days of [weird] Workflows." },
  },
});
