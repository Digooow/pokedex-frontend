import { HumanMessage, SystemMessage } from '@langchain/core/messages';
import type { StructuredToolInterface } from '@langchain/core/tools';
import {
  Command,
  END,
  START,
  StateGraph,
  interrupt,
} from '@langchain/langgraph';
import { Injectable } from '@nestjs/common';
import type {
  DevkitAgentProvider,
  DevkitPendingApproval,
  DevkitPreferredTool,
} from '@pokeverse/shared';
import { DevkitLlmFactoryService } from './devkit-llm-factory.service';
import {
  type ApprovalResumePayload,
  DEVKIT_SYSTEM_PROMPT,
  DevkitGraphState,
  type DevkitOrchestratorOutcome,
  type DevkitState,
  type DevkitUpdate,
  MAX_GRAPH_STEPS,
  buildPendingApprovalPayload,
  buildRejectionGraphUpdate,
  executeSingleMcpToolCall,
  extractTotalTokens,
  getLastAiMessage,
  mapGraphOutcome,
} from './devkit-graph.helpers';
import { LangGraphCheckpointerService } from './langgraph-checkpointer.service';
import {
  McpDevkitBridgeService,
  isSensitiveDevkitToolCall,
} from './mcp-devkit-bridge.service';

export type { DevkitOrchestratorOutcome } from './devkit-graph.helpers';

@Injectable()
export class DevkitLangGraphOrchestrator {
  constructor(
    private readonly mcpBridge: McpDevkitBridgeService,
    private readonly llmFactory: DevkitLlmFactoryService,
    private readonly checkpointerService: LangGraphCheckpointerService,
  ) {}

  async getRuntimeSnapshot() {
    const meta = this.llmFactory.getActiveProviderMeta();
    const [tools, resources] = await Promise.all([
      this.mcpBridge.listToolDescriptors(),
      this.mcpBridge.listResourceUris(),
    ]);
    return {
      provider: meta.provider,
      modelName: meta.modelName,
      checkpointerMode: this.checkpointerService.getEffectiveMode(),
      mcpTransport: this.mcpBridge.getTransportMode(),
      tools,
      resources,
    };
  }

  deleteThreadCheckpoints(threadId: string): Promise<void> {
    return this.checkpointerService.deleteThreadCheckpoints(threadId);
  }

  async runTurn(params: {
    readonly threadId: string;
    readonly prompt: string;
    readonly preferredTool: DevkitPreferredTool;
  }): Promise<DevkitOrchestratorOutcome> {
    const { compiled, provider, modelName } = await this.buildCompiledGraph(
      params.preferredTool,
    );
    const result = await compiled.invoke(
      {
        messages: [
          new SystemMessage(DEVKIT_SYSTEM_PROMPT),
          new HumanMessage(params.prompt),
        ],
        preferredTool: params.preferredTool,
        provider,
        modelName,
        approvalDecision: null,
        stepsRemaining: MAX_GRAPH_STEPS,
      },
      {
        configurable: { thread_id: params.threadId },
        recursionLimit: 14,
      },
    );
    return mapGraphOutcome(result, provider, modelName);
  }

  async resumeTurn(params: {
    readonly threadId: string;
    readonly approved: boolean;
    readonly note?: string;
    readonly preferredTool?: DevkitPreferredTool;
  }): Promise<DevkitOrchestratorOutcome> {
    const { compiled, provider, modelName } = await this.buildCompiledGraph(
      params.preferredTool ?? 'auto',
    );
    const result = await compiled.invoke(
      new Command({
        resume: {
          approved: params.approved,
          ...(params.note ? { note: params.note } : {}),
        },
      }),
      {
        configurable: { thread_id: params.threadId },
        recursionLimit: 14,
      },
    );
    return mapGraphOutcome(result, provider, modelName);
  }

