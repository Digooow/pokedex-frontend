import {
  AIMessage,
  type BaseMessage,
  ToolMessage,
} from '@langchain/core/messages';
import type { StructuredToolInterface } from '@langchain/core/tools';
import {
  Annotation,
  INTERRUPT,
  MessagesAnnotation,
  isInterrupted,
} from '@langchain/langgraph';
import type {
  DevkitAgentProvider,
  DevkitPendingApproval,
  DevkitPreferredTool,
  DevkitToolCallTrace,
} from '@pokeverse/shared';
import { isSensitiveDevkitToolCall } from './mcp-devkit-bridge.service';

export const MAX_GRAPH_STEPS = 6;

export const DEVKIT_SYSTEM_PROMPT = [
  'Você é o Agente Devkit oficial do PokéVerse OS conectado ao servidor MCP @pokeverse/mcp (pokeverse-devkit).',
  'Sempre responda em português do Brasil de forma objetiva, técnica e verificável.',
  'Use exclusivamente as ferramentas MCP disponíveis (GLB, texturas, Havok, Babylon.js, blueprints de personagem, HUD/WCAG, checks allowlisted).',
  'Nunca invente caminhos de arquivo, métricas de triângulos ou resultados de ferramentas.',
].join(' ');

export interface ApprovalResumePayload {
  readonly approved: boolean;
  readonly note?: string;
}

export const DevkitGraphState = Annotation.Root({
  ...MessagesAnnotation.spec,
  preferredTool: Annotation<DevkitPreferredTool>({
    reducer: (_prev, next) => next,
    default: () => 'auto',
  }),
  provider: Annotation<DevkitAgentProvider>({
    reducer: (_prev, next) => next,
    default: () => 'deterministic-fallback',
  }),
  modelName: Annotation<string>({
    reducer: (_prev, next) => next,
    default: () => 'gemini-2.5-flash',
  }),
  lastNode: Annotation<string | null>({
    reducer: (_prev, next) => next,
    default: () => null,
  }),
  toolTraces: Annotation<DevkitToolCallTrace[]>({
    reducer: (prev, next) => prev.concat(next),
    default: () => [],
  }),
  tokensUsed: Annotation<number>({
    reducer: (prev, next) => prev + next,
    default: () => 0,
  }),
  approvalDecision: Annotation<ApprovalResumePayload | null>({
    reducer: (_prev, next) => next,
    default: () => null,
  }),
  stepsRemaining: Annotation<number>({
    reducer: (_prev, next) => next,
    default: () => MAX_GRAPH_STEPS,
  }),
});

export type DevkitState = typeof DevkitGraphState.State;
export type DevkitUpdate = typeof DevkitGraphState.Update;

export interface DevkitOrchestratorOutcome {
  readonly status: 'AWAITING_APPROVAL' | 'COMPLETED' | 'REJECTED';
  readonly assistantText: string;
  readonly provider: DevkitAgentProvider;
  readonly modelName: string;
  readonly lastNode: string | null;
  readonly tokensUsed: number;
  readonly toolTraces: readonly DevkitToolCallTrace[];
  readonly pendingApproval: DevkitPendingApproval | null;
}

export function getLastAiMessage(
  messages: readonly BaseMessage[],
): AIMessage | null {
  for (let i = messages.length - 1; i >= 0; i -= 1) {
    const msg = messages[i];
    if (msg && AIMessage.isInstance(msg)) {
      return msg;
    }
  }
  return null;
}

export function extractTotalTokens(aiMsg: AIMessage): number {
  const meta = aiMsg.usage_metadata;
  if (meta && typeof meta.total_tokens === 'number' && meta.total_tokens > 0) {
    return meta.total_tokens;
  }
  const textLen =
    typeof aiMsg.content === 'string'
      ? aiMsg.content.length
      : JSON.stringify(aiMsg.content).length;
  return Math.max(24, Math.ceil(textLen / 4));
}

export function buildPendingApprovalPayload(
  aiMsg: AIMessage | null,
): DevkitPendingApproval {
  const firstSensitive = (aiMsg?.tool_calls ?? []).find((tc) =>
    isSensitiveDevkitToolCall(tc.name, tc.args as Record<string, unknown>),
  );
  const toolName = firstSensitive?.name ?? 'run_workspace_check';
  const argsPreview = (firstSensitive?.args ?? {}) as Record<string, unknown>;
  const reason =
    toolName === 'run_workspace_check'
      ? 'Executar scripts allowlisted do repositório exige aprovação humana explícita (Onda 5 HITL).'
      : 'Gravar textura SVG gerada no workspace exige aprovação humana explícita (Onda 5 HITL).';
  return {
    interruptId: firstSensitive?.id ?? `hitl_${Date.now().toString(36)}`,
    toolName,
    reason,
    argsPreview,
    requestedAt: new Date().toISOString(),
  };
}

