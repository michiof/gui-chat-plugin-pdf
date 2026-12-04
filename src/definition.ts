// Tool schema. Lives in its own module so both the server entry
// (index.ts) and the browser entry (vue.ts) can import it without
// dragging in the factory body, Zod, or any other server-only code.
//
// `name: "presentPdf" as const` narrows the literal so `definePlugin`'s
// `PluginFactoryResult<N>` requires a handler exported under exactly this key.

export const TOOL_DEFINITION = {
  type: "function" as const,
  name: "presentPdf" as const,
  description:
    "Show a PDF to the user as a card on the Canvas. Use it when the user should look at a PDF — right after you create one, or when they ask to see one. " +
    "Pass the PDF's absolute path; MulmoTerminal opens a PDF anywhere on this machine. " +
    "A path relative to the workspace's artifacts/ folder also works, in MulmoClaude too. " +
    "If an absolute path cannot be opened there, ask the user before copying the PDF into artifacts/pdf/.",
  parameters: {
    type: "object" as const,
    properties: {
      path: {
        type: "string",
        description: "The PDF's absolute path (or ~/…), or a path relative to the workspace's artifacts/ folder, e.g. pdf/report.pdf.",
      },
      page: { type: "integer", minimum: 1, description: "The page to open at (default 1)." },
      title: { type: "string", description: "The card's heading (default: the file name)." },
    },
    required: ["path"],
  },
};
