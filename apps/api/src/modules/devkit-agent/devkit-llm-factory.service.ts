import type { BaseLanguageModelInput } from '@langchain/core/language_models/base';
import {
  BaseChatModel,
  type BaseChatModelCallOptions,
} from '@langchain/core/language_models/chat_models';
import {
  AIMessage,
  type AIMessageChunk,
  type BaseMessage,
  HumanMessage,
  ToolMessage,
} from '@langchain/core/messages';
import type { ChatResult } from '@langchain/core/outputs';
import type { Runnable } from '@langchain/core/runnables';
import { RunnableLambda } from '@langchain/core/runnables';
import type { StructuredToolInterface } from '@langchain/core/tools';
import { ChatGoogleGenerativeAI } from '@langchain/google-genai';
import { Injectable } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import type {
  DevkitAgentProvider,
  DevkitPreferredTool,
} from '@pokeverse/shared';
import type { ApiEnvConfig } from '../../config/env.schema';

export interface DevkitToolCapableModel {
  invoke(
    input: BaseMessage[],
    options?: Record<string, unknown>,
  ): Promise<AIMessage>;
}

type ConcreteMcpToolName = Exclude<DevkitPreferredTool, 'auto'>;

interface PlannedMcpToolCall {
  readonly name: ConcreteMcpToolName;
  readonly args: Record<string, unknown>;
}

const DEFAULT_MALE_GLB =
  'apps/web/public/assets/models/characters/adventurer-male.glb';
const DEFAULT_FEMALE_GLB =
  'apps/web/public/assets/models/characters/adventurer-female.glb';

const TOOL_KEYWORD_ROUTES: ReadonlyArray<{
  readonly tool: ConcreteMcpToolName;
  readonly keywords: readonly string[];
}> = [
  { tool: 'inspect_glb_asset', keywords: ['glb', 'modelo 3d'] },
  { tool: 'simulate_havok_physics', keywords: ['física', 'fisica', 'havok'] },
  { tool: 'scaffold_babylon_scene', keywords: ['scaffold', 'babylon', 'cena'] },
  { tool: 'build_character_blueprint', keywords: ['personagem', 'blueprint'] },
  { tool: 'run_workspace_check', keywords: ['check', 'typecheck', 'lint'] },
];

function resolveLastHumanText(messages: readonly BaseMessage[]): string {
  for (let i = messages.length - 1; i >= 0; i -= 1) {
    const msg = messages[i];
    if (msg && HumanMessage.isInstance(msg)) {
      return typeof msg.content === 'string'
        ? msg.content
        : JSON.stringify(msg.content);
    }
  }
  return '';
}

function buildDefaultArgsForTool(
  toolName: ConcreteMcpToolName,
  prompt: string,
): PlannedMcpToolCall {
  const lower = prompt.toLowerCase();
  const isFemale = lower.includes('female') || lower.includes('aventureira');
  const glbPath = isFemale ? DEFAULT_FEMALE_GLB : DEFAULT_MALE_GLB;
  const saveTexture = lower.includes('salvar') || lower.includes('gravar');

  const presetArgs: Readonly<
    Record<ConcreteMcpToolName, Record<string, unknown>>
  > = {
    inspect_glb_asset: { relativePath: glbPath },
    inspect_texture_assets: { relativeDir: 'apps/web/public/assets/textures' },
    generate_procedural_texture: {
      pattern: 'hex-holo',
      size: 256,
      primaryHex: '#38bdf8',
      secondaryHex: '#0f172a',
      ...(saveTexture
        ? {
            outputRelativePath:
              'apps/web/public/assets/textures/generated/agent-holo.svg',
          }
        : {}),
    },
    simulate_havok_physics: {
      entityKind: 'character-capsule',
      massKg: 72,
      stepHz: 60,
    },
    scaffold_babylon_scene: {
      moduleName: 'arena-holo-stage',
      kind: 'character-controller',
      enableHavok: true,
      hardwareTier: 'balanced',
    },
    build_character_blueprint: {
      name: 'Aventureiro MCP',
      originKey: 'highlands',
      bodyModel: isFemale ? 'female' : 'male',
      presetKey: 'vanguard',
    },
    run_workspace_check: { check: 'typecheck:mcp' },
    audit_hud_tokens_and_contrast: {
      foregroundHex: '#f1f5f9',
      backgroundHex: '#0f172a',
      tokenFilter: 'pv',
    },
  };

  return { name: toolName, args: presetArgs[toolName] };
}

function inferToolPlan(
  prompt: string,
  preferredTool: DevkitPreferredTool,
): PlannedMcpToolCall {
  if (preferredTool !== 'auto') {
    return buildDefaultArgsForTool(preferredTool, prompt);
  }
  const lower = prompt.toLowerCase();
  if (lower.includes('textura') || lower.includes('texture')) {
    const wantsWrite = lower.includes('salvar') || lower.includes('gerar');
    return buildDefaultArgsForTool(
      wantsWrite ? 'generate_procedural_texture' : 'inspect_texture_assets',
      prompt,
    );
  }
  const matched = TOOL_KEYWORD_ROUTES.find((route) =>
    route.keywords.some((kw) => lower.includes(kw)),
  );
  return buildDefaultArgsForTool(
    matched?.tool ?? 'audit_hud_tokens_and_contrast',
    prompt,
  );
}