export async function executeSingleMcpToolCall(params: {
  readonly call: {
    readonly id?: string;
    readonly name: string;
    readonly args: Record<string, unknown>;
  };
  readonly tool: StructuredToolInterface | undefined;
}): Promise<{
  readonly message: ToolMessage;
  readonly trace: DevkitToolCallTrace;
}> {
  const started = Date.now();
  const { call, tool } = params;
  const toolCallId = call.id ?? call.name;

  if (!tool) {
    const errText = `Ferramenta MCP "${call.name}" não encontrada.`;
    return {
      message: new ToolMessage({
        content: errText,
        name: call.name,
        tool_call_id: toolCallId,
      }),
      trace: {
        toolName: call.name,
        status: 'error',
        durationMs: Date.now() - started,
        summary: errText,
      },
    };
  }

  try {
    const rawOut: unknown = await tool.invoke(call.args);
    const textOut =
      typeof rawOut === 'string' ? rawOut : JSON.stringify(rawOut);
    return {
      message: new ToolMessage({
        content: textOut,
        name: call.name,
        tool_call_id: toolCallId,
      }),
      trace: {
        toolName: call.name,
        status: 'executed',
        durationMs: Date.now() - started,
        summary: textOut.slice(0, 600),
      },
    };
  } catch (error) {
    const message =
      error instanceof Error ? error.message : 'Falha na ferramenta MCP.';
    return {
      message: new ToolMessage({
        content: message,
        name: call.name,
        tool_call_id: toolCallId,
      }),
      trace: {
        toolName: call.name,
        status: 'error',
        durationMs: Date.now() - started,
        summary: message.slice(0, 600),
      },
    };
  }
}

export function buildRejectionGraphUpdate(state: DevkitState): DevkitUpdate {
  const lastAi = getLastAiMessage(state.messages);
  const rejectedCalls = lastAi?.tool_calls ?? [];
  const note = state.approvalDecision?.note?.trim();
  const toolMessages = rejectedCalls.map(
    (call) =>
      new ToolMessage({
        content: note
          ? `Execução de "${call.name}" rejeitada pelo operador: ${note}`
          : `Execução de "${call.name}" rejeitada pelo operador humano.`,
        name: call.name,
        tool_call_id: call.id ?? call.name,
      }),
  );
  const traces: DevkitToolCallTrace[] = rejectedCalls.map((call) => ({
    toolName: call.name,
    status: 'rejected',
    durationMs: 0,
    summary: note
      ? `Rejeitado pelo operador (${note}).`
      : 'Rejeitado pelo operador humano (HITL).',
  }));
  const finalReply = new AIMessage({
    content: note
      ? `Ação sensível cancelada por decisão humana (${note}). Nenhuma alteração foi aplicada ao workspace.`
      : 'Ação sensível cancelada por decisão humana (Human-in-the-Loop). Nenhuma alteração foi aplicada ao workspace.',
  });

  return {
    messages: [...toolMessages, finalReply],
    toolTraces: traces,
    approvalDecision: null,
    lastNode: 'rejection_summary',
  };
}

export function mapGraphOutcome(
  rawResult: DevkitState,
  provider: DevkitAgentProvider,
  modelName: string,
): DevkitOrchestratorOutcome {
  if (isInterrupted<DevkitPendingApproval>(rawResult)) {
    const pending = rawResult[INTERRUPT][0]?.value ?? null;
    return {
      status: 'AWAITING_APPROVAL',
      assistantText: pending
        ? `Aguardando aprovação humana para executar "${pending.toolName}": ${pending.reason}`
        : 'Aguardando aprovação humana para executar ferramenta sensível.',
      provider,
      modelName,
      lastNode: 'approval_gate',
      tokensUsed: rawResult.tokensUsed ?? 0,
      toolTraces: rawResult.toolTraces ?? [],
      pendingApproval: pending,
    };
  }

  const lastAi = getLastAiMessage(rawResult.messages);
  let assistantText = '';
  if (lastAi) {
    assistantText =
      typeof lastAi.content === 'string'
        ? lastAi.content.trim()
        : JSON.stringify(lastAi.content);
  }

  return {
    status:
      rawResult.lastNode === 'rejection_summary' ? 'REJECTED' : 'COMPLETED',
    assistantText,
    provider,
    modelName,
    lastNode: rawResult.lastNode ?? null,
    tokensUsed: rawResult.tokensUsed ?? 0,
    toolTraces: rawResult.toolTraces ?? [],
    pendingApproval: null,
  };
}
