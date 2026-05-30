import { readFileSync } from "node:fs";
import { ReportSchema, type EthSightConfig, type EthSightReport } from "../types.js";
import { EthSightError } from "../utils/errors.js";

const accusatory = /\b(criminal|scammer|thief|fraudster)\b/gi;

const systemPrompt = `You are an investigative assistant, not a prosecutor.
You cannot confirm criminal activity. Express uncertainty.
Do not invent facts. Use only the structured ethSIGHT JSON report.
Do not provide private-key guidance or exploitation instructions.
Every claim must include one certainty marker: speculative, probabilistic, or factual.
Use cautious language such as signal, pattern, requires review, and limitation.`;

const openAiTools = [
  {
    type: "function",
    function: {
      name: "get_triggered_heuristic_details",
      description: "Retrieve full details of a triggered heuristic by identifier from the supplied report.",
      parameters: {
        type: "object",
        properties: { ruleId: { type: "string" } },
        required: ["ruleId"]
      }
    }
  },
  {
    type: "function",
    function: {
      name: "get_transaction_summary",
      description: "Retrieve a transaction summary for a report address over a specified number of days.",
      parameters: {
        type: "object",
        properties: {
          address: { type: "string" },
          days: { type: "number" }
        },
        required: ["address", "days"]
      }
    }
  },
  {
    type: "function",
    function: {
      name: "get_counterparty_labels",
      description: "Retrieve labels for counterparties that a wallet interacted with.",
      parameters: {
        type: "object",
        properties: { address: { type: "string" } },
        required: ["address"]
      }
    }
  }
];

const anthropicTools = openAiTools.map((tool) => ({
  name: tool.function.name,
  description: tool.function.description,
  input_schema: tool.function.parameters
}));

export function readReportFile(filePath: string): EthSightReport {
  const raw = JSON.parse(readFileSync(filePath, "utf8"));
  return ReportSchema.parse(raw);
}

export async function explainReport(report: EthSightReport, config: EthSightConfig): Promise<string> {
  if (config.aiProvider === "none") {
    throw new EthSightError("AI_NOT_CONFIGURED", "AI summarization is not configured.", {
      suggestion: "Set ETHSIGHT_AI_PROVIDER to openai or anthropic and provide the matching API key."
    });
  }
  const response = config.aiProvider === "openai"
    ? await callOpenAI(report, config)
    : await callAnthropic(report, config);
  return moderateAiOutput(response);
}

async function callOpenAI(report: EthSightReport, config: EthSightConfig): Promise<string> {
  const apiKey = process.env.OPENAI_API_KEY;
  if (!apiKey) throw new EthSightError("OPENAI_API_KEY_MISSING", "OPENAI_API_KEY is required for OpenAI AI mode.");
  const messages: Array<Record<string, unknown>> = [
    { role: "system", content: systemPrompt },
    { role: "user", content: JSON.stringify({ report }) }
  ];
  const first = await openAiChat(apiKey, config.aiModel ?? "gpt-4.1-mini", messages);
  const message = first.choices?.[0]?.message;
  const toolCalls = message?.tool_calls ?? [];
  if (toolCalls.length === 0) return message?.content ?? "No AI summary was returned.";

  messages.push(message as unknown as Record<string, unknown>);
  for (const call of toolCalls) {
    const args = parseToolArgs(call.function.arguments);
    messages.push({
      role: "tool",
      tool_call_id: call.id,
      name: call.function.name,
      content: JSON.stringify(runReportTool(report, call.function.name, args))
    });
  }
  const second = await openAiChat(apiKey, config.aiModel ?? "gpt-4.1-mini", messages);
  return second.choices?.[0]?.message?.content ?? "No AI summary was returned.";
}

async function openAiChat(apiKey: string, model: string, messages: Array<Record<string, unknown>>): Promise<{
  choices?: Array<{ message?: { content?: string; tool_calls?: Array<{ id: string; function: { name: string; arguments: string } }> } }>;
}> {
  const response = await fetch("https://api.openai.com/v1/chat/completions", {
    method: "POST",
    headers: {
      "content-type": "application/json",
      authorization: `Bearer ${apiKey}`
    },
    body: JSON.stringify({
      model,
      messages,
      tools: openAiTools,
      tool_choice: "auto"
    })
  });
  if (!response.ok) throw new EthSightError("OPENAI_REQUEST_FAILED", `OpenAI request failed with HTTP ${response.status}.`);
  return response.json() as Promise<{
    choices?: Array<{ message?: { content?: string; tool_calls?: Array<{ id: string; function: { name: string; arguments: string } }> } }>;
  }>;
}