function summarizeToolMessages(messages: readonly BaseMessage[]): string {
  const toolOutputs = messages
    .filter((msg) => ToolMessage.isInstance(msg))
    .map((msg) => ({
      name: msg.name ?? 'mcp_tool',
      body:
        typeof msg.content === 'string'
          ? msg.content
          : JSON.stringify(msg.content),
    }));
  const latest = toolOutputs.at(-1);
  if (!latest) {
    return 'Fluxo LangGraph concluído sem saídas de ferramenta.';
  }
  const preview =
    latest.body.length > 1400
      ? `${latest.body.slice(0, 1400)}\n...(resultado resumido)`
      : latest.body;
  return [
    `Execução concluída via @pokeverse/mcp (${latest.name}).`,
    '',
    'Resumo estruturado retornado pelo MCP:',
    preview,
  ].join('\n');
}

export class DevkitDeterministicChatModel extends BaseChatModel<BaseChatModelCallOptions> {
  private readonly preferredTool: DevkitPreferredTool;

  constructor(preferredTool: DevkitPreferredTool = 'auto') {
    super({});
    this.preferredTool = preferredTool;
  }

  _llmType(): string {
    return 'pokeverse-devkit-deterministic';
  }

  override bindTools(): Runnable<
    BaseLanguageModelInput,
    AIMessageChunk,
    BaseChatModelCallOptions
  > {
    return RunnableLambda.from((input: BaseLanguageModelInput) =>
      this.invoke(input),
    );
  }

  async _generate(messages: BaseMessage[]): Promise<ChatResult> {
    await Promise.resolve();
    const lastPrompt = resolveLastHumanText(messages);
    const estInputTokens = Math.max(12, Math.ceil(lastPrompt.length / 4));
    const lastMessage = messages.at(-1);

    if (lastMessage && ToolMessage.isInstance(lastMessage)) {
      const content = summarizeToolMessages(messages);
      const estOutputTokens = Math.max(24, Math.ceil(content.length / 4));
      return {
        generations: [
          {
            text: content,
            message: new AIMessage({
              content,
              usage_metadata: {
                input_tokens: estInputTokens,
                output_tokens: estOutputTokens,
                total_tokens: estInputTokens + estOutputTokens,
              },
            }),
          },
        ],
      };
    }

    const plan = inferToolPlan(lastPrompt, this.preferredTool);
    const callId = `call_${Date.now().toString(36)}`;
    const aiMsg = new AIMessage({
      content: '',
      tool_calls: [
        {
          id: callId,
          name: plan.name,
          args: plan.args,
          type: 'tool_call',
        },
      ],
      usage_metadata: {
        input_tokens: estInputTokens,
        output_tokens: 32,
        total_tokens: estInputTokens + 32,
      },
    });
    return { generations: [{ text: '', message: aiMsg }] };
  }
}

@Injectable()
export class DevkitLlmFactoryService {
  private readonly providerMode: 'auto' | 'gemini' | 'deterministic';
  private readonly geminiApiKey: string;
  private readonly geminiModel: string;
  private readonly maxOutputTokens: number;

  constructor(config: ConfigService<ApiEnvConfig, true>) {
    this.providerMode = config.get('AI_PROVIDER_MODE', { infer: true });
    this.geminiApiKey = config.get('GEMINI_API_KEY', { infer: true }).trim();
    this.geminiModel = config.get('GEMINI_MODEL', { infer: true });
    this.maxOutputTokens = config.get('AI_MAX_OUTPUT_TOKENS', { infer: true });
  }

  getActiveProviderMeta(): {
    readonly provider: DevkitAgentProvider;
    readonly modelName: string;
  } {
    const useGemini =
      this.providerMode === 'gemini' ||
      (this.providerMode === 'auto' && this.geminiApiKey.length > 0);
    return {
      provider: useGemini ? 'gemini' : 'deterministic-fallback',
      modelName: this.geminiModel,
    };
  }

  createToolBoundModel(
    tools: StructuredToolInterface[],
    preferredTool: DevkitPreferredTool,
  ): {
    readonly provider: DevkitAgentProvider;
    readonly modelName: string;
    readonly runnable: DevkitToolCapableModel;
  } {
    const meta = this.getActiveProviderMeta();
    if (meta.provider === 'gemini') {
      const chatModel = new ChatGoogleGenerativeAI({
        apiKey: this.geminiApiKey,
        model: this.geminiModel,
        temperature: 0.2,
        maxOutputTokens: this.maxOutputTokens,
      });
      return {
        provider: meta.provider,
        modelName: meta.modelName,
        runnable: chatModel.bindTools(tools),
      };
    }

    const fallbackModel = new DevkitDeterministicChatModel(preferredTool);
    return {
      provider: meta.provider,
      modelName: meta.modelName,
      runnable: fallbackModel.bindTools(),
    };
  }
}