  private async buildCompiledGraph(preferredTool: DevkitPreferredTool) {
    const [tools, checkpointer] = await Promise.all([
      this.mcpBridge.getLangChainTools(),
      this.checkpointerService.getCheckpointer(),
    ]);
    const toolByName = new Map<string, StructuredToolInterface>(
      tools.map((tool) => [tool.name, tool]),
    );
    const { provider, modelName, runnable } =
      this.llmFactory.createToolBoundModel(tools, preferredTool);

    const workflow = new StateGraph(DevkitGraphState)
      .addNode('agent_planner', (state) =>
        this.runPlannerNode(state, runnable, provider, modelName),
      )
      .addNode('approval_gate', (state) => this.runApprovalGateNode(state))
      .addNode('execute_mcp_tools', (state) =>
        this.runMcpToolsNode(state, toolByName),
      )
      .addNode('rejection_summary', (state) => buildRejectionGraphUpdate(state))
      .addEdge(START, 'agent_planner')
      .addConditionalEdges('agent_planner', (state) =>
        this.routeAfterPlanner(state),
      )
      .addConditionalEdges('approval_gate', (state) =>
        this.routeAfterApproval(state),
      )
      .addEdge('execute_mcp_tools', 'agent_planner')
      .addEdge('rejection_summary', END);

    return {
      compiled: workflow.compile({ checkpointer }),
      provider,
      modelName,
    };
  }

  private async runPlannerNode(
    state: DevkitState,
    runnable: ReturnType<
      DevkitLlmFactoryService['createToolBoundModel']
    >['runnable'],
    provider: DevkitAgentProvider,
    modelName: string,
  ): Promise<DevkitUpdate> {
    const aiReply = await runnable.invoke(state.messages);
    return {
      messages: [aiReply],
      provider,
      modelName,
      lastNode: 'agent_planner',
      tokensUsed: extractTotalTokens(aiReply),
      stepsRemaining: Math.max(0, state.stepsRemaining - 1),
    };
  }

  private runApprovalGateNode(state: DevkitState): DevkitUpdate {
    const lastAi = getLastAiMessage(state.messages);
    const pendingPayload = buildPendingApprovalPayload(lastAi);
    const decision = interrupt<DevkitPendingApproval, ApprovalResumePayload>(
      pendingPayload,
    );
    return {
      approvalDecision: {
        approved: Boolean(decision?.approved),
        ...(decision?.note ? { note: decision.note } : {}),
      },
      lastNode: 'approval_gate',
    };
  }

  private async runMcpToolsNode(
    state: DevkitState,
    toolByName: ReadonlyMap<string, StructuredToolInterface>,
  ): Promise<DevkitUpdate> {
    const lastAi = getLastAiMessage(state.messages);
    const calls = lastAi?.tool_calls ?? [];
    const outcomes = await Promise.all(
      calls.map((call) =>
        executeSingleMcpToolCall({
          call: {
            id: call.id,
            name: call.name,
            args: call.args as Record<string, unknown>,
          },
          tool: toolByName.get(call.name),
        }),
      ),
    );

    return {
      messages: outcomes.map((entry) => entry.message),
      toolTraces: outcomes.map((entry) => entry.trace),
      approvalDecision: null,
      lastNode: 'execute_mcp_tools',
    };
  }

  private routeAfterPlanner(
    state: DevkitState,
  ): 'approval_gate' | 'execute_mcp_tools' | typeof END {
    const lastAi = getLastAiMessage(state.messages);
    const calls = lastAi?.tool_calls ?? [];
    if (calls.length === 0 || state.stepsRemaining <= 0) {
      return END;
    }
    const requiresApproval = calls.some((call) =>
      isSensitiveDevkitToolCall(
        call.name,
        call.args as Record<string, unknown>,
      ),
    );
    return requiresApproval ? 'approval_gate' : 'execute_mcp_tools';
  }

  private routeAfterApproval(
    state: DevkitState,
  ): 'execute_mcp_tools' | 'rejection_summary' {
    return state.approvalDecision?.approved
      ? 'execute_mcp_tools'
      : 'rejection_summary';
  }
}
