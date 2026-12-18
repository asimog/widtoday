import { z } from "zod/v4";
import { failureFrom } from "@/agent/failures";
import type { Session } from "@/server/people";
import type { Tool } from "@/shared/tools";
import { runTool, toolWork } from "./index";

/**
 * WidToday's tools in the shape the Model Context Protocol uses: one list with each tool's name,
 * schemas and whether it only reads, and a client that calls them as one person. The same shape is
 * what OpenUI's `toolProvider` and the AI SDK accept from an MCP client. Nothing here is served outside
 * the app: it is the shape only, so a tool can be moved behind a real MCP server without changing it.
 */

const schemaOf = (schema: z.ZodObject) => {
  const json: Record<string, unknown> = { ...z.toJSONSchema(schema, { io: "input" }) };
  delete json.$schema;
  return json;
};

/** What an MCP server would answer to `tools/list`, for these tools. */
export function mcpToolList(tools: Tool[]) {
  return tools.map((tool) => ({
    name: tool.name,
    description: tool.description,
    inputSchema: schemaOf(tool.input),
    outputSchema: schemaOf(tool.output),
    annotations: { readOnlyHint: tool.kind === "read", destructiveHint: tool.kind === "save" && tool.name.startsWith("remove_") },
  }));
}

export type McpAnswer = { content: { type: "text"; text: string }[]; structuredContent?: unknown; isError?: boolean };

/**
 * A client in the shape of OpenUI's `McpClientLike`, calling WidToday's own tools as one person. Every
 * call goes through the same guard, permission check and schema as a screen's.
 */
export function mcpClientFor(session: Session, usedBy: Tool["usedBy"]) {
  return {
    async callTool({ name, arguments: given = {} }: { name: string; arguments?: Record<string, unknown> }): Promise<McpAnswer> {
      try {
        const { result } = await runTool(session, usedBy, name, given);
        return { content: [{ type: "text", text: JSON.stringify(result) }], structuredContent: result };
      } catch (error) {
        return { content: [{ type: "text", text: failureFrom(error).message }], isError: true };
      }
    },
    async listTools() {
      return { tools: mcpToolList(toolWork.filter(({ tool }) => tool.usedBy === usedBy).map(({ tool }) => tool)) };
    },
  };
}