async function callAnthropic(report: EthSightReport, config: EthSightConfig): Promise<string> {
  const apiKey = process.env.ANTHROPIC_API_KEY;
  if (!apiKey) throw new EthSightError("ANTHROPIC_API_KEY_MISSING", "ANTHROPIC_API_KEY is required for Anthropic AI mode.");
  const body = {
    model: config.aiModel ?? "claude-3-5-sonnet-latest",
    max_tokens: 1200,
    system: systemPrompt,
    tools: anthropicTools,
    messages: [
      { role: "user", content: JSON.stringify({ report }) }
    ]
  };
  const first = await anthropicMessage(apiKey, body);
  const toolUses = first.content?.filter((item): item is AnthropicToolUse => item.type === "tool_use") ?? [];
  if (toolUses.length === 0) {
    return first.content?.filter((item) => item.type === "text").map((item) => item.text).join("\n") || "No AI summary was returned.";
  }

  const second = await anthropicMessage(apiKey, {
    ...body,
    messages: [
      body.messages[0],
      { role: "assistant", content: first.content },
      {
        role: "user",
        content: toolUses.map((toolUse) => ({
          type: "tool_result",
          tool_use_id: toolUse.id,
          content: JSON.stringify(runReportTool(report, toolUse.name, toolUse.input))
        }))
      }
    ]
  });
  return second.content?.filter((item) => item.type === "text").map((item) => item.text).join("\n") || "No AI summary was returned.";
}

type AnthropicText = { type: "text"; text?: string };
type AnthropicToolUse = { type: "tool_use"; id: string; name: string; input: Record<string, unknown> };

async function anthropicMessage(apiKey: string, body: Record<string, unknown>): Promise<{ content?: Array<AnthropicText | AnthropicToolUse> }> {
  const response = await fetch("https://api.anthropic.com/v1/messages", {
    method: "POST",
    headers: {
      "content-type": "application/json",
      "x-api-key": apiKey,
      "anthropic-version": "2023-06-01"
    },
    body: JSON.stringify(body)
  });
  if (!response.ok) throw new EthSightError("ANTHROPIC_REQUEST_FAILED", `Anthropic request failed with HTTP ${response.status}.`);
  return response.json() as Promise<{ content?: Array<AnthropicText | AnthropicToolUse> }>;
}

export function moderateAiOutput(output: string): string {
  let moderated = false;
  const text = output.replace(accusatory, () => {
    moderated = true;
    return "[redacted accusatory term]";
  });
  return moderated
    ? `${text}\n\nWarning: Accusatory language was moderated. Treat this summary as non-authoritative and verify manually.`
    : text;
}

function parseToolArgs(raw: string): Record<string, unknown> {
  try {
    return JSON.parse(raw) as Record<string, unknown>;
  } catch {
    return {};
  }
}

function runReportTool(report: EthSightReport, name: string, args: Record<string, unknown>): unknown {
  if (name === "get_triggered_heuristic_details") {
    const ruleId = String(args.ruleId ?? "");
    return report.risk.ruleResults.find((rule) => rule.id === ruleId && rule.triggered) ?? null;
  }
  if (name === "get_transaction_summary") {
    const address = String(args.address ?? report.target.address).toLowerCase();
    const days = Number(args.days ?? 30);
    const cutoff = Date.now() - Math.max(1, days) * 86400000;
    return report.transactions.filter((tx) => {
      const matches = tx.from?.toLowerCase() === address || tx.to?.toLowerCase() === address;
      const recent = tx.timestamp ? new Date(tx.timestamp).getTime() >= cutoff : true;
      return matches && recent;
    });
  }
  if (name === "get_counterparty_labels") {
    const address = String(args.address ?? "").toLowerCase();
    if (address) return report.counterpartyLabels.filter((label) => label.address.toLowerCase() === address);
    const counterparties = new Set(report.transactions.flatMap((tx) => [tx.from, tx.to]).filter((value): value is string => Boolean(value)).map((value) => value.toLowerCase()));
    return report.counterpartyLabels.filter((label) => counterparties.has(label.address.toLowerCase()));
  }
  return { error: `Unknown tool ${name}` };
}
